import type { HeroClass, LiftId, Session, SetLog } from './types';

/**
 * Performance model: your level comes from what you can actually do,
 * scored against strength and fitness standards, never from time spent.
 */

export const TIER_NAMES = ['Untrained', 'Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'];

interface LiftDef {
  id: LiftId;
  name: string;
  category: 'strength' | 'bodyweight' | 'endurance';
  unit: string;
  /** Thresholds for Beginner..Elite. Strength: × effective bodyweight; bodyweight: reps; run: km/h. */
  tiers: [number, number, number, number, number];
}

// Approximate, sex-neutral standards. A later version should adjust by sex and age.
export const LIFTS: LiftDef[] = [
  { id: 'back-squat', name: 'Squat', category: 'strength', unit: 'kg', tiers: [0.75, 1, 1.5, 2, 2.5] },
  { id: 'bench-press', name: 'Bench', category: 'strength', unit: 'kg', tiers: [0.5, 0.75, 1, 1.5, 2] },
  { id: 'deadlift', name: 'Deadlift', category: 'strength', unit: 'kg', tiers: [1, 1.25, 1.75, 2.25, 2.75] },
  { id: 'overhead-press', name: 'Overhead Press', category: 'strength', unit: 'kg', tiers: [0.35, 0.5, 0.7, 0.9, 1.15] },
  { id: 'pull-up', name: 'Pull-ups', category: 'bodyweight', unit: 'reps', tiers: [1, 5, 10, 15, 20] },
  { id: 'push-up', name: 'Push-ups', category: 'bodyweight', unit: 'reps', tiers: [10, 20, 35, 50, 70] },
  { id: 'run', name: 'Run pace', category: 'endurance', unit: 'km/h', tiers: [8, 10, 12, 14, 16] },
];

export const liftDef = (id: LiftId) => LIFTS.find((l) => l.id === id)!;

const CLASS_WEIGHTS: Record<HeroClass, { strength: number; bodyweight: number; endurance: number }> = {
  warrior: { strength: 0.7, bodyweight: 0.2, endurance: 0.1 },
  ranger: { strength: 0.15, bodyweight: 0.15, endurance: 0.7 },
  monk: { strength: 0.2, bodyweight: 0.6, endurance: 0.2 },
  paladin: { strength: 0.4, bodyweight: 0.3, endurance: 0.3 },
};

/** Extra reps the lifter could have done, from the effort rating. 4+ is too vague to estimate from. */
function rirReps(set: SetLog): number | null {
  if (set.rir === 4) return null;
  if (set.rir === 0) return 0.5;
  if (set.rir === 2) return 2.5;
  return 0;
}

/** Epley estimated one-rep max, counting reps left in the tank. */
export function effectiveE1rm(set: SetLog): number {
  const extra = rirReps(set);
  if (set.warmup || extra === null) return 0;
  const reps = (set.reps ?? 0) + extra;
  const w = set.weight ?? 0;
  if (w <= 0 || reps <= 0) return 0;
  return reps <= 1 ? w : w * (1 + reps / 30);
}

/** Best performance on one lift, in its own unit. `since` limits it to recent sessions. */
export function liftValue(sessions: Session[], lift: LiftId, since?: number): number {
  const def = liftDef(lift);
  let best = 0;
  for (const s of sessions) {
    if (since !== undefined && new Date(s.date).getTime() < since) continue;
    for (const en of s.entries) {
      if (en.exerciseId !== lift) continue;
      for (const set of en.sets) {
        if (set.warmup) continue;
        if (def.category === 'strength') best = Math.max(best, effectiveE1rm(set));
        else if (def.category === 'bodyweight') best = Math.max(best, (set.reps ?? 0) + (rirReps(set) ?? 0));
        else if ((set.km ?? 0) >= 1 && (set.minutes ?? 0) > 0) best = Math.max(best, set.km! / (set.minutes! / 60));
      }
    }
  }
  return best;
}

/** Bodyweight used for strength ratios: half your own, half a 75 kg reference, so bulking isn't punished. */
export const effectiveBodyweight = (bw: number) => 0.5 * bw + 0.5 * 75;

/** Map a performance value to 0–100+ points: Beginner = 20, Novice = 40 … Elite = 100. */
export function liftScore(lift: LiftId, value: number, bodyweight: number): number {
  const def = liftDef(lift);
  const x = def.category === 'strength' ? value / effectiveBodyweight(bodyweight) : value;
  if (x <= 0) return 0;
  const pts = [0, ...def.tiers];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i]) return 20 * (i - 1) + (20 * (x - pts[i - 1])) / (pts[i] - pts[i - 1]);
  }
  const last = def.tiers[4] - def.tiers[3];
  return Math.min(120, 100 + (20 * (x - def.tiers[4])) / last);
}

export const tierName = (score: number) => TIER_NAMES[Math.min(5, Math.floor(score / 20))];

export interface LiftReport {
  id: LiftId;
  name: string;
  value: number;
  score: number;
  tier: string;
  /** Value needed to reach the next tier, in the lift's own unit (kg for strength). */
  nextTarget: number | null;
}

export interface Power {
  power: number;
  lifts: LiftReport[];
  categories: { strength: number; bodyweight: number; endurance: number };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function computePower(sessions: Session[], bodyweight: number, heroClass: HeroClass, since?: number): Power {
  const lifts: LiftReport[] = LIFTS.map((def) => {
    const value = liftValue(sessions, def.id, since);
    const score = liftScore(def.id, value, bodyweight);
    const tierIdx = Math.min(5, Math.floor(score / 20));
    const nextRaw = tierIdx < 5 ? def.tiers[tierIdx] : null;
    const nextTarget = nextRaw === null ? null : def.category === 'strength' ? nextRaw * effectiveBodyweight(bodyweight) : nextRaw;
    return { id: def.id, name: def.name, value, score, tier: tierName(score), nextTarget };
  });
  const score = (id: LiftId) => lifts.find((l) => l.id === id)!.score;
  const strengthScores = (['back-squat', 'bench-press', 'deadlift', 'overhead-press'] as LiftId[])
    .map(score)
    .sort((a, b) => b - a);
  const categories = {
    strength: mean(strengthScores.slice(0, 3)),
    bodyweight: mean([score('pull-up'), score('push-up')]),
    endurance: score('run'),
  };
  const w = CLASS_WEIGHTS[heroClass];
  const power = categories.strength * w.strength + categories.bodyweight * w.bodyweight + categories.endurance * w.endurance;
  return { power, lifts, categories };
}

/** Level is your peak power: 1 point of power = 1 level, so every small PR moves the bar. */
export function powerLevel(power: number) {
  return { level: 1 + Math.floor(power), progress: power - Math.floor(power) };
}

export const FORM_WINDOW_DAYS = 42;

/** Current form as a share of peak, from the last six weeks. 1 = at your best. */
export function formRatio(sessions: Session[], bodyweight: number, heroClass: HeroClass, now = Date.now()): number {
  const peak = computePower(sessions, bodyweight, heroClass).power;
  if (peak <= 0) return 0;
  const recent = computePower(sessions, bodyweight, heroClass, now - FORM_WINDOW_DAYS * 864e5).power;
  return Math.min(1, recent / peak);
}
