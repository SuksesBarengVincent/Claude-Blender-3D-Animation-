// Provisional word timings (no narration yet): each beat's caption words spread over its plan window, longer
// words taking longer, with sentence and comma pauses. Writes voice/words.json in edit_take.py's format, so the
// timeline and captions work now; the one-take narration replaces it later.
//   node voice/provisional.mjs
import { readFileSync, writeFileSync } from "node:fs";

const dir = new URL("./", import.meta.url);
const script = JSON.parse(readFileSync(new URL("script.json", dir), "utf8"));
const FIRST = script.beats[0].plan[0];
const out = {};
for (const beat of script.beats) {
  const [a, b] = beat.plan;
  const words = beat.caption.split(/\s+/).filter(Boolean);
  const pauseAfter = (w) => (/[.?!:…]$/.test(w) ? 0.27 : /,$/.test(w) ? 0.17 : 0);
  const weight = (w) => 0.18 + 0.055 * w.replace(/[^\w]/g, "").length;
  const pauses = words.reduce((s, w, i) => s + (i < words.length - 1 ? pauseAfter(w) : 0), 0);
  const scale = (b - a - pauses) / words.reduce((s, w) => s + weight(w), 0);
  let t = 0;
  const list = words.map((w, i) => {
    const start = t;
    const end = t + weight(w) * scale;
    t = end + (i < words.length - 1 ? pauseAfter(w) : 0);
    return { word: w.replace(/[.,?!:…]+$/, ""), start: +start.toFixed(3), end: +end.toFixed(3) };
  });
  out[beat.id] = { file: "vo-full.wav", offset: +(a - FIRST).toFixed(3), contiguous: true, provisional: true, words: list };
}
writeFileSync(new URL("words.json", dir), JSON.stringify(out, null, 1));
console.log("provisional words for", Object.keys(out).length, "beats");
