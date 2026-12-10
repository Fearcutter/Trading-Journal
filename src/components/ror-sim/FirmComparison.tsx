import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Loader2, Play } from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import NumberInput from '../ui/NumberInput';
import { fieldCls } from './fields';
import { useFirmChoices, type FirmChoice } from '../funded/useFirmChoices';
import { money, pct } from '../../utils/ror-sim/format';
import type { SimSetup } from '../../utils/ror-sim/types';
import type { StrategyResult } from '../../utils/ror-sim/summary';
import type { CompareMessage, CompareRequest, CompareRow } from '../../workers/firm-compare.worker';

const STORE_KEY = 'rorSim.compare';
const MONTH_DAYS = 20;

interface Saved {
  ticked: string[];
  /** Your own max target per trade, by plan. */
  targets: Record<string, number>;
  /** What you actually pay, by row (plan, or plan@version). */
  prices: Record<string, number>;
  /** The firm's real contract limit, by plan. */
  contracts: Record<string, number>;
  /** Money you're willing to spend on accounts. Missing = the simulator's budget below. */
  budget?: number;
  sort: SortKey;
  /** Evaluation best-day rules to run every plan at (%). 0 = no rule. Empty = each firm's own rule. */
  versions: number[];
}

type SortKey = 'perAccount' | 'perMonth' | 'budget' | 'fromBudget';
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'fromBudget', label: 'Net from your budget' },
  { key: 'perAccount', label: 'Net per account' },
  { key: 'perMonth', label: 'Profit per 20 trading days' },
  { key: 'budget', label: 'Least chance of running out of budget' },
];

function load(): Saved {
  const base: Saved = { ticked: [], targets: {}, prices: {}, contracts: {}, sort: 'perAccount', versions: [] };
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return { ...base, ...JSON.parse(raw) };
  } catch { /* storage unavailable */ }
  return base;
}

/** One line of the comparison: a plan, at one evaluation best-day rule (null = the firm's own). */
interface Line { key: string; plan: FirmChoice; version: number | null }

const lineKey = (planId: string, version: number | null) => (version === null ? planId : `${planId}@${version}`);
const bestText = (pct: number | null) => (pct === null ? 'none' : `${pct}%`);

/** The plan's rules with your price, contract limit and this line's best-day rule. */
function setupFor(line: Line, saved: Saved): SimSetup {
  const s = line.plan.setup;
  const price = saved.prices[line.key];
  return {
    ...s,
    eval: {
      ...s.eval,
      ...(price !== undefined ? { fee: price, resetFee: price } : {}),
      ...(line.version !== null ? { consistencyPct: line.version || null } : {}),
    },
    maxContracts: saved.contracts[line.plan.id] ?? s.maxContracts,
  };
}

/** Numbers for one row, worked out from the simulation. */
function figures(r: StrategyResult, s: SimSetup) {
  const pass = r.eval.pass.p;
  const activation = s.funded.activationFee * pass;
  const kept = r.funded.netPerFunded * pass;
  // Fees that scale with the price you pay (resets and monthly renewals included)
  const priceFees = r.money.avgFees - activation;
  const perPrice = s.eval.fee > 0 ? priceFees / s.eval.fee : 0;
  const breakEven = perPrice > 0 ? (kept - activation) / perPrice : null;
  const toFirst = r.funded.avgDaysToFirst !== null ? (s.instant ? 0 : r.eval.avgDays) + r.funded.avgDaysToFirst : null;
  const perMonth = r.money.avgDays > 0 ? (r.money.perEval.mean / r.money.avgDays) * MONTH_DAYS : 0;
  return { pass, kept, breakEven, toFirst, perMonth };
}

