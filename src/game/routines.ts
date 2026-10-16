import type { Entry, Exercise, Routine, RoutineItem, Session } from './types';

/**
 * Default rest by exercise type. Heavy compound lifts get longer rest, which supports
 * strength and muscle gains better than short rest; isolation work recovers faster.
 */
const HEAVY_COMPOUND = new Set([
  'back-squat', 'front-squat', 'paused-squat', 'deadlift', 'deficit-deadlift', 'paused-deadlift', 'rdl',
  'bench-press', 'paused-bench', 'close-grip-bench', 'overhead-press', 'push-press', 'barbell-row',
  'leg-press', 'hip-thrust', 'weighted-pull-up',
]);
const ISOLATION = new Set(['curl', 'triceps-pushdown', 'lateral-raise', 'back-extension']);

export const REST_STEP = 15;
export const REST_MIN = 15;
export const REST_MAX = 600;

export function defaultRest(ex: Exercise): number | null {
  if (ex.kind === 'cardio' || ex.kind === 'mobility') return null;
  if (HEAVY_COMPOUND.has(ex.id)) return 180;
  if (ISOLATION.has(ex.id)) return 75;
  if (ex.kind === 'bodyweight') return 90;
  return 120;
}

/** Rest for an exercise: the lifter's own setting wins over the default. */
export function restSeconds(ex: Exercise, overrides: Record<string, number>): number | null {
  return overrides[ex.id] ?? defaultRest(ex);
}

export const clampRest = (s: number) => Math.min(REST_MAX, Math.max(REST_MIN, Math.round(s / REST_STEP) * REST_STEP));

/** Working sets from the most recent session with this exercise. */
export function lastSets(sessions: Session[], exerciseId: string) {
  for (let i = sessions.length - 1; i >= 0; i--) {
    const en = sessions[i].entries.find((e) => e.exerciseId === exerciseId);
    if (en) return en.sets.filter((x) => !x.warmup);
  }
  return [];
}

/** Turn a routine into a live workout, prefilled with what you did last time. */
export function routineToEntries(routine: Routine, sessions: Session[]): Entry[] {
  return routine.items.map((item) => {
    const prev = lastSets(sessions, item.exerciseId);
    return {
      exerciseId: item.exerciseId,
      sets: Array.from({ length: item.sets }, (_, k) => {
        const p = prev[Math.min(k, prev.length - 1)];
        return p ? { weight: p.weight, reps: p.reps, minutes: p.minutes, km: p.km, done: false } : { done: false };
      }),
    };
  });
}

export function entriesToItems(entries: Entry[]): RoutineItem[] {
  return entries
    .filter((e) => e.sets.length > 0)
    .map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((x) => !x.warmup).length || e.sets.length }));
}

const hasData = (x: { reps?: number; minutes?: number }) => (x.reps ?? 0) > 0 || (x.minutes ?? 0) > 0;

/**
 * Sets to save when a workout ends. Once any set is ticked off, only ticked sets count, so
 * prefilled routine sets you skipped are dropped. If nothing was ticked, every filled-in set counts.
 */
export function completedEntries(entries: Entry[]): Entry[] {
  const anyDone = entries.some((e) => e.sets.some((x) => x.done));
  return entries
    .map((e) => ({
      ...e,
      sets: e.sets.filter((x) => hasData(x) && (!anyDone || x.done)).map(({ done: _done, ...rest }) => rest),
    }))
    .filter((e) => e.sets.length > 0);
}

/** Starter routines offered to new lifters: two alternating full-body days. */
export const STARTER_ROUTINES: Omit<Routine, 'id'>[] = [
  {
    name: 'Full Body A',
    items: [
      { exerciseId: 'back-squat', sets: 3 },
      { exerciseId: 'bench-press', sets: 3 },
      { exerciseId: 'barbell-row', sets: 3 },
      { exerciseId: 'plank', sets: 2 },
    ],
  },
  {
    name: 'Full Body B',
    items: [
      { exerciseId: 'deadlift', sets: 3 },
      { exerciseId: 'overhead-press', sets: 3 },
      { exerciseId: 'pull-up', sets: 3 },
      { exerciseId: 'lunge', sets: 2 },
    ],
  },
];
