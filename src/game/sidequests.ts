import { findExercise } from './exercises';
import { liftDef, liftValue } from './performance';
import { weekStart } from './weekly';
import type { ActiveSideQuest, Exercise, LiftId, Session, SideQuestRecord } from './types';

/**
 * Side quests break plateaus by changing one variable: a weak-point variation, more volume,
 * a lighter week, or a new rep range. They add to the main lift, never replace it.
 */

export interface SideQuestDef {
  id: string;
  lift: LiftId;
  kind: 'weakpoint' | 'volume' | 'recovery' | 'reprange';
  title: string;
  why: string;
  /** What counts as quest work: hard sets of these exercises. */
  exercises: string[];
  howTo: string;
  weeks: number;
  sticking?: string;
}

export const STICKING_POINTS: Partial<Record<LiftId, string[]>> = {
  'bench-press': ['Off the chest', 'Lockout'],
  'back-squat': ['Out of the hole', 'Torso folds forward'],
  deadlift: ['Off the floor', 'Lockout / grip'],
};

const wp = (lift: LiftId, id: string, sticking: string | undefined, title: string, exercises: string[], why: string): SideQuestDef => ({
  id,
  lift,
  kind: 'weakpoint',
  title,
  why,
  exercises,
  howTo: '2–3 hard sets of 4–8 reps, 1–2 times a week, after your main lift.',
  weeks: 4,
  sticking,
});

const WEAKPOINT: SideQuestDef[] = [
  wp('bench-press', 'bench-pause', 'Off the chest', 'Trial of Stillness', ['paused-bench', 'db-bench'], 'Pausing on the chest builds strength at the bottom, where you stall.'),
  wp('bench-press', 'bench-lockout', 'Lockout', 'The Iron Arms', ['close-grip-bench', 'dip', 'triceps-pushdown'], 'Lockout is mostly triceps. Close-grip and dips load them hard.'),
  wp('back-squat', 'squat-pause', 'Out of the hole', 'Depths of Patience', ['paused-squat', 'front-squat'], 'Pauses remove the bounce and build drive out of the bottom.'),
  wp('back-squat', 'squat-upright', 'Torso folds forward', 'Pillar Rite', ['front-squat', 'back-extension'], 'Front squats and back extensions build the upper back and spinal erectors that keep you upright.'),
  wp('deadlift', 'dl-floor', 'Off the floor', 'Descent Into the Pit', ['deficit-deadlift', 'paused-deadlift'], 'A longer range of motion and pauses build speed off the floor.'),
  wp('deadlift', 'dl-lockout', 'Lockout / grip', "Titan's Grip", ['rdl', 'hip-thrust', 'farmer-hold'], 'Hips finish the lift and grip holds it. These train both.'),
  wp('overhead-press', 'ohp-power', undefined, 'Skyward Drive', ['push-press', 'incline-db-press', 'lateral-raise'], 'Push press overloads the top, and shoulder work builds the base.'),
  wp('pull-up', 'pullup-strength', undefined, 'The Long Climb', ['weighted-pull-up', 'negative-pull-up', 'barbell-row'], 'Weighted reps, slow negatives and rows build pulling strength.'),
  wp('push-up', 'pushup-strength', undefined, 'Ground and Pound', ['deficit-push-up', 'bench-press', 'dip'], 'Harder variations and pressing build strength for higher reps.'),
  {
    id: 'run-tempo',
    lift: 'run',
    kind: 'weakpoint',
    title: 'Windrunner Trials',
    why: 'Mostly easy running plus one faster session a week improves pace.',
    exercises: ['tempo-run', 'intervals-run'],
    howTo: 'One tempo run or interval session a week. Keep your other runs easy.',
    weeks: 4,
  },
];

const volumeQuest = (lift: LiftId): SideQuestDef => ({
  id: `${lift}-volume`,
  lift,
  kind: 'volume',
  title: 'Forge of Volume',
  why: 'Your weekly hard sets for this muscle are low. More sets is the most reliable driver of progress.',
  exercises: [lift],
  howTo: 'Add 2–4 hard sets a week of the main lift, spread over 2 days.',
  weeks: 4,
});

const recoveryQuest = (lift: LiftId): SideQuestDef => ({
  id: `${lift}-recovery`,
  lift,
  kind: 'recovery',
  title: 'Rest at the Inn',
  why: 'Your recent sets were all at or near failure. Fatigue may be hiding your strength.',
  exercises: [lift],
  howTo: 'For one week, keep 2–3 reps in reserve on every set of this lift.',
  weeks: 1,
});

const repRangeQuest = (lift: LiftId): SideQuestDef => ({
  id: `${lift}-reprange`,
  lift,
  kind: 'reprange',
  title: 'Change of Stance',
  why: 'A new rep range is a fresh stimulus after weeks at the same one.',
  exercises: [lift],
  howTo: 'If you mostly do 3–6 reps, switch to 8–12 for 4 weeks, or the other way round.',
  weeks: 4,
});

