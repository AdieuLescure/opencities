// A stone house with a porch, a terrace and a pond in the hills north of Marmande, from the outside. Never draw the inside of a home.
//   BY=your-github-username node site/scripts/art/marmande-maison.mjs FOLDER [NAME ...]
// Roofs, walls and the ground come from the raw points of IGN's laser scan (LiDAR HD), paths from its aerial photo, and every detail from photos that the people who live there took and sent. Three models, because walkers stop at the highest point of a model: what stands on the ground, what hangs overhead, and the garden.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { ShapeUtils, Vector2 } from "three";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { lambert93 } from "../../../packages/opencities/src/builder/france.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { LAWN, packLow, SECTOR, unpackLow } from "../../../packages/opencities/src/engine/country-format.mjs";
import * as picture from "./house-pictures.mjs";
import { east, north, south, turnOnto, west } from "./marmande-tools.mjs";
import { masonry } from "./masonry.mjs";
import { join as blend, egg, mesh, rod } from "./sculpt.mjs";

const [folder, ...names] = process.argv.slice(2), BY = process.env.BY;
if (!folder || !BY) { console.error("Name a folder for the models, and set BY to your GitHub username"); process.exit(1); }
const PLACE = fileURLToPath(new URL("../../../places/fr/marmande", import.meta.url));
const { PI, abs, cos, floor, hypot, max, min, round, sin } = Math;

// u runs along the roof's ridge to the east and v to the north, in meters from this spot on France's own grid. Height 0 is the terrace, 109.87 m above the sea.
const ORIGIN = [479005, 6385205], TURN = 11.75, SEA = 109.87;
/** Where a spot of the plan is on the map. */
function spotOf(u, v) {
  const a = (TURN * PI) / 180, to = [ORIGIN[0] + u * cos(a) - v * sin(a), ORIGIN[1] + u * sin(a) + v * cos(a)]; let at = [44.53, 0.218];
  for (let i = 0; i < 6; i++) { const D = 1e-4, p = lambert93(...at), n = lambert93(at[0] + D, at[1]), e = lambert93(at[0], at[1] + D), A = (n[0] - p[0]) / D, B = (e[0] - p[0]) / D, C = (n[1] - p[1]) / D, E = (e[1] - p[1]) / D, x = to[0] - p[0], y = to[1] - p[1], d = A * E - B * C; at = [at[0] + (x * E - B * y) / d, at[1] + (A * y - C * x) / d]; }
  return at;
}
const json = (f) => JSON.parse(readFileSync(join(PLACE, f), "utf8")), CENTER = json("place.json").center, HILLS = json("scene.json").hills, drawn = groundFrom(HILLS, true);
/** Meters east and north of the map's center, and back again. */
const mapOf = (u, v) => { const [lat, lon] = spotOf(u, v), k = 111320; return [(lon - CENTER[1]) * k * cos((CENTER[0] * PI) / 180), (lat - CENTER[0]) * k]; };
const O = mapOf(0, 0), U = mapOf(10, 0).map((q, i) => (q - O[i]) / 10), V = mapOf(0, 10).map((q, i) => (q - O[i]) / 10), DET = U[0] * V[1] - U[1] * V[0];
const planOf = (x, n) => { const a = x - O[0], b = n - O[1]; return [(a * V[1] - b * V[0]) / DET, (U[0] * b - U[1] * a) / DET]; }, fast = (u, v) => [O[0] + u * U[0] + v * V[0], O[1] + u * U[1] + v * V[1]];
const heightAt = (x, n) => drawn([x * 2, n * 2]), FLOOR = heightAt(...fast(10.8, -5.5));
/** The drawn ground under a spot of the plan, counted from the terrace. */
const earth = (u, v) => heightAt(...fast(u, v)) - FLOOR;

const STONE = "block #ece4d2", RENDER = "plaster #e8dcc2", GREY = "plaster #a69c92", WHITE = "paint #fbf3e1", BOARDS = "paint #f3e9d6", CLAY = ["clay #b07257", "clay #bd8064", "clay #a06650", "clay #c59274", "clay #a97a66"], UNDER = "clay #7d4835", SHUTTER = "paint #323c4b", GROOVE = "paint #212935", GLASS = "glass #3c474d", BLACK = "metal #1d1e20", WOOD = "wood #dcbd8c", WOOD2 = "wood #c9a673", TIN = "metal #a9b0b3", RUST = "metal #a2555a", PALE = "metal #c9c2b8", COPING = "stone #e6d5ab", WATER = "paint #3b321b", BLUE = "paint #1119cf", SOIL = "soil #5b4a38", BARK = "bark #93826a", DARK = "planting #2c4526";
/** What each picture becomes from far away, and how large it is in meters. */
const LOOKS = {
  rubble: { m: STONE, size: [2.7, 1.8], png: () => picture.rubble(1024, 683, 2.7, 1.8, { colors: ["#f8eaca", "#f1e0ba", "#faf0d6", "#ead7ad", "#f5e7c7", "#eedcb5"], mortar: "#cdbc98", sizes: [[0.155, 60], [0.12, 160], [0.09, 500], [0.062, 1600], [0.038, 2600]], gap: 0.0085, seed: 4 }) },
  split: { m: "block #dccdab", size: [1.1, 0.55], png: () => picture.split(512, 256, ["#efd9a4", "#f2dfb0", "#e5cb92", "#f5e5bd"], 3) },
  dry: { m: "block #b5a583", size: [1.1, 0.55], png: () => picture.rubble(384, 192, 1.1, 0.55, { colors: ["#dcc79a", "#cdb78a", "#e8d7ae", "#bfab83"], mortar: "#5a4c36", sizes: [[0.06, 300], [0.045, 800], [0.028, 1200]], gap: 0.007, seed: 9 }) },
  planks: { m: "wood #82786b", size: [1.25, 1.25], png: () => picture.boards(256, 256, 6, ["#8d8478", "#7a7065", "#9c9284", "#857a6c"], 6) },
  upright: { m: "wood #96897a", size: [1, 1], png: () => picture.boards(256, 256, 7, ["#a59a8c", "#968a7b", "#b0a698", "#8c8070"], 8, { turn: true }) },
  deck: { m: "wood #7f7262", size: [0.62, 0.62], png: () => picture.decking(256, "#a08b6d", 2) },
  tiles: { m: "clay #bb8660", size: [0.64, 0.64], png: () => picture.diagonal(256, ["#b98a68", "#bf916f"], "#948a7c", 3) },
  gravel: { m: "gravel #b9ae99", size: [1.1, 1.1], png: () => picture.gravel(320, 32, ["#d0bf9d", "#bfae8d", "#dccdaf", "#ae9f82", "#c9b892"], 4) },
  green: { m: "planting #4a7a35", png: () => picture.leaves(256, 78, ["#4a7a34", "#5f9440", "#73a84e", "#3b672b"], { seed: 3 }) },
  lime: { m: "planting #a8ba3c", png: () => picture.leaves(192, 60, ["#b9c93f", "#a3b836", "#cbd655", "#8fa532"], { seed: 7, long: 0.2, wide: 0.09 }) },
  cane: { m: "planting #a79a62", png: () => picture.leaves(192, 85, ["#d2c083", "#b9ad62", "#e0d2a0", "#98994f"], { seed: 11, long: 0.24, wide: 0.028, twigs: "#a8935f" }) },
  flower: { m: "planting #5f7c35", png: () => picture.leaves(192, 66, ["#4a7a30", "#5f8c3a", "#3b6428"], { seed: 14, flowers: [["#e2622c", 9, 0.035, "#f0b43a"], ["#d8432f", 6, 0.03, "#e88a30"]] }) },
  frond: { m: "planting #2f5a33", png: () => picture.frond(384, 128, "#2d6638", "#5d9858") },
  zigzag: { m: "paint #eeedeb", size: [0.95, 1.55], png: () => picture.zigzag(320, 520) },
  stem: { m: "planting #76893f", png: () => picture.stem(32, 256, ["#7f9d45", "#93a94f", "#6d8f3c", "#b9aa68"], "#4a4630") },
  mat: { m: "cloth #6d6157", size: [0.8, 0.36], png: () => picture.mat(192, 128) },
  weave: { m: "dull #232325", size: [0.16, 0.16], png: () => picture.weave(128, "#2c2c2e", "#1b1b1d") },
};

