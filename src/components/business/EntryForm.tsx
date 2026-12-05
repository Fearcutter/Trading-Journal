import { useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Field, Num, fieldCls } from '../ror-sim/fields';
import type { BusinessEntry, ExpenseCategory, IncomeCategory } from '../../types/business';

export type FormKind = 'expense' | 'income' | 'tax-transfer' | 'subscription';
type Editable = Exclude<BusinessEntry, { kind: 'settings' }>;
/** The fields the form fills in; the page adds id and timestamps. */
export type EntryFields = Editable extends infer E ? (E extends Editable ? Omit<E, 'id' | 'createdAt' | 'updatedAt'> : never) : never;

const TITLES: Record<FormKind, string> = {
  expense: 'Expense', income: 'Income', 'tax-transfer': 'Tax transfer', subscription: 'Subscription',
};
const today = () => new Date().toISOString().slice(0, 10);

/** Add or edit one hand-entered entry. */
export default function EntryForm({ kind, existing, onSave, onDelete, onClose }: {
  kind: FormKind;
  existing?: Editable;
  onSave: (fields: EntryFields) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const e = existing as Partial<Record<string, unknown>> | undefined;
  const [date, setDate] = useState<string>((e?.date as string) ?? (e?.start as string) ?? today());
  const [amount, setAmount] = useState<number | null>((e?.amount as number) ?? null);
  const [expenseCat, setExpenseCat] = useState<ExpenseCategory>((existing?.kind === 'expense' && existing.category) || 'prop-fee');
  const [incomeCat, setIncomeCat] = useState<IncomeCategory>((existing?.kind === 'income' && existing.category) || 'payout');
  const [firm, setFirm] = useState((e?.firm as string) ?? '');
  const [note, setNote] = useState((e?.note as string) ?? '');
  const [name, setName] = useState((e?.name as string) ?? '');
  const [every, setEvery] = useState<'month' | 'year'>((e?.every as 'month' | 'year') ?? 'month');
  const [end, setEnd] = useState((e?.end as string) ?? '');

  const withFirm = (kind === 'expense' && expenseCat === 'prop-fee') || (kind === 'income' && incomeCat === 'payout');
  const ok = !!date && amount !== null && amount > 0 && (kind !== 'subscription' || name.trim() !== '');

  const save = () => {
    if (!ok || amount === null) return;
    const f = withFirm && firm.trim() ? { firm: firm.trim() } : {};
    if (kind === 'expense') onSave({ kind, date, amount, category: expenseCat, note: note.trim(), ...f });
    else if (kind === 'income') onSave({ kind, date, amount, category: incomeCat, note: note.trim(), ...f });
    else if (kind === 'tax-transfer') onSave({ kind, date, amount, note: note.trim() });
    else onSave({ kind, name: name.trim(), amount, every, start: date, ...(end ? { end } : {}) });
  };

  return (
    <Modal open onOpenChange={o => { if (!o) onClose(); }} title={`${existing ? 'Edit' : 'Add'} ${TITLES[kind].toLowerCase()}`}>
      <div className="space-y-3">
        {kind === 'subscription' && (
          <Field label="Name"><input className={fieldCls} value={name} placeholder="e.g. TradingView" onChange={ev => setName(ev.target.value)} /></Field>
        )}
        {kind === 'expense' && (
          <Field label="Category">
            <select className={fieldCls} value={expenseCat} onChange={ev => setExpenseCat(ev.target.value as ExpenseCategory)}>
              <option value="prop-fee">Prop firm fee (eval, reset, activation)</option>
              <option value="coaching">Coaching & education</option>
              <option value="other">Other</option>
            </select>
          </Field>
        )}
        {kind === 'income' && (
          <Field label="Category">
            <select className={fieldCls} value={incomeCat} onChange={ev => setIncomeCat(ev.target.value as IncomeCategory)}>
              <option value="payout">Payout</option>
              <option value="other">Other income</option>
            </select>
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={kind === 'subscription' ? 'First charge' : 'Date'}>
            <input type="date" className={fieldCls} value={date} onChange={ev => setDate(ev.target.value)} />
          </Field>
          <Num label={kind === 'income' ? 'Amount you kept ($)' : 'Amount ($)'} value={amount} onChange={setAmount} blank="" />
        </div>
        {kind === 'subscription' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Charged every">
              <select className={fieldCls} value={every} onChange={ev => setEvery(ev.target.value as 'month' | 'year')}>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </select>
            </Field>
            <Field label="Stopped on" hint="Leave empty while you still pay for it">
              <input type="date" className={fieldCls} value={end} onChange={ev => setEnd(ev.target.value)} />
            </Field>
          </div>
        )}
        {withFirm && (
          <Field label="Firm"><input className={fieldCls} value={firm} placeholder="e.g. Apex 50K" onChange={ev => setFirm(ev.target.value)} /></Field>
        )}
        {kind === 'income' && incomeCat === 'payout' && (
          <p className="text-[11px] text-slate-500">
            For old accounts only. Payouts recorded on a Funded Accounts account already show up here.
          </p>
        )}
        {kind === 'expense' && expenseCat === 'prop-fee' && (
          <p className="text-[11px] text-slate-500">
            For old accounts only. Fees recorded on a Funded Accounts account already show up here.
          </p>
        )}
        {kind !== 'subscription' && (
          <Field label="Note (optional)"><input className={fieldCls} value={note} onChange={ev => setNote(ev.target.value)} /></Field>
        )}
        <div className="flex items-center justify-between pt-2">
          {onDelete ? <Button variant="danger" size="sm" onClick={onDelete}>Delete</Button> : <span />}
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
            <Button size="sm" disabled={!ok} onClick={save}>Save</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
