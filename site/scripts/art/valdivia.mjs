// Three landmarks of Valdivia, in code: the submarine O'Brien, Torreón Los Canelos and the roofs of the river market.
// node site/scripts/art/valdivia.mjs OUT_FOLDER
// Outlines are OpenStreetMap's. Shapes and colors come from openly licensed photos, listed in places/cl/valdivia/SOURCES.md. Heights are estimated.
import { mkdirSync, writeFileSync } from "node:fs";
import { along, glb, round, shape } from "./tools.mjs";

const out = process.argv[2];
if (!out) throw new Error("Usage: node site/scripts/art/valdivia.mjs OUT_FOLDER");
mkdirSync(out, { recursive: true });
const { PI, cos, sin, sign, abs } = Math, rad = (d) => (d * PI) / 180;
/** Meters forward, to the right and up, for something that faces a compass direction, as east, up and south. */
const facing = (degrees) => { const c = cos(rad(degrees)), s = sin(rad(degrees)); return (f, r, u) => [f * s + r * c, u, -(f * c - r * s)]; };

// The submarine, 90 m long. The bow points north. Height 0 is the water.
{
  const s = shape(), p = facing(11), black = "metal #22262a", deck = "metal #30353a", rust = "paint #5a3b31";
  // Along the hull: half its width at the water, and how high its round back and the flat casing on it stand.
  const half = [[-45, 0.25], [-40, 1.4], [-32, 2.8], [-22, 3.7], [-10, 4.05], [26, 4.05], [34, 3.4], [40, 2.1], [44, 0.7], [45, 0.3]];
  const back = [[-45, 0.3], [-38, 0.9], [-24, 1.9], [-10, 2.3], [30, 2.3], [38, 2.8], [45, 3.2]];
  const spots = [-45, -43, -40, -36, -32, -27, -22, -16, -10, 0, 10, 18, 26, 30, 34, 37, 40, 42, 44, 45], N = 14;
  const rings = spots.map((f) => Array.from({ length: N + 1 }, (_, i) => { const a = (i / N) * PI, w = along(half, f), h = along(back, f); return p(f, w * cos(a), -1.2 + (h + 1.2) * sin(a) ** 0.8); }));
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < N; k++) s.quad(black, rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
  for (const [r, turn] of [[rings[0], 0], [rings.at(-1), 1]]) for (let k = 1; k < N; k++) s.tri(black, ...(turn ? [r[0], r[k], r[k + 1]] : [r[0], r[k + 1], r[k]]));
  // The casing that people walk on.
  const wide = [[-40, 0.3], [-34, 1], [-20, 1.5], [30, 1.6], [40, 1.3], [44.6, 0.5]], high = [[-40, 1.4], [-30, 2.6], [-15, 3.3], [44.6, 3.5]];
  const walk = [-40, -34, -28, -20, -10, 0, 10, 20, 30, 36, 40, 44.6];
  for (let i = 0; i + 1 < walk.length; i++) {
    const [a, b] = [walk[i], walk[i + 1]], [wa, wb, ha, hb] = [along(wide, a), along(wide, b), along(high, a), along(high, b)];
    s.quad(deck, p(a, -wa, ha), p(a, wa, ha), p(b, wb, hb), p(b, -wb, hb));
    s.quad(black, p(a, wa * 1.25, 0.6), p(b, wb * 1.25, 0.6), p(b, wb, hb), p(a, wa, ha));
    s.quad(black, p(b, -wb * 1.25, 0.6), p(a, -wa * 1.25, 0.6), p(a, -wa, ha), p(b, -wb, hb));
  }
  s.quad(black, p(44.6, 0.6, 0.6), p(44.6, -0.6, 0.6), p(44.6, -0.5, 3.5), p(44.6, 0.5, 3.5));
  // An upright shape with rounded ends: the sail, and the sonar dome over the bow.
  const loaf = (m, mid, long, w, levels) => s.skin(m, levels.map(([u, k, shift = 0]) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 2 * PI; return p(mid + shift + (long / 2) * k * sign(sin(a)) * abs(sin(a)) ** 0.8, w * (0.35 + 0.65 * k) * cos(a), u); })));
  loaf(black, 7.5, 9, 0.95, [[3, 1.04], [6, 1], [8.4, 0.97], [8.7, 0.9]]);
  loaf(black, 40.3, 10.5, 1.75, [[3.3, 0.88], [3.9, 1], [4.9, 1], [5.5, 0.9], [5.9, 0.68], [6.05, 0.35]]);
  // Bow planes, folded up beside the casing, and the rudder.
  for (const side of [-1, 1]) s.bar(black, p(30, side * 2.1, 2.6), p(30, side * 2.1, 6.2), 0.3, 2.3);
  s.bar(black, p(-42.6, 0, 0), p(-42.6, 0, 2.2), 0.3, 2);
  // Masts on the sail, and the rail along the casing.
  for (const [f, u] of [[9.2, 10.6], [7.6, 11.2], [6.2, 10.1]]) s.bar(deck, p(f, 0, 8.6), p(f, 0, u), 0.22);
  for (const side of [-1, 1]) for (let f = -16; f <= 32; f += 4) {
    if (f > 1 && f < 13) continue;
    s.bar(deck, p(f, side * 1.35, 3.2), p(f, side * 1.35, 4.5), 0.07);
    if (f + 4 <= 32 && f !== 0) s.bar(deck, p(f, side * 1.35, 4.45), p(f + 4, side * 1.35, 4.45), 0.05);
  }
  for (const side of [-1, 1]) s.bar(rust, p(-20, side * 4.02, 0.12), p(26, side * 4.1, 0.12), 0.12, 0.3);
  writeFileSync(`${out}/obrien.glb`, glb(s));
}

