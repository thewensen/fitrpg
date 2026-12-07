// One theme, your colours: primary (backgrounds), secondary (data, charts, good news), accent (actions, records).
// The look is derived from those three; light or dark follows the primary colour.
export const PROFILES = [
  { id: "lava", name: "Lava", who: "Hybrid athlete", note: "Lifts and runs, lives by the numbers", p: "#0a0b0d", s: "#3dd6d0", a: "#ff5a1f" },
  { id: "iron", name: "Iron", who: "Powerlifter", note: "Heavy singles, chalk and steel", p: "#0e0e0f", s: "#b8bec7", a: "#e10600" },
  { id: "volt", name: "Volt", who: "CrossFit & HIIT", note: "High intensity, always on the clock", p: "#0b0e0c", s: "#00c2ff", a: "#c6f432" },
  { id: "royal", name: "Royal", who: "Bodybuilder", note: "Classic physique, gold standard", p: "#0b1020", s: "#8fa6ff", a: "#e0a526" },
  { id: "chalk", name: "Chalk", who: "Runner & endurance", note: "Bright, clean, built for daylight", p: "#f3f4f6", s: "#2f7bff", a: "#ff4f8b" },
  { id: "trail", name: "Trail", who: "Outdoor & functional", note: "Earth, timber and leather: brown and natural tones", p: "#1c1612", s: "#9bb07a", a: "#c8894a" },
  { id: "ember", name: "Ember", who: "Boxing & combat", note: "Fight-night heat, red corner energy", p: "#140b0b", s: "#ffb347", a: "#ff3b3b" },
  { id: "glacier", name: "Glacier", who: "Swimmer & cold plunge", note: "Cool, crisp and composed", p: "#0a1418", s: "#a7f3f0", a: "#38bdf8" },
  { id: "sage", name: "Sage", who: "Yoga & recovery", note: "Soft greens, light and grounded", p: "#eef1ea", s: "#7a8f6a", a: "#5b7f5e" },
  { id: "studio", name: "Studio", who: "Pilates & mobility", note: "Calm, warm and steady", p: "#f6f1ea", s: "#8c7ac8", a: "#d9653b" },
];
export const DEFAULT = PROFILES[0];

const hex = h => { h = h.replace("#", ""); if (h.length === 3) h = h.replace(/./g, c => c + c); const n = parseInt(h, 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const toHex = c => "#" + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
const lum = h => { const [r, g, b] = hex(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const rgba = (h, a) => `rgba(${hex(h).join(",")},${a})`;
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

// Make a colour readable on the background by pushing it towards black or white until it clears 3:1
function readable(c, bg, light) { let out = c; for (let i = 1; i <= 10 && contrast(out, bg) < 3; i++) out = mix(c, light ? "#000000" : "#ffffff", i * .08); return out; }

export function vars({ p, s, a }) {
  const light = lum(p) > .4, ink = light ? "#0d0f12" : "#f2f3f5";
  const acc = readable(a, p, light), sec = readable(s, p, light);
  return {
    skin: light ? "telemetry-light" : "telemetry",
    v: {
      "--bg": p, "--pane": light ? mix(p, "#ffffff", .75) : mix(p, "#ffffff", .045), "--pane-2": light ? mix(p, "#ffffff", .4) : mix(p, "#ffffff", .08),
      "--control": light ? mix(p, "#000000", .04) : mix(p, "#ffffff", .08), "--chrome": rgba(light ? mix(p, "#ffffff", .7) : mix(p, "#ffffff", .03), .95),
      "--field": light ? "#ffffff" : mix(p, "#ffffff", .025), "--sheet": light ? "#ffffff" : mix(p, "#ffffff", .06),
      "--edge": rgba(ink, light ? .12 : .09), "--sep": rgba(ink, light ? .08 : .07), "--grid": rgba(ink, light ? .035 : .018),
      "--text": ink, "--text-2": rgba(ink, light ? .62 : .6), "--text-3": rgba(ink, light ? .34 : .32),
      "--tint": acc, "--fill": acc, "--thumb": acc, "--on-tint": lum(acc) > .35 ? "#0a0b0d" : "#ffffff", "--on-fill": lum(acc) > .35 ? "#0a0b0d" : "#ffffff",
      "--data": sec, "--good": sec, "--info": sec,
    },
  };
}
export function current() { try { return JSON.parse(localStorage.getItem("il-colors")) || DEFAULT; } catch { return DEFAULT; } }
export function apply(c = current()) {
  const r = document.documentElement, { skin, v } = vars(c);
  r.dataset.skin = skin; r.classList.add("cx"); r.style.colorScheme = skin.endsWith("light") ? "light" : "dark";
  for (const [k, val] of Object.entries(v)) r.style.setProperty(k, val, "important");
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = c.p;
  try { localStorage.setItem("il-colors", JSON.stringify(c)); localStorage.setItem("il-vars", JSON.stringify({ skin, v })); } catch { }
}

// Picker UI shared by onboarding and Settings
const sw = c => `<span class="tsw"><i style="background:${c.p}"></i><i style="background:${c.s}"></i><i style="background:${c.a}"></i></span>`;
export function pickerHTML(compact) {
  const c = current();
  return `<div class="tprof">${PROFILES.map(x => `<button class="thc ${c.id === x.id ? "on" : ""}" data-tp="${x.id}">${sw(x)}<b>${x.name}</b><span>${x.who}</span>${compact ? "" : `<em>${x.note}</em>`}</button>`).join("")}</div>
  <div class="tcust"><div class="lbl" style="margin:14px 0 8px">Fine-tune your colours</div><div class="tcols">
    ${[["p", "Primary"], ["s", "Secondary"], ["a", "Accent"]].map(([k, l]) => `<label class="tcol"><i class="tsq" style="background:${c[k]}"></i><input type="color" data-tc="${k}" value="${c[k]}" aria-label="${l} colour"><span>${l}</span></label>`).join("")}</div></div>`;
}
// returns true when it handled the event; onChange redraws the picker
export function onClick(e, redraw) { const b = e.target.closest("[data-tp]"); if (!b) return false; const x = PROFILES.find(p => p.id === b.dataset.tp); apply({ ...x }); redraw && redraw(); return true; }
export function onInput(e) { const t = e.target.closest("[data-tc]"); if (!t) return false; const c = { ...current(), id: "custom" }; c[t.dataset.tc] = t.value; apply(c); const q = t.parentElement.querySelector(".tsq"); if (q) q.style.background = t.value; document.querySelectorAll(".thc.on").forEach(b => b.classList.remove("on")); return true; }
