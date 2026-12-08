import { useMemo, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import toast from 'react-hot-toast';
import Card from '../ui/Card';
import Button from '../ui/Button';
import SetupEditor from '../ror-sim/SetupEditor';
import { Field, Num, fieldCls } from '../ror-sim/fields';
import { useFirmChoices } from './useFirmChoices';
import AccountPlanEditor from './AccountPlanEditor';
import { money } from '../../utils/ror-sim/format';
import type { AccountPlan, AccountStage, ApexAccount, FeeEntry, PayoutEntry } from '../../types/apex-account';
import { planFromSimulator, simulatorPlans } from '../../utils/funded-plan';
import type { Strategy, TradePlan } from '../../utils/ror-sim/types';
import type { FirmAccountFields } from '../../utils/funded-account-fields';
import type { SimSetup } from '../../utils/ror-sim/types';

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Add an account from a firm's rules, edit one, or switch an original Apex account over to firm rules
 * (`existing` without `rules`).
 */
export default function FirmAccountForm({ existing, onSave, onCancel }: {
  existing?: ApexAccount;
  onSave: (fields: FirmAccountFields) => void;
  onCancel: () => void;
}) {
  const choices = useFirmChoices();
  const converting = !!existing && !existing.rules;
  const [rules, setRules] = useState<SimSetup | null>(existing?.rules ?? null);
  const [choiceId, setChoiceId] = useState('');
  const [label, setLabel] = useState(existing?.label ?? '');
  const [stage, setStage] = useState<AccountStage>(existing?.stage ?? 'funded');
  const [copySize, setCopySize] = useState<number | null>(existing?.copySize ?? 1);
  const [midway, setMidway] = useState(converting || !!existing?.opening);
  const [openBalance, setOpenBalance] = useState<number | null>(
    existing?.opening?.balance ?? (converting ? existing.startingBalance : null));
  const [openFloor, setOpenFloor] = useState<number | null>(
    existing?.opening?.floor ?? (converting ? existing.startingBalance - existing.drawdownRemaining : null));
  const earlierNow = (existing?.payouts ?? []).filter(p => p.beforeTracking);
  const [earlierCount, setEarlierCount] = useState<number | null>(converting ? existing.payoutsCompleted : earlierNow.length);
  const [earlierTotal, setEarlierTotal] = useState<number | null>(
    converting ? existing.totalPaidOut : earlierNow.reduce((s, p) => s + p.gross, 0));
  const [paidEval, setPaidEval] = useState<number | null>(null);
  const [paidActivation, setPaidActivation] = useState<number | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [sim] = useState(simulatorPlans);
  const [plan, setPlan] = useState<AccountPlan | undefined>(existing?.plan);

  const groups = useMemo(() => {
    const out = new Map<string, typeof choices>();
    for (const c of choices) out.set(c.group, [...(out.get(c.group) ?? []), c]);
    return [...out.entries()];
  }, [choices]);

  const pick = (id: string) => {
    setChoiceId(id);
    const c = choices.find(x => x.id === id);
    if (!c) return;
    setRules(structuredClone(c.setup));
    setPaidEval(c.setup.eval.fee);
    setPaidActivation(c.setup.funded.activationFee);
  };

  const isNew = !existing;
  const drawdown = rules ? (stage === 'eval' ? rules.eval.drawdown : rules.funded.drawdown) : null;

  const save = () => {
    if (!rules) { toast.error('Pick a firm and plan'); return; }
    if (!label.trim()) { toast.error('Give the account a name'); return; }
    let opening: FirmAccountFields['opening'];
    if (midway) {
      if (openBalance === null || openFloor === null) { toast.error('Enter the balance and floor when tracking starts'); return; }
      if (openFloor >= openBalance) { toast.error('The floor must be below the balance'); return; }
      opening = { balance: openBalance, floor: openFloor };
    }
    const date = today();
    const kept = (existing?.payouts ?? []).filter(p => !p.beforeTracking);
    const count = stage === 'funded' && midway ? Math.max(0, Math.round(earlierCount ?? 0)) : 0;
    const earlier: PayoutEntry[] = Array.from({ length: count }, () => ({
      id: uuidv4(), date: existing?.createdAt.slice(0, 10) || date, gross: (earlierTotal ?? 0) / count, beforeTracking: true,
    }));
    const fees: FeeEntry[] = existing?.fees ? [...existing.fees] : [];
    if (isNew && paidEval) fees.push({ id: uuidv4(), date, kind: 'eval', amount: paidEval });
    if (isNew && stage === 'funded' && paidActivation) fees.push({ id: uuidv4(), date, kind: 'activation', amount: paidActivation });

    onSave({
      label: label.trim(),
      rules,
      firmLabel: rules.name,
      stage,
      copySize: copySize && copySize > 0 ? copySize : 1,
      opening,
      fees,
      payouts: [...earlier, ...kept],
      plan,
      notes: existing?.notes ?? '',
    });
  };

  return (
    <Card className="space-y-4">
      <h3 className="text-sm font-medium text-slate-300">
        {isNew ? 'Add account' : converting ? `Switch ${existing.label} to firm rules` : `Edit ${existing.label}`}
      </h3>
      {converting && (
        <p className="text-xs text-slate-400">
          Pick the firm and plan this account is on. Its current balance, floor and payouts are carried over below; check them before saving.
        </p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Field label="Firm and plan">
          <select className={fieldCls} value={choiceId} onChange={e => pick(e.target.value)}>
            <option value="">{rules ? `${rules.name} (keep)` : 'Pick one...'}</option>
            {groups.map(([group, list]) => (
              <optgroup key={group} label={group}>
                {list.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        <Field label="Name">
          <input className={fieldCls} value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Tradeify #1" />
        </Field>
        <Field label="Stage">
          <select className={fieldCls} value={stage} onChange={e => setStage(e.target.value as AccountStage)} disabled={!!existing?.passedOn}>
            <option value="eval">Evaluation</option>
            <option value="funded">Funded</option>
          </select>
        </Field>
      </div>

      {rules && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Num
              label="Copy size (×)"
              value={copySize}
              onChange={setCopySize}
              hint="1 = this account's result is what you log. 0.5 = half size, 2 = double."
            />
            {isNew && <Num label="Evaluation price paid ($)" value={paidEval} onChange={setPaidEval} hint="Enter what you actually paid" />}
            {isNew && stage === 'funded' && <Num label="Activation fee paid ($)" value={paidActivation} onChange={setPaidActivation} />}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Field label="Trading plan" hint="Starts from the Risk of Ruin & EV page. Set this account's own sizes below.">
              <select
                className={fieldCls}
                value={plan?.strategy.id ?? ''}
                onChange={e => setPlan(e.target.value ? planFromSimulator(e.target.value as Strategy['id'], sim) : undefined)}
              >
                <option value="">No plan</option>
                {sim.strategies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            {plan && (
              <div className="md:col-span-2 text-xs text-slate-400 space-y-0.5 self-end">
                <p>{plan.strategy.description}</p>
                <p className="text-slate-500">{planSummary(plan)}</p>
              </div>
            )}
          </div>
          {plan && <AccountPlanEditor plan={plan} onChange={setPlan} setup={rules} />}

          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={midway} onChange={e => setMidway(e.target.checked)} className="rounded border-slate-600 bg-slate-800" />
            I've already traded on this account before tracking it here
          </label>
          {midway && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Num label="Balance now ($)" value={openBalance} onChange={setOpenBalance} />
              <Num
                label="Drawdown floor now ($)"
                value={openFloor}
                onChange={setOpenFloor}
                hint={openBalance !== null && openFloor !== null ? `${money(openBalance - openFloor)} room` : drawdown ? `Starts at ${money(rules.size - drawdown.amount)}` : undefined}
              />
              {stage === 'funded' && (
                <>
                  <Num label="Payouts already taken" value={earlierCount} integer onChange={setEarlierCount} />
                  <Num label="Total of those payouts ($)" value={earlierTotal} onChange={setEarlierTotal} hint="Before the profit split" />
                </>
              )}
            </div>
          )}

          <div>
            <button type="button" onClick={() => setShowRules(v => !v)} className="text-xs text-blue-400 hover:text-blue-300">
              {showRules ? 'Hide' : 'Show'} the firm's rules for this account
            </button>
            {showRules && (
              <div className="mt-2">
                <SetupEditor setup={rules} onChange={setRules} />
              </div>
            )}
          </div>
        </>
      )}

      <div className="flex gap-2">
        <Button size="sm" onClick={save}>{isNew ? 'Add account' : 'Save'}</Button>
        <Button size="sm" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  );
}

const size = (p: TradePlan) => `risk ${money(p.risk)} to make ${money(p.reward)}`;

/** The plan's trade sizes in one line. */
function planSummary(plan: AccountPlan): string {
  const s = plan.strategy;
  const parts = [`Evaluation: ${size(plan.evalPlan)}`];
  if (s.id === 'D') parts.push(`Funded: ${Math.round((s.dynamicShare ?? 0.5) * 100)}% of the room to the floor`);
  else if (s.fixed) parts.push(`Funded: ${size(s.build)} every trade`);
  else {
    parts.push(`Funded: ${size(s.build)}`);
    if (s.afterFirstWin) parts.push(`after the first win ${size(s.afterFirstWin)}`);
    parts.push(`after a payout ${size(s.afterPayout)}`);
  }
  if (!(s.fixed && !s.useQualify)) parts.push(`qualifying days ${size(plan.qualify)}`);
  return parts.join(' · ');
}