/** Tools for one drawing. `far` is the light version, with the same walls and roofs in plain colors. */
async function kit(far, seed) {
  const k = masonry(), { s } = k, r = picture.dice(seed), ids = {}, P = (u, v, y) => [u, y, -v];
  const t = {
    k, s, far, r, P, id: (n) => ids[n],
    async use(...list) { if (!far) for (const n of list) ids[n] = k.addPicture(await LOOKS[n].png(), LOOKS[n].m.split(" ")[0], false); },
    /** A flat shape with a picture that starts at 0, 0 of its side. From far away it is a plain color. */
    skin(n, f, points, d = 0, holes = []) {
      const all = [points, ...holes].flat(), flat = (ring) => ring.map((p) => new Vector2(...p));
      for (const q of ShapeUtils.triangulateShape(flat(points), holes.map(flat))) if (far) s.tri(LOOKS[n].m, ...q.map((i) => f.at(...all[i], d))); else k.picture(ids[n], f, [0, 0], d, q.map((i) => all[i]), LOOKS[n].size);
    },
    face: (n, f, a, b, y0, y1, d = 0) => t.skin(n, f, [[a, y0], [b, y0], [b, y1], [a, y1]], d),
    box: (m, u0, u1, v0, v1, y0, y1) => s.box(m, (u0 + u1) / 2, -(v0 + v1) / 2, u1 - u0, v1 - v0, y0, y1),
    /** A low wall with a picture on its four sides. */
    block(n, u0, u1, v0, v1, y0, y1) { t.face(n, south(v0), u0, u1, y0, y1); t.face(n, north(v1), -u1, -u0, y0, y1); t.face(n, east(u1), v0, v1, y0, y1); t.face(n, west(u0), -v1, -v0, y0, y1); },
    bar: (m, a, b, w, h) => s.bar(m, P(...a), P(...b), w, h),
    /** Something laid over the drawn ground, cut along the squares that the ground is drawn in, so it lies on it everywhere. `look` is a picture or a color. */
    lay(look, plan, lift) {
      const cell = (2 * HILLS.half) / (HILLS.across - 1) / (HILLS.fine?.across ?? 1), flat = plan.map((p) => fast(...p)), pts = flat.map((p) => new Vector2(...p));
      const clip = (ring, side) => ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length], a = side(p), b = side(q), out = a >= 0 ? [p] : []; if (a >= 0 !== b >= 0) { const w = a / (a - b); out.push([p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w]); } return out; });
      for (const tri of ShapeUtils.triangulateShape(pts, [])) {
        const ring = tri.map((i) => flat[i]), xs = ring.map((p) => p[0]), ns = ring.map((p) => p[1]), of = (v) => floor((v + HILLS.half) / cell);
        for (let i = of(min(...xs)); i <= of(max(...xs)); i++) for (let j = of(min(...ns)); j <= of(max(...ns)); j++) {
          const x0 = i * cell - HILLS.half, n0 = j * cell - HILLS.half; let q = ring;
          for (const side of [(p) => p[0] - x0, (p) => x0 + cell - p[0], (p) => p[1] - n0, (p) => n0 + cell - p[1]]) q = q.length ? clip(q, side) : q;
          if (q.length < 3) continue;
          for (const e of [1, -1]) {
            // Each square is two flat triangles that meet from its southwest to its northeast corner, or along the other diagonal.
            const half = clip(q, (p) => e * ((p[0] - x0) / cell + (n0 + cell - p[1]) / cell - 1)); if (half.length < 3) continue;
            const spots = half.map((p) => { const mid = half.reduce((a, b) => [a[0] + b[0] / half.length, a[1] + b[1] / half.length], [0, 0]), near = [p[0] + (mid[0] - p[0]) * 1e-4, p[1] + (mid[1] - p[1]) * 1e-4]; return [...planOf(...p), heightAt(...near) - FLOOR + lift]; });
            const up = spots.reduce((a, [u, v], n) => { const [b, c] = spots[(n + 1) % spots.length]; return a + u * c - b * v; }, 0) > 0 ? spots : spots.reverse();
            if (!far && LOOKS[look]) { let n = 0; const f = { at: () => { const [u, v, y] = up[n++ % up.length]; return P(u, v, y); } }; k.picture(ids[look], f, [0, 0], 0, up.map(([u, v]) => [u, v]), LOOKS[look].size); }
            else for (let n = 1; n + 1 < up.length; n++) s.tri(LOOKS[look]?.m ?? look, ...[up[0], up[n], up[n + 1]].map((p) => P(...p)));
          }
        }
      }
    },
    /** A flat card with a cut-out picture around a middle, tilted any way. */
    card(n, [u, v, y], size, turn, tilt, long = 1) { const a = [cos(turn), 0, -sin(turn)], b = [-sin(turn) * sin(tilt), cos(tilt), -cos(turn) * sin(tilt)], c = P(u, v, y), f = { at: (p, q) => c.map((w, i) => w + a[i] * p * size * long + b[i] * q * size) }; k.picture(ids[n], f, [0, 0], 0, [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], [1, 1]); },
    /** A round plant: a dark body with sprays of leaves standing out of it. */
    bush(n, [u, v, y], ru, rv, h, count, size, core = DARK, body = 0.8) {
      const rings = far ? 4 : 8, sides = far ? 6 : 15; if (core) s.skin(far ? LOOKS[n].m : core, Array.from({ length: rings }, (_, i) => { const a = -0.45 * PI + (0.93 * PI * i) / (rings - 1), q = max(0.02, cos(a)) * (far ? 1 : body); return Array.from({ length: sides }, (_, j) => { const b = (j / sides) * 2 * PI, w = 1 + (far ? 0 : 0.07) * (sin(j * 2.51 + i * 1.3) + sin(j * 1.26 - i * 2.1)); return P(u + ru * q * w * cos(b), v + rv * q * w * sin(b), y + h / 2 + (h / 2) * (far ? 1 : body) * sin(a)); }); }));
      if (!far) for (let i = 0; i < count; i++) { const a = r() * 2 * PI, e = Math.asin(min(1, r() * 1.8 - 0.8)), q = 0.72 + 0.26 * r(); t.card(n, [u + ru * q * cos(e) * cos(a), v + rv * q * cos(e) * sin(a), y + h / 2 + (h / 2) * q * sin(e)], size * (0.75 + 0.5 * r()), r() * 2 * PI, (r() - 0.5) * 2.2); }
    },
    /** A branch through several spots that gets thinner. */
    limb(m, spots, r0, r1) { const n = far ? 3 : 6; for (let i = 0; i + 1 < spots.length; i++) { const at = (j) => { const q = r0 + ((r1 - r0) * j) / (spots.length - 1), p = spots[j]; return Array.from({ length: n }, (_, a) => P(p[0] + q * cos((a / n) * 2 * PI), p[1] + q * sin((a / n) * 2 * PI), p[2])); }; s.skin(m, [at(i), at(i + 1)], { cap: i + 2 === spots.length }); } },
    /** Round roof tiles in rows that run down a slope. `low` and `high` are the height at the eave and the top. */
    tiled(u0, u1, v0, v1, low, high) {
      s.quad(far ? CLAY[0] : UNDER, ...(v1 > v0 ? [[u0, v0, low], [u1, v0, low], [u1, v1, high], [u0, v1, high]] : [[u1, v0, low], [u0, v0, low], [u0, v1, high], [u1, v1, high]]).map((p) => P(p[0], p[1], p[2] + (far ? 0.06 : 0))));
      if (far) return;
      const cols = round((u1 - u0) / 0.215), pitch = (u1 - u0) / cols, long = hypot(v1 - v0, high - low), rows = max(1, round(long / 0.42)), R = pitch * 0.4, A = 4;
      for (let c = 0; c <= cols; c++) for (let i = 0; i < rows; i++) {
        const m = CLAY[floor(r() * CLAY.length)], mid = min(u1 - R * 0.6, max(u0 + R * 0.6, u0 + c * pitch)), at = (w, j, q, up) => { const a = PI * (j / A); return P(mid - q * cos(a) * Math.sign(v1 - v0), v0 + (v1 - v0) * w, low + (high - low) * w + q * sin(a) * 0.9 + up); };
        for (let j = 0; j < A; j++) { const a = i / rows, b = (i + 1) / rows; s.quad(m, at(a, j, R, 0.03), at(a, j + 1, R, 0.03), at(b, j + 1, R * 0.84, 0.012), at(b, j, R * 0.84, 0.012)); if (i === 0) s.tri(UNDER, at(a, j, R, 0.03), at(a, j + 1, R, 0.03), P(mid, v0, low)); }
      }
    },
    /** A roof of corrugated sheet whose waves run down the slope. */
    sheet(m, u0, u1, v0, v1, low, high, wave = 0.18) { const n = far ? 1 : round((u1 - u0) / wave) * 4, at = (i) => u0 + ((u1 - u0) * i) / n, y = (i) => (far ? 0.02 : 0.022 * (1 + cos((i * PI) / 2))); for (let i = 0; i < n; i++) s.quad(m, P(at(i), v0, low + y(i)), P(at(i + 1), v0, low + y(i + 1)), P(at(i + 1), v1, high + y(i + 1)), P(at(i), v1, high + y(i))); },
  };
  return t;
}

// The house: its walls stand 20 cm inside the edge of the roof. Everything is measured, except how thick things are.
const W = { u0: -3.85, u1: 7.8, v0: -8.3, v1: 2.75 }, ROOF = { u0: -4.05, u1: 8, v0: -8.5, v1: 2.95, ridge: -3.05, top: 6.38, south: 4.03, north: 4.05 }, DOWN = -1.1;
const roofAt = (v) => (v < ROOF.ridge ? ROOF.south + ((v - ROOF.v0) / (ROOF.ridge - ROOF.v0)) * (ROOF.top - ROOF.south) : ROOF.north + ((ROOF.v1 - v) / (ROOF.v1 - ROOF.ridge)) * (ROOF.top - ROOF.north));
const DOOR = { v0: -6.55, v1: -5.15, y0: 0.14, y1: 2.25 }, SHED = { u0: -3.7, u1: 7.95, v0: 3.05, v1: 7.45 };
// The porch: from the house wall to the front beam, with its floor and its posts.
const PORCH = { u0: -3.95, u1: 8, v0: -10.9, v1: -8.3, floor: 0.1, posts: [-3.82, 0.15, 4, 7.85], low: 2.23, high: 2.69 }, ceiling = (v) => PORCH.low + ((v + 11) / 2.5) * (PORCH.high - PORCH.low) - 0.1;
// The pond, worked out from a photo once the spot it was taken from was known to within half a meter.
const POND = { u0: 9.35, u1: 10.95, v0: -1.2, v1: 0.88, rim: 0.24, top: 0.47 }, SCREEN = { u0: 9.06, u1: 13.35, v0: 2.7, v1: 2.9, top: 1.84 };

