// Program: build and edit workout templates and the weekly routine, in the app.
// Templates live in program/targets (one row per exercise: session, exercise, order, target "3 × 8–12", load, note).
// The routine (rotation order + weekday per template) lives in program/routine. Train reads both live.
import { db } from "./store.js";
import { esc, toast } from "./core.js";
import { EXLIB } from "./exlib.js";
import { infoBtn, create as createEx } from "./exinfo.js";
import { PRESETS, fresh as ivFresh, weekText, totalMin, words } from "./intervals.js";
import { PLANS, build } from "./plans.js?v=5";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEF_ROUTINE = { rot: ["Upper A", "Lower B", "Upper B", "Lower A"], days: { "Upper A": 1, "Lower B": 2, "Upper B": 4, "Lower A": 5 } };
const P = { rows: [], routine: null, open: null, el: null, dirty: false, loaded: false, pick: false };
const clone = o => JSON.parse(JSON.stringify(o));

export function mount(el) {
  P.el = el;
  if (!P.sub) {
    P.sub = true;
    db.doc("program/targets").onSnapshot(d => { if (!P.dirty) { P.rows = d.exists ? clone(d.data().rows || []) : []; P.loaded = true; render(); } });
    db.doc("program/routine").onSnapshot(d => { if (!P.dirty) { P.routine = d.exists ? clone(d.data()) : null; render(); } });
  }
  render();
}
const routine = () => P.routine || (P.rows.length ? clone(DEF_ROUTINE) : { rot: [], days: {} });
const templates = () => { const r = routine(), names = [...new Set(P.rows.map(x => x.session))]; return [...r.rot.filter(n => names.includes(n) || true), ...names.filter(n => !r.rot.includes(n))].filter((n, i, a) => a.indexOf(n) === i); };
const isCardio = x => { const l = EXLIB.find(z => z[0].toLowerCase() === String(x).toLowerCase()); return !!l && (l[3] === "C" || l[2] === "Cardio"); };
// Interval plan editor for cardio rows: preset, current week, and each week's rounds × work / rest
const m2 = s => +(s / 60).toFixed(2);
function ivEditor(n, x) {
  const iv = x.iv, a = `data-n="${esc(n)}" data-x="${esc(x.exercise)}"`;
  const head = `<div class="ivhead"><label>Interval plan<select data-pi="ivpreset" ${a}><option value="">None (steady cardio)</option>${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}" ${iv && iv.preset === k ? "selected" : ""}>${esc(p.name)}</option>`).join("")}${iv && iv.preset === "custom" ? `<option value="custom" selected>Custom</option>` : ""}</select></label>
    ${iv ? `<label>Current week<select data-pi="ivwk" ${a}>${iv.plan.map((_, i) => `<option value="${i + 1}" ${i + 1 === iv.wk ? "selected" : ""}>Week ${i + 1}</option>`).join("")}</select></label>` : ""}</div>`;
  if (!iv) return head;
  const [W, Rr] = words(iv.mode);
  return head + `<div class="ivt"><div class="ivr ivh"><span>Week</span><span>Rounds</span><span>${W} (min)</span><span>${Rr} (min)</span><span></span></div>
    ${iv.plan.map(([k, w, r], i) => `<div class="ivr ${i + 1 === iv.wk ? "cur" : ""}"><span>${i + 1}</span>
      <input type="number" min="1" max="30" inputmode="numeric" value="${k}" data-pi="ivn" data-i="${i}" ${a}>
      <input type="number" min="0.25" max="120" step="0.25" inputmode="decimal" value="${m2(w)}" data-pi="iva" data-i="${i}" ${a}>
      <input type="number" min="0" max="30" step="0.25" inputmode="decimal" value="${m2(r)}" data-pi="ivb" data-i="${i}" ${a}>
      <button class="ib" data-p="ivdel" data-i="${i}" ${a} aria-label="Remove week" ${iv.plan.length > 1 ? "" : "disabled"}>✕</button></div>`).join("")}
    <div class="acts"><button class="btn sm" data-p="ivadd" ${a}>Add week</button><span class="note small">Now: ${esc(weekText(iv))} · ~${totalMin(iv)} min</span></div></div>`;
}
const rowsOf = n => P.rows.filter(r => r.session === n).sort((a, b) => a.order - b.order);
const parse = t => { const m = String(t || "").match(/(\d+)\s*×\s*(\d+)(?:\s*[–-]\s*(\d+))?/); return m ? { sets: +m[1], lo: +m[2], hi: +(m[3] || m[2]) } : { sets: 3, lo: 8, hi: 12 }; };
const fmtT = (s, lo, hi) => `${s} × ${lo}${hi && hi !== lo ? "–" + hi : ""}`;

const DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function picker(first) {
  return `<div class="card"><h2><span>${first ? "Choose a starting plan" : "Start from a common plan"}</span>${first ? "" : `<button class="ib" data-p="pickx" aria-label="Close">✕</button>`}</h2>
    <div class="note small">${first ? "Pick the split that fits your week. You can edit every workout, exercise and day afterwards, or build your own from scratch below." : "This replaces your current templates and routine. Your logged sessions stay in history."}</div>
    <div class="plans">${PLANS.map(p => `<button class="plan" data-p="plan" data-id="${p.id}"><div class="plh"><b>${esc(p.name)}</b><span>${p.days} days/week · ${p.level}</span></div><p>${esc(p.desc)}</p><div class="pld">${p.w.map(w => `<i>${esc(w.n)}</i>`).join("")}</div></button>`).join("")}</div></div>`;
}
function render() {
  if (!P.el) return;
  if (P.loaded && !P.rows.length && !P.dirty) { P.el.innerHTML = `<header class="top"><div><h1>Program</h1><div class="sub">No program yet</div></div></header>${picker(true)}
    <div class="card"><h2><span>Or build your own</span></h2><form class="addx" data-pf="newtpl"><input name="n" placeholder="First template name, e.g. Push Day" autocomplete="off" required maxlength="40"><button class="btn pri">Create</button></form></div>`; return; }
  const r = routine(), names = templates(), next = (P.rows.find(x => x.next) || {}).session || r.rot[0];
  P.el.innerHTML = `<header class="top"><div><h1>Program</h1><div class="sub">${r.rot.length} workouts in rotation · next: ${esc(next || "—")}</div></div></header>
  ${P.pick ? picker(false) : ""}
  ${(() => { const until = r.deloadUntil, on = until && until >= new Date().toISOString().slice(0, 10); return `<div class="card"><h2><span>Deload week</span>${on ? '<span class="cnt">On</span>' : ""}</h2>
    <div class="note small">A lighter week every 4–8 weeks helps you recover and keep progressing: same weights, 2 sets per exercise, stop about 3 reps short. Weight increases pause until it ends.</div>
    <div class="acts">${on ? `<span class="note">On until ${new Date(until + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</span><button class="btn" data-p="deloff">End deload</button>` : `<button class="btn" data-p="deload">Start a deload week</button>`}</div></div>`; })()}
  <div class="card"><h2><span>Weekly routine</span><span class="cnt">${r.rot.length}</span></h2>
    <div class="note small">The order you train them in, and the usual day. After you finish one, the next in the list comes up.</div>
    ${r.rot.map((n, i) => `<div class="prow2"><span class="pnum">${i + 1}</span><b>${esc(n)}</b>
      <select data-pi="day" data-n="${esc(n)}" aria-label="Day for ${esc(n)}"><option value="">Any day</option>${WD.map((d, k) => `<option value="${k}" ${r.days[n] === k ? "selected" : ""}>${d}</option>`).join("")}</select>
      <button class="ib" data-p="rup" data-i="${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button class="ib" data-p="rdown" data-i="${i}" aria-label="Move down" ${i < r.rot.length - 1 ? "" : "disabled"}>↓</button>
      <button class="ib" data-p="rnext" data-n="${esc(n)}" title="Make this the next workout" aria-label="Make next">${n === next ? "●" : "○"}</button>
      <button class="ib" data-p="rrem" data-i="${i}" aria-label="Remove from routine">✕</button></div>`).join("") || `<div class="note">No workouts in the routine yet.</div>`}
    ${names.filter(n => !r.rot.includes(n)).length ? `<div class="chips cwrap" style="margin-top:10px">${names.filter(n => !r.rot.includes(n)).map(n => `<button class="chipb" data-p="radd" data-n="${esc(n)}">+ ${esc(n)}</button>`).join("")}</div>` : ""}
  </div>
  <div class="card"><h2><span>Workout templates</span><span class="cnt">${names.length}</span></h2>
    ${names.map(n => { const rs = rowsOf(n), op = P.open === n; return `<div class="tpl ${op ? "op" : ""}">
      <button class="tplhead" data-p="open" data-n="${esc(n)}"><b>${esc(n)}</b><span>${rs.length} exercises${r.rot.includes(n) ? "" : " · not in routine"}</span><i>${op ? "▾" : "▸"}</i></button>
      ${op ? `<div class="tplbody">
        ${rs.map((x, i) => { const t = parse(x.target); return `<div class="exr">
          <div class="exn"><b>${esc(x.exercise)} ${infoBtn(x.exercise)}</b><span>${x.note ? "Last result: " + esc(x.note) : "No sessions yet"}</span></div>
          ${isCardio(x.exercise) ? ivEditor(n, x) + (x.iv ? "" : `<div class="exf"><label>Minutes<input type="number" min="1" max="300" inputmode="numeric" value="${t.lo}" data-pi="mins" data-n="${esc(n)}" data-x="${esc(x.exercise)}"></label><label class="exss">Superset<select data-pi="ss" data-n="${esc(n)}" data-x="${esc(x.exercise)}"><option value="">None</option>${rs.filter(o => o.exercise !== x.exercise).map(o => `<option ${x.ss === o.exercise ? "selected" : ""}>${esc(o.exercise)}</option>`).join("")}</select></label></div>`) : `
          <div class="exf">
            <label>Sets<input type="number" min="1" max="10" inputmode="numeric" value="${t.sets}" data-pi="sets" data-n="${esc(n)}" data-x="${esc(x.exercise)}"></label>
            <label>Reps<input type="text" inputmode="numeric" value="${t.lo}${t.hi !== t.lo ? "–" + t.hi : ""}" data-pi="reps" data-n="${esc(n)}" data-x="${esc(x.exercise)}"></label>
            <label>Load<input type="text" value="${esc(x.load || "")}" placeholder="kg or BW" data-pi="load" data-n="${esc(n)}" data-x="${esc(x.exercise)}"></label>
            <label class="exss">Superset<select data-pi="ss" data-n="${esc(n)}" data-x="${esc(x.exercise)}"><option value="">None</option>${rs.filter(o => o.exercise !== x.exercise).map(o => `<option ${x.ss === o.exercise ? "selected" : ""}>${esc(o.exercise)}</option>`).join("")}</select></label>

          </div>`}
          <div class="exa"><button class="ib" data-p="up" data-n="${esc(n)}" data-i="${i}" ${i ? "" : "disabled"} aria-label="Move up">↑</button><button class="ib" data-p="down" data-n="${esc(n)}" data-i="${i}" ${i < rs.length - 1 ? "" : "disabled"} aria-label="Move down">↓</button><button class="ib" data-p="del" data-n="${esc(n)}" data-x="${esc(x.exercise)}" aria-label="Remove exercise">✕</button></div>
        </div>`; }).join("") || `<div class="note">No exercises yet.</div>`}
        <form class="addx" data-pf="addx" data-n="${esc(n)}"><input name="x" list="exlist" placeholder="Add exercise (search or type your own)" autocomplete="off" required><button class="btn pri">Add</button></form>
        <div class="acts"><button class="btn" data-p="rename" data-n="${esc(n)}">Rename</button><button class="btn" data-p="dup" data-n="${esc(n)}">Duplicate</button><button class="btn" data-p="deltpl" data-n="${esc(n)}">Delete template</button></div>
      </div>` : ""}</div>`; }).join("")}
    <form class="addx" data-pf="newtpl" style="margin-top:12px"><input name="n" placeholder="New template name, e.g. Push Day" autocomplete="off" required maxlength="40"><button class="btn pri">Create</button></form>
    <div class="acts"><button class="btn" data-p="pickopen">Start from a common plan…</button></div>
  </div>
  ${P.dirty ? `<div class="savebar"><span>Unsaved changes</span><button class="btn" data-p="discard">Discard</button><button class="btn pri" data-p="save">Save program</button></div>` : ""}
  <datalist id="exlist">${[...new Set([...P.rows.map(r => r.exercise), ...EXLIB.map(x => x[0])])].map(x => `<option value="${esc(x)}">`).join("")}</datalist>`;
}

const touch = () => { P.dirty = true; render(); };
function ensureRoutine() { if (!P.routine) P.routine = clone(DEF_ROUTINE); return P.routine; }
function renumber(n) { rowsOf(n).forEach((r, i) => r.order = i + 1); }
function row(n, x) { return P.rows.find(r => r.session === n && r.exercise === x); }
function renameIn(oldN, newN) {
  P.rows.forEach(r => { if (r.session === oldN) r.session = newN; });
  const rt = ensureRoutine(); rt.rot = rt.rot.map(x => x === oldN ? newN : x); if (oldN in rt.days) { rt.days[newN] = rt.days[oldN]; delete rt.days[oldN]; }
}

export function onClick(e) {
  const b = e.target.closest("[data-p]"); if (!b || !P.el.contains(b)) return false;
  const k = b.dataset.p, n = b.dataset.n, i = +b.dataset.i;
  if (k === "open") { P.open = P.open === n ? null : n; render(); return true; }
  if (k === "save") { save(); return true; }
  if (k === "ivadd" || k === "ivdel") { const r = row(b.dataset.n, b.dataset.x); if (!r || !r.iv) return true;
    if (k === "ivadd") r.iv.plan.push([...r.iv.plan[r.iv.plan.length - 1]]); else { r.iv.plan.splice(+b.dataset.i, 1); r.iv.wk = Math.min(r.iv.wk, r.iv.plan.length); }
    r.iv.preset = "custom"; r.target = "1 × " + totalMin(r.iv); P.dirty = true; render(); return true; }
  if (k === "deload" || k === "deloff") {
    const rt = clone(routine()), d = new Date(); d.setDate(d.getDate() + 6);
    rt.deloadUntil = k === "deload" ? d.toISOString().slice(0, 10) : null; P.routine = rt;
    db.doc("program/routine").set({ ...rt, updated: new Date().toISOString() }).then(() => toast(k === "deload" ? "Deload week started" : "Deload ended")).catch(() => toast("Couldn't save")); render(); return true;
  }
  if (k === "pickopen") { P.pick = true; render(); P.el.scrollIntoView(); scrollTo(0, 0); return true; }
  if (k === "pickx") { P.pick = false; render(); return true; }
  if (k === "plan") {
    const p = PLANS.find(x => x.id === b.dataset.id); if (!p) return true;
    if (P.rows.length && !confirm(`Replace your program with ${p.name}? Logged sessions stay in history.`)) return true;
    const { rows, routine: rt } = build(p); P.rows = rows; P.routine = rt; P.pick = false; P.open = null; save(); toast(p.name + " is set up"); return true;
  }
  if (k === "discard") { P.dirty = false; P.sub = false; mount(P.el); return true; }
  const rt = ensureRoutine();
  if (k === "rup" && i > 0) [rt.rot[i - 1], rt.rot[i]] = [rt.rot[i], rt.rot[i - 1]];
  else if (k === "rdown" && i < rt.rot.length - 1) [rt.rot[i + 1], rt.rot[i]] = [rt.rot[i], rt.rot[i + 1]];
  else if (k === "rrem") rt.rot.splice(i, 1);
  else if (k === "radd") rt.rot.push(n);
  else if (k === "rnext") P.rows.forEach(r => r.next = r.session === n);
  else if (k === "up" || k === "down") { const rs = rowsOf(n), j = k === "up" ? i - 1 : i + 1; if (!rs[j]) return true; [rs[i].order, rs[j].order] = [rs[j].order, rs[i].order]; }
  else if (k === "del") { P.rows = P.rows.filter(r => !(r.session === n && r.exercise === b.dataset.x)); renumber(n); }
  else if (k === "rename") { const nn = (prompt("Rename template", n) || "").trim().slice(0, 40); if (!nn || nn === n) return true; if (templates().includes(nn)) { toast("That name is taken"); return true; } renameIn(n, nn); P.open = nn; }
  else if (k === "dup") { let nn = n + " (copy)", c = 2; while (templates().includes(nn)) nn = n + " (copy " + c++ + ")"; P.rows.push(...rowsOf(n).map(r => ({ ...clone(r), session: nn, next: false, due: "" }))); P.open = nn; }
  else if (k === "deltpl") { if (!confirm(`Delete the template "${n}"? Your logged sessions stay in history.`)) return true; P.rows = P.rows.filter(r => r.session !== n); rt.rot = rt.rot.filter(x => x !== n); delete rt.days[n]; P.open = null; }
  else return false;
  touch(); return true;
}
export function onChange(e) {
  const t = e.target.closest("[data-pi]"); if (!t || !P.el.contains(t)) return false;
  const k = t.dataset.pi, n = t.dataset.n;
  if (k === "day") { const rt = ensureRoutine(); if (t.value === "") delete rt.days[n]; else rt.days[n] = +t.value; touch(); return true; }
  const r = row(n, t.dataset.x); if (!r) return true;
  const cur = parse(r.target);
  if (k === "sets") r.target = fmtT(Math.max(1, Math.min(10, +t.value || 1)), cur.lo, cur.hi);
  if (k === "reps") { const m = t.value.match(/(\d+)\s*(?:[–-]\s*(\d+))?/); if (m) r.target = fmtT(cur.sets, +m[1], +(m[2] || m[1])); }
  if (k === "load") r.load = t.value.trim();
  if (k === "ivpreset") { if (!t.value) delete r.iv; else if (t.value !== "custom") { const keep = r.iv ? r.iv.wk : 1; r.iv = ivFresh(t.value); r.iv.wk = Math.min(keep, r.iv.plan.length); } if (r.iv) r.target = "1 × " + totalMin(r.iv); P.dirty = true; render(); return true; }
  if (k === "ivwk" && r.iv) { r.iv.wk = +t.value; r.target = "1 × " + totalMin(r.iv); P.dirty = true; render(); return true; }
  if ((k === "ivn" || k === "iva" || k === "ivb") && r.iv) { const i = +t.dataset.i, v = Math.max(0, +t.value || 0), row = r.iv.plan[i]; if (!row) return true;
    if (k === "ivn") row[0] = Math.max(1, Math.round(v)); else if (k === "iva") row[1] = Math.max(15, Math.round(v * 60)); else row[2] = Math.round(v * 60);
    r.iv.preset = "custom"; r.target = "1 × " + totalMin(r.iv); P.dirty = true; const sb = P.el.querySelector(".savebar"); if (!sb) render(); return true; }
  if (k === "mins") { const m = Math.max(1, Math.min(300, +t.value || 20)); r.target = `1 × ${m}`; r.load = ""; }
  if (k === "ss") { // pair both ways; unpair any old partners
    for (const o of rowsOf(n)) if (o.exercise === r.ss || o.ss === r.exercise || (t.value && (o.exercise === t.value || o.ss === t.value))) { if (o !== r) delete o.ss; }
    if (t.value) { r.ss = t.value; const p = row(n, t.value); if (p) p.ss = r.exercise; } else delete r.ss;
    P.dirty = true; render(); return true;
  }
  P.dirty = true; const sb = P.el.querySelector(".savebar"); if (!sb) render(); return true;
}
export function onSubmit(e) {
  const f = e.target.closest("[data-pf]"); if (!f || !P.el.contains(f)) return false;
  e.preventDefault();
  if (f.dataset.pf === "newtpl") {
    const n = f.n.value.trim().slice(0, 40); if (!n) return true; if (templates().includes(n)) { toast("That name is taken"); return true; }
    ensureRoutine().rot.push(n); P.open = n; touch(); return true;
  }
  if (f.dataset.pf === "addx") {
    const n = f.dataset.n, x = f.x.value.trim().slice(0, 60); if (!x) return true;
    if (row(n, x)) { toast("Already in this template"); return true; }
    const lib = EXLIB.find(z => z[0].toLowerCase() === x.toLowerCase()), bw = lib && lib[2] === "Bodyweight";
    if (!lib) { createEx(x, c => { P.rows.push({ session: n, exercise: c[0], order: rowsOf(n).length + 1, target: "3 × 8–12", load: c[2] === "Bodyweight" ? "BW" : "", note: "", next: false, due: "" }); touch(); }); return true; }
    const cardio = lib && (lib[3] === "C" || lib[2] === "Cardio");
    P.rows.push({ session: n, exercise: lib ? lib[0] : x, order: rowsOf(n).length + 1, target: cardio ? "1 × 30" : "3 × 8–12", ...(lib && /interval/i.test(lib[0]) ? { iv: ivFresh("c25k") } : {}), load: bw && !cardio ? "BW" : "", note: "", next: false, due: "" });
    touch(); return true;
  }
  return false;
}
async function save() {
  const rt = ensureRoutine();
  // a template that's in the routine but has no exercises can't be trained; keep it, but warn
  const empty = rt.rot.filter(n => !rowsOf(n).length);
  if (!P.rows.some(r => r.next) && rt.rot[0]) P.rows.forEach(r => r.next = r.session === rt.rot[0]);
  try {
    await db.doc("program/targets").set({ rows: P.rows, updated: new Date().toISOString() });
    await db.doc("program/routine").set({ rot: rt.rot, days: rt.days, deloadUntil: rt.deloadUntil || null, updated: new Date().toISOString() });
    P.dirty = false; render(); toast(empty.length ? `Saved. Add exercises to: ${empty.join(", ")}` : "Program saved");
  } catch { toast("Couldn't save the program"); }
}
