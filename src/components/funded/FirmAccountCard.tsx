import { AlertTriangle, CheckCircle } from 'lucide-react';
import Card from '../ui/Card';
import { money } from '../../utils/ror-sim/format';
import type { ApexAccount } from '../../types/apex-account';
import type { TrackedAccount } from '../../utils/funded-tracker';
import { nextTrade } from '../../utils/funded-plan';
import { useAccountForecast } from './useAccountForecast';
import type { Trade } from '../../types/trade';

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-sm font-medium font-mono ${tone ?? 'text-slate-200'}`}>{value}</p>
    </div>
  );
}

/** One firm-rule account on the Funded Accounts page. */
export default function FirmAccountCard({ account, tracked, trades, liveSessionIds, onOpen }: {
  account: ApexAccount;
  tracked: TrackedAccount;
  trades: Trade[];
  liveSessionIds: ReadonlySet<string>;
  onOpen: () => void;
}) {
  const { forecast } = useAccountForecast(account, tracked, trades, liveSessionIds, 'all');
  const ready = tracked.needs.length === 0 && !(tracked.stage === 'funded' && tracked.finished);
  const progress = tracked.progress;
  const next = nextTrade(account, tracked);
  const roomTone = tracked.room < 500 ? 'text-rose-400' : tracked.room < 1000 ? 'text-amber-400' : 'text-emerald-400';

  return (
    <Card className="relative group">
      <button onClick={onOpen} className="w-full text-left">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold text-slate-200 truncate">{account.label}</span>
            <span className={`text-[11px] px-2 py-0.5 rounded-full ${tracked.stage === 'eval' ? 'bg-violet-400/10 text-violet-300' : 'bg-blue-400/10 text-blue-300'}`}>
              {tracked.stage === 'eval' ? 'Evaluation' : 'Funded'}
            </span>
            {ready && (
              <span className="flex items-center gap-1 text-xs font-medium text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full">
                <CheckCircle size={12} /> {tracked.stage === 'eval' ? 'Passed' : 'Payout ready'}
              </span>
            )}
          </div>
          <span className="text-xs text-slate-500">{progress}%</span>
        </div>
        <p className="text-xs text-slate-500 mb-3 truncate">
          {account.firmLabel}{account.copySize && account.copySize !== 1 ? ` · ${account.copySize}× size` : ''}
          {account.plan ? ` · ${account.plan.strategy.name}` : ''}
        </p>

        <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden mb-3">
          <div className={`h-full rounded-full ${ready ? 'bg-emerald-400' : progress >= 60 ? 'bg-amber-400' : 'bg-blue-400'}`} style={{ width: `${progress}%` }} />
        </div>

        <div className="grid grid-cols-4 gap-3 mb-2">
          <Stat label="Balance" value={money(tracked.balance)} tone={tracked.balance >= (account.rules?.size ?? 0) ? 'text-emerald-400' : 'text-rose-400'} />
          <Stat label="Room to floor" value={money(tracked.room)} tone={roomTone} />
          {tracked.stage === 'eval' ? (
            <>
              <Stat label="Profit / target" value={`${money(tracked.profit)} / ${money(tracked.target)}`} />
              <Stat label="Days" value={`${tracked.daysTraded}/${tracked.minDays}`} />
            </>
          ) : (
            <>
              <Stat label="Qualifying days" value={`${tracked.cycleQualifyingDays}/${account.rules?.funded.minDaysPerPayout ?? 0}`} />
              <Stat label="Payouts" value={`${tracked.payoutsTaken}${account.rules?.funded.maxPayouts ? `/${account.rules.funded.maxPayouts}` : ''}`} />
            </>
          )}
        </div>

        {next && !tracked.touchedFloor && (
          <p className="text-xs text-slate-300 mb-1">
            Next: <span className="text-rose-300 font-mono">{money(next.risk)}</span> risk to make{' '}
            <span className="text-emerald-300 font-mono">{money(next.reward)}</span>
            <span className="text-slate-500"> · {next.contracts} contract{next.contracts === 1 ? '' : 's'}</span>
          </p>
        )}
        {forecast && !tracked.touchedFloor && (
          <p className="text-xs text-slate-400 mb-1">
            Forecast: <span className="text-emerald-400">{Math.round(forecast.success.p * 100)}%</span>{' '}
            {forecast.stage === 'eval' ? 'pass' : 'reach the next payout'},{' '}
            <span className="text-rose-400">{Math.round(forecast.failure.p * 100)}%</span> {forecast.stage === 'eval' ? 'fail' : 'blown first'}
          </p>
        )}
        {tracked.touchedFloor && (
          <p className="text-xs text-rose-400 flex items-center gap-1">
            <AlertTriangle size={11} /> Reached the drawdown floor on {tracked.touchedFloor}: this account looks blown.
          </p>
        )}
        {!tracked.touchedFloor && tracked.needs.length > 0 && (
          <p className="text-xs text-slate-500 truncate">Needs: {tracked.needs[0]}</p>
        )}
      </button>
    </Card>
  );
}
