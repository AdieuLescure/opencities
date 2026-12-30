// Draws the Pont Renaud Jean in Marmande, the suspension bridge of the 1930s over the Garonne, and lays the map's road on its measured heights.
//   BY=your-github-name node site/scripts/art/marmande-pont.mjs <folder for the .glb files>
//   npm run roads -- places/fr/marmande   (or npm run new, then the relief and the country again)
// Every height is in meters above the sea, as IGN's laser scan has it. `s` runs along the bridge from its south end, `w` across it, downstream above zero.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { masonry } from "./masonry.mjs";
import { turnOnto } from "./marmande-tools.mjs";
import { along, cross, dot, plus, sub, unit } from "./tools.mjs";

const PLACE = "places/fr/marmande", BY = process.env.BY, folder = process.argv[2];
if (!BY || !folder) throw new Error("Use: BY=your-github-name node site/scripts/art/marmande-pont.mjs <folder for the .glb files>");
const { PI, cos, sin, hypot, max, min, abs } = Math;

// ---------- Where it stands ----------
// The ends of the bridge on OpenStreetMap, and the way between them on France's own grid.
const SOUTH = [44.4980472, 0.1549434], NORTH = [44.4996743, 0.1568766], LONG = 237.26, TURN = 47.561, ZERO = 11.5, MID = LONG / 2;
const spot = (s, t = 0) => { // `t` is meters to the left of the straight line between the ends.
  const k = s / LONG, a = (TURN * PI) / 180, m = 111320, c = cos((SOUTH[0] * PI) / 180);
  return [SOUTH[0] + (NORTH[0] - SOUTH[0]) * k + (t * cos(a)) / m, SOUTH[1] + (NORTH[1] - SOUTH[1]) * k - (t * sin(a)) / (m * c)];
};
/** The middle of the real bridge lies up to 1.1 m beside the map's line. */
const beside = (s) => -1.14 + ((s - 51.5) / 141.4) * 0.69;
// The road's own height every 5 m, from 25 m before the south end.
const DECK = [24.69, 24.9, 25.1, 25.29, 25.51, 25.65, 25.77, 25.9, 26.02, 26.13, 26.18, 26.25, 26.32, 26.4, 26.48, 26.57, 26.61, 26.65, 26.69, 26.72, 26.76, 26.79, 26.83, 26.85, 26.88, 26.89, 26.9, 26.9, 26.91, 26.91, 26.91, 26.9, 26.88, 26.88, 26.86, 26.83, 26.8, 26.78, 26.75, 26.72, 26.68, 26.64, 26.62, 26.59, 26.55, 26.44, 26.39, 26.31, 26.25, 26.19, 26.14, 26.04, 25.9, 25.8, 25.71, 25.69, 25.78].map((z, i) => [i * 5 - 25, z]);
const TOPS = [[15, 27.5], [25, 27.47], [35, 27.62], [45, 27.76], [55, 27.91], [65, 28], [75, 28.08], [85, 28.16], [95, 28.2], [110, 28.23], [125, 28.21], [145, 28.16], [165, 28.1], [185, 27.9], [195, 27.83], [205, 27.68], [215, 27.55], [226, 27.38]];
// The main cables at each pair of hangers, 5 m apart.
const SAG = [42.11, 40.11, 38.3, 36.66, 35.19, 33.84, 32.65, 31.6, 30.75, 30.05, 29.55, 29.2, 29, 28.92, 29, 29.2, 29.55, 30.08, 30.8, 31.65, 32.68, 33.88, 35.21, 36.7, 38.42, 40.3, 42.3];
const deck = (s) => along(DECK, s), rail = (s) => along(TOPS, s), DEEP = 2.62, SIDE = 4.72, FIRST = 57.4;
const TOWERS = [{ s: 51.5, out: -1 }, { s: 192.85, out: 1 }], [S0, N0] = [20.2, 224.6], CROWN = 44.32;
const HEIGHT = Math.round((deck(MID) - ZERO) * 10) / 10, BASE = HEIGHT + ZERO - 0.2;

// ---------- Colors, from two photos of the bridge ----------
const GREEN = "metal #344d3a", DARK = "metal #1d3026", PALE = "metal #3c5c48", CABLE = "metal #23281f", GREY = "metal #8f9693", STONE = "ashlar #a99a80", WALL = "stone #a89d89", WET = "ashlar #7a6b56", CAP = "stone #a08a70", ROAD = "dull #65656a", WALK = "dull #8b8a86", KERB = "stone #a9a59b", LINE = "paint #d8d8d2", BEAM = "concrete #77695a";

