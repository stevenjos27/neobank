import type { AuthClient } from '../auth/auth-client';

/**
 * The one way screens read JSON from the API.
 *
 * apiFetch resolves with a Response even for 404 or 500 (that is how fetch
 * works), but TanStack Query only treats a request as failed when the query
 * function THROWS. Without this conversion a 500's error body would be
 * cached as if it were data. So: any non-OK response becomes an ApiError
 * carrying its HTTP status, which the retry rule (query-client.ts) reads.
 *
 * Errors from apiFetch itself pass through untouched:
 *  - NetworkError: no answer at all (offline, API down); retryable;
 *  - SessionExpiredError: the refresh was refused; the client has already
 *    signed out, and the router is moving to Login.
 */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export type ApiFetch = AuthClient['apiFetch'];

export async function getJson<T>(apiFetch: ApiFetch, path: string): Promise<T> {
  const res = await apiFetch(path);
  if (!res.ok) {
    // Status and path only: never the response body, which may echo
    // server detail into logs or the UI.
    throw new ApiError(res.status, `GET ${path} failed with HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}
