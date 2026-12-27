// The Rexburg Idaho Temple: white panels of quartz that step up from a low base to a square tower, pairs of art glass windows between pointed ribs, a porch with wide flat canopies, and a slender spire with a golden angel.
// Its plan and the height of every step come from the public 2018 laser scan. Windows, ribs, joints, canopies and the porch follow openly licensed photos on Wikimedia Commons.
//   node site/scripts/art/rexburg-temple.mjs OUT.glb
import { existsSync } from "node:fs";
import { text } from "./letters.mjs";
import { lift } from "./rexburg.mjs";
import { kit, rect } from "./temple-kit.mjs";

const [out] = process.argv.slice(2), { PI, abs, cos, sin, hypot, max, min, round } = Math;
if (!out) throw new Error("Say where to save it: node site/scripts/art/rexburg-temple.mjs OUT.glb");
const k = kit(), WALL = "paint #eceae4", TRIM = "paint #efede7", SHADE = "paint #dedbd3", JOINT = "stone #b9b5ab", ROOF = "stone #d2cfc7", SOFFIT = "stone #dcd9d1", GLASS = "glass #b4d0ce", BLUE = "glass #86a9ac", LEAD = "metal #59645f", WHEAT = "paint #c9b27a", BRONZE = "metal #8d7b55", GOLD = "gold #e8b63e", LETTER = "paint #8a857a", LOW = -5;
/** The walk at the east doors, in the scan's heights. */
const FLOOR = 4.22;

// Bars get their faces the right way around, so they catch the light.
const bar = k.bar; k.bar = (m, a, b, w, h = w) => bar(m, a, b, -w, h);

// ---- Small parts ----

