/// <reference lib="webworker" />
import { summarize, type StrategyResult } from '../utils/ror-sim/summary';
import { allInPlans, budgetRun, coinFlipOdds, winningPath, type BudgetRun, type PathStep } from '../utils/ror-sim/compare';
import { DEFAULT_QUALIFY, DEFAULT_STRATEGIES } from '../utils/ror-sim/presets';
import type { SimSetup } from '../utils/ror-sim/types';

export interface CompareItem { key: string; setup: SimSetup; maxTarget: number | null }
export interface CompareRequest { requestId: number; items: CompareItem[]; riskPerContract: number; runs: number; seed: number; budget: number }
export interface CompareRow { key: string; result: StrategyResult; path: PathStep[]; reached: boolean; budget: BudgetRun | null }
export type CompareMessage = { requestId: number; row: CompareRow; done: number; total: number };

self.onmessage = (e: MessageEvent<CompareRequest>) => {
  const { requestId, items, riskPerContract, runs, seed, budget } = e.data;
  const odds = coinFlipOdds(riskPerContract);
  items.forEach((item, i) => {
    const { evalPlan, strategy } = allInPlans(item.maxTarget);
    const result = summarize({ setup: item.setup, odds, evalPlan, qualify: DEFAULT_QUALIFY, strategies: DEFAULT_STRATEGIES, runs, seed, budget }, strategy);
    const { steps, reached } = winningPath(item.setup, odds, evalPlan, strategy);
    const spend = budgetRun(item.setup, odds, evalPlan, strategy, budget, Math.min(runs, 5000), seed);
    self.postMessage({ requestId, row: { key: item.key, result, path: steps, reached, budget: spend }, done: i + 1, total: items.length } satisfies CompareMessage);
  });
};
