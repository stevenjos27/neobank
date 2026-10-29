import type { QueryClient } from '@tanstack/react-query';
import type { AuthClient } from '../auth/auth-client';

/**
 * The query cache belongs to ONE session. Whenever the session changes,
 * in either direction, everything cached is dropped:
 *  - signedOut (logout, or a refresh refused mid-request): the next person
 *    to sign in on this phone must never see the previous user's balances;
 *  - signedIn (login or launch restore): every session starts empty, even
 *    if something survived the last one.
 *
 * Returns the unsubscribe, so the composition root can call it from an
 * effect and tests can tear it down.
 */
export function bindCacheToSession(
  client: Pick<AuthClient, 'onSessionChange'>,
  queryClient: Pick<QueryClient, 'clear'>,
): () => void {
  return client.onSessionChange(() => {
    queryClient.clear();
  });
}