// ---------- What stands on the ground ----------
async function home(far) {
  const t = await kit(far, 21), { k, s, r, P } = t, E = east(W.u1);
  await t.use("rubble", "split", "dry", "deck", "tiles", "gravel", "green", "lime", "cane", "flower", "frond", "stem", "weave", "mat");
  // Walls. The laser gives all four sides, but photos show only the east one. The others stay plain.
  t.skin("rubble", E, [[W.v0, DOWN], [W.v1, DOWN], [W.v1, roofAt(W.v1)], [ROOF.ridge, ROOF.top], [W.v0, roofAt(W.v0)]], 0, [[[DOOR.v0, DOOR.y0], [DOOR.v0, DOOR.y1], [DOOR.v1, DOOR.y1], [DOOR.v1, DOOR.y0]]]);
  { const f = west(W.u0), g = south(W.v0), h = north(W.v1); k.pane(RENDER, f, -W.v1, -W.v0, DOWN, 4, 0); k.slab(RENDER, f, [[-W.v1, 4], [-W.v0, 4], [-W.v0, roofAt(W.v0)], [-ROOF.ridge, ROOF.top], [-W.v1, roofAt(W.v1)]], -0.05, 0); k.pane(RENDER, g, W.u0, W.u1, DOWN, 4.1, 0); k.pane(RENDER, h, -W.u1, -W.u0, DOWN, 4.15, 0); }
  // The roof, with its ridge and white boards under its edges.
  t.tiled(ROOF.u0, ROOF.u1, ROOF.v0, ROOF.ridge, ROOF.south, ROOF.top); t.tiled(ROOF.u0, ROOF.u1, ROOF.v1, ROOF.ridge, ROOF.north, ROOF.top);
  if (!far) { const n = 29; for (let i = 0; i < n; i++) { const a = ROOF.u0 + ((ROOF.u1 - ROOF.u0) * i) / n, b = a + (ROOF.u1 - ROOF.u0) / n, m = CLAY[floor(r() * 5)]; for (let j = 0; j < 5; j++) { const q = (u, w, e) => P(u, ROOF.ridge - e * cos((w / 5) * PI), ROOF.top + e * sin((w / 5) * PI) + 0.02); s.quad(m, q(a, j, 0.13), q(b, j, 0.11), q(b, j + 1, 0.11), q(a, j + 1, 0.13)); } } }
  for (const [v0, y0, v1, y1] of [[ROOF.v0, ROOF.south, ROOF.ridge, ROOF.top], [ROOF.ridge, ROOF.top, ROOF.v1, ROOF.north]]) { s.quad(WHITE, P(ROOF.u0, v0, y0 - 0.07), P(ROOF.u0, v1, y1 - 0.07), P(ROOF.u1, v1, y1 - 0.07), P(ROOF.u1, v0, y0 - 0.07)); for (const u of [ROOF.u0, ROOF.u1]) t.bar(WHITE, [u, v0, y0 - 0.06], [u, v1, y1 - 0.06], 0.03, 0.14); }
  for (const [v, y] of [[ROOF.v0, ROOF.south], [ROOF.v1, ROOF.north]]) t.box(WHITE, ROOF.u0, ROOF.u1, v - 0.02, v + 0.02, y - 0.14, y);
  t.box("metal #5d5a57", 4.15, 4.4, 0.35, 0.6, 4.8, 5.45);

  // The glazed door, deep in the wall, and its shutters.
  { const { v0, v1, y0, y1 } = DOOR, D = -0.34, mid = (v0 + v1) / 2;
    for (const [a, b, c, d] of [[E.at(v0, y0, 0), E.at(v0, y0, D), E.at(v0, y1, D), E.at(v0, y1, 0)], [E.at(v1, y0, D), E.at(v1, y0, 0), E.at(v1, y1, 0), E.at(v1, y1, D)], [E.at(v0, y1, D), E.at(v1, y1, D), E.at(v1, y1, 0), E.at(v0, y1, 0)]]) s.quad(GREY, a, b, c, d);
    k.block("clay #b9774f", E, v0 - 0.04, v1 + 0.04, 0.02, y0, D, 0.07);
    k.pane(GLASS, E, v0, v1, y0, y1, D + 0.02);
    for (const [a, b] of [[v0, mid], [mid, v1]]) {
      k.block(WHITE, E, a, b, y0, y0 + 0.62, D, D + 0.06); k.block(WHITE, E, a, b, y1 - 0.13, y1, D, D + 0.07); k.block(WHITE, E, a, a + 0.11, y0 + 0.62, y1 - 0.13, D, D + 0.07); k.block(WHITE, E, b - 0.11, b, y0 + 0.62, y1 - 0.13, D, D + 0.07);
      if (!far) { k.pane("paint #dcdad6", E, a + 0.11, b - 0.11, y0 + 0.14, y0 + 0.5, D + 0.062); for (let i = 0; i < 5; i++) { const q = a + 0.13 + i * 0.06 + (a === v0 ? 0 : 0.14); k.pane(i % 2 ? "cloth #8b867f" : "cloth #a19c95", E, q, q + 0.06, y0 + 0.62, y1 - 0.13, D + 0.024); } }
    }
    for (const [a, b, e] of [[v0 - 0.69, v0 - 0.02, 1], [v1 + 0.02, v1 + 0.69, -1]]) {
      k.block(SHUTTER, E, a, b, 0.1, 2.24, 0.03, 0.065); if (far) continue;
      for (let i = 1; i < 8; i++) k.block(GROOVE, E, a + ((b - a) * i) / 8 - 0.005, a + ((b - a) * i) / 8 + 0.005, 0.11, 2.23, 0.065, 0.0665);
      const edge = (y) => k.block(SHUTTER, E, a + 0.02, b - 0.02, y - 0.05, y + 0.05, 0.065, 0.09); edge(0.34); edge(1.2); edge(2.0);
      const near = e > 0 ? b - 0.08 : a + 0.08, off = e > 0 ? a + 0.08 : b - 0.08; for (const [y, z] of [[0.39, 1.15], [1.25, 1.95]]) { const l = hypot(near - off, z - y), h = [(-(z - y) / l) * 0.045, ((near - off) / l) * 0.045], q = [[off - h[0], y - h[1]], [near - h[0], z - h[1]], [near + h[0], z + h[1]], [off + h[0], y + h[1]]]; k.slab(SHUTTER, E, e > 0 ? q : q.reverse(), 0.065, 0.088); }
      for (const y of [0.34, 2.0]) k.block(BLACK, E, e > 0 ? b - 0.03 : a - 0.03, e > 0 ? b + 0.03 : a + 0.03, y - 0.03, y + 0.03, 0.02, 0.095);
    }
    if (!far) { const f = { at: (a, b, d = 0) => P(W.u1 + b, a, 0.15 + d) }; k.block("cloth #3a332f", f, mid - 0.45, mid + 0.35, -0.3, 0.06, 0, 0.012); t.skin("mat", { at: (x, y) => f.at(mid - 0.05 + x, -0.12 + y, 0.0135) }, [[-0.39, -0.17], [0.39, -0.17], [0.39, 0.17], [-0.39, 0.17]]); }
  }
  if (!far) for (const [v, y, long, n] of [[-3.98, 1.22, 0.5, 3], [-7.52, 1.16, 0.13, 2], [1.1, 1.5, 0.42, 2]]) for (let i = 0; i < n; i++) k.block(["brick #b98a5f", "brick #a9784f"][i % 2], E, v + 0.03 * r(), v + long - 0.04 * r(), y + i * 0.045, y + i * 0.045 + 0.03, -0.01, 0.012);
  // The cover of the meters, a hook, and the tub with its bush.
  k.block("paint #a5a29a", E, -4.05, -3.46, 1.5, 2.04, 0, 0.03); if (!far) { for (const [a, b, c, d] of [[-4.05, -4.035, 1.5, 2.04], [-3.475, -3.46, 1.5, 2.04], [-4.05, -3.46, 1.5, 1.515], [-4.05, -3.46, 2.025, 2.04]]) k.block("paint #7d7c78", E, a, b, c, d, 0.03, 0.036); k.hoop(BLACK, E, [-4, 1.72], [[0.012, 0.036], [0.001, 0.036]], 8);
    const hook = [[-3.06, 2.72], [-3.05, 2.35], [-3.08, 2.2], [-3.14, 2.13], [-3.21, 2.13], [-3.27, 2.18], [-3.3, 2.27]]; for (let i = 0; i + 1 < hook.length; i++) s.bar(BLACK, E.at(...hook[i], 0.06), E.at(...hook[i + 1], 0.06), 0.025); }
  k.turned("stone #8f8e8c", 8.22, -3.72, [[0.15, 0.03], [0.205, 0.47], [0.205, 0.495], [0.175, 0.495], [0.17, 0.44]], far ? 6 : 24); k.turned("clay #b0482f", 8.22, -3.72, [[0.1, 0.4], [0.125, 0.6], [0.11, 0.6]], far ? 5 : 16);
  // Upright, arching branches with a few purple flowers.
  if (far) t.bush("green", [8.22, -3.72, 0.55], 0.36, 0.36, 0.85, 0, 0); else for (let i = 0; i < 17; i++) { const a = i * 2.4, l = 0.55 + 0.5 * r(), out = 0.16 + 0.36 * r(), at = (w) => [8.22 + out * w ** 1.5 * cos(a), -3.72 + out * w ** 1.5 * sin(a), 0.58 + l * (w - 0.22 * w * w)]; t.limb("leaf #7d8a4a", [at(0), at(0.35), at(0.7), at(1)], 0.006, 0.003); for (const w of [0.3, 0.5, 0.7, 0.88, 1]) t.card("green", at(w), 0.26 - 0.07 * w, r() * 6.28, 1.4 * (r() - 0.5)); if (i % 2) { const [u, v, y] = at(0.8 + 0.2 * r()); k.turned("petal #6c4fc0", u, v, [[0.004, y], [0.028, y + 0.014], [0.004, y + 0.016]], 7); } }
  if (!far) { k.turned("paint #e6e6e2", 8.1, -4.22, [[0.08, 0.03], [0.1, 0.24], [0.09, 0.24]], 10); }

  // The terrace: gravel everywhere, wooden tiles under the table, and a square of white pebbles near the porch.
  t.lay("gravel", [[W.u1, -8.9], [12.5, -8.9], [12.35, -7.95], [12.9, 3], [8.15, 4.2], [W.u1, 2.75]], far ? 0.1 : 0.04);
  t.lay("deck", [[8.68, -7.44], [11.78, -7.44], [11.78, -2.48], [8.68, -2.48]], far ? 0.14 : 0.07);
  if (!far) { for (const [a, b, c, d] of [[8.64, 8.68, -7.48, -2.44], [11.78, 11.82, -7.48, -2.44], [8.68, 11.78, -7.48, -7.44], [8.68, 11.78, -2.48, -2.44]]) t.box("wood #6d6152", a, b, c, d, earth(a, c) - 0.1, max(earth(a, c), earth(b, d)) + 0.085);
    for (const [a, b, c, d] of [[7.95, 8.6, -7.85, -7.8], [7.95, 8.6, -7.15, -7.1], [7.95, 8, -7.8, -7.15], [8.55, 8.6, -7.8, -7.15]]) t.box("stone #b9b2a6", a, b, c, d, -0.3, earth(8.2, -7.4) + 0.1);
    for (let i = 0; i < 70; i++) { const u = 8.03 + 0.49 * r(), v = -7.76 + 0.57 * r(), q = 0.028 + 0.02 * r(), y = earth(u, v) + 0.06; k.turned("stone #efece4", u, v, [[q, y], [q * 0.8, y + q * 0.7], [0.005, y + q]], 5); } }
  // The low dry wall along the lawn, and the grass that grows up to it.
  t.lay("lawn #66823c", [[12.5, -8.3], [14, -8.3], [14, 2.9], [12.88, 2.9]], far ? 0.08 : 0.025);
  t.block("dry", 12.3, 12.55, -7.9, -1.3, -0.6, 0.3); if (far) t.box("stone #b5a583", 12.3, 12.55, -7.9, -1.3, 0.28, 0.31); else for (let v = -7.9; v < -1.35; ) { const l = 0.16 + 0.2 * r(), b = min(-1.3, v + l); t.box(["stone #bfae8b", "stone #ad9d7c", "stone #cbbb98"][floor(r() * 3)], 12.28 + 0.03 * r(), 12.55 + 0.03 * r(), v + 0.006, b - 0.006, 0.27, 0.31 + 0.04 * r()); v = b; }

  table(t); if (!far) dog(t);
  // Shaped shrubs on the edge of the lawn: one cut into clouds, a ball of box, striped flax and an orange tree. The laser saw the first two.
  { const c = [13.15, -7.35], y = earth(...c); for (const [a, b, h, q, w] of [[-0.55, 0.18, 0.74, 0.42, 0.21], [-0.1, 0.1, 0.96, 0.5, 0.25], [0.48, -0.18, 0.93, 0.5, 0.25], [-0.3, -0.5, 0.62, 0.38, 0.18], [0.54, 0.4, 0.76, 0.36, 0.18]]) { t.bush("green", [c[0] + b, c[1] - a, y + h - w * 0.6], q * 0.9, q * 0.9, w * 1.35, 90, 0.15, DARK, 0.9); t.limb(BARK, [[c[0], c[1], y - 0.1], [c[0] + b * 0.9 + 0.1, c[1] - a * 0.3, y + 0.2], [c[0] + b * 0.4, c[1] - a * 0.9, y + 0.36], [c[0] + b, c[1] - a, y + h]], 0.05, 0.022); } }
  t.bush("green", [13.05, -4.9, earth(13.05, -4.9) - 0.04], 0.31, 0.31, 0.6, 90, 0.11, DARK, 0.94);
  t.bush("green", [12.05, -3.55, 0.62], 0.55, 0.55, 0.85, 44, 0.34, DARK, 0.7); k.turned("clay #b5694a", 12.05, -3.55, [[0.17, 0.02], [0.24, 0.42], [0.21, 0.42]], far ? 5 : 16); t.limb(BARK, [[12.05, -3.55, 0.3], [12.05, -3.55, 0.8]], 0.03, 0.03);
  if (!far) for (let i = 0; i < 20; i++) { const a = i * 2.4, l = 0.55 + 0.35 * r(), q = [14.1, -5.9], y = earth(...q), n = 3, at = (w, e) => { const o = 0.06 + l * 0.55 * w * w * (0.5 + 0.5 * ((i % 5) / 4)); return P(q[0] + o * cos(a) + e * sin(a), q[1] + o * sin(a) - e * cos(a), y + l * w * (1.15 - 0.25 * w)); }; for (let j = 0; j < n; j++) { const b = 0.026 * (1 - j / n), c = 0.026 * (1 - (j + 1) / n); s.quad(i % 2 ? "leaf #8fa04a" : "leaf #c2c478", at(j / n, -b), at(j / n, b), at((j + 1) / n, c), at((j + 1) / n, -c)); } }
  for (const [u, v, q, h] of [[13.45, -1.1, 0.55, 1.05], [13.5, -2.4, 0.6, 1.2], [13.2, 0.1, 0.45, 0.9]]) t.bush("green", [u, v, earth(u, v) - 0.05], q, q, h, 40, 0.3, DARK, 0.86);

  pond(t); porchFloor(t);
  return k;
}

