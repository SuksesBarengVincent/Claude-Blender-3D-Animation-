// "Displacement balance": an Anatomy-kit figure for the ship Short (scripts/ship.md, src/ship/script.ts).
//
// The object is the explanation. A model hull hangs from a winch gantry over an overflow (Eureka) can that is full to
// the brim. As the hull is lowered, every drop it pushes aside runs down the spout into a beaker on the catch pan of a
// Roberval balance. The other pan carries a brass weight equal to the ship. The beam comes level, and the needle reaches
// zero, at the same moment the hull stops sinking: water moved = ship's weight.
//
// One true model drives everything: displaced volume = waterplane area x depth; the hull floats at the depth where that
// water weighs as much as the hull; the beaker holds exactly the water that left the can (with a short spout lag).
//
// Output: one standalone SVG per video frame (30 fps), public/ship/anatomy/f000.svg ..., shown by Remotion.
//   node scripts/anatomy/ship-balance/build.mjs            (all frames)
//   node scripts/anatomy/ship-balance/build.mjs --only=0,90,140
// Film version (films/ship): a module; balanceFrame(t) returns the figure at its own time for the film page.
import * as k from "./kit/iso-kit.mjs";

// ── card ────────────────────────────────────────────────────────────────────
const W = 1000;
const H = 840;

// ── world (units ~ px of the model; x, y on the bench, z up) ─────────────────
const PLATE = { x: -176, y: -78, w: 350, d: 150, r: 8 };
const PLATE_H = 12;
const FOOT_H = 6;
const C = [-84, -4]; // overflow can centre
const CAN_R = 38;
const CAN_Z0 = 5; // on its base disc
const RIM = 76; // top of the can wall
const BRIM = 70; // the water's level: the spout's sill
const IN_R = 35.6;
const SPOUT = { x: C[0] + CAN_R - 2, y: C[1] - 5.5, w: 48, d: 11, r: 1.2 }; // trough, sill at BRIM
const SPOUT_END = [SPOUT.x + SPOUT.w - 3, C[1]];
const HOUSING = { x: -22, y: -38, w: 160, d: 68, r: 6 };
const HOUSING_H = 24;
const CATCH = [SPOUT_END[0], C[1]]; // catch pan right under the spout's lip
const WEIGHT = [112, C[1]];
const DIAL = [56, C[1] + 2];
const DIAL_R = 19;
const PAN_R = 21;
const PAN_Z = HOUSING_H + 10; // pan top at rest (level)
const BEAKER_R = 15.5;
const BEAKER_H = 22;
const GANTRY_X = C[0];
const POSTS = [C[1] - 58, C[1] + 56];
const BEAM_Z = 214;

// the hull model: a container ship in plan, bow toward +y
const HULL_L = 58;
const HULL_B = 19;
const HULL_D = 18; // keel to deck
const hullRing = (() => {
  const pts = [];
  const hb = HULL_B / 2;
  const y0 = -HULL_L / 2;
  const yBow = HULL_L / 2;
  const yTaper = 10;
  pts.push([-hb * 0.82, y0], [hb * 0.82, y0], [hb, y0 + 4], [hb, yTaper]);
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    pts.push([hb * Math.cos((t * Math.PI) / 2) ** 0.75, yTaper + (yBow - yTaper) * t]);
  }
  for (let i = 9; i >= 1; i--) {
    const t = i / 10;
    pts.push([-hb * Math.cos((t * Math.PI) / 2) ** 0.75, yTaper + (yBow - yTaper) * t]);
  }
  pts.push([-hb, yTaper], [-hb, y0 + 4]);
  return pts;
})();
const area = (ring) => Math.abs(ring.reduce((s, [x, y], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; return s + x * y2 - x2 * y; }, 0)) / 2;

