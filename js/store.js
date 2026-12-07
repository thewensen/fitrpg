// Encrypted storage in this GitHub repository.
// All training data lives in data/db.enc, encrypted in the browser with AES-GCM using a key derived
// from the owner's password (PBKDF2-SHA256). GitHub only ever sees ciphertext.
// Exposes a tiny Firestore-like API (collection().onSnapshot, doc().onSnapshot/set/get) used by train.js.
export const REPO = "thewensen/fitrpg", BRANCH = "main", META = "data/meta.json", FILE = "data/db.enc";
const API = `https://api.github.com/repos/${REPO}/contents/`;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, "")), c => c.charCodeAt(0));
const utf8b64 = str => b64(enc.encode(str)), unutf8b64 = s => dec.decode(unb64(s));

/* ---------- crypto ---------- */
export async function deriveKey(password, saltB64, iter) {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(saltB64), iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj))));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64(out);
}
export async function open(key, text) {
  const u = unb64(text), pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, key, u.subarray(12));
  return JSON.parse(dec.decode(pt));
}

/* ---------- remembered key (non-extractable CryptoKey in IndexedDB) ---------- */
const idb = () => new Promise((ok, bad) => { const r = indexedDB.open("fitrpg", 1); r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
export async function rememberKey(key) { const d = await idb(); await new Promise(ok => { const t = d.transaction("k", "readwrite"); t.objectStore("k").put(key, "key"); t.oncomplete = ok; t.onerror = ok; }); }
export async function recallKey() { try { const d = await idb(); return await new Promise(ok => { const r = d.transaction("k").objectStore("k").get("key"); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch { return null; } }
export async function forgetKey() { try { const d = await idb(); await new Promise(ok => { const t = d.transaction("k", "readwrite"); t.objectStore("k").delete("key"); t.oncomplete = ok; t.onerror = ok; }); } catch { } }

/* ---------- GitHub ---------- */
export const token = { get: () => localStorage.getItem("fr-token") || "", set: v => localStorage.setItem("fr-token", v.trim()), clear: () => localStorage.removeItem("fr-token") };
async function gh(path, opts = {}) {
  const h = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, t = token.get();
  if (t) h.Authorization = "Bearer " + t;
  const r = await fetch(API + path + (opts.method ? "" : `?ref=${BRANCH}&t=${Date.now()}`), { cache: "no-store", ...opts, headers: { ...h, ...(opts.headers || {}) } });
  if (r.status === 404) return null;
  if (!r.ok) { const e = new Error("GitHub " + r.status); e.status = r.status; throw e; }
  return r.json();
}
export async function getFile(path) { const j = await gh(path); return j ? { sha: j.sha, text: unutf8b64(j.content) } : null; }
export async function putFile(path, text, sha, message) {
  return gh(path, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, content: utf8b64(text), branch: BRANCH, ...(sha ? { sha } : {}) }) });
}
export async function checkToken() {
  if (!token.get()) return "missing";
  try { const r = await fetch(`https://api.github.com/repos/${REPO}`, { headers: { Authorization: "Bearer " + token.get(), Accept: "application/vnd.github+json" } });
    if (!r.ok) return "bad"; const j = await r.json(); return j.permissions && j.permissions.push ? "ok" : "readonly"; } catch { return "offline"; }
}

/* ---------- account: meta file holds the salt and a check value ---------- */
export async function loadMeta() { const f = await getFile(META); return f ? { ...JSON.parse(f.text), sha: f.sha } : null; }
export async function createAccount(password) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16))), iter = 310000, key = await deriveKey(password, salt, iter);
  const meta = { v: 1, salt, iter, check: await seal(key, "fitrpg") };
  await putFile(META, JSON.stringify(meta, null, 1), null, "Set up encrypted storage");
  return { key, meta };
}
export async function unlock(meta, password) {
  const key = await deriveKey(password, meta.salt, meta.iter);
  try { if ((await open(key, meta.check)) !== "fitrpg") throw 0; } catch { const e = new Error("Wrong password"); e.code = "bad_password"; throw e; }
  return key;
}
// The GitHub token, sealed with the same key, so any browser only needs the password
export async function saveTokenToMeta(meta, key) {
  const t = token.get(); if (!t) return meta;
  const f = await getFile(META), cur = f ? JSON.parse(f.text) : meta;
  if (cur.tok) { try { if ((await open(key, cur.tok)) === t) return { ...cur, sha: f && f.sha }; } catch { } }
  const next = { v: cur.v, salt: cur.salt, iter: cur.iter, check: cur.check, tok: await seal(key, t) };
  const r = await putFile(META, JSON.stringify(next, null, 1), f ? f.sha : null, "Store encrypted access token");
  return { ...next, sha: r.content.sha };
}
export async function tokenFromMeta(meta, key) { if (!meta || !meta.tok || token.get()) return; try { token.set(await open(key, meta.tok)); } catch { } }
export async function keyMatches(meta, key) { try { return (await open(key, meta.check)) === "fitrpg"; } catch { return false; } }

