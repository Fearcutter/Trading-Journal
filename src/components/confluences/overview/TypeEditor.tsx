import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useSettings } from '../../../context/SettingsContext';
import { MAIN_TYPES, guessType, type LabelRow, type TypeRules } from '../../../utils/confluence-overview';

/** Move a main-list confluence to another type. Fields like TDI are always their own type. */
export default function TypeEditor({ rows, rules }: { rows: LabelRow[]; rules: TypeRules }) {
  const { confluenceTypes, updateSettings } = useSettings();
  const [open, setOpen] = useState(false);
  const names = rows.map(r => r.name).filter(n => !rules.isField(n)).sort();
  if (names.length === 0) return null;

  const move = (name: string, type: string) => {
    const next = { ...confluenceTypes };
    if (type === guessType(name)) delete next[name]; else next[name] = type;
    updateSettings({ confluenceTypes: next });
  };

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
      <button onClick={() => setOpen(v => !v)} aria-expanded={open} className="flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-slate-50">
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />} Change which type each confluence is
      </button>
      {open && (
        <ul className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
          {names.map(n => (
            <li key={n}>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-300">
                <span className="min-w-0 break-words">{n}</span>
                <select value={rules.typeOf(n)} onChange={e => move(n, e.target.value)} className="px-2 py-1 bg-slate-900 border border-slate-600 rounded-md text-xs text-slate-200">
                  {MAIN_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
