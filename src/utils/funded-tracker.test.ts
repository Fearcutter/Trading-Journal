import { describe, it, expect } from 'vitest';
import type { ApexAccount } from '../types/apex-account';
import type { Trade } from '../types/trade';
import { accountTradePL, accountTrades, trackAccount, type EvalProgress, type FundedProgress } from './funded-tracker';
import { computeCurrentCycle } from './apex-payout';
import { LUCID_FLEX_50K } from './ror-sim/presets';

const account = (over: Partial<ApexAccount> = {}): ApexAccount => ({
  id: 'acc', label: '#1', accountSize: 50000, drawdownType: 'eod', ruleSet: 'apex3', initialBalance: 50000,
  drawdownLimit: 2000, startingBalance: 50000, drawdownRemaining: 2000, payoutTarget: 500, status: 'active',
  payoutsCompleted: 0, totalPaidOut: 0, notes: '', createdAt: '', updatedAt: '',
  rules: LUCID_FLEX_50K, stage: 'funded', ...over,
});

let n = 0;
const trade = (date: string, dollarPL: number, over: Partial<Trade> = {}): Trade => ({
  id: `t${n++}`, date, time: '09:30', instrument: 'NQ', direction: 'long', entry: 1, stopLoss: 0, takeProfit: 2,
  exitPrice: 2, contracts: 1, result: dollarPL > 0 ? 'win' : 'loss', pointsPL: 0, dollarPL, riskReward: 1,
  setupType: '', confluences: [], confluencesAgainst: [], emotionBefore: '', emotionAfter: '', grade: '',
  preTradeNotes: '', postTradeNotes: '', setupScreenshot: '', resultScreenshot: '', tags: [],
  accountIds: ['acc'], createdAt: '', updatedAt: '', ...over,
});

const live = new Set(['live-1']);

describe('which trades count on an account', () => {
  it('counts trades outside sessions and in live sessions, never backtests or potential trades', () => {
    const list = [
      trade('2026-11-02', 100),
      trade('2026-11-02', 100, { sessionId: 'live-1' }),
      trade('2026-11-02', 100, { sessionId: 'backtest-1' }),
      trade('2026-11-02', 100, { potential: true }),
      trade('2026-11-02', 100, { accountIds: ['other'] }),
    ];
    expect(accountTrades(account(), list, live)).toHaveLength(2);
  });

  it('old Apex accounts now count live session trades too', () => {
    const old = account({ rules: undefined });
    const list = [trade('2026-11-02', 300), trade('2026-11-03', 200, { sessionId: 'live-1' })];
    expect(computeCurrentCycle(old, list, live).totalProfit).toBe(500);
    expect(computeCurrentCycle(old, list).totalProfit).toBe(300);
  });

  it('copy size scales the result, and an exact amount wins', () => {
    const t = trade('2026-11-02', 400, { accountPL: { acc: 150 } });
    expect(accountTradePL(trade('2026-11-02', 400), account({ copySize: 0.5 }))).toBe(200);
    expect(accountTradePL(t, account({ copySize: 0.5 }))).toBe(150);
  });
});

describe('evaluation progress', () => {
  it('needs the target, the days and the best-day rule', () => {
    const acc = account({ stage: 'eval' });
    const one = trackAccount(acc, [trade('2026-11-02', 3000)], live) as EvalProgress;
    expect(one.profit).toBe(3000);
    // One $3,000 day is 100% of profit: fails the 40% rule and the 2-day minimum
    expect(one.needs).toHaveLength(2);
    const spread = trackAccount(acc, [
      trade('2026-11-02', 1000), trade('2026-11-03', 1000), trade('2026-11-04', 1000),
    ], live) as EvalProgress;
    expect(spread.needs).toEqual([]);
  });
});

describe('funded progress', () => {
  it('end-of-day floor: +$2,000 then -$2,000 the same day survives', () => {
    const t = trackAccount(account(), [
      trade('2026-11-02', 2000, { time: '09:30' }), trade('2026-11-02', -2000, { time: '11:00' }),
    ], live) as FundedProgress;
    expect(t.touchedFloor).toBeNull();
    expect(t.balance).toBe(50000);
    expect(t.floor).toBe(48000);
  });

  it('a loss through the floor is flagged', () => {
    const t = trackAccount(account(), [trade('2026-11-02', -2000)], live) as FundedProgress;
    expect(t.touchedFloor).toBe('2026-11-02');
  });

  it('a payout lowers the balance and starts a new cycle', () => {
    const days = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'].map(d => trade(d, 800));
    const before = trackAccount(account(), days, live) as FundedProgress;
    expect(before.balance).toBe(54000);
    expect(before.cycleQualifyingDays).toBe(5);
    expect(before.available).toBe(2000);
    expect(before.needs).toEqual([]);

    const after = trackAccount(account({ payouts: [{ id: 'p', date: '2026-11-06', gross: 2000 }] }),
      [...days, trade('2026-11-09', 200)], live) as FundedProgress;
    expect(after.balance).toBe(52200);
    expect(after.payoutsTaken).toBe(1);
    expect(after.netPaid).toBe(1800);
    expect(after.cycleQualifyingDays).toBe(1);
    expect(after.cycleProfit).toBe(200);
  });

  it('only funded trades count once the evaluation was passed', () => {
    const t = trackAccount(account({ passedOn: '2026-11-03' }), [
      trade('2026-11-03', 3000), trade('2026-11-04', 500),
    ], live) as FundedProgress;
    expect(t.balance).toBe(50500);
  });

  it('tracking can start part-way with an opening balance and floor', () => {
    const t = trackAccount(account({ opening: { balance: 51500, floor: 49500 } }), [trade('2026-11-02', 500)], live) as FundedProgress;
    expect(t.balance).toBe(52000);
    // The end-of-day close at $52,000 trails the floor to $50,000, then it locks at $50,100 only above that
    expect(t.floor).toBe(50000);
  });
});
