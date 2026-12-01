import { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle, X } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Field, Num, fieldCls } from '../ror-sim/fields';
import { useApexAccounts } from '../../context/ApexAccountContext';
import { money } from '../../utils/ror-sim/format';
import type { ApexAccount, FeeKind } from '../../types/apex-account';
import type { TrackedAccount } from '../../utils/funded-tracker';
import { nextTrade } from '../../utils/funded-plan';
import { useAccountForecast, type OddsSource } from './useAccountForecast';
import type { Trade } from '../../types/trade';

const FEE_LABELS: Record<FeeKind, string> = { eval: 'Evaluation', reset: 'Reset', activation: 'Activation', other: 'Other' };
const today = () => new Date().toISOString().slice(0, 10);

function Box({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="bg-slate-700/30 rounded-lg p-2.5">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-bold font-mono ${tone ?? 'text-slate-50'}`}>{value}</p>
    </div>
  );
}

/** A firm-rule account: where it stands, its payouts and fees, and stage changes. */
export default function FirmAccountDetail({ account, tracked, trades, liveSessionIds, open, onOpenChange, onEdit, readOnly }: {
  account: ApexAccount;
  tracked: TrackedAccount;
  trades: Trade[];
  liveSessionIds: ReadonlySet<string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  readOnly: boolean;
}) {
  const { updateFirmAccount } = useApexAccounts();
  const rules = account.rules!;
  const [passDate, setPassDate] = useState(today());
  const [activation, setActivation] = useState<number | null>(rules.funded.activationFee);
  const [payoutDate, setPayoutDate] = useState(today());
  const [payoutGross, setPayoutGross] = useState<number | null>(tracked.stage === 'funded' ? tracked.available || null : null);
  const [feeKind, setFeeKind] = useState<FeeKind>('reset');
  const [feeAmount, setFeeAmount] = useState<number | null>(rules.eval.resetFee);
  const [feeDate, setFeeDate] = useState(today());

  const fees = account.fees ?? [];
  const payouts = [...(account.payouts ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const kept = payouts.reduce((s, p) => s + p.gross, 0) * rules.funded.split;
  const feeTotal = fees.reduce((s, f) => s + f.amount, 0);
  const active = account.status === 'active';
  const next = active ? nextTrade(account, tracked) : null;
  const [source, setSource] = useState<OddsSource>('all');
  const { forecast, live } = useAccountForecast(account, tracked, trades, liveSessionIds, source);
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  const pass = () => {
    const newFees = activation ? [...fees, { id: uuidv4(), date: passDate, kind: 'activation' as const, amount: activation }] : fees;
    updateFirmAccount(account.id, { stage: 'funded', passedOn: passDate, opening: undefined, fees: newFees });
    toast.success(`${account.label} moved to Funded`);
  };

  const addPayout = () => {
    if (!payoutGross || payoutGross <= 0) { toast.error('Enter the payout amount'); return; }
    updateFirmAccount(account.id, { payouts: [...(account.payouts ?? []), { id: uuidv4(), date: payoutDate, gross: payoutGross }] });
    toast.success(`Payout of ${money(payoutGross)} recorded`);
    setPayoutGross(null);
  };

  const addFee = () => {
    if (!feeAmount || feeAmount <= 0) { toast.error('Enter the fee'); return; }
    updateFirmAccount(account.id, { fees: [...fees, { id: uuidv4(), date: feeDate, kind: feeKind, amount: feeAmount }] });
    toast.success('Fee recorded');
  };

  const setStatus = (status: ApexAccount['status'], message: string) => {
    updateFirmAccount(account.id, { status });
    toast.success(message);
    onOpenChange(false);
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`${account.label} · ${account.firmLabel ?? rules.name}`} wide>
      <div className="space-y-5">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Box label="Balance" value={money(tracked.balance)} tone={tracked.balance >= rules.size ? 'text-emerald-400' : 'text-rose-400'} />
          <Box label={tracked.locked ? 'Floor (locked)' : 'Floor'} value={money(tracked.floor)} />
          <Box label="Room to floor" value={money(tracked.room)} tone={tracked.room < 500 ? 'text-rose-400' : undefined} />
          {tracked.stage === 'eval'
            ? <Box label="Profit / target" value={`${money(tracked.profit)} / ${money(tracked.target)}`} />
            : <Box label="Can withdraw now" value={money(tracked.available)} tone={tracked.needs.length === 0 ? 'text-emerald-400' : undefined} />}
        </div>

        {tracked.touchedFloor && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
            <span className="flex items-center gap-2"><AlertTriangle size={14} /> The balance reached the floor on {tracked.touchedFloor}. This account looks blown.</span>
            {!readOnly && active && <Button size="sm" variant="danger" onClick={() => setStatus('blown', `${account.label} marked blown`)}>Mark blown</Button>}
          </div>
        )}

        <div>
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            {tracked.stage === 'eval' ? 'To pass the evaluation' : `To the next payout (#${tracked.payoutsTaken + 1})`}
          </h4>
          {tracked.needs.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-emerald-400">
              <CheckCircle size={14} /> {tracked.stage === 'eval' ? 'Every rule to pass is met.' : 'A payout can be requested.'}
            </p>
          ) : (
            <ul className="list-disc pl-5 text-sm text-slate-300 space-y-0.5">
              {tracked.needs.map(n => <li key={n}>{n}</li>)}
            </ul>
          )}
          {tracked.stage === 'eval' && tracked.bestDayShare !== null && rules.eval.consistencyPct !== null && (
            <p className="text-xs text-slate-500 mt-1">Best day: {money(tracked.bestDay)} = {Math.round(tracked.bestDayShare * 100)}% of profit (max {rules.eval.consistencyPct}%)</p>
          )}
          {tracked.stage === 'funded' && !tracked.finished && (
            <p className="text-xs text-slate-500 mt-1">
              This cycle: {money(tracked.cycleProfit)} profit over {tracked.cycleDays} day{tracked.cycleDays === 1 ? '' : 's'}.
              Full payout of {money(tracked.goal)} at a {money(tracked.goalBalance)} balance.
            </p>
          )}
        </div>

        {next && (
          <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-sm">
            <p className="text-xs text-slate-500 mb-1">{account.plan?.strategy.name} · {next.phase}</p>
            <p className="text-slate-200">
              Plan says next: risk <span className="font-mono text-rose-300">{money(next.risk)}</span> to make{' '}
              <span className="font-mono text-emerald-300">{money(next.reward)}</span>
              {' '}({next.contracts} contract{next.contracts === 1 ? '' : 's'} at your usual stop)
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Up to {next.maxTradesPerDay} trade{next.maxTradesPerDay === 1 ? '' : 's'} a day
              {next.stopAfterWin ? ', stop after a win' : ''}{next.stopAfterLoss ? ', stop after a loss' : ''}.
            </p>
          </div>
        )}
        {forecast && (
          <div className="rounded-lg border border-slate-700 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Forecast from today</h4>
              <select className="px-2 py-1 bg-slate-900 border border-slate-600 rounded-md text-xs text-slate-200" value={source} onChange={e => setSource(e.target.value as OddsSource)}>
                <option value="all">Using all my live trades</option>
                <option value="account">Using this account's trades only</option>
              </select>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Box
                label={forecast.stage === 'eval' ? 'Passes' : `Reaches payout #${tracked.stage === 'funded' ? tracked.payoutsTaken + 1 : 1}`}
                value={pct(forecast.success.p)}
                tone="text-emerald-400"
              />
              <Box label={forecast.stage === 'eval' ? 'Fails' : 'Blown first'} value={pct(forecast.failure.p)} tone="text-rose-400" />
              <Box label="Days to get there" value={forecast.avgDays === null ? '—' : forecast.avgDays.toFixed(1)} />
              <Box label="Trades to get there" value={forecast.avgTrades === null ? '—' : forecast.avgTrades.toFixed(1)} />
            </div>
            <p className="text-xs text-slate-500">
              {live
                ? <>From {live.trades} real trade{live.trades === 1 ? '' : 's'}: {pct(live.odds.winRate)} win rate (likely {pct(live.winRateLow)}–{pct(live.winRateHigh)}) at {live.odds.rewardRisk.toFixed(2)} reward:risk.{live.trades < 30 ? ' Few trades so far, so treat this as rough.' : ''}</>
                : <>No real trades with a stop yet, so this uses the simulator's odds ({pct(account.plan!.odds.winRate)} win rate).</>}
              {' '}Plays this plan forward {forecast.runs.toLocaleString()} times from today's balance and floor.
              {forecast.unfinished > 0.01 ? ` ${pct(forecast.unfinished)} were still going after ${forecast.stage === 'eval' ? 120 : 500} days.` : ''}
            </p>
          </div>
        )}

        {!account.plan && active && (
          <p className="text-xs text-slate-500">No trading plan picked. Edit the account to pick one and see what the plan says to trade next.</p>
        )}

        {!readOnly && active && tracked.stage === 'eval' && (
          <div className="rounded-lg border border-slate-700 p-3 space-y-2">
            <h4 className="text-sm font-medium text-slate-200">Passed the evaluation?</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
              <Field label="Passed on"><input type="date" className={fieldCls} value={passDate} onChange={e => setPassDate(e.target.value)} /></Field>
              <Num label="Activation fee paid ($)" value={activation} onChange={setActivation} />
              <Button size="sm" onClick={pass}>Passed → Funded</Button>
              <Button size="sm" variant="ghost" onClick={() => setStatus('blown', `${account.label} marked failed`)}>Failed it</Button>
            </div>
            <p className="text-xs text-slate-500">Trades after the pass date count toward the funded account, starting from a fresh {money(rules.size)} balance.</p>
          </div>
        )}

        {tracked.stage === 'funded' && (
          <div>
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Payouts</h4>
            {payouts.length === 0 ? <p className="text-sm text-slate-500">None yet.</p> : (
              <table className="w-full text-sm mb-2">
                <tbody>
                  {payouts.map((p, i) => (
                    <tr key={p.id} className="border-b border-slate-700/50">
                      <td className="py-1 pr-3 text-slate-400">#{i + 1}</td>
                      <td className="py-1 pr-3 text-slate-300">{p.beforeTracking ? 'Before tracking' : p.date}</td>
                      <td className="py-1 pr-3 font-mono text-slate-200">{money(p.gross)}</td>
                      <td className="py-1 pr-3 font-mono text-emerald-300">{money(p.gross * rules.funded.split)} kept</td>
                      <td className="py-1 text-right">
                        {!readOnly && (
                          <button onClick={() => updateFirmAccount(account.id, { payouts: (account.payouts ?? []).filter(x => x.id !== p.id) })} className="p-1 text-slate-500 hover:text-rose-400" title="Remove">
                            <X size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!readOnly && active && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
                <Field label="Date"><input type="date" className={fieldCls} value={payoutDate} onChange={e => setPayoutDate(e.target.value)} /></Field>
                <Num label="Amount withdrawn ($)" value={payoutGross} onChange={setPayoutGross} hint="Before the profit split" />
                <Button size="sm" onClick={addPayout}>Record payout</Button>
              </div>
            )}
          </div>
        )}

        <div>
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Fees paid</h4>
          {fees.length === 0 ? <p className="text-sm text-slate-500">None recorded.</p> : (
            <table className="w-full text-sm mb-2">
              <tbody>
                {fees.map(f => (
                  <tr key={f.id} className="border-b border-slate-700/50">
                    <td className="py-1 pr-3 text-slate-300">{FEE_LABELS[f.kind]}</td>
                    <td className="py-1 pr-3 text-slate-400">{f.date}</td>
                    <td className="py-1 pr-3 font-mono text-rose-300">{money(f.amount)}</td>
                    <td className="py-1 text-right">
                      {!readOnly && (
                        <button onClick={() => updateFirmAccount(account.id, { fees: fees.filter(x => x.id !== f.id) })} className="p-1 text-slate-500 hover:text-rose-400" title="Remove">
                          <X size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!readOnly && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
              <Field label="Fee">
                <select className={fieldCls} value={feeKind} onChange={e => setFeeKind(e.target.value as FeeKind)}>
                  {Object.entries(FEE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </Field>
              <Field label="Date"><input type="date" className={fieldCls} value={feeDate} onChange={e => setFeeDate(e.target.value)} /></Field>
              <Num label="Amount ($)" value={feeAmount} onChange={setFeeAmount} />
              <Button size="sm" variant="secondary" onClick={addFee}>Add fee</Button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-700 pt-3">
          <p className="text-sm text-slate-300">
            Kept from payouts <span className="font-mono text-emerald-300">{money(kept)}</span>
            {' − '}fees <span className="font-mono text-rose-300">{money(feeTotal)}</span>
            {' = '}<span className={`font-mono font-semibold ${kept - feeTotal >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{money(kept - feeTotal)}</span>
          </p>
          {!readOnly && (
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={onEdit}>Edit</Button>
              {active ? (
                <>
                  <Button size="sm" variant="ghost" onClick={() => setStatus('completed', `${account.label} marked completed`)}>Mark completed</Button>
                  <Button size="sm" variant="ghost" onClick={() => setStatus('blown', `${account.label} marked blown`)}>Mark blown</Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setStatus('active', `${account.label} reactivated`)}>Reactivate</Button>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
