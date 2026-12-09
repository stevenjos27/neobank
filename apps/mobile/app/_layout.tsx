import { useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { createAuthClient } from '../src/auth/auth-client';
import { API_URL } from '../src/config/env';
import { secureTokenStore } from '../src/auth/secure-token-store';
import { AuthProvider, useAuth } from '../src/auth/AuthProvider';
import { deviceAuth } from '../src/auth/device-auth';
import { bindAppFocus, createQueryClient } from '../src/data/query-client';
import { bindCacheToSession } from '../src/data/session-cache';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { colors } from '../src/ui/theme';

/**
 * Composition root: the only module that wires real implementations
 * together. Everything below receives them as props or through useAuth,
 * so tests use fakes and never touch env, SecureStore or biometrics.
 *
 * Module scope: ONE client for the app's lifetime. It holds the access
 * token in its closure, so a second instance would mean a second session
 * view. (Fast Refresh of this file recreates it; the next request simply
 * refreshes.)
 */
const authClient = createAuthClient({
  baseUrl: API_URL,
  store: secureTokenStore,
});

/**
 * ONE query cache for the app's lifetime, scoped to the current session:
 * bindCacheToSession (below) empties it on every sign-in and sign-out.
 */
const queryClient = createQueryClient();

export default function RootLayout() {
  // Once, for the app's lifetime: AppState → query focus, and session
  // changes → empty cache. Cleanup detaches both (e.g. on Fast Refresh).
  useEffect(() => {
    const unbindFocus = bindAppFocus();
    const unbindCache = bindCacheToSession(authClient, queryClient);
    return () => {
      unbindFocus();
      unbindCache();
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider client={authClient} deviceAuth={deviceAuth}>
        <RootNavigator />
      </AuthProvider>
    </QueryClientProvider>
  );
}

/**
 * The routing table as protected groups. A screen whose guard is false is
 * not in the navigator at all: it cannot be deep-linked to, navigated back
 * to, or left mounted underneath. When a guard flips, Expo Router moves to
 * the first screen that is allowed.
 */
function RootNavigator() {
  const { status, locked } = useAuth();

  // Nothing is decided yet, so no route may render (not even Login).
  if (status === 'restoring') {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" accessibilityLabel="Loading" />
      </View>
    );
  }

  const signedIn = status === 'signedIn';

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === 'unreachable'}>
        <Stack.Screen name="no-connection" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="login" />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && locked}>
        <Stack.Screen name="unlock" />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && !locked}>
        <Stack.Screen name="index" />
        <Stack.Screen
          name="accounts/[id]"
          options={{
            headerShown: true,
            title: 'Transactions',
            headerBackTitle: 'Accounts',
          }}
        />
        <Stack.Protected guard={__DEV__}>
          <Stack.Screen name="diagnostics" />
        </Stack.Protected>
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
