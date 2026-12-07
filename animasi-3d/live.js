// Figure hook for the film kit. FIGURE.frame(t, K) draws the moment: the timeline's warp maps film time onto the
// figure's plan time, the ship figure builds that moment's camera (a real orbit per frame, glides between shots)
// and draws itself into the stage SVG; from plan 25.6 to 30.4 the displacement balance (Fig 1) plays instead.
// The depth orders were settled in Node (keys.mjs) and arrive in KEYS_JSON; the page never settles.
const S = SHIPFIG.ship;
const BL = SHIPFIG.bal;
S.OPTIONS.settle = false;
S.loadKeys(KEYS_JSON);
var DATA = { P: { origin: [0, 0], scale: 1, azimuth: -34, elevation: 27 } };
const stageSvg = document.querySelector(".film-stage svg");
const BAL_AT = 25.6;
const BAL_END = 30.4;
const fmt = (n) => Math.round(n).toLocaleString("en-US");
let last = { st: null, plan: -1 };

function planOf(t, K) {
  const p = K.interp(TIMELINE.warp, t, "v");
  return p >= 50 ? p - 50 : p; // the loop tail plays the opening again
}

// the balance figure, set into the frame and slowly drifting (its two shots: the whole bench, then the dial)
function balanceSvg(p) {
  const ft = p - BAL_AT; // the balance's own time
  const { svg, level } = BL.balanceFrame(ft);
  const k = Math.min(1, Math.max(0, (p - BAL_AT) / (BAL_END - BAL_AT)));
  const zoom = 1.3 + 0.35 * k * k;
  const cx = 470 + 60 * k;
  const cy = 470 + 40 * k;
  const s = (1080 / 1000) * zoom;
  const tx = 540 - cx * s;
  const ty = 930 - cy * s;
  return { svg: `<rect x="-2000" y="-2000" width="6000" height="6000" style="fill:#f7f6f2"/><g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})">${svg}</g>`, level };
}

var FIGURE = {
  frame(t, K) {
    const p = planOf(t, K);
    if (p >= BAL_AT && p < BAL_END) {
      const b = balanceSvg(p);
      stageSvg.innerHTML = b.svg;
      stageSvg.style.filter = "";
      last = { st: null, plan: p };
      const moved = BL.movedAt(p - BAL_AT);
      return { value: fmt(moved), clock: b.level ? "= SHIP" : "WATER MOVED" };
    }
    const st = S.stateAt(p);
    const v = S.viewAt(p, st);
    const render = S.camera(v);
    DATA.P = render.P;
    stageSvg.innerHTML = render(st, 1, true);
    // blurry glides: blur with the camera's speed between shots
    stageSvg.style.filter = v.blur > 0.02 ? `blur(${(v.blur * 3.2).toFixed(2)}px)` : "";
    last = { st, plan: p };
    // the readout: while it floats, the tons of water it pushes aside (the same model as the drawing); before, the
    // steel's weight (the build, the block) or the cube's density
    const afloat = st.draft > 0 ? fmt(S.M.toTons(S.M.volumeBelow(st.draft))) : null;
    const num = (st.readout.match(/([\d,]{3,})\s*t/) || [])[1];
    const draft = st.draft > 0 ? `DRAFT ${(st.draft * 1.33).toFixed(1)} M` : "";
    return { value: afloat || num || (p >= 4.2 && p < 8.6 ? "7.85 t/m³" : ""), clock: draft };
  },
  // a name tag's world point at this moment (the ship's points ride on its keel)
  anchor(name, t, K) {
    const st = last.st || S.stateAt(planOf(t, K));
    const keel = st.keel;
    const H = S.HOLDS;
    const ship = (x, y, z) => [x, y, z + keel];
    switch (name) {
      case "cube": return { at: [S.CUBE.x - S.CUBE.s / 2, S.CUBE.y, (st.cubeZ ?? 40) + S.CUBE.s / 2], side: -1 };
      case "block": return { at: [-S.BLOCK_S / 2, 0, (st.blockZ ?? 30) + S.BLOCK_S / 2], side: -1 };
      case "air": return { at: ship((H[2][0] + H[2][1]) / 2, 4, 20), side: -1 };
      case "hull": return { at: ship(60, 20, 10), side: 1 };
      case "bottom": return { at: ship(20, 0, 3), side: -1 };
      case "pumps": return { at: ship(-97, 5, 6), side: -1 };
      case "mark": return { at: ship(S.M.stemX(S.M.DRAFT_LOAD) + 0.5, 4, S.M.DRAFT_LOAD), side: -1 };
      case "bulkhead": return { at: ship(H[5][0], 0, 16), side: -1 };
      case "flood": return { at: ship((H[5][0] + H[5][1]) / 2, 0, 8), side: -1 };
      case "engine": return { at: ship(-113, 0, 14), side: -1 };
    }
    return { at: [0, 0, 0] };
  },
  series: [],
};
