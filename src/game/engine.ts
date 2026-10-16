import { CLASSES, findExercise } from './exercises';
import { effectiveE1rm } from './performance';
import type { Entry, Exercise, HeroClass, Profile, Quest, Session, SetLog, Skill, Stat } from './types';

// ---------- Dates ----------

export function dayKey(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${x.getFullYear()}-${m}-${day}`;
}

// ---------- Strength helpers ----------

/** Epley estimated one-rep max. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

export function bestE1rm(sessions: Session[], exerciseId: string): number {
  let best = 0;
  for (const s of sessions)
    for (const en of s.entries)
      if (en.exerciseId === exerciseId)
        for (const set of en.sets) if (!set.warmup) best = Math.max(best, e1rm(set.weight ?? 0, set.reps ?? 0));
  return best;
}

/** Heaviest working-set weight ever lifted for an exercise. */
export function bestWeight(sessions: Session[], exerciseId: string): number {
  let best = 0;
  for (const s of sessions)
    for (const en of s.entries)
      if (en.exerciseId === exerciseId)
        for (const set of en.sets) if (!set.warmup && (set.reps ?? 0) > 0) best = Math.max(best, set.weight ?? 0);
  return best;
}

// ---------- Renown (effort currency) ----------
// Renown rewards consistent hard work. It buys loot and cosmetics but never raises your level:
// level comes only from real performance (see performance.ts).

const CLASS_BONUS = 1.2;
const PALADIN_BONUS = 1.08;
export const PR_BONUS = 25;

/** Hard sets for one muscle in a session: full value for the first 6, then diminishing returns. */
export function setValueMultiplier(hardSetsSoFar: number): number {
  if (hardSetsSoFar < 6) return 1;
  if (hardSetsSoFar < 10) return 0.5;
  return 0.25;
}

export function baseSetRenown(ex: Exercise, set: SetLog): number {
  switch (ex.kind) {
    case 'strength':
    case 'bodyweight':
      if ((set.reps ?? 0) <= 0) return 0;
      if (set.warmup) return 1;
      return set.rir === 4 ? 3 : 10;
    case 'cardio':
      return Math.round((set.minutes ?? 0) * 0.6);
    case 'mobility':
      return Math.round((set.minutes ?? 0) * 0.4);
  }
}

export function classMultiplier(cls: HeroClass, stat: Stat): number {
  if (cls === 'paladin') return PALADIN_BONUS;
  return CLASSES[cls].stats.includes(stat) ? CLASS_BONUS : 1;
}

export interface SessionResult {
  xp: number;
  statXp: Partial<Record<Stat, number>>;
  prs: string[];
  /** Per entry, per set: Renown and whether it set a personal record. */
  breakdown: { xp: number; crit: boolean }[][];
}

/** Best performance for an exercise in its own terms: estimated 1RM for weights, reps for bodyweight. */
function setPerformance(ex: Exercise, set: SetLog): number {
  if (set.warmup) return 0;
  if (ex.kind === 'strength') return effectiveE1rm(set);
  if (ex.kind === 'bodyweight') return set.rir === 4 ? 0 : set.reps ?? 0;
  return 0;
}

function bestPerformance(history: Session[], ex: Exercise): number {
  let best = 0;
  for (const s of history)
    for (const en of s.entries) if (en.exerciseId === ex.id) for (const set of en.sets) best = Math.max(best, setPerformance(ex, set));
  return best;
}

/**
 * Score a finished workout. Hard sets (0–3 reps in reserve) earn full Renown, with diminishing
 * returns past 6 sets per muscle in a session, so junk volume doesn't pay. A personal record
 * (any rep count, any weight) adds a bonus once per exercise, and never on the first-ever log.
 */
export function scoreSession(
  entries: Entry[],
  history: Session[],
  profile: Profile,
  skillBonus: number,
  custom: Exercise[] = [],
): SessionResult {
  const statXp: Partial<Record<Stat, number>> = {};
  const prs: string[] = [];
  const perMuscle = new Map<string, number>();
  let xp = 0;

  const breakdown = entries.map((en) => {
    const ex = findExercise(en.exerciseId, custom);
    if (!ex) return en.sets.map(() => ({ xp: 0, crit: false }));
    const prior = bestPerformance(history, ex);
    let sessionBest = prior;
    let prDone = false;
    return en.sets.map((set) => {
      let value = baseSetRenown(ex, set);
      const hard = (ex.kind === 'strength' || ex.kind === 'bodyweight') && !set.warmup && set.rir !== 4 && (set.reps ?? 0) > 0;
      if (hard) {
        const n = perMuscle.get(ex.muscle) ?? 0;
        value *= setValueMultiplier(n);
        perMuscle.set(ex.muscle, n + 1);
      }
      value *= classMultiplier(profile.heroClass, ex.stat);
      if (ex.stat === 'STR') value *= 1 + skillBonus;
      const perf = setPerformance(ex, set);
      let crit = false;
      if (prior > 0 && perf > sessionBest && !prDone) {
        crit = true;
        prDone = true;
        value += PR_BONUS;
        prs.push(ex.id);
      }
      sessionBest = Math.max(sessionBest, perf);
      const rounded = Math.round(value);
      xp += rounded;
      statXp[ex.stat] = (statXp[ex.stat] ?? 0) + rounded;
      return { xp: rounded, crit };
    });
  });

  if (xp > 0) statXp.WIL = (statXp.WIL ?? 0) + 10;
  return { xp, statXp, prs, breakdown };
}

export const RECOVERY_XP = 15;


// ---------- Daily quests ----------

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

interface QuestTemplate {
  id: string;
  stat: Stat;
  title: (n: number) => string;
  target: (scale: number) => number;
  measure: (sessions: Session[], custom: Exercise[]) => number;
}

function sumSets(sessions: Session[], custom: Exercise[], pick: (ex: Exercise, s: SetLog) => number): number {
  let n = 0;
  for (const s of sessions)
    for (const en of s.entries) {
      const ex = findExercise(en.exerciseId, custom);
      if (ex) for (const set of en.sets) n += pick(ex, set);
    }
  return n;
}

const QUESTS: QuestTemplate[] = [
  {
    id: 'pushups',
    stat: 'STR',
    title: (n) => `${n} push-ups`,
    target: (k) => Math.round(20 * k / 5) * 5,
    measure: (s, c) => sumSets(s, c, (ex, set) => (ex.id === 'push-up' ? set.reps ?? 0 : 0)),
  },
  {
    id: 'cardio',
    stat: 'END',
    title: (n) => `${n} min of cardio`,
    target: (k) => Math.round(15 * k / 5) * 5,
    measure: (s, c) => sumSets(s, c, (ex, set) => (ex.kind === 'cardio' ? set.minutes ?? 0 : 0)),
  },
  {
    id: 'mobility',
    stat: 'DEX',
    title: (n) => `Stretch or mobilise for ${n} min`,
    target: (k) => Math.max(5, Math.round(5 * k)),
    measure: (s, c) => sumSets(s, c, (ex, set) => (ex.kind === 'mobility' ? set.minutes ?? 0 : 0)),
  },
  {
    id: 'sets',
    stat: 'STR',
    title: (n) => `Complete ${n} working sets`,
    target: (k) => Math.round(8 * k),
    measure: (s, c) => sumSets(s, c, (ex, set) => (ex.kind === 'strength' && !set.warmup ? 1 : 0)),
  },
  {
    id: 'squats',
    stat: 'END',
    title: (n) => `${n} squats (any kind)`,
    target: (k) => Math.round(30 * k / 5) * 5,
    measure: (s, c) => sumSets(s, c, (ex, set) => (/squat/.test(ex.id) ? set.reps ?? 0 : 0)),
  },
  {
    id: 'agility',
    stat: 'AGI',
    title: (n) => `${n} burpees or jump squats`,
    target: (k) => Math.round(15 * k / 5) * 5,
    measure: (s, c) =>
      sumSets(s, c, (ex, set) => (ex.id === 'burpee' || ex.id === 'jump-squat' ? set.reps ?? 0 : 0)),
  },
];

/** Three deterministic quests per day, scaled gently to the hero's level. Rewards are Renown. */
export function dailyQuests(day: string, level: number, todays: Session[], custom: Exercise[] = []): Quest[] {
  const scale = 1 + (level - 1) * 0.02;
  const pool = [...QUESTS];
  const picked: QuestTemplate[] = [];
  let seed = hash(day);
  while (picked.length < 3) {
    const i = seed % pool.length;
    picked.push(pool.splice(i, 1)[0]);
    seed = hash(String(seed));
  }
  return picked.map((q) => {
    const target = Math.max(1, q.target(scale));
    return {
      id: `${day}:${q.id}`,
      title: q.title(target),
      target,
      progress: Math.min(target, q.measure(todays, custom)),
      xp: Math.round(20 + level * 0.5),
      stat: q.stat,
    };
  });
}

// ---------- Skill tree (Strength branch) ----------

export function strengthSkills(sessions: Session[], bodyweight: number, unit: 'kg' | 'lb' = 'kg'): Skill[] {
  const w = (kg: number) => `${fmt(fromKg(kg, unit))} ${unit}`;
  const workouts = sessions.filter((s) => s.kind === 'workout').length;
  const lift = (id: string, mult: number) => {
    const target = bodyweight * mult;
    const best = bestWeight(sessions, id);
    return { progress: target > 0 ? Math.min(1, best / target) : 0, target };
  };
  const rows: Omit<Skill, 'unlocked'>[] = [
    {
      id: 'initiate',
      name: 'Initiate of Iron',
      requirement: 'Log 10 workouts',
      perk: '+5% STR rewards',
      progress: Math.min(1, workouts / 10),
    },
    (() => {
      const l = lift('bench-press', 1);
      return { id: 'bench', name: 'Shield Wall', requirement: `Bench press ${w(l.target)} (1× BW)`, perk: '+5% STR rewards', progress: l.progress };
    })(),
    (() => {
      const l = lift('back-squat', 1.25);
      return { id: 'squat', name: 'Pillar of Stone', requirement: `Back squat ${w(l.target)} (1.25× BW)`, perk: '+5% STR rewards', progress: l.progress };
    })(),
    (() => {
      const l = lift('deadlift', 1.5);
      return { id: 'titan', name: "Titan's Back", requirement: `Deadlift ${w(l.target)} (1.5× BW)`, perk: '+5% STR rewards', progress: l.progress };
    })(),
    (() => {
      const l = lift('deadlift', 2);
      return { id: 'earthshaker', name: 'Earthshaker', requirement: `Deadlift ${w(l.target)} (2× BW)`, perk: '+10% STR rewards', progress: l.progress };
    })(),
  ];
  return rows.map((r) => ({ ...r, unlocked: r.progress >= 1 }));
}

export function skillBonus(skills: Skill[]): number {
  return skills.reduce((sum, s) => sum + (s.unlocked ? (s.id === 'earthshaker' ? 0.1 : 0.05) : 0), 0);
}

function fmt(n: number): string {
  return String(Math.round(n * 2) / 2);
}

// ---------- Units ----------

export const LB_PER_KG = 2.20462;
export const toKg = (v: number, unit: 'kg' | 'lb') => (unit === 'kg' ? v : v / LB_PER_KG);
export const fromKg = (v: number, unit: 'kg' | 'lb') => (unit === 'kg' ? v : v * LB_PER_KG);
