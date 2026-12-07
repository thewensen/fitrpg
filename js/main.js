// FitRPG shell: setup / unlock screens, the bottom tab bar, sync status and settings.
import * as store from "./store.js";
import { $, esc, toast } from "./core.js";
import * as program from "./program.js";

const ICON = {
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  quest: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4"/>',
  progress: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  program: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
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
let train = null, meta = null, view = "train", curKey = null;
const main = $("#app");

/* ---------- screens ---------- */
function screen(html) { main.innerHTML = `<div class="gate">${html}</div>`; document.body.classList.remove("hasdock"); }
const tokenField = () => store.token.get() ? "" : `<label class="lbl">GitHub token</label><input id="tok" type="password" autocomplete="off" placeholder="github_pat_…" required>
  <div class="note small">A fine-grained token with <b>Contents: Read and write</b> on <b>${esc(store.REPO)}</b> only. Saved on this device, never uploaded.</div>`;
function gateHead(t, s) { return `<div class="brand"><img class="logo" src="logo.svg" alt="" width="88" height="88"><h1>${t}</h1><p>${s}</p></div>`; }

async function boot() {
  screen(gateHead("Iron Ledger", "Opening…"));
  try { meta = await store.loadMeta(); } catch { meta = undefined; }
  const remembered = await store.recallKey();
  if (meta === undefined) {
    if (remembered) return enter(remembered); // offline but this device is unlocked
    return screen(gateHead("Iron Ledger", "Can't reach GitHub. Check your connection.") + `<button class="btn pri" id="retry">Try again</button>`);
  }
  if (!meta) return setupView();
  if (remembered && await store.keyMatches(meta, remembered)) return enter(remembered);
  unlockView();
}
function setupView(msg = "") {
  screen(gateHead("Set up Iron Ledger", "Choose the password that encrypts your training data. You'll need it on each new device.") + `
  <form id="setupF" class="gform">${tokenField()}
    <label class="lbl">New password</label><input id="pw1" type="password" autocomplete="new-password" minlength="12" required placeholder="At least 12 characters">
    <label class="lbl">Repeat password</label><input id="pw2" type="password" autocomplete="new-password" required>
    <div class="note small">There's no reset: if you forget it, the data can't be decrypted. A long phrase of 4–5 words works well.</div>
    <div class="err">${esc(msg)}</div><button class="btn pri wide">Create encrypted storage</button></form>`);
}
function unlockView(msg = "") {
  screen(gateHead("Iron Ledger", "Locked") + `<form id="unlockF" class="gform">${meta && meta.tok ? "" : tokenField()}
    <label class="lbl">Password</label><input id="pw" type="password" autocomplete="current-password" required autofocus>
    <label class="chk"><input type="checkbox" id="rem" checked> Keep this device unlocked</label>
    <div class="err">${esc(msg)}</div><button class="btn pri wide">Unlock</button></form>`);
}
document.addEventListener("submit", async e => {
  if (e.target.id === "setupF") {
    e.preventDefault(); const t = $("#tok"); if (t) store.token.set(t.value);
    const a = $("#pw1").value, b = $("#pw2").value; if (a !== b) return setupView("The passwords don't match.");
    const ok = await store.checkToken(); if (ok !== "ok") { if (ok !== "offline") store.token.clear(); return setupView(ok === "readonly" ? "That token can't write to the repository." : ok === "offline" ? "You're offline." : "That token doesn't work for " + store.REPO + "."); }
    e.target.querySelector("button").disabled = true; e.target.querySelector("button").textContent = "Encrypting…";
    try { const r = await store.createAccount(a); meta = r.meta; await store.rememberKey(r.key); enter(r.key, true); } catch (err) { setupView("Couldn't save to GitHub (" + (err.status || err.message) + ")."); }
  }
  if (e.target.id === "unlockF") {
    e.preventDefault(); const t = $("#tok"); if (t) store.token.set(t.value);
    const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Unlocking…";
    try { const key = await store.unlock(meta, $("#pw").value); if ($("#rem").checked) await store.rememberKey(key); enter(key); }
    catch (err) { unlockView(err.code === "bad_password" ? "Wrong password." : "Couldn't unlock."); }
  }
  if (e.target.id === "tokF") { e.preventDefault(); store.token.set($("#tok2").value); const ok = await store.checkToken(); toast(ok === "ok" ? "Token saved" : "That token doesn't work"); if (ok !== "ok") store.token.clear(); else if (curKey) { try { meta = await store.saveTokenToMeta(meta, curKey); } catch { } } store.syncNow(); settings(); }
  if (view === "program") { program.onSubmit(e); return; }
  if (train && view === "train" && train.onSubmit) train.onSubmit(e);
});
document.addEventListener("click", e => { if (e.target.closest("#retry")) boot(); });

/* ---------- the app ---------- */
async function enter(key, fresh) {
  curKey = key;
  await store.tokenFromMeta(meta, key);
  if (meta && !meta.tok && store.token.get() && navigator.onLine) { try { meta = await store.saveTokenToMeta(meta, key); } catch { } }
  main.innerHTML = `<section id="v-train"></section><section id="v-program" hidden></section><section id="v-settings" hidden></section>`;
  document.body.classList.add("hasdock");
  await store.start(key);
  train = await import("./train.js");
  await train.mount($("#v-train"));
  if (fresh || store.count("sessions") === 0) { view = "settings"; show(); toast("Storage ready. Import your history from Brain OS."); }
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
  <div class="card"><h2><span>Sync</span></h2><div class="row"><div class="l"><b>GitHub</b><span>${esc(store.REPO)} · data/db.enc (encrypted)</span></div><div class="r" id="syncLine">${pill()}</div></div>
    <div class="acts"><button class="btn" data-a="sync">Sync now</button></div></div>
  <div class="card"><h2><span>Import from Brain OS</span></h2><div class="note small">In Brain OS, open Settings and tap <b>Copy training data for FitRPG</b>, then paste here. Existing entries are kept; only missing ones are added.</div>
    <textarea id="imp" rows="4" placeholder="Paste here"></textarea><div class="acts"><button class="btn pri" data-a="import">Import</button></div></div>
  <div class="card"><h2><span>Theme</span></h2><div class="chips cwrap">${[["telemetry", "Telemetry"], ["telemetry-light", "Telemetry Light"], ["glass", "Liquid Glass"], ["glass-light", "Glass Light"]].map(([k, l]) => `<button class="chipb ${document.documentElement.dataset.skin === k ? "on" : ""}" data-theme-pick="${k}">${l}</button>`).join("")}</div></div>
  <div class="card"><h2><span>Accent colour</span></h2><div class="accents">${ACCENTS.map(([k, l, c]) => `<button class="acc ${(localStorage.getItem("il-accent") || "") === k ? "on" : ""}" data-accent="${k}" aria-label="${l}" title="${l}"><i style="background:${c || "conic-gradient(#ff5a1f 0 25%,#2f7bff 0 50%,#12b5a6 0 75%,#8b5cf6 0)"}"></i><span>${l}</span></button>`).join("")}</div></div>
  <div class="card"><h2><span>This device</span></h2>
    <form id="tokF" class="gform"><label class="lbl">GitHub token ${store.token.get() ? "(saved)" : "(missing)"}</label><input id="tok2" type="password" placeholder="Replace token" autocomplete="off"><button class="btn">Save token</button></form>
    <div class="acts"><button class="btn" data-a="lock">Lock</button><button class="btn" data-a="forget">Forget this device</button></div></div>
  <div class="note small" style="text-align:center;margin:18px 0 120px">Your data is encrypted on this phone before it reaches GitHub. The app's code is public; your training log is not.</div>`;
}
document.addEventListener("click", async e => {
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
    if (k === "lock") { await store.forgetKey(); location.reload(); }
    if (k === "forget") { if (!confirm("Remove the saved key, token and cached data from this device? Your data on GitHub is untouched.")) return; await store.forgetKey(); store.token.clear(); localStorage.removeItem("fr-cache"); location.reload(); }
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
