import type { ApexAccount } from '../types/apex-account';
import type { Instrument } from '../types/instrument';
import type { CommissionSettings } from '../types/settings';
import type { Trade } from '../types/trade';

type CommissionAccount = Pick<ApexAccount, 'id' | 'rules' | 'firmLabel' | 'copySize'>;
type CommissionFields = Pick<Trade, 'commission' | 'accountCommission' | 'commissionManual'>;

const cents = (x: number) => Math.round(x * 100) / 100;
const norm = (s: string) => s.trim().toLowerCase();

/** The firm whose own rates an account uses, or undefined when it uses the default rates. */
export function firmWithRates(account: CommissionAccount, settings: CommissionSettings): string | undefined {
  // Accounts without rules are the original Apex ones
  const name = norm(account.rules ? account.firmLabel || account.rules.name || '' : 'Apex');
  return Object.keys(settings.firms ?? {})
    .filter(f => norm(f) && (name === norm(f) || name.startsWith(`${norm(f)} `)))
    .sort((a, b) => b.length - a.length)[0];
}

/** Round-trip $ per contract: the firm's own rate, else the default. Undefined = no rate entered. */
export function commissionRate(settings: CommissionSettings | undefined, symbol: string, account?: CommissionAccount): number | undefined {
  if (!settings) return undefined;
  const firm = account && firmWithRates(account, settings);
  return (firm ? settings.firms?.[firm]?.[symbol] : undefined) ?? settings.default[symbol];
}

/**
 * An account's commission at 1× copy size. When its copy size doesn't come to whole contracts
 * (1 NQ at 0.1×) it must be trading micros, so ten micros at the micro rate are charged per contract.
 */
function perCopy(settings: CommissionSettings, instruments: Instrument[], symbol: string, contracts: number, account: CommissionAccount): number | undefined {
  const size = contracts * (account.copySize ?? 1);
  if (Math.abs(size - Math.round(size)) > 1e-6) {
    const full = instruments.find(i => i.symbol === symbol);
    const micro = instruments.find(i => i.symbol === `M${symbol}`);
    if (full && micro && Math.abs(micro.pointValue * 10 - full.pointValue) < 1e-6) {
      const rate = commissionRate(settings, micro.symbol, account);
      if (rate !== undefined) return cents(rate * 10 * contracts);
    }
  }
  const rate = commissionRate(settings, symbol, account);
  return rate === undefined ? undefined : cents(rate * contracts);
}

/**
 * Commission for a trade from the rates in Settings. The trade's own figure uses the account that
 * trades the logged size (copy size 1), or the first one; each account also gets its own figure.
 */
export function autoCommission(
  settings: CommissionSettings | undefined,
  instruments: Instrument[],
  trade: Pick<Trade, 'instrument' | 'contracts'>,
  accounts: CommissionAccount[] = [],
): Pick<Trade, 'commission' | 'accountCommission'> {
  if (!settings) return {};
  const main = accounts.find(a => (a.copySize ?? 1) === 1) ?? accounts[0];
  const rate = commissionRate(settings, trade.instrument, main);
  const accountCommission: Record<string, number> = {};
  for (const a of accounts) {
    const c = perCopy(settings, instruments, trade.instrument, trade.contracts, a);
    if (c !== undefined) accountCommission[a.id] = c;
  }
  return {
    commission: rate === undefined ? undefined : cents(rate * trade.contracts),
    accountCommission: Object.keys(accountCommission).length ? accountCommission : undefined,
  };
}

/** Commissions to add to closed trades that have none. `noRate` counts the ones without a rate for their instrument. */
export function commissionsToAdd(
  trades: Trade[], settings: CommissionSettings | undefined, instruments: Instrument[], accounts: CommissionAccount[],
): { updates: Map<string, CommissionFields>; total: number; noRate: number } {
  const updates = new Map<string, CommissionFields>();
  let total = 0;
  let noRate = 0;
  for (const t of trades) {
    if (t.commission !== undefined || !t.exitPrice) continue;
    const auto = autoCommission(settings, instruments, t, accountsOf(t, accounts));
    if (auto.commission === undefined) { noRate++; continue; }
    updates.set(t.id, auto);
    total += auto.commission;
  }
  return { updates, total: cents(total), noRate };
}

/** Clears commissions that came from the rates. Amounts typed on a trade are kept. */
export function commissionsToRemove(trades: Trade[]): { updates: Map<string, CommissionFields>; total: number } {
  const updates = new Map<string, CommissionFields>();
  let total = 0;
  for (const t of trades) {
    if (t.commission === undefined || t.commissionManual) continue;
    updates.set(t.id, { commission: undefined, accountCommission: undefined });
    total += t.commission;
  }
  return { updates, total: cents(total) };
}

/** A trade's ticked accounts, in the order they were ticked. */
export function accountsOf<A extends { id: string }>(trade: Pick<Trade, 'accountIds'>, accounts: A[]): A[] {
  return (trade.accountIds ?? []).map(id => accounts.find(a => a.id === id)).filter((a): a is A => !!a);
}
