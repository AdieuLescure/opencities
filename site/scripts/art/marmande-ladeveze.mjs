// The Jacques Ladévèze sports hall of Marmande as a detailed model, from the outside.
//   BY=your-github-username node site/scripts/art/marmande-ladeveze.mjs FOLDER
// Everything with a number comes from the raw points of IGN's laser scan (LiDAR HD), which also hit the walls: the stepped screen wall on Rue du Stade, its canopy and steps,
// 19 bays of recessed windows on each long side, the ledges of the entrance gable, landings, eaves, ridges and the chimney. Windows look as they do from the inside.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { east, north, south, turnOnto, west } from "./marmande-tools.mjs";
import { masonry } from "./masonry.mjs";

const folder = process.argv[2], BY = process.env.BY;
if (!folder || !BY) { console.error("Name a folder for the model, and set BY to your GitHub username"); process.exit(1); }
const PLACE = fileURLToPath(new URL("../../../places/fr/marmande", import.meta.url)), ID = "w155661176", AT = [44.5052235, 0.1609032];
const { abs, max, min } = Math;
const WALL = "paint #d9d5ca", FRONT = "paint #e4e0d6", FOOT = "concrete #a7a59f", SLAB = "concrete #b5b2aa", TOP = "concrete #c9b48f", SHEET = "concrete #7a7873", RUST = "concrete #7f665f", PATCH = "concrete #5f514c", ZINC = "metal #9aa2a6", PALE = "metal #c3cfd6", FRAME = "paint #eef0ee", FROST = "glass #b4c2c8", GLASS = "glass #46535b", BLUE = "metal #27506b", DOOR = "paint #e8e8e4", STACK = "concrete #8d8a84";
const LOW = -1.4;

// u runs from Rue du Stade toward the entrance, v toward the alley with the entrance. Heights count from 30.47 m above the sea, and the hall's floor is at 0.45 m.
const FLOOR = 0.45, BAY = 2.765, PIER = 0.7, FIRST = -32.83, AXES = Array.from({ length: 20 }, (_, i) => FIRST + BAY * i), JOIN = 19.95;
const SE = -12.2, NW = 13.05, RIDGE = 0.35, SILL = 2.72, HEAD = 6.1, DEEP = 0.5;

