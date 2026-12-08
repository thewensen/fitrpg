/* Take a tour: walks through every tab and spotlights the key parts inside each one */
const STEPS = [
  { t: "Welcome to Iron Ledger", b: "Iron Ledger tells you exactly what to lift next: ▲ go up, = same weight and beat your reps, ▼ reset lighter. Here is where everything lives." },
  // Today
  { go: "0", sel: '[data-dock="0"]', t: "Today", b: "Your training day starts here." },
  { go: "0", sel: ".xpstrip", t: "Level and XP", b: "Every set, session and record earns XP. Fill the bar to level up." },
  { go: "0", sel: '[data-tr="finish"]', card: true, t: "Today's workout", b: "The session due today. Tap its name to switch workouts, and tap Finish when you're done so your targets update." },
  { go: "0", sel: '[data-tr="log"]', card: true, t: "Log your sets", b: "The big number is what to lift today, with the coach call beside it: ▲ go up, = beat your reps, ▼ reset lighter. Log each set and you get an instant verdict; tap Finish for your Next time summary." },
  // Quest
  { go: "1", sel: '[data-dock="1"]', t: "Quest", b: "The game side of your training." },
  { go: "1", sel: ".classcard", t: "Your class", b: "Your class comes from your strongest lifts. Your rank goes up as your weakest benchmark improves." },
  { go: "1", sel: ".tgrid", card: true, t: "Trophies", b: "Bronze, silver and gold for streaks, volume and records. Tap one to see what's next." },
  // Progress
  { go: "2", sel: '[data-dock="2"]', t: "Progress", b: "Everything you've done, over time." },
  { go: "2", sel: ".bodymap", card: true, t: "Muscle map", b: "How hard each muscle has worked lately. Stronger colour means more sets." },
  { go: "2", sel: ".chart", card: true, t: "Trends", b: "Your lifts and weekly volume over time." },
  // Program
  { go: "program", sel: '[data-dock="program"]', t: "Program", b: "Your workout templates and weekly routine." },
  { go: "program", sel: '[data-p="pickopen"], .plans', card: true, t: "Templates", b: "Edit any workout, add exercises, or start again from a common plan. Loads go up automatically when you hit the top of the rep range." },
  { go: "program", sel: '[data-p="rup"], [data-p="radd"]', card: true, t: "Weekly routine", b: "The order your workouts rotate in, and which day each one falls on." },
  // Settings
  { go: "settings", sel: '[data-dock="settings"]', t: "Settings", b: "Sync, your account and how the app looks." },
  { go: "settings", sel: "#tpick", card: true, t: "Your colours", b: "Pick a theme that fits how you train, or fine-tune the three colours yourself." },
  { go: "settings", sel: '[data-a="tour"]', card: true, t: "Need a refresher?", b: "Replay this tour or redo your setup questions here any time." },
  { go: "0", t: "You're set", b: "Head to Today and log your first set." },
];
let i = 0, root, uid, cur;
const key = u => "il-tour-" + u;
export const seen = u => { try { return !!localStorage.getItem(key(u)); } catch { return true; } };
const wait = ms => new Promise(r => setTimeout(r, ms));
function find(s) {
  if (!s.sel) return null;
  for (const q of s.sel.split(",")) { const el = document.querySelector(q.trim()); if (el && el.getClientRects().length) return s.card ? (el.closest(".card") || el) : el; }
  return null;
}
async function goTo(s) {
  if (!s.go || cur === s.go) return;
  const b = document.querySelector(`[data-dock="${s.go}"]`); if (b) { b.click(); cur = s.go; await wait(350); }
}
function end() { try { localStorage.setItem(key(uid), "1"); } catch { } root?.remove(); root = null; removeEventListener("resize", draw); }
export function start(u) {
  uid = u; i = 0; cur = null; root?.remove();
  root = document.createElement("div"); root.className = "tour";
  root.innerHTML = `<div class="tour-hole"></div><div class="tour-pop" role="dialog" aria-live="polite"></div>`;
  document.body.append(root);
  root.addEventListener("click", async e => {
    e.stopPropagation();
    const a = e.target.closest("[data-t]")?.dataset.t; if (!a) return;
    if (a === "skip" || (a === "next" && i === STEPS.length - 1)) { await goTo(STEPS[STEPS.length - 1]); return end(); }
    const dir = a === "back" ? -1 : 1; let j = i + dir;
    // skip steps whose part isn't on screen (e.g. no workout set up yet)
    while (j > 0 && j < STEPS.length - 1) { await goTo(STEPS[j]); if (!STEPS[j].sel || find(STEPS[j])) break; j += dir; }
    i = Math.max(0, Math.min(STEPS.length - 1, j)); await goTo(STEPS[i]); show();
  });
  addEventListener("resize", draw);
  show();
}
async function show() {
  const el = find(STEPS[i]);
  if (el) { el.scrollIntoView({ block: "center", behavior: "instant" }); await wait(60); }
  draw();
}
function draw() {
  if (!root) return;
  const s = STEPS[i], hole = root.querySelector(".tour-hole"), pop = root.querySelector(".tour-pop");
  const el = find(s);
  if (el) {
    const r = el.getBoundingClientRect(), p = 6, top = Math.max(8, r.top - p), bot = Math.min(innerHeight - 8, r.bottom + p);
    Object.assign(hole.style, { display: "block", left: r.left - p + "px", top: top + "px", width: r.width + p * 2 + "px", height: Math.max(0, bot - top) + "px" });
    const roomAbove = top, roomBelow = innerHeight - bot;
    if (roomAbove > roomBelow) { pop.style.top = ""; pop.style.bottom = Math.max(12, innerHeight - top + 14) + "px"; }
    else { pop.style.bottom = ""; pop.style.top = Math.min(innerHeight - 240, bot + 14) + "px"; }
  } else { hole.style.display = "none"; pop.style.bottom = ""; pop.style.top = "30%"; }
  root.classList.toggle("dim", !el);
  const light = /light$/.test(document.documentElement.dataset.skin || "");
  const C = light ? { bg: "#ffffff", h: "#0b0c0e", p: "#2b2e33", n: "#5d636b" } : { bg: "#1c1f24", h: "#ffffff", p: "#ececef", n: "#b4b9c0" };
  pop.style.cssText += `;background:${C.bg};color:${C.h};opacity:1;filter:none`;
  const last = i === STEPS.length - 1;
  pop.innerHTML = `<div class="tour-n" style="color:${C.n};opacity:1">${i + 1} / ${STEPS.length}</div><h3 style="color:${C.h};opacity:1">${s.t}</h3><p style="color:${C.p};opacity:1;-webkit-text-fill-color:${C.p}">${s.b}</p>
    <div class="tour-acts">${last ? "" : `<button class="btn" data-t="skip">Skip</button>`}<span style="flex:1"></span>
    ${i ? `<button class="btn" data-t="back">Back</button>` : ""}<button class="btn pri" data-t="next">${last ? "Done" : "Next"}</button></div>`;
}
