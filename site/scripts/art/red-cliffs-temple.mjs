// The Red Cliffs Utah Temple in St. George, Utah: a cross of coral-beige precast blocks between four lower corners, carved bands of cottonwood leaves, art glass between fluted pilasters, two porches, a stepped tower with open arches, and a slender spire with a golden angel.
// It is newer than the laser scan of 2016. Its place and stepped plan follow a public aerial photo of 2021 and OpenStreetMap's outline. The heights of the corners, the spire and the angel are the published 18.9, 66.1 and 70.1 m.
// All other edges were measured in photos from six sides, by working out where each camera stood. Openly licensed photos on Wikimedia Commons show the panels, windows, carving and angel.
//   node site/scripts/art/red-cliffs-temple.mjs OUT.glb
import { text } from "./letters.mjs";
import { kit, rect, roll } from "./temple-kit.mjs";

const [out] = process.argv.slice(2), { PI, cos, sin, hypot, max, min, round, sqrt, floor } = Math;
if (!out) throw new Error("Say where to save it: node site/scripts/art/red-cliffs-temple.mjs OUT.glb");
/** The building's middle from the model's spot, its turn in degrees, and its floor over the land there. red-cliffs-temple-grounds.mjs has the same three. */
const AT = [-3.9, -2.8], TURN = 1.33, FLOOR = 1;
const k = kit(), LOW = -4 - FLOOR, WALL = "paint #e9c9b1", TRIM = "paint #eed0b9", SHADE = "paint #dfbca3", CARVE = "paint #f1d7c2", JOINT = "paint #c9a38c", ROOF = "stone #dfc7b1", SOFFIT = "paint #d8b59b";
const GLASS = "glass #7fb5ac", DEEP = "glass #5b978f", LEAD = "metal #4d564f", BRONZE = "metal #6f6551", PANEL = "paint #8f8267", PANEL2 = "paint #a89a7b", GOLD = "gold #e8b63e", CORAL = "paint #cf5a4c", PLUM = "paint #6d4f78", LEAF = "paint #4f7d52", AMBER = "paint #c9a75c", LETTER = "paint #6d5142", SPIRE = "metal #8b8068", SPIRE2 = "metal #a3977b", PAVER = "stone #a8705c", RED = ["stone #9d5f4b", "stone #8b4f3f", "stone #a96b55", "stone #94584a", "stone #b0785f"];
const bar = k.bar; k.bar = (m, a, b, w, h = w) => bar(m, a, b, -w, h);

// ---- Small parts ----

