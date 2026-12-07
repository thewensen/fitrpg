/* Take a tour: spotlight walkthrough of the dock tabs */
const STEPS = [
  { t: "Welcome to Iron Ledger", b: "A quick tour of where everything lives. It takes about 30 seconds." },
  { sel: '[data-dock="0"]', t: "Today", b: "Your session for today. Log each set's load, reps and RIR, then tap Finish." },
  { sel: '[data-dock="1"]', t: "Quest", b: "Your weekly targets and streaks, the game side of your training." },
  { sel: '[data-dock="2"]', t: "Progress", b: "Charts of your lifts and runs over time, so you can see what you lifted last time." },
  { sel: '[data-dock="program"]', t: "Program", b: "Pick a common plan or build your own templates and weekly routine. After each session, loads go up automatically when you hit the top of the rep range." },
  { sel: '[data-dock="settings"]', t: "Settings", b: "Sync, import history, themes and accent colour. You can replay this tour from here any time." },
  { t: "You're set", b: "Pick a starting plan in Program (Full Body, Upper/Lower, Push/Pull/Legs and more), then log your first session in Today." },
];
let i = 0, root;
const key = uid => "il-tour-" + uid;
export const seen = uid => { try { return !!localStorage.getItem(key(uid)); } catch { return true; } };
export function start(uid) {
  i = 0; root?.remove();
  root = document.createElement("div"); root.className = "tour";
  root.innerHTML = `<div class="tour-hole"></div><div class="tour-pop" role="dialog" aria-live="polite"></div>`;
  document.body.append(root);
  root.addEventListener("click", e => {
    const a = e.target.closest("[data-t]")?.dataset.t; if (!a) return;
    if (a === "next" && i < STEPS.length - 1) { i++; draw(); }
    else if (a === "back" && i > 0) { i--; draw(); }
    else if (a === "skip" || a === "next") { try { localStorage.setItem(key(uid), "1"); } catch { } root.remove(); root = null; }
  });
  addEventListener("resize", draw);
  draw();
}
function draw() {
  if (!root) return;
  const s = STEPS[i], hole = root.querySelector(".tour-hole"), pop = root.querySelector(".tour-pop");
  const el = s.sel && document.querySelector(s.sel);
  if (el) {
    const r = el.getBoundingClientRect(), p = 6;
    Object.assign(hole.style, { display: "block", left: r.left - p + "px", top: r.top - p + "px", width: r.width + p * 2 + "px", height: r.height + p * 2 + "px" });
    pop.style.top = ""; pop.style.bottom = (innerHeight - r.top + 18) + "px";
  } else {
    hole.style.display = "none"; pop.style.bottom = ""; pop.style.top = "30%";
  }
  root.classList.toggle("dim", !el);
  const light = /light$/.test(document.documentElement.dataset.skin || "");
  const C = light ? { bg: "#ffffff", h: "#0b0c0e", p: "#2b2e33", n: "#5d636b" } : { bg: "#1c1f24", h: "#ffffff", p: "#ececef", n: "#b4b9c0" };
  pop.style.cssText += `;background:${C.bg};color:${C.h};opacity:1;filter:none`;
  const last = i === STEPS.length - 1;
  pop.innerHTML = `<div class="tour-n" style="color:${C.n};opacity:1">${i + 1} / ${STEPS.length}</div><h3 style="color:${C.h};opacity:1">${s.t}</h3><p style="color:${C.p};opacity:1;-webkit-text-fill-color:${C.p}">${s.b}</p>
    <div class="tour-acts">${last ? "" : `<button class="btn" data-t="skip">Skip</button>`}<span style="flex:1"></span>
    ${i ? `<button class="btn" data-t="back">Back</button>` : ""}<button class="btn pri" data-t="next">${last ? "Done" : "Next"}</button></div>`;
}
