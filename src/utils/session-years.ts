import type { LiveSession } from '../types/live-session';
import type { Trade } from '../types/trade';
import { unixToTimezone } from './timezone';

export interface YearFolder {
  year: number;
  /** Newest first. */
  sessions: LiveSession[];
}

type DatedTrade = Pick<Trade, 'sessionId' | 'date'>;

/**
 * Which year each live session belongs to, and when it started. The year is the one set on the session,
 * else the year most of its trades are in, else the year it was created.
 */
export function sessionDates(sessions: LiveSession[], trades: DatedTrade[], timezone: string): Map<string, { year: number; start: string }> {
  const seen = new Map<string, { start: string; years: Map<number, number> }>();
  for (const t of trades) {
    const year = Number(t.date?.slice(0, 4));
    if (!t.sessionId || !year) continue;
    const s = seen.get(t.sessionId) ?? { start: t.date, years: new Map<number, number>() };
    if (t.date < s.start) s.start = t.date;
    s.years.set(year, (s.years.get(year) ?? 0) + 1);
    seen.set(t.sessionId, s);
  }
  return new Map(sessions.map(s => {
    const found = seen.get(s.id);
    const createdAt = Date.parse(s.createdAt);
    const created = Number.isNaN(createdAt) ? '' : unixToTimezone(createdAt / 1000, timezone).date;
    const mostTraded = found && [...found.years].sort(([ya, a], [yb, b]) => b - a || yb - ya)[0][0];
    return [s.id, { year: s.year ?? mostTraded ?? Number(created.slice(0, 4)), start: found?.start ?? created }];
  }));
}

/** Year folders, newest first. `currentYear` always gets one, even while it's empty. */
export function yearFolders(sessions: LiveSession[], dates: ReadonlyMap<string, { year: number; start: string }>, currentYear: number): YearFolder[] {
  const byYear = new Map<number, LiveSession[]>([[currentYear, []]]);
  for (const s of sessions) {
    const year = dates.get(s.id)?.year ?? currentYear;
    byYear.set(year, [...(byYear.get(year) ?? []), s]);
  }
  const start = (s: LiveSession) => dates.get(s.id)?.start ?? '';
  return [...byYear]
    .sort(([a], [b]) => b - a)
    .map(([year, list]) => ({
      year,
      sessions: list.sort((a, b) => start(b).localeCompare(start(a)) || b.createdAt.localeCompare(a.createdAt)),
    }));
}

/** "January · 2027", or just the name when it already says the year. */
export function nameWithYear(name: string, year: number | undefined): string {
  return !year || name.includes(String(year)) ? name : `${name} · ${year}`;
}
