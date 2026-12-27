// Draws Leeds Civic Hall: a columned front between two tall towers with gold owls, and two long wings that open like a V behind it.
//   node site/scripts/art/leeds-civic-hall.mjs places/gb/leeds
// Plan and heights: the Environment Agency's laser scans of 2005 and 2019. Fronts: photos on Wikimedia Commons, named in SOURCES.md in the place's folder.
import { M, around, bays, box, grow, landmark, mix, side } from "./london-kit.mjs";

const ZERO = 50.65, LOW = 47.6, BASE = 55.2, FLOOR = 51.4, EAVES = 64.3, TOP = 71.2; // The map's ground, below the lowest street, the top of the rough base, the columns' foot, the ledge of the front, and of the wings and the block behind the front.
const S = { ...M, stone: "stone #cbc6b9", trim: "stone #d8d4c8", block: "ashlar #bbb5a7", dark: "stone #a39d90", slate: "slate #6a6e6d", copper: "copper #7fa895" };

await landmark((d) => {
  const { k } = d, half = (h) => ({ cols: 3, rows: 5, ...h });
  /** A stone front with three rows of tall windows over a rough base, and a ledge on top. */
  const front = (a, b, top, { n, base = BASE, ends = [1, 1], rail = true } = {}) => {
    const f = side(a, b), L = f.long, c = n ?? Math.max(1, Math.round(L / 3.6)), at = bays(0.8, L - 0.8, c), rows = [[51.4, 53.9], [56.4, 60], [61.6, 63.8], [66, 68.2]].filter(([, y]) => y < top - 1.2);
    const holes = d.front(f, 0, L, LOW, top - 0.8, rows.map((y, i) => half({ y, w: 1.3, at, rows: i ? 5 : 2, frame: i === 1 ? 0.22 : 0.12, hood: i === 1 ? "flat" : null, m: S.trim })), { m: S.stone });
    d.courses(S.block, f, 0, L, LOW, base, { pitch: 0.75, joint: 0.05, out: 0.09, holes }); d.band(f, 0, L, base, base + 0.35, 0.22, S.trim, ends); d.cornice(f, 0, L, top, { out: 0.65, h: 0.8, m: S.trim, teeth: 0.5, ends }); if (rail) d.parapet(f, 0.02, L - 0.02, top, top + 0.8, { m: S.stone, cap: S.trim });
    return f;
  };
  // ---------- The front block: two tall windows on each side of the porch, between plain ends with a broken gable ----------
  const W = -19, E = 19.8, C = (W + E) / 2, SV = -37.2, IN = 6;
  for (const [a, b] of [[W + IN, C - 7.2], [C + 7.2, E - IN]]) {
    const f = side([a, SV], [b, SV]), L = f.long, at = bays(0, L, 2), holes = d.front(f, 0, L, LOW, EAVES - 0.6, [half({ y: [51.4, 54.2], w: 1.5, at, rows: 6, hood: "tri", frame: 0.25, m: S.trim }), half({ y: [56.4, 60.7], w: 1.9, at, cols: 4, rows: 6, frame: 0.12, m: S.trim })], { m: S.stone });
    d.courses(S.block, f, 0, L, LOW, BASE - 0.4, { pitch: 0.75, joint: 0.05, out: 0.09, holes }); d.band(f, 0, L, BASE, BASE + 0.45, 0.25, S.trim); d.cornice(f, 0, L, EAVES - 1, { out: 0.55, h: 0.8, m: S.trim }); d.balustrade(f, 0, L, EAVES - 1, EAVES + 0.2, { m: S.trim, every: 2.6, gap: 0.4, d0: -0.4, d1: -0.05 });
  }
  k.lid(S.lead, box(W, E, SV, -18), EAVES - 1.02);
  for (const [u0, u1, g] of [[W, W + IN, -1], [E - IN, E, 1]]) {
    const q = box(u0, u1, SV - 0.4, -19.6), c = (u0 + u1) / 2; around(q).forEach((f, i) => {
      const L = f.long, m = L / 2; k.pane(S.stone, f, 0, L, LOW, 68.4, 0); d.band(f, 0, L, BASE, BASE + 0.45, 0.25, S.trim, [1, 1]); d.cornice(f, 0, L, 68.6, { out: 0.4, h: 0.5, m: S.trim, ends: [1, 1] });
      if (i === 0) { k.slab(S.stone, f, [[0, 68.55], [L, 68.55], [m, 71]], -0.6, 0); d.pediment(f, m, L / 2, 68.6, 2.2, -0.3, 0.05, { m: S.stone, trim: S.trim, thick: 0.35, out: 0.35 }); k.pane(S.dark, f, m - 0.75, m + 0.75, 66.2, 68.2, 0.03); for (const e of [-1, 1]) d.pilaster(f, m + e * 1.3, 0.6, 65.6, 68.2, { m: S.stone, trim: S.trim, out: 0.2 }); for (let j = 0; j < 6; j++) { const x = (t) => [m - 1 + 2 * t, 65.2 - 1.6 * t * (1 - t)]; const [p, r] = [x(j / 6), x((j + 1) / 6)]; k.slab(S.trim, f, [p, r, [r[0], r[1] + 0.25], [p[0], p[1] + 0.25]], 0, 0.15); } }
      // The gilded clock on each outer side, on a bracket.
      if ((g < 0 && i === 3) || (g > 0 && i === 1)) { const at = g < 0 ? L - 6 : 6; k.block(S.gold, f, at - 0.35, at + 0.35, 60.4, 61.6, 0, 1.6); k.block(S.gold, f, at - 0.45, at + 0.45, 61.6, 64, 0.3, 2.7); k.block(S.gold, f, at - 0.55, at + 0.55, 64, 64.25, 0.2, 2.8); const [x, y] = f.at(at, 0, 1.5).filter((_, n) => n !== 1); for (const e of [-1, 1]) { const h = side([x - e * 1.2, -y + e * 0], [x + e * 1.2, -y + e * 0]), o = 0.46; k.hoop("lamp #f3ecd8", h, [1.2, 62.8], [[0.95, o], [0.01, o]], 24); for (const [t, l] of [[-0.9, 0.5], [1, 0.8]]) k.slab(S.door, h, [[-0.1, -0.05], [l, -0.05], [l, 0.05], [-0.1, 0.05]].map(([p, r]) => [1.2 + p * Math.sin(t) + r * Math.cos(t), 62.8 + p * Math.cos(t) - r * Math.sin(t)]).reverse(), o, o + 0.05); } }
    });
    d.ridged(S.lead, u0, u1, SV - 0.4, -19.6, 68.55, 71, { along: "v", wall: S.stone });
    // A rough stone base stands out in front, with a carved figure on each corner.
    const f = side([c - 3.4, SV - 2], [c + 3.4, SV - 2]); d.box(S.stone, c - 3.4, c + 3.4, SV - 2, SV, LOW, BASE); d.courses(S.block, f, 0, 6.8, LOW, BASE - 0.4, { pitch: 0.75, joint: 0.05, out: 0.09 }); d.box(S.trim, c - 3.6, c + 3.6, SV - 2.2, SV, BASE - 0.4, BASE + 0.02); k.pane(S.door, f, 2.8, 4, 50, 52.4, 0.12); for (const e of [-2.7, 2.7]) { d.box(S.trim, c + e - 0.5, c + e + 0.5, SV - 1.8, SV - 0.8, BASE, BASE + 0.5); d.figure(c + e, SV - 1.3, BASE + 0.5, 1.7, S.dark); }
  }
  { const f = side([C - 7.2, -45], [C + 7.2, -45]), L = f.long, back = side([C - 7.2, SV], [C + 7.2, SV]), CAP = 61.8, top = 64.2, at = bays(1.4, L - 1.4, 3);
    k.lid(S.trim, box(C - 7.4, C + 7.4, -45.3, SV), FLOOR); for (let i = 0; i < 4; i++) d.column(f, mix(0.95, L - 0.95, i / 3), -0.9, FLOOR, CAP, 0.66, { cap: "leaf", m: S.stone, trim: S.trim, n: 24 });
    d.front(back, 0, L, LOW, CAP + 0.4, [{ y: [FLOOR, FLOOR + 3], w: 1.7, at, fill: d.plain(S.door), m: S.trim, hood: "flat", frame: 0.5, sill: false }, half({ y: [56.6, 60.7], w: 2, at, cols: 4, rows: 6, m: S.trim, frame: 0.12 })], { m: S.stone }); d.band(back, 0, L, BASE, BASE + 0.45, 0.2, S.trim); for (const u of [0.95, L - 0.95]) d.pilaster(back, u, 1.2, FLOOR, CAP, { cap: "leaf", m: S.stone, trim: S.trim, out: 0.25 });
    k.block(S.trim, f, 0, L, CAP, top - 0.9, -1.8, 0); d.band(f, 0, L, CAP + 0.5, CAP + 0.62, 0.08, S.trim, [1, 1]); d.cornice(f, 0, L, top, { out: 0.75, h: 0.85, m: S.trim, teeth: 0.45, ends: [1, 1] }); k.lid(S.trim, box(C - 7.2, C + 7.2, -45, SV), CAP + 0.3, true);
    for (const s of [side([C - 7.2, SV], [C - 7.2, -45]), side([C + 7.2, -45], [C + 7.2, SV])]) { k.block(S.trim, s, 0, s.long, CAP, top - 0.9, -1.2, 0); d.cornice(s, 0, s.long, top, { out: 0.75, h: 0.85, m: S.trim, teeth: 0.45, ends: [1, 1] }); }
    d.pediment(f, L / 2, 7.2, top, 3.1, -0.8, 0.1, { m: S.stone, trim: S.trim, thick: 0.5, out: 0.7, teeth: 0.45 }); d.ridged(S.lead, C - 7.6, C + 7.6, -45, -27, top, 67.1, { along: "v", wall: S.stone });
    // The city's arms fill the gable: a shield with a figure on each side.
    k.slab(S.trim, f, [[L / 2 - 0.55, top + 1.9], [L / 2 - 0.55, top + 0.9], [L / 2, top + 0.45], [L / 2 + 0.55, top + 0.9], [L / 2 + 0.55, top + 1.9]], 0.1, 0.4); for (const g of [-1, 1]) k.hoop(S.trim, f, [L / 2 + g * 1.2, top + 1], [[0.55, 0.1], [0.45, 0.35], [0.01, 0.42]], 12);
    d.steps(side([C - 7.9, -45.4], [C + 7.9, -45.4]), 0, 15.8, 50.3, FLOOR, 0, 0.42, S.trim); }

  // ---------- The higher block between the towers ----------
  for (const [a, b] of [[[-13.6, -27], [14.4, -27]], [[14.4, -18.4], [-13.6, -18.4]]]) { const f = side(a, b); d.front(f, 0, f.long, EAVES, TOP - 0.6, [half({ y: [66.2, 69.2], w: 1.4, at: bays(0.6, f.long - 0.6, 7), m: S.trim, frame: 0.2 })], { m: S.stone }); d.cornice(f, 0, f.long, TOP, { out: 0.6, h: 0.8, m: S.trim, teeth: 0.5 }); } d.ridged(S.slate, -13.6, 14.4, -27, -18.4, TOP, 74.3, { along: "u", wall: S.stone, over: 0.2, cap: S.lead });
  // The council chamber and the low range behind it.
  for (const f of around(box(-10, 10.6, -18.4, 4.6))) { k.pane(S.stone, f, 0, f.long, LOW + 3, 65.4, 0); d.cornice(f, 0, f.long, 65.8, { out: 0.4, h: 0.5, m: S.trim, ends: [1, 1] }); } k.lid(S.lead, box(-10, 10.6, -18.4, 4.6), 65.8); d.box(S.glass, -6, 6.6, -9, 2, 65.8, 66.6);
  { const f = front([15, 12.4], [-14.4, 12.4], 62.6, { n: 7 }), m = f.long / 2; k.lid(S.lead, [[-14.4, 4.6], [15, 4.6], [15, 12.4], [-14.4, 12.4]], 62.58); k.block(S.trim, f, m - 2.4, m + 2.4, LOW, 59.4, 0, 1.6); k.pane(S.door, f, m - 1.3, m + 1.3, 54, 57.6, 1.65); for (const g of [-1, 1]) d.column(f, m + g * 1.9, 2, 54, 58.6, 0.28, { m: S.trim }); k.block(S.trim, f, m - 2.6, m + 2.6, 58.6, 59.5, 1.4, 2.5); }

  // ---------- The two wings ----------
  for (const plan of [[[-13.4, -18.4], [-15.4, 6], [-19.4, 20.5], [-7.4, 45.6], [-19.4, 55.8], [-36.6, 20.8], [-20.4, -18.4]], [[21.2, -18.4], [40.2, 27.8], [22.6, 30.4], [14.6, 5], [14.2, -18.4]]]) {
    const west = plan.length === 7, sides = around(plan); sides.forEach((f, i) => { const last = west ? 6 : 4; if (i === last - (west ? 0 : 0)) return; front(plan[i], plan[(i + 1) % plan.length], TOP - 0.4, { ends: [0.3, 0.3], rail: false }); });
    k.lid(S.lead, plan, TOP - 0.42);
    // A slate roof with a ridge follows the outer side.
    const outer = west ? [[-20.4, -18.4], [-36.6, 20.8], [-19.4, 55.8]] : [[21.2, -18.4], [40.2, 27.8]], inner = west ? [[-13.4, -18.4], [-27.2, 21], [-11.4, 51.2]] : [[14.2, -18.4], [30.4, 28.8]], mid = outer.map((p, i) => [mix(p[0], inner[i][0], 0.5), mix(p[1], inner[i][1], 0.5)]);
    for (let i = 0; i + 1 < outer.length; i++) { d.roof(S.slate, [...outer[i], TOP - 0.35], [...outer[i + 1], TOP - 0.35], [...mid[i + 1], 74.4], [...mid[i], 74.4]); d.roof(S.slate, [...inner[i], TOP - 0.35], [...inner[i + 1], TOP - 0.35], [...mid[i + 1], 74.4], [...mid[i], 74.4]); d.bar(S.lead, [...mid[i], 74.45], [...mid[i + 1], 74.45], 0.3, 0.2); }
    const [o, m, n] = [outer.at(-1), mid.at(-1), inner.at(-1)], f = west ? side(n, o) : side(o, n); k.slab(S.stone, f, [[0, TOP - 0.4], [f.long, TOP - 0.4], [f.long / 2, 74.5]], -0.5, 0); void m;
    const t = west ? 0.62 : 0.5; for (const q of west ? [0, 0.35, 0.7] : [0.25, 0.6, 0.9]) { const p = [mix(mid[0][0], mid[1][0], q), mix(mid[0][1], mid[1][1], q)]; d.box(S.stone, p[0] - 0.7, p[0] + 0.7, p[1] - 0.7, p[1] + 0.7, 73, 76); d.box(S.trim, p[0] - 0.85, p[0] + 0.85, p[1] - 0.85, p[1] + 0.85, 76, 76.25); } void t;
  }

  // ---------- The towers: a plain shaft, a stage with columns, and a slim spire with a gold owl ----------
  for (const u of [-16.2, 17.2]) {
    const v = -22.6, sq = (r) => box(u - r, u + r, v - r, v + r);
    for (const f of around(sq(3.7))) { const m = 3.7; k.wall(S.stone, f, 0, 7.4, EAVES, 80, 0, [d.hole(f, m, 1.3, 72.4, 75.6, half({ frame: 0.2 }))]); d.dress(f, { u0: m - 0.65, u1: m + 0.65, y0: 72.4, y1: 75.6 }, 0, { m: S.trim, hood: "flat" }); for (const e of [0.55, 6.85]) k.block(S.trim, f, e - 0.55, e + 0.55, EAVES, 79.4, 0, 0.14); d.cornice(f, 0, 7.4, 80.4, { out: 0.7, h: 0.9, m: S.trim, teeth: 0.45, ends: [1, 1] }); }
    k.lid(S.lead, sq(3.7), 80.4); d.box(S.stone, u - 3.3, u + 3.3, v - 3.3, v + 3.3, 80.4, 81.4);
    // An open arch on each side, with a column standing out at each corner.
    const open = { deep: 0.8, fill: () => {} }, X = Math.SQRT1_2; k.lid(S.trim, sq(3.3), 81.4);
    for (const f of around(sq(2.45))) { k.wall(S.stone, f, 0, 4.9, 81.4, 88.3, 0, [{ u0: 1.5, u1: 3.4, y0: 82.8, y1: 87, arch: true, side: S.dark, ...open }]); k.hoop(S.trim, f, [2.45, 86.05], [[1.25, 0], [1.25, 0.12], [0.96, 0.12], [0.96, 0]], 16, 0, 0.5); d.cornice(f, 0, 4.9, 89.1, { out: 0.6, h: 0.8, m: S.trim, ends: [1, 1] }); }
    k.lid(S.lead, sq(2.45), 89.08); for (const [e, g] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = u + e * 3, y = v + g * 3; d.box(S.trim, x - 0.5, x + 0.5, y - 0.5, y + 0.5, 81.4, 83.2); k.turned(S.trim, x, y, [[0.42, 83.2], [0.42, 83.4], [0.33, 83.5], [0.28, 87.5], [0.45, 87.9], [0.45, 88.1]], 12); d.box(S.trim, x - 0.5, x + 0.5, y - 0.5, y + 0.5, 88.1, 89.4); d.bar(S.trim, [x, y, 88.7], [u + e * 2.2, v + g * 2.2, 88.7], 0.7, 1.1); d.urn(x + e * X * 0.2, y + g * X * 0.2, 89.4, 1, S.trim); d.bar(S.stone, [u + e * 4, v + g * 4, 80.6], [x, y, 82.6], 0.6, 0.8); }
    for (const f of around(sq(1.75))) { k.wall(S.stone, f, 0, 3.5, 89.1, 94, 0, [{ u0: 1.15, u1: 2.35, y0: 90.7, y1: 93.2, side: S.dark, ...open, deep: 0.55 }]); d.cornice(f, 0, 3.5, 94.2, { out: 0.3, h: 0.45, m: S.trim, ends: [1, 1] }); d.pediment(f, 1.75, 1.75, 94.2, 0.7, -0.3, 0.05, { m: S.stone, trim: S.trim, thick: 0.16, out: 0.25 }); }
    k.lid(S.stone, sq(1.75), 94.18); k.square(S.trim, u, v, [[1.55, 94.18], [1.55, 95.2], [1.25, 95.2], [1.25, 96], [1, 96], [1, 96.8], [0.8, 96.8], [0.42, 99.9], [0.5, 99.95], [0.5, 100.2]]);
    // The owl sits on the point.
    k.turned(S.gold, u, v, [[0.35, 100.2], [0.6, 100.6], [0.66, 101.2], [0.5, 101.7], [0.5, 102], [0.48, 102.2], [0.1, 102.4]], 12); for (const g of [-1, 1]) { d.bar(S.gold, [u + g * 0.3, v, 102.2], [u + g * 0.42, v, 102.65], 0.16, 0.16); d.limb(S.gold, [u + g * 0.62, v, 101.4], [u + g * 0.55, v + 0.2, 100.1], 0.2, 0.08); }
  }
  void grow;
}, {
  zero: ZERO, turn: -9, building: "w61979197", id: "leeds-civic-hall", name: "Leeds Civic Hall", at: [53.802271, -1.548497],
  notes: "Plan and heights are from the Environment Agency's laser scans of 2005 and 2019. The outline on the map is up to 5 m too wide at the front. The windows, the tops of the towers and the owls are estimated.",
});