const strip = (w, m, u0, u1, z0, z1, o) => k.quad(m, w.p(u0, z0, o), w.p(u1, z0, o), w.p(u1, z1, o), w.p(u0, z1, o));
const frame = (w, m, u0, u1, z0, z1, o, t) => { strip(w, m, u0, u1, z0, z0 + t, o); strip(w, m, u0, u1, z1 - t, z1, o); strip(w, m, u0, u0 + t, z0 + t, z1 - t, o); strip(w, m, u1 - t, u1, z0 + t, z1 - t, o); };
/** A pane of art glass. Each row has clear borders, a stem down the middle, and ears of wheat that lean away from it. */
function pane(w, u, z0, z1, wide, o, { row = 1.55, stems = 1 } = {}) {
  const h = wide / 2, many = max(1, round((z1 - z0) / row)), high = (z1 - z0) / many, t = 0.03; strip(w, GLASS, u - h, u + h, z0, z1, o);
  for (const s of [-1, 1]) strip(w, LEAD, u + s * (h - 0.13) - 0.01, u + s * (h - 0.13) + 0.01, z0, z1, o + t);
  for (let i = 0; i < many; i++) {
    const a = z0 + i * high, b = a + high, m = (a + b) / 2; frame(w, LEAD, u - h, u + h, a, b, o + t + 0.02, 0.035);
    for (const s of [-1, 1]) { strip(w, BLUE, s < 0 ? u - h + 0.035 : u + h - 0.12, s < 0 ? u - h + 0.12 : u + h - 0.035, a + 0.2, a + high * 0.36, o + t / 2); strip(w, BLUE, s < 0 ? u - h + 0.035 : u + h - 0.12, s < 0 ? u - h + 0.12 : u + h - 0.035, b - high * 0.36, b - 0.2, o + t / 2); }
    for (const q of [0.2, 0.8]) strip(w, LEAD, u - h, u + h, a + high * q - 0.011, a + high * q + 0.011, o + t);
    for (let j = 0; j < stems; j++) {
      const c = u + ((j - (stems - 1) / 2) * (wide - 0.26)) / stems, e = min(0.1, (wide - 0.3) / stems / 2); strip(w, LEAD, c - 0.011, c + 0.011, a, b, o + t);
      // An ear of wheat: small diamonds on both sides of the stem.
      for (const s of [-1, 1]) for (let q = 0; q < 3; q++) { const z = m - 0.12 + q * 0.16, x = c + s * 0.02; const p = [[x, z], [x + s * e, z + 0.09], [x + s * e * 0.8, z + 0.17], [x, z + 0.1]].map(([x1, z2]) => w.p(x1, z2, o + t + 0.005)); k.quad(WHEAT, ...(s > 0 ? p : p.reverse())); }
    }
  }
}
/** One opening with a stepped edge and art glass at its back. */
function light(w, u, z0, z1, wide, { deep = 0.42, row, stems, step = 0.13, sill = true } = {}) {
  w.window(u, z0, z1, wide, { deep, glass: SHADE, frame: BRONZE, jamb: WALL, bars: 1, bar: 0.035 }); pane(w, u, z0 + 0.05, z1 - 0.05, wide - 0.08, -deep + 0.05, { row, stems });
  if (step) for (const s of [-1, 1]) w.block(TRIM, u + s * (wide / 2 + step / 2) - step / 2, u + s * (wide / 2 + step / 2) + step / 2, z0 - 0.02, z1 + 0.02, 0.045);
  if (sill) w.block(TRIM, u - wide / 2 - 0.12, u + wide / 2 + 0.12, z0 - 0.16, z0, 0.1); if (step) w.block(TRIM, u - wide / 2 - 0.13, u + wide / 2 + 0.13, z1, z1 + 0.12, 0.06);
}
/** The joints between the panels: thin dark lines, left out where something else is. `gaps` is a list of [from, to, low, high]. */
function joints(w, z0, z1, { step = 2.16, gaps = [], from = 0, to = w.long, start = z0 + step } = {}) {
  for (let z = start; z < z1 - 0.4; z += step) { let u = from + 0.02; for (const [a, b] of [...gaps.filter((q) => z > q[2] - 0.2 && z < q[3] + 0.2).sort((p, q) => p[0] - q[0]), [to - 0.02, 0]]) { if (a > u + 0.05) strip(w, JOINT, u, a, z - 0.022, z + 0.022, 0.012); u = max(u, b); } }
}
/** An outline whose corners step in, as they do all over this building. */
const NOTCH = 0.2, notched = ([x0, y0, x1, y1], n = NOTCH) => [[x0 + n, y0], [x1 - n, y0], [x1 - n, y0 + n], [x1, y0 + n], [x1, y1 - n], [x1 - n, y1 - n], [x1 - n, y1], [x0 + n, y1], [x0 + n, y1 - n], [x0, y1 - n], [x0, y0 + n], [x0 + n, y0 + n]];
/** The upper edge of a block: a line, a band that lies a little deeper, and a coping. */
function crown(box, top, roof, h = 0.62, NOTCH = 0.2) {
  const ring = notched(box, max(NOTCH, 0.001)), r = (q, y) => [k.inset(ring, q), y];
  k.skin(TRIM, [r(0, top - h), r(0.035, top - h + 0.03), r(0.035, top - 0.2), r(-0.015, top - 0.18), r(-0.015, top)], { cap: false });
  const [x0, y0, x1, y1] = box, a = notched([x0 - 0.015, y0 - 0.015, x1 + 0.015, y1 + 0.015], max(NOTCH, 0.001)), i = [[x0 + 0.5, y0 + 0.5], [x1 - 0.5, y0 + 0.5], [x1 - 0.5, y1 - 0.5], [x0 + 0.5, y1 - 0.5]];
  // The flat top of the edge, and the roof inside it.
  const o = [[x0 - 0.015, y0 - 0.015], [x1 + 0.015, y0 - 0.015], [x1 + 0.015, y1 + 0.015], [x0 - 0.015, y1 + 0.015]].map(([x, y], j) => [x + (j === 0 || j === 3 ? NOTCH : -NOTCH) * 1, y + (j < 2 ? NOTCH : -NOTCH)]);
  for (let j = 0; j < 4; j++) { const n = (j + 1) % 4; k.quad(TRIM, [...o[j], top], [...o[n], top], [...i[n], top], [...i[j], top]); const s = a[j * 3], t = a[j * 3 + 1]; k.quad(TRIM, [...s, top], [...t, top], [...o[n], top], [...o[j], top]); k.quad(WALL, [...i[j], top], [...i[n], top], [...i[n], roof], [...i[j], roof]); }
  k.quad(ROOF, ...i.map((p) => [...p, roof]));
}
/** A block. `faces` holds what each side has: 0 south, 1 east, 2 north, 3 west. A side set to null isn't drawn. `u` runs from the block's own corner. */
function block(box, low, top, { roof = top - 0.42, faces = {}, h = 0.62, lines = true, start } = {}) {
  const [x0, y0, x1, y1] = box, z = top - h, c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], n = NOTCH;
  for (let i = 0; i < 4; i++) {
    const p = c[i], q = c[(i + 1) % 4], L = hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], t = [-d[1], d[0]];
    if (faces[i] !== null) { const w = k.wall(WALL, [p[0] + d[0] * n, p[1] + d[1] * n], [q[0] - d[0] * n, q[1] - d[1] * n], low, z), gaps = faces[i]?.(w, w.long / 2) ?? []; w.done(); if (lines) joints(w, low, z, { gaps, start }); }
    // The two short sides of the corner that this wall ends at.
    const a = [q[0] - d[0] * n, q[1] - d[1] * n], b = [a[0] + t[0] * n, a[1] + t[1] * n], e = [q[0] + t[0] * n, q[1] + t[1] * n]; k.quad(SHADE, [...a, low], [...b, low], [...b, z], [...a, z]); k.quad(SHADE, [...b, low], [...e, low], [...e, z], [...b, z]);
  }
  crown(box, top, roof, h);
}
/** All panels share the same heights for their joints. */
const LINE = 9.6 + 2.12;

