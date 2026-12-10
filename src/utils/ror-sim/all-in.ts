import type { Odds, SimSetup, TradePlan } from './types';

/** Where an account stands, as far as sizing an all-in trade goes. */
export interface AllInState {
  stage: 'eval' | 'build' | 'qualify';
  /** Room to the floor. */
  room: number;
  /** Still needed: to the evaluation profit target, or to the payout goal balance. */
  remaining: number;
  /** Funded: profit made so far this payout cycle. */
  cycleProfit: number;
  /** Funded: profit this cycle still short of the firm's minimum cycle profit. Missing = 0. */
  profitShort?: number;
  /** Funded: qualifying days already made this payout cycle. Missing = 0. */
  qualifyingDays?: number;
}

const down10 = (x: number) => Math.floor(x / 10 + 1e-9) * 10;
const up10 = (x: number) => Math.ceil(x / 10 - 1e-9) * 10;

/**
 * The all-in trade: risk the whole room to the floor (no more than the daily loss limit or the
 * contract limit at your usual stop), aiming for the biggest target the rules allow.
 * Null = no trade today (nothing more is needed, or no room left).
 */
export function allInTrade(setup: SimSetup, odds: Odds, st: AllInState, maxTarget?: number | null): { risk: number; reward: number } | null {
  const evalStage = st.stage === 'eval';
  const dll = evalStage ? setup.eval.dailyLossLimit : setup.funded.dailyLossLimit;
  const contractCap = odds.riskPerContract > 0 ? setup.maxContracts * odds.riskPerContract : Infinity;
  const risk = down10(Math.min(st.room, dll ?? Infinity, contractCap));
  if (risk < 10) return null;

  // Still needed: to the profit target or payout goal, and to the firm's minimum cycle profit
  const need = Math.max(st.stage === 'qualify' ? 0 : st.remaining, st.profitShort ?? 0);
  const caps: number[] = [];
  if (evalStage && setup.eval.consistencyPct !== null) {
    caps.push(down10((setup.eval.consistencyPct / 100) * setup.eval.profitTarget));
  }
  if (!evalStage && setup.funded.consistencyPct !== null) {
    caps.push(down10((setup.funded.consistencyPct / 100) * (st.cycleProfit + need)));
  }
  if (maxTarget) caps.push(maxTarget);
  // Funded: the qualifying days still needed after today each make the minimum day, so leave
  // that much of the goal to them instead of aiming for all of it today
  const minDay = up10(Math.max(setup.funded.minDayProfit, 10));
  let aim = need;
  if (!evalStage) {
    const daysLeft = Math.max(1, setup.funded.minDaysPerPayout - (st.qualifyingDays ?? 0));
    aim = Math.max(minDay, need - (daysLeft - 1) * minDay);
  }
  const capped = need > 1e-9 ? Math.min(up10(aim), ...caps) : 0;

  let reward: number;
  if (st.stage === 'qualify') {
    // A qualifying day: the minimum day, or more if the cycle is still short of its minimum profit
    reward = Math.max(minDay, capped);
  } else {
    if (need <= 1e-9) return null;
    reward = capped;
  }
  return reward >= 10 ? { risk, reward } : null;
}

/** An all-in trade as a plan: one trade a day, or none. */
export function allInPlan(base: TradePlan, setup: SimSetup, odds: Odds, st: AllInState): TradePlan {
  const size = allInTrade(setup, odds, st, base.allInTarget);
  return {
    ...base, winRate: null, extraChance: 0, stopAfterWin: true, stopAfterLoss: true,
    risk: size?.risk ?? 0, reward: size?.reward ?? 0, maxTradesPerDay: size ? 1 : 0,
  };
}
