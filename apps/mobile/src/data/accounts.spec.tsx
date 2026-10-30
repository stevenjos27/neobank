import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { Account, Transaction, TransactionPage } from '@neobank/contracts';
import { useAuth } from '../auth/AuthProvider';
import { deferred, fakeAuth } from '../test/fake-auth';
import {
  accountKeys,
  transactionsPath,
  useAccount,
  useAccounts,
  useTransactions,
} from './accounts';

jest.mock('../auth/AuthProvider', () => ({ useAuth: jest.fn() }));

const account = (id: string, balancePaise: string): Account => ({
  id,
  accountNumber: '50100012345678',
  type: 'SAVINGS',
  balancePaise,
  currency: 'INR',
  createdAt: '2026-09-01T04:30:00.000Z',
});
const tx = (id: string): Transaction => ({
  id,
  accountId: 'a1',
  type: 'DEPOSIT',
  amountPaise: '10000',
  description: null,
  createdAt: '2026-10-01T04:30:00.000Z',
});
const ok = (body: unknown) =>
  ({ ok: true, status: 200, json: async () => body }) as Response;

/** A fresh cache per test (no retries, no GC timers) and a fake apiFetch. */
function setup(handler: (path: string) => Promise<Response>) {
  const apiFetch = jest.fn(handler);
  jest.mocked(useAuth).mockReturnValue(fakeAuth({ apiFetch }));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { apiFetch, queryClient, wrapper };
}

const unexpected = (path: string) =>
  Promise.reject(new Error(`unexpected request: ${path}`));

describe('transactionsPath', () => {
  it('first page: no cursor', () => {
    expect(transactionsPath('a1', null)).toBe(
      '/accounts/a1/transactions?limit=25',
    );
  });

  it('encodes the cursor (a raw "+" would arrive as a space)', () => {
    expect(transactionsPath('a1', 'c+1/=')).toBe(
      '/accounts/a1/transactions?limit=25&cursor=c%2B1%2F%3D',
    );
  });

  it('encodes the account id', () => {
    expect(transactionsPath('a/1', null)).toBe(
      '/accounts/a%2F1/transactions?limit=25',
    );
  });
});

describe('accountKeys', () => {
  it('invalidating "all" reaches every account detail and ledger (Step 4 relies on it)', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity } },
    });
    queryClient.setQueryData(accountKeys.detail('a1'), account('a1', '100'));
    queryClient.setQueryData(accountKeys.transactions('a1'), {
      pages: [],
      pageParams: [],
    });

    await queryClient.invalidateQueries({ queryKey: accountKeys.all });

    expect(
      queryClient.getQueryState(accountKeys.detail('a1'))?.isInvalidated,
    ).toBe(true);
    expect(
      queryClient.getQueryState(accountKeys.transactions('a1'))?.isInvalidated,
    ).toBe(true);
  });
});

describe('useAccounts', () => {
  it('loads GET /accounts', async () => {
    const { apiFetch, wrapper } = setup((path) =>
      path === '/accounts'
        ? Promise.resolve(ok([account('a1', '100')]))
        : unexpected(path),
    );

    const { result } = await renderHook(() => useAccounts(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([account('a1', '100')]);
    expect(apiFetch).toHaveBeenCalledWith('/accounts');
  });
});

describe('useAccount', () => {
  it('shows the list row at once as a placeholder, then the fresh copy', async () => {
    const held = deferred<Response>();
    const { queryClient, wrapper } = setup((path) =>
      path === '/accounts/a1' ? held.promise : unexpected(path),
    );
    queryClient.setQueryData(accountKeys.all, [account('a1', '10000')]);

    const { result } = await renderHook(() => useAccount('a1'), { wrapper });

    expect(result.current.data?.balancePaise).toBe('10000');
    expect(result.current.isPlaceholderData).toBe(true);

    await act(async () => {
      held.resolve(ok(account('a1', '25000')));
    });

    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data?.balancePaise).toBe('25000');
  });
});

describe('useTransactions', () => {
  it('follows the server cursor page by page, and stops at nextCursor: null', async () => {
    // Literal paths, not transactionsPath(): the test must not share the
    // function under test, or an encoding bug would be matched by itself.
    const routes: Record<string, TransactionPage> = {
      '/accounts/a1/transactions?limit=25': {
        items: [tx('t1'), tx('t2')],
        nextCursor: 'c+1/=',
      },
      '/accounts/a1/transactions?limit=25&cursor=c%2B1%2F%3D': {
        items: [tx('t3')],
        nextCursor: null,
      },
    };
    const { apiFetch, wrapper } = setup((path) =>
      path in routes ? Promise.resolve(ok(routes[path])) : unexpected(path),
    );

    const { result } = await renderHook(() => useTransactions('a1'), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });

    // TanStack batches its notifications (notifyManager, setTimeout 0), so
    // the hook re-renders a tick after fetchNextPage resolves: wait for it.
    await waitFor(() =>
      expect(
        result.current.data?.pages.flatMap((page) =>
          page.items.map((t) => t.id),
        ),
      ).toEqual(['t1', 't2', 't3']),
    );
    expect(result.current.hasNextPage).toBe(false);
    expect(apiFetch).toHaveBeenCalledTimes(2);
  });
});