// ---- The base, and the long sides with their ribs ----

// Six windows on each side.
{ const f = (w) => { const g = []; for (let i = 0; i < 6; i++) { const u = w.long / 2 + (i - 2.5) * 5.2; light(w, u, 5.05, 7.75, 1.15, { stems: 2, row: 1.35 }); w.block(WALL, u - 0.05, u + 0.05, 5.05, 7.75, -0.28, { back: -0.42 }); g.push([u - 0.8, u + 0.8, 4.8, 8]); } return g; };
  block([-22.2, -13.9, 10.3, 13.9], LOW, 9.6, { faces: { 0: f, 2: f }, start: 2.35 + 0.1 }); }

// The wall between the two end blocks: nine pairs of windows in two rows, with pointed ribs between them.
const BAYS = Array.from({ length: 9 }, (_, i) => -16.9 + (22.1 * (i + 0.5)) / 9);
for (const s of [-1, 1]) {
  const y = s * 12.1, W = (m, low, high) => (s < 0 ? k.wall(m, [-16.9, y], [5.2, y], low, high) : k.wall(m, [5.2, y], [-16.9, y], low, high)), w = W(WALL, 9.1, 20.2), step = w.long / 9;
  for (let i = 0; i < 9; i++) {
    const u = (i + 0.5) * step;
    for (const [z0, z1] of [[10.75, 13.35], [15.15, 18.25]]) { for (const q of [-0.36, 0.36]) { w.window(u + q, z0, z1, 0.56, { deep: 0.4, glass: SHADE, frame: BRONZE, jamb: WALL, bars: 1, bar: 0.03 }); pane(w, u + q, z0 + 0.04, z1 - 0.04, 0.5, -0.35, { row: 1.3 }); } w.block(TRIM, u - 0.78, u + 0.78, z0 - 0.18, z0, 0.12); }
    // The flat frame around a pair, and the plain panel between the rows.
    for (const q of [-1, 1]) w.block(TRIM, u + q * 0.74 - 0.05, u + q * 0.74 + 0.05, 9.9, 18.45, 0.07); w.block(TRIM, u - 0.79, u + 0.79, 18.45, 18.62, 0.1); strip(w, JOINT, u - 0.66, u + 0.66, 14.2, 14.24, 0.012);
  }
  // Each rib is two slender posts with points, one on the other.
  const rib = (u, half, out2, top) => { w.block(TRIM, u - half, u + half, 9.5, top - 1, out2, { back: 0 }); const p = (x, z, o) => w.p(u + x, z, o); k.quad(WALL, p(-half, top - 1, out2), p(half, top - 1, out2), p(0, top, 0.02), p(0, top, 0.02)); k.tri(WALL, p(-half, top - 1, out2), p(0, top, 0.02), p(-half, top - 1, 0)); k.tri(WALL, p(half, top - 1, out2), p(half, top - 1, 0), p(0, top, 0.02)); };
  for (let i = 0; i <= 9; i++) { const u = min(max(i * step, 0.3), w.long - 0.3); rib(u, 0.34, 0.24, 18.95); rib(u, 0.17, 0.44, 19.3); }
  w.done(); for (const z of [19.75]) strip(w, JOINT, 0, w.long, z, z + 0.04, 0.012);
}
// The block over them, whose edge runs around at 21.9 m. Its long walls are drawn above, up to where they meet.
block([-23.1, -12.1, 10.9, 12.1], 20.2, 21.95, { roof: 20.3, h: 0.7, lines: false });

