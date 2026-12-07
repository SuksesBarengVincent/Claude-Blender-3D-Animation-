// Film kit runtime. film-page.mjs inlines it after the figure's own live code, then calls
// startFilm(TIMELINE, FIGURE). It turns the timeline into window.__film.seek(t), a pure function of time
// that record.mjs steps frame by frame, so every frame is reproducible.
//
// The kit owns captions (karaoke words in dark pills), titles (*word* = accent colour), stamps (KLIK!),
// name tags, the camera (view boxes, punch-in, shake), the flash, a lights-out overlay ("dark" keys), the
// end card and the readout row.
// The figure hook owns the drawing:
//   FIGURE.frame(t, K) -> { value, hot?, clock?, spark?: { s, v, idle?, mode? }, info? }
//       draw the figure for film time t; return this frame's readout
//   FIGURE.anchor(name, t, K) -> { at: [x, y, z], side?: -1 | 1 }   the world point a name tag points at
//   FIGURE.series -> [[s, v], ...]                                     the readout trace for the spark
// K = { pick, interp, ease, smooth, clamp }: helpers over timeline keys ({ t, ..., ease: "hold" | "linear" }).
// anchor() may also return dx, dy (CSS px) to stack tags that would collide. Stamps take x, y (percent).
// A timeline "checklist" { title, items, keys: [{ t, n }] } shows a ticked list under the readout, at the left.
function startFilm(T, figure) {
  document.documentElement.classList.add("filming");
  const el = (sel) => document.querySelector(sel);
  const all = (sel) => [...document.querySelectorAll(sel)];
  const svgEl = el(".film-stage svg");
  const title = el("[data-title]");
  const valueEl = el("[data-value]");
  const valueBox = el("[data-value-box]");
  const mode = el("[data-mode]");
  const clockEl = el("[data-clock]");
  const caption = el("[data-caption]");
  const end = el("[data-end]");
  const readoutRow = el(".film-readout");
  const stamp = el("[data-stamp]");
  const tags = all("[data-tag]").map((e) => ({ e, name: e.dataset.tag }));
  const spark = el("[data-spark]");
  const sparkLine = spark && spark.querySelector("[data-spark-line]");
  const sparkDot = spark && spark.querySelector("[data-spark-dot]");
  const sparkGuides = spark ? [...spark.querySelectorAll("[data-guide]")] : [];
  const S = FILM.spark;
  const W = FILM.stage.w;
  const H = FILM.stage.h;
  const BAND = FILM.band || [0, H];

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const smooth = (a, b, x) => {
    const u = clamp((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  };
  const ease = (x) => smooth(0, 1, x);
  const lerp = (a, b, f) => a + (b - a) * f;
  const pick = (list, t) => {
    let current = list[0];
    for (const item of list) if (item.t <= t) current = item;
    return current;
  };
  const interp = (keys, t, field) => {
    if (t <= keys[0].t) return keys[0][field];
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (t >= a.t && t < b.t) {
        const x = (t - a.t) / (b.t - a.t);
        const f = b.ease === "hold" ? 0 : b.ease === "linear" ? x : ease(x);
        // Boxes ([x, y, w, h]: the camera's view keys, an inset's) zoom at an even rate (16 Oct 2026, from the
        // refinement pass): the width and height tween in log space and the centre follows the width, so a zoom onto a
        // point keeps that point still and a x20 push-in no longer crawls, then lunges in its last fifth. The ease
        // curve still shapes the move; a pan (same width) stays linear. `zoom: false` on a key tweens linearly.
        if (field === "box" && b.zoom !== false) {
          const [x0, y0, w0, h0] = a.box;
          const [x1, y1, w1, h1] = b.box;
          if (w0 > 0 && w1 > 0 && h0 > 0 && h1 > 0) {
            const zw = w0 * Math.pow(w1 / w0, f);
            const zh = h0 * Math.pow(h1 / h0, f);
            const g = Math.abs(w1 - w0) > 1e-6 * w0 ? (w0 - zw) / (w0 - w1) : f;
            const cx = lerp(x0 + w0 / 2, x1 + w1 / 2, g);
            const cy = lerp(y0 + h0 / 2, y1 + h1 / 2, g);
            return [cx - zw / 2, cy - zh / 2, zw, zh];
          }
        }
        if (Array.isArray(a[field])) return a[field].map((v, j) => lerp(v, b[field][j], f));
        return lerp(a[field], b[field], f);
      }
    }
    return keys[keys.length - 1][field];
  };
  const K = { pick, interp, ease, smooth, clamp };
  const keys = (name, fallback) => (T[name] && T[name].length ? T[name] : fallback);
  const punchKeys = keys("punch", [{ t: 0, v: 0 }]);
  const flashKeys = keys("flash", [{ t: 0, v: 0 }]);
  const darkKeys = keys("dark", [{ t: 0, v: 0 }]);
  const darkEl = el("[data-dark]");
  const endKeys = keys("endCard", [{ t: 0, v: 0 }]);
  // hud 0..1 shows or hides the readout row (e.g. while a shot of another machine plays).
  const hudKeys = keys("hud", [{ t: 0, v: 1 }]);
  const titleKeys = keys("titles", [{ t: 0, text: "" }]);
  const modeKeys = keys("modes", [{ t: 0, text: "", kind: "idle" }]);
  const tagKeys = keys("tags", [{ t: 0, names: "" }]);
  const guideKeys = keys("guides", [{ t: 0, name: "" }]);
  // Checklist ("cek sebelum beli"): rows appear one by one; keys [{ t, n }] give how many are shown.
  const checkBox = el("[data-check]");
  const checkRows = checkBox ? [...checkBox.querySelectorAll("[data-check-row]")] : [];
  const checkKeys = T.checklist && T.checklist.keys && T.checklist.keys.length ? T.checklist.keys : [{ t: 0, n: 0 }];

  // Spark: the readout's own history, drawn up to the current sim time (so a rewind retracts it).
  const sx = (s) => 2 + (clamp(s, 0, S.end) / S.end) * (S.w - 26);
  const sy = (v) => S.h - 5 - ((clamp(v, S.lo - (S.hi - S.lo) * 0.15, S.hi) - S.lo) / (S.hi - S.lo)) * (S.h - 10);
  function sparkTo(p) {
    if (!sparkLine) return;
    const pts = [];
    if (!p.idle) {
      for (const [s, v] of figure.series || []) {
        if (s >= p.s) break;
        pts.push([sx(s), sy(v)]);
      }
      pts.push([sx(p.s), sy(p.v)]);
    }
    sparkLine.setAttribute("d", pts.length > 1 ? "M" + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L") : "");
    const [x, y] = p.idle ? [sx(0), sy(p.v)] : pts[pts.length - 1];
    sparkDot.setAttribute("cx", x.toFixed(1));
    sparkDot.setAttribute("cy", y.toFixed(1));
    sparkDot.dataset.mode = p.idle ? "idle" : p.mode || "on";
  }

  const markup = (text) => text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]).replace(/\*([^*]+)\*/g, "<em>$1</em>");
  let titleText = null;

  // Captions: one pill per word group; the spoken word is yellow, spoken words white, the rest grey.
  const groups = [];
  for (const beat of T.beats) {
    const byGroup = new Map();
    for (const w of beat.words) {
      if (!byGroup.has(w.group)) byGroup.set(w.group, []);
      byGroup.get(w.group).push(w);
    }
    for (const list of byGroup.values()) {
      const line = document.createElement("div");
      line.className = "film-line";
      const pill = document.createElement("span");
      pill.className = "film-pill";
      line.appendChild(pill);
      const spans = list.map((w, i) => {
        const span = document.createElement("span");
        span.className = "film-word";
        span.textContent = w.text;
        pill.appendChild(span);
        if (i < list.length - 1) pill.appendChild(document.createTextNode(" "));
        return { span, start: w.start, end: w.end };
      });
      caption.appendChild(line);
      groups.push({ line, spans, start: list[0].start, end: list[list.length - 1].end });
    }
  }
  groups.forEach((g, i) => (g.until = i + 1 < groups.length ? Math.min(g.end + 0.7, groups[i + 1].start - 0.02) : g.end + 0.9));

  window.__film = {
    duration: T.duration,
    fps: T.fps,
    seek(t) {
      // Camera: view box, punch-in (a fraction of the box), and shake. The shake stays at 7–9 Hz, under
      // the 15 Hz a 30 fps frame can show; faster shakes alias into jitter and read as nothing.
      // A view key is the subject's box: it is fitted into the band (between the title and TikTok's
      // caption text) and the camera extends to the whole frame around it, so the drawing runs off the
      // screen edges instead of stopping at a box.
      const view = interp(T.view, t, "box");
      const punch = 1 - interp(punchKeys, t, "v");
      const unit = Math.max(view[2] / W, view[3] / (BAND[1] - BAND[0]));
      const fw = W * unit * punch;
      const fh = H * unit * punch;
      const amp0 = view[2];
      let cx = view[0] + view[2] / 2;
      let cy = view[1] + view[3] / 2;
      for (const s of T.shake || []) {
        const age = t - s.t;
        if (age < 0 || age > 0.9) continue;
        const amp = s.a * amp0 * Math.exp(-age / (s.decay || 0.12));
        cx += amp * Math.sin(age * 2 * Math.PI * 7.5 + 0.4);
        cy += amp * 0.75 * Math.sin(age * 2 * Math.PI * 9.2 + 1.3);
      }
      const box = [cx - fw / 2, cy - (((BAND[0] + BAND[1]) / 2) / H) * fh, fw, fh];
      svgEl.setAttribute("viewBox", box.map((v) => v.toFixed(2)).join(" "));

      const frame = figure.frame(t, K) || {};

      const named = pick(tagKeys, t).names.split(" ");
      for (const tag of tags) {
        const on = named.includes(tag.name) && figure.anchor;
        tag.e.style.opacity = on ? "1" : "0";
        if (!on) continue;
        const a = figure.anchor(tag.name, t, K);
        const [ux, uy] = iso(a.at, DATA.P);
        const side = a.side ?? -1;
        const px = ((ux - box[0]) / box[2]) * W;
        const py = ((uy - box[1]) / box[3]) * H;
        // A tag whose part is out of the band would float over the title, the readout or TikTok's own
        // text: hide it.
        if (px < 10 || px > W - 10 || py < BAND[0] - 10 || py > BAND[1] + 10) {
          tag.e.style.opacity = "0";
          continue;
        }
        tag.e.style.transform = `translate(${(px + (a.dx || 0)).toFixed(1)}px, ${(py + (a.dy || 0)).toFixed(1)}px) translate(${side < 0 ? "-100%" : "0"}, -50%)`;
      }

      if (valueEl && frame.value !== undefined) valueEl.textContent = frame.value;
      if (valueBox) valueBox.style.setProperty("--hot", (frame.hot ?? 0).toFixed(3));
      if (clockEl && frame.clock !== undefined) clockEl.textContent = frame.clock;
      if (frame.spark) sparkTo(frame.spark);
      if (checkBox) {
        const n = pick(checkKeys, t).n;
        checkBox.style.opacity = n > 0 ? "1" : "0";
        checkRows.forEach((row, i) => row.classList.toggle("on", i < n));
      }
      const guide = pick(guideKeys, t).name;
      for (const g of sparkGuides) g.classList.toggle("on", g.dataset.guide === guide);

      let shownStamp = null;
      // a stamp lasts dur seconds (default 1) and fades over its last third
      for (const s of T.stamps || []) if (t >= s.t && t < s.t + (s.dur || 1)) shownStamp = s;
      if (shownStamp) {
        const age = t - shownStamp.t;
        if (stamp.textContent !== shownStamp.text) stamp.textContent = shownStamp.text;
        stamp.dataset.kind = shownStamp.kind || "";
        // x, y (percent of the stage) move a stamp off the part it is about.
        stamp.style.left = shownStamp.x !== undefined ? `${shownStamp.x}%` : "";
        stamp.style.top = shownStamp.y !== undefined ? `${shownStamp.y}%` : "";
        const grow = age < 0.09 ? 1.55 - 0.55 * ease(age / 0.09) : 1 + 0.025 * Math.exp(-(age - 0.09) / 0.2) * Math.sin((age - 0.09) * 40);
        const life = shownStamp.dur || 1;
        stamp.style.opacity = (1 - smooth(0.62 * life, 0.92 * life, age)).toFixed(3);
        stamp.style.transform = `translate(-50%, -50%) rotate(-8deg) scale(${(grow * (shownStamp.size || 1)).toFixed(3)})`;
      } else stamp.style.opacity = "0";

      const m = pick(modeKeys, t);
      mode.textContent = m.text;
      mode.dataset.mode = m.kind;
      const nextTitle = pick(titleKeys, t).text;
      if (nextTitle !== titleText) {
        titleText = nextTitle;
        title.innerHTML = markup(nextTitle);
      }
      let shown = null;
      for (const g of groups) if (t >= g.start - 0.06 && t < g.until) shown = g;
      for (const g of groups) {
        const visible = g === shown;
        g.line.classList.toggle("show", visible);
        if (!visible) continue;
        for (const s of g.spans) {
          s.span.classList.toggle("on", t >= s.start && t < s.end + 0.05);
          s.span.classList.toggle("past", t >= s.end + 0.05);
        }
      }
      const ending = interp(endKeys, t, "v");
      end.style.opacity = ending.toFixed(3);
      readoutRow.style.opacity = ((1 - ending) * interp(hudKeys, t, "v")).toFixed(3);
      document.documentElement.style.setProperty("--flash", interp(flashKeys, t, "v").toFixed(3));
      // Lights out: the overlay dims the stage, and --dark (0..1) turns the title and readout light on it.
      const dark = interp(darkKeys, t, "v");
      if (darkEl) darkEl.style.opacity = dark.toFixed(3);
      document.documentElement.style.setProperty("--dark", dark.toFixed(3));
      // Text flips between dark and light ink quickly, so it never sits grey on grey mid-fade.
      document.documentElement.style.setProperty("--ink", smooth(0.32, 0.58, dark).toFixed(3));
      return { mode: m.text, value: frame.value, ...(frame.info || {}) };
    },
  };
  window.__film.seek(0);
  document.documentElement.dataset.ready = "1";
}
