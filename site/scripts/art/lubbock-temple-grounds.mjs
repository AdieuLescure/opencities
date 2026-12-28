// The grounds of the Lubbock Texas Temple: the iron fence on its granite wall, the curved terrace garden on the north, walks, lawns, beds, lamps and benches.
// Outlines follow the public domain USDA aerial photo and OpenStreetMap. The look of the fence, lamps, terrace and beds follows photos at https://churchofjesuschristtemples.org/lubbock-texas-temple/photographs/
// (seen for reference only, none copied); which plant grows where is typical, not recorded.
//   node --experimental-strip-types site/scripts/art/lubbock-temple-grounds.mjs OUT.glb
import { existsSync, readFileSync } from "node:fs";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { gon, inside, kit, rect, roll, smooth } from "./temple-kit.mjs";

const [out] = process.argv.slice(2), { PI, abs, atan2, cos, hypot, max, min, sin } = Math;
if (!out) throw new Error("Say where to save it: node site/scripts/art/lubbock-temple-grounds.mjs OUT.glb");
const PLACE = new URL("../../../places/us/lubbock/", import.meta.url), AT = [33.52909, -101.94135];
let ground = () => 0;
if (existsSync(new URL("scene.json", PLACE))) {
  const json = (f) => JSON.parse(readFileSync(new URL(f, PLACE), "utf8")), { hills } = json("scene.json"), { center } = json("place.json");
  if (hills) { const up = groundOf(hills), E = (AT[1] - center[1]) * 111320 * cos((center[0] * PI) / 180), N = (AT[0] - center[0]) * 111320, zero = up(E, -N); ground = (x, y) => up(E + x, -(N + y)) - zero; }
}
const k = kit({ ground });
// The shared bar draws its sides facing inward, which gives them the wrong light, so turn them around here.
{ const bar = k.bar; k.bar = (m, ...more) => { const from = k.s.sets.get(m)?.length ?? 0; bar(m, ...more); const p = k.s.sets.get(m); for (let i = from; i < p.length; i += 9) for (let j = 3; j < 6; j++) [p[i + j], p[i + j + 3]] = [p[i + j + 3], p[i + j]]; }; }

const LAWN = ["dull #5f7c3e", "dull #668443"], WALK = "stone #cfcac0", PAVE = "stone #dad6ce", CURB = "stone #c3c1bc", GRANITE = "stone #cbc9c4", CAP = "stone #dedcd7", IRON = "metal #24272a", MULCH = "dull #3f2f28", PEBBLE = "dull #a9997f";
const LEAF = ["paint #3f5c31", "paint #4d6b39", "paint #35502f"], GRASS = ["paint #b9a86c", "paint #a89a5e"], PANSY = ["paint #5b3a8c", "paint #f2c230", "paint #f2efe8", "paint #a4243b"];
const pick = (list, n) => list[Math.floor(roll(n) * list.length) % list.length];

// ---- The land inside the fence ----

// The fence's line, from the southwest corner, up the west side, around the north arc and back down the east.
const WEST = [[-29, -43], [-29, -12], [-28.5, 4], [-28, 20], [-26.5, 34]], NORTH = smooth([[-26.5, 34], [-21, 44], [-12, 51], [-1, 53.5], [10, 51], [19, 44], [23.5, 34]], 2), EAST = [[23.5, 34], [25, 20], [25.3, 2], [25.3, -6.5]], SOUTHEAST = [[25.3, -19.5], [25.3, -30], [22, -43]];
const yard = [...WEST, ...NORTH.slice(1), ...EAST.slice(1), ...SOUTHEAST, [-29, -43]];
// The building's own ground, kept clear of lawn.
const house = [[-16.8, -28], [-7.3, -28], [-7.3, -31.3], [5.3, -31.3], [5.3, -28], [14.8, -28], [14.8, -18], [22.6, -18], [22.6, -8], [14.8, -8], [14.8, 16], [13.2, 16], [13.2, 22.6], [7.5, 22.6], [7.5, 25], [6.3, 25], [6.3, 29.9], [-8.3, 29.9], [-8.3, 25], [-9.5, 25], [-9.5, 22.6], [-15.3, 22.6], [-15.3, 16], [-16.8, 16]];
k.fill((x, y) => (inside([x, y], house) ? null : LAWN[Math.floor((x + y + 200) / 3) % 2]), yard, 0.05, 0.9);