// The blocks at both ends of the long sides, each with one tall slit, and a strip of glass where it meets the taller part.
const SLIT = [10.35, 18.55], niche = (w, u, z0, z1, parts, { wide = 0.62 } = {}) => {
  // A groove from the bottom to the top, with glass in some of it.
  w.window(u, z0, z1, wide + 0.2, { deep: 0.3, glass: WALL, frame: WALL, jamb: SHADE, bars: 1, bar: 0.02 }); for (const [a, b] of parts) { pane(w, u, a, b, wide, -0.24, { row: 1.45 }); frame(w, BRONZE, u - wide / 2 - 0.02, u + wide / 2 + 0.02, a - 0.02, b + 0.02, -0.19, 0.045); w.block(TRIM, u - wide / 2 - 0.08, u + wide / 2 + 0.08, a - 0.16, a - 0.02, -0.1, { back: -0.3 }); }
  w.block(TRIM, u - wide / 2 - 0.2, u + wide / 2 + 0.2, z1, z1 + 0.16, 0.06); for (const s of [-1, 1]) w.block(TRIM, u + s * (wide / 2 + 0.17) - 0.06, u + s * (wide / 2 + 0.17) + 0.06, z0, z1, 0.045); return [[u - wide / 2 - 0.3, u + wide / 2 + 0.3, z0, z1]];
};
{ const side = (x0, x) => (w) => niche(w, x - x0 - NOTCH, 10.2, 19, [SLIT]), far = (x1, x) => (w) => niche(w, x1 - x - NOTCH, 10.2, 19, [SLIT]);
  // West: the strips of glass look west, beside the tall corner blocks.
  block([-25.1, -13, -16.9, 13], LOW, 20.4, { start: LINE - 2.16 * 5, faces: { 0: side(-25.1, -18.85), 2: far(-16.9, -18.85), 1: null, 3: (w) => [10.95, -10.95].flatMap((y) => niche(w, w.long / 2 + y, 3.4, 17.6, [[3.7, 17.4]], { wide: 0.72 })) } });
  block([5.2, -13, 13.1, 13], LOW, 20.4, { start: LINE - 2.16 * 5, faces: { 0: side(5.2, 7.15), 2: far(13.1, 7.15), 3: null, 1: (w) => [10.95, -10.95].flatMap((y) => niche(w, w.long / 2 + y, 9.8, 18.9, [[9.9, 18.7]], { wide: 0.72 })) } });
  // The short sides that turn in to the ribs.
  for (const [x, e] of [[-16.9, 1], [5.2, -1]]) for (const s of [-1, 1]) { const a = [x, s * 13 - s * NOTCH], b = [x, s * 12], v = (e > 0) === (s < 0) ? k.wall(WALL, a, b, 9.5, 19.8) : k.wall(WALL, b, a, 9.5, 19.8); v.done(); } }

// ---- The tall corners, and the long roof between them ----

for (const s of [-1, 1]) {
  const [y0, y1] = s < 0 ? [-10.4, -2.4] : [2.4, 10.4];
  block([-27.9, y0, -18.4, y1], LOW, 24.05, { roof: 23.6, start: LINE - 2.16 * 5, faces: { 3: (w) => niche(w, w.long / 2 + (s < 0 ? 0.8 : -0.8), 3.2, 20.4, [[3.6, 7.1], [9.3, 13.2], [15.4, 19.7]]) } });
  const [a, b] = s < 0 ? [-10.4, -3] : [3, 10.4]; block([5.9, a, 15.95, b], 9, 24.05, { roof: 23.6, start: LINE, faces: { 1: (w) => niche(w, w.long / 2 + (s < 0 ? -0.6 : 0.6), 10, 20.3, [[10.3, 12.1], [15, 18.6]]) } });
}
block([-25.2, -7.1, 14, 7.1], 20, 25.85, { roof: 25.4, start: 24.1, faces: Object.fromEntries([0, 2].map((i) => [i, (w) => { for (const x of BAYS) { const u = i ? 14 - x - NOTCH : x + 25.2 - NOTCH; w.window(u, 22.4, 23.25, 0.95, { deep: 0.3, glass: "metal #6c6f6e", frame: SHADE, jamb: SHADE, bars: 1, rows: 4, bar: 0.05 }); } return []; }])) });

// ---- The west front ----

k.quad(ROOF, [-28, -2.5, 20.3], [-25, -2.5, 20.3], [-25, 2.5, 20.3], [-28, 2.5, 20.3]);
block([-30.1, -5.15, -27.5, 5.15], LOW, 20.45, { start: LINE - 2.16 * 5, faces: { 1: null, 3: null } });
{
  const x = -30.3, w = k.wall(WALL, [x, 4.15], [x, -4.15], LOW, 21.35), c = 4.15; // Seen from the west, north is on the left.
  // One deep opening from the canopy up, whose sides step in, with three rows of windows.
  w.window(c, 2.9, 19.75, 4.5, { deep: 0.95, steps: 3, glass: WALL, frame: WALL, jamb: WALL, bars: 1, bar: 0.02 }); w.window(c, -0.4, 2.15, 2.5, { deep: 0.6, glass: BLUE, frame: BRONZE, jamb: TRIM, bars: 2, bar: 0.1 }); w.done(); joints(w, LOW, 21, { start: LINE - 2.16 * 5, gaps: [[c - 2.35, c + 2.35, 2.8, 19.9], [c - 1.4, c + 1.4, -1, 2.4]] });
  for (const [a, b] of [[4.05, 7.5], [9.6, 13.75], [15.8, 19.1]]) { for (const s of [-1, 1]) { pane(w, c + s * 0.79, a, b, 1.42, -0.9, { stems: 2, row: 1.15 }); frame(w, BRONZE, c + s * 0.79 - 0.73, c + s * 0.79 + 0.73, a - 0.02, b + 0.02, -0.84, 0.06); } w.block(TRIM, c - 1.65, c + 1.65, a - 0.24, a - 0.04, -0.72, { back: -0.95 }); }
  // Doors under a flat canopy.
  for (const s of [-1, 1]) { strip(w, "lamp #ffd9a0", c + s * 0.6 - 0.42, c + s * 0.6 + 0.42, 0, 1.8, -0.57); frame(w, BRONZE, c + s * 0.6 - 0.56, c + s * 0.6 + 0.56, -0.4, 2.1, -0.54, 0.14); }
  w.block(TRIM, c - 2.75, c + 2.75, 2.75, 3.2, 1.35); w.block(SHADE, c - 2.5, c + 2.5, 2.5, 2.75, 0.95); for (const s of [-1, 1]) for (const [o, t] of [[1.75, 0.5], [2.2, 0.3]]) w.block(TRIM, c + s * o - 0.16, c + s * o + 0.16, -1, 2.5, t);
  // Its raised middle, with sides and an edge.
  for (const [a, b] of [[[-27.6, 4.15], [x, 4.15]], [[x, -4.15], [-27.6, -4.15]]]) { const v = k.wall(WALL, a, b, LOW, 21.35); v.done(); } crown([x, -4.15, -27.6, 4.15], 22, 21.6, 0.65, 0);
}

