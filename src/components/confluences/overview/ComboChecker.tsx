import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { matchCombo, type LabelRow, type Pair, type Tags, type TypeRules } from '../../../utils/confluence-overview';
import { Panel, StatLine } from './parts';

/** Pick confluences, see how trades with all of them did. */
export default function ComboChecker({ tags, rows, hidden, rules, onOpen }: {
  tags: Tags; rows: LabelRow[]; hidden: Set<string>; rules: TypeRules; onOpen: (title: string, pair: Pair) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [only, setOnly] = useState(false);
  const [more, setMore] = useState(false);
  const groups = useMemo(() => rules.order
    .map(type => ({ type, names: rows.filter(r => r.type === type && (more || !hidden.has(r.name))).map(r => r.name) }))
    .filter(g => g.names.length > 0), [rules, rows, hidden, more]);
  // Something picked can stop existing when the trades being looked at change
  const names = new Set(rows.map(r => r.name));
  const on = picked.filter(p => names.has(p));
  const types = rules.order.filter(t => on.some(p => rules.typeOf(p) === t));

  const results = on.length === 0 ? [] : [
    { label: 'These confluences', title: on.join(' + '), pair: matchCombo(tags, on, only) },
    { label: `Same types: ${types.join(' + ')}`, title: types.join(' + '), pair: matchCombo(tags, types, only, 'types') },
  ];

  return (
    <Panel title="Combo checker" subtitle="Pick what you see on the chart and check how trades like it did."
      action={on.length > 0 && <button onClick={() => setPicked([])} className="text-xs text-sky-300 hover:underline">Clear</button>}
    >
      <div className="p-4 space-y-3">
        {groups.map(({ type, names }) => (
          <div key={type} className="flex flex-wrap items-center gap-1.5">
            <span className="w-full sm:w-24 text-xs font-medium text-slate-400">{type}</span>
            {names.map(n => (
              <button
                key={n}
                aria-pressed={on.includes(n)}
                onClick={() => setPicked(on.includes(n) ? on.filter(x => x !== n) : [...on, n])}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${on.includes(n) ? 'bg-blue-600 border-blue-500 text-white' : 'border-slate-600 text-slate-300 hover:border-slate-400'}`}
              >
                {n.startsWith(`${type}: `) ? n.slice(type.length + 2) : n}
              </button>
            ))}
          </div>
        ))}
        {rows.some(r => hidden.has(r.name)) && (
          <button onClick={() => setMore(v => !v)} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200">
            {more ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {more ? 'Leave out' : 'Show'} hidden confluences
          </button>
        )}
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={only} onChange={e => setOnly(e.target.checked)} className="accent-blue-600" />
          Only trades with nothing else tagged
        </label>
      </div>
      {on.length === 0 ? <p className="px-4 pb-4 text-sm text-slate-500">Pick at least one.</p> : (
        <ul className="border-t border-slate-700 divide-y divide-slate-700/50">
          {results.map(({ label, title, pair }) => (
            <li key={label}>
              <button onClick={() => onOpen(title, pair)} className="w-full text-left px-4 py-3 hover:bg-slate-700/30">
                <span className="block text-sm text-slate-200 mb-1">{label}</span>
                <span className="flex flex-wrap gap-x-5 gap-y-0.5"><StatLine side="live" stat={pair.live} /><StatLine side="backtest" stat={pair.backtest} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
