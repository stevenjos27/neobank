import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '../auth/AuthProvider';
import { colors, opacity, radius, spacing, type } from '../ui/theme';
import AccountList from './AccountList';

/**
 * Signed in and unlocked: the accounts dashboard. Home owns the layout and
 * Sign out; AccountList owns the accounts data (useAccounts via the query
 * cache). Sign out needs no navigation: the provider goes to signedOut,
 * the router's guards move to Login, and the cache is emptied.
 */
export default function HomeScreen() {
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function onSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header">
          Your accounts
        </Text>

        <AccountList
          onOpen={(account) =>
            router.push({
              pathname: '/accounts/[id]',
              params: { id: account.id },
            })
          }
        />

        {__DEV__ && (
          <Pressable
            onPress={() => router.push('/diagnostics')}
            accessibilityRole="button"
            style={styles.linkButton}
          >
            <Text style={styles.linkText}>Diagnostics (dev only)</Text>
          </Pressable>
        )}
      </View>

      <Pressable
        onPress={onSignOut}
        disabled={signingOut}
        accessibilityRole="button"
        accessibilityState={{ disabled: signingOut, busy: signingOut }}
        style={({ pressed }) => [
          styles.button,
          (pressed || signingOut) && styles.buttonDimmed,
        ]}
      >
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  body: { flex: 1, gap: spacing.md, paddingTop: spacing.lg },
  title: { fontSize: 28, fontWeight: '700', color: colors.ink },
  linkButton: { height: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: colors.primary, fontSize: 16, fontWeight: '500' },
  button: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDimmed: { opacity: opacity.dimmed },
  buttonText: { ...type.button, color: colors.ink },
});