/** The square picnic table: a framed top of pale boards, four legs, braces that cross under it, and a bench on each side. */
function table({ k, s, far, box, bar }) {
  const u = 10.15, v = -5.25, H = 0.83, T = 0.71, B = 0.53;
  if (far) { box(WOOD, u - T, u + T, v - T, v + T, H - 0.05, H); for (const [a, b, c, d] of [[-0.6, 0.6, 1, 1.28], [-0.6, 0.6, -1.28, -1], [1, 1.28, -0.6, 0.6], [-1.28, -1, -0.6, 0.6]]) box(WOOD, u + a, u + b, v + c, v + d, B - 0.045, B); box(WOOD2, u - 0.4, u + 0.4, v - 0.4, v + 0.4, 0, 0.6); return; }
  const E = 0.145; for (const e of [-1, 1]) { box(WOOD, u + (e > 0 ? T - E : -T), u + (e > 0 ? T : E - T), v - T, v + T, H - 0.045, H); box(e > 0 ? WOOD : "wood #e5ca9c", u - T + E + 0.004, u + T - E - 0.004, v + (e > 0 ? T - E : -T), v + (e > 0 ? T : E - T), H - 0.045, H); }
  const n = 8, span = 2 * (T - E) / n; for (let i = 0; i < n; i++) box(i % 3 ? "wood #e8cfa4" : "wood #dbbe8f", u - T + E + i * span + 0.005, u - T + E + (i + 1) * span - 0.005, v - T + E + 0.004, v + T - E - 0.004, H - 0.045, H - 0.002);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { box(WOOD2, u + a * 0.45 - 0.045, u + a * 0.45 + 0.045, v + b * 0.45 - 0.045, v + b * 0.45 + 0.045, 0.05, H - 0.045); }
  for (const a of [-1, 1]) { box(WOOD2, u - 1.2, u + 1.2, v + a * 0.52 - 0.022, v + a * 0.52 + 0.022, 0.36, 0.48); box(WOOD2, u + a * 0.4 - 0.022, u + a * 0.4 + 0.022, v - 1.2, v + 1.2, 0.36, 0.48); bar(WOOD2, [u - 0.42, v - a * 0.42, 0.48], [u + 0.42, v + a * 0.42, 0.56 + 0.1 * a], 0.04, 0.1); }
  for (const e of [-1, 1]) for (const q of [1.0, 1.145]) { const m = q > 1.1 ? WOOD : "wood #e5ca9c"; box(m, u - 0.62, u + 0.62, v + (e > 0 ? q : -q - 0.14), v + (e > 0 ? q + 0.14 : -q), B - 0.045, B); box(m, u + (e > 0 ? q : -q - 0.14), u + (e > 0 ? q + 0.14 : -q), v - 0.62, v + 0.62, B - 0.045, B); }
}

/** A brown pointer that lies on the table with its head up, as in the photo. */
function dog({ k, P }) {
  const at = [10.15, -5.25, 0.83];
  // x is to its head, y up, z to its left.
  const legs = [[[0.2, 0.17, 0.09], [0.3, 0.06, 0.11], [0.62, 0.035, 0.1], 0.05, 0.036], [[0.2, 0.17, -0.09], [0.3, 0.06, -0.11], [0.58, 0.035, -0.13], 0.05, 0.036]];
  const LOOK = 1.05, lc = cos(LOOK), ls = sin(LOOK), head = (x, z) => [0.33 + (x - 0.33) * lc - z * ls, (x - 0.33) * ls + z * lc], back = (x, z) => [0.33 + (x - 0.33) * lc + z * ls, -(x - 0.33) * ls + z * lc];
  const body = (x, y, z) => {
    let d = blend(egg(x - 0.12, y - 0.19, z, 0.2, 0.15, 0.125), egg(x + 0.16, y - 0.155, z, 0.24, 0.12, 0.115), 0.1); d = blend(d, egg(x + 0.34, y - 0.15, z + 0.02, 0.16, 0.14, 0.15), 0.08);
    d = blend(d, rod(x, y, z, [0.2, 0.25, 0], [0.31, 0.44, 0], 0.085, 0.062), 0.08);
    // The head turns toward whoever took the photo.
    const [hx, hz] = head(x, z); d = blend(d, egg(hx - 0.35, y - 0.5, hz, 0.085, 0.068, 0.062), 0.04); d = blend(d, rod(hx, y, hz, [0.39, 0.485, 0], [0.5, 0.45, 0], 0.046, 0.034), 0.03); for (const e of [-1, 1]) d = min(d, egg(hx - 0.325 + 0.1 * (0.5 - y), y - 0.435, hz - e * 0.07, 0.045, 0.085, 0.014));
    for (const [a, b, c, p, q] of legs) { d = blend(d, rod(x, y, z, a, b, 0.062, p), 0.04); d = blend(d, rod(x, y, z, b, c, p, q), 0.02); d = blend(d, egg(x - c[0] - 0.02, y - 0.028, z - c[2], 0.055, 0.028, 0.034), 0.02); }
    for (const e of [-1, 1]) { d = blend(d, rod(x, y, z, [-0.34, 0.16, e * 0.1], [-0.14, 0.08, e * 0.16], 0.09, 0.05), 0.04); d = blend(d, rod(x, y, z, [-0.14, 0.06, e * 0.16], [-0.36, 0.035, e * 0.17], 0.045, 0.03), 0.02); d = blend(d, rod(x, y, z, [-0.36, 0.03, e * 0.17], [-0.17, 0.028, e * 0.19], 0.03, 0.028), 0.015); }
    return blend(d, rod(x, y, z, [-0.46, 0.1, 0], [-0.58, 0.03, 0.12], 0.026, 0.012), 0.03);
  };
  const m = mesh(body, [-0.66, -0.01, -0.32, 0.72, 0.64, 0.3], 0.017), a = -0.12, put = ([x, y, z]) => P(at[0] + (x * sin(a) + z * cos(a)) * 0.86, at[1] - (x * cos(a) - z * sin(a)) * 0.86 + 0.1, at[2] + y * 0.86), spot = (i) => m.position.slice(i * 3, i * 3 + 3);
  for (let i = 0; i < m.index.length; i += 3) { const q = [0, 1, 2].map((j) => spot(m.index[i + j])), c = [0, 1, 2].map((j) => (q[0][j] + q[1][j] + q[2][j]) / 3); const [hx, hz] = head(c[0], c[2]); k.s.tri(hx > 0.49 && c[1] > 0.4 && abs(hz) < 0.06 ? "fur #57483f" : hypot(c[0] - 0.3, c[1] - 0.22, c[2]) < 0.05 && c[0] > 0.28 ? "fur #8d8580" : c[1] > 0.36 && abs(hz) > 0.062 && hx < 0.4 ? "fur #2b1812" : "fur #35211a", ...q.map(put)); }
  const ring = (w, e) => Array.from({ length: 14 }, (_, i) => { const b = (i / 14) * 2 * PI, x = 0.265 + w * 0.5, y = 0.365 + w * 0.86; return put([x + e * cos(b) * 0.86, y - e * cos(b) * 0.5, e * sin(b)]); }), [l, h] = [ring(-0.014, 0.08), ring(0.014, 0.078)];
  for (let i = 0; i < 14; i++) k.s.quad("cloth #6f8492", l[i], l[(i + 1) % 14], h[(i + 1) % 14], h[i]);
  const bead = (x, y, z, q, m) => { const [u, v] = back(x, z), p = put([u, y, v]); k.turned(m, p[0], -p[2], [[q * 0.2, p[1] - q], [q, p[1]], [q * 0.3, p[1] + q]], 8); };
  for (const e of [-1, 1]) bead(0.417, 0.515, e * 0.04, 0.01, "glass #6d4a22"); bead(0.532, 0.455, 0, 0.017, "glass #17110f");
}

