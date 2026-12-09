import type { Transaction } from "@neobank/contracts";
import { formatPaise } from "@neobank/utils";

/**
 * How one ledger row reads. Same rules as the web ledger
 * (apps/web/src/app/accounts/[id]/transaction-ledger.tsx): amounts arrive
 * positive and the TYPE decides the direction.
 */
const CREDIT_TYPES: ReadonlySet<Transaction['type']> = new Set(['TRANSFER_IN', 'DEPOSIT']);

const TYPE_LABEL: Record<Transaction['type'], string> = {
  DEPOSIT: 'Deposit',
  WITHDRAWAL: 'Withdrawal',
  TRANSFER_IN: 'Transfer in',
  TRANSFER_OUT: 'Transfer out',
};

/** India has one time zone and no daylight saving: always UTC+05:30. */
export const IST_OFFSET_MINUTES = 330;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "1 Oct 2026, 09:30", in IST, whatever time zone the phone (or the CI
 * machine running the tests) is set to. Built by hand, without Intl, for
 * the same reason as formatPaise: identical output on Node, Hermes iOS
 * and Hermes Android.
 */
export function formatIstDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const ist = new Date(ms + IST_OFFSET_MINUTES * 60_000);
  const hh = String(ist.getUTCHours()).padStart(2, '0');
  const mm = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]} ${ist.getUTCFullYear()}, ${hh}:${mm}`;
}

export interface TransactionLine {
  title: string;
  subtitle: string;
  amount: string;
  isCredit: boolean;
  accessibilityLabel: string;
}

export function describeTransaction(tx: Transaction): TransactionLine {
  const isCredit = CREDIT_TYPES.has(tx.type);
  const money = formatPaise(tx.amountPaise);
  const typeLabel = TYPE_LABEL[tx.type];
  const title = tx.description?.trim() || typeLabel;
  const when = formatIstDateTime(tx.createdAt);

  return {
    title,
    subtitle: `${typeLabel} · ${when}`,
    amount: `${isCredit ? '+' : '−'}${money}`,
    isCredit,
    accessibilityLabel: `${title}, ${isCredit ? 'credit' : 'devit'} of ${money}, ${when}`,
  };
}
