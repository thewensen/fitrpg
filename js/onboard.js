// Onboarding for new users: a few questions, then a recommended plan built from the answers.
import { db } from "./store.js";
import { esc } from "./core.js";
import { fresh as ivFresh, totalMin as ivMin } from "./intervals.js";
import * as theme from "./theme.js?v=10";

/* ---------- questions ---------- */
const EQ = [
  ["bb", "Barbell + rack"], ["db", "Dumbbells"], ["bench", "Bench"], ["cable", "Cable machine"], ["mach", "Leg press / machines"],
  ["bar", "Pull-up bar"], ["dip", "Dip bars"], ["kb", "Kettlebells"], ["band", "Resistance bands"],
];
const WHERE = {
  gym: ["Commercial gym", "Full equipment", ["bb", "db", "bench", "cable", "mach", "bar", "dip", "kb", "band"]],
  homegym: ["Home gym", "Your own setup", ["bb", "db", "bench", "bar"]],
  street: ["Street / park gym", "Bars and your bodyweight", ["bar", "dip"]],
  home: ["At home", "Little or no equipment", []],
};
const Q = [
  { k: "body", t: "About you", s: "Used to suggest starting weights. Stays private to your account." },
  { k: "goal", t: "What's your main goal?", s: "Your plan's reps, sets and exercises are tuned to it." },
  { k: "focus", t: "Any muscle group to prioritise?", s: "It's trained early in each session with an extra exercise and extra sets. Everything else still gets trained.", opts: [["balanced", "Balanced", "Even development everywhere"], ["chest", "Chest", ""], ["back", "Back", "Width and thickness"], ["shoulders", "Shoulders", ""], ["arms", "Arms", "Biceps and triceps"], ["legs", "Legs", "Quads, hamstrings and calves"], ["glutes", "Glutes", ""]] },
  { k: "tri", t: "Which trimester are you in?", s: "Exercises are chosen to stay safe as your pregnancy progresses.", opts: [["1", "First trimester", "Weeks 1–13"], ["2", "Second trimester", "Weeks 14–27"], ["3", "Third trimester", "Week 28 onwards"], ["post", "Postpartum", "Returning after birth (with clearance)"]] },
  { k: "exp", t: "How long have you been training?", opts: [["new", "Just starting", "Less than 6 months"], ["mid", "Some experience", "6 months to 2 years"], ["adv", "Experienced", "More than 2 years"]] },
  { k: "where", t: "Where do you usually train?", opts: Object.entries(WHERE).map(([k, v]) => [k, v[0], v[1]]) },
  { k: "eq", t: "What equipment can you use?", s: "Pick everything you have access to.", multi: true },
  { k: "look", t: "Make it yours", s: "Pick the colours that match how you train. You can change them any time in Settings." },
  { k: "mode", t: "How do you want to start?", opts: [["rec", "Recommend a plan", "Built from your answers"], ["own", "I'll build my own", "Start with an empty program"]] },
  { k: "days", t: "How many days a week can you train?", opts: [2, 3, 4, 5, 6].map(n => [String(n), n + " days", ""]) },
  { k: "mins", t: "How long can each session be?", opts: [["30", "30 min", ""], ["45", "45 min", ""], ["60", "60 min", ""], ["75", "75 min or more", ""]] },
];
const O = { step: 0, a: { sex: "", h: "", w: "", eq: [] }, el: null, done: null };

export function start(el, done) { O.el = el; O.done = done; O.step = 0; draw(); }

