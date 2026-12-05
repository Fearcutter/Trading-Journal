import { describe, it, expect } from 'vitest';
import type { ApexAccount } from '../types/apex-account';
import type { BusinessEntry } from '../types/business';
import { LUCID_FLEX_50K } from './ror-sim/presets';
import { ledgerItems, monthlySummary, subscriptionCharges, taxStatus, totals } from './business-ledger';

const base = { createdAt: '', updatedAt: '' };
const account = (over: Partial<ApexAccount> = {}): ApexAccount => ({
  id: 'acc', label: '#1', accountSize: 50000, drawdownType: 'eod', ruleSet: 'apex3', initialBalance: 50000,
  drawdownLimit: 2000, startingBalance: 50000, drawdownRemaining: 2000, payoutTarget: 500, status: 'active',
  payoutsCompleted: 0, totalPaidOut: 0, notes: '', createdAt: '', updatedAt: '',
  rules: LUCID_FLEX_50K, firmLabel: 'Lucid Flex 50K', stage: 'funded', ...over,
});

describe('items from Funded Accounts', () => {
  it('fees are expenses and payouts are income after the split', () => {
    const acc = account({
      fees: [{ id: 'f1', date: '2026-11-02', kind: 'eval', amount: 112 }, { id: 'f2', date: '2026-11-10', kind: 'activation', amount: 0 }],
      payouts: [{ id: 'p1', date: '2026-11-20', gross: 2000 }],
    });
    const items = ledgerItems([], [acc], '2026-12-05');
    const fee = items.find(i => i.id === 'fee:acc:f1')!;
    expect(fee).toMatchObject({ flow: 'out', category: 'prop-fee', amount: 112, date: '2026-11-02' });
    expect(fee.source).toEqual({ accountId: 'acc', label: 'Lucid Flex 50K' });
    // $0 fees are left out
    expect(items.some(i => i.id === 'fee:acc:f2')).toBe(false);
    const payout = items.find(i => i.id === 'payout:acc:p1')!;
    expect(payout).toMatchObject({ flow: 'in', category: 'payout', amount: 2000 * LUCID_FLEX_50K.funded.split });
  });

  it('old Apex accounts and undated earlier payouts are left out', () => {
    const old = account({ id: 'old', rules: undefined, totalPaidOut: 5000, payouts: [{ id: 'p', date: '2026-11-01', gross: 900 }] });
    const converted = account({ payouts: [{ id: 'e', date: '2026-11-01', gross: 3000, beforeTracking: true }] });
    expect(ledgerItems([], [old, converted], '2026-12-05')).toEqual([]);
  });
});

describe('subscriptions', () => {
  const sub = (over: Partial<Extract<BusinessEntry, { kind: 'subscription' }>> = {}) => ({
    ...base, id: 's', kind: 'subscription' as const, name: 'TradingView', amount: 30, every: 'month' as const, start: '2026-01-31', ...over,
  });

  it('a monthly charge on the 31st falls on the last day of shorter months, up to today', () => {
    expect(subscriptionCharges(sub(), '2026-04-15')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
  });

  it('stops on the stop date', () => {
    expect(subscriptionCharges(sub({ start: '2026-01-10', end: '2026-03-10' }), '2026-12-05')).toEqual(['2026-01-10', '2026-02-10']);
  });

  it('yearly charges', () => {
    expect(subscriptionCharges(sub({ every: 'year', start: '2024-02-29' }), '2026-12-05')).toEqual(['2024-02-29', '2025-02-28', '2026-02-28']);
  });

  it('nothing before the start date', () => {
    expect(subscriptionCharges(sub({ start: '2027-01-01' }), '2026-12-05')).toEqual([]);
  });
});

const entries: BusinessEntry[] = [
  { ...base, id: 'e1', kind: 'expense', date: '2025-12-15', category: 'coaching', amount: 500, note: '' },
  { ...base, id: 'e2', kind: 'expense', date: '2026-01-05', category: 'prop-fee', amount: 100, firm: 'Apex', note: '' },
  { ...base, id: 'i1', kind: 'income', date: '2026-01-20', category: 'payout', amount: 1800, firm: 'Apex', note: '' },
  { ...base, id: 't1', kind: 'tax-transfer', date: '2026-01-21', amount: 300, note: '' },
  { ...base, id: 's1', kind: 'subscription', name: 'TV', amount: 50, every: 'month', start: '2026-01-01', end: '2026-03-01' },
  { ...base, id: 'cfg', kind: 'settings', taxRate: 0.3 },
];

describe('totals and months', () => {
  const items = ledgerItems(entries, [], '2026-12-05');

  it('a tax transfer is not an expense', () => {
    expect(totals(items, 2026)).toEqual({ moneyIn: 1800, moneyOut: 200, net: 1600, taxMoved: 300 });
  });

  it('filters by year, or all time', () => {
    expect(totals(items, 2025).net).toBe(-500);
    expect(totals(items, 'all').net).toBe(1100);
  });

  it('month rows with a running total', () => {
    const rows = monthlySummary(items, 'all');
    expect(rows.map(r => r.month)).toEqual(['2025-12', '2026-01', '2026-02']);
    expect(rows[1]).toMatchObject({ moneyIn: 1800, propFees: 100, subscriptions: 50, coaching: 0, other: 0, net: 1650, running: 1150 });
    expect(rows[2].running).toBe(1100);
  });
});

describe('tax', () => {
  const items = ledgerItems(entries, [], '2026-12-05');

  it('rate × the year\'s profit, never below zero', () => {
    expect(taxStatus(items, 0.3, 2026)).toEqual({ target: 480, moved: 300, behind: 180 });
    expect(taxStatus(items, 0.3, 2025)).toEqual({ target: 0, moved: 0, behind: 0 });
  });

  it('all time adds up each year on its own', () => {
    // A losing 2025 doesn't reduce what 2026 owes
    expect(taxStatus(items, 0.3, 'all').target).toBe(480);
  });
});