// ---- The tower ----

const T = 15.6;
block([9.9, -5, 17.8, 5], 9, 28, { roof: 27.6, start: LINE });
block([11, -4.05, 17.8, 4.05], 27, 30.1, { roof: 29.7, start: 29 });
block([12, -3.92, 19, 3.92], 9, 24.35, { roof: 24.3, h: 0.2, start: LINE, faces: { 1: (w, u) => {
  // Three windows, one over the other, each narrower than the one below.
  w.window(u, 10, 17.55, 2.5, { deep: 0.4, glass: WALL, frame: BRONZE, jamb: TRIM, bars: 1, bar: 0.05 }); pane(w, u, 10.1, 17.5, 2.42, -0.34, { stems: 5, row: 1.85 }); for (const q of [-0.62, 0.62]) w.block(BRONZE, u + q - 0.03, u + q + 0.03, 10, 17.55, -0.25, { back: -0.38 });
  w.window(u, 19.25, 23.95, 1.26, { deep: 0.4, glass: WALL, frame: BRONZE, jamb: TRIM, bars: 1, bar: 0.05 }); pane(w, u, 19.3, 23.9, 1.2, -0.34, { stems: 3, row: 1.6 });
  return [[u - 1.5, u + 1.5, 9, 31.6]];
} } });
block([12, -3.92, 18.35, 3.92], 24, 31.75, { roof: 31.4, start: LINE + 2.16 * 6, faces: { 1: (w, u) => { w.window(u, 24.9, 30.4, 0.6, { deep: 0.3, glass: WALL, frame: BRONZE, jamb: TRIM, bars: 1, bar: 0.05 }); pane(w, u, 24.95, 30.35, 0.54, -0.24, { row: 1.3 }); return [[u - 0.8, u + 0.8, 24, 31.7]]; } } });
for (const s of [-1, 1]) block(s < 0 ? [17.4, -3.92, 19, -0.62] : [17.4, 0.62, 19, 3.92], 24.3, 31.75, { roof: 31.4, start: LINE + 2.16 * 6, faces: { 3: null } });
{ const w = k.wall(WALL, [19, -3], [19, 3], 9, 10), u = 3; // Stone between and beside those windows.
  w.block(TRIM, u - 1.4, u + 1.4, 17.75, 18.95, 0.55); w.block(WALL, u - 1.4, u + 1.4, 18.95, 19.12, 0.35); w.block(TRIM, u - 1.4, u + 1.4, 17.55, 17.75, 0.35); w.block(TRIM, u - 1, u + 1, 24.15, 24.75, 0.3, { back: -0.6 });
  for (const s of [-1, 1]) for (const [a, b, z0, z1, o] of [[1.02, 1.45, 19, 30.6, 0.6], [0.8, 1.1, 19.1, 24.8, 0.32]]) { const [i, j] = s < 0 ? [u - b, u - a] : [u + a, u + b]; w.block(TRIM, i, j, z0, z1, o); } }
