// Draws London Central Mosque beside Regent's Park: the golden dome, the minaret and the white wings with their pointed arches.
//   node site/scripts/art/london-central-mosque.mjs places/gb/london
// Plan and heights: the Environment Agency's laser scans. Fronts: photos on Wikimedia Commons, named in SOURCES.md in the place's folder.
import { M, around, bays, box, landmark, mix, side } from "./london-parts.mjs";

const ZERO = 34.9, TOP = 43.5, LOW = 29.5;
const W = { ...M, stone: "stone #d8d4c8", trim: "stone #e6e2d8", gold: "metal #b8934a", rib: "metal #8d6e34", bronze: "metal #5a4a3a", tile: "slate #8a4a3a", roof: "lead #a8a69e", shade: "stone #6e6a62" };
const { cos, sin, PI } = Math;

await landmark((d) => {
  const { k } = d;
  /** The outline of a pointed arch from its spring on the left to its spring on the right. */
  const curve = (c, w, spring, tip, n = 7) => { const half = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * PI / 2, x = cos(a); return [x * w / 2, spring + (tip - spring) * (0.72 * sin(a) + 0.28 * (1 - x))]; }); return [...half.map(([x, y]) => [c - x, y]), ...half.slice(0, -1).reverse().map(([x, y]) => [c + x, y])]; };
  /** A wall with pointed openings: { c, w, y0, spring, tip, deep, fill }. */
  const arches = (f, a, b, y0, y1, list) => {
    k.wall(W.stone, f, a, b, y0, y1, 0, list.map((h) => ({ u0: h.c - h.w / 2, u1: h.c + h.w / 2, y0: h.y0, y1: h.tip, deep: h.deep ?? 0.5, side: W.trim, fill: h.fill })));
    for (const h of list) { const p = curve(h.c, h.w, h.spring, h.tip), e = h.deep ?? 0.5; for (let i = 0; i + 1 < p.length; i++) { const [q, r] = [p[i], p[i + 1]]; k.s.quad(W.stone, f.at(q[0], q[1]), f.at(r[0], r[1]), f.at(r[0], h.tip), f.at(q[0], h.tip)); k.s.quad(W.trim, f.at(q[0], q[1], -e), f.at(r[0], r[1], -e), f.at(r[0], r[1]), f.at(q[0], q[1])); } }
  };
  const panes = (f, cols, rows, open = 0) => (h, e) => { k.pane(W.glass, f, h.u0, h.u1, h.y0 + open, h.y1, e); if (open) { k.pane(W.door, f, h.u0, h.u1, h.y0, h.y0 + open, e); k.block(W.trim, f, h.u0, h.u1, h.y0 + open, h.y0 + open + 0.3, e, e + 0.25); } for (let i = 1; i < cols; i++) { const u = mix(h.u0, h.u1, i / cols); k.block(W.bronze, f, u - 0.06, u + 0.06, h.y0 + open, h.y1, e, e + 0.12); } for (let i = 1; i < rows; i++) { const y = mix(h.y0 + open, h.y1, i / rows); k.block(W.bronze, f, h.u0, h.u1, y - 0.06, y + 0.06, e, e + 0.12); } };
  /** Tall arches from the ground to the roof, as around the courtyard and the prayer hall. */
  const tall = (f, n, { base = 35.1, open = 2.4 } = {}) => { const step = f.long / n, at = bays(0, f.long, n), w = step - 0.75; arches(f, 0, f.long, LOW, TOP + 0.4, at.map((c) => ({ c, w, y0: base, spring: 40.2, tip: 42.3, deep: 0.35, fill: panes(f, 4, 4, open) }))); for (let i = 0; i <= n; i++) { const u = mix(0.3, f.long - 0.3, i / n); k.block(W.trim, f, u - 0.28, u + 0.28, LOW, 42.6, 0, 0.28); } crown(f); };
  /** The outer walls: three floors of small windows in shallow panels. */
  const small = (f, n, base = 34.5) => { const at = bays(0.4, f.long - 0.4, n), rows = [[0.9, 2.1, 2.7], [3.7, 5, 5.7], [6.4, 7.6, 8.3]]; arches(f, 0, f.long, LOW, TOP + 0.4, at.flatMap((c) => rows.map(([a, s, t]) => ({ c, w: 1.5, y0: base + a, spring: base + s, tip: base + t, deep: 0.35, fill: panes(f, 2, 2) })))); for (let i = 0; i <= n; i++) { const u = mix(0.4, f.long - 0.4, i / n); k.block(W.trim, f, u - 0.2, u + 0.2, LOW, 43, 0, 0.22); } crown(f); };
  const crown = (f) => { d.curb(W.trim, f, 0, f.long, 43, 44.3, -0.35, 0.3); };
  const wings = (plan, kinds) => { around(plan).forEach((f, i) => { const q = kinds[i] ?? kinds.at(-1); if (q === "t") tall(f, Math.max(1, Math.round(f.long / 4.4))); else small(f, Math.max(1, Math.round(f.long / 3.6))); }); };

  // ---------- Three wings around the courtyard, and the prayer hall ----------
  const MAIN = [[-37, -27.3], [-28.6, -27.2], [-28.6, 17.3], [3.4, 17.3], [3.5, -26.5], [13.9, -26.5], [13.9, -13.9], [43, -13.9], [43, 14.8], [14.3, 14.8], [14.3, 27.5], [-25.8, 27.5], [-25.8, 20.6], [-38.4, 20.6], [-38.4, -2.2], [-43, -2.2], [-43, -17.5], [-37, -17.5]];
  wings(MAIN, ["s", "t", "t", "t", "s", "s", "t", "t", "t", "s", "s", "s", "s", "s"]);
  for (const r of [[-37, -28.6, -27.3, -17.5], [-43, -28.6, -17.5, -2.2], [-38.4, -28.6, -2.2, 17.3], [-38.4, -25.8, 17.3, 20.6], [-25.8, 14.3, 17.3, 27.5], [3.45, 13.9, -26.5, 17.3], [13.9, 43, -13.9, 14.8]]) k.lid(W.roof, box(...r), TOP);
  // The wing on the south side of the courtyard, and the low link beside it.
  const S = [[-24.6, -39.4], [6.4, -39.4], [6.4, -30.4], [-24.6, -30.4]]; wings(S, ["s", "s", "t", "s"]); k.lid(W.roof, S, TOP); { const L = [[-30, -32], [-24.6, -32], [-24.6, -27.2], [-30, -27.2]]; for (const f of around(L)) k.pane(W.stone, f, 0, f.long, 39.5, 45, 0); k.lid(W.roof, L, 45); d.face(W.shade, [0, -1, 0], ...L.map(([u, v]) => [u, 39.5, -v])); }
  // Low tiled roofs over the stairs.
  d.ridged(W.tile, -2, 11.6, 19.2, 26.6, TOP, 46.3, { hip: 3, cap: W.tile }); d.ridged(W.tile, 9.6, 17.6, -5, 4.6, TOP, 45.6, { along: "v", hip: 3, cap: W.tile }); d.ridged(W.tile, -12, -5, -38.4, -33, TOP, 45, { hip: 2, cap: W.tile });

  // ---------- The dome ----------
  const C = [30.6, 0.4], N = 48; k.turned(W.stone, ...C, [[10.5, TOP], [10.5, 48.2], [11.05, 48.4], [11.05, 48.9], [10.7, 49]], N);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI, x = (r, t) => [C[0] + r * cos(a + t), C[1] + r * sin(a + t)], f = side(x(10.56, -0.075), x(10.56, 0.075)); k.slab(W.glass, f, [[0.1, 44.9], [f.long - 0.1, 44.9], ...curve(f.long / 2, f.long - 0.2, 46.5, 47.5, 4).reverse()], 0, 0.06); }
  const P = [[10.7, 49], [10.95, 50], [10.85, 51.3], [10.4, 52.7], [9.6, 54.1], [8.4, 55.5], [6.8, 56.8], [5, 57.9], [3, 58.8], [1.2, 59.3], [0.02, 59.5]]; k.turned(W.gold, ...C, P, N);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI, at = ([r, z]) => [C[0] + r * cos(a), C[1] + r * sin(a), z]; for (let j = 0; j < 9; j++) d.bar(W.rib, at(P[j]), at(P[j + 1]), 0.06); }
  const crescent = (u, v, z, s) => { k.turned(W.gold, u, v, [[0.09 * s, z], [0.06 * s, z + 1.6 * s]], 6); d.ball(u, v, z + 0.4 * s, 0.24 * s, W.gold); const f = side([u - 1, v], [u + 1, v]), q = (r, a, x, y) => [1 + x + r * cos(a), z + 2.1 * s + y + r * sin(a)], A = Array.from({ length: 13 }, (_, i) => PI / 2 + 0.5 + (i / 12) * (2 * PI - 1)); for (let i = 0; i < 12; i++) { const t = (j) => 0.16 * s * sin((j / 12) * PI) + 0.02, a = q(0.5 * s, A[i], 0, 0), b = q(0.5 * s, A[i + 1], 0, 0), c = q(0.5 * s - t(i + 1), A[i + 1], 0, 0), e = q(0.5 * s - t(i), A[i], 0, 0); k.slab(W.gold, f, [a, b, c, e], -0.05, 0.05); k.slab(W.gold, side([u + 1, v], [u - 1, v]), [a, b, c, e].map(([x, y]) => [2 - x, y]).reverse(), -0.05, 0.05); } };
  crescent(...C, 59.4, 1.1);

  // ---------- The minaret ----------
  const T = [11.2, 8.7]; k.turned(W.stone, ...T, [[2.75, TOP], [2.75, 44.6], [2.5, 44.9], [2.5, 61.6], [2.7, 62.2], [3.6, 63.8], [3.9, 64.1], [3.9, 64.4], [0.02, 64.4]], 32); k.turned(W.stone, ...T, [[1.45, 64.4], [1.45, 69]], 20); k.turned(W.trim, ...T, [[3.2, 68.5], [3.85, 68.5], [3.85, 69.1], [3.2, 69.5], [1.45, 69.6], [1.45, 72.3], [1.62, 72.4], [1.62, 72.7], [1.3, 73], [0.8, 73.4], [0.02, 73.6]], 32); k.turned(W.lamp, ...T, [[1.9, 68.45], [1.5, 68.45], [1.5, 68.2]], 16);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, b = a + PI / 6, p = (r, t) => [T[0] + r * cos(t), T[1] + r * sin(t)], f = side(p(3.75, a), p(3.75, b)), L = f.long; d.curb(W.trim, f, -0.17, 0.17, 64.4, 68.5, -0.35, 0.08); d.curb(W.trim, f, 0, L, 64.4, 65.4, -0.12, 0); const c = curve(L / 2, L - 0.3, 67.2, 68.3, 5); for (let j = 0; j + 1 < c.length; j++) { const [[x0, y0], [x1, y1]] = [c[j], c[j + 1]], g = (x, y, o) => f.at(x, y, o); k.s.quad(W.trim, g(x0, y0, 0), g(x1, y1, 0), g(x1, 68.55, 0), g(x0, 68.55, 0)); k.s.quad(W.trim, g(x1, y1, -0.1), g(x0, y0, -0.1), g(x0, 68.55, -0.1), g(x1, 68.55, -0.1)); k.s.quad(W.trim, g(x0, y0, -0.1), g(x1, y1, -0.1), g(x1, y1, 0), g(x0, y0, 0)); } }
  crescent(...T, 73.5, 1.1);
}, {
  zero: ZERO, turn: -29, building: "w5983916", id: "london-central-mosque", name: "London Central Mosque", at: [51.528968, -0.165064], notes: "Plan and heights are from the Environment Agency's laser scans. The dome, the minaret and the courtyard arches are estimated from photos, and kept simple. The windows of the outer walls are estimated.",
});
