import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { getJson } from "./api";
import { Account, TransactionPage } from "@neobank/contracts";


/** Smaller than the API's default of 50, so paging is visible with seed data. */
export const TRANSACTIONS_PAGE_SIZE = 25;

/**
 * Query keys as a hierarchy. Every key starts with 'accounts', so after a
 * transfer (Step 4) one invalidateQueries({ queryKey: accountKeys.all })
 * refreshes the list, every account and every ledger.
 */
export const accountKeys = {
  all: ['accounts'] as const,
  detail: (id: string) => ['accounts', id] as const,
  transactions: (id: string) => ['accounts', id, 'transactions'] as const,
};

/** The ledger URL for one page. Built by hand: React Native's URL support
 *  has been patchy, and every part is encoded explicitly. */
export function transactionsPath(accountId: string, cursor: string | null): string {
  const base = `/accounts/${encodeURIComponent(accountId)}/transactions?limit=${TRANSACTIONS_PAGE_SIZE}`;
  return cursor === null ? base : `${base}&cursor=${encodeURIComponent(cursor)}`;
}

export function useAccounts() {
  const { apiFetch } = useAuth();
  return useQuery({
    queryKey: accountKeys.all,
    queryFn: () => getJson<Account[]>(apiFetch, '/accounts'),
  });
}

export function useAccount(id: string) {
  const { apiFetch } = useAuth();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: accountKeys.detail(id),
    queryFn: () => getJson<Account>(apiFetch, `/accounts/${encodeURIComponent(id)}`),
    // Show the row we already have from the list while the fresh copy loads.
    placeholderData: () => queryClient.getQueryData<Account[]>(accountKeys.all)?.find((account) => account.id === id),
  });
}

export function useTransactions(accountId: string) {
  const { apiFetch } = useAuth();
  return useInfiniteQuery({
    queryKey: accountKeys.transactions(accountId),
    queryFn: ({ pageParam }) => getJson<TransactionPage>(apiFetch, transactionsPath(accountId, pageParam)),
    initialPageParam: null as string | null,
    // null ends the list: TanStack sets hasNextPage = false.
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}
