import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { Account, Transaction, TransactionPage } from '@neobank/contracts';
import { NetworkError } from '../auth/auth-client';
import { useAuth } from '../auth/AuthProvider';
import { ApiError } from '../data/api';
import { transactionsPath } from '../data/accounts';
import { deferred, fakeAuth } from '../test/fake-auth';
import { colors } from '../ui/theme';
import LedgerScreen, { ledgerErrorMessage } from './LedgerScreen';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));

const account: Account = {
  id: 'a1',
  accountNumber: '50100012345678',
  type: 'SAVINGS',
  balancePaise: '123456789',
  currency: 'INR',
  createdAt: '2026-09-01T04:30:00.000Z',
};
const tx = (
  id: string,
  type: Transaction['type'],
  amountPaise: string,
  description: string,
): Transaction => ({
  id,
  accountId: 'a1',
  type,
  amountPaise,
  description,
  createdAt: '2026-10-01T04:00:00.000Z', // 09:30 IST
});
const t1 = tx('t1', 'DEPOSIT', '5000000', 'Salary October');
const t2 = tx('t2', 'WITHDRAWAL', '250000', 'ATM');
const t3 = tx('t3', 'TRANSFER_OUT', '1500000', 'Rent');

const ACCOUNT = '/accounts/a1';
const PAGE1 = transactionsPath('a1', null);
const PAGE2 = transactionsPath('a1', 'c1');
const page = (
  items: Transaction[],
  nextCursor: string | null,
): TransactionPage => ({ items, nextCursor });

const ok = (body: unknown) =>
  ({ ok: true, status: 200, json: async () => body }) as Response;
const offline = (path: string) =>
  Promise.reject(new NetworkError(`could not reach ${path}`));

type Routes = Record<string, () => Promise<Response>>;

/** Renders the ledger in a fresh real cache; apiFetch answers by exact path. */
async function renderLedger(routes: Routes) {
  const apiFetch = jest.fn((path: string) =>
    routes[path]
      ? routes[path]()
      : Promise.reject(new Error(`unexpected request ${path}`)),
  );
  jest.mocked(useAuth).mockReturnValue(fakeAuth({ apiFetch }));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  await render(
    <QueryClientProvider client={queryClient}>
      <LedgerScreen accountId="a1" />
    </QueryClientProvider>,
  );
  const callsTo = (path: string) =>
    apiFetch.mock.calls.filter(([p]) => p === path).length;
  return { apiFetch, queryClient, callsTo };
}

/**
 * Scrolls the list so its end is in view. A new content height each time:
 * FlatList itself fires onEndReached once per content height, so reusing a
 * height would hide a missing guard in our screen.
 */
async function scrollNearEnd(contentHeight: number) {
  const list = screen.getByTestId('ledger-list');
  await fireEvent(list, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
  });
  await fireEvent(list, 'contentSizeChange', 400, contentHeight);
  await fireEvent.scroll(list, {
    nativeEvent: {
      contentOffset: { x: 0, y: contentHeight - 800 },
      contentSize: { width: 400, height: contentHeight },
      layoutMeasurement: { width: 400, height: 800 },
    },
  });
}

const twoPages = (): Routes => ({
  [ACCOUNT]: () => Promise.resolve(ok(account)),
  [PAGE1]: () => Promise.resolve(ok(page([t1, t2], 'c1'))),
  [PAGE2]: () => Promise.resolve(ok(page([t3], null))),
});

describe('ledgerErrorMessage', () => {
  it.each<[string, unknown, RegExp]>([
    [
      'offline (NetworkError)',
      new NetworkError('could not reach'),
      /^Can.t reach NeoBank\. /,
    ],
    [
      'server error (ApiError 500)',
      new ApiError(500, 'HTTP 500'),
      /^Couldn.t load your transactions\./,
    ],
  ])('%s', (_label, error, expected) => {
    expect(ledgerErrorMessage(error)).toMatch(expected);
  });
});

