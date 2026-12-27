// The Protestant church of Seelbach, a village that belongs to Herborn: a white hall under a steep hipped roof, and beside it a tower with a slate top story, a clock under a curved cornice on each side and a slim spire.
// The outline, walls and heights are from Hesse's survey office (LoD2). The windows, dormers, terrace, cornices, clocks and the shape of the spire are drawn by eye from a photo, which SOURCES.md names. The two sides that it doesn't show are estimated.
// Run with: node site/scripts/art/herborn-seelbach.mjs herborn-seelbach.glb
import { writeFileSync } from "node:fs";
import { survey } from "./herborn-survey.mjs";
import { glb } from "./tools.mjs";

const t = survey(Number(process.argv[3])), { PI, SQRT2, atan2, cos, hypot, sin } = Math;
const WHITE = "paint #f1f0ec", TRIM = "paint #dad5c9", STONE = "stone #8b7a60", ROOF = "slate #504d4e", SLATE = "slate #77766f", DARK = "paint #2a2829", FRAME = "paint #e9e6dc", IRON = "metal #5b5f63", LEAD = "metal #8f9798";
// [along the front from left to right, out of the front, up]. 0 is the hall's left front corner, and up is from 236 m above sea.
const L = hypot(10.6, 5.9), u = [10.6 / L, 5.9 / L], o = [u[1], -u[0]], LOW = -5, face = (atan2(o[1], o[0]) * 180) / PI;
const spot = (a, b) => [-6 + u[0] * a + o[0] * b, -13.1 + u[1] * a + o[1] * b], p3 = ([a, b, z]) => [...spot(a, b), z];
const roof = (m, ...faces) => t.roofs({ roofs: faces.map((f) => f.map(p3)) }, m);
const wall = (a, b, top, bands, windows = [], low = LOW) => { const w = t.wall(spot(...a), spot(...b)); t.facade(w.at, [[0, low], [w.long, low], [w.long, top], [0, top]], bands, windows); return w; };
const loop = (a0, a1, b0, b1) => [[a0, b1], [a1, b1], [a1, b0], [a0, b0]];
const tall = { arch: "flat", frame: FRAME, bars: [4, 9], deep: 0.25 }, small = { frame: FRAME, bars: [4, 3], deep: 0.25 }, low = { frame: "paint #6b5f52", bars: [2, 2], deep: 0.25 };
const pair = (x) => [[x, 1, 6.9, 10.5, tall], [x, 0.95, 4.5, 5.6, small]];

