import { useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Briefcase, Plus } from 'lucide-react';
import { useSupabaseList } from '../hooks/useSupabaseList';
import { useApexAccounts } from '../context/ApexAccountContext';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import NumberInput from '../components/ui/NumberInput';
import EntryForm, { type EntryFields, type FormKind } from '../components/business/EntryForm';
import MonthlyTable from '../components/business/MonthlyTable';
import SubscriptionsCard from '../components/business/SubscriptionsCard';
import EntriesList from '../components/business/EntriesList';
import { DEFAULT_TAX_RATE, type BusinessEntry, type BusinessSettingsEntry, type SubscriptionEntry } from '../types/business';
import { inYear, ledgerItems, monthlySummary, taxStatus, totals, type YearChoice } from '../utils/business-ledger';
import { money } from '../utils/ror-sim/format';

type Editable = Exclude<BusinessEntry, { kind: 'settings' }>;

function Box({ label, value, tone, children }: { label: string; value: string; tone: string; children?: React.ReactNode }) {
  return (
    <Card>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-mono font-semibold ${tone}`}>{value}</p>
      {children}
    </Card>
  );
}

/** What trading costs and earns: expenses, payouts, subscriptions and tax set aside. */
export default function BusinessPage() {
  const [entries, setEntries, loading] = useSupabaseList<BusinessEntry>('business_entries');
  const { accounts } = useApexAccounts();
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState<YearChoice>(thisYear);
  const [form, setForm] = useState<{ kind: FormKind; existing?: Editable } | null>(null);

  const items = useMemo(() => ledgerItems(entries, accounts, today), [entries, accounts, today]);
  const settings = entries.find((e): e is BusinessSettingsEntry => e.kind === 'settings');
  const taxRate = settings?.taxRate ?? DEFAULT_TAX_RATE;
  const subs = entries.filter((e): e is SubscriptionEntry => e.kind === 'subscription');

  const years = useMemo(() => {
    const set = new Set(items.map(i => Number(i.date.slice(0, 4))));
    set.add(thisYear);
    return [...set].sort((a, b) => b - a);
  }, [items, thisYear]);
  const sum = totals(items, year);
  const tax = taxStatus(items, taxRate, year);
  const rows = useMemo(() => monthlySummary(items, year), [items, year]);
  const shownItems = useMemo(() => items.filter(i => inYear(i, year)), [items, year]);

  const stamp = () => new Date().toISOString();
  const save = (fields: EntryFields) => {
    const existing = form?.existing;
    if (existing) {
      setEntries(prev => prev.map(e => (e.id === existing.id ? ({ ...fields, id: e.id, createdAt: e.createdAt, updatedAt: stamp() } as BusinessEntry) : e)));
    } else {
      const now = stamp();
      setEntries(prev => [...prev, { ...fields, id: uuidv4(), createdAt: now, updatedAt: now } as BusinessEntry]);
    }
    setForm(null);
  };
  const remove = () => {
    const existing = form?.existing;
    if (existing) setEntries(prev => prev.filter(e => e.id !== existing.id));
    setForm(null);
  };
  const setTaxRate = (pct: number | null) => {
    const rate = Math.min(100, Math.max(0, pct ?? 0)) / 100;
    const now = stamp();
    setEntries(prev => settings
      ? prev.map(e => (e.id === settings.id ? { ...settings, taxRate: rate, updatedAt: now } : e))
      : [...prev, { id: uuidv4(), kind: 'settings', taxRate: rate, createdAt: now, updatedAt: now }]);
  };
  const editEntry = (id: string) => {
    const e = entries.find(x => x.id === id);
    if (e && e.kind !== 'settings') setForm({ kind: e.kind, existing: e });
  };

  const period = year === 'all' ? 'all time' : String(year);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Briefcase size={24} className="text-blue-400" />
          <h1 className="text-xl font-bold text-slate-50">Business</h1>
          <select className="px-2 py-1 bg-slate-900 border border-slate-600 rounded-md text-sm text-slate-200" value={String(year)}
            onChange={e => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
            <option value="all">All time</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setForm({ kind: 'expense' })}><Plus size={14} /> Add expense</Button>
          <Button size="sm" variant="secondary" onClick={() => setForm({ kind: 'income' })}><Plus size={14} /> Add income</Button>
          <Button size="sm" variant="secondary" onClick={() => setForm({ kind: 'tax-transfer' })}><Plus size={14} /> Log tax transfer</Button>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Fees and payouts recorded on your Funded Accounts show up here by themselves. Payouts count at what you kept after the firm's split.
        Old Apex accounts aren't included: add their fees and payouts by hand with the real dates.
      </p>

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Box label={`Money in · ${period}`} value={money(sum.moneyIn)} tone="text-emerald-400" />
            <Box label={`Money out · ${period}`} value={money(-sum.moneyOut)} tone="text-rose-300" />
            <Box label={`Net profit · ${period}`} value={money(sum.net)} tone={sum.net >= 0 ? 'text-emerald-400' : 'text-rose-400'} />
            <Box label={`Tax set aside · ${period}`} value={money(tax.moved)} tone="text-blue-300">
              <p className="mt-1 text-xs text-slate-400">Should have {money(tax.target)}</p>
              {tax.target > 0 && (
                tax.behind > 0
                  ? <p className="text-xs text-amber-400">Behind by {money(tax.behind)}</p>
                  : <p className="text-xs text-emerald-400">Covered</p>
              )}
              <label className="mt-2 flex items-center gap-1 text-[11px] text-slate-500">
                Rate
                <NumberInput className="w-14 px-1.5 py-0.5 bg-slate-900 border border-slate-600 rounded text-xs font-mono text-slate-200"
                  value={Math.round(taxRate * 1000) / 10} fallback={0} minValue={0} step="any" onChange={setTaxRate} />
                % of each year's profit
              </label>
            </Box>
          </div>

          <MonthlyTable rows={rows} />

          <SubscriptionsCard subs={subs} today={today}
            onAdd={() => setForm({ kind: 'subscription' })}
            onEdit={s => setForm({ kind: 'subscription', existing: s })} />

          <EntriesList items={shownItems} onEdit={editEntry} />

          <p className="text-[11px] text-slate-500">The tax figure is a savings guide, not tax advice.</p>
        </>
      )}

      {form && (
        <EntryForm key={form.existing?.id ?? form.kind} kind={form.kind} existing={form.existing}
          onSave={save} onDelete={form.existing ? remove : undefined} onClose={() => setForm(null)} />
      )}
    </div>
  );
}