describe('LedgerScreen', () => {
  it('shows a spinner while the first page loads', async () => {
    await renderLedger({
      [ACCOUNT]: () => deferred<Response>().promise,
      [PAGE1]: () => deferred<Response>().promise,
    });

    expect(screen.getByLabelText('Loading transactions')).toBeOnTheScreen();
  });

  it('shows the balance, masked number, and each transaction as one sentence', async () => {
    await renderLedger(twoPages());

    expect(await screen.findByText('Salary October')).toBeOnTheScreen();
    expect(screen.getByText('₹12,34,567.89')).toBeOnTheScreen();
    expect(screen.getByText('•••• 5678')).toBeOnTheScreen();
    expect(screen.queryByText(/50100012345678/)).toBeNull();
    expect(
      screen.getByLabelText('Balance ₹12,34,567.89, account ending 5678'),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        'Salary October, credit of ₹50,000.00, 1 Oct 2026, 09:30',
      ),
    ).toBeOnTheScreen();
  });

  it('credits are green; debits are not', async () => {
    await renderLedger(twoPages());

    expect(await screen.findByText('+₹50,000.00')).toHaveStyle({
      color: colors.credit,
    });
    expect(screen.getByText('−₹2,500.00')).not.toHaveStyle({
      color: colors.credit,
    });
  });

  it('scrolling near the end loads the next page once; the end marker appears only after the last page', async () => {
    const { callsTo } = await renderLedger(twoPages());
    await screen.findByText('Salary October');
    expect(screen.queryByText('End of transactions list.')).toBeNull();

    await scrollNearEnd(2000);

    expect(await screen.findByText('Rent')).toBeOnTheScreen();
    expect(
      await screen.findByText('End of transactions list.'),
    ).toBeOnTheScreen();
    expect(callsTo(PAGE2)).toBe(1);
    // Every row exactly once: pages are joined, not duplicated.
    expect(screen.getAllByText(/^(Salary October|ATM|Rent)$/)).toHaveLength(3);
  });

  it('never asks for the same page twice while it is loading', async () => {
    const slow = deferred<Response>();
    const { callsTo } = await renderLedger({
      ...twoPages(),
      [PAGE2]: () => slow.promise,
    });
    await screen.findByText('Salary October');

    await scrollNearEnd(2000);
    expect(
      await screen.findByLabelText('Loading more transactions'),
    ).toBeOnTheScreen();
    await scrollNearEnd(2100);
    await scrollNearEnd(2200);

    expect(callsTo(PAGE2)).toBe(1);

    await act(async () => slow.resolve(ok(page([t3], null))));
    expect(await screen.findByText('Rent')).toBeOnTheScreen();
  });

  it('a failed page waits for Try again instead of retrying on every scroll', async () => {
    let down = true;
    const { callsTo } = await renderLedger({
      ...twoPages(),
      [PAGE2]: () =>
        down ? offline(PAGE2) : Promise.resolve(ok(page([t3], null))),
    });
    await screen.findByText('Salary October');

    await scrollNearEnd(2000);
    expect(
      await screen.findByText(/^Couldn.t load more transactions\./),
    ).toBeOnTheScreen();
    await scrollNearEnd(2100);
    await scrollNearEnd(2200);
    expect(callsTo(PAGE2)).toBe(1);

    down = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Rent')).toBeOnTheScreen();
    expect(callsTo(PAGE2)).toBe(2);
    expect(screen.getByText('Salary October')).toBeOnTheScreen();
  });

  it('first load failed: explains why, and Try again loads the ledger', async () => {
    let down = true;
    await renderLedger({
      [ACCOUNT]: () => (down ? offline(ACCOUNT) : Promise.resolve(ok(account))),
      [PAGE1]: () =>
        down ? offline(PAGE1) : Promise.resolve(ok(page([t1], null))),
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /^Can.t reach NeoBank\. /,
    );

    down = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Salary October')).toBeOnTheScreen();
  });

  it('an empty ledger says so, with no end marker', async () => {
    await renderLedger({
      [ACCOUNT]: () => Promise.resolve(ok(account)),
      [PAGE1]: () => Promise.resolve(ok(page([], null))),
    });

    expect(await screen.findByText('No transactions yet.')).toBeOnTheScreen();
    expect(screen.queryByText('End of transactions list.')).toBeNull();
  });

  it('a failed refresh keeps the transactions and says they may be old', async () => {
    let down = false;
    const { queryClient } = await renderLedger({
      [ACCOUNT]: () => (down ? offline(ACCOUNT) : Promise.resolve(ok(account))),
      [PAGE1]: () =>
        down ? offline(PAGE1) : Promise.resolve(ok(page([t1], null))),
    });
    await screen.findByText('Salary October');

    down = true;
    await act(async () => {
      await queryClient.refetchQueries();
    });

    expect(await screen.findByText(/^Couldn.t refresh/)).toBeOnTheScreen();
    expect(screen.getByText('Salary October')).toBeOnTheScreen();
  });

  it('pull to refresh reloads both the balance and the transactions', async () => {
    let refreshed = false;
    await renderLedger({
      [ACCOUNT]: () =>
        Promise.resolve(
          ok(refreshed ? { ...account, balancePaise: '200000000' } : account),
        ),
      [PAGE1]: () =>
        Promise.resolve(
          ok(
            page(
              refreshed ? [tx('t0', 'DEPOSIT', '100000', 'Refund'), t1] : [t1],
              null,
            ),
          ),
        ),
    });
    await screen.findByText('Salary October');

    refreshed = true;
    const list = screen.getByTestId('ledger-list');
    await act(async () => {
      await list.props.refreshControl.props.onRefresh();
    });

    expect(await screen.findByText('₹20,00,000.00')).toBeOnTheScreen();
    expect(screen.getByText('Refund')).toBeOnTheScreen();
  });
});
