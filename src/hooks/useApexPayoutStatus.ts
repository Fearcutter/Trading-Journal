import { useMemo } from 'react';
import { useLiveSession } from '../context/LiveSessionContext';
import type { ApexAccount } from '../types/apex-account';
import type { Trade } from '../types/trade';
import { computeCurrentCycle, checkEligibility, type PayoutCycle, type EligibilityResult } from '../utils/apex-payout';

export interface ApexPayoutStatus {
  account: ApexAccount;
  cycle: PayoutCycle;
  eligibility: EligibilityResult;
}

/** Payout status of the original Apex accounts (accounts with firm rules are tracked by trackAccount). */
export function useApexPayoutStatus(accounts: ApexAccount[], trades: Trade[]): ApexPayoutStatus[] {
  const { sessions } = useLiveSession();
  return useMemo(() => {
    const liveIds = new Set(sessions.map(s => s.id));
    return accounts
      .filter(a => a.status === 'active' && !a.rules)
      .map(account => {
        const cycle = computeCurrentCycle(account, trades, liveIds);
        const eligibility = checkEligibility(cycle, account);
        return { account, cycle, eligibility };
      });
  }, [accounts, trades, sessions]);
}
