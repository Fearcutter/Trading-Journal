import { useMemo } from 'react';
import type { ApexAccount } from '../../types/apex-account';
import type { Trade } from '../../types/trade';
import { accountTrades, type TrackedAccount } from '../../utils/funded-tracker';
import { forecastAccount, liveOdds, type Forecast, type LiveOdds } from '../../utils/funded-forecast';

export type OddsSource = 'all' | 'account';

export interface AccountForecast {
  forecast: Forecast | null;
  /** The real stats used, or null when there were none and the plan's simulator odds were used. */
  live: LiveOdds | null;
}

/** Real (non-backtest) trades: outside any session or in a Live Trading session. */
export function liveTradesOf(trades: Trade[], liveSessionIds: ReadonlySet<string>): Trade[] {
  return trades.filter(t => !t.potential && (!t.sessionId || liveSessionIds.has(t.sessionId)));
}

/** Forecast for one account, from all live trades' stats or this account's only. */
export function useAccountForecast(
  account: ApexAccount, tracked: TrackedAccount, trades: Trade[], liveSessionIds: ReadonlySet<string>, source: OddsSource,
): AccountForecast {
  return useMemo(() => {
    if (!account.plan) return { forecast: null, live: null };
    const list = source === 'account' ? accountTrades(account, trades, liveSessionIds) : liveTradesOf(trades, liveSessionIds);
    const live = liveOdds(list, account.plan.odds);
    return { forecast: forecastAccount(account, tracked, live?.odds ?? account.plan.odds), live };
  }, [account, tracked, trades, liveSessionIds, source]);
}
