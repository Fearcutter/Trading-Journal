import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { formatR } from '../../../utils/confluence-insights';
import { BACKTEST_COLOR, LIVE_COLOR, rColor } from './colors';
import type { Stat, Verdict } from '../../../utils/confluence-overview';

const VERDICTS: Record<Verdict, { label: string; className: string; Icon: typeof CheckCircle2 }> = {
  holding: { label: 'Holding up', className: 'text-emerald-300 bg-emerald-500/10', Icon: CheckCircle2 },
  weaker: { label: 'Weaker live', className: 'text-amber-300 bg-amber-500/10', Icon: AlertTriangle },
  failing: { label: 'Not holding up', className: 'text-rose-300 bg-rose-500/10', Icon: XCircle },
  few: { label: 'Too few trades', className: 'text-slate-400 bg-slate-700/50', Icon: CircleDashed },
};

export function VerdictChip({ verdict }: { verdict: Verdict }) {
  const { label, className, Icon } = VERDICTS[verdict];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${className}`}>
      <Icon size={12} aria-hidden /> {label}
    </span>
  );
}

/** "7 won · 5 lost  +0.26R", with a dot saying which side it is. */
export function StatLine({ side, stat }: { side: 'live' | 'backtest'; stat: Stat }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 text-xs whitespace-nowrap">
      <span className="w-2 h-2 rounded-full self-center" style={{ background: side === 'live' ? LIVE_COLOR : BACKTEST_COLOR }} aria-hidden />
      <span className="text-slate-500">{side === 'live' ? 'Live' : 'Backtest'}</span>
      {stat.trades.length === 0 ? <span className="text-slate-500">none</span> : (
        <>
          <span className="text-slate-300">{stat.won} won · {stat.lost} lost{stat.even > 0 && ` · ${stat.even} even`}</span>
          <span className={`font-mono font-medium ${rColor(stat.r)}`}>{formatR(stat.r)}</span>
        </>
      )}
    </span>
  );
}

export function Panel({ title, subtitle, children, action }: { title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="bg-slate-800 border border-slate-700 rounded-xl">
      <div className="px-4 py-3 border-b border-slate-700 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium text-slate-200">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
