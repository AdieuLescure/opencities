// The Provo City Center Temple: a red brick Gothic Revival body on a stone plinth, with arched windows in three stories, a stone cornice, a hipped slate roof, four corner towers with conical caps, a square central tower with arched openings, a white spire, a gold angel Moroni, and a portico on the front.
// Footprint from OpenStreetMap way 423053845. Height is the published 150 feet (45.7 m) from churchofjesuschristtemples.org. Proportions and details come from openly licensed 2021 photos on Wikimedia Commons.
//   node site/scripts/art/provo-city-center-temple.mjs OUT.glb
import { kit, rect } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Say where to save it: node site/scripts/art/provo-city-center-temple.mjs OUT.glb");
const k = kit();
const BRICK = "brick #9b5a45", BRICK2 = "brick #8a4e3b", TRIM = "stone #e2d9c8", PLINTH = "stone #bfb6a3", SLATE = "slate #4b5156", GLASS = "glass #3f5061", GLOW = "glass #cdb97a", WHITE = "paint #f1f0ec", GOLD = "gold #d4a24a", IRON = "metal #2b2e30";

const W = 46, D = 26, PLINTH_H = 1.1, EAVE = 12.4, SPIRE_BASE = 27.2, TOP = 45.7;
const body = rect(0, 0, W, D), ring = (o) => rect(0, 0, W + 2 * o, D + 2 * o);

// Plinth and the brick walls, drawn as real wall runs with arched windows.
k.prism(PLINTH, ring(0.5), 0, PLINTH_H);
k.molding(TRIM, ring(0.5), [[0.25, PLINTH_H], [0.25, PLINTH_H + 0.25]]);
const runs = [[[-W / 2, -D / 2], [W / 2, -D / 2]], [[W / 2, -D / 2], [W / 2, D / 2]], [[W / 2, D / 2], [-W / 2, D / 2]], [[-W / 2, D / 2], [-W / 2, -D / 2]]];
for (const [a, b] of runs) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const w = k.wall(BRICK, a, b, PLINTH_H, EAVE);
  for (let u = 4; u <= long - 4; u += 4.2) {
    // Lower story: square openings. Middle and upper: round-headed windows.
    w.window(u, 2.0, 4.6, 1.7, { arch: "flat", deep: 0.4, glass: GLASS, frame: TRIM, jamb: TRIM, bars: 1, bar: 0.06, sill: 1 });
    w.window(u, 5.6, 8.9, 1.8, { arch: "round", deep: 0.4, glass: GLASS, frame: TRIM, jamb: TRIM, bars: 2, bar: 0.06, hood: 0.18, hoodOf: TRIM, hoodWide: 0.14, sill: 1, parts: 12 });
    w.window(u, 9.6, 11.2, 1.4, { arch: "round", deep: 0.35, glass: GLOW, frame: TRIM, jamb: TRIM, bars: 1, bar: 0.05, parts: 10 });
  }
  w.course(TRIM, 0, long, [[0.25, EAVE - 0.8], [0.3, EAVE - 0.6], [0.5, EAVE - 0.5], [0.5, EAVE - 0.2], [0.25, EAVE]]);
  w.block(TRIM, 0.3, long - 0.3, PLINTH_H + 0.1, PLINTH_H + 0.9, 0.12);
  w.done();
}

// The hipped slate roof and its eaves.
k.skin(SLATE, [[body, EAVE], [k.inset(body, 6.5), EAVE + 5.2]], { cap: true });
k.molding(TRIM, body, [[0.7, EAVE], [0.7, EAVE + 0.35]]);

