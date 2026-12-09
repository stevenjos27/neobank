import type { Transaction } from '@neobank/contracts';
import { describeTransaction, formatIstDateTime } from './transaction-format';

const tx = (overrides: Partial<Transaction>): Transaction => ({
  id: 't1',
  accountId: 'a1',
  type: 'DEPOSIT',
  amountPaise: '5000000',
  description: null,
  createdAt: '2026-10-01T04:00:00.000Z', // 09:30 IST
  ...overrides,
});

describe('formatIstDateTime', () => {
  it.each<[string, string, string]>([
    ['UTC morning, same IST day', '2026-10-01T04:00:00.000Z', '1 Oct 2026, 09:30'],
    ['UTC evening crosses IST midnight', '2026-10-01T18:45:00.000Z', '2 Oct 2026, 00:15'],
    ['crosses the year boundary', '2026-12-31T19:00:00.000Z', '1 Jan 2027, 00:30'],
    ['pads single-digit hour and minute', '2026-03-05T00:35:00.000Z', '5 Mar 2026, 06:05'],
  ])('%s: %s → %s', (_label, iso, expected) => {
    expect(formatIstDateTime(iso)).toBe(expected);
  });

  it('an unparseable timestamp gives an empty string, not a crash', () => {
    expect(formatIstDateTime('not a date')).toBe('');
  });
});

describe('describeTransaction', () => {
  it.each<[Transaction['type'], string, boolean, string]>([
    ['DEPOSIT', '+', true, 'Deposit'],
    ['TRANSFER_IN', '+', true, 'Transfer in'],
    ['WITHDRAWAL', '−', false, 'Withdrawal'],
    ['TRANSFER_OUT', '−', false, 'Transfer out'],
  ])('%s → sign %s', (type, sign, isCredit, typeLabel) => {
    const line = describeTransaction(tx({ type }));

    expect(line.amount).toBe(`${sign}₹50,000.00`);
    expect(line.isCredit).toBe(isCredit);
    expect(line.subtitle).toBe(`${typeLabel} · 1 Oct 2026, 09:30`);
  });

  it('debits use the typographic minus (U+2212), as the web ledger does', () => {
    expect(describeTransaction(tx({ type: 'WITHDRAWAL' })).amount.startsWith('\u2212')).toBe(true);
  });

  it('uses the description as the title when there is one', () => {
    expect(describeTransaction(tx({ description: 'Salary October' })).title).toBe('Salary October');
  });

  it.each<[string, string | null]>([
    ['no description', null],
    ['a description of only spaces', '   '],
  ])('%s → falls back to the type', (_label, description) => {
    expect(describeTransaction(tx({ description })).title).toBe('Deposit');
  });

  it('reads as one sentence to screen readers', () => {
    expect(describeTransaction(tx({ description: 'Salary October' })).accessibilityLabel).toBe(
      'Salary October, credit of ₹50,000.00, 1 Oct 2026, 09:30',
    );
  });
});
