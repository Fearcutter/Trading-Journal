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

describe('forecast from today', () => {
  it('an account a winning day from the payout goal is far likelier to get there than a fresh one', async () => {
    const { forecastAccount } = await import('./funded-forecast');
    const fresh = account('F');
    const close = account('F', { opening: { balance: 53500, floor: 51500 } });
    const odds = fresh.plan!.odds;
    const a = forecastAccount(fresh, trackAccount(fresh, [], new Set())!, odds, 3000)!;
    const b = forecastAccount(close, trackAccount(close, [], new Set())!, odds, 3000)!;
    expect(b.success.p).toBeGreaterThan(a.success.p);
    expect(a.success.p + a.failure.p + a.unfinished).toBeCloseTo(1, 9);
  });

  it('a fresh start state gives the same results as no start state', async () => {
    const { runFunded, makeWinChance } = await import('./ror-sim/engine');
    const { mulberry32 } = await import('./prop-ev');
    const acc = account('C');
    const ctx = { setup: LUCID_FLEX_50K, odds: acc.plan!.odds, win: makeWinChance(acc.plan!.odds) };
    const start = { balance: 50000, floor: 48000, high: 50000, locked: false, payoutsTaken: 0, cycleDays: 0, cycleProfit: 0, cycleBest: 0, cycleWins: 0 };
    for (let seed = 1; seed <= 20; seed++) {
      const x = runFunded(ctx, acc.plan!.strategy, acc.plan!.qualify, mulberry32(seed));
      const y = runFunded(ctx, acc.plan!.strategy, acc.plan!.qualify, mulberry32(seed), start);
      expect(y).toEqual(x);
    }
  });
});

describe('scorecard', () => {
  it('counts real pass, payout and blown rates only for settled accounts', async () => {
    const { realResults } = await import('./funded-scorecard');
    const list: ApexAccount[] = [
      account('F', { id: 'a', stage: 'eval', status: 'blown', fees: [{ id: 'f', date: '2026-11-01', kind: 'eval', amount: 100 }] }),
      account('F', { id: 'b', stage: 'eval', status: 'active' }),
      account('F', { id: 'c', passedOn: '2026-11-01', payouts: [{ id: 'p', date: '2026-11-10', gross: 1000 }] }),
      account('F', { id: 'd', passedOn: '2026-11-01', status: 'blown' }),
      account('F', { id: 'e' }),
    ];
    const r = realResults(list, new Map());
    expect(r.evalPass).toMatchObject({ k: 2, n: 3 });
    expect(r.evalsPending).toBe(1);
    expect(r.firstPayout).toMatchObject({ k: 1, n: 2 });
    expect(r.blownBeforePayout).toMatchObject({ k: 1, n: 2 });
    expect(r.fundedPending).toBe(1);
    // 1,000 × 90% kept − 100 fees, over 5 accounts
    expect(r.netPerAccount).toBeCloseTo(160);
  });
});
