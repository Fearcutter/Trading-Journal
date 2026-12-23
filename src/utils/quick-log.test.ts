import { describe, expect, it } from 'vitest';
import { buildQuickLog, changesSinceLock, isNonePicked, quickLogSections, quickLogToForm, togglePick } from './quick-log';

const settings = {
  confluences: ['1hr Liq', 'POC', 'Midnight Open'],
  hiddenConfluences: ['POC'],
  customCategories: [
    { id: 'tdi', name: 'TDI', options: ['1m Hidden', '5m Hidden', 'NOTHING'], showUnderConfluences: true },
    { id: 'sl', name: 'SL Method', options: ['Hard SL'] },
  ],
  categorySectionOrder: ['confluences', 'tdi', 'sl'],
};
const sections = quickLogSections(settings);
const [main, tdi] = sections;
const at = new Date('2026-12-23T14:41:10Z');

describe('quickLogSections', () => {
  it('asks for the main list and the fields that count as FOR confluences, hidden options under more', () => {
    expect(sections.map(s => s.name)).toEqual(['Confluences', 'TDI']);
    expect(main).toMatchObject({ options: ['1hr Liq', 'Midnight Open'], more: ['POC'] });
    expect(main.noneOption).toBeUndefined();
    expect(tdi).toMatchObject({ options: ['1m Hidden', '5m Hidden'], noneOption: 'NOTHING' });
  });
});

describe('togglePick', () => {
  it('keeps None and real picks apart', () => {
    expect(togglePick(main, ['1hr Liq'], null)).toEqual([]);
    expect(togglePick(tdi, ['1m Hidden'], null)).toEqual(['NOTHING']);
    expect(togglePick(tdi, ['NOTHING'], '5m Hidden')).toEqual(['5m Hidden']);
  });
  it('goes back to unanswered when the last pick or None is tapped off', () => {
    expect(togglePick(main, ['1hr Liq'], '1hr Liq')).toBeUndefined();
    expect(togglePick(main, [], null)).toBeUndefined();
    expect(togglePick(tdi, ['NOTHING'], null)).toBeUndefined();
  });
  it('tells None from unanswered', () => {
    expect(isNonePicked(main, undefined)).toBe(false);
    expect(isNonePicked(main, [])).toBe(true);
    expect(isNonePicked(tdi, ['1m Hidden'])).toBe(false);
  });
});

describe('quickLogToForm', () => {
  it('fills the trade in at the locked time in the trading timezone', () => {
    const log = buildQuickLog('q1', at, 'short', 'take', sections, { confluences: ['1hr Liq'], tdi: ['1m Hidden'] });
    const form = quickLogToForm(log, 'America/New_York');
    expect(form).toMatchObject({
      date: '2026-12-23', time: '09:41', direction: 'short', confluences: ['1hr Liq'], customFields: { tdi: ['1m Hidden'] },
      preEntry: { quickLogId: 'q1', decision: 'take', confluences: ['1hr Liq'] },
    });
    expect(form.potential).toBeUndefined();
  });
  it('makes a skipped trade a potential one', () => {
    const log = buildQuickLog('q2', at, 'long', 'skip', sections, { confluences: [], tdi: ['NOTHING'] });
    expect(quickLogToForm(log, 'America/New_York').potential).toBe(true);
  });
});

describe('changesSinceLock', () => {
  const log = buildQuickLog('q1', at, 'long', 'take', sections, { confluences: ['1hr Liq'], tdi: ['1m Hidden'] });
  const preEntry = quickLogToForm(log, 'America/New_York').preEntry;
  it('flags tags added or removed after the lock, but not fields the quick log never asked for', () => {
    const { added, removed } = changesSinceLock({
      preEntry, confluences: ['1hr Liq', 'Midnight Open'], customFields: { tdi: ['5m Hidden'], sl: ['Hard SL'] },
    });
    expect([...added]).toEqual(['Midnight Open', 'tdi:5m Hidden']);
    expect(removed).toEqual(['1m Hidden']);
  });
  it('flags nothing on a trade without a quick log', () => {
    expect(changesSinceLock({ confluences: ['1hr Liq'], customFields: {} }).added.size).toBe(0);
  });
});