// ── the true model ───────────────────────────────────────────────────────────
const SHIP_T = 200000; // the full-size ship's weight in tons; the model is scaled so that its float draft is DRAFT
const A_WP = area(hullRing); // waterplane area of the model (prism hull: constant with depth)
const DRAFT = 11; // the depth at which the displaced water weighs as much as the hull
const M = A_WP * DRAFT; // the hull's weight, in units of water volume (density 1)
const A_BEAKER = Math.PI * (BEAKER_R - 1.2) ** 2;
const FPS = 30;
const FRAMES = 144; // 4.8 s: the "moved" and "floats" shots
const KEEL_START = 77; // just over the brim, so the water starts to run about 1.1 s in (video: under "once it's moved…")
const KEEL_FLOAT = BRIM - DRAFT;
const LOWER = [0.15, 2.75]; // the winch pays out over these seconds; level ~2.8 s in (video: "the push matches its weight")
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const keelAt = (t) => {
  const z = KEEL_START + (KEEL_FLOAT - KEEL_START) * smooth(LOWER[0], LOWER[1], t);
  const after = t - LOWER[1];
  // once the winch stops, the slack threads let it ride up and settle back onto its waterline (never below it:
  // lowered slowly, a floating hull never sinks deeper than the depth where the water it moved weighs what it does)
  return after > 0 ? z + 0.7 * Math.exp(-after / 0.45) * Math.abs(Math.sin(after * 7)) : z;
};
const depthAt = (t) => Math.min(DRAFT, Math.max(0, BRIM - keelAt(t)));
// water that has left the can, and water that has reached the beaker (the spout delays it ~0.18 s)
const SIM = (() => {
  const steps = FRAMES * 8;
  const dt = 1 / (FPS * 8);
  const out = [];
  let inBeaker = 0;
  let maxOut = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    maxOut = Math.max(maxOut, A_WP * depthAt(t)); // water only ever leaves: a bob back up does not suck it back
    inBeaker += (maxOut - inBeaker) * (1 - Math.exp(-dt / 0.18));
    if (i % 8 === 0) out.push({ t, left: maxOut, beaker: inBeaker });
  }
  for (let f = 0; f < out.length; f++) out[f].rate = f ? (out[f].beaker - out[f - 1].beaker) * FPS : 0;
  return out;
})();

// ── camera ───────────────────────────────────────────────────────────────────
const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [GANTRY_X, POSTS[0], BEAM_Z + 12], [GANTRY_X, POSTS[1], BEAM_Z + 12], [WEIGHT[0] + PAN_R, WEIGHT[1], PAN_Z + 40]],
  W,
  H,
  { pad: 56, headroom: 30, azimuth: 40, elevation: 30 },
);
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const depth = (x, y, z = 0) => k.depthOf([x, y, z], P);
const byDepth = (pts) => [...pts].sort((a, b) => depth(a[0], a[1]) - depth(b[0], b[1]));
const view = k.towardViewer(P);
const aView = Math.atan2(view[1], view[0]);
const circlePts = (cx, cy, r, z, a0, a1, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return at([cx + r * Math.cos(a), cy + r * Math.sin(a), z]); });
const polyD = (pts, close = true) => "M" + pts.map((p) => p[0].toFixed(2) + " " + p[1].toFixed(2)).join("L") + (close ? "Z" : "");

// brand theme on the kit's dark ramp: navy paper, the Breakdown Room yellow as the one lit accent, water as a blue tint
const THEME = `<style>
.bal-fig{--anatomy-page:#f2f2ef;--anatomy-card:#f7f6f2;--anatomy-paper:#f7f6f2;--anatomy-face:#ffffff;--anatomy-top:#ffffff;
--anatomy-shade-0:#d8d8d4;--anatomy-shade-1:#e3e3df;--anatomy-shade-2:#ecece8;--anatomy-shade-3:#f4f4f0;
--anatomy-lit-top:#fff2c4;--anatomy-lit-shade:#f6dc84;--anatomy-hi:#26262a;--anatomy-mid:#86868c;--anatomy-lo:#b0b0b5;--anatomy-faint:#d2d2d5;
--anatomy-lit:#c98f00;--anatomy-halo:#8a8a80;--anatomy-halo-opacity:.32;--anatomy-dot:#3a3a3e;--anatomy-blue:#2f7fd0;--anatomy-weight:1.1px}
.bal-fig .wt .iso-fill{fill:#8cc2f2}.bal-fig .wt .iso-shade{fill:#76b2ea}.bal-fig .wt .iso-top{fill:#b4d8f7}.bal-fig .wt .iso-edge{stroke:#2f7fd0}
.wt-flat{fill:#8cc2f2;stroke:#2f7fd0;stroke-width:.8px;vector-effect:non-scaling-stroke}
.wt-stream{fill:#6fb0ec;stroke:#2f7fd0;stroke-width:.6px;vector-effect:non-scaling-stroke}
.glass{fill:#8ab4e6;fill-opacity:.08;stroke:none}
.bal-fig .brass .iso-top{fill:#f0dca0}.bal-fig .brass .iso-shade{fill:#d9bf74}
.card-bg{fill:var(--anatomy-card);stroke:var(--anatomy-mid);stroke-width:1.2}
.corner{font-family:ui-monospace,Consolas,Menlo,monospace;fill:var(--anatomy-text,#a3a3a3);font-size:21px;letter-spacing:.06em}
.corner-strong{fill:#e6ecf5}.corner-up{text-transform:uppercase;letter-spacing:.12em;fill:#7486a2}
.corner-lit{fill:#ffd23f;font-weight:700}
</style>`;

