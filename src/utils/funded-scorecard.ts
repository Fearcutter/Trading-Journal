import type { ApexAccount } from '../types/apex-account';
import { wilsonInterval } from './prop-ev';
import type { TrackedAccount } from './funded-tracker';
import { summarize } from './ror-sim/summary';
import type { Odds } from './ror-sim/types';

export interface Rate {
  /** Accounts that got there, out of those whose outcome is known. */
  k: number;
  n: number;
  p: number | null;
  lo: number;
  hi: number;
}

const rate = (k: number, n: number): Rate => {
  const [lo, hi] = wilsonInterval(k, n);
  return { k, n, p: n ? k / n : null, lo, hi };
};

export interface RealResults {
  accounts: number;
  /** Of evaluations that ended (passed or failed). */
  evalPass: Rate;
  evalsPending: number;
  /** Of funded accounts whose first payout question is settled (paid, or ended without one). */
  firstPayout: Rate;
  blownBeforePayout: Rate;
  fundedPending: number;
  /** Funded trading days to the first payout, for accounts tracked from their first funded day. */
  avgDaysToFirst: number | null;
  /** Payouts kept minus fees, per account. */
  netPerAccount: number;
  totalNet: number;
}

export interface Prediction {
  evalPass: number;
  firstPayoutIfFunded: number;
  blownBeforePayout: number;
  avgDaysToFirst: number | null;
  netPerEval: number;
}

export interface ScoreGroup {
  key: string;
  plan: string;
  real: RealResults;
  /** Average of the simulator's prediction for each account's rules and plan. */
  predicted: Prediction | null;
}

const PAID = (a: ApexAccount) => (a.payouts ?? []).length > 0;

/** What actually happened on a group of firm-rule accounts. */
export function realResults(accounts: ApexAccount[], tracked: Map<string, TrackedAccount>): RealResults {
  let passed = 0, failed = 0, evalsPending = 0;
  let paid = 0, blownBefore = 0, endedUnpaid = 0, fundedPending = 0;
  let firstDays = 0, withFirstDays = 0, totalNet = 0;
  for (const a of accounts) {
    const split = a.rules?.funded.split ?? 1;
    const kept = (a.payouts ?? []).reduce((s, p) => s + p.gross, 0) * split;
    totalNet += kept - (a.fees ?? []).reduce((s, f) => s + f.amount, 0);

    if (a.stage === 'eval') {
      if (a.status === 'active') evalsPending++;
      else failed++;
      continue;
    }
    if (a.passedOn) passed++;
    if (PAID(a)) {
      paid++;
      const first = [...(a.payouts ?? [])].sort((x, y) => x.date.localeCompare(y.date))[0];
      const t = tracked.get(a.id);
      if (!first.beforeTracking && !a.opening && t) {
        firstDays += t.days.filter(d => d.date <= first.date).length;
        withFirstDays++;
      }
    } else if (a.status === 'blown') {
      blownBefore++;
    } else if (a.status === 'completed') {
      endedUnpaid++;
    } else {
      fundedPending++;
    }
  }
  const settled = paid + blownBefore + endedUnpaid;
  return {
    accounts: accounts.length,
    evalPass: rate(passed, passed + failed),
    evalsPending,
    firstPayout: rate(paid, settled),
    blownBeforePayout: rate(blownBefore, settled),
    fundedPending,
    avgDaysToFirst: withFirstDays ? firstDays / withFirstDays : null,
    netPerAccount: accounts.length ? totalNet / accounts.length : 0,
    totalNet,
  };
}

/** The simulator's prediction for one account's rules and plan at the given odds. */
export function predictAccount(a: ApexAccount, odds: Odds, runs = 2000, seed = 7): Prediction | null {
  if (!a.rules || !a.plan) return null;
  const r = summarize({
    setup: a.rules, odds, evalPlan: a.plan.evalPlan, qualify: a.plan.qualify, strategies: [a.plan.strategy],
    runs, seed, budget: 0,
  }, a.plan.strategy, a.plan.evalPlan);
  return {
    evalPass: r.eval.pass.p,
    firstPayoutIfFunded: r.funded.atLeastIfFunded[0]?.p ?? 0,
    blownBeforePayout: r.funded.ruinBeforePayout.p,
    avgDaysToFirst: r.funded.avgDaysToFirst,
    netPerEval: r.money.perEval.mean,
  };
}

function average(list: Prediction[]): Prediction | null {
  if (!list.length) return null;
  const mean = (f: (p: Prediction) => number) => list.reduce((s, p) => s + f(p), 0) / list.length;
  const days = list.filter(p => p.avgDaysToFirst !== null);
  return {
    evalPass: mean(p => p.evalPass),
    firstPayoutIfFunded: mean(p => p.firstPayoutIfFunded),
    blownBeforePayout: mean(p => p.blownBeforePayout),
    avgDaysToFirst: days.length ? days.reduce((s, p) => s + p.avgDaysToFirst!, 0) / days.length : null,
    netPerEval: mean(p => p.netPerEval),
  };
}

/** Firm-rule accounts with a plan, grouped by plan: real results next to the simulator's prediction. */
export function scorecard(accounts: ApexAccount[], tracked: Map<string, TrackedAccount>, oddsFor: (a: ApexAccount) => Odds): ScoreGroup[] {
  const groups = new Map<string, ApexAccount[]>();
  for (const a of accounts) {
    if (!a.rules || !a.plan) continue;
    const key = `${a.plan.strategy.id}:${a.plan.strategy.name}`;
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const cache = new Map<string, Prediction | null>();
  return [...groups.entries()]
    .map(([key, list]) => {
      const predictions = list.map(a => {
        const odds = oddsFor(a);
        const id = JSON.stringify([a.rules, a.plan, odds]);
        if (!cache.has(id)) cache.set(id, predictAccount(a, odds));
        return cache.get(id);
      }).filter((p): p is Prediction => !!p);
      return { key, plan: list[0].plan!.strategy.name, real: realResults(list, tracked), predicted: average(predictions) };
    })
    .sort((a, b) => b.real.accounts - a.real.accounts);
}
