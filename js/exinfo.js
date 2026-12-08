// Exercise info sheet and custom exercises.
import { EXLIB } from "./exlib.js";
import { db } from "./store.js";
import { esc, toast } from "./core.js";

export const MUSCLES = ["Cardio", "Chest", "Back", "Shoulders", "Biceps", "Triceps", "Quads", "Hamstrings", "Glutes", "Calves", "Abs", "Lower back", "Forearms", "Adductors", "Other"];
export const EQUIP = ["Cardio", "Barbell", "Dumbbell", "Cable", "Machine", "Bodyweight", "Kettlebell", "Band", "Other"];
let custom = [];

// Coaching cues by movement pattern (first match wins)
const CUES = [
  [/interval|burpee|bike|rowing machine|rower|running|^run|treadmill|walk(ing)?$|incline .*walk|cycling|elliptical|stair climber|swim|jump rope|hiking/i, ["Warm up for 5 minutes at an easy pace", "Easy sessions: a pace you could hold a conversation at", "Intervals: hard on the work bursts, easy on the recovery", "Finish with a few minutes easy to cool down"]],
  [/breath|pelvic floor/i, ["Sit or stand tall, one hand on your ribs", "Breathe in through your nose so your ribs widen", "Breathe out and gently lift the pelvic floor, as if stopping the flow of urine", "Relax fully before the next breath"]],
  [/pallof/i, ["Stand side-on to the anchor, feet hip-width", "Hold the handle at your chest, brace your trunk", "Press straight out without letting your body twist", "Hold for a breath, then bring it back slowly"]],
  [/bird dog/i, ["Hands under shoulders, knees under hips", "Reach one arm and the opposite leg long", "Keep your hips level, no twisting", "Return slowly and switch sides"]],
  [/plank|side bridge/i, ["Elbows under shoulders", "Squeeze glutes and brace like you're about to be poked", "Keep a straight line from head to heels (or knees)", "Breathe steadily; stop when your hips sag"]],
  [/deadlift|rdl|good morning|pull-through|swing|hinge/i, ["Feet hip-width, soft knees", "Push your hips back, keeping the weight close to your legs", "Keep a long, neutral spine; chest proud", "Stand tall by squeezing your glutes, without leaning back"]],
  [/hip thrust|glute bridge|bridge/i, ["Shoulders (or back) supported, feet flat", "Tuck your chin and ribs down", "Drive through your heels until hips are level with knees and shoulders", "Pause and squeeze your glutes at the top"]],
  [/squat|sit-to-stand|leg press|hack/i, ["Feet about shoulder-width, toes slightly out", "Brace your trunk, then sit down between your hips", "Knees track over your toes; keep your whole foot down", "Drive up through mid-foot, keeping your chest up"]],
  [/lunge|split squat|step-up/i, ["Take a long enough stance that your front heel stays down", "Lower straight down until the back knee is just above the floor", "Keep your front knee over your toes", "Push through the front foot to stand"]],
  [/bench|chest press|push-up|floor press|dip/i, ["Shoulder blades back and down", "Lower with control to mid-chest, elbows about 45° from your body", "Keep wrists stacked over elbows", "Press back up without flaring your elbows"]],
  [/overhead|shoulder press|military|pike|arnold/i, ["Brace your trunk and squeeze your glutes", "Start at shoulder height, forearms vertical", "Press up and slightly back so the weight finishes over your head", "Lower with control"]],
  [/pull-up|chin-up|pulldown|pullover/i, ["Grip just outside shoulder-width", "Start by pulling your shoulder blades down", "Drive your elbows down to your sides", "Control the way back to a full stretch"]],
  [/row/i, ["Brace with a neutral spine", "Pull your elbow back towards your hip", "Squeeze your shoulder blade at the end", "Lower with control to a full stretch"]],
  [/face pull|pull-apart|rear delt|reverse fly|y-raise/i, ["Arms long, light weight", "Pull back and apart, leading with your hands", "Squeeze between your shoulder blades", "Keep your ribs down; don't arch"]],
  [/lateral raise|front raise|raise$/i, ["Slight bend in the elbows", "Raise out to shoulder height, leading with your elbows", "Don't shrug", "Lower slowly"]],
  [/curl/i, ["Elbows pinned by your sides", "Curl without swinging your body", "Squeeze at the top", "Lower all the way, slowly"]],
  [/tricep|pushdown|extension|skull/i, ["Keep your upper arm still", "Move only at the elbow", "Lock out fully and squeeze", "Control the way back"]],
  [/calf/i, ["Stand on the balls of your feet", "Rise as high as you can and pause", "Lower to a full stretch below the step if you can"]],
  [/leg curl|nordic|slider/i, ["Keep your hips still", "Curl your heels towards your glutes", "Lower slowly to full stretch"]],
  [/leg extension|sissy|wall sit/i, ["Sit tall with your back supported", "Straighten your knees and squeeze your quads", "Lower with control"]],
  [/clamshell|abduction|leg lift|kickback|hip extension|monster/i, ["Keep your pelvis still and your trunk braced", "Move only from the hip", "Pause at the end and squeeze the glute", "Return slowly"]],
  [/carry|farmer|suitcase/i, ["Stand tall with weights at your sides (or one side)", "Shoulders down, trunk braced so you don't lean", "Walk with short, steady steps"]],
  [/cat-cow|thread the needle|circles|stretch|hold/i, ["Move slowly and breathe with each rep", "Go only as far as feels comfortable", "Never bounce into a stretch"]],
  [/crunch|leg raise|ab wheel|rollout|dead bug|heel slide|sit-up/i, ["Keep your lower back controlled; ribs down", "Move slowly, exhaling as you work", "Stop the set when you lose position"]],
];
const cuesFor = n => (CUES.find(([re]) => re.test(n)) || [, ["Move with control through the full range", "Keep your trunk braced", "Stop 1–3 reps before your form breaks"]])[1];
const GUESS = [[/bench|chest|push-up|fly|crossover|dip/i, "Chest"], [/row|pull-up|chin|pulldown|lat /i, "Back"], [/overhead|shoulder|lateral|raise|face pull|rear delt|pull-apart/i, "Shoulders"], [/curl(?!.*leg)/i, "Biceps"], [/tricep|pushdown|skull|extension(?!.*leg)/i, "Triceps"], [/squat|leg press|lunge|step-up|leg extension|sit-to-stand/i, "Quads"], [/deadlift|rdl|good morning|leg curl|nordic|swing/i, "Hamstrings"], [/hip thrust|glute|bridge|clamshell|abduction|kickback/i, "Glutes"], [/calf/i, "Calves"], [/plank|crunch|pallof|bird dog|dead bug|leg raise|ab /i, "Abs"], [/carry|farmer/i, "Forearms"]];
const guess = n => (GUESS.find(([re]) => re.test(n)) || [, "Full body"])[1];
const lib = n => EXLIB.find(x => x[0].toLowerCase() === String(n).toLowerCase());

