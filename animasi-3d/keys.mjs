// Precompute the settled depth order for every camera angle the film passes through (every frame at 30 fps,
// glides included) and save it as film/keys.json, so the page never has to settle (12-60 s per angle).
//   node keys.mjs            (adds to an existing film/keys.json; only new angles are settled)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as F from "./figure.mjs";

const FILE = new URL("./film/keys.json", import.meta.url);
if (existsSync(FILE)) F.loadKeys(JSON.parse(readFileSync(FILE, "utf8")));
F.OPTIONS.settle = true;
F.OPTIONS.log = true;
const before = F.KEYS.size;
const t0 = Date.now();
const save = () => writeFileSync(FILE, JSON.stringify(F.dumpKeys()));
let last = F.KEYS.size;
for (let f = 0; f < Math.round(50.6 * 30); f++) {
  const t = f / 30;
  if (t >= 25.6 && t < 30.4) continue; // the balance
  const tt = t >= 50 ? t - 50 : t;
  const st = F.stateAt(tt);
  F.camera(F.viewAt(tt, st));
  if (F.KEYS.size !== last) { last = F.KEYS.size; save(); }
}
save();
console.log(`angles: ${before} -> ${F.KEYS.size} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
