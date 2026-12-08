// Interval plans: week-by-week progressions of [rounds, work seconds, rest seconds].
// Stored on a program row as r.iv = { preset, mode, plan: [[n, work, rest], ...], wk } (wk is 1-based).
export const PRESETS = {
  c25k: { name: "Couch to 5k", mode: "run", plan: [[8, 60, 90], [6, 90, 90], [6, 120, 90], [5, 180, 90], [4, 300, 120], [3, 480, 120], [2, 900, 120], [1, 1800, 0]] },
  tenk: { name: "5k to 10k", mode: "run", plan: [[4, 600, 120], [3, 900, 120], [2, 1200, 120], [2, 1500, 120], [1, 2700, 0], [1, 3000, 0], [1, 3300, 0], [1, 3600, 0]] },
  runwalk: { name: "Run/walk builder", mode: "run", plan: [[8, 60, 120], [6, 120, 120], [5, 180, 120], [4, 240, 120], [3, 360, 120], [3, 360, 120], [2, 600, 120], [1, 1200, 0]] },
  hiit: { name: "Bike or rower intervals", mode: "hiit", plan: [[6, 30, 90], [8, 30, 90], [8, 30, 60], [10, 30, 60], [6, 60, 90], [8, 60, 90], [8, 60, 60], [10, 60, 60]] },
};
export const WU = 300, CD = 300;
export const words = mode => mode === "hiit" ? ["Hard", "Easy"] : ["Run", "Walk"];
const mmss = s => { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return r ? `${m}:${String(r).padStart(2, "0")}` : `${m} min`; };
export const weekText = (iv, w = iv.wk) => { const p = iv.plan[w - 1]; if (!p) return ""; const [n, a, b] = p, [W, Rr] = words(iv.mode); return `${n} × ${mmss(a)} ${W.toLowerCase()}${b && n > 1 ? " / " + mmss(b) + " " + Rr.toLowerCase() : ""}`; };
export const totalMin = (iv, w = iv.wk) => { const p = iv.plan[w - 1]; if (!p) return 0; const [n, a, b] = p; return Math.round((WU + n * a + Math.max(0, n - 1) * b + CD) / 60); };
export const fresh = (key = "c25k") => { const p = PRESETS[key] || PRESETS.c25k; return { preset: key, mode: p.mode, plan: p.plan.map(x => [...x]), wk: 1 }; };
export function phases(iv, w = iv.wk) {
  const [n, a, b] = iv.plan[w - 1] || [1, 600, 0], [W, Rr] = words(iv.mode), P = [{ k: "walk", d: WU, l: iv.mode === "hiit" ? "Warm-up, easy" : "Warm-up walk" }];
  for (let i = 1; i <= n; i++) { P.push({ k: "run", d: a, l: `${W} ${i} of ${n}` }); if (b && i < n) P.push({ k: "walk", d: b, l: `${Rr} ${i} of ${n - 1}` }); }
  P.push({ k: "walk", d: CD, l: iv.mode === "hiit" ? "Cool-down, easy" : "Cool-down walk" }); return P;
}