/** A walk or bed edge that stays on top of the lawn. */
const walk = (points, wide = 1.8, h = 0.09) => k.path(WALK, smooth(points, 1.5), wide, h);
// Around the building.
walk([[-21, 29], [-20.5, 16], [-19.8, 4], [-19.8, -14], [-20, -26], [-17, -33], [-10, -34.5], [-1, -34.8], [8, -34.5], [15, -33], [18.5, -27], [18.6, -19.5]]);
walk([[18.6, -7], [18.2, 4], [17.5, 14], [17, 24], [13, 30.5]]);
walk([[-21, 29], [-17, 33], [-14.5, 33.5]]);
// The entrance: broad paving from the gate to the doors, and beside the covered way.
k.fill(PAVE, rect(27.2, -13, 9.8, 12.6), 0.1, 0.9);
// The south forecourt: a half circle of paving below the south window.
const arc = (cx, cy, r, from, to, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * PI) / 180; return [cx + r * cos(a), cy + r * sin(a)]; });
k.fill(PAVE, [...arc(-1, -36, 9, 180, 360, 24)], 0.11, 0.7);
k.path(GRANITE, arc(-1, -36, 9.2, 180, 360), 0.45, 0.45); k.path(CURB, arc(-1, -36, 6, 180, 360), 0.25, 0.13);

// ---- The terrace garden on the north ----

const C = [-1, 32];
/** A low curved wall of polished granite, with its cap. */
function seatWall(points, high = 0.62, wide = 0.5) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.02) continue;
    const turn = (atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    k.slab(GRANITE, ...m, l + 0.06, wide, -0.2, high, turn); k.slab(CAP, ...m, l + 0.08, wide + 0.1, high, high + 0.09, turn);
  }
}
const outer = arc(...C, 16.2, -8, 188, 48), inner = arc(...C, 10.8, 4, 176, 36);
k.fill(PAVE, [...arc(...C, 10.8, 0, 180, 36)], 0.12, 0.7);
for (const r of [3.6, 7.2]) k.path(CURB, arc(...C, r, 0, 180), 0.2, 0.14);
const band = [...outer, ...inner.slice().reverse()];
k.fill(MULCH, band, 0.34, 0.6);
seatWall(outer, 0.62); seatWall(inner, 0.5, 0.42);
seatWall([outer[0], inner[0]], 0.55); seatWall([outer.at(-1), inner.at(-1)], 0.55);
// A walk from the terrace to both sides, outside the wall.
walk([[-17.5, 30], [-15, 31.5]], 2); walk([[13, 30.5], [15.5, 31]], 2);

