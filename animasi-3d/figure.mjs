// "Container ship, section": an Anatomy-kit Epic for the ship Short (scripts/ship.md, src/ship/script.ts).
//
// A sectional model of a container ship in a test tank, cut on its centreline like the arcade cabinet with its side
// off: hull, tank and water are all cut on the plane y = 0, and you look into the starboard half. The water's cut face
// is the sea in section, with the hull's profile as its hole, so the waterline is exact.
// Systems: framed hull shell, double bottom with floors and ballast cells, wing tanks, seven watertight bulkheads,
// six holds of containers in section, hatch coamings and covers, deck stacks with lashing bridges, a cut-open main
// engine whose pistons run, turbocharger, shaft line, turning propeller and rudder, ballast pumps and main with valves,
// accommodation and bridge, funnel, radar mast, lifeboat, forecastle with windlass, chain and anchor, bulbous bow,
// and a gantry crane over the tank. One model (model.mjs) drives every number.
//
// Timeline (plan seconds of the Short): lower 18.4-25.6 (cam 1), load 30.4-32.6 (cam 1), flood 39.4-42.4 (cam 2,
// higher, looking down into the holds), still 42.4-44.4 (cam 1). One standalone SVG per video frame:
//   public/ship/section/c1/f####.svg, c2/f####.svg   (frame = round(t * 30) + 1, as the Blender frames)
//   node scripts/anatomy/ship-section/build.mjs [--only=600,700] [--cam=1|2]
// Film version (films/ship): a module that runs in Node (precomputing depth orders, stills) and, bundled, in the film
// page, where FIGURE.frame(t) draws any moment live. Light theme for phones. Exports stateAt, viewAt, camera, KEYS.
import * as M from "./model.mjs";
import * as k from "./kit/iso-kit.mjs";
import * as G from "./kit/lathe.mjs";
import * as A from "./kit/audit.mjs";
import { tubePieces, tubeSvg } from "./kit/tube.mjs";
export { M };

const W = 1080; // frames are drawn straight onto the 9:16 video frame
const H = 1920;
const FPS = 30;
const fr = (t) => Math.round(t * FPS) + 1;
// which camera renders which stretch of the Short (mirrors src/ship/script.ts; 25.6-30.4 is the balance, Fig 1)
const SPANS = {
  1: [[0, 2.4], [4.2, 6.0], [8.6, 11.2], [13.0, 14.6], [18.4, 25.6], [30.4, 35.0], [37.0, 39.4], [42.4, 44.4]],
  2: [[6.0, 8.6], [14.6, 15.8], [39.4, 42.4], [46.8, 50.0]],
  3: [[2.4, 4.2], [11.2, 13.0], [15.8, 18.4], [35.0, 37.0], [44.4, 46.8]],
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, s) => a + (b - a) * s;
const { L2, HB, D, TANK_TOP, BULKHEADS, HOLDS, TANK } = M;

// the whole ship's steel pressed into one solid block: the same weight at 7.85 times the density of water
const STEEL = 7.85;
const BLOCK_V = M.W_FLOAT / STEEL; // both halves of the ship
const BLOCK_S = Math.cbrt(BLOCK_V); // the side of a cube that holds it (the section shows its starboard half)
// the small steel cube of the opening test
const CUBE = { x: 166, y: 9, s: 7 };
// the assemblies, in the order they arrive while the ship builds itself (and their share of its 200,000 t)
const GROUPS = [
  { name: "shell", share: 0.27, from: [0, 0, -46] },
  { name: "bottom", share: 0.07, from: [0, -10, -34] },
  { name: "bulkheads", share: 0.06, from: [0, 0, 52] },
  { name: "engine", share: 0.07, from: [-90, 0, 18] },
  { name: "decks", share: 0.08, from: [0, -6, 48] },
  { name: "superstructure", share: 0.05, from: [0, 0, 70] },
  { name: "bow", share: 0.01, from: [70, 0, 24] },
  { name: "cargo", share: 0.39, from: [0, 0, 84] },
];
const groupOf = (name) => {
  if (/^(hull\.)/.test(name)) return 0;
  if (/^(db\.|ballast\.|pump)/.test(name)) return 1;
  if (/^(bulkhead|wing)/.test(name)) return 2;
  if (/^(engine|uptake|gen\.|shaft|sterntube|prop\.|rudder)/.test(name)) return 3;
  if (/^(deck\.aft|deck\.fcle|deck\.side|coaming|cover)/.test(name)) return 4;
  if (/^(acc\.|mast\.|funnel|lifeboat|davit|bollard\.aft|plimsoll|winch\.aft|rail\.)/.test(name)) return 5;
  if (/^(windlass|chain|hawse|anchor|bollard\.fwd|foremast|bow\.|winch\.fwd)/.test(name)) return 6;
  return 7; // containers, lashing, flood water
};
const ASSEMBLE = (g) => [-0.3 + g * 0.22, 0.4 + g * 0.22]; // when each assembly flies in (ends by 2.0 s)
const REFORM = (g) => [15.95 + g * 0.16, 16.6 + g * 0.16]; // when it flies back out of the block (ends by 17.7 s)
const HANG = M.WL0 + 9; // the keel's height while the ship hangs on the crane before it goes in

// ── the state of the model at plan time t ─────────────────────────────────────
const FLOODED = M.floodedDraft(M.FLOOD_HOLD, M.DRAFT_LOAD, M.W_LOAD);
function stateAt(t) {
  // the ship's draft (negative: hanging clear of the water)
  let draft;
  if (t < 18.2) draft = -(HANG - M.WL0);
  else if (t < 18.9) draft = lerp(-(HANG - M.WL0), 0, smooth(18.2, 18.9, t));
  else if (t < 30) draft = M.DRAFT_FLOAT * smooth(18.9, 22.6, t);
  else if (t < 37.5) draft = lerp(M.DRAFT_FLOAT, M.DRAFT_LOAD, smooth(30.6, 32.3, t));
  else draft = lerp(M.DRAFT_LOAD, FLOODED, smooth(37.9, 42.2, t));
  const displaced = draft > 0 ? M.volumeBelow(draft) : 0;
  // the tank fills while the environment builds; the cube and the sunk block raise it by their own volume
  const fill = smooth(2.5, 3.8, t);
  const cubeZ = (() => {
    const wl0 = M.WL0;
    if (t < 4.35) return null;
    if (t < 4.8) return wl0 + 24 - (24 + CUBE.s * 0) * smooth(4.35, 4.8, t) ** 2; // free fall to the surface
    return lerp(wl0, TANK.floor, smooth(4.8, 6.8, t)); // through the water to the floor
  })();
  const cubeIn = cubeZ !== null && cubeZ < M.WL0 ? Math.min(CUBE.s, M.WL0 - cubeZ) / CUBE.s : 0;
  const blockZ = (() => {
    if (t < 9.5 || t >= 16.6) return null;
    if (t < 13.15) return HANG + D / 2 - BLOCK_S / 2 + 4 * smooth(11.2, 12.2, t); // hangs where the ship was, then lifts
    if (t < 13.6) return lerp(HANG + D / 2 - BLOCK_S / 2 + 4, M.WL0, smooth(13.15, 13.6, t) ** 2);
    return lerp(M.WL0, TANK.floor, smooth(13.6, 14.6, t));
  })();
  const blockIn = blockZ !== null && t >= 13.15 ? Math.min(1, Math.max(0, (M.WL0 - blockZ) / BLOCK_S)) : 0;
  const extra = cubeIn * CUBE.s ** 3 * 0.5 + blockIn * BLOCK_V * 0.5; // their halves behind the cut
  const wl = TANK.floor + (M.levelFor(displaced) - TANK.floor) * fill + extra / M.TANK_AREA;
  const keel = draft < 0 ? HANG : wl - draft;
  // the crane rolls in along its rails, then carries the ship (slings) or the block
  const craneX = lerp(-330, 0, smooth(2.6, 3.7, t));
  const hookSlack = t > 22.6 && t < 30 ? 2.2 * smooth(22.6, 23.4, t) : 0;
  const slings = t > 3.75 && t < 30 && !(t > 8.8 && t < 17.7);
  const ballast = t < 30 ? M.BALLAST_FULL : t < 37.5 ? lerp(M.BALLAST_FULL, M.BALLAST_LOADED, smooth(30.5, 32.4, t)) : M.BALLAST_LOADED;
  const pumping = t > 30.4 && t < 32.5;
  const deckTiers = t < 30.4 ? 3 : 3 + 4 * smooth(30.5, 32.2, t);
  const holeOpen = t > 37.6;
  const floodLevel = t > 37.6 ? TANK_TOP + (draft - TANK_TOP) * smooth(37.8, 42.2, t) : 0;
  const crank = t * Math.PI * 2 * 1.4;
  // assembly: how far each group has arrived (1 = in place), and how far it is gathered into the block (crush)
  const arrive = GROUPS.map((_, g) => {
    if (t < 8.6) return smooth(...ASSEMBLE(g), t);
    if (t < 15.9) return 1;
    return smooth(...REFORM(g), t);
  });
  const crush = t >= 8.6 && t < 15.9 ? smooth(8.75, 9.9, t) : 0; // parts drawn together into the block
  const fromBlock = t >= 15.9 && t < 18; // re-forming: parts fly out of the block instead of from their arrival sides
  const shipFade = t >= 8.6 && t < 15.9 ? 1 - smooth(9.55, 10.05, t) : 1;
  const blockShow = t >= 9.5 && t < 16.6 ? Math.min(smooth(9.5, 10.0, t), 1 - smooth(16.0, 16.6, t)) : 0;
  const builtShare = GROUPS.reduce((a, g, i) => a + g.share * arrive[i], 0);
  const hookLoad = t >= 30.4 && t < 37.2; // the crane loading boxes, then lifting clear at the load line
  const hookLift = smooth(35.1, 36.6, t);
  let readout;
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  if (t < 2.4) readout = `steel ship · ${fmt(builtShare * M.T_SHIP)} t`;
  else if (t < 4.2) readout = `200,000 t of steel · the tank fills`;
  else if (t < 8.6) readout = `steel cube · 7.85 t per m³ · water 1 t`;
  else if (t < 13.15) readout = `the same steel, one block · ${(BLOCK_S * 1.33).toFixed(0)} m a side · 200,000 t`;
  else if (t < 15.9) readout = `200,000 t block · moves only ${fmt(M.toTons(BLOCK_V))} t of water`;
  else if (t < 18.4) readout = `the same steel, a hollow hull · full of air`;
  else if (t < 30) readout = draft <= 0 ? "draft 0.0 m · water moved 0 t" : `draft ${(draft * 1.33).toFixed(1)} m · water moved ${fmt(M.toTons(displaced))} t`;
  else if (t < 32.6) readout = `ballast out · cargo on · draft ${(draft * 1.33).toFixed(1)} m${draft >= M.DRAFT_LOAD - 0.02 ? " = load line" : ""}`;
  else if (t < 37.0) readout = `water at the load line · loading stops`;
  else if (t < 44.4) readout = holeOpen ? `hold 1 open to the sea · draft ${(draft * 1.33).toFixed(1)} m · afloat` : `hold 1 · hull intact`;
  else readout = `at sea · ${fmt(M.toTons(M.W_LOAD))} t of ocean pushed aside`;
  if (t >= 44.4) {
    // repaired and at sea: loaded to her marks, riding the swell
    const seaDraft = M.DRAFT_LOAD;
    const heave = 0.45 * Math.sin(1.3 * t);
    return { t, env: "sea", draft: seaDraft, keel: M.WL0 - seaDraft + heave, wl: M.WL0, hookSlack: 0, ballast: M.BALLAST_LOADED, pumping: false, deckTiers: 7, floodLevel: 0, holeOpen: false, crank: t * Math.PI * 2 * 1.4, readout, craneX: 0, slings: false, cubeZ: null, blockZ: null, arrive: GROUPS.map(() => 1), crush: 0, fromBlock: false, shipFade: 1, blockShow: 0, hookLoad: false, hookLift: 0 };
  }
  return { t, env: "tank", draft, keel, wl, hookSlack, ballast, pumping, deckTiers, floodLevel, holeOpen, crank, readout, craneX, slings, cubeZ, blockZ, arrive, crush, fromBlock, shipFade, blockShow, hookLoad, hookLift };
}

// ── one camera: geometry, settled order, and a frame renderer ────────────────
// one scale for every frame (zoom 1 = the whole tank across the picture), so sizes stay true between shots
const BASE_SCALE = k.fitProjection([[TANK.x0 - 12, -16, -12], [TANK.x1 + 12, -16, -12], [TANK.x0 - 12, TANK.y1 + 16, -12], [TANK.x1 + 12, TANK.y1 + 16, -12]], W, W, { pad: 30, azimuth: -34, elevation: 27 }).scale;
const FOCUS_Y = 930; // where the shot's subject sits on the 9:16 frame: mid-band (the film kit's band is 256-716 CSS px)
const KEYS = new Map(); // settled depth order, cached per 6 degrees of camera angle
export const OPTIONS = { settle: true, log: false };

// ── paint: a material per part, by name (a class on the part's group; THEME turns it into the four shade tones) ──
// Real merchant-ship colours: navy topsides over red antifouling, green decks, blue-grey hatch covers, white
// accommodation, a red funnel with a black top, machinery green, red-oxide primer in the tanks, bronze propeller,
// an orange lifeboat, and boxes in the mix of colours a container ship really carries. Yellow stays the accent.
const PAINT = {
  navy: "#2b4a70", antifoul: "#b8392c", deck: "#6c9273", hatch: "#3f6f8e", white: "#f3f4f2", funnel: "#c63a2c", black: "#2a2d31",
  machine: "#77a08a", primer: "#c98468", bronze: "#c99a3f", orange: "#ef7f1c", steelgrey: "#9aa3ab", windlass: "#4b7a5a",
  c0: "#c4392d", c1: "#2f6db3", c2: "#e57d24", c3: "#1b9a87", c4: "#8a9399", c5: "#7d2a28", c6: "#3f8f4f", c7: "#d9dde0",
};
const shadeOf = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const mix = ch.map((c) => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f));
  return "#" + mix.map((c) => c.toString(16).padStart(2, "0")).join("");
};
export const PAINT_CSS = Object.entries(PAINT).map(([m, c]) =>
  `.mat-${m} .iso-fill{fill:${shadeOf(c, -0.06)}}.mat-${m} .iso-top{fill:${shadeOf(c, 0.16)}}` +
  [-0.34, -0.24, -0.15, -0.06].map((f, i) => `.mat-${m} .iso-shade[data-shade="${i}"]{fill:${shadeOf(c, f)}}`).join("") +
  `.mat-${m} .iso-solid[data-seamless]>.iso-shade{stroke:none}`).join("\n");