// ── static parts ─────────────────────────────────────────────────────────────
function bench() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 24))) {
    out.push(S(k.cylinder(x, y, 8, -PLATE_H - FOOT_H, 1.8, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 6, -PLATE_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid", inner: L(k.sideSeam(PLATE, -5, P, 8), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 6), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 11);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.4, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.55 }));
  // ruler strip along the front edge, ticks hanging from its edge
  const strip = { x: PLATE.x + 30, y: PLATE.y + PLATE.d - 16, w: PLATE.w - 60, d: 8, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 5, 5, strip.y + 0.8, 0.6, [2.2, 4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 4, 0.6]), at([strip.x + strip.w - 2, strip.y + 4, 0.6])], { size: 0.45 }));
  // label plate with three rule lines (printed text) and one engraved word
  const label = { x: PLATE.x + 14, y: PLATE.y + 12, w: 42, d: 22, r: 2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.8), 0.8, P), { tone: "faint" }));
  for (const [i, len] of [[0, 30], [1, 22], [2, 26]]) out.push(L(k.lineOnTop([label.x + 6, label.y + 7 + i * 4.5], [label.x + 6 + len, label.y + 7 + i * 4.5], 0.8, P), { tone: "lo", free: true }));
  out.push(D([at([label.x + 3, label.y + 3, 0.8]), at([label.x + label.w - 3, label.y + label.d - 3, 0.8])], { size: 0.4 }));
  return out.join("");
}

