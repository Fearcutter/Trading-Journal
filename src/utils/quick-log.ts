import type { PreEntryPicks, QuickLog } from '../types/quick-log';
import type { Settings } from '../types/settings';
import type { Trade, TradeFormData } from '../types/trade';
import { splitCustomFields } from './custom-field-groups';
import { unixToTimezone } from './timezone';

export const MAIN_SECTION = 'confluences';

/** One list to pick from: the main confluences, or a custom field that counts as FOR confluences. */
export interface QuickLogSection {
  id: string;
  name: string;
  options: string[];
  /** Hidden in Category Analytics: offered under "More". */
  more: string[];
  /** The list's own "nothing" option, if it has one. */
  noneOption?: string;
}

/** Picks per section. Missing = not answered yet; empty = "None". */
export type QuickLogPicks = Record<string, string[] | undefined>;

const isNoneOption = (o: string) => /^(nothing|none)$/i.test(o.trim());

export function quickLogSections(s: Pick<Settings, 'confluences' | 'hiddenConfluences' | 'customCategories' | 'categorySectionOrder'>): QuickLogSection[] {
  const hidden = new Set(s.hiddenConfluences ?? []);
  return [
    {
      id: MAIN_SECTION, name: 'Confluences',
      options: s.confluences.filter(c => !hidden.has(c)),
      more: s.confluences.filter(c => hidden.has(c)),
    },
    ...splitCustomFields(s.customCategories, s.categorySectionOrder).for.map(c => ({
      id: c.id, name: c.name, more: [],
      options: c.options.filter(o => !isNoneOption(o)),
      noneOption: c.options.find(isNoneOption),
    })),
  ];
}

/** Tapping an option: "None" clears the rest, anything else clears "None". Emptying a list makes it unanswered again. */
export function togglePick(section: QuickLogSection, current: string[] | undefined, option: string | null): string[] | undefined {
  const none = section.noneOption ? [section.noneOption] : [];
  if (option === null) return isNonePicked(section, current) ? undefined : none;
  const picks = (current ?? []).filter(o => o !== section.noneOption);
  const next = picks.includes(option) ? picks.filter(o => o !== option) : [...picks, option];
  return next.length ? next : undefined;
}

export function isNonePicked(section: QuickLogSection, picks: string[] | undefined): boolean {
  return !!picks && picks.every(o => o === section.noneOption);
}

export function buildQuickLog(
  id: string, at: Date, direction: QuickLog['direction'], decision: QuickLog['decision'],
  sections: QuickLogSection[], picks: QuickLogPicks,
): QuickLog {
  const customFields: Record<string, string[]> = {};
  for (const s of sections) if (s.id !== MAIN_SECTION) customFields[s.id] = picks[s.id] ?? [];
  return { id, at: at.toISOString(), direction, decision, confluences: picks[MAIN_SECTION] ?? [], customFields };
}

/** The trade form, filled in from a quick log. */
export function quickLogToForm(log: QuickLog, timezone: string): Partial<TradeFormData> {
  const { date, time } = unixToTimezone(new Date(log.at).getTime() / 1000, timezone);
  const picks: PreEntryPicks = {
    quickLogId: log.id, at: log.at, decision: log.decision, confluences: log.confluences, customFields: log.customFields,
  };
  return {
    date, time, direction: log.direction,
    confluences: [...log.confluences],
    customFields: Object.fromEntries(Object.entries(log.customFields).map(([k, v]) => [k, [...v]])),
    potential: log.decision === 'skip' || undefined,
    preEntry: picks,
  };
}

/** Tags changed since the quick log was locked. Main list keys are the name; custom field keys are "fieldId:value". */
export function changesSinceLock(trade: Pick<Trade, 'preEntry' | 'confluences' | 'customFields'>): { added: Set<string>; removed: string[] } {
  const pre = trade.preEntry;
  const added = new Set<string>();
  const removed: string[] = [];
  if (!pre) return { added, removed };
  const compare = (before: string[], now: string[], key: (v: string) => string) => {
    now.filter(v => !before.includes(v)).forEach(v => added.add(key(v)));
    removed.push(...before.filter(v => !now.includes(v)));
  };
  compare(pre.confluences, trade.confluences, v => v);
  // Only fields the quick log asked about: the others were never answered before entry
  for (const [id, before] of Object.entries(pre.customFields)) compare(before, trade.customFields?.[id] ?? [], v => `${id}:${v}`);
  return { added, removed };
}