// The two piers before it.
for (const s of [-1, 1]) block(s < 0 ? [17.5, -4.05, 19.95, -1.38] : [17.5, 1.38, 19.95, 4.05], 9, 30.1, { roof: 29.75, start: LINE, h: 0.7, faces: { 3: null } });
// The square top with hollow shoulders, and a deep groove in the middle of each side.
{
  const H = 2.55, zs = [[H, 31.3], [H, 33.3], [H - 0.05, 33.34], [H - 0.05, 33.44], [H - 0.17, 33.48], [H - 0.17, 34.45], [H - 0.3, 34.5], [H - 0.3, 34.72]], cove = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * (PI / 2); return [H - 0.42 - 0.66 * sin(a), 34.75 + 1.9 * (1 - cos(a))]; });
  const line = [...zs, ...cove], G = 0.34, D = 0.55;
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.skin(WALL, line.map(([h, z]) => { const xs = [T + a * G, T + a * h].sort((p, q) => p - q), ys = [b * G, b * h].sort((p, q) => p - q); return [[[xs[0], ys[0]], [xs[1], ys[0]], [xs[1], ys[1]], [xs[0], ys[1]]], z]; }));
  k.skin(SHADE, [[rect(T, 0, (H - D) * 2, (H - D) * 2), 31.3], [rect(T, 0, (H - D) * 2, (H - D) * 2), 34.3], [rect(T, 0, 2.7, 2.7), 36.5]]);
  // The groove ends in a small stone at its foot.
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) k.box(TRIM, T + dx * (H - 0.3), dy * (H - 0.3), 0.68, 0.68, 31.3, 32.2);
  for (const z of [32.5]) for (let i = 0; i < 4; i++) { const r = rect(T, 0, H * 2, H * 2), w = k.wall(WALL, r[i], r[(i + 1) % 4], z, z + 0.1); for (const [u0, u1] of [[0, H - G], [H + G, 2 * H]]) strip(w, JOINT, u0, u1, z, z + 0.04, 0.012); }
}
// The spire: four faces, with narrow ones across the corners.
{ const sq = (h, z) => { const c = h * 0.72; return [[[T + h, -c], [T + h, c], [T + c, h], [T - c, h], [T - h, c], [T - h, -c], [T - c, -h], [T + c, -h]], z]; }; k.skin(WALL, [sq(1.42, 34.6), sq(1.3, 36.85), sq(0.13, 51.35)]);
  for (const z of [39.6, 42.6, 45.4]) { const h = 1.3 - (1.17 * (z - 36.85)) / 14.5 + 0.008; k.skin(JOINT, [sq(h, z), sq(h - 0.003, z + 0.04)], { cap: false }); }
  k.lathe(GOLD, T, 0, [[0.16, 51.2], [0.24, 51.3], [0.24, 51.4], [0.14, 51.46]], 16); k.angel(T, 0, 51.35, 4.5, 0, { gold: GOLD }); }
// The horn's faces point inward in the shared part, so turn them around.
{ const p = k.s.sets.get(GOLD), n = 288 * 9; for (let i = p.length - n; i < p.length; i += 9) for (let j = 0; j < 3; j++) [p[i + 3 + j], p[i + 6 + j]] = [p[i + 6 + j], p[i + 3 + j]]; }

// ---- The entrance hall to the east, its canopies and the porch ----

{ const f = (w) => [14.85, 17.85, 20.85].flatMap((x) => { const u = x < 0 ? 0 : 24.4 - x; void u; const v = w.n[1] < 0 ? x - 13 - NOTCH : 24.4 - x - NOTCH; light(w, v, FLOOR + 0.75, 7.5, 0.95, { stems: 2, row: 1.2 }); return [[v - 0.7, v + 0.7, 5, 7.8]]; });
  const back = (w) => [-10.3, -8.6, -6.9, 6.9, 8.6, 10.3].flatMap((y) => { light(w, w.long / 2 + y, FLOOR + 0.6, 7.1, 0.9, { stems: 2, row: 1.2 }); return [[w.long / 2 + y - 0.7, w.long / 2 + y + 0.7, 4.9, 7.4]]; }); block([13, -11.9, 24.4, 11.9], LOW, 9.75, { roof: 9.35, faces: { 0: f, 2: f, 3: null, 1: back }, start: 7.9 }); }
