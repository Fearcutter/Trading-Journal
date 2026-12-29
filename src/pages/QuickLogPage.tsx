import { useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { v4 as uuidv4 } from 'uuid';
import { Check } from 'lucide-react';
import { useView } from '../context/ViewContext';
import { useSettings } from '../context/SettingsContext';
import { useSessionYears } from '../hooks/useSessionYears';
import { useQuickLogs } from '../hooks/useQuickLogs';
import QuickLogRow from '../components/trade/QuickLogRow';
import type { QuickLog } from '../types/quick-log';
import type { TradeDirection } from '../types/trade';
import { buildQuickLog, isNonePicked, quickLogSections, togglePick, type QuickLogPicks, type QuickLogSection } from '../utils/quick-log';

function Chip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-h-11 px-3.5 rounded-lg border text-sm font-medium transition-colors ${
        on ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-800 border-slate-600 text-slate-300'
      }`}
    >
      {label}
    </button>
  );
}

function Section({ section, picks, onChange }: { section: QuickLogSection; picks: string[] | undefined; onChange: (picks: string[] | undefined) => void }) {
  const [showMore, setShowMore] = useState(false);
  // Hidden options stay on screen once picked
  const options = [...section.options, ...section.more.filter(o => showMore || picks?.includes(o))];
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-slate-300">{section.name}</h2>
      <div className="flex flex-wrap gap-2">
        <Chip label="None" on={isNonePicked(section, picks)} onClick={() => onChange(togglePick(section, picks, null))} />
        {options.map(o => (
          <Chip key={o} label={o} on={!!picks?.includes(o)} onClick={() => onChange(togglePick(section, picks, o))} />
        ))}
        {section.more.length > 0 && (
          <button type="button" onClick={() => setShowMore(v => !v)} className="min-h-11 px-3 text-sm text-blue-400">
            {showMore ? 'Fewer' : `${section.more.length} more`}
          </button>
        )}
      </div>
    </section>
  );
}

/** Phone page: direction and confluences in a few taps, locked by Take or Skip before the result is known. */
export default function QuickLogPage() {
  const { readOnly } = useView();
  const settings = useSettings();
  const { sorted: sessions, yearOf, currentYear } = useSessionYears();
  const { open, pending, error, loading, add, close } = useQuickLogs();
  const [direction, setDirection] = useState<TradeDirection | null>(null);
  const [picks, setPicks] = useState<QuickLogPicks>({});
  const [locked, setLocked] = useState<QuickLog | null>(null);

  const sections = useMemo(() => quickLogSections(settings), [settings]);
  // A session made ahead for next year isn't the one being traded yet
  const latestSession = useMemo(
    () => sessions.filter(s => yearOf(s.id) <= currentYear).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0],
    [sessions, yearOf, currentYear],
  );

  if (readOnly) return <Navigate to="/" replace />;
  // The built-in lists show until yours load, and those must never be picked from
  if (settings.settingsLoading) {
    return <div className="min-h-dvh bg-slate-900 flex items-center justify-center text-slate-400">Loading...</div>;
  }

  const missing = [
    ...(direction ? [] : ['Long or Short']),
    ...sections.filter(s => !picks[s.id]).map(s => s.name),
  ];

  const lock = (decision: QuickLog['decision']) => {
    if (!direction || missing.length) return;
    const log = buildQuickLog(uuidv4(), new Date(), direction, decision, sections, picks);
    add(log);
    setLocked(log);
    setDirection(null);
    setPicks({});
    window.scrollTo(0, 0);
  };

  return (
    <div className="min-h-dvh bg-slate-900 text-slate-50">
      <header className="h-14 px-4 max-w-lg mx-auto flex items-center justify-between">
        <h1 className="text-lg font-semibold">Quick Log</h1>
        <Link to="/" className="min-h-11 flex items-center text-sm text-blue-400">Open journal</Link>
      </header>

      <main className="px-4 pb-44 max-w-lg mx-auto space-y-6">
        {locked ? (
          <div className="space-y-4">
            <div className="bg-slate-800 border border-emerald-600/50 rounded-xl">
              <p className="flex items-center gap-2 px-4 pt-3 text-sm font-medium text-emerald-400"><Check size={16} /> Locked</p>
              <QuickLogRow log={locked} />
            </div>
            <button type="button" onClick={() => setLocked(null)} className="w-full min-h-12 rounded-lg bg-slate-700 text-sm font-medium">
              Log another
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              {(['long', 'short'] as const).map(d => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={direction === d}
                  onClick={() => setDirection(direction === d ? null : d)}
                  className={`min-h-14 rounded-lg border text-base font-semibold transition-colors ${
                    direction !== d ? 'bg-slate-800 border-slate-600 text-slate-300'
                      : d === 'long' ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-rose-600 border-rose-500 text-white'
                  }`}
                >
                  {d === 'long' ? 'Long' : 'Short'}
                </button>
              ))}
            </div>
            {sections.map(s => (
              <Section key={s.id} section={s} picks={picks[s.id]} onChange={p => setPicks(prev => ({ ...prev, [s.id]: p }))} />
            ))}
          </>
        )}

        {pending.length > 0 && error && (
          <p role="alert" className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-sm text-amber-300">
            {pending.length === 1 ? '1 log is' : `${pending.length} logs are`} on this device only and will be sent when you reopen this page. ({error})
          </p>
        )}
        {pending.length === 0 && error && !loading && (
          <p role="alert" className="text-sm text-amber-300">Couldn't load your quick logs. ({error})</p>
        )}

        {open.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-medium text-slate-300">To finish later</h2>
            <div className="bg-slate-800 border border-slate-700 rounded-xl divide-y divide-slate-700">
              {open.map(log => (
                <QuickLogRow key={log.id} log={log}>
                  <button
                    type="button"
                    onClick={() => { if (confirm('Discard this quick log?')) void close(log, { discarded: true }); }}
                    className="min-h-11 px-2 text-sm text-slate-400"
                  >
                    Discard
                  </button>
                  {latestSession && (
                    <Link to={`/live-trading/${latestSession.id}?tab=tradelog&finish=${log.id}`} className="min-h-11 px-2 flex items-center text-sm font-medium text-blue-400">
                      Finish
                    </Link>
                  )}
                </QuickLogRow>
              ))}
            </div>
          </section>
        )}
      </main>

      {!locked && (
        <footer className="fixed inset-x-0 bottom-0 bg-slate-900 border-t border-slate-700 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="max-w-lg mx-auto space-y-2">
            <p className="text-xs text-slate-400 text-center">
              {missing.length ? `Still to pick: ${missing.join(', ')}` : 'Locks the time and your picks'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" disabled={missing.length > 0} onClick={() => lock('skip')} className="min-h-14 rounded-lg bg-slate-700 text-base font-semibold disabled:opacity-40">
                Skip
              </button>
              <button type="button" disabled={missing.length > 0} onClick={() => lock('take')} className="min-h-14 rounded-lg bg-blue-600 text-base font-semibold disabled:opacity-40">
                Take
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