const GOALS = [["muscle", "Build muscle", "Size and shape"], ["strength", "Get stronger", "Lift heavier on the big lifts"], ["fat", "Lose fat", "Burn more, keep your muscle"], ["fit", "Stay fit and healthy", "Feel good, move well"], ["hybrid", "Run and lift", "Strength alongside running or sport"], ["preg", "Stay active in pregnancy", "Safe, gentle strength for you and baby"]];
function steps() { return Q.filter(q => !(O.a.mode === "own" && (q.k === "days" || q.k === "mins")) && !(q.k === "tri" && O.a.goal !== "preg") && !(q.k === "focus" && O.a.goal !== "muscle")); }
function draw() {
  const qs = steps(), q = qs[O.step], a = O.a, n = qs.length;
  let body = "";
  if (q.k === "body") body = `
    <label class="lbl">Sex</label><div class="obopts row3">${[["m", "Male"], ["f", "Female"], ["x", "Prefer not to say"]].map(([k, l]) => `<button class="obopt ${a.sex === k ? "on" : ""}" data-ob="sex" data-v="${k}"><b>${l}</b></button>`).join("")}</div>
    <div class="obrow"><div><label class="lbl">Age</label><input id="oba" type="number" inputmode="numeric" min="13" max="100" value="${esc(a.age || "")}" placeholder="30"></div><div></div></div>
    <div class="obrow"><div><label class="lbl">Height (cm)</label><input id="obh" type="number" inputmode="numeric" min="120" max="230" value="${esc(a.h)}" placeholder="175"></div>
    <div><label class="lbl">Weight (kg)</label><input id="obw" type="number" inputmode="decimal" min="30" max="250" step="0.1" value="${esc(a.w)}" placeholder="75"></div></div>`;
  else if (q.k === "goal") body = `<div class="obopts">${GOALS.filter(g => !(g[0] === "preg" && a.sex === "m")).map(([k, l, d]) => `<button class="obopt ${a.goal === k ? "on" : ""}" data-ob="goal" data-v="${k}"><b>${l}</b><span>${d}</span></button>`).join("")}</div>`;
  else if (q.k === "look") body = theme.pickerHTML(true);
  else if (q.multi) body = `<div class="obopts grid2">${EQ.map(([k, l]) => `<button class="obopt ${a.eq.includes(k) ? "on" : ""}" data-ob="eq" data-v="${k}"><b>${l}</b></button>`).join("")}</div>
    <div class="note small" style="margin-top:10px">Nothing ticked means bodyweight only.</div>`;
  else body = `<div class="obopts">${q.opts.map(([k, l, d]) => `<button class="obopt ${a[q.k] === k ? "on" : ""}" data-ob="${q.k}" data-v="${k}"><b>${l}</b>${d ? `<span>${d}</span>` : ""}</button>`).join("")}</div>`;
  const ok = q.k === "body" ? !!a.sex : q.multi || q.k === "look" ? true : !!a[q.k];
  O.el.innerHTML = `<div class="gate ob">
    <div class="obbar"><i style="width:${Math.round((O.step + 1) / n * 100)}%"></i></div>
    <div class="obn">Step ${O.step + 1} of ${n}</div>
    <h1>${q.t}</h1>${q.s ? `<p class="obsub">${q.s}</p>` : ""}
    ${body}
    <div class="obacts">${O.step ? `<button class="btn" data-ob="back">Back</button>` : `<span></span>`}
      <button class="btn pri" data-ob="next" ${ok ? "" : "disabled"}>${O.step === n - 1 ? "Finish" : "Continue"}</button></div>
  </div>`;
}
function readBody() { const g = document.getElementById("oba"); if (g) O.a.age = g.value; const h = document.getElementById("obh"), w = document.getElementById("obw"); if (h) O.a.h = h.value; if (w) O.a.w = w.value; }

export function onClick(e) {
  if (!O.el || !O.el.contains(e.target)) return false;
  if (O.preview) return previewClick(e);
  if (theme.onClick(e, draw)) { O.themed = true; return true; }
  const b = e.target.closest("[data-ob]"); if (!b) return true;
  const k = b.dataset.ob, v = b.dataset.v;
  readBody();
  if (k === "back") { O.step--; draw(); return true; }
  if (k === "next") {
    if (O.step < steps().length - 1) { O.step++; draw(); return true; }
    finish(); return true;
  }
  if (k === "eq") { O.a.eq = O.a.eq.includes(v) ? O.a.eq.filter(x => x !== v) : [...O.a.eq, v]; draw(); return true; }
  if (k === "where" && O.a.where !== v) O.a.eq = [...WHERE[v][2]]; // sensible defaults for the next step
  O.a[k] = v;
  if (k === "sex") { draw(); return true; }
  // single-choice questions advance on tap
  if (O.step < steps().length - 1) O.step++; else return finish(), true;
  draw(); return true;
}

async function finish() {
  const a = O.a, profile = { goal: a.goal || "muscle", focus: a.goal === "muscle" ? (a.focus || "balanced") : null, trimester: a.goal === "preg" ? a.tri : null, sex: a.sex, age: +a.age || null, height_cm: +a.h || null, weight_kg: +a.w || null, experience: a.exp, location: a.where, equipment: a.eq, mode: a.mode, days: +a.days || null, minutes: +a.mins || null, updated: new Date().toISOString() };
  try { await db.doc("settings/profile").set(profile); await db.doc("settings/theme").set({ ...theme.current(), updated: profile.updated }); } catch { }
  if (a.mode === "own") return O.done("own");
  O.plan = recommend(profile); O.preview = true; preview();
}

