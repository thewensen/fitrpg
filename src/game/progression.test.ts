import assert from 'node:assert/strict';
import { test } from 'node:test';
import { session } from './testUtils';
import { computePower, effectiveE1rm, formRatio, liftScore, liftValue, powerLevel } from './performance';
import { detectPlateau, questById, questProgress, recommendQuests } from './sidequests';
import { bossProgress, weekStart, weeklyStreak } from './weekly';

const day = (d: string) => new Date(d + 'T12:00:00').getTime();

test('e1RM counts reps in reserve and ignores vague 4+ sets', () => {
  assert.ok(effectiveE1rm({ weight: 100, reps: 5, rir: 2 }) > effectiveE1rm({ weight: 100, reps: 5, rir: 0 }));
  assert.equal(effectiveE1rm({ weight: 100, reps: 5, rir: 4 }), 0);
  assert.equal(effectiveE1rm({ weight: 100, reps: 5, warmup: true }), 0);
  assert.equal(effectiveE1rm({ weight: 100, reps: 1 }), 100);
});

test('lift scores follow tiers and keep rising past elite, capped', () => {
  // 75 kg lifter: effective bodyweight 75.
  assert.equal(liftScore('bench-press', 0, 75), 0);
  assert.equal(Math.round(liftScore('bench-press', 75, 75)), 60); // 1.0× = Intermediate
  assert.ok(liftScore('bench-press', 77.5, 75) > liftScore('bench-press', 75, 75));
  assert.equal(liftScore('bench-press', 1000, 75), 120);
  assert.equal(Math.round(liftScore('pull-up', 10, 75)), 60);
});

test('bodyweight gain lowers relative strength only partly', () => {
  const light = liftScore('back-squat', 120, 70);
  const heavy = liftScore('back-squat', 120, 90);
  assert.ok(heavy < light);
  assert.ok(heavy > light * (70 / 90));
});

test('power is class-weighted, level moves with small PRs, peak never drops', () => {
  const s1 = [session('2026-09-01', [{ exerciseId: 'bench-press', sets: [{ weight: 80, reps: 5 }] }])];
  const s2 = [...s1, session('2026-09-08', [{ exerciseId: 'bench-press', sets: [{ weight: 82.5, reps: 5 }] }])];
  const w1 = computePower(s1, 80, 'warrior').power;
  const w2 = computePower(s2, 80, 'warrior').power;
  assert.ok(w2 > w1);
  assert.ok(computePower(s1, 80, 'ranger').power < w1);
  const s3 = [...s2, session('2026-09-15', [{ exerciseId: 'bench-press', sets: [{ weight: 60, reps: 5 }] }])];
  assert.equal(computePower(s3, 80, 'warrior').power, w2);
  assert.equal(powerLevel(12.4).level, 13);
});

test('form drops after time off, relative to peak', () => {
  const s = [session('2026-06-01', [{ exerciseId: 'bench-press', sets: [{ weight: 100, reps: 5 }] }]),
    session('2026-10-10', [{ exerciseId: 'bench-press', sets: [{ weight: 80, reps: 5 }] }])];
  const f = formRatio(s, 80, 'warrior', day('2026-10-16'));
  assert.ok(f > 0.5 && f < 1);
});

test('run pace uses runs of at least 1 km', () => {
  const s = [session('2026-10-01', [{ exerciseId: 'run', sets: [{ minutes: 30, km: 5 }, { minutes: 2, km: 0.5 }] }])];
  assert.equal(liftValue(s, 'run'), 10);
});

test('weekly boss: 150 cardio min + 2 strength days of 4+ hard sets', () => {
  const hard = Array(4).fill({ weight: 50, reps: 5 });
  const s = [
    session('2026-10-12', [{ exerciseId: 'run', sets: [{ minutes: 100 }] }, { exerciseId: 'bench-press', sets: hard }]),
    session('2026-10-14', [{ exerciseId: 'walk', sets: [{ minutes: 50 }] }, { exerciseId: 'back-squat', sets: hard }]),
  ];
  const b = bossProgress(s, weekStart(day('2026-10-14')));
  assert.equal(b.cardioMin, 150);
  assert.equal(b.strengthDays, 2);
  assert.equal(b.defeated, true);
  const half = bossProgress(s.slice(0, 1), weekStart(day('2026-10-14')));
  assert.ok(half.damage > 0 && half.damage < 1);
});