// Torreón Los Canelos: a dark round tower that narrows upward, with a stone band, square gun ports and battlements, on a low planted terrace.
{
  const s = shape(), stone = "stone #57504a", dark = "stone #2a2725", red = "paint #97432f", grass = "paint #5f7d42", n = 32, foot = 1.2;
  s.skin(red, [round(6.4, -1, 8), round(6.4, foot, 8)], { cap: false });
  s.skin(grass, [round(6.4, foot, 8), round(5.6, foot + 0.05, 8)]);
  s.skin(stone, [[2.95, foot - 0.2], [2.9, foot + 0.3], [2.65, foot + 0.35], [2.45, foot + 4.1], [2.56, foot + 4.15], [2.56, foot + 4.4], [2.4, foot + 4.45], [2.33, foot + 7]].map(([r, u]) => round(r, u, n)));
  const wall = (a0, a1, r0, r1, y0, y1, m) => {
    const q = (a, r, y) => [r * cos(a), y, -r * sin(a)];
    s.quad(m, q(a0, r1, y0), q(a1, r1, y0), q(a1, r1, y1), q(a0, r1, y1)); s.quad(m, q(a1, r0, y0), q(a0, r0, y0), q(a0, r0, y1), q(a1, r0, y1));
    s.quad(m, q(a0, r0, y1), q(a0, r1, y1), q(a1, r1, y1), q(a1, r0, y1)); s.quad(m, q(a0, r0, y0), q(a0, r1, y0), q(a0, r1, y1), q(a0, r0, y1)); s.quad(m, q(a1, r1, y0), q(a1, r0, y0), q(a1, r0, y1), q(a1, r1, y1));
  };
  const teeth = 9;
  for (let i = 0; i < teeth; i++) { const a = (i / teeth) * 2 * PI, w = (2 * PI) / teeth * 0.72; for (let k = 0; k < 3; k++) wall(a + (w * k) / 3, a + (w * (k + 1)) / 3, 1.95, 2.34, foot + 6.9, foot + 7.75, stone); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * PI + 0.35; wall(a - 0.13, a + 0.13, 2.2, 2.42, foot + 5.05, foot + 5.65, dark); }
  writeFileSync(`${out}/canelos.glb`, glb(s));
}

// The river market: colored awnings in a long row along the water, hung from pairs of white masts.
{
  const s = shape(), p = facing(195.4), white = "paint #e9e9e4", wood = "paint #6b5a49", steel = "metal #9aa0a2", floor = "concrete #8d8b84";
  const colors = ["#c8404a", "#ece8dd", "#d9a53a", "#4f6d86", "#c8404a", "#3f5f4e", "#d9a53a", "#ece8dd", "#c8404a", "#4f6d86", "#d9a53a"], long = 78, bay = long / colors.length, side = 6.4;
  colors.forEach((c, i) => {
    const a = -long / 2 + i * bay, b = a + bay, m = `paint ${c}`, arch = 6;
    for (const r of [-1, 1]) for (let k = 0; k < arch; k++) {
      // Each awning sags a little between the middle of the market and its edge.
      const at = (t) => [r * side * t, 4.7 - 1.7 * t - 0.35 * sin(PI * t)], [r0, u0] = at(k / arch), [r1, u1] = at((k + 1) / arch), top = [p(a + 0.08, r0, u0), p(b - 0.08, r0, u0), p(b - 0.08, r1, u1), p(a + 0.08, r1, u1)];
      const l = r > 0 ? top : [...top].reverse(); s.quad(m, ...l); s.quad(m, ...[...l].reverse());
    }
    for (const r of [-side, side]) s.bar(wood, p(a, r, 0), p(a, r, 3), 0.18);
    for (const r of [-0.7, 0.7]) { s.bar(white, p(a, r, 0), p(a, r, 8.6), 0.16); s.bar(steel, p(a, r, 8.3), p(a, sign(r) * side, 3.05), 0.04); }
    // Stalls on both sides of the walkway.
    for (const r of [-4.6, 4.6]) { const y = 0.95, q = [p(a + 0.9, r - 0.7, y), p(a + 0.9, r + 0.7, y), p(b - 0.9, r + 0.7, y), p(b - 0.9, r - 0.7, y)]; s.quad(white, ...q); s.quad(white, ...[...q].reverse()); s.bar(wood, p(a + 0.9, r, 0.45), p(b - 0.9, r, 0.45), 1.2, 0.9); }
  });
  for (const r of [-side, side]) s.bar(steel, p(-long / 2, r, 3), p(long / 2, r, 3), 0.1);
  s.bar(steel, p(-long / 2, 0, 4.72), p(long / 2, 0, 4.72), 0.12);
  s.bar(floor, p(-long / 2, 0, -0.45), p(long / 2, 0, -0.45), 13.4, 1);
  writeFileSync(`${out}/feria.glb`, glb(s));
}