const strip = (w, m, u0, u1, z0, z1, o) => k.quad(m, w.p(u0, z0, o), w.p(u1, z0, o), w.p(u1, z1, o), w.p(u0, z1, o));
const frame = (w, m, u0, u1, z0, z1, o, t) => { strip(w, m, u0, u1, z0, z0 + t, o); strip(w, m, u0, u1, z1 - t, z1, o); strip(w, m, u0, u0 + t, z0 + t, z1 - t, o); strip(w, m, u1 - t, u1, z0 + t, z1 - t, o); };
/** A flat diamond from its foot (x, z) toward an angle, with a raised middle when `up` is given. */
function leaf(w, m, x, z, long, wide, a, o, up = 0) {
  const c = cos(a), s = sin(a), q = [[0, 0], [0.45, -0.5], [1, 0], [0.45, 0.5]].map(([i, j]) => [x + c * i * long - s * j * wide, z + s * i * long + c * j * wide]), P = q.map(([e, f]) => w.p(e, f, o));
  if (!up) return k.quad(m, ...P); const M = w.p(x + c * 0.45 * long, z + s * 0.45 * long, o + up); for (let i = 0; i < 4; i++) k.tri(m, P[i], P[(i + 1) % 4], M);
}
/** A round cottonwood leaf with a pointed tip, raised like a cushion. */
function cushion(w, m, x, z, long, wide, a, o, up) {
  const c = cos(a), s = sin(a), at = (list, e) => list.map(([i, j]) => w.p(x + c * i * long - s * j * wide, z + s * i * long + c * j * wide, o + e)), A = at([[0, 0], [0.22, -0.46], [0.62, -0.42], [1, 0], [0.62, 0.42], [0.22, 0.46]], 0), B = at([[0.18, 0], [0.32, -0.26], [0.58, -0.24], [0.76, 0], [0.58, 0.24], [0.32, 0.26]], up);
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; k.quad(m, A[i], A[j], B[j], B[i]); if (i && i < 5) k.tri(m, B[0], B[i], B[j]); }
}
/** The carved band: sprigs of cottonwood leaves in pairs, with a tapering post between the pairs. */
function carving(w, u0, u1, z0, z1, o) {
  const many = max(1, round((u1 - u0) / 1.62)), step = (u1 - u0) / many, h = z1 - z0;
  const sprig = (x, dir) => { w.block(CARVE, x - 0.018, x + 0.018, z0 + 0.06, z0 + h * 0.8, o + 0.04, { back: o }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) cushion(w, CARVE, x + s * 0.015, z0 + h * (0.14 + i * 0.26 + (s === dir ? 0.08 : 0)), 0.26, h * 0.27, s > 0 ? 0.5 : PI - 0.5, o + 0.006, 0.05); };
  for (let i = 0; i <= many; i++) {
    const u = u0 + i * step; if (i > 0 && i < many) { const p = (x, z, e) => w.p(u + x, z, o + e), a = z0 + 0.03, b = z1 - 0.05; for (const [x0, x1, e, t] of [[0.17, 0.05, 0.06, 0], [0.075, 0.03, 0.12, 0.1]]) { k.quad(CARVE, p(-x0, a, e), p(x0, a, e), p(x1, b - t, e), p(-x1, b - t, e)); k.quad(SHADE, p(-x0, a, 0), p(-x0, a, e), p(-x1, b - t, e), p(-x1, b - t, 0)); k.quad(SHADE, p(x0, a, e), p(x0, a, 0), p(x1, b - t, 0), p(x1, b - t, e)); } }
    if (i < many) for (const s of [-1, 1]) sprig(u + step / 2 + s * 0.3, s);
  }
}
/** Joints between the panels: tall and low courses in turn, with upright joints that shift from course to course. `gaps` is a list of [from, to, low, high]. */
function joints(w, z0, z1, { gaps = [], from = 0.04, to = w.long - 0.04, wide = 2.9 } = {}) {
  const T = 0.013; let i = 0, z = z0;
  while (z < z1 - 0.2) {
    const h = i % 2 ? 0.68 : 1.36, top = min(z1, z + h), run = (lo, hi) => { const r = []; let u = from; for (const [a, b] of [...gaps.filter((g) => hi > g[2] && lo < g[3]).sort((p, q) => p[0] - q[0]), [to, to]]) { if (a > u + 0.05) r.push([u, a]); u = max(u, b); } return r; };
    if (top < z1 - 0.3) for (const [a, b] of run(top - 0.02, top + 0.02)) strip(w, JOINT, a, b, top - T, top + T, 0.012);
    for (let u = from + wide * (i % 2 ? 0.5 : 0.98) * 0.62; u < to - 0.5; u += wide) if (run(z, top).some(([a, b]) => u > a + 0.3 && u < b - 0.3)) strip(w, JOINT, u - T, u + T, z, top, 0.012);
    z = top; i++;
  }
}
/** A pane of art glass in its bronze frame: long pointed lights between thin leads, with a row at the head and one at the foot. `head` is "rose", "brush" or "plain". */
function pane(w, u0, u1, z0, z1, o, { head = "rose", foot = true, rows = 1 } = {}) {
  const t = 0.055, c = (u0 + u1) / 2, wide = u1 - u0; strip(w, GLASS, u0, u1, z0, z1, o); frame(w, BRONZE, u0, u1, z0, z1, o + 0.05, t);
  const a = foot ? z0 + 0.52 : z0, b = head === "plain" ? z1 : z1 - 0.62, line = (x, lo, hi, q = 0.009) => strip(w, LEAD, x - q, x + q, lo, hi, o + 0.02), n = max(3, round(wide / 0.24)), s = (wide - 2 * t) / n;
  for (const z of [...(foot ? [a] : []), ...(head === "plain" ? [] : [b])]) strip(w, BRONZE, u0 + t, u1 - t, z - 0.03, z + 0.03, o + 0.045);
  for (let r = 0; r < rows; r++) {
    const lo = a + ((b - a) * r) / rows, hi = a + ((b - a) * (r + 1)) / rows; if (r) strip(w, BRONZE, u0 + t, u1 - t, lo - 0.03, lo + 0.03, o + 0.045);
    for (let i = 0; i < n; i++) { const x = u0 + t + s * (i + 0.5); if (i) line(x - s / 2, lo + 0.05, hi - 0.05); for (const [z, d] of [[hi - 0.05, -1], [lo + 0.05, 1]]) { const p = [[x - s / 2, z + d * 0.26], [x + s / 2, z + d * 0.26], [x, z]].map(([e, f]) => w.p(e, f, o + 0.016)); k.tri(DEEP, ...(d < 0 ? p : [p[0], p[2], p[1]])); } }
    const q = max(1, round((hi - lo) / 0.62)); for (let i = 1; i < q; i++) strip(w, LEAD, u0 + t, u1 - t, lo + ((hi - lo) * i) / q - 0.008, lo + ((hi - lo) * i) / q + 0.008, o + 0.02);
  }
  if (foot) for (let i = 0; i < n; i++) { const x = u0 + t + s * (i + 0.5); if (i) line(x - s / 2, z0 + t, a - 0.03); for (const e of [0.6, PI / 2, PI - 0.6]) leaf(w, i % 2 ? PLUM : LEAF, x, a - 0.2, 0.12, 0.07, e, o + 0.024); }
  if (head === "rose") { for (let i = 0; i < 8; i++) { const e = (i * PI) / 4; leaf(w, i % 2 ? PLUM : AMBER, c + cos(e) * 0.05, b + 0.3 + sin(e) * 0.05, 0.19, 0.12, e, o + 0.024); } for (const x of [c - wide * 0.34, c + wide * 0.34]) line(x, b + 0.03, z1 - t); }
  if (head === "brush") for (const q of wide > 1.2 ? [-0.32, 0.32] : [-0.2, 0.2]) { const x = c + q; line(x, b + 0.03, b + 0.3); for (const e of [0.5, PI - 0.5]) leaf(w, LEAF, x, b + 0.08, 0.17, 0.07, e, o + 0.024); for (const e of [0.75, 1.15, PI / 2, PI - 1.15, PI - 0.75]) leaf(w, CORAL, x, b + 0.2, 0.26, 0.085, e, o + 0.026); }
}
/** A bronze panel below a window, with circles that link into rows of four petals. */
function spandrel(w, u0, u1, z0, z1, o, { plain = false } = {}) {
  strip(w, PANEL, u0, u1, z0, z1, o); for (const [i, e, t] of [[0, 0.06, 0.09], [0.12, 0.035, 0.05]]) frame(w, i ? PANEL2 : PANEL, u0 + i, u1 - i, z0 + i, z1 - i, o + e, t);
  const a = u0 + 0.22, b = u1 - 0.22, c = z0 + 0.24, d = z1 - 0.24; if (plain) return w.block(PANEL2, a, b, c, d, o + 0.03, { back: o });
  const n = max(1, round((b - a) / 0.42)), s = (b - a) / n, m = max(1, round((d - c) / s)), h = (d - c) / m, L = hypot(s, h) / 2;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) leaf(w, PANEL2, a + s * (i + 0.5), c + h * (j + 0.5), L * 0.96, 0.125, Math.atan2(y * h, x * s), o + 0.012, 0.03);
}
/** A slender fluted post between windows. */
const mullion = (w, c, half, z0, z1, back, face) => { w.block(TRIM, c - half, c + half, z0, z1, face - 0.1, { back }); w.block(TRIM, c - half * 0.52, c + half * 0.52, z0, z1 - 0.08, face, { back: face - 0.12, lean: 0 }); };
/** Four faces: 0 south, 1 east, 2 north, 3 west. `u` runs to the right as seen from outside, and `d` is how far out. */
const spot = (f, u, d) => [[u, -d], [d, u], [-u, d], [-d, -u]][f], face = (f, u0, u1, d, low, high, m = WALL) => k.wall(m, spot(f, u0, d), spot(f, u1, d), low, high);
const STONES = { step: 0.21 };
/** A face of stacked red ledge rock, from thin stones in five shades. */
function rock(a, b, low, high, { seed = 1, back = false } = {}) {
  const w = k.wall(RED[1], a, b, low, high); w.done(); let z = max(low, high - floor((high - low) / STONES.step) * STONES.step), r = 0; const from = max(z, high - 3.4);
  for (; z < high - 0.05; z += STONES.step, r++) { if (z < from) continue; for (let u = 0, i = 0; u < w.long - 0.02; i++) { const v = roll(seed * 7.3 + r * 13.1 + i * 3.7), n = min(w.long, u + 0.7 + 1.5 * v), e = 0.012 + 0.035 * roll(v * 91 + r); w.course(RED[floor(roll(v * 57 + i) * 5)], u + 0.012, n - 0.012, [[0, z + 0.012], [e, z + 0.02], [e, z + STONES.step - 0.02], [0, z + STONES.step - 0.006]]); u = n; } }
  void back; return w;
}

// ---- The upper edge that all blocks share ----

/** From the wall up: a small step back, the carved band, two more steps, the coping, and a roof that lies lower. `line` is a list of spots with outside on the right. The faces' carving is left out where `skip` says so. */
function crown(line, z, { band = 1.12, closed = false, carve = () => true, wide = 0.55, sink = 0.75 } = {}) {
  const n = line.length, dir = (i) => { const a = line[i], b = line[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  const push = (by) => line.map((p, i) => { const a = closed || i ? dir((i + n - 1) % n) : null, b = closed || i < n - 1 ? dir(i) : null, u = a ?? b, v = b ?? a, g = max(0.3, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] - ((u[0] + v[0]) * by) / g, p[1] - ((u[1] + v[1]) * by) / g]; });
  const steps = [[0, z - band - 0.45], [0, z - band - 0.36], [0.06, z - band - 0.34], [0.2, z - band - 0.3], [0.2, z - 0.36], [0.3, z - 0.32], [0.3, z - 0.24], [0.44, z - 0.2], [0.44, z], [0.44 + wide, z], [0.44 + wide, z - sink]], rings = steps.map(([d, h]) => [push(d), h]);
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n - (closed ? 0 : 1); i++) { const j = (i + 1) % n, [a, za] = rings[r], [b, zb] = rings[r + 1]; k.quad(r === 3 ? SHADE : r === 7 ? CARVE : TRIM, [...a[i], za], [...a[j], za], [...b[j], zb], [...b[i], zb]); }
  const mid = rings[3][0]; for (let i = 0; i < n - (closed ? 0 : 1); i++) { if (!carve(i)) continue; const w = k.wall(WALL, mid[i], mid[(i + 1) % n], z - band - 0.3, z - 0.36); if (w.long > 1) carving(w, 0.12, w.long - 0.12, z - band - 0.26, z - 0.4, 0.005); }
}
/** Thin upright steps at a corner, as the corners of all blocks have. */
const corner = (x, y, sx, sy, z0, z1) => { for (const [d, w] of [[0.035, 0.42], [0.075, 0.26]]) k.prism(TRIM, rect(x - sx * (w / 2 - d), y - sy * (w / 2 - d), w, w), z0, z1); };

