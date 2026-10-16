import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dailyQuests, dayKey, scoreSession, skillBonus, strengthSkills } from './engine';
import type { Profile } from './types';
import { session } from './testUtils';

const warrior: Profile = { name: 'T', heroClass: 'warrior', bodyweight: 80, unit: 'kg', goal: 'strength', experience: 'beginner' };


test('renown: hard sets earn full value regardless of load, easy sets and warm-ups little', () => {
  const heavy = scoreSession([{ exerciseId: 'back-squat', sets: [{ weight: 140, reps: 5, rir: 2 }] }], [], warrior, 0);
  const light = scoreSession([{ exerciseId: 'back-squat', sets: [{ weight: 60, reps: 5, rir: 2 }] }], [], warrior, 0);
  const easy = scoreSession([{ exerciseId: 'back-squat', sets: [{ weight: 60, reps: 5, rir: 4 }] }], [], warrior, 0);
  const warm = scoreSession([{ exerciseId: 'back-squat', sets: [{ weight: 60, reps: 5, warmup: true }] }], [], warrior, 0);
  assert.equal(heavy.xp, light.xp);
  assert.ok(easy.xp < light.xp / 2);
  assert.ok(warm.xp < easy.xp);
});

test('renown: diminishing returns past 6 hard sets per muscle per session', () => {
  const sets = Array.from({ length: 12 }, () => ({ weight: 100, reps: 5, rir: 2 as const }));
  const r = scoreSession([{ exerciseId: 'back-squat', sets }], [], warrior, 0);
  const per = r.breakdown[0].map((b) => b.xp);
  assert.equal(per[0], per[5]);
  assert.ok(per[6] < per[5]);
  assert.ok(per[11] < per[6]);
});

test('renown: class bonus applies to matching stat only', () => {
  const squat = [{ exerciseId: 'back-squat', sets: [{ weight: 100, reps: 5 }] }];
  const run = [{ exerciseId: 'run', sets: [{ minutes: 30 }] }];
  const ranger = { ...warrior, heroClass: 'ranger' as const };
  assert.ok(scoreSession(squat, [], warrior, 0).xp > scoreSession(squat, [], ranger, 0).xp);
  assert.ok(scoreSession(run, [], ranger, 0).xp > scoreSession(run, [], warrior, 0).xp);
});

test('PRs: rep PRs at any weight count, once per exercise, never on first log', () => {
  const first = scoreSession([{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 5 }] }], [], warrior, 0);
  assert.deepEqual(first.prs, []);
  const history = [session('2026-10-01', [{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 5 }] }])];
  const r = scoreSession([{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 7 }, { weight: 60, reps: 8 }] }], history, warrior, 0);
  assert.deepEqual(r.prs, ['bench-press']);
  assert.deepEqual(r.breakdown[0].map((b) => b.crit), [true, false]);
  const pu = scoreSession([{ exerciseId: 'pull-up', sets: [{ reps: 9 }] }], [session('2026-10-01', [{ exerciseId: 'pull-up', sets: [{ reps: 8 }] }])], warrior, 0);
  assert.deepEqual(pu.prs, ['pull-up']);
});

test('daily quests: three distinct, deterministic, scale with level, track progress', () => {
  const a = dailyQuests('2026-10-16', 1, []);
  assert.equal(a.length, 3);
  assert.equal(new Set(a.map((q) => q.id)).size, 3);
  assert.deepEqual(dailyQuests('2026-10-16', 1, []).map((q) => q.id), a.map((q) => q.id));
  const hi = dailyQuests('2026-10-16', 60, []);
  assert.ok(hi.every((q, i) => q.target >= a[i].target && q.target <= a[i].target * 3));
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
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('skills unlock from bodyweight multiples and grant bonus', () => {
  const s = [session('2026-10-01', [{ exerciseId: 'deadlift', sets: [{ weight: 120, reps: 1 }] }])];
  const skills = strengthSkills(s, 80);
  assert.equal(skills.find((k) => k.id === 'titan')!.unlocked, true);
  assert.equal(skills.find((k) => k.id === 'earthshaker')!.unlocked, false);
  assert.equal(skillBonus(skills), 0.05);
  assert.match(strengthSkills(s, 80, 'lb')[3].requirement, /lb/);
});