export async function loadCustom() {
  try { const d = await db.doc("settings/exercises").get(); custom = d.exists ? (d.data().list || []) : []; } catch { custom = []; }
  for (const c of custom) if (!lib(c[0])) EXLIB.push([c[0], c[1], c[2], c[2] === "Cardio" || c[1] === "Cardio" ? "C" : "U"]);
}

function modal(html, onClick) {
  const m = document.createElement("div"); m.className = "sheet on exinfo"; m.innerHTML = `<div class="pane">${html}</div>`;
  const close = () => m.remove();
  m.addEventListener("click", e => { e.stopPropagation(); if (e.target === m || e.target.closest("[data-xi=close]")) return close(); onClick && onClick(e, close); });
  document.body.append(m); return m;
}

export function open(name) {
  const l = lib(name), muscle = l && l[1] !== "Other" ? l[1] : guess(name), eq = l ? l[2] : "", mine = custom.some(c => c[0].toLowerCase() === String(name).toLowerCase());
  const q = encodeURIComponent(name + " exercise form");
  modal(`<div class="xih"><div><div class="lbl">${esc(muscle)}${eq ? " · " + esc(eq) : ""}${mine ? " · your exercise" : ""}</div><h3>${esc(name)}</h3></div><button class="ib" data-xi="close" aria-label="Close">✕</button></div>
    <div class="lbl" style="margin:14px 0 6px">How to do it</div><ol class="xic">${cuesFor(name).map(c => `<li>${esc(c)}</li>`).join("")}</ol>
    <div class="acts"><a class="btn" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">Watch a demo</a><button class="btn" data-xi="close">Close</button></div>
    <p class="note small">General guidance, not personal coaching. Stop if anything hurts.</p>`);
}

// Ask for muscle and equipment for a name that isn't in the library, then save it
export function create(name, done) {
  modal(`<div class="xih"><div><div class="lbl">New exercise</div><h3>${esc(name)}</h3></div><button class="ib" data-xi="close" aria-label="Close">✕</button></div>
    <p class="note">This isn't in the library yet. Tell us what it works so your stats and muscle map count it.</p>
    <label class="lbl">Main muscle</label><select id="xim">${MUSCLES.map(m => `<option>${m}</option>`).join("")}</select>
    <label class="lbl" style="margin-top:10px;display:block">Equipment</label><select id="xie">${EQUIP.map(m => `<option>${m}</option>`).join("")}</select>
    <div class="acts"><button class="btn pri" data-xi="save">Add exercise</button><button class="btn" data-xi="close">Cancel</button></div>`,
  async (e, close) => {
    if (!e.target.closest("[data-xi=save]")) return;
    const m = document.getElementById("xim").value, q = document.getElementById("xie").value;
    custom = custom.filter(c => c[0].toLowerCase() !== name.toLowerCase()).concat([[name, m, q]]);
    if (!lib(name)) EXLIB.push([name, m, q, q === "Cardio" || m === "Cardio" ? "C" : "U"]);
    try { await db.doc("settings/exercises").set({ list: custom, updated: new Date().toISOString() }); } catch { toast("Couldn't save the exercise"); }
    close(); done && done([name, m, q]);
  });
}

// ⓘ buttons anywhere: <span data-exinfo="Name">. Capture phase so it doesn't also toggle the card it sits in.
document.addEventListener("click", e => { const t = e.target.closest("[data-exinfo]"); if (!t) return; e.preventDefault(); e.stopPropagation(); open(t.dataset.exinfo); }, true);
export const infoBtn = n => `<span class="xib" role="button" tabindex="0" data-exinfo="${esc(n)}" aria-label="How to do ${esc(n)}">i</span>`;
