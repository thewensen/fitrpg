import { CLASSES, findExercise } from './exercises';
import type { Entry, Exercise, HeroClass, Profile, Quest, Session, SetLog, Skill, Stat } from './types';

// ---------- Dates ----------

export function dayKey(d: Date | string): string {
  const x = typeof d === 'string' ? new Date(d) : d;
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${x.getFullYear()}-${m}-${day}`;
}

function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

// ---------- Levels ----------

/** Total XP needed to reach `level` (level 1 = 0 XP). Early levels are quick, later ones slow down. */
export function xpForLevel(level: number): number {
  return Math.round(100 * Math.pow(level - 1, 1.6));
}

export function levelInfo(totalXp: number) {
  let level = 1;
  while (xpForLevel(level + 1) <= totalXp) level++;
  const floor = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, intoLevel: totalXp - floor, levelSpan: next - floor, toNext: next - totalXp };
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

// ---------- XP ----------

export const PR_MULTIPLIER = 2;
const CLASS_BONUS = 1.2;
const PALADIN_BONUS = 1.08;

export function baseSetXp(ex: Exercise, set: SetLog): number {
  const warm = set.warmup ? 0.25 : 1;
  switch (ex.kind) {
    case 'strength':
      return Math.round((5 + (set.reps ?? 0) * (2 + (set.weight ?? 0) / 25)) * warm);
    case 'bodyweight':
      return Math.round((5 + (set.reps ?? 0) * 2) * warm);
    case 'cardio':
      return Math.round(((set.minutes ?? 0) * 6 + (set.km ?? 0) * 10) * warm);
    case 'mobility':
      return Math.round((set.minutes ?? 0) * 5 * warm);
  }
}

export function classMultiplier(cls: HeroClass, stat: Stat): number {
  if (cls === 'paladin') return PALADIN_BONUS;
  return CLASSES[cls].stats.includes(stat) ? CLASS_BONUS : 1;
}

export function streakMultiplier(streak: number): number {
  return 1 + Math.min(streak, 10) * 0.02;
}

export interface SessionResult {
  xp: number;
  statXp: Partial<Record<Stat, number>>;
  prs: string[];
  /** Per entry, per set: XP and whether it was a PR crit. */
  breakdown: { xp: number; crit: boolean }[][];
}

/**
 * Score a finished workout against prior history.
 * A PR only counts when the exercise has been logged before (no free crits on day one)
 * and only once per exercise per session, so it can't be farmed by splitting sets.
 */
export function scoreSession(
  entries: Entry[],
  history: Session[],
  profile: Profile,
  streak: number,
  skillBonus: number,
  custom: Exercise[] = [],
): SessionResult {
  const statXp: Partial<Record<Stat, number>> = {};
  const prs: string[] = [];
  let xp = 0;
  const streakMul = streakMultiplier(streak);

  const breakdown = entries.map((en) => {
    const ex = findExercise(en.exerciseId, custom);
    if (!ex) return en.sets.map(() => ({ xp: 0, crit: false }));
    const prior = ex.kind === 'strength' ? bestE1rm(history, ex.id) : 0;
    let critUsed = false;
    let sessionBest = prior;
    return en.sets.map((set) => {
      let setXp = baseSetXp(ex, set) * classMultiplier(profile.heroClass, ex.stat) * streakMul;
      if (ex.stat === 'STR') setXp *= 1 + skillBonus;
      let crit = false;
      const est = set.warmup ? 0 : e1rm(set.weight ?? 0, set.reps ?? 0);
      if (ex.kind === 'strength' && prior > 0 && est > sessionBest && !critUsed) {
        crit = true;
        critUsed = true;
        setXp *= PR_MULTIPLIER;
        prs.push(ex.id);
      }
      sessionBest = Math.max(sessionBest, est);
      const rounded = Math.round(setXp);
      xp += rounded;
      statXp[ex.stat] = (statXp[ex.stat] ?? 0) + rounded;
      return { xp: rounded, crit };
    });
  });

  // Showing up builds Willpower.
  if (xp > 0) statXp.WIL = (statXp.WIL ?? 0) + 20 + Math.min(streak, 30) * 2;
  return { xp, statXp, prs, breakdown };
}

export const RECOVERY_XP = 30;

// ---------- Stats ----------

export function statValues(sessions: Session[]): Record<Stat, number> {
  const totals: Record<Stat, number> = { STR: 0, END: 0, AGI: 0, DEX: 0, VIT: 0, WIL: 0 };
  for (const s of sessions) for (const k of Object.keys(s.statXp) as Stat[]) totals[k] += s.statXp[k] ?? 0;
  const out = { ...totals };
  for (const k of Object.keys(out) as Stat[]) out[k] = 5 + Math.floor(Math.sqrt(totals[k] / 10));
  return out;
}

// ---------- Streaks ----------

/** Consecutive active days ending today (or yesterday, so the streak survives until tonight). */
export function currentStreak(sessions: Session[], today = dayKey(new Date())): number {
  const days = new Set(sessions.map((s) => dayKey(s.date)));
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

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

/** Three deterministic quests per day, scaled to the hero's level. */
export function dailyQuests(day: string, level: number, todays: Session[], custom: Exercise[] = []): Quest[] {
  const scale = 1 + (level - 1) * 0.08;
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
      xp: Math.round(25 + 5 * level),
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
      perk: '+5% STR XP',
      progress: Math.min(1, workouts / 10),
    },
    (() => {
      const l = lift('bench-press', 1);
      return { id: 'bench', name: 'Shield Wall', requirement: `Bench press ${w(l.target)} (1× BW)`, perk: '+5% STR XP', progress: l.progress };
    })(),
    (() => {
      const l = lift('back-squat', 1.25);
      return { id: 'squat', name: 'Pillar of Stone', requirement: `Back squat ${w(l.target)} (1.25× BW)`, perk: '+5% STR XP', progress: l.progress };
    })(),
    (() => {
      const l = lift('deadlift', 1.5);
      return { id: 'titan', name: "Titan's Back", requirement: `Deadlift ${w(l.target)} (1.5× BW)`, perk: '+5% STR XP', progress: l.progress };
    })(),
    (() => {
      const l = lift('deadlift', 2);
      return { id: 'earthshaker', name: 'Earthshaker', requirement: `Deadlift ${w(l.target)} (2× BW)`, perk: '+10% STR XP', progress: l.progress };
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
