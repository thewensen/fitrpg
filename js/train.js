// Train — native Brain OS app (part 1: Today logger, rest timer, run day, weekly quests).
// Same database as Iron Ledger: sessions/<date>_<Session>, runs/<id>, program/targets. Logic ported 1:1.
import { esc, toast, getDb, hasMcp } from "./core.js";
import { EXLIB } from "./exlib.js";
import { infoBtn } from "./exinfo.js";
import { phases as ivPhases, weekText, totalMin, words as ivWords } from "./intervals.js";

const MESO_START = new Date("2026-10-26T00:00:00");
// Routine: editable in the Program tab (program/routine). These are the defaults until one is saved.
const ROT = ["Upper A", "Lower B", "Upper B", "Lower A"];
const DAYS = { "Upper A": 1, "Lower B": 2, "Upper B": 4, "Lower A": 5 };
let DELOAD_UNTIL = null;
function applyRoutine(r) { DELOAD_UNTIL = r && r.deloadUntil || null; if (!r || !Array.isArray(r.rot) || !r.rot.length) return; ROT.length = 0; ROT.push(...r.rot); for (const k of Object.keys(DAYS)) delete DAYS[k]; Object.assign(DAYS, r.days || {}); }
const RUN_DAYS = [3, 6];
const PLAN = { 1: [8, 60, 120], 2: [6, 120, 120], 3: [5, 180, 120], 4: [4, 240, 120], 5: [3, 360, 120], 6: [3, 360, 120], 7: [2, 600, 120], 8: [1, 1200, 0] };
const MUSCLE = { "Barbell squat": "Quads", "Romanian deadlift": "Hamstrings", "Smith standing calf raise": "Calves", "Cable crunch": "Abs", "Overhead cable triceps extension": "Triceps", "Bayesian cable curl": "Biceps", "Barbell bench press": "Chest", "Incline barbell bench press": "Chest", "Pull-ups": "Back", "Overhead press": "Shoulders", "Single-arm cable row": "Back", "Seated cable row": "Back", "Cable lateral raise": "Side delts", "Cable reverse fly": "Rear delts", "Cable crossover fly": "Chest", "Conventional deadlift": "Hamstrings" };
const LIFTS0 = ["Barbell squat", "Barbell bench press", "Incline barbell bench press", "Overhead press", "Romanian deadlift", "Pull-ups"], LIFTS = [...LIFTS0];
// Main lifts: the owner's fixed list, or the compound lifts in the user's own program
function setLifts() { LIFTS.length = 0; if (!PROF) return LIFTS.push(...LIFTS0); const rows = (D.targets && D.targets.rows) || []; LIFTS.push(...[...new Set(rows.sort((a, b) => (a.order || 0) - (b.order || 0)).map(r => r.exercise))].filter(e => COMPOUND(e)).slice(0, 6)); }
const LIBM = {}, LIBB = {}, LIBC = {}; EXLIB.forEach(x => { LIBM[x[0]] = x[1]; if (x[2] === "Bodyweight") LIBB[x[0]] = 1; if (x[3] === "C" || x[2] === "Cardio") LIBC[x[0]] = 1; });
// Cardio exercises are logged as minutes (+ optional km), not weight x reps
const CARDIO = ex => !!LIBC[ex] || /^(running|run\b|treadmill|interval run|walking|incline walk|cycling|stationary bike|assault bike|rowing machine|rower|stair climber|elliptical|swimming|jump rope|hiking)/i.test(ex);
const MYGYM = ["Barbell", "Cable", "Bodyweight", "Machine", "Dumbbell", "EZ bar", "Other"];
let RESTL = {}; try { RESTL = JSON.parse(localStorage.getItem("il-rest") || "{}"); } catch { }
// Rest: what you've set yourself for this exercise, else by lift type and goal
const REST = ex => {
  if (RESTL[ex]) return RESTL[ex];
  if (!PROF) return /squat|bench/i.test(ex) ? 180 : /overhead press|pull-up/i.test(ex) ? 150 : /romanian|row|deadlift/i.test(ex) ? 120 : 90;
  const g = PROF.goal, big = /squat|deadlift|bench|hip thrust|leg press/i.test(ex) && COMPOUND(ex), comp = COMPOUND(ex);
  let s = big ? 150 : comp ? 120 : BW(ex) ? 60 : 75;
  if (g === "strength") s += comp ? 45 : 0; if (g === "fat") s = Math.round(s * .6 / 15) * 15; if (g === "preg") s = Math.max(90, s);
  return s;
};
// Weight jumps: owner keeps 5 kg; new users get jumps sized to the lift (dumbbells per hand)
const STEP = ex => { if (!PROF || !ex) return 5; const n = String(ex); if (/dumbbell|goblet|lateral|curl|fly|raise|kettlebell/i.test(n)) return 2; if (/deadlift|squat|leg press|hip thrust|hack/i.test(n) && !/split|goblet|dumbbell/i.test(n)) return PROF.goal === "strength" && /deadlift/i.test(n) ? 5 : 2.5; return /bench|overhead|row|press|pulldown/i.test(n) ? 2.5 : 2.5; };
// Bodyweight ladders: hit the top of the range on every set and you move to the next, harder move
const LADDERS = [["Wall Push-Up", "Incline Push-Up", "Push-Up", "Decline Push-Up", "Archer Push-Up"], ["Doorframe Row", "Table Row", "Inverted Row", "Feet-Elevated Inverted Row"], ["Band-Assisted Pull-Up", "Pull-Up"], ["Bodyweight Squat", "Reverse Lunge", "Bulgarian Split Squat", "Assisted Pistol Squat"], ["Glute Bridge", "Single-Leg Glute Bridge", "Single-Leg Hip Thrust"], ["Slider Leg Curl", "Nordic Curl"], ["Pike Push-Up", "Elevated Pike Push-Up", "Wall Handstand Push-Up"], ["Bench Dip", "Dips"], ["Dead Bug", "Hanging Knee Raise", "Hanging Leg Raise"], ["Step-Up", "Bulgarian Split Squat"], ["Single-Leg Calf Raise"], ["Sissy Squat"]];
const LADDER_SET = new Set(LADDERS.flat());
const nextRung = ex => { for (const l of LADDERS) { const i = l.indexOf(ex); if (i >= 0 && i < l.length - 1) return l[i + 1]; } return null; };
// Per-goal progression rules
const GOALRULES = () => ({ muscle: { stall: 3, reset: .9 }, strength: { stall: 3, reset: .95 }, fat: { stall: 5, reset: .95 }, hybrid: { stall: 4, reset: .9 }, fit: { stall: 3, reset: .9 } }[PROF && PROF.goal] || { stall: 3, reset: .9 });
Object.assign(MUSCLE, { "Dips": "Chest", "Chin-ups": "Back", "Hanging knee raise": "Abs", "Standing Smith overhead press": "Shoulders", "Smith squat": "Quads", "Cable pull-through": "Glutes", "Cable standing leg curl": "Hamstrings", "Cable rope hammer curl": "Biceps", "Cable rope pushdown": "Triceps", "Cable hip abduction": "Glutes", "Low-to-high cable fly": "Chest" });
const BW = ex => !CARDIO(ex) && (/pull-up|chin-up|^dips$|knee raise/i.test(ex) || !!LIBB[ex] || LADDER_SET.has(ex));
const COMPOUND = ex => /squat|bench|press|pull-up|romanian|deadlift|row/i.test(ex) && !/triceps/i.test(ex);
const muscleOf = ex => CARDIO(ex) ? "Cardio" : MUSCLE[ex] || LIBM[ex] || "Other";
const e1 = s => s.bodyweight ? s.reps : s.load_kg * (1 + s.reps / 30);
const iso = d => { const z = new Date(d); z.setMinutes(z.getMinutes() - z.getTimezoneOffset()); return z.toISOString().slice(0, 10); };
const today = () => iso(new Date());
// Profile from onboarding. Users with one get a plan built from their own answers; the original owner (no profile) keeps his 26-week program setup.
let PROF = null;
const GEN = () => !!PROF;
const RUNNER = () => !GEN() || D.runs.length > 0; // new users do cardio as exercises in their program
const startDate = () => { const f = D.sessions.map(x => x.date).sort()[0]; return new Date((f || (PROF && PROF.updated || "").slice(0, 10) || today()) + "T00:00:00"); };
const mondayStart = d => { const z = new Date(d); z.setDate(z.getDate() - ((z.getDay() + 6) % 7)); return z; };
const weekOf = ds => Math.floor((new Date(ds + "T00:00:00") - (GEN() ? mondayStart(startDate()) : MESO_START)) / 864e5 / 7) + 1;
const mondayOf = ds => { const d = new Date(ds + "T00:00:00"); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const sid = (date, s) => date + "_" + s.replace(/\s+/g, "");
const parseLoad = t => { const m = String(t || "").match(/[\d.]+/); return m ? +m[0] : 0; };
/* Warm-ups: general per day type + ramp sets per exercise (bar 15 kg, 5 kg jumps). */
const r5 = x => Math.max(15, Math.round(x / 5) * 5);
function warmSets(ex, L) {
  if (/^(Barbell bench press|Barbell squat|Overhead press)$/.test(ex) && L > 20) return [[15, 10], [r5(L * .5), 5], [r5(L * .7), 3], [r5(L * .85), 1]];
  if (/^Romanian deadlift$/.test(ex) && L > 20) return [[r5(L * .4), 8], [r5(L * .65), 5], [r5(L * .85), 2]];
  if (/Smith (overhead press|squat)/.test(ex) && L > 0) return [[r5(L * .5), 8], [r5(L * .75), 3]];
  if (/row|pull-through|leg curl/i.test(ex) && L > 0) return [[Math.max(5, Math.round(L * .5 / 5) * 5), 10]];
  if (/^(Pull-ups|Chin-ups|Dips)$/.test(ex)) return "1 easy set of 3–5 reps";
  return null;
}
function warmHTML(ex, L) {
  const w = warmSets(ex, L); if (!w) return "";
  const txt = typeof w === "string" ? w : w.reduce((o, x) => (x[0] < L && (!o.length || x[0] > o[o.length - 1][0]) ? o.concat([x]) : o), []).map(([kg, r]) => `${kg}×${r}`).join(" · ");
  return txt ? `<div class="note" style="margin:6px 0 2px"><b>Warm-up:</b> ${esc(txt)}${typeof w === "string" ? "" : " · then work sets"}</div>` : "";
}
const GENWU = {
  Upper: "3 min: arm circles · band pull-aparts ×15 · band dislocates ×10 · scap pull-ups ×5",
  Lower: "3 min: leg swings ×10/side · bodyweight squats ×10 · glute bridges ×10 · band side-steps ×10/side (knee)",
};
// The coach's call for an exercise: go up, same weight + beat reps, reset lighter, hold, or first time
function callOf(t, ex) {
  if (t.iv) return t.call === "up" ? { c: "up", badge: "▲ week " + t.iv.wk, why: "You finished every round last time, so you're up a week." } : t.call === "same" ? { c: "same", badge: "= repeat week", why: "Not every round was finished last time. Same week again; finish them all to move up." } : t.call === "done" ? { c: "up", badge: "★ plan done", why: "You've completed the whole plan. Pick a new preset in Program, or keep repeating the last week." } : { c: "cardio", badge: "♥ intervals", why: `Week ${t.iv.wk} of ${t.iv.plan.length}. Finish every round to move up a week.` };
  if (CARDIO(ex)) { const m = String(t.note || "").match(/^Last: (.+)$/); return { c: "cardio", badge: "♥ cardio", why: m ? `Last time: ${m[1]}. Go a little longer or a little faster.` : "Steady pace you could hold a conversation at, unless it is an interval session." }; }
  const note = String(t.note || ""), load = parseFloat(t.load) || 0, last = lastSetsFor(ex, today());
  let c = t.call || (isDeload() ? "deload" : /^Up from/.test(note) ? "up" : /^Stalled/.test(note) ? "down" : /^Hold steady|^Same again/.test(note) ? "hold" : /^Beat/.test(note) ? "same" : last ? "same" : "new");
  const prev = parseFloat((note.match(/Up from ([\d.]+)/) || [])[1]) || 0, reps = (note.match(/Beat (.+)$/) || note.match(/Same again: (.+)$/) || [])[1], top = topOf(t.target);
  const L = {
    up: [`▲ +${prev && load ? +(load - prev).toFixed(1) : STEP(ex)} kg`, `You hit ${top || "the top of the range"} on every set${prev ? ` at ${prev} kg` : ""}, so the weight goes up.`],
    same: [`= beat reps`, reps ? `Same weight. Beat last time: ${reps}. Hit ${top || "the top"} on every set to earn the next increase.` : `Same weight. Hit ${top || "the top of the range"} on every set to earn an increase.`],
    down: ["▼ reset", "No progress in 3 sessions, so it's about 10% lighter. Build back up from here."],
    hold: ["= hold", "Keep the weight steady and comfortable, with 2–3 reps in reserve."],
    deload: ["↓ deload", "Deload week: same weight, 2 sets, stop about 3 reps short."],
    new: ["★ first time", "Pick a weight you could lift for 2 more reps. The app takes it from there."],
  }[c] || ["", ""];
  return { c, badge: L[0], why: L[1] };
}
const topOf = t => { const m = String(t || "").match(/(\d+)\s*[–-]\s*(\d+)/); if (m) return +m[2]; const f = String(t || "").match(/×\s*(\d+)\s*$/); return f ? +f[1] : null; };
const lowOf = t => { const m = String(t || "").match(/(\d+)\s*[–-]\s*(\d+)/); if (m) return +m[1]; const f = String(t || "").match(/×\s*(\d+)\s*$/); return f ? +f[1] : null; };
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const clone = o => JSON.parse(JSON.stringify(o));

const D = { sessions: [], runs: [], targets: null, ready: false, err: null };
const ui = { view: "today", ex: null, exClosed: false, reps: "", load: 0, rir: null, override: null, liftDay: null, forceRun: null, ssPick: false, picker: null, repsOther: false };
let el = null, db = null, subscribed = false;
const CK = "il-cache-train-" + (window.__ilUid || "");
try { const c = JSON.parse(localStorage.getItem(CK) || "null"); if (c) Object.assign(D, c, { ready: true }); } catch { }
const cache = () => { try { localStorage.setItem(CK, JSON.stringify({ sessions: D.sessions, runs: D.runs, targets: D.targets })); } catch { } };

/* ---------- data ---------- */
async function subscribe() {
  if (subscribed) return; subscribed = true;
  db = await getDb();
  if (!db) { D.err = "Open Brain OS in claude.ai to load your program."; D.ready = true; render(); return; }
  const got = { s: 0, t: 0, r: 0 }, done = () => { if (got.s && got.t && got.r) { D.ready = true; cache(); if (!window.__achInit) { window.__achInit = 1; try { if (!localStorage.getItem(ACHK())) checkAch(); } catch { } } } render(); };
  db.collection("sessions").onSnapshot(q => { D.sessions = clone(q.docs.map(d => d.data()).filter(Boolean)); got.s = 1; done(); }, e => { D.err = "Couldn't load sessions (" + (e.code || "error") + ")."; render(); });
  db.collection("runs").onSnapshot(q => { D.runs = clone(q.docs.map(d => d.data()).filter(Boolean)).filter((r, i, a) => a.findIndex(x => x.date === r.date && x.plan_week === r.plan_week && x.session === r.session && x.source === r.source) === i); got.r = 1; done(); }, () => { got.r = 1; done(); });
  db.doc("settings/profile").onSnapshot(d => { PROF = d.exists ? d.data() : null; setLifts(); if (D.ready) render(); }, () => { });
  db.doc("program/routine").onSnapshot(d => { if (d.exists) { applyRoutine(d.data()); if (D.ready) render(); } }, () => { });
  db.doc("program/targets").onSnapshot(d => { D.targets = d.exists ? clone(d.data()) : { rows: [] }; setLifts(); got.t = 1; done(); }, () => { got.t = 1; done(); });
}
const nextSession = () => ((D.targets?.rows || []).find(r => r.next) || {}).session || ROT[0] || "Upper A";
const isDeload = (d = today()) => (DELOAD_UNTIL && d <= DELOAD_UNTIL && d >= iso(new Date(new Date(DELOAD_UNTIL + "T00:00:00").getTime() - 6 * 864e5))) || !GEN() && (d >= "2026-11-30" && d <= "2026-12-06") || (d >= "2027-01-11" && d <= "2027-01-17");
const targetsFor = s => (D.targets?.rows || []).filter(r => r.session === s).sort((a, b) => a.order - b.order)
  .map(r => isDeload() ? { ...r, target: String(r.target || "").replace(/^\s*\d+\s*×/, "2 ×"), note: "Deload · same load, stop ~3 reps short" } : r);
const curName = () => ui.override || nextSession();
function curDoc() { const name = curName(), d = today(); return D.sessions.find(s => s.date === d && s.session === name) || { date: d, session: name, week: weekOf(d), sets: [], done: false }; }
function lastSetsFor(ex, before) {
  const ss = D.sessions.filter(s => s.date < before && (s.sets || []).some(x => x.exercise === ex && !x.skipped)).sort((a, b) => a.date < b.date ? 1 : -1);
  return ss[0] ? { date: ss[0].date, sets: ss[0].sets.filter(x => x.exercise === ex && !x.skipped) } : null;
}
const nOf = (tg, ex) => isDeload() && !tg.some(r => r.exercise === ex) ? 2 : nOf0(tg, ex);
const nOf0 = (tg, ex) => parseInt(String((tg.find(r => r.exercise === ex) || {}).target || "").match(/(\d+)\s*×/)?.[1] || "3", 10);
function repRange(ex) { const m = String(targetsFor(curName()).find(r => r.exercise === ex)?.target || "").match(/(\d+)\s*[–-]\s*(\d+)/); return m ? [+m[1], +m[2]] : [8, 12]; }
function exLoad(ex, doc) { const prev = doc.sets.filter(x => x.exercise === ex && !x.skipped).pop(), t = targetsFor(doc.session).find(r => r.exercise === ex); return prev ? prev.load_kg : t ? parseLoad(t.load) : (lastSetsFor(ex, doc.date)?.sets.slice(-1)[0]?.load_kg || 10); }
function allSets() { const o = []; for (const s of D.sessions) for (const x of (s.sets || [])) if (!x.skipped && !x.cardio) o.push({ ...x, date: s.date, session: s.session }); return o.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); }
function prsFor() {
  const best = {}, prs = new Set(), by = {};
  for (const x of allSets()) (by[x.date] = by[x.date] || []).push(x);
  for (const d of Object.keys(by).sort()) {
    const day = {};
    for (const x of by[d]) { const v = e1(x); if (best[x.exercise] !== undefined && v > best[x.exercise] + 1e-9 && v > (day[x.exercise]?.v ?? -1)) day[x.exercise] = { v, k: d + "|" + x.exercise + "|" + x.set }; }
    for (const x of by[d]) { const v = e1(x); if (best[x.exercise] === undefined || v > best[x.exercise]) best[x.exercise] = Math.max(v, best[x.exercise] ?? -1); }
    for (const k in day) prs.add(day[k].k);
  }
  return { prs, best };
}
function weekStats(m) {
  const { prs } = prsFor(), ss = D.sessions.filter(s => mondayOf(s.date) === m);
  const lifts = new Set(ss.filter(s => ROT.includes(s.session) && (s.sets || []).some(x => !x.skipped)).map(s => s.session)).size;
  const runs = D.runs.filter(r => mondayOf(r.date) === m).length, wp = [...prs].filter(k => mondayOf(k.slice(0, 10)) === m).length;
  let comp = 0, hard = 0, all = 0, easy = 0; for (const s of ss) for (const x of s.sets || []) if (!x.skipped) { all++; if (x.rir != null && x.rir >= 2) easy++; if (COMPOUND(x.exercise)) { comp++; if (x.rir != null && x.rir <= 2) hard++; } }
  let beats = 0; const mainPR = [...prs].some(k => mondayOf(k.slice(0, 10)) === m && LIFTS.some(e => k.includes("|" + e + "|")));
  for (const s of ss) {
    if (!ROT.includes(s.session)) continue;
    const prev = D.sessions.filter(o => o.session === s.session && o.date < s.date).sort((a, b) => a.date < b.date ? 1 : -1)[0]; if (!prev) continue;
    for (const e of [...new Set((s.sets || []).filter(x => !x.skipped).map(x => x.exercise))]) {
      const a = s.sets.filter(x => x.exercise === e && !x.skipped), b = (prev.sets || []).filter(x => x.exercise === e && !x.skipped); if (!b.length) continue;
      const la = Math.max(...a.map(x => x.load_kg)), lb = Math.max(...b.map(x => x.load_kg)), ra = a.filter(x => x.load_kg === la).reduce((t, x) => t + x.reps, 0), rb = b.filter(x => x.load_kg === lb).reduce((t, x) => t + x.reps, 0);
      if (la > lb || (la === lb && ra > rb)) beats++;
    }
  }
  let heavy = 0, cmin = 0, fin = 0, holds = 0; for (const s of ss) for (const x of s.sets || []) if (!x.skipped) { if (CARDIO(x.exercise)) cmin += x.minutes || x.reps || 0; else if (/Intervals|Swing/.test(x.exercise)) fin++; else if (COMPOUND(x.exercise) && x.load_kg > 0 && x.reps > 0 && x.reps <= 5) heavy++; }
  const cardioS = ss.filter(s => (s.sets || []).some(x => !x.skipped && CARDIO(x.exercise))).length + runs;
  return { lifts, runs, prs: wp, comp, hard, all, easy, beats, mainPR, heavy, cmin, fin, cardioS };
}
const questsGen = w => { const g = PROF.goal, main = LIFTS.slice(0, 4).join(", ") || "your main lifts", nb = Math.min(6, Math.max(3, ROT.length * 2));
  const cardN0 = ROT.filter(n => /Run|Cardio|Interval/.test(n)).length, liftN = ROT.length - cardN0, cardN = cardN0 || (PROF.goal === "hybrid" ? 2 : 0);
  const all = [`Complete all ${ROT.length} sessions`, ROT.join(", "), w.lifts, ROT.length];
  const beat = ["Beat the logbook on " + nb + " exercises", "More weight, or more total reps at the same weight, than last time", w.beats, nb];
  const hard = ["Push every compound set hard", "Finish at 0–2 reps in reserve", w.hard, Math.max(w.comp, 6)];
  const pr = ["Set a PR on a main lift", main, w.mainPR ? 1 : 0, 1];
  const q = { muscle: [beat, hard, ["Hit your weekly volume", "Log " + Math.max(30, liftN * 12) + " working sets", w.all, Math.max(30, liftN * 12)], all],
    strength: [pr, ["Lift heavy", "Log 10 sets of 5 reps or fewer on the big lifts", w.heavy, 10], beat, all],
    fat: [all, ["Finish your conditioning", "Do the finisher in " + Math.min(3, liftN) + " sessions", w.fin, Math.min(3, liftN) * 5], ["Hold or beat your weights", "Keep strength while you lose fat: beat the logbook on 3 exercises", w.beats, 3]],
    fit: [all, beat, ...(cardN ? [["Get your cardio in", `${cardN} cardio session${cardN > 1 ? "s" : ""} this week`, w.cardioS, cardN]] : [["Move for 150 minutes", "Lifting counts at about 3 minutes a set", Math.round(w.all * 3 + w.cmin), 150]])],
    hybrid: [all, ["Run this week", cardN0 ? `${cardN} run${cardN > 1 ? "s" : ""}: easy and intervals` : "2 runs of any length", w.cardioS, cardN], ["Beat the logbook on 3 exercises", "Lifting keeps progressing alongside running", w.beats, 3]],
    preg: [all, ["Keep every set comfortable", "Finish with 2–3 reps in reserve", w.easy, Math.max(w.all, 1)], ["Move on " + Math.min(3, ROT.length) + " days", "Any session counts, however short", w.lifts, Math.min(3, ROT.length)]] }[g] || [beat, pr, hard, all];
  return q; };
