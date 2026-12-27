// Draws the Parkinson Building of the University of Leeds: a long stone front with four giant columns at the top of its steps, and a stepped clock tower.
//   node site/scripts/art/leeds-parkinson-building.mjs places/gb/leeds
// Plan and heights: the Environment Agency's laser scan of 2019. Front: photos on Wikimedia Commons and the official listing, named in SOURCES.md in the place's folder.
import { M, around, bays, box, landmark, mix, side } from "./london-kit.mjs";

const ZERO = 78.93, LOW = 76.5, BASE = 83.2, MAIN = 93.3, FRONT = 96.8, STEP = 101.2, ATTIC = 105.8; // The map's ground, below the lowest street, the top of the rough base, and the ledges over the columns, of the floor above them, of the floor behind it and of the floor above that.
const S = { ...M, stone: "stone #cfcabc", trim: "stone #dad6ca", block: "ashlar #bdb7a8", dark: "stone #a29c8e" };
const S0 = -14, S1 = 12.6, N1 = 39, N0 = 66, E = 20.4, P = 22.6; // The front's south end, the porch, the north end, the wall and the porch's face.
const ROWS = [[84.4, 87.1], [89.2, 91.4]], UPPER = [94, 95.9];

await landmark((d) => {
  const { k } = d;
  const ledges = (f, ends) => { d.band(f, 0, f.long, BASE, BASE + 0.35, 0.22, S.trim, ends); d.band(f, 0, f.long, MAIN - 1.6, MAIN - 1.4, 0.1, S.trim, ends); d.cornice(f, 0, f.long, MAIN, { out: 0.7, h: 0.85, m: S.trim, teeth: 0.45, ends }); d.cornice(f, 0, f.long, FRONT, { out: 0.35, h: 0.5, m: S.trim, ends }); };
  const front = (a, b, n, ends = [1, 1], from = 0.8) => {
    const f = side(a, b), L = f.long, at = bays(from, L - from, n);
    const holes = d.front(f, 0, L, LOW, FRONT - 0.5, [{ y: [BASE - 2.4, BASE - 0.8], w: 1.4, at, cols: 3, rows: 2, sill: false, frame: 0.1, m: S.trim }, ...[0, 1].map((odd) => ({ y: ROWS[0], w: 1.45, at: at.filter((_, i) => i % 2 === odd), cols: 3, rows: 4, frame: odd ? 0.3 : 0.15, hood: odd ? "tri" : null, m: S.trim })), { y: ROWS[1], w: 1.45, at, cols: 3, rows: 3, frame: 0.15, m: S.trim }, { y: UPPER, w: 1.45, at, cols: 3, rows: 3, frame: 0.12, m: S.trim }], { m: S.stone });
    d.courses(S.block, f, 0, L, LOW, BASE, { pitch: 0.7, joint: 0.06, out: 0.1, holes }); ledges(f, ends);
    return f;
  };
  // ---------- The long front on Woodhouse Lane, nine windows on each side of the porch ----------
  front([E, S0], [E, S1], 9, [1, 0]); front([E, N1], [E, N0], 9, [0, 1]);
  // At each end, two columns stand in a deep opening.
  for (const [a, b] of [[[3, S0], [E, S0]], [[E, N0], [3, N0]]]) {
    const f = side(a, b), L = f.long, m = L / 2, w = 4.6, back = side(f.at(m - w, 0, -1.8).filter((_, i) => i !== 1).map((x, i) => (i ? -x : x)), f.at(m + w, 0, -1.8).filter((_, i) => i !== 1).map((x, i) => (i ? -x : x)));
    d.courses(S.block, f, 0, L, LOW, BASE, { pitch: 0.7, joint: 0.06, out: 0.1 }); k.pane(S.dark, f, 0, L, LOW, BASE, 0); ledges(f, [1, 1]);
    k.wall(S.stone, f, 0, L, BASE, MAIN, 0, [{ u0: m - w, u1: m + w, y0: BASE + 0.35, y1: MAIN - 1.7, deep: 1.8, fill: () => {} }]); d.front(f, 0, L, MAIN, FRONT - 0.5, [{ y: UPPER, w: 1.45, at: bays(m - w, m + w, 4), cols: 3, rows: 3, frame: 0.12, m: S.trim }], { m: S.stone });
    d.front(back, 0, 2 * w, BASE, MAIN - 1.7, ROWS.map((y) => ({ y: [y[0], Math.min(y[1], MAIN - 2.1)], w: 1.6, at: bays(0, 2 * w, 3), cols: 3, rows: 4, m: S.trim })), { m: S.stone });
    for (const g of [-1, 1]) d.column(f, m + g * 1.6, -0.75, BASE + 0.35, MAIN - 1.7, 0.55, { cap: "ionic", m: S.stone, trim: S.trim, n: 20 }); for (const e of [0.7, 2, L - 2, L - 0.7]) if (Math.abs(e - m) > w + 0.4) d.pilaster(f, e, 0.9, BASE + 0.35, MAIN - 1.7, { m: S.stone, trim: S.trim, out: 0.2 });
  }
  k.lid(S.lead, box(3, E, S0, N0), FRONT - 0.02);

  // ---------- The porch: four giant columns between two solid ends, over a full flight of steps ----------
  { const f = side([P, S1], [P, N1]), L = f.long, end = 3.9, back = side([P - 3.4, S1 + end], [P - 3.4, N1 - end]), B = back.long, at = bays(0, B, 5), top = MAIN - 1.7;
    for (const [a, b] of [[0, end], [L - end, L]]) { k.wall(S.stone, f, a, b, LOW, top, 0, []); k.block(S.stone, f, a, b, MAIN, 97.9, -2.4, -0.15); d.band(f, a, b, 97.5, 97.9, 0.12, S.trim, [1, 1], -0.15); d.courses(S.block, f, a, b, LOW, BASE, { pitch: 0.7, joint: 0.06, out: 0.1 }); d.band(f, a, b, BASE, BASE + 0.35, 0.22, S.trim, [1, 1]); }
    for (const [a, b] of [[[E, S1], [P, S1]], [[P, N1], [E, N1]], [[P, S1 + end], [P - 3.4, S1 + end]], [[P - 3.4, N1 - end], [P, N1 - end]]]) k.pane(S.stone, side(a, b), 0, side(a, b).long, LOW, FRONT, 0);
    d.front(back, 0, B, BASE, top, [{ y: [BASE, BASE + 4], w: 1.9, at, skip: [0, 4], fill: d.plain(S.door), sill: false, hood: "flat", m: S.trim }, { y: [ROWS[1][0] - 0.4, ROWS[1][1] - 0.3], w: 1.8, at, cols: 3, rows: 4, m: S.trim }], { m: S.stone });
    k.lid(S.trim, box(P - 3.4, P, S1 + end, N1 - end), BASE); k.lid(S.trim, box(P - 3.4, P, S1 + end, N1 - end), top, true);
    for (let i = 0; i < 4; i++) d.column(f, mix(end + 1.9, L - end - 1.9, i / 3), -0.95, BASE, top, 0.78, { cap: "ionic", m: S.stone, trim: S.trim, n: 24 });
    k.block(S.stone, f, 0, L, top, MAIN - 0.8, -1.9, 0); d.band(f, 0, L, top + 0.1, top + 0.3, 0.1, S.trim, [1, 1]); d.cornice(f, 0, L, MAIN, { out: 0.8, h: 0.9, m: S.trim, teeth: 0.45, ends: [1, 1] }); [[94.6, -0.5], [95.9, -1.1], [97.2, -1.7]].forEach(([y, e]) => k.block(S.stone, f, end, L - end, MAIN, y, -2.6, e)); k.lid(S.lead, box(E - 0.5, P, S1, N1), MAIN - 0.02); k.lid(S.lead, box(E - 6, P - 2, S1, N1), 96.9); for (const v of [S1, N1]) k.pane(S.stone, v === S1 ? side([E - 6, v], [P - 0.15, v]) : side([P - 0.15, v], [E - 6, v]), 0, P - E + 5.85, MAIN, 96.9, 0);
    d.pole(P - 1.6, (S1 + N1) / 2, 97, 105);
    d.steps(f, end - 0.6, L - end + 0.6, 79.9, BASE, 0, 0.36, S.trim); for (const u of [end - 1.4, L - end + 1.4]) k.block(S.stone, f, u - 0.8, u + 0.8, LOW, BASE - 1.6, 0, 7.4); }

  // ---------- Two more floors, each set back behind the one below ----------
  const floor = (u0, u1, v0, v1, z0, top, n) => { const q = box(u0, u1, v0, v1); around(q).forEach((f, i) => { const L = f.long; d.front(f, 0, L, z0, top - 0.4, n && i % 2 ? [{ y: [z0 + 1.7, z0 + 3.3], w: 1.35, at: bays(0.8, L - 0.8, n), cols: 3, rows: 2, m: S.trim, frame: 0.12 }] : !n && i % 2 === 0 ? [{ y: [z0 + 0.6, z0 + 3.4], w: 1.6, at: [L / 2], arch: true, cols: 3, rows: 4, m: S.trim, frame: 0.2 }] : [], { m: S.stone }); d.cornice(f, 0, L, top, { out: 0.25, h: 0.45, m: S.trim, ends: [1, 1] }); }); k.lid(S.lead, q, top - 0.02); };
  floor(-6.5, 11, -6.8, 59.5, FRONT - 0.2, STEP, 21); floor(-3.8, 7.6, -11.5, 64, STEP - 0.1, ATTIC, 0); for (const v of [-13.9, 59.5]) d.box(S.stone, -3.8, 7.6, v, v + (v < 0 ? 7.1 : 4.5), FRONT - 0.3, STEP);
  // The back, lower than the front.
  for (const [u0, u1, v0, v1, top] of [[-8, 4, -14, 1, 101], [-8, 4, 18.5, 35, 96.8], [-7.6, 4, -4, 47, 91], [-8, 4, 47, 58, 101], [-12, 4, 20, 34, 87.6], [-8, 4, 56, 66, 97]]) for (const f of around(box(u0, u1, v0, v1))) { const n = Math.max(1, Math.round(f.long / 3.4)); d.front(f, 0, f.long, LOW, top - 0.3, [79.8, 84.2, 88.6, 93].filter((y) => y + 2.4 < top - 0.7).map((y) => ({ y: [y, y + 2.3], w: 1.7, at: bays(0.8, f.long - 0.8, n), cols: 3, rows: 3, m: S.trim, frame: 0.12 })), { m: S.dark }); d.band(f, 0, f.long, top - 0.3, top, 0.12, S.trim, [1, 1]); if (f.long > 0) k.lid(S.lead, box(u0, u1, v0, v1), top - 0.02); }

  // ---------- The clock tower: a tall shaft whose corners step in beside the clocks, and three more steps ----------
  const U = 2.2, V = 26.4, sq = (r) => box(U - r, U + r, V - r, V + r);
  const stage = (r, y0, y1, windows, { w = 0.8, out = 0.25 } = {}) => { for (const f of around(sq(r))) { d.front(f, 0, 2 * r, y0, y1 - 0.4, windows ? [{ y: windows, w, at: [r - 1.7, r, r + 1.7], m: S.trim, frame: 0, sill: false, deep: 0.5, fill: d.plain(S.dark) }] : [], { m: S.stone }); d.cornice(f, 0, 2 * r, y1, { out, h: 0.45, m: S.trim, ends: [1, 1] }); } k.lid(S.lead, sq(r), y1 - 0.02); };
  stage(5.5, ATTIC - 0.4, 114.3, null, { out: 0.12 }); stage(5.2, 114.2, 117.4, null, { out: 0.12 }); stage(4.95, 117.3, 120.4, null, { out: 0.2 });
  for (const f of around(sq(5.5))) {
    const a = 2, L = 11, y = 116.6; k.block(S.stone, f, a, L - a, ATTIC - 0.4, 119.6, -0.7, 0.12); k.block(S.trim, f, a - 0.1, L - a + 0.1, 119.6, 120.1, -0.7, 0.22);
    // The hours and hands are fixed to the stone itself.
    const c = [L / 2, y], r = 1.85, q = (t, p, w) => [c[0] + Math.sin(t) * p + Math.cos(t) * w, y + Math.cos(t) * p - Math.sin(t) * w], mark = (t, p0, p1, w, e) => k.slab(S.door, f, [q(t, p0, w), q(t, p1, w), q(t, p1, -w), q(t, p0, -w)], 0.12, e);
    for (let h = 0; h < 12; h++) mark((h * Math.PI) / 6, 1.35, r, 0.13, 0.2); mark(-0.96, -0.3, 0.95, 0.1, 0.22); mark(1.05, -0.35, 1.45, 0.07, 0.25);
  }
  stage(4.6, 120.3, 127.6, [122, 126.2]); stage(3.9, 127.5, 131.4, [128.8, 129.9], { w: 0.7 }); stage(3.4, 131.3, 133.2); k.square(S.trim, U, V, [[3.2, 133.18], [2.7, 134.6], [2.7, 134.9], [0.1, 136.1]]);
}, {
  zero: ZERO, turn: -2, building: "w84749524", id: "parkinson-building", name: "Parkinson Building", at: [53.80766, -1.552809],
  notes: "Plan and heights are from the Environment Agency's laser scan of 2019. The number of windows and columns and the four steps of the tower follow the official listing. The windows' sizes and the back are estimated.",
});