/** A canopy post: two slender piers side by side, with a small point where they meet the roof. */
const post = (x, y, turn) => { for (const s of [-1, 1]) { const a = (turn * PI) / 180, c = [x + cos(a) * s * 0.3, y + sin(a) * s * 0.3]; k.box(WALL, ...c, 0.5, 0.62, FLOOR - 1, 7.35, turn); k.box(TRIM, ...c, 0.3, 0.78, FLOOR - 1, 7.05, turn); k.box(TRIM, ...c, 0.6, 0.72, FLOOR - 1, FLOOR + 0.35, turn); } k.box(TRIM, x, y, 1.3, 0.86, 7.3, 7.62, turn); };
for (const s of [-1, 1]) {
  const box = (x0, y0, x1, y1) => [[x0, s * y0], [x1, s * y0], [x1, s * y1], [x0, s * y1]].sort(() => 0), r = s > 0 ? box(23.3, 5.6, 30, 17.35) : [[23.3, -17.35], [30, -17.35], [30, -5.6], [23.3, -5.6]];
  // A thin edge, and an underside that slopes up to it.
  k.skin(TRIM, [[k.inset(r, 0.9), 7.45], [k.inset(r, 0.08), 7.78], [r, 7.8], [r, 8.08]], { base: true, cap: false }); k.skin(TRIM, [[r, 8.08], [k.inset(r, 0.3), 8.12]]);
  for (const y of [7.4, 10.1, 12.8, 15.6]) post(28.6, s * y, 90); for (const x of [24.7]) post(x, s * 15.6, 90); post(24.7, s * 13, 90); for (const y of [8.7, 11.4, 14.2]) k.lathe("lamp #fff0d2", 26.6, s * y, [[0.2, 7.5], [0.2, 7.42], [0.02, 7.4]], 12);
  // The floor under it.
  k.prism("stone #d9d6cd", s > 0 ? [[24.3, 5.5], [30.1, 5.5], [30.1, 17.4], [23.4, 17.4], [23.4, 11.9], [24.3, 11.9]] : [[24.3, -11.9], [23.4, -11.9], [23.4, -17.4], [30.1, -17.4], [30.1, -5.5], [24.3, -5.5]], FLOOR - 1.6, FLOOR);
}
{
  const x = 30.25, z = 10.45, w = k.wall(WALL, [x, -5.6], [x, 5.6], LOW, z - 0.62), c = 5.6, half = 3.3, open = 7.75;
  // The front over the way in, with its two carved lines.
  const part = (u0, u1, a, b, o = 0, m = WALL) => strip(w, m, u0, u1, a, b, o); part(0, c - half, LOW, z - 0.62); part(c + half, 2 * c, LOW, z - 0.62); part(c - half, c + half, open, z - 0.62); part(c - half, c + half, LOW, FLOOR, 0);
  k.quad(SOFFIT, w.p(c - half, open, -0.8), w.p(c + half, open, -0.8), w.p(c + half, open, 0), w.p(c - half, open, 0)); w.block(TRIM, c - half, c + half, open, open + 0.22, 0.12);
  for (const s of [-1, 1]) { const u = c + s * half, p = [w.p(u, FLOOR, 0), w.p(u, FLOOR, -0.8), w.p(u, open, -0.8), w.p(u, open, 0)]; k.quad(WALL, ...(s < 0 ? p : p.reverse())); }
  text(k, LETTER, "HOLINESS TO THE LORD", 0.24, (u, y) => w.p(c + u, 9.12 + y, 0.02), { gap: 0.09 }); text(k, LETTER, "THE HOUSE OF THE LORD", 0.24, (u, y) => w.p(c + u, 8.62 + y, 0.02), { gap: 0.09 });
  for (const [a, b] of [[[17, -5.6], [x, -5.6]], [[x, 5.6], [17, 5.6]]]) { const v = k.wall(WALL, a, b, LOW, z - 0.62); v.done(); joints(v, 8, z - 0.6, { start: 8.7 }); }
  crown([17, -5.6, x, 5.6], z, 9.4, 0.62, 0);
  for (const s of [-1, 1]) {
    // A heavy pier with an opening like a slot on each side, two pointed ribs beside the way in, and a lantern.
    block(s < 0 ? [29.6, -5.95, 31, -3.85] : [29.6, 3.85, 31, 5.95], LOW, 9.75, { roof: 9.6, h: 0.45, start: 6.2, faces: { 3: null } }); for (const [q, o] of [[2.85, 0.62], [2.35, 0.42]]) { const u = c + s * q; w.block(TRIM, u - 0.17, u + 0.17, FLOOR - 0.6, 8.35, o, { back: -0.3 }); const p = (e, y, d) => w.p(u + e, y, d); k.quad(TRIM, p(-0.17, 8.35, o), p(0.17, 8.35, o), p(0, 8.85, 0.1), p(0, 8.85, 0.1)); k.tri(TRIM, p(-0.17, 8.35, o), p(0, 8.85, 0.1), p(-0.17, 8.35, 0)); k.tri(TRIM, p(0.17, 8.35, o), p(0.17, 8.35, 0), p(0, 8.85, 0.1)); }
    k.box("lamp #ffd48e", 31.12, s * 4.9, 0.2, 0.34, 7, 8.05); for (const y of [6.92, 8.05]) k.box(BRONZE, 31.13, s * 4.9, 0.26, 0.42, y, y + 0.09);
  }
  // Inside the porch: its floor, ceiling and doors.
  k.prism("stone #d9d6cd", [[24.3, -5.6], [31.2, -5.6], [31.2, 5.6], [24.3, 5.6]], FLOOR - 1.6, FLOOR); k.quad(SOFFIT, [24.4, 5.5, open + 0.02], [30.2, 5.5, open + 0.02], [30.2, -5.5, open + 0.02], [24.4, -5.5, open + 0.02]);
  for (const s of [-1, 1]) { const v = s < 0 ? k.wall(WALL, [24.4, 5.5], [30.2, 5.5], FLOOR, open) : k.wall(WALL, [30.2, -5.5], [24.4, -5.5], FLOOR, open); v.done(); const u = s < 0 ? k.wall(WALL, [29.4, -5.5], [29.4, -half], FLOOR, open) : k.wall(WALL, [29.4, half], [29.4, 5.5], FLOOR, open); k.quad(WALL, u.p(u.long, FLOOR), u.p(0, FLOOR), u.p(0, open), u.p(u.long, open)); }
  const d = k.wall(WALL, [24.45, -5.5], [24.45, 5.5], FLOOR, open), m = 5.5; for (const s of [-1, 1]) light(d, m + s * 4.1, FLOOR + 0.6, 7.1, 1.2, { stems: 2, row: 1.2 }); d.window(m, FLOOR, 7.3, 5.4, { deep: 0.45, glass: BLUE, frame: BRONZE, jamb: TRIM, bars: 1, bar: 0.1 }); d.done();
  for (let i = 0; i < 4; i++) { const u = m - 1.98 + i * 1.32; d.block("paint #7d5a3a", u - 0.63, u + 0.63, FLOOR + 0.02, FLOOR + 2.3, -0.32, { back: -0.44 }); strip(d, "lamp #ffd9a0", u - 0.42, u + 0.42, FLOOR + 0.45, FLOOR + 2.1, -0.31); frame(d, BRONZE, u - 0.42, u + 0.42, FLOOR + 0.45, FLOOR + 2.1, -0.3, 0.05); strip(d, BRONZE, u - 0.02, u + 0.02, FLOOR + 0.45, FLOOR + 2.1, -0.3); d.block(BRONZE, u + (i % 2 ? -0.52 : 0.52) - 0.03, u + (i % 2 ? -0.52 : 0.52) + 0.03, FLOOR + 0.9, FLOOR + 1.4, -0.22, { back: -0.32 }); }
  d.block(BRONZE, m - 2.7, m + 2.7, FLOOR + 2.32, FLOOR + 2.46, -0.28, { back: -0.44 }); for (const s of [-3, 0, 3]) k.lathe("lamp #fff0d2", 27.2, s, [[0.24, open], [0.24, open - 0.07], [0.02, open - 0.1]], 12);
}