/* ---------- preview ---------- */
function preview() {
  const p = O.plan, WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  O.el.innerHTML = `<div class="gate ob obprev">
    <div class="obn">Your recommended plan</div><h1>${esc(p.name)}</h1><p class="obsub">${esc(p.why)}</p>
    ${p.w.map(w => `<div class="card obw"><h2><span>${esc(w.n)}</span><span class="cnt">${WD[w.d]}</span></h2>
      ${w.xs.map(([x, t, l]) => `<div class="obx"><b>${esc(x)}</b><span>${esc(t)}${l ? " · " + esc(l) + (/^\d/.test(l) ? (/Dumbbell|Goblet/.test(x) ? " kg each" : " kg") : "") : ""}</span></div>`).join("")}</div>`).join("")}
    <p class="note small">${p.loads ? "Starting weights are estimates from your bodyweight and experience. Adjust them after your first session; the app then progresses them for you." : "Add your starting weights in the Program tab, or log them in your first session."}</p>
    <div class="obacts col"><button class="btn pri" data-ob="use">Use this plan</button><button class="btn" data-ob="other">See other plans instead</button><button class="btn" data-ob="redo">Change my answers</button></div>
  </div>`;
}
async function previewClick(e) {
  const b = e.target.closest("[data-ob]"); if (!b) return true;
  const k = b.dataset.ob;
  if (k === "redo") { O.preview = false; O.step = 0; draw(); return true; }
  if (k === "other") { O.preview = false; O.done("own"); return true; }
  if (k === "use") {
    b.disabled = true; const { rows, routine } = toRows(O.plan);
    await db.doc("program/targets").set({ rows, updated: new Date().toISOString() });
    await db.doc("program/routine").set({ ...routine, updated: new Date().toISOString() });
    O.preview = false; O.done("plan");
  }
  return true;
}
export function toRows(p) {
  const rows = [];
  p.w.forEach(w => w.xs.forEach(([exercise, target, load, iv], i) => rows.push({ session: w.n, exercise, order: i + 1, target, load: load || "", note: "", next: false, due: "", ...(iv ? { iv } : {}) })));
  const rot = p.w.map(w => w.n); rows.forEach(r => r.next = r.session === rot[0]);
  return { rows, routine: { rot, days: Object.fromEntries(p.w.map(w => [w.n, w.d])) } };
}

