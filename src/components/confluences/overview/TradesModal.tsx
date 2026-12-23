import { useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../../ui/Modal';
import type { Trade } from '../../../types/trade';
import { formatDate, formatPoints, formatTime } from '../../../utils/formatters';
import { formatR, tradeR } from '../../../utils/confluence-insights';
import type { Pair } from '../../../utils/confluence-overview';
import { rColor } from './colors';
import { StatLine } from './parts';

export interface OpenTrades {
  title: string;
  pair: Pair;
  /** The same confluence split by what else was on the trade. */
  split?: { label: string; pair: Pair }[];
}

const PAGE = 20;

function TradeItem({ trade, labels }: { trade: Trade; labels: string[] }) {
  const shot = trade.setupScreenshot || trade.resultScreenshot || trade.additionalScreenshots?.[0];
  const r = tradeR(trade);
  return (
    <li>
      <Link to={`/trades/${trade.id}`} className="flex gap-3 py-3 hover:bg-slate-700/30 rounded-lg">
        {shot
          ? <img src={shot} alt="" loading="lazy" className="w-28 h-16 object-cover rounded-md bg-slate-900 shrink-0" />
          : <span className="w-28 h-16 rounded-md bg-slate-900/60 flex items-center justify-center text-[11px] text-slate-500 shrink-0">No screenshot</span>}
        <span className="min-w-0 text-sm">
          <span className="block text-slate-200">
            {formatDate(trade.date.slice(0, 10))} {formatTime(trade.time)} · {trade.direction === 'long' ? 'Long' : 'Short'}
          </span>
          <span className={`font-mono text-xs ${rColor(trade.pointsPL)}`}>{formatPoints(trade.pointsPL)} pts{r !== null && ` · ${formatR(r)}`}</span>
          <span className="block text-xs text-slate-400 break-words">{labels.join(' · ') || 'Nothing tagged'}</span>
        </span>
      </Link>
    </li>
  );
}

export default function TradesModal({ open, onClose, labelsOf }: { open: OpenTrades | null; onClose: () => void; labelsOf: (t: Trade) => string[] }) {
  const [side, setSide] = useState<'live' | 'backtest'>(open?.pair.live.trades.length ? 'live' : 'backtest');
  const [limit, setLimit] = useState(PAGE);
  if (!open) return null;
  const trades = [...open.pair[side].trades].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  return (
    <Modal open onOpenChange={o => { if (!o) onClose(); }} title={open.title} wide>
      {open.split ? (
        <ul className="mb-4 divide-y divide-slate-700/50 border border-slate-700 rounded-lg">
          {[{ label: 'All of them', pair: open.pair }, ...open.split].map(({ label, pair }) => (
            <li key={label} className="px-3 py-2">
              <p className="text-sm text-slate-200">{label}</p>
              <p className="flex flex-wrap gap-x-4 gap-y-0.5"><StatLine side="live" stat={pair.live} /><StatLine side="backtest" stat={pair.backtest} /></p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex flex-wrap gap-x-4 gap-y-0.5 mb-4"><StatLine side="live" stat={open.pair.live} /><StatLine side="backtest" stat={open.pair.backtest} /></p>
      )}
      <div className="flex gap-2 mb-1">
        {(['live', 'backtest'] as const).map(s => (
          <button key={s} aria-pressed={side === s} onClick={() => { setSide(s); setLimit(PAGE); }} className={`px-3 py-1 text-xs font-medium rounded-full ${side === s ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-300'}`}>
            {s === 'live' ? 'Live' : 'Backtest'} ({open.pair[s].trades.length})
          </button>
        ))}
      </div>
      <ul className="divide-y divide-slate-700/50">{trades.slice(0, limit).map(t => <TradeItem key={t.id} trade={t} labels={labelsOf(t)} />)}</ul>
      {trades.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No trades here.</p>}
      {trades.length > limit && <button onClick={() => setLimit(l => l + PAGE)} className="w-full py-2 text-sm text-sky-300 hover:underline">Show {Math.min(PAGE, trades.length - limit)} more</button>}
    </Modal>
  );
}
