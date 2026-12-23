import { useMemo, useState } from 'react';
import { formatR } from '../../../utils/confluence-insights';
import { byTypeCount, typeCell, type Pair, type Tags } from '../../../utils/confluence-overview';
import { rColor } from './colors';
import { Panel, StatLine } from './parts';

/** Below this, a square has no colour: one or two trades say nothing. */
const MIN_COLOR = 5;

/** Green for making R, red for losing, stronger further from zero; grey around zero. */
function cellColor(r: number | null, n: number) {
  if (r === null || n < MIN_COLOR) return 'rgb(51 65 85 / 0.35)';
  if (Math.abs(r) < 0.05) return 'rgb(71 85 105 / 0.6)';
  const strength = 0.15 + Math.min(1, Math.abs(r)) * 0.4;
  return r > 0 ? `rgb(16 185 129 / ${strength})` : `rgb(244 63 94 / ${strength})`;
}

export default function TypeGrid({ tags, order, onOpen }: { tags: Tags; order: string[]; onOpen: (title: string, pair: Pair) => void }) {
  const [side, setSide] = useState<'live' | 'backtest'>('live');
  const types = useMemo(() => {
    const used = new Set([...tags.live, ...tags.backtest].flatMap(t => t.types));
    return order.filter(t => used.has(t));
  }, [tags, order]);
  const counts = useMemo(() => byTypeCount(tags).filter(b => b.label !== 'No confluences' || b.pair.live.trades.length + b.pair.backtest.trades.length > 0), [tags]);
  const cells = useMemo(() => types.map((a, i) => types.slice(0, i + 1).map(b => ({ a, b, pair: typeCell(tags, a, b) }))), [types, tags]);

  return (
    <Panel title="Stacking" subtitle="How many different types were on the trade, then which types go well together.">
      <div className={`grid grid-cols-1 gap-3 p-4 ${counts.length > 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'}`}>
        {counts.map(({ label, pair }) => (
          <button key={label} onClick={() => onOpen(label, pair)} className="text-left bg-slate-900/50 border border-slate-700 rounded-lg p-3 hover:border-slate-500 transition-colors">
            <span className="block text-sm text-slate-200 mb-1.5">{label}</span>
            <span className="flex flex-col gap-0.5"><StatLine side="live" stat={pair.live} /><StatLine side="backtest" stat={pair.backtest} /></span>
          </button>
        ))}
      </div>
      {types.length > 1 && (
        <div className="px-4 pb-4">
          <div className="flex items-center justify-between gap-3 mb-2">
            <p className="text-xs text-slate-400">Tap a square to see trades with both types, whatever else they had. The diagonal is that type on its own.</p>
            <div className="flex rounded-lg overflow-hidden border border-slate-600 shrink-0">
              {(['live', 'backtest'] as const).map(s => (
                <button key={s} onClick={() => setSide(s)} aria-pressed={side === s} className={`px-3 py-1 text-xs font-medium ${side === s ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-400 hover:text-slate-200'}`}>
                  {s === 'live' ? 'Live' : 'Backtest'}
                </button>
              ))}
            </div>
          </div>
          <table className="w-full table-fixed border-separate" style={{ borderSpacing: 2 }}>
            <tbody>
              {cells.map((row, i) => (
                <tr key={types[i]}>
                  <th scope="row" className="w-[4.5rem] sm:w-28 pr-2 text-right text-[11px] sm:text-xs font-medium text-slate-400">{types[i]}</th>
                  {types.map((_, j) => {
                    const cell = row[j];
                    if (!cell) return <td key={j} />;
                    const stat = cell.pair[side], n = stat.trades.length;
                    const title = cell.a === cell.b ? `${cell.a} on its own` : `${cell.b} + ${cell.a}`;
                    return (
                      <td key={j} className="p-0">
                        <button
                          onClick={() => onOpen(title, cell.pair)}
                          disabled={cell.pair.live.trades.length + cell.pair.backtest.trades.length === 0}
                          title={`${title}: ${n} trades`}
                          aria-label={`${title}: ${n} trades, ${formatR(stat.r)}`}
                          className="w-full h-14 rounded-md flex flex-col items-center justify-center enabled:hover:ring-2 ring-slate-400"
                          style={{ background: cellColor(stat.r, n) }}
                        >
                          {n === 0 ? <span className="text-xs text-slate-500">none</span> : (
                            <>
                              <span className={`font-mono text-xs sm:text-sm ${n < MIN_COLOR ? 'text-slate-400' : 'text-slate-50 font-semibold'}`}>{formatR(stat.r)}</span>
                              <span className="text-[11px] text-slate-300">{stat.won}–{stat.lost}{stat.even > 0 && `–${stat.even}`}</span>
                            </>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td />
                {types.map(t => <th key={t} scope="col" className="pt-1 text-[11px] sm:text-xs font-medium text-slate-400 break-words align-top">{t}</th>)}
              </tr>
            </tbody>
          </table>
          <p className="text-xs text-slate-500 mt-2">
            Each square: average R, then won–lost–even. <span className={rColor(1)}>Green</span> made R, <span className={rColor(-1)}>red</span> lost it, grey has under {MIN_COLOR} trades or is about even.
          </p>
        </div>
      )}
    </Panel>
  );
}
