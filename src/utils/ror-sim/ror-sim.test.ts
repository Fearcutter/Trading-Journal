import { describe, it, expect } from 'vitest';
import { mulberry32 } from '../prop-ev';
import { SimAccount } from './account';
import { breakEven, calibrateTheta, estimateWinRate, hitChance } from './price-path';
import { makeWinChance, runEval, runFunded, simulateLifecycle, targetBalance, tradeCost } from './engine';
import { exactEvalPass } from './exact';
import { allInTrade } from './all-in';
import { allInPlans, budgetRun } from './compare';
import { summarize } from './summary';
import { DEFAULT_EVAL_PLAN, DEFAULT_ODDS, DEFAULT_QUALIFY, DEFAULT_STRATEGIES, LUCID_FLEX_50K } from './presets';
import type { SimInputs, SimSetup, TradePlan } from './types';

const eodRule = { amount: 2000, type: 'eod_trailing' as const, lockAboveStart: 100 };
const onePerDay: TradePlan = { ...DEFAULT_EVAL_PLAN, maxTradesPerDay: 1, extraChance: 0 };
const inputs = (over: Partial<SimInputs> = {}): SimInputs => ({
  setup: LUCID_FLEX_50K, odds: DEFAULT_ODDS, evalPlan: DEFAULT_EVAL_PLAN, qualify: DEFAULT_QUALIFY,
  strategies: DEFAULT_STRATEGIES, runs: 2000, seed: 7, budget: 1000, ...over,
});

describe('end-of-day trailing drawdown', () => {
  it('+$2,000 then -$2,000 the same day survives, and the floor stays at $48,000', () => {
    const a = new SimAccount(50000, eodRule, 'intraday');
    expect(a.trade(2000)).toBe(false);
    expect(a.balance).toBe(52000);
    expect(a.floor).toBe(48000);
    expect(a.room).toBe(4000);
    expect(a.trade(-2000)).toBe(false);
    a.close();
    expect(a.balance).toBe(50000);
    expect(a.floor).toBe(48000);
  });

  it('a close at $52,000 moves the floor to $50,000, and a $2,000 loss then breaks it', () => {
    const a = new SimAccount(50000, eodRule, 'intraday');
    a.trade(2000);
    a.close();
    expect(a.floor).toBe(50000);
    expect(a.trade(-2000)).toBe(true);
  });

  it('close-only mode lets a dip below the floor survive if the day closes above it', () => {
    const a = new SimAccount(50000, eodRule, 'close');
    expect(a.trade(-2500)).toBe(false);
    a.trade(1000);
    expect(a.close()).toBe(false);
    const b = new SimAccount(50000, eodRule, 'intraday');
    expect(b.trade(-2500)).toBe(true);
  });

  it('locks at $50,100', () => {
    const a = new SimAccount(50000, eodRule, 'intraday');
    a.trade(2500);
    a.close();
    expect(a.floor).toBe(50100);
    expect(a.locked).toBe(true);
    a.trade(1000);
    a.close();
    expect(a.floor).toBe(50100);
  });
});

describe('price-path model', () => {
  it('no drift gives the break-even rate', () => {
    expect(hitChance(1, 0)).toBeCloseTo(0.5);
    expect(hitChance(0.15, 0)).toBeCloseTo(1 / 1.15);
  });
  it('recovers the 1:1 win rate it was calibrated to', () => {
    expect(hitChance(1, calibrateTheta(0.65, 1))).toBeCloseTo(0.65, 6);
    expect(hitChance(2, calibrateTheta(0.45, 2))).toBeCloseTo(0.45, 6);
  });
  it('$1,000 stop and $150 target needs 87% to break even, and the estimate sits above it with an edge', () => {
    expect(breakEven(1000, 150)).toBeCloseTo(0.8696, 4);
    const est = estimateWinRate(0.65, 1, 1000, 150);
    expect(est).toBeGreaterThan(0.8696);
    expect(est).toBeLessThan(1);
    expect(estimateWinRate(0.65, 1, 150, 150)).toBe(0.65);
  });
});

