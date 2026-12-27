// The Wales Millennium Centre and the Senedd in Cardiff Bay, as simple shapes measured from the Welsh Government's laser scan (LiDAR 1 m, flown in November 2020). They are recent buildings, so this gives only their outlines, heights and colors. The words on the Millennium Centre's front are only hinted at by plain windows.
// Run with: node site/scripts/art/cardiff-bay.mjs places/gb/cardiff
// Or save them as files: node site/scripts/art/cardiff-bay.mjs --save out  (writes out-senedd.glb and out-millennium.glb)
import { WALES } from "../../../packages/opencities/src/builder/wales.mjs";
import { arc, around, box, landmark, M, mix, side } from "./london-kit.mjs";

const { abs, cos, exp, max, min, PI, sin } = Math;
const STEEL = "metal #c3c9cd", BRONZE = "copper #94633a", GLASS = "glass #4a5f6b", SLATES = ["slate #5b5864", "slate #6f6a72", "slate #4d5259", "slate #7b7478", "slate #5f6b66", "slate #67606b"], RED = "paint #a23b33", ROOF = "lead #8b9093", WOOD = "paint #a8713f";
const more = { source: WALES.url, license: "ODbL-1.0", credit: "Welsh Government, LiDAR 1 m (2020 to 2023), Open Government Licence v3.0" };
/** The same numbers every time, so a new run gives the same shape. */
const some = (i) => { const v = sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

function millennium(d) {
  const { k, s } = d;
  /** Walls of long slates in uneven layers, with a few thin windows between them. */
  const slates = (plan, top, { base = 8, from = 0 } = {}) => {
    for (const f of around(plan)) for (let y = base, i = from; y < top - 0.01; i++) {
      const to = min(top, y + 0.7 + some(i) * 1.1); k.pane(SLATES[(i * 5 + Math.floor(some(i + 40) * 3)) % 6], f, 0, f.long, y, to, 0);
      if (i % 4 === 2 && f.long > 9) for (let u = 1 + some(i + f.long) * 5; u + 5 < f.long; u += 6 + some(i + u) * 9) k.pane(GLASS, f, u, u + 2.5 + some(u) * 2.5, y + 0.1, y + 0.55, 0.04);
      y = to;
    }
    k.lid(ROOF, plan, top);
  };
  // The wings, with their heights from the scan.
  slates(box(-28.5, -2, -46, -26.8), 25); slates(box(-24.6, -2, -60, -46), 23.2, { from: 3 }); slates(box(-20, -2, -76, -60), 21.4, { from: 5 }); slates(box(-2, 42.5, -41, -26.8), 25.6, { from: 2 }); slates(box(-2, 42.8, -79.5, -41), 29.2, { from: 7 });
  slates([[-1.7, -79.5], [18, -100.7], [23.8, -100.8], [42.8, -79.5]], 16.5, { from: 4 });
  slates([[-29.9, 27.2], [2, 27.2], [2, 56], [-22.1, 49.2], [-26.2, 47.8]], 24.6, { from: 6 }); slates(box(2, 6, 32, 57), 20.2); slates([[6, 31.6], [50.1, 32.2], [58, 41.8], [56.4, 51.3], [53, 57.2], [48.8, 60], [43, 62.2], [37.8, 63.3], [33, 63.8], [28.8, 63.7], [24, 62.8], [19.1, 61.3], [13.2, 59.4], [6, 57.4]], 31.2, { from: 1 });
  // The two red wings behind.
  for (const plan of [[[43.1, -73], [102.8, -11.4], [78.9, -11.5], [42.5, -51]], [[58.3, 41.8], [61.2, 39.2], [65.4, 24.3], [78.7, 12.1], [103.1, 12.3], [73.4, 39.5], [59.6, 51.7]]]) for (const f of [...around(plan)]) { k.pane(RED, f, 0, f.long, 8, 25.4, 0); if (f.long > 20) for (const [y, step] of [[12, 9], [16.2, 11], [20.6, 10]]) for (let u = 3 + some(y) * 4; u + 6 < f.long; u += step) k.pane(GLASS, f, u, u + 5, y, y + 1, 0.04); k.lid(ROOF, plan, 25.4); }

  // The great shell over the auditorium. Its roof rises from the front and falls a little toward both sides.
  const line = [[-46, 28.5], [-42, 30], [-38, 32.2], [-34, 34.8], [-30, 37], [-26, 38.6], [-22, 40.2], [-14, 43], [-6, 45.1], [2, 46.8], [14, 48], [26, 47.7], [36, 46.3], [44.2, 45.2]], W = 26.6, base = 15.6, N = 18;
  const along = (u) => { let i = 0; while (i < line.length - 2 && line[i + 1][0] < u) i++; const [a, b] = [line[i], line[i + 1]]; return mix(a[1], b[1], (u - a[0]) / (b[0] - a[0])); };
  const up = (u, v) => along(u) - 2.7 * (v / W) ** 2, lip = (v) => -45.6 + 5.4 * (abs(v) / W) ** 2.2, brow = (v) => lip(v) + 2.8;
  const us = (v) => Array.from({ length: 17 }, (_, i) => mix(brow(v), 44.2, i / 16));
  for (let j = 0; j < N; j++) {
    const a = mix(-W, W, j / N), b = mix(-W, W, (j + 1) / N), A = us(a), B = us(b);
    for (let i = 0; i < 16; i++) d.roof(STEEL, [A[i], a, up(A[i], a)], [A[i + 1], a, up(A[i + 1], a)], [B[i + 1], b, up(B[i + 1], b)], [B[i], b, up(B[i], b)]);
    d.face(BRONZE, [-1, 0, 0], [lip(a), base, -a], [lip(b), base, -b], [brow(b), up(brow(b), b), -b], [brow(a), up(brow(a), a), -a]);
    d.face("paint #3b3d40", [0, -1, 0], [lip(a), base, -a], [lip(b), base, -b], [-30, base, -b], [-30, base, -a]);
    d.face(STEEL, [1, 0, 0], [44.2, 8, -a], [44.2, 8, -b], [44.2, up(44.2, b), -b], [44.2, up(44.2, a), -a]);
  }
  for (const v of [-W, W]) { const A = us(v); for (let i = 0; i < 16; i++) d.face(STEEL, [0, 0, -v], [i ? A[i] : lip(v), base, -v], [A[i + 1], base, -v], [A[i + 1], up(A[i + 1], v), -v], [A[i], up(A[i], v), -v]); }
  // Three rows of windows in the front, where the words are.
  const spot = (v, t) => { const u = mix(lip(v), brow(v), t) - 0.08; return [u, mix(base, up(brow(v), v), t), -v]; };
  for (const [row, t] of [0.2, 0.44, 0.68].entries()) for (let v = -20.5, i = row * 31; v < 20; i++) { const w = 0.8 + some(i) * 1.1; if (some(i + 9) > 0.12) d.face("windows #45616b", [-1, 0, 0], spot(v, t), spot(v + w, t), spot(v + w, t + 0.17), spot(v, t + 0.17)); v += w + 0.55; }
  for (let i = 0; i <= 24; i++) { const v = mix(-W, W, i / 24); d.bar("paint #7d5230", [lip(v) - 0.03, v, base], [brow(v) - 0.03, v, up(brow(v), v)], 0.08, 0.05); }
  // The glass entrance under it, behind a row of steel columns.
  { const f = side([-34, 26], [-34, -26]); k.pane(GLASS, f, 0, 52, 8, base, 0); for (let u = 0; u <= 52; u += 2) k.pane(STEEL, f, u - 0.06, u + 0.06, 8, base, 0.06); k.pane(STEEL, f, 0, 52, 12.2, 12.45, 0.08); for (let u = 3; u < 50; u += 6.5) { const [x, y] = f.plan(u, 5.5); k.turned(STEEL, x, y, [[0.4, 8], [0.4, base]], 12); } }
  for (const v of [-26, 26]) { const f = v < 0 ? side([-34, v], [44.2, v]) : side([44.2, v], [-34, v]); k.pane(SLATES[1], f, 0, 78.2, 8, base, 0); }
}

function senedd(d) {
  const { k } = d, X = [-38.4, 38.7], Y = [-20, 21.8], mid = 0.9;
  /** The roof in the scan: low between its edges and its middle, with six rounded hoods along the middle. */
  const up = (x, y) => { const v = y - mid, near = -28.8 + 11.8 * Math.round((x + 28.8) / 11.8), hood = abs(x - near) < 5.9 && near < 31 ? cos(((x - near) / 5.9) * (PI / 2)) ** 1.2 * max(0, 1 - (v / 11) ** 2) : 0; return 23.1 + 1.3 * (1 - exp(-((abs(v) / 15) ** 4))) + 2.8 * hood; };
  const nx = 66, ny = 26, x = (i) => mix(...X, i / nx), y = (j) => mix(...Y, j / ny);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const p = [[x(i), y(j)], [x(i + 1), y(j)], [x(i + 1), y(j + 1)], [x(i), y(j + 1)]]; d.roof(ROOF, ...p.map(([a, b]) => [a, b, up(a, b)])); d.face(WOOD, [0, -1, 0], ...p.map(([a, b]) => [a, up(a, b) - 0.7, -b])); }
  for (let i = 0; i < nx; i++) for (const [v, o] of [[Y[0], 1], [Y[1], -1]]) d.face(STEEL, [0, 0, o], [x(i), up(x(i), v) - 0.7, -v], [x(i + 1), up(x(i + 1), v) - 0.7, -v], [x(i + 1), up(x(i + 1), v), -v], [x(i), up(x(i), v), -v]);
  for (let j = 0; j < ny; j++) for (const [u, o] of [[X[0], -1], [X[1], 1]]) d.face(STEEL, [o, 0, 0], [u, up(u, y(j)) - 0.7, -y(j)], [u, up(u, y(j + 1)) - 0.7, -y(j + 1)], [u, up(u, y(j + 1)), -y(j + 1)], [u, up(u, y(j)), -y(j)]);
  for (let u = X[0] + 1; u < X[1]; u += 1.6) for (const o of [-1, 1]) d.bar("paint #8f5d32", [u, mid + o * 13, up(u, mid + o * 13) - 0.74], [u, mid + o * 20.4, up(u, mid + o * 20.4) - 0.74], 0.12, 0.08);
  // The cowl that turns with the wind and draws air out of the chamber.
  k.turned(STEEL, 18.4, mid, [[3.2, 25.2], [2.2, 27], [1.7, 29], [1.7, 30.2]], 24); k.lid(STEEL, arc([18.4, mid], 1.7, 0, 345, 23), 30.2); d.box(STEEL, 17.2, 21, mid - 1.3, mid + 1.3, 30.1, 32.4);
  // Slate steps and plinth, and glass walls set back under the roof.
  const S = SLATES[2];
  for (let i = 0; i < 6; i++) d.prism(S, S, box(-36 + i * 1.3, 38.4, -20 + i * 0.05, 21.8 - i * 0.05), 8.5, 10.4 + i * 0.55);
  d.prism(S, S, box(-18.3, 48.7, -28, -19.6), 8.5, 16); d.prism(S, S, box(38.4, 48.5, -19.6, -15), 8.5, 16.2); d.prism(S, S, box(-19, 47.6, 21.7, 28), 8.5, 12.1); d.prism(S, S, box(38.4, 44, 3, 12), 8.5, 16); d.prism(SLATES[1], S, box(40.5, 47.6, -14.5, -5), 8.5, 25.3); d.prism(GLASS, STEEL, box(38.4, 58.5, -4.6, -0.6), 18, 21.2);
  const g = [-25, 36, -16.4, 18.4];
  for (const f of around(box(...g))) { k.pane(GLASS, f, 0, f.long, 13.1, 23.2, 0); for (let u = 0; u <= f.long; u += f.long / Math.round(f.long / 2.2)) k.pane(STEEL, f, u - 0.05, u + 0.05, 13.1, 23.2, 0.06); k.pane(STEEL, f, 0, f.long, 17.2, 17.4, 0.08); }
  for (const u of [-34.5, -22.7, -10.9, 0.9, 12.7, 24.5, 35.5]) for (const v of [-18.4, 20.3]) k.turned(STEEL, u, v, [[0.2, 10.4], [0.28, 16], [0.2, up(u, v) - 0.7]], 10);
}

const save = process.argv.indexOf("--save"), out = save > 0 ? process.argv[save + 1] : null, to = (name) => { if (out) process.argv[save + 1] = `${out}-${name}.glb`; };
to("senedd"); await landmark(senedd, { id: "senedd", name: "Senedd", building: "w986664243", at: [51.463685, -3.162416], zero: 9.6, turn: 48.8, replaces: ["w986664244", "w986664245", "w986664246", "w986664247", "w986664248", "w986664249", "w986664250", "w986664251", "w986664252", "w986664253"], ...more, notes: "A simple shape, drawn in code by site/scripts/art/cardiff-bay.mjs. The roof, its six hoods and the plinth are measured from the laser scan of November 2020. The glass walls, columns, cowl and colors are estimated." });
to("millennium"); await landmark(millennium, { id: "wales-millennium-centre", name: "Wales Millennium Centre", building: "w987017194", at: [51.46488, -3.16331], zero: 9, turn: 0, replaces: ["w987017195", "w987017196", "w987017197", "w94474700"], ...more, notes: "A simple shape, drawn in code by site/scripts/art/cardiff-bay.mjs. The shell and the wings are measured from the laser scan of November 2020. Layers, windows and colors are estimated from photos, and the words on the front are left out." });
