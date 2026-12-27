// Draws the roof over the platforms of Leeds station: long bays that each end in an upright strip of glass, on thin columns over the tracks.
//   node site/scripts/art/leeds-station.mjs places/gb/leeds
// Its plan, folds and heights are read from the Environment Agency's laser scan of 2019. It is a simple shape, because the roof is recent.
import { M, landmark, mix, side } from "./london-kit.mjs";

const ZERO = 30.02, DECK = 34.4, PLATFORM = 35.4, LOW = 47.1, HIGH = 51.7; // The map's ground, the tracks, the platforms, and the lower and upper edge of each bay.
const S = { ...M, roof: "metal #b4babd", under: "paint #d9dcdb", frame: "paint #e6e8e6", brick: "brick #7d5040", ballast: "stone #6f6a62", platform: "stone #b3aea3", rail: "metal #6b5a4e", panel: "paint #c3c9cb" };

/** Where each fold runs, as [u, v] spots from west to east. The roof ends in a slanted line at both corners. */
const WEST = -64.5, FOLDS = {
  north: [[WEST, 53], [-55, 55.9], [-40, 57.3], [-8, 61.2], [-1, 62]], first: [[WEST, 33.5], [-55, 36.7], [-40, 38.6], [-8, 42.3], [1, 43.2]], second: [[WEST, 14], [-55, 16.3], [-40, 18.2], [-8, 22.2], [2.4, 23.5]],
  wedge: [[-44, 12.6], [-40, 12.2], [-8, 8.3], [8, 4.8], [24, 1.7], [48, -4.8], [64, -9.3], [103, -20]], third: [[WEST, -3.2], [-40, -3.3], [-8, -8], [8, -10.9], [24, -14.3], [56, -22.8], [100, -35.5]], fourth: [[WEST, -22.2], [-40, -23.2], [8, -30.4], [40, -39.3], [64, -45], [90, -51]],
  fifth: [[WEST, -34.3], [-40, -35.8], [8, -43.7], [40, -50.8], [64, -54.8], [90, -60]], south: [[WEST, -52.8], [-8, -62.5], [32, -69.8], [66, -75], [80, -77]],
};
const vAt = (line, u) => { let i = 0; while (i + 2 < line.length && line[i + 1][0] < u) i++; const [a, b] = [line[i], line[i + 1]]; return mix(a[1], b[1], (u - a[0]) / (b[0] - a[0])); };
/** The slanted eastern edge. */
const EAST = [[102, -17.5], [77, -60], [66, -75]], eastAt = (v) => { const [a, b] = v > -60 ? [EAST[0], EAST[1]] : [EAST[1], EAST[2]]; return mix(a[0], b[0], (v - a[1]) / (b[1] - a[1])); };
const endOf = (line) => { let u = line.at(-1)[0]; if (u < 20) return u; for (let i = 0; i < 20; i++) u = eastAt(vAt(line, u)); return u; };
/** `n` even steps along a fold between two spots. */
const along = (line, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const u = mix(from, to, i / n); return [u, vAt(line, u)]; });

