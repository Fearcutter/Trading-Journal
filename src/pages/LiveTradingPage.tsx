import { useState, useMemo } from 'react';
import { useView } from '../context/ViewContext';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Folder, TrendingUp, Trash2, Plus, X, FolderInput } from 'lucide-react';
import { useLiveSession } from '../context/LiveSessionContext';
import { useBacktest } from '../context/BacktestContext';
import { useTrades } from '../context/TradeContext';
import { useSettings } from '../context/SettingsContext';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import EmptyState from '../components/ui/EmptyState';
import CoachShareToggle from '../components/ui/CoachShareToggle';
import { formatPercent } from '../utils/formatters';
import type { LiveSession } from '../types/live-session';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useSessionYears } from '../hooks/useSessionYears';
import { usePLFormatter, getTradeValue } from '../hooks/usePLFormatter';

const COLOR_OPTIONS = [
  { name: 'blue', bg: 'bg-blue-500', ring: 'ring-blue-500' },
  { name: 'emerald', bg: 'bg-emerald-500', ring: 'ring-emerald-500' },
  { name: 'violet', bg: 'bg-violet-500', ring: 'ring-violet-500' },
  { name: 'amber', bg: 'bg-amber-500', ring: 'ring-amber-500' },
  { name: 'rose', bg: 'bg-rose-500', ring: 'ring-rose-500' },
  { name: 'cyan', bg: 'bg-cyan-500', ring: 'ring-cyan-500' },
];

const SESSION_DOT_COLORS: Record<string, string> = {
  blue: 'bg-blue-500',
  emerald: 'bg-emerald-500',
  violet: 'bg-violet-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  cyan: 'bg-cyan-500',
};

