import { describe, it, expect } from 'vitest';
import { DEFAULT_INSTRUMENTS } from '../constants/instruments';
import type { ApexAccount } from '../types/apex-account';
import type { CommissionSettings } from '../types/settings';
import type { Trade } from '../types/trade';
import { autoCommission, commissionRate, commissionsToAdd, commissionsToRemove } from './commissions';
import { accountTradePL } from './funded-tracker';
import { getTradeValue, netPL } from './pl-helpers';
import { applyCopySettings } from './prop-tracker';
import { LUCID_FLEX_50K } from './ror-sim/presets';

const settings: CommissionSettings = {
  default: { NQ: 4, MNQ: 1 },
  firms: { Lucid: { NQ: 5 }, Apex: { NQ: 3 } },
};
const acc = (id: string, firmLabel: string | undefined, copySize?: number) =>
  ({ id, firmLabel, copySize, rules: firmLabel ? { ...LUCID_FLEX_50K, name: firmLabel } : undefined }) as ApexAccount;
const trade = (over: Partial<Trade> = {}) =>
  ({ id: 't', instrument: 'NQ', contracts: 2, exitPrice: 100, dollarPL: 400, pointsPL: 10, entry: 90, stopLoss: 85, ...over }) as Trade;
const auto = (t: Trade, accounts: ApexAccount[] = []) => ({ ...t, ...autoCommission(settings, DEFAULT_INSTRUMENTS, t, accounts) });

describe('commission rates', () => {
  it("uses the firm's rate, then the default, then none", () => {
    expect(commissionRate(settings, 'NQ', acc('a', 'Lucid Flex 50K'))).toBe(5);
    expect(commissionRate(settings, 'MNQ', acc('a', 'Lucid Flex 50K'))).toBe(1);
    expect(commissionRate(settings, 'NQ', acc('a', 'Lucidity 50K'))).toBe(4);
    expect(commissionRate(settings, 'NQ', acc('a', undefined))).toBe(3); // original Apex account
    expect(commissionRate(settings, 'GC')).toBeUndefined();
    expect(commissionRate(undefined, 'NQ')).toBeUndefined();
  });
});

describe('net P&L', () => {
  it('takes commission off dollars but not points or R', () => {
    const t = auto(trade());
    expect(t.commission).toBe(8);
    expect(getTradeValue(t, 'dollarPL')).toBe(392);
    expect(getTradeValue(t, 'pointsPL')).toBe(10);
    expect(getTradeValue(t, 'r')).toBe(2);
    expect(netPL(trade())).toBe(400);
  });

  it('charges each copied account at its own firm rate and size', () => {
    const lucid = acc('l', 'Lucid Flex 50K', 2);
    const apex = acc('a', undefined);
    const t = auto(trade(), [lucid, apex]);
    expect(t.commission).toBe(6); // Apex trades the logged size
    expect(accountTradePL(t, apex)).toBe(394);
    expect(accountTradePL(t, lucid)).toBe(780); // (400 - 2 × 5) × 2
  });

  it('charges micros when the copy size is less than a whole contract', () => {
    const small = acc('s', 'Other 50K', 0.1);
    const t = auto(trade({ contracts: 1, dollarPL: 200 }), [acc('m', 'Other 50K'), small]);
    expect(accountTradePL(t, small)).toBeCloseTo(20 - 1); // 1 MNQ
  });

  it('a typed commission covers every account, and an exact account amount is already net', () => {
    const t = trade({ commission: 10, commissionManual: true });
    expect(accountTradePL(t, acc('x', 'Lucid Flex 50K', 0.5))).toBe(195);
    expect(accountTradePL({ ...t, accountPL: { x: 150 } }, acc('x', 'Lucid Flex 50K', 0.5))).toBe(150);
  });

  it('copied practice trades scale commission with the result', () => {
    const { trades } = applyCopySettings([{ ...auto(trade()), date: '2026-01-01', time: '' }], { ratio: 0.5 });
    expect(netPL(trades[0])).toBe(196);
  });
});

describe('past trades', () => {
  const list = [
    trade({ id: 'none' }),
    trade({ id: 'saved', commission: 7 }),
    trade({ id: 'typed', commission: 9, commissionManual: true }),
    trade({ id: 'zero', commission: 0 }),
    trade({ id: 'open', exitPrice: 0 }),
    trade({ id: 'gold', instrument: 'GC' }),
  ];

  it('adds only to closed trades with no commission and a known rate', () => {
    const r = commissionsToAdd(list, settings, DEFAULT_INSTRUMENTS, []);
    expect([...r.updates.keys()]).toEqual(['none']);
    expect(r.total).toBe(8);
    expect(r.noRate).toBe(1);
  });

  it('removes only commissions that came from the rates', () => {
    const r = commissionsToRemove(list);
    expect([...r.updates.keys()]).toEqual(['saved', 'zero']);
    expect(r.total).toBe(7);
  });
});
