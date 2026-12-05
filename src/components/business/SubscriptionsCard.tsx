import { Plus } from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { money } from '../../utils/ror-sim/format';
import type { SubscriptionEntry } from '../../types/business';

/** Repeating charges: added to the months by themselves until stopped. */
export default function SubscriptionsCard({ subs, today, onAdd, onEdit }: {
  subs: SubscriptionEntry[];
  today: string;
  onAdd: () => void;
  onEdit: (s: SubscriptionEntry) => void;
}) {
  const active = subs.filter(s => !s.end || s.end > today);
  const perMonth = active.reduce((sum, s) => sum + (s.every === 'year' ? s.amount / 12 : s.amount), 0);
  const sorted = [...subs].sort((a, b) => Number(!!a.end && a.end <= today) - Number(!!b.end && b.end <= today) || a.name.localeCompare(b.name));
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-medium text-slate-300">Subscriptions</h3>
          <p className="text-xs text-slate-500">
            {active.length ? `${active.length} active · about ${money(perMonth)} a month` : 'Monthly or yearly charges, added by themselves.'}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={onAdd}><Plus size={14} /> Add subscription</Button>
      </div>
      {sorted.length > 0 && (
        <ul className="divide-y divide-slate-700/50">
          {sorted.map(s => {
            const stopped = !!s.end && s.end <= today;
            return (
              <li key={s.id}>
                <button className="w-full flex items-center justify-between py-2 text-left text-sm hover:bg-slate-700/30 rounded px-1" onClick={() => onEdit(s)}>
                  <span className={stopped ? 'text-slate-500' : 'text-slate-200'}>
                    {s.name}
                    <span className="ml-2 text-xs text-slate-500">
                      {stopped ? `stopped ${s.end}` : `since ${s.start}${s.end ? ` · stops ${s.end}` : ''}`}
                    </span>
                  </span>
                  <span className={`font-mono ${stopped ? 'text-slate-500' : 'text-rose-300'}`}>
                    {money(s.amount)} / {s.every}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