// Small lights stand on the ledges and wash the steps above them after dark, as the photos at dusk show.
{ const LIGHT = "lamp #fbeccd", glow = (x0, y0, x1, y1, z) => { for (const x of [x0, x1]) for (const q of [-0.5, 0.5]) k.box(LIGHT, x + (x === x0 ? -0.1 : 0.1), ((y1 - y0) / 2) * q * 1.3, 0.16, 0.34, z, z + 0.12); for (const y of [y0, y1]) for (const q of [-0.5, 0.5]) k.box(LIGHT, (x0 + x1) / 2 + ((x1 - x0) / 2) * q * 1.3, y + (y === y0 ? -0.1 : 0.1), 0.34, 0.16, z, z + 0.12); };
  glow(10.9, -4.1, 18.3, 4.1, 28); glow(11.95, -3.97, 19.05, 3.97, 30.12); glow(T - 2.6, -2.6, T + 2.6, 2.6, 31.77); glow(11.95, -4, 19, 4, 27.62);
  for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) { const x = BAYS[i]; k.box(LIGHT, x, s * 12.75, 0.4, 0.16, 9.6, 9.74); } for (const [x, y] of [[20.15, 2.7], [16.15, 7.4], [16.15, 9.6], [13.3, 11.4]]) k.box(LIGHT, x + 0.1, s * y, 0.18, 0.9, x > 20 ? 9.42 : 9.38, 9.66); } }

// Lightning rods, and low machines on the roofs.
for (const [x0, y0, x1, y1, z] of [[-24.9, -6.8, 13.6, 6.8, 25.85], [-27.6, -10.1, 15.6, 10.1, 24.05]]) for (const x of [x0, x1]) for (const y of [y0, y1]) k.bar("metal #d5d7d6", [x, y, z - 0.1], [x, y, z + 0.4], 0.03);
for (const [x, y, z] of [[-19.3, -1.2, 25.4], [-17, 1.6, 25.4], [-3, 0, 25.4]]) { k.box("metal #c4c7c6", x, y, 1.6, 1.3, z, z + 0.42); k.lathe("metal #a9afb0", x + 1.9, y, [[0.14, z], [0.14, z + 0.5], [0.26, z + 0.55], [0.26, z + 0.66], [0.02, z + 0.76]], 10); }

void abs;
const up = existsSync(new URL("../../../places/us/rexburg/scene.json", import.meta.url)) ? lift() : 0; console.log(`The scan's zero lies ${up.toFixed(2)} m over the land at the model's spot.`);
for (const p of k.s.sets.values()) for (let i = 1; i < p.length; i += 3) p[i] += up;
k.save(out);