/** Courses of small limestone blocks, 22 cm high as on the piers, drawn here and not taken from a photo. The picture is 3.35 by 2.2 m and joins up with itself. */
async function courses(tones, joint) {
  let seed = 7; const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647, W = 768, H = 512, rows = 10, tall = H / rows, out = [];
  for (let r = 0; r < rows; r++) {
    const cuts = [0]; while (cuts.at(-1) < W - 130) cuts.push(cuts.at(-1) + 62 + roll() * 62); const shift = roll() * 90;
    cuts.forEach((x, i) => { const w = (cuts[i + 1] ?? W) - x, tone = tones[Math.floor(roll() * tones.length)], light = 0.9 + roll() * 0.2, c = tone.map((v) => Math.min(255, Math.round(v * light))), a = [2 + roll() * 2, 2 + roll() * 2, 2 + roll() * 3, 2 + roll() * 3];
      for (const o of [shift, shift - W]) out.push(`<rect x="${(x + o + a[0]).toFixed(1)}" y="${(r * tall + a[1]).toFixed(1)}" width="${(w - a[0] - a[2]).toFixed(1)}" height="${(tall - a[1] - a[3]).toFixed(1)}" rx="5" fill="rgb(${c})"/><rect x="${(x + o + a[0] + 3).toFixed(1)}" y="${((r + 0.62) * tall).toFixed(1)}" width="${(w * (0.3 + roll() * 0.5)).toFixed(1)}" height="${(tall * 0.22).toFixed(1)}" rx="5" fill="#000" opacity="${(0.04 + roll() * 0.1).toFixed(2)}"/>`); });
  }
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${joint}"/>${out.join("")}</svg>`)).png().toBuffer();
}
const DRY = await courses([[204, 174, 128], [214, 188, 146], [190, 158, 114], [200, 174, 134], [178, 146, 104]], "#8f7855"), STAINED = await courses([[128, 104, 76], [140, 116, 86], [112, 92, 68], [122, 102, 78]], "#5f4f3a");

