// Landmarks of Valdivia, in code: the submarine O'Brien, Torreón Los Canelos, the roofs of the river market, the tower of Hotel Dreams, and the bridges Pedro de Valdivia and Calle-Calle.
// node site/scripts/art/valdivia.mjs OUT_FOLDER [places/cl/valdivia]
// With the place's folder it also puts the hotel and the bridges on the map. Then run: npm run roads -- places/cl/valdivia
// Outlines are OpenStreetMap's. Shapes and colors come from openly licensed photos, listed in places/cl/valdivia/SOURCES.md. Heights are estimated.
import { mkdirSync, writeFileSync } from "node:fs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { along, glb, mix, round, shape } from "./tools.mjs";

const [out, folder] = process.argv.slice(2), SOURCE = "https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/valdivia.mjs";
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

/** Saves a model, and puts it on the map when the place's folder is given. */
async function add(file, s, o, plain) {
  writeFileSync(`${out}/${file}.glb`, glb(s));
  if (plain) writeFileSync(`${out}/${file}-plain.glb`, glb(plain));
  if (folder) await addLandmark(folder, `${out}/${file}.glb`, { by: "luisns", source: SOURCE, license: "MIT", ...(plain && { plain: `${out}/${file}-plain.glb` }), ...o }, console.log);
}

// Hotel Dreams: a slab whose river side leans back like two sails. White ribs run up it and stand free above the roof.
{
  const p = facing(151), white = "paint #e6e6df", glass = "glass #2f5f5a", dark = "glass #3a4a4c", steel = "metal #d9dad5", roof = 57, tip = 75.5, ribs = 5;
  // How far a rib has moved in and back at a height, from its foot to its tip.
  const lean = (u) => (u / tip) ** 2, front = (u) => 13 - 7 * lean(u), side = (k, f, u) => k * (1.7 + (f - 1.7) * (1 - 0.26 * lean(u)));
  const levels = [0, 7, 13, 16.6, 20.2, 23.8, 27.4, 31, 34.6, 38.2, 41.8, 45.4, 49, roof];
  const draw = (near) => {
    // The far version stands a little inside the near one, so its shadow doesn't show on the walls.
    const s = shape(), tuck = near ? 0 : 0.4, L = (u) => side(-1, 20, u) + tuck, R = (u) => side(1, 20, u) - tuck, f = (u) => front(u) - 1.5 - tuck, rows = near ? levels : [0, 13, 23.8, 34.6, 45.4, roof], back = -11 + tuck;
    for (let i = 0; i + 1 < rows.length; i++) {
      const [a, b] = [rows[i], rows[i + 1]];
      s.quad(glass, p(L(a), f(a), a), p(R(a), f(a), a), p(R(b), f(b), b), p(L(b), f(b), b));
      s.quad(white, p(L(a), back, a), p(L(a), f(a), a), p(L(b), f(b), b), p(L(b), back, b));
      s.quad(white, p(R(a), f(a), a), p(R(a), back, a), p(R(b), back, b), p(R(b), f(b), b));
      s.quad(white, p(R(a), back, a), p(L(a), back, a), p(L(b), back, b), p(R(b), back, b));
      if (!near) continue;
      // Windows on the side toward the city, in strips.
      s.quad(dark, p(R(b) - 1.5, back - 0.08, a + 1.1), p(L(b) + 1.5, back - 0.08, a + 1.1), p(L(b) + 1.5, back - 0.08, b - 0.5), p(R(b) - 1.5, back - 0.08, b - 0.5));
      // Balconies between the ribs, on the floors with rooms.
      if (i >= 2) for (const k of [-1, 1]) { s.bar(white, p(side(k, 2.2, a), front(a) - 0.8, a), p(side(k, 19.8, a), front(a) - 0.8, a), 1.4, 0.35); s.bar(steel, p(side(k, 2.2, a), front(a) - 0.15, a + 1.05), p(side(k, 19.8, a), front(a) - 0.15, a + 1.05), 0.08); }
    }
    if (!near) for (const u of [13, 20.2, 27.4, 34.6, 41.8, 49]) s.bar(white, p(L(u), front(u) - 0.9, u), p(R(u), front(u) - 0.9, u), 1.4, 0.8);
    s.quad(white, p(L(roof), f(roof), roof), p(R(roof), f(roof), roof), p(R(roof), back, roof), p(L(roof), back, roof));
    for (const k of [-1, 1]) {
      for (let i = 0; i < ribs; i++) {
        const at = mix(2, 20, i / (ribs - 1)), us = near ? [0, 10, 20, 30, 40, 50, roof, 63, 69, tip] : [0, 30, roof, tip];
        for (let j = 0; j + 1 < us.length; j++) s.bar(white, p(side(k, at, us[j]), front(us[j]), us[j]), p(side(k, at, us[j + 1]), front(us[j + 1]), us[j + 1]), near ? 0.8 : 1.1, near && us[j] >= 69 ? 0.9 : 1.4);
        if (near) s.bar(white, p(side(k, at, 66), front(66), 66), p(side(k, at, roof), front(roof) - 7, roof), 0.4);
      }
      for (const u of near ? [61, 65.5, 70] : [65.5]) s.bar(white, p(side(k, 2, u), front(u) - 0.3, u), p(side(k, 20, u), front(u) - 0.3, u), near ? 0.4 : 0.8);
    }
    // The canopy over the entrance.
    s.bar(white, p(-11, 18.5, 7.5), p(11, 18.5, 7.5), 11, 0.9);
    for (const at of [-9.5, -3.2, 3.2, 9.5]) s.bar(white, p(at, 22.5, 0), p(at, 22.5, 7.2), 0.6);
    return s;
  };
  await add("dreams", draw(true), { building: "w1054267102", name: "Hotel Dreams Pedro de Valdivia", at: [-39.811474, -73.246613], notes: "A simple shape, estimated from openly licensed photos. Its 75.5 m to the tips of the ribs is OpenStreetMap's height, and the roof at 57 m is their share in the photos. Google's Open Buildings 2.5D Temporal reads a roof of 48 m, so the real tips may be lower. The side toward the city isn't in the photos and is made up." }, draw(false));
}