function matOf(name) {
  if (/^hull\.shell/.test(name)) return ""; // painted per slice (red below the boot line, navy above)
  if (/^hull\.(bulb|thruster)/.test(name)) return "antifoul";
  if (/^hull\.stem/.test(name)) return "navy";
  if (/^(hold|deck)\.stack\.(\d+)/.test(name)) return `c${(Number(name.match(/\.(\d+)/)[1]) * 3 + (name.startsWith("hold") ? 1 : 0)) % 8}`;
  if (/^(deck\.|bow\.bulwark)/.test(name)) return "deck";
  if (/^(cover|coaming)/.test(name)) return "hatch";
  if (/^db\.top/.test(name)) return "primer";
  if (/^(acc\.block|acc\.roof|acc\.bridge|mast\.|davit)/.test(name)) return "white";
  if (/^funnel\.pipe/.test(name)) return "black";
  if (/^funnel/.test(name)) return "funnel";
  if (/^lifeboat/.test(name)) return "orange";
  if (/^(engine\.(bed|crankcase|frame|block|cover)|gen\.|pump\.\d)/.test(name)) return "machine";
  if (/^prop\./.test(name)) return "bronze";
  if (/^rudder/.test(name)) return "antifoul";
  if (/^(windlass|winch|bollard)/.test(name)) return "windlass";
  if (/^anchor|^chain/.test(name)) return "black";
  if (/^(hold|deck)\.stack\.(\d+)/.test(name)) return `c${(Number(name.match(/\.(\d+)/)[1]) * 3 + (name.startsWith("hold") ? 1 : 0)) % 8}`;
  if (/^lash\./.test(name)) return "steelgrey";
  return "";
}
// keys.json (written by frames.mjs) -> KEYS, for the page
export function loadKeys(obj) {
  for (const [b, list] of Object.entries(obj)) KEYS.set(b, new Map(list));
}
export function dumpKeys() {
  return Object.fromEntries([...KEYS].map(([b, m]) => [b, [...m].map(([n, v]) => [n, +v.toFixed(3)])]));
}
function camera(view) {
  const T_BUILD = Date.now();
  const { az: azimuth, el: elevation } = view;
  const unit = { origin: [0, 0], scale: BASE_SCALE * view.zoom, azimuth, elevation };
  const f0 = k.iso(view.focus, unit);
  const P = { ...unit, origin: [W / 2 - f0[0], FOCUS_Y - f0[1]] };
  const P_SETTLE = { origin: [W / 2, H / 2], scale: BASE_SCALE * 0.5, azimuth, elevation }; // depth order doesn't depend on zoom; half scale settles 4x faster
  const V = G.viewOf(P);
  const at = (p) => k.iso(p, P);
  const S = (paths, style) => k.solidSvg(paths, style);
  const Ln = (d, style) => k.lineSvg(d, style);
  const Dots = (pts, style) => k.dotsSvg(pts, style);
  const path3 = (pts, closed = false) => k.pathOf(pts.map(at), closed);
  const signed = (poly) => poly.reduce((a, [x, y], i) => { const [x2, y2] = poly[(i + 1) % poly.length]; return a + x * y2 - x2 * y; }, 0);
  const screenOriented = (pts) => (signed(pts) < 0 ? [...pts].reverse() : pts);
  function runsOf(flags, want) {
    const n = flags.length;
    const runs = [];
    const start = flags.findIndex((f, i) => f !== flags[(i + n - 1) % n]);
    if (start < 0) return flags[0] === want ? [Array.from({ length: n + 1 }, (_, i) => i % n)] : [];
    let run = null;
    for (let s = 0; s < n; s++) {
      const i = (start + s) % n;
      if (flags[i] === want) { if (!run) run = [i]; run.push((i + 1) % n); } else if (run) { runs.push(run); run = null; }
    }
    if (run) runs.push(run);
    return runs;
  }
  // a prism of any polygon in the frame's (u, v) plane, extruded along F.a, with the kit's facet tones
  function prismPaths(F, poly, s0, s1) {
    const ring = signed(poly) > 0 ? poly : [...poly].reverse();
    const n = ring.length;
    const W3 = (s, [x, y]) => [F.o[0] + F.a[0] * s + F.u[0] * x + F.v[0] * y, F.o[1] + F.a[1] * s + F.u[1] * x + F.v[1] * y, F.o[2] + F.a[2] * s + F.u[2] * x + F.v[2] * y];
    const capNear = G.dot3(F.a, V) > 0;
    const [nearS, farS] = capNear ? [s1, s0] : [s0, s1];
    const near = ring.map((p) => at(W3(nearS, p)));
    const far = ring.map((p) => at(W3(farS, p)));
    const normals = ring.map(([x0, y0], i) => { const [x1, y1] = ring[(i + 1) % n]; return G.unit3(G.add3(G.mul3(F.u, y1 - y0), G.mul3(F.v, -(x1 - x0)))); });
    const facing = normals.map((m) => G.dot3(m, V) > 1e-9);
    const outline = [];
    const crease = [];
    for (const run of runsOf(facing, false)) outline.push(k.pathOf(run.map((i) => near[i])));
    for (const run of runsOf(facing, true)) { crease.push(k.pathOf(run.map((i) => near[i]))); outline.push(k.pathOf(run.map((i) => far[i]))); }
    for (let i = 0; i < n; i++) if (facing[(i + n - 1) % n] !== facing[i]) outline.push(k.pathOf([near[i], far[i]]));
    const parts = [k.pathOf(screenOriented(near), true), k.pathOf(screenOriented(far), true)];
    const buckets = [[], [], [], [], []];
    for (let i = 0; i < n; i++) {
      if (!facing[i]) continue;
      const quad = screenOriented([near[i], near[(i + 1) % n], far[(i + 1) % n], far[i]]);
      parts.push(k.pathOf(quad, true));
      buckets[G.toneOf(normals[i], P)].push(k.pathOf(quad, true));
    }
    buckets[G.toneOf(capNear ? F.a : G.mul3(F.a, -1), P)].push(k.pathOf(screenOriented(near), true));
    return { fill: parts.join(""), outline: outline.join(""), crease: crease.join(""), top: buckets[4].join(""), shades: buckets.slice(0, 4).map((b) => b.join("")) };
  }
  const XF = G.frameOf([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]); // along the ship; poly in (y, z)
  const YF = G.frameOf([0, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1]); // across the ship; poly in (x, z)
  const ZF = G.frameOf([0, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

  // ── the recorder: every ship part, settled into true depth order at rest ──
  const R = A.recorder(P);
  const DYN = new Map();
  const META = new Map(); // item -> { at, g }: where it sits and which assembly it belongs to
  function put(name, ref, svg, shapes, { bias = 0, dyn } = {}) {
    // paint: each part's material class recolours the kit's four shade tones (the names, and so the settled order, stay)
    const mat = matOf(name);
    const paint = (s) => (mat && s ? `<g class="mat-${mat}">${s}</g>` : s);
    const item = R.put({ name: R.nameFor(name), at: ref, bias, svg: typeof svg === "string" ? paint(svg) : "", shapes, piece: "ship" });
    if (dyn) DYN.set(item, (st) => paint(dyn(st)));
    META.set(item, { at: ref, g: groupOf(name) });
    return item;
  }
  const prism = (name, F, poly, s0, s1, style = {}, { inner = "", extra = "", bias = 0, dyn } = {}) => {
    const shape = R.solid(A.prism(F, poly, s0, s1, { name }));
    const cu = poly.reduce((a, p) => a + p[0], 0) / poly.length;
    const cv = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    const c = G.add3(G.add3(G.add3(F.o, G.mul3(F.a, (s0 + s1) / 2)), G.mul3(F.u, cu)), G.mul3(F.v, cv));
    return put(name, c, S(prismPaths(F, poly, s0, s1), { tone: "mid", ...style, inner }) + extra, [shape], { bias, dyn });
  };
  const box = (name, [x0, y0, z0], [x1, y1, z1], style = {}, { r = 0.3, steps = 2, bevel = 0, inner = "", extra = "", bias = 0 } = {}) => {
    const plan = { x: x0, y: y0, w: x1 - x0, d: y1 - y0, r };
    const shape = R.solid(A.slab(plan, z0, z1 - z0, { name }, steps));
    return put(name, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], S(k.slabOf(plan, z0, z1 - z0, P, steps, bevel), { tone: "mid", ...style, inner }) + extra, [shape], { bias });
  };
  const turned = (name, F, profile, style = {}, { extra = "", bias = 0, steps } = {}) => {
    const shape = R.solid(A.solid(F, profile, { name }));
    const mid = (profile[0][0] + profile[profile.length - 1][0]) / 2;
    return put(name, G.add3(F.o, G.mul3(F.a, mid)), S(G.solidOf(profile, F, P, steps ? { steps } : {}), { tone: "mid", ...style }) + extra, [shape], { bias });
  };
  const cyl = (name, cx, cy, r, z, h, style = {}, opts = {}) => {
    const shape = R.solid(A.cylinder(cx, cy, r, z, h, { name }));
    return put(name, [cx, cy, z + h / 2], S(k.cylinder(cx, cy, r, z, h, P, opts.steps ?? 20, opts.bevel ?? 0), { tone: "mid", ...style, inner: opts.inner ?? "" }) + (opts.extra ?? ""), [shape], { bias: opts.bias ?? 0 });
  };

  // ── hull shell: station slices, each a half-section shell with a web frame on every other station ──
  const T = 1.0; // plating
  const BOOT = 7.5; // top of the red antifouling (the boot line), above the keel
  // a polygon (y, z) cut by the horizontal line z = zc, keeping the part below (or above) it (Sutherland-Hodgman)
  const clipZ = (poly, zc, below) => {
    const inside = ([, z]) => (below ? z <= zc : z >= zc);
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (inside(a)) out.push(a);
      if (inside(a) !== inside(b)) { const f = (zc - a[1]) / (b[1] - a[1]); out.push([a[0] + f * (b[0] - a[0]), zc]); }
    }
    return out;
  };
  const shellPoly = (x) => {
    const out = M.section(x);
    const inn = out.map(([y, z], i) => {
      const a = i / (out.length - 1);
      return a < 0.3 ? [y, z + T] : a < 0.6 ? [Math.max(0, y - T * 0.7), z + T * 0.7] : [Math.max(0, y - T), z];
    });
    return [...out, ...inn.reverse()];
  };
  const STEP = 6;
  const STATIONS = [];
  for (let x = -L2; x < L2 - 0.01; x += STEP) STATIONS.push([x, Math.min(L2, x + STEP)]);
  const CUT = []; // cut-edge polylines on the plane y = 0 (lit)
  STATIONS.forEach(([x0, x1], i) => {
    const xm = (x0 + x1) / 2;
    // plate strakes: welded seams along the inside of the side shell, slice edge to slice edge
    const strakes = [9, 15, 21].filter((z) => z > M.keelRise(x0) + 2 && z > M.keelRise(x1) + 2 && M.halfWidth(x0, z) > 2.5 && M.halfWidth(x1, z) > 2.5)
      .map((z) => path3([[x0, M.halfWidth(x0, z) - T, z], [x1, M.halfWidth(x1, z) - T, z]])).join("");
    // the shell is painted like a real hull: red antifouling below the boot line, navy topsides above (one item,
    // one recorded shape; only its drawing is split at the boot line)
    {
      const poly = shellPoly(xm);
      const name = `hull.shell.${i}`;
      const shape = R.solid(A.prism(XF, poly, x0, x1, { name }));
      const lo = clipZ(poly, BOOT, true);
      const hi = clipZ(poly, BOOT, false);
      const svgLo = lo.length > 2 ? `<g class="mat-antifoul">${S(prismPaths(XF, lo, x0, x1), { tone: "mid", crease: "none" })}</g>` : "";
      const svgHi = hi.length > 2 ? `<g class="mat-navy">${S(prismPaths(XF, hi, x0, x1), { tone: "mid", crease: "none", inner: strakes ? Ln(strakes, { tone: "faint" }) : "" })}</g>` : "";
      put(name, [xm, HB / 2, D / 2], svgLo + svgHi, [shape]);
    }
    if (i % 2 === 0 && x0 > -L2 + 4 && x0 < L2 - 8) {
      // web frame (rib): an inner band along the shell from the tank top (or keel) up to the deck
      const out = M.section(x0).filter(([, z]) => z >= (x0 > -88 && x0 < 112 ? TANK_TOP : M.keelRise(x0) + 1));
      const web = 1.8;
      const a = out.map(([y, z]) => [Math.max(0, y - T), z]);
      const b = out.map(([y, z]) => [Math.max(0, y - T - web), z]).reverse();
      if (a.length > 2) prism(`hull.frame.${i}`, XF, [...a, ...b], x0 - 0.25, x0 + 0.25, { tone: "lo", crease: "none" }, { bias: 0.05 });
    }
  });
  // the cut through the keel plate and the stem/transom, as one lit outline at y = 0
  const keelLine = STATIONS.map(([x0]) => [Math.min(x0, M.stemX(0)), 0, M.keelRise(x0)]).concat([[M.stemX(0), 0, 0]]);
  CUT.push(path3(keelLine));
  // the raked stem: its cut runs from the forefoot up and forward to the stem head
  const STEM = Array.from({ length: 14 }, (_, i) => { const z = (i / 13) * D; return [M.stemX(z), 0, z]; }).concat([[L2, 0, D + 3]]);
  CUT.push(path3(STEM));
  CUT.push(path3([[-L2, 0, M.keelRise(-L2)], [-L2, 0, D]]));
  // stem bar, in short pieces that follow the rake
  for (let i = 0; i < 13; i++) {
    const za = (i / 13) * D;
    const zb = ((i + 1) / 13) * D + (i === 12 ? 3 : 0);
    const xm = M.stemX((za + zb) / 2);
    prism(`hull.stem.${i}`, XF, rect(0, 0.9, za, zb), xm - 1.2, xm, { tone: "hi", crease: "none" });
  }
  // bow thruster: a transverse tunnel through the forefoot (its section ring on the cut, its far mouth on the shell)
  const BT = { x: 134, z: 6.2, r: 2.1 };
  turned("hull.thruster", G.frameOf([BT.x, 0, BT.z], [0, 1, 0], [1, 0, 0], [0, 0, 1]), [[0, 0], [0, BT.r], [M.halfWidth(BT.x, BT.z) - 0.4, BT.r], [M.halfWidth(BT.x, BT.z) - 0.4, 0]], { tone: "lo" }, { bias: 0.2 });
  CUT.push(path3(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [BT.x + BT.r * Math.cos(a), 0, BT.z + BT.r * Math.sin(a)]; })));

  // bulbous bow: half an ellipsoid (y >= 0) in slices
  {
    const B = M.BULB;
    for (let s = -B.a; s < B.a; s += 2.2) {
      const xm = B.x + s + 1.1;
      const q = 1 - ((s + 1.1) / B.a) ** 2;
      if (q <= 0.02) continue;
      const ry = B.b * Math.sqrt(q);
      const rz = B.c * Math.sqrt(q);
      const poly = Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [ry * Math.cos(a), B.z + rz * Math.sin(a)]; });
      prism(`hull.bulb.${s.toFixed(0)}`, XF, poly, B.x + s, B.x + s + 2.2, { tone: "mid", crease: "none" });
    }
    CUT.push(path3(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [B.x + B.a * Math.cos(a), 0, B.z + B.c * Math.sin(a)]; }).filter(([x]) => x > L2 - 3)));
  }

  // ── double bottom: tank top, floors with lightening holes, the ballast cells (water drawn per frame) ──
  const DB_X = [-88, 112];
  const floorsAt = [];
  for (let x = DB_X[0] + 6; x < DB_X[1] - 2; x += 12) floorsAt.push(x);
  const hwAt = (x, z) => M.halfWidth(x, z) - T;
  for (let x = DB_X[0]; x < DB_X[1] - 0.01; x += STEP) {
    const x1 = Math.min(DB_X[1], x + STEP);
    prism(`db.top.${x}`, XF, rect(0, hwAt((x + x1) / 2, TANK_TOP) - 0.6, TANK_TOP, TANK_TOP + 0.8), x, x1, { tone: "mid", crease: "none" });
  }
  CUT.push(path3([[DB_X[0], 0, TANK_TOP + 0.8], [DB_X[1], 0, TANK_TOP + 0.8]]));
  for (const x of floorsAt) {
    const hw = hwAt(x, TANK_TOP * 0.5) - 0.6;
    const F = G.frameOf([x, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    const holes = [hw * 0.3, hw * 0.62].map((yc) => k.pathOf(Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return at([x + 0.3, yc + 2.1 * Math.cos(a), TANK_TOP / 2 + 1.5 * Math.sin(a)]); }), true)).join("");
    prism(`db.floor.${x}`, XF, rect(0, hw, T, TANK_TOP), x - 0.3, x + 0.3, { tone: "lo", crease: "none" }, { extra: Ln(holes, { tone: "faint" }) });
    void F;
  }
  // ballast cells between floors (dynamic fill), one per bay of the double bottom
  const cells = [];
  const cellEdges = [DB_X[0], ...floorsAt, DB_X[1]];
  for (let i = 0; i < cellEdges.length - 1; i++) {
    const x0 = cellEdges[i] + 0.35;
    const x1 = cellEdges[i + 1] - 0.35;
    const hw = hwAt((x0 + x1) / 2, TANK_TOP * 0.5) - 0.7;
    const name = `db.ballast.${i}`;
    const fullPoly = rect(0.05, hw, T + 0.05, TANK_TOP - 0.05);
    const shape = R.solid(A.prism(XF, fullPoly, x0, x1, { name }));
    cells.push({ x0, x1, hw });
    put(name, [(x0 + x1) / 2, hw / 2, T + 1], "", [shape], {
      bias: -0.05,
      dyn: (st) => {
        const flooded = st.t > 39 && i >= cellEdges.length - 4 ? 0 : 0;
        const fill = st.ballast + flooded;
        const top = T + 0.05 + (TANK_TOP - T - 0.1) * fill;
        return `<g class="wt">${S(prismPaths(XF, rect(0.05, hw, T + 0.05, top), x0, x1), { tone: "hi", crease: "none" })}</g>`;
      },
    });
  }

  // ── ballast main: pumps in the engine room, a pipe through the floors, a valve at every hold ──
  const PIPE_Y = 3.4;
  const PIPE_Z = 3.2;
  const PIPE_R = 0.75;
  const mainRoute = [[-95, PIPE_Y, PIPE_Z], [104, PIPE_Y, PIPE_Z]];
  const total = 199;
  const gaps = floorsAt.map((x) => [x - (-95) - 0.55, x - (-95) + 0.55]);
  const pipeChunks = tubePieces(mainRoute, PIPE_R, P, { maxLength: 12, gaps, spacing: 1.2 });
  pipeChunks.forEach((piece, i) => {
    const name = `ballast.main.${i}`;
    put(name, piece.mid, "", [A.tube(piece.points, piece.radii, { name })], {
      bias: 0.1,
      dyn: (st) => tubeSvg(piece, { tone: "hi" }) + (st.pumping ? Ln(path3(piece.points), { tone: "blue" }).replace('d="', `style="stroke-dasharray:1.4 2.2;stroke-dashoffset:${(-st.t * 40).toFixed(1)};stroke-width:1.1" d="`) : ""),
    });
  });
  // collars where the main passes each floor
  for (const x of floorsAt) {
    const F = G.frameOf([x, PIPE_Y, PIPE_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    turned(`ballast.collar.${x}`, F, [[-0.55, PIPE_R * 1.7], [0.55, PIPE_R * 1.7]], { tone: "mid" }, { bias: 0.15 });
  }
  // a valve body and handwheel stem per hold, and a branch rising to the tank top
  HOLDS.forEach(([x0, x1], i) => {
    const xv = (x0 + x1) / 2 + 3;
    if (floorsAt.some((f) => Math.abs(f - xv) < 2)) return;
    const F = G.frameOf([xv, PIPE_Y, PIPE_Z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    turned(`ballast.valve.${i}`, F, [[-1.3, 0], [-1.3, 1.2], [-0.9, 1.6, 1], [0, 1.9, 1], [0.9, 1.6, 1], [1.3, 1.2], [1.3, 0]], { tone: "mid" }, { bias: 0.2 });
    cyl(`ballast.stem.${i}`, xv, PIPE_Y, 0.25, PIPE_Z + 1.7, TANK_TOP - PIPE_Z - 1.7, { tone: "lo" }, { bias: 0.2 });
  });
  // pumps standing in the engine room
  for (const [i, y] of [[0, 5], [1, 10]]) {
    const F = G.frameOf([-97, y, T], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    turned(`pump.${i}`, F, [[0, 0], [0, 2.4], [0.8, 2.4], [0.8, 1.9], [3.2, 1.9, 1], [4.4, 1.5], [4.4, 1.0], [7.2, 1.0], [7.2, 1.4], [8, 1.4], [8, 0]], { tone: "mid" });
  }
  const pumpPipe = G.fillet([[-97, 10, 2.2], [-97, 7.5, 2.2], [-97, PIPE_Y + 1.4, PIPE_Z], [-95.2, PIPE_Y, PIPE_Z]], 1.8, 7, { P, tube: 0.5 });
  tubePieces(pumpPipe, 0.5, P, { maxLength: 8 }).forEach((piece, i) => put(`pump.pipe.${i}`, piece.mid, tubeSvg(piece, { tone: "mid" }), [A.tube(piece.points, piece.radii, { name: `pump.pipe.${i}` })], { bias: 0.1 }));

  // ── wing tanks (inner side shell) and bulkheads with stiffeners ──
  const WING = HB - 5;
  for (const [x0, x1] of HOLDS) {
    for (let x = x0 + 0.6; x < x1 - 0.6 - 0.01; x += STEP) {
      const xb = Math.min(x1 - 0.6, x + STEP);
      const wy = Math.min(WING, hwAt((x + xb) / 2, TANK_TOP) - 3);
      prism(`wing.${x.toFixed(0)}`, XF, rect(wy, wy + 0.6, TANK_TOP + 0.8, D), x, xb, { tone: "lo", crease: "none" }, { bias: -0.1 });
    }
  }
  BULKHEADS.forEach((x, i) => {
    const zb = i === 0 ? T : TANK_TOP + 0.8;
    const pts = M.section(x).filter(([, z]) => z >= zb).map(([y, z]) => [Math.max(0, y - T), z]);
    const poly = [[0, zb], ...pts, [0, D]];
    const face = x + 0.6;
    const stiff = [];
    for (let y = 3; y < (pts[pts.length - 1]?.[0] ?? 0) - 1; y += 3.2) stiff.push(path3([[face, y, zb], [face, y, D]]));
    const levels = [zb + (D - zb) * 0.33, zb + (D - zb) * 0.66].map((z) => path3([[face, 0, z], [face, M.halfWidth(x, z) - T, z]]));
    prism(`bulkhead.${i}`, XF, poly, x - 0.6, x + 0.6, { tone: "hi", crease: "none" }, { inner: Ln(stiff.join(""), { tone: "lo" }) + Ln(levels.join(""), { tone: "faint" }) });
    CUT.push(path3([[x - 0.6, 0, zb], [x - 0.6, 0, D], [x + 0.6, 0, D], [x + 0.6, 0, zb]]));
  });

  // ── decks, coamings, hatch covers ──
  const DECK_T = 0.8;
  const deckStrip = (name, x0, x1, y0f, z0, zt = DECK_T, style = { tone: "mid" }) => {
    for (let x = x0; x < x1 - 0.01; x += STEP) {
      const xb = Math.min(x1, x + STEP);
      const hw = M.halfWidth((x + xb) / 2, D) - 0.2;
      const y0 = typeof y0f === "function" ? y0f(x) : y0f;
      if (hw - y0 < 0.6) continue;
      prism(`${name}.${x.toFixed(0)}`, XF, rect(y0, hw, z0, z0 + zt), x, xb, { ...style, crease: "none" });
    }
  };
  deckStrip("deck.aft", -L2 + 2, -88, 0, D);
  deckStrip("deck.fcle", 112, L2 - 1.2, 0, D + 2.4);
  prism("deck.fcle.front", XF, rect(0, M.halfWidth(112, D) - 0.2, D, D + 2.4), 112, 112.8, { tone: "mid" });
  CUT.push(path3([[-L2, 0, D], [-88, 0, D]]), path3([[112, 0, D + 2.4 + DECK_T], [L2 - 1.2, 0, D + 2.4 + DECK_T]]));
  const COAM_Y = WING - 1.5; // hatch opening width (half)
  const covers = [];
  HOLDS.forEach(([x0, x1], i) => {
    // side deck outboard of the hatch and cross decks over the bulkheads
    deckStrip(`deck.side.${i}`, x0, x1, COAM_Y + 0.8, D);
    const cx0 = x0 + 1.6;
    const cx1 = x1 - 1.6;
    const hw = Math.min(COAM_Y, M.halfWidth((cx0 + cx1) / 2, D) - 3);
    prism(`coaming.side.${i}`, XF, rect(hw, hw + 0.8, D, D + 3), cx0, cx1, { tone: "mid" });
    prism(`coaming.end.${i}a`, XF, rect(0, hw + 0.8, D, D + 3), cx0, cx0 + 0.8, { tone: "mid" });
    prism(`coaming.end.${i}b`, XF, rect(0, hw + 0.8, D, D + 3), cx1 - 0.8, cx1, { tone: "mid" });
    // three hatch-cover panels
    const pw = (cx1 - cx0) / 3;
    for (let p = 0; p < 3; p++) {
      const a = cx0 + p * pw + 0.15;
      const b = cx0 + (p + 1) * pw - 0.15;
      const ribs = [0.33, 0.66].map((f) => path3([[b, hw * f, D + 3], [b, hw * f, D + 4.2]])).join("");
      // cleats along the cover's outboard edge, where it is dogged down to the coaming
      const cleats = Array.from({ length: 4 }, (_, c) => at([a + ((c + 0.5) * (b - a)) / 4, hw + 0.4, D + 3.6]));
      prism(`cover.${i}.${p}`, XF, rect(0, hw + 0.4, D + 3, D + 4.2), a, b, { tone: "mid" }, { inner: Ln(ribs, { tone: "faint" }), extra: Dots(cleats, { size: 0.45, tone: "hi" }) });
    }
    CUT.push(path3([[cx0, 0, D], [cx0, 0, D + 4.2], [cx1, 0, D + 4.2], [cx1, 0, D]]));
    covers.push({ cx0, cx1, hw });
  });

  // ── containers: in the holds (section faces show every box) and on deck (tiers grow while loading) ──
  const CW = 1.85; // a box's width on the plan (2.44 m), height 2.6 m = 1.95, 40 ft = 9.2
  const CH = 1.95;
  const CL = 9.2;
  const grid = (x0, x1, y1, z0, tiers, yRows) => {
    const g = [];
    for (let k2 = 1; k2 < tiers; k2++) g.push(path3([[x0, 0, z0 + k2 * CH], [x1, 0, z0 + k2 * CH]])); // tiers on the cut face
    for (let r = 1; r < yRows; r++) g.push(path3([[x1, r * CW, z0], [x1, r * CW, z0 + tiers * CH]])); // rows on the end face
    for (let k2 = 1; k2 < tiers; k2++) g.push(path3([[x1, 0, z0 + k2 * CH], [x1, y1, z0 + k2 * CH]]));
    for (let r = 1; r < yRows; r++) g.push(path3([[x0, r * CW, z0 + tiers * CH], [x1, r * CW, z0 + tiers * CH]])); // rows on the top
    // corner castings: dots at the box corners on the cut face
    const dots = [];
    for (let k2 = 0; k2 <= tiers; k2++) dots.push(at([x0 + 0.3, 0, z0 + k2 * CH]), at([x1 - 0.3, 0, z0 + k2 * CH]));
    return Ln(g.join(""), { tone: "lo" }) + Dots(dots, { size: 0.35, tone: "lo" });
  };
  const bays = [];
  HOLDS.forEach(([x0, x1], i) => {
    const n = Math.floor((x1 - x0 - 3) / (CL + 0.8));
    const span = n * (CL + 0.8) - 0.8;
    const start = (x0 + x1) / 2 - span / 2;
    for (let b = 0; b < n; b++) bays.push({ hold: i, x0: start + b * (CL + 0.8), x1: start + b * (CL + 0.8) + CL });
  });
  bays.forEach((b, j) => {
    const cov = covers[b.hold];
    const rows = Math.max(3, Math.floor((Math.min(cov.hw, M.halfWidth((b.x0 + b.x1) / 2, TANK_TOP + 2) - 6) - 0.2) / CW));
    const y1 = rows * CW;
    const tiers = 9;
    const z0 = TANK_TOP + 0.8;
    prism(`hold.stack.${j}`, XF, rect(0, y1, z0, z0 + tiers * CH), b.x0, b.x1, { tone: "mid", crease: "none" }, { inner: grid(b.x0, b.x1, y1, z0, tiers, rows) });
    // cell guides: angle bars at the bay ends, up to the coaming
    // deck stack (dynamic tiers)
    const dz0 = D + 4.2;
    const drows = Math.max(3, Math.floor((cov.hw + 0.4) / CW));
    const dy1 = drows * CW;
    const name = `deck.stack.${j}`;
    const env = R.solid(A.prism(XF, rect(0, dy1, dz0, dz0 + 7 * CH), b.x0, b.x1, { name }));
    put(name, [(b.x0 + b.x1) / 2, dy1 / 2, dz0 + 3 * CH], "", [env], {
      dyn: (st) => {
        const full = Math.floor(st.deckTiers + 1e-6);
        const part = st.deckTiers - full;
        // a tier arrives box by box along the bay: the stack grows by whole tiers plus the boxes already placed
        const tiers = Math.min(7, full + (part > 0.5 + (j % 3) * 0.12 ? 1 : 0));
        return S(prismPaths(XF, rect(0, dy1, dz0, dz0 + tiers * CH), b.x0, b.x1), { tone: "mid", crease: "none", inner: grid(b.x0, b.x1, dy1, dz0, tiers, drows) });
      },
    });
  });
  // lashing bridges between the deck bays of a hold
  bays.forEach((b, j) => {
    const nb = bays[j + 1];
    if (!nb || nb.hold !== b.hold) return;
    const xm = (b.x1 + nb.x0) / 2;
    const cov = covers[b.hold];
    const zb = D + 4.2;
    // lashing rods: from the bridge's platform edge down to the corner castings of the boxes either side
    const rods = [];
    const rodEnds = [];
    for (let r = 1; r * CW < cov.hw; r += 2) {
      const y = r * CW;
      for (const [xf, xt] of [[xm - 0.35, b.x1], [xm + 0.35, nb.x0]]) {
        rods.push(path3([[xf, y, zb + 2 * CH], [xt, y, zb + CH]]));
        rodEnds.push(at([xt, y, zb + CH]));
      }
    }
    prism(`lash.deck.${j}`, XF, rect(0, cov.hw + 0.4, zb + 2 * CH, zb + 2 * CH + 0.4), xm - 0.35, xm + 0.35, { tone: "lo" }, { extra: Ln(rods.join(""), { tone: "lo" }) + Dots(rodEnds, { size: 0.4, tone: "mid" }) });
    for (const y of [cov.hw * 0.3, cov.hw * 0.75]) box(`lash.post.${j}`, [xm - 0.3, y - 0.3, zb], [xm + 0.3, y + 0.3, zb + 2 * CH], { tone: "lo", crease: "none" });
  });

  // ── engine room: main engine cut open on the centreline (pistons drawn per frame), turbo, shaft, propeller ──
  const ENG = { x0: -127, x1: -99, n: 6 };
  const pitch = (ENG.x1 - ENG.x0) / ENG.n;
  prism("engine.bed", XF, rect(0, 8.5, T, 3.2), ENG.x0 - 2, ENG.x1 + 1, { tone: "lo" });
  // crankcase: the cylinder pitch shows as seams across its top, edge to edge (its far side faces away)
  prism("engine.crankcase", XF, rect(0, 8, 3.2, 10.5), ENG.x0, ENG.x1, { tone: "mid" }, { inner: Ln(Array.from({ length: ENG.n - 1 }, (_, i) => path3([[ENG.x0 + (i + 1) * pitch, 6.6, 10.5], [ENG.x0 + (i + 1) * pitch, 8, 10.5]])).join(""), { tone: "faint" }) });
  prism("engine.frame", XF, rect(0, 6.6, 10.5, 16.5), ENG.x0 + 0.5, ENG.x1 - 0.5, { tone: "mid" });
  prism("engine.block", XF, rect(0, 5.4, 16.5, 22.5), ENG.x0 + 0.8, ENG.x1 - 0.8, { tone: "hi" });
  const ENGSEC = { z0: 3.2, z1: 22.5 };
  // the cut face of the engine: bores, liners, crank throws, pistons and rods (drawn over the block's cut face)
  const engineFace = (st) => {
    const out = [];
    for (let c = 0; c < ENG.n; c++) {
      const xc = ENG.x0 + (c + 0.5) * pitch;
      const bw = pitch * 0.62;
      const ph = st.crank + (c * Math.PI * 2 * 5) / ENG.n; // firing order spreads the throws
      const crankZ = 6.8;
      const throwR = 1.6;
      const pin = [xc + throwR * Math.sin(ph), crankZ + throwR * Math.cos(ph)];
      const rod = 7.2;
      const pistonZ = pin[1] + Math.sqrt(rod * rod - (pin[0] - xc) ** 2);
      // liner (bore) on the cut face
      // the bore runs from the frame's seam (10.5) to the block's top (22.5), so its walls end on real edges
      out.push(`<path class="iso-fill" style="fill:#0b1322" d="${path3([[xc - bw / 2, -0.01, 10.5], [xc + bw / 2, -0.01, 10.5], [xc + bw / 2, -0.01, 22.5], [xc - bw / 2, -0.01, 22.5]], true)}"/>`);
      out.push(Ln(path3([[xc - bw / 2, -0.02, 10.5], [xc - bw / 2, -0.02, 22.5]]) + path3([[xc + bw / 2, -0.02, 10.5], [xc + bw / 2, -0.02, 22.5]]) + path3([[xc - bw / 2, -0.02, 10.5], [xc + bw / 2, -0.02, 10.5]]), { tone: "mid" }));
      // piston crown and skirt
      const p0 = pistonZ;
      out.push(`<g class="iso-solid" data-lit=""><path class="iso-fill" style="fill:#2a2b20" d="${path3([[xc - bw / 2 + 0.2, -0.03, p0], [xc + bw / 2 - 0.2, -0.03, p0], [xc + bw / 2 - 0.2, -0.03, p0 + 2.4], [xc - bw / 2 + 0.2, -0.03, p0 + 2.4]], true)}"/></g>`);
      out.push(Ln(path3([[xc - bw / 2 + 0.2, -0.03, p0], [xc + bw / 2 - 0.2, -0.03, p0], [xc + bw / 2 - 0.2, -0.03, p0 + 2.4], [xc - bw / 2 + 0.2, -0.03, p0 + 2.4]], true), { tone: "lit" }));
      out.push(Ln(path3([[xc - bw / 2 + 0.2, -0.03, p0 + 1.8], [xc + bw / 2 - 0.2, -0.03, p0 + 1.8]]), { tone: "lo" }));
      // connecting rod and crank pin
      out.push(Ln(path3([[xc, -0.03, p0], [pin[0], -0.03, pin[1]]]), { tone: "hi" }).replace("<path", '<path style="stroke-width:1.6"'));
      out.push(Ln(path3(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [xc + throwR * Math.sin(a), -0.03, crankZ + throwR * Math.cos(a)]; }), true), { tone: "faint" }));
      out.push(Dots([at([pin[0], -0.03, pin[1]]), at([xc, -0.03, crankZ])], { size: 0.8, tone: "hi" }));
    }
    // crankshaft centreline, ending on the main bearings at both ends
    out.push(Ln(path3([[ENG.x0 + 0.3, -0.03, 6.8], [ENG.x1 - 0.3, -0.03, 6.8]]), { tone: "mid" }));
    out.push(Dots([at([ENG.x0 + 0.3, -0.03, 6.8]), at([ENG.x1 - 0.3, -0.03, 6.8])], { size: 0.9, tone: "mid" }));
    return out.join("");
  };
  put("engine.face", [(ENG.x0 + ENG.x1) / 2, -0.05, 12], "", [R.solid(A.prism(XF, rect(-0.06, 0, ENGSEC.z0, ENGSEC.z1), ENG.x0, ENG.x1, { name: "engine.face" }))], { bias: 2, dyn: engineFace });
  CUT.push(path3([[ENG.x0, 0, 3.2], [ENG.x0, 0, 22.5], [ENG.x1, 0, 22.5], [ENG.x1, 0, 3.2]], true));
  // cylinder covers and the exhaust receiver
  for (let c = 0; c < ENG.n; c++) box(`engine.cover.${c}`, [ENG.x0 + c * pitch + 0.9, 0, 22.5], [ENG.x0 + (c + 1) * pitch - 0.9, 3.4, 24.2], { tone: "mid" });
  {
    const F = G.frameOf([ENG.x0 - 1, 4.6, 25.4], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    turned("engine.receiver", F, [[0, 0], [0, 1.3], [ENG.x1 - ENG.x0 + 2, 1.3], [ENG.x1 - ENG.x0 + 2, 0]], { tone: "mid" });
    const T2 = G.frameOf([ENG.x0 - 5.5, 4.6, 24.2], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    turned("engine.turbo", T2, [[0, 0], [0, 1.6], [1.2, 2.6, 1], [3.6, 2.6, 1], [4.6, 1.8], [4.6, 0]], { tone: "hi" });
  }
  // uptake from the turbo up through the casing to the funnel
  const uptake = G.fillet([[ENG.x0 - 3.2, 4.6, 26.8], [ENG.x0 - 3.2, 4.6, 34], [-113, 3, 40], [-113, 3, 62]], 3, 8, { P, tube: 1.1 });
  tubePieces(uptake, 1.1, P, { maxLength: 9, caps: [true, false] }).forEach((piece, i) => put(`uptake.${i}`, piece.mid, tubeSvg(piece, { tone: "mid" }), [A.tube(piece.points, piece.radii, { name: `uptake.${i}` })], { bias: 0.1 }));
  // generators on the engine-room floor
  for (let g = 0; g < 3; g++) {
    const gx = -144 + g * 6.5;
    box(`gen.${g}`, [gx, 10, 5.5], [gx + 5, 14.5, 9.5], { tone: "mid" }, { bevel: 0.2 });
    turned(`gen.motor.${g}`, G.frameOf([gx + 2.5, 12.25, 9.5], [0, 0, 1], [1, 0, 0], [0, 1, 0]), [[0, 0], [0, 1.6], [2.4, 1.6], [2.4, 0]], { tone: "hi" });
  }
  // shaft line: intermediate shaft, bearing, stern tube
  const SH_Z = 6.8;
  turned("shaft", G.frameOf([ENG.x0, 0, SH_Z], [-1, 0, 0], [0, 1, 0], [0, 0, 1]), [[0, 0], [0, 0.8], [L2 + ENG.x0 + 2.5, 0.8], [L2 + ENG.x0 + 2.5, 0]], { tone: "hi" }, { bias: 0.3 });
  box("shaft.bearing", [-136.5, 0, M.keelRise(-136) + T], [-134, 1.6, SH_Z - 0.8], { tone: "mid" });
  turned("sterntube", G.frameOf([-142, 0, SH_Z], [-1, 0, 0], [0, 1, 0], [0, 0, 1]), [[0, 0], [0, 1.9], [8, 1.9], [8, 0]], { tone: "mid" }, { bias: 0.2 });
  CUT.push(path3([[ENG.x0, 0, SH_Z], [-L2 - 2.5, 0, SH_Z]]));
  // propeller (drawn per frame: four blades turning) and rudder
  const PROP = [-L2 - 4, 0, SH_Z];
  turned("prop.hub", G.frameOf(G.add3(PROP, [1.5, 0, 0]), [-1, 0, 0], [0, 1, 0], [0, 0, 1]), [[0, 0], [0, 1.7], [3.2, 1.7, 1], [4.4, 0.9, 1], [4.8, 0]], { tone: "hi" }, { bias: 0.4 });
  const propBlades = (st) => {
    const blades = [];
    for (let b = 0; b < 4; b++) {
      const th = st.crank * 0.5 + (b * Math.PI) / 2;
      const dir = [0, Math.cos(th), Math.sin(th)];
      const side = [0, -Math.sin(th), Math.cos(th)];
      const pts = [];
      for (let i = 0; i <= 8; i++) { const r = 1.5 + (i / 8) * 5.4; const c = 1.8 * Math.sin((i / 8) * Math.PI * 0.95 + 0.2); pts.push(G.add3(G.add3(PROP, G.mul3(dir, r)), G.add3(G.mul3([1, 0, 0], c * 0.5), G.mul3(side, c * 0.6)))); }
      for (let i = 8; i >= 0; i--) { const r = 1.5 + (i / 8) * 5.4; const c = 1.8 * Math.sin((i / 8) * Math.PI * 0.95 + 0.2); pts.push(G.add3(G.add3(PROP, G.mul3(dir, r)), G.add3(G.mul3([1, 0, 0], -c * 0.5), G.mul3(side, -c * 0.6)))); }
      const tip = G.add3(PROP, G.mul3(dir, 6.9));
      blades.push({ depth: G.dot3(tip, V), d: k.pathOf(pts.map(at), true) });
    }
    blades.sort((a, b) => a.depth - b.depth);
    return blades.map((b) => `<path class="iso-fill" style="fill:#1d2940" d="${b.d}"/>` + Ln(b.d, { tone: "hi" })).join("");
  };
  put("prop.blades", PROP, "", [R.solid(A.disc(G.frameOf(PROP, [1, 0, 0], [0, 1, 0], [0, 0, 1]), -1, 1, 7, { name: "prop.blades" }))], { bias: 0.5, dyn: propBlades });
  const RUD = [[-L2 - 12.5, 2.5], [-L2 - 8.5, 2.5], [-L2 - 8, 17], [-L2 - 12.5, 17]];
  prism("rudder", YF, RUD, 0, 0.8, { tone: "hi" });
  turned("rudder.stock", G.frameOf([-L2 - 10, 0.4, 17], [0, 0, 1], [1, 0, 0], [0, 1, 0]), [[0, 0], [0, 0.7], [D - 17 + 1, 0.7], [D - 17 + 1, 0]], { tone: "mid" });

  // ── accommodation, bridge, funnel, mast, lifeboat ──
  const ACC = { x0: -104, x1: -91, y1: HB - 2, z0: D + DECK_T, z1: D + 44 };
  const levels = [];
  for (let z = ACC.z0 + 3.4; z < ACC.z1 - 1; z += 3.4) levels.push(path3([[ACC.x1, 0, z], [ACC.x1, ACC.y1, z]]));
  const windows = [];
  for (let z = ACC.z0 + 1.6; z < ACC.z1 - 5; z += 3.4) for (let y = 1.4; y < ACC.y1 - 1; y += 2.4) windows.push(path3([[ACC.x1 + 0.02, y, z], [ACC.x1 + 0.02, y + 1.2, z], [ACC.x1 + 0.02, y + 1.2, z + 1.1], [ACC.x1 + 0.02, y, z + 1.1]], true));
  prism("acc.block", XF, rect(0, ACC.y1, ACC.z0, ACC.z1 - 4), ACC.x0, ACC.x1, { tone: "hi" }, { inner: Ln(levels.join(""), { tone: "lo" }) + Ln(windows.join(""), { tone: "faint" }) });
  prism("acc.bridge", XF, rect(0, HB + 4, ACC.z1 - 4, ACC.z1), ACC.x0 + 2, ACC.x1 + 0.6, { tone: "mid" }, { inner: Ln(path3([[ACC.x1 + 0.6, 0, ACC.z1 - 1.6], [ACC.x1 + 0.6, HB + 4, ACC.z1 - 1.6]]), { tone: "hi" }) });
  prism("acc.roof", XF, rect(0, HB + 4.6, ACC.z1, ACC.z1 + 0.6), ACC.x0 + 1.5, ACC.x1 + 1.2, { tone: "mid" });
  CUT.push(path3([[ACC.x0, 0, ACC.z0], [ACC.x0, 0, ACC.z1 - 4], [ACC.x0 + 2, 0, ACC.z1 - 4], [ACC.x0 + 2, 0, ACC.z1 + 0.6], [ACC.x1 + 1.2, 0, ACC.z1 + 0.6], [ACC.x1 + 1.2, 0, ACC.z1], [ACC.x1 + 0.6, 0, ACC.z1], [ACC.x1 + 0.6, 0, ACC.z1 - 4], [ACC.x1, 0, ACC.z1 - 4], [ACC.x1, 0, ACC.z0]]));
  // radar mast and scanner
  box("mast.post", [-98.6, 1.4, ACC.z1 + 0.6], [-97.6, 2.4, ACC.z1 + 9], { tone: "mid", crease: "none" });
  prism("mast.yard", XF, rect(0, 7, ACC.z1 + 7, ACC.z1 + 7.6), -98.8, -97.4, { tone: "mid" });
  prism("mast.scanner", XF, rect(0.4, 5.6, ACC.z1 + 9, ACC.z1 + 9.6), -98.6, -97.6, { tone: "hi" });
  // funnel casing with two exhaust pipes
  prism("funnel", XF, [[0, D], [6.5, D], [6.5, D + 36], [5.4, D + 38.5], [0, D + 38.5]], -118, -108, { tone: "mid" }, { inner: Ln(path3([[-108, 0, D + 31], [-108, 6.5, D + 31]]) + path3([[-108, 0, D + 33], [-108, 6.5, D + 33]]), { tone: "lit" }) });
  CUT.push(path3([[-118, 0, D], [-118, 0, D + 38.5], [-108, 0, D + 38.5], [-108, 0, D]]));
  cyl("funnel.pipe.0", -115.5, 2.6, 1.1, D + 38.5, 3.2, { tone: "hi" });
  cyl("funnel.pipe.1", -111.5, 2.6, 0.8, D + 38.5, 2.4, { tone: "hi" });
  // lifeboat on its davit (the boat is a turned capsule)
  turned("lifeboat", G.frameOf([-123, HB - 3, D + 9], [1, 0, 0], [0, 1, 0], [0, 0, 1]), [[0, 0], [0.8, 1.4, 1], [2.4, 2.1, 1], [8.2, 2.1, 1], [9.4, 1.5, 1], [10.2, 0]], { tone: "hi" });
  for (const x of [-121.5, -114.5]) box(`davit.${x}`, [x - 0.3, HB - 1.2, D + DECK_T], [x + 0.3, HB - 0.6, D + 12], { tone: "lo", crease: "none" });
  // aft mooring: bollards and a winch
  for (const [x, y] of [[-140, 6], [-140, 14], [-132, 18]]) cyl(`bollard.aft.${x}.${y}`, x, y, 0.8, D + DECK_T, 1.8, { tone: "mid" });

  // ── forecastle: windlass, chain to the hawse, anchor at the stem, bollards, foremast ──
  const FZ = D + 2.4 + DECK_T;
  for (const [i, y] of [[0, 4.5], [1, 11]]) {
    turned(`windlass.drum.${i}`, G.frameOf([128, y - 1.6, FZ + 2.2], [0, 1, 0], [1, 0, 0], [0, 0, 1]), [[0, 0], [0, 2.4], [0.4, 2.4], [0.4, 1.6], [2.8, 1.6], [2.8, 2.4], [3.2, 2.4], [3.2, 0]], { tone: "mid" });
    box(`windlass.stand.${i}`, [126.5, y - 2, FZ], [129.5, y + 2, FZ + 1.2], { tone: "lo" });
  }
  // the chain: links as dots along a line from the starboard gypsy to the hawse pipe at the bow
  const chainPts = [[128, 11, FZ + 3.6], [138, 9.5, FZ + 0.6], [143.5, 8, FZ]];
  const chainRoute = G.fillet(chainPts, 3, 8);
  put("chain", [136, 10, FZ + 1], Ln(path3(chainRoute), { tone: "mid" }) + Dots(G.resample(chainRoute, 0.7).map(at), { size: 0.45, tone: "hi" }), [A.tube(chainRoute, 0.35, { name: "chain" })], { bias: 0.3 });
  cyl("hawse", 143.5, 8, 1.3, FZ - 0.4, 0.4, { tone: "lo" });
  const ANCHOR = [[0, 0], [1.2, 0], [1.2, 6], [3.4, 7.2], [3.8, 8.6], [1.6, 7.6], [0.6, 8.6], [-0.4, 7.6], [-2.6, 8.6], [-2.2, 7.2], [0, 6]];
  prism("anchor", YF, ANCHOR.map(([u, v]) => [140 + u, D - 9.5 + (8.6 - v)]), M.halfWidth(141, D - 6) + 0.1, M.halfWidth(141, D - 6) + 0.8, { tone: "hi" });
  for (const [x, y] of [[121, 6], [121, 13], [138, 4]]) cyl(`bollard.fwd.${x}.${y}`, x, y, 0.8, FZ, 1.8, { tone: "mid" });
  // forecastle bulwark along the ship's side, with closed freeing-port slots and a capping rail
  for (let x = 113; x < 146; x += 5.5) {
    const xb = Math.min(146, x + 5.5);
    const y = M.halfWidth((x + xb) / 2, D + 2) - 0.6;
    const slot = path3([[x + 1.2, y - 0.02, FZ + 0.25], [xb - 1.2, y - 0.02, FZ + 0.25], [xb - 1.2, y - 0.02, FZ + 0.75], [x + 1.2, y - 0.02, FZ + 0.75]], true);
    prism(`bow.bulwark.${x}`, XF, rect(y, y + 0.5, FZ, FZ + 2.2), x, xb, { tone: "mid", crease: "none" }, { inner: Ln(slot, { tone: "lo" }) });
  }
  // mooring winches on the forecastle and the poop deck: drum, brake band, motor
  for (const [nm, x, y, z] of [["fwd", 131, 16, FZ], ["aft.0", -139, 10, D + DECK_T], ["aft.1", -129, 16, D + DECK_T]]) {
    box(`winch.${nm}.base`, [x - 2.4, y - 2.2, z], [x + 2.4, y + 2.2, z + 0.9], { tone: "lo" });
    turned(`winch.${nm}.drum`, G.frameOf([x, y - 2, z + 2.6], [0, 1, 0], [1, 0, 0], [0, 0, 1]), [[0, 0], [0, 2.1], [0.35, 2.1], [0.35, 1.3], [3.65, 1.3], [3.65, 2.1], [4, 2.1], [4, 0]], { tone: "mid" });
    box(`winch.${nm}.motor`, [x + 2.2, y - 1, z + 0.9], [x + 4.4, y + 1, z + 3.1], { tone: "hi" }, { bevel: 0.2 });
  }
  cyl("foremast.lamp", 145.5, 1.5, 0.7, FZ + 12, 1.2, { tone: "hi" });

  // ── draft marks on the stem: ticks rooted on the stem's cut edge every metre-pair, the load line lit ──
  const ticks = [];
  for (let z = 2; z < D - 1; z += 2) ticks.push(path3([[M.stemX(z), 0, z], [M.stemX(z) - (z % 4 === 0 ? 3 : 1.8), 0, z]]));
  const loadTick = path3([[M.stemX(M.DRAFT_LOAD), 0, M.DRAFT_LOAD], [M.stemX(M.DRAFT_LOAD) - 5, 0, M.DRAFT_LOAD]]);

  // ── the hole in hold 1 (drawn per frame on the bottom's cut) and the flood water ──
  const [fx0, fx1] = HOLDS[M.FLOOD_HOLD];
  const HOLE = { x0: fx0 + 6, x1: fx0 + 13 };
  put("flood.water", [(fx0 + fx1) / 2, 8, TANK_TOP + 4], "", [R.solid(A.prism(XF, rect(0, 14, TANK_TOP + 0.8, D), fx0 + 0.6, fx1 - 0.6, { name: "flood.water" }))], {
    bias: 1.2,
    dyn: (st) => {
      if (st.floodLevel <= TANK_TOP + 0.9) return "";
      const out = [];
      // water fills the hold up to the outside waterline, around the stacks: drawn as the hold's section of water
      for (let x = fx0 + 0.6; x < fx1 - 0.6 - 0.01; x += 3) {
        const xb = Math.min(fx1 - 0.6, x + 3);
        const hw = Math.min(WING, M.halfWidth((x + xb) / 2, st.floodLevel) - T);
        out.push(S(prismPaths(XF, rect(0, hw, TANK_TOP + 0.8, st.floodLevel), x, xb), { tone: "hi", crease: "none" }));
      }
      return `<g class="wt" style="opacity:.82">${out.join("")}</g>`;
    },
  });
  const holeSvg = (st) => {
    if (!st.holeOpen) return "";
    const jag = [[HOLE.x0, 0], [HOLE.x0 + 1.2, 1.1], [HOLE.x0 + 2.4, -0.2], [HOLE.x0 + 3.8, 1.3], [HOLE.x0 + 5.2, 0.1], [HOLE.x1, 0.9], [HOLE.x1 - 0.4, -0.6], [HOLE.x0 + 0.6, -0.7]];
    const d = path3(jag.map(([x, dz]) => [x, -0.04, dz + 0.4]), true);
    const k2 = smooth(37.6, 38.1, st.t);
    return `<path style="fill:#0a101c;opacity:${k2.toFixed(2)}" d="${d}"/>` + Ln(d, { tone: "lit" }) + (st.t < 42.2 ? `<path class="wt-stream" style="opacity:${(0.9 * (1 - smooth(41.4, 42.2, st.t))).toFixed(2)}" d="${path3([[HOLE.x0 + 2, -0.05, 1], [HOLE.x0 + 4.5, -0.05, 1], [HOLE.x0 + 4, -0.05, Math.max(2, st.floodLevel)], [HOLE.x0 + 2.4, -0.05, Math.max(2, st.floodLevel)]], true)}"/>` : "");
  };

  // ── the load-line mark: a plate on the stem with the Plimsoll disc, its bar at the summer load line, and the ladder ──
  const PL = { x: M.stemX(M.DRAFT_LOAD + 4) - 0.2, y0: 0.9, y1: 9, z0: M.DRAFT_LOAD - 6, z1: M.DRAFT_LOAD + 4 };
  {
    const fx = PL.x + 0.5;
    const zc = M.DRAFT_LOAD;
    const ring = Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [fx, 4 + 2.1 * Math.cos(a), zc + 2.1 * Math.sin(a)]; });
    const mark = path3(ring, true) + path3([[fx, 1.4, zc], [fx, 6.6, zc]]) // disc and its bar: the bar's top edge is the load line
      + path3([[fx, 7.6, zc - 4], [fx, 7.6, zc + 2.6]]) // ladder upright
      + [zc + 2.6, zc, zc - 1.2, zc - 2.4].map((z) => path3([[fx, 7.6, z], [fx, 8.7, z]])).join(""); // marks for the seasons and fresh water
    prism("plimsoll", XF, rect(PL.y0, PL.y1, PL.z0, PL.z1), PL.x, PL.x + 0.5, { tone: "mid" }, { extra: Ln(mark, { tone: "lit", free: "end" }) });
  }

  // ── settle the ship's order at rest ──
  const tSettle = Date.now();
  const Q = 6; // degrees per cached depth order
  const bucket = `${Math.round(azimuth / Q) * Q}|${Math.round(elevation / Q) * Q}`;
  const cached = KEYS.get(bucket);
  if (cached) for (const it of R.items) it.key = cached.get(it.name) ?? G.dot3(it.at ?? [0, 0, 0], V);
  else if (OPTIONS.settle) {
    A.settle(R, { ...P_SETTLE, azimuth: Math.round(azimuth / Q) * Q, elevation: Math.round(elevation / Q) * Q });
    KEYS.set(bucket, new Map(R.items.map((it) => [it.name, it.key])));
    if (OPTIONS.log) console.log(`settled ${bucket} in ${Date.now() - tSettle} ms (${R.items.length} items)`);
  } else {
    // in the page, a missing angle borrows the nearest settled one (precomputed in Node for every frame)
    let best = null;
    let bd = Infinity;
    for (const [b, map] of KEYS) {
      const [ba, be] = b.split("|").map(Number);
      const d = Math.abs(((ba - azimuth + 540) % 360) - 180) + Math.abs(be - elevation);
      if (d < bd) { bd = d; best = map; }
    }
    for (const it of R.items) it.key = best?.get(it.name) ?? G.dot3(it.at ?? [0, 0, 0], V);
  }
  R.items.sort((a, b) => a.key - b.key);
  const shipItems = R.items;

  // ── the tank and the stand (world, static) ──
  const PLATE = { x: TANK.x0 - 16, y: -16, w: TANK.x1 - TANK.x0 + 32, d: TANK.y1 + 44, r: 10 };
  const back = [];
  back.push(`<path class="iso-halo" d="${k.haloOf(PLATE, -14, 10, P)}"/>`);
  for (const [x, y] of k.corners(PLATE, 26).sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P))) {
    back.push(S(k.cylinder(x, y, 8, -14, 1.8, P, 28), { tone: "lo" }), S(k.cylinder(x, y, 6, -12.2, 2.2, P, 28), { tone: "mid" }));
  }
  back.push(S(k.slabOf(PLATE, -10, 10, P, 8, 1.6), { tone: "mid", inner: Ln(k.sideSeam(PLATE, -4, P, 8), { tone: "faint" }) }));
  back.push(Ln(k.planOutline(k.insetPlan(PLATE, 6), 0, P), { tone: "lo" }));
  back.push(Dots(k.corners(PLATE, 12).map(([x, y]) => at([x, y, 0])), { size: 0.55 }));
  const STRIPR = { x: PLATE.x + 40, y: PLATE.y + 5, w: PLATE.w - 80, d: 6, r: 1 };
  back.push(S(k.slabOf(STRIPR, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const tk = k.topTicks(STRIPR.x + 4, STRIPR.x + STRIPR.w - 4, 6, 5, STRIPR.y, 0.6, [2.2, 4], P);
  // ruler ticks: rooted on the strip's edge, their tips are graduation marks (free by design)
  back.push(Ln(tk.minor, { tone: "lo", free: "end" }), Ln(tk.major, { tone: "mid", free: "end" }));
  // crane rails: two behind the tank (the crane is a cantilever gantry, so nothing stands in front of the cut)
  const RAIL_A = { x: PLATE.x + 20, y: TANK.y1 + 6, w: PLATE.w - 40, d: 3, r: 0.6 };
  const RAIL_B = { x: PLATE.x + 20, y: TANK.y1 + 20, w: PLATE.w - 40, d: 3, r: 0.6 };
  back.push(S(k.slabOf(RAIL_B, 0, 2, P, 2), { tone: "mid" }), S(k.slabOf(RAIL_A, 0, 2, P, 2), { tone: "mid" }));
  // tank floor (cut on y = 0), back wall, end walls: glass panes in frames. The walls rise into place while the
  // environment builds, so they go to their own layer (`tankB`); the crane goes to `craneB` and rolls in on its rails.
  const FLOOR = { x: TANK.x0 - 4, y: 0, w: TANK.x1 - TANK.x0 + 8, d: TANK.y1 + 4, r: 0.5 };
  back.push(S(k.slabOf(FLOOR, 0, TANK.floor, P, 2, 0.6), { tone: "lo" }));
  const stand = back;
  const tankB = [];
  const craneB = [];
  {
  const back = tankB;
  const glass = (poly3) => `<path class="glass-pane" d="${path3(poly3, true)}"/>`;
  back.push(glass([[TANK.x0, TANK.y1, TANK.floor], [TANK.x1, TANK.y1, TANK.floor], [TANK.x1, TANK.y1, TANK.top], [TANK.x0, TANK.y1, TANK.top]]));
  back.push(glass([[TANK.x0, 0, TANK.floor], [TANK.x0, TANK.y1, TANK.floor], [TANK.x0, TANK.y1, TANK.top], [TANK.x0, 0, TANK.top]]));
  const post = (x, y) => S(k.slabOf({ x: x - 1.6, y: y - 1.6, w: 3.2, d: 3.2, r: 0.4 }, TANK.floor, TANK.top - TANK.floor, P, 2), { tone: "mid", crease: "none" });
  for (const x of [TANK.x0, -66, 66]) back.push(post(x, TANK.y1 + 1.6));
  back.push(post(TANK.x0 - 1.6, TANK.y1 + 1.6));
  back.push(S(k.slabOf({ x: TANK.x0 - 3.2, y: TANK.y1, w: TANK.x1 - TANK.x0 + 6.4, d: 3.2, r: 0.4 }, TANK.top, 2, P, 2), { tone: "mid" }));
  back.push(S(k.slabOf({ x: TANK.x0 - 3.2, y: 0, w: 3.2, d: TANK.y1 + 3.2, r: 0.4 }, TANK.top, 2, P, 2), { tone: "mid" }));
  back.push(S(k.slabOf({ x: TANK.x0 - 3.2, y: 0, w: 3.2, d: 3.2, r: 0.4 }, TANK.floor, TANK.top - TANK.floor, P, 2), { tone: "mid", crease: "none" }));
  // the tank's level ruler on the far end wall, ticks hanging from its edge, with a float marker drawn per frame
  const RULER = { y: 30, z0: TANK.floor + 2, z1: TANK.top - 4 };
  back.push(S(k.slabOf({ x: TANK.x0, y: RULER.y - 1.5, w: 0.6, d: 3, r: 0.2 }, RULER.z0, RULER.z1 - RULER.z0, P, 2), { tone: "lo", crease: "none" }));
  const rt = [];
  for (let z = RULER.z0 + 2; z < RULER.z1; z += 2) rt.push(path3([[TANK.x0 + 0.6, RULER.y - 1.5, z], [TANK.x0 + 0.6, RULER.y - 1.5 + (z % 10 === 0 ? 2.4 : 1.3), z]]));
  back.push(Ln(rt.join(""), { tone: "mid", free: "end" }));
  }
  const RULER = { y: 30, z0: TANK.floor + 2, z1: TANK.top - 4 };
  const glass = (poly3) => `<path class="glass-pane" d="${path3(poly3, true)}"/>`;
  // the crane's legs on their rails
  const CRANE_X = 0;
  const crane = { girderZ: 156, yF: TANK.y1 + 7.5, yB: TANK.y1 + 21.5, tip: -10 };
  const leg = (y) => {
    const o = [];
    for (const dx of [-9, 9]) o.push(S(k.slabOf({ x: CRANE_X + dx - 1.4, y: y - 1.4, w: 2.8, d: 2.8, r: 0.3 }, 3.5, crane.girderZ - 3.5, P, 2), { tone: "mid", crease: "none" }));
    o.push(S(k.slabOf({ x: CRANE_X - 12, y: y - 2.5, w: 24, d: 5, r: 0.8 }, 2, 3.5, P, 3, 0.4), { tone: "mid" }));
    o.push(S(k.slabOf({ x: CRANE_X - 10, y: y - 1, w: 20, d: 2, r: 0.3 }, crane.girderZ - 40, 1.6, P, 2), { tone: "lo" }));
    return o.join("");
  };
  craneB.push(leg(crane.yB), leg(crane.yF));
  // diagonal stays from the back leg's head out along the cantilever, ending on the girder's underside
  craneB.push(Ln(path3([[CRANE_X - 9, crane.yB - 1.4, crane.girderZ - 38.4], [CRANE_X - 4, 14, crane.girderZ]]) + path3([[CRANE_X + 9, crane.yB - 1.4, crane.girderZ - 38.4], [CRANE_X + 4, 14, crane.girderZ]]), { tone: "mid" }));
  craneB.push(Dots([at([CRANE_X - 9, crane.yB - 1.4, crane.girderZ - 38.4]), at([CRANE_X + 9, crane.yB - 1.4, crane.girderZ - 38.4])], { size: 0.7, tone: "mid" }));

  // front layer: near end wall glass + frame (`front`, rises with the tank), girder and trolley (`craneF`, rolls in)
  const front = [];
  const craneF = [];
  front.push(glass([[TANK.x1, 0, TANK.floor], [TANK.x1, TANK.y1, TANK.floor], [TANK.x1, TANK.y1, TANK.top], [TANK.x1, 0, TANK.top]]));
  front.push(S(k.slabOf({ x: TANK.x1, y: TANK.y1, w: 3.2, d: 3.2, r: 0.4 }, TANK.floor, TANK.top - TANK.floor, P, 2), { tone: "mid", crease: "none" }));
  front.push(S(k.slabOf({ x: TANK.x1, y: 0, w: 3.2, d: 3.2, r: 0.4 }, TANK.floor, TANK.top - TANK.floor, P, 2), { tone: "mid", crease: "none" }));
  front.push(S(k.slabOf({ x: TANK.x1, y: 0, w: 3.2, d: TANK.y1 + 3.2, r: 0.4 }, TANK.top, 2, P, 2), { tone: "mid" }));
  front.push(Ln(path3([[TANK.x0 - 4, 0, TANK.floor], [TANK.x1 + 4, 0, TANK.floor]]) + path3([[TANK.x0 - 3.2, 0, TANK.floor], [TANK.x0 - 3.2, 0, TANK.top + 2]]), { tone: "hi" }));
  const GIRDER = { x: CRANE_X - 4, y: crane.tip, w: 8, d: crane.yB - crane.tip + 4, r: 0.6 };
  craneF.push(S(k.slabOf(GIRDER, crane.girderZ, 7, P, 2, 0.5), { tone: "mid", inner: Ln(k.sideSeam(GIRDER, crane.girderZ + 3.5, P, 2), { tone: "faint" }) }));
  const TROLLEY = { x: CRANE_X - 6, y: 2, w: 12, d: 10, r: 1 };
  craneF.push(S(k.slabOf(TROLLEY, crane.girderZ + 7, 4, P, 3, 0.4), { tone: "hi" }));
  craneF.push(S(k.cylinder(CRANE_X, 7, 2.8, crane.girderZ + 11, 2.4, P, 28), { tone: "mid" }));
  craneF.push(k.faceTextSvg(k.topMatrix([CRANE_X, -8], crane.girderZ + 7, P, "y"), "40 T", { size: 2.6, tone: "lo", anchor: "middle" }));

  // ── per-frame layers ──
  const hullProfile = () => {
    const keel = [];
    for (let x = -L2; x <= M.stemX(0); x += 2) keel.push([x, M.keelRise(x)]);
    const B = M.BULB;
    const bulb = Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [B.x + B.a * Math.cos(a), B.z + B.c * Math.sin(a)]; });
    const stem = Array.from({ length: 12 }, (_, i) => { const z = B.z + B.c + ((i + 1) / 12) * (D - B.z - B.c); return [M.stemX(z), z]; });
    return [...keel, ...bulb, ...stem, [L2, D + 3], [-L2, D]];
  };
  const PROFILE = hullProfile();
  function waterLayers(st) {
    const wl = st.wl;
    // the water's cut face on y = 0: the tank's section with the hull's profile (moved to its keel) as the hole
    const rectD = path3([[TANK.x0, 0, TANK.floor], [TANK.x1, 0, TANK.floor], [TANK.x1, 0, wl], [TANK.x0, 0, wl]], true);
    const holeD = path3(PROFILE.map(([x, z]) => [x, 0, z + st.keel]), true);
    const clipId = `wl${Math.round(wl * 100)}`;
    const cutFace = `<clipPath id="${clipId}"><path d="${rectD}"/></clipPath><g clip-path="url(#${clipId})"><path class="wt-face" fill-rule="evenodd" d="${rectD}${holeD}"/></g>`
      // the waterline on the cut: split by the hull once it is in the water, whole while the hull still hangs above it
      + Ln(st.draft > M.keelRise(-L2) + 0.05 ? path3([[TANK.x0, 0, wl], [-L2, 0, wl]]) + path3([[L2, 0, wl], [TANK.x1, 0, wl]]) : path3([[TANK.x0, 0, wl], [TANK.x1, 0, wl]]), { tone: "blue" });
    // the water's top behind the cut, with the ship's waterplane (its starboard half) as the hole
    const wp = [];
    const dz = wl - st.keel;
    for (let x = -L2; x <= L2; x += 3) if (dz > M.keelRise(x)) wp.push([x, M.halfWidth(x, dz)]);
    const topRect = path3([[TANK.x0, 0, wl], [TANK.x1, 0, wl], [TANK.x1, TANK.y1, wl], [TANK.x0, TANK.y1, wl]], true);
    const topHole = wp.length > 2 ? path3([[wp[0][0], 0, wl], ...wp.map(([x, y]) => [x, y, wl]), [wp[wp.length - 1][0], 0, wl]], true) : "";
    const top = `<path class="wt-top" fill-rule="evenodd" d="${topRect}${topHole}"/>` + (topHole ? Ln(topHole, { tone: "blue" }) : "");
    const marker = S(k.slabOf({ x: TANK.x0 + 0.6, y: RULER.y - 2.2, w: 1.2, d: 4.4, r: 0.3 }, wl - 0.5, 1, P, 2), { tone: "hi", lit: true });
    return { cutFace, top: top + marker };
  }
  function craneLayer(st) {
    const sheave = Dots([at([CRANE_X, 7, crane.girderZ])], { size: 1.1, tone: "mid" });
    const hookAt = (hz) => S(k.slabOf({ x: CRANE_X - 1.6, y: 5.4, w: 3.2, d: 3.2, r: 0.6 }, hz - 3, 3, P, 2), { tone: "hi" });
    const cable = (hz) => Ln(path3([[CRANE_X, 7, crane.girderZ], [CRANE_X, 7, hz]]), { tone: "mid" }) + sheave;
    if (st.hookLoad) {
      // loading: the hook lowers a box onto the deck stack of hold 3, then lifts clear once the water is at the mark
      const hold = covers[2];
      const xb = (hold.cx0 + hold.cx1) / 2;
      const zTop = st.keel + D + 4.2 + Math.min(7, st.deckTiers + 1) * CH;
      const hz = lerp(zTop + 30, zTop + 2, smooth(30.5, 32.0, st.t)) + 46 * st.hookLift;
      const carrying = st.t < 32.05;
      const box3 = carrying ? S(k.slabOf({ x: xb - CL / 2, y: 1, w: CL, d: CW * 3, r: 0.2 }, hz - CH, CH, P, 1), { tone: "hi", lit: true }) : "";
      const bar = path3([[CRANE_X, 7, hz + 3], [xb - CL / 2 + 0.5, 3, hz], [xb + CL / 2 - 0.5, 3, hz], [CRANE_X, 7, hz + 3]]);
      return cable(hz + 3) + box3 + Ln(bar, { tone: "lo" }) + Dots([at([CRANE_X, 7, hz + 3])], { size: 1.2, tone: "hi" });
    }
    if (st.blockZ !== null && st.t < 13.15) {
      // the block on two slings from the hook
      const top = st.blockZ + BLOCK_S;
      const hz = top + 14;
      const s2 = BLOCK_S / 2;
      return cable(hz) + hookAt(hz) + Ln(path3([[CRANE_X, 7, hz - 3], [-s2 + 1, 1, top]]) + path3([[CRANE_X, 7, hz - 3], [s2 - 1, 1, top]]), { tone: "hi" }) + Dots([at([-s2 + 1, 1, top]), at([s2 - 1, 1, top])], { size: 1, tone: "hi" });
    }
    if (st.t >= 13.15 && st.t < 17.7) {
      // let go: the empty hook rides back up
      const hz = HANG + D + 60 + 10 * smooth(13.15, 13.8, st.t) - 10 * smooth(16.8, 17.6, st.t);
      return cable(hz) + hookAt(hz);
    }
    if (!st.slings) return "";
    const eyes = [[BULKHEADS[1], 8], [BULKHEADS[5], 8]];
    const deckZ = st.keel + D + DECK_T + 4.2;
    const hookZ = st.keel + D + 60 - st.hookSlack;
    const spZ = hookZ - 10;
    const out = [];
    out.push(cable(hookZ)); // from the sheave under the girder
    out.push(hookAt(hookZ));
    out.push(Ln(path3([[CRANE_X, 7, hookZ - 3], [eyes[0][0], 8, spZ + 1.2]]) + path3([[CRANE_X, 7, hookZ - 3], [eyes[1][0], 8, spZ + 1.2]]), { tone: "lo" }));
    out.push(S(k.slabOf({ x: eyes[0][0] - 2, y: 7, w: eyes[1][0] - eyes[0][0] + 4, d: 2, r: 0.4 }, spZ, 1.2, P, 2), { tone: "mid" }));
    const sag = st.hookSlack;
    for (const [x, y] of eyes) {
      const mid = [x + sag * 0.8, y, (spZ + deckZ) / 2];
      out.push(Ln(path3(sag > 0.1 ? G.fillet([[x, y, spZ], mid, [x, y, deckZ]], 4, 8) : [[x, y, spZ], [x, y, deckZ]]), { tone: "hi" }));
      out.push(Dots([at([x, y, deckZ]), at([x, y, spZ])], { size: 1, tone: "hi" }));
    }
    return out.join("");
  }

  const THEME = `<style>${PAINT_CSS}
.ship-fig{--anatomy-page:#f2f2ef;--anatomy-card:#f7f6f2;--anatomy-paper:#f7f6f2;--anatomy-face:#ffffff;--anatomy-top:#ffffff;
--anatomy-shade-0:#d8d8d4;--anatomy-shade-1:#e3e3df;--anatomy-shade-2:#ecece8;--anatomy-shade-3:#f4f4f0;
--anatomy-lit-top:#fff2c4;--anatomy-lit-shade:#f6dc84;--anatomy-hi:#26262a;--anatomy-mid:#86868c;--anatomy-lo:#b0b0b5;--anatomy-faint:#d2d2d5;
--anatomy-lit:#c98f00;--anatomy-halo:#8a8a80;--anatomy-halo-opacity:.32;--anatomy-dot:#3a3a3e;--anatomy-blue:#2f7fd0;--anatomy-weight:1.1px}
.ship-fig .wt .iso-fill{fill:#8cc2f2}.ship-fig .wt .iso-shade{fill:#76b2ea}.ship-fig .wt .iso-top{fill:#b4d8f7}.ship-fig .wt .iso-edge{stroke:#2f7fd0}
.wt-face{fill:#4f9be0;fill-opacity:.42}.wt-top{fill:#6fb0ec;fill-opacity:.34}
.wt-stream{fill:#6fb0ec;stroke:#2f7fd0;stroke-width:.6px;vector-effect:non-scaling-stroke}
.glass-pane{fill:#8ab4e6;fill-opacity:.05;stroke:#b0b0b5;stroke-width:.8px;vector-effect:non-scaling-stroke}
.cut{fill:none;stroke:#e5a400;stroke-width:1.9px;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.card-bg{fill:var(--anatomy-card);stroke:#7486a2;stroke-width:1.2}
.corner{font-family:ui-monospace,Consolas,Menlo,monospace;font-size:21px;letter-spacing:.06em;fill:#e6ecf5}
.corner-up{text-transform:uppercase;letter-spacing:.12em;fill:#7486a2}.corner-lit{fill:#ffd23f;font-weight:700}
</style>`;
  const CUT_SVG = `<path class="cut" d="${CUT.join("")}"/>` + Ln(ticks.join(""), { tone: "mid", free: "end" }) + Ln(loadTick, { tone: "lit", free: "end" });
  const STAND = stand.join("");
  const TANKB = tankB.join("");
  const CRANEB = craneB.join("");
  const CRANEF = craneF.join("");
  const FRONT = front.join("");

  // the steel cube and the block: half-solids cut on y = 0 like everything else (the cube sits clear of the cut)
  const cubeSvg = (z) => {
    const { x, y, s } = CUBE;
    return S(prismPaths(XF, rect(y, y + s, z, z + s), x - s / 2, x + s / 2), { tone: "hi", lit: true });
  };
  const blockSvg = (z) => {
    const s2 = BLOCK_S / 2;
    const seams = [0.25, 0.5, 0.75].map((f) => path3([[-s2, 0, z + BLOCK_S * f], [s2, 0, z + BLOCK_S * f]])).join("");
    return S(prismPaths(XF, rect(0, s2, z, z + BLOCK_S), -s2, s2), { tone: "hi", inner: Ln(seams, { tone: "faint" }) })
      + `<path class="cut" d="${path3([[-s2, 0, z], [s2, 0, z], [s2, 0, z + BLOCK_S], [-s2, 0, z + BLOCK_S]], true)}"/>`;
  };
  // a splash where something heavy goes in: drops thrown up and out, falling back (seeded, so every frame agrees)
  const splash = (cx, cy, z0, t0, t, n, power) => {
    const dt = t - t0;
    if (dt < 0 || dt > 0.9) return "";
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i * 2.399) % (Math.PI * 2);
      const v = power * (0.55 + ((i * 7) % 10) / 22);
      const up = power * (0.9 + ((i * 3) % 7) / 7);
      const zz = z0 + up * dt - 9.8 * 4 * dt * dt;
      if (zz < z0 - 0.5) continue;
      pts.push([...at([cx + Math.cos(a) * v * dt * 0.6, Math.max(0.2, cy + Math.sin(a) * v * dt * 0.6), zz]), 1 - dt / 0.9]);
    }
    return Dots(pts, { size: 1.1, tone: "hi" });
  };

  // ── the open sea: a section through the ocean (cut on y = 0 like the ship), waves running aft past the hull as it
  // steams ahead, a Kelvin wake spreading from the stern, the seabed far below ──
  const SEA = { x0: -460, x1: 460, y1: 170, floor: -34 };
  const SPEED = 26; // apparent speed of the water past the hull (units/s): the ship holds still, the sea moves
  const wave = (x, y, t) => 1.1 * Math.sin(0.06 * (x + SPEED * t) + 0.018 * y) + 0.45 * Math.sin(0.13 * (x + SPEED * t) - 0.05 * y + 1.3);
  const seaBed = (() => {
    const out = [];
    const bed = { x: SEA.x0, y: 0, w: SEA.x1 - SEA.x0, d: SEA.y1, r: 0.5 };
    out.push(S(k.slabOf(bed, SEA.floor - 4, 4, P, 2), { tone: "lo" }));
    // sand ripples on the bed, edge to edge across it
    const rip = [];
    for (let x = SEA.x0 + 20; x < SEA.x1; x += 22) rip.push(path3([[x, 0, SEA.floor], [x + 18, SEA.y1, SEA.floor]]));
    out.push(Ln(rip.join(""), { tone: "faint" }));
    out.push(`<path class="cut" d="${path3([[SEA.x0, 0, SEA.floor - 4], [SEA.x1, 0, SEA.floor - 4]])}" style="stroke:#7486a2"/>`);
    return out.join("");
  })();
  function seaLayers(st) {
    const t = st.t;
    const wl = st.wl;
    const xs = [];
    for (let x = SEA.x0; x <= SEA.x1; x += 8) xs.push(x);
    // the water's cut face: wave crest along the top, the hull's profile (at its keel) as the hole
    const crest = xs.map((x) => [x, 0, wl + wave(x, 0, t)]);
    const faceD = path3([[SEA.x0, 0, SEA.floor], ...crest, [SEA.x1, 0, SEA.floor]], true);
    const holeD = path3(PROFILE.map(([x, z]) => [x, 0, z + st.keel]), true);
    const clipId = `sea${Math.round(t * 1000)}`;
    const face = `<clipPath id="${clipId}"><path d="${faceD}"/></clipPath><g clip-path="url(#${clipId})"><path class="wt-face" fill-rule="evenodd" d="${faceD}${holeD}"/></g>`
      + Ln(path3(crest.filter(([x]) => x < -L2 - 2)) + path3(crest.filter(([x]) => x > L2 + 2)), { tone: "blue" });
    // the surface behind the cut: strips between stations, shaded by their slope toward the light
    const strips = [];
    for (let i = 0; i < xs.length - 1; i++) {
      const [xa, xb] = [xs[i], xs[i + 1]];
      for (const [ya, yb] of [[0, 56], [56, 112], [112, SEA.y1]]) {
        const q = [[xa, ya, wl + wave(xa, ya, t)], [xb, ya, wl + wave(xb, ya, t)], [xb, yb, wl + wave(xb, yb, t)], [xa, yb, wl + wave(xa, yb, t)]];
        const slope = wave(xb, ya, t) - wave(xa, ya, t);
        const op = (0.42 + Math.max(-0.12, Math.min(0.18, slope * 0.1))).toFixed(2);
        strips.push(`<path style="fill:#2a6fb4;fill-opacity:${op}" d="${path3(q, true)}"/>`);
      }
    }
    // the wake: two arms at the Kelvin angle (19.5 degrees) from the stern, foam flecks running aft along them
    const sternX = -L2 - 2;
    const arm = Math.tan((19.5 * Math.PI) / 180);
    const wakeLine = path3([[sternX, 6, wl], [SEA.x0, 6 + (sternX - SEA.x0) * arm, wl]]);
    const flecks = [];
    for (let i = 0; i < 60; i++) {
      const s = ((i * 17.3 + t * SPEED) % (sternX - SEA.x0));
      const x = sternX - s;
      const side = i % 3 === 0 ? 6 + s * arm : 2 + ((i * 7) % 9);
      flecks.push([...at([x, Math.min(side, SEA.y1 - 2), wl + wave(x, side, t) + 0.2]), Math.max(0.15, 1 - s / 300)]);
    }
    // bow wave: a crest of foam peeling off the stem
    const bowX = M.stemX(M.DRAFT_LOAD);
    const bowWave = path3(Array.from({ length: 10 }, (_, i) => { const s = i * 6; return [bowX - s, 3 + s * 0.55, wl + 0.9 - s * 0.02 + wave(bowX - s, 3 + s * 0.55, t)]; }));
    const top = strips.join("") + Ln(wakeLine, { tone: "hi" }) + Dots(flecks, { size: 0.9, tone: "hi" }) + Ln(bowWave, { tone: "hi" });
    return { bed: seaBed, top, face, front: "" };
  }

  // card positions of the subjects each video shot frames (keel at its floating height), written next to the frames
  const keelF = M.levelFor(M.W_FLOAT) - M.DRAFT_FLOAT;
  const keelL = M.levelFor(M.W_LOAD) - M.DRAFT_LOAD;
  const A2 = (p) => at(p).map((v) => Math.round(v));
  const ANCHORS = {
    whole: A2([0, 20, keelF + 20]),
    waterlineMid: A2([20, 0, M.levelFor(M.W_FLOAT)]),
    waterlineAft: A2([-50, 0, M.levelFor(M.W_FLOAT)]),
    bottomMid: A2([10, 0, keelF + 3]),
    bottomFwd: A2([70, 0, keelF + 3]),
    hookHold3: A2([(covers[2].cx0 + covers[2].cx1) / 2, 4, keelL + D + 12]),
    hold3Deck: A2([(covers[2].cx0 + covers[2].cx1) / 2, 4, keelL + D + 4]),
    floodHold: A2([(fx0 + fx1) / 2, 4, keelL + 12]),
    floodBow: A2([fx1 + 20, 4, keelL + 12]),
    bow: A2([L2, 0, keelL + 14]),
    engine: A2([-113, 0, keelF + 14]),
    shipHang: A2([0, 10, HANG + D / 2]),
    cubeAir: A2([CUBE.x, CUBE.y, M.WL0 + 12]),
    cubeFloor: A2([CUBE.x, CUBE.y, TANK.floor + 4]),
    blockHang: A2([0, BLOCK_S / 4, HANG + D / 2 + 4]),
    blockFloor: A2([0, BLOCK_S / 4, TANK.floor + BLOCK_S / 2]),
    stemMark: A2([L2, 4, keelL + M.DRAFT_LOAD]),
    hookHigh: A2([(covers[2].cx0 + covers[2].cx1) / 2, 4, keelL + D + 50]),
    hole: A2([fx0 + 9, 0, keelL + 2]),
    tank: A2([0, 20, TANK.floor + 20]),
  };
  render.anchors = ANCHORS;
  render.P = P; // the film page's name tags project their anchors with this frame's camera
  return render;
  function render(st, cam, inner = false) {
    const off = k.translateAlong(P, [0, 0, st.keel - 0]);
    // the block's centre in the ship's own frame: where the parts gather (crush) or fly out from (re-form)
    const gather = [0, BLOCK_S / 4, D / 2];
    const blockHome = [0, BLOCK_S / 4, TANK.floor + BLOCK_S / 2 - st.keel];
    const placed = (item) => {
      const { at: p, g } = META.get(item);
      const a = st.arrive[g];
      let v = [0, 0, 0];
      let o = 1;
      if (st.crush > 0) { v = G.mul3(G.sub3(gather, p), st.crush); o = st.shipFade; }
      else if (a < 1) {
        v = st.fromBlock ? G.mul3(G.sub3(blockHome, p), 1 - a) : G.mul3(GROUPS[g].from, 1 - a);
        o = smooth(0, 0.35, a);
      }
      return { v, o };
    };
    const ship = shipItems.map((item) => {
      const { v, o } = placed(item);
      if (o <= 0.01) return "";
      const dyn = DYN.get(item);
      const svg = dyn ? dyn(st) : item.svg;
      if (!svg) return "";
      const moved = Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) > 0.01;
      return `<g data-name="${item.name}"${moved ? ` transform="${k.translateAlong(P, v)}"` : ""}${o < 0.99 ? ` opacity="${o.toFixed(2)}"` : ""}>${svg}</g>`;
    }).join("");
    // the cut lines and marks belong to the shell: they arrive and leave with it
    const shellA = st.arrive[0];
    const shellV = st.crush > 0 ? G.mul3(G.sub3(gather, [0, 0, D / 2]), st.crush) : shellA < 1 ? (st.fromBlock ? G.mul3(G.sub3(blockHome, [0, 0, D / 2]), 1 - shellA) : G.mul3(GROUPS[0].from, 1 - shellA)) : [0, 0, 0];
    const shellO = st.crush > 0 ? st.shipFade : smooth(0, 0.35, shellA);
    const cuts = shellO > 0.01 ? `<g transform="${k.translateAlong(P, shellV)}" opacity="${shellO.toFixed(2)}">${CUT_SVG}${holeSvg(st)}</g>` : "";
    const w = waterLayers(st);
    // the environment: tank walls rise into place, the crane rolls in on its rails
    const rise = smooth(2.35, 3.3, st.t);
    const tankT = `transform="${k.translateAlong(P, [0, 0, -30 * (1 - rise)])}" opacity="${rise.toFixed(2)}"`;
    const craneT = `transform="${k.translateAlong(P, [st.craneX, 0, 0])}"`;
    const props = (st.cubeZ !== null ? cubeSvg(st.cubeZ) : "") + (st.blockZ !== null && st.blockShow > 0.01 ? `<g opacity="${st.blockShow.toFixed(2)}">${blockSvg(st.blockZ)}</g>` : "")
      + splash(CUBE.x, CUBE.y + CUBE.s / 2, M.WL0, 4.8, st.t, 26, 9) + splash(0, BLOCK_S / 4, M.WL0, 13.6, st.t, 70, 24);
    // the film page draws its own paper; a standalone still gets a paper rect behind the drawing
    const card = inner ? "" : `<rect style="fill:#f7f6f2" x="-600" y="-600" width="${W + 1200}" height="${H + 1200}"/>`;
    const layer = (name, svg) => svg;
    const wrap = (body, label) => (inner ? `<g class="ship-fig iso">${body.join("")}</g>` : k.figureSvg({ width: W, height: H, label, body: [`<g class="ship-fig">`, ...body, "</g>"], standalone: "light" }));
    if (st.env === "sea") {
      const sea = seaLayers(st);
      return wrap([THEME, card, sea.bed, sea.top, layer("ship", `<g transform="${off}">${ship}${cuts}</g>`), sea.face, sea.front], "A sectional model of a container ship at sea, cut on its centreline.");
    }
    const water = st.wl > TANK.floor + 0.3;
    const body = [
      THEME, card, layer("back", STAND), `<g ${craneT}>${CRANEB}</g>`, layer("back", `<g ${tankT}>${TANKB}</g>`),
      water ? layer("top", w.top) : "",
      layer("ship", `<g transform="${off}">${ship}${cuts}</g>`),
      props,
      water ? layer("face", w.cutFace) : "",
      layer("front", `<g ${tankT}>${FRONT}</g>`), `<g ${craneT}>${CRANEF}</g>`, layer("crane", craneLayer(st)),
    ];
    return wrap(body, "A sectional model of a container ship in a test tank, cut on its centreline.");
  }
}