describe('evaluation', () => {
  it('best-day rule: target hit with one big day keeps the account trading', () => {
    const setup: SimSetup = { ...LUCID_FLEX_50K, eval: { ...LUCID_FLEX_50K.eval, profitTarget: 3000, consistencyPct: 40, minDays: 1 } };
    // One trade a day of $2,000 reward, all wins: day 2 is $4,000 profit with a 50% best day, day 3 passes
    const plan: TradePlan = { ...onePerDay, risk: 2000, reward: 2000, winRate: 1 };
    const ctx = { setup, odds: DEFAULT_ODDS, win: makeWinChance(DEFAULT_ODDS) };
    expect(runEval(ctx, plan, mulberry32(1))).toMatchObject({ end: 'passed', days: 3 });
  });

  it('Monte Carlo agrees with the exact calculation', () => {
    const exact = exactEvalPass(LUCID_FLEX_50K, onePerDay, 0.65, 0)!;
    expect(exact.pass + exact.fail + exact.unfinished).toBeCloseTo(1, 9);
    const r = summarize(inputs({ runs: 10000, evalPlan: onePerDay }), DEFAULT_STRATEGIES[1]);
    expect(exact.pass).toBeGreaterThanOrEqual(r.eval.pass.lo - 0.005);
    expect(exact.pass).toBeLessThanOrEqual(r.eval.pass.hi + 0.005);
  });
});

describe('funded account and payouts', () => {
  it('half-of-profit rule: $4,000 profit is needed for the full $2,000', () => {
    expect(targetBalance(LUCID_FLEX_50K, 50100, 0)).toBe(54000);
  });

  it('every trade wins: five $2,000 payouts, each lowering the balance', () => {
    const always = { ...DEFAULT_QUALIFY, winRate: 1 };
    const s = { ...DEFAULT_STRATEGIES[1], build: { ...DEFAULT_STRATEGIES[1].build, winRate: 1 }, afterPayout: { ...DEFAULT_STRATEGIES[1].afterPayout, winRate: 1 } };
    const run = runFunded({ setup: LUCID_FLEX_50K, odds: DEFAULT_ODDS, win: makeWinChance(DEFAULT_ODDS) }, s, always, mulberry32(3));
    expect(run.end).toBe('finished');
    expect(run.payouts).toHaveLength(5);
    expect(run.payouts[0].gross).toBe(2000);
    expect(run.payouts[0].net).toBe(1800);
    expect(run.payouts[0].balanceAfter).toBeLessThan(54500);
    expect(run.payouts[0].roomAfter).toBe(run.payouts[0].balanceAfter - 50100);
  });

  it('fixed size keeps the same trade through the qualifying days', () => {
    const f = DEFAULT_STRATEGIES.find(s => s.id === 'F')!;
    const s = { ...f, build: { ...f.build, maxTradesPerDay: 1, winRate: 1 } };
    // A qualifying trade that always loses: a fixed strategy never uses it
    const neverQualify = { ...DEFAULT_QUALIFY, winRate: 0 };
    const run = runFunded({ setup: LUCID_FLEX_50K, odds: DEFAULT_ODDS, win: makeWinChance(DEFAULT_ODDS) }, s, neverQualify, mulberry32(4));
    expect(run.end).toBe('finished');
    // $4,000 at $500 a day = 8 days to the first payout
    expect(run.payouts[0].day).toBe(8);
    expect(run.payouts[0].gross).toBe(2000);
  });

  it('a lifecycle that never pays counts only fees, never the balance', () => {
    const lose = { ...onePerDay, winRate: 0 };
    const life = simulateLifecycle(LUCID_FLEX_50K, DEFAULT_ODDS, lose, DEFAULT_QUALIFY, DEFAULT_STRATEGIES[0], mulberry32(1));
    expect(life.evalEnd).toBe('failed');
    expect(life.net).toBe(-112);
  });
});

describe('summaries', () => {
  it('same seed, same results', () => {
    const a = summarize(inputs({ runs: 500 }), DEFAULT_STRATEGIES[0]);
    const b = summarize(inputs({ runs: 500 }), DEFAULT_STRATEGIES[0]);
    expect(a.money.perEval.mean).toBe(b.money.perEval.mean);
  });

  it('a coin flip at 1:1 with costs loses money', () => {
    const odds = { ...DEFAULT_ODDS, winRate: 0.5, commissionPerContract: 4 };
    const r = summarize(inputs({ runs: 3000, odds }), DEFAULT_STRATEGIES[1]);
    expect(r.money.perEval.mean).toBeLessThan(0);
  });

  it('costs scale with contracts', () => {
    expect(tradeCost(2000, { ...DEFAULT_ODDS, commissionPerContract: 4 })).toBe(16);
  });
});