/** A small flowering plant: a tuft of leaves with a bright head. */
function flower(x, y, color, h = 0.22, base = 0) {
  const g = ground(x, y) + base, t = roll(x * 9 + y) * 90;
  k.skin(pick(LEAF, x + y * 3), [[gon(x, y, 0.09, 5, t), g + 0.05], [gon(x, y, 0.17, 5, t), g + h * 0.6]], { cap: false });
  k.skin(color, [[gon(x, y, 0.18, 6, t), g + h * 0.55], [gon(x, y, 0.13, 6, t), g + h], [gon(x, y, 0.03, 6, t), g + h * 1.1]]);
}
const bush = (x, y, r, h, m, base = 0) => { const g = ground(x, y) + base; k.skin(m, [[gon(x, y, r * 0.7, 8), g], [gon(x, y, r, 8), g + h * 0.4], [gon(x, y, r * 0.8, 8), g + h * 0.75], [gon(x, y, r * 0.3, 8), g + h]]); };
const tuft = (x, y, h, base = 0) => { const g = ground(x, y) + base, m = pick(GRASS, x * 3 + y); for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI + roll(x + i), r = 0.1 + 0.22 * roll(y + i); k.tri(m, [x + 0.06 * cos(a + 1.3), y + 0.06 * sin(a + 1.3), g], [x + 0.06 * cos(a - 1.3), y + 0.06 * sin(a - 1.3), g], [x + r * cos(a), y + r * sin(a), g + h * (0.7 + 0.4 * roll(i + x))]); k.tri(m, [x + 0.06 * cos(a - 1.3), y + 0.06 * sin(a - 1.3), g], [x + 0.06 * cos(a + 1.3), y + 0.06 * sin(a + 1.3), g], [x + r * cos(a), y + r * sin(a), g + h * (0.7 + 0.4 * roll(i + x))]); } };
/** A young ornamental tree: a thin trunk under a light, open head, as the redbuds are. */
function young(x, y, color, base = 0) {
  const g = ground(x, y) + base;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * PI + roll(x), r = 0.55 + 0.35 * roll(y + i), z = g + 1.6 + 0.7 * roll(x + i);
    k.bar("paint #5c4a3f", [x, y, g], [x + r * cos(a), y + r * sin(a), z], 0.05);
    for (let j = 0; j < 9; j++) { const q = [x + r * cos(a) + (roll(i * 7 + j) - 0.5) * 0.7, y + r * sin(a) + (roll(j * 5 + i) - 0.5) * 0.7], h = z + (roll(i + j * 3) - 0.4) * 0.5; k.skin(color, [[gon(...q, 0.02, 5), h - 0.09], [gon(...q, 0.12, 5), h], [gon(...q, 0.02, 5), h + 0.09]]); }
  }
}
// The terrace's bed: pansies along the inner wall, shrubs and young trees behind.
for (let d = 8; d <= 172; d += 1.9) for (const [r, high] of [[11.35, 0.22], [11.75, 0.2]]) { const a = (d * PI) / 180, x = C[0] + r * cos(a), y = C[1] + r * sin(a); flower(x, y, PANSY[Math.floor(d / 14) % PANSY.length], high, 0.3); }
for (let d = 12, i = 0; d <= 170; d += 7.5, i++) { const a = (d * PI) / 180, r = 13.6 + (i % 2) * 0.9, x = C[0] + r * cos(a), y = C[1] + r * sin(a); if (i % 3 === 0) tuft(x, y, 0.6, 0.3); else bush(x, y, 0.34 + 0.16 * roll(i), 0.5 + 0.2 * roll(i + 5), pick(LEAF, i), 0.3); }
for (const d of [30, 68, 112, 150]) { const a = (d * PI) / 180; young(C[0] + 13.8 * cos(a), C[1] + 13.8 * sin(a), "paint #b0568c", 0.3); }
// Benches that face the middle, and two stone urns by the little doors.
for (const d of [38, 66, 114, 142]) { const a = (d * PI) / 180; k.bench(C[0] + 9.6 * cos(a), C[1] + 9.6 * sin(a), d - 90, { wood: "metal #26292b", iron: "metal #1d2022" }); }
for (const x of [-9.6, 7.6]) { k.post(CAP, x, 31.2, [[0.3, 0], [0.3, 0.12], [0.14, 0.24], [0.16, 0.5], [0.42, 0.78], [0.46, 0.9], [0.38, 0.92]], 16); bush(x, 31.2, 0.3, 0.4, LEAF[1], 0.88); }

// ---- Beds against the building ----