/* ---------- the generator ---------- */
// Candidates per movement slot, best first. need = equipment keys all required ([] = bodyweight).
// kind: c = main compound, a = accessory, b = bodyweight, t = timed hold. r = starting-load ratio of bodyweight (per hand for dumbbells).
const X = (n, need, kind, r) => ({ n, need, kind, r });
const SLOTS = {
  squat: [X("Barbell Squat", ["bb"], "c", .6), X("Hack Squat", ["mach"], "c"), X("Leg Press", ["mach"], "c"), X("Goblet Squat", ["db"], "a", .2), X("Goblet Squat", ["kb"], "a", .2), X("Bulgarian Split Squat", [], "b"), X("Bodyweight Squat", [], "b")],
  dead: [X("Deadlift", ["bb"], "c", .8), X("Trap Bar Deadlift", ["mach"], "c"), X("Dumbbell Romanian Deadlift", ["db"], "a", .25), X("Kettlebell Swing", ["kb"], "a"), X("Single-Leg Romanian Deadlift", [], "b")],
  hinge: [X("Romanian Deadlift", ["bb"], "c", .6), X("Dumbbell Romanian Deadlift", ["db"], "a", .25), X("Cable Pull-Through", ["cable"], "a"), X("Kettlebell Swing", ["kb"], "a"), X("Band Good Morning", ["band"], "a"), X("Single-Leg Romanian Deadlift", [], "b")],
  hpush: [X("Bench Press", ["bb", "bench"], "c", .5), X("Dumbbell Bench Press", ["db", "bench"], "c", .2), X("Machine Chest Press", ["mach"], "c"), X("Dumbbell Floor Press", ["db"], "a", .18), X("Dips", ["dip"], "b"), X("Push-Up", [], "b"), X("Incline Push-Up", [], "b")],
  incline: [X("Incline Dumbbell Press", ["db", "bench"], "c", .16), X("Incline Bench Press", ["bb", "bench"], "c", .4), X("Cable Crossover", ["cable"], "a"), X("Dips", ["dip"], "b"), X("Band Chest Press", ["band"], "a"), X("Decline Push-Up", [], "b")],
  vpush: [X("Overhead Press", ["bb"], "c", .35), X("Seated Dumbbell Press", ["db"], "c", .14), X("Machine Shoulder Press", ["mach"], "c"), X("Kettlebell Press", ["kb"], "a"), X("Band Overhead Press", ["band"], "a"), X("Pike Push-Up", [], "b")],
  hpull: [X("Bent Over Row", ["bb"], "c", .45), X("Seated Cable Row", ["cable"], "c"), X("Chest-Supported Dumbbell Row", ["db", "bench"], "c", .2), X("Dumbbell Row", ["db"], "a", .22), X("Kettlebell Row", ["kb"], "a"), X("Inverted Row", ["bar"], "b"), X("Band Row", ["band"], "a"), X("Table Row", ["home"], "b")],
  vpull: [X("Pull-Up", ["bar"], "b"), X("Lat Pulldown", ["cable"], "c"), X("Band-Assisted Pull-Up", ["bar", "band"], "b"), X("Band Pulldown", ["band"], "a"), X("Dumbbell Pullover", ["db"], "a", .12), X("Doorframe Row", ["home"], "b")],
  lunge: [X("Dumbbell Walking Lunge", ["db"], "a", .12), X("Barbell Reverse Lunge", ["bb"], "a", .3), X("Step-Up", [], "b"), X("Reverse Lunge", [], "b")],
  quad: [X("Leg Extension", ["mach"], "a"), X("Cable Split Squat", ["cable"], "a"), X("Sissy Squat", [], "b"), X("Wall Sit", [], "t")],
  ham: [X("Leg Curl", ["mach"], "a"), X("Nordic Curl", [], "b"), X("Slider Leg Curl", [], "b")],
  glute: [X("Hip Thrust", ["bb", "bench"], "c", .6), X("Dumbbell Hip Thrust", ["db", "bench"], "a", .2), X("Single-Leg Glute Bridge", [], "b")],
  calf: [X("Standing Calf Raise", ["mach"], "a"), X("Dumbbell Calf Raise", ["db"], "a"), X("Single-Leg Calf Raise", [], "b")],
  biceps: [X("Barbell Curl", ["bb"], "a"), X("Dumbbell Curl", ["db"], "a"), X("Cable Curl", ["cable"], "a"), X("Chin-Up", ["bar"], "b"), X("Band Curl", ["band"], "a")],
  triceps: [X("Triceps Pushdown", ["cable"], "a"), X("Overhead Dumbbell Extension", ["db"], "a"), X("Dips", ["dip"], "b"), X("Band Pushdown", ["band"], "a"), X("Diamond Push-Up", [], "b")],
  lateral: [X("Lateral Raise", ["db"], "a"), X("Cable Lateral Raise", ["cable"], "a"), X("Band Lateral Raise", ["band"], "a")],
  rear: [X("Face Pull", ["cable"], "a"), X("Band Pull-Apart", ["band"], "a"), X("Rear Delt Fly", ["db"], "a"), X("Prone Y-Raise", [], "b")],
  core: [X("Hanging Leg Raise", ["bar"], "b"), X("Cable Crunch", ["cable"], "a"), X("Ab Wheel Rollout", [], "b"), X("Plank", [], "t"), X("Pallof Press", ["cable"], "a"), X("Band Pallof Press", ["band"], "a"), X("Bird Dog", [], "b"), X("Side Plank", [], "t")],
  fin: [X("Kettlebell Swing", ["kb"], "f"), X("Rowing Machine Intervals", ["mach"], "f"), X("Burpee Intervals", [], "f")],
};
// Workouts as slot lists, most important first; trimmed to fit the session length. "slot:1" = the second-best option.
const TPL = {
  "Full Body A": ["squat", "hpush", "hpull", "vpush", "hinge", "lateral", "core"],
  "Full Body B": ["dead", "vpull", "incline", "lunge", "triceps", "biceps", "calf"],
  "Full Body C": ["squat:1", "hpush:1", "hpull:1", "glute", "rear", "biceps:1", "core:1"],
  "Upper A": ["hpush", "hpull", "vpush", "vpull", "lateral", "biceps", "triceps"],
  "Lower A": ["squat", "hinge", "quad", "ham", "calf", "core", "glute"],
  "Upper B": ["incline", "vpull", "hpull:1", "vpush:1", "rear", "triceps:1", "biceps:1"],
  "Lower B": ["dead", "lunge", "glute", "ham", "quad", "calf", "core:1"],
  "Push": ["hpush", "vpush", "incline", "lateral", "triceps", "triceps:1", "lateral:1"],
  "Pull": ["vpull", "hpull", "hpull:1", "rear", "biceps", "biceps:1", "core"],
  "Legs": ["squat", "hinge", "lunge", "quad", "ham", "calf", "core:1"],
  "Push B": ["vpush", "incline", "hpush:1", "lateral", "triceps:1", "triceps", "rear"],
  "Pull B": ["dead", "vpull:1", "hpull", "rear", "biceps:1", "biceps", "core:1"],
  "Legs B": ["squat:1", "glute", "lunge", "ham", "quad", "calf", "core"],
};
const SPLITS = {
  2: ["Full Body (2 days)", ["Full Body A", "Full Body B"], [1, 4]],
  3: ["Full Body (3 days)", ["Full Body A", "Full Body B", "Full Body C"], [1, 3, 5]],
  "3x": ["Push / Pull / Legs (3 days)", ["Push", "Pull", "Legs"], [1, 3, 5]],
  4: ["Upper / Lower (4 days)", ["Upper A", "Lower A", "Upper B", "Lower B"], [1, 2, 4, 5]],
  5: ["Upper / Lower + Push / Pull / Legs (5 days)", ["Upper A", "Lower A", "Push", "Pull", "Legs"], [1, 2, 4, 5, 6]],
  1: ["Full Body (1 day)", ["Full Body A"], [2]],
  6: ["Push / Pull / Legs (6 days)", ["Push", "Pull", "Legs", "Push B", "Pull B", "Legs B"], [1, 2, 3, 4, 5, 6]],
};
const PER = { 30: 4, 45: 5, 60: 6, 75: 7 };

