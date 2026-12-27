// Draws the Royal Festival Hall: a pale stone box with a glass front to the river, and the green curved roof of the concert hall above it.
//   node site/scripts/art/london-festival-hall.mjs places/gb/london
// Plan and heights: the Environment Agency's laser scans. Fronts: photos on Wikimedia Commons, named in SOURCES.md in the place's folder.
import { M, bays, box, landmark, mix, side } from "./london-parts.mjs";

const ZERO = 8.47, TERRACE = 8.35, ROOF = 26.9; // The map's ground, the river terrace, and the flat roof around the hall.
const B = { ...M, stone: "stone #cfcabd", trim: "stone #e0dcd0", frame: "metal #5b6266", green: "copper #8fbf9d", glow: "lamp #e6d7b4", grey: "metal #9a9c98" };
const RIVER = [[-39.3, 39.3], [-40.4, 20], [-40.7, 1], [-40.4, -18], [-39.7, -35.8]], PLAN = [...RIVER, [40.5, -30.9], [40.6, 32.4]];

await landmark((d) => {
  const { k } = d, bar = (m, a, b, r) => k.s.bar(m, [a[0], a[2], -a[1]], [b[0], b[2], -b[1]], -r, r);
  /** Glass between thin posts, `deep` meters back, with a lit ceiling behind. */
  const glass = (f, a, b, y0, y1, o, gap, rails = []) => { k.pane(B.glass, f, a, b, y0, y1, o); const n = Math.max(1, Math.round((b - a) / gap)); for (let i = 0; i <= n; i++) k.block(B.frame, f, mix(a, b, i / n) - 0.05, mix(a, b, i / n) + 0.05, y0, y1, o, o + 0.14); for (const y of rails) k.block(B.frame, f, a, b, y - 0.05, y + 0.05, o, o + 0.1); };
  // ---------- The river front ----------
  for (let i = 0; i + 1 < RIVER.length; i++) {
    const f = side(RIVER[i], RIVER[i + 1]), L = f.long, n = Math.round(L / 4.8);
    glass(f, 0, L, TERRACE - 0.5, 12.6, -2.4, 1.6, [10.9]); k.s.quad(B.glow, f.at(0, 12.6, -2.4), f.at(L, 12.6, -2.4), f.at(L, 12.6, 0), f.at(0, 12.6, 0));
    d.band(f, 0, L, 12.6, 13.5, 0.05, B.trim); k.pane(B.stone, f, 0, L, 12.6, 13.6, 0); glass(f, 0, L, 13.6, 19.8, -0.25, 1.2, [15.4]); for (let j = 0; j <= n; j++) k.block(B.trim, f, (L * j) / n - 0.13, (L * j) / n + 0.13, 13.6, 19.8, -0.25, 0.12);
    k.pane(B.stone, f, 0, L, 19.8, 21.6, 0.1); d.band(f, 0, L, 21.4, 21.7, 0.2, B.trim); k.s.quad(B.stone, f.at(0, 21.7, 0.1), f.at(L, 21.7, 0.1), f.at(L, 21.7, -3.4), f.at(0, 21.7, -3.4)); glass(f, 0, L, 21.7, 25.8, -3.4, 1.6, [24.4]);
    k.s.quad(B.glow, f.at(0, 25.8, -3.4), f.at(L, 25.8, -3.4), f.at(L, 25.8, 0), f.at(0, 25.8, 0)); k.block(B.trim, f, 0, L, 25.8, ROOF + 0.1, -0.5, 0.7); for (let j = 0; j < n; j++) d.column(f, ((j + 0.5) * L) / n, -0.7, 21.7, 25.8, 0.22, { m: B.trim, plinth: false, n: 8 });
    for (const y of [22.3, 22.75]) d.curb(B.frame, f, 0, L, y, y + 0.05, -0.02, 0.03); for (let j = 0; j < n * 3; j++) k.block(B.frame, f, (L * j) / n / 3 - 0.02, (L * j) / n / 3 + 0.02, 21.7, 22.8, -0.02, 0.02);
  }
  for (const [p, g] of [[RIVER[0], 1], [RIVER[4], -1]]) d.box(B.stone, p[0], p[0] + 4, Math.min(p[1], p[1] - g * 0.8), Math.max(p[1], p[1] - g * 0.8), TERRACE - 1, ROOF);

  // ---------- The two long stone sides ----------
  for (const [a, b, from, to] of [[RIVER[4], [40.5, -30.9], 34, 62], [[40.6, 32.4], RIVER[0], 20, 48]]) {
    const f = side(a, b), L = f.long, east = a === RIVER[4], hole = { u0: from, u1: to, y0: 15, y1: 22.6, deep: 0.8, side: B.trim, fill: () => glass(f, from, to, 15, 22.6, -0.8, 1.4, [17, 19, 21]) }, u = east ? 3 : L - 15;
    k.wall(B.stone, f, 0, L, 2, ROOF, 0, [hole, { u0: u, u1: u + 12, y0: 13.6, y1: 19.8, deep: 0.3, side: B.trim, fill: () => glass(f, u, u + 12, 13.6, 19.8, -0.3, 1.2, [15.4]) }, { u0: u, u1: u + 12, y0: 21.7, y1: 25.6, deep: 0.7, side: B.trim, fill: () => glass(f, u, u + 12, 21.7, 25.6, -0.7, 1.5) }]);
    d.curb(B.trim, f, 0, L, ROOF - 0.45, ROOF + 0.1, -0.4, 0.18); for (const y of [TERRACE + 4.6]) d.band(f, 0, L, y, y + 0.3, 0.12, B.trim); for (let j = 1; j < 18; j++) k.block(B.trim, f, (L * j) / 18 - 0.02, (L * j) / 18 + 0.02, 13, ROOF - 0.5, 0, 0.02);
    // Doors on the terrace, below a thin canopy.
    glass(f, east ? 8 : 12, L - 12, TERRACE, 12, 0.04, 2); k.block(B.trim, f, east ? 7 : 11, L - 11, 12, 12.4, 0, 2.2);
  }
  // ---------- The Belvedere Road side: a tall stone wall on columns, with one long window ----------
  {
    const f = side([40.5, -30.9], [40.6, 32.4]), L = f.long; k.wall(B.stone, f, 0, L, 11.4, ROOF + 0.3, 0, [{ u0: 2.5, u1: L - 2.5, y0: 22.6, y1: 24, deep: 0.7, side: B.trim, fill: () => glass(f, 2.5, L - 2.5, 22.6, 24, -0.7, 1.3) }]); k.s.quad(B.glow, f.at(0, 11.4, -4), f.at(L, 11.4, -4), f.at(L, 11.4, 0), f.at(0, 11.4, 0));
    glass(f, 0, L, 2, 11.4, -4, 2.2, [6.5, 9]); for (const u of bays(0, L, 10)) k.block(B.trim, f, u - 0.35, u + 0.35, 2, 11.4, -0.9, 0); d.curb(B.trim, f, 0, L, ROOF - 0.15, ROOF + 0.4, -0.4, 0.18); for (const v of [[-30.8, -30.2], [31.6, 32.2]]) d.box(B.stone, 36.4, 40.4, ...v, 2, 11.4); for (const y of [15.2, 19]) d.band(f, 0, L, y, y + 0.05, 0.03, B.trim); k.block(B.frame, f, 14, L - 14, 8.9, 9.3, -3, 1.6);
  }
  // ---------- The roof ----------
  const wells = [box(0.5, 22.5, 21, 27.5), box(0.5, 18.5, -25, -18)]; d.deck(B.grey, PLAN, wells, ROOF); for (const w of wells) { const [a, b, c, e] = w; for (const [p, q] of [[b, a], [c, b], [e, c], [a, e]]) { const f = side(p, q); k.pane(B.stone, f, 0, f.long, 23.8, ROOF, 0); } k.lid(B.lead, w, 23.8); const u = (a[0] + b[0]) / 2 + 1, v = (a[1] + c[1]) / 2; d.box(B.grey, u - 4, u + 4, v - 1.8, v + 1.8, 23.8, 27); }
  for (const [a, b, c, e, z, m] of [[-22, -8, 20.6, 33, 31.3, B.stone], [-22, -8, -30.2, -17.6, 30.8, B.stone], [-38.6, -30.6, 28.6, 35, 28.5, B.stone], [-38.6, -31, -30.6, -25.6, 28.2, B.stone], [20.6, 30, -27.4, -17.6, 28.4, B.grey], [23, 28, 20.6, 28.4, 28, B.grey], [-4.6, -1, 28.8, 32.2, 28.9, B.grey]]) { d.box(m, a, b, c, e, ROOF, z); d.box(B.lead, a + 1, b - 1, c + 1, e - 1, z, z + 0.4); }
  for (const w of [side([-39, 36], [-39.8, 0]), side([-39.8, 0], [-38.8, -33])]) { d.curb(B.frame, w, 0, w.long, ROOF + 1, ROOF + 1.06, -0.4, -0.35); for (let u = 0; u < w.long; u += 2) k.block(B.frame, w, u - 0.03, u + 0.03, ROOF, ROOF + 1, -0.4, -0.35); }
  // The hall itself: stone walls that follow the curve of the roof, which slopes down toward the stage.
  {
    const V0 = -17.5, V1 = 20.6, n = 20, C = 1.6, z = (v) => 37.15 - 0.0133 * (v - C) ** 2, drop = (u) => (u < 11 ? 0 : (u - 11) * 0.145), us = [-26.9, 11, 31.2], p = (u, i, o = 0) => { const v = mix(V0, V1, i / n); return [u, v, z(v) - drop(u) + o]; };
    for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) d.roof(B.green, p(us[j], i), p(us[j + 1], i), p(us[j + 1], i + 1), p(us[j], i + 1));
    for (let u = -26; u < 31; u += 1.9) for (let i = 0; i < n; i += 2) bar(B.green, p(u, i, 0.02), p(u, i + 2, 0.02), 0.045);
    for (const [u, g] of [[us[0], 1], [us[2], -1]]) { const f = g > 0 ? side([u, V1], [u, V0]) : side([u, V0], [u, V1]), line = Array.from({ length: n + 1 }, (_, i) => { const t = g > 0 ? i : n - i, [, v, y] = p(u, t); return [g > 0 ? V1 - v : v - V0, y]; }); k.slab(B.stone, f, [[0, ROOF - 0.2], [f.long, ROOF - 0.2], ...line], -0.2, 0); for (let i = 0; i < n; i++) k.s.bar(B.trim, f.at(...line[i], 0.1), f.at(...line[i + 1], 0.1), -0.22, 0.22); }
    for (const [v, a, b] of [[V0, us[0], us[2]], [V1, us[2], us[0]]]) { const f = side([a, v], [b, v]), low = z(v), end = low - drop(31.2), t = (u) => Math.abs(u - a), q = [[0, ROOF - 0.2], [f.long, ROOF - 0.2]]; k.slab(B.stone, f, v < 0 ? [...q, [t(31.2), end], [t(11), low], [0, low]] : [...q, [f.long, low], [t(11), low], [0, end]], -0.2, 0); }
  }
  // The stair and terrace on the railway side.
  { const p = [[-30.2, -39.4], [-6.9, -38.1], [-6.5, -33.8], [-30.2, -35.6]]; d.prism(B.stone, B.trim, p, 6, 11.9); const f = side(p[0], p[1]); glass(f, 1, f.long - 1, TERRACE + 0.2, 11.2, 0.05, 2); }
}, {
  zero: ZERO, turn: -34, building: "w5987419", id: "royal-festival-hall", name: "Royal Festival Hall", at: [51.505795, -0.116775], notes: "Plan and heights are from the Environment Agency's laser scans. The fronts are kept simple and estimated from photos. The Belvedere Road side is about 4 meters lower than the map's ground there, so the foot of its columns is hidden. The name on the front is left out.",
});
