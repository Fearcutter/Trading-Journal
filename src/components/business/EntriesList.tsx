import { useState } from 'react';
import { Link } from 'react-router-dom';
import Card from '../ui/Card';
import { money } from '../../utils/ror-sim/format';
import type { LedgerCategory, LedgerItem } from '../../utils/business-ledger';

const CATEGORY_LABEL: Record<LedgerCategory, string> = {
  'prop-fee': 'Prop fee', subscription: 'Subscription', coaching: 'Coaching', 'other-expense': 'Other',
  payout: 'Payout', 'other-income': 'Other income', tax: 'Tax set aside',
};
const FILTERS: { value: 'all' | LedgerCategory; label: string }[] = [
  { value: 'all', label: 'Everything' },
  ...(Object.keys(CATEGORY_LABEL) as LedgerCategory[]).map(c => ({ value: c, label: CATEGORY_LABEL[c] })),
];
const SHOW = 50;

/** Every entry in the period, newest first. Hand-entered ones open for editing; Funded Accounts ones link there. */
export default function EntriesList({ items, onEdit }: { items: LedgerItem[]; onEdit: (entryId: string) => void }) {
  const [filter, setFilter] = useState<'all' | LedgerCategory>('all');
  const [all, setAll] = useState(false);
  const list = filter === 'all' ? items : items.filter(i => i.category === filter);
  const shown = all ? list : list.slice(0, SHOW);

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-slate-300">All entries</h3>
        <select className="px-2 py-1 bg-slate-900 border border-slate-600 rounded-md text-xs text-slate-200" value={filter}
          onChange={e => setFilter(e.target.value as typeof filter)}>
          {FILTERS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing here yet.</p>
      ) : (
        <ul className="divide-y divide-slate-700/50">
          {shown.map(i => {
            const row = (
              <>
                <span className="w-24 shrink-0 font-mono text-xs text-slate-500">{i.date}</span>
                <span className="flex-1 min-w-0 truncate text-slate-200">
                  {i.label}
                  <span className="ml-2 text-xs text-slate-500">
                    {CATEGORY_LABEL[i.category]}{i.source ? ' · from Funded Accounts' : ''}
                  </span>
                </span>
                <span className={`font-mono ${i.flow === 'in' ? 'text-emerald-400' : i.flow === 'out' ? 'text-rose-300' : 'text-blue-300'}`}>
                  {i.flow === 'out' ? money(-i.amount) : money(i.amount)}
                </span>
              </>
            );
            const cls = 'w-full flex items-center gap-3 py-2 px-1 text-left text-sm rounded hover:bg-slate-700/30';
            return (
              <li key={i.id}>
                {i.source ? (
                  <Link to="/apex-accounts" className={cls} title="Edit this on the Funded Accounts page">{row}</Link>
                ) : (
                  <button className={cls} onClick={() => i.entryId && onEdit(i.entryId)}>{row}</button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!all && list.length > SHOW && (
        <button className="text-xs text-blue-400 hover:text-blue-300" onClick={() => setAll(true)}>Show all {list.length}</button>
      )}
    </Card>
  );
}
