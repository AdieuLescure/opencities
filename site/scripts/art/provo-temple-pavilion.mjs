// The Victorian pavilion in the gardens of the Provo City Center Temple: eight sides of cream columns and arched glass under a standing-seam roof with a lantern.
// Its outline is OpenStreetMap's. Heights, panels and the roof are estimated from one openly licensed photo on Wikimedia Commons, scaled by the outline.
//   node site/scripts/art/provo-temple-pavilion.mjs OUT.glb
import { kit } from "./temple-kit.mjs";

const [out] = process.argv.slice(2), { PI, cos, hypot, round, sin } = Math;
if (!out) throw new Error("Say where to save it: node site/scripts/art/provo-temple-pavilion.mjs OUT.glb");
const k = kit(), CREAM = "paint #efe9da", SHADE = "paint #ddd5c3", ROOF = "metal #77777c", SEAM = "metal #5f5f65", DARK = "metal #34302c", GLASS = "glass #4c5a58", GLOW = "lamp #ffe3b4", STONE = "ashlar #d9cbb0";
// Meters east and north of its middle, with the corners made even.
const X = 7.65, Y = 7.8, C = 3.05, D = 3.1, ring = (o) => k.inset([[C, -Y], [X, -D], [X, D], [C, Y], [-C, Y], [-X, D], [-X, -D], [-C, -Y]], -o), EAVE = 4.15, base = ring(0);
const bar = (m, w, a, b, wide, o, foot) => { const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (-(b[1] - a[1]) / l) * wide * 0.5, z = ((b[0] - a[0]) / l) * wide * 0.5, c = [[a[0] - x, a[1] - z], [b[0] - x, b[1] - z], [b[0] + x, b[1] + z], [a[0] + x, a[1] + z]]; k.quad(m, ...c.map((q) => w.p(...q, o))); c.forEach((q, i) => { const e = c[(i + 1) % 4]; k.quad(m, w.p(...q, foot), w.p(...e, foot), w.p(...e, o), w.p(...q, o)); }); };

