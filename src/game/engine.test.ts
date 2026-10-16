import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  currentStreak,
  dailyQuests,
  dayKey,
  levelInfo,
  scoreSession,
  skillBonus,
  statValues,
  strengthSkills,
  xpForLevel,
} from './engine';
import type { Profile, Session } from './types';

const warrior: Profile = { name: 'T', heroClass: 'warrior', bodyweight: 80, unit: 'kg', goal: 'strength', experience: 'beginner' };

const session = (date: string, entries: Session['entries'], extra: Partial<Session> = {}): Session => ({
  id: date,
  date: new Date(date + 'T12:00:00').toISOString(),
  kind: 'workout',
  entries,
  xp: 0,
  statXp: {},
  prs: [],
  ...extra,
});

test('levels: thresholds increase and levelInfo is consistent', () => {
  assert.equal(xpForLevel(1), 0);
  for (let l = 2; l < 50; l++) assert.ok(xpForLevel(l + 1) - xpForLevel(l) > xpForLevel(l) - xpForLevel(l - 1));
  const info = levelInfo(xpForLevel(5) + 10);
  assert.equal(info.level, 5);
  assert.equal(info.intoLevel, 10);
  assert.equal(levelInfo(0).level, 1);
});

test('scoring: class bonus applies to matching stat only', () => {
  const squat = [{ exerciseId: 'back-squat', sets: [{ weight: 100, reps: 5 }] }];
  const run = [{ exerciseId: 'run', sets: [{ minutes: 30 }] }];
  const ranger = { ...warrior, heroClass: 'ranger' as const };
  assert.ok(scoreSession(squat, [], warrior, 0, 0).xp > scoreSession(squat, [], ranger, 0, 0).xp);
  assert.ok(scoreSession(run, [], ranger, 0, 0).xp > scoreSession(run, [], warrior, 0, 0).xp);
});

test('scoring: no PR crit on first ever log, one crit per exercise per session', () => {
  const first = scoreSession([{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 5 }] }], [], warrior, 0, 0);
  assert.deepEqual(first.prs, []);
  const history = [session('2026-10-01', [{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 5 }] }])];
  const r = scoreSession(
    [{ exerciseId: 'bench-press', sets: [{ weight: 62.5, reps: 5 }, { weight: 65, reps: 5 }] }],
    history,
    warrior,
    0,
    0,
  );
  assert.deepEqual(r.prs, ['bench-press']);
  assert.deepEqual(r.breakdown[0].map((b) => b.crit), [true, false]);
});

test('scoring: warm-ups earn little and never crit', () => {
  const history = [session('2026-10-01', [{ exerciseId: 'deadlift', sets: [{ weight: 100, reps: 5 }] }])];
  const r = scoreSession([{ exerciseId: 'deadlift', sets: [{ weight: 120, reps: 5, warmup: true }] }], history, warrior, 0, 0);
  assert.deepEqual(r.prs, []);
  const work = scoreSession([{ exerciseId: 'deadlift', sets: [{ weight: 90, reps: 5 }] }], history, warrior, 0, 0);
  assert.ok(r.xp < work.xp);
});

test('scoring: streak and skills boost XP, WIL is awarded', () => {
  const en = [{ exerciseId: 'back-squat', sets: [{ weight: 100, reps: 5 }] }];
  const base = scoreSession(en, [], warrior, 0, 0);
  assert.ok(scoreSession(en, [], warrior, 10, 0).xp > base.xp);
  assert.ok(scoreSession(en, [], warrior, 0, 0.1).xp > base.xp);
  assert.ok((base.statXp.WIL ?? 0) > 0);
});

test('streak counts consecutive days and survives until end of today', () => {
  const s = ['2026-10-12', '2026-10-13', '2026-10-14'].map((d) => session(d, []));
  assert.equal(currentStreak(s, '2026-10-14'), 3);
  assert.equal(currentStreak(s, '2026-10-15'), 3);
  assert.equal(currentStreak(s, '2026-10-16'), 0);
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('daily quests: three distinct, deterministic, scale with level, track progress', () => {
  const a = dailyQuests('2026-10-16', 1, []);
  assert.equal(a.length, 3);
  assert.equal(new Set(a.map((q) => q.id)).size, 3);
  assert.deepEqual(dailyQuests('2026-10-16', 1, []).map((q) => q.id), a.map((q) => q.id));
  const hi = dailyQuests('2026-10-16', 20, []);
  assert.ok(hi.every((q, i) => q.target >= a[i].target));
  const todays = [
    session('2026-10-16', [
      { exerciseId: 'push-up', sets: [{ reps: 500 }] },
      { exerciseId: 'run', sets: [{ minutes: 500 }] },
      { exerciseId: 'stretch', sets: [{ minutes: 500 }] },
      { exerciseId: 'back-squat', sets: Array(50).fill({ weight: 50, reps: 500 }) },
      { exerciseId: 'burpee', sets: [{ reps: 500 }] },
    ]),
  ];
  assert.ok(dailyQuests('2026-10-16', 1, todays).every((q) => q.progress === q.target));
});

test('skills unlock from bodyweight multiples and grant bonus', () => {
  const s = [session('2026-10-01', [{ exerciseId: 'deadlift', sets: [{ weight: 120, reps: 1 }] }])];
  const skills = strengthSkills(s, 80);
  assert.equal(skills.find((k) => k.id === 'titan')!.unlocked, true);
  assert.equal(skills.find((k) => k.id === 'earthshaker')!.unlocked, false);
  assert.equal(skillBonus(skills), 0.05);
  assert.match(strengthSkills(s, 80, 'lb')[3].requirement, /lb/);
});

test('stats grow from stat XP', () => {
  const v = statValues([session('2026-10-01', [], { statXp: { STR: 1000 } })]);
  assert.equal(v.STR, 15);
  assert.equal(v.END, 5);
});