// Not advised in pregnancy: heavy hinging, high-impact, crunch-type core and balance-heavy moves; lying flat on the back from the 2nd trimester
const PREG_NO = /^(Deadlift|Trap Bar Deadlift|Barbell Squat|Hanging Leg Raise|Cable Crunch|Ab Wheel Rollout|Nordic Curl|Sissy Squat|Pull-Up|Burpee Intervals|Single-Leg Romanian Deadlift|Bulgarian Split Squat|Pike Push-Up|Decline Push-Up|Dips)$/;
const SUPINE = /^(Bench Press|Dumbbell Bench Press|Dumbbell Floor Press|Hip Thrust|Dumbbell Hip Thrust|Single-Leg Glute Bridge|Dumbbell Pullover|Chest-Supported Dumbbell Row|Plank)$/;
const HARD = /^(Pull-Up|Chin-Up|Dips|Pike Push-Up|Hanging Leg Raise|Ab Wheel Rollout|Sissy Squat|Single-Leg Romanian Deadlift|Bulgarian Split Squat|Inverted Row)$/;
const LATE = /Lunge|Step-Up|Split Squat|^Push-Up$|^Diamond Push-Up$|^Table Row$/;
/* ---------- pregnancy and postpartum: dedicated prenatal exercises ---------- */
// t: which stages allow it (1, 2, 3 = trimesters, p = postpartum). Ordered best first.
const PX = (n, need, t, kind = "a", r) => ({ n, need, t, kind, r });
const PRE = {
  breath: [PX("Diaphragmatic Breathing + Pelvic Floor Lifts", [], "123p", "br")],
  squat: [PX("Goblet Squat", ["db"], "12p", "a", .12), PX("Goblet Squat", ["kb"], "12p"), PX("Box Squat to Bench", ["bench"], "123p", "b"), PX("Sumo Squat to Chair", [], "123p", "b"), PX("Sit-to-Stand", [], "3p", "b")],
  push: [PX("Standing Cable Chest Press", ["cable"], "123"), PX("Incline Dumbbell Press", ["db", "bench"], "1p", "a", .1), PX("Band Chest Press", ["band"], "123p"), PX("Incline Push-Up", [], "12p", "b"), PX("Wall Push-Up", [], "123p", "b")],
  pull: [PX("Seated Cable Row", ["cable"], "123p"), PX("Band Row", ["band"], "123p"), PX("Supported Single-Arm Dumbbell Row", ["db", "bench"], "123p", "a", .1), PX("Lat Pulldown", ["cable"], "123p"), PX("Band Pull-Apart", ["band"], "123p"), PX("Doorframe Row", [], "123p", "b")],
  glute: [PX("Glute Bridge", [], "1p", "b"), PX("Standing Cable Kickback", ["cable"], "123"), PX("Standing Band Hip Abduction", ["band"], "123p"), PX("Side-Lying Clamshell", [], "123p", "b"), PX("Quadruped Hip Extension", [], "123p", "b")],
  hinge: [PX("Light Dumbbell Romanian Deadlift", ["db"], "12p", "a", .1), PX("Band Pull-Through", ["band"], "12p"), PX("Quadruped Hip Extension", [], "123p", "b"), PX("Side-Lying Leg Lift", [], "23p", "b")],
  single: [PX("Low Step-Up (hold support)", [], "12p", "b"), PX("Supported Split Squat", [], "12p", "b"), PX("Side-Lying Leg Lift", [], "3", "b")],
  shoulder: [PX("Seated Dumbbell Shoulder Press", ["db"], "123p", "a", .07), PX("Face Pull", ["cable"], "123p"), PX("Band Face Pull", ["band"], "123p"), PX("Light Lateral Raise", ["db"], "123p")],
  core: [PX("Bird Dog", [], "123p", "b"), PX("Pallof Press", ["cable"], "123p"), PX("Band Pallof Press", ["band"], "123p"), PX("Dead Bug", [], "1p", "b"), PX("Modified Side Plank (knees)", [], "12", "h")],
  core2: [PX("Pallof Press", ["cable"], "123p"), PX("Band Pallof Press", ["band"], "123p"), PX("Standing Pelvic Tilts", [], "23", "b"), PX("Modified Side Plank (knees)", [], "12", "h"), PX("Heel Slides", [], "p", "b"), PX("Bird Dog", [], "123p", "b")],
  carry: [PX("Suitcase Carry", ["db"], "12p", "c", .15), PX("Suitcase Carry", ["kb"], "12p", "c"), PX("Standing Calf Raise", [], "123p", "b")],
  mob: [PX("Cat-Cow", [], "123p", "m"), PX("Birth Ball Hip Circles", [], "23", "m"), PX("Supported Deep Squat Hold", [], "3", "h"), PX("Thread the Needle", [], "123p", "m"), PX("Hip Flexor Stretch (half kneeling)", [], "12p", "m")],
};
const PTPL = {
  "Prenatal Strength A": ["breath", "squat", "push", "pull", "glute", "core", "shoulder"],
  "Prenatal Strength B": ["breath", "single", "pull", "shoulder", "hinge", "core2", "carry"],
  "Prenatal Mobility & Core": ["breath", "mob", "core", "mob", "glute", "core2", "mob"],
};
function recommendPreg(p) {
  const st = p.trimester || "2", days = Math.min(4, Math.max(2, p.days || 3)), per = Math.min(6, PER[p.minutes] || 5);
  const names = { 2: ["Prenatal Strength A", "Prenatal Strength B"], 3: ["Prenatal Strength A", "Prenatal Mobility & Core", "Prenatal Strength B"], 4: ["Prenatal Strength A", "Prenatal Mobility & Core", "Prenatal Strength B", "Prenatal Mobility & Core"] }[days];
  const wd = { 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 6] }[days];
  const eq = new Set([...(p.equipment || []), "home"]), bw = p.weight_kg;
  const ok = c => c.t.includes(st) && c.need.every(k => eq.has(k));
  const target = c => ({ br: "1 × 8–10", b: st === "3" ? "2 × 8–12" : "2 × 10–15", h: "2 × 15–30", m: "1 × 6–10", c: "3 × 20–30" }[c.kind] || (st === "3" ? "2 × 10–12" : "3 × 10–12"));
  const load = c => c.r && bw ? String(Math.max(2, Math.round(bw * c.r / 2) * 2)) : c.kind === "a" || c.kind === "c" ? "" : "BW";
  const seen = {};
  const w = names.map((n, i) => {
    const used = new Set(), xs = [], k = n + (seen[n] = (seen[n] || 0) + 1);
    for (const slot of PTPL[n]) {
      if (xs.length >= per) break;
      const c = PRE[slot].filter(ok).find(c => !used.has(c.n)); if (!c) continue;
      used.add(c.n); xs.push([c.n, target(c), load(c)]);
    }
    const nm = (st === "p" ? n.replace("Prenatal", "Postpartum") : n) + (seen[n] > 1 ? " 2" : "");
    return { n: nm, d: wd[i], xs };
  });
  const stage = { 1: "first trimester", 2: "second trimester", 3: "third trimester", p: "postpartum" }[st];
  const why = st === "p"
    ? "A gentle postpartum rebuild: breathing and pelvic floor work first, then glutes, back and core with no crunches or sit-ups. Start only once you've been cleared (usually around 6 weeks), and ask a women's health physio to check for abdominal separation before adding load."
    : `Built for your ${stage}: every session opens with breathing and pelvic floor work, then light strength for legs, back, glutes and posture, with anti-rotation core instead of crunches.${st !== "1" ? " Nothing has you lying flat on your back." : ""}${st === "3" ? " Moves are standing or supported, with hip mobility and supported deep squats to help prepare for labour." : ""} Keep it light (you should be able to talk), stop with 2–3 reps in reserve, and keep weights steady rather than chasing increases.${(p.days || 3) > 4 ? " Training is capped at 4 days a week; walk or swim on the others." : ""} Check with your doctor or midwife before starting, and stop if you feel pain, dizziness, bleeding, fluid loss or shortness of breath.`;
  return { name: st === "p" ? "Postpartum Rebuild" : `Prenatal Strength (${stage})`, why, w, loads: false };
}
export function recommend(p) {
  if ((p.goal || "") === "preg") return recommendPreg(p);
  const goal = p.goal || "muscle", preg = goal === "preg", tri = p.trimester;
  let days = Math.min(6, Math.max(2, p.days || 3)); const asked = days;
  const exp = p.experience || "new", eq = new Set([...(p.equipment || []), ...(p.location === "home" ? ["home"] : [])]);
  // Cardio days: run-and-lift always gets at least one; overall fitness turns days 5–6 into cardio rather than more lifting
  const cardioDays = goal === "hybrid" ? (asked >= 4 ? 2 : 1) : goal === "fit" && asked >= 5 ? asked - 4 : 0;
  days = Math.max(1, asked - cardioDays);
  const capped = days === 6 && exp === "new";
  // 3 days is always full body: each muscle three times a week beats a once-a-week Push / Pull / Legs
  const key = capped ? 4 : days;
  const [name, wos, wd] = SPLITS[key];
  // Session time: fill exercises until the chosen minutes are used (warm-up included), with rest sized to the goal
  const budget = (+p.minutes || 45) - 6;
  const bw = p.weight_kg, sexF = p.sex === "f" ? .65 : p.sex === "x" ? .8 : 1, expF = { new: 1, mid: 1.35, adv: 1.7 }[exp];
  const ageF = !p.age ? 1 : p.age >= 65 ? .75 : p.age >= 55 ? .85 : p.age >= 45 ? .93 : p.age < 18 ? .85 : 1;
  const goalF = { strength: 1.1, fat: .9, fit: .9, hybrid: .95, preg: .6 }[goal] || 1;
  const has = c => c.need.every(k => eq.has(k)) && (!preg || (!PREG_NO.test(c.n) && !(tri !== "1" && tri !== "post" && SUPINE.test(c.n)) && !(tri === "3" && LATE.test(c.n))));
  const round = (v, step) => Math.max(step, Math.round(v / step) * step);
  const target = (c, slot, first) => {
    if (c.kind === "f") return goal === "fat" ? "6 × 30s on / 30s off" : "5 × 20s on / 40s off";
    if (c.kind === "t") return preg ? "3 × 20–30" : "3 × 30–60";
    if (preg) return c.kind === "a" || c.kind === "b" ? "2 × 12–15" : "3 × 10–12";
    if (c.kind === "b") { if (/Nordic/.test(c.n)) return "3 × 3–6";
      if (HARD.test(c.n)) return goal === "strength" ? "4 × 4–8" : exp === "new" ? "3 × 3–8" : goal === "fat" ? "3 × 6–12" : "3 × 5–10";
      return goal === "strength" ? "3 × 8–12" : goal === "fat" ? "3 × 12–20" : exp === "new" ? "3 × 6–12" : "3 × 8–15"; }
    if (c.kind === "c") {
      if (goal === "strength") return first && c.need.includes("bb") ? (exp === "new" ? "3 × 5" : "5 × 3–5") : first ? "4 × 5–8" : slot === "dead" ? "3 × 3–5" : "3 × 4–6";
      if (goal === "fat" || goal === "fit") return slot === "dead" ? "3 × 5–8" : first ? "3 × 8–12" : "3 × 10–12";
      if (goal === "hybrid") return slot === "dead" ? "3 × 3–5" : "3 × 5–8";
      if (slot === "dead") return exp === "new" ? "2 × 5–8" : "3 × 3–6";
      if (exp === "adv" && first) return "4 × 4–6";
      return exp === "new" ? "3 × 8–12" : first ? "4 × 6–8" : "3 × 6–10";
    }
    if (goal === "strength") return "2 × 8–12";
    if (goal === "fat") return "3 × 12–15";
    return exp === "new" || goal === "fit" ? "2 × 10–15" : "3 × 10–15";
  };
  const load = c => {
    if (c.kind === "b" || c.kind === "t" || c.kind === "f") return c.n.includes("Band") || c.kind === "f" ? "" : "BW";
    if (!c.r || !bw) return "";
    const perHand = c.need.includes("db") || c.n.startsWith("Goblet");
    return String(round(bw * c.r * sexF * expF * goalF * ageF, perHand ? 2 : 2.5));
  };
  // Muscle focus: on workouts that train it, its exercises move up front, get an extra exercise and one more set each
  const FOC = { chest: ["hpush", "incline", "hpush:1"], back: ["vpull", "hpull", "hpull:1"], shoulders: ["vpush", "lateral", "rear", "lateral:1"], arms: ["biceps", "triceps", "biceps:1", "triceps:1"], legs: ["squat", "quad", "ham", "lunge", "calf"], glutes: ["glute", "hinge", "lunge", "glute:1"] }[p.focus] || null;
  const order = n => { const base = TPL[n]; if (!FOC) return base; const hit = base.filter(x => FOC.includes(x.split(":")[0]) || FOC.includes(x)); if (!hit.length) return base; const extra = FOC.find(x => !base.includes(x)); const f = [...hit, ...(extra ? [extra] : [])], at = /arms|shoulders/.test(p.focus) ? 2 : 1, head = base.slice(0, at).filter(x => !f.includes(x)); // small muscles go after the first two big lifts
    return [...head, ...f, ...base.filter(x => !f.includes(x) && !head.includes(x))]; };
  const isFoc = s => FOC && FOC.some(f => f.split(":")[0] === s.split(":")[0]);
  // Minutes per exercise: sets × (work + rest). Rest: strength compounds ~3 min, muscle 2, fat-loss 1, accessories 1–1.5
  const restOf = c => c.kind === "c" ? ({ strength: 3, muscle: 2.25, hybrid: 2, fit: 1.75, fat: 1.25 }[goal] || 2) : c.kind === "t" ? 1 : ({ strength: 1.5, fat: .9 }[goal] || 1.25);
  const mins = (c, tg) => c.kind === "f" ? 7 : (+(String(tg).match(/^(\d+)/) || [])[1] || 3) * (restOf(c) + .75) + (c.kind === "c" ? 1.5 : .5);
  const finCost = goal === "fat" ? 7 : 0, room = budget - finCost;
  const w = wos.map((n, i) => {
    const used = new Set(), xs = []; let spent = 0;
    for (const s of order(n)) {
      const [slot, alt] = s.split(":"); let opts = SLOTS[slot].filter(has).filter(c => !used.has(c.n));
      if (goal === "strength") opts = opts.filter(c => c.n !== "Sissy Squat");
      if (slot === "vpull" && exp === "new") opts = [...opts.filter(c => c.kind !== "b"), ...opts.filter(c => c.kind === "b")]; // pulldown before pull-ups for beginners
      const c = opts[+alt || 0] || opts[0]; if (!c) continue;
      let tg = target(c, slot, xs.length === 0); if (isFoc(s) && c.kind !== "t") tg = tg.replace(/^(\d+)/, m => String(Math.min(5, +m + 1)));
      if (spent + mins(c, tg) > room) { const two = tg.replace(/^\d+/, "2"); if (spent + mins(c, two) <= room || xs.length < 3) tg = two; else continue; }
      used.add(c.n); xs.push([c.n, tg, load(c), c]); spent += mins(c, tg);
    }
    // Time left over (few exercises fit the equipment): add sets, main lifts first, up to 5 each
    for (let k = 0; k < 12 && spent < room * .8; k++) { const e = xs.find(e => +e[1][0] < 5 && spent + mins(e[3], "1") <= room && e[3].kind !== "t" && !/Deadlift$/.test(e[0])); if (!e) break; spent -= mins(e[3], e[1]); e[1] = e[1].replace(/^\d+/, m => +m + 1); spent += mins(e[3], e[1]); }
    xs.forEach(e => e.length = 3);
    if (goal === "fat") { const f = SLOTS.fin.filter(has)[0]; if (f) { xs.push([f.n, target(f), ""]); } }
    return { n, d: wd[i], xs };
  });
  const PLACE = { gym: "at the gym", homegym: "in your home gym", street: "at the street gym", home: "at home" };
  const freq = /Full Body/.test(name) ? ({ 1: "once", 2: "twice", 3: "three times" }[key]) : "twice";
  const dayNote = capped ? "4 days is a better start than 6, so this uses Upper / Lower (add days later). " : cardioDays ? `Of your ${asked} days, ${days === 1 ? "1 is" : days + " are"} lifting and ${cardioDays} ${cardioDays === 1 ? "is" : "are"} cardio${goal === "fit" ? ": past 4 lifting days, cardio does more for overall fitness than extra lifting" : ""}. ` : "";
  const GW = { muscle: "To build muscle, sets sit in the 6–15 rep range where growth happens" + (FOC ? `, and your ${p.focus} get priority: trained early in the session with an extra exercise and an extra set` : ""), strength: "To get stronger, the big lifts come first with heavy, low-rep sets, longer rests and fewer extras", fat: "To lose fat while keeping muscle, sets run a little higher in reps and each session ends with a short conditioning finisher", fit: "For overall fitness, this keeps sessions balanced and moderate" + (cardioDays ? ", with cardio days that build up 5 minutes at a time" : ""), hybrid: `To run and lift, lifting stays at moderate reps and lower volume so your legs stay fresh for running, and runs build up 5 minutes at a time`, preg: "For pregnancy, loads are kept light (stop with 2–3 reps still in the tank), heavy hinging, crunches and high-impact moves are left out" + (tri === "2" || tri === "3" ? ", nothing has you lying flat on your back" : "") + (tri === "3" ? ", and lunges are swapped for steadier moves" : "") };
  const why = `${GW[goal]}. ${dayNote}${preg && asked > days ? "It caps training at 4 days a week to leave room for rest. " : ""}It trains every muscle ${freq} a week in about ${p.minutes || 45} minutes, ${eq.size && !(eq.size === 1 && eq.has("home")) ? "using what you have " + (PLACE[p.location] || "") : "using only your bodyweight"}.${p.age >= 50 && !preg ? " Starting weights are set a little lighter for your age; spend an extra few minutes warming up." : ""}${p.age && p.age < 18 ? " Starting weights are kept light: focus on technique before load, ideally with a coach." : ""}${preg ? " Check with your doctor or midwife before starting, and stop if anything feels wrong (pain, dizziness, bleeding or shortness of breath)." : ""}`;
  // Run-and-lift: cardio sessions on the days lifting leaves free
  if (cardioDays) { const used = new Set(w.map(x => x.d)), free = [3, 6, 0, 2, 4, 1, 5].filter(d => !used.has(d)), m = Math.max(20, Math.min(40, (+p.minutes || 45) - 15)), run = !(goal === "fit" && p.location === "gym");
    const easy = run ? ["Easy Run", [["Running", "1 × " + m, ""]]] : ["Easy Cardio", [["Rowing Machine", "1 × " + m, ""]]];
    const C = goal === "hybrid" ? [easy, ["Intervals", [(() => { const iv = ivFresh(exp === "new" ? "c25k" : "tenk"); return ["Interval Run", "1 × " + ivMin(iv), "", iv]; })()]]] : [easy, [easy[0] + " 2", easy[1]]];
    C.slice(0, cardioDays).forEach(([n, xs], i) => w.push({ n, d: free[i], xs })); }
  return { name: name + (cardioDays ? ` + ${cardioDays} cardio` : ""), why, w, loads: !!bw && w.some(x => x.xs.some(e => /^\d/.test(e[2]))) };
}