// The hall on its stone foot, with a molded cornice.
{
  const [W, D] = [12.1, 16.6], ring = loop(0, W, -D, 0), bands = [[-99, STONE], [2.6, WHITE]];
  const windows = [
    [...pair(3.1), ...pair(8.9), [6, 1, 6.9, 10.5, tall], [6, 1.9, 3.15, 5.9, { arch: "flat", glass: "paint #2f2a28", frame: "paint #3b3431", bars: [2, 1], deep: 0.6, trim: "stone #6d665c", wide: 0.3, out: 0.08 }], [1.9, 1, 0.9, 1.9, low]],
    [2, 14.6].flatMap(pair).slice(2),
    [3.1, 6, 8.9].flatMap(pair),
    [1.75, 5, 8.3, 11.6, 14.85].flatMap((x) => [...pair(x), [x, 0.8, 0.6, 1.9, low]]),
  ];
  ring.forEach((a, i) => {
    const w = wall(a, ring[(i + 1) % 4], 11.4, bands, windows[i]);
    for (const [y0, y1, d, m] of [[10.95, 11.1, 0.1, "paint #8d8a86"], [11.1, 11.35, 0.22, TRIM], [11.35, 11.6, 0.45, TRIM]]) t.block(m, w.at, -d, w.long + d, y0, y1, 0, d);
    t.block(STONE, w.at, -0.05, w.long + 0.05, 2.45, 2.62, 0, 0.06);
  });
  const e = 0.55, z = 11.55, top = 16.6, r1 = [W / 2, -4.1, top], r2 = [W / 2, 4.1 - D, top], [A, B, C, E] = [[-e, e, z], [W + e, e, z], [W + e, -D - e, z], [-e, -D - e, z]];
  roof(ROOF, [A, B, r1], [B, C, r2, r1], [C, E, r2], [E, A, r1, r2]);
  for (const [a, z0] of [[4.15, 12.75], [7.95, 12.75], [6.05, 14.6]]) t.dormer(spot(a, e - (z0 - z) / 1.085 + 0.05), face, 0.85, z0, z0 + 0.75, 1.1, { wall: ROOF, roof: ROOF, frame: FRAME });
  t.turned(LEAD, spot(W / 2, -4.1), [[0.2, 16.4], [0.07, 17.3], [0.07, 17.4]], 8); t.turned("metal #6d4433", spot(W / 2, -4.1), [[0.05, 17.35], [0.23, 17.5], [0.23, 17.7], [0.03, 17.85], [0.03, 18.5], [0.001, 18.55]], 8);
}
// The terrace in front of the door, with its railing, flower boxes and steps.
{
  const [a0, a1, d] = [3.9, 13.2, 2.1], f = wall([a0, d], [a1, d], 3.1, [[-99, STONE]], [[1.9, 0.5, 1.5, 2.1, low], [3.7, 0.5, 1.7, 2.2, low]]), at = (x, y, q = 0) => f.at(x, y, q - 0.15), long = a1 - a0;
  wall([a0, 0], [a0, d], 3.1, [[-99, STONE]]); wall([a1, d], [a1, 0], 3.1, [[-99, STONE]]); t.flat("stone #9b9384", (x, y) => [...spot(x, -y), 3.1], [[a0, -d], [a1, -d], [a1, 0], [a0, 0]]);
  const side = t.wall(spot(a0 + 0.15, 0), spot(a0 + 0.15, d - 0.15));
  for (const [w, l] of [[{ at }, long], [side, d - 0.15]]) { for (const y of [3.25, 4.1]) t.block(IRON, w.at, 0.1, l, y, y + 0.05, -0.025, 0.025, true); for (let x = 0.1; x <= l; x += 0.3) t.quad(IRON, w.at(x, 3.1), w.at(x + 0.035, 3.1), w.at(x + 0.035, 4.1), w.at(x, 4.1)); }
  for (const x of [3.6, 5.7, 7.8]) { t.block("plant #4c6f33", at, x - 0.65, x + 0.65, 3.8, 4.05, 0.03, 0.25); t.block("plant #c23b35", at, x - 0.6, x + 0.6, 4.05, 4.22, 0.03, 0.28); }
}
// The tower.
{
  const [a0, a1, b0, b1] = [12.1, 17.7, -9.8, -3.8], ring = loop(a0, a1, b0, b1), mid = spot((a0 + a1) / 2, (b0 + b1) / 2), flare = 0.22;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 4], f = wall(a, b, 18.2, [[-99, WHITE]], i < 2 ? [[(i ? 3 : 2.8), 0.32, 14, 15.3, { glass: DARK, frame: WHITE, bars: [1, 1], deep: 0.35 }]] : []), m = f.long / 2;
    for (const [y0, y1, d] of [[18, 18.15, 0.12], [18.15, 18.35, 0.28]]) t.block(TRIM, f.at, -d, f.long + d, y0, y1, 0, d, true);
    // The slate story stands on a little skirt.
    t.quad(SLATE, f.at(-flare, 18.35, flare), f.at(f.long + flare, 18.35, flare), f.at(f.long, 19, 0), f.at(0, 19, 0));
    t.facade(f.at, [[0, 18.3], [f.long, 18.3], [f.long, 22.2], [0, 22.2]], [[-99, SLATE]]);
    t.block(DARK, f.at, m - 0.58, m + 0.58, 18.6, 21.6, 0, 0.2); for (let y = 18.75; y < 21.4; y += 0.24) t.quad("paint #4a4642", f.at(m - 0.58, y, 0.3), f.at(m + 0.58, y, 0.3), f.at(m + 0.58, y + 0.12, 0.2), f.at(m - 0.58, y + 0.12, 0.2));
    // The cornice runs up and over the clock in a half circle.
    for (const [y0, y1, d] of [[21.65, 21.9, 0.18], [21.9, 22.15, 0.36], [22.15, 22.35, 0.55]]) { t.block(TRIM, f.at, -d, m - 0.98, y0, y1, 0, d, true); t.block(TRIM, f.at, m + 0.98, f.long + d, y0, y1, 0, d, true); }
    const n = 12, p = (r, k, d) => { const g = (k / n) * PI; return f.at(m + r * cos(g), 21.95 + r * sin(g), d); };
    t.flat(SLATE, (x, y) => f.at(m + x, 21.95 + y, 0.12), [[-0.85, -0.4], [0.85, -0.4], ...Array.from({ length: n + 1 }, (_, k) => [0.85 * cos((k / n) * PI), 0.85 * sin((k / n) * PI)])]);
    for (let k = 0; k < n; k++) { t.quad(TRIM, p(0.8, k, 0.5), p(1.1, k, 0.5), p(1.1, k + 1, 0.5), p(0.8, k + 1, 0.5)); t.quad(TRIM, p(0.8, k + 1, 0.5), p(0.8, k + 1, 0), p(0.8, k, 0), p(0.8, k, 0.5)); t.quad(LEAD, p(1.1, k, 0.52), p(1.1, k, -1.6), p(1.1, k + 1, -1.6), p(1.1, k + 1, 0.52)); }
    t.clock((x, y, q) => f.at(x, y, q + 0.2), m, 21.95, 0.7, "paint #f4f3ef", "paint #26272a");
  });
  t.turned(ROOF, mid, [[2.95, 22.34], [2.2, 22.85], [1.45, 23.6], [0.85, 24.6], [0.4, 25.7], [0.2, 26.3]].map(([r, z]) => [r * SQRT2, z]), 4, (atan2(u[1], u[0]) * 2) / PI + 0.5);
  t.turned(LEAD, mid, [[0.29, 26.2], [0.08, 27.7], [0.08, 27.75]], 8); t.turned(IRON, mid, [[0.06, 27.65], [0.24, 27.85], [0.24, 28.05], [0.04, 28.2], [0.03, 29], [0.001, 29.05]], 8);
}
// A low room behind the tower.
{ const ring = loop(12.1, 16.4, -12.6, -9.6); ring.forEach((a, i) => wall(a, ring[(i + 1) % 4], 7.3, [[-99, WHITE]], i === 1 ? [[1.5, 0.9, 4.6, 5.8, small]] : [])); roof("metal #8b8f91", loop(12.1, 16.6, -12.8, -9.6).map((q) => [...q, 7.3])); }
writeFileSync(process.argv[2] ?? "herborn-seelbach.glb", glb(t.s));