/** A bed of mulch with a row of shrubs at the back and pansies in front. `front` is the way out from the wall. */
function border(x0, y0, x1, y1, front) {
  const l = hypot(x1 - x0, y1 - y0), d = [(x1 - x0) / l, (y1 - y0) / l], n = front, P = (u, v) => [x0 + d[0] * u + n[0] * v, y0 + d[1] * u + n[1] * v];
  k.fill(MULCH, [P(0, 0), P(l, 0), P(l, 1.6), P(0, 1.6)], 0.14, 0.4);
  for (let u = 0.5, i = 0; u < l - 0.3; u += 1.15, i++) bush(...P(u, 0.45), 0.34, 0.55 + 0.25 * roll(u + x0), pick(LEAF, i + x0));
  for (let u = 0.25; u < l - 0.2; u += 0.36) flower(...P(u, 1.2), PANSY[Math.floor((u + abs(y0)) / 2.2) % PANSY.length], 0.2, 0.1);
}
border(-16.8, -27, -16.8, 15, [-1, 0]); border(14.8, -27.5, 14.8, -19, [1, 0]); border(14.8, -7, 14.8, 15, [1, 0]);
border(-7, -31.4, -3.4, -31.4, [0, -1]); border(1.4, -31.4, 5, -31.4, [0, -1]);
border(-16, -28.1, -8, -28.1, [0, -1]); border(6, -28.1, 14, -28.1, [0, -1]);
border(-8, 30, -4, 30, [0, 1]); border(2, 30, 6, 30, [0, 1]);
// The two beds by the gate, full of red leaves and bright flowers.
for (const y of [-19.9, -6.1]) {
  const ring = rect(24, y, 2.4, 2.6); k.fill(MULCH, ring, 0.15, 0.5);
  for (let i = 0; i < 9; i++) tuft(23.1 + (i % 3) * 0.8, y - 0.8 + Math.floor(i / 3) * 0.8, 0.55, 0.1);
  for (let i = 0; i < 26; i++) flower(22.9 + 2.2 * roll(i + y), y - 1.2 + 2.4 * roll(i * 3 + y), pick(["paint #d25a8a", "paint #f4efe8", "paint #7d2a3a", "paint #f2c230"], i), 0.24, 0.1);
}
// Pebble strips beside the paving on the north, and young pines on the lawns.
for (const x of [-6.5, 4.5]) k.fill(PEBBLE, rect(x, 31.2, 3, 1.4), 0.16, 0.4);
for (const [x, y, h] of [[-23.5, 40, 2.6], [-15, 47, 2.4], [13, 47, 2.4], [21, 38, 2.6], [-24, 22, 2.2], [21.5, 24, 2.2], [-24, -34, 2.8], [20, -36, 2.8]]) k.shrub(x, y, 0.75, h, { m: pick(["paint #2f4a30", "paint #3a5434"], x), cone: true });
for (const [x, y] of [[-23, -20], [-23, -4], [-23.4, 10], [21.5, 8], [21.8, 17]]) young(x, y, pick(LEAF, x + y));
// A line of dry grasses outside the west fence.
for (let y = -40; y < 30; y += 0.9) tuft(-30.6, y, 0.75);

// ---- The fence, the wall under it and the gates ----