// ---------- The pond and its bed ----------
function pond(t) {
  const { k, s, far, r, P } = t, { u0, u1, v0, v1, rim, top } = POND, O0 = u0 - rim, O1 = u1 + rim, S = v0 - rim, N = v1 + rim, under = top - 0.07, level = top - 0.13, BACK = 0.76;
  // Split stone outside, smooth gray inside, and a pale coping on top.
  t.face("split", south(S), O0, O1, -0.5, under); t.face("split", west(O0), -SCREEN.v0, -S, -0.5, under); t.face("split", east(O1), S, N - 0.15, -0.5, under);
  t.face("split", south(N - 0.28), u0, u1, level - 0.2, under); k.pane("stone #6a6350", north(v0), -u1, -u0, level - 0.3, under, 0); k.pane("stone #6a6350", west(u1), -v1, -v0, level - 0.3, under, 0); k.pane("stone #6a6350", east(u0), v0, v1, level - 0.3, under, 0);
  const slab = (a, b, c, d) => { if (far) return t.box(COPING, a, b, c, d, under, top); const long = b - a > d - c, whole = long ? b - a : d - c, n = max(1, round(whole / 0.55)); for (let i = 0; i < n; i++) { const p = (whole * i) / n + 0.002, q = (whole * (i + 1)) / n - 0.002; t.box(["stone #e8d8b0", "stone #e0cfa3", "stone #ecdfbc"][floor(r() * 3)], long ? a + p : a, long ? a + q : b, long ? c : c + p, long ? d : c + q, under, top); } };
  slab(O0 - 0.03, O1 + 0.03, S - 0.03, v0); slab(u1, O1 + 0.03, v0, N); slab(O0 - 0.03, u0, v0, SCREEN.v0); slab(u0, u1, v1, N);
  // People stand on the light version, so its water is down at the bottom: whoever steps in gets wet feet.
  { const y = far ? 0.13 : level; s.quad(WATER, P(u0, v0, y), P(u1, v0, y), P(u1, v1, y), P(u0, v1, y)); }
  // The small fall comes out of a dark slot under the far coping.
  k.block("stone #26241c", south(v1), 10.1, 10.5, level - 0.02, level + 0.045, -0.02, 0.015); if (!far) k.pane("glass #8b8d78", south(v1), 10.14, 10.46, level - 0.02, level + 0.03, 0.03);
  // The bed behind it, held on the right by a higher wall that first runs at an angle.
  const edge = [[O1 - 0.02, N - 0.2], [11.8, 1.28], [13.35, 1.28]], off = 0.27;
  t.skin("gravel", { at: (u, v) => P(u, v, top - 0.05) }, [[u0, N], [O1, N], [11.8, 1.38], [13.35, 1.38], [13.35, SCREEN.v0], [u0, SCREEN.v0]]);
  for (let i = 0; i + 1 < edge.length; i++) { const [a, b] = [edge[i], edge[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], f = { at: (x, y, q = 0) => P(a[0] + d[0] * x + d[1] * q, a[1] + d[1] * x - d[0] * q, y) }; t.face("split", f, 0, l, -0.5, BACK - 0.07); k.block(COPING, f, -0.02, l + 0.03, BACK - 0.07, BACK, -off, 0.03); k.pane("stone #8d8268", { at: (x, y) => f.at(l - x, y, -off) }, 0, l, 0.3, BACK - 0.07, 0); }
  t.face("split", east(13.35), 1.28, 1.56, -0.5, BACK - 0.07);
  // The blue wall, with a pale coping.
  t.box(BLUE, SCREEN.u0, SCREEN.u1, SCREEN.v0, SCREEN.v1, -0.5, SCREEN.top - 0.045); k.pane("plaster #b9b4aa", north(SCREEN.v1), -SCREEN.u1, -SCREEN.u0, -0.5, SCREEN.top - 0.045, 0.003);
  if (far) t.box("stone #cfcbc2", SCREEN.u0 - 0.03, SCREEN.u1 + 0.03, SCREEN.v0 - 0.04, SCREEN.v1 + 0.04, SCREEN.top - 0.045, SCREEN.top); else for (let i = 0; i < 9; i++) { const w = (SCREEN.u1 - SCREEN.u0 + 0.06) / 9, a = SCREEN.u0 - 0.03 + i * w; t.box(i % 2 ? "stone #d2cec5" : "stone #c9c5bb", a + 0.002, a + w - 0.002, SCREEN.v0 - 0.04, SCREEN.v1 + 0.04, SCREEN.top - 0.045, SCREEN.top); }
  // The gray cover, shaped like a rock.
  { const y = top - 0.04, c = [10.3, 1.38], at = (p, q, w) => P(c[0] + p, c[1] + q, y + w), low = [at(-0.3, -0.19, 0), at(0.3, -0.19, 0), at(0.3, 0.19, 0), at(-0.3, 0.19, 0)], high = [at(-0.13, -0.07, 0.36), at(0.1, -0.07, 0.34), at(0.1, 0.07, 0.34), at(-0.13, 0.07, 0.36)], m = "paint #7f7a72"; for (let i = 0; i < 4; i++) s.quad(m, low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]); s.quad("paint #8d887f", ...high); }
  // The sago palm: a thick trunk and stiff fronds that arch outward.
  { const c = [10.98, 1.62], y = top - 0.05; k.turned("bark #6b5038", ...c, [[0.1, y], [0.15, y + 0.1], [0.14, y + 0.3], [0.07, y + 0.4]], far ? 6 : 14); const n = far ? 0 : 34; if (far) t.bush("frond", [...c, y + 0.3], 0.8, 0.8, 0.7, 0, 0);
    for (let i = 0; i < n; i++) { const a = i * 2.39996, up = 0.1 + 1.2 * (i / n) ** 1.3, l = 0.88 + 0.2 * r(), at = (w, e) => { const h = l * w, rise = h * sin(up) - 0.42 * h * h * cos(up), out = h * cos(up); return P(c[0] + out * cos(a) + e * sin(a), c[1] + out * sin(a) - e * cos(a), y + 0.38 + rise + abs(e) * 0.35); }, m = 4; for (const e of [-0.5, 0.5]) for (let j = 0; j < m; j++) { const [p, q] = [j / m - 0.5, (j + 1) / m - 0.5]; k.picture(t.id("frond"), { at: (x, y) => at(x + 0.5, y * 0.4) }, [0, 0], 0, e > 0 ? [[p, 0], [q, 0], [q, e], [p, e]] : [[p, e], [q, e], [q, 0], [p, 0]], [1, 1]); } } }
  // Bamboo, a small tree in new leaf, and a shrub cut back to its limbs.
  t.bush("cane", [9.78, 1.55, top - 0.05], 0.42, 0.5, 1.0, 95, 0.46, "planting #6f6a3c", 0.66); if (!far) for (let i = 0; i < 46; i++) { const a = r() * 6.28, q = 0.36 * Math.sqrt(r()); t.bar("leaf #a5935c", [9.78 + q * cos(a), 1.55 + q * sin(a), top - 0.05], [9.78 + 1.25 * q * cos(a), 1.55 + 1.25 * q * sin(a), top + 0.65 + 0.3 * r()], 0.009); }
  { const c = [11.2, 2], y = top - 0.05; t.limb(BARK, [[...c, y], [11.18, 2.02, 1.1], [11.1, 2, 1.55]], 0.028, 0.016); for (const [a, b, h] of [[-0.4, 0, 1.88], [-0.15, 0.2, 2.06], [0.2, -0.1, 2.14], [0.4, 0.1, 1.84], [0.05, -0.25, 1.74]]) { t.limb(BARK, [[11.14, 2, 1.3], [11.14 + a * 0.6, 2 + b * 0.6, h - 0.28], [11.14 + a, 2 + b, h]], 0.014, 0.005); t.bush("lime", [11.14 + a, 2 + b, h - 0.2], 0.26, 0.24, 0.34, 24, 0.22, null); } }
  for (const l of [[[12.28, 2], [12.26, 1.98, 0.8], [12.1, 1.95, 1.2], [11.98, 1.95, 1.34]], [[12.28, 2], [12.34, 2, 0.9], [12.36, 2, 1.4], [12.33, 2.02, 1.6]], [[12.28, 2], [12.45, 1.96, 0.85], [12.62, 1.94, 1.2], [12.75, 1.94, 1.38]], [[12.34, 2, 0.9], [12.5, 2.05, 1.15], [12.52, 2.05, 1.45]], [[12.26, 1.98, 0.8], [12.14, 2.1, 1.05], [12.2, 2.14, 1.4]]]) t.limb("bark #9a8c78", l.map((p) => (p.length < 3 ? [...p, top - 0.05] : p)), 0.045, 0.018);
  if (!far) for (let i = 0; i < 9; i++) t.card("green", [12.05 + 0.5 * r(), 1.9 + 0.2 * r(), 0.72 + 0.4 * r()], 0.17, 6.28 * r(), r() - 0.5);
  if (!far) for (let i = 0; i < 26; i++) t.card(i % 3 ? "cane" : "green", [u0 + 0.5 + (i % 13) * 0.25, 1.1 + 1.4 * r(), top + 0.05], 0.2, 6.28 * r(), 0.3 * r());
  // Jointed rushes in the near corner, and thin dry ones at the far end.
  if (far) t.box("planting #76893f", 9.38, 9.85, -1.16, -0.55, 0.3, 1.5);
  else for (let i = 0; i < 300; i++) { const u = 9.38 + 0.5 * r(), v = -1.16 + 0.66 * r() * (1.15 - (u - 9.38)), h = 0.5 + 0.75 * r() ** 0.8, a = r() * 6.28, b = 0.13 * r() * h, q = 0.0035 + 0.002 * r(), dead = i % 6 === 0; if (dead) { t.bar("leaf #cdbf97", [u, v, level - 0.05], [u + b * cos(a) * 1.6, v + b * sin(a) * 1.6, level + h * 0.7], q * 1.5); continue; } const top3 = [u + b * cos(a), v + b * sin(a), level + h]; for (let j = 0; j < 3; j++) { const g = (w) => [q * cos((w / 3) * 6.283), q * sin((w / 3) * 6.283)], [p0, p1] = [g(j), g(j + 1)], f = { at: (x, y) => { const o = x < 0 ? p0 : p1, l = y + 0.5; return P(u + o[0] + (top3[0] - u) * l, v + o[1] + (top3[1] - v) * l, level - 0.05 + (top3[2] - level + 0.05) * l); } }; k.picture(t.id("stem"), f, [0, 0], 0, [[-0.45, -0.5], [0.45, -0.5], [0.45, 0.5], [-0.45, 0.5]], [1, 1]); } }
  if (!far) for (let i = 0; i < 22; i++) { const u = 9.75 + 0.5 * r(), v = 0.2 + 0.4 * r(); t.bar(i % 2 ? "leaf #c98a5a" : "leaf #b9a05a", [u, v, level - 0.02], [u + 0.06 * (r() - 0.5), v + 0.06 * (r() - 0.5), level + 0.12 + 0.32 * r()], 0.006); }
  // Water lilies, red and green, with the notch of each leaf.
  if (!far) for (const [u, v, q, m] of [[10.56, -0.35, 0.05, 0], [10.68, -0.5, 0.055, 0], [10.6, -0.66, 0.05, 0], [10.52, -0.97, 0.1, 1], [10.37, -1.0, 0.085, 1], [10.66, -1.02, 0.09, 0], [10.78, 0.05, 0.06, 0], [10.66, 0.14, 0.05, 0], [10.42, -0.86, 0.06, 0], [10.8, -0.9, 0.05, 1]]) { const a = r() * 6.28, n = 11; for (let i = 0; i < n; i++) { const g = (w) => P(u + q * cos(a + (w / n) * 6.05), v + q * sin(a + (w / n) * 6.05), level + 0.014); s.tri(m ? "leaf #7d7f45" : "leaf #9c5348", P(u, v, level + 0.014), g(i), g(i + 1)); } }
  // To the right: a black stand with two trays, and pots on the gravel.
  { const c = [11.88, 0.15]; for (const y of [0.24, 0.66]) { k.turned(BLACK, ...c, [[0.21, y - 0.012], [0.235, y + 0.022], [0.225, y + 0.022], [0.205, y]], far ? 6 : 24); } for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; t.bar(BLACK, [c[0] + 0.23 * cos(a), c[1] + 0.23 * sin(a), 0], [c[0] + 0.23 * cos(a), c[1] + 0.23 * sin(a), 0.78], 0.014); } if (!far) for (let i = 0; i < 8; i++) { const p = (w) => [c[0] + 0.23 * cos((w / 8) * PI), c[1], 0.78 + 0.1 * sin((w / 8) * PI)]; t.bar(BLACK, p(i), p(i + 1), 0.013); } }
  for (const [u, v, q, h] of [[12.55, 0.85, 0.16, 0.28], [12.95, 0.75, 0.2, 0.3], [12.85, 0.35, 0.14, 0.24]]) { k.turned("clay #a8694c", u, v, [[q * 0.7, 0.03], [q, h], [q * 0.86, h], [q * 0.84, h - 0.04]], far ? 5 : 16); t.bush("green", [u, v, h - 0.04], q * 1.1, q * 1.1, 0.28, 9, 0.2, null); }
  // The dark climber at the end of the blue wall, which the laser saw 2 m tall.
  t.bush("green", [14.0, 2.35, earth(14, 2.35) - 0.05], 0.72, 0.85, 2.15, 110, 0.36, "planting #22371f", 0.88);
}

