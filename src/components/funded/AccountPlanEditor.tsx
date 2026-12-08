import PlanFields from '../ror-sim/PlanFields';
import { StrategyFields } from '../ror-sim/StrategyEditor';
import type { AccountPlan } from '../../types/apex-account';
import type { SimSetup } from '../../utils/ror-sim/types';

/** This account's own copy of its plan: every size can be changed here without touching the Risk of Ruin page. */
export default function AccountPlanEditor({ plan, onChange, setup }: {
  plan: AccountPlan; onChange: (p: AccountPlan) => void; setup: SimSetup;
}) {
  const { strategy: s, odds } = plan;
  const max = setup.maxContracts;
  const usesQualify = !(s.fixed && !s.useQualify);

  return (
    <div className="space-y-4 rounded-lg border border-slate-700 p-3">
      <p className="text-xs text-slate-500">
        Sizes for this account only. They start as a copy of the Risk of Ruin & EV page; changing them here leaves that page alone.
      </p>
      <PlanFields title="Evaluation" plan={plan.evalPlan} onChange={evalPlan => onChange({ ...plan, evalPlan })} odds={odds} maxContracts={max} />
      <div className="space-y-3 pt-3 border-t border-slate-700">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Funded: {s.name}</p>
        <StrategyFields strategy={s} onChange={patch => onChange({ ...plan, strategy: { ...s, ...patch } })} odds={odds} setup={setup} />
      </div>
      {usesQualify && (
        <div className="pt-3 border-t border-slate-700">
          <PlanFields title="Qualifying days (once the payout goal is reached)" plan={plan.qualify} onChange={qualify => onChange({ ...plan, qualify })} odds={odds} maxContracts={max} />
        </div>
      )}
    </div>
  );
}