/** Where the sloping ledge turns a corner. */
const hip = (x, y, sx, sy) => { const q = (o) => { const a = [x - sx * 0.3, x + sx * o].sort((p, r) => p - r), b = [y - sy * 0.3, y + sy * o].sort((p, r) => p - r); return [[a[0], b[0]], [a[1], b[0]], [a[1], b[1]], [a[0], b[1]]]; }; k.skin(TRIM, [[q(FOOT + 0.02), BELT - 0.32], [q(FOOT + 0.06), BELT - 0.24], [q(FOOT + 0.06), BELT - 0.09], [q(0.012), BELT + 0.13]]); };
const HW = 18.87, HC = 20.9, WX = 22.2, WY = 19.16, BELT = 4.4;
/** The foot of the walls stands out below a sloping ledge at 4.4 m. */
const FOOT = 0.38, foot = (w, from, to, gaps = []) => { void gaps; w.course(TRIM, from, to, [[FOOT, BELT - 0.24], [FOOT, BELT - 0.08], [0, BELT + 0.12]]); w.course(TRIM, from, to, [[FOOT, BELT - 0.3], [FOOT + 0.05, BELT - 0.24], [FOOT + 0.05, BELT - 0.1], [FOOT, BELT - 0.08]]); for (const u of [from, to]) for (const l of [[[-0.02, BELT - 0.3], [FOOT, BELT - 0.24], [FOOT, BELT - 0.08]], [[-0.02, BELT - 0.3], [FOOT, BELT - 0.08], [0, BELT + 0.12]]]) { const t = l.map(([o, z]) => w.p(u, z, o)); k.tri(TRIM, ...t); k.tri(TRIM, ...t.reverse()); } };

// ---- The four corners ----

for (const f of [0, 1, 2, 3]) for (const s of [-1, 1]) {
  // North and south each show three windows, one over the other. East and west are plain.
  const long = f % 2 === 0, D = long ? WY : WX, end = long ? WX : WY, start = long ? 12.3 : 11.1, [a, b] = s < 0 ? [-end, -start] : [start, end], top = HW - 1.5;
  const w = face(f, a, b, D, BELT, top), low = face(f, s < 0 ? a - FOOT : a, s < 0 ? b : b + FOOT, D + FOOT, LOW, BELT - 0.24), off = s < 0 ? FOOT : 0, gaps = [], g2 = [];
  if (long) {
    const c = s < 0 ? end - 17.5 : 17.5 - start, H = 1.93; w.window(c, 4.62, 16.05, 2 * H, { deep: 0.42, glass: WALL, frame: WALL, jamb: TRIM, bars: 1, bar: 0.02 }); gaps.push([c - H, c + H, 4.4, 16.05]);
    low.window(c + off, 0.32, 3.05, 2 * H, { deep: 0.6, glass: WALL, frame: WALL, jamb: TRIM, bars: 1, bar: 0.02 }); g2.push([c + off - H, c + off + H, 0.2, 3.05]);
    for (const q of [-1, 0, 1]) {
      const x = c + q * 1.44, y = x + off, h = 0.475; pane(w, x - h, x + h, 11.62, 14.75, -0.3); spandrel(w, x - h, x + h, 8.82, 11.58, -0.3); pane(w, x - h, x + h, 6.06, 8.78, -0.3, { head: "brush" }); spandrel(w, x - h, x + h, 4.64, 6.02, -0.3, { plain: true });
      w.course(TRIM, x - 0.5, x + 0.5, [[-0.16, 14.78], [-0.16, 14.98], [-0.28, 15.04], [-0.28, 16.04]]);
      // South, the two on the east side are doors.
      if (f === 0 && s > 0 && q < 1) { frame(low, BRONZE, y - h, y + h, 0.02, 3.03, -0.44, 0.13); strip(low, GLASS, y - h + 0.1, y + h - 0.1, 0.12, 2.95, -0.5); frame(low, BRONZE, y - 0.26, y + 0.26, 0.35, 2.7, -0.43, 0.04); } else pane(low, y - h, y + h, 0.42, 3.02, -0.48, { head: "brush" });
    }
    for (const q of [-0.72, 0.72]) { mullion(w, c + q, 0.235, 4.62, 15.98, -0.42, -0.02); mullion(low, c + off + q, 0.235, 0.32, 3.02, -0.6, -0.12); }
    w.block(TRIM, c - H - 0.04, c + H + 0.04, 4.52, 4.64, 0.09);
  } else if (f === 1 || f === 3) { void 0; }
  w.done(); low.done(); joints(w, BELT + 0.4, top - 0.1, { gaps }); joints(low, 0, BELT - 0.4, { gaps: g2 }); foot(w, 0, w.long);
}
for (const x of [-1, 1]) for (const y of [-1, 1]) {
  corner(x * WX, y * WY, x, y, BELT + 0.1, HW - 1.5); hip(x * WX, y * WY, x, y); corner(x * (WX + FOOT), y * (WY + FOOT), x, y, LOW, BELT - 0.3);
  const p = [[x * 12, y * WY], [x * WX, y * WY], [x * WX, y * 11]]; crown(x * y < 0 ? p : [...p].reverse(), HW);
  k.quad(ROOF, ...rect(x * 16.2, y * 14, 11, 9.2).map((q) => [...q, HW - 0.75])); k.box("metal #c9c2b6", x * 15.2, y * 14.2, 1.1, 0.8, HW - 0.75, HW - 0.35);
}

// ---- The four arms of the cross ----

