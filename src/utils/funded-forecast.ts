import type { ApexAccount } from '../types/apex-account';
import type { Trade } from '../types/trade';
import { edgeStats, mulberry32, tradesToDays, wilsonInterval } from './prop-ev';
import type { TrackedAccount } from './funded-tracker';
import { makeWinChance, runEval, runFunded, type Ctx } from './ror-sim/engine';
import type { Odds } from './ror-sim/types';

export interface LiveOdds {
  odds: Odds;
  /** Trades the win rate was measured from. */
  trades: number;
  winRateLow: number;
  winRateHigh: number;
}

/**
 * Win rate and reward:risk from real trades (R multiples), on top of the plan's contract and cost settings.
 * Null when no trade has a stop to measure R from.
 */
export function liveOdds(trades: Trade[], base: Odds): LiveOdds | null {
  const { days, used } = tradesToDays(trades);
  if (used === 0) return null;
  const stats = edgeStats(days.flat());
  const rewardRisk = stats.avgLossR > 0 && stats.avgWinR > 0 ? stats.avgWinR / stats.avgLossR : 1;
  // Measured the same way as the simulator's "Use my journal stats"
  return {
    odds: { ...base, winRate: stats.winRate, rewardRisk },
    trades: used, winRateLow: stats.winRateLow, winRateHigh: stats.winRateHigh,
  };
}

export interface Chance {
  p: number;
  lo: number;
  hi: number;
}

export interface Forecast {
  stage: 'eval' | 'funded';
  runs: number;
  /** Eval: passes. Funded: reaches the next payout. */
  success: Chance;
  /** Eval: fails. Funded: blown before the next payout. */
  failure: Chance;
  /** Still going at the simulator's day limit. */
  unfinished: number;
  /** Among the successes: average trading days and trades from today. */
  avgDays: number | null;
  avgTrades: number | null;
}

const chance = (k: number, n: number): Chance => {
  const [lo, hi] = wilsonInterval(k, n);
  return { p: n ? k / n : 0, lo, hi };
};

/** Plays the account forward from where it stands, with its plan, many times over. */
export function forecastAccount(account: ApexAccount, tracked: TrackedAccount, odds: Odds, runs = 4000, seed = 1): Forecast | null {
  const plan = account.plan;
  const rules = account.rules;
  if (!plan || !rules || account.status !== 'active') return null;
  if (tracked.stage === 'funded' && tracked.finished) return null;
  const rand = mulberry32(seed);
  const ctx: Ctx = { setup: rules, odds, win: makeWinChance(odds) };
  let ok = 0, bad = 0, days = 0, trades = 0;

  if (tracked.stage === 'eval') {
    const start = {
      balance: tracked.balance, floor: tracked.floor, high: tracked.high, locked: tracked.locked,
      bestDay: tracked.bestDay, daysTraded: tracked.daysTraded,
    };
    for (let i = 0; i < runs; i++) {
      const r = runEval(ctx, plan.evalPlan, rand, start);
      if (r.end === 'passed') { ok++; days += r.days; trades += r.trades; } else if (r.end === 'failed') bad++;
    }
  } else {
    const start = {
      balance: tracked.balance, floor: tracked.floor, high: tracked.high, locked: tracked.locked,
      payoutsTaken: tracked.payoutsTaken, cycleDays: tracked.cycleQualifyingDays, cycleProfit: tracked.cycleProfit,
      cycleBest: tracked.cycleBest, cycleWins: tracked.cycleWins,
    };
    // Only the next payout matters here: stop each run there
    const oneMore = { ...ctx, setup: { ...rules, funded: { ...rules.funded, maxPayouts: tracked.payoutsTaken + 1 } } };
    for (let i = 0; i < runs; i++) {
      const r = runFunded(oneMore, plan.strategy, plan.qualify, rand, start);
      if (r.payouts.length > 0) { ok++; days += r.payouts[0].day; trades += r.payouts[0].trades; } else if (r.end === 'blown') bad++;
    }
  }
  return {
    stage: tracked.stage, runs,
    success: chance(ok, runs), failure: chance(bad, runs), unfinished: (runs - ok - bad) / runs,
    avgDays: ok ? days / ok : null, avgTrades: ok ? trades / ok : null,
  };
}
