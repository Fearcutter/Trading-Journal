import { describe, it, expect } from 'vitest';
import type { ApexAccount } from '../types/apex-account';
import type { Trade } from '../types/trade';
import { nextTrade, planFromSimulator } from './funded-plan';
import { trackAccount } from './funded-tracker';
import { LUCID_FLEX_50K } from './ror-sim/presets';

const account = (strategyId: 'A' | 'C' | 'F', over: Partial<ApexAccount> = {}): ApexAccount => ({
  id: 'acc', label: '#1', accountSize: 50000, drawdownType: 'eod', ruleSet: 'apex3', initialBalance: 50000,
  drawdownLimit: 2000, startingBalance: 50000, drawdownRemaining: 2000, payoutTarget: 500, status: 'active',
  payoutsCompleted: 0, totalPaidOut: 0, notes: '', createdAt: '', updatedAt: '',
  rules: LUCID_FLEX_50K, stage: 'funded', plan: planFromSimulator(strategyId), ...over,
});
let n = 0;
const trade = (date: string, dollarPL: number): Trade => ({
  id: `t${n++}`, date, time: '09:30', instrument: 'NQ', direction: 'long', entry: 1, stopLoss: 0, takeProfit: 2,
  exitPrice: 2, contracts: 1, result: 'win', pointsPL: 0, dollarPL, riskReward: 1, setupType: '', confluences: [],
  confluencesAgainst: [], emotionBefore: '', emotionAfter: '', grade: '', preTradeNotes: '', postTradeNotes: '',
  setupScreenshot: '', resultScreenshot: '', tags: [], accountIds: ['acc'], createdAt: '', updatedAt: '',
});
const next = (acc: ApexAccount, trades: Trade[]) => nextTrade(acc, trackAccount(acc, trades, new Set())!)!;

describe("the plan's next trade", () => {
  it('C: one big trade, then smaller after the first win', () => {
    expect(next(account('C'), []).risk).toBe(2000);
    expect(next(account('C'), [trade('2026-11-02', 2000)]).risk).toBe(500);
  });

  it('switches to the qualifying trade once the payout goal balance is reached', () => {
    const t = next(account('A'), [trade('2026-11-02', 2000), trade('2026-11-03', 2000)]);
    expect(t.risk).toBe(150);
    expect(t.phase).toMatch(/qualifying/);
  });

  it('F: the same trade throughout', () => {
    const t = next(account('F'), [trade('2026-11-02', 2000), trade('2026-11-03', 2000)]);
    expect(t.risk).toBe(500);
    expect(t.contracts).toBe(1);
  });

  it('evaluation uses the evaluation plan', () => {
    expect(next(account('A', { stage: 'eval' }), []).risk).toBe(1000);
  });
});