// Four corner towers: stone bases, brick shafts, pinnacles and conical slate caps.
for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  const x = sx * (W / 2 + 0.5), y = sy * (D / 2 + 0.5);
  k.lathe(PLINTH, x, y, [[3.7, 0], [3.7, 1.2], [3.5, 1.3], [3.5, 1.2], [3.2, 1.1], [0.01, 1.1]], 20);
  k.lathe(BRICK, x, y, [[3.3, 1.2], [3.1, 12.6], [3.3, 12.9], [3.3, 17.2], [3.5, 17.4], [3.5, 17.6]], 20);
  for (let z = 14.4; z < 16.8; z += 1.2) k.lathe(TRIM, x, y, [[3.25, z], [3.35, z], [3.35, z + 0.2], [3.25, z + 0.2]], 20);
  k.pinnacle(TRIM, x, y, 0.75, 17.6, 21.6, { n: 6, crockets: true });
  k.lathe(SLATE, x, y, [[3.7, 17.6], [2.6, 21.5], [1.4, 25.6], [0.01, 27.4]], 20);
  k.lathe(TRIM, x, y, [[0.2, 27.2], [0.14, 27.6], [0.01, 27.9]], 8);
}

// The central tower: a square stone tower over the roof, with arched openings and a clock band.
const tw = 8.8;
k.box(BRICK2, 0, 0, tw, tw, EAVE + 2.5, 22.5);
k.box(TRIM, 0, 0, tw + 0.9, tw + 0.9, 22.5, 22.9);
k.box(BRICK, 0, 0, tw - 1.4, tw - 1.4, 22.9, 27.0);
k.box(TRIM, 0, 0, tw + 0.6, tw + 0.6, 27.0, 27.5);
k.pinnacle(TRIM, 0, 0, 1.0, 27.5, 33.5, { n: 4, crockets: true, turn: 45 });
for (const [sx, sy, rot] of [[0, 1, 0], [0, -1, 0], [1, 0, 90], [-1, 0, 90]]) {
  for (const z of [17.5, 21.2]) k.box(GLOW, sx * (tw / 2 + 0.08), sy * (tw / 2 + 0.08), rot ? 0.2 : 1.6, rot ? 1.6 : 0.2, z, z + 2.6);
  k.box(TRIM, sx * (tw / 2 + 0.14), sy * (tw / 2 + 0.14), rot ? 0.25 : 2.2, rot ? 2.2 : 0.25, 25.1, 25.4);
  k.box(WHITE, sx * (tw / 2 + 0.25), sy * (tw / 2 + 0.25), rot ? 0.4 : 3.6, rot ? 3.6 : 0.4, 24.5, 25.0);
}
// Clock faces on the four sides of the belfry.
k.box(WHITE, 0, 0, tw + 0.5, tw + 0.5, 25.4, 25.8);
k.lathe(WHITE, 0, 0, [[3.2, 27.5], [2.6, 29.6], [1.8, 32.4], [1.1, 35.6], [0.55, 39.4], [0.2, 42.4], [0.02, 43.6]], 12);
k.lathe(TRIM, 0, 0, [[3.4, 27.5], [3.4, 27.8], [3.0, 27.8], [3.0, 27.5]], 12);
k.lathe(GOLD, 0, 0, [[0.14, 43.6], [0.12, 43.9], [0.01, 44.1]], 8);
k.angel(0, 0, 43.8, 1.9, 90, { gold: GOLD });

// The portico on the south front: four columns carry a flat roof, with steps below.
const fy = -D / 2 - 2.6;
for (const x of [-7.5, -2.5, 2.5, 7.5]) k.lathe(TRIM, x, fy, [[0.5, 0], [0.42, 0.4], [0.36, 1.0], [0.36, 8.2], [0.5, 8.5], [0.5, 8.9]], 14);
k.prism(TRIM, rect(0, fy, 18, 5.2), 8.9, 9.6);
k.prism(TRIM, rect(0, fy, 17, 4.6), 9.6, 9.9);
k.skin(TRIM, [[rect(0, fy, 18.6, 5.2), 9.9], [rect(0, fy, 1.6, 1.2), 12.6]], { cap: true });
k.molding(WHITE, rect(0, fy, 18.6, 5.2), [[0.2, 9.9], [0.2, 10.1]]);
for (let i = 0; i < 3; i++) k.prism(PLINTH, rect(0, fy - 2.2 - i * 0.7, 12 - i * 1.2, 0.8), 0, 0.3 * (i + 1));
k.box(GLOW, 0, -D / 2 - 0.1, 2.6, 0.2, 2.4, 6.4);

k.save(out);