/* ---------- the document store ---------- */
const S = { key: null, docs: {}, sha: null, listeners: new Set(), status: "idle", dirty: false, timer: null, onStatus: () => { } };
const CK = "fr-cache";
const setStatus = s => { S.status = s; S.onStatus(s); };
export const status = () => S.status;
export const onStatus = f => { S.onStatus = f; f(S.status); };
const notify = () => S.listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
function merge(remote) { let changed = false; for (const [p, v] of Object.entries(remote || {})) { const l = S.docs[p]; if (!l || (v.u || 0) > (l.u || 0)) { S.docs[p] = v; changed = true; } } return changed; }
async function saveCache() { try { localStorage.setItem(CK, JSON.stringify({ sha: S.sha, dirty: S.dirty, blob: await seal(S.key, S.docs) })); } catch { } }

export async function start(key) {
  S.key = key;
  try { const c = JSON.parse(localStorage.getItem(CK) || "null"); if (c) { S.docs = await open(key, c.blob); S.sha = c.sha; S.dirty = !!c.dirty; } } catch { S.docs = {}; }
  notify();
  await pull();
  if (S.dirty) schedule(10);
  addEventListener("online", () => { pull(); if (S.dirty) schedule(10); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pull(); });
  setInterval(() => { if (document.visibilityState === "visible") pull(); }, 60000);
}
export async function pull() {
  if (!navigator.onLine) { setStatus(S.dirty ? "offline-pending" : "offline"); return; }
  try {
    setStatus("syncing");
    const f = await getFile(FILE);
    if (f && f.sha !== S.sha) { const remote = await open(S.key, f.text); const ch = merge(remote); S.sha = f.sha; if (ch) notify(); await saveCache(); }
    setStatus(S.dirty ? "pending" : "synced");
  } catch (e) { setStatus(e.status === 401 || e.status === 403 ? "auth" : "error"); }
}
function schedule(ms = 1500) { clearTimeout(S.timer); S.timer = setTimeout(push, ms); }
async function push(attempt = 0) {
  if (!S.dirty) return;
  if (!navigator.onLine) { setStatus("offline-pending"); return; }
  if (!token.get()) { setStatus("auth"); return; }
  setStatus("syncing");
  try {
    const f = await getFile(FILE);
    if (f && f.sha !== S.sha) { merge(await open(S.key, f.text)); S.sha = f.sha; notify(); }
    const r = await putFile(FILE, await seal(S.key, S.docs), f ? f.sha : null, "Update training log");
    S.sha = r.content.sha; S.dirty = false; await saveCache(); setStatus("synced");
  } catch (e) {
    if ((e.status === 409 || e.status === 422) && attempt < 3) return push(attempt + 1);
    setStatus(e.status === 401 || e.status === 403 ? "auth" : "error"); schedule(30000);
  }
}
export async function syncNow() { if (S.dirty) await push(); else await pull(); }
function write(path, data) { S.docs[path] = { d: JSON.parse(JSON.stringify(data)), u: Date.now() }; S.dirty = true; notify(); saveCache(); setStatus("pending"); schedule(); }
export function importDocs(map) { // {path: data} — keeps whichever is newer only if the path already exists
  const now = Date.now(); let n = 0;
  for (const [p, d] of Object.entries(map)) { if (!S.docs[p]) { S.docs[p] = { d, u: now }; n++; } }
  S.dirty = true; notify(); saveCache(); schedule(10); return n;
}
export const count = prefix => Object.keys(S.docs).filter(p => p.startsWith(prefix + "/")).length;

const snapDoc = (path) => { const v = S.docs[path]; return { id: path.split("/").pop(), exists: !!v, data: () => (v ? JSON.parse(JSON.stringify(v.d)) : undefined) }; };
export const db = {
  collection(name) {
    return {
      onSnapshot(cb) {
        const f = () => cb({ docs: Object.keys(S.docs).filter(p => p.startsWith(name + "/") && !p.slice(name.length + 1).includes("/")).sort().map(snapDoc) });
        S.listeners.add(f); f(); return () => S.listeners.delete(f);
      },
    };
  },
  doc(path) {
    return {
      onSnapshot(cb) { let last; const f = () => { const v = S.docs[path], sig = v ? v.u : 0; if (sig !== last) { last = sig; cb(snapDoc(path)); } }; S.listeners.add(f); f(); return () => S.listeners.delete(f); },
      async get() { return snapDoc(path); },
      async set(data) { write(path, data); },
    };
  },
};
