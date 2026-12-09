import { useState } from 'react';
import { useAccount, useTransactions } from '../data/accounts';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Text,
  Pressable,
  FlatList,
  RefreshControl,
} from 'react-native';
import { colors, radius, spacing, type } from '../ui/theme';
import { NetworkError } from '../auth/auth-client';
import type { Account, Transaction } from '@neobank/contracts';
import { formatPaise } from '@neobank/utils';
import { maskAccountNumber } from './AccountList';
import { describeTransaction } from '../data/transaction-format';

export function ledgerErrorMessage(error: unknown): string {
  return error instanceof NetworkError
    ? `Can't reach NeoBank. Check your connection and try again.`
    : `Couldn't load your transactions. Try again.`;
}

export interface LedgerScreenProps {
  accountId: string;
}

/**
 * One account: its balance, then its transactions newest first, 25 at a
 * time. The next page loads when the list nears its end; pull to refresh
 * reloads the balance and every page already loaded.
 */
export default function LedgerScreen({ accountId }: LedgerScreenProps) {
  const account = useAccount(accountId);
  const ledger = useTransactions(accountId);
  const [pulling, setPulling] = useState(false);

  async function onPull() {
    setPulling(true);
    try {
      await Promise.all([account.refetch(), ledger.refetch()]);
    } finally {
      setPulling(false);
    }
  }

  function onEndReached() {
    // FlatList can fire this several times in a row; one request at a time,
    // and none after the last page (nextCursor null → hasNextPage false).
    // A failed page waits for the user's Try again, not a scroll loop.
    if (
      ledger.hasNextPage &&
      !ledger.isFetchingNextPage &&
      !ledger.isFetchNextPageError
    ) {
      void ledger.fetchNextPage();
    }
  }

  if (ledger.isPending) {
    return (
      <View style={styles.centre}>
        <ActivityIndicator accessibilityLabel="Loading transactions" />
      </View>
    );
  }

  if (ledger.isError && ledger.data === undefined) {
    return (
      <View style={styles.centre}>
        <Text style={type.body} accessibilityRole="alert">
          {ledgerErrorMessage(ledger.error)}
        </Text>
        <Pressable
          onPress={() => void ledger.refetch()}
          accessibilityRole="button"
          style={styles.action}
        >
          <Text style={styles.actionText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const transactions = ledger.data.pages.flatMap((page) => page.items);

  return (
    <FlatList
      testID="ledger-list"
      style={styles.screen}
      data={transactions}
      keyExtractor={(tx) => tx.id}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl refreshing={pulling} onRefresh={onPull} />
      }
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={styles.header}>
          {account.data ? <BalanceHeader account={account.data} /> : null}
          {ledger.isRefetchError ? (
            <Text style={styles.stale} accessibilityRole="alert">
              Couldn't refresh. Showing the last transactions we loaded.
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={<Text style={type.body}>No transactions yet.</Text>}
      ListFooterComponent={
        <LedgerFooter
          isFetchingNextPage={ledger.isFetchingNextPage}
          isFetchNextPageError={ledger.isFetchNextPageError}
          hasNextPage={ledger.hasNextPage}
          isEmpty={transactions.length === 0}
          onRetry={() => void ledger.fetchNextPage()}
        />
      }
      renderItem={({ item }) => <TransactionRow tx={item} />}
    />
  );
}

function BalanceHeader({ account }: { account: Account }) {
  const balance = formatPaise(account.balancePaise);
  return (
    <View
      style={styles.balance}
      accessible
      accessibilityLabel={`Balance ${balance}, account ending ${account.accountNumber.slice(-4)}`}
    >
      <Text style={type.caption}>
        {maskAccountNumber(account.accountNumber)}
      </Text>
      <Text style={type.amountLarge}>{balance}</Text>
    </View>
  );
}

function TransactionRow({ tx }: { tx: Transaction }) {
  const line = describeTransaction(tx);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={line.accessibilityLabel}
    >
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {line.title}
        </Text>
        <Text style={type.caption}>{line.subtitle}</Text>
      </View>
      <Text style={[type.amount, line.isCredit && styles.credit]}>
        {line.amount}
      </Text>
    </View>
  );
}

function LedgerFooter({
  isFetchingNextPage,
  isFetchNextPageError,
  hasNextPage,
  isEmpty,
  onRetry,
}: {
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  hasNextPage: boolean;
  isEmpty: boolean;
  onRetry: () => void;
}) {
  if (isFetchingNextPage) {
    return (
      <View style={styles.footer}>
        <ActivityIndicator accessibilityLabel="Loading more transactions" />
      </View>
    );
  }
  if (isFetchNextPageError) {
    return (
      <View style={styles.footer}>
        <Text style={styles.stale} accessibilityRole="alert">
          Couldn't load more transactions.
        </Text>
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          style={styles.action}
        >
          <Text style={styles.actionText}>Try again</Text>
        </Pressable>
      </View>
    );
  }
  if (!hasNextPage && !isEmpty) {
    return (
      <View style={styles.footer}>
        <Text style={type.caption}>End of transactions list.</Text>
      </View>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  header: { gap: spacing.sm, paddingVertical: spacing.lg },
  balance: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '500', color: colors.ink },
  credit: { color: colors.credit },
  footer: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  action: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  actionText: { color: colors.primary, fontSize: 16, fontWeight: '600' },
  stale: { fontSize: 13, color: colors.error },
});
