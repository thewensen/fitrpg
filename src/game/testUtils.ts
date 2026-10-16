import type { Session } from './types';

export const session = (date: string, entries: Session['entries'], extra: Partial<Session> = {}): Session => ({
  id: date + Math.random(),
  date: new Date(date + 'T12:00:00').toISOString(),
  kind: 'workout',
  entries,
  xp: 0,
  statXp: {},
  prs: [],
  ...extra,
});
