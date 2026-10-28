import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { NetworkError } from '../auth/auth-client';
import { ApiError } from './api';

/**
 * Query-cache policy for the whole app. Created once, in the composition
 * root (app/_layout.tsx).
 */

/** Retries after the first failure: same meaning as TanStack's `retry: 2`. */
export const MAX_RETRIES = 2;

/**
 * Retry only what could succeed next time.
 *  - NetworkError (no answer): yes. Signal drops are transient on a phone.
 *  - ApiError 5xx (server failed): yes.
 *  - ApiError 4xx (this request is wrong; incl. a 401 that survived the
 *    client's own refresh-and-retry): never. It fails the same way again,
 *    and retrying a dead session only hammers the API.
 *  - Anything else (SessionExpiredError, a bug in our code): never.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false;
  if (error instanceof NetworkError) return true;
  if (error instanceof ApiError) return error.status >= 500;
  return false;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // Fresh for 30 s: navigating back and forth doesn't refetch, but
        // returning to the app after a while does (see onAppStateChange).
        staleTime: 30_000,
        // Unused data is dropped 5 min after its last screen unmounts.
        gcTime: 5 * 60_000,
      },
      mutations: {
        // Never resend a write automatically. A transfer whose response was
        // lost may already have happened (Step 4 adds idempotency keys).
        retry: false,
      },
    },
  });
}

/**
 * React Native has no window focus. Map AppState onto TanStack's focus
 * manager so stale queries refetch when the app returns to the foreground.
 */
export function onAppStateChange(status: AppStateStatus): void {
  focusManager.setFocused(status === 'active');
}

/** Wire AppState to the focus manager. Returns the unsubscribe. */
export function bindAppFocus(): () => void {
  const subscription = AppState.addEventListener('change', onAppStateChange);
  return () => subscription.remove();
}
