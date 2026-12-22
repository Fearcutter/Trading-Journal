import type { ApexAccount } from '../types/apex-account';
import type { Trade } from '../types/trade';
import { consistencyOk, countsTowardPayout, cycleProfitNeeded, payoutAvailable } from './prop-ev';
import { SimAccount } from './ror-sim/account';
import { payoutGoal, targetBalance } from './ror-sim/engine';
import type { SimSetup } from './ror-sim/types';

/** A trade's $ result on one account: the exact amount typed for it, or the logged result less this account's commission, × copy size. */
export function accountTradePL(trade: Pick<Trade, 'dollarPL' | 'accountPL' | 'commission' | 'accountCommission'>, account: Pick<ApexAccount, 'id' | 'copySize'>): number {
  const exact = trade.accountPL?.[account.id];
  if (exact !== undefined && Number.isFinite(exact)) return exact;
  const commission = trade.accountCommission?.[account.id] ?? trade.commission ?? 0;
  return ((trade.dollarPL || 0) - commission) * (account.copySize ?? 1);
}

/**
 * Real trades on an account: tagged with it, actually taken, and either outside any session or inside
 * a Live Trading session. Backtest trades never count.
 */
export function accountTrades(account: Pick<ApexAccount, 'id'>, trades: Trade[], liveSessionIds: ReadonlySet<string>): Trade[] {
  return trades.filter(t =>
    !t.potential && t.accountIds?.includes(account.id) && (!t.sessionId || liveSessionIds.has(t.sessionId)));
}

export interface TrackedDay {
  date: string;
  pl: number;
  trades: number;
}

interface Common {
  balance: number;
  floor: number;
  /** The high point the floor trails from. */
  high: number;
  room: number;
  locked: boolean;
  /** The balance reached the floor on some trade or close: the account is probably blown. */
  touchedFloor: string | null;
  days: TrackedDay[];
  trades: number;
  feesPaid: number;
  /** How far along the current stage is, 0–100. */
  progress: number;
}

export interface EvalProgress extends Common {
  stage: 'eval';
  profit: number;
  target: number;
  bestDay: number;
  /** Best day as a share of total profit (0–1), or null with no profit yet. */
  bestDayShare: number | null;
  daysTraded: number;
  minDays: number;
  /** What's still needed to pass; empty = passed by the rules. */
  needs: string[];
}

export interface FundedProgress extends Common {
  stage: 'funded';
  payoutsTaken: number;
  grossPaid: number;
  /** Kept after the profit split. */
  netPaid: number;
  /** This payout cycle (since the last payout). */
  cycleDays: number;
  cycleQualifyingDays: number;
  cycleProfit: number;
  cycleBest: number;
  cycleWins: number;
  goal: number;
  /** Balance needed before the goal payout can be taken. */
  goalBalance: number;
  available: number;
  /** What's still needed for a payout; empty = a payout can be requested. */
  needs: string[];
  finished: boolean;
}

export type TrackedAccount = EvalProgress | FundedProgress;

function groupDays(trades: Trade[], account: ApexAccount): TrackedDay[] {
  const byDate = new Map<string, { time: string; pl: number }[]>();
  for (const t of trades) {
    const list = byDate.get(t.date) ?? [];
    list.push({ time: t.time || '', pl: accountTradePL(t, account) });
    byDate.set(t.date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, pl: list.reduce((s, x) => s + x.pl, 0), trades: list.length }));
}

/** Trades of each day in time order, for trade-by-trade floor checks. */
function tradesByDay(trades: Trade[], account: ApexAccount): Map<string, number[]> {
  const byDate = new Map<string, { time: string; pl: number }[]>();
  for (const t of trades) {
    const list = byDate.get(t.date) ?? [];
    list.push({ time: t.time || '', pl: accountTradePL(t, account) });
    byDate.set(t.date, list);
  }
  return new Map([...byDate.entries()].map(([d, list]) => [d, list.sort((a, b) => a.time.localeCompare(b.time)).map(x => x.pl)]));
}

function startAccount(size: number, rules: SimSetup, drawdown: SimSetup['funded']['drawdown'], opening: ApexAccount['opening']): SimAccount {
  const acct = new SimAccount(size, drawdown, rules.breach);
  if (opening) {
    acct.balance = opening.balance;
    acct.floor = opening.floor;
    acct.high = opening.floor + drawdown.amount;
    const lock = acct.lockLevel;
    if (lock !== null && acct.floor >= lock - 1e-9) acct.locked = true;
  }
  return acct;
}

const money = (x: number) => `$${Math.round(x).toLocaleString()}`;

