import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findExercise } from './exercises';
import { clampRest, completedEntries, defaultRest, entriesToItems, restSeconds, routineToEntries } from './routines';
import { session } from './testUtils';

const ex = (id: string) => findExercise(id)!;

test('rest defaults by exercise type, overrides win', () => {
  assert.equal(defaultRest(ex('back-squat')), 180);
  assert.equal(defaultRest(ex('lat-pulldown')), 120);
  assert.equal(defaultRest(ex('curl')), 75);
  assert.equal(defaultRest(ex('push-up')), 90);
  assert.equal(defaultRest(ex('run')), null);
  assert.equal(restSeconds(ex('back-squat'), { 'back-squat': 240 }), 240);
  assert.equal(clampRest(5), 15);
  assert.equal(clampRest(1000), 600);
  assert.equal(clampRest(97), 90);
});

test('routine starts prefilled from last session', () => {
  const s = [session('2026-10-01', [{ exerciseId: 'bench-press', sets: [{ weight: 40, reps: 10, warmup: true }, { weight: 80, reps: 5 }, { weight: 80, reps: 4 }] }])];
  const entries = routineToEntries({ id: 'r', name: 'Push', items: [{ exerciseId: 'bench-press', sets: 3 }, { exerciseId: 'dip', sets: 2 }] }, s);
  assert.deepEqual(entries[0].sets.map((x) => [x.weight, x.reps, x.done]), [[80, 5, false], [80, 4, false], [80, 4, false]]);
  assert.deepEqual(entries[1].sets, [{ done: false }, { done: false }]);
});

test('saving counts ticked sets only once any set is ticked', () => {
  const entries = [
    { exerciseId: 'bench-press', sets: [{ weight: 80, reps: 5, done: true }, { weight: 80, reps: 5, done: false }] },
    { exerciseId: 'dip', sets: [{ reps: 10, done: false }] },
  ];
  const out = completedEntries(entries);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].sets, [{ weight: 80, reps: 5 }]);
  const untracked = completedEntries([{ exerciseId: 'dip', sets: [{ reps: 10 }, {}] }]);
  assert.deepEqual(untracked[0].sets, [{ reps: 10 }]);
});

test('routine from a workout keeps exercise order and working-set counts', () => {
  const items = entriesToItems([
    { exerciseId: 'back-squat', sets: [{ warmup: true, reps: 5 }, { reps: 5 }, { reps: 5 }] },
    { exerciseId: 'curl', sets: [] },
  ]);
  assert.deepEqual(items, [{ exerciseId: 'back-squat', sets: 2 }]);
});
