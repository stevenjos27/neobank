import axios from 'axios';
import type { Account, Transaction, TransactionPage } from '@neobank/contracts';

/**
 * The API against @neobank/contracts, the types the web and mobile apps
 * compile against. Those types are hand-written; this suite is what makes a
 * server-side change that breaks them go red (see the KNOWN LIMIT note in
 * libs/contracts/src/lib/api-types.ts).
 *
 * Each shape is a Record<keyof T, Check>: add, rename or remove a field in
 * the contract and this file stops compiling until its check is updated.
 */

const ok = { validateStatus: () => true };

type Check = (value: unknown) => boolean;

const nonEmptyString: Check = (v) => typeof v === 'string' && v.length > 0;
const stringOrNull: Check = (v) => v === null || typeof v === 'string';
/** Money is a string of whole paise: never a number, never a decimal. */
const paise: Check = (v) => typeof v === 'string' && /^\d+$/.test(v);
/** UTC ISO-8601, which the mobile app converts to IST by hand. */
const isoUtc: Check = (v) => typeof v === 'string' && v.endsWith('Z') && !Number.isNaN(Date.parse(v));
/** Record<Union, true> forces every member of the union to be listed. */
const oneOf =
  <T extends string>(members: Record<T, true>): Check =>
  (v) =>
    typeof v === 'string' && Object.prototype.hasOwnProperty.call(members, v);

const ACCOUNT_TYPES: Record<Account['type'], true> = { SAVINGS: true, CURRENT: true };
const TRANSACTION_TYPES: Record<Transaction['type'], true> = {
  DEPOSIT: true,
  WITHDRAWAL: true,
  TRANSFER_IN: true,
  TRANSFER_OUT: true,
};

const accountShape: Record<keyof Account, Check> = {
  id: nonEmptyString,
  accountNumber: (v) => typeof v === 'string' && /^\d{12}$/.test(v),
  type: oneOf(ACCOUNT_TYPES),
  balancePaise: paise,
  currency: (v) => v === 'INR',
  createdAt: isoUtc,
};
const transactionShape: Record<keyof Transaction, Check> = {
  id: nonEmptyString,
  accountId: nonEmptyString,
  type: oneOf(TRANSACTION_TYPES),
  amountPaise: paise,
  description: stringOrNull,
  createdAt: isoUtc,
};
const pageShape: Record<keyof TransactionPage, Check> = {
  items: Array.isArray,
  nextCursor: stringOrNull,
};

/**
 * Fields the API sends that the contract does not declare, recorded rather
 * than ignored. userId is the caller's own id (the queries have no select);
 * clients never read it. Anything NOT listed here fails the suite.
 */
const KNOWN_ACCOUNT_EXTRAS = ['userId'];

/** Every way `body` departs from `shape`, as readable lines; [] means it conforms. */
function mismatches(body: unknown, shape: Record<string, Check>, knownExtras: readonly string[] = []): string[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return ['not an object'];
  const obj = body as Record<string, unknown>;
  const problems: string[] = [];
  for (const [key, check] of Object.entries(shape)) {
    if (!(key in obj)) problems.push(`missing ${key}`);
    else if (!check(obj[key])) problems.push(`${key}: unexpected ${JSON.stringify(obj[key])}`);
  }
  for (const key of Object.keys(obj)) {
    if (!(key in shape) && !knownExtras.includes(key)) problems.push(`undeclared ${key}`);
  }
  return problems;
}

async function makeUser(prefix: string) {
  const email = `${prefix}-${Date.now()}@e2e.neobank.test`;
  await axios.post('/api/auth/register', { email, password: 'Secret456!', fullName: `Contract ${prefix}` });
  const login = await axios.post('/api/auth/login', { email, password: 'Secret456!' }, ok);
  expect(login.status).toBe(200);
  return { headers: { Authorization: `Bearer ${login.data.accessToken}` } };
}

describe('API responses conform to @neobank/contracts', () => {
  let auth: { headers: { Authorization: string } };
  let savingsId: string;

  beforeAll(async () => {
    auth = await makeUser('contract');
    const savings = await axios.post('/api/accounts', { type: 'SAVINGS' }, { ...ok, ...auth });
    await axios.post('/api/accounts', { type: 'CURRENT' }, { ...ok, ...auth });
    savingsId = savings.data.id;

    // One deposit with a description, one without: the contract allows null.
    await axios.post(`/api/accounts/${savingsId}/deposit`, { amountPaise: 150000, description: 'first' }, { ...ok, ...auth });
    await axios.post(`/api/accounts/${savingsId}/deposit`, { amountPaise: 2500 }, { ...ok, ...auth });
  });

  it('GET /api/accounts: an array of Account', async () => {
    const res = await axios.get('/api/accounts', { ...ok, ...auth });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.data)).toBe(true);
    expect(res.data).toHaveLength(2);
    for (const account of res.data) {
      expect(mismatches(account, accountShape, KNOWN_ACCOUNT_EXTRAS)).toEqual([]);
    }
  });

  it('GET /api/accounts/:id: an Account, the same values as in the list', async () => {
    const list = await axios.get('/api/accounts', { ...ok, ...auth });
    const res = await axios.get(`/api/accounts/${savingsId}`, { ...ok, ...auth });

    expect(res.status).toBe(200);
    expect(mismatches(res.data, accountShape, KNOWN_ACCOUNT_EXTRAS)).toEqual([]);
    expect(res.data).toEqual(list.data.find((a: Account) => a.id === savingsId));
    // 150000 + 2500 paise, exact: the balance never passed through a float.
    expect(res.data.balancePaise).toBe('152500');
  });

  it('GET /api/accounts/:id/transactions: a TransactionPage of Transaction', async () => {
    const res = await axios.get(`/api/accounts/${savingsId}/transactions`, { ...ok, ...auth });

    expect(res.status).toBe(200);
    expect(mismatches(res.data, pageShape)).toEqual([]);
    expect(res.data.items).toHaveLength(2);
    for (const tx of res.data.items) {
      expect(mismatches(tx, transactionShape)).toEqual([]);
    }
    // Both branches of `string | null` occur on the wire, as the contract says.
    expect(res.data.items.map((t: Transaction) => t.description)).toEqual([null, 'first']);
  });

  it('nextCursor is a string while more pages remain, then null', async () => {
    const first = await axios.get(`/api/accounts/${savingsId}/transactions?limit=1`, { ...ok, ...auth });
    expect(mismatches(first.data, pageShape)).toEqual([]);
    expect(typeof first.data.nextCursor).toBe('string');

    const last = await axios.get(
      `/api/accounts/${savingsId}/transactions?limit=1&cursor=${encodeURIComponent(first.data.nextCursor)}`,
      { ...ok, ...auth },
    );
    expect(mismatches(last.data, pageShape)).toEqual([]);
    expect(last.data.nextCursor).toBeNull();
  });
});
