import { AlertTriangle, ChevronRight, Eye, TrendingUp } from 'lucide-react';
import type { Pair, Standout } from '../../../utils/confluence-overview';
import { Panel } from './parts';

const TONES = {
  good: { Icon: TrendingUp, className: 'text-emerald-400 bg-emerald-500/10' },
  bad: { Icon: AlertTriangle, className: 'text-rose-400 bg-rose-500/10' },
  watch: { Icon: Eye, className: 'text-sky-300 bg-sky-500/10' },
};

export default function Standouts({ items, onOpen }: { items: Standout[]; onOpen: (title: string, pair: Pair) => void }) {
  return (
    <Panel title="What stands out" subtitle="Things to test, not rules: with this many comparisons, some will look good or bad by luck.">
      {items.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">Nothing stands out yet. This fills in as you tag more trades.</p>}
      <ul className="divide-y divide-slate-700/50">
        {items.map(s => {
          const { Icon, className } = TONES[s.tone];
          return (
            <li key={s.id}>
              <button onClick={() => onOpen(s.title, s.pair)} className="w-full text-left flex items-start gap-3 px-4 py-3 hover:bg-slate-700/30 transition-colors">
                <span className={`shrink-0 p-1.5 rounded-lg ${className}`}><Icon size={16} aria-hidden /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm text-slate-100">
                    {s.title}
                    {s.early && <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-700 text-[11px] text-slate-300 whitespace-nowrap">Early: {s.pair.live.trades.length} live trades</span>}
                  </span>
                  <span className="block text-xs text-slate-400 mt-0.5">{s.detail}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 mt-1 text-slate-500" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
