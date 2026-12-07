// Ship film timeline: every key hangs off a spoken word of the one-take narration (provisional timings in
// voice/words.json until the take is recorded: node voice/provisional.mjs).
//   node film/timeline.mjs  ->  film/timeline.json   (then node build.mjs writes film/film.html)
// The figure (figure.mjs) tells its story in "plan seconds" (the build, the tank, the cube, the crush, the hollow
// hull, the lowering, the balance, loading, the hole, the sea). `warp` maps film time onto plan time beat by beat,
// so a real take that speaks faster or slower stretches the picture with it.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadNarration, hit } from "../kit/film-timeline.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const { script, beats, B, word, narration } = loadNarration(ROOT, { firstWordAt: 0.25 });
const w = (id, text, nth = 0, d = 0) => word(id, text, nth).start + d;
const duration = +(B.b9.speechEnd + 0.7).toFixed(2);

// film time -> plan time: each beat's speech maps onto its plan window; the tail runs into the loop
const warp = [];
for (const b of script.beats) {
  warp.push({ t: B[b.id].speechStart, v: b.plan[0], ease: "linear" });
  warp.push({ t: B[b.id].speechEnd, v: b.plan[1], ease: "linear" });
}
warp[0] = { t: 0, v: 0 };
warp.push({ t: duration, v: 50.6, ease: "linear" });
warp.sort((a, b) => a.t - b.t);

// the whole 1080x1920 frame: the figure frames each shot itself (a real camera per frame), so the kit's view box
// stays put and only carries the punch-ins and shakes
const view = [{ t: 0, box: [0, 0, 1080, 1920] }];

const titles = [
  { t: 0, text: "200,000 tons of *steel*" },
  { t: B.b1.at, text: "Steel *sinks*. So how?" },
  { t: B.b2.at, text: "Steel: *8×* heavier than water" },
  { t: B.b3.at, text: "Same steel, *one block*" },
  { t: B.b4.at, text: "The trick: *air*" },
  { t: B.b5.at, text: "The water pushes *back*" },
  { t: B.b6.at, text: "Push = *weight*" },
  { t: B.b7.at, text: "The *load line*" },
  { t: B.b8.at, text: "Sealed *rooms*" },
  { t: B.b9.at, text: "Push the *ocean* away" },
  { t: duration - 0.4, text: "200,000 tons of *steel*" },
];
const modes = [
  { t: 0, text: "BUILDING", kind: "warn" },
  { t: B.b1.at, text: "STEEL", kind: "idle" },
  { t: w("b2", "gone"), text: "SINKS", kind: "hot" },
  { t: B.b4.at, text: "HOLLOW", kind: "ok" },
  { t: B.b5.at, text: "DISPLACING", kind: "warn" },
  { t: w("b6", "floats"), text: "AFLOAT", kind: "ok" },
  { t: B.b7.at, text: "LOADING", kind: "warn" },
  { t: w("b7", "stops"), text: "LOAD LINE", kind: "hot" },
  { t: w("b8", "hole"), text: "FLOODING", kind: "hot" },
  { t: w("b8", "up"), text: "AFLOAT", kind: "ok" },
  { t: B.b9.at, text: "AT SEA", kind: "ok" },
  { t: duration - 0.4, text: "BUILDING", kind: "warn" },
];
const stamps = [
  { t: w("b2", "gone"), size: 0.9, text: "GONE.", kind: "danger", x: 34, y: 34 },
  { t: w("b3", "down"), size: 1.05, text: "SPLOOSH!", x: 36, y: 34 },
  { t: w("b6", "floats"), size: 1.1, text: "IT FLOATS!", x: 40, y: 34 },
  { t: w("b7", "stops"), size: 1.0, text: "STOP!", kind: "danger", x: 36, y: 34 },
  { t: w("b8", "up"), size: 0.85, text: "STILL AFLOAT", x: 42, y: 34, dur: 1.2 },
];
const tagList = [
  { name: "cube", label: "STEEL CUBE →" },
  { name: "block", label: "ONE STEEL BLOCK →" },
  { name: "air", label: "AIR →" },
  { name: "hull", label: "← HOLLOW HULL" },
  { name: "bottom", label: "DOUBLE BOTTOM →" },
  { name: "pumps", label: "BALLAST PUMPS →" },
  { name: "mark", label: "LOAD LINE →" },
  { name: "bulkhead", label: "BULKHEAD →" },
  { name: "flood", label: "FLOODED HOLD →" },
  { name: "engine", label: "MAIN ENGINE →" },
];
const tags = [
  { t: 0, names: "" },
  { t: w("b2", "cube"), names: "cube" },
  { t: B.b3.at, names: "" },
  { t: w("b3", "block"), names: "block" },
  { t: B.b4.at, names: "" },
  { t: w("b4", "air"), names: "air" },
  { t: w("b4", "hull"), names: "air hull" },
  { t: B.b5.at, names: "" },
  { t: w("b5", "back"), names: "bottom" },
  { t: B.b6.at, names: "" },
  { t: w("b7", "deeper"), names: "pumps" },
  { t: w("b7", "mark"), names: "mark" },
  { t: w("b7", "stops") + 0.6, names: "" },
  { t: w("b8", "walls"), names: "bulkhead" },
  { t: w("b8", "floods"), names: "flood" },
  { t: w("b8", "up"), names: "" },
  { t: w("b9", "heavy"), names: "engine" },
  { t: w("b9", "ocean"), names: "" },
];

// hits: punch-in, shake and flash on the big sounds
const hits = [hit(w("b2", "gone"), { punch: 0.07, shake: 0.025, flash: 0.8 }), hit(w("b3", "down"), { punch: 0.13, shake: 0.04, decay: 0.24, flash: 1.3 }), hit(w("b6", "floats"), { punch: 0.1, shake: 0.02, flash: 1.1 }), hit(w("b7", "stops"), { punch: 0.09, shake: 0.03, flash: 0.9 }), hit(w("b8", "hole"), { punch: 0.08, shake: 0.035, flash: 0.7 })];
const punch = [{ t: 0, v: 0 }, ...hits.flatMap((h) => h.punch)].sort((a, b) => a.t - b.t);
const shake = hits.map((h) => h.shake);
const flash = [{ t: 0, v: 0 }, ...hits.flatMap((h) => h.flash)].sort((a, b) => a.t - b.t);

const timeline = {
  narration, duration, fps: 30, beats,
  warp, view, titles, modes, stamps, tags, tagList, punch, shake, flash,
  hud: [{ t: 0, v: 1 }],
  marks: Object.fromEntries(script.beats.map((b) => [b.id, +B[b.id].at.toFixed(2)])),
};
writeFileSync(join(HERE, "timeline.json"), JSON.stringify(timeline, null, 1));
console.log("duration", duration, "s", script.beats[0].provisional ?? "", "beats at", timeline.marks);