// ── the shots: a real camera per frame (azimuth and elevation orbit, zoom, a tracked subject) ─────────────────
// (mirrors src/ship/script.ts; 25.6-30.4 is the balance figure, Fig 1). Focus points are world points.
const ship3 = (st, x, y, z) => [x, y, z + st.keel];
const blockAt = (st) => [0, BLOCK_S / 4, (st.blockZ ?? TANK.floor) + BLOCK_S / 2];
const cubeAt = (st) => [CUBE.x, CUBE.y + CUBE.s / 2, (st.cubeZ ?? M.WL0 + 12) + CUBE.s / 2];
const HOLD3X = (HOLDS[2][0] + HOLDS[2][1]) / 2;
const [FX0, FX1] = HOLDS[M.FLOOD_HOLD];
const SHOT_PLAN = [
  { name: "hook", at: 0, end: 2.4, az: [-62, -38], el: [24, 28], zoom: [1.35, 1.1], focus: () => [0, 10, HANG + 12] },
  { name: "question", at: 2.4, end: 4.2, az: [-152, -128], el: [18, 24], zoom: [1.0, 1.08], focus: () => [0, 20, 32] },
  { name: "drop", at: 4.2, end: 6.0, az: [-18, -32], el: [16, 22], zoom: [3.0, 3.0], focus: cubeAt },
  { name: "sink", at: 6.0, end: 8.6, az: [-72, -56], el: [42, 46], zoom: [3.4, 3.4], focus: cubeAt },
  { name: "crush", at: 8.6, end: 11.2, az: [-44, -26], el: [26, 30], zoom: [1.4, 2.1], focus: () => [0, 8, HANG + D / 2] },
  { name: "hang", at: 11.2, end: 13.0, az: [-152, -136], el: [14, 22], zoom: [2.8, 2.8], focus: blockAt },
  { name: "plunge", at: 13.0, end: 14.6, az: [-28, -40], el: [22, 26], zoom: [2.6, 2.6], focus: blockAt },
  { name: "deep", at: 14.6, end: 15.8, az: [-76, -66], el: [44, 46], zoom: [3.0, 3.0], focus: blockAt },
  { name: "hollow", at: 15.8, end: 18.4, az: [-142, -112], el: [18, 26], zoom: [2.4, 1.4], focus: (st, s) => G.lerp3([0, BLOCK_S / 4, TANK.floor + BLOCK_S / 2], [0, 10, HANG + 12], s) },
  { name: "lower", at: 18.4, end: 20.4, az: [-18, -34], el: [20, 27], zoom: [1.1, 1.25], focus: (st) => ship3(st, 0, 10, 12) },
  { name: "push", at: 20.4, end: 22.8, az: [-8, -24], el: [10, 14], zoom: [2.8, 2.8], focus: (st, s) => [lerp(-40, 20, s), 0, st.wl] },
  { name: "pushback", at: 22.8, end: 25.6, az: [-62, -46], el: [22, 18], zoom: [3.4, 3.4], focus: (st, s) => ship3(st, lerp(10, 60, s), 6, 3) },
  { name: "load", at: 30.4, end: 31.5, az: [-30, -42], el: [30, 32], zoom: [2.6, 2.6], focus: (st) => ship3(st, HOLD3X, 4, D + 14) },
  { name: "pumps", at: 31.5, end: 32.6, az: [-48, -62], el: [28, 24], zoom: [4.4, 4.4], focus: (st) => ship3(st, -100, 6, 5) },
  { name: "mark", at: 32.6, end: 35.0, az: [-6, -16], el: [12, 16], zoom: [4.6, 5.6], focus: (st) => ship3(st, M.stemX(M.DRAFT_LOAD), 4, M.DRAFT_LOAD) },
  { name: "stop", at: 35.0, end: 37.0, az: [-150, -140], el: [24, 32], zoom: [2.2, 2.2], focus: (st) => ship3(st, HOLD3X, 4, D + 18 + 40 * st.hookLift) },
  { name: "hole", at: 37.0, end: 39.4, az: [-22, -38], el: [4, 10], zoom: [3.8, 3.8], focus: (st) => ship3(st, FX0 + 9, 0, 2) },
  { name: "rooms", at: 39.4, end: 40.9, az: [-62, -72], el: [44, 48], zoom: [3.6, 3.6], focus: (st) => ship3(st, (FX0 + FX1) / 2, 6, 10) },
  { name: "wall", at: 40.9, end: 42.4, az: [-40, -58], el: [30, 34], zoom: [4.0, 4.0], focus: (st) => ship3(st, FX0, 8, 12) },
  { name: "still", at: 42.4, end: 44.4, az: [-18, -34], el: [20, 26], zoom: [2.0, 1.2], focus: (st, s) => ship3(st, lerp(140, 0, s), lerp(0, 10, s), 14) },
  { name: "engine", at: 44.4, end: 45.6, az: [-50, -62], el: [26, 30], zoom: [3.6, 3.6], focus: (st) => ship3(st, -113, 3, 14) },
  { name: "seaWide", at: 45.6, end: 48.0, az: [-150, -118], el: [16, 22], zoom: [1.2, 1.05], focus: () => [0, 20, M.WL0 + 6] },
  { name: "seaHigh", at: 48.0, end: 50.0, az: [-60, -30], el: [40, 32], zoom: [1.0, 1.1], focus: () => [0, 30, M.WL0] },
];
const ease = (s) => s * s * (3 - 2 * s);
// One shot's own camera at plan time t (its orbit, zoom and tracked subject run on through the glide windows).
function shotView(shot, t, st) {
  const s = ease(Math.min(1, Math.max(0, (t - shot.at) / (shot.end - shot.at))));
  return { name: shot.name, az: lerp(shot.az[0], shot.az[1], s), el: lerp(shot.el[0], shot.el[1], s), zoom: lerp(shot.zoom[0], shot.zoom[1], s), focus: shot.focus(st, s) };
}
// The film camera never cuts: it glides from one shot's camera to the next over GLIDE seconds centred on the cut
// (even zoom in log space, the shortest way round in azimuth), and `blur` reports how fast it is moving so the page
// can blur the glide (the film skill's "blurry glides").
export const GLIDE = 1.0;
export function viewAt(t, st) {
  const i = Math.max(0, SHOT_PLAN.findIndex((s) => t >= s.at && t < s.end));
  const shot = SHOT_PLAN[i];
  const near = [i > 0 && t - shot.at < GLIDE / 2 ? [SHOT_PLAN[i - 1], shot, shot.at] : null, i < SHOT_PLAN.length - 1 && shot.end - t < GLIDE / 2 ? [shot, SHOT_PLAN[i + 1], shot.end] : null].find(Boolean);
  if (!near) return { ...shotView(shot, t, st), blur: 0 };
  const [a, b, cut] = near;
  const u = ease(Math.min(1, Math.max(0, (t - (cut - GLIDE / 2)) / GLIDE)));
  const va = shotView(a, Math.min(t, a.end), st);
  const vb = shotView(b, Math.max(t, b.at), st);
  let dAz = vb.az - va.az;
  dAz = ((dAz + 540) % 360) - 180;
  const zoom = va.zoom * Math.pow(vb.zoom / va.zoom, u);
  const focus = G.lerp3(va.focus, vb.focus, u);
  // how much the picture changes across the glide: angles, zoom, and how far the subject moves on screen
  const change = Math.abs(dAz) / 30 + Math.abs(vb.el - va.el) / 20 + Math.abs(Math.log(vb.zoom / va.zoom)) + G.len3(G.sub3(vb.focus, va.focus)) / 60;
  return { name: u < 0.5 ? a.name : b.name, az: va.az + dAz * u, el: lerp(va.el, vb.el, u), zoom, focus, blur: Math.sin(Math.PI * u) * Math.min(1, change) };
}
export { stateAt, camera, KEYS, SHOT_PLAN, BLOCK_S, CUBE, HANG, HOLDS, TANK, D, L2, W, H };
