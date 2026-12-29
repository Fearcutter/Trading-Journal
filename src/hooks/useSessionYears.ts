import { useCallback, useMemo } from 'react';
import { useLiveSession } from '../context/LiveSessionContext';
import { useSettings } from '../context/SettingsContext';
import { useTrades } from '../context/TradeContext';
import type { LiveSession } from '../types/live-session';
import { nameWithYear, sessionDates, yearFolders } from '../utils/session-years';
import { nowInTimezone } from '../utils/timezone';

/** Live sessions grouped into years. */
export function useSessionYears() {
  const { sessions } = useLiveSession();
  const { allTrades } = useTrades();
  const { tradingTimezone } = useSettings();
  const currentYear = Number(nowInTimezone(tradingTimezone).date.slice(0, 4));

  const dates = useMemo(() => sessionDates(sessions, allTrades, tradingTimezone), [sessions, allTrades, tradingTimezone]);
  const folders = useMemo(() => yearFolders(sessions, dates, currentYear), [sessions, dates, currentYear]);
  /** Every session, newest first. */
  const sorted = useMemo(() => folders.flatMap(f => f.sessions), [folders]);
  const yearOf = useCallback((id: string) => dates.get(id)?.year ?? currentYear, [dates, currentYear]);
  /** The session's name with its year, for lists that mix years. */
  const labelOf = useCallback((s: LiveSession) => nameWithYear(s.name, yearOf(s.id)), [yearOf]);
  /** Years a session can be put in: last year to next year, and any that already have sessions. */
  const yearChoices = useMemo(
    () => [...new Set([currentYear + 1, currentYear, currentYear - 1, ...folders.map(f => f.year)])].sort((a, b) => b - a),
    [folders, currentYear],
  );

  return { currentYear, folders, sorted, yearOf, labelOf, yearChoices };
}