/** Every ticked firm plan played as a coin flip with all-in sizing, side by side. */
export default function FirmComparison({ riskPerContract, runs, seed, budget: pageBudget, onOpen }: {
  riskPerContract: number; runs: number; seed: number; budget: number;
  /** Load a plan into the simulator below, set up the same way. */
  onOpen: (setup: SimSetup, maxTarget: number | null) => void;
}) {
  const choices = useFirmChoices();
  const [saved, setSavedRaw] = useState<Saved>(load);
  const [showPicker, setShowPicker] = useState(saved.ticked.length === 0);
  const [rows, setRows] = useState<Record<string, CompareRow>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [ranWith, setRanWith] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [newVersion, setNewVersion] = useState<number | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  useEffect(() => () => workerRef.current?.terminate(), []);

  const budget = saved.budget ?? pageBudget;
  const setSaved = (next: Saved) => {
    setSavedRaw(next);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  const toggle = (id: string) => setSaved({
    ...saved, ticked: saved.ticked.includes(id) ? saved.ticked.filter(x => x !== id) : [...saved.ticked, id],
  });
  /** Set or clear one number of your own. A price of $0 is a real choice; a target or contract limit of 0 isn't. */
  const setOwn = (field: 'targets' | 'prices' | 'contracts', key: string, v: number | null) => {
    const map = { ...saved[field] };
    if (v === null || (field !== 'prices' && !v)) delete map[key]; else map[key] = v;
    setSaved({ ...saved, [field]: map });
  };
  const addVersion = () => {
    if (newVersion === null || newVersion > 100 || saved.versions.includes(newVersion)) return;
    setSaved({ ...saved, versions: [...saved.versions, newVersion].sort((a, b) => a - b) });
    setNewVersion(null);
  };
  const removeVersion = (v: number) => setSaved({ ...saved, versions: saved.versions.filter(x => x !== v) });

  const byFirm = useMemo(() => {
    const out = new Map<string, FirmChoice[]>();
    for (const c of choices) out.set(c.firm, [...(out.get(c.firm) ?? []), c]);
    return [...out.entries()];
  }, [choices]);
  const ticked = choices.filter(c => saved.ticked.includes(c.id));
  const versions: (number | null)[] = saved.versions.length ? saved.versions : [null];
  // Instant plans have no evaluation, so they run once
  const versionsFor = (plan: FirmChoice) => (plan.setup.instant ? [null] : versions);
  const lines: Line[] = ticked.flatMap(plan => versionsFor(plan).map(version => ({ key: lineKey(plan.id, version), plan, version })));
  const items = lines.map(l => ({ key: l.key, setup: setupFor(l, saved), maxTarget: saved.targets[l.plan.id] ?? null }));
  const runKey = JSON.stringify({ items, riskPerContract, runs, seed, budget });
  const stale = ranWith !== null && ranWith !== runKey;

  const run = () => {
    workerRef.current?.terminate();
    const worker = new Worker(new URL('../../workers/firm-compare.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    const requestId = ++requestRef.current;
    setRows({});
    setOpen(new Set());
    setProgress({ done: 0, total: items.length });
    setRanWith(runKey);
    worker.onmessage = (e: MessageEvent<CompareMessage>) => {
      const m = e.data;
      if (m.requestId !== requestId) return;
      setRows(prev => ({ ...prev, [m.row.key]: m.row }));
      if (m.done >= m.total) { setProgress(null); worker.terminate(); }
      else setProgress({ done: m.done, total: m.total });
    };
    worker.postMessage({ requestId, riskPerContract, runs, seed, budget, items } satisfies CompareRequest);
  };

  const score = (x: { row: CompareRow; f: ReturnType<typeof figures> }) => {
    if (saved.sort === 'perMonth') return x.f.perMonth;
    if (saved.sort === 'fromBudget') return x.row.budget?.mean ?? -Infinity;
    if (saved.sort === 'budget') return -x.row.result.untilPayout.budgetRuin.p;
    return x.row.result.money.perEval.mean;
  };
  const done = lines
    .map((line, i) => ({ line, i, setup: items[i].setup, row: rows[line.key] }))
    .filter((x): x is { line: Line; i: number; setup: SimSetup; row: CompareRow } => !!x.row)
    .map(x => ({ ...x, f: figures(x.row.result, x.setup) }));
  // Plans ranked by their best version; each plan's versions stay together, in rule order
  const best = new Map<string, number>();
  for (const x of done) best.set(x.line.plan.id, Math.max(best.get(x.line.plan.id) ?? -Infinity, score(x)));
  const results = [...done].sort((a, b) => (best.get(b.line.plan.id)! - best.get(a.line.plan.id)!) || a.i - b.i);

  const cell = 'py-2 pr-3 font-mono';
  return (
    <Card className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-50">Compare firms: coin flip, all-in</h3>
        <p className="text-xs text-slate-500">
          Every trade wins with chance risk ÷ (risk + target). Each trade risks the whole room to the floor (as far as the contract and daily loss limits allow)
          and aims for the biggest target the rules allow, leaving the minimum for each qualifying day still needed. One trade a day, from the evaluation through every payout.
          No commissions or slippage. Contracts are counted at your risk per contract ({money(riskPerContract)}) from "Your odds" below.
        </p>
      </div>

      <div>
        <button type="button" onClick={() => setShowPicker(v => !v)} className="text-sm text-blue-400 hover:text-blue-300 flex items-center gap-1">
          {showPicker ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          Plans to compare ({ticked.length} ticked)
        </button>
        {showPicker && (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {byFirm.map(([firm, list]) => (
              <div key={firm} className="space-y-1">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{firm}</p>
                {list.map(c => (
                  <label key={c.id} className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer select-none">
                    <input type="checkbox" checked={saved.ticked.includes(c.id)} onChange={() => toggle(c.id)} className="accent-blue-500" />
                    {c.label}
                  </label>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {ticked.length > 0 && (
        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-xs text-slate-400">Evaluation best-day rules to compare</p>
            <div className="flex items-center gap-2 flex-wrap">
              {saved.versions.map(v => (
                <span key={v} className="flex items-center gap-1 rounded-lg bg-slate-700 px-2 py-1 text-sm text-slate-200">
                  {bestText(v || null)}
                  <button type="button" onClick={() => removeVersion(v)} className="text-slate-400 hover:text-rose-300" aria-label={`Remove ${v}%`}>×</button>
                </span>
              ))}
              <NumberInput
                className={`${fieldCls} w-24`} value={newVersion} minValue={0} integer placeholder="e.g. 50"
                onChange={setNewVersion}
                onKeyDown={e => { if (e.key === 'Enter') addVersion(); }}
              />
              <Button size="sm" variant="secondary" onClick={addVersion} disabled={newVersion === null}>Add</Button>
            </div>
            <p className="text-[11px] text-slate-500">
              {saved.versions.length
                ? 'Every ticked plan runs once at each of these, and each gets its own price below.'
                : "None added: each plan runs at the firm's own rule. Add 40 and 50 to run every plan at both."} 0 = no rule.
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs text-slate-500">Your numbers for each plan. Empty boxes use the firm's own numbers (shown faintly), the estimated contract limit, and the biggest target the rules allow.</p>
            <div className="overflow-x-auto">
              <table className="text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500">
                    <th className="py-1 pr-3 font-medium">Plan</th>
                    {versions.map(v => (
                      <th key={v ?? 'own'} className="py-1 pr-3 font-medium">{v === null ? 'Price you pay ($)' : `Price at ${bestText(v || null)} ($)`}</th>
                    ))}
                    <th className="py-1 pr-3 font-medium">Contract limit</th>
                    <th className="py-1 pr-3 font-medium">Max target per trade ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {ticked.map(c => (
                    <tr key={c.id}>
                      <td className="py-1 pr-3 text-slate-300">
                        {c.label}
                        {saved.versions.length > 0 && <span className="text-xs text-slate-500"> (firm's rule {bestText(c.setup.eval.consistencyPct)})</span>}
                      </td>
                      {versions.map((v, i) => {
                        const key = lineKey(c.id, c.setup.instant ? null : v);
                        if (c.setup.instant && i > 0) return <td key={`${c.id}-${i}`} className="py-1 pr-3 text-xs text-slate-500">no eval</td>;
                        return (
                          <td key={key} className="py-1 pr-3">
                            <NumberInput
                              className={`${fieldCls} w-28`} value={saved.prices[key] ?? null} minValue={0}
                              placeholder={`${money(c.setup.eval.fee)}${c.setup.eval.billing === 'monthly' ? '/mo' : ''}`}
                              onChange={p => setOwn('prices', key, p)}
                            />
                          </td>
                        );
                      })}
                      <td className="py-1 pr-3">
                        <NumberInput
                          className={`${fieldCls} w-24`} value={saved.contracts[c.id] ?? null} minValue={1} integer
                          placeholder={`${c.setup.maxContracts}${c.group === 'Prop Firm EV' ? ' (est.)' : ''}`}
                          onChange={v => setOwn('contracts', c.id, v)}
                        />
                      </td>
                      <td className="py-1 pr-3">
                        <NumberInput
                          className={`${fieldCls} w-28`} value={saved.targets[c.id] ?? null} minValue={0}
                          placeholder="Rules decide"
                          onChange={v => setOwn('targets', c.id, v)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-end gap-3 flex-wrap">
        <label className="space-y-1">
          <span className="block text-xs text-slate-400">Budget for buying accounts ($)</span>
          <NumberInput
            className={`${fieldCls} w-32`} value={budget} minValue={0} fallback={0}
            onChange={v => setSaved({ ...saved, budget: v ?? 0 })}
          />
        </label>
        <Button onClick={run} disabled={progress !== null || ticked.length === 0}>
          {progress ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
          {progress ? `Running… ${progress.done} of ${progress.total}` : `Compare ${lines.length} line${lines.length === 1 ? '' : 's'}`}
        </Button>
        <span className="text-xs text-slate-500 pb-2">{runs.toLocaleString()} accounts each, seed {seed} (set below).</span>
        {stale && !progress && <span className="text-xs text-amber-300 pb-2">Changed since the last run: run again to update.</span>}
      </div>

      {results.length > 0 && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            Sort by
            <select className={`${fieldCls} w-auto`} value={saved.sort} onChange={e => setSaved({ ...saved, sort: e.target.value as SortKey })}>
              {SORTS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-left text-xs text-slate-500">
                  <th className="py-2 pr-3 font-medium">Plan</th>
                  <th className="py-2 pr-3 font-medium">Eval best day</th>
                  <th className="py-2 pr-3 font-medium">Price</th>
                  <th className="py-2 pr-3 font-medium">Pass eval</th>
                  <th className="py-2 pr-3 font-medium">At least 1 payout</th>
                  <th className="py-2 pr-3 font-medium">Avg paid to you</th>
                  <th className="py-2 pr-3 font-medium">Net per account</th>
                  <th className="py-2 pr-3 font-medium">Net from {money(budget)}</th>
                  <th className="py-2 pr-3 font-medium">Ends ahead</th>
                  <th className="py-2 pr-3 font-medium">Break-even price</th>
                  <th className="py-2 pr-3 font-medium">Days to 1st payout</th>
                  <th className="py-2 pr-3 font-medium">Profit per 20 days</th>
                  <th className="py-2 pr-3 font-medium">Avg spend to 1st payout</th>
                  <th className="py-2 pr-3 font-medium">Run out of {money(budget)}</th>
                </tr>
              </thead>
              <tbody>
                {results.map(({ line, setup: s, row, f }, idx) => {
                  const choice = line.plan;
                  const first = idx === 0 || results[idx - 1].line.plan.id !== choice.id;
                  const r = row.result;
                  const isOpen = open.has(line.key);
                  const allWin = row.path.reduce((x, st) => x * st.p, 1);
                  const verify = [...s.verify, ...(choice.group === 'Prop Firm EV' && saved.contracts[choice.id] === undefined ? ['Contract limit (estimated)'] : [])];
                  const ruin = r.untilPayout.budgetRuin.p;
                  return (
                    <Fragment key={line.key}>
                      <tr
                        onClick={() => setOpen(prev => { const next = new Set(prev); if (isOpen) next.delete(line.key); else next.add(line.key); return next; })}
                        className={`cursor-pointer hover:bg-slate-800/50 ${first ? 'border-t border-slate-700' : ''}`}
                      >
                        <td className="py-2 pr-3 text-slate-200">
                          <span className="flex items-center gap-1">
                            {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                            {first && choice.label}
                            {first && verify.length > 0 && (
                              <span title={`Still to confirm:\n${[...new Set(verify)].join('\n')}`}><AlertTriangle size={12} className="text-amber-400" /></span>
                            )}
                          </span>
                        </td>
                        <td className={cell}>{s.instant ? 'No eval' : bestText(s.eval.consistencyPct)}</td>
                        <td className={cell}>{money(s.eval.fee)}{s.eval.billing === 'monthly' ? '/mo' : ''}{s.funded.activationFee > 0 ? ` + ${money(s.funded.activationFee)}` : ''}</td>
                        <td className={cell}>{s.instant ? 'Instant' : pct(f.pass)}</td>
                        <td className={cell}>{pct(r.funded.atLeast[0].p)}</td>
                        <td className={cell}>{money(f.kept)}</td>
                        <td className={`${cell} font-semibold ${r.money.perEval.mean >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{money(r.money.perEval.mean)}</td>
                        <td className={`${cell} font-semibold ${(row.budget?.mean ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{row.budget ? money(row.budget.mean) : "Can't afford"}</td>
                        <td className={cell}>{row.budget ? pct(row.budget.ahead) : '—'}</td>
                        <td className={cell}>{f.breakEven === null ? '—' : f.breakEven <= 0 ? 'Never' : `${money(f.breakEven)}${s.eval.billing === 'monthly' ? '/mo' : ''}`}</td>
                        <td className={cell}>{f.toFirst === null ? '—' : Math.round(f.toFirst)}</td>
                        <td className={`${cell} ${f.perMonth >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{money(f.perMonth)}</td>
                        <td className={cell}>{r.untilPayout.neverPaid.p > 0.5 ? 'Rarely pays' : money(r.untilPayout.avgSpent)}</td>
                        <td className={`${cell} ${ruin > 0.5 ? 'text-rose-300' : ruin > 0.25 ? 'text-amber-300' : ''}`}>{pct(ruin)}</td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-slate-800 bg-slate-900/40">
                          <td colSpan={14} className="p-3 space-y-3">
                            <div className="flex gap-6 flex-wrap text-xs text-slate-400">
                              <span>Avg payouts per account: <span className="font-mono text-slate-200">{(r.funded.avgPayouts * f.pass).toFixed(2)}</span></span>
                              <span>Back per $1 of fees: <span className="font-mono text-slate-200">${r.money.perDollar.toFixed(2)}</span></span>
                              <span>Avg trading days per account: <span className="font-mono text-slate-200">{Math.round(r.money.avgDays)}</span></span>
                              {r.untilPayout.lose.map(l => (
                                <span key={l.amount}>Spend {money(l.amount)}+ before a payout: <span className="font-mono text-slate-200">{pct(l.p.p)}</span></span>
                              ))}
                            </div>
                            {row.budget && (
                              <p className="text-xs text-slate-400">
                                Spending {money(budget)} on this plan buys about <span className="font-mono text-slate-200">{row.budget.avgAccounts.toFixed(1)}</span> accounts.
                                {' '}You end <span className="font-mono text-slate-200">{money(row.budget.p50)}</span> in a typical run,
                                {' '}<span className="font-mono text-rose-300">{money(row.budget.p10)}</span> in a bad one (1 in 10 do worse)
                                {' '}and <span className="font-mono text-emerald-300">{money(row.budget.p90)}</span> in a good one (1 in 10 do better).
                              </p>
                            )}
                            <p className="text-xs text-slate-400">
                              {row.reached
                                ? <>If every trade wins, the first payout takes {row.path.length} trade{row.path.length === 1 ? '' : 's'}. Chance of all of them winning: <span className="font-mono text-slate-200">{pct(allWin, 2)}</span>. Losses don't always end the account (the contract or daily loss limit can keep risk below the room), so the real chance of a payout is in the table.</>
                                : <>No path to a payout with these limits: check the contract limit and the firm's rules.</>}
                            </p>
                            <table className="text-xs">
                              <thead>
                                <tr className="text-left text-slate-500">
                                  <th className="pr-4 font-medium">#</th>
                                  <th className="pr-4 font-medium">Stage</th>
                                  <th className="pr-4 font-medium">Risk</th>
                                  <th className="pr-4 font-medium">Target</th>
                                  <th className="pr-4 font-medium">Win chance</th>
                                  <th className="pr-4 font-medium">All won so far</th>
                                </tr>
                              </thead>
                              <tbody>
                                {row.path.map((st, i) => (
                                  <tr key={i} className="text-slate-300">
                                    <td className="pr-4 font-mono">{i + 1}</td>
                                    <td className="pr-4">{st.stage}</td>
                                    <td className="pr-4 font-mono text-rose-300">{money(st.risk)}</td>
                                    <td className="pr-4 font-mono text-emerald-300">{money(st.reward)}</td>
                                    <td className="pr-4 font-mono">{pct(st.p)}</td>
                                    <td className="pr-4 font-mono">{pct(row.path.slice(0, i + 1).reduce((x, y) => x * y.p, 1), 2)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            <Button size="sm" variant="secondary" onClick={() => onOpen(s, saved.targets[choice.id] ?? null)}>Open in simulator</Button>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500">
            Net per account = payouts kept (after the split) minus every fee, averaged over every account bought, passed or not.
            Net from your budget = buy accounts on this plan one after another until the next would go over budget (payouts are set aside, not spent on more accounts), then payouts kept minus everything spent. An activation fee due after a pass is paid even if it takes you slightly over budget. Ends ahead = chance that comes out above $0.
            Break-even price = the most you could pay for this plan and still come out even on average.
            Days to 1st payout = evaluation plus funded trading days, for accounts that got paid.
            Profit per 20 days = net per account ÷ the trading days an account lasts × 20, buying one account at a time.
            Run out of budget = chance your budget is spent (resets and new accounts included) before any account pays out.
            Click a row for more and the trade-by-trade path.
          </p>
        </div>
      )}
    </Card>
  );
}
