// Node helpers for film/timeline.mjs: place the single-take narration, align the on-screen captions to the
// spoken words, group them into caption pills, and look words up so every key can hang off a word.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DIGITS = ["nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan"];
export function spell(n) {
  if (n < 10) return DIGITS[n];
  if (n === 10) return "sepuluh";
  if (n === 11) return "sebelas";
  if (n < 20) return `${DIGITS[n - 10]} belas`;
  if (n < 100) return `${DIGITS[Math.floor(n / 10)]} puluh${n % 10 ? " " + DIGITS[n % 10] : ""}`;
  if (n < 200) return `seratus${n === 100 ? "" : " " + spell(n - 100)}`;
  if (n < 1000) return `${DIGITS[Math.floor(n / 100)]} ratus${n % 100 ? " " + spell(n % 100) : ""}`;
  if (n < 2000) return `seribu${n === 1000 ? "" : " " + spell(n - 1000)}`;
  if (n < 1e6) return `${spell(Math.floor(n / 1000))} ribu${n % 1000 ? " " + spell(n % 1000) : ""}`;
  return String(n);
}

// Tokens for matching: aliases (spoken spelling -> shown spelling), units, numbers as Indonesian words.
export function normalizer(aliases = {}) {
  const pairs = Object.entries(aliases).sort((a, b) => b[0].length - a[0].length);
  return (text) => {
    let s = text.toLowerCase();
    for (const [spoken, shown] of pairs) s = s.split(spoken.toLowerCase()).join(shown.toLowerCase());
    s = s.replace(/°c/g, " derajat").replace(/°/g, " derajat").replace(/enggak/g, "nggak");
    // Indonesian writes thousands with a dot (1.250) and decimals with a comma (2,5).
    s = s.replace(/(\d{1,3})\.(\d{3})(?!\d)/g, "$1$2");
    s = s.replace(/(\d+)[.,](\d+)/g, (_, a, b) => `${spell(+a)} koma ${[...b].map((d) => DIGITS[+d]).join(" ")}`);
    s = s.replace(/\d+/g, (d) => ` ${spell(+d)} `);
    return s.replace(/[^a-z0-9 ]+/g, " ").trim().split(/\s+/).filter(Boolean);
  };
}

// Caption words get the timing of the spoken words they match; unmatched words share the gap between
// matched neighbours. Groups break at punctuation; phrases over six words split into chunks of up to five.
export function align(captionText, words, norm) {
  const caption = captionText.split(/\s+/).filter(Boolean);
  const said = words.flatMap((w) => {
    const pieces = norm(w.word);
    return pieces.map((piece, i) => ({ piece, start: w.start + ((w.end - w.start) * i) / pieces.length, end: w.start + ((w.end - w.start) * (i + 1)) / pieces.length }));
  });
  const out = caption.map((text) => ({ text, pieces: norm(text), start: null, end: null }));
  let j = 0;
  for (const word of out) {
    if (!word.pieces.length) continue;
    const head = word.pieces[0];
    for (let look = j; look < Math.min(said.length, j + 4); look++) {
      const p = said[look].piece;
      if (p === head || p.startsWith(head.slice(0, 4)) || head.startsWith(p.slice(0, 4))) {
        word.start = said[look].start;
        const last = Math.min(said.length - 1, look + word.pieces.length - 1);
        word.end = said[last].end;
        j = last + 1;
        break;
      }
    }
  }
  const first = words[0].start;
  const lastEnd = words[words.length - 1].end;
  for (let i = 0; i < out.length; i++) {
    if (out[i].start !== null) continue;
    let a = i - 1;
    while (a >= 0 && out[a].end === null) a--;
    let b = i + 1;
    while (b < out.length && out[b].start === null) b++;
    const from = a >= 0 ? out[a].end : first;
    const to = b < out.length ? out[b].start : lastEnd;
    const span = b - a - 1;
    out[i].start = from + ((to - from) * (i - a - 1)) / span;
    out[i].end = from + ((to - from) * (i - a)) / span;
  }
  const phrases = [];
  let phrase = [];
  for (const w of out) {
    phrase.push(w);
    if (/[.,?!:…]$/.test(w.text)) {
      phrases.push(phrase);
      phrase = [];
    }
  }
  if (phrase.length) phrases.push(phrase);
  const items = [];
  let group = 0;
  for (const list of phrases) {
    const chunks = list.length <= 6 ? 1 : Math.ceil(list.length / 5);
    const size = Math.ceil(list.length / chunks);
    list.forEach((w, i) => items.push({ text: w.text, start: w.start, end: w.end, group: group + Math.floor(i / size) }));
    group += chunks;
  }
  return items;
}

// The narration is one continuous take (voice/vo-full.wav) cut into contiguous beats by edit_take.py.
// firstWordAt: film time of the first spoken word (leave room for a cold-open sound before it).
export function loadNarration(root, { firstWordAt = 0.92 } = {}) {
  const script = JSON.parse(readFileSync(join(root, "voice", "script.json"), "utf8"));
  const heard = JSON.parse(readFileSync(join(root, "voice", "words.json"), "utf8"));
  const norm = normalizer(script.aliases);
  const first = script.beats[0].id;
  const base = firstWordAt - heard[first].words[0].start;
  const beats = script.beats.map((beat) => {
    const info = heard[beat.id];
    if (!info || !info.contiguous) throw new Error(`voice/words.json has no contiguous take for ${beat.id}: run edit_take.py`);
    const at = base + info.offset;
    const words = align(beat.caption, info.words, norm).map((w) => ({ ...w, start: +(at + w.start).toFixed(3), end: +(at + w.end).toFixed(3) }));
    return { id: beat.id, file: `voice/${info.file}`, at: +at.toFixed(3), speechStart: words[0].start, speechEnd: words[words.length - 1].end, words };
  });
  const B = Object.fromEntries(beats.map((b) => [b.id, b]));
  const keyOf = (text) => norm(text).join(" ");
  const word = (id, text, nth = 0) => {
    const list = B[id].words.filter((w) => keyOf(w.text).startsWith(keyOf(text)));
    if (!list[nth]) throw new Error(`no word "${text}" (#${nth}) in ${id}: ${B[id].words.map((w) => w.text).join(" ")}`);
    return list[nth];
  };
  return { script, beats, B, word, narration: { file: "voice/vo-full.wav", at: +base.toFixed(4) } };
}

export const shrink = (box, f) => [box[0] + (box[2] * (1 - f)) / 2, box[1] + (box[3] * (1 - f)) / 2, box[2] * f, box[3] * f];

// Shake events: a is the amplitude as a fraction of the view width, decay its time constant (s).
export const hit = (t, { punch = 0.12, shake = 0.035, decay = 0.22, flash = 1.3 } = {}) => ({
  punch: [{ t: t - 0.02, v: 0, ease: "hold" }, { t: t + 0.035, v: punch, ease: "linear" }, { t: t + 0.7, v: punch * 0.33 }, { t: t + 1.5, v: 0 }],
  shake: { t, a: shake, decay },
  flash: [{ t, v: 0, ease: "hold" }, { t: t + 0.03, v: flash, ease: "linear" }, { t: t + 0.4, v: 0 }],
});
