/** Hand-entered entries on the Business page. Prop firm fees and payouts also come in from Funded Accounts. */

export type ExpenseCategory = 'prop-fee' | 'coaching' | 'other';
export type IncomeCategory = 'payout' | 'other';

interface EntryBase {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseEntry extends EntryBase {
  kind: 'expense';
  date: string;
  category: ExpenseCategory;
  amount: number;
  /** Firm name, for prop fees entered by hand. */
  firm?: string;
  note: string;
}

export interface IncomeEntry extends EntryBase {
  kind: 'income';
  date: string;
  category: IncomeCategory;
  /** What you kept (after the firm's split). */
  amount: number;
  firm?: string;
  note: string;
}

export interface SubscriptionEntry extends EntryBase {
  kind: 'subscription';
  name: string;
  amount: number;
  every: 'month' | 'year';
  /** First charge date (YYYY-MM-DD); later charges fall on the same day of the month. */
  start: string;
  /** Stopped on: no charges on or after this date. */
  end?: string;
}

export interface TaxTransferEntry extends EntryBase {
  kind: 'tax-transfer';
  date: string;
  amount: number;
  note: string;
}

export interface BusinessSettingsEntry extends EntryBase {
  kind: 'settings';
  /** Share of each year's profit to set aside for tax (0.3 = 30%). */
  taxRate: number;
}

export type BusinessEntry = ExpenseEntry | IncomeEntry | SubscriptionEntry | TaxTransferEntry | BusinessSettingsEntry;

export const DEFAULT_TAX_RATE = 0.3;
