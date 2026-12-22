import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, X } from 'lucide-react';
import Button from '../ui/Button';
import Card from '../ui/Card';
import Checkbox from '../ui/Checkbox';
import Modal from '../ui/Modal';
import NumberInput from '../ui/NumberInput';
import { DEFAULT_PROP_FIRMS } from '../../constants/prop-firms';
import { useApexAccounts } from '../../context/ApexAccountContext';
import { useBacktest } from '../../context/BacktestContext';
import { useLiveSession } from '../../context/LiveSessionContext';
import { useSettings } from '../../context/SettingsContext';
import { useTrades } from '../../context/TradeContext';
import type { CommissionSettings } from '../../types/settings';
import { commissionsToAdd, commissionsToRemove } from '../../utils/commissions';
import { formatCurrency } from '../../utils/formatters';

const EMPTY: CommissionSettings = { default: {} };
const FIRM_NAMES = [...new Set(DEFAULT_PROP_FIRMS.map(f => f.firm))].sort();
const inputCls = 'w-24 px-2 py-1.5 bg-slate-900 border border-slate-600 rounded-md text-sm font-mono text-slate-50 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500';

type Pending = { kind: 'live' | 'backtest'; action: 'add' | 'remove' };

/** Commission rates per instrument and firm, and adding them to trades logged before. */
export default function CommissionsCard() {
  const { commissions, instruments, updateSettings } = useSettings();
  const { allTrades, updateTrades } = useTrades();
  const { sessions: liveSessions } = useLiveSession();
  const { sessions: btSessions } = useBacktest();
  const { accounts } = useApexAccounts();
  const [newFirm, setNewFirm] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);

  const rates = commissions ?? EMPTY;
  const firms = Object.entries(rates.firms ?? {});
  const save = (next: Partial<CommissionSettings>) => updateSettings({ commissions: { ...rates, ...next } });

  const withRate = (list: Record<string, number>, symbol: string, value: number | null) => {
    const next = { ...list };
    if (value === null) delete next[symbol];
    else next[symbol] = value;
    return next;
  };

  const addFirm = () => {
    const name = newFirm.trim();
    if (!name) return;
    if (firms.some(([f]) => f.toLowerCase() === name.toLowerCase())) { toast.error('That firm is already listed'); return; }
    save({ firms: { ...rates.firms, [name]: {} } });
    setNewFirm('');
  };

  const removeFirm = (name: string) => {
    const next = { ...rates.firms };
    delete next[name];
    save({ firms: next });
  };

  const past = useMemo(() => {
    const live = new Set(liveSessions.map(s => s.id));
    const bt = new Set(btSessions.map(s => s.id));
    const plan = (list: typeof allTrades) => ({
      add: commissionsToAdd(list, commissions, instruments, accounts),
      remove: commissionsToRemove(list),
    });
    return {
      live: plan(allTrades.filter(t => !t.sessionId || live.has(t.sessionId))),
      backtest: plan(allTrades.filter(t => t.sessionId && bt.has(t.sessionId))),
    };
  }, [allTrades, liveSessions, btSessions, commissions, instruments, accounts]);

  const pendingPlan = pending && past[pending.kind][pending.action];
  const confirm = () => {
    if (!pending || !pendingPlan) return;
    updateTrades(pendingPlan.updates);
    toast.success(`Commission ${pending.action === 'add' ? 'added to' : 'removed from'} ${pendingPlan.updates.size} trades`);
    setPending(null);
  };

  const rateCells = (list: Record<string, number>, label: string, onChange: (symbol: string, v: number | null) => void, fallback?: Record<string, number>) =>
    instruments.map(i => (
      <td key={i.symbol} className="py-1.5 pr-3">
        <NumberInput
          aria-label={`${label} ${i.symbol} commission`}
          step="any"
          minValue={0}
          className={inputCls}
          value={list[i.symbol] ?? null}
          placeholder={fallback?.[i.symbol] !== undefined ? fallback[i.symbol].toFixed(2) : 'Not set'}
          onChange={v => onChange(i.symbol, v)}
        />
      </td>
    ));

  const showBacktests = !!rates.backtests || past.backtest.remove.updates.size > 0;

  return (
    <Card>
      <h3 className="text-sm font-medium text-slate-300">Commissions</h3>
      <p className="text-xs text-slate-500 mt-1 mb-3">
        Round-trip $ per contract, with exchange and clearing fees included. Take it from your own statement.
        New trades use these rates and keep them, so changing a rate later doesn't change old trades.
        Dollar P&L and account balances are after commission. Points and R are not.
      </p>

      <div className="overflow-x-auto">
        <table className="text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-1.5 pr-4 font-medium">Firm</th>
              {instruments.map(i => <th key={i.symbol} className="py-1.5 pr-3 font-medium font-mono">{i.symbol}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="py-1.5 pr-4 text-slate-300 whitespace-nowrap">Default</td>
              {rateCells(rates.default, 'Default', (s, v) => save({ default: withRate(rates.default, s, v) }))}
              <td />
            </tr>
            {firms.map(([firm, list]) => (
              <tr key={firm}>
                <td className="py-1.5 pr-4 text-slate-300 whitespace-nowrap">{firm}</td>
                {rateCells(list, firm, (s, v) => save({ firms: { ...rates.firms, [firm]: withRate(list, s, v) } }), rates.default)}
                <td>
                  <button onClick={() => removeFirm(firm)} aria-label={`Remove ${firm} rates`} className="p-1 text-slate-500 hover:text-rose-400 transition-colors">
                    <X size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2 mt-3 flex-wrap">
        <input
          list="commission-firms"
          value={newFirm}
          onChange={e => setNewFirm(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addFirm()}
          placeholder="Firm with its own rates..."
          className="w-56 px-3 py-1.5 bg-slate-700 border border-slate-600 rounded-lg text-sm text-slate-50 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <datalist id="commission-firms">{FIRM_NAMES.map(f => <option key={f} value={f} />)}</datalist>
        <Button size="sm" onClick={addFirm} disabled={!newFirm.trim()}><Plus size={14} /> Add firm</Button>
        <span className="text-xs text-slate-500">Used for accounts whose firm name starts with this.</span>
      </div>

      <div className="mt-4">
        <Checkbox
          id="commission-backtests"
          label="Charge commissions on new backtest trades"
          checked={!!rates.backtests}
          onCheckedChange={checked => save({ backtests: checked || undefined })}
        />
      </div>

      <div className="mt-4 pt-4 border-t border-slate-700 space-y-2">
        <h4 className="text-xs font-medium text-slate-400">Trades you've already logged</h4>
        {(['live', ...(showBacktests ? ['backtest'] : [])] as Pending['kind'][]).map(kind => {
          const { add, remove } = past[kind];
          return (
            <div key={kind} className="flex items-center gap-3 flex-wrap text-sm text-slate-300">
              <span className="w-20">{kind === 'live' ? 'Live' : 'Backtest'}</span>
              <Button size="sm" variant="secondary" disabled={add.updates.size === 0} onClick={() => setPending({ kind, action: 'add' })}>
                Add to {add.updates.size} trades
              </Button>
              {remove.updates.size > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setPending({ kind, action: 'remove' })}>
                  Remove from {remove.updates.size}
                </Button>
              )}
              {add.noRate > 0 && <span className="text-xs text-amber-400">{add.noRate} more need a rate for their instrument</span>}
            </div>
          );
        })}
      </div>

      <Modal
        open={!!pending}
        onOpenChange={open => { if (!open) setPending(null); }}
        title={pending?.action === 'remove' ? 'Remove commissions' : 'Add commissions'}
      >
        {pending && pendingPlan && (
          <div className="space-y-4">
            <p className="text-sm text-slate-300">
              {pending.action === 'add'
                ? `Adds commission to ${pendingPlan.updates.size} ${pending.kind} trades that have none, at the rates above. In total ${formatCurrency(pendingPlan.total)} comes off their P&L.`
                : `Removes ${formatCurrency(pendingPlan.total)} of commission from ${pendingPlan.updates.size} ${pending.kind} trades. Amounts you typed on a trade are kept.`}
            </p>
            {pending.kind === 'live' && (
              <p className="text-sm text-slate-400">
                Funded account balances and drawdown room change too. Exact $ amounts you entered for an account stay as they are.
              </p>
            )}
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button>
              <Button variant={pending.action === 'remove' ? 'danger' : 'primary'} onClick={confirm}>
                {pending.action === 'add' ? 'Add commissions' : 'Remove commissions'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