// ---------- The porch, up to the height where people walk under it ----------
function porchFloor(t) {
  const { k, s, far, r, P } = t, { u0, u1, v0, v1, floor: y, posts } = PORCH;
  t.skin("tiles", { at: (u, v) => P(u, v, y) }, [[u0, v0 - 0.1], [u1, v0 - 0.1], [u1, v1], [u0, v1]]);
  k.pane("plaster #cbbba0", south(v0 - 0.1), u0, u1, DOWN, y - 0.04, 0); k.pane("plaster #cbbba0", west(u0), -v1, -v0 + 0.1, DOWN, y - 0.04, 0); k.pane("plaster #cbbba0", east(u1), v0 - 0.1, v1, DOWN, y - 0.04, 0);
  k.block("clay #b17a58", south(v0 - 0.1), u0 - 0.02, u1 + 0.02, y - 0.045, y - 0.001, -0.02, 0.03); k.block("clay #b17a58", east(u1), v0 - 0.1, v1, y - 0.045, y - 0.001, -0.02, 0.03);
  // Steps at the corner by the terrace, with a black handrail.
  { const g = earth(8.5, -9.8), h = (y - g) / 2; t.box("clay #b98a66", u1, u1 + 0.34, -10.7, -9, g - 0.5, y - h); if (!far) { const b = [[7.93, -8.95, y], [7.93, -8.95, y + 0.86], [8.05, -8.95, y + 0.92], [8.38, -8.95, y + 0.62], [8.42, -8.95, y + 0.52]]; for (let i = 0; i + 1 < b.length; i++) t.bar(BLACK, b[i], b[i + 1], 0.03); t.bar(BLACK, [8.36, -8.95, g], [8.36, -8.95, y + 0.62], 0.025); } }
  for (const u of posts) { const v = v0; t.box("stone #d8cbb2", u - 0.12, u + 0.12, v - 0.12, v + 0.12, y, y + 0.33); t.box(WHITE, u - 0.08, u + 0.08, v - 0.08, v + 0.08, y + 0.34, ceiling(v) - 0.02); }
  // The west end: a cream wall with a clear window above it, of which only the frame is drawn.
  { const f = west(u0 + 0.05), a = -v1, b = -v0, w = 1.02; t.box("plaster #ecd6a2", u0 + 0.05, u0 + 0.2, v0, v1, y, w); k.block("stone #d9d0bd", f, a, b, w, w + 0.035, -0.17, 0.02); const P2 = (x, h, d) => f.at(x, h, d), top = (x) => ceiling(-x) - 0.12; for (const x of [a + 0.03, b - 0.1]) k.block(WHITE, f, x - 0.03, x + 0.03, w, top(x), -0.1, -0.02); k.block(WHITE, f, a, b, w + 0.035, w + 0.085, -0.1, -0.02); s.bar(WHITE, P2(a, top(a), -0.06), P2(b, top(b), -0.06), 0.08, 0.07); }
  // The railing of the west bay: black posts and rails, with white slanting bars.
  if (far) t.bar(BLACK, [posts[0], v0, 1.02], [posts[1], v0, 1.02], 0.03); else {
    const a = posts[0] + 0.14, b = posts[1] - 0.14, n = 5, l = (b - a) / n; t.bar(BLACK, [a, v0, 1.04], [b, v0, 1.04], 0.045, 0.022); t.bar(WHITE, [a, v0, 0.96], [b, v0, 0.96], 0.016); t.bar(BLACK, [a, v0, 0.2], [b, v0, 0.2], 0.03);
    for (let i = 0; i <= n; i++) t.bar(i % 2 ? WHITE : BLACK, [a + l * i, v0, y], [a + l * i, v0, 1.03], i % 2 ? 0.016 : 0.03); for (let i = 0; i < n; i++) t.bar(WHITE, [a + l * i, v0, i % 2 ? 0.95 : 0.22], [a + l * (i + 1), v0, i % 2 ? 0.22 : 0.95], 0.016);
  }
  // Lantana under the railing, and yellow flowers at the post.
  for (const u of [-3.3, -2.5, -1.7, -0.9, -0.2]) t.bush("flower", [u, -11.55, earth(u, -11.55) - 0.05], 0.52, 0.42, 1.1 + 0.25 * r(), 46, 0.36, DARK, 0.8);
  t.bush("green", [0.75, -11.35, earth(0.75, -11.35)], 0.22, 0.2, 0.4, 12, 0.22, null);
  if (!far) for (let i = 0; i < 18; i++) k.turned("petal #e0b92c", 0.6 + 0.34 * r(), -11.5 + 0.3 * r(), [[0.001, earth(0.75, -11.35) + 0.3], [0.014, earth(0.75, -11.35) + 0.32 + 0.1 * r()]], 5);
  if (far) return;
  // The table and what is on it.
  { const c = [-1.32, -10.05], h = y + 0.46, a = 0.62, q = (x, z, up) => [c[0] + x * cos(a) - z * sin(a), c[1] + x * sin(a) + z * cos(a), up], slab = (m, x0, x1, z0, z1, y0, y1) => { const ring = (w) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => P(...q(x, z, w))); s.skin(m, [ring(y0), ring(y1)]); };
    slab("paint #eceae6", -0.4, 0.4, -0.4, 0.4, h - 0.035, h); for (const x of [-1, 1]) for (const z of [-1, 1]) t.bar("wood #1e1b19", q(x * 0.36, z * 0.36, y), q(x * 0.3, z * 0.3, h - 0.03), 0.045); slab("cloth #b9ab95", -0.06, 0.13, 0.02, 0.21, h, h + 0.085); slab("cloth #8d7f6b", -0.065, 0.135, 0.015, 0.215, h + 0.03, h + 0.045); slab("cloth #d3c8b4", -0.055, 0.125, 0.025, 0.205, h + 0.085, h + 0.088); }
  // Two folding chairs with dark cloth.
  const chair = (u, v, turn) => { const a = (turn * PI) / 180, q = (x, z, h) => [u + x * cos(a) - z * sin(a), v + x * sin(a) + z * cos(a), y + h], m = "metal #2a2c30", c = "cloth #2c2f35", plate = (p) => { s.quad(c, ...p.map((w) => P(...w))); }; for (const z of [-0.23, 0.23]) { t.bar(m, q(0.24, z, 0), q(-0.24, z, 0.88), 0.022); t.bar(m, q(-0.24, z * 0.9, 0), q(0.22, z * 0.9, 0.44), 0.022); } t.bar(m, q(0.23, -0.22, 0.44), q(0.23, 0.22, 0.44), 0.02); t.bar(m, q(0.24, -0.23, 0.02), q(0.24, 0.23, 0.02), 0.018); t.bar(m, q(-0.24, -0.23, 0.02), q(-0.24, 0.23, 0.02), 0.018); plate([q(0.23, -0.21, 0.45), q(0.23, 0.21, 0.45), q(-0.14, 0.21, 0.43), q(-0.14, -0.21, 0.43)]); plate([q(-0.12, -0.22, 0.58), q(-0.12, 0.22, 0.58), q(-0.245, 0.22, 0.88), q(-0.245, -0.22, 0.88)]); };
  chair(-3.1, -10.3, 20); chair(0.1, -10.42, 118);
  // The white barrel with black hoops. A plant and a glass bowl stand on it.
  { const c = [-3.42, -9.72], R = (w) => 0.27 + 0.075 * sin(PI * w), H = 0.93; k.turned("paint #ebe7de", ...c, Array.from({ length: 11 }, (_, i) => [R(i / 10), y + (H * i) / 10]), 26); for (const w of [0.04, 0.33, 0.66, 0.96]) k.turned(BLACK, ...c, [[R(w - 0.03) + 0.005, y + H * (w - 0.025)], [R(w + 0.02) + 0.005, y + H * (w + 0.02)]], 26); k.turned("paint #f4f2ee", c[0] - 0.05, c[1] + 0.09, [[0.06, y + H], [0.12, y + H + 0.08], [0.1, y + H + 0.15], [0.085, y + H + 0.15]], 16); t.bush("green", [c[0] - 0.05, c[1] + 0.09, y + H + 0.1], 0.19, 0.19, 0.24, 14, 0.2, null); k.turned("glass #c9d6d6", c[0] + 0.1, c[1] - 0.14, [[0.05, y + H + 0.005], [0.085, y + H + 0.06], [0.05, y + H + 0.11]], 14); }
  // Woven seats along the wall of the house.
  const seat = (u, v, w, d, turn) => { const f = turn ? (a, b) => [u - b, v + a] : (a, b) => [u + a, v + b], put = (a0, a1, b0, b1, y0, y1) => { const [p, q] = [f(a0, b0), f(a1, b1)], [x0, x1, z0, z1] = [min(p[0], q[0]), max(p[0], q[0]), min(p[1], q[1]), max(p[1], q[1])]; t.block("weave", x0, x1, z0, z1, y + y0, y + y1); t.skin("weave", { at: (m, n) => P(m, n, y + y1) }, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]); }; put(0, w, -d, 0, 0.06, 0.36); put(0, w, -0.1, 0, 0.36, 0.78); put(0, 0.1, -d, -0.1, 0.36, 0.6); put(w - 0.1, w, -d, -0.1, 0.36, 0.6); const [p, q] = [f(0.11, -d + 0.02), f(w - 0.11, -0.11)]; t.box("cloth #33353a", min(p[0], q[0]), max(p[0], q[0]), min(p[1], q[1]), max(p[1], q[1]), y + 0.361, y + 0.44); };
  seat(-2.35, -8.55, 1.8, 0.75, false); seat(1.15, -9.55, 0.74, 0.72, true);
}

