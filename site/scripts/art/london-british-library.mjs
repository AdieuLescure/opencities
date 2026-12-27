// Draws the British Library on Euston Road: red brick, stepped slate roofs, dark green sunshades and the clock tower.
//   node site/scripts/art/london-british-library.mjs places/gb/london
// Plan and heights: the Environment Agency's laser scans. Fronts: photos on Wikimedia Commons, named in SOURCES.md in the place's folder.
import { M, around, bays, box, landmark, mix, side } from "./london-parts.mjs";

const ZERO = 18.2, LOW = 14.5;
const L = { ...M, brick: "brick #a4583c", dark: "brick #8a4732", red: "paint #7d2a2c", green: "metal #46594f", deep: "metal #2f3d38", slate: "slate #666a70", ridge: "metal #7d8288", flat: "lead #8b8a84", wood: "paint #b9a7b4", face: "paint #1f2a3a" };
const { cos, sin, PI } = Math, T = (22.7 * PI) / 180;

await landmark((d) => {
  const { k } = d, q = (a, b) => [a * cos(T) - b * sin(T), a * sin(T) + b * cos(T)]; // The west part stands at an angle to the east part.
  const rect = (a0, a1, b0, b1) => [q(a0, b0), q(a1, b0), q(a1, b1), q(a0, b1)];
  const walls = (plan, y0, z, m = L.brick) => { for (const f of around(plan)) k.pane(m, f, 0, f.long, y0, z, 0); };
  /** A flat roof with a dark red edge. */
  const block = (plan, y0, z, { m = L.brick, top = L.flat, edge = L.red } = {}) => { walls(plan, y0, z, m); k.lid(top, plan, z); if (edge) for (const f of around(plan)) d.curb(edge, f, 0, f.long, z - 0.15, z + 0.5, -0.25, 0.12); };
  /** A sloping slate roof between two lines, with raised seams, closed at the ends and along its high side. */
  const slope = (lo0, lo1, hi1, hi0, z0, z1, { m = L.slate, y0 = LOW, high = z1 - 1, seam = 1.1, gutter = true, wall = L.brick } = {}) => {
    const p = [lo0, lo1, hi1, hi0], z = [z0, z0, z1, z1]; d.roof(m, ...p.map((x, i) => [...x, z[i]])); const n = Math.max(2, Math.round(Math.hypot(lo1[0] - lo0[0], lo1[1] - lo0[1]) / seam)), on = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
    for (let i = 1; i < n; i++) { const a = on(lo0, lo1, i / n), b = on(hi0, hi1, i / n); d.bar(L.ridge, [...a, z0 + 0.04], [...b, z1 + 0.04], 0.05); }
    const f = side(lo0, lo1); k.pane(wall, f, 0, f.long, y0, z0, 0); if (gutter) d.curb(L.red, f, 0, f.long, z0 - 0.5, z0 + 0.12, -0.3, 0.35);
    const g = side(hi1, hi0); k.pane(wall, g, 0, g.long, high, z1, 0); for (const [a, b, za, zb] of [[lo1, hi1, z0, z1], [hi0, lo0, z1, z0]]) { const e = side(a, b); k.slab(wall, e, [[0, Math.min(y0, z0)], [e.long, Math.min(y0, z0)], [e.long, zb], [0, za]], -0.02, 0); }
  };
  /** Long strips of glass, each under a sloping metal shade. */
  const shades = (f, a, b, y0, n, h, deep = 1.5) => { for (let i = 0; i < n; i++) { const y = y0 + i * h; k.block(L.deep, f, a, b, y, y + 0.9, 0, 0.12); k.pane(L.glass, f, a, b, y + 0.9, y + h - 0.35, 0.06); for (let u = a; u <= b + 0.01; u += (b - a) / Math.max(1, Math.round((b - a) / 2.4))) k.block(L.red, f, Math.max(a, u - 0.09), Math.min(b, u + 0.09), y + 0.9, y + h - 0.35, 0.06, 0.2); const s = (o, z) => [f.at(a, z, o), f.at(b, z, o)], [p, r] = s(0, y + h), [t, v] = s(deep, y + h - 0.75), [t2, v2] = s(deep, y + h - 1.2), [w, x] = s(0, y + h - 0.35); k.s.quad(L.green, t, v, r, p); k.s.quad(L.green, t2, v2, v, t); k.s.quad(L.deep, w, x, v2, t2); k.s.tri(L.green, t2, t, p); k.s.tri(L.green, t2, p, w); k.s.tri(L.green, v2, x, r); k.s.tri(L.green, v2, r, v); } };
  const port = (f, u, y, r) => { k.hoop(L.red, f, [u, y], [[r + 0.45, 0], [r + 0.45, 0.25], [r, 0.25], [r, 0.02]], 20); k.hoop(L.glass, f, [u, y], [[r, 0.03], [0.01, 0.03]], 20); k.block(L.red, f, u - 0.06, u + 0.06, y - r, y + r, 0.03, 0.1); };

  // ---------- The reading rooms: slate roofs in steps around the west part ----------
  slope(q(-55, 56.2), q(-55, -48.5), q(-48, -37.4), q(-48, 51), 29, 32.2, { high: 29 }); slope(q(-55, -48.5), q(-6.4, -48.5), q(-6.4, -37.4), q(-48, -37.4), 29, 32.2, { high: 29 }); slope(q(-16.8, 56.2), q(-55, 56.2), q(-48, 51), q(-16.8, 51), 29, 32.2, { high: 29 });
  slope(q(-48, -1), q(-48, -37.6), q(-38, -28.6), q(-38, -1), 34.9, 37.6, { y0: 31, high: 33 }); slope(q(-48, -37.6), q(-7, -37.6), q(-7, -28.6), q(-38, -28.6), 34.9, 37.6, { y0: 31, high: 33 });
  slope(q(-48, 51), q(-48, 10), q(-38.6, 10), q(-38.6, 42), 40.6, 44.7, { y0: 31, high: 37 }); slope(q(-17, 51), q(-48, 51), q(-38.6, 42), q(-17, 42), 40.6, 44.7, { y0: 31, high: 37 });
  slope(q(-6.4, -49.4), q(22.5, -49.4), q(24, -39.6), q(-6.4, -39.6), 25.9, 27.5); slope(q(-6.4, -39.6), q(23.4, -39.6), q(27.5, -23), q(-6.4, -23), 30, 34.2, { y0: 27 }); slope(q(-7, -23), q(26, -23), q(27, -11), q(-7, -11), 37.2, 42.8, { y0: 33, high: 41 });
  for (const [y, a, b, z] of [[37.35, -48, 0, -23]]) { const f = side(q(-6.4, z), q(25, z)); shades(f, 0.2, f.long - 0.4, 34.3, 1, 2.8, 1); }
  { const f = side(q(-48, -37.6), q(-7, -37.6)); shades(f, 0.2, f.long - 0.2, 32.3, 1, 2.6, 0.8); const g = side(q(-48, 51), q(-48, 10)); shades(g, 0.2, g.long - 0.2, 34.6, 2, 3, 1); const h = side(q(-17, 51), q(-48, 51)); shades(h, 0.2, h.long - 0.2, 34.4, 2, 2.9, 1); }
  k.lid(L.flat, rect(-39, -6.4, -29, 0), 33.4); k.lid(L.flat, rect(-39, -17, 10, 42.5), 37.4);
  block(rect(-32, 29, -14, 0.5), 33, 41.6); block(rect(-36, -26, -27, -16), 33, 35.7, { m: L.deep }); block(rect(-25, -10, -23, -14), 33, 37.6); block(rect(-24, -9, -13, -5), 41, 44, { m: L.deep }); block(rect(7, 16, -6, 0), 41, 44.2, { m: L.deep }); block(rect(-37, -26, 27, 41.6), 37, 41.4, { m: L.deep });
  // Two long brick bars that let light into the rooms below.
  for (const [a, b, c, e, z, y0] of [[-48.2, 0.4, 0.8, 10, 49.7, 31], [-17, -7.4, 18.4, 59.4, 47.2, LOW]]) { const p = rect(a, b, c, e); block(p, y0, z); for (const f of around(p)) if (f.long > 20) shades(f, 1, f.long - 1, z - 3.1, 1, 2.8, 0.9); } block(rect(-55, -48, 0, 10), LOW, 33.4); block(rect(-19, -7.4, 10, 18.5), 37, 42.3);
  // The long wall on the square, with round windows, and the dark red band along its foot.
  { const f = side(q(-6.4, -49.4), q(22.5, -49.4)); for (const u of bays(1.5, f.long - 1.5, 5)) port(f, u, 23.6, 0.85); d.curb(L.red, f, 0, f.long, 21.2, 21.9, 0, 0.3); const g = side(q(-55, -48.5), q(-6.4, -48.5)); d.curb(L.red, g, 0, g.long, 21, 21.7, 0, 0.3); for (const u of bays(2, g.long - 2, 8)) { k.block(L.red, g, u - 1.4, u + 1.4, 24.6, 27, 0, 0.2); k.pane(L.glass, g, u - 1.15, u + 1.15, 24.85, 26.75, 0.22); } const h = side(q(-55, 56), q(-55, -46.4)); d.curb(L.red, h, 0, h.long, 21.4, 22.1, 0, 0.3); for (const u of bays(3, h.long - 3, 16)) { k.block(L.red, h, u - 1.4, u + 1.4, 24.6, 27, 0, 0.2); k.pane(L.glass, h, u - 1.15, u + 1.15, 24.85, 26.75, 0.22); } }

  // ---------- The low roofs on the north side, and the long block behind ----------
  const step = [q(-7.4, 40.5), [30, 30], [30, 37.5], q(-7.4, 47.5)]; k.lid(L.flat, [q(-7.4, 0), q(29, 0), [29.5, 10], [30, 36], q(-7.4, 44)], 37.4); void step;
  { const a = q(-7.4, 51.5), b = q(-7.4, 43.6), c = [30, 35.5], e = [30, 44.5]; slope(e, a, b, c, 33.3, 37.4, { y0: 24.5, high: 37 }); }
  { const p = [q(-7.4, 57), q(-7.4, 50), [30, 43], [28, 92.6], [8.5, 92.6], [8.5, 65.5]]; block(p, LOW, 25); k.turned(L.brick, 16.5, 53.5, [[9.2, 24.9], [9.2, 35.6]], 28); k.turned(L.flat, 16.5, 53.5, [[9.2, 35.6], [7, 35.6], [7, 33.2], [0.02, 33.2]], 28); }
  block([[-14.5, 106.4], [-11.2, 106.4], [-11.2, 65.8], [9, 65.8], [9, 91], [28.4, 91], [28.4, 115.5], [-14.5, 115.5]], LOW, 29.8, { m: L.dark }); for (let v = 68.5; v < 106; v += 4.6) d.box(L.ridge, -10, 7, v, v + 2.2, 29.8, 30.8); for (let v = 94; v < 106; v += 4.6) d.box(L.ridge, 9, 26, v, v + 2.2, 29.8, 30.8);
  { const f = side([28.4, 115.5], [-14.5, 115.5]); shades(f, 2, f.long - 2, 21, 2, 3.4, 0.6); const g = side([-11.2, 106.4], [-11.2, 65.8]); shades(g, 2, g.long - 2, 21, 2, 3.4, 0.6); }

  // ---------- The tall east part beside St Pancras ----------
  const E = [[37.6, -61], [73.5, -61], [73.5, 52.8], [71.6, 53], [71.6, 70.3], [58, 70.3], [58, 80], [47, 80], [47, 75.6], [40, 74], [28.6, 71.6], [28.6, -8], [37.6, -14]];
  walls(E, LOW, 37.4); k.lid(L.flat, E, 37.4); around(E).forEach((f, i) => { if (i !== 0) d.curb(L.red, f, 0, f.long, 37.2, 38, -0.3, 0.12); });
  { const f = side([73.5, -61], [73.5, 52.8]); d.curb(L.red, f, 0, f.long, 20.4, 21.2, 0, 0.35); shades(f, 6, f.long - 6, 30.2, 2, 3.2, 1.2); for (const u of bays(4, f.long - 4, 14)) { k.block(L.red, f, u - 2, u + 2, 23.5, 26.5, 0, 0.2); k.pane(L.glass, f, u - 1.7, u + 1.7, 23.8, 26.2, 0.22); } }
  block(box(29.6, 39.6, 36, 71), 37, 41.9); block(box(58, 69.6, 27, 70), 37, 41.5); block(box(46.6, 57.4, 27, 79.6), 37, 49.4); for (let v = 32; v < 76; v += 5.5) d.box(L.deep, 48, 56, v, v + 3.4, 49.4, 50.4);
  { const f = side([58, 80], [47, 80]); shades(f, 1.5, f.long - 1.5, 27, 5, 3.6, 0.8); }
  block(box(30, 58, -12, 19), 37, 54.9); block(box(30, 64, 19, 27), 37, 55.9); block(box(58, 64, -12, 19), 37, 49.6); block(box(22, 30, 10.5, 27), 37, 45.7); block(box(38, 65.5, -31, -21), 37, 45.6); walls(box(38, 64, -21, -10), 37, 53); { const lo = [[38, -21], [64, -21]], hi = [[64, -10], [38, -10]]; slope(lo[0], lo[1], hi[0], hi[1], 53, 58.6, { y0: 45, high: 49 }); }
  slope([72.2, -30], [72.2, 27], [64, 27], [64, -30], 38, 45.6, { y0: 37 });
  for (const [f, y0, n, h] of [[side([38, -21], [64, -21]), 47, 1, 3], [side([38, -31], [65.5, -31]), 38.2, 2, 3.3], [side([30, 19], [30, -12]), 46.4, 2, 3.4], [side([58, 27], [30, 27]), 43.5, 3, 3.5]]) shades(f, 0.6, f.long - 0.6, y0, n, h, 1.2);
  // The clock tower.
  { const p = box(30.4, 36.6, -13.6, -6.6); walls(p, LOW, 65.2); k.lid(L.flat, p, 65.2); for (const f of around(p)) { const m = f.long / 2; d.curb(L.red, f, 0, f.long, 65, 65.9, -0.3, 0.15); k.block(L.wood, f, m - 1.7, m + 1.7, 58.6, 64.6, 0, 0.12); for (const g of [-1.2, -0.4, 0.4, 1.2]) k.block(L.red, f, m + g - 0.1, m + g + 0.1, 58.6, 64.6, 0.12, 0.24); k.hoop(L.trim, f, [m, 56], [[1.35, 0], [1.35, 0.2], [1.15, 0.2]], 24); k.hoop(L.face, f, [m, 56], [[1.15, 0.16], [0.01, 0.16]], 24); for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI; k.block(L.trim, f, m + 0.98 * sin(a) - 0.06, m + 0.98 * sin(a) + 0.06, 56 + 0.98 * cos(a) - 0.1, 56 + 0.98 * cos(a) + 0.1, 0.16, 0.2); } k.block(L.trim, f, m - 0.05, m + 0.05, 56, 56.85, 0.17, 0.22); k.block(L.trim, f, m, m + 0.6, 55.95, 56.05, 0.17, 0.22); } }

  // ---------- The south end toward Euston Road, its brick wall rising to the street ----------
  const W = 37.6, X = 73.5, end = [[W, -116], [X, -101.5]], z = (v) => (v > -83 ? 32.6 : 30.4 + (-83 - v) * 0.115);
  { const f = side([W, -61], [W, -116]), g = side([X, -101.5], [X, -61]), h = side(...end), zs = z(-116), ze = z(-101.5); k.slab(L.brick, f, [[0, LOW], [55, LOW], [55, zs], [22, z(-83.01)], [22, z(-82)], [0, z(-70)]], -0.02, 0); k.slab(L.brick, g, [[0, LOW], [40.5, LOW], [40.5, 32.6], [18.5, 32.6], [18.5, 30.4], [0, ze]], -0.02, 0); k.slab(L.brick, h, [[0, LOW], [h.long, LOW], [h.long, ze], [0, zs]], -0.02, 0); d.roof(L.flat, [W, -116, zs - 0.4], [X, -101.5, ze - 0.4], [X, -83, 30], [W, -83, 30]); k.lid(L.flat, box(W, X, -83, -61), 32.4); { const s = side([W, -83], [X, -83]); k.pane(L.brick, s, 0, s.long, 29.9, 32.4, 0); }
    // The dark red edge along the top, the joints between the panels, and the round window.
    for (const [a, b] of [[[0, z(-70)], [22, z(-82)]], [[22, z(-83.01)], [55, zs]]]) k.slab(L.red, f, [[a[0], a[1] - 0.1], [b[0], b[1] - 0.1], [b[0], b[1] + 0.3], [a[0], a[1] + 0.3]], -0.3, 0.12); k.slab(L.red, h, [[0, zs - 0.1], [h.long, ze - 0.1], [h.long, ze + 0.3], [0, zs + 0.3]], -0.3, 0.12); for (const u of [13, 34, 45]) k.block(L.trim, f, u - 0.04, u + 0.04, 22.2, u > 22 ? z(-61 - u) - 0.1 : 32.4, 0, 0.03); port(f, 27.5, 26.2, 1.5);
    d.curb(L.red, f, 0, 55, 20.9, 22.2, 0, 0.4); k.pane(L.deep, f, 2, 48, LOW, 20.9, 0.03); for (const u of bays(2, 48, 12)) k.block(L.red, f, u - 0.2, u + 0.2, LOW, 20.9, 0, 0.3);
    d.curb(L.red, h, 0, h.long, 21.8, 22.6, 0, 0.4); for (const u of bays(2, h.long - 2, 6)) { k.pane(L.glass, h, u - 2, u + 2, 19.4, 21.8, 0.03); k.block(L.dark, h, u - 2.8, u - 2.2, LOW, 21.8, 0, 0.5); } shades(h, h.long - 13, h.long - 1, 24.4, 2, 3, 1.6); }
  // The offices above it, behind three long green shades.
  { const p = box(43.5, 67, -69, -60.5); walls(p, 32, 37.4); k.lid(L.flat, p, 37.4); for (const f of around(p).slice(0, 2)) shades(f, 0, f.long, 32.8, 1, 3.6, 1.4); const g = around(p)[3]; shades(g, 0, g.long, 32.8, 1, 3.6, 1.4); const f = side([W, -14], [W, -61]); shades(f, 6, f.long, 27, 3, 3.45, 2.2); const e = side([W, -61], [43.5, -61]); shades(e, 0, e.long, 30.4, 2, 3.45, 1.4); }
  // The way in, under a dark red porch at the corner of the square.
  { const f = side([W, -22], [W, -60]), a = q(12, -49.4), p = [a, [W, -44], [W, -37.6], q(20, -47)]; void p; k.pane(L.deep, f, 14, f.long - 1, LOW, 21, 0.04); d.curb(L.red, f, 0, f.long, 21, 22, 0, 0.45); const g = side(q(4, -49.4), q(22.5, -49.4)); k.pane(L.glass, g, 0.5, g.long - 0.5, LOW, 21.1, 0.05); for (const u of bays(0.5, g.long - 0.5, 8)) k.block(L.red, g, u - 0.12, u + 0.12, LOW, 21.1, 0, 0.2); k.block(L.red, g, -1, g.long, 21.2, 21.7, 0, 4); for (const u of [0, g.long / 2, g.long - 1]) k.block(L.red, g, u, u + 0.3, LOW, 21.2, 3.3, 3.6); for (const u of bays(0, g.long, 5)) k.block(L.lamp, g, u - 0.3, u + 0.3, 21.1, 21.21, 1.8, 2.4); }
}, {
  zero: ZERO, turn: 9.75, building: "w4680891", id: "british-library", name: "British Library", at: [51.529957, -0.127791], notes: "Plan and heights are from the Environment Agency's laser scans. The fronts on the square are estimated from photos and kept simple. The other sides, the plant on the roofs and the clock faces are estimated. The name on the wall is left out.",
});
