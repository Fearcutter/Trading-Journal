import type { Trade } from '../types/trade';

export type PLField = 'dollarPL' | 'pointsPL' | 'r';

/** $ result after commission. Trades with no commission recorded are unchanged. */
export function netPL(trade: Pick<Trade, 'dollarPL' | 'commission'>): number {
  if (!trade.commission) return trade.dollarPL;
  return Math.round((trade.dollarPL - trade.commission) * 100) / 100;
}

export function getTradeRMultiple(trade: Trade): number {
  const risk = Math.abs(trade.entry - trade.stopLoss);
  if (risk === 0) return 0;
  return trade.pointsPL / risk;
}

/** Dollars are after commission; points and R are the price move alone. */
export function getTradeValue(trade: Trade, plField: PLField): number {
  if (plField === 'r') return getTradeRMultiple(trade);
  return plField === 'dollarPL' ? netPL(trade) : trade[plField];
}