await landmark((d) => {
  const { k } = d, F = FOLDS, STEPS = 5;
  const bay = (a, b, { from = WEST, until, high = HIGH, low = LOW, glass = true } = {}) => {
    const n = 10, A = along(a, Math.max(from, a[0][0]), until ?? endOf(a), n), B = along(b, Math.max(from, b[0][0]), until ?? endOf(b), n), at = (i, j) => { const t = j / STEPS; return [mix(A[i][0], B[i][0], t), mix(A[i][1], B[i][1], t), high - (high - low) * t ** 1.9]; }, down = (p) => [p[0], p[1], p[2] - 0.4];
    for (let j = 0; j < STEPS; j++) for (let i = 0; i < n; i += 2) { const q = [at(i, j), at(i + 2, j), at(i + 2, j + 1), at(i, j + 1)]; d.roof(S.roof, ...q); d.face(S.under, [0, -1, 0], ...q.map(down).map(([u, v, z]) => [u, z, -v])); }
    for (const i of [0, n]) for (let j = 0; j < STEPS; j++) d.bar(S.frame, down(at(i, j)), at(i, j + 1).map((x, c) => (c === 2 ? x - 0.4 : x)), 0.35, 0.9);
    // The upright glass at the fold, with a white frame.
    if (glass) for (let i = 0; i < n; i++) { const f = side(A[i + 1], A[i]); k.pane(S.glass, f, 0, f.long, low - 0.3, high - 0.3, 0); k.block(S.frame, f, 0, f.long, high - 0.35, high + 0.05, -0.1, 0.18); k.block(S.frame, f, 0, f.long, low - 0.4, low, -0.1, 0.15); for (let j = 0; j < 2; j++) k.block(S.frame, f, (j * f.long) / 2 - 0.07, (j * f.long) / 2 + 0.07, low, high - 0.3, 0, 0.12); }
  };
  bay(F.north, F.first); bay(F.first, F.second); bay(F.second, F.third, { until: -44 }); bay(F.second, F.wedge, { from: -44, until: 2.4, high: 50.3 }); bay(F.wedge, F.third, { from: -44 }); bay(F.third, F.fourth); bay(F.fourth, F.fifth, { high: 52.3 }); bay(F.fifth, F.south, { low: 45.4 });

  // ---------- The tracks and platforms on their brick base ----------
  const edge = (line) => along(line, line[0][0], endOf(line), 6), plan = [...edge(F.south), ...EAST.slice(0, 2).reverse(), [4.3, 6.8], [1.2, 24.3], [-1, 62], ...edge(F.north).slice(0, -1).reverse()];
  k.lid(S.ballast, plan, DECK); plan.forEach((p, i) => { const f = side(p, plan[(i + 1) % plan.length]); if (f.long > 0.1) k.pane(S.brick, f, 0, f.long, 24.5, DECK + 0.02, 0); });
  for (const [line, w] of [[F.first, 4], [F.second, 4], [F.third, 4.4], [F.fourth, 4], [F.fifth, 4]]) {
    const p = along(line, WEST + 0.2, endOf(line) - 3, 8); for (let i = 0; i < 8; i++) { const f = side(p[i], p[i + 1]); k.block(S.platform, f, 0, f.long, DECK, PLATFORM, -w, w); for (const e of [-w + 0.35, w - 0.45]) k.block(S.frame, f, 0, f.long, PLATFORM, PLATFORM + 0.01, e, e + 0.1); d.k.turned(S.frame, ...f.plan(f.long / 2, 0), [[0.34, PLATFORM], [0.3, LOW - 0.2]], 8); }
  }
  // Two tracks run between each pair of platforms.
  for (const [a, b] of [[F.first, F.second], [F.second, F.third], [F.third, F.fourth], [F.fifth, F.south]]) for (const t of [0.36, 0.64]) { const E = Math.min(endOf(a), endOf(b)) - 1; for (let i = 0; i < 4; i++) { const [p, q] = [i, i + 1].map((x) => { const u = mix(WEST + 0.2, E, x / 4); return [u, mix(vAt(a, u), vAt(b, u), t)]; }), f = side(p, q); for (const e of [-0.72, 0.72]) k.block(S.rail, f, 0, f.long, DECK, DECK + 0.16, e - 0.05, e + 0.05); } }
  // The south side is closed above the street.
  { const p = edge(F.south); for (let i = 0; i < 6; i++) { const f = side(p[i], p[i + 1]); k.block(S.panel, f, 0, f.long, DECK, 38.5, -0.3, 0.05); k.pane(S.glass, f, 0, f.long, 38.5, 45, 0); for (let j = 0; j < 5; j++) k.block(S.frame, f, (j * f.long) / 5 - 0.12, (j * f.long) / 5 + 0.12, 38.5, 45, 0, 0.15); k.block(S.frame, f, 0, f.long, 44.8, 45.5, -0.2, 0.2); } }
}, {
  zero: ZERO, turn: 25, building: "w27478966", open: true, id: "leeds-station-roof", name: "Leeds Railway Station", at: [53.7945, -1.5478],
  notes: "The roof over the platforms. Its plan, folds and heights are read from the Environment Agency's laser scan of 2019. The columns, the platforms under it, the tracks and the colors are estimated.",
});
