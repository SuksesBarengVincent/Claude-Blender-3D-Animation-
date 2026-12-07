// Builds film/film.html: a 540x960 CSS page (1080x1920 at 2x) around the figure's SVG, with the title,
// the readout row (value, spark trace, mode chip, clock), name tags, the stamp, captions and the end card.
// Layout follows the Reels/TikTok safe zones in film.css. The page runs the figure's live code, then this
// kit's runtime, then startFilm(TIMELINE, FIGURE).
import { readFileSync } from "node:fs";
import * as k from "./iso-kit.mjs";

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// spark: { w, h, lo, hi, end, guides: [{ value, name }] } — lo/hi zoom the axis onto the part that matters.
export function sparkSvg(spark) {
  const { w, h, lo, hi, guides = [] } = spark;
  const y = (v) => +(h - 5 - ((v - lo) / (hi - lo)) * (h - 10)).toFixed(2);
  const rows = guides.map((g, i) => {
    const above = i === guides.length - 1 && guides.length > 1;
    return `<path class="spark-guide" data-guide="${esc(g.name)}" d="M2 ${y(g.value)}H${w - 22}"/><text class="spark-label" data-guide="${esc(g.name)}" x="${w - 21}" y="${y(g.value) + (above ? -2 : 9.5)}">${esc(g.label ?? g.name)}</text>`;
  });
  return `<svg class="film-spark" viewBox="0 0 ${w} ${h}" data-spark aria-hidden="true">${rows.join("")}<path class="spark-base" d="M2 ${h - 2}H${w - 22}"/><path class="spark-line" data-spark-line d=""/><circle class="spark-dot" data-spark-dot r="2.8" cx="2" cy="${h - 5}"/></svg>`;
}

// svg: the figure's <svg> (class includes the figure's own class); script: kit + model + figure live code
// that defines FIGURE; css: figure.css plus film-only overrides; tags: [{ name, label }]; unit: readout unit.
// Full screen: the drawing fills the whole 540x960 page and fades out under the title. band is the strip of
// the page (CSS px) where each view box's subject is placed: below the title and readout, above TikTok's own
// caption text. Everything around it is the same drawing running off the screen edges.
export function filmPage({ svg, script, timeline, css = "", unit = "", spark, tags = [], endText = "", title = "Film", theme = "light", stage = { w: 540, h: 960 }, band = [256, 716] }) {
  const tagHtml = tags.map((t) => `<div class="film-tag" data-tag="${esc(t.name)}">${esc(t.label)}</div>`).join("");
  const check = timeline.checklist;
  const checkHtml = check ? `<div class="film-check" data-check>${check.title ? `<div class="film-check-title">${esc(check.title)}</div>` : ""}${check.items.map((item) => `<div class="film-check-row" data-check-row><span class="film-check-box">✓</span>${esc(item)}</div>`).join("")}</div>` : "";
  const body = `<style>${css}${read("film.css")}</style><div class="film iso-plate" data-film>` +
    `<div class="film-top"><h1 class="film-title" data-title></h1></div>` +
    `<div class="film-readout"><div class="film-value" data-value-box><span data-value></span><small>${esc(unit)}</small></div>${spark ? sparkSvg(spark) : ""}<div class="film-meta"><span class="film-mode" data-mode></span><span data-clock></span></div></div>` +
    `<div class="film-stage iso-stage">${svg}${tagHtml}${checkHtml}<div class="film-stamp" data-stamp></div></div><div class="film-fade" data-fade></div>` +
    `<div class="film-dark" data-dark></div><div class="film-caption" data-caption></div><div class="film-end" data-end>${endText ? `<span>${esc(endText)}</span>` : ""}</div></div>`;
  const film = { spark: spark || { w: 180, h: 52, lo: 0, hi: 1, end: 1 }, stage, band };
  return k.pageHtml({ title, theme, body, width: 540, script: `${script}\n${read("film-kit.js")}\nconst FILM = ${JSON.stringify(film)};\nconst TIMELINE = ${JSON.stringify(timeline)};\nstartFilm(TIMELINE, FIGURE);` });
}
