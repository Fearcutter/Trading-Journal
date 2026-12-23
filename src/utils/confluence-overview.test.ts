import { describe, it, expect } from 'vitest';
import {
  backtestsNotInGroup, byTypeCount, compareLabels, findStandouts, groupLiveFrom, guessType, matchCombo, recordText,
  splitByCompany, splitTrades, statOf, tagTrades, typeCell, typeRules, verdictOf, type Tags,
} from './confluence-overview';
import { confluenceLists } from './confluence-insights';
import type { Trade } from '../types/trade';
import type { CustomCategory } from '../types/settings';

const cats: CustomCategory[] = [{ id: 'tdi', name: 'TDI', options: [], confluenceGroup: 'for' }];
const lists = confluenceLists(cats, []);
const rules = typeRules(cats, []);

let n = 0;
/** r in R (stop is 10 points), then main-list and TDI picks. */
const t = (r: number, main: string[] = [], tdi: string[] = [], p: Partial<Trade> = {}): Trade => ({
  id: `t${n++}`, date: '2026-09-01', entry: 100, stopLoss: 90, pointsPL: r * 10, dollarPL: r * 100,
  confluences: main, confluencesAgainst: [], customFields: { tdi }, createdAt: '2026-09-01T00:00:00Z', ...p,
} as Trade);
const many = (count: number, make: () => Trade) => Array.from({ length: count }, make);
const tagsOf = (live: Trade[], backtest: Trade[] = []): Tags => ({ live: tagTrades(live, lists.forOf, rules), backtest: tagTrades(backtest, lists.forOf, rules) });

describe('statOf', () => {
  it('counts by points and leaves no-stop trades out of R', () => {
    const s = statOf([t(2), t(-1), t(0), t(1, [], [], { stopLoss: 100 })]);
    expect([s.won, s.lost, s.even]).toEqual([2, 1, 1]);
    expect(s.r).toBeCloseTo(1 / 3);
    expect(recordText(s)).toBe('2 won, 1 lost, 1 even (+0.33R)');
  });
});

describe('types', () => {
  it('guesses from the name', () => {
    expect(['1hr Liq', 'Asia H/L', 'BSL/SSL', '15m FVG MT', 'Current Session 50%', 'Midnight Open'].map(guessType))
      .toEqual(['Liquidity', 'Liquidity', 'Liquidity', 'FVG', '50% level', 'Other']);
  });
  it('makes a field its own type and lets the user move main-list ones', () => {
    const moved = typeRules(cats, [], { 'Midnight Open': 'Liquidity' });
    expect(moved.typeOf('Midnight Open')).toBe('Liquidity');
    expect(moved.typeOf('TDI: 1m Hidden')).toBe('TDI');
    expect(rules.order).toEqual(['Liquidity', 'FVG', '50% level', 'Order block', 'TDI', 'Other']);
  });
  it('counts two of one type once', () => {
    const [x] = tagTrades([t(1, ['1hr Liq', '15m Liq'], ['1m Hidden', 'NOTHING'])], lists.forOf, rules);
    expect(x.labels).toHaveLength(3);
    expect(x.types).toEqual(['Liquidity', 'TDI']);
  });
});

describe('stacking and combos', () => {
  const tags = tagsOf([t(1, ['1hr Liq']), t(-1, ['1hr Liq', '15m FVG']), t(2, ['1hr Liq', '15m FVG'], ['1m Hidden']), t(0, [], ['NOTHING'])]);
  it('groups by number of types', () => {
    expect(byTypeCount(tags).map(b => b.pair.live.trades.length)).toEqual([1, 1, 1, 1]);
  });
  it('grid: a pair includes trades with more types, the diagonal is that type alone', () => {
    expect(typeCell(tags, 'FVG', 'Liquidity').live.trades).toHaveLength(2);
    expect(typeCell(tags, 'Liquidity', 'Liquidity').live.trades).toHaveLength(1);
  });
  it('combo: everything picked, or only that', () => {
    expect(matchCombo(tags, ['1hr Liq'], false).live.trades).toHaveLength(3);
    expect(matchCombo(tags, ['1hr Liq'], true).live.trades).toHaveLength(1);
  });
});

describe('verdict', () => {
  const pair = (l: Trade[], b: Trade[]) => ({ live: statOf(l), backtest: statOf(b) });
  const bt = many(10, () => t(1));
  it('needs 10 on each side', () => {
    expect(verdictOf(pair(many(9, () => t(1)), bt))).toBe('few');
    expect(verdictOf(pair(many(10, () => t(1)), many(9, () => t(1))))).toBe('few');
  });
  it('holding at half the backtest R or more, weaker below, failing at zero or less', () => {
    expect(verdictOf(pair(many(10, () => t(0.5)), bt))).toBe('holding');
    expect(verdictOf(pair(many(10, () => t(0.4)), bt))).toBe('weaker');
    expect(verdictOf(pair(many(10, () => t(0)), bt))).toBe('failing');
  });
});