describe('coin flip and all-in sizing', () => {
  const coin = { ...DEFAULT_ODDS, coinFlip: true, commissionPerContract: 5, riskPerContract: 500 };

  it('a coin flip wins risk ÷ (risk + target), with no costs', () => {
    const win = makeWinChance(coin);
    expect(win({ risk: 2000, reward: 1000, winRate: 0.9 })).toBeCloseTo(2 / 3, 10);
    expect(tradeCost(2000, coin)).toBe(0);
  });

  it('Lucid Flex 50K evaluation: risk $2,000 for $1,200, $1,200, then $600; nothing once the target is reached', () => {
    const st = (remaining: number) => allInTrade(LUCID_FLEX_50K, coin, { stage: 'eval', room: 2000, remaining, cycleProfit: 0 });
    expect(st(3000)).toEqual({ risk: 2000, reward: 1200 });
    expect(st(1800)).toEqual({ risk: 2000, reward: 1200 });
    expect(st(600)).toEqual({ risk: 2000, reward: 600 });
    expect(st(0)).toBeNull();
  });

  it('the contract limit, the daily loss limit and your own max target cap the trade', () => {
    const small = { ...coin, riskPerContract: 300 };
    expect(allInTrade(LUCID_FLEX_50K, small, { stage: 'eval', room: 2000, remaining: 3000, cycleProfit: 0 })?.risk).toBe(1200);
    const dll: SimSetup = { ...LUCID_FLEX_50K, eval: { ...LUCID_FLEX_50K.eval, dailyLossLimit: 1000 } };
    expect(allInTrade(dll, coin, { stage: 'eval', room: 2000, remaining: 3000, cycleProfit: 0 })?.risk).toBe(1000);
    expect(allInTrade(LUCID_FLEX_50K, coin, { stage: 'eval', room: 2000, remaining: 3000, cycleProfit: 0 }, 1000)?.reward).toBe(1000);
  });

  it('Lucid Flex 50K funded: $3,400 on day 1, leaving $150 for each of the 4 days still needed, then $150 a day', () => {
    expect(allInTrade(LUCID_FLEX_50K, coin, { stage: 'build', room: 2000, remaining: 4000, cycleProfit: 0, qualifyingDays: 0 })).toEqual({ risk: 2000, reward: 3400 });
    expect(allInTrade(LUCID_FLEX_50K, coin, { stage: 'build', room: 2000, remaining: 600, cycleProfit: 3400, qualifyingDays: 1 })).toEqual({ risk: 2000, reward: 150 });
    expect(allInTrade(LUCID_FLEX_50K, coin, { stage: 'build', room: 2000, remaining: 450, cycleProfit: 3550, qualifyingDays: 2 })).toEqual({ risk: 2000, reward: 150 });
  });

  it('qualifying days aim for the minimum qualifying day', () => {
    expect(allInTrade(LUCID_FLEX_50K, coin, { stage: 'qualify', room: 2000, remaining: 0, cycleProfit: 4000 })).toEqual({ risk: 2000, reward: 150 });
  });

  it('the all-in evaluation passes about as often as all three trades winning', () => {
    const plan: TradePlan = { ...onePerDay, allIn: true };
    const rand = mulberry32(3);
    const ctx = { setup: LUCID_FLEX_50K, odds: coin, win: makeWinChance(coin) };
    let passed = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) if (runEval(ctx, plan, rand).end === 'passed') passed++;
    const exact = (2000 / 3200) * (2000 / 3200) * (2000 / 2600);
    expect(passed / n).toBeCloseTo(exact, 1);
  });

  it('plan G plays a funded account through to payouts', () => {
    const g = DEFAULT_STRATEGIES.find(s => s.id === 'G')!;
    const r = summarize(inputs({ odds: coin, evalPlan: { ...onePerDay, allIn: true }, runs: 2000 }), g);
    expect(r.eval.pass.p).toBeGreaterThan(0.25);
    expect(r.eval.pass.p).toBeLessThan(0.35);
    expect(r.funded.atLeast[0].p).toBeGreaterThan(0);
  });

  it('an instant account skips the evaluation', () => {
    const instant: SimSetup = { ...LUCID_FLEX_50K, instant: true };
    const g = DEFAULT_STRATEGIES.find(s => s.id === 'G')!;
    const life = simulateLifecycle(instant, coin, onePerDay, DEFAULT_QUALIFY, g, mulberry32(1));
    expect(life.evalEnd).toBe('passed');
    expect(life.evalTrades).toBe(0);
  });
});

describe('spending a budget on one plan', () => {
  const coin = { ...DEFAULT_ODDS, coinFlip: true, riskPerContract: 500 };
  const { evalPlan, strategy } = allInPlans(null);

  it('never spends more than the budget, and a budget below the price buys nothing', () => {
    expect(budgetRun(LUCID_FLEX_50K, coin, evalPlan, strategy, 100, 100, 1)).toBeNull();
    const r = budgetRun(LUCID_FLEX_50K, coin, evalPlan, strategy, 1000, 2000, 1)!;
    expect(r.p10).toBeGreaterThanOrEqual(-1000);
    expect(r.avgAccounts).toBeGreaterThan(1);
    expect(r.avgAccounts).toBeLessThanOrEqual(Math.floor(1000 / 112));
  });
});