for (const f of [0, 1, 2, 3]) {
  const NS = f % 2 === 0, W = NS ? 12.53 : 11.36, D = NS ? 22.25 : 24.8, I = NS ? 6.2 : 5.18, back = NS ? WY : WX, S0 = NS ? 9.39 : 8.4, top = HC - 1.5, R = D - 1.25;
  for (const s of [-1, 1]) {
    // A flank with one tall slit, and its short return to the lower corner.
    const [a, b] = s < 0 ? [-W, -I] : [I, W], w = face(f, a, b, D, BELT, top), low = face(f, s < 0 ? a - FOOT : a, s < 0 ? b : b + FOOT, D + FOOT, LOW, BELT - 0.24), c = s < 0 ? W - S0 : S0 - I, off = s < 0 ? FOOT : 0, h = 0.49;
    w.window(c, 8.42, top - 0.02, 2 * h, { deep: 0.5, glass: WALL, frame: WALL, jamb: TRIM, bars: 1, bar: 0.02 }); pane(w, c - h, c + h, 11.55, 14.72, -0.4); spandrel(w, c - h, c + h, 8.72, 11.51, -0.4); w.course(TRIM, c - h, c + h, [[0.02, 8.36], [0.02, 8.44], [-0.38, 8.72]]);
    w.course(TRIM, c - h, c + h, [[-0.2, 14.74], [-0.2, 15.0], [-0.3, 15.05], [-0.3, 15.5], [-0.24, 15.55], [-0.24, 15.7], [-0.36, 15.76]]);
    low.window(c + off, 0.42, 2.98, 2 * h, { deep: 0.55, glass: WALL, frame: WALL, jamb: TRIM, bars: 1, bar: 0.02 }); pane(low, c + off - h, c + off + h, 0.46, 2.96, -0.45, { head: "brush" });
    w.done(); low.done(); joints(w, BELT + 0.4, top - 0.1, { gaps: [[c - h, c + h, 8.3, 30]], wide: 2.2 }); joints(low, 0, BELT - 0.4, { gaps: [[c + off - h, c + off + h, 0.3, 3]], wide: 2.2 }); foot(w, 0, w.long);
    const side = s < 0 ? k.wall(WALL, spot(f, -W, back - 0.2), spot(f, -W, D), BELT, top) : k.wall(WALL, spot(f, W, D), spot(f, W, back - 0.2), BELT, top); side.done(); joints(side, BELT + 0.4, top - 0.1, { wide: 1.9 }); foot(side, 0, side.long);
    const sl = s < 0 ? k.wall(WALL, spot(f, -W - FOOT, back - 0.2), spot(f, -W - FOOT, D + FOOT), LOW, BELT - 0.24) : k.wall(WALL, spot(f, W + FOOT, D + FOOT), spot(f, W + FOOT, back - 0.2), LOW, BELT - 0.24); sl.done(); joints(sl, 0, BELT - 0.4, { wide: 2.2 });
    { const E = NS ? 10.4 : 11.6, u = s < 0 ? k.wall(WALL, spot(f, -W, E), spot(f, -W, back - 0.1), HW - 1.2, top) : k.wall(WALL, spot(f, W, back - 0.1), spot(f, W, E), HW - 1.2, top); u.done(); }
    // The inner return, down to the recess between the flanks.
    const inn = s < 0 ? k.wall(WALL, spot(f, -I, D), spot(f, -I, R - 0.1), LOW, top) : k.wall(WALL, spot(f, I, R - 0.1), spot(f, I, D), LOW, top); inn.done();
    { const l = s < 0 ? k.wall(WALL, spot(f, -I, D + FOOT), spot(f, -I, D), LOW, BELT - 0.24) : k.wall(WALL, spot(f, I, D), spot(f, I, D + FOOT), LOW, BELT - 0.24); l.done(); }
    { const q = spot(f, s * W, D), r = spot(f, s * (W + FOOT), D + FOOT), v = spot(f, s * I, D), [sx, sy] = spot(f, s, 1); corner(...q, sx, sy, BELT + 0.1, top); hip(...q, sx, sy); corner(...r, sx, sy, LOW, BELT - 0.3); const [tx, ty] = spot(f, -s, 1); corner(...v, tx, ty, LOW, top); }
    // The carved crown goes around three sides, back to the upper roof.
    const line = [spot(f, -W, NS ? 10.4 : 11.6), spot(f, -W, D), spot(f, -I, D), spot(f, -I, R - 1.2)], far = [spot(f, I, R - 1.2), spot(f, I, D), spot(f, W, D), spot(f, W, NS ? 10.4 : 11.6)]; crown(s < 0 ? line : far, HC, { sink: 0.7 });
  }
  k.quad(ROOF, ...[spot(f, -W + 0.9, D - 0.9), spot(f, W - 0.9, D - 0.9), spot(f, W - 0.9, 8), spot(f, -W + 0.9, 8)].map((p) => [...p, HC - 0.72]));

  // The recess: windows between fluted pilasters.
  const w = face(f, -I, I, R, LOW, 20.3), c = I, side = NS ? 4.03 : 3.97, h = NS ? 0.49 : 0.45, cut = [];
  for (const s of [-1, 1]) {
    const x = c + s * side, z0 = NS && f === 0 ? 5.95 : 0; w.window(x, z0 || 0.02, 15.9, 2 * h, { deep: 0.5, glass: WALL, frame: WALL, jamb: TRIM, bars: 1, bar: 0.02 }); pane(w, x - h, x + h, 11.52, 14.82, -0.4); spandrel(w, x - h, x + h, 8.78, 11.48, -0.4); pane(w, x - h, x + h, 5.98, 8.74, -0.4, { head: "brush" });
    w.course(TRIM, x - h, x + h, [[-0.18, 14.84], [-0.18, 15.1], [-0.28, 15.15], [-0.28, 15.88]]); w.course(TRIM, x - h - 0.1, x + h + 0.1, [[0, 15.88], [0.1, 15.92], [0.1, 16.08], [0.04, 16.12], [0.04, 16.3], [0, 16.34]]);
    if (!NS) { spandrel(w, x - h, x + h, 2.92, 5.94, -0.4); pane(w, x - h, x + h, 0.06, 2.88, -0.4, { head: "brush" }); }
    if (f === 2) { spandrel(w, x - h, x + h, 4.4, 5.94, -0.4, { plain: true }); strip(w, TRIM, x - h, x + h, 2.9, 4.4, -0.36); frame(w, BRONZE, x - h, x + h, 0.02, 2.88, -0.34, 0.12); strip(w, GLASS, x - h + 0.1, x + h - 0.1, 0.12, 2.8, -0.38); frame(w, BRONZE, x - 0.27, x + 0.27, 0.4, 2.6, -0.33, 0.045); }
    // Flutes step down from the flank to the window.
    for (let i = 0; i < 4; i++) { const e = (I - side - h) / 4, [p, q] = [side + h + e * i, side + h + e * (i + 1)], o = 0.16 + i * 0.24; w.block(i % 2 ? WALL : TRIM, ...(s < 0 ? [c - q, c - p] : [c + p, c + q]), LOW, 20.25 - 0.06 * (3 - i), o, { back: 0 }); }
    // The great pilaster beside the middle: two flutes, and on the north and south a row of beads between them.
    const [p, q] = NS ? [2.36, 3.42] : [2.06, 3.44], m = (p + q) / 2, H = NS ? 20.85 : 20.6; w.block(WALL, c + s * m - (q - p) / 2, c + s * m + (q - p) / 2, LOW, H - 0.22, 0.92, { back: 0 }); for (const e of [-1, 1]) { const y = c + s * m + e * (q - p) * 0.27, t = (q - p) * 0.17; w.block(TRIM, y - t, y + t, LOW, H - 0.1, 1.12, { back: 0.9 }); w.block(TRIM, y - t * 0.6, y + t * 0.6, LOW, H, 1.26, { back: 1.1 }); }
    if (NS) for (let i = 0; i < 21; i++) { const z = 15.55 + i * 0.245, r = 0.085, o = 1.0, e = c + s * m; for (let j = 0; j < 8; j++) { const [a, b] = [j, j + 1].map((v) => (v * PI) / 4), P = (v, g, d) => w.p(e + cos(v) * r * g, z + sin(v) * r * g, o + d); k.quad(CARVE, P(a, 1, -0.08), P(b, 1, -0.08), P(b, 0.8, 0.09), P(a, 0.8, 0.09)); k.tri(CARVE, P(a, 0.8, 0.09), P(b, 0.8, 0.09), P(0, 0, 0.14)); } }
    for (const z of [6, 10.4, 15.2]) strip(w, JOINT, ...(s < 0 ? [c - q, c - p] : [c + p, c + q]), z, z + 0.03, 0.935);
    cut.push([x - h, x + h]);
  }
  if (NS) {
    // The tall arch, in three lights.
    const V = 15.38, G = 2.04, z0 = f === 0 ? 5.92 : 0.5, o = -0.55, M = 0.85, up = (x) => V + sqrt(max(0, G * G - x * x)); w.window(c, z0, V, 2 * G, { arch: "round", parts: 24, deep: 0.62, glass: GLASS, frame: BRONZE, jamb: TRIM, bars: 1, bar: 0.05 });
    for (const [a, b] of [[-G, -M - 0.2], [-M + 0.2, M - 0.2], [M + 0.2, G]]) {
      const mid = a > -1 && b < 1, u0 = c + a, u1 = c + b; pane(w, u0, u1, 11.52, V, o, { head: "plain", rows: 2 }); spandrel(w, u0, u1, 8.68, 11.48, o); if (f === 0) pane(w, u0, u1, 5.96, 8.64, o, { head: "brush" }); else { pane(w, u0, u1, 6.1, 8.64, o, { head: "brush" }); pane(w, u0, u1, 0.52, 6.08, o, { head: "plain", rows: 3 }); }
      // The curved heads, with a wheel of petals in the middle one.
      const n = max(3, round((b - a) / 0.24)); for (let i = 1; i < n; i++) { const x = a + ((b - a) * i) / n; strip(w, LEAD, c + x - 0.009, c + x + 0.009, V, up(x) - 0.05, o + 0.02); } strip(w, BRONZE, u0, u1, V - 0.03, V + 0.05, o + 0.05);
      if (mid) { for (const [m, r, l, t, q] of [[DEEP, 0, 0.56, 0.3, 12], [AMBER, 0.24, 0.27, 0.15, 8], [PLUM, 0.02, 0.24, 0.14, 8]]) for (let i = 0; i < q; i++) { const e = (i * 2 * PI) / q; leaf(w, m, c + cos(e) * r, V + 1.08 + sin(e) * r, l, t, e, o + (m === DEEP ? 0.024 : m === AMBER ? 0.03 : 0.036)); } }
      else for (const x of [0.35, 0.62]) { const y = a + (b - a) * x; strip(w, LEAD, c + y - 0.16, c + y + 0.16, V + 0.62, V + 0.64, o + 0.022); }
    }
    for (const s of [-1, 1]) mullion(w, c + s * M, 0.2, z0, up(M + 0.12) - 0.02, -0.6, -0.12); for (let i = 0; i < 3; i++) strip(w, BRONZE, c - G, c + G, z0 + i * 0.001, z0 + 0.08, o + 0.06 + i * 0.001);
    // Two rings around the arch, cut off by the pilasters.
    const E = 2.36, clip = (r, a) => [max(-E, min(E, r * cos(a))), V + r * sin(a)], ring = (r0, r1, o0) => { const n = 28; for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map((v) => PI - (v / n) * PI), P = (r, t, d) => { const [x, z] = clip(r, t); return w.p(c + x, z, d); }; k.quad(TRIM, P(r0, a, o0), P(r0, b, o0), P(r1, b, o0), P(r1, a, o0)); k.quad(SHADE, P(r0, b, o0), P(r0, a, o0), P(r0, a, 0), P(r0, b, 0)); k.quad(TRIM, P(r1, a, o0), P(r1, b, o0), P(r1, b, 0), P(r1, a, 0)); } }; ring(2.16, 2.62, 0.07); ring(2.62, 3.1, 0.15);
    if (f === 2) { text(k, LETTER, "HOLINESS TO THE LORD", 0.215, (u, y) => w.p(c + u, 19.42 + y, 0.02), { gap: 0.04 }); text(k, LETTER, "THE HOUSE OF THE LORD", 0.215, (u, y) => w.p(c + u, 18.98 + y, 0.02), { gap: 0.04 }); }
    if (f === 0) { // The doors behind the south porch.
      w.window(c, 0.02, 3.0, 4.2, { deep: 0.6, glass: BRONZE, frame: BRONZE, jamb: TRIM, bars: 1, bar: 0.06 }); for (let i = 0; i < 4; i++) { const x = c - 1.56 + i * 1.04; w.block(BRONZE, x - 0.49, x + 0.49, 0.03, 2.72, -0.44, { back: -0.6 }); pane(w, x - 0.31, x + 0.31, 0.4, 2.5, -0.42, { head: "plain", foot: false }); w.block("metal #a08b5a", x + (i % 2 ? -0.42 : 0.42) - 0.02, x + (i % 2 ? -0.42 : 0.42) + 0.02, 1, 1.6, -0.36, { back: -0.45 }); }
    }
  } else {
    const G = 2.0, o = -0.42; w.window(c, 0.02, 15.85, 2 * G, { deep: 0.55, glass: WALL, frame: WALL, jamb: TRIM, bars: 1, bar: 0.02 });
    for (const [a, b] of [[-G, -1.03], [-0.69, 0.69], [1.03, G]]) { const u0 = c + a, u1 = c + b; pane(w, u0, u1, 11.52, 14.72, o); spandrel(w, u0, u1, 8.64, 11.48, o); pane(w, u0, u1, 5.8, 8.6, o, { head: "brush" }); spandrel(w, u0, u1, 2.92, 5.76, o); pane(w, u0, u1, 0.06, 2.88, o, { head: "brush" }); w.course(TRIM, u0, u1, [[-0.2, 14.74], [-0.2, 15.02], [-0.32, 15.08], [-0.32, 15.84]]); }
    for (const s of [-1, 1]) mullion(w, c + s * 0.86, 0.17, 0.02, 15.8, -0.55, -0.08);
    w.course(TRIM, c - G - 0.06, c + G + 0.06, [[0, 15.85], [0.26, 15.9], [0.26, 16.12], [0.18, 16.16], [0.18, 16.42], [0.1, 16.46], [0.1, 16.62], [0, 16.68]]); w.course(TRIM, c - G - 0.06, c + G + 0.06, [[0, 18.95], [0.14, 19], [0.14, 19.2], [0.06, 19.25], [0.06, 19.5], [0, 19.54]]);
  }
  w.done(); w.course(TRIM, 0, 2 * I, [[0, 20.0], [0.05, 20.04], [0.05, 20.3], [-0.5, 20.3]]);
}

