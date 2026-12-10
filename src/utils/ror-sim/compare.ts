import { DEFAULT_EVAL_PLAN, DEFAULT_QUALIFY, DEFAULT_STRATEGIES } from './presets';
import { makeWinChance, runEval, runFunded, type Ctx } from './engine';
import type { Odds, SimSetup, Strategy, TradePlan } from './types';

/** The coin-flip odds every firm is compared at: only the contract limit is taken from your odds. */
export function coinFlipOdds(riskPerContract: number): Odds {
  return { winRate: 0.5, rewardRisk: 1, commissionPerContract: 0, slippagePerContract: 0, riskPerContract, coinFlip: true };
}

/** The all-in evaluation and plan G, with your own max target per trade if set. */
export function allInPlans(maxTarget: number | null): { evalPlan: TradePlan; strategy: Strategy } {
  const g = DEFAULT_STRATEGIES.find(s => s.id === 'G')!;
  const t = maxTarget || null;
  return {
    evalPlan: { ...DEFAULT_EVAL_PLAN, maxTradesPerDay: 1, extraChance: 0, allIn: true, allInTarget: t },
    strategy: { ...g, build: { ...g.build, allInTarget: t }, afterPayout: { ...g.afterPayout, allInTarget: t } },
  };
}

export interface PathStep {
  stage: 'Evaluation' | 'Funded';
  risk: number;
  reward: number;
  /** Chance this trade wins. */
  p: number;
}

/**
 * The trades taken if every one wins, from the first evaluation trade to the first payout.
 * Their chances multiplied together = the chance of getting there without a single loss.
 */
export function winningPath(setup: SimSetup, odds: Odds, evalPlan: TradePlan, strategy: Strategy): { steps: PathStep[]; reached: boolean } {
  const steps: PathStep[] = [];
  const base = makeWinChance(odds);
  let stage: PathStep['stage'] = 'Evaluation';
  const ctx: Ctx = {
    setup, odds,
    win: plan => {
      const p = base(plan);
      if (plan.maxTradesPerDay > 0 && plan.risk > 0) steps.push({ stage, risk: plan.risk, reward: plan.reward, p });
      return p;
    },
  };
  const alwaysWin = () => 0;
  if (!setup.instant && runEval(ctx, evalPlan, alwaysWin).end !== 'passed') return { steps, reached: false };
  stage = 'Funded';
  const before = steps.length;
  const fu = runFunded(ctx, strategy, DEFAULT_QUALIFY, alwaysWin);
  const first = fu.payouts[0];
  if (!first) return { steps, reached: false };
  // runFunded keeps going after the first payout: keep only the trades up to it
  return { steps: steps.slice(0, before + first.trades), reached: true };
}
