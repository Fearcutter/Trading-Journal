import type { ApexAccount, FeeKind } from '../types/apex-account';
import type { BusinessEntry, SubscriptionEntry } from '../types/business';

export type LedgerCategory = 'prop-fee' | 'subscription' | 'coaching' | 'other-expense' | 'payout' | 'other-income' | 'tax';

export interface LedgerItem {
  id: string;
  date: string;
  flow: 'in' | 'out' | 'tax';
  category: LedgerCategory;
  amount: number;
  /** e.g. "Eval fee · Lucid Flex 50K" or the note. */
  label: string;
  /** Came in from a funded account: edited there, not here. */
  source?: { accountId: string; label: string };
  /** The hand-entered entry behind this item. */
  entryId?: string;
}

export type YearChoice = number | 'all';

const FEE_LABEL: Record<FeeKind, string> = { eval: 'Eval fee', reset: 'Reset fee', activation: 'Activation fee', other: 'Fee' };

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Charge dates from the start up to today, before the stop date. A day past a month's end falls on its last day. */
export function subscriptionCharges(sub: SubscriptionEntry, today: string): string[] {
  const [y0, m0, d0] = sub.start.split('-').map(Number);
  const step = sub.every === 'year' ? 12 : 1;
  const out: string[] = [];
  for (let k = 0; k < 12 * 200; k += step) {
    const y = y0 + Math.floor((m0 - 1 + k) / 12);
    const m = ((m0 - 1 + k) % 12) + 1;
    const date = `${y}-${pad(m)}-${pad(Math.min(d0, daysIn(y, m)))}`;
    if (date > today || (sub.end && date >= sub.end)) break;
    out.push(date);
  }
  return out;
}

const accountName = (a: ApexAccount) => a.firmLabel || a.label;

/** Every dated money movement: hand-entered entries, subscription charges, and fees and payouts on firm-rule accounts. */
export function ledgerItems(entries: BusinessEntry[], accounts: ApexAccount[], today: string): LedgerItem[] {
  const items: LedgerItem[] = [];
  for (const e of entries) {
    const firm = 'firm' in e && e.firm ? ` · ${e.firm}` : '';
    switch (e.kind) {
      case 'expense':
        items.push({
          id: e.id, entryId: e.id, date: e.date, flow: 'out', amount: e.amount,
          category: e.category === 'other' ? 'other-expense' : e.category,
          label: (e.note || (e.category === 'prop-fee' ? 'Prop firm fee' : e.category === 'coaching' ? 'Coaching' : 'Expense')) + firm,
        });
        break;
      case 'income':
        items.push({
          id: e.id, entryId: e.id, date: e.date, flow: 'in', amount: e.amount,
          category: e.category === 'payout' ? 'payout' : 'other-income',
          label: (e.note || (e.category === 'payout' ? 'Payout' : 'Income')) + firm,
        });
        break;
      case 'tax-transfer':
        items.push({ id: e.id, entryId: e.id, date: e.date, flow: 'tax', category: 'tax', amount: e.amount, label: e.note || 'Set aside for tax' });
        break;
      case 'subscription':
        for (const date of subscriptionCharges(e, today)) {
          items.push({ id: `${e.id}:${date}`, entryId: e.id, date, flow: 'out', category: 'subscription', amount: e.amount, label: e.name });
        }
        break;
    }
  }
  for (const a of accounts) {
    // Old Apex accounts have no dated fees or payouts: their history is entered by hand
    if (!a.rules) continue;
    const source = { accountId: a.id, label: accountName(a) };
    for (const f of a.fees ?? []) {
      if (!(f.amount > 0)) continue;
      items.push({ id: `fee:${a.id}:${f.id}`, date: f.date, flow: 'out', category: 'prop-fee', amount: f.amount, label: `${FEE_LABEL[f.kind]} · ${source.label}`, source });
    }
    for (const p of a.payouts ?? []) {
      // Earlier payouts typed in as a count and total have no real date
      if (p.beforeTracking) continue;
      items.push({
        id: `payout:${a.id}:${p.id}`, date: p.date, flow: 'in', category: 'payout',
        amount: p.gross * a.rules.funded.split, label: `Payout · ${source.label}`, source,
      });
    }
  }
  return items.sort((x, y) => y.date.localeCompare(x.date));
}

export const inYear = (item: { date: string }, year: YearChoice) => year === 'all' || item.date.startsWith(`${year}-`);

export interface Totals {
  moneyIn: number;
  moneyOut: number;
  net: number;
  taxMoved: number;
}

export function totals(items: LedgerItem[], year: YearChoice): Totals {
  let moneyIn = 0, moneyOut = 0, taxMoved = 0;
  for (const i of items) {
    if (!inYear(i, year)) continue;
    if (i.flow === 'in') moneyIn += i.amount;
    else if (i.flow === 'out') moneyOut += i.amount;
    else taxMoved += i.amount;
  }
  return { moneyIn, moneyOut, net: moneyIn - moneyOut, taxMoved };
}

export interface MonthRow {
  /** YYYY-MM */
  month: string;
  moneyIn: number;
  propFees: number;
  subscriptions: number;
  coaching: number;
  other: number;
  net: number;
  /** Net added up from the first month shown. */
  running: number;
}

/** One row per month that has anything in it, oldest first. */
export function monthlySummary(items: LedgerItem[], year: YearChoice): MonthRow[] {
  const rows = new Map<string, MonthRow>();
  for (const i of items) {
    if (!inYear(i, year) || i.flow === 'tax') continue;
    const month = i.date.slice(0, 7);
    const r = rows.get(month) ?? { month, moneyIn: 0, propFees: 0, subscriptions: 0, coaching: 0, other: 0, net: 0, running: 0 };
    if (i.flow === 'in') r.moneyIn += i.amount;
    else if (i.category === 'prop-fee') r.propFees += i.amount;
    else if (i.category === 'subscription') r.subscriptions += i.amount;
    else if (i.category === 'coaching') r.coaching += i.amount;
    else r.other += i.amount;
    r.net += i.flow === 'in' ? i.amount : -i.amount;
    rows.set(month, r);
  }
  let running = 0;
  return [...rows.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map(r => ({ ...r, running: (running += r.net) }));
}

export interface TaxStatus {
  /** What should be set aside: the rate × each year's profit (a losing year owes nothing). */
  target: number;
  moved: number;
  behind: number;
}

export function taxStatus(items: LedgerItem[], rate: number, year: YearChoice): TaxStatus {
  const years = year === 'all' ? [...new Set(items.map(i => Number(i.date.slice(0, 4))))] : [year];
  const target = years.reduce((s, y) => s + rate * Math.max(0, totals(items, y).net), 0);
  const moved = totals(items, year).taxMoved;
  return { target, moved, behind: Math.max(0, target - moved) };
}