// ---- The roof over the cross ----

/** A block with a hollow shoulder: straight walls, a small ledge, a curve inward and a lip. */
const shoulder = (ring, low, top, { cove = 0.42, high = 0.75, m = WALL, cap = true, lip = 0.14 } = {}) => { const e = top - lip - high, line = [[0, low], [0, e], ...Array.from({ length: 6 }, (_, i) => { const a = (i / 5) * (PI / 2); return [0.06 + cove * sin(a), e + 0.04 + (high - 0.04) * (1 - cos(a))]; }), [cove + 0.12, top - lip], [cove + 0.12, top]]; k.skin(m, line.map(([d, z]) => [k.inset(ring, d), z]), { cap }); return k.inset(ring, cove + 0.12); };
/** The outline of a cross with arms `a` wide to north and south reaching `b`, and arms `c` wide to east and west reaching `d` (all from the middle). */
const cross = (a, b, c, d) => [[-a, -b], [a, -b], [a, -c], [d, -c], [d, c], [a, c], [a, b], [-a, b], [-a, c], [-d, c], [-d, -c], [-a, -c]];
{
  const top = 22.3, r = shoulder(cross(8.9, 20.85, 8.55, 23.15), 19, top, { cap: false }), [a, b, c, d] = [r[1][0], -r[1][1], -r[3][1], r[3][0]];
  k.skin(TRIM, [[r, top], [k.inset(r, 0.45), top], [k.inset(r, 0.45), top - 0.6]], { cap: false }); for (const q of [rect(0, 0, 2 * a - 0.8, 2 * b - 0.8), rect((a + d) / 2 - 0.4, 0, d - a, 2 * c - 0.8), rect(-(a + d) / 2 + 0.4, 0, d - a, 2 * c - 0.8)]) k.quad(ROOF, ...q.map((p) => [...p, top - 0.6]));
  for (const [x, y] of [[-15, 3], [15, -3], [3, 14.6], [-3, -14.6]]) { k.box("metal #cfc8bb", x, y, 2, 1.5, top - 0.6, top - 0.1); k.lathe("metal #b4b0a6", x + 2.4, y + 0.8, [[0.14, top - 0.6], [0.14, top - 0.15], [0.24, top - 0.1], [0.24, top - 0.02], [0.02, top + 0.04]], 10); }
  for (const f of [0, 1, 2, 3]) { const D = f % 2 ? 23.15 : 20.85, L = f % 2 ? 8.55 : 8.9, w = face(f, -L, L, D, 20.3, 21.4); strip(w, JOINT, L - 0.016, L + 0.016, 20.3, 21.4, 0.012); }
}

