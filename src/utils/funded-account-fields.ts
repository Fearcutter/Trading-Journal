import type { ApexAccount, ApexAccountSize } from '../types/apex-account';

/** The firm-rule fields an account is created from; the original Apex fields are filled in from them. */
export type FirmAccountFields = Pick<ApexAccount, 'label' | 'rules' | 'firmLabel' | 'stage' | 'copySize' | 'opening' | 'fees' | 'payouts' | 'plan' | 'notes'>;

/** Original Apex fields kept filled for firm-rule accounts, so every other page still reads them. */
export function legacyFieldsFor(f: FirmAccountFields): Pick<ApexAccount, 'accountSize' | 'initialBalance' | 'drawdownLimit' | 'startingBalance' | 'drawdownRemaining' | 'payoutTarget' | 'payoutsCompleted' | 'totalPaidOut'> {
  const size = f.rules?.size ?? 50000;
  const dd = f.stage === 'eval' ? f.rules?.eval.drawdown.amount ?? 0 : f.rules?.funded.drawdown.amount ?? 0;
  const payouts = f.payouts ?? [];
  return {
    accountSize: size as ApexAccountSize,
    initialBalance: size,
    drawdownLimit: dd,
    startingBalance: f.opening?.balance ?? size,
    drawdownRemaining: f.opening ? f.opening.balance - f.opening.floor : dd,
    payoutTarget: f.rules?.funded.minPayout ?? 500,
    payoutsCompleted: payouts.length,
    totalPaidOut: payouts.reduce((s, p) => s + p.gross, 0),
  };
}
