import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Account } from '@neobank/contracts';
import { formatPaise } from '@neobank/utils';
import { NetworkError } from '../auth/auth-client';
import { useAccounts } from '../data/accounts';
import { colors, opacity, radius, spacing, type } from '../ui/theme';

const TYPE_LABEL: Record<Account['type'], string> = {
  SAVINGS: 'Savings account',
  CURRENT: 'Current account',
};

/** Last four digits only: the full number never needs to be on screen here. */
export function maskAccountNumber(accountNumber: string): string {
  return `•••• ${accountNumber.slice(-4)}`;
}

export function loadErrorMessage(error: unknown): string {
  return error instanceof NetworkError
    ? `Can’t reach NeoBank. Check your connection and try again.`
    : `Couldn’t load your accounts. Try again.`;
}

export interface AccountListProps {
  /** Tapping a card; wired to the ledger screen in commit 6. */
  onOpen?: (account: Account) => void;
}

export default function AccountList({ onOpen }: AccountListProps) {
  const { data, error, isPending, isError, refetch } = useAccounts();
  // Only a user's pull shows the spinner; background refetches (app back in
  // the foreground) update the balances quietly.
  const [pulling, setPulling] = useState(false);

  async function onPull() {
    setPulling(true);
    try {
      await refetch();
    } finally {
      setPulling(false);
    }
  }

  if (isPending) {
    return (
      <View style={styles.centre}>
        <ActivityIndicator accessibilityLabel="Loading accounts" />
      </View>
    );
  }

  if (isError && data === undefined) {
    return (
      <View style={styles.centre}>
        <Text style={type.body} accessibilityRole="alert">
          {loadErrorMessage(error)}
        </Text>
        <Pressable
          onPress={() => void refetch()}
          accessibilityRole="button"
          style={styles.retry}
        >
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      data={data}
      keyExtractor={(account) => account.id}
      refreshControl={
        <RefreshControl refreshing={pulling} onRefresh={onPull} />
      }
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        isError ? (
          <Text style={styles.stale} accessibilityRole="alert">
            Couldn’t refresh. Showing the last balances we loaded.
          </Text>
        ) : null
      }
      ListEmptyComponent={
        <Text style={type.body}>You don’t have any accounts yet.</Text>
      }
      renderItem={({ item }) => <AccountCard account={item} onOpen={onOpen} />}
    />
  );
}

function AccountCard({
  account,
  onOpen,
}: {
  account: Account;
  onOpen?: (account: Account) => void;
}) {
  const label = TYPE_LABEL[account.type];
  const masked = maskAccountNumber(account.accountNumber);
  const balance = formatPaise(account.balancePaise);
  return (
    <Pressable
      onPress={onOpen ? () => onOpen(account) : undefined}
      disabled={!onOpen}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={`${label} ending ${account.accountNumber.slice(-4)}, balance ${balance}`}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardRow}>
        <Text style={styles.cardLabel}>{label}</Text>
        <Text style={type.caption}>{masked}</Text>
      </View>
      <Text style={type.amountLarge}>{balance}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  list: { gap: spacing.md, paddingVertical: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardPressed: { opacity: opacity.dimmed },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLabel: { fontSize: 15, fontWeight: '500', color: colors.label },
  retry: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  retryText: { ...type.button, color: colors.primary },
  stale: { fontSize: 13, color: colors.error, marginBottom: spacing.sm },
});