// ---- The tower ----

const sq = (h) => rect(0, 0, 2 * h, 2 * h), T1 = 8.94, T2 = 6.72, T3 = 5.02;
// First step: four carved corners with a plain piece between them.
k.skin(WALL, [[sq(T1 - 0.45), 22], [sq(T1 - 0.45), 24.6], [sq(T1 - 0.6), 24.75], [sq(T1 - 0.6), 24.85]]);
for (const x of [-1, 1]) for (const y of [-1, 1]) {
  const a = 2.8, m = (a + T1) / 2, r = rect(x * m, y * m, T1 - a, T1 - a); k.skin(WALL, [[r, 22], [r, 24.35], [k.inset(r, 0.1), 24.42], [k.inset(r, 0.1), 25.12], [k.inset(r, 0.24), 25.2], [k.inset(r, 0.24), 25.53]]);
  for (let i = 0; i < 4; i++) { const q = k.inset(r, 0.1), w = k.wall(WALL, q[i], q[(i + 1) % 4], 24.42, 25.12), c = [(q[i][0] + q[(i + 1) % 4][0]) / 2, (q[i][1] + q[(i + 1) % 4][1]) / 2]; if (hypot(...c) > m * 1.2 && max(c[0] * x, c[1] * y) > T1 - 1) carving(w, 0.15, w.long - 0.15, 24.45, 25.1, 0.004); joints(k.wall(WALL, r[i], r[(i + 1) % 4], 22, 24.3), 22.35, 24.3, { wide: 2.4 }); }
}
// Second step, with a flat piece in the middle of each side.
shoulder(sq(T2), 24, 28.6, { cove: 0.3, high: 0.6 });
for (const f of [0, 1, 2, 3]) { const w = face(f, -T2, T2, T2, 24, 27.8); joints(w, 25.5, 27.9, { gaps: [[T2 - 2.3, T2 + 2.3, 20, 30]], wide: 2.6 }); w.block(WALL, T2 - 2.3, T2 + 2.3, 24, 27.85, 0.12, { lean: 0 }); }
// The shaft: strong corners, and between fins a tall arch of art glass on every side.
for (const x of [-1, 1]) for (const y of [-1, 1]) { const a = 2.2, m = (a + T3) / 2, r = rect(x * m, y * m, T3 - a, T3 - a); shoulder(r, 28, 40.05, { cove: 0.28, high: 0.5, lip: 0.1 }); corner(x * T3, y * T3, x, y, 28.5, 39.4); }
for (const f of [0, 1, 2, 3]) {
  const R = 4.25, B = 2.25, w = face(f, -B, B, R, 28, 39.8), G = 1.5, V = 36.15, o = -0.36, c = B, up = (x) => V + sqrt(max(0, G * G - x * x)); w.window(c, 28.66, V, 2 * G, { arch: "round", parts: 18, deep: 0.42, glass: GLASS, frame: BRONZE, jamb: TRIM, bars: 1, bar: 0.07 });
  for (const z of [30.2, 32.05, 33.92, 35.78]) strip(w, BRONZE, c - G, c + G, z - 0.045, z + 0.045, o + 0.06); for (const x of [-0.66, 0.66]) strip(w, BRONZE, c + x - 0.05, c + x + 0.05, 28.66, up(x), o + 0.06);
  for (let i = 1; i < 14; i++) { const x = -G + (2 * G * i) / 14; strip(w, LEAD, c + x - 0.009, c + x + 0.009, 28.7, up(x) - 0.04, o + 0.03); } for (const z of [29.4, 31.1, 33, 34.85]) strip(w, LEAD, c - G, c + G, z - 0.009, z + 0.009, o + 0.03);
  for (const z of [28.7, 30.25, 32.1, 33.97]) for (let i = 0; i < 14; i++) { const x = c - G + (2 * G * (i + 0.5)) / 14; leaf(w, i % 3 === 1 ? LEAF : DEEP, x, z + 0.04, 0.4, 0.15, PI / 2, o + 0.026); leaf(w, DEEP, x, z + 1.66, 0.4, 0.15, -PI / 2, o + 0.026); }
  for (const [m, r, l, t, q, d] of [[DEEP, 0, 0.52, 0.28, 12, 0.036], [AMBER, 0.22, 0.25, 0.14, 8, 0.042], [PLUM, 0.02, 0.22, 0.13, 8, 0.048]]) for (let i = 0; i < q; i++) { const e = (i * 2 * PI) / q; leaf(w, m, c + cos(e) * r, V + 0.72 + sin(e) * r, l, t, e, o + d); }
  const n = 20; for (const [r0, r1, d] of [[1.56, 1.82, 0.08], [1.82, 2.1, 0.16]]) for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map((v) => PI - (v / n) * PI), P = (r, t, e) => w.p(c + max(-1.62, min(1.62, r * cos(t))), V + r * sin(t), e); k.quad(TRIM, P(r0, a, d), P(r0, b, d), P(r1, b, d), P(r1, a, d)); k.quad(TRIM, P(r1, a, d), P(r1, b, d), P(r1, b, 0), P(r1, a, 0)); k.quad(SHADE, P(r0, b, d), P(r0, a, d), P(r0, a, 0), P(r0, b, 0)); }
  w.done(); w.course(TRIM, 0, 2 * B, [[0, 39.5], [0.06, 39.54], [0.06, 39.8], [-0.6, 39.8]]);
  // The fins stand out past the corners and rise over them.
  for (const s of [-1, 1]) { const x = c + s * 1.94; w.block(WALL, x - 0.38, x + 0.38, 28.3, 40.2, T3 - R + 0.06, { back: -0.6 }); w.block(TRIM, x - 0.24, x + 0.24, 28.3, 40.32, T3 - R + 0.18, { back: 0 }); w.block(TRIM, x - 0.12, x + 0.12, 28.3, 40.42, T3 - R + 0.27, { back: 0 }); }
  for (const s of [-1, 1]) { const v = face(f, s < 0 ? -T3 : 2.36, s < 0 ? -2.36 : T3, T3, 28.6, 39.4); joints(v, 28.9, 39.3, { wide: 1.6 }); }
}
// Third step, a carved ring, and the open lantern.
shoulder(sq(3.82), 39, 42.76, { cove: 0.3, high: 0.55, lip: 0.1 }); for (const f of [0, 1, 2, 3]) joints(face(f, -3.82, 3.82, 3.82, 40, 42), 40.3, 42, { wide: 2.4 });
k.skin(WALL, [[sq(3.1), 42.5], [sq(3.1), 43], [sq(2.98), 43.06], [sq(2.98), 43.86], [sq(2.86), 43.92], [sq(2.86), 44.12], [sq(2.68), 44.16], [sq(2.68), 44.4]]); for (const f of [0, 1, 2, 3]) carving(face(f, -2.98, 2.98, 2.98, 43, 44), 0.12, 5.84, 43.1, 43.84, 0.005);
{
  const H = 2.05, G = 0.62, V = 48.66, top = 51.1, n = 14;
  for (const x of [-1, 1]) for (const y of [-1, 1]) { k.box(WALL, (x * (H + G)) / 2, (y * (H + G)) / 2, H - G, H - G, 44.3, V); corner(x * H, y * H, x, y, 44.4, top - 0.3); }
  for (const f of [0, 1, 2, 3]) {
    const w = face(f, -H, H, H, V, top), up = (x) => V + sqrt(max(0, G * G - x * x)), X = Array.from({ length: n + 1 }, (_, i) => -G * cos((i / n) * PI));
    strip(w, WALL, 0, H - G, V, top, 0); strip(w, WALL, H + G, 2 * H, V, top, 0);
    for (let i = 0; i < n; i++) { const [a, b] = [X[i], X[i + 1]]; k.quad(WALL, w.p(H + a, up(a)), w.p(H + b, up(b)), w.p(H + b, top), w.p(H + a, top)); k.quad(SOFFIT, w.p(H + a, up(a), 0), w.p(H + a, up(a), G - H), w.p(H + b, up(b), G - H), w.p(H + b, up(b), 0)); k.quad(SOFFIT, w.p(H + b, up(b), G - H), w.p(H + a, up(a), G - H), w.p(H + a, V + G + 0.02, G - H), w.p(H + b, V + G + 0.02, G - H)); }
    for (const [r0, r1, d] of [[G, G + 0.17, 0.05], [G + 0.17, G + 0.34, 0.1]]) for (let i = 0; i < n; i++) { const [a, b] = [i, i + 1].map((v) => PI - (v / n) * PI), P = (r, t, e) => w.p(H + r * cos(t), V + r * sin(t), e); k.quad(TRIM, P(r0, a, d), P(r0, b, d), P(r1, b, d), P(r1, a, d)); k.quad(TRIM, P(r1, a, d), P(r1, b, d), P(r1, b, 0), P(r1, a, 0)); k.quad(SHADE, P(r0, b, d), P(r0, a, d), P(r0, a, 0), P(r0, b, 0)); }
    for (const s of [-1, 1]) { const v = face(f, s < 0 ? -H : G + 0.34, s < 0 ? -G - 0.34 : H, H, 44.4, V + 2); v.block(TRIM, s < 0 ? v.long - 0.2 : 0, s < 0 ? v.long : 0.2, 44.4, V, 0.07); joints(v, 45, 50.8, { wide: 5 }); }
    joints(w, V + 1, top - 0.1, { wide: 9 });
  }
  k.quad(SOFFIT, [-G, G, V + G], [G, G, V + G], [G, -G, V + G], [-G, -G, V + G]); k.box("lamp #ffdca6", 0, 0, 0.3, 0.3, 44.4, 44.56);
  k.skin(TRIM, [[sq(H), top], [sq(H - 0.12), top + 0.06], [sq(H - 0.12), top + 0.2]]);
  k.skin(WALL, [[sq(1.56), top], [sq(1.56), 52.72], [sq(1.5), 52.8], [sq(1.38), 52.98], [sq(1.38), 53.2]]); k.skin(WALL, [[sq(1.07), 53], [sq(1.07), 55.1], [sq(1.0), 55.18], [sq(1.0), 55.42], [sq(0.8), 55.5]]);
  for (const f of [0, 1, 2, 3]) { const a = face(f, -1.56, 1.56, 1.56, top, 52.6), b = face(f, -1.07, 1.07, 1.07, 53.2, 55); a.block(TRIM, 0.95, 2.17, top + 0.2, 52.6, 0.07); b.block(TRIM, 0.62, 1.52, 53.2, 55, 0.06); }
}