// ---------- What hangs over people's heads ----------
async function overhead(far) {
  const t = await kit(far, 22), { k, s, r, P } = t;
  await t.use("zigzag");
  // The porch roof, with white boards, rafters and beams under it.
  { const { u0, u1, v0, v1, posts } = PORCH, a = u0 - 0.1, b = u1, L = -11, H = W.v0, top = ceiling(H) + 0.1; t.tiled(a, b, L, H, PORCH.low, top); s.quad(BOARDS, P(a, L, PORCH.low - 0.06), P(a, H, top - 0.06), P(b, H, top - 0.06), P(b, L, PORCH.low - 0.06)); t.box(WHITE, a, b, L - 0.025, L, PORCH.low - 0.14, PORCH.low + 0.01); for (const u of [a, b]) t.bar(WHITE, [u, L, PORCH.low - 0.06], [u, H, top - 0.06], 0.03, 0.14);
    t.box(WHITE, a, b, v0 - 0.075, v0 + 0.075, ceiling(v0) - 0.16, ceiling(v0) + 0.02); t.box(WHITE, a, b, -9.77, -9.63, ceiling(-9.7) - 0.14, ceiling(-9.7) + 0.02);
    for (const u of posts) t.bar(WHITE, [u, v0, ceiling(v0) - 0.07], [u, v1, ceiling(v1) - 0.07], 0.12, 0.16);
    if (!far) { const n = 22; for (let i = 0; i <= n; i++) { const u = a + 0.05 + ((b - a - 0.1) * i) / n; t.bar(WHITE, [u, L, ceiling(L) + 0.005], [u, H, ceiling(H) + 0.005], 0.06, 0.08); } for (let v = L + 0.14; v < H; v += 0.14) t.bar("paint #c9c7c2", [a, v, ceiling(v) + 0.036], [b, v, ceiling(v) + 0.036], 0.006, 0.01); }
    for (const u of posts) for (const e of [-1, 1]) if ((u > posts[0] || e > 0) && (u < posts[3] || e < 0)) curve(t, south(v0), u + e * 0.07, e, 1.42, ceiling(v0) - 0.15, 0.5);
    // The lantern hangs where two beams cross.
    if (!far) { const c = [posts[1] + 0.2, -9.7], h = (w) => 1.965 + 0.66 * w, top = ceiling(-9.7) - 0.14, q = (m, steps) => k.square(m, ...c, steps.map(([a, w]) => [a * 0.66, h(w)])); k.turned(WHITE, ...c, [[0.065, top - 0.05], [0.07, top]], 16); t.bar(BLACK, [...c, h(0.28)], [...c, top - 0.04], 0.01); q(WHITE, [[0.135, 0.17], [0.11, 0.21], [0.03, 0.28]]); q("lamp #d9d8c6", [[0.065, -0.05], [0.115, 0.17]]); q(WHITE, [[0.075, -0.07], [0.075, -0.045]]); k.turned(WHITE, ...c, [[0.02, h(-0.07)], [0.008, h(-0.11)], [0.014, h(-0.13)], [0.002, h(-0.17)]], 8); for (const a of [-1, 1]) for (const b of [-1, 1]) t.bar(WHITE, [c[0] + a * 0.043, c[1] + b * 0.043, h(-0.05)], [c[0] + a * 0.076, c[1] + b * 0.076, h(0.17)], 0.011); }
    // Two curtains on a rod, in soft folds.
    for (const [c, d] of [[posts[0] + 0.14, -2.55], [-1.3, posts[1] - 0.08]]) { const f = { at: (x, h) => P(c + x, v0 + 0.13 + 0.045 * sin(x * 19) * (1 - 0.3 * (h / 2)), h) }, y0 = 0.14, y1 = ceiling(v0) - 0.2, n = far ? 1 : 24; for (let i = 0; i < n; i++) { const p = ((d - c) * i) / n, q = ((d - c) * (i + 1)) / n; t.skin("zigzag", f, [[p, y0], [q, y0], [q, y1], [p, y1]]); } } t.bar("metal #c9a58a", [posts[0], v0 + 0.13, ceiling(v0) - 0.19], [posts[1], v0 + 0.13, ceiling(v0) - 0.19], 0.02); }
  // The narrow roof along the east front, on a white beam with curved brackets.
  { const a = W.u1, b = 8.88, v0 = -8.05, v1 = 2.55, Y = 2.78, Z = 2.43, slope = (u) => Y + ((u - a) / (b - a)) * (Z - Y), rows = far ? 0 : round((v1 - v0) / 0.215), side = (v, w, q) => P(a + (b - a) * w, v, Y + (Z - Y) * w + q);
    s.quad(far ? CLAY[0] : UNDER, side(v0, 0, 0), side(v0, 1, 0), side(v1, 1, 0), side(v1, 0, 0)); s.quad(BOARDS, side(v0, 0, -0.05), side(v1, 0, -0.05), side(v1, 1, -0.05), side(v0, 1, -0.05));
    for (let i = 0; i <= rows; i++) { const v = min(v1 - 0.05, max(v0 + 0.05, v0 + i * 0.215)); for (let j = 0; j < 3; j++) { const m = CLAY[floor(r() * 5)], R = 0.085; for (let n = 0; n < 4; n++) { const q = (w, x, e) => side(v + e * cos((x / 4) * PI), w, 0.02 + e * 0.9 * sin((x / 4) * PI)); s.quad(m, q((j + 1) / 3, n, R), q((j + 1) / 3, n + 1, R), q(j / 3, n + 1, R * 0.84), q(j / 3, n, R * 0.84)); } } }
    for (const v of [v0, v1]) { s.bar(WHITE, side(v, 0, -0.06), side(v, 1, -0.06), 0.03, 0.16); } t.box(WHITE, b - 0.02, b + 0.01, v0, v1, Z - 0.14, Z - 0.01);
    t.box(WHITE, 8.6, 8.74, v0 + 0.05, v1 - 0.05, slope(8.67) - 0.27, slope(8.67) - 0.05);
    for (const v of [-7.95, -4.2, -0.9, 2.4]) { const f = south(v); k.block(WHITE, { at: (x, h, d) => P(x, v + d, h) }, a, 8.72, slope(8.7) - 0.27, slope(8.7) - 0.16, -0.05, 0.05); k.block(WHITE, { at: (x, h, d) => P(x, v + d, h) }, a, a + 0.09, 1.38, slope(a) - 0.06, -0.055, 0.055); curve(t, f, a + 0.06, 1, 1.42, slope(8.7) - 0.26, 0.72, 0.1); }
    // The awning, open, with its two arms.
    const c0 = -7.85, c1 = -2.85, hi = Z + 0.02; t.box(WHITE, 8.76, 8.9, c0, c1, hi - 0.17, hi - 0.02); const cloth = (u) => hi - 0.03 - ((u - 8.85) / 1.25) * 0.3; for (const e of [0, 0.012]) s.quad(e ? "cloth #c9b38a" : "cloth #ffe3ac", ...(e ? [P(8.85, c0, cloth(8.85) + e), P(10.1, c0, cloth(10.1) + e), P(10.1, c1, cloth(10.1) + e), P(8.85, c1, cloth(8.85) + e)] : [P(8.85, c0, cloth(8.85)), P(8.85, c1, cloth(8.85)), P(10.1, c1, cloth(10.1)), P(10.1, c0, cloth(10.1))])); t.box(WHITE, 10.08, 10.14, c0, c1, cloth(10.1) - 0.06, cloth(10.1) + 0.02); if (!far) { k.pane("cloth #b39d76", east(10.145), c0, c1, cloth(10.1) - 0.18, cloth(10.1) - 0.04, 0); for (const [v, e] of [[-3.15, -1], [-7.55, 1]]) { const el = [9.35, v + e * 1.05, cloth(9.35) - 0.09]; t.box(WHITE, 8.8, 8.94, v - 0.07, v + 0.07, hi - 0.22, hi - 0.06); t.bar(WHITE, [8.9, v, hi - 0.15], el, 0.05, 0.035); t.bar(WHITE, el, [10.08, v + e * 0.25, cloth(10.08) - 0.05], 0.045, 0.032); k.turned(WHITE, el[0], el[1], [[0.035, el[2] - 0.03], [0.035, el[2] + 0.03]], 8); } }
    // Bulbs on a black wire under the beam, and two small steel spotlights.
    if (!far) { for (let i = 0; i < 18; i++) { const p = (w) => [8.56, -7.9 + w * 0.56, 2.22 - 0.05 * abs(sin(w * PI))]; t.bar(BLACK, p(i), p(i + 1), 0.008); const c = p(i + 0.5); k.turned(BLACK, c[0], c[1], [[0.014, c[2] - 0.06], [0.014, c[2]]], 6); k.turned(["lamp #6f93d6", "lamp #e6d28a", "lamp #e9ecee"][i % 3], c[0], c[1], [[0.004, c[2] - 0.125], [0.025, c[2] - 0.1], [0.022, c[2] - 0.07], [0.012, c[2] - 0.055]], 8); } for (const v of [-4.45, -7.6]) { t.bar("metal #a9a59c", [8.67, v, 2.02], [8.67, v - 0.16, 2.0], 0.07); t.box("metal #c9c9c6", 8.64, 8.7, v - 0.06, v - 0.02, 2.02, 2.14); } } }
  // Colored bulbs on a green cable, from the corner of the roof over the pond to the climber. Their spots come from the photo.
  if (!far) { const line = [[8.88, -1.05, 2.36], [9.44, -0.62, 2.27], [9.77, -0.33, 2.25], [10.12, -0.02, 2.22], [10.46, 0.24, 2.2], [10.78, 0.42, 2.18], [11.14, 0.69, 2.18], [11.54, 1, 2.2], [11.93, 1.28, 2.23], [12.22, 1.47, 2.26], [12.59, 1.67, 2.32], [13.04, 1.87, 2.4], [13.7, 2.2, 2.5]].map(([u, v, h], i) => [u, v, i && i < 12 ? h - 0.1 : h]), tones = ["lamp #128a4c", "lamp #f2efe2", "lamp #2b55c8", "lamp #ece4b2", "lamp #2b55c8", "lamp #f2eec9", "lamp #2b55c8", "lamp #ece4b2", "lamp #f2efe2", "lamp #2b55c8", "lamp #f2efe2"]; for (let i = 0; i + 1 < line.length; i++) t.bar("paint #1d6b4b", line[i].with(2, line[i][2] + 0.05), line[i + 1].with(2, line[i + 1][2] + 0.05), 0.011); line.slice(1, -1).forEach(([u, v, h], i) => { k.turned("paint #1f7a50", u, v, [[0.019, h - 0.02], [0.021, h + 0.055]], 8); k.turned(tones[i], u, v, [[0.005, h - 0.1], [0.025, h - 0.083], [0.029, h - 0.058], [0.016, h - 0.02]], 10); }); t.limb(BARK, [[13.7, 2.2, 1.2], [13.7, 2.2, 2.56]], 0.03, 0.025); }
  return k;
}
/** A curved wooden brace from a post up to a beam. `e` is which way it leans, and `reach` how far. */
function curve({ k, far }, f, u, e, y0, y1, reach, wide = 0.09) { const n = far ? 2 : 9, h = y1 - y0, arc = Array.from({ length: n + 1 }, (_, i) => (i / n) * (PI / 2)), inner = arc.map((a) => [u + e * reach * (1 - cos(a)), y0 + h * sin(a)]), outer = inner.map(([x, y], i) => [x + e * wide * cos(arc[i]), y - wide * sin(arc[i])]); for (let i = 0; i < n; i++) { const q = [inner[i], outer[i], outer[i + 1], inner[i + 1]]; k.slab(WHITE, f, e > 0 ? q : q.reverse(), -wide / 2, wide / 2); } }

