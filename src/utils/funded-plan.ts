import type { AccountPlan, ApexAccount } from '../types/apex-account';
import type { TrackedAccount } from './funded-tracker';
import { choosePlan, contractsFor } from './ror-sim/engine';
import { allInPlan } from './ror-sim/all-in';
import { DEFAULT_EVAL_PLAN, DEFAULT_ODDS, DEFAULT_QUALIFY, DEFAULT_STRATEGIES } from './ror-sim/presets';
import type { Odds, Strategy, TradePlan } from './ror-sim/types';

/** Where the simulator page keeps its inputs in this browser. */
const SIM_STORE_KEY = 'rorSim.inputs';

interface SimulatorPlans {
  strategies: Strategy[];
  evalPlan: TradePlan;
  qualify: TradePlan;
  odds: Odds;
}

/** The strategies and plans as last set on the simulator page, or the starting ones. */
export function simulatorPlans(): SimulatorPlans {
  const base: SimulatorPlans = { strategies: DEFAULT_STRATEGIES, evalPlan: DEFAULT_EVAL_PLAN, qualify: DEFAULT_QUALIFY, odds: DEFAULT_ODDS };
  try {
    const raw = localStorage.getItem(SIM_STORE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<SimulatorPlans>;
    const list = Array.isArray(saved.strategies) ? saved.strategies : [];
    return {
      strategies: DEFAULT_STRATEGIES.map(d => list.find(s => s.id === d.id) ?? d),
      evalPlan: saved.evalPlan ?? base.evalPlan,
      qualify: saved.qualify ?? base.qualify,
      odds: saved.odds ?? base.odds,
    };
  } catch {
    return base;
  }
}

/** A copy of one simulator strategy (with the evaluation and qualifying plans) for an account. */
export function planFromSimulator(strategyId: Strategy['id'], from = simulatorPlans()): AccountPlan | undefined {
  const strategy = from.strategies.find(s => s.id === strategyId);
  if (!strategy) return undefined;
  return structuredClone({ strategy, evalPlan: from.evalPlan, qualify: from.qualify, odds: from.odds });
}

export interface NextTrade {
  /** e.g. "Building to the payout goal". */
  phase: string;
  risk: number;
  reward: number;
  contracts: number;
  maxTradesPerDay: number;
  stopAfterWin: boolean;
  stopAfterLoss: boolean;
}

/** What the account's plan says the next trade is, from where the account stands. */
export function nextTrade(account: ApexAccount, tracked: TrackedAccount): NextTrade | null {
  const plan = account.plan;
  const rules = account.rules;
  if (!plan || !rules) return null;
  let phase: string;
  let trade: TradePlan;
  if (tracked.stage === 'eval') {
    phase = 'Evaluation';
    trade = plan.evalPlan.allIn
      ? allInPlan(plan.evalPlan, rules, plan.odds, { stage: 'eval', room: tracked.room, remaining: rules.eval.profitTarget - (tracked.balance - rules.size), cycleProfit: 0 })
      : plan.evalPlan;
  } else {
    if (tracked.finished) return null;
    const stage = tracked.balance < tracked.goalBalance - 1e-9 ? 'build' : 'qualify';
    trade = choosePlan(plan.strategy, plan.qualify, { setup: rules, odds: plan.odds }, {
      stage, room: tracked.room, remaining: tracked.goalBalance - tracked.balance,
      payoutsTaken: tracked.payoutsTaken, cycleWins: tracked.cycleWins, cycleProfit: tracked.cycleProfit, cycleDays: tracked.cycleQualifyingDays,
    });
    const fixed = plan.strategy.fixed && !plan.strategy.useQualify;
    phase = fixed ? 'Same size every trade'
      : stage === 'qualify' ? 'Payout goal reached: collecting qualifying days'
      : tracked.payoutsTaken > 0 ? `Building to payout #${tracked.payoutsTaken + 1}`
      : 'Building to the first payout';
  }
  // All-in with nothing left to aim for (only waiting for minimum days)
  if (trade.maxTradesPerDay === 0) phase = `${phase}: no trade needed, wait for the minimum days`;
  return {
    phase, risk: trade.risk, reward: trade.reward, contracts: contractsFor(trade.risk, plan.odds),
    maxTradesPerDay: trade.maxTradesPerDay, stopAfterWin: trade.stopAfterWin, stopAfterLoss: trade.stopAfterLoss,
  };
}