function draw(far) {
  const k = masonry(), [dry, stained] = far ? [] : [DRY, STAINED].map((p) => k.addPicture(p, "stone", false)), { s: shape } = k, at = (s, w, z) => [s - MID, z - BASE, -(beside(s) + w)];
  /** A flat face that looks away from a spot. */
  const face = (m, points, from) => {
    const n = cross(sub(points[1], points[0]), sub(points[2], points[0])), list = dot(n, sub(points[0], from)) < 0 ? points.toReversed() : points;
    for (let i = 1; i + 1 < list.length; i++) shape.tri(m, list[0], list[i], list[i + 1]);
  };
  const middle = (points) => points.reduce((a, p) => plus(a, p, 1 / points.length), [0, 0, 0]);
  /** A block from ranges along the bridge, across it and up. */
  const block = (m, s0, s1, w0, w1, z0, z1) => prism(m, [[s0, w0], [s1, w0], [s1, w1], [s0, w1]].map(([s, w]) => [at(s, w, z0), at(s, w, z1)]));
  /** Joins two outlines that have the same number of corners: `pairs` lists each corner on the first and on the second. */
  const prism = (m, pairs, ends = true) => {
    const a = pairs.map((p) => p[0]), b = pairs.map((p) => p[1]), c = middle([...a, ...b]);
    pairs.forEach((p, i) => { const q = pairs[(i + 1) % pairs.length]; face(m, [p[0], q[0], q[1], p[1]], c); });
    if (ends) { face(m, a, c); face(m, b, c); }
  };
  /** Carries an outline of [across, height over a line] corners along the bridge. */
  const run = (m, stops, outline, line) => { for (let i = 0; i + 1 < stops.length; i++) prism(m, outline.map(([w, z]) => [stops[i], stops[i + 1]].map((s) => at(s, w, line(s) + z))), !i || i + 2 === stops.length); };
  const steps = (a, b, d = 5) => { const n = max(1, Math.round((b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
  const strip = (w0, w1, z0, z1) => [[w0, z0], [w1, z0], [w1, z1], [w0, z1]];
  /** A round bar between two points. */
  const rod = (m, a, b, r, n = 8) => {
    const d = unit(sub(b, a)), u = unit(cross(d, abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), v = cross(u, d), ring = (p) => Array.from({ length: n }, (_, i) => plus(plus(p, u, r * cos((i / n) * 2 * PI)), v, r * sin((i / n) * 2 * PI)));
    const [p, q] = [ring(a), ring(b)];
    prism(m, p.map((x, i) => [x, q[i]]));
  };
  const bar = (m, a, b, w, h = w) => shape.bar(m, a, b, w, h);
  const bothSides = (f) => [-1, 1].forEach(f);

  // ---------- The road, its sidewalks and what carries them ----------
  const inner = steps(S0, N0), all = [-2, ...steps(0, LONG), LONG + 2];
  run(ROAD, all, [[-3.05, -0.32], [3.05, -0.32], [3.05, -0.05], [0, 0.03], [-3.05, -0.05]], deck);
  bothSides((e) => {
    run(KERB, all, strip(e * 3.05, e * 3.2, -0.3, 0.12), deck);
    run(WALK, inner, strip(e * 3.2, e * 4.66, -0.2, 0.15), deck);
  });
  if (!far) for (let s = 2; s < LONG - 4; s += 4.33) run(LINE, [s, s + 1.33], strip(-0.05, 0.05, 0.02, 0.045), deck);
  bothSides((e) => {
    // A girder of riveted plate on each side is also the parapet.
    const plate = strip(e * (SIDE - 0.03), e * (SIDE + 0.03), -DEEP, 0);
    run(GREEN, inner, plate, rail);
    run(DARK, inner, strip(e * (SIDE - 0.23), e * (SIDE + 0.23), -0.05, 0.02), rail);
    run(DARK, inner, strip(e * (SIDE - 0.25), e * (SIDE + 0.25), -DEEP - 0.03, -DEEP + 0.05), rail);
    if (far) return;
    // Angle irons along the top and the foot of the plate.
    for (const [a, b] of [[-0.19, -0.05], [-DEEP + 0.05, -DEEP + 0.19]]) run(PALE, inner, strip(e * (SIDE - 0.05), e * (SIDE + 0.05), a, b), rail);
    // A stiffener every third of a panel, and a heavier one under each hanger.
    const N = 34, from = FIRST - 7 * 5;
    for (let i = 0; i < 122; i++) {
      const s = from + (i * 5) / 3, main = i % 3 === 0, h = main ? 0.11 : 0.05, out = main ? 0.19 : 0.13;
      if (s < S0 + 0.3 || s > N0 - 0.3 || TOWERS.some((t) => abs(t.s - s) < 0.9)) continue;
      const z = rail(s);
      block(main ? DARK : GREEN, s - h, s + h, e * (SIDE + 0.03), e * (SIDE + out), z - DEEP + 0.05, z - 0.05);
      block(GREEN, s - 0.04, s + 0.04, e * (SIDE - out), e * (SIDE - 0.03), deck(s) + 0.15, z - 0.05);
      // A small foot below it.
      block(DARK, s - 0.13, s + 0.13, e * (SIDE + 0.03), e * (SIDE + 0.27), z - DEEP - 0.09, z - DEEP - 0.03);
    }
  });
  // Cross beams under each pair of hangers, and the beams along the bridge that rest on them.
  for (let s = FIRST - 35; s < N0; s += 5) if (s > S0 + 0.5) {
    const z = rail(s) - DEEP + 0.12, top = deck(s) - 0.62;
    block(GREEN, s - 0.03, s + 0.03, -SIDE + 0.05, SIDE - 0.05, z, top);
    if (!far) { block(DARK, s - 0.16, s + 0.16, -SIDE + 0.05, SIDE - 0.05, z - 0.05, z); block(DARK, s - 0.16, s + 0.16, -SIDE + 0.05, SIDE - 0.05, top, top + 0.05); }
  }
  for (const w of far ? [] : [-3.6, -1.8, 0, 1.8, 3.6]) run(DARK, inner, strip(w - 0.07, w + 0.07, -0.6, -0.31), deck);

  // ---------- Cables ----------
  bothSides((e) => {
    const line = [];
    for (const t of TOWERS) {
      const foot = t.out < 0 ? [9.8, 26] : [234.4, 26.05], top = [t.s + t.out * 1.15, 44.12];
      rod(CABLE, at(foot[0], e * SIDE, foot[1]), at(top[0], e * SIDE, top[1]), 0.15);
      if (!far) for (let i = 1; i < 9; i++) { const f = i / 9, s = foot[0] + (top[0] - foot[0]) * f, z = foot[1] + (top[1] - foot[1]) * f, d = unit(sub(at(...[top[0], e * SIDE, top[1]]), at(foot[0], e * SIDE, foot[1]))), p = at(s, e * SIDE, z); rod(CABLE, plus(p, d, -0.16), plus(p, d, 0.16), 0.2); }
      // The block of masonry that hides the anchor.
      block(CAP, foot[0] - 1.3, foot[0] + 1.3, e * SIDE - 0.42, e * SIDE + 0.42, foot[1] - 0.4, foot[1] + 0.85);
    }
    line.push([TOWERS[0].s + 1.15, 44.12], ...SAG.map((z, i) => [FIRST + i * 5, z]), [TOWERS[1].s - 1.15, 44.12]);
    for (let i = 0; i + 1 < line.length; i++) rod(CABLE, at(line[i][0], e * SIDE, line[i][1]), at(line[i + 1][0], e * SIDE, line[i + 1][1]), 0.15);
    SAG.forEach((z, i) => {
      const s = FIRST + i * 5, foot = rail(s) + 0.42, a = line[i], b = line[i + 2], d = unit(sub(at(b[0], 0, b[1]), at(a[0], 0, a[1]))), p = at(s, e * SIDE, z);
      if (foot < z - 0.35) rod(GREY, at(s, e * SIDE, foot - 0.1), at(s, e * SIDE, z - 0.3), far ? 0.05 : 0.028, far ? 4 : 6);
      if (far) return;
      // The clamp has two flanges and a lug that the hanger is pinned to.
      rod(CABLE, plus(p, d, -0.3), plus(p, d, 0.3), 0.2); for (const c of [-0.3, 0, 0.3]) rod(CABLE, plus(p, d, c - 0.035), plus(p, d, c + 0.035), 0.27);
      if (z - 0.6 > foot) block(CABLE, s - 0.13, s + 0.13, e * SIDE - 0.11, e * SIDE + 0.11, z - 0.62, z - 0.16);
      // Its foot stands on the girder.
      if (z - 0.4 > foot) { block(DARK, s - 0.17, s + 0.17, e * SIDE - 0.17, e * SIDE + 0.17, foot - 0.2, foot + 0.1); for (const c of [-0.1, 0.1]) block(DARK, s + c - 0.03, s + c + 0.03, e * SIDE - 0.1, e * SIDE + 0.1, rail(s), foot - 0.2); }
    });
  });

  // ---------- Towers ----------
  const IN = 0.31, HALF = 0.78, PIER = 5.12;
  for (const t of TOWERS) {
    const { s, out } = t, o = (a, b) => (out > 0 ? [s + a, s + b] : [s - b, s - a]);
    bothSides((e) => {
      const w0 = SIDE - IN, w1 = SIDE + IN, low = 25.5, top = 43.3, wide = (z) => HALF - 0.05 * ((z - low) / (top - low));
      // Each leg is a box of riveted plates. The plates that look up and down the river have three rows of slots.
      for (const [w, dir] of [[e * w1, e], [e * w0, -e]]) {
        const f = { at: (u, y, d = 0) => at(s - dir * u * (wide(y + BASE) / HALF), w + dir * d, y + BASE) }, holes = [];
        for (let i = 0; i < 8 && !far; i++) for (const c of [-0.36, 0, 0.36]) holes.push({ u0: c - 0.085, u1: c + 0.085, y0: 27.95 + i * 1.92 - BASE, y1: 29.2 + i * 1.92 - BASE, deep: 0.14, side: DARK, fill: (h, d) => k.pane("metal #101a15", f, h.u0, h.u1, h.y0, h.y1, d) });
        k.wall(GREEN, f, -HALF, HALF, low - BASE, top - BASE, 0, holes);
        // The cover plates between the slots.
        if (!far) for (const c of [-0.68, 0.68]) k.block(PALE, f, c - 0.1, c + 0.1, low - BASE, top - BASE, 0, 0.025);
      }
      for (const c of [-1, 1]) face(GREEN, [at(s + c * wide(low), e * w0, low), at(s + c * wide(low), e * w1, low), at(s + c * wide(top), e * w1, top), at(s + c * wide(top), e * w0, top)], at(s, e * SIDE, 35));
      if (!far) for (const c of [-1, 1]) for (const w of [w0 + 0.06, w1 - 0.06]) prism(PALE, [low, top].map((z) => [[0, -0.06], [0.025, -0.06], [0.025, 0.06], [0, 0.06]].map(([a, b]) => at(s + c * (wide(z) + a), e * (w + b), z))).reduce((a, b) => a.map((p, i) => [p, b[i]])));
      // It stands on a rocker shaped like a fan, on the cap of its pier.
      prism(DARK, [[-0.74, 25.75], [0.74, 25.75], [0.2, 25.2], [-0.2, 25.2]].map(([a, z]) => [at(s + a, e * (w0 - 0.04), z), at(s + a, e * (w1 + 0.04), z)]));
      prism(DARK, [[-0.2, 25.2], [0.2, 25.2], [0.55, 24.95], [-0.55, 24.95]].map(([a, z]) => [at(s + a, e * w0, z), at(s + a, e * w1, z)]));
      if (!far) for (const a of [-0.42, -0.14, 0.14, 0.42]) prism(GREEN, [[a * 0.35 - 0.03, 25.25], [a * 0.35 + 0.03, 25.25], [a + 0.03, 24.97], [a - 0.03, 24.97]].map(([c, z]) => [at(s + c, e * (w1 - 0.02), z), at(s + c, e * (w1 + 0.12), z)]));
      block(DARK, s - 0.7, s + 0.7, e * (w0 - 0.12), e * (w1 + 0.12), 24.82, 24.96);
      // The head spreads out under the platform.
      prism(GREEN, [[-0.73, 43.1], [0.73, 43.1], [1.55, 43.8], [1.55, 43.95], [-1.55, 43.95], [-1.55, 43.8]].map(([a, z]) => [at(s + a, e * (w0 - 0.02), z), at(s + a, e * (w1 + 0.02), z)]));
      block(DARK, s - 1.75, s + 1.75, e * (SIDE - 1), e * (SIDE + 1.24), 43.95, 44.02);
      // The saddle that carries the cable over.
      const hump = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 2 - 1; return [a * 1.3, 44.1 + 0.42 * (1 - a * a)]; });
      prism(CABLE, [...hump, [1.3, 44.02], [-1.3, 44.02]].map(([a, z]) => [at(s + a, e * (SIDE - 0.2), z), at(s + a, e * (SIDE + 0.2), z)]));
      if (!far) for (const c of [-0.24, 0.24]) prism(DARK, [...hump.map(([a, z]) => [a * 0.92, z - 0.1]), [1.35, 44.02], [-1.35, 44.02]].map(([a, z]) => [at(s + a, e * (SIDE + c) - 0.03, z), at(s + a, e * (SIDE + c) + 0.03, z)]));

      // A round pier of small limestone blocks under each leg. The river stains its foot.
      const c = at(s, e * PIER, BASE), ring = (m, list) => k.turned(m, c[0], -c[2], list.map(([r, z]) => [r, z - BASE]), far ? 14 : 32);
      // The blocks go around in three copies of their picture.
      const blocks = (id, m, list) => {
        if (far) return ring(m, list);
        const n = 36, whole = 3.35 * 3; for (let i = 0; i + 1 < list.length; i++) { const [[r0, z0], [r1, z1]] = [list[i], list[i + 1]], f = { at: (a, y) => { const g = (a / whole) * 2 * PI, r = r0 + ((r1 - r0) * (y + BASE - z0)) / (z1 - z0); return [c[0] + r * cos(g), y, c[2] - r * sin(g)]; } }; for (let j = 0; j < n; j++) { const [a, b] = [(whole * j) / n, (whole * (j + 1)) / n]; k.picture(id, f, [0, 0], 0, [[a, z0 - BASE], [b, z0 - BASE], [b, z1 - BASE], [a, z1 - BASE]], [3.35, 2.2]); } }
      };
      blocks(stained, WET, [[2.45, 9.5], [2.45, 12.75], [2.1, 12.8], [2.1, 14.1], [2, 14.2], [1.84, 14.25], [1.84, 15.7], [1.76, 15.8], [1.62, 15.85], [1.62, 16.6]]);
      blocks(dry, STONE, [[1.62, 16.6], [1.6, 24.05]]);
      ring(CAP, [[1.6, 24.05], [1.74, 24.2], [1.74, 24.72], [1.66, 24.82]]);
    });
    // The beam on top, and the platform with its railing.
    for (const a of [-0.7, 0.7]) { block(GREEN, s + a - 0.04, s + a + 0.04, -SIDE + 0.3, SIDE - 0.3, 43.05, 43.92); if (!far) for (const z of [43.05, 43.86]) block(PALE, s + a - 0.09, s + a + 0.09, -SIDE + 0.3, SIDE - 0.3, z, z + 0.06); }
    block(DARK, s - 0.8, s + 0.8, -SIDE + 1, SIDE - 1, 43.95, 44.02); block(DARK, s - 0.66, s + 0.66, -SIDE + 0.3, SIDE - 0.3, 43.05, 43.1);
    const railing = (corners, z, high, close = true) => {
      const n = corners.length;
      corners.forEach(([a, w], i) => {
        if (!close && i === n - 1) return;
        const [b, x] = corners[(i + 1) % n], many = max(1, Math.round(hypot(b - a, x - w) / 1.5));
        for (const h of [high / 2, high]) bar(GREY, at(a, w, z + h), at(b, x, z + h), 0.035);
        for (let j = 0; j <= many; j++) { const q = j / many, p = [a + (b - a) * q, w + (x - w) * q]; bar(GREY, at(...p, z), at(...p, z + high), 0.035); }
      });
    };
    if (!far) railing([[s - 1.7, -SIDE - 1.2], [s + 1.7, -SIDE - 1.2], [s + 1.7, -SIDE + 1], [s + 0.78, -SIDE + 1], [s + 0.78, SIDE - 1], [s + 1.7, SIDE - 1], [s + 1.7, SIDE + 1.2], [s - 1.7, SIDE + 1.2], [s - 1.7, SIDE - 1], [s - 0.78, SIDE - 1], [s - 0.78, -SIDE + 1], [s - 1.7, -SIDE + 1]], 44.02, 1);

    // The beam halfway up, with rounded corners below it.
    const f = (a) => (w, z) => at(s + a, w, z), inside = SIDE - IN;
    for (const a of [-0.66, 0.66]) {
      block(GREEN, s + a - 0.04, s + a + 0.04, -inside, inside, 34.3, 35.2);
      if (!far) for (const z of [34.3, 35.14]) block(PALE, s + a - 0.1, s + a + 0.1, -inside, inside, z, z + 0.06);
      bothSides((e) => {
        const q = f(a - 0.04), p = f(a + 0.04), curve = Array.from({ length: 9 }, (_, i) => { const g = (i / 8) * (PI / 2); return [e * (inside - 1.05 + 1.05 * sin(g)), 33.1 + 1.2 * cos(g)]; });
        for (let i = 0; i < 8; i++) prism(GREEN, [curve[i], curve[i + 1], [e * inside, 34.3]].map((c) => [q(...c), p(...c)]));
      });
      // Corner plates of the four openings above it.
      if (!far) for (const w of [-2.36, 0, 2.36]) for (const e of [-1, 1]) for (const [z, up] of [[43.05, -1], [35.2, 1]]) prism(GREEN, [[w + e * 0.14, z], [w + e * 0.72, z], [w + e * 0.14, z + up * 0.62]].map((c) => [f(a - 0.03)(...c), f(a + 0.03)(...c)]));
      if (!far) for (const e of [-1, 1]) for (const [z, up] of [[43.05, -1], [35.2, 1]]) prism(GREEN, [[e * inside, z], [e * (inside - 0.62), z], [e * inside, z + up * 0.66]].map((c) => [f(a - 0.03)(...c), f(a + 0.03)(...c)]));
      for (const w of [-2.36, 0, 2.36]) block(GREEN, s + a - 0.05, s + a + 0.05, w - 0.15, w + 0.15, 35.2, 43.05);
    }
    block(DARK, s - 0.62, s + 0.62, -inside, inside, 34.3, 34.36); block(DARK, s - 0.62, s + 0.62, -inside, inside, 35.12, 35.18);
    // The posts between the beams are held together by a zigzag of flat bars.
    if (!far) for (const w of [-2.36, 0, 2.36]) for (const e of [-0.12, 0.12]) for (let i = 0; i < 16; i++) { const z = 35.3 + i * 0.48, a = i % 2 ? 0.62 : -0.62; bar(GREEN, at(s + a, w + e, z), at(s - a, w + e, z + 0.48), 0.05, 0.03); }

    // A walkway hangs on the shore side of that beam, over half of its width, with a caged ladder up to it.
    if (!far) {
      const [a0, a1] = o(0.72, 1.95), [w0, w1] = out > 0 ? [-SIDE, 0.35] : [-0.35, SIDE], leg = out > 0 ? -1 : 1, edge = out > 0 ? a1 : a0, near = out > 0 ? a0 : a1;
      block(GREY, a0, a1, w0, w1, 35.3, 35.38);
      railing([[near, w0], [edge, w0], [edge, w1], [near, w1]], 35.38, 1, false);
      for (const w of [w0 + 0.1, (w0 + w1) / 2, w1 - 0.1]) bar(GREEN, at(near, w, 34.6), at(edge, w, 35.28), 0.07);
      const ls = s + out * 1.12, foot = rail(s) + 0.1, lw = leg * (SIDE - 0.05);
      for (const e of [-0.22, 0.22]) bar(GREY, at(ls, lw + e, foot), at(ls, lw + e, 36.4), 0.045);
      for (let z = foot + 0.2; z < 36.2; z += 0.3) bar(GREY, at(ls, lw - 0.22, z), at(ls, lw + 0.22, z), 0.028);
      const cage = (z) => Array.from({ length: 7 }, (_, i) => { const g = (i / 6) * PI; return at(ls + out * 0.7 * sin(g), lw - 0.35 * cos(g), z); });
      for (let z = foot + 2.4; z < 36.4; z += 1.15) { const c = cage(z); for (let i = 0; i < 6; i++) bar(GREY, c[i], c[i + 1], 0.03); }
      const [c, d] = [cage(foot + 2.4), cage(36.2)]; for (const i of [1, 3, 5]) bar(GREY, c[i], d[i], 0.025);
    }
    // The two piers are tied together under the road.
    block(BEAM, s - 0.7, s + 0.7, -PIER + 1.2, PIER - 1.2, 22.9, 24.2);
    // Work platforms of steel hang beside the piers.
    if (!far) for (const [a0, a1, whole] of [[...o(2, 3.55), true], [...o(-2.95, -1.7), false]]) for (const [w0, w1] of whole ? [[-6.5, 6.5]] : [[-6.5, -4.4], [4.4, 6.5]]) {
      block(DARK, a0, a1, w0, w1, 23.62, 23.7);
      const many = Math.round((w1 - w0) / 1.6);
      for (const a of [a0, a1]) {
        for (const z of [23.7, 24.8]) bar(GREEN, at(a, w0, z), at(a, w1, z), 0.09);
        for (let i = 0; i <= many; i++) { const w = w0 + ((w1 - w0) * i) / many; bar(GREEN, at(a, w, 23.7), at(a, w, abs(w) < 4.6 ? 25.6 : 24.8), 0.08); if (i < many) bar(GREEN, at(a, w, i % 2 ? 24.8 : 23.7), at(a, w + (w1 - w0) / many, i % 2 ? 23.7 : 24.8), 0.06); }
      }
      for (const w of [w0, w1]) for (const z of [23.7, 24.8]) bar(GREEN, at(a0, w, z), at(a1, w, z), 0.09);
    }
  }

  // ---------- The two abutments ----------
  // Outlines as [along, to the left of the map's line], with the height of the ground around each.
  for (const { plan, foot } of [
    { foot: 17.5, plan: [[-2, 9.2], [10, 9.2], [10, 7.9], [S0, 7.9], [S0, -9.8], [10, -9.8], [10, -11.2], [-2, -11.2]] },
    { foot: 16.8, plan: [[N0, 11.2], [235.2, 11.2], [235.2, 8.9], [240.6, 8.9], [240.6, -9], [235.2, -9], [235.2, -11.3], [N0, -11.3]] },
  ]) {
    const q = plan.map(([s, t]) => [s, t - beside(s)]), mid = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length], [0, 0]), road = (s) => min(deck(s), 26.4);
    q.forEach(([s, w], i) => {
      const [a, b] = q[(i + 1) % q.length], l = hypot(a - s, b - w), side = [(b - w) / l, -(a - s) / l], sign = (side[0] * ((s + a) / 2 - mid[0]) + side[1] * ((w + b) / 2 - mid[1])) < 0 ? -1 : 1, n = [side[0] * sign, side[1] * sign];
      const shore = abs(s - a) < 0.1 && (s < 0 || s > 240), river = abs(s - a) < 0.1 && (s === S0 || s === N0);
      // Toward the town and over the river the wall is open where the road goes through.
      const parts = shore ? [] : river ? [[[s, w], [a, (w > 0 ? 1 : -1) * 4.95]], [[s, (w > 0 ? -1 : 1) * 4.95], [a, b]]] : [[[s, w], [a, b]]];
      if (!shore) face(STONE, [at(s, w, foot), at(a, b, foot), at(a, b, road(a) + (river ? -0.36 : 0.1)), at(s, w, road(s) + (river ? -0.36 : 0.1))], at(mid[0], mid[1], 22));
      for (const [c, d] of parts) {
        const len = hypot(d[0] - c[0], d[1] - c[1]); if (len < 0.4) continue;
        const wall = (m, t0, t1, z0, z1) => prism(m, [[c, t1], [d, t1], [d, -t0], [c, -t0]].map(([p, r]) => [at(p[0] + n[0] * r, p[1] + n[1] * r, road(p[0]) + z0), at(p[0] + n[0] * r, p[1] + n[1] * r, road(p[0]) + z1)]));
        wall(WALL, 0.42, 0.02, river ? -0.4 : 0.05, 0.9); wall(CAP, 0.48, 0.1, 0.9, 1.05); wall(CAP, 0.1, 0.12, -0.18, 0.05);
      }
    });
    // The paving, on both sides of the road.
    const [a, b] = [min(...q.map((p) => p[0])), max(...q.map((p) => p[0]))], cuts = [...new Set([a, 0, 10, S0, N0, 235.2, LONG, b].filter((v) => v >= a && v <= b))].sort((x, y) => x - y);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [c, d] = [cuts[i], cuts[i + 1]], m = (c + d) / 2, ends = q.flatMap((p, j) => { const r = q[(j + 1) % q.length]; return abs(p[0] - r[0]) > 1 && m > min(p[0], r[0]) && m < max(p[0], r[0]) ? [p[1]] : []; });
      const high = a > 0 ? 0.27 : 0.2, [e, g] = [c < 0 ? -2 : c, d > LONG ? LONG + 2 : d];
      bothSides((side) => run(WALK, steps(e, g, 4), strip(side * 3.2, side * 4.7, -0.25, 0.15), deck));
      for (const [w0, w1] of [[min(...ends) + 0.3, -4.7], [4.7, max(...ends) - 0.3]]) run(WALK, steps(max(c, 0), min(d, LONG), 4), strip(w0, w1, -0.25, high), deck);
    }
  }
  // The green cabinet beside the cable on the south bank.
  block(PALE, 13.6, 15.5, 3.85, 4.5, deck(14.5) + 0.12, deck(14.5) + 1.6); block(DARK, 13.5, 15.6, 3.78, 4.57, deck(14.5) + 1.6, deck(14.5) + 1.68);

  // ---------- Signs for boats, and lamps ----------
  const RED = "paint #c33a33", WHITE = "paint #e9e8e2", YELLOW = "paint #d9a521";
  const board = (s, e) => { const z = rail(s) - 1.35, x = (m, a, b, d) => block(m, s - 0.82, s + 0.82, e * (SIDE + 0.2), e * (SIDE + d), z + a, z + b); x(RED, -0.6, 0.6, 0.24); x(WHITE, -0.19, 0.19, 0.255); };
  board(200.6, -1); board(200.6, 1); board(35.5, -1);
  { const s = 122.1, z = rail(s) - 1.32, r = 0.66; prism(YELLOW, [[0, -r], [r * 0.72, 0], [0, r], [-r * 0.72, 0]].map(([a, b]) => [at(s + a, -(SIDE + 0.2), z + b), at(s + a, -(SIDE + 0.25), z + b)])); }
  // Only the lamps that the scan has.
  for (const [s, e] of [[22.9, -1], [84.3, -1], [160.5, 1], [206.2, -1]]) {
    const w = e * (SIDE + 0.3), z = rail(s), top = deck(s) + 6.6, arc = Array.from({ length: 6 }, (_, i) => { const a = (i / 5) * (PI / 2); return at(s, w - e * 0.95 * (1 - cos(a)), top - 0.5 + 0.75 * sin(a)); });
    rod(GREY, at(s, w, z - 1.2), arc[0], 0.06); block(DARK, s - 0.08, s + 0.08, w - 0.08, w + 0.16 * e, z - 0.4, z - 0.2);
    for (let i = 0; i < 5; i++) rod(GREY, arc[i], arc[i + 1], 0.045);
    const head = [e * (SIDE - 0.75), e * (SIDE - 1.45)]; block("paint #cdb452", s - 0.13, s + 0.13, head[0], head[1], top + 0.2, top + 0.34); block("lamp #f3e6c0", s - 0.09, s + 0.09, head[0] - e * 0.1, head[1] + e * 0.08, top + 0.16, top + 0.2);
  }
  turnOnto(k, spot(MID), TURN);
  return k.save();
}

