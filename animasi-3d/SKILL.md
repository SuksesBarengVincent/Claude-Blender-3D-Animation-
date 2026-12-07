---
name: animasi-3d
description: Render, change or remake the 3D cutaway ship explainer "Why doesn't a 200,000-ton steel ship sink?" (vertical 1080x1920, 50.6 s), a sectional container ship drawn as live isometric SVG and stepped frame by frame in headless Chrome. Use it when someone wants to render the ship film, change its camera, script, numbers or colours, or use it as the template for another "cut it open" 3D explainer short (a plane, a submarine, a dam, a building), even if they only say "make one like the ship video".
license: MIT
compatibility: Node 22+, Google Chrome, ffmpeg. `npm install` in this folder (esbuild). No paid service is needed to render.
---

# Animasi 3D: the ship film

One pure model drives everything on screen. `model.mjs` holds the ship's numbers (hull shape, draft, tank level,
load line, flooding); `figure.mjs` draws the ship from them, cut on its centreline; `live.js` asks for the right
moment every frame; `film/timeline.mjs` hangs that moment on a spoken word. Change a number in the model and the
picture, the counters and the readouts all follow.

## Files

| File | Role |
|---|---|
| `model.mjs` | Truth model. Scale 1 unit = 1.33 m of a 400 m, 61 m-beam ship. A body floats where the water it pushes aside equals its weight. |
| `figure.mjs` | The ship figure: framed hull, double bottom, seven watertight bulkheads, six holds of containers, running main engine, shaft, propeller, rudder, bridge, funnel, crane, tank and sea. Exports `stateAt(t)`, `viewAt(t, st)`, `camera(view)` and the depth-key store. |
| `balance.mjs` | Fig 1, the displacement balance, shown from plan 25.6 s to 30.4 s. |
| `keys.mjs` | Settles the depth (painter's) order for every camera angle in Node and saves `film/keys.json`, so the page never settles. |
| `live.js` | The `FIGURE.frame(t, K)` hook the film page calls each frame. |
| `film/timeline.mjs` | Keys per spoken word. `warp` maps film time onto the figure's plan time beat by beat. |
| `voice/script.json` | Ten beats: caption, spoken text and plan window per beat. |
| `voice/provisional.mjs` | Spreads each caption's words over its plan window until a real narration exists. |
| `build.mjs`, `entry.mjs` | Bundle the figure with esbuild and write `film/film.html` (540x960 page, 2x = 1080x1920). |
| `scripts/record.mjs` | Steps `window.__film.seek(t)` in headless Chrome and pipes frames into ffmpeg. |
| `kit/` | The isometric drawing kit (`iso-kit`, `lathe`, `tube`, `gl`, `audit`) and the film kit (`film-page`, `film-timeline`, `film-kit.js`, `film.css`). |

## Render

```bash
npm install
node voice/provisional.mjs   # skip once voice/words.json comes from a real take
node film/timeline.mjs       # -> film/timeline.json
node build.mjs               # -> film/film.html
node scripts/record.mjs --project .                  # -> film/video.mp4
node scripts/record.mjs --project . --stills 3.3,21.5,40   # -> shots/film-<t>.png
```

Check stills before a full render: a full render is 1,518 frames.

## The story (plan seconds)

| Beat | Plan | What happens |
|---|---|---|
| b0 | 0.25-2.3 | "200,000 tons of steel… and it floats." The ship builds itself; the counter climbs |
| b1 | 2.4-4.1 | "Steel sinks. So how? Let's cut one open." |
| b2 | 4.25-8.5 | A steel cube sinks in the tank: steel is 8x heavier than water |
| b3 | 8.65-15.7 | The whole ship is crushed into one block, same 200,000 tons, and sinks |
| b4 | 15.85-18.3 | The trick is the air: it unfolds into a hollow hull |
| b5 | 18.45-25.5 | Lowered in, it shoves water out of the way; the water shoves back |
| b6 | 25.65-30.3 | Fig 1: 200,000 tons moved, the push matches the weight, it floats |
| b7 | 30.45-36.9 | More cargo, it sits deeper, until the sea touches the load line |
| b8 | 37.05-44.3 | A hole: steel walls seal one room, it floods, the ship stays up |
| b9 | 44.45-49.9 | "It's how much ocean it pushes away…" and it loops to the start (film ends at 50.6) |

## Changing it

- **Words or pacing:** edit `voice/script.json`, run `voice/provisional.mjs` (or record a take), then
  `film/timeline.mjs` and `build.mjs`. The picture stretches to the words through `warp`; the figure does not
  change.
- **Numbers:** edit `model.mjs` only. Every readout, the draft and the waterline come from it. Keep each number
  sourced (see Sources).
- **Camera or figure:** edit `viewAt` or the parts in `figure.mjs`, then run `node keys.mjs`. It only settles
  angles that are new, at 12-60 s each, and the build fails to look right without them.
- **Colours and title chip:** the `css` string in `build.mjs` and `kit/film.css`.

## Making another object from it

Copy the folder, then replace in this order: research and sources first, then `model.mjs` (a pure function of
time), then the figure's parts and its `stateAt`/`viewAt`, then `voice/script.json` with one plan window per beat,
then `film/timeline.mjs`, `keys.mjs`, build and stills. Rules that made the ship work:

- Every shot is 3 s or less, and the camera keeps moving (slow orbit, glides between shots, sparing slow push-ins).
- One idea per film (here: displacement), plus at most two payoffs (load line, bulkheads).
- Every number on screen comes from the model, and every model number has a source.
- No rewinds; the last frame loops into the first.

## Sources for the ship numbers

- Steel about 7.85 g/cm3, seawater about 1.025 g/cm3: OpenStax College Physics 11.7 "Archimedes' Principle".
- Largest container ships (about 400 m long, 61 m wide, about 240,000 t deadweight): Maritime Executive,
  VesselFinder. The model is a generic container ship; no real ship is named.
- 200,000 t / 7.85 t/m3 = about 25,500 m3, a cube about 29 m a side.
- Load line: International Convention on Load Lines. Watertight bulkheads split the hull into sealed rooms.
