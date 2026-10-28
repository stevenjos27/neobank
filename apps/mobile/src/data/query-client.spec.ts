import { focusManager } from '@tanstack/react-query';
import type { AppStateStatus } from 'react-native';
import { NetworkError, SessionExpiredError } from '../auth/auth-client';
import { ApiError } from './api';
import { createQueryClient, MAX_RETRIES, onAppStateChange, shouldRetry } from './query-client';

const offline = new NetworkError('could not reach /accounts');
const http = (status: number) => new ApiError(status, `GET /x failed with HTTP ${status}`);

describe('shouldRetry', () => {
  it.each<[string, number, boolean, unknown]>([
    ['NetworkError', 0, true, offline],
    ['NetworkError', 1, true, offline],
    ['NetworkError', MAX_RETRIES, false, offline],
    ['HTTP 500', 0, true, http(500)],
    ['HTTP 503', 0, true, http(503)],
    ['HTTP 400', 0, false, http(400)],
    ['HTTP 401 (survived the refresh-and-retry)', 0, false, http(401)],
    ['HTTP 404', 0, false, http(404)],
    ['SessionExpiredError', 0, false, new SessionExpiredError()],
    ['a bug in our code (TypeError)', 0, false, new TypeError('x is undefined')],
  ])('%s after %i earlier failures → retry: %s', (_label, failureCount, expected, error) => {
    expect(shouldRetry(failureCount, error)).toBe(expected);
  });

  it('allows exactly two retries (three attempts at most)', () => {
    expect(MAX_RETRIES).toBe(2);
  });
});

describe('createQueryClient', () => {
  it('applies the app-wide policy: retry rule, cache timing, never retry writes', () => {
    const { queries, mutations } = createQueryClient().getDefaultOptions();

    expect(queries?.retry).toBe(shouldRetry);
    expect(queries?.staleTime).toBe(30_000);
    expect(queries?.gcTime).toBe(5 * 60_000);
    expect(mutations?.retry).toBe(false);
  });
});

describe('onAppStateChange', () => {
  afterEach(() => {
    focusManager.setFocused(undefined); // back to TanStack's own default
  });

  it.each<[AppStateStatus, boolean]>([
    ['active', true],
    ['background', false],
    ['inactive', false],
  ])('%s → focused: %s', (status, focused) => {
    onAppStateChange(status);
    expect(focusManager.isFocused()).toBe(focused);
  });
});