export function questById(id: string): SideQuestDef | undefined {
  const lift = id.replace(/-(volume|recovery|reprange)$/, '') as LiftId;
  if (id.endsWith('-volume')) return volumeQuest(lift);
  if (id.endsWith('-recovery')) return recoveryQuest(lift);
  if (id.endsWith('-reprange')) return repRangeQuest(lift);
  return WEAKPOINT.find((q) => q.id === id);
}

const sorted = (sessions: Session[]) => [...sessions].sort((a, b) => a.date.localeCompare(b.date));

/** Plateau: 3+ sessions and 3+ weeks since the lift last improved. */
export function detectPlateau(sessions: Session[], lift: LiftId, now = Date.now()) {
  let best = 0;
  let lastImprovement = 0;
  let since = 0;
  for (const s of sorted(sessions)) {
    if (!s.entries.some((e) => e.exerciseId === lift)) continue;
    const v = liftValue([s], lift);
    if (v > best) {
      best = v;
      lastImprovement = new Date(s.date).getTime();
      since = 0;
    } else since++;
  }
  const stuckDays = lastImprovement ? (now - lastImprovement) / 864e5 : 0;
  return { plateaued: best > 0 && since >= 3 && stuckDays >= 21, best, sessionsSince: since, stuckDays };
}

function hardSets(sessions: Session[], ids: string[], from: number, onlyEasy = false): number {
  let n = 0;
  for (const s of sessions) {
    if (new Date(s.date).getTime() < from) continue;
    for (const e of s.entries)
      if (ids.includes(e.exerciseId))
        for (const set of e.sets)
          if (!set.warmup && (set.reps ?? 0) + (set.minutes ?? 0) > 0 && (onlyEasy ? set.rir !== 0 : set.rir !== 4)) n++;
  }
  return n;
}

/** Ranked side quests for a stalled lift: data-driven picks first, then weak points, reordered by what worked before. */
export function recommendQuests(
  sessions: Session[],
  lift: LiftId,
  sticking: string | undefined,
  history: SideQuestRecord[],
  custom: Exercise[] = [],
  now = Date.now(),
): SideQuestDef[] {
  const out: SideQuestDef[] = [];
  const recent = sorted(sessions).filter((s) => s.entries.some((e) => e.exerciseId === lift)).slice(-3);
  const recentSets = recent.flatMap((s) => s.entries.filter((e) => e.exerciseId === lift).flatMap((e) => e.sets.filter((x) => !x.warmup)));
  if (recentSets.length >= 3 && recentSets.filter((x) => x.rir === 0).length / recentSets.length >= 0.75) out.push(recoveryQuest(lift));

  const def = liftDef(lift);
  if (def.category !== 'endurance') {
    const muscle = findExercise(lift, custom)?.muscle;
    const sameMuscle = sessions
      .flatMap((s) => s.entries.map((e) => e.exerciseId))
      .filter((id, i, a) => a.indexOf(id) === i && findExercise(id, custom)?.muscle === muscle);
    const perWeek = hardSets(sessions, sameMuscle, now - 14 * 864e5) / 2;
    if (perWeek < 6) out.push(volumeQuest(lift));
  }

  const wps = WEAKPOINT.filter((q) => q.lift === lift);
  const matching = sticking ? wps.filter((q) => q.sticking === sticking) : [];
  out.push(...matching, ...wps.filter((q) => !matching.includes(q)));
  if (def.category !== 'endurance') out.push(repRangeQuest(lift));

  const record = (q: SideQuestDef) => history.filter((h) => h.questId === q.id);
  const rank = (q: SideQuestDef) => {
    const r = record(q);
    if (r.some((h) => h.success)) return 0;
    if (r.length > 0) return 2;
    return 1;
  };
  return out.map((q, i) => ({ q, i })).sort((a, b) => rank(a.q) - rank(b.q) || a.i - b.i).map((x) => x.q);
}

/** Weeks of the quest completed: weeks with 2+ qualifying sets of quest exercises. */
export function questProgress(active: ActiveSideQuest, sessions: Session[], now = Date.now()) {
  const def = questById(active.questId);
  if (!def) return { weeksDone: 0, weeks: 1, complete: false, improved: false, current: 0 };
  const start = new Date(active.startedAt).getTime();
  const weeks = new Map<number, number>();
  for (const s of sessions) {
    const t = new Date(s.date).getTime();
    if (t < start) continue;
    const n = hardSets([s], def.exercises, start, def.kind === 'recovery');
    if (n > 0) weeks.set(weekStart(t), (weeks.get(weekStart(t)) ?? 0) + n);
  }
  const weeksDone = Math.min(def.weeks, [...weeks.values()].filter((n) => n >= 2).length);
  const current = liftValue(sessions, active.lift, start);
  return { weeksDone, weeks: def.weeks, complete: weeksDone >= def.weeks, improved: current > active.baseline, current, now };
}
