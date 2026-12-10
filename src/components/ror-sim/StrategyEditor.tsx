import { useState } from 'react';
import Card from '../ui/Card';
import PlanFields from './PlanFields';
import { Num, Pct, Toggle } from './fields';
import { money } from '../../utils/ror-sim/format';
import DynamicSizingExplainer from './DynamicSizingExplainer';
import { DEFAULT_STRATEGIES } from '../../utils/ror-sim/presets';
import type { Odds, SimSetup, Strategy, TradePlan } from '../../utils/ror-sim/types';

/** The evaluation plan and each funded strategy's rules. */
export default function StrategyEditor({ evalPlan, onEvalPlan, strategies, onStrategies, odds, setup }: {
  evalPlan: TradePlan; onEvalPlan: (p: TradePlan) => void;
  strategies: Strategy[]; onStrategies: (s: Strategy[]) => void;
  odds: Odds; setup: SimSetup;
}) {
  const maxContracts = setup.maxContracts;
  const [openId, setOpenId] = useState(strategies[0]?.id ?? 'A');
  const s = strategies.find(x => x.id === openId) ?? strategies[0];
  const update = (patch: Partial<Strategy>) => onStrategies(strategies.map(x => (x.id === s.id ? { ...x, ...patch } : x)));

  return (
    <Card className="space-y-5">
      <h3 className="text-sm font-semibold text-slate-50">How you trade</h3>
      <div className="space-y-2">
        <PlanFields title="Evaluation" plan={evalPlan} onChange={onEvalPlan} odds={odds} maxContracts={maxContracts} sizeless={evalPlan.allIn} />
        <Toggle
          label="All-in evaluation: risk the whole room each trade, for the biggest target the rules allow"
          checked={!!evalPlan.allIn}
          onChange={allIn => onEvalPlan({ ...evalPlan, allIn })}
        />
        {evalPlan.allIn && (
          <>
            <Num
              label="Max target per trade ($)"
              value={evalPlan.allInTarget ?? null}
              blank="Rules decide"
              onChange={v => onEvalPlan({ ...evalPlan, allInTarget: v || null })}
              hint="Leave empty for the biggest target the rules allow"
            />
            <AllInNote setup={setup} odds={odds} evaluation />
          </>
        )}
      </div>

      <div className="space-y-3 pt-4 border-t border-slate-700">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Funded strategies (all five are run and compared)</p>
        <div className="flex flex-wrap gap-1">
          {strategies.map(x => (
            <button
              key={x.id}
              onClick={() => setOpenId(x.id)}
              className={`px-3 py-1.5 text-sm rounded-lg ${x.id === s.id ? 'bg-blue-600 text-white' : 'bg-slate-700 text-slate-400 hover:text-slate-200'}`}
            >
              {x.name}
            </button>
          ))}
        </div>
        <StrategyFields strategy={s} onChange={update} odds={odds} setup={setup} />
      </div>
    </Card>
  );
}

/** One funded strategy's trade sizes: fixed, share of the room (D), or staged. */
export function StrategyFields({ strategy: s, onChange: update, odds, setup }: {
  strategy: Strategy; onChange: (patch: Partial<Strategy>) => void; odds: Odds; setup: SimSetup;
}) {
  const maxContracts = setup.maxContracts;
  return (
    <>
      <p className="text-sm text-slate-400">{DEFAULT_STRATEGIES.find(d => d.id === s.id)?.description ?? s.description}{s.fixed && !s.useQualify ? '' : ' Once the payout goal is reached, the qualifying-day trade below is used until the payout.'}</p>

      {s.build.allIn ? (
        <>
          <Num
            label="Max target per trade ($)"
            value={s.build.allInTarget ?? null}
            blank="Rules decide"
            onChange={v => update({ build: { ...s.build, allInTarget: v || null }, afterPayout: { ...s.afterPayout, allInTarget: v || null } })}
            hint="Leave empty for the biggest target the rules allow"
          />
          <AllInNote setup={setup} odds={odds} />
        </>
      ) : s.fixed ? (
        <>
          <PlanFields title="Every trade" plan={s.build} onChange={build => update({ build })} odds={odds} maxContracts={maxContracts} />
          <Toggle
            label="Switch to the qualifying-day trade once the payout goal is reached"
            checked={!!s.useQualify}
            onChange={useQualify => update({ useQualify })}
          />
          <p className="text-xs text-slate-500">
            {s.useQualify
              ? 'Fixed size until the payout goal, then the qualifying-day trade until the payout, then fixed size again.'
              : 'Off: this trade is used for every trade, including the qualifying days. The payout is taken as soon as the rules allow it.'}
          </p>
        </>
      ) : s.id === 'D' ? (
        <>
          <Pct
            label="Risk this share of the room to the floor"
            value={s.dynamicShare ?? 0.5}
            onChange={v => update({ dynamicShare: v ?? 0.5 })}
            hint="Of the room to the floor, on every trade"
          />
          <DynamicSizingExplainer share={s.dynamicShare ?? 0.5} setup={setup} odds={odds} />
          <PlanFields title="Trades a day" plan={s.build} onChange={build => update({ build })} odds={odds} maxContracts={maxContracts} sizeless />
        </>
      ) : (
        <>
          <PlanFields title={s.afterFirstWin ? 'Until the first win' :'Building to the first payout goal'} plan={s.build} onChange={build => update({ build })} odds={odds} maxContracts={maxContracts} />
          {s.afterFirstWin && (
            <PlanFields title="After the first win" plan={s.afterFirstWin} onChange={afterFirstWin => update({ afterFirstWin })} odds={odds} maxContracts={maxContracts} />
          )}
          <PlanFields title="Building to later payouts (after the first payout)" plan={s.afterPayout} onChange={afterPayout => update({ afterPayout })} odds={odds} maxContracts={maxContracts} />
        </>
      )}
    </>
  );
}

/** How an all-in trade is sized, with this setup's numbers. */
function AllInNote({ setup, odds, evaluation }: { setup: SimSetup; odds: Odds; evaluation?: boolean }) {
  const rules = evaluation ? setup.eval : setup.funded;
  const limits = [
    `the room to the floor (${money(rules.drawdown.amount)} to start)`,
    ...(odds.riskPerContract > 0 ? [`${setup.maxContracts} contracts × ${money(odds.riskPerContract)} = ${money(setup.maxContracts * odds.riskPerContract)}`] : []),
    ...(rules.dailyLossLimit !== null ? [`the ${money(rules.dailyLossLimit)} daily loss limit`] : []),
  ];
  const target = evaluation
    ? `what is left to the ${money(setup.eval.profitTarget)} target${setup.eval.consistencyPct !== null ? `, and no more than ${setup.eval.consistencyPct}% of it (${money((setup.eval.consistencyPct / 100) * setup.eval.profitTarget)}) for the best-day rule` : ''}`
    : `what is left to the payout goal, less ${money(Math.max(setup.funded.minDayProfit, 10))} for each of the ${setup.funded.minDaysPerPayout} qualifying days still needed after today${setup.funded.consistencyPct !== null ? `, and no more than ${setup.funded.consistencyPct}% of the cycle's profit for the best-day rule` : ''}; on qualifying days, ${money(Math.max(setup.funded.minDayProfit, 10))}`;
  return (
    <p className="text-xs text-slate-500">
      One trade a day. Risk: the smallest of {limits.join(', ')}. Target: {target}.
    </p>
  );
}