/** Where a firm-rule account stands, replaying its real trades through its rules. */
export function trackAccount(account: ApexAccount, trades: Trade[], liveSessionIds: ReadonlySet<string>): TrackedAccount | null {
  const rules = account.rules;
  if (!rules) return null;
  const stage = account.stage ?? 'funded';
  const all = accountTrades(account, trades, liveSessionIds);
  const mine = all.filter(t => (stage === 'eval' || !account.passedOn ? true : t.date > account.passedOn));
  const days = groupDays(mine, account);
  const perDay = tradesByDay(mine, account);
  const feesPaid = (account.fees ?? []).reduce((s, f) => s + f.amount, 0);
  let touchedFloor: string | null = null;

  if (stage === 'eval') {
    const ev = rules.eval;
    const acct = startAccount(rules.size, rules, ev.drawdown, account.opening);
    let best = 0;
    for (const day of days) {
      for (const pl of perDay.get(day.date) ?? []) if (acct.trade(pl) && !touchedFloor) touchedFloor = day.date;
      if (acct.close() && !touchedFloor) touchedFloor = day.date;
      best = Math.max(best, day.pl);
    }
    const profit = acct.balance - rules.size;
    const needs: string[] = [];
    if (profit < ev.profitTarget) needs.push(`${money(ev.profitTarget - profit)} more profit (target ${money(ev.profitTarget)})`);
    if (days.length < ev.minDays) needs.push(`${ev.minDays - days.length} more trading day${ev.minDays - days.length === 1 ? '' : 's'}`);
    if (profit > 0 && !consistencyOk(best, profit, ev.consistencyPct)) {
      needs.push(`Best day is ${Math.round((best / profit) * 100)}% of profit (max ${ev.consistencyPct}%): keep trading to spread it out`);
    }
    const progress = Math.round((clamp01(profit / Math.max(ev.profitTarget, 1)) * 0.8 + clamp01(days.length / Math.max(ev.minDays, 1)) * 0.2) * 100);
    return {
      stage: 'eval', progress, balance: acct.balance, floor: acct.floor, high: acct.high, room: acct.room, locked: acct.locked, touchedFloor,
      days, trades: mine.length, feesPaid,
      profit, target: ev.profitTarget, bestDay: best, bestDayShare: profit > 0 ? best / profit : null,
      daysTraded: days.length, minDays: ev.minDays, needs,
    };
  }

  const f = rules.funded;
  const acct = startAccount(rules.size, rules, f.drawdown, account.opening);
  const allPayouts = account.payouts ?? [];
  const payouts = allPayouts.filter(x => !x.beforeTracking).sort((a, b) => a.date.localeCompare(b.date));
  const earlier = allPayouts.length - payouts.length;
  // After any payout the floor stops trailing
  if (earlier > 0) acct.locked = true;
  let p = 0;
  let cycleDays = 0, cycleQualifying = 0, cycleProfit = 0, cycleBest = 0, cycleWins = 0;
  const takePayoutsThrough = (date: string | null) => {
    while (p < payouts.length && (date === null || payouts[p].date <= date)) {
      acct.withdraw(payouts[p].gross);
      p++;
      cycleDays = 0; cycleQualifying = 0; cycleProfit = 0; cycleBest = 0; cycleWins = 0;
    }
  };
  for (const day of days) {
    // A payout dated before this day was taken before it was traded
    takePayoutsThrough(prevDate(day.date));
    for (const pl of perDay.get(day.date) ?? []) {
      if (acct.trade(pl) && !touchedFloor) touchedFloor = day.date;
      if (pl > 0) cycleWins++;
    }
    if (acct.close() && !touchedFloor) touchedFloor = day.date;
    cycleDays++;
    cycleProfit += day.pl;
    cycleBest = Math.max(cycleBest, day.pl);
    if (countsTowardPayout(day.pl, f)) cycleQualifying++;
  }
  takePayoutsThrough(null);

  const taken = earlier + payouts.length;
  const grossPaid = allPayouts.reduce((s, x) => s + x.gross, 0);
  const finished = f.maxPayouts !== null && taken >= f.maxPayouts;
  const goal = payoutGoal(rules, taken);
  const goalBalance = targetBalance(rules, acct.floor, taken);
  const available = payoutAvailable(acct.balance, acct.floor, rules.size, f, taken);
  const needs: string[] = [];
  if (finished) needs.push(`All ${f.maxPayouts} payouts taken`);
  else {
    if (cycleQualifying < f.minDaysPerPayout) {
      const left = f.minDaysPerPayout - cycleQualifying;
      needs.push(`${left} more qualifying day${left === 1 ? '' : 's'}${f.minDayProfit > 0 ? ` (${money(f.minDayProfit)}+)` : ''}`);
    }
    const cycleNeed = cycleProfitNeeded(f, taken);
    if (cycleProfit < cycleNeed) needs.push(`${money(cycleNeed - cycleProfit)} more profit this cycle`);
    if (cycleProfit > 0 && !consistencyOk(cycleBest, cycleProfit, f.consistencyPct)) {
      needs.push(`Best day is ${Math.round((cycleBest / cycleProfit) * 100)}% of this cycle's profit (max ${f.consistencyPct}%)`);
    }
    if (available < Math.max(f.minPayout, 1)) {
      needs.push(`Only ${money(available)} can be withdrawn so far (minimum ${money(f.minPayout)}; full ${money(goal)} at a ${money(goalBalance)} balance)`);
    }
  }
  const cycleStart = acct.balance - cycleProfit;
  const moneyPart = goalBalance > cycleStart ? clamp01(cycleProfit / (goalBalance - cycleStart)) : 1;
  const dayPart = f.minDaysPerPayout > 0 ? clamp01(cycleQualifying / f.minDaysPerPayout) : 1;
  const progress = finished || needs.length === 0 ? 100 : Math.round((moneyPart * 0.6 + dayPart * 0.4) * 100);
  return {
    stage: 'funded', progress, balance: acct.balance, floor: acct.floor, high: acct.high, room: acct.room, locked: acct.locked, touchedFloor,
    days, trades: mine.length, feesPaid,
    payoutsTaken: taken, grossPaid, netPaid: grossPaid * f.split,
    cycleDays, cycleQualifyingDays: cycleQualifying, cycleProfit, cycleBest, cycleWins,
    goal, goalBalance, available, needs, finished,
  };
}

function prevDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const clamp01 = (x: number) => Math.min(Math.max(Number.isFinite(x) ? x : 0, 0), 1);