test('weekly streak counts won weeks and shields absorb a miss', () => {
  const hard = Array(4).fill({ weight: 50, reps: 5 });
  const win = (mon: string, wed: string) => [
    session(mon, [{ exerciseId: 'run', sets: [{ minutes: 150 }] }, { exerciseId: 'bench-press', sets: hard }]),
    session(wed, [{ exerciseId: 'back-squat', sets: hard }]),
  ];
  const s = [
    ...win('2026-09-07', '2026-09-09'),
    ...win('2026-09-14', '2026-09-16'),
    ...win('2026-09-21', '2026-09-23'),
    ...win('2026-09-28', '2026-09-30'),
    // week of Oct 5 missed: shield earned after 4 wins absorbs it
    ...win('2026-10-12', '2026-10-14'),
  ];
  const r = weeklyStreak(s, day('2026-10-15'));
  assert.equal(r.streak, 5);
  assert.equal(r.shields, 0);
  const noShield = weeklyStreak([...win('2026-09-07', '2026-09-09'), ...win('2026-09-21', '2026-09-23')], day('2026-09-29'));
  assert.equal(noShield.streak, 1);
});

test('plateau needs 3+ sessions and 3+ weeks without improvement', () => {
  const b = (d: string, w: number) => session(d, [{ exerciseId: 'bench-press', sets: [{ weight: w, reps: 5 }] }]);
  const stuck = [b('2026-09-01', 80), b('2026-09-08', 80), b('2026-09-15', 77.5), b('2026-09-22', 80)];
  assert.equal(detectPlateau(stuck, 'bench-press', day('2026-09-25')).plateaued, true);
  assert.equal(detectPlateau(stuck.slice(0, 3), 'bench-press', day('2026-09-25')).plateaued, false);
  assert.equal(detectPlateau([...stuck, b('2026-09-24', 82.5)], 'bench-press', day('2026-09-25')).plateaued, false);
});

test('recommendations: data-driven first, sticking point next, proven remedies on top', () => {
  const grind = (d: string) => session(d, [{ exerciseId: 'bench-press', sets: Array(3).fill({ weight: 80, reps: 5, rir: 0 }) }]);
  const s = [grind('2026-09-01'), grind('2026-09-08'), grind('2026-09-15')];
  const now = day('2026-09-16');
  const recs = recommendQuests(s, 'bench-press', 'Lockout', [], [], now);
  assert.equal(recs[0].kind, 'recovery');
  assert.equal(recs[1].kind, 'volume');
  assert.equal(recs[2].id, 'bench-lockout');
  const proven = recommendQuests(s, 'bench-press', 'Lockout', [{ lift: 'bench-press', questId: 'bench-pause', finishedAt: '', success: true }], [], now);
  assert.equal(proven[0].id, 'bench-pause');
  assert.equal(questById('bench-press-volume')?.kind, 'volume');
  assert.equal(questById('run-tempo')?.lift, 'run');
});

test('quest progress counts weeks with 2+ quest sets and checks the main lift improved', () => {
  const active = { lift: 'bench-press' as const, questId: 'bench-pause', startedAt: new Date(day('2026-09-01')).toISOString(), baseline: effectiveE1rm({ weight: 80, reps: 5 }) };
  const s = [1, 8, 15, 22].map((d) =>
    session(`2026-09-${String(d).padStart(2, '0')}`, [{ exerciseId: 'paused-bench', sets: [{ weight: 60, reps: 5 }, { weight: 60, reps: 5 }] }]),
  );
  const mid = questProgress(active, s.slice(0, 2));
  assert.equal(mid.weeksDone, 2);
  assert.equal(mid.complete, false);
  const done = questProgress(active, [...s, session('2026-09-24', [{ exerciseId: 'bench-press', sets: [{ weight: 82.5, reps: 5 }] }])]);
  assert.equal(done.complete, true);
  assert.equal(done.improved, true);
});