function gantryPost(y) {
  const out = [];
  const foot = { x: GANTRY_X - 8, y: y - 8, w: 16, d: 16, r: 2 };
  out.push(S(k.slabOf(foot, 0, 6, P, 3, 0.6), { tone: "mid" }));
  out.push(D(k.corners(foot, 3).map(([x, yy]) => at([x, yy, 6])), { size: 0.45 }));
  out.push(S(k.cylinder(GANTRY_X, y, 5, 6, 4, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(GANTRY_X, y, 3.2, 10, BEAM_Z - 10, P, 24), { tone: "mid", crease: "none", inner: L([60, 120, 180].map((z) => k.sideArc(GANTRY_X, y, 3.2, z, P, 16)).join(""), { tone: "faint" }) }));
  return out.join("");
}

function beam() {
  const out = [];
  const bar = { x: GANTRY_X - 5, y: POSTS[0] - 6, w: 10, d: POSTS[1] - POSTS[0] + 12, r: 2 };
  out.push(S(k.slabOf(bar, BEAM_Z, 7, P, 3, 0.6), { tone: "mid", inner: L(k.sideSeam(bar, BEAM_Z + 3.5, P, 3), { tone: "faint" }) }));
  for (const y of POSTS) out.push(S(k.cylinder(GANTRY_X, y, 4, BEAM_Z + 7, 2, P, 20), { tone: "mid" }));
  // winch: a housing on the beam with a knurled drum knob and a pawl
  const box = { x: GANTRY_X - 9, y: C[1] - 11, w: 18, d: 22, r: 2.5 };
  out.push(S(k.slabOf(box, BEAM_Z + 7, 9, P, 4, 0.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(box, 2.4), BEAM_Z + 16, P, 4), { tone: "faint" }));
  out.push(S(k.cylinder(GANTRY_X, C[1] + 4, 6.5, BEAM_Z + 16, 5, P, 32), { tone: "mid" }));
  out.push(L(k.knurl(GANTRY_X, C[1] + 4, 6.5, BEAM_Z + 16, BEAM_Z + 21, 36, P), { tone: "lo" }));
  out.push(S(k.cylinder(GANTRY_X - 3, C[1] - 6, 2, BEAM_Z + 16, 3, P, 16), { tone: "mid" }));
  out.push(D(k.corners(box, 2.5).map(([x, y]) => at([x, y, BEAM_Z + 16])), { size: 0.45 }));
  return out.join("");
}

function canBody() {
  const out = [`<path class="iso-halo" d="${k.haloOf({ x: C[0] - CAN_R, y: C[1] - CAN_R, w: CAN_R * 2, d: CAN_R * 2, r: CAN_R }, 0, 6, P)}"/>`];
  out.push(S(k.cylinder(C[0], C[1], CAN_R + 4, 0, CAN_Z0, P, 72, 0.8), { tone: "mid" }));
  out.push(D(Array.from({ length: 8 }, (_, i) => { const a = aView - Math.PI / 2 + ((i + 0.5) * Math.PI) / 8; return at([C[0] + (CAN_R + 2) * Math.cos(a), C[1] + (CAN_R + 2) * Math.sin(a), CAN_Z0]); }), { size: 0.45 }));
  const seams = [24, 48].map((z) => k.sideArc(C[0], C[1], CAN_R, z, P, 48)).join("");
  out.push(S(k.cylinder(C[0], C[1], CAN_R, CAN_Z0, RIM - CAN_Z0, P, 72), { tone: "hi", crease: "none", inner: L(seams, { tone: "faint" }) }));
  // rivet rows just under each seam, on the visible side
  for (const z of [26, 50]) out.push(D(Array.from({ length: 11 }, (_, i) => { const a = aView - 1.35 + (i * 2.7) / 10; return at([C[0] + CAN_R * Math.cos(a), C[1] + CAN_R * Math.sin(a), z]); }), { size: 0.4, tone: "lo" }));
  // the opening: the cavity seen over the rim
  out.push(`<path class="iso-fill" style="fill:#0a101c" d="${k.ring(C[0], C[1], IN_R, RIM, P, 72)}"/>`);
  return out.join("");
}

function canRim() {
  // the rim lip, drawn over everything inside the can
  return L(k.ring(C[0], C[1], CAN_R, RIM, P, 72), { tone: "hi" }) + L(k.ring(C[0], C[1], IN_R, RIM, P, 72), { tone: "mid" });
}

// clip for things inside the can: the part of the screen above the near half of the rim
const canClip = (() => {
  const arc = circlePts(C[0], C[1], IN_R, RIM, aView - Math.PI / 2, aView + Math.PI / 2, 64);
  const [a0, a1] = [arc[0], arc[arc.length - 1]];
  return polyD([...arc, [a1[0] + 400, a1[1]], [a1[0] + 400, -2000], [a0[0] - 400, -2000], [a0[0] - 400, a0[1]]]);
})();
const cavityClip = k.ring(C[0], C[1], IN_R, RIM, P, 72);

function spout(flow) {
  const out = [];
  const z0 = BRIM - 6;
  out.push(S(k.slabOf(SPOUT, z0, 6, P, 2, 0.4), { tone: "hi" }));
  const groove = k.insetPlan(SPOUT, 2.4);
  out.push(`<path class="iso-fill" style="fill:#0a101c" d="${k.planOutline(groove, BRIM, P, 2)}"/>`);
  out.push(L(k.planOutline(groove, BRIM, P, 2), { tone: "mid" }));
  if (flow > 0.02) {
    const g = k.insetPlan(groove, 0.6);
    out.push(`<path class="wt-flat" style="opacity:${Math.min(1, flow * 1.6).toFixed(2)}" d="${k.planOutline(g, BRIM - 0.4, P, 2)}"/>`);
  }
  // a bracket under the trough, down to the can wall
  out.push(S(k.slabOf({ x: SPOUT.x + 1, y: C[1] - 2, w: 6, d: 4, r: 0.8 }, z0 - 10, 10, P, 2), { tone: "mid", crease: "none" }));
  out.push(D([at([SPOUT.x + 10, C[1] - 4, BRIM]), at([SPOUT.x + SPOUT.w - 6, C[1] + 4, BRIM])], { size: 0.4 }));
  return out.join("");
}

function housing() {
  const out = [`<path class="iso-halo" d="${k.haloOf(HOUSING, 0, HOUSING_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(HOUSING, 9))) out.push(S(k.cylinder(x, y, 4.5, 0, 2.5, P, 20), { tone: "lo" }));
  out.push(S(k.slabOf(HOUSING, 2.5, HOUSING_H - 2.5, P, 6, 1.2), { tone: "mid", inner: L(k.sideSeam(HOUSING, 10, P, 6), { tone: "faint" }) }));
  out.push(L(k.planOutline(k.insetPlan(HOUSING, 4), HOUSING_H, P, 6), { tone: "lo" }));
  out.push(D(k.corners(HOUSING, 8).map(([x, y]) => at([x, y, HOUSING_H])), { size: 0.5 }));
  // pan bosses
  for (const [x, y] of [CATCH, WEIGHT]) {
    out.push(S(k.cylinder(x, y, 7, HOUSING_H, 2, P, 28), { tone: "mid" }));
    out.push(L(k.ring(x, y, 4.2, HOUSING_H + 2, P, 24), { tone: "lo" }));
  }
  // level vial on the top, with its bubble
  const vial = { x: DIAL[0] + 26, y: HOUSING.y + 8, w: 22, d: 8, r: 3 };
  out.push(S(k.slabOf(vial, HOUSING_H, 2.5, P, 4, 0.4), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(vial, 1.6), HOUSING_H + 2.5, P, 4), { tone: "lo" }));
  out.push(L(k.lineOnTop([vial.x + 9, vial.y + 1.6], [vial.x + 9, vial.y + vial.d - 1.6], HOUSING_H + 2.5, P) + k.lineOnTop([vial.x + 13, vial.y + 1.6], [vial.x + 13, vial.y + vial.d - 1.6], HOUSING_H + 2.5, P), { tone: "faint" }));
  // a knurled zero-adjust knob on the far end
  const kn = [HOUSING.x + HOUSING.w - 9, HOUSING.y + HOUSING.d - 12];
  out.push(S(k.cylinder(kn[0], kn[1], 5, HOUSING_H, 4, P, 28), { tone: "mid" }));
  out.push(L(k.knurl(kn[0], kn[1], 5, HOUSING_H, HOUSING_H + 4, 30, P), { tone: "lo" }));
  // its pointer runs from the centre pin out to the knurled edge
  out.push(L(k.lineOnTop([kn[0], kn[1]], [kn[0] + 4.6, kn[1]], HOUSING_H + 4, P), { tone: "hi" }));
  out.push(D([at([kn[0], kn[1], HOUSING_H + 4])], { size: 0.6, tone: "hi" }));
  return out.join("");
}

function dial(u) {
  const out = [];
  const [x, y] = DIAL;
  const z = HOUSING_H;
  out.push(S(k.cylinder(x, y, DIAL_R + 2, z, 3, P, 64, 0.6), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, DIAL_R, z + 3, 1.2, P, 64), { tone: "hi", crease: "lo" }));
  const top = z + 4.2;
  out.push(L(k.ring(x, y, DIAL_R - 1.8, top, P, 64), { tone: "lo" }));
  const ticks = k.radialTicks(x, y, DIAL_R - 2.4, 24, 4, top, [1.6, 3.2], P, -Math.PI / 3, (2 * Math.PI) / 3);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  // zero mark
  out.push(L(k.lineOnTop([x, y - (DIAL_R - 1.8)], [x, y - (DIAL_R - 7)], top, P), { tone: "hi", free: "end" })); // a tick from the bezel ring
  // needle: swings toward the heavier side, zero when level
  const ang = -u * (Math.PI / 3);
  const tip = [x + Math.sin(ang) * (DIAL_R - 4), y - Math.cos(ang) * (DIAL_R - 4)];
  const tail = [x - Math.sin(ang) * 4, y + Math.cos(ang) * 4];
  out.push(`<path class="iso-line" data-tone="lit" data-free="start" d="${k.lineOnTop(tail, tip, top + 0.2, P)}" style="stroke-width:1.6"/>`);
  out.push(S(k.cylinder(x, y, 1.8, top, 0.8, P, 16), { tone: "hi" }));
  out.push(k.faceTextSvg(k.topMatrix([x, y + 8], top, P, "x"), "BAL", { size: 3.2, tone: "lo", anchor: "middle" }));
  return out.join("");
}

function pan([x, y], dz) {
  const out = [];
  const z = PAN_Z + dz;
  out.push(S(k.cylinder(x, y, 3, HOUSING_H + 2, z - 3 - HOUSING_H - 2, P, 20), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(x, y, 6, z - 3, 1.5, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, PAN_R, z - 1.5, 1.5, P, 72, 0.6), { tone: "mid" }));
  out.push(L(k.ring(x, y, PAN_R - 3, z, P, 64), { tone: "faint" }));
  return out.join("");
}

function weights(dz) {
  const [x, y] = WEIGHT;
  let z = PAN_Z + dz;
  const out = [];
  for (const [r, h] of [[15, 9], [12, 8], [9, 7]]) {
    out.push(`<g class="brass">${S(k.cylinder(x, y, r, z, h, P, 56, 0.6), { tone: "mid", inner: L(k.sideArc(x, y, r, z + h / 2, P, 40), { tone: "faint" }) })}</g>`);
    z += h;
  }
  out.push(`<g class="brass">${S(k.cylinder(x, y, 3.6, z, 3, P, 20), { tone: "mid" })}</g>`);
  out.push(`<g class="brass">${S(k.cylinder(x, y, 5, z + 3, 2.6, P, 24, 0.4), { tone: "mid" })}</g>`);
  out.push(L(k.knurl(x, y, 5, z + 3, z + 5.6, 26, P), { tone: "lo" }));
  return out.join("");
}

function beaker(dz, level, stream) {
  const [x, y] = CATCH;
  const z0 = PAN_Z + dz;
  const out = [];
  // glass body: back wall tint, then the water, then the front wall lines
  out.push(`<path class="glass" d="${polyD([...circlePts(x, y, BEAKER_R, z0, aView + Math.PI / 2, aView + 1.5 * Math.PI), ...circlePts(x, y, BEAKER_R, z0 + BEAKER_H, aView + 1.5 * Math.PI, aView + Math.PI / 2)])}"/>`);
  out.push(L(k.ring(x, y, BEAKER_R - 0.8, z0 + 1.2, P, 56), { tone: "faint" }));
  if (level > 0.15) out.push(`<g class="wt">${S(k.cylinder(x, y, BEAKER_R - 1.2, z0 + 1.2, level, P, 56), { tone: "hi", crease: "none" })}</g>`);
  if (stream > 0.03) {
    // the falling stream from the spout's lip to the water surface (or the bottom)
    const w = 0.8 + 2.2 * Math.min(1, stream);
    const zTop = BRIM - 6;
    const zBot = z0 + 1.2 + level;
    const sx = SPOUT_END[0] + 1.5;
    const l = at([sx, y - w, zTop]);
    const r = at([sx, y + w, zTop]);
    const l2 = at([sx, y - w * 0.7, zBot]);
    const r2 = at([sx, y + w * 0.7, zBot]);
    out.push(`<path class="wt-stream" d="${polyD([l, r, r2, l2])}"/>`);
    out.push(L(k.ring(sx, y, w * 1.6, zBot + 0.05, P, 20), { tone: "faint" }));
  }
  out.push(`<path class="glass" style="fill-opacity:.1" d="${polyD([...circlePts(x, y, BEAKER_R, z0, aView - Math.PI / 2, aView + Math.PI / 2), ...circlePts(x, y, BEAKER_R, z0 + BEAKER_H, aView + Math.PI / 2, aView - Math.PI / 2)])}"/>`);
  // graduations on the near wall: short arcs every 4 units, longer every 8
  const grad = [];
  for (let h = 4; h < BEAKER_H - 2; h += 4) {
    const span = h % 8 === 0 ? 0.34 : 0.18;
    grad.push(polyD(circlePts(x, y, BEAKER_R, z0 + h, aView - span, aView + span, 8), false));
  }
  out.push(L(grad.join(""), { tone: "mid", free: true }));
  // the glass outline: limbs, base front arc, rim with its pour lip
  const limbL = circlePts(x, y, BEAKER_R, z0, aView - Math.PI / 2, aView - Math.PI / 2, 1)[0];
  const limbR = circlePts(x, y, BEAKER_R, z0, aView + Math.PI / 2, aView + Math.PI / 2, 1)[0];
  const limbL2 = circlePts(x, y, BEAKER_R, z0 + BEAKER_H, aView - Math.PI / 2, aView - Math.PI / 2, 1)[0];
  const limbR2 = circlePts(x, y, BEAKER_R, z0 + BEAKER_H, aView + Math.PI / 2, aView + Math.PI / 2, 1)[0];
  out.push(L(polyD([limbL, limbL2], false) + polyD([limbR, limbR2], false) + polyD(circlePts(x, y, BEAKER_R, z0, aView - Math.PI / 2, aView + Math.PI / 2), false), { tone: "hi" }));
  out.push(L(k.ring(x, y, BEAKER_R, z0 + BEAKER_H, P, 56), { tone: "hi" }));
  return out.join("");
}

// the hull, drawn only above the water (the water hides what is under it), clipped to what the can wall lets you see
function hull(keel, wet) {
  const out = [];
  const [cx, cy] = C;
  const ring = hullRing.map(([x, y]) => [cx + x, cy + y]);
  const zb = wet ? Math.max(keel, BRIM) : keel;
  const zd = keel + HULL_D;
  if (!wet) out.push(`<path class="iso-halo" style="opacity:.35" d="${k.haloOf({ x: cx - HULL_B / 2, y: cy - HULL_L / 2, w: HULL_B, d: HULL_L, r: 8 }, BRIM, 1, P)}"/>`);
  if (zd > zb) {
    const boot = keel + 6.5; // red boot-top line height on the model
    const inner = boot > zb ? L(k.ringSeam(ring, boot, P), { tone: "faint" }) : "";
    out.push(S(k.extrude(ring, zb, zd - zb, P, { bevel: 0.6 }), { tone: "hi", lit: true, inner }));
  }
  // deck furniture, back to front
  const parts = [];
  const deckZ = zd;
  const bridge = { x: cx - 7.5, y: cy - HULL_L / 2 + 3, w: 15, d: 6, r: 1 };
  parts.push([depth(cx, bridge.y + 3), () => S(k.slabOf(bridge, deckZ, 13, P, 2, 0.4), { tone: "hi", inner: L(k.sideSeam(bridge, deckZ + 10.5, P, 2), { tone: "lo" }) })]);
  parts.push([depth(cx, bridge.y - 2), () => S(k.cylinder(cx + 3, bridge.y - 1, 1.8, deckZ, 9, P, 16), { tone: "mid" })]);
  for (let row = 0; row < 7; row++) {
    const y = cy - HULL_L / 2 + 13 + row * 5.4;
    const half = row >= 5 ? 1 : 2;
    for (let col = -half; col < half; col++) {
      const b = { x: cx + col * 4.2 + 0.2, y, w: 3.8, d: 4.8, r: 0.4 };
      const h = 5 + ((row * 3 + col + 7) % 3) * 1.6;
      parts.push([depth(b.x + 1.9, b.y + 2.4), () => S(k.slabOf(b, deckZ, h, P, 1), { tone: (row + col) % 2 ? "mid" : "hi", crease: "none", inner: L(k.sideSeam(b, deckZ + h / 2, P, 1), { tone: "faint" }) })]);
    }
  }
  parts.push([depth(cx, cy + HULL_L / 2 - 4), () => S(k.cylinder(cx, cy + HULL_L / 2 - 6, 1, deckZ, 6, P, 12), { tone: "mid" })]);
  parts.sort((a, b) => a[0] - b[0]).forEach(([, f]) => out.push(f()));
  // lifting eyes where the threads land
  out.push(D([at([cx, cy - 16, deckZ + 0.1]), at([cx, cy + 16, deckZ + 0.1])], { size: 0.9, tone: "hi" }));
  return out.join("");
}

function threads(keel) {
  const zd = keel + HULL_D;
  const [cx, cy] = C;
  return [-16, 16].map((dy) => k.wireSvg(at([cx, cy + dy, BEAM_Z]), at([cx, cy + dy, zd]), { tone: "mid", size: 1.1 })).join("");
}

function card(readout, level) {
  const m = 26;
  return `<rect class="card-bg" x="1" y="1" width="${W - 2}" height="${H - 2}"/>
<text class="corner corner-strong" x="${m}" y="${m + 16}">Fig 1</text>
<text class="corner corner-up" x="${W - m}" y="${m + 16}" text-anchor="end">DISPLACEMENT BALANCE</text>
<text class="corner corner-up" x="${m}" y="${H - m}">LOWER THE HULL · CATCH THE WATER</text>
<text class="corner ${level ? "corner-lit" : "corner-strong"}" x="${W - m}" y="${H - m}" text-anchor="end">${readout}</text>`;
}

// ── frames ───────────────────────────────────────────────────────────────────
const STATIC_BACK = bench() + gantryPost(POSTS[0]);
const HOUSING_SVG = housing();
const fmt = (n) => Math.round(n).toLocaleString("en-US");
export const BAL = { W, H, FRAMES, FPS };
// the tons of water moved at figure time t (s from the balance's frame 0), from the same model as the drawing
export const movedAt = (t) => { const f = Math.min(FRAMES - 1, Math.max(0, Math.round(t * FPS))); return Math.round((SHIP_T * SIM[f].beaker) / M); };
// The figure at its own time t (s): inner markup for a W x H box, light theme, no card text (the film page has its own).
export function balanceFrame(t) {
  const f = Math.min(FRAMES - 1, Math.max(0, Math.round(t * FPS)));
  const s = SIM[f];
  const keel = keelAt(t);
  const wet = keel < BRIM;
  const u = Math.max(0, Math.min(1, 1 - s.beaker / M)); // 1: all the weight on the weight pan; 0: level
  const tilt = 5 * u; // pans move 5 units at most before the stops
  const level = s.beaker / A_BEAKER;
  const flow = Math.min(1, s.rate / (M * 0.9));
  const moved = (SHIP_T * s.beaker) / M;
  const isLevel = u < 0.004;
  const readout = isLevel ? `level · water moved = ship ${fmt(SHIP_T)} t` : `water moved ${fmt(moved)} t / ship ${fmt(SHIP_T)} t`;
  const inside = `<clipPath id="can"><path d="${canClip}"/></clipPath><clipPath id="cav"><path d="${cavityClip}"/></clipPath>`
    + `<g clip-path="url(#cav)"><path class="wt-flat" style="opacity:.9" d="${k.ring(C[0], C[1], IN_R, BRIM, P, 72)}"/>`
    + `</g><g clip-path="url(#can)">${hull(keel, wet)}${threads(keel)}`
    // the waterline where the hull leaves the water, ending exactly on the hull's silhouette
    + (wet ? L(k.ringSeam(hullRing.map(([x, y]) => [C[0] + x, C[1] + y]), BRIM + 0.05, P), { tone: "blue" }) : "")
    + `</g>`;
  void readout;
  const body = [
    THEME,
    `<g class="bal-fig iso">`,
    STATIC_BACK,
    canBody(),
    inside,
    canRim(),
    gantryPost(POSTS[1]),
    HOUSING_SVG,
    dial(u),
    pan(CATCH, tilt),
    beaker(tilt, level, flow),
    spout(flow),
    pan(WEIGHT, -tilt),
    weights(-tilt),
    beam(),
    `</g>`,
  ];
  return { svg: body.join(""), level: isLevel, u };
}
