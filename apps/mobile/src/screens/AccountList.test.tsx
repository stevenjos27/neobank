import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { Account } from '@neobank/contracts';
import { NetworkError } from '../auth/auth-client';
import { useAuth } from '../auth/AuthProvider';
import { ApiError } from '../data/api';
import { deferred, fakeAuth } from '../test/fake-auth';
import AccountList, {
  loadErrorMessage,
  maskAccountNumber,
} from './AccountList';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));

const savings: Account = {
  id: 'a1',
  accountNumber: '50100012345678',
  type: 'SAVINGS',
  balancePaise: '123456789',
  currency: 'INR',
  createdAt: '2026-09-01T04:30:00.000Z',
};
const current: Account = {
  id: 'a2',
  accountNumber: '50200087654321',
  type: 'CURRENT',
  balancePaise: '500000',
  currency: 'INR',
  createdAt: '2026-09-02T04:30:00.000Z',
};
const ok = (body: unknown) =>
  ({ ok: true, status: 200, json: async () => body }) as Response;

/** Renders the list in a fresh real cache, with a fake apiFetch. */
async function renderList(
  handler: (path: string) => Promise<Response>,
  onOpen?: (account: Account) => void,
) {
  const apiFetch = jest.fn(handler);
  jest.mocked(useAuth).mockReturnValue(fakeAuth({ apiFetch }));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <AccountList onOpen={onOpen} />
    </QueryClientProvider>,
  );
  return { apiFetch, queryClient };
}

describe('loadErrorMessage', () => {
  it.each<[string, unknown, RegExp]>([
    [
      'offline (NetworkError)',
      new NetworkError('could not reach /accounts'),
      /^Can.t reach NeoBank\. /,
    ],
    [
      'server error (ApiError 500)',
      new ApiError(500, 'GET /accounts failed with HTTP 500'),
      /^Couldn.t load your accounts\./,
    ],
  ])('%s', (_label, error, expected) => {
    expect(loadErrorMessage(error)).toMatch(expected);
  });
});

describe('maskAccountNumber', () => {
  it('keeps only the last four digits', () => {
    expect(maskAccountNumber('50100012345678')).toBe('•••• 5678');
  });
});

describe('AccountList', () => {
  it('shows a spinner while the first load runs', async () => {
    await renderList(() => deferred<Response>().promise);

    expect(screen.getByLabelText('Loading accounts')).toBeOnTheScreen();
  });

  it('lists each account: type, masked number, balance via formatPaise; never the full number', async () => {
    await renderList(() => Promise.resolve(ok([savings, current])));

    expect(await screen.findByText('Savings account')).toBeOnTheScreen();
    expect(screen.getByText('•••• 5678')).toBeOnTheScreen();
    expect(screen.getByText('₹12,34,567.89')).toBeOnTheScreen();
    expect(screen.getByText('Current account')).toBeOnTheScreen();
    expect(screen.getByText('₹5,000.00')).toBeOnTheScreen();
    expect(screen.queryByText(/50100012345678/)).toBeNull();
  });

  it('reads each card as one sentence to screen readers', async () => {
    await renderList(() => Promise.resolve(ok([savings])));

    expect(
      await screen.findByLabelText(
        'Savings account ending 5678, balance ₹12,34,567.89',
      ),
    ).toBeOnTheScreen();
  });

  it('says so when there are no accounts', async () => {
    await renderList(() => Promise.resolve(ok([])));

    expect(await screen.findByText(/any accounts yet/)).toBeOnTheScreen();
  });

  it('first load failed: explains why, and Try again loads the list', async () => {
    let offline = true;
    const { apiFetch } = await renderList(() =>
      offline
        ? Promise.reject(new NetworkError('could not reach /accounts'))
        : Promise.resolve(ok([savings])),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^Can.t reach NeoBank\. /,
    );

    offline = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Savings account')).toBeOnTheScreen();
    expect(apiFetch).toHaveBeenCalledTimes(2);
  });

  it('a failed refresh keeps the balances and says they may be old', async () => {
    let offline = false;
    const { queryClient } = await renderList(() =>
      offline
        ? Promise.reject(new NetworkError('could not reach /accounts'))
        : Promise.resolve(ok([savings])),
    );
    await screen.findByText('Savings account');

    offline = true;
    await act(async () => {
      await queryClient.refetchQueries();
    });

    expect(await screen.findByText(/^Couldn.t refresh/)).toBeOnTheScreen();
    expect(screen.getByText('₹12,34,567.89')).toBeOnTheScreen();
  });

  it('with onOpen, a card is a button that reports which account was tapped', async () => {
    const onOpen = jest.fn();
    await renderList(() => Promise.resolve(ok([savings, current])), onOpen);

    await fireEvent.press(
      await screen.findByRole('button', {
        name: /^Current account ending 4321/,
      }),
    );

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(current);
  });

  it('without onOpen, cards are not buttons', async () => {
    await renderList(() => Promise.resolve(ok([savings])));
    await screen.findByText('Savings account');

    expect(
      screen.queryByRole('button', { name: /Savings account/ }),
    ).toBeNull();
  });
});
