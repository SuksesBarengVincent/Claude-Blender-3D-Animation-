// Builds film/film.html: the film kit's 540x960 page around the ship figure, which draws itself live each frame.
//   node film/timeline.mjs && node build.mjs
// The figure modules (figure.mjs, balance.mjs, model.mjs and the anatomy kit) are bundled into one script with
// esbuild (global SHIPFIG); the settled depth orders from keys.mjs ride along as KEYS_JSON.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { filmPage } from "./kit/film-page.mjs";
import { kitScript } from "./scripts/inline-kit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(HERE, "package.json")); // esbuild: run `npm install` in this folder first
const esbuild = require("esbuild");

const bundle = esbuild.buildSync({ entryPoints: [join(HERE, "entry.mjs")], bundle: true, format: "iife", globalName: "SHIPFIG", write: false, target: "chrome120", minify: false }).outputFiles[0].text;
const timeline = JSON.parse(readFileSync(join(HERE, "film", "timeline.json"), "utf8"));
const keys = readFileSync(join(HERE, "film", "keys.json"), "utf8");
const live = readFileSync(join(HERE, "live.js"), "utf8");

const svg = `<svg class="iso-svg ship-stage" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A sectional model of a container ship, cut on its centreline."></svg>`;
// brand: the title's accent word is a yellow chip (The Breakdown Room), like the Shorts' headers
const css = `.film-stage svg.ship-stage{width:540px;height:960px;display:block}
.film-tag{font-size:15px}
.film-title em{color:#1b2230 !important;background:#ffd23f;padding:0 .18em .04em;border-radius:.14em;box-decoration-break:clone;-webkit-box-decoration-break:clone}`;
const html = filmPage({
  svg,
  script: `${kitScript()}\n${bundle}\nconst KEYS_JSON = ${keys};\n${live}`,
  timeline,
  css,
  unit: "t",
  tags: timeline.tagList,
  title: "Why doesn't a 200,000-ton steel ship sink?",
  theme: "light",
  band: [0, 960],
});
writeFileSync(join(HERE, "film", "film.html"), html);
console.log("wrote film/film.html", (html.length / 1e6).toFixed(1), "MB");
