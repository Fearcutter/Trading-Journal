import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTrades } from '../context/TradeContext';
import { useLiveSession } from '../context/LiveSessionContext';
import { useBacktest } from '../context/BacktestContext';
import { useSettings } from '../context/SettingsContext';
import EmptyState from '../components/ui/EmptyState';
import Button from '../components/ui/Button';
import { Layers, PlusCircle } from 'lucide-react';
import OverlapScopeToggle, { type OverlapScope } from '../components/filters/OverlapScopeToggle';
import ConfluencesTab from '../components/confluences/ConfluencesTab';
import ConfluenceOverview from '../components/confluences/overview/ConfluenceOverview';
import StrategyBar from '../components/confluences/overview/StrategyBar';
import type { TradeScope } from '../utils/confluence-insights';
import { backtestsNotInGroup, groupLiveFrom, splitTrades } from '../utils/confluence-overview';
import BacktestPicker from '../components/confluences/BacktestPicker';
import { useBacktestPick } from '../components/confluences/useBacktestPick';

const SCOPES: { key: TradeScope; label: string }[] = [
  { key: 'live', label: 'Live' },
  { key: 'backtest', label: 'Backtest' },
  { key: 'all', label: 'All' },
];

const NO_IDS: string[] = [];

export default function ConfluencesPage() {
  const { trades, loading } = useTrades();
  const { sessions: liveSessions, loading: liveLoading } = useLiveSession();
  const { sessions: backtestSessions, folders, loading: backtestLoading } = useBacktest();
  const { backtestGroups, confluenceStrategy, settingsLoading } = useSettings();
  const [view, setView] = useState<'overview' | 'tables'>('overview');
  const [tradeScope, setTradeScope] = useState<TradeScope>('live');
  const [overlapScope, setOverlapScope] = useState<OverlapScope>('exclude');
  const [pickedIds, setPickedIds] = useState<string[]>(NO_IDS);

  // The chosen strategy, or the first saved group we can find a live start for
  const { group, liveFrom } = useMemo(() => {
    const options = (backtestGroups ?? []).map(g => ({ group: g, liveFrom: groupLiveFrom(g, liveSessions, trades) }));
    const found = options.find(o => o.group.id === confluenceStrategy) ?? (confluenceStrategy === 'all' ? undefined : options.find(o => o.liveFrom));
    return found ?? { group: null, liveFrom: undefined };
  }, [backtestGroups, confluenceStrategy, liveSessions, trades]);

  const pick = useBacktestPick(group ? group.ids : pickedIds);
  const { live, backtest } = useMemo(() => splitTrades(
    overlapScope === 'exclude' ? trades.filter(t => !t.overlap) : trades,
    new Set(liveSessions.map(s => s.id)),
    pick ?? new Set(backtestSessions.map(s => s.id)),
    liveFrom,
  ), [trades, liveSessions, backtestSessions, overlapScope, pick, liveFrom]);
  const tableTrades = useMemo(
    () => (tradeScope === 'live' ? live : tradeScope === 'backtest' ? backtest : [...live, ...backtest]),
    [tradeScope, live, backtest],
  );
  const offered = useMemo(() => (group ? backtestsNotInGroup(group, backtestSessions, folders, trades, liveFrom) : []), [group, backtestSessions, folders, trades, liveFrom]);

  if (loading || liveLoading || backtestLoading || settingsLoading) return <p className="py-12 text-center text-sm text-slate-500">Loading…</p>;

  if (trades.length === 0) {
    return (
      <EmptyState
        icon={<Layers size={48} />}
        title="No trades yet"
        description="Category analytics will appear here once you add trades."
        action={
          <Link to="/live-trading">
            <Button><PlusCircle size={16} /> Add First Trade</Button>
          </Link>
        }
      />
    );
  }

  const tab = (key: 'overview' | 'tables', label: string) => (
    <button
      onClick={() => setView(key)}
      aria-pressed={view === key}
      className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${view === key ? 'border-blue-500 text-slate-50' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex border-b border-slate-700">{tab('overview', 'Overview')}{tab('tables', 'Detailed tables')}</div>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <StrategyBar group={group} liveFrom={liveFrom} offered={offered} />
        <OverlapScopeToggle value={overlapScope} onChange={setOverlapScope} />
      </div>
      {!group && backtestSessions.length > 0 && (view === 'overview' || tradeScope !== 'live') && <BacktestPicker value={pickedIds} onChange={setPickedIds} />}
      {view === 'overview' ? <ConfluenceOverview live={live} backtest={backtest} /> : (
        <>
          <div className="flex w-fit rounded-lg overflow-hidden border border-slate-600">
            {SCOPES.map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setTradeScope(key)}
                className={`px-3 py-1.5 text-sm font-medium transition-colors ${tradeScope === key ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-400 hover:text-slate-200'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <ConfluencesTab trades={tableTrades} />
        </>
      )}
    </div>
  );
}
