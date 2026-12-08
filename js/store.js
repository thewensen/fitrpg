// Storage on Supabase: one row per document in public.docs (user_id, path, data, u).
// Row-level security means each signed-in user only ever reads and writes their own rows.
// Keeps a local cache per user so the app opens instantly and works offline; changes sync when online.
// Exposes the same small Firestore-like API (collection().onSnapshot, doc().onSnapshot/get/set) used by train.js and program.js.
const { createClient } = window.supabase; // vendored UMD build: js/vendor/supabase.js (v2.49.1)

export const SUPABASE_URL = "https://ovdxieptkljrixettwtl.supabase.co";
const KEY = "sb_publishable_T0jauEV64eaNkIHNIjCTOg_i4-pT72q"; // publishable: safe in a browser, RLS protects the data
export const sb = createClient(SUPABASE_URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
const APP_URL = location.origin + location.pathname;

/* ---------- auth ---------- */
export const auth = {
  async session() { const { data } = await sb.auth.getSession(); return data.session; },
  async signIn(email, password) { const { data, error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error; return data.session; },
  async signUp(email, password) { const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: APP_URL } }); if (error) throw error; return data; },
  async reset(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: APP_URL }); if (error) throw error; },
  async setPassword(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw error; },
  async signOut() { await sb.auth.signOut(); },
  onChange(f) { sb.auth.onAuthStateChange((ev, s) => f(ev, s)); },
};

/* ---------- document store ---------- */
const S = { uid: null, docs: {}, dirty: new Set(), listeners: new Set(), status: "idle", timer: null, onStatus: () => { }, started: false };
const ck = () => "il-cache-" + S.uid;
const setStatus = s => { S.status = s; S.onStatus(s); };
export const status = () => S.status;
export const onStatus = f => { S.onStatus = f; f(S.status); };
const notify = () => S.listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } });
const saveCache = () => { try { localStorage.setItem(ck(), JSON.stringify({ docs: S.docs, dirty: [...S.dirty] })); } catch { } };

export async function start(uid) {
  S.uid = uid;
  try { const c = JSON.parse(localStorage.getItem(ck()) || "null"); if (c) { S.docs = c.docs || {}; S.dirty = new Set(c.dirty || []); } } catch { }
  notify();
  await pull();
  if (S.dirty.size) schedule(10);
  if (!S.started) {
    S.started = true;
    addEventListener("online", () => { pull(); if (S.dirty.size) schedule(10); });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pull(); });
    setInterval(() => { if (document.visibilityState === "visible") pull(); }, 60000);
  }
}
export async function pull() {
  if (!navigator.onLine) { setStatus(S.dirty.size ? "offline-pending" : "offline"); return; }
  try {
    setStatus("syncing");
    let from = 0, changed = false;
    for (;;) {
      const { data, error } = await sb.from("docs").select("path,data,u").range(from, from + 999);
      if (error) throw error;
      for (const r of data) { const l = S.docs[r.path]; if (!l || (+r.u || 0) > (l.u || 0)) { S.docs[r.path] = { d: r.data, u: +r.u }; changed = true; } }
      if (data.length < 1000) break; from += 1000;
    }
    if (changed) { notify(); saveCache(); }
    setStatus(S.dirty.size ? "pending" : "synced");
  } catch (e) { setStatus(/JWT|auth/i.test(e.message || "") ? "auth" : "error"); }
}
function schedule(ms = 1200) { clearTimeout(S.timer); S.timer = setTimeout(push, ms); }
async function push() {
  if (!S.dirty.size) return;
  if (!navigator.onLine) { setStatus("offline-pending"); return; }
  setStatus("syncing");
  const paths = [...S.dirty], rows = paths.filter(p => S.docs[p]).map(p => ({ user_id: S.uid, path: p, data: S.docs[p].d, u: S.docs[p].u }));
  try {
    for (let i = 0; i < rows.length; i += 500) { const { error } = await sb.from("docs").upsert(rows.slice(i, i + 500), { onConflict: "user_id,path" }); if (error) throw error; }
    paths.forEach(p => S.dirty.delete(p)); saveCache(); setStatus(S.dirty.size ? "pending" : "synced");
  } catch (e) { setStatus("error"); schedule(30000); }
}
export async function syncNow() { if (S.dirty.size) await push(); await pull(); }
function write(path, data) { S.docs[path] = { d: JSON.parse(JSON.stringify(data)), u: Date.now() }; S.dirty.add(path); notify(); saveCache(); setStatus("pending"); schedule(); }
export function importDocs(map) { // adds entries that don't exist yet
  const now = Date.now(); let n = 0;
  for (const [p, d] of Object.entries(map)) { if (!S.docs[p] && d) { S.docs[p] = { d, u: now }; S.dirty.add(p); n++; } }
  notify(); saveCache(); schedule(10); return n;
}
export const count = prefix => Object.keys(S.docs).filter(p => p.startsWith(prefix + "/")).length;
export function clearLocal() { try { localStorage.removeItem(ck()); } catch { } S.docs = {}; S.dirty.clear(); }

const snapDoc = path => { const v = S.docs[path]; return { id: path.split("/").pop(), exists: !!v, data: () => (v ? JSON.parse(JSON.stringify(v.d)) : undefined) }; };
export const db = {
  collection(name) {
    return { onSnapshot(cb) { const f = () => cb({ docs: Object.keys(S.docs).filter(p => p.startsWith(name + "/") && !p.slice(name.length + 1).includes("/")).sort().map(snapDoc) }); S.listeners.add(f); f(); return () => S.listeners.delete(f); } };
  },
  doc(path) {
    return {
      onSnapshot(cb) { let last; const f = () => { const v = S.docs[path], sig = v ? v.u : 0; if (sig !== last) { last = sig; cb(snapDoc(path)); } }; S.listeners.add(f); f(); return () => S.listeners.delete(f); },
      async get() { return snapDoc(path); },
      async set(data) { write(path, data); },
    };
  },
};

/* ---------- your data: export and delete ---------- */
export async function exportAll() {
  await syncNow().catch(() => { });
  const out = {}; for (const [k, v] of Object.entries(S.docs)) out[k] = v.d;
  return { app: "Iron Ledger", exported: new Date().toISOString(), docs: out };
}
// Deletes every row and the login itself (server function public.delete_me runs as the signed-in user only)
export async function deleteAccount() {
  const { error } = await sb.rpc("delete_me"); if (error) throw error;
  clearLocal(); try { await sb.auth.signOut(); } catch { }
}
