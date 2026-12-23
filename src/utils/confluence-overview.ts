import type { BacktestGroup, CustomCategory } from '../types/settings';
import type { Trade } from '../types/trade';
import { splitCustomFields } from './custom-field-groups';
import { MIN_SAMPLE, formatR, tradeR } from './confluence-insights';

/** Fewer live trades than this isn't worth a sentence. */
const MIN_LIVE = 5;

// --- Results -----------------------------------------------------------------

export interface Stat {
  trades: Trade[];
  won: number;
  lost: number;
  even: number;
  /** Average R per trade, or null when none has a stop. */
  r: number | null;
}

/** Won and lost go by points, not the Win/Loss label, which can disagree. */
export function statOf(trades: Trade[]): Stat {
  let won = 0, lost = 0, rSum = 0, rTrades = 0;
  for (const t of trades) {
    if (t.pointsPL > 0) won++; else if (t.pointsPL < 0) lost++;
    const r = tradeR(t);
    if (r !== null) { rSum += r; rTrades++; }
  }
  return { trades, won, lost, even: trades.length - won - lost, r: rTrades ? rSum / rTrades : null };
}

/** "13 won, 1 lost, 2 even (+1.08R)" */
export function recordText(s: Stat): string {
  if (!s.trades.length) return 'no trades';
  return `${s.won} won, ${s.lost} lost${s.even ? `, ${s.even} even` : ''} (${formatR(s.r)})`;
}

// --- Types of confluence -----------------------------------------------------

export const MAIN_TYPES = ['Liquidity', 'FVG', '50% level', 'Order block', 'Other'] as const;

/** Starting type for a main-list confluence, from its name. The user can move any of them. */
export function guessType(name: string): string {
  if (/\bliq\b|H\/L|BSL|SSL/i.test(name)) return 'Liquidity';
  if (/FVG/i.test(name)) return 'FVG';
  if (/50%/.test(name)) return '50% level';
  return 'Other';
}

export interface TypeRules {
  typeOf: (label: string) => string;
  /** Every type, in display order: main types, then fields like TDI, then Other. */
  order: string[];
  /** A pick from a custom field (TDI) rather than the main list. */
  isField: (label: string) => boolean;
}

export function typeRules(categories: CustomCategory[] | undefined, sectionOrder: string[] | undefined, moved: Record<string, string> = {}): TypeRules {
  const fields = splitCustomFields(categories, sectionOrder).for.map(c => c.name);
  const fieldOf = (label: string) => fields.find(f => label.startsWith(`${f}: `));
  return {
    typeOf: label => fieldOf(label) ?? moved[label] ?? guessType(label),
    order: [...MAIN_TYPES.filter(t => t !== 'Other'), ...fields, 'Other'],
    isField: label => fieldOf(label) !== undefined,
  };
}

/** A trade with its confluences and the different types they cover. */
export interface Tagged { trade: Trade; labels: string[]; types: string[] }

export function tagTrades(trades: Trade[], forOf: (t: Trade) => string[], rules: TypeRules): Tagged[] {
  return trades.map(trade => {
    const labels = [...new Set(forOf(trade))];
    const types = new Set(labels.map(rules.typeOf));
    return { trade, labels, types: rules.order.filter(t => types.has(t)) };
  });
}

const statWhere = (list: Tagged[], test: (t: Tagged) => boolean) => statOf(list.filter(test).map(t => t.trade));

// --- Live next to backtest ---------------------------------------------------

export interface Pair { live: Stat; backtest: Stat }
export type Tags = { live: Tagged[]; backtest: Tagged[] };

export function pairWhere(tags: Tags, test: (t: Tagged) => boolean): Pair {
  return { live: statWhere(tags.live, test), backtest: statWhere(tags.backtest, test) };
}

export type Verdict = 'holding' | 'weaker' | 'failing' | 'few';

/** Live compared with backtest. Needs 10 trades on each side before it says anything. */
export function verdictOf({ live, backtest }: Pair): Verdict {
  if (live.trades.length < MIN_SAMPLE || backtest.trades.length < MIN_SAMPLE || live.r === null || backtest.r === null) return 'few';
  if (live.r <= 0) return 'failing';
  return live.r >= backtest.r / 2 ? 'holding' : 'weaker';
}

export interface LabelRow extends Pair { name: string; type: string; verdict: Verdict }

/** Every confluence, most live trades first. */
export function compareLabels(tags: Tags, rules: TypeRules): LabelRow[] {
  const names = new Set([...tags.live, ...tags.backtest].flatMap(t => t.labels));
  return [...names]
    .map(name => {
      const pair = pairWhere(tags, t => t.labels.includes(name));
      return { name, type: rules.typeOf(name), ...pair, verdict: verdictOf(pair) };
    })
    .sort((a, b) => b.live.trades.length - a.live.trades.length || b.backtest.trades.length - a.backtest.trades.length);
}

