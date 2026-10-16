import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  RECOVERY_XP,
  currentStreak,
  dayKey,
  scoreSession,
  skillBonus,
  strengthSkills,
  type SessionResult,
} from './game/engine';
import type { Entry, Exercise, Profile, Quest, Session, SetLog } from './game/types';

interface ActiveWorkout {
  startedAt: string;
  entries: Entry[];
}

interface State {
  profile: Profile | null;
  sessions: Session[];
  customExercises: Exercise[];
  /** Claimed quest id -> XP awarded. */
  questClaims: Record<string, number>;
  active: ActiveWorkout | null;
  /** Highest level the player has already seen the level-up screen for. */
  seenLevel: number;

  setProfile: (p: Profile) => void;
  startWorkout: () => void;
  addExercise: (exerciseId: string) => void;
  addSet: (entryIndex: number, set: SetLog) => void;
  updateSet: (entryIndex: number, setIndex: number, set: SetLog) => void;
  removeSet: (entryIndex: number, setIndex: number) => void;
  removeEntry: (entryIndex: number) => void;
  cancelWorkout: () => void;
  finishWorkout: () => SessionResult | null;
  logRecovery: () => void;
  claimQuest: (q: Quest) => void;
  deleteSession: (id: string) => void;
  addCustomExercise: (e: Omit<Exercise, 'id' | 'custom'>) => string;
  setSeenLevel: (n: number) => void;
  resetAll: () => void;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const editEntries = (s: State, fn: (entries: Entry[]) => Entry[]) =>
  s.active ? { active: { ...s.active, entries: fn(s.active.entries) } } : {};

export const useGame = create<State>()(
  persist(
    (set, get) => ({
      profile: null,
      sessions: [],
      customExercises: [],
      questClaims: {},
      active: null,
      seenLevel: 1,

      setProfile: (profile) => set({ profile }),
      startWorkout: () => set((s) => (s.active ? {} : { active: { startedAt: new Date().toISOString(), entries: [] } })),
      addExercise: (exerciseId) =>
        set((s) => editEntries(s, (en) => [...en, { exerciseId, sets: [] }])),
      addSet: (i, newSet) =>
        set((s) => editEntries(s, (en) => en.map((e, k) => (k === i ? { ...e, sets: [...e.sets, newSet] } : e)))),
      updateSet: (i, j, upd) =>
        set((s) =>
          editEntries(s, (en) =>
            en.map((e, k) => (k === i ? { ...e, sets: e.sets.map((x, m) => (m === j ? upd : x)) } : e)),
          ),
        ),
      removeSet: (i, j) =>
        set((s) =>
          editEntries(s, (en) => en.map((e, k) => (k === i ? { ...e, sets: e.sets.filter((_, m) => m !== j) } : e))),
        ),
      removeEntry: (i) => set((s) => editEntries(s, (en) => en.filter((_, k) => k !== i))),
      cancelWorkout: () => set({ active: null }),

      finishWorkout: () => {
        const { active, profile, sessions, customExercises } = get();
        if (!active || !profile) return null;
        const entries = active.entries
          .map((e) => ({ ...e, sets: e.sets.filter((x) => (x.reps ?? 0) > 0 || (x.minutes ?? 0) > 0) }))
          .filter((e) => e.sets.length > 0);
        if (entries.length === 0) {
          set({ active: null });
          return null;
        }
        const today = dayKey(new Date());
        const trainedToday = sessions.some((s) => dayKey(s.date) === today);
        // A first session today extends the streak by one.
        const streak = currentStreak(sessions) + (trainedToday ? 0 : 1);
        const bonus = skillBonus(strengthSkills(sessions, profile.bodyweight));
        const result = scoreSession(entries, sessions, profile, streak, bonus, customExercises);
        const session: Session = {
          id: uid(),
          date: new Date().toISOString(),
          kind: 'workout',
          entries,
          xp: result.xp,
          statXp: result.statXp,
          prs: result.prs,
        };
        set({ sessions: [...sessions, session], active: null });
        return result;
      },

      logRecovery: () =>
        set((s) => ({
          sessions: [
            ...s.sessions,
            {
              id: uid(),
              date: new Date().toISOString(),
              kind: 'recovery',
              entries: [],
              xp: RECOVERY_XP,
              statXp: { VIT: RECOVERY_XP, WIL: 10 },
              prs: [],
            },
          ],
        })),

      claimQuest: (q) =>
        set((s) =>
          q.progress >= q.target && !(q.id in s.questClaims)
            ? { questClaims: { ...s.questClaims, [q.id]: q.xp } }
            : {},
        ),
      deleteSession: (id) => set((s) => ({ sessions: s.sessions.filter((x) => x.id !== id) })),
      addCustomExercise: (e) => {
        const id = 'custom-' + uid();
        set((s) => ({ customExercises: [...s.customExercises, { ...e, id, custom: true }] }));
        return id;
      },
      setSeenLevel: (seenLevel) => set({ seenLevel }),
      resetAll: () =>
        set({ profile: null, sessions: [], customExercises: [], questClaims: {}, active: null, seenLevel: 1 }),
    }),
    { name: 'fitrpg', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

export function totalXp(s: Pick<State, 'sessions' | 'questClaims'>): number {
  return s.sessions.reduce((n, x) => n + x.xp, 0) + Object.values(s.questClaims).reduce((n, x) => n + x, 0);
}
