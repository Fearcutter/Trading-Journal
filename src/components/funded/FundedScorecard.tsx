import { useMemo } from 'react';
import Card from '../ui/Card';
import { money } from '../../utils/ror-sim/format';
import type { ApexAccount } from '../../types/apex-account';
import type { Trade } from '../../types/trade';
import type { TrackedAccount } from '../../utils/funded-tracker';
import { liveOdds } from '../../utils/funded-forecast';
import { scorecard, type Rate } from '../../utils/funded-scorecard';
import { liveTradesOf } from './useAccountForecast';

const MIN_TO_JUDGE = 5;
const pct = (x: number) => `${Math.round(x * 100)}%`;

function RealRate({ r, pending }: { r: Rate; pending?: number }) {
  if (r.p === null) return <span className="text-slate-500">—{pending ? ` (${pending} still going)` : ''}</span>;
  return (
    <span>
      <span className="font-mono text-slate-100">{r.k} of {r.n}</span>{' '}
      <span className="text-slate-400">({pct(r.p)})</span>
      {r.n < MIN_TO_JUDGE
        ? <span className="block text-[11px] text-amber-400/80">too few to judge</span>
        : <span className="block text-[11px] text-slate-500">likely {pct(r.lo)}–{pct(r.hi)}</span>}
      {pending ? <span className="block text-[11px] text-slate-500">{pending} still going</span> : null}
    </span>
  );
}

/** Each plan's real results next to what the simulator predicted for the same rules and plan. */
export default function FundedScorecard({ accounts, tracked, trades, liveSessionIds }: {
  accounts: ApexAccount[];
  tracked: Map<string, TrackedAccount>;
  trades: Trade[];
  liveSessionIds: ReadonlySet<string>;
}) {
  const live = useMemo(() => liveTradesOf(trades, liveSessionIds), [trades, liveSessionIds]);
  const groups = useMemo(
    () => scorecard(accounts, tracked, a => liveOdds(live, a.plan!.odds)?.odds ?? a.plan!.odds),
    [accounts, tracked, live],
  );
  if (!groups.length) return null;

  return (
    <Card className="space-y-3">
      <div>
        <h3 className="text-sm font-medium text-slate-300">Plan vs reality</h3>
        <p className="text-xs text-slate-500">
          Your accounts grouped by trading plan: what really happened, next to what the simulator predicts for the same rules and plan
          at your real live win rate. Rates only count accounts whose outcome is known.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-700 text-left text-xs text-slate-500">
              <th className="py-1.5 pr-3 font-medium">Plan</th>
              <th className="py-1.5 pr-3 font-medium"></th>
              <th className="py-1.5 pr-3 font-medium">Eval pass</th>
              <th className="py-1.5 pr-3 font-medium">1st payout (funded)</th>
              <th className="py-1.5 pr-3 font-medium">Blown before payout</th>
              <th className="py-1.5 pr-3 font-medium">Days to 1st payout</th>
              <th className="py-1.5 font-medium">Net per account</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(g => (
              <FragmentRows key={g.key} group={g} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-slate-500">
        Net per account = payouts kept minus fees, divided by every account on that plan (including ones still running).
        Accounts added straight as funded don't count toward the eval pass rate.
      </p>
    </Card>
  );
}

function FragmentRows({ group: g }: { group: ReturnType<typeof scorecard>[number] }) {
  const p = g.predicted;
  return (
    <>
      <tr className="align-top">
        <td className="pt-2 pr-3 text-slate-200" rowSpan={2}>
          {g.plan}
          <span className="block text-[11px] text-slate-500">{g.real.accounts} account{g.real.accounts === 1 ? '' : 's'}</span>
        </td>
        <td className="pt-2 pr-3 text-xs text-slate-400">Real</td>
        <td className="pt-2 pr-3"><RealRate r={g.real.evalPass} pending={g.real.evalsPending} /></td>
        <td className="pt-2 pr-3"><RealRate r={g.real.firstPayout} pending={g.real.fundedPending} /></td>
        <td className="pt-2 pr-3"><RealRate r={g.real.blownBeforePayout} /></td>
        <td className="pt-2 pr-3 font-mono text-slate-100">{g.real.avgDaysToFirst === null ? '—' : g.real.avgDaysToFirst.toFixed(1)}</td>
        <td className={`pt-2 font-mono ${g.real.netPerAccount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{money(g.real.netPerAccount)}</td>
      </tr>
      <tr className="border-b border-slate-700/50 text-slate-400">
        <td className="pb-2 pr-3 text-xs">Predicted</td>
        <td className="pb-2 pr-3 font-mono">{p ? pct(p.evalPass) : '—'}</td>
        <td className="pb-2 pr-3 font-mono">{p ? pct(p.firstPayoutIfFunded) : '—'}</td>
        <td className="pb-2 pr-3 font-mono">{p ? pct(p.blownBeforePayout) : '—'}</td>
        <td className="pb-2 pr-3 font-mono">{p?.avgDaysToFirst == null ? '—' : p.avgDaysToFirst.toFixed(1)}</td>
        <td className="pb-2 font-mono">{p ? money(p.netPerEval) : '—'}</td>
      </tr>
    </>
  );
}