/** One confluence split by what else was on the trade. */
export function splitByCompany(tags: Tags, name: string, rules: TypeRules): { label: string; pair: Pair }[] {
  const others = (t: Tagged) => t.labels.filter(l => l !== name);
  const main = (t: Tagged) => others(t).filter(l => !rules.isField(l)).length;
  const has = (test: (t: Tagged) => boolean) => pairWhere(tags, t => t.labels.includes(name) && test(t));
  if (rules.isField(name)) {
    return [
      { label: 'No main-list confluence', pair: has(t => main(t) === 0) },
      { label: 'With 1 main-list confluence', pair: has(t => main(t) === 1) },
      { label: 'With 2 or more', pair: has(t => main(t) >= 2) },
    ];
  }
  const field = rules.order.filter(t => !(MAIN_TYPES as readonly string[]).includes(t)).join(' / ');
  return [
    { label: 'Nothing else tagged', pair: has(t => others(t).length === 0) },
    ...(field ? [{ label: `With ${field}, no other main-list pick`, pair: has(t => main(t) === 0 && others(t).length > 0) }] : []),
    { label: 'With another main-list pick', pair: has(t => main(t) > 0) },
  ];
}

// --- Stacking by type --------------------------------------------------------

/** Results by how many different types were on the trade. */
export function byTypeCount(tags: Tags): { label: string; pair: Pair }[] {
  return [
    { label: 'No confluences', pair: pairWhere(tags, t => t.types.length === 0) },
    { label: '1 type', pair: pairWhere(tags, t => t.types.length === 1) },
    { label: '2 types', pair: pairWhere(tags, t => t.types.length === 2) },
    { label: '3 or more types', pair: pairWhere(tags, t => t.types.length >= 3) },
  ];
}

/** A pair of types on the same trade, or (a === b) that type by itself. */
export function typeCell(tags: Tags, a: string, b: string): Pair {
  return a === b
    ? pairWhere(tags, t => t.types.length === 1 && t.types[0] === a)
    : pairWhere(tags, t => t.types.includes(a) && t.types.includes(b));
}

/** Trades with everything picked. `only` = and nothing else. */
export function matchCombo(tags: Tags, picked: string[], only: boolean, of: 'labels' | 'types' = 'labels'): Pair {
  return pairWhere(tags, t => picked.every(p => t[of].includes(p)) && (!only || t[of].length === picked.length));
}

// --- What stands out ---------------------------------------------------------

export interface Standout {
  id: string;
  tone: 'good' | 'bad' | 'watch';
  title: string;
  detail: string;
  /** The trades behind it. */
  pair: Pair;
  /** Says something about live results from fewer than 10 live trades. */
  early: boolean;
}