// ---- The spire: bronze with a vine of leaves on every side, and the angel ----

{
  const h = (z) => 0.66 - (0.46 * (z - 55.4)) / 10.3, r = (q, z) => { const c = q * 0.72; return [[[q, -c], [q, c], [c, q], [-c, q], [-q, c], [-q, -c], [-c, -q], [c, -q]], z]; }; k.skin(SPIRE, [r(0.8, 55.4), r(0.8, 55.6), r(h(55.6), 55.7), r(h(65.7), 65.7)]);
  for (const z of [58.6, 61.6, 64.2]) k.skin(SPIRE2, [r(h(z) + 0.012, z), r(h(z) + 0.01, z + 0.05)], { cap: false });
  for (const f of [0, 1, 2, 3]) for (let z = 55.95, i = 0; z < 65; i++) { const q = h(z), l = q * 0.75, P = (u, y) => { const g = h(z + y) + 0.012; return [...spot(f, u, g), z + y]; }; for (const s of [-1, 1]) { const p = [P(0, 0), P(s * q * 0.62, l * 0.5), P(s * q * 0.3, l * 1.05), P(-s * 0.02 * q, l * 0.62)]; k.quad(SPIRE2, ...(s > 0 ? p : p.reverse())); } z += l * 1.12; void i; }
  k.skin(SPIRE, [[sq(0.2), 65.6], [sq(0.27), 65.75], [sq(0.27), 65.98], [sq(0.3), 66.0], [sq(0.3), 66.12]]);
  // He faces northeast, as photos from the south, southeast, east and northwest show.
  k.angel(0, 0, 66.1, 4.0, 36, { gold: GOLD });
  const p = k.s.sets.get(GOLD), n = 288 * 9; for (let i = p.length - n; i < p.length; i += 9) for (let j = 0; j < 3; j++) [p[i + 3 + j], p[i + 6 + j]] = [p[i + 6 + j], p[i + 3 + j]];
}

// ---- The porches ----

