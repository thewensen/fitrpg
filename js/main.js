// FitRPG shell: setup / unlock screens, the bottom tab bar, sync status and settings.
import * as store from "./store.js";
import { $, esc, toast } from "./core.js";
import * as program from "./program.js?v=23";

const ICON = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  quest: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  program: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
};
const STATUS = { idle: ["", ""], syncing: ["Syncing…", "busy"], synced: ["Synced", "ok"], pending: ["Saving…", "busy"], offline: ["Offline", "warn"], "offline-pending": ["Offline · will sync", "warn"], error: ["Sync failed · retrying", "bad"], auth: ["GitHub token needed", "bad"] };
import * as theme from "./theme.js?v=10";
theme.apply();
let train = null, view = "train", me = null;
const main = $("#app");

/* ---------- screens: sign in / sign up / reset ---------- */
function screen(html) { main.innerHTML = `<div class="gate">${html}</div>`; document.body.classList.remove("hasdock"); }
function gateHead(t, s) { return `<div class="brand"><img class="logo" src="logo.svg?v=4" alt="" width="88" height="88"><h1>${t}</h1><p>${s}</p></div>`; }
let entered = false;
async function boot() {
  screen(gateHead("Iron Ledger", "Opening…"));
  let s = null; try { s = await store.auth.session(); } catch { }
  if (s) return enter(s.user);
  authView("in");
}
function authView(mode, msg = "", ok = "") {
  const T = { in: ["Iron Ledger", "The training log that tells you exactly what to lift next."], up: ["Create account", "Log your sets. Iron Ledger tells you exactly what to lift next."], reset: ["Reset password", "We'll email you a link."], newpw: ["New password", "Choose a new password."] }[mode];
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
  try { const t = await store.db.doc("settings/theme").get(); if (t.exists && t.data().p) theme.apply(t.data()); } catch { }
  window.__ilUid = me.id; try { await (await import("./exinfo.js")).loadCustom(); } catch { }
  train = await import("./train.js?v=35");
  await train.mount($("#v-train"));
  if (store.count("program") === 0) return onboarding();
  afterSetup();
}
async function afterSetup(to) {
  if (to) { view = to; show(); }
  const tour = await import("./tour.js?v=22");
  if (!tour.seen(me.id)) setTimeout(() => { if (!to) { view = "train"; show(); } tour.start(me.id); }, 400);
}
let ob = null;
async function onboarding() {
  ob = await import("./onboard.js?v=27");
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
  <div class="card"><h2><span>Theme</span></h2><div class="note small">Pick the profile that fits how you train, then fine-tune the three colours if you like.</div><div id="tpick">${theme.pickerHTML()}</div></div>
  <div class="card"><h2><span>Account</span></h2><div class="acts"><button class="btn" data-a="tour">Take the tour</button><button class="btn" data-a="onboard">Redo setup questions</button><button class="btn" data-a="signout">Sign out</button></div></div>
  <div class="card"><h2><span>Your data</span></h2><div class="note small">Download everything you've logged, or delete your account and all its data for good.</div><div class="acts"><button class="btn" data-a="export">Export my data</button><button class="btn danger" data-a="delacct">Delete account</button></div></div>
  <div class="note small" style="text-align:center;margin:18px 0 120px">Your training log is private to your account (Supabase, Sydney).</div>`;
}
document.addEventListener("click", async e => {
  if (view === "onboard") { if (ob) ob.onClick(e); return; }
  if (theme.onClick(e, () => { const t = $("#tpick"); if (t) t.innerHTML = theme.pickerHTML(); saveTheme(); })) return;
  const a = e.target.closest("[data-a]"); if (a) {
    const k = a.dataset.a;
    if (k === "sync") { await store.syncNow(); toast("Synced"); }
    if (k === "onboard") { onboarding(); return; }
    if (k === "tour") { view = "train"; show(); (await import("./tour.js?v=22")).start(me.id); }
    if (k === "export") { const j = await store.exportAll(), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 2)], { type: "application/json" })); a.download = "iron-ledger-" + new Date().toISOString().slice(0, 10) + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast("Exported"); return; }
    if (k === "delacct") { if (prompt("This permanently deletes your account and every session, run and setting. Type DELETE to confirm.") !== "DELETE") return; try { await store.deleteAccount(); location.reload(); } catch (err) { toast("Couldn't delete: " + (err.message || err)); } return; }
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
document.addEventListener("change", e => { if (view === "program") program.onChange(e); else if (train && view === "train" && e.target.matches?.(".nwheel") && train.onInput) train.onInput(e); });
let themeT;
function saveTheme() { clearTimeout(themeT); themeT = setTimeout(() => store.db.doc("settings/theme").set({ ...theme.current(), updated: new Date().toISOString() }).catch(() => { }), 800); }
document.addEventListener("input", e => { if (theme.onInput(e)) { saveTheme(); return; } if (train && view === "train" && train.onInput) train.onInput(e); });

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

// Offline support: cache the app so it opens and logs sets with no signal; sets sync when back online
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { }));