export default function LiveTradingPage() {
  const { sessions, addSession, updateSession, deleteSession } = useLiveSession();
  const { readOnly } = useView();
  const { sessions: backtestSessions } = useBacktest();
  const { trades, allTrades, updateTrade } = useTrades();
  const settings = useSettings();
  const pl = usePLFormatter();
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instrument, setInstrument] = useState('');
  const [color, setColor] = useState('blue');
  const { folders: yearFolders, currentYear, yearOf, yearChoices } = useSessionYears();
  const [year, setYear] = useState(currentYear);
  const [openYears, setOpenYears] = useLocalStorage<Record<string, boolean>>('live-trading-open-years', {});
  const [showMigrateForm, setShowMigrateForm] = useState(false);
  const [migrateName, setMigrateName] = useState('March');
  const [migrateColor, setMigrateColor] = useState('blue');

  const sessionStats = useMemo(() => {
    const map: Record<string, { count: number; wins: number; totalPL: number }> = {};
    for (const session of sessions) {
      map[session.id] = { count: 0, wins: 0, totalPL: 0 };
    }
    for (const trade of trades) {
      if (trade.sessionId && map[trade.sessionId]) {
        map[trade.sessionId].count++;
        if (trade.result === 'win') map[trade.sessionId].wins++;
        map[trade.sessionId].totalPL += getTradeValue(trade, pl.plField);
      }
    }
    return map;
  }, [sessions, trades, pl.plField]);

  const knownSessionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const s of sessions) ids.add(s.id);
    for (const s of backtestSessions) ids.add(s.id);
    return ids;
  }, [sessions, backtestSessions]);

  // Unsorted: no sessionId, or sessionId pointing to a deleted session
  const unsortedCount = useMemo(
    () => allTrades.filter(t => !t.sessionId || !knownSessionIds.has(t.sessionId)).length,
    [allTrades, knownSessionIds]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addSession(name.trim(), description.trim(), instrument || undefined, color, year);
    setYearOpen(year, true);
    setName('');
    setDescription('');
    setInstrument('');
    setColor('blue');
    setShowForm(false);
  };

  const handleDelete = (id: string, sessionName: string) => {
    if (!confirm(`Delete session "${sessionName}"? Trades in this session will not be deleted.`)) return;
    deleteSession(id);
  };

  const handleMigrate = () => {
    if (!migrateName.trim()) return;
    const session = addSession(migrateName.trim(), '', undefined, migrateColor);
    const unsorted = allTrades.filter(t => !t.sessionId || !knownSessionIds.has(t.sessionId));
    for (const trade of unsorted) {
      updateTrade(trade.id, { sessionId: session.id });
    }
    setShowMigrateForm(false);
    navigate(`/live-trading/${session.id}`);
  };

  const instrumentOptions = [
    { value: '', label: 'Any Instrument' },
    ...settings.instruments.map(i => ({ value: i.symbol, label: `${i.symbol} - ${i.name}` })),
  ];

  // Open until you close it: this year, any later one, and the newest year with sessions
  const newestYear = yearFolders.find(f => f.sessions.length > 0)?.year ?? currentYear;
  const isOpen = (y: number) => openYears[y] ?? y >= Math.min(currentYear, newestYear);
  const setYearOpen = (y: number, open: boolean) => setOpenYears(prev => ({ ...prev, [y]: open }));

  const moveToYear = (id: string, y: number) => {
    updateSession(id, { year: y });
    setYearOpen(y, true);
  };

  const yearTotal = (list: LiveSession[]) => list.reduce((sum, s) => {
    const st = sessionStats[s.id];
    return st ? { count: sum.count + st.count, wins: sum.wins + st.wins, totalPL: sum.totalPL + st.totalPL } : sum;
  }, { count: 0, wins: 0, totalPL: 0 });

  const sessionCard = (session: LiveSession) => {
    const stats = sessionStats[session.id] || { count: 0, wins: 0, totalPL: 0 };
    const winRate = stats.count > 0 ? (stats.wins / stats.count) * 100 : 0;
    return (
      <Link
        key={session.id}
        to={`/live-trading/${session.id}`}
        className="relative bg-slate-800 border border-slate-700 rounded-xl p-4 hover:border-slate-600 transition-colors group"
      >
        {!readOnly && (
          <button
            onClick={e => { e.preventDefault(); e.stopPropagation(); handleDelete(session.id, session.name); }}
            className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-700 opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <Trash2 size={14} />
          </button>
        )}
        <div className="flex items-center gap-2 mb-2">
          <span className={`w-2.5 h-2.5 rounded-full ${SESSION_DOT_COLORS[session.color] || 'bg-blue-500'}`} />
          <h3 className="font-bold text-slate-50 truncate">{session.name}</h3>
        </div>
        {session.description && (
          <p className="text-sm text-slate-400 truncate mb-3">{session.description}</p>
        )}
        <div className="flex items-center gap-4 text-xs text-slate-400">
          <span>{stats.count} trade{stats.count !== 1 ? 's' : ''}</span>
          <span>{formatPercent(winRate)} win</span>
          <span className={stats.totalPL > 0 ? 'text-emerald-400' : stats.totalPL < 0 ? 'text-rose-400' : ''}>
            {pl.formatPLValue(stats.totalPL)}
          </span>
        </div>
        {!readOnly && (
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <CoachShareToggle hidden={!!session.hiddenFromCoach} onChange={hidden => updateSession(session.id, { hiddenFromCoach: hidden })} />
            <select
              value={yearOf(session.id)}
              onClick={e => { e.preventDefault(); e.stopPropagation(); }}
              onChange={e => moveToYear(session.id, Number(e.target.value))}
              aria-label={`Year for ${session.name}`}
              title="Move to another year"
              className="px-2 py-1 bg-slate-900 border border-slate-600 rounded-md text-xs text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {yearChoices.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        )}
      </Link>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <TrendingUp size={24} className="text-blue-400" />
          <h1 className="text-xl font-bold text-slate-50">Live Trading</h1>
        </div>
        {!readOnly && (
          <Button size="sm" onClick={() => { setYear(currentYear); setShowForm(!showForm); }}>
            {showForm ? <><X size={14} /> Cancel</> : <><Plus size={14} /> New Session</>}
          </Button>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <Input autoFocus label="Session Name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. January NQ" required />
            <Select label="Year" value={String(year)} onValueChange={v => setYear(Number(v))} options={yearChoices.map(y => ({ value: String(y), label: String(y) }))} />
            <Select label="Instrument (optional)" value={instrument} onValueChange={setInstrument} options={instrumentOptions} />
          </div>
          <div className="space-y-1">
            <label className="block text-sm font-medium text-slate-300">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-sm text-slate-50 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              placeholder="Notes about this trading period..."
            />
          </div>
          <div className="space-y-1">
            <label className="block text-sm font-medium text-slate-300">Color</label>
            <div className="flex gap-2">
              {COLOR_OPTIONS.map(c => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setColor(c.name)}
                  className={`w-7 h-7 rounded-full ${c.bg} transition-all ${color === c.name ? `ring-2 ${c.ring} ring-offset-2 ring-offset-slate-800` : 'opacity-50 hover:opacity-75'}`}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm">Create Session</Button>
          </div>
        </form>
      )}

      {sessions.length === 0 && !showForm ? (
        <EmptyState
          icon={<TrendingUp size={48} />}
          title="No live trading sessions"
          description="Create a session to start organizing your live trades."
        />
      ) : (
        <div className="space-y-3">
          {yearFolders.map(folder => {
            const open = isOpen(folder.year);
            const total = yearTotal(folder.sessions);
            return (
              <section key={folder.year} className="border border-slate-700 rounded-xl bg-slate-800/40">
                <div className="flex items-center gap-2 pr-3">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setYearOpen(folder.year, !open)}
                    className="flex-1 flex items-center gap-3 flex-wrap p-4 text-left rounded-xl hover:bg-slate-800 transition-colors"
                  >
                    <ChevronRight size={16} className={`text-slate-500 transition-transform ${open ? 'rotate-90' : ''}`} />
                    <Folder size={18} className="text-blue-400" />
                    <h2 className="font-bold text-slate-50">{folder.year}</h2>
                    <span className="flex items-center gap-4 text-xs text-slate-400">
                      <span>{folder.sessions.length} session{folder.sessions.length !== 1 ? 's' : ''}</span>
                      {total.count > 0 && (
                        <>
                          <span>{total.count} trade{total.count !== 1 ? 's' : ''}</span>
                          <span>{formatPercent((total.wins / total.count) * 100)} win</span>
                          <span className={total.totalPL > 0 ? 'text-emerald-400' : total.totalPL < 0 ? 'text-rose-400' : ''}>
                            {pl.formatPLValue(total.totalPL)}
                          </span>
                        </>
                      )}
                    </span>
                  </button>
                  {!readOnly && (
                    <Button size="sm" variant="ghost" onClick={() => { setYear(folder.year); setShowForm(true); }} aria-label={`New session in ${folder.year}`}>
                      <Plus size={14} />
                    </Button>
                  )}
                </div>
                {open && (folder.sessions.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 pt-0">
                    {folder.sessions.map(sessionCard)}
                  </div>
                ) : (
                  <p className="px-4 pb-4 text-sm text-slate-500">No sessions in {folder.year} yet.</p>
                ))}
              </section>
            );
          })}
        </div>
      )}

      {unsortedCount > 0 && !readOnly && (
        <div className="bg-slate-800 border border-amber-500/40 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderInput size={16} className="text-amber-400" />
              <span className="text-sm font-medium text-slate-200">
                {unsortedCount} unsorted trade{unsortedCount !== 1 ? 's' : ''} found
              </span>
              <span className="text-xs text-slate-500">— logged before sessions were added</span>
            </div>
            <button
              onClick={() => setShowMigrateForm(v => !v)}
              className="text-xs text-amber-400 hover:text-amber-300 transition-colors"
            >
              {showMigrateForm ? 'Cancel' : 'Move to a session →'}
            </button>
          </div>
          {showMigrateForm && (
            <div className="flex items-end gap-3 pt-1">
              <div className="flex-1">
                <label className="block text-xs font-medium text-slate-400 mb-1">Session name</label>
                <input
                  autoFocus
                  value={migrateName}
                  onChange={e => setMigrateName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleMigrate(); }}
                  className="w-full px-3 py-1.5 bg-slate-700 border border-slate-600 rounded-lg text-sm text-slate-50 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div className="flex gap-1.5 pb-1">
                {COLOR_OPTIONS.map(c => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setMigrateColor(c.name)}
                    className={`w-5 h-5 rounded-full ${c.bg} transition-all ${migrateColor === c.name ? `ring-2 ${c.ring} ring-offset-1 ring-offset-slate-800` : 'opacity-40 hover:opacity-70'}`}
                  />
                ))}
              </div>
              <Button size="sm" onClick={handleMigrate}>Create &amp; Move</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