mkdirSync(folder, { recursive: true });
const files = ["pont-renaud-jean.glb", "pont-renaud-jean-far.glb"].map((f) => join(folder, f));
files.forEach((f, i) => writeFileSync(f, draw(i === 1)));
const six = (at) => at.map((n) => Math.round(n * 1e6) / 1e6), ID = "w254337705";
if (existsSync(join(PLACE, "bridges"))) console.log("This place has simple bridges too. Check that none of them draws this one again.");
await addLandmark(PLACE, files[0], {
  id: "pont-renaud-jean", name: "Pont Renaud Jean", building: ID, at: spot(MID), by: BY, open: true, plain: files[1],
  road: { height: HEIGHT, width: 9.2, ends: [six(spot(0, beside(0))), six(spot(LONG, beside(LONG)))], paved: true, along: [...DECK.map(([s]) => s).filter((s) => s >= 0 && s < LONG), LONG].map((s) => [...six(spot(s, beside(s))), Math.round((deck(s) - ZERO) * 100) / 100]) },
  credit: "IGN, LiDAR HD; OpenStreetMap contributors", source: "https://geoservices.ign.fr/lidarhd", license: "ODbL-1.0",
  notes: "Drawn in code by site/scripts/art/marmande-pont.mjs. Measured in IGN's laser scan (LiDAR HD, Licence Ouverte 2.0): the road every 5 m, both girders, both towers and their beams, the cables at every hanger, the anchor blocks, the parapets and four lamps. Read from photos, with sizes estimated: the slots, posts and zigzag bars of the towers, the rockers, clamps, stiffeners, railings, ladders, work platforms, colors and the signs for boats. A guess: the beams under the road, the line down its middle, and the piers below the water.",
}, console.log);
