import { findExercise } from './exercises';
import type { Exercise, Session } from './types';

/**
 * Weekly Boss: the WHO / ACSM baseline for adults.
 * 150 min of cardio and 2 strength days (each with 4+ hard sets).
 */
export const BOSS_CARDIO_MIN = 150;
export const BOSS_STRENGTH_DAYS = 2;
const HARD_SETS_FOR_STRENGTH_DAY = 4;
const WEEKS_PER_SHIELD = 4;
const MAX_SHIELDS = 3;

/** Local Monday 00:00 of the week containing `d`, as a timestamp. */
export function weekStart(d: Date | string | number): number {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  return new Date(x.getFullYear(), x.getMonth(), x.getDate() - day).getTime();
}

const nextWeek = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7).getTime();
};

export interface BossProgress {
  cardioMin: number;
  strengthDays: number;
  defeated: boolean;
  /** 0..1 damage dealt, half from cardio, half from strength. */
  damage: number;
}

export function bossProgress(sessions: Session[], week: number, custom: Exercise[] = []): BossProgress {
  const end = nextWeek(week);
  let cardioMin = 0;
  const strengthDays = new Map<string, number>();
  for (const s of sessions) {
    const t = new Date(s.date).getTime();
    if (t < week || t >= end) continue;
    const day = new Date(t).toDateString();
    for (const en of s.entries) {
      const ex = findExercise(en.exerciseId, custom);
      if (!ex) continue;
      for (const set of en.sets) {
        if (ex.kind === 'cardio') cardioMin += set.minutes ?? 0;
        else if ((ex.kind === 'strength' || ex.kind === 'bodyweight') && !set.warmup && set.rir !== 4 && (set.reps ?? 0) > 0)
          strengthDays.set(day, (strengthDays.get(day) ?? 0) + 1);
      }
    }
  }
  const days = [...strengthDays.values()].filter((n) => n >= HARD_SETS_FOR_STRENGTH_DAY).length;
  const damage = 0.5 * Math.min(1, cardioMin / BOSS_CARDIO_MIN) + 0.5 * Math.min(1, days / BOSS_STRENGTH_DAYS);
  return { cardioMin, strengthDays: days, defeated: damage >= 1, damage };
}

/**
 * Weekly streak: consecutive weeks with the boss defeated. A missed week spends a shield
 * (earned every 4 wins, max 3) instead of breaking the streak. The current week only adds.
 */
export function weeklyStreak(sessions: Session[], now = Date.now(), custom: Exercise[] = []) {
  if (sessions.length === 0) return { streak: 0, shields: 0, thisWeek: bossProgress([], weekStart(now)) };
  const first = weekStart(Math.min(...sessions.map((s) => new Date(s.date).getTime())));
  const current = weekStart(now);
  let streak = 0;
  let shields = 0;
  let wins = 0;
  for (let w = first; w < current; w = nextWeek(w)) {
    if (bossProgress(sessions, w, custom).defeated) {
      streak++;
      wins++;
      if (wins % WEEKS_PER_SHIELD === 0) shields = Math.min(MAX_SHIELDS, shields + 1);
    } else if (shields > 0) shields--;
    else streak = 0;
  }
  const thisWeek = bossProgress(sessions, current, custom);
  return { streak: streak + (thisWeek.defeated ? 1 : 0), shields, thisWeek };
}
