import { QueryClient } from '@tanstack/react-query';
import type { SessionState } from '../auth/auth-client';
import { bindCacheToSession } from './session-cache';

/** Emits session events the way the real client does. */
function fakeSession() {
  const listeners = new Set<(state: SessionState) => void>();
  return {
    client: {
      onSessionChange: (listener: (state: SessionState) => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
    emit: (state: SessionState) => listeners.forEach((listener) => listener(state)),
  };
}

/** A real cache holding one user's data. gcTime: Infinity, so no GC timers
 *  are left running when the test ends. */
function cacheWithBalances() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  queryClient.setQueryData(['accounts'], [{ id: 'asha-savings', balancePaise: '5000000' }]);
  return queryClient;
}

describe('bindCacheToSession', () => {
  it('keeps the cache while the session is unchanged', () => {
    const session = fakeSession();
    const queryClient = cacheWithBalances();

    bindCacheToSession(session.client, queryClient);

    expect(queryClient.getQueryData(['accounts'])).toBeDefined();
  });

  it('signedOut drops everything cached (the next user sees nothing)', () => {
    const session = fakeSession();
    const queryClient = cacheWithBalances();
    bindCacheToSession(session.client, queryClient);

    session.emit('signedOut');

    expect(queryClient.getQueryData(['accounts'])).toBeUndefined();
  });

  it('signedIn drops everything too (every session starts empty)', () => {
    const session = fakeSession();
    const queryClient = cacheWithBalances();
    bindCacheToSession(session.client, queryClient);

    session.emit('signedIn');

    expect(queryClient.getQueryData(['accounts'])).toBeUndefined();
  });

  it('after unsubscribing, session events no longer touch the cache', () => {
    const session = fakeSession();
    const queryClient = cacheWithBalances();
    const unbind = bindCacheToSession(session.client, queryClient);

    unbind();
    session.emit('signedOut');

    expect(queryClient.getQueryData(['accounts'])).toBeDefined();
  });
});
