import { describe, it, expect } from 'vitest';
import type { LiveSession } from '../types/live-session';
import { nameWithYear, sessionDates, yearFolders } from './session-years';

const NY = 'America/New_York';
const session = (id: string, over: Partial<LiveSession> = {}): LiveSession =>
  ({ id, name: id, description: '', color: 'blue', createdAt: '2026-06-01T12:00:00Z', updatedAt: '', ...over });
const trades = (sessionId: string, ...dates: string[]) => dates.map(date => ({ sessionId, date }));

describe('session years', () => {
  it('uses the set year, then where most trades are, then when it was created', () => {
    const list = [
      session('set', { year: 2027 }),
      session('traded', { createdAt: '2026-01-05T12:00:00Z' }),
      session('empty'),
      session('newYearsEve', { createdAt: '2027-01-01T02:00:00Z' }), // still Dec 31 in New York
    ];
    const d = sessionDates(list, [
      ...trades('set', '2026-12-30'),
      ...trades('traded', '2025-12-30', '2025-12-31', '2026-01-02'),
    ], NY);
    expect(list.map(s => d.get(s.id)!.year)).toEqual([2027, 2025, 2026, 2026]);
    expect(d.get('traded')!.start).toBe('2025-12-30');
  });

  it('keeps same-named months in separate folders, newest first, with this year always there', () => {
    const list = [
      session('a', { name: 'January' }), session('b', { name: 'January' }), session('c', { name: 'February' }),
    ];
    const d = sessionDates(list, [...trades('a', '2025-01-10'), ...trades('b', '2026-01-10'), ...trades('c', '2026-02-10')], NY);
    expect(yearFolders(list, d, 2027).map(f => [f.year, f.sessions.map(s => s.id)])).toEqual([
      [2027, []], [2026, ['c', 'b']], [2025, ['a']],
    ]);
  });

  it('labels a name with its year once', () => {
    expect(nameWithYear('January', 2027)).toBe('January · 2027');
    expect(nameWithYear('January 2027', 2027)).toBe('January 2027');
  });
});
