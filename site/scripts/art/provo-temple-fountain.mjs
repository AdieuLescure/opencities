// The bronze fountain before the south door of the Provo City Center Temple: a stone basin, two great bowls and a finial, with water falling from each.
// It has its published height of 17 feet. Its shape follows openly licensed photos on Wikimedia Commons, and its outline OpenStreetMap. It is a model of its own, apart from the gardens, so that people walk around it and not through it.
//   node site/scripts/art/provo-temple-fountain.mjs OUT.glb
import { kit, roll } from "./temple-kit.mjs";

const [out] = process.argv.slice(2), { PI, cos, sin } = Math, TAU = 2 * PI;
if (!out) throw new Error("Say where to save it: node site/scripts/art/provo-temple-fountain.mjs OUT.glb");
const k = kit(), SAND = "ashlar #dccbab", CAP = "stone #e6d9bf", PATINA = "copper #2f7467", BRONZE = "metal #3a3a2c", WATER = "glass #5d9aa8", FOAM = "paint #e4f1f3";

{ const [x, y, z] = [0, 0, 0.1], L = (m, line, n = 40, o) => k.lathe(m, x, y, line.map(([r, h]) => [r, z + h]), n, o);
  L(SAND, [[4.62, -0.4], [4.62, 0.6]], 56, { cap: false }); L(CAP, [[4.62, 0.58], [4.74, 0.6], [4.74, 0.74], [4.1, 0.76], [4.1, 0.2]], 56, { cap: false }); for (let i = 0; i < 40; i++) for (const [h0, h1, s] of [[0.02, 0.29, 0], [0.31, 0.58, 0.5]]) { const a = ((i + s) / 40) * TAU, q = (e, h) => [x + 4.635 * cos(a + e), y + 4.635 * sin(a + e), z + h]; k.quad("stone #bfae8c", q(-0.0025, h0), q(0.0025, h0), q(0.0025, h1), q(-0.0025, h1)); }
  k.disc(WATER, x, y, 0, 4.12, 0.52, 56);
  // Bronze: a wide basin, a carved stem, a great bowl, a second stem and bowl, and a finial like a pine cone.
  L(PATINA, [[2.35, 0.2], [2.35, 0.32], [2.22, 0.42], [2.2, 0.86], [2.32, 0.98], [2.44, 1.04], [2.44, 1.14], [2.26, 1.16], [2.2, 0.98]], 48, { cap: false }); k.disc(WATER, x, y, 0, 2.24, 1.14, 40);
  L("copper #245c54", [[0.74, 1], [0.74, 1.2], [0.62, 1.3], [0.58, 1.42], [0.44, 1.55], [0.4, 1.9], [0.52, 2.12], [0.54, 2.3], [0.36, 2.5], [0.32, 2.68], [0.5, 2.78]], 20); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = (q, h) => [x + q * cos(a), y + q * sin(a), z + h]; k.bar(PATINA, r(0.66, 1.25), r(0.45, 1.75), 0.12); k.bar(PATINA, r(0.45, 1.75), r(0.6, 2.2), 0.1); k.bar(PATINA, r(0.6, 2.2), r(0.36, 2.55), 0.09); }
  L(BRONZE, [[0.4, 2.72], [0.75, 2.8], [1.2, 3.02], [1.5, 3.3], [1.62, 3.5]], 40, { cap: false }); L(PATINA, [[1.6, 3.48], [1.72, 3.54], [1.7, 3.62], [1.52, 3.6], [1.1, 3.4]], 40, { cap: false }); k.disc(WATER, x, y, 0, 1.54, 3.65 - 0.02, 36); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = (q, h) => [x + q * cos(a), y + q * sin(a), z + h]; k.bar(PATINA, r(0.7, 2.79), r(1.27, 3.05), 0.09); k.bar(PATINA, r(1.27, 3.05), r(1.63, 3.5), 0.08); }
  L("copper #245c54", [[0.34, 3.5], [0.3, 3.75], [0.2, 3.9], [0.26, 4.12], [0.29, 4.26], [0.18, 4.42], [0.26, 4.5]], 16); L(BRONZE, [[0.24, 4.46], [0.5, 4.52], [0.86, 4.7], [1.1, 4.95]], 36, { cap: false }); L(PATINA, [[1.09, 4.93], [1.18, 4.98], [1.16, 5.05], [1.02, 5.03], [0.7, 4.85]], 36, { cap: false }); k.disc(WATER, x, y, 0, 1.04, 5.06, 30);
  L(BRONZE, [[0.16, 4.9], [0.14, 5.12], [0.1, 5.18], [0.2, 5.28], [0.22, 5.42], [0.15, 5.56], [0.05, 5.68], [0.01, 5.74]], 12);
  for (const [r, h0, h1, n] of [[1.71, 1.16, 3.55, 40], [1.17, 3.66, 5, 28]]) for (let i = 0; i < n; i++) { const a = ((i + 0.3 * roll(i)) / n) * TAU, q = (e, h) => [x + e * cos(a), y + e * sin(a), z + h]; k.bar(FOAM, q(r, h1), q(r + 0.03, h0 + (h1 - h0) * 0.4), 0.02); k.bar(FOAM, q(r + 0.03, h0 + (h1 - h0) * 0.4), q(r + 0.04, h0), 0.013); }
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU, q = (t) => [x + (2.35 + 1.5 * t) * cos(a), y + (2.35 + 1.5 * t) * sin(a), z + 0.85 + 1.9 * t * (1 - t) - 0.36 * t]; for (let j = 0; j < 7; j++) k.bar(FOAM, q(j / 7), q((j + 1) / 7), 0.035 - j * 0.002); } }
k.save(out);
