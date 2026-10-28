import { NetworkError } from '../auth/auth-client';
import { ApiError, getJson } from './api';
import type { ApiFetch } from './api';

/** The parts of a Response getJson reads, nothing more. */
function responding(status: number, body: unknown) {
  return jest.fn(
    async () => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response,
  );
}

describe('getJson', () => {
  it('resolves with the parsed body of an OK response, fetching the given path', async () => {
    const apiFetch = responding(200, [{ id: 'a1' }]);

    await expect(getJson(apiFetch, '/accounts')).resolves.toEqual([{ id: 'a1' }]);
    expect(apiFetch).toHaveBeenCalledWith('/accounts');
  });

  it.each([400, 401, 404, 500, 503])('HTTP %i → ApiError carrying that status', async (status) => {
    const failing = getJson(responding(status, { message: 'nope' }), '/accounts/x');

    await expect(failing).rejects.toBeInstanceOf(ApiError);
    await expect(failing).rejects.toMatchObject({
      name: 'ApiError',
      status,
      message: `GET /accounts/x failed with HTTP ${status}`,
    });
  });

  it('never puts the response body into the error message', async () => {
    const failing = getJson(responding(500, { message: 'secret server detail' }), '/accounts');

    await expect(failing).rejects.not.toHaveProperty('message', expect.stringContaining('secret'));
  });

  it('lets errors from apiFetch itself through unchanged (same instance)', async () => {
    const offline = new NetworkError('could not reach /accounts');
    const apiFetch: ApiFetch = jest.fn(async () => {
      throw offline;
    });

    await expect(getJson(apiFetch, '/accounts')).rejects.toBe(offline);
  });
});