/** A square pier with flutes on all four sides and a wider foot. */
function pier(x, y, wx, wy, top) {
  k.box(WALL, x, y, wx, wy, LOW, top); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = i ? wy : wx, d = i ? wx : wy; for (const [q, e] of [[0.62, 0.06], [0.34, 0.12]]) k.box(TRIM, x + i * (d / 2 + e / 2 - 0.01), y + j * (d / 2 + e / 2 - 0.01), i ? e + 0.02 : w * q, i ? w * q : e + 0.02, -0.5, top - 0.18 + e); }
  for (const z of [1.05, 2.1, 3.15]) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = i ? wy : wx, d = i ? wx : wy, c = [x + i * (d / 2 + 0.008), y + j * (d / 2 + 0.008)], a = [c[0] - j * (w / 2), c[1] + i * (w / 2)], b = [c[0] + j * (w / 2), c[1] - i * (w / 2)]; k.quad(JOINT, [...b, z], [...a, z], [...a, z + 0.028], [...b, z + 0.028]); }
  k.box(TRIM, x, y, wx + 0.1, wy + 0.1, -0.5, 0.5);
}
const BEAM = 3.98, LID = 5.2;
/** A raised pavilion: four piers, beams with a carved band on each side, and a roof that lies a little lower. */
function pavilion(x0, y0, x1, y1, { pw = 1.2, pd = 1.15, skip = [] } = {}) {
  for (const x of [x0 + pw / 2, x1 - pw / 2]) for (const y of [y0 + pd / 2, y1 - pd / 2]) pier(x, y, pw, pd, BEAM + 0.05);
  const r = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c = [(x0 + x1) / 2, (y0 + y1) / 2], i = k.inset(r, 0.95);
  k.skin(WALL, [[r, BEAM], [r, 4.42], [k.inset(r, 0.05), 4.46], [k.inset(r, 0.05), 4.98], [k.inset(r, 0.14), 5.02], [k.inset(r, 0.14), LID]], { cap: false }); k.skin(TRIM, [[k.inset(r, 0.14), LID], [k.inset(r, 0.6), LID], [k.inset(r, 0.6), 4.86]], { cap: false }); k.quad(ROOF, ...k.inset(r, 0.6).map((p) => [...p, 4.86]));
  k.quad(SOFFIT, ...[...r].reverse().map((p) => [...p, BEAM])); k.quad(SHADE, ...[...i].reverse().map((p) => [...p, BEAM - 0.02])); for (let j = 0; j < 4; j++) { const q = k.inset(r, 0.05); if (skip.includes(j)) continue; carving(k.wall(WALL, q[j], q[(j + 1) % 4], 4.46, 4.98), 0.1, hypot(q[(j + 1) % 4][0] - q[j][0], q[(j + 1) % 4][1] - q[j][1]) - 0.1, 4.47, 4.97, 0.004); const w = k.wall(WALL, r[j], r[(j + 1) % 4], BEAM, 4.4); w.course(TRIM, 0, w.long, [[0.01, BEAM - 0.01], [0.05, BEAM + 0.04], [0.05, BEAM + 0.12], [0, BEAM + 0.16]]); }
  k.lathe("lamp #ffe2b4", ...c, [[0.16, BEAM - 0.03], [0.16, BEAM - 0.08], [0.02, BEAM - 0.09]], 12);
}
/** The flat roof between pavilions, with a plain face. */
const slab = (x0, y0, x1, y1) => { const r = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; k.skin(WALL, [[r, BEAM], [r, 4.8], [k.inset(r, 0.08), 4.84], [k.inset(r, 0.08), 4.98]], { cap: false }); k.skin(TRIM, [[k.inset(r, 0.08), 4.98], [k.inset(r, 0.3), 4.98], [k.inset(r, 0.3), 4.8]], { cap: false }); k.quad(ROOF, ...k.inset(r, 0.3).map((p) => [...p, 4.8])); k.quad(SOFFIT, ...[...r].reverse().map((p) => [...p, BEAM])); };
const floorAt = (x0, y0, x1, y1) => { k.prism("stone #96604e", [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], -1.6, 0.05); const s = 0.9; for (let x = x0, i = 0; x < x1 - 0.1; x += s, i++) for (let y = y0, j = 0; y < y1 - 0.1; y += s, j++) k.quad([PAVER, "stone #b27c66", "stone #9f6753", "stone #b98a72"][floor(roll(i * 7.1 + j * 3.3 + x0) * 4)], ...[[x + 0.012, y + 0.012], [min(x1, x + s) - 0.012, y + 0.012], [min(x1, x + s) - 0.012, min(y1, y + s) - 0.012], [x + 0.012, min(y1, y + s) - 0.012]].map((p) => [...p, 0.075])); };
// South: two pavilions with a wide way in between them.
for (const s of [-1, 1]) { const [a, b] = s < 0 ? [-7, -2.2] : [2.2, 7]; pavilion(a, -30.5, b, -25.6, { skip: [2] }); slab(s < 0 ? -6.7 : 2.4, -25.62, s < 0 ? -2.4 : 6.7, -21.6); }
slab(-2.25, -30.2, 2.25, -20.95); floorAt(-6.9, -30.4, 6.9, -22.6); floorAt(-5.7, -22.6, 5.7, -20.9); for (const y of [-28, -24.5]) k.lathe("lamp #ffe2b4", 0, y, [[0.18, BEAM], [0.18, BEAM - 0.06], [0.02, BEAM - 0.07]], 12);
// North: two pairs of pavilions with columns between them, and the long pool in the middle.
for (const s of [-1, 1]) {
  const X = (a, b) => (s < 0 ? [-b, -a] : [a, b]), [a, b] = X(2.55, 7), [c, d] = X(11.5, 16.4), [e, g] = X(2.75, 16.1); pavilion(a, 26.7, b, 31.6); pavilion(c, 26.7, d, 31.6); slab(e, 21.6, g, 26.72); slab(...[X(6.95, 11.55)[0], 26.6, X(6.95, 11.55)[1], 31.2]); floorAt(e - (s < 0 ? 0.3 : 0.2), 22.65, g + (s < 0 ? 0.2 : 0.3), 31.5);
  for (const x of [8.5, 9.95]) for (const y of [30.8, 27.1]) { k.box(WALL, s * x, y, 0.5, 0.5, LOW, BEAM); k.box(TRIM, s * x, y, 0.28, 0.6, 0, BEAM - 0.12); k.box(TRIM, s * x, y, 0.6, 0.28, 0, BEAM - 0.12); k.box(TRIM, s * x, y, 0.64, 0.64, 0, 0.35); }
  pier(s * 3.15, 23.1, 1, 0.9, BEAM + 0.02); for (const [x, y] of [[4.8, 24.6], [9.2, 24.6], [9.2, 29], [13.9, 24.6]]) k.lathe("lamp #ffe2b4", s * x, y, [[0.16, BEAM], [0.16, BEAM - 0.05], [0.02, BEAM - 0.06]], 12);
  for (const x of [6.4, 11.3]) for (const m of [0]) k.box("metal #3c3a36", s * x, 24 + m, 0.3, 0.3, 4.98, 5.3);
}

// ---- The walled yard to the east ----

{
  const CAP = "paint #cf9f88", x0 = 22.4, x1 = 32.8, y0 = -15.9, y1 = 6.8, ys = -9.6, H = 2.75; let seed = 1; const wall = (a, b, h = H, t = 0.4) => { const L = hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], q = (p, e) => [p[0] - n[0] * e, p[1] - n[1] * e]; rock(a, b, LOW, h, { seed: seed++ }); rock(q(b, t), q(a, t), LOW, h, { seed: seed++ }); const c = [(a[0] + b[0] - n[0] * t) / 2, (a[1] + b[1] - n[1] * t) / 2]; k.box(CAP, ...c, n[0] ? t + 0.16 : L + 0.16, n[0] ? L + 0.16 : t + 0.16, h, h + 0.14); };
  wall([x0, y0], [x1, y0]); wall([x1, y0], [x1, y1]); wall([x1, y1], [x0, y1]); wall([x0, ys], [x1 - 0.4, ys], H - 0.02);
  k.quad(ROOF, ...[[x0, y0 + 0.4], [x1 - 0.4, y0 + 0.4], [x1 - 0.4, ys], [x0, ys]].map((p) => [...p, H - 0.25])); k.quad("stone #6f7a7a", ...[[x0, ys], [x1 - 0.4, ys], [x1 - 0.4, y1 - 0.4], [x0, y1 - 0.4]].map((p) => [...p, 0.3])); k.lathe("metal #8a8f8c", 27, -7.4, [[0.9, 0.3], [0.9, 1.1], [0.75, 1.2], [0.1, 1.25]], 18); k.box("metal #7d8784", 30, -1, 2.2, 3.6, 0.3, 1.9); k.box("metal #a9b2ae", 30, 3.6, 2, 1.6, 0.3, 1.5);
  // The small court for the transformer.
  wall([30.4, -20.2], [37.6, -20.2], 1.7); wall([30.4, -15.9], [30.4, -20.2], 1.7); wall([37.6, -20.2], [37.6, -16.6], 1.7); k.box("metal #7f938f", 32.3, -17.9, 1.9, 1.7, -0.5, 1.45); k.quad("stone #cfc6b8", ...[[30.8, -19.8], [37.2, -19.8], [37.2, -15.9], [30.8, -15.9]].map((p) => [...p, 0.02]));
}

// Small lights wash the walls after dark, as photos at dusk show.
{ const L = "lamp #ffe3b8"; for (const f of [0, 1, 2, 3]) { const NS = f % 2 === 0, D = NS ? 22.25 : 24.8; for (const s of [-1, 1]) { k.box(L, ...spot(f, s * 1.94, 5.45), 0.22, 0.22, 28.62, 28.74); k.box(L, ...spot(f, s * 5.6, 5.45), 0.22, 0.22, 28.62, 28.74); k.box(L, ...spot(f, s * 1.2, 2.45), 0.14, 0.14, 44.41, 44.5); k.box(L, ...spot(f, s * 4, T1 - 1.4), 0.2, 0.2, 25.54, 25.64); void D; } } }

// Turn it onto its place.
{ const a = (TURN * PI) / 180, c = cos(a), s = sin(a); for (const p of k.s.sets.values()) for (let i = 0; i < p.length; i += 3) { const x = p[i], y = -p[i + 2]; p[i] = x * c - y * s + AT[0]; p[i + 2] = -(x * s + y * c + AT[1]); p[i + 1] += FLOOR; } }
k.save(out);
