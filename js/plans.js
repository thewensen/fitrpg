// Starter plans: the most common workout splits. Each workout: [name, weekday (0=Sun), [[exercise, "sets × reps", load]]]
const W = (n, d, xs) => ({ n, d, xs });
export const PLANS = [
  { id: "fb3", name: "Full Body", days: 3, level: "Beginner", desc: "Whole body three times a week. The best start for most people.", w: [
    W("Full Body A", 1, [["Barbell Squat", "3 × 6–10"], ["Bench Press", "3 × 6–10"], ["Bent Over Row", "3 × 8–12"], ["Overhead Press", "2 × 8–12"], ["Plank", "3 × 30–60", "BW"]]),
    W("Full Body B", 3, [["Romanian Deadlift", "3 × 6–10"], ["Incline Dumbbell Press", "3 × 8–12"], ["Lat Pulldown", "3 × 8–12"], ["Walking Lunge", "2 × 10–12"], ["Barbell Curl", "2 × 10–15"]]),
    W("Full Body C", 5, [["Deadlift", "3 × 5–8"], ["Dumbbell Bench Press", "3 × 8–12"], ["Pull-Up", "3 × 5–10", "BW"], ["Leg Press", "3 × 10–15"], ["Lateral Raise", "3 × 12–15"]]),
  ]},
  { id: "sl5", name: "5×5 Strength", days: 3, anyDay: true, level: "Beginner", desc: "Two alternating barbell workouts, heavy and simple, in the style of StrongLifts.", w: [
    W("Workout A", 1, [["Barbell Squat", "5 × 5"], ["Bench Press", "5 × 5"], ["Bent Over Row", "5 × 5"]]),
    W("Workout B", 3, [["Barbell Squat", "5 × 5"], ["Overhead Press", "5 × 5"], ["Deadlift", "1 × 5"]]),
  ], rot: ["Workout A", "Workout B"] },
  { id: "ul4", name: "Upper / Lower", days: 4, level: "Intermediate", desc: "Upper body and lower body twice each per week.", w: [
    W("Upper A", 1, [["Bench Press", "3 × 6–10"], ["Bent Over Row", "3 × 6–10"], ["Overhead Press", "3 × 8–12"], ["Lat Pulldown", "3 × 8–12"], ["Barbell Curl", "2 × 10–15"], ["Triceps Pushdown", "2 × 10–15"]]),
    W("Lower A", 2, [["Barbell Squat", "3 × 6–10"], ["Romanian Deadlift", "3 × 8–10"], ["Leg Press", "3 × 10–15"], ["Leg Curl", "3 × 10–15"], ["Standing Calf Raise", "3 × 12–15"]]),
    W("Upper B", 4, [["Incline Dumbbell Press", "3 × 8–12"], ["Pull-Up", "3 × 5–10", "BW"], ["Seated Cable Row", "3 × 10–12"], ["Lateral Raise", "3 × 12–15"], ["Hammer Curl", "2 × 10–15"], ["Overhead Triceps Extension", "2 × 10–15"]]),
    W("Lower B", 5, [["Deadlift", "3 × 5–8"], ["Bulgarian Split Squat", "3 × 8–12"], ["Leg Extension", "3 × 12–15"], ["Hip Thrust", "3 × 8–12"], ["Hanging Leg Raise", "3 × 10–15", "BW"]]),
  ]},
  { id: "ppl", name: "Push / Pull / Legs", days: 6, level: "Intermediate", desc: "Each muscle twice a week over six days.", w: [
    W("Push A", 1, [["Bench Press", "3 × 6–10"], ["Overhead Press", "3 × 8–12"], ["Incline Dumbbell Press", "3 × 8–12"], ["Lateral Raise", "3 × 12–15"], ["Triceps Pushdown", "3 × 10–15"]]),
    W("Pull A", 2, [["Deadlift", "3 × 5–8"], ["Pull-Up", "3 × 5–10", "BW"], ["Seated Cable Row", "3 × 10–12"], ["Face Pull", "3 × 12–15"], ["Barbell Curl", "3 × 10–12"]]),
    W("Legs A", 3, [["Barbell Squat", "3 × 6–10"], ["Romanian Deadlift", "3 × 8–10"], ["Leg Press", "3 × 10–15"], ["Leg Curl", "3 × 10–15"], ["Standing Calf Raise", "4 × 10–15"]]),
    W("Push B", 4, [["Overhead Press", "3 × 6–10"], ["Dumbbell Bench Press", "3 × 8–12"], ["Cable Crossover", "3 × 12–15"], ["Lateral Raise", "3 × 12–15"], ["Overhead Triceps Extension", "3 × 10–15"]]),
    W("Pull B", 5, [["Bent Over Row", "3 × 6–10"], ["Lat Pulldown", "3 × 8–12"], ["Dumbbell Row", "3 × 8–12"], ["Rear Delt Fly", "3 × 12–15"], ["Hammer Curl", "3 × 10–12"]]),
    W("Legs B", 6, [["Front Squat", "3 × 6–10"], ["Hip Thrust", "3 × 8–12"], ["Walking Lunge", "3 × 10–12"], ["Leg Extension", "3 × 12–15"], ["Seated Calf Raise", "4 × 12–15"]]),
  ]},
  { id: "phul", name: "PHUL (Power + Hypertrophy)", days: 4, level: "Intermediate", desc: "Upper / lower with two heavy strength days and two lighter muscle-building days.", w: [
    W("Upper Power", 1, [["Bench Press", "4 × 3–5"], ["Bent Over Row", "4 × 3–5"], ["Overhead Press", "3 × 5–8"], ["Pull-Up", "3 × 6–10", "BW"], ["Barbell Curl", "2 × 6–10"]]),
    W("Lower Power", 2, [["Barbell Squat", "4 × 3–5"], ["Deadlift", "3 × 3–5"], ["Leg Press", "3 × 10–15"], ["Leg Curl", "3 × 6–10"], ["Standing Calf Raise", "4 × 6–10"]]),
    W("Upper Hypertrophy", 4, [["Incline Dumbbell Press", "4 × 8–12"], ["Seated Cable Row", "4 × 8–12"], ["Cable Crossover", "3 × 12–15"], ["Lateral Raise", "3 × 12–15"], ["Hammer Curl", "3 × 8–12"], ["Triceps Pushdown", "3 × 8–12"]]),
    W("Lower Hypertrophy", 5, [["Front Squat", "4 × 8–12"], ["Romanian Deadlift", "3 × 8–12"], ["Walking Lunge", "3 × 10–12"], ["Leg Extension", "3 × 12–15"], ["Seated Calf Raise", "4 × 12–15"]]),
  ]},
  { id: "bro", name: "Body-part split", days: 5, level: "Advanced", desc: "One muscle group per day, high volume. The classic gym split.", w: [
    W("Chest", 1, [["Bench Press", "4 × 6–10"], ["Incline Dumbbell Press", "3 × 8–12"], ["Cable Crossover", "3 × 12–15"], ["Dips", "3 × 8–12", "BW"]]),
    W("Back", 2, [["Deadlift", "3 × 5–8"], ["Pull-Up", "3 × 6–10", "BW"], ["Bent Over Row", "3 × 8–10"], ["Lat Pulldown", "3 × 10–12"]]),
    W("Shoulders", 3, [["Overhead Press", "4 × 6–10"], ["Lateral Raise", "4 × 12–15"], ["Rear Delt Fly", "3 × 12–15"], ["Barbell Shrug", "3 × 10–12"]]),
    W("Legs", 4, [["Barbell Squat", "4 × 6–10"], ["Romanian Deadlift", "3 × 8–10"], ["Leg Press", "3 × 10–15"], ["Leg Curl", "3 × 10–15"], ["Standing Calf Raise", "4 × 10–15"]]),
    W("Arms", 5, [["Barbell Curl", "3 × 8–12"], ["Close-Grip Bench Press", "3 × 6–10"], ["Hammer Curl", "3 × 10–12"], ["Triceps Pushdown", "3 × 10–15"], ["Preacher Curl", "2 × 12–15"]]),
  ]},
];
// Lighter variants of the same splits: same workouts, fewer days per week
const V = (id, from, name, level, desc, sched) => { const b = PLANS.find(x => x.id === from); return { id, name, days: Object.keys(sched).length, level, desc, w: b.w.filter(w => w.n in sched).map(w => ({ ...w, d: sched[w.n] })) }; };
const VARS = [
  [ "fb3", V("fb2", "fb3", "Full Body", "Beginner", "Two whole-body sessions a week. Good if you're short on time.", { "Full Body A": 1, "Full Body B": 4 }) ],
  [ "ul4", V("ul2", "ul4", "Upper / Lower", "Beginner", "One upper and one lower session a week.", { "Upper A": 1, "Lower A": 4 }) ],
  [ "ppl", V("ppl3", "ppl", "Push / Pull / Legs", "Beginner", "One push, one pull and one legs session a week.", { "Push A": 1, "Pull A": 3, "Legs A": 5 }) ],
];
VARS.forEach(([after, v]) => PLANS.splice(PLANS.findIndex(x => x.id === after), 0, v));
export function build(p) {
  const rows = [];
  p.w.forEach(w => w.xs.forEach(([exercise, target, load], i) => rows.push({ session: w.n, exercise, order: i + 1, target, load: load || "", note: "", next: false, due: "" })));
  const rot = p.rot || p.w.map(w => w.n), days = p.anyDay ? {} : Object.fromEntries(p.w.map(w => [w.n, w.d]));
  rows.forEach(r => r.next = r.session === rot[0]);
  return { rows, routine: { rot, days } };
}