// The bridges. Each is a girder that is deep over its two river piers and thin in the middle of its spans, between two thick piers near the banks.
/** `ends` are OpenStreetMap's, with the road's height above the map's zero. `s` runs from the first to the second, and `m` to the right. */
async function bridge(file, { ends, rise, piers, left, right, face, soffit, stone, water, walks, lamps, ...o }) {
  const s = shape(), KY = 111320, KX = KY * cos(rad(ends[0][0])), [A, B] = ends, dx = (B[1] - A[1]) * KX, dy = (B[0] - A[0]) * KY, long = Math.hypot(dx, dy), e = dx / long, n = dy / long;
  const road = (t) => mix(A[2], B[2], t / long) + rise * 4 * (t / long) * (1 - t / long), base = Math.round(road(long / 2) * 10) / 10;
  const p = (t, m, h) => { const k = t - long / 2; return [k * e + m * n, h - base, -(k * n - m * e)]; };
  // How far the girder reaches under the road.
  const [a, b, c, d] = piers, thin = 1.7, deep = 6.8, bow = (x) => thin + (deep - thin) * (1 - Math.min(1, x)) ** 2;
  const depth = (t) => (t <= a || t >= d ? 1.6 : t < b ? bow((b - t) / (b - a)) : t > c ? bow((t - c) / (d - c)) : bow(Math.min(t - b, c - t) / ((c - b) / 2)));
  const stops = [...new Set([0, a / 2, a, ...[[a, b], [b, c], [c, d]].flatMap(([x, y]) => Array.from({ length: 16 }, (_, i) => mix(x, y, (i + 1) / 16))), (d + long) / 2, long])];
  /** A long solid between two sides, from `top` down to `low`. */
  const run = (m, l, r, top, low, under = m) => {
    const rows = stops.map((t) => [p(t, l, low(t)), p(t, r, low(t)), p(t, r, top(t)), p(t, l, top(t))]);
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < 4; k++) s.quad(k ? m : under, rows[i][(k + 1) % 4], rows[i][k], rows[i + 1][k], rows[i + 1][(k + 1) % 4]);
    s.quad(m, ...rows[0]); s.quad(m, ...rows.at(-1).toReversed());
  };
  run(soffit, left + 0.3, right - 0.3, (t) => road(t) - 0.35, (t) => road(t) - 0.9);
  for (const [l, r] of [[left + 0.9, left + 1.7], [right - 1.7, right - 0.9]]) run(face, l, r, (t) => road(t) - 0.6, (t) => road(t) - depth(t), soffit);
  for (const [l, r] of walks) run("concrete #a9a79f", l, r, (t) => road(t) + 0.1, (t) => road(t) - 0.8);
  const block = (t, thick, l, r, top) => s.skin(stone, [water - 3, top].map((h) => [p(t - thick / 2, l, h), p(t - thick / 2, r, h), p(t + thick / 2, r, h), p(t + thick / 2, l, h)].toReversed()));
  for (const t of [a, d]) block(t, 4.5, left + 0.3, right - 0.3, road(t) - 0.6);
  for (const t of [b, c]) block(t, 6.5, left - 0.2, right + 0.2, road(t) - deep + 0.3);
  // Railings, with a post every 4 m, and lamps.
  for (const m of [left + 0.12, right - 0.12]) {
    for (let t = 1; t < long; t += 4) s.bar("metal #4a5356", p(t, m, road(t)), p(t, m, road(t) + 1.15), 0.1);
    for (const u of [0.4, 0.75, 1.12]) for (let i = 0; i + 1 < stops.length; i++) s.bar("metal #4a5356", p(stops[i], m, road(stops[i]) + u), p(stops[i + 1], m, road(stops[i + 1]) + u), 0.08);
  }
  for (let t = 14; t < long; t += 28) for (const m of lamps) { const h = road(t), k = m > 0 ? -1 : 1; s.bar("metal #b9bdbb", p(t, m, h), p(t, m, h + 8.5), 0.16); s.bar("metal #b9bdbb", p(t, m, h + 8.5), p(t, m + k * 1.8, h + 8.8), 0.12); s.bar("lamp #ffe2ad", p(t, m + k * 1.4, h + 8.72), p(t, m + k * 2.1, h + 8.82), 0.3, 0.14); }
  const six = (v) => Math.round(v * 1e6) / 1e6, spot = (t) => [six(mix(A[0], B[0], t / long)), six(mix(A[1], B[1], t / long))];
  await add(file, s, { ...o, at: spot(long / 2), road: { height: base, width: o.width, ends: [spot(0), spot(long)], along: Array.from({ length: 9 }, (_, i) => [...spot((i / 8) * long), Math.round(road((i / 8) * long) * 10) / 10]) } });
}
const guess = "The spots of the piers, the depths, the colors and the road's height over the water are estimated from openly licensed photos.";
const concrete = { face: "concrete #b7b1a2", soffit: "concrete #a39c8b", stone: "concrete #8f897b" };
await bridge("pedro", { ends: [[-39.811238, -73.25046, 16.85], [-39.8117886, -73.2474653, 19.6]], rise: 2.6, piers: [42, 102, 172, 226], left: -6, right: 6, walks: [[-6, -4.4], [4.4, 6]], lamps: [-5.7, 5.7], water: 8, width: 12, ...concrete, building: "w434943015", name: "Puente Pedro de Valdivia", notes: `The ends and the 12 m width are OpenStreetMap's. ${guess}` });
await bridge("calle-1", { ends: [[-39.8175496, -73.227932, 15.85], [-39.8188907, -73.229873, 17.95]], rise: 2.6, piers: [22, 78, 148, 202], left: -3.7, right: 4.9, walks: [[-3.7, -3.4], [3.3, 4.9]], lamps: [4.6], water: 7.2, width: 7.4, face: "concrete #d3d1c8", soffit: "concrete #b5b2a8", stone: "concrete #958f82", building: "w38063073", name: "Puente Calle-Calle 1", notes: `The bridge of 1945. Its ends are OpenStreetMap's. ${guess}` });
await bridge("calle-2", { ends: [[-39.818972, -73.2298, 17.95], [-39.8175924, -73.2278634, 15.65]], rise: 2.7, piers: [23, 78, 148, 203], left: -3.7, right: 4.9, walks: [[-3.7, -3.4], [3.3, 4.9]], lamps: [4.6], water: 7.2, width: 7.4, face: "metal #7f97ae", soffit: "metal #c9ced0", stone: "concrete #958f82", building: "w103424341", name: "Puente Calle-Calle 2", notes: `The steel and concrete bridge of 1997, beside the older one. Its ends are OpenStreetMap's. ${guess}` });
