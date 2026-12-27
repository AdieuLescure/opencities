// Draws Senate House: the stepped stone tower of the University of London, with the long wings on both sides of it.
//   node site/scripts/art/london-senate-house.mjs places/gb/london
// Plan and heights: the Environment Agency's laser scans. Fronts: photos on Wikimedia Commons, named in SOURCES.md in the place's folder.
import { M, bays, box, landmark, side } from "./london-parts.mjs";

const ZERO = 26.3, G = 26.3, LOW = 43.4, WING = 50.8; // The map's ground, the pavement, and the roofs of the low and the high wings.
const B = { ...M, stone: "stone #d6d1c4", trim: "stone #e2ddd1", granite: "ashlar #8f8d88", frame: "metal #6b6f70", bronze: "metal #5a5040", glow: "lamp #e9cf96" };

await landmark((d) => {
  const { k } = d, four = ([a, b, c, e]) => { const p = box(a, b, c, e); return p.map((q, i) => side(q, p[(i + 1) % 4])); }; // South, east, north, west.
  /** Windows in groups of three, from `a` to `b` along a wall. */
  const threes = (a, b, n) => bays(a, b, n).flatMap((u) => [u - 1.75, u, u + 1.75]);
  /** One step of the tower. `rows` lists the foot and the top of each floor's windows. */
  const step = (r, y0, y1, rows, { groups = [2, 1], mid = 0, low = true } = {}) => {
    for (const [i, f] of four(r).entries()) {
      const L = f.long, wide = i % 2, at = wide ? (mid ? [...threes(1.2, L / 2 - mid, groups[0]), ...threes(L / 2 + mid, L - 1.2, groups[0])] : threes(1, L - 1, groups[0] * 2)) : groups[1] === 1 ? [L / 2 - 3.6, L / 2 + 3.6] : threes(0.8, L - 0.8, groups[1]);
      d.front(f, 0, L, y0, y1, rows.map(([a, b]) => ({ y: [a, b], w: 0.95, at, cols: 2, rows: b - a > 2.2 ? 4 : 3, frame: 0, sill: false, deep: 0.35 })), { m: B.stone });
      d.band(f, 0, L, y1 - 0.5, y1, 0.16, B.trim, [1, 1]); if (low) d.band(f, 0, L, y1 - 2, y1 - 1.75, 0.08, B.trim, [1, 1]);
    }
    k.lid(B.lead, box(...r), y1 - 0.1);
  };

  // ---------- The tower, from the bottom up ----------
  {
    const r = [-6.4, 7, -26.2, 17.4]; for (const [i, f] of four(r).entries()) {
      const L = f.long, c = L / 2, tall = i % 2 ? [c - 13.6, c - 7.8, c + 7.8, c + 13.6] : [];
      const three = i % 2 ? [...threes(c - 16.5, c - 5, 2), ...threes(c + 5, c + 16.5, 2)] : [];
      d.front(f, 0, L, 20, 59.8, [{ y: [31.6, 38.4], w: 2.1, at: tall, cols: 5, rows: 9, frame: 0.25, deep: 0.4 }, ...[[40, 41.2], [43.7, 45.1], [46.2, 48.2], [51.8, 53.2], [54.9, 56.4]].map((y) => ({ y, w: 0.95, at: three, cols: 2, rows: 3, frame: 0, sill: false, deep: 0.35 }))], { m: B.stone });
      for (const [y, h] of [[42.4, 0.35], [49.6, 0.9], [59.3, 0.5], [57.6, 0.25]]) d.band(f, 0, L, y, y + h, 0.16, B.trim, [1, 1]);
      if (i % 2) { d.k.block(B.granite, f, 2, L - 2, 20, 30.6, 0, 0.35); for (const u of tall) k.block(B.bronze, f, u - 1.05, u + 1.05, 36, 36.9, -0.4, -0.25); } // The dark foot, and a band of ornament in each tall window.
    }
    k.lid(B.lead, box(...r), 59.7);
  }
  const floors = (a, n, h = 3.05, tall = 1.5) => Array.from({ length: n }, (_, i) => [a + i * h, a + i * h + tall]);
  step([-6, 6.5, -19.1, 9.4], 59.7, 75, floors(61, 4), { groups: [1, 1], mid: 4 }); step([-5.6, 6.1, -15.7, 6.5], 74.9, 84.5, [[76.2, 77.5], [78.2, 80.2], [80.8, 82.2]], { groups: [1, 1], mid: 3.6 }); step([-5.1, 5.7, -12.8, 3.7], 84.4, 87.4, []);
  // A broad pier up the middle of each long side, one on each end, and the top with its flagpole.
  for (const [i, [f, c]] of [[side([7, -26.2], [7, 17.4]), 21.7], [side([-6.4, 17.4], [-6.4, -26.2]), 21.9]].entries()) { const w = [[20, 50.5, 4, 1.5], [50.5, 60.2, 3.8, 1.1], [60.2, 74, 3.7, 0.55], [74, 88.5, 3.6, 0.2]]; for (const [a, b, h, o] of w) k.block(B.stone, f, c - h, c + h, a, b, -4, o); for (const y of [50.1, 59.8, 77.6, 86.2]) d.k.block(B.trim, f, c - 3.9, c + 3.9, y, y + 0.35, -1, y < 55 ? 1.62 : y < 65 ? 1.2 : 0.35); k.block(B.granite, f, c - 4.05, c + 4.05, 20, 31, 0, 1.6); if (i === 0) k.block(B.bronze, f, c - 0.5, c + 0.5, 32, 33.5, 1.5, 2); }
  for (const f of [side([-6, -19.1], [6.5, -19.1]), side([6.5, 9.4], [-6, 9.4])]) d.curb(B.stone, f, 4.4, 8.1, 59.7, 76.3, -1, 0.5); d.box(B.stone, -5.3, 5.9, -8.2, -0.9, 87.3, 88.6); d.box(B.trim, -5.45, 6.05, -8.35, -0.75, 88.4, 88.65); d.pole(0.3, -4.5, 88.6, 96);

  // ---------- Entrances: low halls on both sides, with bronze doors under lit canopies ----------
  for (const [f, L] of [[side([9.3, -17.4], [9.3, 8]), 25.4], [side([-8.9, 8], [-8.9, -17.4]), 25.4]]) {
    const doors = [4.4, 9, 16.4, 21]; d.front(f, 0, L, 20, 30, [{ y: [G - 0.1, 29.2], w: 2.2, at: doors, fill: () => (h, e) => { k.pane(B.glow, f, h.u0, h.u1, h.y0, h.y1, e); for (let i = 0; i <= 4; i++) k.block(B.bronze, f, h.u0 + (i * 2.2) / 4 - 0.07, h.u0 + (i * 2.2) / 4 + 0.07, h.y0, h.y1, e, e + 0.1); }, frame: 0, sill: false }], { m: B.granite });
    for (const [a, b] of [[2, 11.4], [14, 23.4]]) { k.block(B.bronze, f, a, b, 29.3, 29.8, 0, 2.2); k.s.quad(B.glow, f.at(a, 29.28, 0.2), f.at(a, 29.28, 2.1), f.at(b, 29.28, 2.1), f.at(b, 29.28, 0.2)); }
  }
  k.lid(B.lead, box(-8.9, 9.3, -17.4, 8), 30); for (const v of [-17.4, 8]) for (const f of [side([-8.9, v], [9.3, v]), side([9.3, v], [-8.9, v])]) k.pane(B.granite, f, 0, f.long, 20, 30, 0);

  // ---------- The wings ----------
  const sash = (y, h, at, w = 1.5) => ({ y: [y, y + h], w, at, cols: 3, rows: 5, frame: 0.12, deep: 0.25 });
  /** A wing with even rows of windows. `skip` leaves out walls that touch another part, counted south, east, north, west. */
  const wing = (r, top, skip = []) => {
    for (const [i, f] of four(r).entries()) {
      if (skip.includes(i)) continue; const L = f.long, n = Math.max(1, Math.round((L - 1.5) / 3.9)), at = bays(0.75, L - 0.75, n), rows = [sash(28, 1.9, at), sash(32, 2.3, at), sash(35.9, 2.2, at), sash(39.7, 1.9, at)]; if (top > LOW + 1) rows.push(sash(44.4, 1.7, at, 1.3));
      d.front(f, 0, L, 20, top, rows, { m: B.stone }); k.block(B.granite, f, 0, L, 20, 27.2, 0, 0.18); for (const y of [30.7, 42.4]) d.band(f, 0, L, y, y + 0.3, 0.14, B.trim, [1, 1]); d.band(f, 0, L, top - 0.45, top + 0.05, 0.2, B.trim, [1, 1]);
    }
    k.lid(B.lead, box(...r), top);
  };
  wing([-37, 38, 15.6, 25.5], WING); wing([-37, 37.4, -34, -24], WING);
  for (const [a, b] of [[-34, -24.2], [15.8, 25.5]]) { const r = [-9.2, 9.9, a, b]; for (const [i, f] of four(r).entries()) { d.front(f, 0, f.long, WING - 0.1, 56.3, i % 2 ? [] : [sash(52.2, 1.4, bays(1, f.long - 1, 6), 0.95)], { m: B.stone }); for (const y of [54.4, 55.9]) d.band(f, 0, f.long, y, y + 0.35, 0.16, B.trim, [1, 1]); } k.lid(B.lead, box(...r), 56.2); }
  // Balconies on the ends of the high wings and beside the tower, and half-round windows over them.
  for (const f of [side([38, 15.6], [38, 25.5]), side([-37, 25.5], [-37, 15.6]), side([37.4, -34], [37.4, -24]), side([-37, -24], [-37, -34]), side([12.5, 15.6], [7.6, 15.6]).long && side([7.4, 15.6], [12, 15.6]), side([-11.4, 15.6], [-6.8, 15.6]), side([12, -24], [7.4, -24]), side([-6.8, -24], [-11.4, -24])]) {
    const c = f.long / 2; for (const y of [31.6, 35.5, 39.3]) { k.block(B.trim, f, c - 2.1, c + 2.1, y - 0.25, y, 0, 1.1); for (const [a, b, e0, e1] of [[c - 2.1, c + 2.1, 1.02, 1.07], [c - 2.1, c - 2.05, 0, 1.05], [c + 2.05, c + 2.1, 0, 1.05]]) for (const z of [0.4, 0.7, 0.95]) d.curb(B.frame, f, a, b, y + z, y + z + 0.05, e0, e1); }
    k.hoop(B.trim, f, [c, 47.6], [[1.5, 0], [1.5, 0.15], [1.25, 0.15], [1.25, 0.02]], 14, 0, 0.5); k.slab(B.glass, f, Array.from({ length: 13 }, (_, i) => [c + 1.25 * Math.cos((Math.PI * i) / 12), 47.6 + 1.25 * Math.sin((Math.PI * i) / 12)]), 0, 0.03); for (const u of [-0.6, 0, 0.6]) k.block(B.white, f, c + u - 0.03, c + u + 0.03, 47.6, 47.6 + Math.sqrt(1.56 - u * u), 0.03, 0.07);
  }
  for (const [r, top, skip] of [[[-5.3, 6.2, 25.5, 71], 53.7, [0]], [[-5.6, 6.3, -64, -34], 54.2, [2]], [[-37, -27, 25.5, 55.5], LOW, [0, 2]], [[-37, -5.3, 55.5, 66], LOW, [1]], [[-37, -27, -57.8, -34], LOW, [0, 2]], [[-37, 37, -70, -57.8], LOW], [[27.4, 37, -57.8, -34], LOW, [0, 2]]]) wing(r, top, skip);
  d.box(B.stone, -9.5, 10.4, 54.5, 65.5, 20, 51.6); d.box(B.lead, -9, 9.9, 55, 65, 51.6, 51.8); d.box(B.stone, -21.5, -11, -62, -58, LOW, 45.8); d.box(B.lead, -36, -33.4, 34, 54, LOW, 44.6);
  // Low halls in the courts, with roof lights.
  for (const [a, b, c, e, z] of [[-26, -7, -57, -36, 31.4], [7.6, 26.6, -52, -39.6, 31.4], [-26, -10.4, 30.6, 39.6, 28.4], [-26, -10.4, 41, 50, 28.5]]) { d.box(B.stone, a, b, c, e, 20, z); d.box(B.lead, a + 0.3, b - 0.3, c + 0.3, e - 0.3, z, z + 0.1); d.ridged("metal #a9b4b8", a + 3, b - 3, c + 2, e - 2, z + 0.1, z + 1.7, { hip: 2 }); }
}, {
  zero: ZERO, turn: 34.5, building: "r11948662", id: "senate-house", name: "Senate House", at: [51.521082, -0.128785], notes: "Plan and heights are from the Environment Agency's laser scans. The fronts are estimated from photos of the Malet Street and Russell Square sides. Walls in the courts are estimated.",
});
