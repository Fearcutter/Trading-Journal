import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Loader2, Play } from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { Num } from './fields';
import { useFirmChoices } from '../funded/useFirmChoices';
import { money, pct } from '../../utils/ror-sim/format';
import type { SimSetup } from '../../utils/ror-sim/types';
import type { CompareMessage, CompareRequest, CompareRow } from '../../workers/firm-compare.worker';

const STORE_KEY = 'rorSim.compare';

interface Saved { ticked: string[]; targets: Record<string, number> }

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return { ticked: [], targets: {}, ...JSON.parse(raw) };
  } catch { /* storage unavailable */ }
  return { ticked: [], targets: {} };
}

/** Every ticked firm plan played as a coin flip with all-in sizing, side by side. */
export default function FirmComparison({ riskPerContract, runs, seed, budget, onOpen }: {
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
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  useEffect(() => () => workerRef.current?.terminate(), []);

  const setSaved = (next: Saved) => {
    setSavedRaw(next);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  const toggle = (id: string) => setSaved({
    ...saved, ticked: saved.ticked.includes(id) ? saved.ticked.filter(x => x !== id) : [...saved.ticked, id],
  });
  const setTarget = (id: string, v: number | null) => {
    const targets = { ...saved.targets };
    if (v) targets[id] = v; else delete targets[id];
    setSaved({ ...saved, targets });
  };

  const byFirm = useMemo(() => {
    const out = new Map<string, typeof choices>();
    for (const c of choices) out.set(c.firm, [...(out.get(c.firm) ?? []), c]);
    return [...out.entries()];
  }, [choices]);
  const ticked = choices.filter(c => saved.ticked.includes(c.id));
  const runKey = JSON.stringify({ t: ticked.map(c => [c.id, saved.targets[c.id] ?? null]), riskPerContract, runs, seed, budget });
  const stale = ranWith !== null && ranWith !== runKey;

  const run = () => {
    workerRef.current?.terminate();
    const worker = new Worker(new URL('../../workers/firm-compare.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    const requestId = ++requestRef.current;
    setRows({});
    setOpen(new Set());
    setProgress({ done: 0, total: ticked.length });
    setRanWith(runKey);
    worker.onmessage = (e: MessageEvent<CompareMessage>) => {
      const m = e.data;
      if (m.requestId !== requestId) return;
      setRows(prev => ({ ...prev, [m.row.key]: m.row }));
      if (m.done >= m.total) { setProgress(null); worker.terminate(); }
      else setProgress({ done: m.done, total: m.total });
    };
    worker.postMessage({
      requestId, riskPerContract, runs, seed, budget,
      items: ticked.map(c => ({ key: c.id, setup: c.setup, maxTarget: saved.targets[c.id] ?? null })),
    } satisfies CompareRequest);
  };

  const results = ticked
    .map(c => ({ choice: c, row: rows[c.id] }))
    .filter((x): x is { choice: typeof x.choice; row: CompareRow } => !!x.row)
    .sort((a, b) => b.row.result.money.perEval.mean - a.row.result.money.perEval.mean);

  return (
    <Card className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-50">Compare firms: coin flip, all-in</h3>
        <p className="text-xs text-slate-500">
          Every trade wins with chance risk ÷ (risk + target). Each trade risks the whole room to the floor (as far as the contract and daily loss limits allow)
          and aims for the biggest target the rules allow, one trade a day, from the evaluation through every payout. No commissions or slippage.
          Contract limit uses your risk per contract ({money(riskPerContract)}) from "Your odds" below.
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
        <div className="space-y-2">
          <p className="text-xs text-slate-500">Max target per trade, if you want your own (empty = the rules decide):</p>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
            {ticked.map(c => (
              <Num key={c.id} label={c.label} value={saved.targets[c.id] ?? null} blank="Rules decide" onChange={v => setTarget(c.id, v)} />
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <Button onClick={run} disabled={progress !== null || ticked.length === 0}>
          {progress ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
          {progress ? `Running… ${progress.done} of ${progress.total}` : `Compare ${ticked.length} plan${ticked.length === 1 ? '' : 's'}`}
        </Button>
        <span className="text-xs text-slate-500">{runs.toLocaleString()} accounts each, seed {seed} (set below).</span>
        {stale && !progress && <span className="text-xs text-amber-300">Changed since the last run: run again to update.</span>}
      </div>

      {results.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 text-left text-xs text-slate-500">
                <th className="py-2 pr-3 font-medium">Plan</th>
                <th className="py-2 pr-3 font-medium">Cost</th>
                <th className="py-2 pr-3 font-medium">Pass eval</th>
                <th className="py-2 pr-3 font-medium">At least 1 payout</th>
                <th className="py-2 pr-3 font-medium">Avg payouts</th>
                <th className="py-2 pr-3 font-medium">Avg paid to you</th>
                <th className="py-2 pr-3 font-medium">Profit per account</th>
                <th className="py-2 pr-3 font-medium">Back per $1</th>
                <th className="py-2 pr-3 font-medium">Avg spend to 1st payout</th>
              </tr>
            </thead>
            <tbody>
              {results.map(({ choice, row }) => {
                const r = row.result;
                const s = choice.setup;
                const pass = r.eval.pass.p;
                const isOpen = open.has(choice.id);
                const allWin = row.path.reduce((x, st) => x * st.p, 1);
                return (
                  <Fragment key={choice.id}>
                    <tr onClick={() => setOpen(prev => { const next = new Set(prev); if (isOpen) next.delete(choice.id); else next.add(choice.id); return next; })} className="border-b border-slate-800 cursor-pointer hover:bg-slate-800/50">
                      <td className="py-2 pr-3 text-slate-200">
                        <span className="flex items-center gap-1">
                          {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                          {choice.label}
                          {s.verify.length > 0 && (
                            <span title={`Still to confirm:\n${s.verify.join('\n')}`}><AlertTriangle size={12} className="text-amber-400" /></span>
                          )}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono">{money(s.eval.fee + s.funded.activationFee)}{s.eval.billing === 'monthly' ? '/mo' : ''}</td>
                      <td className="py-2 pr-3 font-mono">{s.instant ? 'Instant' : pct(pass)}</td>
                      <td className="py-2 pr-3 font-mono">{pct(r.funded.atLeast[0].p)}</td>
                      <td className="py-2 pr-3 font-mono">{(r.funded.avgPayouts * pass).toFixed(2)}</td>
                      <td className="py-2 pr-3 font-mono">{money(r.funded.netPerFunded * pass)}</td>
                      <td className={`py-2 pr-3 font-mono font-semibold ${r.money.perEval.mean >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{money(r.money.perEval.mean)}</td>
                      <td className="py-2 pr-3 font-mono">${r.money.perDollar.toFixed(2)}</td>
                      <td className="py-2 pr-3 font-mono">{r.untilPayout.neverPaid.p > 0.5 ? 'Rarely pays' : money(r.untilPayout.avgSpent)}</td>
                    </tr>
                    {isOpen && (
                      <tr className="border-b border-slate-800 bg-slate-900/40">
                        <td colSpan={9} className="p-3 space-y-2">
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
          <p className="text-[11px] text-slate-500 mt-2">
            Profit per account = payouts kept (after the split) minus the evaluation and activation fees, averaged over every account bought, passed or not.
            Back per $1 = payouts kept for each $1 of fees. Avg spend to 1st payout = fees spent buying accounts one after another (resets after failed evaluations) until one pays.
            Click a row for the trade-by-trade path.
          </p>
        </div>
      )}
    </Card>
  );
}