// ---------- The rest of the garden ----------
// Outlines read from IGN's aerial photo of 2024, in pixels of a picture with 30 pixels to the meter.
const read = (...list) => list.map(([x, y]) => { const e = -20 + x / 30, n = 22 - y / 30, a = (TURN * PI) / 180; return [e * cos(a) + n * sin(a), n * cos(a) - e * sin(a)]; });
const DRIVE = read([592, 1313], [760, 1250], [880, 1195], [930, 1130], [948, 1060], [925, 960], [893, 900], [883, 842], [1010, 830], [1040, 880], [1072, 965], [1140, 988], [1280, 950], [1400, 905], [1438, 850], [1430, 740], [1418, 650], [1440, 590], [1480, 590], [1535, 660], [1570, 740], [1550, 830], [1530, 900], [1535, 965], [1440, 1005], [1290, 1085], [1120, 1180], [900, 1268], [640, 1385], [628, 1390]), PATH = read([1440, 590], [1480, 590], [1490, 520], [1445, 350], [1425, 262], [1250, 272], [1012, 345], [1030, 450], [1255, 400], [1290, 345], [1410, 355], [1448, 470], [1462, 560]), COURT = read([790, 395], [985, 345], [1012, 455], [825, 505]), SLAB = read([440, 1365], [590, 1315], [628, 1390], [500, 1490], [468, 1450]), BEDS = read([600, -60], [805, -60], [805, 70], [605, 90]);
async function garden(far) {
  const t = await kit(far, 23), { k, s, r, P } = t, L = far ? 0.1 : 0.035;
  await t.use("planks", "upright", "gravel", "rubble", "green");
  t.lay("gravel", DRIVE, L); t.lay("gravel", PATH, L); t.lay("gravel #98917f", COURT, L); t.lay("concrete #c9c5bb", SLAB, L + 0.01);
  // The annex: planks turned gray, a metal roof that slopes north, a door of upright boards and some old brick.
  { const { u0, u1, v0, v1 } = SHED, f = east(u1), top = (v) => 3 - ((v - v0) / (v1 - v0)) * 0.67, low = DOWN;
    t.skin("planks", f, [[v0, low], [v1, low], [v1, top(v1)], [v0, top(v0)]]); t.skin("planks", west(u0), [[-v1, low], [-v0, low], [-v0, top(v0)], [-v1, top(v1)]]); t.face("planks", north(v1), -u1, -u0, low, top(v1)); t.face("planks", south(v0), u0, u1, low, top(v0));
    t.face("upright", f, 3.68, 5.65, 0.02, 2.06, 0.03); k.block("wood #6f6558", f, 3.64, 5.69, 2.06, 2.14, 0, 0.05);
    if (!far) { for (let y = 0; y < 1.9; y += 0.075) for (let i = 0; i < 3; i++) { const a = 3.06 + i * 0.21 + (round(y / 0.075) % 2) * 0.06; k.block(["brick #b78d72", "brick #a77c63", "brick #c49e82"][floor(r() * 3)], f, a, min(3.66, a + 0.195), y, y + 0.06, 0, 0.022); } k.hoop("paint #2b241f", f, [3.14, 0.72], [[0.14, 0.026], [0.001, 0.026]], 14); k.block("plaster #cfc9bd", f, 3.06, 3.5, 0, 0.56, 0, 0.032);
      k.hoop(WHITE, f, [4.76, 2.35], [[0.11, 0.0], [0.11, 0.07], [0.09, 0.09]], 20); k.hoop("lamp #e3e9e6", f, [4.76, 2.35], [[0.09, 0.09], [0.06, 0.115], [0.001, 0.125]], 20); k.block(BLACK, f, 5.5, 5.53, 0.95, 1.1, 0.03, 0.07); }
    t.sheet(TIN, u0 - 0.08, u1 + 0.1, v1 + 0.22, v0 - 0.05, top(v1) + 0.0, top(v0) + 0.05); s.quad("metal #7f8587", P(u0 - 0.08, v1 + 0.22, top(v1) - 0.02), P(u0 - 0.08, v0 - 0.05, top(v0) + 0.02), P(u1 + 0.1, v0 - 0.05, top(v0) + 0.02), P(u1 + 0.1, v1 + 0.22, top(v1) - 0.02)); }
  // The tall clipped hedge behind the court. Its top slopes down to the east.
  { const a = 7, b = 19.9, v0 = 6.95, v1 = 9.5, n = far ? 2 : 26, d = far ? 1 : 5, top = (u) => 3.08 - ((u - a) / (b - a)) * 0.3, jog = (i, j) => (far ? 0 : 0.05 * sin(i * 3.1 + j * 1.7) + 0.03 * sin(i * 1.3 - j * 4.1)), m = "planting #2f5226"; for (let i = 0; i < n; i++) { const u = (w) => a + ((b - a) * w) / n, y0 = (w) => earth(u(w), 8) - 0.3; for (const [v, e] of [[v0, 1], [v1, -1]]) for (let j = 0; j < d; j++) { const q = (w, h) => P(u(w), v + jog(w, h) * (h < d ? 1 : 0.4), y0(w) + ((top(u(w)) - y0(w)) * h) / d); const l = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]; s.quad(m, ...(e > 0 ? l : l.reverse())); } s.quad(m, P(u(i), v0 + 0.4 * jog(i, d), top(u(i))), P(u(i + 1), v0 + 0.4 * jog(i + 1, d), top(u(i + 1))), P(u(i + 1), v1 + 0.4 * jog(i + 1, d), top(u(i + 1))), P(u(i), v1 + 0.4 * jog(i, d), top(u(i)))); } k.pane(m, east(b), v0, v1, earth(b, 8) - 0.3, top(b), 0); k.pane(m, west(a), -v1, -v0, earth(a, 8) - 0.3, top(a), 0); if (!far) for (let i = 0; i < 260; i++) { const u = a + (b - a) * r(), face = i % 5; t.card("green", face < 3 ? [u, v0 - 0.02, earth(u, 8) + 0.1 + (top(u) - earth(u, 8) - 0.1) * r()] : face === 3 ? [u, v0 + (v1 - v0) * r(), top(u)] : [u, v1 + 0.02, earth(u, 8) + 0.1 + (top(u) - earth(u, 8) - 0.1) * r()], 0.26, face < 3 ? 0.3 * (r() - 0.5) : 6.28 * r(), face === 3 ? 1.3 : 0.5 * (r() - 0.5)); } }
  // The shed: two roofs of pale sheet, a red one behind them and a red strip beside them. Its walls are a guess, as only its roofs can be seen from above.
  { const u0 = 23.9, ridge = 26.3, mid = 28.7, u1 = 29.7, v0 = 7.45, v1 = 11.95, yw = 1.93, yr = 2.37, ye = 1.42, yat = (u) => (u < ridge ? yw + ((u - u0) / (ridge - u0)) * (yr - yw) : yr + ((u - ridge) / (u1 - ridge)) * (ye - yr)), g = earth(26, 10) - 0.6, sloped = (m, a, b, c, d) => { const n = far ? 1 : round((d - c) / 0.18) * 4; for (let i = 0; i < n; i++) { const w = (j) => c + ((d - c) * j) / n, y = (j) => 0.03 + (far ? 0 : 0.02 * cos((j * PI) / 2)); s.quad(m, P(a, w(i), yat(a) + y(i)), P(b, w(i), yat(b) + y(i)), P(b, w(i + 1), yat(b) + y(i + 1)), P(a, w(i + 1), yat(a) + y(i + 1))); } };
    sloped(PALE, u0 - 0.1, ridge, v0 - 0.15, v1); sloped("metal #c3b5ab", ridge, mid, v0 - 0.15, v1); sloped(RUST, mid, u1, v0 - 0.15, v1);
    const end = [[u0, g], [u1 - 0.1, g], [u1 - 0.1, yat(u1 - 0.1)], [ridge, yr], [u0, yw]]; t.skin("planks", south(v0), end); t.skin("planks", north(v1), end.map(([u, y]) => [-u, y]).reverse()); t.face("planks", west(u0), -v1, -v0, g, yw); t.face("planks", east(u1 - 0.1), v0, v1, g, yat(u1 - 0.1)); t.face("upright", south(v0), 25, 26.1, earth(25.5, v0) + 0.03, 1.5, 0.03);
    const a = 23.8, b = 28.75, c = 12, d = 14.9, hi = 1.72, lo = 1.42; t.sheet(RUST, a, b, d + 0.1, c - 0.05, lo, hi); t.face("planks", west(a + 0.1), -d, -c, g, lo); t.face("planks", east(b - 0.1), c, d, g, lo); t.face("planks", north(d), -b + 0.1, -a - 0.1, g, lo); s.quad("metal #7c4a4c", P(a, c, hi - 0.02), P(b, c, hi - 0.02), P(b, d, lo - 0.02), P(a, d, lo - 0.02)); }
  // Vegetable beds in a pale frame.
  { t.lay("gravel #a8987a", BEDS, L); const [p, q, , o] = BEDS, at = (a, b) => [o[0] + (p[0] - o[0]) * b + (q[0] - p[0]) * a, o[1] + (p[1] - o[1]) * b + (q[1] - p[1]) * a]; for (const [a, b] of [[0.12, 0.22], [0.5, 0.62], [0.74, 0.88]]) t.lay(SOIL, [at(a, 0.28), at(b, 0.28), at(b, 0.94), at(a, 0.94)], L + 0.03); if (!far) for (let i = 0; i < 48; i++) { const [a, b] = [[0.17, 0.56, 0.81][i % 3], 0.3 + (0.6 * floor(i / 3)) / 16], [u, v] = at(a, b); t.card("green", [u, v, earth(u, v) + 0.16], 0.32, 6.28 * r(), 0.3 * r()); } }
  return k;
}

/** Marks grass and bare ground on the map's plant layer, whose cells are 1 m wide. Nothing taller than grass changes. */
function grass(lawns, hard) {
  const files = new Map(), n = 2 * HILLS.half, inside = (ring, [u, v]) => ring.reduce((a, [x, y], i) => { const [p, q] = ring[(i + 1) % ring.length]; return y > v !== q > v && u < ((p - x) * (v - y)) / (q - y) + x ? !a : a; }, false), all = [...lawns, ...hard].flat().map((p) => fast(...p));
  for (let x = floor(min(...all.map((p) => p[0]))); x <= max(...all.map((p) => p[0])); x++) for (let y = floor(min(...all.map((p) => p[1]))); y <= max(...all.map((p) => p[1])); y++) {
    const c = floor(x + HILLS.half + 0.5), r = floor(HILLS.half - y - 0.5), p = planOf(c - HILLS.half + 0.5, HILLS.half - r - 0.5); if (c < 0 || r < 0 || c >= n || r >= n) continue;
    const want = hard.some((h) => inside(h, p)) ? 0 : lawns.some((l) => inside(l, p)) ? LAWN : null, name = `${floor(c / SECTOR)}_${floor(r / SECTOR)}`, k = (r % SECTOR) * SECTOR + (c % SECTOR); if (want === null) continue;
    if (!files.has(name)) files.set(name, unpackLow(new Uint8Array(gunzipSync(readFileSync(join(PLACE, "low", `${name}.bin`))))));
    const cells = files.get(name); if (cells[k] <= LAWN) cells[k] = want;
  }
  for (const [name, cells] of files) writeFileSync(join(PLACE, "low", `${name}.bin`), gzipSync(packLow(cells), { level: 9 }));
}
const FROM = "Drawn in code by site/scripts/art/marmande-maison.mjs. Measured in the raw points of IGN's laser scan (LiDAR HD, Licence Ouverte 2.0): ";
const SHAPES = {
  home: { draw: home, at: [10.8, -5.5], id: "maison-pierre", name: "Maison en pierre", building: "w155889194", replaces: [], notes: `${FROM}walls, the roof, the ground and the larger plants. The east front, the terrace, the pond and the porch follow photos by the people who live there. Nobody has photographed the other three fronts yet, so they are plain.` },
  overhead: { draw: overhead, at: [10.8, -5.5], id: "maison-pierre-auvent", name: "Maison en pierre, porche", building: "w155889362", replaces: [], open: true, notes: `${FROM}the slopes of the porch roof, the narrow roof and the awning. Beams, curtains and lights follow photos by the people who live there. Estimated: two of the four brackets.` },
  garden: { draw: garden, at: [10.8, -5.5], id: "maison-pierre-jardin", name: "Maison en pierre, jardin", building: "w155892043", replaces: [], notes: `${FROM}the annex, the hedge and the roofs of the shed. Paths and beds follow IGN's aerial photo of 2024. Estimated: the walls of the shed, and three sides of the annex.` },
};
for (const [key, m] of Object.entries(SHAPES)) {
  if (names.length && !names.includes(key)) continue;
  const at = spotOf(...m.at), foot = round(FLOOR * 10) / 10, made = [];
  for (const far of [false, true]) { const k = await m.draw(far); k.move(-m.at[0], FLOOR - foot, m.at[1]); turnOnto(k, at, TURN); const file = join(folder, `${m.id}${far ? "-light" : ""}.glb`); writeFileSync(file, k.save()); made.push(file); }
  const plain = join(PLACE, "buildings", `${m.building}.json`); if (existsSync(plain)) rmSync(plain);
  await addLandmark(PLACE, made[0], { id: m.id, name: m.name, building: m.building, replaces: m.replaces, at, by: BY, plain: made[1], fine: 0.04, terrainFit: true, open: m.open, credit: "OpenStreetMap contributors; IGN, LiDAR HD point cloud", source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0", notes: m.notes }, console.log);
}
// Grass that the aerial photo of 2024 shows: the big lawn, the one before the porch, and the one behind the hedge.
const TERRACE = [[W.u1, -7.7], [12.55, -7.95], [12.9, 3], [8.15, 4.2], [W.u1, 2.75]], HOUSE = [[-4.1, -11.1], [8.1, -11.1], [8.1, 7.6], [-4.1, 7.6]];
grass([[[12.4, -8], [13.2, -12], ...read([1140, 988], [1280, 950], [1400, 905], [1438, 850], [1430, 740], [1418, 650], [1448, 470], [1410, 355], [1290, 345], [1255, 400]), [14.6, 4.2], [13, 3.4]], [[-9, -11], [8.3, -11], ...read([960, 1000], [948, 1060], [930, 1130], [880, 1195], [760, 1250], [592, 1313]), [-11, -20]], [[-6, 9.6], [22, 9.6], [22, 24], [-6, 24]]], [DRIVE, PATH, COURT, SLAB, BEDS, TERRACE, HOUSE]);