describe('splitByCompany', () => {
  it('main list: alone, with TDI only, with another main pick', () => {
    const tags = tagsOf([t(1, ['A']), t(1, ['A'], ['X']), t(1, ['A', 'B'], ['X']), t(1, ['B'])]);
    expect(splitByCompany(tags, 'A', rules).map(s => s.pair.live.trades.length)).toEqual([1, 1, 1]);
    expect(splitByCompany(tags, 'TDI: X', rules).map(s => s.pair.live.trades.length)).toEqual([0, 1, 1]);
  });
});

describe('findStandouts', () => {
  const find = (live: Trade[], backtest: Trade[] = []) => { const tags = tagsOf(live, backtest); return findStandouts(tags, compareLabels(tags, rules)); };
  it('says nothing without enough trades', () => {
    expect(find([t(-1, ['1hr Liq'])], [t(1, ['1hr Liq'])])).toEqual([]);
  });
  it('flags stacking when both groups have 10 live trades', () => {
    const [s] = find([...many(10, () => t(0, ['1hr Liq'])), ...many(10, () => t(1, ['1hr Liq', '15m FVG'], ['X']))]);
    expect(s).toMatchObject({ id: 'stack', tone: 'good', early: false });
    expect(s.pair.live.trades).toHaveLength(10);
  });
  it('flags a mix that tests well but loses live, marked early', () => {
    const ids = find(many(5, () => t(-0.2, ['NY AM 50%'], ['X'])), many(10, () => t(1, ['NY AM 50%'], ['X'])));
    expect(ids.find(s => s.id === 'mix:50% level + TDI')).toMatchObject({ tone: 'bad', early: true });
  });
  it('flags live losers, untested and unused confluences', () => {
    const got = find(
      [...many(5, () => t(-1, ['Asia H/L'])), ...many(5, () => t(1, ['5m FVG']))],
      [...many(15, () => t(2, ['15m FVG MT'])), ...many(15, () => t(-1, ['1hr Liq']))],
    ).map(s => s.id);
    expect(got).toEqual(['worst:Asia H/L', 'untested:5m FVG', 'unused:15m FVG MT']);
  });
});

describe('choosing trades', () => {
  const group = { id: 'g', name: 'Tempo', ids: ['b1', 'folder'] };
  const live = [{ id: 'old', name: 'May' }, { id: 'aug', name: 'Aug (Tempo)' }];
  const trades = [
    t(1, [], [], { sessionId: 'old', date: '2026-05-01' }), t(1, [], [], { sessionId: 'aug', date: '2026-08-20' }), t(1, [], [], { sessionId: 'aug', date: '2026-08-13' }),
    t(1, [], [], { sessionId: 'b1' }), t(1, [], [], { sessionId: 'b3' }), t(1, [], [], { sessionId: 'b4', createdAt: '2026-01-01T00:00:00Z' }),
  ];
  it("starts at the first trade in live sessions named after the group, unless there's a saved date", () => {
    expect(groupLiveFrom(group, live, trades)).toBe('2026-08-13');
    expect(groupLiveFrom({ ...group, liveFrom: '2026-10-01' }, live, trades)).toBe('2026-10-01');
    expect(groupLiveFrom({ ...group, name: 'Other' }, live, trades)).toBeUndefined();
  });
  it('keeps live trades from the start date and backtests in the group', () => {
    const s = splitTrades(trades, new Set(['old', 'aug']), new Set(['b1']), '2026-08-13');
    expect([s.live.length, s.backtest.length]).toEqual([2, 1]);
  });
  it('offers recent sessions outside the group, not ones already in, dismissed or older', () => {
    const sessions = [{ id: 'b1', name: '1' }, { id: 'b2', name: '2', folderId: 'folder' }, { id: 'b3', name: '3' }, { id: 'b4', name: '4' }];
    const folders = [{ id: 'folder', name: 'F' }];
    expect(backtestsNotInGroup(group, sessions, folders, trades, '2026-08-13').map(x => x.id)).toEqual(['b3']);
    expect(backtestsNotInGroup({ ...group, notInGroup: ['b3'] }, sessions, folders, trades, '2026-08-13')).toEqual([]);
  });
  it('offers a whole folder rather than its sessions', () => {
    const sessions = [{ id: 'b3', name: 'Attempt 1', folderId: 'firm' }, { id: 'b5', name: 'Attempt 2', folderId: 'firm' }];
    const more = [...trades, t(1, [], [], { sessionId: 'b5' }), t(1, [], [], { sessionId: 'b5' })];
    expect(backtestsNotInGroup(group, sessions, [{ id: 'firm', name: 'MFFU' }], more, '2026-08-13'))
      .toEqual([{ id: 'firm', name: 'MFFU', sessions: 2, trades: 3, isFolder: true }]);
  });
});
