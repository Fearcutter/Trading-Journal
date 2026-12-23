import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useSettings } from '../../../context/SettingsContext';
import type { BacktestGroup } from '../../../types/settings';
import type { BacktestSession } from '../../../types/backtest';
import { formatDate } from '../../../utils/formatters';

/** Which trades the page looks at: one strategy (a saved backtest group plus live trades from a date), or everything. */
export default function StrategyBar({ group, liveFrom, offered }: {
  group: BacktestGroup | null;
  liveFrom: string | undefined;
  offered: { session: BacktestSession; trades: number }[];
}) {
  const { backtestGroups = [], updateSettings } = useSettings();
  const [open, setOpen] = useState(false);
  const edit = (change: Partial<BacktestGroup>) =>
    updateSettings({ backtestGroups: backtestGroups.map(g => (g.id === group?.id ? { ...g, ...change } : g)) });
  const field = 'px-3 py-1.5 bg-slate-800 border border-slate-600 rounded-lg text-sm text-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500';
  const count = offered.reduce((n, o) => n + o.trades, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 flex-wrap">
        {backtestGroups.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-slate-400">
            Strategy
            <select value={group?.id ?? 'all'} onChange={e => updateSettings({ confluenceStrategy: e.target.value })} className={field}>
              {backtestGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              <option value="all">All trades</option>
            </select>
          </label>
        )}
        {group && (
          <label className="flex items-center gap-2 text-sm text-slate-400">
            Live from
            {/* Saved on leaving the box, so a half-typed date never filters the page */}
            <input
              key={`${group.id}:${liveFrom ?? ''}`} type="date" defaultValue={liveFrom ?? ''} className={field}
              onBlur={e => { if (e.target.value !== (liveFrom ?? '')) edit({ liveFrom: e.target.value || undefined }); }}
            />
          </label>
        )}
      </div>
      {group && offered.length > 0 && (
        <div className="bg-sky-500/5 border border-sky-500/20 rounded-xl px-4 py-3">
          <button onClick={() => setOpen(v => !v)} aria-expanded={open} className="flex items-start gap-2 text-left text-sm text-slate-300 hover:text-slate-50">
            {open ? <ChevronDown size={16} className="mt-0.5 shrink-0" /> : <ChevronRight size={16} className="mt-0.5 shrink-0" />}
            {offered.length} backtest {offered.length === 1 ? "session isn't" : "sessions aren't"} in {group.name} ({count} trades). Do any belong?
          </button>
          {open && (
            <ul className="mt-2 divide-y divide-slate-700/50">
              {offered.map(({ session, trades }) => (
                <li key={session.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm text-slate-200 break-words">{session.name}</span>
                    <span className="text-xs text-slate-500">{trades} trades · created {formatDate(session.createdAt.slice(0, 10))}</span>
                  </span>
                  <span className="flex gap-2 shrink-0">
                    <button onClick={() => edit({ ids: [...group.ids, session.id] })} className="px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-500">Add</button>
                    <button onClick={() => edit({ notInGroup: [...(group.notInGroup ?? []), session.id] })} className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-700 text-slate-300 hover:text-slate-50">Not {group.name}</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