/** The few things most worth knowing, in plain sentences. Fixed rules, so the same trades always say the same thing. */
export function findStandouts(tags: Tags, rows: LabelRow[]): Standout[] {
  const out: Standout[] = [];
  const n = (s: Stat) => s.trades.length;
  const r = (s: Stat) => s.r ?? 0;
  const both = (p: Pair) => `Live: ${recordText(p.live)}. Backtest: ${recordText(p.backtest)}.`;
  const add = (id: string, tone: Standout['tone'], title: string, detail: string, pair: Pair) =>
    out.push({ id, tone, title, detail, pair, early: tone !== 'watch' && n(pair.live) < MIN_SAMPLE });

  // 1. Does stacking different types help live?
  const [, one, , three] = byTypeCount(tags);
  if (n(one.pair.live) >= MIN_SAMPLE && n(three.pair.live) >= MIN_SAMPLE) {
    const gap = r(three.pair.live) - r(one.pair.live);
    if (Math.abs(gap) >= 0.3) {
      add('stack', gap > 0 ? 'good' : 'bad',
        gap > 0 ? 'Stacking 3 or more different types is doing better live' : 'Stacking 3 or more different types is doing worse live',
        `${both(three.pair)} With only 1 type, live: ${recordText(one.pair.live)}.`, three.pair);
    }
  }

  // 2. The confluence holding up best live
  const best = rows.filter(x => x.verdict === 'holding').sort((a, b) => r(b.live) - r(a.live))[0];
  if (best) add(`best:${best.name}`, 'good', `${best.name} is holding up live`, both(best), best);

  // 3. Mixes of types that test well but lose live
  const mixes = new Map<string, string[]>();
  for (const t of tags.live) if (t.types.length) mixes.set(t.types.join(' + '), t.types);
  [...mixes]
    .map(([name, types]) => ({ name, pair: matchCombo(tags, types, true, 'types') }))
    .filter(({ pair: p }) => n(p.live) >= MIN_LIVE && n(p.backtest) >= MIN_SAMPLE && r(p.live) < 0 && r(p.backtest) >= 0.3)
    .sort((a, b) => (r(b.pair.backtest) - r(b.pair.live)) - (r(a.pair.backtest) - r(a.pair.live)))
    .slice(0, 2)
    .forEach(({ name, pair }) => add(`mix:${name}`, 'bad', `${name} with nothing else tests well but is losing live`, both(pair), pair));

  // 4. The confluence losing most live
  const worst = rows.filter(x => n(x.live) >= MIN_LIVE && r(x.live) <= -0.3).sort((a, b) => r(a.live) - r(b.live))[0];
  if (worst) add(`worst:${worst.name}`, 'bad', `${worst.name} has been losing live`, both(worst), worst);

  // 5. Traded live without testing it
  const untested = rows.find(x => n(x.live) >= MIN_LIVE && n(x.backtest) < 3 && x !== worst);
  if (untested) {
    add(`untested:${untested.name}`, 'watch',
      n(untested.backtest) ? `You trade ${untested.name} live but have barely backtested it` : `You trade ${untested.name} live but it isn't tagged on any backtest`,
      both(untested), untested);
  }

  // 6. Tests better than average but hardly traded
  const all = statOf(tags.backtest.map(t => t.trade));
  const winRate = (s: Stat) => s.won / n(s);
  const unused = rows
    .filter(x => n(x.live) <= 2 && n(x.backtest) >= 15 && r(x.backtest) > r(all) && winRate(x.backtest) > winRate(all))
    .sort((a, b) => r(b.backtest) - r(a.backtest))[0];
  if (unused) add(`unused:${unused.name}`, 'watch', `${unused.name} tests well but is rarely on your live trades`, both(unused), unused);

  return out;
}

// --- Which trades to look at -------------------------------------------------

const day = (t: Trade) => (t.date ?? '').slice(0, 10);

/** First live date for a group: the user's own, or the first trade in live sessions with the group's name in theirs. */
export function groupLiveFrom(group: BacktestGroup, liveSessions: { id: string; name: string }[], trades: Trade[]): string | undefined {
  if (group.liveFrom) return group.liveFrom;
  const name = group.name.trim().toLowerCase();
  if (!name) return undefined;
  const ids = new Set(liveSessions.filter(s => s.name.toLowerCase().includes(name)).map(s => s.id));
  return trades.filter(t => t.sessionId && ids.has(t.sessionId)).map(day).filter(Boolean).sort()[0];
}

export function splitTrades(trades: Trade[], liveIds: Set<string>, backtestIds: Set<string>, liveFrom?: string): { live: Trade[]; backtest: Trade[] } {
  return {
    live: trades.filter(t => (!t.sessionId || liveIds.has(t.sessionId)) && (!liveFrom || day(t) >= liveFrom)),
    backtest: trades.filter(t => !!t.sessionId && backtestIds.has(t.sessionId)),
  };
}

export interface Offer { id: string; name: string; sessions: number; trades: number; isFolder: boolean }

/**
 * Backtests with trades logged since the group's live start that aren't in the group yet. A session inside a
 * folder is offered as the whole folder, so sessions added to that folder later count too.
 */
export function backtestsNotInGroup(
  group: BacktestGroup, sessions: { id: string; name: string; folderId?: string }[], folders: { id: string; name: string }[], trades: Trade[], liveFrom: string | undefined,
): Offer[] {
  if (!liveFrom) return [];
  const skip = new Set([...group.ids, ...(group.notInGroup ?? [])]);
  const recent = new Set(trades.filter(t => (t.createdAt ?? '').slice(0, 10) >= liveFrom).map(t => t.sessionId));
  const offers = new Map<string, Offer>();
  for (const s of sessions) {
    const folder = folders.find(f => f.id === s.folderId);
    if (skip.has(s.id) || (folder && skip.has(folder.id)) || !recent.has(s.id)) continue;
    const { id, name } = folder ?? s;
    const offer = offers.get(id) ?? { id, name, sessions: 0, trades: 0, isFolder: !!folder };
    offer.sessions++;
    offer.trades += trades.filter(t => t.sessionId === s.id).length;
    offers.set(id, offer);
  }
  return [...offers.values()].sort((a, b) => b.trades - a.trades);
}
