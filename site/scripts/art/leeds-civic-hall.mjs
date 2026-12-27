// Draws Leeds Civic Hall: a columned front between two tall towers with gold owls, and two long wings that open like a V behind it.
//   node site/scripts/art/leeds-civic-hall.mjs places/gb/leeds
// Plan and heights: the Environment Agency's laser scans of 2005 and 2019. Fronts: photos on Wikimedia Commons, named in SOURCES.md in the place's folder.
import { M, around, bays, box, grow, landmark, mix, side } from "./london-kit.mjs";

const ZERO = 50.65, LOW = 47.6, BASE = 53.6, FLOOR = 54.6, EAVES = 64.3, TOP = 71.2; // The map's ground, below the lowest street, the top of the rough base, the columns' foot, the ledge of the front, and of the wings and the block behind the front.
const S = { ...M, stone: "stone #cbc6b9", trim: "stone #d8d4c8", block: "ashlar #bbb5a7", dark: "stone #a39d90", slate: "slate #6a6e6d", copper: "copper #7fa895" };

await landmark((d) => {
  const { k } = d, half = (h) => ({ cols: 3, rows: 5, ...h });
  /** A stone front with three rows of tall windows over a rough base, and a ledge on top. */
  const front = (a, b, top, { n, base = BASE, ends = [1, 1], rail = true } = {}) => {
    const f = side(a, b), L = f.long, c = n ?? Math.max(1, Math.round(L / 3.6)), at = bays(0.8, L - 0.8, c), rows = [[LOW + 3.6, LOW + 5.4], [FLOOR + 0.6, FLOOR + 3.6], [FLOOR + 5, FLOOR + 7.6], [FLOOR + 9.6, FLOOR + 11.8], [FLOOR + 13, FLOOR + 15]].filter(([, y]) => y < top - 1.2);
    const holes = d.front(f, 0, L, LOW, top - 0.8, rows.map((y, i) => half({ y, w: 1.3, at, rows: i ? 5 : 2, frame: i === 1 ? 0.22 : 0.12, hood: i === 1 ? "flat" : null, m: S.trim })), { m: S.stone });
    d.courses(S.block, f, 0, L, LOW, base, { pitch: 0.75, joint: 0.05, out: 0.09, holes }); d.band(f, 0, L, base, base + 0.35, 0.22, S.trim, ends); d.cornice(f, 0, L, top, { out: 0.65, h: 0.8, m: S.trim, teeth: 0.5, ends }); if (rail) d.parapet(f, 0.02, L - 0.02, top, top + 0.8, { m: S.stone, cap: S.trim });
    return f;
  };
  // ---------- The front block and its porch ----------
  const W = -19, E = 19.8, C = (W + E) / 2, SV = -37.2;
  front([W, SV], [C - 7.2, SV], EAVES + 0.4, { n: 3 }); front([C + 7.2, SV], [E, SV], EAVES + 0.4, { n: 3 }); front([W, -18], [W, SV], EAVES + 0.4); front([E, SV], [E, -18], EAVES + 0.4); k.lid(S.lead, box(W, E, SV, -18), EAVES + 0.38);
  for (const [a, b] of [[W, W + 5.4], [E - 5.4, E]]) { const q = box(a, b, SV + 0.6, -20); for (const f of around(q)) { d.front(f, 0, f.long, EAVES, 69.6, [half({ y: [66, 68.2], w: 1.2, at: bays(0, f.long, Math.max(1, Math.round(f.long / 3.4))), rows: 3, m: S.trim })], { m: S.stone }); d.cornice(f, 0, f.long, 70, { out: 0.45, h: 0.6, m: S.trim, ends: [1, 1] }); } k.lid(S.lead, q, 70); }
  { const f = side([C - 7.2, -45], [C + 7.2, -45]), L = f.long, back = side([C - 7.2, SV - 1.2], [C + 7.2, SV - 1.2]);
    d.box(S.block, C - 7.4, C + 7.4, -45.4, SV, LOW, FLOOR); for (let i = 0; i < 6; i++) d.column(f, mix(0.9, L - 0.9, i / 5), -0.9, FLOOR, 62.4, 0.55, { cap: "leaf", m: S.stone, trim: S.trim, n: 18 });
    d.front(back, 0, L, FLOOR, 62.4, [{ y: [FLOOR, FLOOR + 3.8], w: 1.7, at: bays(3, L - 3, 3), fill: d.plain(S.door), m: S.trim, hood: "tri", sill: false }, half({ y: [FLOOR + 5.4, FLOOR + 7.4], w: 1.3, at: bays(1, L - 1, 5), m: S.trim })], { m: S.stone });
    for (const u of [-7.2, 7.2]) { const s = u < 0 ? side([C + u, SV], [C + u, -45]) : side([C + u, -45], [C + u, SV]); for (const e of [1.2, s.long - 1.2]) d.pilaster(s, e, 0.95, FLOOR, 62.4, { cap: "leaf", m: S.stone, trim: S.trim, out: 0.2 }); k.pane(S.stone, s, u < 0 ? 0 : 6.4, u < 0 ? 1.4 : s.long, FLOOR, 62.4, 0); d.band(s, 0, s.long, 62.4, 63.1, 0.15, S.trim, [0, 0]); k.pane(S.stone, s, 0, s.long, 63.1, 63.9, 0.05); d.cornice(s, 0, s.long, EAVES + 0.2, { out: 0.7, h: 0.8, m: S.trim, teeth: 0.45, ends: [u < 0 ? 0 : 1, u < 0 ? 1 : 0] }); }
    k.block(S.trim, f, 0, L, 62.4, 63.9, -1.5, 0.1); d.cornice(f, 0, L, EAVES + 0.2, { out: 0.7, h: 0.8, m: S.trim, teeth: 0.45, ends: [1, 1] }); k.lid(S.trim, box(C - 7.2, C + 7.2, -45, SV), 62.5, true); d.pediment(f, L / 2, 7.2, EAVES + 0.2, 2.7, -0.8, 0.1, { m: S.stone, trim: S.trim, thick: 0.45, out: 0.65, teeth: 0.45 }); d.ridged(S.lead, C - 7.6, C + 7.6, -45, -27, EAVES + 0.2, 67, { along: "v", wall: S.stone });
    // A small shield and two figures fill the gable.
    k.hoop(S.trim, f, [L / 2, EAVES + 1.3], [[0.8, 0.1], [0.8, 0.35], [0.01, 0.45]], 16); for (const g of [-1, 1]) d.steps(side([C - 7.4, -45.4], [C + 7.4, -45.4]), g > 0 ? 7.4 : 0, g > 0 ? 14.8 : 7.4, 49.6, FLOOR, 0, 0.36, S.trim); }

  // ---------- The higher block between the towers ----------
  for (const [a, b] of [[[-13.6, -27], [14.4, -27]], [[14.4, -18.4], [-13.6, -18.4]]]) { const f = side(a, b); d.front(f, 0, f.long, EAVES, TOP - 0.6, [half({ y: [66.2, 69.2], w: 1.4, at: bays(0.6, f.long - 0.6, 7), m: S.trim, frame: 0.2 })], { m: S.stone }); d.cornice(f, 0, f.long, TOP, { out: 0.6, h: 0.8, m: S.trim, teeth: 0.5 }); } d.ridged(S.slate, -13.6, 14.4, -27, -18.4, TOP, 74.3, { along: "u", wall: S.stone, over: 0.2, cap: S.lead });
  // The council chamber and the low range behind it.
  for (const f of around(box(-10, 10.6, -18.4, 4.6))) { k.pane(S.stone, f, 0, f.long, LOW + 3, 65.4, 0); d.cornice(f, 0, f.long, 65.8, { out: 0.4, h: 0.5, m: S.trim, ends: [1, 1] }); } k.lid(S.lead, box(-10, 10.6, -18.4, 4.6), 65.8); d.box(S.glass, -6, 6.6, -9, 2, 65.8, 66.6);
  { const f = front([15, 12.4], [-14.4, 12.4], 62.6, { n: 7, base: 55.4 }), m = f.long / 2; k.lid(S.lead, [[-14.4, 4.6], [15, 4.6], [15, 12.4], [-14.4, 12.4]], 62.58); k.block(S.trim, f, m - 2.4, m + 2.4, LOW, 59.4, 0, 1.6); k.pane(S.door, f, m - 1.3, m + 1.3, 54, 57.6, 1.65); for (const g of [-1, 1]) d.column(f, m + g * 1.9, 2, 54, 58.6, 0.28, { m: S.trim }); k.block(S.trim, f, m - 2.6, m + 2.6, 58.6, 59.5, 1.4, 2.5); }

  // ---------- The two wings ----------
  for (const plan of [[[-13.4, -18.4], [-15.4, 6], [-19.4, 20.5], [-7.4, 45.6], [-19.4, 55.8], [-36.6, 20.8], [-20.4, -18.4]], [[21.2, -18.4], [40.2, 27.8], [22.6, 30.4], [14.6, 5], [14.2, -18.4]]]) {
    const west = plan.length === 7, sides = around(plan); sides.forEach((f, i) => { const last = west ? 6 : 4; if (i === last - (west ? 0 : 0)) return; front(plan[i], plan[(i + 1) % plan.length], TOP - 0.4, { base: 55.4, ends: [0.3, 0.3], rail: false }); });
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
    // Open arches between pairs of columns, and an urn on each corner.
    for (const f of around(sq(2.7))) { k.wall(S.stone, f, 0, 5.4, 81.4, 88.4, 0, [{ u0: 1.75, u1: 3.65, y0: 82, y1: 87.4, deep: 0.5, arch: true, fill: (h, e) => { k.pane(S.dark, f, h.u0, h.u1, h.y0, h.y1, e); for (let j = 0; j < 8; j++) k.block(S.trim, f, h.u0, h.u1, 82.3 + j * 0.6, 82.5 + j * 0.6, e, e + 0.12); } }]); for (const e of [0.35, 1.3, 4.1, 5.05]) d.column(f, e, 0.32, 81.4, 88.2, 0.27, { cap: "leaf", m: S.trim, trim: S.trim, n: 10 }); d.band(f, 0, 5.4, 88.2, 88.8, 0.6, S.trim, [1, 1]); d.cornice(f, 0, 5.4, 89.6, { out: 1, h: 0.8, m: S.trim, teeth: 0.4, ends: [1, 1] }); }
    k.lid(S.lead, sq(2.9), 89.62); for (const [a, b] of sq(2.9)) d.urn(a, b, 89.6, 1.5, S.trim); for (const [a, b] of sq(3.2)) d.urn(a, b, 80.4, 1.7, S.trim);
    for (const f of around(sq(2.1))) { k.wall(S.stone, f, 0, 4.2, 89.6, 92.6, 0, [{ u0: 1.4, u1: 2.8, y0: 90.2, y1: 91.9, deep: 0.25, fill: (h, e) => k.pane(S.dark, f, h.u0, h.u1, h.y0, h.y1, e) }]); d.cornice(f, 0, 4.2, 93, { out: 0.35, h: 0.5, m: S.trim, ends: [1, 1] }); }
    k.square(S.trim, u, v, [[2.1, 93], [1.55, 93.6], [1.25, 95], [0.7, 98.4], [0.45, 99.4], [0.62, 99.5], [0.62, 99.8]]);
    // The owl sits on the point.
    k.turned(S.gold, u, v, [[0.35, 99.8], [0.62, 100.3], [0.68, 101], [0.5, 101.6], [0.5, 101.9], [0.48, 102.2], [0.1, 102.4]], 12); for (const g of [-1, 1]) { d.bar(S.gold, [u + g * 0.3, v, 102.2], [u + g * 0.42, v, 102.65], 0.16, 0.16); d.limb(S.gold, [u + g * 0.62, v, 101.4], [u + g * 0.55, v + 0.2, 100.1], 0.2, 0.08); }
  }
  void grow;
}, {
  zero: ZERO, turn: -9, building: "w61979197", id: "leeds-civic-hall", name: "Leeds Civic Hall", at: [53.802271, -1.548497],
  notes: "Plan and heights are from the Environment Agency's laser scans of 2005 and 2019. The outline on the map is up to 5 m too wide at the front. The windows, the tops of the towers and the owls are estimated.",
});