const quests = w => GEN() ? questsGen(w) : [["Beat the logbook on 6 exercises", "More weight, or more total reps at the same weight, than last time", w.beats, 6],
  ["Set a PR on a main lift", "Squat, bench, OHP, RDL or pull-ups", w.mainPR ? 1 : 0, 1],
  ["Push every compound set hard", "Finish at 0–2 reps in reserve", w.hard, Math.max(w.comp, 12)],
  ["Complete all 4 lifting sessions", "Upper A, Lower B, Upper B, Lower A", w.lifts, 4],
  ["Complete this week's 2 runs", "Full run/walk plan, Wed + Sat", w.runs, 2]];
// The program's interval plan (if any) drives run days too, so Today and Program show the same week
const ivRow = () => ((D.targets && D.targets.rows) || []).find(r => r.iv && r.iv.plan && r.iv.plan.length);
function nextRun() { const rs = [...D.runs].filter(r => r.plan_week).sort((a, b) => a.date < b.date ? -1 : 1), l = rs[rs.length - 1]; if (!l) return { w: 1, s: 1 }; const w = +l.plan_week || 1, s = +l.session || 1; return s >= 2 ? { w: Math.min(8, w + 1), s: 1 } : { w, s: 2 }; }
function runDays() { if (!GEN()) return RUN_DAYS; const used = new Set(Object.values(DAYS)); return [3, 6, 0, 2, 4, 1, 5].filter(d => !used.has(d)).slice(0, 2); }
const isRunDay = () => RUNNER() && runDays().includes(new Date().getDay());
function nextRunDay() { const d = new Date(today() + "T00:00:00"); for (let i = 1; i < 8; i++) { d.setDate(d.getDate() + 1); if (runDays().includes(d.getDay())) return d.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" }); } return ""; }
export const summary = () => ({ due: !isRunDay() && !curDoc().done && D.ready && D.targets ? 1 : 0, name: nextSession() });


/* ---------- game layer (ported from Iron Ledger) ---------- */

// Metal colours are too pale on light themes: use deeper shades there so labels stay readable
const DARKT = { "#cd7f32": "#93500f", "#c9ced6": "#5f6873", "#ffcc33": "#946b00", "#7fe0d8": "#1a7d75", "#b9f2ff": "#23799a", "#6b6b6b": "#50545a", "#5a5a5a": "#50545a" };
const tcol = c => /light$/.test(document.documentElement.dataset.skin || "") ? (DARKT[c] || c) : c;
const TIERS = ["Locked", "Bronze", "Silver", "Gold"], TCOL = ["#5a5a5a", "#cd7f32", "#c9ced6", "#ffcc33"];
const SYN0 = {"Barbell bench press":{Triceps:.5,"Front delts":.5},"Incline barbell bench press":{Triceps:.5,"Front delts":.5},"Overhead press":{Triceps:.5},"Pull-ups":{Biceps:.5,"Rear delts":.3},"Single-arm cable row":{Biceps:.5,"Rear delts":.5},"Seated cable row":{Biceps:.5,"Rear delts":.5},"Barbell squat":{Glutes:.5},"Romanian deadlift":{Glutes:.5,"Lower back":.5},"Cable crossover fly":{"Front delts":.3}};
const SYN = Object.fromEntries(Object.entries(SYN0));
["Pull-ups","Single-arm cable row","Seated cable row","Romanian deadlift","Bayesian cable curl","Conventional deadlift"].forEach(e => { SYN[e] = { ...(SYN[e] || {}), Forearms: .5 }; });
const MAP = { Shoulders: "Front delts" };
function muscleLoad(days) { const since = new Date(); since.setDate(since.getDate() - (+days) + 1); const s0 = iso(since), L = {};
  for (const x of allSets()) { if (x.date < s0) continue; const m = MAP[x.muscle] || x.muscle; L[m] = (L[m] || 0) + 1; for (const [k, v] of Object.entries(SYN[x.exercise] || {})) L[k] = (L[k] || 0) + v; } return L; }
function xp() {
  const sets = allSets(), { prs } = prsFor(); let total = 0;
  for (const x of sets) { total += 10; if (x.rir !== undefined && x.rir !== null) total += 5; }
  total += prs.size * 50; total += D.runs.length * 40;
  const weeks = {}; for (const s of D.sessions) if (ROT.includes(s.session) && (s.sets || []).some(x => !x.skipped)) (weeks[mondayOf(s.date)] = weeks[mondayOf(s.date)] || new Set()).add(s.session);
  for (const w in weeks) if (weeks[w].size >= 4) total += 100;
  for (const m0 of [...new Set(D.sessions.map(x => mondayOf(x.date)))]) total += quests(weekStats(m0)).filter(([, , a, b]) => a >= b).length * 50;
  const base = total; for (const t of trophies(base)) if (t.tier > 0) total += [0, 25, 50, 100][t.tier];
  let lv = 0; while (total >= 75 * (lv + 1) * (lv + 2)) lv++;
  return { total, lv: lv + 1, lo: 75 * lv * (lv + 1), hi: 75 * (lv + 1) * (lv + 2), prs: prs.size };
}
// New users: trophies follow their goal and their own main lifts (scaled to bodyweight)
function genTrophies({sessions,sets,prs,best,rirSets,exs,bosses,lv}){
  const g=PROF.goal,bw=+PROF.weight_kg||75,f=PROF.sex==="f"?.65:1,r=x=>Math.round(x/2.5)*2.5;
  const ws={};for(const s of sessions)(ws[mondayOf(s.date)]=ws[mondayOf(s.date)]||new Set()).add(s.session);
  const fullW=Object.values(ws).filter(w=>ROT.every(n=>w.has(n))).length;
  const cmin=sets.filter(x=>CARDIO(x.exercise)).reduce((t,x)=>t+(x.minutes||x.reps||0),0),cs=new Set(D.sessions.filter(s=>(s.sets||[]).some(x=>CARDIO(x.exercise)&&!x.skipped)).map(s=>s.date)).size+D.runs.length;
  const fin=new Set(D.sessions.filter(s=>(s.sets||[]).some(x=>/Intervals|Swing/.test(x.exercise)&&!x.skipped)).map(s=>s.date)).size;
  const heavy=sets.filter(x=>COMPOUND(x.exercise)&&x.load_kg>0&&x.reps>0&&x.reps<=5).length;
  const lifts=LIFTS.filter(e=>!BW(e)&&!CARDIO(e)&&COMPOUND(e)&&!/dumbbell|kettlebell|machine|smith/i.test(e)).slice(0,3);
  // e1RM tiers as a multiple of bodyweight: lower body ~1 / 1.5 / 2×, upper ~0.6 / 0.9 / 1.2× (women ×0.65)
  const liftT=lifts.map((e,i)=>{const lower=/squat|deadlift|thrust|leg press|hack|lunge/i.test(e),m=(lower?[1,1.5,2]:[.6,.9,1.2]).map(x=>r(x*bw*f));return ["lift"+i,e.replace(/^(Barbell|Dumbbell) /,"")+" e1RM",`Estimated 1RM on ${e}`,Math.round(best[e]||0),m,"kg"]});
  const common=[["first","First Rep","Log your first session",sessions.length,[1,1,1],"sessions",1],["week","Full Week",`Complete all ${ROT.length} sessions in a week`,fullW,[1,4,12],"full weeks"],["sess","Regular","Sessions logged",sessions.length,[10,25,50],"sessions"]];
  const G={muscle:[["sets","Volume Dealer","Total sets",sets.length,[100,500,1000],"sets"],["pr","PR Hunter","Personal records",prs.size,[5,20,50],"PRs"],["rir","Honest Lifter","Sets with RIR logged",rirSets,[10,50,150],"sets"],["var","Well Rounded","Different exercises trained",exs,[10,15,20],"exercises"],...liftT],
    strength:[["pr","PR Hunter","Personal records",prs.size,[5,20,50],"PRs"],["heavy","Heavy Hitter","Sets of 5 reps or fewer on big lifts",heavy,[25,100,250],"sets"],["rir","Honest Lifter","Sets with RIR logged",rirSets,[10,50,150],"sets"],...liftT],
    fat:[["fin","Engine Room","Sessions with the conditioning finisher",fin,[5,20,50],"sessions"],["sets","Volume Dealer","Total sets",sets.length,[100,500,1000],"sets"],["pr","Strength Keeper","Personal records while cutting",prs.size,[3,10,25],"PRs"],["rir","Honest Lifter","Sets with RIR logged",rirSets,[10,50,150],"sets"]],
    fit:[["cmin","Cardio Base","Cardio minutes",Math.round(cmin),[60,300,1000],"min"],["sets","Volume Dealer","Total sets",sets.length,[100,500,1000],"sets"],["var","Well Rounded","Different exercises trained",exs,[10,15,20],"exercises"],["pr","PR Hunter","Personal records",prs.size,[5,20,50],"PRs"]],
    hybrid:[["run","Off the Couch","Cardio sessions",cs,[1,10,25],"sessions"],["cmin","Road Warrior","Cardio minutes",Math.round(cmin),[100,500,1500],"min"],["pr","PR Hunter","Personal records",prs.size,[5,20,50],"PRs"],...liftT.slice(0,2)],
    preg:[["sets","Steady Mover","Total sets",sets.length,[50,200,500],"sets"],["rir","Listening In","Sets with RIR logged",rirSets,[10,50,150],"sets"],["cmin","Daily Mover","Cardio minutes",Math.round(cmin),[60,300,1000],"min"]]}[g]||[];
  const tail=g==="preg"?[["lvl","Ascendant","Level reached",lv,[5,10,15],"level"]]:[["boss","Boss Slayer","Bosses defeated",bosses,[1,2,3],"bosses"],["lvl","Ascendant","Level reached",lv,[5,10,15],"level"]];
  return [...common,...G,...tail];
}
function trophies(baseXP){
  const sets=allSets(),{prs,best}=prsFor(),runs=D.runs;
  const sessions=D.sessions.filter(s=>(s.sets||[]).some(x=>!x.skipped));
  const weeks={};for(const s of sessions)if(ROT.includes(s.session))(weeks[mondayOf(s.date)]=weeks[mondayOf(s.date)]||new Set()).add(s.session);
  const fullWeeks=Object.values(weeks).filter(w=>w.size>=4).length;
  const km=runs.reduce((a,r)=>a+(+r.dist_km||0),0);
  const maxRepsPU=Math.max(0,...sets.filter(x=>x.exercise==="Pull-ups").map(x=>x.reps));
  const maxLoad=Math.max(0,...sets.map(x=>x.load_kg||0));
  const rirSets=sets.filter(x=>x.rir!=null).length;
  const calf=sets.filter(x=>/calf/i.test(x.exercise)).length;
  const exs=new Set(sets.map(x=>x.exercise)).size;
  const bosses=(GEN()?genBosses(sets).map(([,e,f])=>[e,f]):mesoBosses(sets).map(([,e,f])=>[e,x=>(x.date||"")>=iso(MESO2_START)&&f(x)])).filter(([e,f])=>sets.some(x=>x.exercise===e&&f(x))).length;
  let lv=0;const xpv=baseXP??0;while(xpv>=75*(lv+1)*(lv+2))lv++;lv++;
  const T=GEN()?genTrophies({sessions,sets,prs,best,fullWeeks,rirSets,exs,bosses,lv,km}):[
   ["first","First Rep","Log your first session",sessions.length,[1,1,1],"sessions",1],
   ["week","Iron Week","Complete all 4 lifts in a week",fullWeeks,[1,4,12],"full weeks"],
   ["sess","Regular","Sessions logged",sessions.length,[10,25,50],"sessions"],
   ["sets","Volume Dealer","Total sets",sets.length,[100,500,1000],"sets"],
   ["pr","PR Hunter","Personal records",prs.size,[5,20,50],"PRs"],
   ["squat","Squat Rack Royalty","Squat e1RM",Math.round(best["Barbell squat"]||0),[100,120,140],"kg"],
   ["bench","Bench Baron","Bench e1RM",Math.round(best["Barbell bench press"]||0),[60,80,100],"kg"],
   ["ohp","Overhead Ace","OHP e1RM",Math.round(best["Overhead press"]||0),[40,50,60],"kg"],
   ["rdl","Hinge Hero","RDL e1RM",Math.round(best["Romanian deadlift"]||0),[100,120,140],"kg"],
   ["pu","Bar Master","Pull-ups in one set",maxRepsPU,[10,12,15],"reps"],
   ["plates","Triple Digits","Heaviest set on the bar",maxLoad,[100,110,120],"kg"],
   ["rir","Honest Lifter","Sets with RIR logged",rirSets,[10,50,150],"sets"],
   ["run","Off the Couch","Runs completed",runs.length,[1,10,25],"runs"],
   ["km","Road Warrior","Distance run",Math.round(km*10)/10,[10,50,100],"km"],
   ["calf","Calf Redemption","Calf raise sets (no more skipping)",calf,[9,30,60],"sets"],
   ["var","Well Rounded","Different exercises trained",exs,[10,13,16],"exercises"],
   ["boss","Boss Slayer","Phase bosses defeated",bosses,[1,2,3],"bosses"],
   ["lvl","Ascendant","Level reached",lv,[5,10,15],"level"]];
  return T.map(([id,name,desc,val,th,unit,single])=>{const tier=single?(val>=1?3:0):th.filter(t=>val>=t).length;const next=th[tier]??null;return {id,name,desc,val,th,unit,tier,next,single}})}
const GLY={first:'<text x="10" y="16" text-anchor="middle" font-size="17" font-weight="900" font-family="system-ui" fill="rgba(0,0,0,.45)" stroke="none">1</text>',
 week:'<rect x="2" y="4" width="16" height="14" rx="2"/><path d="M2 8h16M6 2v4M14 2v4M6 12h2M10 12h2M14 12h1"/>',
 sess:'<path d="M15 6A7 7 0 1 0 17 11"/><path d="M15 2v4h-4"/><path d="M7 10l2 2 4-4"/>',
 sets:'<path d="M3 16h14M5 12h10M7 8h6M9 4h2"/>',
 pr:'<path d="M10 17V4M5 9l5-5 5 5"/><path d="M15 15l1.5 1.5M3 15l1.5-1.5"/>',
 squat:'<path d="M3 15l2-9 5 5 5-5 2 9z"/><path d="M3 18h14"/>',
 bench:'<path d="M1 7h18M3 4v6M17 4v6M5 5v4M15 5v4M6 14h8M8 14v4M12 14v4"/>',
 ohp:'<path d="M2 4h16M4 2v4M16 2v4M10 6v6"/><circle cx="10" cy="14" r="2"/><path d="M7 7l3 3 3-3"/>',
 rdl:'<path d="M1 15h18M3 12v6M17 12v6M5 13v4M15 13v4"/><path d="M6 6l4 3 4-3"/>',
 pu:'<path d="M2 3h16"/><circle cx="10" cy="8" r="2"/><path d="M6 3l2 4M14 3l-2 4M10 10v5M7 19l3-4 3 4"/>',
 plates:'<text x="10" y="14" text-anchor="middle" font-size="9" font-weight="900" font-family="system-ui" fill="rgba(0,0,0,.45)" stroke="none">100</text>',
 rir:'<path d="M2 14a8 8 0 0 1 16 0"/><path d="M10 14l4-5"/><circle cx="10" cy="14" r="1.2"/>',
 run:'<circle cx="12" cy="3" r="1.8"/><path d="M6 19l3-6 3 2v4M4 10l3-3 4 1 3 3 3 1M9 13l-1-4"/>',
 km:'<path d="M6 18L9 2M14 18L11 2M10 5v2M10 10v2M10 15v2"/>',
 calf:'<path d="M8 2c0 5 3 7 3 11 0 2-1 3-3 4h7c0-3-1-4-1-7 0-3-1-5-1-8"/><path d="M4 16v-3M4 13l-1.5 1.5M4 13l1.5 1.5"/>',
 var:'<rect x="2" y="2" width="7" height="7" rx="1"/><rect x="11" y="2" width="7" height="7" rx="1"/><rect x="2" y="11" width="7" height="7" rx="1"/><circle cx="14.5" cy="14.5" r="3.5"/>',
 boss:'<path d="M3 9a7 7 0 0 1 14 0v4h-2v3H5v-3H3z"/><circle cx="7.5" cy="10" r="1.6"/><circle cx="12.5" cy="10" r="1.6"/><path d="M9 16v-2M11 16v-2"/>',
 lvl:'<path d="M4 11l6-5 6 5M4 16l6-5 6 5M10 2l1 1.5-1 1.5-1-1.5z"/>'};
Object.assign(GLY,{lift0:GLY.squat,lift1:GLY.bench,lift2:GLY.rdl,heavy:GLY.plates,fin:GLY.sess,cmin:GLY.km});

function medalSVG(tier,id){const c=TCOL[tier],lk=tier===0;
  return `<svg viewBox="0 0 64 72" class="medal${lk?" lk":""}"><path d="M20 2h10l6 22h-10z" fill="${lk?"#3a3a3a":"#c8281e"}"/><path d="M44 2H34l-6 22h10z" fill="${lk?"#4a4a4a":"#2457c5"}"/>
  <circle cx="32" cy="44" r="22" fill="${c}"/><circle cx="32" cy="44" r="22" fill="url(#mshine)"/><circle cx="32" cy="44" r="16" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="2"/>
  ${lk?`<g transform="translate(20 32) scale(1.2)" fill="none" stroke="#2a2a2a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${(GLY[id]||"").replace(/rgba\(0,0,0,\.45\)/g,"#2a2a2a")}</g>`:`<g transform="translate(20 32) scale(1.2)" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${GLY[id]||""}</g>`}</svg>`}

/* ---------- character class ---------- */
const BWKG=78;

function charStats(){const {best}=prsFor(),sets=allSets(),d0=today();
  const cl=v=>Math.max(0,Math.min(100,Math.round(v)));
  const r=(ex,t)=>Math.min(1,(best[ex]||0)/BWKG/t);
  const STR=cl((r("Barbell squat",2)+r("Barbell bench press",1.5)+r("Overhead press",1)+r("Romanian deadlift",2))/4*100);
  const AGI=cl((best["Pull-ups"]||0)/15*100);
  const since=n=>{const d=new Date();d.setDate(d.getDate()-n);return iso(d)};
  const rr=D.runs.filter(x=>x.date>=since(14));const maxRun=Math.max(0,...D.runs.map(x=>+x.run_min||0));
  const END=cl(Math.min(1,maxRun/20)*70+Math.min(1,rr.length/4)*30);
  const s14=sets.filter(x=>x.date>=since(14)).length;const VOL=cl(s14/2/80*100);
  const start=D.sessions.length?D.sessions.map(x=>x.date).sort()[0]:d0;const weeksIn=Math.max(1,(new Date(d0)-new Date(start))/864e5/7);
  const done=D.sessions.filter(x=>ROT.includes(x.session)&&(x.sets||[]).some(y=>!y.skipped)).length;
  const comp=sets.filter(x=>COMPOUND(x.exercise)),rirS=comp.length?comp.filter(x=>x.rir!=null).length/comp.length:0;
  const skips=D.sessions.reduce((a,x)=>a+(x.sets||[]).filter(y=>y.skipped).length,0);
  const DIS=cl(Math.min(1,done/(weeksIn*4))*75+rirS*25-skips*3);
  const L=muscleLoad(14),keys=["Chest","Back","Front delts","Side delts","Rear delts","Biceps","Triceps","Abs","Quads","Hamstrings","Glutes"].concat((D.targets?.rows||[]).some(r=>/calf/i.test(r.exercise))?["Calves"]:[]);
  const BAL=cl(keys.reduce((a,k)=>a+Math.min(1,(L[k]||0)/20),0)/keys.length*100);
  return {STR,END,AGI,VOL,DIS,BAL}}
const STATN={STR:["Strength","Heavy compound lifts vs bodyweight"],END:["Endurance","Running volume and consistency"],AGI:["Agility","Bodyweight control, i.e. pull-ups"],VOL:["Vitality","Training volume / work capacity"],DIS:["Discipline","Sessions completed, RIR logged, no skips"],BAL:["Balance","Every muscle group trained"]};
const BASEC={STR:["Barbarian","Raw power. Heavy bars bow to you."],END:["Ranger","Tireless. You go the distance."],AGI:["Rogue","Light, quick, master of your own bodyweight."],VOL:["Berserker","Relentless volume. More sets, more gains."],DIS:["Paladin","Unbreakable routine. You always show up."],BAL:["Monk","Harmony. No weak links."]};
const HYB={"DIS+STR":["Templar","Disciplined strength — heavy, consistent, relentless."],"STR+VOL":["Warlord","Strong and tireless under the bar."],"END+STR":["Spartan","Strength with a war-runner's lungs."],"AGI+STR":["Gladiator","Brute force with athletic control."],"BAL+STR":["Champion","Strong everywhere, weak nowhere."],"DIS+VOL":["Juggernaut","Unstoppable work ethic."],"END+VOL":["Marauder","High output, never gassed."],"AGI+END":["Assassin","Lean, fast and enduring."],"DIS+END":["Pilgrim","Mile after mile, never missing a day."],"BAL+DIS":["Sage","Methodical and complete."],"AGI+DIS":["Ninja","Disciplined bodyweight mastery."],"AGI+VOL":["Duelist","Quick, sharp, tireless."],"BAL+END":["Druid","Natural all-round fitness."],"AGI+BAL":["Acrobat","Balanced, light and agile."],"BAL+VOL":["Knight","Armoured in volume, balanced in build."]};
const CGLY={STR:'<path d="M6 30h36M10 22v16M38 22v16M14 25v10M34 25v10"/>',END:'<path d="M14 40l6-12 6 4v8M10 22l6-6 8 2 6 6 6 2M20 28l-2-8"/><circle cx="26" cy="9" r="3"/>',AGI:'<path d="M8 8h32"/><circle cx="24" cy="18" r="4"/><path d="M15 8l5 8M33 8l-5 8M24 22v10M18 42l6-10 6 10"/>',VOL:'<path d="M8 40h32M12 32h24M16 24h16M20 16h8"/>',DIS:'<path d="M24 6l14 6v10c0 10-6 16-14 20-8-4-14-10-14-20V12z"/><path d="M18 24l5 5 8-9"/>',BAL:'<circle cx="24" cy="24" r="16"/><path d="M24 8a8 8 0 0 1 0 16 8 8 0 0 0 0 16"/><circle cx="24" cy="16" r="2"/><circle cx="24" cy="32" r="2"/>'};

function charClass(st){const e=Object.entries(st).sort((a,b)=>b[1]-a[1]);const [t1,t2]=e;const avg=e.reduce((a,b)=>a+b[1],0)/6;
  let name,desc,key=t1[0];if(t1[1]-t2[1]<=8&&HYB[[t1[0],t2[0]].sort().join("+")]){[name,desc]=HYB[[t1[0],t2[0]].sort().join("+")]}else [name,desc]=BASEC[t1[0]];
  const rank=avg>=90?"Legend":avg>=80?"Elite":avg>=65?"Veteran":avg>=50?"Adept":"Novice";
  return {name,desc,key,second:t2[0],weak:e[e.length-1][0],avg:Math.round(avg),rank,order:e}}

function radar(st){const K=["STR","END","AGI","VOL","DIS","BAL"],c=80,R=58;const pt=(i,v)=>{const a=-Math.PI/2+i*Math.PI/3;return [c+Math.cos(a)*R*v,c+Math.sin(a)*R*v]};
  const ring=f=>K.map((k,i)=>pt(i,f).join(",")).join(" ");
  return `<svg viewBox="0 0 160 160" class="radar">${[.25,.5,.75,1].map(f=>`<polygon points="${ring(f)}" fill="none" stroke="var(--edge)" stroke-width="1"/>`).join("")}
  ${K.map((k,i)=>{const [x,y]=pt(i,1);return `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="var(--edge)"/>`}).join("")}
  <polygon points="${K.map((k,i)=>pt(i,st[k]/100).join(",")).join(" ")}" fill="var(--data)" fill-opacity=".18" stroke="var(--data)" stroke-width="2" stroke-linejoin="round"/>
  ${K.map((k,i)=>{const [x,y]=pt(i,1.22);return `<text x="${x}" y="${y+3}" text-anchor="middle" font-size="9" font-family="var(--mono)" letter-spacing=".08em" fill="var(--text-2)">${k}</text>`}).join("")}</svg>`}
/* ---------- benchmarks (strength: Strength Level standards @78 kg male; run: 5 km, men 18–39) ---------- */
const STD=[
 {k:"squat",ex:"Barbell squat",n:"Squat",u:"kg",grp:"legs",v:[72.6,98.2,128.8,164.4,202]},
 {k:"rdl",ex:"Romanian deadlift",n:"RDL",u:"kg",grp:"legs",v:[63,89.2,121.8,159.4,199.4]},
 {k:"bench",ex:"Barbell bench press",n:"Bench",u:"kg",grp:"press",v:[54,73,95.6,121.4,148.2]},
 {k:"ohp",ex:"Overhead press",n:"OHP",u:"kg",grp:"press",v:[31.8,44.8,60.4,79,99]},
 {k:"pu",ex:"Pull-ups",n:"Pull-ups",u:"reps",grp:"pull",v:[1,7,13,21,28]},
 {k:"run",ex:null,n:"5 km run",u:"min",grp:"run",v:[27,24,20,17,13.25],lower:true}];
const PCT=[5,20,50,80,95],TIERN=["Iron","Bronze","Silver","Gold","Platinum","Diamond"],LVLN=["Untrained","Beginner","Novice","Intermediate","Advanced","Elite"],TIERC=["#6b6b6b","#cd7f32","#c9ced6","#ffcc33","#7fe0d8","#b9f2ff"];

function run5k(){ // only continuous efforts count: free runs ≥3 km with a pace, or W8 (20 min nonstop)
  const c=D.runs.filter(r=>r.pace&&r.dist_km>=3&&(!r.plan_week||r.plan_week>=8));if(!c.length)return null;
  const best=Math.min(...c.map(r=>{const [m,s]=String(r.pace).split(":").map(Number);return m+(s||0)/60}));return best*5}

// New users: match their exercise names and scale the 78 kg male standards to their bodyweight and sex
const BALIAS={squat:/^(barbell squat|back squat)$/i,rdl:/^(romanian deadlift|barbell romanian deadlift|deadlift)$/i,bench:/^(bench press|barbell bench press)$/i,ohp:/^(overhead press|barbell overhead press)$/i,pu:/^(pull-?ups?)$/i};
function benchmarks(){const {best}=prsFor(),G=GEN(),sc=G?Math.pow((+PROF.weight_kg||78)/78,.67)*(PROF.sex==="f"?.62:1):1;
  const runOn=!G||["hybrid","fit"].includes(PROF.goal)||D.runs.length;
  return STD.filter(b=>b.ex||runOn).map(b0=>{const b=G&&b0.u==="kg"?{...b0,v:b0.v.map(x=>x*sc)}:b0;const ex=G&&b.ex?Object.keys(best).find(k=>BALIAS[b.k].test(k)):b.ex;let val=b.ex?(best[ex]||0):run5k();if(val==null||!val)return {...b,val:null,tier:-1,pct:0};
  const v=b.v,ge=(x,y)=>b.lower?x<=y:x>=y;let tier=0;for(let i=0;i<5;i++)if(ge(val,v[i]))tier=i+1;
  let pct;if(tier===0)pct=Math.max(0,5*(b.lower?v[0]/val:val/v[0]));else if(tier===5)pct=95;else{const lo=v[tier-1],hi=v[tier],f=b.lower?(lo-val)/(lo-hi):(val-lo)/(hi-lo);pct=PCT[tier-1]+f*(PCT[tier]-PCT[tier-1])}
  return {...b,val,tier,pct:Math.round(pct),next:tier<5?v[tier]:null}})}
const GRPC={legs:["Barbarian","Lower-body power: your squat and hinge lead the way."],press:["Gladiator","Pressing power: your bench and overhead lead the way."],pull:["Rogue","Bodyweight mastery: your pull-ups lead the way."],run:["Ranger","Endurance: your running leads the way."]};
const GRPH={"legs+press":["Warlord","Strong top to bottom on the barbell."],"legs+pull":["Spartan","Heavy legs, strong back."],"legs+run":["Centaur","Powerful legs that also go the distance."],"press+pull":["Gladiator-Rogue","Balanced upper-body strength."],"press+run":["Duelist","Pressing power with endurance."],"pull+run":["Ranger-Rogue","Light, strong and enduring."]};
const GRPG={legs:"STR",press:"STR",pull:"AGI",run:"END"};

function benchClass(){const B=benchmarks().filter(b=>b.val!=null);if(!B.length)return null;
  const g={};for(const b of B)g[b.grp]=Math.max(g[b.grp]??0,b.pct);const e=Object.entries(g).sort((a,b)=>b[1]-a[1]);
  const [t1,t2]=e;let nm,ds;const hk=t2?[t1[0],t2[0]].sort().join("+"):"";if(t2&&t1[1]-t2[1]<=5&&GRPH[hk])[nm,ds]=GRPH[hk];else[nm,ds]=GRPC[t1[0]];
  const lifts=B.filter(b=>b.grp!=="run");if(!lifts.length)return null;const weakest=lifts.reduce((a,b)=>b.tier<a.tier||(b.tier===a.tier&&b.pct<a.pct)?b:a,lifts[0]);
  return {name:nm,desc:ds,grp:t1[0],tier:weakest.tier,weakest,B}}
const EMB={
 legs:'<path d="M24 10v30"/><path d="M24 13c-6-3-11-1-13 4 2 6 7 8 13 6"/><path d="M24 13c6-3 11-1 13 4-2 6-7 8-13 6"/><path d="M21 40h6"/>',
 press:'<path d="M14 36L33 13l3 1 1 3-23 19"/><path d="M12 32l4 4M10 38l3-3"/><circle cx="31" cy="31" r="7"/><circle cx="31" cy="31" r="2"/>',
 pull:'<path d="M12 12l17 17M36 12L19 29"/><path d="M26 32l6-6M22 32l-6-6"/><path d="M30 30l5 5M18 30l-5 5"/><path d="M12 12l1 4M12 12l4 1M36 12l-1 4M36 12l-4 1"/>',
 run:'<path d="M15 10c10 4 14 10 14 16s-4 12-14 16"/><path d="M15 10v32"/><path d="M11 26h25M32 22l4 4-4 4"/>'};

// Class badge: a flat instrument-style tile with a line icon, matching the rest of the app
function crestSVG(grp){return `<div class="cbadge" aria-hidden="true"><svg viewBox="0 0 48 48"><g fill="none" stroke="var(--tint)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${EMB[grp]||EMB.legs}</g></svg></div>`}
function rankMeter(tier){return `<div class="crank"><div class="crseg">${[1,2,3,4,5].map(i=>`<i class="${i<=tier?"on":""}"></i>`).join("")}</div><span>${TIERN[tier]} · ${tier}/5</span></div>`}


function classCard() {
  if (GEN() && PROF.goal === "preg") return `<div class="card classcard"><div class="cinfo"><div class="lbl">Your class</div><h2 class="cname">Guardian</h2></div><div class="cdesc">Strong and steady for two. No ranks while you're pregnant: every session you show up for is the win.</div></div>`;
  const st = charStats(), c = charClass(st), bc = benchClass();
  const name = bc ? bc.name : c.name, desc = bc ? bc.desc : c.desc, tier = bc ? bc.tier : 0, B = bc ? benchmarks() : [];
  const rows = B.map(b => `<div class="bm"><span class="bn">${b.n}</span><span class="bv">${b.val == null ? "—" : b.u === "min" ? fmt(b.val * 60) : Math.round(b.val) + (b.u === "kg" ? " kg" : "")}</span><span class="bt" style="color:${b.tier > 0 ? "var(--tint)" : "var(--text-2)"}">${b.tier >= 0 ? LVLN[b.tier] : "Unranked"}</span><div class="bar"><i style="width:${b.pct}%"></i></div><span class="bp">${b.val == null ? (b.k === "run" ? "Needs a continuous 5 km run" : "") : b.next ? `Next ${LVLN[b.tier + 1]}: ${b.u === "min" ? fmt(b.next * 60) : b.next + (b.u === "kg" ? " kg" : " reps")} · ${b.pct}th percentile` : `Top tier · ${b.pct}th percentile`}</span></div>`).join("");
  return `<div class="card classcard"><div class="classhead">${bc ? crestSVG(bc.grp) : `<div class="cbadge" aria-hidden="true"><svg viewBox="0 0 48 48"><g fill="none" stroke="var(--tint)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${CGLY[c.key]}</g></svg></div>`}
    <div class="cinfo"><div class="lbl">Your class</div><h2 class="cname">${esc(name)}</h2></div></div>
    <div class="cdesc">${esc(desc)}</div>${rankMeter(tier)}
    ${bc ? `<div class="note">Rank is set by your weakest lift: <b>${bc.weakest.n}</b> (${LVLN[bc.weakest.tier]}). Reach ${bc.weakest.next ? bc.weakest.next + (bc.weakest.u === "kg" ? " kg" : " reps") : "the next tier"} to rank up.</div>` : ""}
    <details class="ctxd"><summary>Benchmarks vs standard</summary><div class="bms">${rows}</div><div class="note">${GEN() ? `Strength: Strength Level standards scaled to ${esc(String(PROF.weight_kg || 78))} kg${PROF.sex === "f" ? " (women)" : ""} (estimated 1RM)${["hybrid", "fit"].includes(PROF.goal) ? ". Run: 5 km times" : ""}.` : "Strength: Strength Level standards for a 78 kg man (estimated 1RM). Run: 5 km times for men 18–39."}</div></details>
    <details class="ctxd"><summary>Training stats</summary><div class="classgrid">${radar(st)}<div class="cstats">${c.order.map(([k, v]) => `<div class="cs"><span>${STATN[k][0]}</span><b>${v}</b><div class="bar"><i style="width:${v}%"></i></div></div>`).join("")}</div></div></details></div>`;
}
function trophyGrid() {
  const xb = xp(), ts = trophies(xb.total).map(t => ({ ...t, done: t.single ? (t.tier ? 1 : 0) : Math.min(1, t.val / t.th[2]) })).sort((a, b) => b.done - a.done || b.tier - a.tier);
  const got = ts.reduce((a, t) => a + t.tier, 0);
  return `<div class="card"><h2><span>Trophies</span><span class="cnt">${got}/${ts.length * 3}</span></h2>
    <svg width="0" height="0" style="position:absolute"><defs><radialGradient id="mshine" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient></defs></svg>
    <div class="tgrid">${ts.map(t => `<button class="trophy ${t.tier ? "" : "off"}" data-tr="trophy" data-id="${t.id}">${medalSVG(t.tier, t.id)}<span class="tn">${esc(t.name)}</span><span class="tt" style="color:${t.tier ? tcol(TCOL[t.tier]) : "var(--text-2)"}">${t.single ? (t.tier ? "Earned" : "Locked") : TIERS[t.tier]} · ${Math.round(t.done * 100)}%</span></button>`).join("")}</div></div>`;
}
function trophyToast(id) { const t = trophies(xp().total).find(x => x.id === id); if (t) toast(`${t.name}: ${t.desc}. ${t.single ? (t.tier ? "Earned." : "Not yet.") : `${t.val} ${t.unit}. ${t.next ? `${TIERS[t.tier + 1]} at ${t.next}` : "Maxed out"}`}`); }
function genBosses(sets) { return LIFTS.map(ex => { const xs = sets.filter(s => s.exercise === ex && !s.skipped && !BW(ex) && s.load_kg > 0); if (!xs.length) return null; const first = xs.sort((a, b) => (a.date || "") < (b.date || "") ? -1 : 1).slice(0, 3); const base = Math.max(...first.map(x => x.load_kg)); const tgt = Math.round(base * 1.1 / 2.5) * 2.5 || base + 2.5; return [`${ex} ${tgt} kg × 5`, ex, x => x.load_kg >= tgt && x.reps >= 5]; }).filter(Boolean).slice(0, 3); }
// Owner's bosses follow the mesocycle: best set before it started, +5% load (or +2 reps on pull-ups), beaten only within it
function mesoBosses(sets) { const since = iso(MESO2_START), out = [];
  const names = [...new Set(sets.map(s => s.exercise))];
  for (const k of ["bench", "ohp", "squat", "rdl", "pu"]) { if (out.length >= 3) break; const ex = names.find(n => BALIAS[k].test(n)); if (!ex) continue;
    const xs = sets.filter(s => s.exercise === ex && !s.skipped && (s.date || "") < since && s.reps > 0); if (!xs.length) continue;
    if (BW(ex)) { const r = Math.max(...xs.map(x => x.reps)) + 2; out.push([`${r} strict pull-ups`, ex, x => x.reps >= r]); continue; }
    const best = xs.filter(x => x.load_kg > 0).sort((a, b) => b.load_kg - a.load_kg || b.reps - a.reps)[0]; if (!best) continue;
    const tgt = Math.max(best.load_kg + 2.5, Math.round(best.load_kg * 1.05 / 2.5) * 2.5), reps = Math.min(best.reps, 10);
    out.push([`${{ bench: "Bench", ohp: "OHP", squat: "Squat", rdl: /^dead/i.test(ex) ? "Deadlift" : "RDL" }[k]} ${tgt} kg × ${reps}`, ex, x => x.load_kg >= tgt && x.reps >= reps]); }
  return out; }
function bossCard() {
  const sets = allSets();
  if (GEN()) { // bosses: beat your current best on your top 3 main lifts by about 10%
    const bests = genBosses(sets);
    if (!bests.length) return `<div class="card"><h2><span>Bosses</span></h2><div class="note">Log your main lifts and your first bosses appear: beat your starting weight by 10% for 5 reps.</div></div>`;
    return `<div class="card"><h2><span>Bosses</span></h2>${bests.map(([n, ex, f]) => { const beat = sets.some(s => s.exercise === ex && f(s)); return `<div class="row"><div class="l"><b>${esc(n)}</b></div><div class="r ${beat ? "ok" : ""}">${beat ? "Defeated" : "Not yet"}</div></div>`; }).join("")}</div>`;
  }
  const boss = mesoBosses(sets), since = iso(MESO2_START);
  return `<div class="card"><h2><span>Mesocycle 2 bosses</span></h2><div class="note">Beat your best from mesocycle 1 by about 5%</div>${boss.map(([n, ex, f]) => { const beat = sets.some(s => s.exercise === ex && (s.date || "") >= since && f(s)); return `<div class="row"><div class="l"><b>${n}</b></div><div class="r ${beat ? "ok" : ""}">${beat ? "Defeated" : "Not yet"}</div></div>`; }).join("")}</div>`;
}
function xpStrip() {
  const x = xp(), w = weekStats(mondayOf(today())), q = quests(w);
  return `<div class="xpstrip"><span class="lvl">LV ${x.lv}</span><div class="xpb"><div class="bar"><i style="width:${Math.round((x.total - x.lo) / (x.hi - x.lo) * 100)}%"></i></div><div class="note">${x.total} XP · ${x.hi - x.total} to LV ${x.lv + 1} · quests ${q.filter(([, , a, b]) => a >= b).length}/${q.length}</div></div></div>`;
}

/* ---------- writes ---------- */
async function saveSession(doc) {
  if (!db) { toast("Open Brain OS in claude.ai to save sets."); return false; }
  try { await db.doc("sessions/" + sid(doc.date, doc.session)).set(doc); const i = D.sessions.findIndex(s => s.date === doc.date && s.session === doc.session); if (i >= 0) D.sessions[i] = clone(doc); else D.sessions.push(clone(doc)); cache(); return true; }
  catch (e) { toast("Not saved: " + (e.code || e.message)); return false; }
}
function openEx(ex, doc) { ui.ex = ex; ui.reps = ""; ui.rir = null; ui.repsOther = false; ui.ssPick = false; ui.load = exLoad(ex, doc); }
async function logSet() {
  const ex = ui.ex; if (!ex) return;
  if (CARDIO(ex)) {
    const doc = clone(curDoc()), n = doc.sets.filter(x => x.exercise === ex && !x.skipped).length + 1;
    doc.sets = doc.sets.filter(x => !(x.exercise === ex && x.skipped));
    doc.sets.push({ exercise: ex, muscle: "Cardio", set: n, cardio: true, minutes: ui.cmin || 0, km: ui.ckm || null, reps: ui.cmin || 0, load_kg: 0 });
    doc.week = weekOf(doc.date); if (!doc.started) doc.started = new Date().toISOString(); doc.updated = new Date().toISOString();
    if (!(await saveSession(doc))) return;
    coachToast("up", `${ui.cmin} min${ui.ckm ? " · " + ui.ckm + " km" : ""} done`, "Logged as cardio.");
    const tg = targetsFor(doc.session), t = tg.find(r => r.exercise === ex), nx = tg.find(r => r.order > (t?.order ?? 99) && !doc.sets.some(x => x.exercise === r.exercise));
    if (n >= nOf(tg, ex)) { ui.ex = nx ? nx.exercise : null; if (nx) ui.load = parseLoad(nx.load); }
    ui.cmin = null; setTimeout(checkAch, 4600); render(); return;
  } const reps = parseInt(ui.reps, 10); if (!(reps > 0)) { toast("Enter reps"); return; }
  const doc = clone(curDoc()), tg = targetsFor(doc.session), before = xp().total;
  if (!BW(ex) && !(ui.load > 0)) { toast("Set the weight first"); return; }
  const n = doc.sets.filter(x => x.exercise === ex && !x.skipped).length + 1;
  doc.sets = doc.sets.filter(x => !(x.exercise === ex && x.skipped));
  const row = { exercise: ex, muscle: muscleOf(ex), set: n, load_kg: BW(ex) ? 0 : ui.load, bodyweight: BW(ex), reps }; if (ui.rir !== null) row.rir = ui.rir;
  doc.sets.push(row); doc.week = weekOf(doc.date); if (!doc.started) doc.started = new Date().toISOString(); doc.updated = new Date().toISOString();
  if (!(await saveSession(doc))) return;
  ui.reps = ""; ui.rir = null; ui.repsOther = false; setTimeout(checkAch, 4600);
  { const t = tg.find(r => r.exercise === ex), tp = t && topOf(t.target), lo = t && +((String(t.target).match(/(\d+)\s*[–-]/) || [])[1] || 0), preg = PROF && PROF.goal === "preg", done = doc.sets.filter(x => x.exercise === ex && !x.skipped);
    if (tp) {
      const all = done.length >= nOf(tg, ex) && done.every(x => x.reps >= tp), w = BW(ex) ? "" : ` ${ui.load} kg`;
      const v = preg ? ["ok", `Set ${n}: ${reps} reps`, "Keep it comfortable: 2–3 reps left in the tank"]
        : all ? ["up", `Set ${n}: ${reps} reps · target hit`, BW(ex) ? "Every set at the top of the range. Add reps or a harder variation next time" : `Every set at the top of the range: next time it goes up from${w}`]
        : reps >= tp ? ["up", `Set ${n}: ${reps} reps · top of range`, `Get ${tp} on every set and next time it goes up`]
        : reps >= lo ? ["ok", `Set ${n}: ${reps} reps · on track`, `Get ${tp} on every set and next time it goes up`]
        : ["down", `Set ${n}: ${reps} reps · below ${lo}`, "Keep the weight and aim for " + lo + "+ on the next set, or drop a little if form slips"];
      coachToast(...v);
    } }
  setTimeout(() => { const g = xp().total - before; if (g > 0) toast("+" + g + " XP"); }, 300);
  const cnt = e => doc.sets.filter(x => x.exercise === e && !x.skipped).length, pt = ssOf(doc)[ex];
  // alternate A → B → A …: go to the partner whenever it has sets left and isn't ahead
  if (pt && cnt(pt) <= n && cnt(pt) < nOf(tg, pt)) { ui.ex = pt; ui.load = exLoad(pt, doc); toast("Superset → " + pt); render(); return; }
  startTimer(REST(ex), ex);
  if (n >= nOf(tg, ex)) { const t = tg.find(r => r.exercise === ex), nx = tg.find(r => r.order > (t?.order ?? 99) && !doc.sets.some(x => x.exercise === r.exercise)); ui.ex = nx ? nx.exercise : null; if (nx) ui.load = parseLoad(nx.load); }
  render();
}
async function undoSet(ex) { const doc = clone(curDoc()), i = doc.sets.map(x => x.exercise).lastIndexOf(ex); if (i < 0) return; doc.sets.splice(i, 1); if (await saveSession(doc)) { toast("Set removed"); render(); } }
async function skipEx(ex) { const doc = clone(curDoc()); if (doc.sets.some(x => x.exercise === ex && !x.skipped)) { toast("Already has sets"); return; } doc.sets = doc.sets.filter(x => x.exercise !== ex); doc.sets.push({ exercise: ex, muscle: muscleOf(ex), skipped: true }); if (await saveSession(doc)) { ui.ex = null; render(); } }
// Supersets: planned pairs from Program, overridden by changes made in today's session ("" means removed today)
function ssOf(doc) { const m = {}; for (const r of targetsFor(doc.session)) if (r.ss) m[r.exercise] = r.ss; for (const [k, v] of Object.entries(doc.ss || {})) m[k] = v; for (const k in m) if (!m[k]) delete m[k]; return m; }
async function setSuperset(a, b) { const doc = clone(curDoc()), cur = ssOf(doc), ss = doc.ss || {}; for (const k of [a, b, cur[a], cur[b]]) if (k) ss[k] = ""; if (b) { ss[a] = b; ss[b] = a; } doc.ss = ss; ui.ssPick = false; if (await saveSession(doc)) { toast(b ? "Superset: " + a + " + " + b : "Superset removed"); render(); } }
async function syncNotion() { return false; } // Notion sync lives in Brain OS only
async function finishSession() {
  const doc = clone(curDoc());
  if (!doc.sets.some(x => !x.skipped)) { toast("Log a set first"); return; }
  doc.done = true; doc.finished = new Date().toISOString();
  if (!(await saveSession(doc))) return;
  if (ROT.includes(doc.session) && D.targets) {
    const rows = clone(D.targets.rows), sfx = l => /\/arm|\/side/.test(l) ? l.replace(/^[\d.\s]+kg/, "").replace(/^/, " kg") : " kg";
    for (const r of rows) {
      if (r.session !== doc.session) continue;
      const done = doc.sets.filter(x => x.exercise === r.exercise && !x.skipped);
      if (!done.length) { r.note = doc.sets.some(x => x.exercise === r.exercise && x.skipped) ? "Skipped " + doc.date.slice(5) : r.note; continue; }
      if (r.iv) { const last = done[done.length - 1], fin = done.some(x => x.iv && x.iv.done);
        if (fin && r.iv.wk >= r.iv.plan.length) { r.call = "done"; r.note = "Plan complete"; }
        else if (fin) { r.iv.wk = Math.min(r.iv.plan.length, (last.iv?.wk || r.iv.wk) + 1); r.call = "up"; r.note = "Up to week " + r.iv.wk; }
        else { r.call = "same"; r.note = "Repeat week " + r.iv.wk; }
        r.target = "1 × " + totalMin(r.iv); continue; }
      if (CARDIO(r.exercise)) { const mins = done.reduce((t, x) => t + (x.minutes || x.reps || 0), 0), km = done.reduce((t, x) => t + (x.km || 0), 0); r.note = `Last: ${mins} min${km ? " · " + +km.toFixed(1) + " km" : ""}`; r.call = "cardio";
        // Steady cardio progresses by time: hit the planned minutes and the next session adds 5 (up to 60)
        const want = +((String(r.target || "").match(/×\s*(\d+)/) || [])[1] || 0);
        if (PROF && PROF.goal !== "preg" && want && mins >= want && want < 60) { const nx = Math.min(60, want + 5); r.target = "1 × " + nx; r.note += ` · up to ${nx} min next`; r.call = "up"; }
        continue; }
      const top = topOf(r.target), lo = lowOf(r.target), reps = done.map(x => x.reps), preg = PROF && PROF.goal === "preg";
      const rirs = done.map(x => x.rir).filter(x => x != null), rirAvg = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
      const allTop = top && done.every(x => x.reps >= top);
      if (BW(r.exercise)) { r.load = "BW";
        if (preg) { r.note = "Same again: " + reps.join(" / "); r.call = "hold"; continue; }
        const nx = allTop && PROF && nextRung(r.exercise);
        if (nx) { r.note = `Moved up from ${r.exercise} · start at the bottom of the range`; r.exercise = nx; r.call = "up"; r.miss = 0; r.last = null; continue; }
        r.note = allTop ? "Up from " + Math.min(...reps) + " reps · add a rep per set" + (/pull-up|dips/i.test(r.exercise) ? " or add weight" : "") : "Beat " + reps.join(" / "); r.call = allTop ? "up" : "same"; continue; }
      const max = Math.max(...done.map(x => x.load_kg));
      if (isDeload(doc.date)) { r.note = "Deload done · back to " + (parseFloat(r.load) || max) + " kg next week"; r.call = "deload"; continue; }
      if (preg) { r.load = max + sfx(r.load); r.note = "Hold steady at " + max + " kg · keep 2–3 reps in reserve"; r.call = "hold"; continue; }
      const R = GOALRULES(), goal = PROF && PROF.goal, st = STEP(r.exercise);
      // Stall check: no more weight, and no more total reps at that weight → after the goal's limit, reset lighter and build back up
      const tot = done.filter(x => x.load_kg === max).reduce((t, x) => t + x.reps, 0), prev = r.last || null;
      r.miss = prev && max <= prev.l && !(max === prev.l && tot > prev.r) ? (r.miss || 0) + 1 : 0; r.last = { l: max, r: tot };
      if (r.miss >= R.stall) { const dl = Math.max(st, Math.round(max * R.reset / st) * st);
        r.load = dl + sfx(r.load); r.call = "down"; r.miss = 0; r.last = null;
        // Strength: a second stall on the same lift drops the reps too, so you can keep adding weight
        if (goal === "strength" && r.resets >= 1 && /×\s*\d+\s*[–-]\s*\d+/.test(r.target) && lo > 2) { r.target = r.target.replace(/(\d+)\s*[–-]\s*(\d+)\s*$/, `${Math.max(2, lo - 2)}–${Math.max(3, top - 2)}`); r.note = `Stalled again · ${dl} kg with fewer reps (${r.target}) to keep adding weight`; r.resets = 0; }
        else { r.note = `Stalled ${R.stall} sessions · reset to ${dl} kg and build back up`; r.resets = (r.resets || 0) + 1; }
        continue; }
      if (goal === "fat" && !allTop && prev && max === prev.l && tot >= prev.r * .95) { r.load = max + sfx(r.load); r.note = "Strength held in a deficit · that's a win. Same weight, beat " + reps.join(" / "); r.call = "same"; continue; }
      if (allTop) {
        // RIR: lots left in the tank → bigger jump; grinding (0 RIR) → smaller jump, or hold for run-and-lift legs
        const legs = /squat|deadlift|lunge|leg|hip thrust|step-up|calf|hack/i.test(r.exercise);
        if (goal === "hybrid" && legs && rirAvg != null && rirAvg < 1) { r.load = max + sfx(r.load); r.note = "Top reps but grinding · hold so your legs stay fresh for running"; r.call = "hold"; continue; }
        const jump = rirAvg != null && rirAvg >= 3 ? st * 2 : rirAvg != null && rirAvg < 1 && st > 1.25 ? st / 2 : st;
        r.load = (max + jump) + sfx(r.load); r.note = "Up from " + max + " kg" + (jump > st ? " · easy sets, bigger jump" : jump < st ? " · tough sets, small jump" : ""); r.call = "up"; continue; }
      if (lo && rirAvg != null && rirAvg <= 0 && done.some(x => x.reps < lo)) { r.load = max + sfx(r.load); r.note = `Below ${lo} reps at 0 RIR · if it stays this hard, drop ${st} kg`; r.call = "same"; continue; }
      r.load = max + sfx(r.load); r.note = "Beat " + reps.join(" / "); r.call = "same";
    }
    const nextName = ROT[(ROT.indexOf(doc.session) + 1) % ROT.length], base = new Date(doc.date + "T00:00:00");
    for (const r of rows) { r.next = r.session === nextName; if (r.session === doc.session) { const d = new Date(base); d.setDate(d.getDate() + 7); r.due = iso(d); } }
    const nd = new Date(base); if (DAYS[nextName] == null) nd.setDate(nd.getDate() + 1); else do { nd.setDate(nd.getDate() + 1); } while (nd.getDay() !== DAYS[nextName]);
    for (const r of rows) if (r.session === nextName) r.due = iso(nd);
    try { await db.doc("program/targets").set({ rows, updated: new Date().toISOString() }); D.targets = { rows }; } catch { toast("Targets not saved"); }
    nextTime(doc, rows.filter(r => r.session === doc.session).sort((a, b) => a.order - b.order));
  }
  ui.override = null; ui.ex = null; ui.exClosed = false; toast("Session complete"); setTimeout(checkAch, 400);
  ui.view = "quests"; window.scrollTo(0, 0); // leave Today so the next workout can't be tapped by accident

  if (!doc.notion && hasMcp()) syncNotion(doc).then(ok => { if (ok) { doc.notion = true; saveSession(doc); } toast(ok ? "Synced to Notion" : "Notion sync pending: Claude will sync it"); });
  render();
}
async function logRun(f) {
  const d = parseFloat(String(f.dist.value).replace(",", ".")), t = parseFloat(String(f.time.value).replace(",", ".")), h = parseInt(f.hr.value, 10);
  if (!(d > 0) || !(t > 0)) { toast("Enter distance and time"); return; }
  if (!db) { toast("Open Brain OS in claude.ai to save."); return; }
  const sv = f.sess.value, [pw, ps] = sv === "other" ? [0, 0] : sv.split("-").map(Number), pace = t / d, pm = Math.floor(pace), psec = Math.round((pace - pm) * 60);
  const doc = { date: today(), week: weekOf(today()), plan_week: pw || null, session: ps || null, detail: sv === "other" ? "Free run" : `W${pw} S${ps} run/walk (Apple Watch)`, dist_km: Math.round(d * 100) / 100, total_min: Math.round(t * 10) / 10, pace: `${pm}:${String(psec).padStart(2, "0")}`, source: "watch", surface: "outdoor" };
  if (pw) { const [pn, pr] = PLAN[pw]; doc.run_min = Math.round(pn * pr / 60); doc.walk_min = Math.max(0, Math.round(t - doc.run_min)); } else doc.run_min = Math.round(t);
  if (h > 0) doc.avg_hr = h;
  try { await db.doc("runs/" + today() + "_watch" + (sv === "other" ? "_free" : "_W" + pw + "S" + ps)).set(doc); D.runs = D.runs.filter(r => !(r.date === doc.date && r.plan_week === doc.plan_week && r.session === doc.session)).concat([doc]); cache(); toast("Run logged"); render(); } catch { toast("Run not saved"); }
}

/* ---------- rest timer (floating, survives navigation) ---------- */
const T = { end: 0, dur: 0, h: null, last: 0, ctx: null, lock: null };
function beep(f, len, at = 0) { try { if (!T.ctx) T.ctx = new (window.AudioContext || window.webkitAudioContext)(); const c = T.ctx; if (c.state === "suspended") c.resume(); const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.connect(g); g.connect(c.destination); const t = c.currentTime + at; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.start(t); o.stop(t + len); } catch { } }
function timerEl() {
  let t = document.getElementById("restTimer");
  if (!t) { t = document.createElement("div"); t.id = "restTimer"; t.className = "rest"; t.setAttribute("role", "timer"); document.body.appendChild(t);
    t.addEventListener("click", e => { const b = e.target.closest("[data-rt]"); if (!b) return; const a = b.dataset.rt; if (a === "-") { T.end -= 15000; T.adj -= 15; } else if (a === "+") { T.end += 15000; T.adj += 15; } else stopTimer(); learnRest(); tick(); }); }
  return t;
}
async function startTimer(sec, ex) {
  T.ex = ex || null; T.adj = 0; T.dur = sec; T.end = Date.now() + sec * 1000; T.last = 0; beep(1, .001);
  const t = timerEl(); t.innerHTML = `<div class="rest-bar"><i></i></div><button class="rest-btn" data-rt="-" aria-label="Minus 15 seconds">−15</button><b id="restClock">${fmt(sec)}</b><button class="rest-btn" data-rt="+" aria-label="Plus 15 seconds">+15</button><button class="rest-btn x" data-rt="x" aria-label="Stop timer">✕</button>`; t.classList.add("on"); document.body.classList.add("resting");
  clearInterval(T.h); T.h = setInterval(tick, 250); tick();
  try { T.lock = await navigator.wakeLock?.request("screen"); } catch { }
}
// Remember the rest you prefer for this exercise once you adjust it
function learnRest() { if (!T.ex || !T.adj) return; RESTL[T.ex] = Math.max(30, Math.min(300, T.dur + T.adj)); try { localStorage.setItem("il-rest", JSON.stringify(RESTL)); } catch { } }
function stopTimer() { clearInterval(T.h); T.h = null; document.body.classList.remove("resting"); const t = document.getElementById("restTimer"); t && t.classList.remove("on"); try { T.lock?.release(); } catch { } }
function tick() {
  const t = document.getElementById("restTimer"); if (!t) return;
  const left = (T.end - Date.now()) / 1000, c = t.querySelector("#restClock"); if (!c) return;
  c.textContent = fmt(left); t.querySelector(".rest-bar i").style.width = Math.min(100, (1 - left / T.dur) * 100) + "%"; t.classList.toggle("warn", left <= 10 && left > 0);
  const s = Math.ceil(left); if (s <= 10 && s > 0 && s !== T.last) { T.last = s; beep(s <= 3 ? 990 : 660, .1); }
  if (left <= 0) { c.textContent = "Go"; t.classList.add("done"); beep(880, .2); beep(880, .2, .3); beep(1175, .4, .6); try { navigator.vibrate?.([300, 150, 300]); } catch { } clearInterval(T.h); T.h = null; setTimeout(() => { if (!T.h) { t.classList.remove("on", "done", "warn"); document.body.classList.remove("resting"); } }, 6000); }
}
document.addEventListener("visibilitychange", () => { if (T.h && document.visibilityState === "visible") tick(); });


/* =================== Part 2: Progress, Coach, Run intervals =================== */
const SIL="M100 52C92 52 88 56 86 61C74 64 58 64 50 72C40 81 39 96 38 110C36 128 33 146 31 162C29 176 27 190 25 204L23 217C27 220 32 219 34 214C38 196 44 178 48 161C52 147 57 133 63 121L74 141C77 160 76 178 72 197C66 215 63 238 64 258C65 280 68 300 71 318C66 336 66 356 71 371C74 381 84 383 87 376C90 361 91 345 90 327C91 305 93 283 95 263C97 247 98 233 100 225Z";
const PF={ /* front, left half; mirrored for right */
 "Front delts":"M72 66C58 67 46 74 43 89C42 99 46 106 51 109C56 96 62 84 74 74Z",
 "Side delts":"M52 72C45 78 41 88 41 98L47 101C47 91 51 82 57 75Z",
 Forearms:"M40 151C34 163 30 180 28 199C30 202 33 203 35 202C41 188 48 173 52 156C49 151 44 149 40 151Z",
 Chest:"M98 75L98 112C88 117 74 115 65 107C61 97 64 85 73 77C81 73 90 73 98 75Z",
 Biceps:"M46 110C41 120 39 134 41 147C45 152 51 150 53 141C55 129 55 117 52 109Z",
 Abs:"M88 118h10v15h-10zM88 136h10v15h-10zM88 154h10v15h-10zM88 172h10v18h-10zM85 118C81 123 78 133 78 147C78 163 79 177 81 187L85 185Z",
 Quads:"M72 203C65 226 65 256 68 282C71 300 80 310 89 308C95 288 97 260 96 234C94 218 86 206 72 203Z",
 Calves:"M71 323C68 338 69 354 74 367L86 367C89 351 89 334 86 320Z"};
const PB={
 Back:"M100 57L100 110C92 98 84 85 75 73C84 68 92 63 100 57ZM98 113L98 160C91 166 85 167 80 158C72 140 64 116 64 98C74 104 88 109 98 113Z",
 "Rear delts":"M72 66C58 67 46 74 43 89C42 99 46 106 51 109C56 96 62 84 74 74Z",
 "Side delts":"M52 72C45 78 41 88 41 98L47 101C47 91 51 82 57 75Z",
 Forearms:"M40 151C34 163 30 180 28 199C30 202 33 203 35 202C41 188 48 173 52 156C49 151 44 149 40 151Z",
 Triceps:"M46 110C41 120 39 134 41 147C45 152 51 150 53 141C55 129 55 117 52 109Z",
 "Lower back":"M89 163L99 162L99 197L87 197Z",
 Glutes:"M99 201C99 227 92 241 78 241C69 239 65 227 68 211C71 201 83 197 99 201Z",
 Hamstrings:"M68 245C65 268 66 291 71 308L90 308C94 288 96 264 95 245Z",
 Calves:"M69 317C63 332 65 352 71 364C78 369 86 364 88 353C90 339 88 325 85 317Z"};
const RULES="";
const DELOAD = ["2027-01-11", "2027-01-17"];
const MESO2_START = new Date("2026-12-07T00:00:00");
const SHORT = { "Upper A": "UA", "Upper B": "UB", "Lower A": "LA", "Lower B": "LB", "Extra": "+" };
const LIFTN = [["Barbell squat", "Squat"], ["Barbell bench press", "Bench"], ["Incline barbell bench press", "Incline bench"], ["Overhead press", "OHP"], ["Romanian deadlift", "RDL"], ["Pull-ups", "Pull-ups"]];
const WU = 300, CD = 300;
const P2 = { ptab: "lifts", hm: "7", cm: 0, cday: null, lopen: {} };

function series(ex) { const by = {}; for (const x of allSets()) if (x.exercise === ex) { const v = e1(x); if (!by[x.date] || v > by[x.date]) by[x.date] = v; } return Object.entries(by).sort((a, b) => a[0] < b[0] ? -1 : 1); }
function lineChart(pts) {
  if (pts.length < 2) return `<div class="note">Needs 2+ sessions for a chart.</div>`;
  const W = 320, H = 120, P = 26, vs = pts.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo) * .15 || 1, y0 = lo - pad, y1 = hi + pad;
  const t0 = +new Date(pts[0][0]), t1 = +new Date(pts[pts.length - 1][0]) || t0 + 1;
  const X = d => P + (+new Date(d) - t0) / (t1 - t0 || 1) * (W - P - 8), Y = v => H - 16 - (v - y0) / (y1 - y0) * (H - 28);
  const line = pts.map(p => X(p[0]).toFixed(1) + "," + Y(p[1]).toFixed(1)).join(" ");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend"><line class="ax" x1="${P}" y1="${H - 16}" x2="${W - 4}" y2="${H - 16}"/>
  <polygon class="ar" points="${X(pts[0][0])},${H - 16} ${line} ${X(pts[pts.length - 1][0])},${H - 16}"/><polyline class="ln" points="${line}"/>
  ${pts.map(p => `<circle class="dt" cx="${X(p[0])}" cy="${Y(p[1])}" r="3"/>`).join("")}
  <text x="2" y="${Y(hi) + 4}">${Math.round(hi)}</text><text x="2" y="${Y(lo) + 4}">${Math.round(lo)}</text>
  <text x="${P}" y="${H - 3}">${pts[0][0].slice(5)}</text><text x="${W - 4}" y="${H - 3}" text-anchor="end">${pts[pts.length - 1][0].slice(5)}</text></svg>`;
}
function barChart(m) {
  const ks = Object.keys(m).map(Number).sort((a, b) => a - b); if (!ks.length) return `<div class="note">No sets yet.</div>`;
  const W = 320, H = 110, max = Math.max(...ks.map(k => m[k])), bw = (W - 20) / ks.length, cur = weekOf(today());
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sets per week">${ks.map((k, i) => { const h = (m[k] / max) * (H - 34); return `<rect class="cb${k === cur ? " cur" : ""}" x="${10 + i * bw + bw * .15}" y="${H - 18 - h}" width="${bw * .7}" height="${h}" rx="4"/><text x="${10 + i * bw + bw / 2}" y="${H - 22 - h}" text-anchor="middle">${m[k]}</text><text x="${10 + i * bw + bw / 2}" y="${H - 4}" text-anchor="middle">W${k}</text>`; }).join("")}</svg>`;
}
function spark(s) {
  if (s.length < 2) return `<span class="spark"></span>`;
  const W = 90, H = 26, vs = s.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs) || 1;
  const pts = s.map((p, i) => `${(i / (s.length - 1) * W).toFixed(1)},${(H - 2 - (p[1] - lo) / ((hi - lo) || 1) * (H - 4)).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--tint)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}
function bestSetOn(ex, date) { return allSets().filter(x => x.exercise === ex && x.date === date).sort((a, b) => b.load_kg - a.load_kg || b.reps - a.reps)[0] || null; }
// The coach's trail for one exercise: per session, ▲ heavier, = same weight (+/- reps), ▼ lighter
function callTrail(ex) {
  const by = {}; for (const x of allSets()) if (x.exercise === ex && !x.skipped) (by[x.date] = by[x.date] || []).push(x);
  const ds = Object.keys(by).sort(), out = []; let prev = null;
  for (const d of ds) { const xs = by[d], top = Math.max(...xs.map(x => x.load_kg || 0)), reps = xs.filter(x => (x.load_kg || 0) === top).reduce((t, x) => t + x.reps, 0);
    let c = "new", txt = "first";
    if (prev) { if (top > prev.top) { c = "up"; txt = "+" + +(top - prev.top).toFixed(1) + " kg"; } else if (top < prev.top) { c = "down"; txt = "−" + +(prev.top - top).toFixed(1) + " kg"; } else { c = "same"; const dr = reps - prev.reps; txt = (dr > 0 ? "+" : dr < 0 ? "−" : "±") + Math.abs(dr) + " reps"; } }
    out.push({ date: d, c, txt, top, reps }); prev = { top, reps }; }
  return out;
}
function trailHTML(ex) { const t = callTrail(ex).slice(-12); if (t.length < 2) return ""; const sym = { up: "▲", same: "=", down: "▼", new: "•" };
  return `<div class="trail" aria-label="Progression trail">${t.map(x => `<span class="tr c-${x.c}" title="${x.date}: ${x.top} kg · ${x.txt}"><b>${sym[x.c]}</b><i>${x.date.slice(8)}/${x.date.slice(5, 7)}</i></span>`).join("")}</div>
  <div class="note small">${(() => { const u = t.filter(x => x.c === "up").length, sm = t.filter(x => x.c === "same").length, d = t.filter(x => x.c === "down").length; return `Last ${t.length} sessions: ${u} ▲ heavier · ${sm} = same weight · ${d} ▼ lighter`; })()}</div>`; }
// Last week's recap
function recapData() {
  const m = new Date(mondayOf(today()) + "T00:00:00"); m.setDate(m.getDate() - 7); const wk = iso(m), end = new Date(m); end.setDate(end.getDate() + 7); const we = iso(end);
  const ss = D.sessions.filter(x => x.date >= wk && x.date < we && (x.sets || []).some(z => !z.skipped)); if (!ss.length) return null;
  const sets = ss.flatMap(x => (x.sets || []).filter(z => !z.skipped).map(z => ({ ...z, date: x.date })));
  const vol = Math.round(sets.reduce((t, z) => t + (z.load_kg || 0) * (z.reps || 0), 0));
  const { prs } = prsFor(), pr = [...prs].filter(k => k.slice(0, 10) >= wk && k.slice(0, 10) < we).length;
  let up = 0, same = 0, down = 0; for (const ex of new Set(sets.map(z => z.exercise))) for (const t of callTrail(ex)) if (t.date >= wk && t.date < we) { if (t.c === "up") up++; else if (t.c === "same") same++; else if (t.c === "down") down++; }
  const q = quests(weekStats(wk)), qd = q.filter(([, , a, b]) => a >= b).length;
  const mus = {}; for (const z of sets) if (z.muscle) mus[z.muscle] = (mus[z.muscle] || 0) + 1; const ms = Object.entries(mus).sort((a, b) => b[1] - a[1]);
  return { wk, n: new Set(ss.map(x => x.session)).size, of: ROT.length, sets: sets.length, vol, pr, up, same, down, qd, qn: q.length, top: ms[0], low: ms.length > 2 ? ms[ms.length - 1] : null };
}
function recapCard(closable) {
  const r = recapData(); if (!r) return "";
  if (closable) { try { if (localStorage.getItem("il-recap-" + (window.__ilUid || "")) === r.wk) return ""; } catch { } }
  const d = new Date(r.wk + "T12:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" });
  return `<div class="card recap"><h2><span>Last week</span><span class="rhr"><span class="cnt">from ${d}</span>${closable ? `<button class="ib" data-tr="recapx" data-k="${r.wk}" aria-label="Dismiss">✕</button>` : ""}</span></h2>
    <div class="rgrid"><div><b>${r.n}/${r.of}</b><span>sessions</span></div><div><b>${r.sets}</b><span>sets</span></div><div><b>${(r.vol / 1000).toFixed(1)}t</b><span>lifted</span></div><div><b>${r.pr}</b><span>PRs</span></div></div>
    <div class="rcalls"><span class="c-up">▲ ${r.up} heavier</span><span class="c-same">= ${r.same} same weight</span><span class="c-down">▼ ${r.down} lighter</span></div>
    <div class="note">Quests ${r.qd}/${r.qn}${r.top ? ` · most work: ${esc(r.top[0])} (${r.top[1]} sets)` : ""}${r.low ? ` · least: ${esc(r.low[0])} (${r.low[1]})` : ""}</div></div>`;
}
function allLifts() {
  const rows = D.targets?.rows || [], seen = new Set(), out = [];
  for (const [ex, n] of LIFTN) if (rows.some(r => r.exercise === ex) || series(ex).length) { out.push([ex, n, "Main lifts"]); seen.add(ex); }
  const SH = { "Single-arm cable row": "1-arm cable row", "Seated cable row": "Seated row", "Overhead cable triceps extension": "Triceps extension", "Bayesian cable curl": "Bayesian curl", "Cable lateral raise": "Lateral raise", "Cable reverse fly": "Reverse fly", "Smith standing calf raise": "Calf raise", "Cable crossover fly": "Cable fly" };
  const acc = [...new Set([...rows.slice().sort((a, b) => ROT.indexOf(a.session) - ROT.indexOf(b.session) || a.order - b.order).map(r => r.exercise), ...allSets().map(x => x.exercise)])].filter(e => !seen.has(e));
  for (const ex of acc) out.push([ex, SH[ex] || ex, "Accessories"]);
  return out.filter(([ex]) => series(ex).length);
}
function mesoCard() {
  if (GEN()) return "";
  const W = 6, cur = Math.floor((new Date(today() + "T00:00:00") - MESO2_START) / 864e5 / 7) + 1, wk = [];
  for (let w = 1; w <= W; w++) { const m = new Date(MESO2_START); m.setDate(m.getDate() + (w - 1) * 7); const ms = iso(m);
    wk.push({ w, lifts: new Set(D.sessions.filter(x => mondayOf(x.date) === ms && ROT.includes(x.session) && (x.sets || []).some(z => !z.skipped)).map(x => x.session)).size, runs: D.runs.filter(r => mondayOf(r.date) === ms).length, dl: w === W }); }
  const pct = Math.max(0, Math.min(100, Math.round((new Date(today()) - MESO2_START) / 864e5 / (W * 7) * 100)));
  return `<div class="card"><h2><span>Mesocycle 2</span><span class="cnt">${pct}%</span></h2><div class="note">${cur <= 5 ? `Week ${cur} of 5 · accumulation` : cur === 6 ? "Week 6 · deload" : "Mesocycle complete"}</div>
  <div class="bar"><i style="width:${pct}%"></i></div>
  <div class="meso">${wk.map(x => `<div class="mw${x.w === cur ? " cur" : ""}${x.dl ? " dl" : ""}"><span>${x.dl ? "Deload" : "W" + x.w}</span><span class="dots">${[0, 1, 2, 3].map(i => `<i class="${i < x.lifts ? "on" : ""}"></i>`).join("")}</span><span class="dots rd">${[0, 1].map(i => `<i class="${i < x.runs ? "on" : ""}"></i>`).join("")}</span></div>`).join("")}</div>
  <div class="note">Top row: lifts (4 a week). Bottom row: runs (2 a week). Deload 11–17 Jan: same sessions, 2 sets each, same load, stop ~3 reps short.</div></div>`;
}
function heat(v, target) { const t = Math.min(1, (v || 0) / target); return { fill: `color-mix(in srgb,var(--tint) ${Math.round(18 + t * 82)}%,var(--pane-2))`, op: (.35 + t * .65).toFixed(2), glow: t > .6 }; }
function bodySVG(L, side, target) {
  const set = side === "front" ? PF : PB, id = "g" + side;
  const parts = Object.entries(set).map(([m, d]) => { const h = heat(L[m], target), t = `<title>${m}: ${Math.round((L[m] || 0) * 10) / 10} sets</title>`;
    return `<g style="--mf:${h.fill};--mo:${h.op}"${h.glow ? ` filter="url(#${id}glow)"` : ""}><path class="m" d="${d}">${t}</path><path class="m" d="${d}" transform="translate(200 0) scale(-1 1)">${t}</path></g>`; }).join("");
  return `<svg viewBox="20 0 160 392" role="img" aria-label="${side} muscle map"><defs><filter id="${id}glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
  <g transform="translate(5 0) scale(.95 1)"><g class="sil"><ellipse cx="100" cy="30" rx="14" ry="18"/><path d="${SIL}"/><path d="${SIL}" transform="translate(200 0) scale(-1 1)"/></g>${parts}</g>
  <text x="100" y="390" text-anchor="middle" font-size="11" fill="var(--text-2)" letter-spacing="2">${side === "front" ? "FRONT" : "BACK"}</text></svg>`;
}
function planAhead(days) {
  const out = {}, d = new Date(today() + "T00:00:00"); let n = nextSession(), rn = nextRun(); const doneToday = D.sessions.some(x => x.date === today() && x.done);
  for (let i = 0; i < days; i++) { const ds = iso(d), wd = d.getDay();
    if (DAYS[n] === wd && !(ds === today() && doneToday)) { (out[ds] = out[ds] || []).push({ t: "lift", s: n }); n = ROT[(ROT.indexOf(n) + 1) % ROT.length]; }
    if (RUN_DAYS.includes(wd) && !D.runs.some(r => r.date === ds)) { (out[ds] = out[ds] || []).push({ t: "run", s: `W${rn.w} S${rn.s}` }); rn = rn.s >= 2 ? { w: Math.min(8, rn.w + 1), s: 1 } : { w: rn.w, s: 2 }; }
    d.setDate(d.getDate() + 1); }
  return out;
}
// Short calendar label for any workout name: known short code, else initials ("Run A" → "RA", "Push" → "PU")
const abbr = n => SHORT[n] || (String(n || "").trim().split(/\s+/).length > 1 ? String(n).trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2) : String(n || "•").slice(0, 2)).toUpperCase();
function calView() {
  const base = new Date(today() + "T00:00:00"), m = new Date(base.getFullYear(), base.getMonth() + P2.cm, 1), y = m.getFullYear(), mo = m.getMonth(), first = (m.getDay() + 6) % 7, dim = new Date(y, mo + 1, 0).getDate();
  const { prs } = prsFor(), prDays = new Set([...prs].map(k => k.slice(0, 10))), plan = planAhead(70), done = {};
  for (const x of D.sessions) if ((x.sets || []).some(z => !z.skipped)) (done[x.date] = done[x.date] || []).push({ t: "lift", s: x.session });
  for (const r of D.runs) (done[r.date] = done[r.date] || []).push({ t: "run", s: r.plan_week ? `W${r.plan_week} S${r.session}` : "Run", km: r.dist_km });
  let cells = ""; for (let i = 0; i < first; i++) cells += `<div class="cd empty"></div>`;
  for (let dd = 1; dd <= dim; dd++) {
    const ds = `${y}-${String(mo + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`, Dn = done[ds] || [], Pl = ds >= today() ? (plan[ds] || []) : [];
    const ev = Dn.map(e => `<span class="ev ${e.t}">${e.t === "run" ? "R" : abbr(e.s)}</span>`).join("") + Pl.filter(p => !Dn.some(e => e.t === p.t)).map(e => `<span class="ev ${e.t} plan">${e.t === "run" ? "R" : abbr(e.s)}</span>`).join("");
    cells += `<button class="cd${ds === today() ? " today" : ""}${ds >= DELOAD[0] && ds <= DELOAD[1] ? " deload" : ""}${P2.cday === ds ? " picked" : ""}" data-tr="cday" data-k="${ds}"><span class="dn">${dd}${prDays.has(ds) ? `<i class="prdot"></i>` : ""}</span><span class="evs">${ev}</span></button>`;
  }
  const sel = P2.cday || today(), SD = done[sel] || [], SP = sel >= today() ? (plan[sel] || []) : [];
  const detail = D.sessions.filter(x => x.date === sel).map(x => { const by = {}; for (const z of x.sets || []) (by[z.exercise] = by[z.exercise] || []).push(z);
      return `<div class="row"><div class="l"><b>${esc(x.session)}</b></div><div class="r">${(x.sets || []).filter(z => !z.skipped).length} sets</div></div>` + Object.entries(by).map(([e, zs]) => `<div class="hrow"><span>${esc(e)}</span><span>${zs[0].skipped ? "Skipped" : zs.map(z => (z.bodyweight ? "BW" : z.load_kg) + "×" + z.reps).join(", ")}</span></div>`).join(""); }).join("")
    + SD.filter(e => e.t === "run").map(e => `<div class="row"><div class="l"><b>Run ${esc(e.s)}</b></div><div class="r">${e.km ? e.km + " km" : ""}</div></div>`).join("")
    + SP.filter(p => !SD.some(e => e.t === p.t)).map(p => `<div class="row"><div class="l"><b>Planned: ${esc(p.t === "run" ? "Run " + p.s : p.s)}</b></div></div>`).join("");
  return `<div class="card"><div class="calhead"><button class="btn sm" data-tr="cm" data-d="-1" aria-label="Previous month">‹</button><h2 class="calt">${m.toLocaleString("en-AU", { month: "long", year: "numeric" })}</h2><button class="btn sm" data-tr="cm" data-d="1" aria-label="Next month">›</button></div>
  <div class="cal">${["M", "T", "W", "T", "F", "S", "S"].map(d => `<div class="cw">${d}</div>`).join("")}${cells}</div>
  <div class="legend2"><span><span class="ev lift">UA</span> Lift</span><span><span class="ev run">R</span> Run</span><span><span class="ev lift plan">LB</span> Planned</span><span><i class="prdot"></i> PR</span><span><i class="dlsw"></i> Deload</span></div></div>
  <div class="card"><div class="lbl">${new Date(sel + "T12:00:00").toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "short" })}${sel >= DELOAD[0] && sel <= DELOAD[1] ? " · Deload week" : ""}</div>${detail || `<div class="note">Rest day.</div>`}</div>`;
}
function logView() {
  // Lifts and runs together, newest first
  const fmt = d => new Date(d + "T12:00:00").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" });
  const items = [...D.sessions.map(s => ({ d: s.date, k: 0, s })), ...D.runs.map(r => ({ d: r.date, k: 1, r }))].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : a.k - b.k).slice(0, 30);
  if (!items.length) return `<div class="card"><div class="note">No sessions yet.</div></div>`;
  return items.map(it => {
    if (it.r) { const r = it.r, bits = [r.dist_km ? r.dist_km + " km" : "", r.total_min ? r.total_min + " min" : "", r.pace ? r.pace + "/km" : "", r.avg_hr ? r.avg_hr + " bpm" : ""].filter(Boolean);
      return `<div class="card runlog"><h2><span>🏃 ${r.plan_week ? `Run · W${r.plan_week} S${r.session}` : "Free run"}</span><span class="cnt">${fmt(r.date)}${r.week ? " · W" + r.week : ""}</span></h2>
        ${r.detail ? `<div class="hrow"><span>Plan</span><span>${esc(r.detail)}</span></div>` : ""}<div class="hrow"><span>Result</span><span>${esc(bits.join(" · ")) || "Done"}</span></div>
        ${r.run_min ? `<div class="hrow"><span>Running</span><span>${r.run_min} min${r.run_kmh ? " at " + r.run_kmh + " km/h" : ""}</span></div>` : ""}${r.walk_min ? `<div class="hrow"><span>Walking</span><span>${r.walk_min} min${r.walk_kmh ? " at " + r.walk_kmh + " km/h" : ""}</span></div>` : ""}${r.surface ? `<div class="hrow"><span>Where</span><span>${esc(r.surface === "treadmill" ? "Treadmill" : r.surface === "outdoor" ? "Outdoors" : r.surface)}${r.source === "watch" ? " · Apple Watch" : ""}</span></div>` : ""}</div>`; }
    const s = it.s, by = {}; for (const x of s.sets || []) (by[x.exercise] = by[x.exercise] || []).push(x);
    return `<div class="card"><h2><span>${esc(s.session)}</span><span class="cnt">${fmt(s.date)} · W${s.week}</span></h2>${(() => { const vol = (s.sets || []).filter(x => !x.skipped).reduce((t, x) => t + (x.load_kg || 0) * x.reps, 0), n = (s.sets || []).filter(x => !x.skipped).length; return `<div class="lgsum">${n} sets · ${(vol / 1000).toFixed(1)} t lifted</div>`; })()}
      ${Object.entries(by).map(([ex, xs]) => { if (xs[0].skipped) return `<div class="lgrow"><b>${esc(ex)}</b><span class="lgs skip">Skipped</span></div>`;
        if (CARDIO(ex)) return xs.map(x => { const v = x.iv || {}, bits = [(x.minutes || x.reps) + " min", x.km ? x.km + " km" : "", v.run_kmh ? "run " + v.run_kmh + " km/h" : "", v.walk_kmh ? "walk " + v.walk_kmh + " km/h" : "", v.wk ? "week " + v.wk + (v.done ? " ✓" : "") : ""].filter(Boolean);
          return `<div class="lgrow"><b>${esc(ex)}</b><span class="lgs"><em>${esc(bits.join(" · "))}</em></span></div>`; }).join("");
        // group consecutive sets at the same weight: "100 kg · 8 8 6"
        const g = []; for (const x of xs) { const w = x.bodyweight ? "BW" : x.load_kg + " kg"; if (g.length && g[g.length - 1].w === w) g[g.length - 1].r.push(x.reps); else g.push({ w, r: [x.reps] }); }
        return `<div class="lgrow"><b>${esc(ex)}</b><span class="lgs">${g.map(z => `<em>${esc(z.w)}</em>${z.r.map(r => `<i>${r}</i>`).join("")}`).join('<u></u>')}</span></div>`; }).join("")}</div>`; }).join("");
}
function vProgress() {
  const sub = `<div class="segbar">${[["lifts", "Lifts"], ["body", "Body"], ["cal", "Calendar"], ["log", "Log"]].map(([k, l]) => `<button class="segb ${P2.ptab === k ? "on" : ""}" data-tr="ptab" data-k="${k}">${l}</button>`).join("")}</div>`;
  let body = "";
  if (P2.ptab === "cal") body = calView();
  else if (P2.ptab === "log") body = logView();
  else if (P2.ptab === "body") {
    const L = muscleLoad(P2.hm), target = P2.hm === "7" ? 10 : P2.hm === "14" ? 20 : 40;
    const order = ["Chest", "Back", "Front delts", "Side delts", "Rear delts", "Biceps", "Triceps", "Abs", "Quads", "Hamstrings", "Glutes", "Calves", "Lower back", "Forearms"];
    body = `<div class="chips">${[["7", "7 days"], ["14", "14 days"], ["28", "28 days"]].map(([k, l]) => `<button class="chipb ${P2.hm === k ? "on" : ""}" data-tr="hm" data-k="${k}">${l}</button>`).join("")}</div>
    <div class="card"><div class="bodymap">${bodySVG(L, "front", target)}${bodySVG(L, "back", target)}</div>
    <div class="hlegend"><span>0</span><i></i><span>${target}+ sets</span></div>
    <div class="mlist">${order.map(m => `<div><span>${m}</span><b class="${(L[m] || 0) >= target ? "ok" : ""}">${Math.round((L[m] || 0) * 10) / 10}</b></div>`).join("")}</div></div>
    <div class="note">Direct sets count 1; helper muscles get partial credit (bench → triceps ½). Aim for about 10 hard sets per muscle per week.</div>`;
  } else {
    const cut = (() => { const d = new Date(today() + "T00:00:00"); d.setDate(d.getDate() - 28); return iso(d); })(), inPlan = new Set((D.targets?.rows || []).map(r => r.exercise));
    const all = allLifts(), dormant = all.filter(([ex]) => !inPlan.has(ex) && series(ex).slice(-1)[0][0] < cut), lifts = all.filter(l => !dormant.includes(l));
    const liftCard = ([ex, n, grp], ix, arr) => {
      const hdr = "";
      const s = series(ex), last = s[s.length - 1][1], prevS = s.length > 1 ? s[s.length - 2] : s[0], d = last - prevS[1], bw = BW(ex), acc = grp === "Accessories", open = P2.lopen[ex];
      let right; if (acc) { const f = bestSetOn(ex, prevS[0]), l = bestSetOn(ex, s[s.length - 1][0]), dl = l.load_kg - f.load_kg, dr = l.reps - f.reps; right = `<b>${l.load_kg} kg × ${l.reps}</b><span class="delta${dl < 0 || (!dl && dr < 0) ? " neg" : ""}">${s.length < 2 ? "first" : (dl ? (dl > 0 ? "+" : "") + dl + " kg" : (dr >= 0 ? "+" : "") + dr + " reps") + " vs last"}</span>`; }
      else right = `<b>${Math.round(last)}${bw ? " reps" : " kg"}</b><span class="delta${d < 0 ? " neg" : ""}">${s.length < 2 ? "first" : (d >= 0 ? "+" : "") + Math.round(d) + " vs last"}</span>`;
      const hist = open ? D.sessions.filter(x => (x.sets || []).some(z => z.exercise === ex && !z.skipped)).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 6) : [];
      return (arr ? hdr : "") + `<div class="card lcard2"><button class="lifthead" data-tr="lopen" data-k="${esc(ex)}" aria-expanded="${!!open}"><span class="ln2">${esc(n)}</span>${spark(s)}<span class="lr">${right}</span></button>
        ${open ? lineChart(s) + trailHTML(ex) + hist.map(x => `<div class="hrow"><span>${x.date.slice(5)} · ${esc(x.session)}</span><span>${x.sets.filter(z => z.exercise === ex && !z.skipped).map(z => (z.bodyweight ? "BW" : z.load_kg) + "×" + z.reps).join(", ")}</span></div>`).join("") : ""}</div>`;
    };
    body = mesoCard() + lifts.map((l, ix) => { const prevG = ix && lifts[ix - 1][2]; return (ix === 0 || prevG !== l[2] ? `<div class="lbl gl">${l[2]}</div>` : "") + liftCard(l, ix, null); }).join("")
      + (dormant.length ? `<details class="dormant" ${P2.dorm ? "open" : ""}><summary data-tr="dorm">Not done lately <span>${dormant.length} exercise${dormant.length > 1 ? "s" : ""} · over 4 weeks ago</span></summary>${dormant.map((l, ix) => liftCard(l, ix, null)).join("")}</details>` : "")
      + `<div class="card"><h2><span>Sets per week</span></h2>${(() => { const m = {}; for (const x of allSets()) { const w = weekOf(x.date); m[w] = (m[w] || 0) + 1; } return barChart(m); })()}</div>`
      + (() => { const rs = [...D.runs].sort((a, b) => a.date < b.date ? -1 : 1), tot = rs.reduce((a, r) => a + (+r.dist_km || 0), 0), rm = rs.reduce((a, r) => a + (+r.run_min || 0), 0), ser = rs.map(r => [r.date, +r.run_min || 0]), op = P2.lopen.__run;
        return `<div class="card lcard2"><button class="lifthead" data-tr="lopen" data-k="__run" aria-expanded="${!!op}"><span class="ln2">${rs.length} runs</span>${spark(ser)}<span class="lr"><b>${tot.toFixed(1)} km</b><span class="delta">${rm} min</span></span></button>${op ? lineChart(ser) : ""}</div>`; })()
      + `<div class="note">Tap a lift for its chart and history. Main lifts show estimated 1RM (load × (1 + reps/30)); pull-ups show best reps. Accessories show the best set and the change since your first session.</div>`;
  }
  return head("Progress") + sub + body;
}

/* ---------- coach ---------- */
const CO = { msgs: [], busy: false, sample: null, tts: null, dict: null, listening: false, voice: (() => { try { return localStorage.getItem("il-voice") !== "0"; } catch { return true; } })(), ab: null, draft: "", loaded: false };
function coachContext() {
  const ss = [...D.sessions].sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 8).reverse();
  const hist = ss.map(s => s.date + " " + s.session + ": " + Object.entries((s.sets || []).reduce((m, x) => { (m[x.exercise] = m[x.exercise] || []).push(x.skipped ? "skipped" : (x.bodyweight ? "BW" : x.load_kg) + "x" + x.reps + (x.rir != null ? "@" + x.rir : "")); return m; }, {})).map(([e, v]) => e + " " + v.join(",")).join("; ")).join("\n");
  const tg = (D.targets?.rows || []).map(r => (r.next ? "* " : "") + r.session + " | " + r.exercise + " | " + r.load + " | " + r.target + " | " + (r.note || "") + " | due " + r.due).join("\n");
  const cur = curDoc(), x = xp();
  return `Today: ${today()} (week ${weekOf(today())}). Level ${x.lv}, ${x.total} XP.\nCurrent session (${cur.session}${cur.done ? ", finished" : ""}): ${(cur.sets || []).map(s => s.skipped ? s.exercise + " skipped" : s.exercise + " " + (s.bodyweight ? "BW" : s.load_kg) + "x" + s.reps).join("; ") || "no sets yet"}.${ui.ex ? " He is on: " + ui.ex + "." : ""}\nTargets (* = next session):\n${tg}\nRecent sessions:\n${hist}\nRuns: ${D.runs.map(r => r.date + " W" + r.plan_week + "S" + r.session).join(", ")}`;
}
function md(t) {
  const lines = esc(t).split("\n"); let h = "", list = false;
  const inl = x => x.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>");
  for (const l of lines) { const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/), hd = l.match(/^#{1,6}\s+(.*)/);
    if (li) { if (!list) { h += "<ul>"; list = true; } h += "<li>" + inl(li[1]) + "</li>"; continue; }
    if (list) { h += "</ul>"; list = false; } if (hd) h += "<h4>" + inl(hd[1]) + "</h4>"; else if (l.trim()) h += "<p>" + inl(l) + "</p>"; }
  return h + (list ? "</ul>" : "");
}
function parseProp(t) { const m = t.match(/PROPOSE:\s*(\[[\s\S]*\])\s*$/); if (!m) return { text: t, prop: null }; try { return { text: t.slice(0, m.index).trim(), prop: JSON.parse(m[1]) }; } catch { return { text: t, prop: null }; } }
async function saveChat() { if (db) try { await db.doc("coach/thread").set({ msgs: CO.msgs.slice(-80) }); } catch { } }
function plain(t) { return t.replace(/[*#`_>]/g, "").replace(/^\s*[-•]\s+/gm, "").replace(/\n+/g, ". "); }
async function speakOut(t) { if (!CO.voice) return; try { if (CO.tts) await CO.tts.speak([{ text: plain(t).slice(0, 2000) }], { rate: 1.05 }); } catch { } }
async function ask(q, hidden) {
  if (!q.trim()) return;
  if (CO.busy) { toast("Still answering. Tap Stop to cancel."); return; }
  if (!CO.sample) { try { CO.sample = await Promise.race([window.claude.use("sample"), new Promise(r => setTimeout(() => r(null), 12000))]); } catch { } }
  if (!CO.sample) { CO.msgs.push({ r: "me", t: q.trim() }, { r: "ai", t: "Couldn't connect to the coach. Open Brain OS in claude.ai and try again." }); render(); return; }
  CO.msgs.push({ r: "me", t: q.trim(), at: new Date().toISOString() }); CO.busy = true;
  const live = { r: "ai", t: "Thinking…", at: new Date().toISOString() }; CO.msgs.push(live); render();
  const convo = CO.msgs.slice(-21, -1).filter(m => m.t && m.t !== "Thinking…");
  const input = [{ role: "user", content: RULES + "\n\n--- Live data ---\n" + coachContext() + "\n\n--- Conversation so far follows. Answer his last message. ---" }, { role: "assistant", content: "Understood." }];
  for (const m of convo) input.push({ role: m.r === "me" ? "user" : "assistant", content: m.t });
  if (input[input.length - 1].role !== "user") input.push({ role: "user", content: q });
  if (hidden) input[input.length - 1] = { role: "user", content: q.trim() + "\n\n" + hidden };
  CO.ab = new AbortController(); const killer = setTimeout(() => CO.ab.abort(), 90000);
  try {
    const res = await CO.sample(input, { cache: false, signal: CO.ab.signal, onText: ({ text }) => { live.t = parseProp(text).text || "…"; const b = el && el.querySelector(".msg.ai:last-of-type"); if (b && ui.view === "coach") b.innerHTML = md(live.t); } });
    const { text, prop } = parseProp(res.text); live.t = text; if (prop) live.prop = prop; speakOut(text);
  } catch (e) { live.t = e.name === "AbortError" || e.code === "aborted" ? "Stopped." : e.code === "rate_limited" ? "Too many questions. Give me a minute." : e.code === "not_granted" ? "Coach access was declined. Allow Brain OS to ask Claude to use the coach." : (e.text || "Couldn't reach the coach."); }
  clearTimeout(killer); CO.busy = false; await saveChat(); render();
}
async function applyProp(i) {
  const m = CO.msgs[i]; if (!m?.prop || !D.targets) return; const rows = clone(D.targets.rows); let n = 0;
  for (const p of m.prop) { const r = rows.find(r => r.session === p.session && r.exercise === p.exercise); if (r) { if (p.load) r.load = p.load; if (p.note) r.note = p.note; if (p.target) r.target = p.target; n++; } }
  try { await db.doc("program/targets").set({ rows, updated: new Date().toISOString() }); D.targets = { rows }; m.applied = true; await saveChat(); toast(n + " target" + (n === 1 ? "" : "s") + " updated"); render(); } catch { toast("Couldn't save targets"); }
}
function vCoach() {
  const cur = curDoc(), mid = !cur.done && cur.sets.some(x => !x.skipped), runD = isRunDay() && !D.runs.some(r => r.date === today());
  const chips = mid ? ["What weight for my next set?", "How should I warm up for this?", "Should I push harder or hold?"] : cur.done && cur.date === today() ? ["How did today's session go?", "What should I eat after training?", "What's next?"] : runD ? ["How should I pace today's run?", "What should I focus on for running form?", "Am I ready for the next run week?"] : ["How did this week go?", "What should I focus on next?", "Why is this exercise in my program?"];
  const last = CO.msgs[CO.msgs.length - 1], showChips = !CO.busy && (!CO.msgs.length || last?.r === "ai");
  return head("Coach") + `<div class="msgs">${CO.msgs.length ? CO.msgs.slice(-40).map((m, k) => { const i = CO.msgs.length - Math.min(40, CO.msgs.length) + k;
      return `<div class="msg ${m.r}">${m.r === "ai" ? md(m.t) : esc(m.t)}${m.prop ? `<div class="prop">${m.prop.map(p => esc(p.session + ": " + p.exercise + " → " + (p.load || "") + (p.note ? " (" + p.note + ")" : ""))).join("<br>")}<div class="acts">${m.applied ? `<span class="tag t-good">Applied</span>` : `<button class="btn sm pri" data-tr="apply" data-k="${i}">Apply to my program</button>`}</div></div>` : ""}</div>`; }).join("") : `<div class="card"><div class="note">Ask me anything about today's session, your program or your runs.</div></div>`}</div>
    ${showChips ? `<div class="chips cwrap">${chips.map(c => `<button class="chipb" data-tr="ask" data-k="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : ""}
    <form class="compose" id="coachForm"><textarea id="coachQ" data-tr-in="coachq" rows="1" placeholder="Ask your coach…" aria-label="Ask your coach">${esc(CO.draft)}</textarea>
    ${CO.dict ? `<button type="button" class="hbtn" data-tr="mic" aria-label="Dictate"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>` : ""}
    ${CO.tts ? `<button type="button" class="hbtn ${CO.voice ? "on" : ""}" data-tr="voice" aria-label="${CO.voice ? "Voice on" : "Voice off"}"><svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/>${CO.voice ? `<path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>` : `<path d="M17 9l4 6M21 9l-4 6"/>`}</svg></button>` : ""}
    ${CO.busy ? `<button type="button" class="btn sm" data-tr="stop">Stop</button>` : `<button class="btn sm pri" type="submit">Send</button>`}</form>`;
}
function loadCoach() {
  if (CO.loaded || !db) return; CO.loaded = true;
  db.doc("coach/thread").onSnapshot(d => { if (!CO.busy) { CO.msgs = d.exists ? clone(d.data().msgs || []) : []; if (ui.view === "coach") render(); } }, () => { });
  window.claude.use("tts").then(t => { CO.tts = t; if (ui.view === "coach") render(); }).catch(() => { });
  window.claude.use("dictation").then(d => { CO.dict = d; if (d && d.onResult) d.onResult(({ text }) => { CO.draft = text; const q = document.getElementById("coachQ"); if (q) q.value = text; }); if (ui.view === "coach") render(); }).catch(() => { });
}
// After Finish: what changes next time, per exercise
function nextTime(doc, rows) {
  if (!rows.length) return;
  const m = document.createElement("div"); m.className = "sheet on exinfo nexttime";
  const lbl0 = { up: "Goes up", same: "Same weight, beat your reps", down: "Reset lighter", hold: "Hold steady", deload: "Back to normal next week", cardio: "Cardio logged" };
  m.innerHTML = `<div class="pane"><div class="lbl">${esc(doc.session)} · done</div><h3 class="nth">Next time</h3><p class="note">Here's what the app changed for your next ${esc(doc.session)}.</p>
    ${rows.map(r => { if (!doc.sets.some(x => x.exercise === r.exercise && !x.skipped)) return `<div class="ntrow"><div><b>${esc(r.exercise)}</b><span>Not logged · target unchanged</span></div><i class="ccall c-new">${esc(BW(r.exercise) ? "BW" : r.load)}</i></div>`; const k = callOf(r, r.exercise); return `<div class="ntrow"><div><b>${esc(r.exercise)}</b><span>${esc(r.iv ? r.note : lbl0[k.c] || r.note || "")}</span></div><i class="ccall c-${k.c}">${esc(r.iv ? (k.c === "up" ? "▲ week " + r.iv.wk : k.badge) : CARDIO(r.exercise) ? "♥ " + (r.note || "").replace(/^Last: /, "") : ({ up: "▲ ", down: "▼ ", deload: "↓ " }[k.c] || "= ") + (BW(r.exercise) ? (k.c === "up" ? "more reps" : "BW") : r.load))}</i></div>`; }).join("")}
    <div class="ntkey"><span><b class="c-up">▲</b> go up</span><span><b class="c-same">=</b> same weight, more reps</span><span><b class="c-down">▼</b> reset lighter</span></div>
    <div class="acts"><button class="btn pri" data-xi="close">Got it</button></div></div>`;
  m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-xi=close]")) m.remove(); });
  document.body.append(m);
}
// Achievement alerts: compare quests and trophy tiers with what this device last saw; celebrate anything new
const ACHK = () => "il-ach-" + (window.__ilUid || "");
function achSnap() { const wk = mondayOf(today()), q = {}; for (const [t, , a, b] of quests(weekStats(wk))) q[t] = a >= b; const tr = {}; for (const t of trophies(0)) tr[t.id] = t.tier; return { wk, q, tr }; }
function checkAch() {
  let old = null; try { old = JSON.parse(localStorage.getItem(ACHK()) || "null"); } catch { }
  const now = achSnap(); try { localStorage.setItem(ACHK(), JSON.stringify(now)); } catch { }
  if (!old) return; // first run on this device: just remember
  const wins = [];
  if (old.wk === now.wk) for (const [t, ok] of Object.entries(now.q)) if (ok && !old.q[t]) wins.push(["Weekly quest complete", t + " · +50 XP"]);
  const TT = trophies(0);
  for (const t of TT) if (t.tier > (old.tr[t.id] || 0)) wins.push([t.single ? "Achievement unlocked" : `${TIERS[t.tier]} trophy`, t.name + (t.single ? "" : " · +" + [0, 25, 50, 100][t.tier] + " XP")]);
  wins.forEach((w, i) => setTimeout(() => { coachToast("ach", w[0], w[1]); beep(784, .12); beep(1047, .12, .12); beep(1568, .25, .24); try { navigator.vibrate?.([40, 60, 40, 60, 120]); } catch { } }, 900 + i * 5000));
}
let CT = null;
function coachToast(k, title, sub) {
  let t = document.getElementById("coachToast"); if (!t) { t = document.createElement("div"); t.id = "coachToast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.className = "ctoast on k-" + k; t.innerHTML = `<i>${k === "up" ? "▲" : k === "down" ? "!" : k === "ach" ? "★" : "✓"}</i><div><b>${esc(title)}</b><span>${esc(sub)}</span></div>`;
  clearTimeout(CT); CT = setTimeout(() => t.classList.remove("on"), 4500);
}
function debrief(doc) {
  const by = {}; for (const x of doc.sets) (by[x.exercise] = by[x.exercise] || []).push(x);
  const lines = Object.entries(by).map(([e, xs]) => xs[0].skipped ? `${e}: skipped` : `${e}: ${xs.map(x => (x.bodyweight ? "BW" : x.load_kg) + "x" + x.reps + (x.rir != null ? "@" + x.rir : "")).join(", ")}`).join("\n");
  ui.view = "coach"; render();
  setTimeout(() => ask(`Debrief my ${doc.session} session (${doc.date}).`, `Give a short post-workout debrief. Structure: **Verdict** (one line), **Wins** (PRs or reps/weight beaten vs last time), **Watch** (anything that dropped or was skipped, RIR too high/low), **Next time** (concrete load/rep targets for the next ${doc.session}), and one recovery tip. Under 150 words.\n\nSession sets:\n${lines}`), 300);
}

/* ---------- run interval timer ---------- */
let R = (() => { try { return JSON.parse(localStorage.getItem("il-run") || "null"); } catch { return null; } })() || { t0: 0, w: 0, s: 0, paused: 0, pauseAt: 0 };
let RH = null, lastPh = -1, lastSec = -1;
function phases(w) { if (R.iv) return ivPhases(R.iv, w); const [n, run, walk] = PLAN[w], P = [{ k: "walk", d: WU, l: "Warm-up walk" }]; for (let i = 1; i <= n; i++) { P.push({ k: "run", d: run, l: `Run ${i} of ${n}` }); if (walk && i < n) P.push({ k: "walk", d: walk, l: `Walk ${i} of ${n - 1}` }); } P.push({ k: "walk", d: CD, l: "Cool-down walk" }); return P; }
function runState() { if (!R.t0) return null; const P = phases(R.w), e = ((R.pauseAt || Date.now()) - R.t0 - R.paused) / 1000; let acc = 0; for (let i = 0; i < P.length; i++) { if (e < acc + P[i].d) return { P, i, left: acc + P[i].d - e, el: e, total: P.reduce((a, b) => a + b.d, 0) }; acc += P[i].d; } return { P, i: P.length, left: 0, el: e, total: acc, done: true }; }
const saveR = () => { try { localStorage.setItem("il-run", JSON.stringify(R)); } catch { } };
function vRun() {
  if (!R.t0 && !R.ex) { const ir = ivRow(); if (ir) { if (!R.iv || R.src !== ir.session + "|" + ir.exercise || R.iv.wk !== ir.iv.wk && R.w === R.iv.wk) { R.iv = clone(ir.iv); R.w = ir.iv.wk; R.src = ir.session + "|" + ir.exercise; } } else if (R.iv && R.src) { delete R.iv; delete R.src; R.w = 0; } }
  const st = runState(), nr = R.iv ? { w: R.iv.wk, s: 1 } : nextRun(); if (!R.t0) { R.w = R.w || nr.w; R.s = R.s || nr.s; }
  const [n, run, walk] = R.iv ? (R.iv.plan[R.w - 1] || [1, 600, 0]) : PLAN[R.w], C2 = 2 * Math.PI * 45, P = phases(R.w), ci = st ? st.i : -1;
  return head(R.ex ? R.ex : "Run intervals") + `<div class="card runcard"><div class="lbl" id="rlabel">${st ? (st.done ? "Done" : esc(st.P[st.i].l)) : R.iv ? `Week ${R.w} of ${R.iv.plan.length} · ${esc(weekText(R.iv, R.w))}` : `Week ${R.w} · session ${R.s}`}</div>
    <div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="none" stroke="var(--control)" stroke-width="8"/><circle id="rarc2" cx="50" cy="50" r="45" fill="none" stroke="var(--tint)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C2}" stroke-dashoffset="${C2}" transform="rotate(-90 50 50)"/></svg><b id="rnum">${st ? fmt(st.left) : fmt(WU + n * run + (n - 1) * walk + CD)}</b></div>
    <div class="rstrip">${P.map((p, i) => `<i class="${p.k}${i < ci ? " past" : ""}${i === ci ? " now" : ""}" style="flex:${p.d}"></i>`).join("")}</div>
    <div class="note" id="rnext"></div>
    <div class="acts center">${R.t0 ? `<button class="btn" data-tr="rpause">${R.pauseAt ? "Resume" : "Pause"}</button><button class="btn" data-tr="rskip">Skip</button><button class="btn pri" data-tr="rfinish">${st && st.done ? "Log run" : "Finish"}</button>` : `<button class="btn pri" data-tr="rgo">Start run</button><button class="btn" data-tr="${R.iv ? "ivback" : "view"}" data-k="today">Back</button>`}</div></div>
  ${R.t0 ? "" : R.iv ? `<div class="card"><div class="addp"><select data-tr-in="rw" aria-label="Plan week">${R.iv.plan.map((_, i) => `<option value="${i + 1}" ${i + 1 === R.w ? "selected" : ""}>Week ${i + 1}: ${esc(weekText(R.iv, i + 1))}</option>`).join("")}</select></div>
    <div class="note">Your plan is on week ${R.iv.wk}. Warm up 5 min, cool down 5 min. Rising beeps mean ${ivWords(R.iv.mode)[0].toLowerCase()}, falling beeps mean ${ivWords(R.iv.mode)[1].toLowerCase()}. Finish every round to move up a week.</div></div>` : `<div class="card"><div class="addp"><select data-tr-in="rw" aria-label="Plan week">${Object.keys(PLAN).map(k => `<option value="${k}" ${+k === R.w ? "selected" : ""}>Week ${k}: ${PLAN[k][0]} × ${fmt(PLAN[k][1])} run${PLAN[k][2] ? " / " + fmt(PLAN[k][2]) + " walk" : ""}</option>`).join("")}</select>
    <select data-tr-in="rs" aria-label="Session"><option value="1" ${R.s === 1 ? "selected" : ""}>Session 1</option><option value="2" ${R.s === 2 ? "selected" : ""}>Session 2</option></select></div>
    <div class="note">Next due: week ${nr.w} · session ${nr.s}. Walk 5 min at 5 km/h, run at 9 km/h, cool down 5 min. Rising beeps mean run, falling beeps mean walk.</div></div>`}`;
}
function startRunTick() { if (!RH) RH = setInterval(runTick, 250); }
function runTick() {
  const st = runState(); if (!st) { clearInterval(RH); RH = null; return; }
  if (st.i !== lastPh) { if (lastPh >= 0 && !st.done) { const k = st.P[st.i].k; if (k === "run") { beep(660, .15); beep(880, .15, .2); beep(1100, .25, .4); } else { beep(880, .2); beep(550, .35, .25); } try { navigator.vibrate?.(k === "run" ? [200, 100, 200] : [400]); } catch { } }
    if (st.done && lastPh >= 0 && lastPh < st.P.length) { beep(880, .2); beep(1175, .4, .3); } lastPh = st.i; if (ui.view === "run") render(); }
  const sec = Math.ceil(st.left); if (sec <= 3 && sec > 0 && sec !== lastSec && !R.pauseAt) { lastSec = sec; beep(990, .08); }
  const n = document.getElementById("rnum"), a = document.getElementById("rarc2"), C2 = 2 * Math.PI * 45;
  if (n) { n.textContent = st.done ? "✓" : fmt(st.left); const ph = st.P[st.i]; n.style.color = ph && ph.k === "run" ? "var(--tint)" : "var(--text)"; a && a.setAttribute("stroke-dashoffset", C2 * (st.done ? 0 : 1 - st.left / ph.d));
    const nx = document.getElementById("rnext"); if (nx) nx.textContent = st.done ? "Session complete" : `Next: ${st.P[st.i + 1] ? st.P[st.i + 1].l : "finish"} · ${fmt(st.total - st.el)} left`; }
  if (st.done) { clearInterval(RH); RH = null; }
}
async function finishRun() {
  const st = runState(); if (!st) return; const P = st.P, e = Math.min(st.el, st.total); let runS = 0, walkS = 0, acc = 0;
  for (const p of P) { const d = Math.max(0, Math.min(p.d, e - acc)); if (p.k === "run") runS += d; else walkS += d; acc += p.d; }
  if (R.iv && R.ex) { // interval exercise from the program: log it into today's session
    const doc = clone(curDoc()), ex = R.ex, n = doc.sets.filter(x => x.exercise === ex && !x.skipped).length + 1, mins = Math.round((runS + walkS) / 60);
    doc.sets = doc.sets.filter(x => !(x.exercise === ex && x.skipped));
    doc.sets.push({ exercise: ex, muscle: "Cardio", set: n, cardio: true, minutes: mins, km: null, reps: mins, load_kg: 0, iv: { wk: R.w, done: !!st.done, work_min: Math.round(runS / 60) } });
    doc.week = weekOf(doc.date); if (!doc.started) doc.started = new Date().toISOString(); doc.updated = new Date().toISOString();
    const ok = await saveSession(doc);
    if (ok) ui.speedAsk = { kind: "set", date: doc.date, ex, set: n, run: Math.round(runS / 60), walk: Math.round(walkS / 60) };
    R = { t0: 0, w: 0, s: 0, paused: 0, pauseAt: 0 }; saveR(); clearInterval(RH); RH = null; ui.view = "today";
    if (ok) coachToast(st.done ? "up" : "ok", st.done ? "Every round done" : `${mins} min logged`, st.done ? "Tap Finish and next time moves up a week" : "Not every round finished: you'll repeat this week"); render(); return;
  }
  if (R.iv && R.src) { const d = today(), src = R.src, wk = R.w;
    const doc = { date: d, week: weekOf(d), plan_week: wk, session: 1, detail: weekText({ ...R.iv, wk }), run_min: Math.round(runS / 60), walk_min: Math.round(walkS / 60), total_min: Math.round((runS + walkS) / 60), completed: !!st.done, logged_at: new Date().toISOString() };
    ui.speedAsk = { kind: "run", path: "runs/" + d + "_IV" + wk, run: doc.run_min, walk: doc.walk_min };
    try { await db.doc("runs/" + d + "_IV" + wk).set(doc); D.runs = D.runs.filter(r => !(r.date === d && r.plan_week === wk)).concat([doc]); cache(); } catch { toast("Run not saved"); }
    // Advance the program's plan: every round done → next week, otherwise repeat
    const rows = clone(D.targets.rows), r = rows.find(x => x.session + "|" + x.exercise === src);
    if (r && r.iv) { if (st.done && wk >= r.iv.wk) r.iv.wk = Math.min(r.iv.plan.length, wk + 1); r.call = st.done ? "up" : "same"; r.note = st.done ? (wk >= r.iv.plan.length ? "Plan complete" : "Up to week " + r.iv.wk) : "Repeat week " + wk; r.target = "1 × " + totalMin(r.iv);
      try { await db.doc("program/targets").set({ rows, updated: new Date().toISOString() }); D.targets = { rows }; } catch { } }
    coachToast(st.done ? "up" : "ok", st.done ? "Every round done · +40 XP" : `${doc.total_min} min logged`, st.done ? "Next run moves up a week" : "Not every round finished: you'll repeat this week");
    R = { t0: 0, w: 0, s: 0, paused: 0, pauseAt: 0 }; saveR(); clearInterval(RH); RH = null; ui.view = "today"; render(); return; }
  const [n, run, walk] = PLAN[R.w], d = today();
  const doc = { date: d, week: weekOf(d), plan_week: R.w, session: R.s, detail: `${n} × (${run / 60} run / ${walk / 60} walk) + 5 min walk each end`, run_min: Math.round(runS / 60), walk_min: Math.round(walkS / 60), total_min: Math.round((runS + walkS) / 60), run_kmh: 9.5, walk_kmh: 5, dist_km: Math.round((runS / 3600 * 9.5 + walkS / 3600 * 5) * 100) / 100, surface: "treadmill", completed: !!st.done };
  ui.speedAsk = { kind: "run", path: "runs/" + d + "_W" + R.w + "S" + R.s, run: doc.run_min, walk: doc.walk_min };
  if (db) { try { await db.doc("runs/" + d + "_W" + R.w + "S" + R.s).set(doc); D.runs = D.runs.filter(r => !(r.date === doc.date && r.plan_week === doc.plan_week && r.session === doc.session)).concat([doc]); cache(); toast("Run logged · +40 XP"); } catch { toast("Run not saved"); } }
  R = { t0: 0, w: 0, s: 0, paused: 0, pauseAt: 0 }; saveR(); clearInterval(RH); RH = null; ui.view = "today"; render();
}
if (R.t0) startRunTick();

/* ---------- render ---------- */
const sk = n => Array.from({ length: n }, () => `<div class="skel"></div>`).join("");
const seg = () => `<div class="segbar appnav">${[["today", "Today"], ["quests", "Quest"], ["progress", "Progress"]].map(([k, l]) => `<button class="segb ${ui.view === k ? "on" : ""}" data-tr="view" data-k="${k}">${l}</button>`).join("")}</div>`;
function head(sub) { return `<header class="top"><div><h1>Train</h1><div class="sub">${esc(sub)}</div></div><div class="hbtns"><button class="hbtn" data-tr="timer" aria-label="Rest timer" title="Rest timer"><svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg></button></div></header>${D.ready || D.sessions.length ? xpStrip() : ""}${seg()}`; }
function runCard() {
  const rs = D.runs.filter(r => r.date === today()), nr = nextRun();
  if (rs.length) return `<div class="card"><h2><span>Run logged today</span></h2>${rs.map(r => `<div class="row"><div class="l"><b>${r.plan_week ? `Week ${r.plan_week} · session ${r.session}` : "Free run"}</b><span>${[r.dist_km && r.dist_km + " km", r.total_min && r.total_min + " min", r.run_kmh && "run " + r.run_kmh + " km/h", r.walk_kmh && "walk " + r.walk_kmh + " km/h", r.pace && r.pace + "/km", r.avg_hr && r.avg_hr + " bpm"].filter(Boolean).join(" · ")}</span></div></div>`).join("")}</div>`;
  const [n, run, walk] = PLAN[nr.w], ir = ivRow();
  return `<div class="card"><h2><span>Run day</span><button data-tr="lift">Lift instead</button></h2>
    <div class="row"><div class="l">${ir ? `<b>Week ${ir.iv.wk} of ${ir.iv.plan.length}</b><span>${esc(weekText(ir.iv))} · about ${totalMin(ir.iv)} min with warm-up and cool-down</span>` : `<b>Week ${nr.w} · session ${nr.s}</b><span>5 min walk · ${n} × ${fmt(run)} run${walk ? " / " + fmt(walk) + " walk" : ""} · 5 min walk · about ${Math.round((600 + n * run + (n - 1) * walk) / 60)} min</span>`}</div></div>
    <div class="acts"><button class="btn pri" data-tr="view" data-k="run">Start interval timer</button></div></div>
  <div class="card"><h2><span>Log from Apple Watch</span></h2><form class="addp" id="runLog">
    <input name="dist" inputmode="decimal" placeholder="Distance (km)" aria-label="Distance in km"><input name="time" inputmode="decimal" placeholder="Total time (min)" aria-label="Total time in minutes">
    <input name="hr" inputmode="numeric" placeholder="Average heart rate (optional)" aria-label="Average heart rate"><select name="sess" aria-label="Session"><option value="${nr.w}-${nr.s}">Week ${nr.w} · session ${nr.s}</option><option value="other">Free run</option></select>
    <div class="acts"><button class="btn pri" type="submit">Save run</button></div></form></div>`;
}
function cardioLogger(ex, n, doc) {
  const t0 = targetsFor(doc.session).find(r => r.exercise === ex);
  if (t0 && t0.iv && !(ui.ivManual || {})[ex]) return `<div class="logger"><div class="lbl">Interval plan · week ${t0.iv.wk} of ${t0.iv.plan.length}</div>
    <div class="ivnow"><b>${esc(weekText(t0.iv))}</b><span>about ${totalMin(t0.iv)} min with warm-up and cool-down</span></div>
    <button class="btn pri wide" data-tr="ivgo" data-ex="${esc(ex)}">Start intervals</button>
    <div class="acts"><button class="btn sm" data-tr="ivman" data-ex="${esc(ex)}">Log without timer</button><button class="btn sm" data-tr="skip" data-ex="${esc(ex)}">Skip</button></div></div>`;
  const t = t0, tm = +((String(t?.target || "").match(/×\s*(\d+)/) || [])[1] || 20);
  if (ui.cmin == null || ui.cex !== ex) { ui.cex = ex; ui.cmin = tm; ui.ckm = null; }
  const kms = [null]; for (let k = 0.5; k <= 42.25; k += 0.5) kms.push(k);
  return `<div class="logger"><div class="lbl">Cardio</div><div class="wheels w2">
    <div class="wcol"><div class="wheel" data-wheel="cmin">${Array.from({ length: 180 }, (_, k) => k + 1).map(v => `<div class="wi ${v === ui.cmin ? "on" : ""}" data-v="${v}">${v}</div>`).join("")}</div><span class="wl">minutes</span></div>
    <div class="wcol"><div class="wheel" data-wheel="ckm">${kms.map(v => `<div class="wi ${v === ui.ckm ? "on" : ""}" data-v="${v ?? ""}">${v ?? "–"}</div>`).join("")}</div><span class="wl">km (optional)</span></div></div>
    <button class="btn pri wide" id="logbtn" data-tr="log">Log ${ui.cmin} min${ui.ckm ? " · " + ui.ckm + " km" : ""}</button>
    <div class="acts"><button class="btn sm" data-tr="undo" data-ex="${esc(ex)}">Undo</button><button class="btn sm" data-tr="skip" data-ex="${esc(ex)}">Skip</button></div></div>`;
}
function logger(ex, n, doc) {
  if (CARDIO(ex)) return cardioLogger(ex, n, doc);
  const bw = BW(ex), [lo, hi] = repRange(ex);
  if (ui.reps === "") { const prev = doc.sets.filter(x => x.exercise === ex && !x.skipped).pop(), last = lastSetsFor(ex, doc.date)?.sets[n - 1]; ui.reps = String(prev ? prev.reps : last ? last.reps : hi); }
  const r = +ui.reps || 0, c0 = Math.max(1, Math.min(lo - 1, r - 2)), chips = []; for (let i = c0; chips.length < 7; i++) chips.push(i);
  const ss = ssOf(doc)[ex];
  return `<div class="logger">
    <div class="lbl">Set ${n}</div>
    <div class="wheels">
      <div class="wcol"><div class="wheel" data-wheel="reps">${Array.from({ length: 40 }, (_, k) => k + 1).map(v => `<div class="wi ${v === r ? "on" : ""} ${v >= lo && v <= hi ? "inr" : ""}" data-v="${v}">${v}</div>`).join("")}</div><span class="wl">reps</span></div>
      ${bw ? `<div class="wcol"><div class="wheel static"><div class="wi on">BW</div></div><span class="wl">bodyweight</span></div>` : (() => { const st = /cable|smith/i.test(ex) ? 5 : 2.5, max = Math.max(150, Math.ceil((ui.load + 100) / st) * st), vals = []; for (let v = 0; v <= max + 1e-9; v += st) vals.push(+v.toFixed(1)); if (!vals.includes(ui.load)) { vals.push(ui.load); vals.sort((a, b) => a - b); }
        return `<div class="wcol"><div class="wheel" data-wheel="load">${vals.map(v => `<div class="wi ${v === ui.load ? "on" : ""}" data-v="${v}">${v}</div>`).join("")}</div><span class="wl">kg</span></div>`; })()}
      <div class="wcol"><div class="wheel" data-wheel="rir">${[["", "–"], [0, "0"], [1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5+"]].map(([v, l]) => `<div class="wi ${(ui.rir == null ? "" : ui.rir) === v ? "on" : ""}" data-v="${v}">${l}</div>`).join("")}</div><span class="wl">RIR</span></div>
    </div>
    <button class="btn pri wide" id="logbtn" data-tr="log">Log ${esc(ui.reps || "–")} × ${bw ? "BW" : ui.load + " kg"}</button>
    <div class="acts"><button class="btn sm" data-tr="undo" data-ex="${esc(ex)}">Undo</button><button class="btn sm" data-tr="skip" data-ex="${esc(ex)}">Skip</button><button class="btn sm" data-tr="ss" data-ex="${esc(ex)}">${ss ? "Unlink superset" : "Superset"}</button><button class="btn sm" data-tr="rest" data-ex="${esc(ex)}">Rest ${fmt(REST(ex))}</button></div>
    ${ui.ssPick ? `<div class="lbl mt">Pair with</div><div class="chips cwrap">${(ui._exs || []).filter(e => e !== ex).map(e => `<button class="chipb" data-tr="sswith" data-ex="${esc(ex)}" data-with="${esc(e)}">${esc(e)}</button>`).join("")}</div>` : ""}
  </div>`;
}
function vToday() {
  if (ui.liftDay && ui.liftDay !== today()) ui.liftDay = null;
  if ((isRunDay() && !ui.liftDay && !ui.override) || ui.forceRun === today()) return head(`Run day · ${isDeload() ? "deload week" : "week " + weekOf(today())}`) + runCard() + `<p class="note">Next lift: ${esc(nextSession())} · ${esc(targetsFor(nextSession())[0]?.due || "")}</p>`;
  const doc = curDoc(), name = doc.session, tg = targetsFor(name), { prs } = prsFor();
  const exs = [...tg.map(r => r.exercise), ...(doc.plan || []).filter(e => !tg.some(r => r.exercise === e)), ...doc.sets.map(x => x.exercise).filter((e, i, a) => a.indexOf(e) === i && !tg.some(r => r.exercise === e) && !(doc.plan || []).includes(e))];
  if (ui.ex && !exs.includes(ui.ex)) exs.push(ui.ex);
  const SS = ssOf(doc); for (let i = 0; i < exs.length; i++) { const p = SS[exs[i]], j = exs.indexOf(p); if (p && j > i + 1) { exs.splice(j, 1); exs.splice(i + 1, 0, p); } } ui._exs = exs;
  const doneOf = ex => doc.sets.filter(x => x.exercise === ex && !x.skipped), skipOf = ex => doc.sets.some(x => x.exercise === ex && x.skipped), finished = ex => skipOf(ex) || doneOf(ex).length >= nOf(tg, ex);
  if (!ui.ex && !ui.exClosed && !doc.done) { const nx = exs.find(e => !finished(e)); if (nx) openEx(nx, doc); }
  const totS = exs.reduce((a, e) => a + nOf(tg, e), 0), doneS = exs.reduce((a, e) => a + Math.min(nOf(tg, e), doneOf(e).length), 0), doneE = exs.filter(finished).length;
  const mins = doc.started && !doc.done ? Math.round((Date.now() - new Date(doc.started)) / 60000) : 0, due = tg[0]?.due;
  let h = head(`${isDeload() ? "Deload week · " : ""}Week ${doc.week}${due && !ui.override ? " · due " + new Date(due + "T12:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" }) : ""}`);
  if ([1, 2, 3].includes(new Date().getDay())) h += recapCard(true);
  h += `<div class="card"><div class="sess"><div><div class="lbl">Today's workout</div><select class="sesspick" data-tr-in="pick" aria-label="Workout">${[...new Set([...ROT, ...(D.targets?.rows || []).map(r => r.session)]), "Custom"].map(r => `<option ${r === name ? "selected" : ""}>${r}</option>`).join("")}</select></div>
    <button class="btn ${doc.done ? "" : "pri"}" data-tr="finish" ${doc.done ? "disabled" : ""}>${doc.done ? "Saved" : "Finish"}</button></div>
    <div class="bar"><i style="width:${totS ? Math.round(doneS / totS * 100) : 0}%"></i></div>
    <div class="note">Exercise ${Math.min(doneE + 1, exs.length || 1)} of ${exs.length} · ${doneS}/${totS} sets${mins ? ` · ${mins} min` : ""}${doc.done ? ` · <span style="color:var(--good)">Complete</span>` : ""}</div>
    ${!RUNNER() ? "" : isRunDay() || D.runs.some(r => r.date === today()) ? `<div class="acts"><button class="btn sm" data-tr="runday">Run day</button></div>` : `<div class="note">Next run: ${ivRow() ? "interval week " + ivRow().iv.wk : `week ${nextRun().w} · session ${nextRun().s}`} · ${esc(nextRunDay())} <button class="linkb" data-tr="runtoday">Run today</button></div>`}</div>`;
  const gw = (GENWU[(name || "").split(" ")[0]] || (GEN() && PROF.goal !== "preg" ? "3 min: easy cardio · arm circles · leg swings ×10/side · bodyweight squats ×10" : "")).replace(GEN() ? " (knee)" : "\u0000", "");
  if (gw && !doc.sets.length && !doc.done) h += `<div class="card"><div class="lbl">General warm-up</div><div class="note">${esc(gw)}</div></div>`;
  for (const ex of exs) {
    const t = tg.find(r => r.exercise === ex) || { load: "", target: "Extra", note: "" }, done = doneOf(ex), on = ui.ex === ex, n = nOf(tg, ex);
    if (finished(ex) && !on) { h += `<button class="card exdone" data-tr="ex" data-ex="${esc(ex)}"><span class="tick ok" aria-hidden="true">✓</span><b>${esc(ex)}</b><span>${skipOf(ex) ? "Skipped" : done.map(x => x.cardio ? x.minutes + " min" + (x.km ? " · " + x.km + " km" : "") : (x.bodyweight ? "BW" : x.load_kg) + "×" + x.reps).join(" · ")}</span></button>`; continue; }
    const last = lastSetsFor(ex, doc.date);
    h += `<div class="card ${on ? "exon" : ""}"><button class="exhead" data-tr="ex" data-ex="${esc(ex)}" aria-expanded="${on}"><div class="l"><h3>${esc(ex)} ${infoBtn(ex)}</h3>
      ${SS[ex] ? `<div class="note" style="color:var(--tint)">Superset with ${esc(SS[ex])}</div>` : ""}${(() => { const k = callOf(t, ex); const cmin = CARDIO(ex) ? +((String(t.target).match(/×\s*(\d+)/) || [])[1] || 20) : 0; return t.target === "Extra" ? `<div class="note">Extra exercise</div>` : `<div class="cload"><b>${esc(t.iv ? "Week " + t.iv.wk + "/" + t.iv.plan.length : CARDIO(ex) ? cmin + " min" : BW(ex) ? "Bodyweight" : t.load || "Pick a weight")}</b><span>${esc(t.iv ? weekText(t.iv) : CARDIO(ex) ? "cardio" : t.target)}</span>${k.badge ? `<i class="ccall c-${k.c}">${esc(k.badge)}</i>` : ""}</div>${on ? `<div class="cwhy">${esc(k.why)}</div>` : ""}`; })()}
      ${last && on ? `<div class="note">Last time (${new Date(last.date + "T12:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" })}): ${last.sets.map(x => (x.bodyweight ? "BW" : x.load_kg) + "×" + x.reps).join(", ")}</div>` : ""}</div>
      <span class="tag ${done.length >= n ? "t-good" : ""}">${done.length}/${n}</span></button>
      ${done.length ? `<div class="chips cwrap">${done.map(x => x.cardio ? `<span class="tag t-muted">${x.minutes} min${x.km ? " · " + x.km + " km" : ""}</span>` : `<span class="tag ${prs.has(doc.date + "|" + ex + "|" + x.set) ? "t-warn" : "t-muted"}">${x.bodyweight ? "BW" : x.load_kg + " kg"} × ${x.reps}${x.rir != null ? " @" + x.rir : ""}${prs.has(doc.date + "|" + ex + "|" + x.set) ? " · PR" : ""}</span>`).join("")}</div>` : ""}
      ${on && !done.length ? warmHTML(ex, exLoad(ex, doc)) : ""}${on ? logger(ex, done.length + 1, doc) : ""}</div>`;
  }
  h += `${!exs.length ? `<div class="card"><div class="note">Custom session: pick your exercises.</div></div>` : ""}<button class="btn wide" data-tr="pick-open">Add exercise</button>`;
  return h + picker();
}
function picker() {
  const P = ui.picker; if (!P) return "";
  const own = [...new Set([...Object.keys(MUSCLE), ...D.sessions.flatMap(s => (s.sets || []).map(x => x.exercise))])];
  const q = P.q.toLowerCase().split(/\s+/).filter(Boolean);
  let r = [...own.map(n => [n, muscleOf(n), "Mine"]), ...EXLIB.filter(x => !own.includes(x[0]))];
  r = r.filter(x => (P.m === "All" || x[1] === P.m) && (x[2] === "Mine" || MYGYM.includes(x[2])) && q.every(w => (x[0] + " " + x[2]).toLowerCase().includes(w)));
  const mus = ["All", ...[...new Set(EXLIB.map(x => x[1]))].filter(m => m !== "Other").sort()];
  return `<div class="sheet on" data-tr="pick-close"><div class="pane tall"><h3>Add exercises</h3>
    <input class="pickq" data-tr-in="pickq" placeholder="Search ${EXLIB.length} exercises" value="${esc(P.q)}" aria-label="Search exercises">
    <div class="chips">${mus.map(m => `<button class="chipb ${P.m === m ? "on" : ""}" data-tr="pick-m" data-k="${esc(m)}">${esc(m)}</button>`).join("")}</div>
    <div class="picklist">${r.slice(0, 60).map(x => `<button class="row" data-tr="pick-x" data-ex="${esc(x[0])}"><div class="l"><b>${esc(x[0])}</b><span>${esc(x[1])} · ${esc(x[2])}</span></div><div class="r">${P.picked.includes(x[0]) ? "✓" : "+"}</div></button>`).join("")}
    ${P.q && !r.some(x => x[0].toLowerCase() === P.q.toLowerCase()) ? `<button class="row" data-tr="pick-x" data-ex="${esc(P.q.trim())}"><div class="l"><b>Add “${esc(P.q.trim())}”</b><span>Custom exercise</span></div><div class="r">+</div></button>` : ""}</div>
    <div class="acts"><button class="btn pri" data-tr="pick-done">Done${P.picked.length ? ` (${P.picked.length})` : ""}</button><button class="btn" data-tr="pick-close">Cancel</button></div></div></div>`;
}
function vQuests() {
  const w = weekStats(mondayOf(today())), q = quests(w), { best } = prsFor();
  return head(`${w.prs} PR${w.prs === 1 ? "" : "s"} this week`) + recapCard(false) + classCard() + `<div class="card"><h2><span>Weekly quests</span><span class="cnt">${q.filter(([, , a, b]) => a >= b).length}/${q.length}</span></h2>
    ${q.map(([n, d, a, b]) => `<div class="row"><div class="l"><b>${esc(n)}</b><span>${esc(d)}</span></div><div class="r ${a >= b ? "ok" : ""}">${a >= b ? "Done" : Math.min(a, b) + "/" + b}</div></div><div class="bar thin"><i style="width:${Math.min(100, Math.round(a / b * 100))}%"></i></div>`).join("")}</div>
    <div class="card"><h2><span>Best estimated 1RM</span></h2>${LIFTS.filter(k => best[k]).map(k => `<div class="row"><div class="l"><b>${esc(k)}</b></div><div class="r">${BW(k) ? Math.round(best[k]) + " reps" : Math.round(best[k]) + " kg"}</div></div>`).join("") || `<div class="note">Log a main lift to see it here.</div>`}</div>` + trophyGrid() + bossCard() + `<p class="note">XP: 10 per set, +5 with RIR, +50 per PR, +100 per full week, +40 per run, +50 per weekly quest, medals +25/50/100.</p>`;
}
/* Trophy unlock alerts: compare current tiers with the last seen tiers (db settings/trophies). */
let TSEEN = null, tTimer = null;
async function loadSeen() {
  if (TSEEN) return TSEEN;
  try { if (db) { const d = await db.doc("settings/trophies").get(); if (d.exists) TSEEN = JSON.parse(JSON.stringify(d.data().seen || {})); } } catch { }
  if (!TSEEN) { try { TSEEN = JSON.parse(localStorage.getItem("bos-trophies-seen") || "null"); } catch { } }
  return TSEEN;
}
async function saveSeen() {
  try { localStorage.setItem("bos-trophies-seen", JSON.stringify(TSEEN)); } catch { }
  try { if (db) await db.doc("settings/trophies").set({ seen: TSEEN, updated: new Date().toISOString() }); } catch { }
}
function checkTrophies() {
  clearTimeout(tTimer);
  tTimer = setTimeout(async () => {
    if (!D.ready || !D.sessions.length) return;
    let ts; try { ts = trophies(xp().total); } catch { return; }
    const seen = await loadSeen();
    if (!seen) { TSEEN = Object.fromEntries(ts.map(t => [t.id, t.tier])); saveSeen(); return; } // first run: baseline, no alerts
    const fresh = ts.filter(t => t.tier > (seen[t.id] || 0));
    if (!fresh.length) return;
    fresh.forEach(t => { TSEEN[t.id] = t.tier; }); saveSeen();
    showUnlock(fresh);
  }, 900);
}
function showUnlock(list) {
  document.getElementById("tunlock")?.remove();
  const ov = document.createElement("div"); ov.id = "tunlock";
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Trophy unlocked");
  ov.style.cssText = "position:fixed;inset:0;z-index:200;display:grid;place-items:center;background:rgba(0,0,0,.55);padding:16px;animation:tuIn .25s ease-out";
  ov.innerHTML = `<style>@keyframes tuIn{from{opacity:0}to{opacity:1}}@keyframes tuPop{0%{transform:scale(.6) rotate(-8deg)}70%{transform:scale(1.08)}100%{transform:scale(1)}}#tunlock .medal{width:96px;height:108px;animation:tuPop .5s ease-out}</style>
    <div class="card" style="max-width:340px;width:100%;text-align:center;padding:22px 18px">
      <div class="lbl">${list.length > 1 ? list.length + " trophies unlocked" : "Trophy unlocked"}</div>
      ${list.map(t => `<div style="margin:12px 0">${medalSVG(t.tier, t.id)}<h3 style="margin:6px 0 2px">${esc(t.name)}</h3>
        <div style="color:${tcol(TCOL[t.tier])};font-weight:700">${TIERS[t.tier]}</div><div class="note">${esc(t.desc)}</div>
        ${!t.single ? `<div class="note small">+${[0, 25, 50, 100][t.tier]} XP${t.next ? ` · next: ${TIERS[t.tier + 1] || ""}` : ""}</div>` : ""}</div>`).join("")}
      <div class="acts" style="justify-content:center"><button class="btn pri" id="tuOk">Nice</button><button class="btn" id="tuSee">See trophies</button></div>
    </div>`;
  document.body.appendChild(ov);
  try { navigator.vibrate && navigator.vibrate([30, 40, 60]); } catch { }
  const close = () => ov.remove();
  ov.querySelector("#tuOk").onclick = close; ov.addEventListener("click", e => { if (e.target === ov) close(); });
  ov.querySelector("#tuSee").onclick = () => { close(); ui.view = "quests"; window.scrollTo(0, 0); render(); };
  toast(list.map(t => `🏅 ${t.name} · ${TIERS[t.tier]}`).join(" · "));
}

// Scroll wheels for reps and weight: snap to a value, centre the current one, update the Log button live
function initWheels() {
  for (const w of el.querySelectorAll(".wheel[data-wheel]")) {
    const items = [...w.children], k = w.dataset.wheel, on = w.querySelector(".wi.on") || items[0];
    const h = on.offsetHeight || 40; w.scrollTop = items.indexOf(on) * h;
    let t = null;
    w.addEventListener("scroll", () => { clearTimeout(t); const i = Math.max(0, Math.min(items.length - 1, Math.round(w.scrollTop / h)));
      items.forEach((x, j) => x.classList.toggle("on", j === i)); const v = items[i].dataset.v;
      if (k === "reps") ui.reps = v; else if (k === "rir") ui.rir = v === "" ? null : +v; else if (k === "cmin") ui.cmin = +v; else if (k === "ckm") ui.ckm = v === "" ? null : +v; else ui.load = +v;
      const lb = document.getElementById("logbtn"); if (lb) lb.textContent = CARDIO(ui.ex) ? `Log ${ui.cmin} min${ui.ckm ? " · " + ui.ckm + " km" : ""}` : `Log ${ui.reps || "–"} × ${BW(ui.ex) ? "BW" : ui.load + " kg"}`;
      t = setTimeout(() => { try { navigator.vibrate?.(5); } catch { } }, 90); }, { passive: true });
    // block any sideways drag on the wheel (iOS can otherwise pan the page horizontally)
    let sx = 0, sy = 0; w.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    w.addEventListener("touchmove", e => { const dx = Math.abs(e.touches[0].clientX - sx), dy = Math.abs(e.touches[0].clientY - sy); if (dx > dy) e.preventDefault(); }, { passive: false });
    w.addEventListener("click", e => { const it = e.target.closest(".wi"); if (it) w.scrollTo({ top: items.indexOf(it) * h, behavior: "smooth" }); });
  }
}
// After a run: ask for running and walking speed (km/h), prefilled with last time's
function lastSpeeds() { try { return JSON.parse(localStorage.getItem("il-speed")) || ["", ""]; } catch { return ["", ""]; } }
function speedSheet() { const q = ui.speedAsk; if (!q) return ""; const [r, w] = lastSpeeds();
  return `<div class="sheet on"><div class="pane"><h3>How fast did you go?</h3><div class="note">${q.run} min running · ${q.walk} min walking. Treadmill speed or your watch's average.</div>
    <div class="spdrow"><label>Running<input id="spdRun" inputmode="decimal" placeholder="km/h" value="${esc(String(r || ""))}"></label>${q.walk ? `<label>Walking<input id="spdWalk" inputmode="decimal" placeholder="km/h" value="${esc(String(w || ""))}"></label>` : ""}</div>
    <div class="acts"><button class="btn" data-tr="spdskip">Skip</button><button class="btn pri" data-tr="spdsave">Save</button></div></div></div>`; }
async function saveSpeed() { const q = ui.speedAsk; if (!q) return; const num = id => { const v = parseFloat(String(el.querySelector(id)?.value || "").replace(",", ".")); return v > 0 && v < 40 ? v : null; };
  const rk = num("#spdRun"), wk = num("#spdWalk"); ui.speedAsk = null; if (!rk && !wk) { render(); return; }
  const km = Math.round(((rk || 0) * q.run + (wk || 0) * q.walk) / 6) / 10;
  try { localStorage.setItem("il-speed", JSON.stringify([rk || "", wk || ""])); } catch { }
  try { if (q.kind === "run") { const r = D.runs.filter(x => x.date === q.path.slice(5, 15)).pop(); if (!r) throw 0;
      Object.assign(r, { run_kmh: rk, walk_kmh: wk, dist_km: km || r.dist_km }); await db.doc(q.path).set(r); cache(); }
    else { const doc = clone(D.sessions.find(x => x.date === q.date) || curDoc()), x = doc.sets.find(x => x.exercise === q.ex && x.set === q.set); if (x) { Object.assign(x, { km, iv: { ...(x.iv || {}), run_kmh: rk, walk_kmh: wk } }); doc.updated = new Date().toISOString(); await saveSession(doc); } }
    toast(`Saved · about ${km} km`); } catch { toast("Speed not saved"); } render(); }
export function render() {
  if (!el) return;
  checkTrophies();
  if (!D.ready && !D.sessions.length) { el.innerHTML = head("Loading your program…") + `<div class="card">${sk(5)}</div>`; return; }
  el.innerHTML = (D.err ? `<div class="banner"><b>Not live</b><div class="small">${esc(D.err)}</div></div>` : "") + (ui.view === "quests" ? vQuests() : ui.view === "progress" ? vProgress() : ui.view === "coach" ? vCoach() : ui.view === "run" ? vRun() : vToday()) + speedSheet();
  const f = el.querySelector(".pickq"); if (f && ui.picker?.focus) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
  const ri = el.querySelector(".repsin"); if (ri && ui.repsOther) { ri.focus(); }
  initWheels();
  if (ui.view === "coach") { const key = CO.msgs.length + "|" + (CO.msgs[CO.msgs.length - 1]?.t || "").length; if (ui._coachKey !== key || !ui._inCoach) { ui._coachKey = key; const go = () => { window.scrollTo(0, document.documentElement.scrollHeight); const m = el.querySelector(".msgs"); if (m) m.scrollTop = m.scrollHeight; }; requestAnimationFrame(go); setTimeout(go, 120); setTimeout(go, 400); } ui._inCoach = true; } else ui._inCoach = false;
}

/* ---------- events ---------- */
export function onClick(e) {
  const b = e.target.closest("[data-tr]"); if (!b || !el || !el.contains(b)) return;
  const a = b.dataset.tr, ex = b.dataset.ex;
  if ((a === "pick-close") && b.classList.contains("sheet") && e.target !== b) return;
  const doc = curDoc();
  switch (a) {
    case "spdsave": saveSpeed(); return;
    case "spdskip": ui.speedAsk = null; render(); return;
    case "view": ui.view = b.dataset.k; if (ui.view !== "coach") window.scrollTo(0, 0); render(); break;
    case "timer": startTimer(150); break;
    case "trophy": trophyToast(b.dataset.id); break;
    case "ptab": P2.ptab = b.dataset.k; render(); break;
    case "hm": P2.hm = b.dataset.k; render(); break;
    case "cm": P2.cm += +b.dataset.d; render(); break;
    case "cday": P2.cday = b.dataset.k; render(); break;
    case "lopen": P2.lopen[b.dataset.k] = !P2.lopen[b.dataset.k]; render(); break;
    case "dorm": e && e.preventDefault && e.preventDefault(); P2.dorm = !P2.dorm; render(); break;
    case "recapx": try { localStorage.setItem("il-recap-" + (window.__ilUid || ""), b.dataset.k); } catch { } render(); break;
    case "ask": ask(b.dataset.k); break;
    case "apply": applyProp(+b.dataset.k); break;
    case "stop": CO.ab?.abort(); break;
    case "voice": CO.voice = !CO.voice; try { localStorage.setItem("il-voice", CO.voice ? "1" : "0"); } catch { } if (!CO.voice) CO.tts?.stop?.(); render(); break;
    case "mic": if (CO.listening) CO.dict.stop().catch(() => { }); else { CO.listening = true; CO.dict.start().catch(e => toast(e.code === "not_granted" ? "Microphone declined" : "Microphone unavailable")).finally(() => { CO.listening = false; }); } break;
    case "rgo": beep(1, .001); R.t0 = Date.now(); R.paused = 0; R.pauseAt = 0; saveR(); lastPh = -1; startRunTick(); navigator.wakeLock?.request("screen").then(l => T.lock = l).catch(() => { }); render(); break;
    case "rpause": if (R.pauseAt) { R.paused += Date.now() - R.pauseAt; R.pauseAt = 0; } else R.pauseAt = Date.now(); saveR(); render(); break;
    case "rskip": { const s2 = runState(); if (s2 && !s2.done) { R.t0 -= s2.left * 1000; saveR(); runTick(); } break; }
    case "rfinish": finishRun(); break;
    case "ivgo": { const t = targetsFor(doc.session).find(r => r.exercise === ex); if (!t || !t.iv) break; R = { t0: 0, w: t.iv.wk, s: 1, paused: 0, pauseAt: 0, iv: clone(t.iv), ex }; saveR(); ui.view = "run"; window.scrollTo(0, 0); render(); break; }
    case "ivman": ui.ivManual = { ...(ui.ivManual || {}), [ex]: 1 }; render(); break;
    case "ivback": R = { t0: 0, w: 0, s: 0, paused: 0, pauseAt: 0 }; saveR(); ui.view = "today"; render(); break;
    case "ex": if (ui.ex === ex) { ui.ex = null; ui.exClosed = true; } else { ui.exClosed = false; openEx(ex, doc); } render(); break;
    case "reps": ui.reps = b.dataset.v; ui.repsOther = false; render(); break;
    case "reps-other": ui.repsOther = true; ui.reps = ""; render(); break;
    case "load": { const st = /cable|smith/i.test(ui.ex) ? 5 : 2.5; ui.load = Math.max(0, Math.round((ui.load + (b.dataset.d === "+" ? st : -st)) * 10) / 10); render(); break; }
    case "rir": { const r = +b.dataset.v; ui.rir = ui.rir === r ? null : r; render(); break; }
    case "log": logSet(); break;
    case "undo": undoSet(ex); break;
    case "skip": skipEx(ex); break;
    case "ss": if (ssOf(doc)[ex]) setSuperset(ex, null); else { ui.ssPick = !ui.ssPick; render(); } break;
    case "sswith": setSuperset(ex, b.dataset.with); break;
    case "rest": startTimer(REST(ex), ex); break;
    case "finish": finishSession(); break;
    case "lift": ui.liftDay = today(); ui.forceRun = null; render(); break;
    case "runday": ui.liftDay = null; ui.override = null; ui.forceRun = today(); render(); break;
    case "runtoday": ui.forceRun = today(); render(); break;
    case "pick-open": ui.picker = { q: "", m: "All", picked: [...(doc.plan || [])] }; render(); break;
    case "pick-close": ui.picker = null; render(); break;
    case "pick-m": ui.picker.m = b.dataset.k; ui.picker.focus = false; render(); break;
    case "pick-x": { const p = ui.picker.picked, i = p.indexOf(ex); if (i >= 0) p.splice(i, 1); else p.push(ex); ui.picker.focus = false; render(); break; }
    case "pick-done": { const d = clone(doc); d.plan = [...ui.picker.picked]; if (!d.started && d.plan.length) d.started = new Date().toISOString(); ui.picker = null; saveSession(d).then(() => { ui.ex = null; ui.exClosed = false; render(); }); break; }
  }
}
export function onInput(e) {
  const t = e.target; if (!el || !el.contains(t)) return; const k = t.dataset.trIn;
  if (k === "reps") { ui.reps = t.value.replace(/\D/g, "").slice(0, 2); const btn = el.querySelector("[data-tr=log]"); if (btn) btn.textContent = `Log ${ui.reps || "–"} × ${BW(ui.ex) ? "BW" : ui.load + " kg"}`; }
  else if (k === "wreps" || k === "wload" || k === "wrir") {
    if (k === "wreps") ui.reps = t.value; else if (k === "wload") ui.load = +t.value; else ui.rir = t.value === "" ? null : +t.value;
    const btn = document.getElementById("logbtn"); if (btn) btn.textContent = `Log ${ui.reps || "–"} × ${BW(ui.ex) ? "BW" : ui.load + " kg"}`;
  }
  else if (k === "pickq") { ui.picker.q = t.value; ui.picker.focus = true; render(); }
  else if (k === "coachq") CO.draft = t.value;
  else if (k === "rw") { R.w = +t.value; render(); }
  else if (k === "rs") R.s = +t.value;
  else if (k === "pick") { ui.override = t.value === nextSession() ? null : t.value; ui.ex = null; ui.exClosed = false; render(); }
}
export function onSubmit(e) { if (e.target.id === "coachForm") { e.preventDefault(); const v = CO.draft || ""; if (!v.trim()) return; CO.draft = ""; ask(v); return; } if (e.target.id !== "runLog") return; e.preventDefault(); logRun(e.target); }
export async function mount(root) { el = root; render(); await subscribe(); loadCoach(); }
export function weekReport() { if (!D.sessions.length && !D.runs.length) return null; const w = weekStats(mondayOf(today())), q = quests(w), x = xp(); return { lifts: w.lifts, runs: w.runs, prs: w.prs, beats: w.beats, qDone: q.filter(([, , a, b]) => a >= b).length, qTotal: q.length, lv: x.lv, xp: x.total }; }
export function openLog() { ui.view = "progress"; P2.ptab = "log"; }
export function resetView() { ui.view = "today"; ui.picker = null; }
