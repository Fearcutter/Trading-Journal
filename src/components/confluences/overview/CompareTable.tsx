import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { MIN_SAMPLE, formatR } from '../../../utils/confluence-insights';
import type { LabelRow, Stat } from '../../../utils/confluence-overview';
import { BACKTEST_COLOR, LIVE_COLOR } from './colors';
import { Panel, StatLine, VerdictChip } from './parts';

const MIN = -1, MAX = 2;
const at = (r: number) => `${((Math.min(MAX, Math.max(MIN, r)) - MIN) / (MAX - MIN)) * 100}%`;

function Dot({ stat, color, name }: { stat: Stat; color: string; name: string }) {
  if (stat.r === null) return null;
  const few = stat.trades.length < MIN_SAMPLE;
  return (
    <span
      title={`${name}: ${formatR(stat.r)} a trade over ${stat.trades.length} trades`}
      className="absolute top-1/2 w-3 h-3 -ml-1.5 -mt-1.5 rounded-full ring-2 ring-slate-800"
      // Hollow = fewer than 10 trades
      style={few ? { left: at(stat.r), background: '#1e293b', border: `2px solid ${color}` } : { left: at(stat.r), background: color }}
    />
  );
}

/** Average R per trade, live and backtest on one line from -1R to +2R. */
function RPlot({ row }: { row: LabelRow }) {
  const { live, backtest } = row;
  const both = live.r !== null && backtest.r !== null;
  return (
    <span className="relative block h-5 mx-1.5" aria-hidden>
      <span className="absolute inset-x-0 top-1/2 h-px bg-slate-700" />
      <span className="absolute inset-y-0 w-px bg-slate-500" style={{ left: at(0) }} />
      {both && (
        <span
          className="absolute top-1/2 h-0.5 -mt-px bg-slate-500"
          style={{ left: at(Math.min(live.r!, backtest.r!)), right: `calc(100% - ${at(Math.max(live.r!, backtest.r!))})` }}
        />
      )}
      <Dot stat={backtest} color={BACKTEST_COLOR} name="Backtest" />
      <Dot stat={live} color={LIVE_COLOR} name="Live" />
    </span>
  );
}

const Key = ({ color, hollow, children }: { color: string; hollow?: boolean; children: React.ReactNode }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="w-2.5 h-2.5 rounded-full" style={hollow ? { border: `2px solid ${color}` } : { background: color }} /> {children}
  </span>
);

const COLS = 'md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(9rem,1fr)_17rem_8rem_1rem] md:items-center md:gap-4';

export default function CompareTable({ rows, hidden, onOpen }: { rows: LabelRow[]; hidden: Set<string>; onOpen: (row: LabelRow) => void }) {
  const [showHidden, setShowHidden] = useState(false);
  const [showFew, setShowFew] = useState(false);
  const hiddenCount = rows.filter(r => hidden.has(r.name)).length;
  const listed = rows.filter(r => showHidden || !hidden.has(r.name));
  const enough = listed.filter(r => r.verdict !== 'few');
  const few = listed.filter(r => r.verdict === 'few');
  const shown = showFew ? [...enough, ...few] : enough;
  const link = 'text-xs text-sky-300 hover:underline whitespace-nowrap';

  return (
    <Panel
      title="Live next to backtest"
      subtitle="Average R per trade for every trade with the confluence. Tap one to see it alone or with others, and its trades."
      action={hiddenCount > 0 && <button onClick={() => setShowHidden(v => !v)} className={link}>{showHidden ? 'Leave out' : 'Show'} {hiddenCount} hidden</button>}
    >
      <div className={`px-4 py-2 border-b border-slate-700/50 text-xs text-slate-400 ${COLS}`}>
        <span className="flex gap-3 flex-wrap">
          <Key color={LIVE_COLOR}>Live</Key><Key color={BACKTEST_COLOR}>Backtest</Key><Key color="#94a3b8" hollow>Under {MIN_SAMPLE} trades</Key>
        </span>
        <span className="relative block h-4 mt-2 md:mt-0 mx-1.5 font-mono text-[11px] text-slate-500" aria-hidden>
          {[-1, 0, 1, 2].map(r => <span key={r} className="absolute -translate-x-1/2" style={{ left: at(r) }}>{r > 0 ? `+${r}` : r}R</span>)}
        </span>
      </div>
      <ul className="divide-y divide-slate-700/50">
        {shown.map(row => (
          <li key={row.name}>
            <button onClick={() => onOpen(row)} className={`w-full text-left px-4 py-3 hover:bg-slate-700/30 transition-colors ${COLS}`}>
              <span className="flex items-center justify-between gap-2 min-w-0">
                <span className="min-w-0">
                  <span className="text-sm text-slate-100 break-words">{row.name}</span>
                  {hidden.has(row.name) && <span className="ml-2 text-[11px] text-slate-500">hidden</span>}
                  <span className="block text-xs text-slate-500">{row.type}</span>
                </span>
                <span className="md:hidden"><VerdictChip verdict={row.verdict} /></span>
              </span>
              <RPlot row={row} />
              <span className="flex md:flex-col flex-wrap gap-x-4 gap-y-0.5"><StatLine side="live" stat={row.live} /><StatLine side="backtest" stat={row.backtest} /></span>
              <span className="hidden md:block"><VerdictChip verdict={row.verdict} /></span>
              <ChevronRight size={16} className="hidden md:block text-slate-500" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {listed.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">No confluences on these trades yet.</p>}
      {few.length > 0 && (
        <button onClick={() => setShowFew(v => !v)} className={`w-full px-4 py-3 border-t border-slate-700/50 text-left ${link}`}>
          {showFew ? 'Leave out' : 'Show'} {few.length} with too few trades (under {MIN_SAMPLE} live or backtest)
        </button>
      )}
    </Panel>
  );
}