k.prism(STONE, ring(0.35), -1.5, 0.12); k.prism(GLASS, ring(-0.22), 0.12, EAVE); k.prism(GLOW, ring(-1.6), 0.13, 0.16);
base.forEach((a, i) => {
  const b = base[(i + 1) % 8], w = k.wall(CREAM, a, b, 0, EAVE), L = w.long, posts = [0.16, L * 0.25, L * 0.75, L - 0.16];
  w.block(CREAM, 0, L, 0.1, 0.62, 0.02, { back: -0.24 }); w.block(CREAM, 0, L, 2.92, 3.08, 0.06, { back: -0.24 }); w.block(CREAM, 0, L, 3.55, EAVE, 0.04, { back: -0.24 }); w.course(CREAM, 0, L, [[0.04, 3.62], [0.12, 3.68], [0.14, 3.86], [0.34, 3.98], [0.4, EAVE]]);
  for (const u of posts) { w.block(CREAM, u - 0.15, u + 0.15, 0.1, 3.6, 0.13, { back: -0.24 }); w.block(CREAM, u - 0.2, u + 0.2, 0.1, 0.72, 0.18); w.block(CREAM, u - 0.2, u + 0.2, 2.86, 3.02, 0.19); w.block(SHADE, u - 0.05, u + 0.05, 0.9, 2.7, 0.145); }
  posts.slice(1).forEach((u1, j) => {
    const u0 = posts[j] + 0.15, e = u1 - 0.15, wide = e - u0, n = Math.max(2, round(wide / 0.42)), s = wide / n;
    // Upright bars that meet in crossing arches at the top, and a band of open stars above them.
    for (let t = 0; t <= n; t++) bar(CREAM, w, [u0 + t * s, 0.62], [u0 + t * s, 2.3], 0.05, -0.08, -0.22);
    for (let t = 0; t < n; t++) for (const q of [1, -1]) { const from = q > 0 ? u0 + t * s : u0 + (t + 1) * s; let last = [from, 2.3]; for (let h = 1; h <= 6; h++) { const f = (h / 6) * (PI / 2), p = [from + q * s * (1 - cos(f)), 2.3 + 0.6 * sin(f)]; bar(CREAM, w, last, p, 0.045, -0.08, -0.22); last = p; } }
    const m = Math.max(2, round(wide / 0.34)), r = wide / m; for (let t = 0; t < m; t++) { const c = [u0 + (t + 0.5) * r, 3.315]; for (const [x, z] of [[1, 1], [1, -1]]) bar(CREAM, w, [c[0] - (x * r) / 2, c[1] - z * 0.22], [c[0] + (x * r) / 2, c[1] + z * 0.22], 0.05, -0.04, -0.18); bar(CREAM, w, [c[0] - r / 2, 3.315], [c[0] + r / 2, 3.315], 0.035, -0.05, -0.18); }
  });
  for (const u of [0.16, L - 0.16]) bar(CREAM, w, [u, 3.2], [u, 3.6], 0.14, 0.4, 0.1);
});
// The roof swells a little, and has a seam every half meter.
const O = 0.95, line = [[1, EAVE + 0.12], [0.86, EAVE + 0.62], [0.68, EAVE + 1.2], [0.48, EAVE + 1.78], [0.3, EAVE + 2.22], [0.2, EAVE + 2.4]], eave = ring(O), at = (f) => eave.map((p) => p.map((v) => v * f));
k.skin(CREAM, [[base, EAVE - 0.1], [ring(O - 0.05), EAVE + 0.02]], { cap: false }); k.skin(DARK, [[ring(O - 0.05), EAVE], [ring(O + 0.05), EAVE + 0.04], [ring(O + 0.05), EAVE + 0.16], [ring(O - 0.03), EAVE + 0.16]], { cap: false }); k.skin(ROOF, line.map(([f, z]) => [at(f), z]));
for (let i = 0; i < 8; i++) { const [a, b] = [eave[i], eave[(i + 1) % 8]], n = round(hypot(b[0] - a[0], b[1] - a[1]) / 0.55); for (let t = 0; t < n; t++) { const u = t / n; for (let j = 0; j + 1 < line.length; j++) { const p = (q) => { const f = line[q][0], s = t ? 0.5 + (u - 0.5) * 1 : 0; return [...[0, 1].map((d) => (a[d] + (b[d] - a[d]) * s) * f), line[q][1] + 0.03]; }; if (t && t % 2 && j > 2) continue; k.bar(SEAM, p(j), p(j + 1), t ? 0.035 : 0.09, 0.05); } } }
// The little lantern on top.
const top = EAVE + 2.3, small = (r) => k.inset(ring(0), 0).map(([x, y]) => [(x / X) * r, (y / Y) * r]);
k.prism(CREAM, small(1.75), top, top + 0.3); k.prism(GLASS, small(1.5), top + 0.3, top + 0.95); k.prism(GLOW, small(1.2), top + 0.4, top + 0.41); small(1.62).forEach((a, i, l) => { const b = l[(i + 1) % 8], w = k.wall(CREAM, a, b, top, top + 1), L = w.long; for (const u of [0.07, L - 0.07]) w.block(CREAM, u - 0.09, u + 0.09, top + 0.28, top + 1, 0.05, { back: -0.15 }); for (const [p, q] of [[[0.1, top + 0.36], [L - 0.1, top + 0.9]], [[0.1, top + 0.9], [L - 0.1, top + 0.36]], [[0.1, top + 0.63], [L - 0.1, top + 0.63]]]) bar(CREAM, w, p, q, 0.05, 0.02, -0.12); });
k.skin(CREAM, [[small(1.62), top + 0.95], [small(1.95), top + 1.06], [small(1.95), top + 1.16]]); k.skin(ROOF, [[small(1.98), top + 1.16], [small(1.62), top + 1.45], [small(1), top + 1.68], [small(0.2), top + 1.78]]);
k.lathe(DARK, 0, 0, [[0.2, top + 1.74], [0.12, top + 1.86], [0.26, top + 1.98], [0.28, top + 2.08], [0.12, top + 2.2], [0.06, top + 2.4], [0.01, top + 3.1]], 12);
k.save(out);