/** Granite wall, iron pickets with a row of rings under the top rail, and square granite posts. */
function fence(points, { every = 6.4 } = {}) {
  const lengths = points.slice(1).map((b, i) => hypot(b[0] - points[i][0], b[1] - points[i][1])), total = lengths.reduce((a, b) => a + b, 0), bays = max(1, Math.round(total / every)), bay = total / bays;
  const at = (t) => { let i = 0; while (i < lengths.length - 1 && t > lengths[i]) t -= lengths[i++]; const a = points[i], b = points[i + 1], f = min(1, t / (lengths[i] || 1)); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, (atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI]; };
  for (let b = 0; b <= bays; b++) { const [x, y, turn] = at(min(total, b * bay)); k.slab(GRANITE, x, y, 0.72, 0.72, -0.2, 2.05, turn); k.slab(CAP, x, y, 0.9, 0.9, 2.05, 2.2, turn); k.slab(CAP, x, y, 0.6, 0.6, 2.2, 2.27, turn); }
  for (let t = 0; t < total - 0.01; t += 0.8) { const [x0, y0] = at(t), [x1, y1] = at(min(total, t + 0.8)), l = hypot(x1 - x0, y1 - y0), turn = (atan2(y1 - y0, x1 - x0) * 180) / PI; k.slab(GRANITE, (x0 + x1) / 2, (y0 + y1) / 2, l + 0.04, 0.36, -0.2, 0.5, turn); k.slab(CAP, (x0 + x1) / 2, (y0 + y1) / 2, l + 0.06, 0.44, 0.5, 0.58, turn); for (const z of [0.68, 1.55, 1.82]) k.bar(IRON, k.on(x0, y0, z), k.on(x1, y1, z), 0.04); }
  for (let t = 0.16; t < total; t += 0.19) { const [x, y] = at(t); if (abs(t / bay - Math.round(t / bay)) * bay < 0.4) continue; k.bar(IRON, k.on(x, y, 0.58), k.on(x, y, 1.98), 0.025); }
  for (let t = 0.4; t < total; t += 0.285) { if (abs(t / bay - Math.round(t / bay)) * bay < 0.5) continue; const ring = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 2 * PI, [x, y] = at(t + 0.12 * cos(a)); return k.on(x, y, 1.685 + 0.12 * sin(a)); }); for (let i = 0; i < 8; i++) k.bar(IRON, ring[i], ring[i + 1], 0.02); }
}
fence([...WEST, ...NORTH.slice(1), ...EAST.slice(1)]); fence(SOUTHEAST); fence([[22, -43], [-29, -43]]);
// The gate across the entrance, open in the middle.
fence([[25.3, -6.5], [25.3, -10.6]], { every: 8 }); fence([[25.3, -15.4], [25.3, -19.5]], { every: 8 });
// Short gray posts along the walk in front.
for (let y = -30; y <= 5; y += 2.6) if (abs(y + 13) > 3) k.post("metal #8f9498", 29.3, y, [[0.13, 0], [0.13, 0.95], [0.1, 1.02], [0.02, 1.05]], 10);

// ---- Lamps ----

/** A dark post with a crook that hangs a bell-shaped shade. */
function lamp(x, y, turn) {
  const c = cos((turn * PI) / 180), e = sin((turn * PI) / 180), P = (u, z) => k.on(x + c * u, y + e * u, z);
  k.post("metal #222527", x, y, [[0.2, 0], [0.2, 0.2], [0.09, 0.35], [0.07, 3.6]], 8);
  const crook = [[0, 3.6], [0.08, 3.95], [0.3, 4.12], [0.55, 4.08], [0.68, 3.88]];
  for (let i = 0; i + 1 < crook.length; i++) k.bar("metal #222527", P(...crook[i]), P(...crook[i + 1]), 0.08);
  const [lx, ly] = [x + c * 0.68, y + e * 0.68];
  k.post("metal #222527", lx, ly, [[0.32, 3.55], [0.24, 3.66], [0.14, 3.84], [0.05, 3.9]], 14); k.post("lamp #ffe7bd", lx, ly, [[0.1, 3.42], [0.22, 3.56]], 12);
  k.lamps.push([lx, ly, 3.5]);
}
for (const [x, y, t] of [[-26, 36, -40], [23, 35, 220], [-22.5, -38, 45], [17, -40, 135], [27.5, -31, 180], [27.5, 6, 180], [-23, 14, 0]]) lamp(x, y, t);
// Small ground lights that wash the walls after dark.
for (const [x, y] of [[-19.4, -20], [-19.4, -6], [-19.4, 8], [-14.5, 19.4], [-13.5, 30.5], [12, 30], [-1, 34.4], [17.5, 2], [17.5, 10], [-7, -33], [5, -33]]) { k.post(IRON, x, y, [[0.14, 0], [0.14, 0.2]], 8); k.post("lamp #fff0c8", x, y, [[0.1, 0.2], [0.04, 0.27]], 8); }

k.save(out);
