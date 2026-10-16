import type { Exercise, HeroClass, Stat } from './types';

const e = (id: string, name: string, kind: Exercise['kind'], stat: Stat, muscle: string): Exercise => ({
  id,
  name,
  kind,
  stat,
  muscle,
});

export const EXERCISES: Exercise[] = [
  e('back-squat', 'Back Squat', 'strength', 'STR', 'Legs'),
  e('front-squat', 'Front Squat', 'strength', 'STR', 'Legs'),
  e('deadlift', 'Deadlift', 'strength', 'STR', 'Back'),
  e('rdl', 'Romanian Deadlift', 'strength', 'STR', 'Hamstrings'),
  e('bench-press', 'Bench Press', 'strength', 'STR', 'Chest'),
  e('incline-db-press', 'Incline Dumbbell Press', 'strength', 'STR', 'Chest'),
  e('overhead-press', 'Overhead Press', 'strength', 'STR', 'Shoulders'),
  e('barbell-row', 'Barbell Row', 'strength', 'STR', 'Back'),
  e('lat-pulldown', 'Lat Pulldown', 'strength', 'STR', 'Back'),
  e('leg-press', 'Leg Press', 'strength', 'STR', 'Legs'),
  e('lunge', 'Walking Lunge', 'strength', 'STR', 'Legs'),
  e('hip-thrust', 'Hip Thrust', 'strength', 'STR', 'Glutes'),
  e('curl', 'Biceps Curl', 'strength', 'STR', 'Arms'),
  e('triceps-pushdown', 'Triceps Pushdown', 'strength', 'STR', 'Arms'),
  e('lateral-raise', 'Lateral Raise', 'strength', 'STR', 'Shoulders'),
  e('kettlebell-swing', 'Kettlebell Swing', 'strength', 'AGI', 'Full body'),
  e('push-up', 'Push-up', 'bodyweight', 'STR', 'Chest'),
  e('pull-up', 'Pull-up', 'bodyweight', 'STR', 'Back'),
  e('dip', 'Dip', 'bodyweight', 'STR', 'Chest'),
  e('bw-squat', 'Air Squat', 'bodyweight', 'END', 'Legs'),
  e('burpee', 'Burpee', 'bodyweight', 'AGI', 'Full body'),
  e('jump-squat', 'Jump Squat', 'bodyweight', 'AGI', 'Legs'),
  e('mountain-climber', 'Mountain Climber', 'bodyweight', 'AGI', 'Core'),
  e('sit-up', 'Sit-up', 'bodyweight', 'END', 'Core'),
  e('plank', 'Plank', 'mobility', 'DEX', 'Core'),
  e('run', 'Run', 'cardio', 'END', 'Cardio'),
  e('walk', 'Walk', 'cardio', 'END', 'Cardio'),
  e('cycle', 'Cycling', 'cardio', 'END', 'Cardio'),
  e('row-erg', 'Rowing Machine', 'cardio', 'END', 'Cardio'),
  e('swim', 'Swim', 'cardio', 'END', 'Cardio'),
  e('jump-rope', 'Jump Rope', 'cardio', 'AGI', 'Cardio'),
  e('hiit', 'HIIT Intervals', 'cardio', 'AGI', 'Cardio'),
  e('yoga', 'Yoga Flow', 'mobility', 'DEX', 'Mobility'),
  e('stretch', 'Stretching', 'mobility', 'DEX', 'Mobility'),
  e('foam-roll', 'Foam Rolling', 'mobility', 'VIT', 'Recovery'),
];

export function findExercise(id: string, custom: Exercise[] = []): Exercise | undefined {
  return EXERCISES.find((x) => x.id === id) ?? custom.find((x) => x.id === id);
}

export const CLASSES: Record<HeroClass, { name: string; blurb: string; stats: Stat[] }> = {
  warrior: { name: 'Warrior', blurb: 'Masters of the barbell. Bonus STR XP.', stats: ['STR'] },
  ranger: { name: 'Ranger', blurb: 'Tireless runners and riders. Bonus END & AGI XP.', stats: ['END', 'AGI'] },
  monk: { name: 'Monk', blurb: 'Bodyweight and mobility adepts. Bonus DEX & VIT XP.', stats: ['DEX', 'VIT'] },
  paladin: { name: 'Paladin', blurb: 'Balanced hybrid. Small bonus to everything.', stats: [] },
};

export const STATS: { key: Stat; label: string; color: string }[] = [
  { key: 'STR', label: 'Strength', color: '#FF8A65' },
  { key: 'END', label: 'Endurance', color: '#4FC3B0' },
  { key: 'AGI', label: 'Agility', color: '#FFD166' },
  { key: 'DEX', label: 'Dexterity', color: '#9C7BFF' },
  { key: 'VIT', label: 'Vitality', color: '#7BD389' },
  { key: 'WIL', label: 'Willpower', color: '#F28DB2' },
];