/** The hall. `far` is the light version for people who are more than about 600 m away: the same walls, roofs and openings, without frames, bars and depth. */
function draw(far) {
const k = masonry(), { s } = k;
/** An opening of the light version: only its glass, a little in front of a wall without holes. */
const flat = (f, u0, u1, y0, y1, m) => { k.pane(m, f, u0, u1, y0, y1, 0.04); };
const wall = (m, f, a, b, y0, y1, d, holes) => { if (far) { k.wall(m, f, a, b, y0, y1, d); for (const h of holes) flat(f, h.u0, h.u1, h.y0, h.y1, h.m); } else k.wall(m, f, a, b, y0, y1, d, holes); };

/** A window as seen from the inside: two frames over each other, both split in the middle, with frosted glass. */
const frosted = (f, u0, u1, y0, y1, deep, rows = 4, cols = 1) => ({ u0, u1, y0, y1, deep, m: FROST, fill: (h, d) => {
  k.pane(FROST, f, u0, u1, y0, y1, d);
  const high = (y1 - y0) / rows, wide = (u1 - u0) / cols;
  for (let i = 0; i <= rows; i++) { const w = i % 2 ? 0.03 : 0.055, y = min(max(y0 + high * i, y0 + w), y1 - w); k.block(FRAME, f, u0, u1, y - w, y + w, d, d + 0.07); }
  for (let i = 0; i <= cols; i++) { const x = min(max(u0 + wide * i, u0 + 0.055), u1 - 0.055); k.block(FRAME, f, x - 0.055, x + 0.055, y0, y1, d, d + 0.075); }
} });
/** A pair of doors, glazed or solid. */
const doors = (f, u, w, y1, m, glazed, deep = 0.18) => ({ u0: u - w / 2, u1: u + w / 2, y0: FLOOR, y1, deep, m: glazed ? GLASS : m, fill: (h, d) => {
  k.pane(glazed ? GLASS : m, f, h.u0, h.u1, FLOOR, y1, d);
  for (const x of [h.u0, u - 0.05, h.u1 - 0.1]) k.block(m, f, x, x + 0.1, FLOOR, y1, d, d + 0.06);
  for (const y of glazed ? [FLOOR, FLOOR + 0.95, y1 - 0.1] : [FLOOR, y1 - 0.1]) k.block(m, f, h.u0, h.u1, y, y + (y === FLOOR && glazed ? 0.28 : 0.1), d, d + 0.06);
  for (const e of [-1, 1]) k.block(ZINC, f, u + e * 0.13 - 0.015, u + e * 0.13 + 0.015, FLOOR + 0.8, FLOOR + 1.3, d + 0.06, d + 0.11);
} });

// ---------- The long sides ----------
for (const [f, out, side] of [[south(SE), 1, "se"], [north(NW), -1, "nw"]]) {
  const span = (a, b) => (out > 0 ? [a, b] : [-b, -a]), holes = [];
  for (let i = 0; i < 19; i++) {
    const [a, b] = span(AXES[i] + PIER / 2, AXES[i + 1] - PIER / 2);
    // The four bays by the street have no windows: the points cover the wall there. Behind it lies the block at the end of the 44 m long hall.
    if (i >= 4) holes.push(frosted(f, a, b, SILL, HEAD, DEEP));
  }
  // Fire exits, where the scan has landings.
  for (const bay of side === "nw" ? [9, 15] : [9]) { const u = (AXES[bay] + AXES[bay + 1]) / 2; holes.push(doors(f, u * out, 1.4, 2.56, DOOR, false)); }
  const [a, b] = span(-32, JOIN);
  wall(WALL, f, a, b, LOW, 7.45, 0, holes);
  k.block(FOOT, f, a, b, LOW, 0.4, 0, 0.03);
  // Sills, a little in front of the wall.
  if (!far) for (const h of holes) if (h.y0 === SILL) k.block(FRAME, f, h.u0 - 0.05, h.u1 + 0.05, SILL - 0.07, SILL, -DEEP + 0.05, 0.05);
}
for (const [u0, u1] of [[8.75, 11.75], [-8.1, -5.85]]) k.block(SLAB, north(NW), -u1, -u0, LOW, FLOOR, 0, 1.72);
k.block(SLAB, south(SE), -8.1, -5.6, LOW, 0.4, 0, 0.9);

// ---------- The long roof ----------
const slope = (v) => 11.9 - (abs(v - RIDGE) * 4.4) / 13;
{
  const A = -32, B = 26.4, edge = (e) => (e > 0 ? 13.5 : -12.62);
  for (const e of [-1, 1]) {
    const v = edge(e), y = slope(v), p = (u, w, h) => [u, h, -w];
    // Along the block's wall the roof stops, and beyond it only the part above the other roof shows.
    const cut = (w) => 20.15 + (max(0, slope(w) - 8.6) / 0.475), n = far ? 2 : 14, line = Array.from({ length: n + 1 }, (_, i) => v + ((RIDGE - v) * i) / n);
    for (let i = 0; i < n; i++) { const [a, b] = [line[i], line[i + 1]], P = [p(A, a, slope(a)), p(cut(a), a, slope(a)), p(cut(b), b, slope(b)), p(A, b, slope(b))]; e > 0 ? s.quad(SHEET, P[1], P[0], P[3], P[2]) : s.quad(SHEET, ...P); }
    // The rows of sheets overlap.
    if (!far) for (let i = 1; i < 6; i++) { const w = v + ((RIDGE - v) * i) / 6, h = slope(w); s.bar(SHEET, [A, h + 0.012, -w], [cut(w), h + 0.012, -w], 0.09, 0.05); }
    // Under the eaves, and the gutter.
    const f = e > 0 ? north(v) : south(v), [a, b] = e > 0 ? [-JOIN, 32] : [-32, JOIN], deep = e > 0 ? v - NW : SE - v;
    s.quad(WALL, f.at(a, y - 0.12, -deep), f.at(b, y - 0.12, -deep), f.at(b, y - 0.12, 0), f.at(a, y - 0.12, 0)); k.pane(ZINC, f, a, b, y - 0.12, y, 0); k.block(ZINC, f, a, b, y - 0.14, y - 0.02, 0, 0.12);
  }
  s.bar(SHEET, [A, 11.93, -RIDGE], [26, 11.93, -RIDGE], 0.42, 0.09);
}

// ---------- The stepped screen wall on Rue du Stade ----------
{
  const f = west(-32.45), L = -13.1, R = 12.7, l = -8.7, r = 8.2, T = 9.12, H = 12, back = -0.55;
  // Doors under the canopy can't be seen in the scan.
  const holes = [[-3.95, -0.6], [0.8, 3.8]].map(([a, b]) => frosted(f, a, b, 5.88, 7.7, 0.32, 2, 2)), ways = [-4.6, -0.25, 4.1].map((u) => doors(f, u, 1.9, 2.75, BLUE, true, 0.25));
  wall(FRONT, f, l, r, LOW, H, 0, [...holes, ...ways]); k.wall(FRONT, f, L, l, LOW, T, 0); k.wall(FRONT, f, r, R, LOW, T, 0);
  if (!far) for (const h of holes) k.block(FRAME, f, h.u0 - 0.08, h.u1 + 0.08, 5.8, 5.88, -0.28, 0.08);
  // Its back and its two ends.
  const b = east(-32.45 - back); k.pane(FRONT, b, -r, -l, 7, H, 0); k.pane(FRONT, b, -l, -L, 7, T, 0); k.pane(FRONT, b, -R, -r, 7, T, 0);
  for (const [x, y0, y1, e] of [[L, LOW, T, -1], [R, LOW, T, 1], [l, T, H, -1], [r, T, H, 1]]) { const p = [f.at(x, y0, 0), f.at(x, y0, back), f.at(x, y1, back), f.at(x, y1, 0)]; e < 0 ? s.quad(FRONT, p[1], p[0], p[3], p[2]) : s.quad(FRONT, ...p); }
  // Copings on both steps.
  k.block(FRAME, f, l - 0.12, r + 0.12, H, H + 0.11, back - 0.05, 0.5); k.block(FRAME, f, L - 0.12, l, T, T + 0.1, back - 0.05, 0.5); k.block(FRAME, f, r, R + 0.12, T, T + 0.1, back - 0.05, 0.5);
  k.block(FOOT, f, L, R, LOW, FLOOR + 0.25, 0, 0.03);
  // The canopy, the steps along the wall with a ramp at each end, and the platform in front of them.
  k.block(FRONT, f, -7.35, 6.95, 4.4, 4.65, 0, 1.7); k.block(ZINC, f, -7.38, 6.98, 4.65, 4.69, 0, 1.73);
  k.block(SLAB, f, -9.9, 9.5, LOW, FLOOR, 0, 2.1);
  for (const [a, b, e] of [[-11.9, -9.9, -1], [9.5, 11.2, 1]]) {
    const [y0, y1] = e < 0 ? [-0.4, FLOOR] : [FLOOR, -0.4]; s.quad(SLAB, f.at(a, y0, 2.1), f.at(b, y1, 2.1), f.at(b, y1, 0), f.at(a, y0, 0)); s.quad(SLAB, f.at(a, LOW, 2.1), f.at(b, LOW, 2.1), f.at(b, y1, 2.1), f.at(a, y0, 2.1));
  }
  k.block(SLAB, f, -4.4, 4.35, LOW, FLOOR, 2.1, 4.85); k.pane(TOP, { at: (u, y, d) => f.at(u, FLOOR + 0.012, 2.1 + y) }, 4.3, -4.35, 0, 2.7, 0);
}

// ---------- The entrance block, with its roof across ----------
{
  const U0 = JOIN, U1 = 33.3, V0 = -11.72, V1 = 13.22, MID = 26.5, PEAK = 11.55, roof = (u) => PEAK - abs(u - MID) * (u > MID ? 0.42 : 0.475), out0 = -12.15, out1 = 13.66;
  const g = north(V1), h = south(V0), top = (x) => roof(-x) - 0.1;
  // The gable over the entrance is closed up to 5.4 m. Above, the laser found only three ledges, as over the hall's glass, so it is drawn with frosted glass.
  wall(WALL, g, -U1, -U0, LOW, 5.36, 0, [doors(g, -30.55, 1.9, 2.62, BLUE, true, 0.22), doors(g, -22.25, 1.75, 2.62, BLUE, false, 0.22)]);
  k.block(FOOT, g, -U1, -U0, LOW, FLOOR + 0.2, 0, 0.03);
  const tier = (y0, y1, a, b, n) => {
    const line = (x, y) => min(y, top(x)), wide = (b - a) / n;
    for (let i = 0; i < n; i++) { const x = a + wide * i, z = x + wide, m = -MID, xs = x < m && z > m ? [x, m, z] : [x, z]; for (let j = 0; j + 1 < xs.length; j++) if (max(top(xs[j]), top(xs[j + 1])) > y0) k.slab(FROST, g, [[xs[j], y0], [xs[j + 1], y0], [xs[j + 1], max(y0 + 0.01, line(xs[j + 1], y1))], [xs[j], max(y0 + 0.01, line(xs[j], y1))]], -0.14, -0.12); }
    if (!far) for (let i = 0; i <= n; i++) { const x = min(max(a + wide * i, a + 0.05), b - 0.05), y = line(x, y1); if (y > y0 + 0.05) k.block(FRAME, g, x - 0.05, x + 0.05, y0, y, -0.13, -0.03); }
    k.block(FRAME, g, a - 0.06, b + 0.06, y0 - 0.1, y0, -0.14, 0.14);
  };
  const [many, few] = far ? [1, 1] : [7, 3]; tier(5.46, 7.2, -32.95, -20.3, many); tier(7.3, 9.02, -32.95, -20.3, many); tier(9.12, 11.5, -29.2, -24.05, few);
  // What stands between the glass and the roof's edge.
  for (const [a, b] of [[-U1, -32.95], [-20.3, -U0]]) k.slab(WALL, g, [[a, 5.36], [b, 5.36], [b, top(b)], [a, top(a)]], -0.2, 0);
  k.slab(WALL, g, [[-32, 9.02], [-29.2, 9.02], [-29.2, top(-29.2)]], -0.2, 0); k.slab(WALL, g, [[-24.05, 9.02], [-21.3, 9.02], [-24.05, top(-24.05)]], -0.2, 0);
  k.slab(WALL, h, [[U0, LOW], [U1, LOW], [U1, top(-U1)], [MID, PEAK - 0.1], [U0, top(-U0)]], -0.25, 0);
  k.wall(WALL, east(U1), V0, V1, LOW, 8.6, 0); k.block(FOOT, east(U1), V0, V1, LOW, FLOOR + 0.2, 0, 0.03);
  // Above the hall's eaves, the block's own wall shows on both sides.
  k.wall(WALL, west(U0), -V1, -V0, 6.9, roof(U0) - 0.05, 0); k.pane(WALL, west(U0), -V1, -NW, LOW, 6.9, 0);
  // The roof, 12 cm thick, with pale edges.
  const p = (u, v, d = 0) => [u, roof(u) - d, -v], E0 = 19.7, E1 = 33.56;
  s.quad(RUST, p(MID, out0), p(E1, out0), p(E1, out1), p(MID, out1)); s.quad(RUST, p(E0, out0), p(MID, out0), p(MID, out1), p(E0, out1));
  s.quad(WALL, p(MID, out1, 0.12), p(E1, out1, 0.12), p(E1, out0, 0.12), p(MID, out0, 0.12)); s.quad(WALL, p(E0, out1, 0.12), p(MID, out1, 0.12), p(MID, out0, 0.12), p(E0, out0, 0.12));
  for (const v of [out0, out1]) for (const [a, b] of [[E0, MID], [MID, E1]]) s.bar(PALE, [a, roof(a) - 0.05, -v], [b, roof(b) - 0.05, -v], 0.07, 0.24);
  k.block(ZINC, east(E1), out0, out1, roof(E1) - 0.16, roof(E1) - 0.02, 0, 0.13);
  s.bar(RUST, [MID, PEAK + 0.03, -out0], [MID, PEAK + 0.03, -out1], 0.42, 0.09);
  // Darker squares in the sheets, as the aerial photos show them.
  const patch = (u, v) => { const a = 0.42, q = (x, y) => [u + x, roof(u + x) + 0.02, -(v + y)]; s.quad(PATCH, q(-a, -a), q(a, -a), q(a, a), q(-a, a)); };
  if (!far) for (const u of [28.3, 31.1]) for (let i = 0; i < 5; i++) for (const d of [0, 1.65]) patch(u, 10.9 - 4.8 * i - d);
  if (!far) for (const v of [11.2, 4.9, 1.5, -0.3, -3.3]) patch(24.3, v);
  // The chimney.
  s.box(STACK, 26.1, 5.62, 0.8, 0.95, 10.6, 12.78); s.box(SLAB, 26.1, 5.62, 0.98, 1.13, 12.78, 12.92);
  // The landing in front of the entrance, with steps at its end and the ramp along the hall.
  k.block(SLAB, g, -32.1, -19.95, LOW, FLOOR, 0, 2.1); for (let i = 1; i < 5; i++) k.block(SLAB, g, -32.1 - 0.3 * i, -31.8 - 0.3 * i, LOW, FLOOR - 0.17 * i, 0, 2.1);
  const r = north(NW); s.quad(SLAB, r.at(-19.95, FLOOR, 2.05), r.at(-12.9, 0.06, 2.05), r.at(-12.9, 0.06, 0), r.at(-19.95, FLOOR, 0)); s.quad(SLAB, r.at(-19.95, LOW, 2.05), r.at(-12.9, LOW, 2.05), r.at(-12.9, 0.06, 2.05), r.at(-19.95, FLOOR, 2.05));
}

// The map's ground at the middle is 16 cm higher than the zero of these heights.
k.lower(0.16);
turnOnto(k, AT, 45);
return k.save();
}
const file = join(folder, "salle-jacques-ladeveze.glb"), light = join(folder, "salle-jacques-ladeveze-light.glb"), plain = join(PLACE, "buildings", `${ID}.json`);
writeFileSync(file, draw(false)); writeFileSync(light, draw(true));
if (existsSync(plain)) rmSync(plain);
await addLandmark(PLACE, file, { id: "salle-jacques-ladeveze", name: "Salle Jacques-Ladévèze", building: ID, at: AT, by: BY, plain: light, fine: 0.04, terrainFit: true, credit: "OpenStreetMap contributors; IGN, LiDAR HD point cloud", source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0",
  notes: "Drawn in code by site/scripts/art/marmande-ladeveze.mjs. Measured in the raw points of IGN's laser scan (LiDAR HD, Licence Ouverte 2.0): walls, eaves, ridges, the stepped wall and the canopy on Rue du Stade, the rhythm, sills and depth of the side windows, the ledges of the entrance gable, landings and the chimney. Roof colors follow IGN's aerial photos. Estimated: the wall colors, all doors, the glass in the entrance gable and the end toward the garden." });
