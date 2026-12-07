// FitRPG shell: setup / unlock screens, the bottom tab bar, sync status and settings.
import * as store from "./store.js";
import { $, esc, toast } from "./core.js";
import * as program from "./program.js?v=6";

const ICON = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  quest: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  program: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
};
const STATUS = { idle: ["", ""], syncing: ["Syncing…", "busy"], synced: ["Synced", "ok"], pending: ["Saving…", "busy"], offline: ["Offline", "warn"], "offline-pending": ["Offline · will sync", "warn"], error: ["Sync failed · retrying", "bad"], auth: ["GitHub token needed", "bad"] };
// Accent colour: overrides the theme's own accent ("" = theme default)
const ACCENTS = [["", "Theme", ""], ["lava", "Lava", "#ff5a1f"], ["red", "Racing red", "#e10600"], ["gold", "Gold", "#e0a526"], ["volt", "Volt", "#c6f432"], ["teal", "Teal", "#12b5a6"], ["blue", "Electric", "#2f7bff"], ["violet", "Violet", "#8b5cf6"], ["pink", "Pink", "#ff4f8b"]];
function applyAccent() {
  const r = document.documentElement, k = localStorage.getItem("il-accent") || "", a = ACCENTS.find(x => x[0] === k);
  for (const v of ["--tint", "--fill", "--on-fill", "--on-tint", "--thumb"]) r.style.removeProperty(v);
  if (!a || !a[2]) return;
  const h = a[2], n = parseInt(h.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255, on = lum > 0.6 ? "#0a0b0d" : "#ffffff";
  r.style.setProperty("--tint", h, "important"); r.style.setProperty("--fill", h, "important"); r.style.setProperty("--thumb", h, "important");
  r.style.setProperty("--on-fill", on, "important"); r.style.setProperty("--on-tint", on, "important");
}
applyAccent();
let train = null, view = "train", me = null;
const main = $("#app");

/* ---------- screens: sign in / sign up / reset ---------- */
function screen(html) { main.innerHTML = `<div class="gate">${html}</div>`; document.body.classList.remove("hasdock"); }
function gateHead(t, s) { return `<div class="brand"><img class="logo" src="logo.svg" alt="" width="88" height="88"><h1>${t}</h1><p>${s}</p></div>`; }
let entered = false;
async function boot() {
  screen(gateHead("Iron Ledger", "Opening…"));
  let s = null; try { s = await store.auth.session(); } catch { }
  if (s) return enter(s.user);
  authView("in");
}
function authView(mode, msg = "", ok = "") {
  const T = { in: ["Iron Ledger", "Sign in to your training log."], up: ["Create account", "One account, all your devices."], reset: ["Reset password", "We'll email you a link."], newpw: ["New password", "Choose a new password."] }[mode];
  screen(gateHead(T[0], T[1]) + `<form id="authF" class="gform" data-mode="${mode}">
    ${mode !== "newpw" ? `<label class="lbl">Email</label><input id="em" type="email" autocomplete="email" required value="${esc(localStorage.getItem("il-email") || "")}">` : ""}
    ${mode !== "reset" ? `<label class="lbl">Password</label><input id="pw" type="password" autocomplete="${mode === "in" ? "current-password" : "new-password"}" minlength="8" required>` : ""}
    <div class="err">${esc(msg)}</div>${ok ? `<div class="note small" style="color:var(--good)">${esc(ok)}</div>` : ""}
    <button class="btn pri wide">${{ in: "Sign in", up: "Create account", reset: "Send reset link", newpw: "Save password" }[mode]}</button></form>
    <div class="gatelinks">${mode === "in" ? `<button class="linkb" data-auth="up">Create an account</button><button class="linkb" data-auth="reset">Forgot password?</button>` : mode === "newpw" ? "" : `<button class="linkb" data-auth="in">Back to sign in</button>`}</div>`);
}
store.auth.onChange((ev, s) => {
  if (ev === "PASSWORD_RECOVERY") authView("newpw");
  else if (ev === "SIGNED_IN" && s && !entered && !location.hash.includes("type=recovery")) enter(s.user);
});
document.addEventListener("submit", async e => {
  if (e.target.id === "authF") {
    e.preventDefault(); const mode = e.target.dataset.mode, em = ($("#em") || {}).value, pw = ($("#pw") || {}).value, btn = e.target.querySelector("button"); btn.disabled = true;
    if (em) try { localStorage.setItem("il-email", em); } catch { }
    try {
      if (mode === "in") { const s = await store.auth.signIn(em, pw); return enter(s.user); }
      if (mode === "up") { const r = await store.auth.signUp(em, pw); if (r.session) return enter(r.user); return authView("in", "", "Check your email to confirm your account, then sign in."); }
      if (mode === "reset") { await store.auth.reset(em); return authView("in", "", "If that email has an account, a reset link is on its way."); }
      if (mode === "newpw") { await store.auth.setPassword(pw); history.replaceState(null, "", location.pathname); const s = await store.auth.session(); toast("Password updated"); return enter(s.user); }
    } catch (err) { authView(mode, /Invalid login/i.test(err.message) ? "Wrong email or password." : /confirm/i.test(err.message) ? "Confirm your email first (check your inbox)." : err.message || "Something went wrong."); }
    return;
  }
  if (view === "program") { program.onSubmit(e); return; }
  if (train && view === "train" && train.onSubmit) train.onSubmit(e);
});
document.addEventListener("click", e => { const a = e.target.closest("[data-auth]"); if (a) authView(a.dataset.auth); });

/* ---------- the app ---------- */
async function enter(user) {
  if (entered) return; entered = true; me = user;
  main.innerHTML = `<section id="v-train"></section><section id="v-program" hidden></section><section id="v-settings" hidden></section>`;
  document.body.classList.add("hasdock");
  await store.start(user.id);
  train = await import("./train.js");
  await train.mount($("#v-train"));
  if (store.count("program") === 0) return onboarding();
  afterSetup();
}
async function afterSetup(to) {
  if (to) { view = to; show(); }
  const tour = await import("./tour.js?v=6");
  if (!tour.seen(me.id)) setTimeout(() => { if (!to) { view = "train"; show(); } tour.start(me.id); }, 400);
}
let ob = null;
async function onboarding() {
  ob = await import("./onboard.js?v=6");
  ["v-train", "v-program", "v-settings"].forEach(id => $("#" + id).hidden = true);
  let box = $("#v-onboard"); if (!box) { box = document.createElement("section"); box.id = "v-onboard"; main.append(box); }
  box.hidden = false; document.body.classList.remove("hasdock"); view = "onboard"; scrollTo(0, 0);
  ob.start(box, result => { box.hidden = true; box.innerHTML = ""; document.body.classList.add("hasdock"); afterSetup(result === "plan" ? "train" : "program"); });
}
function show() {
  $("#v-train").hidden = view !== "train"; $("#v-settings").hidden = view !== "settings"; $("#v-program").hidden = view !== "program";
  if (view === "settings") settings(); else if (view === "program") program.mount($("#v-program")); else train.render();
  dock(); scrollTo(0, 0);
}
const pill = () => { const [t, c] = STATUS[store.status()] || ["", ""]; return t ? `<span class="sync ${c}">${t}</span>` : ""; };
store.onStatus(() => { const p = $("#syncPill"); if (p) p.innerHTML = pill(); if (view === "settings") { const s = $("#syncLine"); if (s) s.innerHTML = pill(); } });

function settings() {
  const n = store.count("sessions"), r = store.count("runs");
  $("#v-settings").innerHTML = `<header class="top"><div><h1>Settings</h1><div class="sub">${n} sessions · ${r} runs</div></div></header>
  <div class="card"><h2><span>Sync</span></h2><div class="row"><div class="l"><b>Account</b><span>${esc(me && me.email || "")}</span></div><div class="r" id="syncLine">${pill()}</div></div>
    <div class="acts"><button class="btn" data-a="sync">Sync now</button></div></div>
  <div class="card"><h2><span>Import from Brain OS</span></h2><div class="note small">In Brain OS, open Settings and tap <b>Copy training data for FitRPG</b>, then paste here. Existing entries are kept; only missing ones are added.</div>
    <textarea id="imp" rows="4" placeholder="Paste here"></textarea><div class="acts"><button class="btn pri" data-a="import">Import</button></div></div>
  <div class="card"><h2><span>Theme</span></h2><div class="chips cwrap">${[["telemetry", "Telemetry"], ["telemetry-light", "Telemetry Light"], ["glass", "Liquid Glass"], ["glass-light", "Glass Light"]].map(([k, l]) => `<button class="chipb ${document.documentElement.dataset.skin === k ? "on" : ""}" data-theme-pick="${k}">${l}</button>`).join("")}</div></div>
  <div class="card"><h2><span>Accent colour</span></h2><div class="accents">${ACCENTS.map(([k, l, c]) => `<button class="acc ${(localStorage.getItem("il-accent") || "") === k ? "on" : ""}" data-accent="${k}" aria-label="${l}" title="${l}"><i style="background:${c || "conic-gradient(#ff5a1f 0 25%,#2f7bff 0 50%,#12b5a6 0 75%,#8b5cf6 0)"}"></i><span>${l}</span></button>`).join("")}</div></div>
  <div class="card"><h2><span>Account</span></h2><div class="acts"><button class="btn" data-a="tour">Take the tour</button><button class="btn" data-a="onboard">Redo setup questions</button><button class="btn" data-a="signout">Sign out</button></div></div>
  <div class="note small" style="text-align:center;margin:18px 0 120px">Your training log is private to your account (Supabase, Sydney).</div>`;
}
document.addEventListener("click", async e => {
  if (view === "onboard") { if (ob) ob.onClick(e); return; }
  const ac = e.target.closest("[data-accent]"); if (ac) { try { localStorage.setItem("il-accent", ac.dataset.accent); } catch { } applyAccent(); settings(); return; }
  const tp = e.target.closest("[data-theme-pick]"); if (tp) { document.documentElement.dataset.skin = tp.dataset.themePick; document.documentElement.style.colorScheme = /light$/.test(tp.dataset.themePick) ? "light" : "dark"; applyAccent(); try { localStorage.setItem("il-theme", tp.dataset.themePick); } catch { } settings(); return; }
  const a = e.target.closest("[data-a]"); if (a) {
    const k = a.dataset.a;
    if (k === "sync") { await store.syncNow(); toast("Synced"); }
    if (k === "import") {
      let o; try { o = JSON.parse($("#imp").value.trim()); } catch { return toast("That doesn't look like a Brain OS export"); }
      if (!o || o.kind !== "fitrpg-export" || !o.docs) return toast("That doesn't look like a Brain OS export");
      const added = store.importDocs(o.docs); $("#imp").value = ""; toast(`Imported ${added} entries`); settings();
    }
    if (k === "onboard") { onboarding(); return; }
    if (k === "tour") { view = "train"; show(); (await import("./tour.js?v=6")).start(me.id); }
    if (k === "signout") { await store.syncNow().catch(() => { }); store.clearLocal(); await store.auth.signOut(); location.reload(); }
    return;
  }
  const d = e.target.closest("[data-dock]"); if (d) {
    if (d.dataset.dock === "settings" || d.dataset.dock === "program") { view = d.dataset.dock; show(); return; }
    view = "train"; const nav = $("#v-train .appnav"), t = nav && nav.querySelectorAll("button")[+d.dataset.dock];
    $("#v-train").hidden = false; $("#v-settings").hidden = true; $("#v-program").hidden = true; if (t) t.click(); else train.render(); dock(); scrollTo(0, 0); return;
  }
  if (view === "program") { program.onClick(e); return; }
  if (train && view === "train") train.onClick(e);
});
document.addEventListener("change", e => { if (view === "program") program.onChange(e); });
document.addEventListener("input", e => { if (train && view === "train" && train.onInput) train.onInput(e); });

/* ---------- bottom tab bar mirrors the Train module's own tabs ---------- */
let sig = "";
function dock() {
  const nav = $("#v-train .appnav"), tabs = nav ? [...nav.querySelectorAll("button")].map((b, i) => ({ i, l: b.textContent.trim(), on: view === "train" && b.classList.contains("on") })) : [];
  const cur = tabs.find(t => t.on), h1 = $("#v-train header.top h1");
  if (h1 && cur && h1.textContent !== cur.l) h1.textContent = cur.l;
  const s = view + tabs.map(t => t.l + t.on).join(); if (s === sig) return; sig = s;
  $("#dockIn").innerHTML = tabs.map(t => `<button class="dtab ${t.on ? "on" : ""}" data-dock="${t.i}"><svg viewBox="0 0 24 24">${ICON[t.l.toLowerCase()] || ICON.today}</svg><span>${esc(t.l)}</span></button>`).join("")
    + `<button class="dtab ${view === "program" ? "on" : ""}" data-dock="program"><svg viewBox="0 0 24 24">${ICON.program}</svg><span>Program</span></button>`
    + `<button class="dtab ${view === "settings" ? "on" : ""}" data-dock="settings"><svg viewBox="0 0 24 24">${ICON.settings}</svg><span>Settings</span></button>`;
}
new MutationObserver(() => { if (train) dock(); }).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

/* iOS 26-style scroll behaviour, same as Brain OS */
(() => { let last = 0; addEventListener("scroll", () => { const y = scrollY; document.body.classList.toggle("scrolled", y > 4); if (Math.abs(y - last) > 6) { document.body.classList.toggle("dockmin", y > last && y > 120); last = y; } }, { passive: true }); })();

boot();
