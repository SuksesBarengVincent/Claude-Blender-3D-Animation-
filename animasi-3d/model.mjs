// The true model behind the sectional ship figure (scripts/anatomy/ship-section/build.mjs).
// One set of numbers drives the hull shape, the floating draft, the tank level, the load line and the flooding.
//
// Scale: 1 unit = 1.33 m of the real ship (a 400 m, 61 m-beam container ship drawn 300 x 46).
// Weights are in "units of water volume" (fresh water, density 1): a body floats where the water it pushes aside
// (the hull's volume below the waterline) equals its weight. Readouts convert to the real ship's tons.

export const L2 = 150; // half length
export const HB = 23; // half beam
export const D = 26; // keel to main deck
export const T_SHIP = 200000; // tons: the loaded ship we talk about in the script

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// the stem rakes forward: at the keel the hull ends 9 units short of the deck's stem head (the bulb sits ahead of it)
export const stemX = (z) => L2 - 9 * (1 - clamp(z / D, 0, 1)) ** 1.35;
// half-breadth of the hull at station x, height z above the keel (bow taper with flare, stern taper with cut-up)
export function halfWidth(x, z) {
  const tb = clamp((x - 48) / (stemX(z) - 48), 0, 1);
  const ts = clamp((-96 - x) / (L2 - 96), 0, 1);
  const zf = clamp(z / D, 0, 1);
  const bow = Math.cos((tb * Math.PI) / 2) ** (0.5 + 1.5 * (1 - zf));
  const stern = 1 - (0.8 * (1 - zf) ** 1.6 + 0.06) * ts ** 1.4;
  return Math.max(0.3, HB * bow * stern);
}
export const keelRise = (x) => 9 * clamp((-104 - x) / (L2 - 104), 0, 1) ** 2; // the stern lifts toward the transom

// the outer half-section at x as (y, z) points from the keel centre round the bilge to the deck edge
export function section(x, n = 16) {
  const R = 6;
  const z0 = keelRise(x);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = i / n;
    let y;
    let z;
    if (a < 0.3) {
      y = (a / 0.3) * (HB - R);
      z = 0;
    } else if (a < 0.6) {
      const th = ((a - 0.3) / 0.3) * (Math.PI / 2);
      y = HB - R + R * Math.sin(th);
      z = R - R * Math.cos(th);
    } else {
      y = HB;
      z = R + ((a - 0.6) / 0.4) * (D - R);
    }
    z = z0 + (z * (D - z0)) / D;
    pts.push([(y * halfWidth(x, z)) / HB, z]);
  }
  return pts;
}

// area of the waterplane (both sides) and volume below a waterline at height h above the keel, by strips
const STRIP = 1;
export function waterplane(h) {
  let a = 0;
  for (let x = -L2; x < L2; x += STRIP) if (h > keelRise(x + STRIP / 2)) a += 2 * halfWidth(x + STRIP / 2, h) * STRIP;
  return a;
}
export function volumeBelow(h) {
  let v = 0;
  const dz = 0.25;
  for (let z = 0; z < h; z += dz) {
    const step = Math.min(dz, h - z); // the last slice is partial, so the volume grows smoothly with h
    v += waterplane(z + step / 2) * step;
  }
  return v + volumeBulb(h);
}
// the bulbous bow: an ellipsoid on the stem, below the waterline
export const BULB = { x: L2 - 2, z: 6.5, a: 11, b: 3.6, c: 4.2 };
function volumeBulb(h) {
  // slice the ellipsoid in z; only the part ahead of the stem adds volume (the rest is inside the hull already)
  let v = 0;
  const dz = 0.25;
  for (let z = BULB.z - BULB.c; z < Math.min(h, BULB.z + BULB.c); z += dz) {
    const q = 1 - ((z - BULB.z) / BULB.c) ** 2;
    if (q > 0) v += Math.PI * BULB.a * Math.sqrt(q) * BULB.b * Math.sqrt(q) * 0.5 * dz;
  }
  return v;
}
// the waterline at which the hull's displaced volume equals a weight (bisection)
export function draftFor(weight) {
  let lo = 0;
  let hi = D;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (volumeBelow(m) < weight) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

// ── the ship's weights ────────────────────────────────────────────────────────
export const DRAFT_FLOAT = 12.2; // as lowered in: the 200,000-ton ship of the script
export const W_FLOAT = volumeBelow(DRAFT_FLOAT);
export const DRAFT_LOAD = 15.0; // the load line (summer mark): no deeper than this
export const W_LOAD = volumeBelow(DRAFT_LOAD);
export const toTons = (w) => (T_SHIP * w) / W_FLOAT; // the ship as lowered weighs 200,000 t
// loading: cargo goes on while the ballast pumps empty the double-bottom tanks; the net gain is W_LOAD - W_FLOAT
export const BALLAST_FULL = 0.7; // tank fill (share of the double bottom) when lowered in
export const BALLAST_LOADED = 0.18;

// ── structure ─────────────────────────────────────────────────────────────────
export const TANK_TOP = 6; // inner bottom (double-bottom tanks under it)
export const BULKHEADS = [-88, -56, -22, 12, 46, 80, 112]; // transverse watertight bulkheads (x)
export const HOLDS = BULKHEADS.slice(0, -1).map((x, i) => [x, BULKHEADS[i + 1]]); // six cargo holds
export const FLOOD_HOLD = HOLDS.length - 1; // hold 1 (the foremost) takes the hole

// flooding: the hold fills to the outside waterline; the ship sinks until the lost buoyancy is made up
export function holdVolume(i, level) {
  const [x0, x1] = HOLDS[i];
  let v = 0;
  for (let x = x0; x < x1; x += STRIP) for (let z = TANK_TOP; z < level; z += 0.25) v += 2 * Math.max(0, halfWidth(x + 0.5, z) - 1) * STRIP * 0.25;
  return v;
}
// sinkage when hold i is open to the sea, starting from draft d0 (fixed point: hold water level = new waterline)
export function floodedDraft(i, d0, weight) {
  let d = d0;
  for (let k = 0; k < 30; k++) d = draftFor(weight + holdVolume(i, d));
  return d;
}

// ── the tank ─────────────────────────────────────────────────────────────────
export const TANK = { x0: -186, x1: 186, y1: 46, floor: 4, top: 62 };
export const WL0 = 30; // still-water level before the ship goes in (world z): ~10 m under the keel when loaded
// the tank is cut on the ship's centreline like the ship, so the water we model is the half behind the cut,
// and the ship we model is its starboard half: both halves halve together, so levels and drafts are unchanged
export const TANK_AREA = (TANK.x1 - TANK.x0) * TANK.y1;
export const levelFor = (displaced) => WL0 + displaced / 2 / TANK_AREA; // half the hull's displacement sits behind the cut
