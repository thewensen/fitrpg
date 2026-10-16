export type Stat = 'STR' | 'END' | 'AGI' | 'DEX' | 'VIT' | 'WIL';
export type HeroClass = 'warrior' | 'ranger' | 'monk' | 'paladin';
export type ExerciseKind = 'strength' | 'bodyweight' | 'cardio' | 'mobility';
export type Unit = 'kg' | 'lb';
export type Goal = 'strength' | 'endurance' | 'mobility' | 'general';
export type Experience = 'beginner' | 'intermediate' | 'advanced';

export interface Exercise {
  id: string;
  name: string;
  kind: ExerciseKind;
  stat: Stat;
  muscle: string;
  custom?: boolean;
}

/** Reps in reserve, bucketed: 0 = 0–1 left, 2 = 2–3 left, 4 = 4 or more left. */
export type Rir = 0 | 2 | 4;

/** One logged set. Weight is always stored in kg. */
export interface SetLog {
  weight?: number;
  reps?: number;
  minutes?: number;
  km?: number;
  warmup?: boolean;
  rir?: Rir;
  /** Ticked off during a live workout. Not stored on saved sessions. */
  done?: boolean;
}

export interface Entry {
  exerciseId: string;
  sets: SetLog[];
}

export interface RoutineItem {
  exerciseId: string;
  sets: number;
}

export interface Routine {
  id: string;
  name: string;
  items: RoutineItem[];
}

export interface Session {
  id: string;
  /** ISO timestamp of when the session finished. */
  date: string;
  kind: 'workout' | 'recovery';
  entries: Entry[];
  /** XP awarded, already including bonuses. */
  xp: number;
  statXp: Partial<Record<Stat, number>>;
  prs: string[];
}

export interface Profile {
  name: string;
  heroClass: HeroClass;
  bodyweight: number;
  unit: Unit;
  goal: Goal;
  experience: Experience;
}

export type LiftId = 'back-squat' | 'bench-press' | 'deadlift' | 'overhead-press' | 'pull-up' | 'push-up' | 'run';

export interface ActiveSideQuest {
  lift: LiftId;
  questId: string;
  startedAt: string;
  /** Best estimated performance on the main lift when the quest began. */
  baseline: number;
}

export interface SideQuestRecord {
  lift: LiftId;
  questId: string;
  finishedAt: string;
  success: boolean;
}

export interface Quest {
  id: string;
  title: string;
  target: number;
  progress: number;
  xp: number;
  stat: Stat;
}

export interface Skill {
  id: string;
  name: string;
  requirement: string;
  perk: string;
  unlocked: boolean;
  /** 0..1 progress towards unlocking. */
  progress: number;
}
