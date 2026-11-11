import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { RECOVERY_XP, scoreSession, skillBonus, strengthSkills, type SessionResult } from './game/engine';
import { liftValue } from './game/performance';
import { completedEntries, routineToEntries } from './game/routines';
import { questById, questProgress } from './game/sidequests';
import type { ThemeId } from './theme';
import type { ActiveSideQuest, Entry, Exercise, LiftId, Profile, Quest, Routine, RoutineItem, Session, SetLog, SideQuestRecord } from './game/types';

export const SIDE_QUEST_WIN = 150;
export const SIDE_QUEST_TRY = 40;

interface ActiveWorkout {
  startedAt: string;
  entries: Entry[];
  routineName?: string;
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
  sideQuests: ActiveSideQuest[];
  questHistory: SideQuestRecord[];
  titles: string[];
  routines: Routine[];
  /** Rest seconds the lifter chose per exercise, overriding the defaults. */
  restOverrides: Record<string, number>;
  theme: ThemeId;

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
  startSideQuest: (lift: LiftId, questId: string) => void;
  /** Ends a completed quest: records whether the main lift improved and pays out Renown. */
  finishSideQuest: (lift: LiftId) => { success: boolean; title?: string } | null;
  abandonSideQuest: (lift: LiftId) => void;
  saveRoutine: (name: string, items: RoutineItem[]) => void;
  deleteRoutine: (id: string) => void;
  startRoutine: (id: string) => void;
  setRest: (exerciseId: string, seconds: number) => void;
  setTheme: (t: ThemeId) => void;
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
      sideQuests: [],
      questHistory: [],
      titles: [],
      routines: [],
      restOverrides: {},
      theme: 'fantasy',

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
        const entries = completedEntries(active.entries);
        if (entries.length === 0) {
          set({ active: null });
          return null;
        }
        const bonus = skillBonus(strengthSkills(sessions, profile.bodyweight));
        const result = scoreSession(entries, sessions, profile, bonus, customExercises);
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
              statXp: { VIT: RECOVERY_XP },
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

      startSideQuest: (lift, questId) =>
        set((s) =>
          s.sideQuests.some((q) => q.lift === lift)
            ? {}
            : {
                sideQuests: [
                  ...s.sideQuests,
                  { lift, questId, startedAt: new Date().toISOString(), baseline: liftValue(s.sessions, lift) },
                ],
              },
        ),
      finishSideQuest: (lift) => {
        const { sideQuests, sessions, questHistory, questClaims, titles } = get();
        const active = sideQuests.find((q) => q.lift === lift);
        const def = active && questById(active.questId);
        if (!active || !def) return null;
        const p = questProgress(active, sessions);
        if (!p.complete) return null;
        const success = p.improved;
        const title = success ? `Breaker of ${def.title}` : undefined;
        const now = new Date().toISOString();
        set({
          sideQuests: sideQuests.filter((q) => q !== active),
          questHistory: [...questHistory, { lift, questId: def.id, finishedAt: now, success }],
          questClaims: { ...questClaims, [`side:${def.id}:${now}`]: success ? SIDE_QUEST_WIN : SIDE_QUEST_TRY },
          titles: title && !titles.includes(title) ? [...titles, title] : titles,
        });
        return { success, title };
      },
      saveRoutine: (name, items) =>
        set((s) => ({ routines: [...s.routines, { id: uid(), name: name.trim() || 'My routine', items }] })),
      deleteRoutine: (id) => set((s) => ({ routines: s.routines.filter((r) => r.id !== id) })),
      startRoutine: (id) =>
        set((s) => {
          const r = s.routines.find((x) => x.id === id);
          if (!r || s.active) return {};
          return { active: { startedAt: new Date().toISOString(), entries: routineToEntries(r, s.sessions), routineName: r.name } };
        }),
      setTheme: (theme) => set({ theme }),
      setRest: (exerciseId, seconds) => set((s) => ({ restOverrides: { ...s.restOverrides, [exerciseId]: seconds } })),

      abandonSideQuest: (lift) => set((s) => ({ sideQuests: s.sideQuests.filter((q) => q.lift !== lift) })),

      resetAll: () =>
        set({
          profile: null,
          sessions: [],
          customExercises: [],
          questClaims: {},
          active: null,
          seenLevel: 1,
          sideQuests: [],
          questHistory: [],
          titles: [],
          routines: [],
          restOverrides: {},
        }),
    }),
    {
      name: 'fitrpg',
      storage: createJSONStorage(() => AsyncStorage),
      version: 3,
      migrate: (old, version) => {
        const base = { sideQuests: [], questHistory: [], titles: [], routines: [], restOverrides: {}, ...(old as object) };
        // v1 levels were XP-based; level is now performance-based, so re-show the level-up from scratch.
        return (version < 2 ? { ...base, seenLevel: 1 } : base) as unknown as State;
      },
    },
  ),
);

/** Renown: the effort currency. Spent on loot later; never affects level. */
export function totalXp(s: Pick<State, 'sessions' | 'questClaims'>): number {
  return s.sessions.reduce((n, x) => n + x.xp, 0) + Object.values(s.questClaims).reduce((n, x) => n + x, 0);
}
