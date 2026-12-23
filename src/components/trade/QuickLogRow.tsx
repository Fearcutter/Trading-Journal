import type { ReactNode } from 'react';
import type { QuickLog } from '../../types/quick-log';
import { useSettings } from '../../context/SettingsContext';
import { unixToTimezone } from '../../utils/timezone';
import { formatDate, formatTime } from '../../utils/formatters';

/** One quick log: when, which way, Take or Skip, and what was picked. */
export default function QuickLogRow({ log, children }: { log: QuickLog; children?: ReactNode }) {
  const { tradingTimezone } = useSettings();
  const { date, time } = unixToTimezone(new Date(log.at).getTime() / 1000, tradingTimezone);
  const picks = [...log.confluences, ...Object.values(log.customFields).flat()];

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="flex-1 min-w-0">
        <p className="text-sm text-slate-200">
          {formatDate(date)} {formatTime(time)}
          <span className={log.direction === 'long' ? 'text-emerald-400' : 'text-rose-400'}> · {log.direction === 'long' ? 'Long' : 'Short'}</span>
          <span className={log.decision === 'take' ? 'text-blue-300' : 'text-sky-300'}> · {log.decision === 'take' ? 'Taken' : 'Skipped'}</span>
        </p>
        <p className="text-xs text-slate-400 break-words">{picks.length ? picks.join(' · ') : 'No confluences'}</p>
      </div>
      {children}
    </div>
  );
}
