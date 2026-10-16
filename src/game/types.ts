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

/** One logged set. Weight is always stored in kg. */
export interface SetLog {
  weight?: number;
  reps?: number;
  minutes?: number;
  km?: number;
  warmup?: boolean;
}

export interface Entry {
  exerciseId: string;
  sets: SetLog[];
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
