// Draws the landmarks of Chanthaburi as light 3D models. Run: node site/scripts/art/chanthaburi.mjs <github-username>
// Outlines and places are from OpenStreetMap and Overture. Shapes and colors are estimated from openly licensed photos on Wikimedia Commons, named in each model's notes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const by = process.argv[2], place = new URL("../../../places/th/chanthaburi/", import.meta.url), out = new URL("buildings/", place);
if (!by) throw new Error("Give your GitHub username.");
const { cos, sin, PI } = Math, KY = 111320;

/** The same chance every time, so a new run changes nothing. */
const chance = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** A light model: corners in decimeters east, up and north of a spot, and faces by color. */
function model([lat, lon]) {
  const corners = [], faces = new Map(), kx = KY * cos((lat * PI) / 180), of = (color) => faces.get(color) ?? faces.set(color, []).get(color);
  const put = ([e, n], up) => corners.push([e, up, n].map((v) => Math.round(v * 10))) - 1;
  const m = {
    /** A place on the map in meters east and north. */
    spot: ([a, b]) => [(b - lon) * kx, (a - lat) * KY],
    /** Corners as [east, north, up], counterclockwise as seen from outside. */
    face(points, color) { const p = points.map(([e, n, up]) => put([e, n], up)), f = of(color); for (let i = 1; i + 1 < p.length; i++) f.push(p[0], p[i], p[i + 1]); },
    /** A solid between two rings, counterclockwise from above, with a flat top. */
    solid(low, a, high, b, color, top = color) { const f = of(color), p = low.map((q) => put(q, a)), t = high.map((q) => put(q, b)), n = p.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push(p[i], p[j], t[j], p[i], t[j], t[i]); } const g = of(top); for (let i = 1; i + 1 < n; i++) g.push(t[0], t[i], t[i + 1]); },
    circle: ([e, n], r, k = 12) => Array.from({ length: k }, (_, i) => [e + r * cos((i * 2 * PI) / k), n + r * sin((i * 2 * PI) / k)]),
    /** A box along a line, with its width to both sides. */
    along: ([x0, y0], [x1, y1], half) => { const l = Math.hypot(x1 - x0, y1 - y0), px = (-(y1 - y0) / l) * half, py = ((x1 - x0) / l) * half; return [[x0 - px, y0 - py], [x1 - px, y1 - py], [x1 + px, y1 + py], [x0 + px, y0 + py]]; },
    /** `from` is another spot to measure from, as meters east, north and up. The builder presses whatever is lower than its spot onto the ground, so a model on a slope starts at the foot. */
    save(id, name, notes, replaces = [], { from: [fe, fn, fu] = [0, 0, 0], ...more } = {}) {
      const put = corners.map(([e, up, n]) => [e - Math.round(fe * 10), up - Math.round(fu * 10), n - Math.round(fn * 10)]);
      const models = new URL("../models/", out); mkdirSync(models, { recursive: true });
      writeFileSync(new URL(`${id}.json`, models), JSON.stringify({ id, name, building: id, by, at: [Math.round((lat + fn / KY) * 1e6) / 1e6, Math.round((lon + fe / kx) * 1e6) / 1e6], corners: put.flatMap((c, i) => c.map((n, k) => n - (put[i - 1]?.[k] ?? 0))), faces: [...faces].map(([color, list]) => [color, "plain", ...list]), source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0", near: false, replaces, ...more, notes }) + "\n");
      console.log(name, corners.length, "corners");
    },
  };
  return m;
}

/** A tower with equal sides, from [height, radius, color] rings: each color runs up to the next ring. */
const tower = (m, c, n, turn, rings) => { const ring = (r) => Array.from({ length: n }, (_, i) => { const a = turn + ((i + 0.5) * 2 * PI) / n; return [c[0] + r * cos(a), c[1] + r * sin(a)]; }); for (let i = 0; i + 1 < rings.length; i++) if (rings[i + 1][0] > rings[i][0]) m.solid(ring(rings[i][1]), rings[i][0], ring(rings[i + 1][1]), rings[i + 1][0], rings[i][2]); };
const GOLD = "#d2a22c", BRIGHT = "#e2b843", DEEP = "#b58722";

/** Things drawn along an axis: `u` runs along it, `v` to its left. */
function axis(m, c, turn) {
  const x = cos(turn), y = sin(turn), at = (u, v, z) => [c[0] + x * u - y * v, c[1] + y * u + x * v, z];
  const a = {
    at,
    /** A shape seen from the end, as [v, up] corners counterclockwise, pulled along the axis. */
    prism(shape, u0, u1, color, end = color) { const n = shape.length; for (let i = 0; i < n; i++) { const p = shape[i], q = shape[(i + 1) % n]; m.face([at(u1, ...p), at(u0, ...p), at(u0, ...q), at(u1, ...q)], color); } m.face(shape.map((p) => at(u1, ...p)), end); m.face(shape.map((p) => at(u0, ...p)).reverse(), end); },
    box: (u0, u1, v0, v1, low, high, color, topColor = color) => m.solid([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => at(u, v).slice(0, 2)), low, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => at(u, v).slice(0, 2)), high, color, topColor),
    /** A thin horn that leans out from a roof's corner. */
    horn(u, v, z, du, dv, high, color) { const w = 0.16, p = [[-w, -w], [w, -w], [w, w], [-w, w]], ring = (k, s) => p.map(([e, n]) => at(u + du * k + e * s, v + dv * k + n * s).slice(0, 2)); m.solid(ring(0, 1.5), z - 0.3, ring(1, 1), z + high * 0.45, color); m.solid(ring(1, 1), z + high * 0.45, ring(0.6, 0.2), z + high, color); },
    /** A roof in two steps on each side, with trimmed ends and horns. `half` is its half length, `w` how far the eaves reach. */
    roof({ u0, u1, w, ridge, eave, tile, trim, horn = trim, out = [1, 1] }) {
      const k = ridge - eave, mid = [w * 0.56, ridge - k * 0.66], low = [w, eave], start = [w * 0.5, ridge - k * 0.68];
      const sheet = ([v0, z0], [v1, z1], t, s) => { const q = [[v0, z0], [v0, z0 - t], [v1, z1 - t], [v1, z1]]; return s > 0 ? q : q.map(([v, z]) => [-v, z]).reverse(); };
      for (const s of [1, -1]) {
        a.prism(sheet([0, ridge], mid, 0.3, s), u0, u1, tile); a.prism(sheet(start, low, 0.3, s), u0, u1, tile);
        for (const [u, o] of [[u0, out[0]], [u1, out[1]]]) if (o) { a.prism(sheet([0, ridge + 0.22], [mid[0], mid[1] + 0.2], 0.62, s), u - 0.24, u + 0.24, trim); a.prism(sheet([start[0], start[1] + 0.2], [low[0], low[1] + 0.2], 0.55, s), u - 0.24, u + 0.24, trim); const d = u === u0 ? -1 : 1; a.horn(u, s * low[0], low[1], d * 0.1, s * 0.5, 1.1, horn); a.horn(u, s * mid[0], mid[1], d * 0.1, s * 0.4, 0.9, horn); }
      }
      a.prism([[-0.2, ridge - 0.1], [0.2, ridge - 0.1], [0.2, ridge + 0.3], [-0.2, ridge + 0.3]], u0, u1, trim);
      for (const [u, d, o] of [[u0, -1, out[0]], [u1, 1, out[1]]]) if (o) a.horn(u, 0, ridge + 0.2, d * 0.7, 0, 2, horn);
    },
    /** The wall under a gable, up to its roof. */
    gable(u, d, w, ridge, eave, color) { const k = ridge - eave, z = ridge - 0.35, p = [[-w * 0.8, eave + k * 0.12], [w * 0.8, eave + k * 0.12], [w * 0.54, z - k * 0.64], [0, z], [-w * 0.54, z - k * 0.64]], q = p.map(([v, h]) => at(u, v, h)); m.face(d > 0 ? q : q.reverse(), color); },
    /** A flat picture on an end wall, such as a door, as [v, up] corners. */
    panel(u, d, shape, color) { const q = shape.map(([v, h]) => at(u, v, h)); m.face(d > 0 ? q : q.reverse(), color); },
    /** A window on a long wall. */
    window(u, v, s, half, low, high, color) { const q = [at(u + half, v, low), at(u - half, v, low), at(u - half, v, high), at(u + half, v, high)]; m.face(s > 0 ? q : q.reverse(), color); },
  };
  return a;
}
/** Rounded shapes along an axis, from [height, middle along, middle across, half length, half width] rings. */
const round = (m, a, rings, color, n = 14) => { const ring = ([, u, v, ru, rv]) => Array.from({ length: n }, (_, i) => a.at(u + ru * cos((i * 2 * PI) / n), v + rv * sin((i * 2 * PI) / n)).slice(0, 2)); for (let i = 0; i + 1 < rings.length; i++) m.solid(ring(rings[i]), rings[i][0], ring(rings[i + 1]), rings[i + 1][0], color); };
const spot2 = (a, u, v) => a.at(u, v).slice(0, 2);

const sq = (h) => h * Math.SQRT2, rad = (deg) => (deg * PI) / 180;
/** Four sides of a square, each as an axis that points away from the middle. */
const sides = (m, c, T) => [0, 1, 2, 3].map((i) => axis(m, c, T + (i * PI) / 2));

const WHITE = "#efede6", SHADE = "#d9d5ca", DARK = "#2f2925", BRICK = "#a5644a", WORN = "#8a5644", OLD = "#b98668", PLASTER = "#a89a88";
/** A rounded body along a path, from [along, across, middle height, half width, half height, color] rings: each color runs up to the next ring. */
const body = (m, a, path, n = 10) => {
  const rings = path.map(([u, v, z, w, h], i) => { const p = path[Math.max(0, i - 1)], q = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nu = -(q[1] - p[1]) / l, nv = (q[0] - p[0]) / l; return Array.from({ length: n }, (_, k) => { const t = (k * 2 * PI) / n; return a.at(u + nu * w * cos(t), v + nv * w * cos(t), z + h * sin(t)); }); });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < n; k++) { const j = (k + 1) % n; m.face([rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]], path[i][5]); }
  m.face(rings.at(-1), path.at(-1)[5]); m.face([...rings[0]].reverse(), path[0][5]);
};

const limb = (m, a, [u0, v0, z0], [u1, v1, z1], r0, r1, color) => { const ring = (u, v, r) => Array.from({ length: 6 }, (_, i) => a.at(u + r * cos((i * PI) / 3), v + r * sin((i * PI) / 3)).slice(0, 2)); m.solid(ring(u0, v0, r0), z0, ring(u1, v1, r1), z1, color); };

// The Cathedral of the Immaculate Conception: two towers with tall dark spires, a front full of white tracery, and a long nave with an apse.
{
  const m = model([12.60924, 102.118645]), T = rad(-156.2), a = axis(m, [0, 0], T), STONE = "#55504d", TRIM = "#e6cfae", PALE = "#f3efe6", SPIRE = "#393432", ROOF = "#8b98a1", GLASS = "#37454f", DOOR = "#6b3a24";
  const arch = (v, w, z0, z1) => [[v - w, z0], [v + w, z0], [v + w, z1 - w * 1.5], [v + w * 0.8, z1 - w * 0.75], [v, z1], [v - w * 0.8, z1 - w * 0.75], [v - w, z1 - w * 1.5]], disc = (v, z, r, n = 12) => Array.from({ length: n }, (_, i) => [v + r * cos((i * 2 * PI) / n), z + r * sin((i * 2 * PI) / n)]);
  /** A pointed window with its pale frame, on a wall at `u` of the axis `b` that faces `d`. */
  const gothic = (b, u, d, v, w, z0, z1, fill = GLASS, k = 0.28) => { b.panel(u + d * 0.05, d, arch(v, w + k, z0 - k * 0.6, z1 + k * 1.3), PALE); b.panel(u + d * 0.1, d, arch(v, w, z0, z1), fill); };
  a.box(-30.4, 31, -12.8, 12.8, -1, 0.35, "#b9afa2"); a.box(31, 67.5, -14.2, 14.2, -1.5, 0.2, "#b3a99b"); a.box(31, 66, -12.8, 12.8, -1.5, 0.38, "#c9c0b2"); for (let i = 0; i < 4; i++) for (const s of [1, -1]) a.box(33 + i * 8, 39 + i * 8, s * 7 - 4, s * 7 + 4, 0.3, 0.46, i % 2 ? "#b58f7a" : "#a9a39a");
  // The nave, its aisles and the apse.
  a.box(-19, 25, -10.9, 10.9, 0.3, 7.4, STONE); a.box(-19, 25, -11.2, 11.2, 7.1, 7.5, PALE); a.box(-19, 25, -10.3, 10.3, 7.4, 12.6, STONE); a.box(-19.3, 25, -11.3, 11.3, 12.5, 12.9, PALE);
  { const e = [[-19.8, -11.8], [25, -11.8], [25, 11.8], [-19.8, 11.8]].map(([u, v]) => spot2(a, u, v)), r = [[-11, -0.1], [25, -0.1], [25, 0.1], [-11, 0.1]].map(([u, v]) => spot2(a, u, v)); m.solid(e, 12.85, r, 17.4, ROOF); }
  { const p = (k, x = 0) => [[-18.5, -11], [-24.5, -11], [-29.6, -5.2], [-29.6, 5.2], [-24.5, 11], [-18.5, 11]].map(([u, v]) => spot2(a, u < -19 ? (u + 19) * k - 19 - x : u, v * k)).reverse(); m.solid(p(0.97), 0.3, p(0.97), 7.2, STONE); m.solid(p(1.06), 7.1, p(1.06), 7.4, PALE); m.solid(p(1.06), 7.4, p(0.35), 11.4, ROOF); }
  for (const s of [1, -1]) {
    const b = axis(m, [0, 0], T + (s * PI) / 2);
    gothic(b, 12.1, 1, -s * 25.3, 1.2, 1.3, 6.4); gothic(b, 12.1, 1, -s * 25.3, 0.5, 7.4, 9.8, GLASS, 0.14);
    for (let i = 0; i < 11; i++) { const v = -s * (-17 + i * 4), w = 4; gothic(b, 10.9, 1, v, 1.15, 1.3, 6.4); b.panel(11.03, 1, [[v - 0.08, 1.3], [v + 0.08, 1.3], [v + 0.08, 5], [v - 0.08, 5]], PALE); b.panel(11.03, 1, disc(v, 5.15, 0.42), PALE);
      for (const k of [-0.95, 0, 0.95]) gothic(b, 10.3, 1, v + k, 0.33, 8.4, k ? 11 : 11.5, GLASS, 0.14); for (const k of [-1.2, -0.4, 0.4, 1.2]) b.panel(10.36, 1, disc(v + k, 12.05, 0.24, 8), PALE); const q = v + w / 2; b.box(10.8, 11.5, q - 0.4, q + 0.4, 0.3, 7.6, TRIM); b.box(10.2, 10.75, q - 0.32, q + 0.32, 7.5, 12.7, TRIM); }
  }
  for (const s of [1, -1]) { gothic(a, -28.9, -1, s * 2.6, 1.2, 1.3, 6.2); const p = spot2(a, -26.9, s * 8), b = axis(m, p, T + PI - s * rad(48.7)); gothic(b, 0.1, 1, 0, 1.2, 1.3, 6.2); for (const [u, v] of [[-24.4, 10.9], [-29.1, 5.2]]) a.box(u - 0.45, u + 0.3, s * v - 0.45, s * v + 0.45, 0.3, 7.2, TRIM); }
  // The front, with the outer bays, the gable and its round tracery.
  a.box(22, 28.6, -12.1, 12.1, 0.3, 10.6, STONE); a.box(21.8, 28.9, -12.3, 12.3, 10.6, 11, PALE);
  a.prism([[-4.4, 0.3], [4.4, 0.3], [4.4, 14.6], [0, 17.6], [-4.4, 14.6]], 20, 28.9, STONE); for (const s of [1, -1]) a.prism(s > 0 ? [[0, 17.4], [4.5, 14.3], [4.5, 14.9], [0, 18]] : [[0, 18], [-4.5, 14.9], [-4.5, 14.3], [0, 17.4]], 28.3, 29.2, PALE);
  for (let i = 1; i < 6; i++) for (const s of [1, -1]) a.box(28.6, 29, s * i * 0.75 - 0.12, s * i * 0.75 + 0.12, 17.9 - i * 0.55, 18.4 - i * 0.5, PALE);
  { const F = 28.9, ring = (r, t, z) => [...Array.from({ length: 9 }, (_, i) => [r * cos((i * PI) / 8), z + r * 1.12 * sin((i * PI) / 8)])], fan = (r, z, base, u, c) => a.panel(u, 1, [[-r, base], [r, base], ...ring(r, 0, z)], c);
    fan(4, 11.4, 7.1, F + 0.05, PALE); fan(3.6, 11.4, 7.3, F + 0.1, STONE); fan(2.5, 11.2, 7.3, F + 0.15, PALE); for (let i = 0; i < 9; i++) { const t = ((i + 0.5) * PI) / 9; a.panel(F + 0.18, 1, disc(3.05 * cos(t), 11.3 + 3.35 * sin(t), 0.4, 10), PALE); a.panel(F + 0.22, 1, disc(3.05 * cos(t), 11.3 + 3.35 * sin(t), 0.23, 8), STONE); }
    a.panel(F + 0.2, 1, arch(0, 2, 10.5, 13.6), GLASS); for (const v of [-1.2, -0.6, 0, 0.6, 1.2]) a.panel(F + 0.24, 1, [[v - 0.07, 10.5], [v + 0.07, 10.5], [v + 0.07, 13 - Math.abs(v) * 0.9], [v - 0.07, 13 - Math.abs(v) * 0.9]], PALE); for (let i = 0; i < 6; i++) gothic(a, F + 0.13, 1, -1.65 + i * 0.66, 0.22, 7.6, 9.9, GLASS, 0.08); for (const s of [1, -1]) gothic(a, F + 0.08, 1, s * 3.1, 0.35, 7.8, 10, GLASS, 0.12);
    a.box(F - 0.1, F + 0.3, -4.4, 4.4, 6.7, 7.1, PALE); gothic(a, F, 1, 0, 1.15, 0.35, 5.8, DOOR, 0.35); for (const s of [1, -1]) { gothic(a, F, 1, s * 2.75, 0.45, 1, 4.4, DOOR, 0.15); a.box(F - 0.1, F + 0.35, s * 1.85 - 0.18, s * 1.85 + 0.18, 0.3, 6.7, TRIM); } }
  // The two towers. The one on the right carries the clock.
  for (const s of [1, -1]) {
    const c = s * 7.2, p = spot2(a, 26.4, c), q = sides(m, p, T); a.box(23.4, 29.4, c - 3, c + 3, 0.3, 21.8, STONE);
    for (const z of [6.7, 10.6, 14.6, 21.6]) a.box(23.2, 29.6, c - 3.2, c + 3.2, z, z + 0.4, PALE); a.box(22.9, 29.9, c - 3.5, c + 3.5, 22, 22.3, PALE); a.box(23.2, 29.6, c - 3.2, c + 3.2, 22.3, 22.35, STONE);
    for (const [i, b] of q.entries()) {
      for (const k of [1, -1]) b.box(2.7, 3.35, k * 2.7 - 0.42, k * 2.7 + 0.42, 0.3, 21.6, TRIM); for (let k = 0; k < 9; k++) b.box(3.1, 3.4, -3 + k * 0.75 - 0.13, -3 + k * 0.75 + 0.13, 22.3, 22.95, PALE); b.box(3, 3.5, -3.5, 3.5, 22.95, 23.2, PALE);
      b.panel(3.05, 1, disc(0, 19.7, 0.95, 16), PALE); b.panel(3.1, 1, disc(0, 19.7, 0.72, 16), s > 0 ? "#fbfaf6" : GLASS); if (s > 0) { b.panel(3.14, 1, [[-0.05, 19.6], [0.05, 19.6], [0.05, 20.3], [-0.05, 20.3]], DARK); b.panel(3.14, 1, [[-0.45, 19.65], [0.03, 19.65], [0.03, 19.75], [-0.45, 19.75]], DARK); }
      for (const k of [-0.95, 0, 0.95]) gothic(b, 3, 1, k, 0.33, 15.4, k ? 17.7 : 18.2, "#d8d2c6", 0.13); if (i) continue;
      b.panel(3.05, 1, arch(0, 1.7, 7.3, 14.2), PALE); b.panel(3.1, 1, arch(0, 1.45, 7.5, 13.8), STONE); for (const k of [-0.65, 0.65]) gothic(b, 3.08, 1, k, 0.42, 7.7, 12, GLASS, 0.14); b.panel(3.16, 1, disc(0, 12.6, 0.48), PALE); b.panel(3.2, 1, disc(0, 12.6, 0.28, 8), GLASS); gothic(b, 3, 1, 0, 1, 0.35, 5.2, DOOR, 0.35);
    }
    tower(m, p, 8, T, [[22.3, 2.75, SPIRE], [28, 1.85, "#403a37"], [34, 0.75, SPIRE], [36.2, 0.3, SPIRE], [36.21, 0.2, DARK], [36.5, 0.45, DARK], [36.8, 0.2, DARK], [36.81, 0.1, DARK], [38.6, 0.1, DARK], [38.61, 0.1, DARK]]); a.box(26.3, 26.5, c - 0.65, c + 0.65, 37.65, 37.9, DARK);
    for (const z of [0.3, 6.7]) a.box(28.4, 29, s * 11.6 - 0.45, s * 11.6 + 0.45, z, z + (z > 1 ? 3.9 : 6.4), TRIM); gothic(a, 28.65, 1, s * 10.75, 0.3, 7.6, 9.6, GLASS, 0.1);
  }
  a.box(28.8, 28.95, -0.07, 0.07, 17.9, 19.3, PALE); a.box(28.8, 28.95, -0.4, 0.4, 18.7, 18.85, PALE);
  // The square, with the fountain and the statue of Mary.
  { const p = m.spot([12.60901, 102.11816]), F = "#6e716f"; tower(m, p, 18, T, [[-0.5, 4.8, F], [0.7, 4.8, "#4f87a0"], [0.71, 3, F], [1.2, 3, "#4f87a0"], [1.21, 1.9, F], [1.7, 1.9, "#4f87a0"], [1.71, 1.9, F]]); tower(m, p, 4, T, [[1.2, sq(1.1), "#2b2c2e"], [4.1, sq(0.75), "#c9a75a"], [4.3, sq(0.75), "#8fc0c6"]]); tower(m, p, 10, 0, [[4.3, 0.62, "#8fc0c6"], [4.6, 0.5, PALE], [5.6, 0.45, "#4b98a8"], [6.7, 0.5, "#4b98a8"], [7.1, 0.3, "#e8d5c0"], [7.2, 0.22, "#e8d5c0"], [7.6, 0.2, PALE], [7.75, 0.08, PALE]]); for (const s of [1, -1]) { const b = axis(m, p, T); limb(m, b, [0, s * 0.45, 6.6], [0.35, s * 0.85, 5.9], 0.12, 0.16, "#4b98a8"); } }
  m.save("w303429077", "Cathedral of the Immaculate Conception", "The outline is OpenStreetMap's. The height of about 39 m, the towers, tracery, windows, roofs and colors are estimated from the open photos Chanthaburi Cathedral.JPG, Cathedral of Immaculate Conception, Chantaburi 01.JPG and 20241230.jpg, and Backside of the Cathedral of Chanthaburi.jpg on Wikimedia Commons. The statue in the fountain is a simple figure.", ["w554775799"]);
}

// Wat Khao Phloi Waen: the white chedi with its golden top, and the open pavilion beside it, on the top of the hill.
{
  const m = model([12.60922, 102.04029]), T = rad(-35), p = [0, 0], W = "#eceae5", G = "#b9b4aa", BR = "#b0705a", TILE = "#b5442f", a = axis(m, p, T);
  tower(m, p, 4, T + PI / 4 - PI / 4, [[-5, sq(8.2), G], [1.7, sq(8), "#a39d91"], [1.71, sq(8), G]]);
  let z = 1.7, h = 4.8; for (let i = 0; i < 6; i++) { for (const [k, w] of [[0, h], [1, h - 0.55]]) { const b = axis(m, p, T); b.box(-w, w, -(h - 1.1 + k * 0.55 + (k ? 0.55 : 0)), h - 1.1 + k * 0.55 + (k ? 0.55 : 0), z, z + 1.02, W, G); } a.box(-(h - 1.1), h - 1.1, -h, h, z, z + 1, W, G); z += 1; h -= 0.42; }
  tower(m, p, 18, 0, [[z, 2.6, GOLD], [z + 0.7, 2.35, W], [z + 0.71, 2.3, W], [z + 1.2, 2.35, G], [z + 1.3, 2, W], [z + 2.1, 2.05, G], [z + 2.2, 1.7, W], [z + 3, 1.75, G], [z + 3.1, 1.4, W], [z + 3.9, 1.4, G], [z + 4, 1.05, W], [z + 4.5, 1, GOLD], [z + 5.1, 1.15, BRIGHT], [z + 5.7, 0.95, GOLD], [z + 6.1, 0.4, GOLD], [z + 9, 0.05, GOLD], [z + 9.01, 0.05, GOLD]]);
  const c = [-13, 6], b = axis(m, c, T); b.box(-3.6, 3.6, -3.6, 3.6, -5, 1.2, "#8f877c"); b.box(-1.9, 1.9, -1.9, 1.9, 1.2, 6.4, BR); for (const q of sides(m, c, T)) { q.panel(1.95, 1, [[-0.65, 1.3], [0.65, 1.3], [0.65, 4], [-0.65, 4]], DARK); for (const v of [-2.9, 2.9]) q.box(2.75, 3.05, v - 0.16, v + 0.16, 1.2, 6.3, "#9a7a68"); }
  for (const t of [T, T + PI / 2]) { const q = axis(m, c, t); q.roof({ u0: -3.9, u1: 3.9, w: 2.7, ridge: 9.3, eave: 6.4, tile: TILE, trim: W }); for (const d of [1, -1]) q.gable(d * 3.5, d, 2.6, 9.3, 6.4, W); }
  { const q = axis(m, c, T); q.box(-4.1, 4.1, -4.1, 4.1, 6.1, 6.35, TILE); } tower(m, c, 8, 0, [[8.6, 1, BR], [9.8, 0.7, TILE], [10.4, 0.45, GOLD], [11.9, 0.04, GOLD], [11.91, 0.04, GOLD]]);
  m.save("n1674589528", "Wat Khao Phloi Waen", "The spot on the hilltop is OpenStreetMap's, and the pavilion's is from an Overture outline. The chedi's height of about 17 m with its terrace, the stepped shape, the pavilion and the colors are estimated from the open photos of the hill on Wikimedia Commons, such as 0000821.JPG and DSC 0445.jpg by its name in Thai. How the two are turned is a guess.", [], { from: [0, 0, -4] });
}

// The monument of King Taksin in Thung Na Choei park: the king on a rearing horse with four soldiers, on a dark plinth.
{
  const m = model([12.60523, 102.105915]), T = rad(85.7), a = axis(m, [0, 0], T), BRONZE = "#5a5148", DEEPB = "#4a433c", BLACK = "#2b2e33", PAVE = "#cfcac0";
  a.box(-16, 16, -16, 16, -1.5, 0.12, PAVE); for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) a.box(Math.min(u * 9, u * 15), Math.max(u * 9, u * 15), Math.min(v * 9, v * 15), Math.max(v * 9, v * 15), 0.1, 0.16, "#8fa9bb");
  m.solid([[-8, -6], [-6, -8], [6, -8], [8, -6], [8, 6], [6, 8], [-6, 8], [-8, 6]].map(([u, v]) => spot2(a, u, v)), 0.1, [[-8, -6], [-6, -8], [6, -8], [8, -6], [8, 6], [6, 8], [-6, 8], [-8, 6]].map(([u, v]) => spot2(a, u, v)), 0.55, "#a3978a", "#b3a596");
  tower(m, [0, 0], 4, T, [[0.55, sq(3.1), BLACK], [4.3, sq(2.45), "#6d655a"], [4.6, sq(1.9), "#6d655a"]]); a.panel(3, 1, [[-1.1, 1.4], [1.1, 1.4], [1.1, 3.4], [-1.1, 3.4]], "#8a7440");
  for (const s of [1, -1]) tower(m, spot2(a, 2.1, s * 2.1), 6, 0, [[4.3, 0.12, "#8a6d35"], [4.55, 0.24, "#8a6d35"], [5, 0.03, "#8a6d35"], [5.01, 0.03, "#8a6d35"]]);
  // The horse, rearing.
  body(m, a, [[-1.45, 0, 6.35, 0.35, 0.45, BRONZE], [-1.1, 0, 6.5, 0.58, 0.68, BRONZE], [-0.4, 0, 6.85, 0.56, 0.66, BRONZE], [0.3, 0, 7.25, 0.55, 0.68, BRONZE], [0.8, 0, 7.6, 0.42, 0.6, BRONZE], [1.05, 0, 7.8, 0.2, 0.35, BRONZE]]);
  limb(m, a, [0.6, 0, 7.5], [1.15, 0, 8.8], 0.5, 0.27, BRONZE); limb(m, a, [1, 0, 8.85], [1.95, 0, 8.2], 0.3, 0.16, BRONZE); limb(m, a, [1.05, 0.12, 8.9], [1.05, 0.16, 9.35], 0.07, 0.03, BRONZE); limb(m, a, [1.05, -0.12, 8.9], [1.05, -0.16, 9.35], 0.07, 0.03, BRONZE);
  for (const s of [1, -1]) { limb(m, a, [0.8, s * 0.32, 7.3], [1.7, s * 0.36, 7.1 + s * 0.15], 0.2, 0.13, BRONZE); limb(m, a, [1.7, s * 0.36, 7.1 + s * 0.15], [1.6, s * 0.36, 6.3 + s * 0.15], 0.13, 0.1, BRONZE); limb(m, a, [-1.1, s * 0.36, 6.4], [-0.75, s * 0.4, 5.6], 0.3, 0.17, BRONZE); limb(m, a, [-0.75, s * 0.4, 5.6], [-1.15, s * 0.4, 4.5], 0.16, 0.13, BRONZE); }
  limb(m, a, [-1.5, 0, 6.6], [-2.3, 0, 6.5], 0.2, 0.28, DEEPB); limb(m, a, [-2.3, 0, 6.5], [-2.8, 0, 5.8], 0.26, 0.05, DEEPB);
  // The king, with his hat and raised sword.
  round(m, a, [[7.3, -0.3, 0, 0.36, 0.42], [7.9, -0.25, 0, 0.3, 0.36], [8.5, -0.2, 0, 0.3, 0.46], [8.75, -0.2, 0, 0.14, 0.16], [8.95, -0.18, 0, 0.19, 0.18], [9.2, -0.18, 0, 0.19, 0.18], [9.22, -0.18, 0, 0.6, 0.6], [9.3, -0.18, 0, 0.55, 0.55], [9.36, -0.18, 0, 0.24, 0.24], [9.65, -0.18, 0, 0.12, 0.12], [9.95, -0.22, 0, 0.08, 0.08]], DEEPB, 10);
  for (const s of [1, -1]) { limb(m, a, [-0.2, s * 0.35, 7.45], [0.25, s * 0.7, 6.9], 0.2, 0.15, DEEPB); limb(m, a, [0.25, s * 0.7, 6.9], [0.05, s * 0.72, 6.1], 0.14, 0.12, DEEPB); } limb(m, a, [-0.2, 0.45, 8.4], [0.6, 0.35, 7.95], 0.13, 0.1, DEEPB); limb(m, a, [-0.2, -0.45, 8.4], [0.35, -0.95, 8.75], 0.13, 0.1, DEEPB); limb(m, a, [0.35, -0.95, 8.75], [0.7, -1.15, 10.2], 0.05, 0.04, "#7a7368");
  // The four soldiers on foot.
  for (const [u, v, l] of [[1.2, 1.25, 1], [1.2, -1.25, 1], [-0.7, 1.4, 0.4], [-0.7, -1.4, 0.4]]) { const s = Math.sign(v); limb(m, a, [u + 0.4 * l, v + 0.1, 4.5], [u, v, 5.45], 0.13, 0.17, DEEPB); limb(m, a, [u - 0.5, v - 0.1, 4.5], [u, v, 5.45], 0.13, 0.17, DEEPB); round(m, a, [[5.3, u, v, 0.2, 0.25], [6, u + 0.05, v, 0.22, 0.3], [6.2, u + 0.05, v, 0.1, 0.1], [6.3, u + 0.08, v, 0.15, 0.15], [6.6, u + 0.08, v, 0.08, 0.08]], BRONZE, 8); limb(m, a, [u, v + s * 0.25, 5.95], [u + 0.7, v + s * 0.3, l > 0.5 ? 5.7 : 6.4], 0.1, 0.08, BRONZE); limb(m, a, [u, v - s * 0.2, 5.9], [u + 0.45, v - s * 0.1, 5.5], 0.1, 0.08, BRONZE); limb(m, a, [u - 0.5, v + s * 0.3, 5.3], [u + 1.3, v + s * 0.32, 5.95], 0.04, 0.04, "#7a7368"); }
  m.save("n1674619997", "King Taksin Monument", "The spot is OpenStreetMap's. The height of about 10 m with its plinth, the simple figures, the basin, the paved square and the colors are estimated from the open photos Thung Na Choei Public Park (Chanthaburi) 08 to 12.JPG on Wikimedia Commons. It faces north, because those photos were taken in the morning and show the front against the sun.", [], { from: [0, 0, -0.3] });
}

// The shrine of King Taksin: a round white hall under a roof like the king's hat.
{
  const m = model([12.61648, 102.11006]), T = rad(-90), a = axis(m, [0, 0], T), WALL = "#efebe2", RED = "#8e2f2f", BLUE = "#3b4a86", P = "#c9c3b8";
  tower(m, [0, 0], 18, T, [[-1, 7.3, P], [1.3, 7.3, "#d8d2c6"], [1.31, 7.3, P]]); for (let i = 0; i < 24; i++) { const t = ((i + 0.5) * PI) / 12; if (Math.abs(Math.atan2(sin(t), cos(t))) < 0.32) continue; const p = spot2(a, 7 * cos(t), 7 * sin(t)); tower(m, p, 6, 0, [[1.3, 0.2, WHITE], [2.1, 0.2, WHITE], [2.3, 0.05, WHITE], [2.31, 0.05, WHITE]]); }
  for (let i = 0; i < 24; i++) { const t = (i * PI) / 12, t1 = t + PI / 12; if (Math.abs(Math.atan2(sin(t + PI / 24), cos(t + PI / 24))) < 0.32) continue; m.solid(m.along(spot2(a, 7 * cos(t), 7 * sin(t)), spot2(a, 7 * cos(t1), 7 * sin(t1)), 0.12), 1.75, m.along(spot2(a, 7 * cos(t), 7 * sin(t)), spot2(a, 7 * cos(t1), 7 * sin(t1)), 0.12), 1.95, WHITE); }
  for (let i = 0; i < 6; i++) a.box(6.6, 7.4 + i * 0.4, -1.9, 1.9, -0.5, 1.3 - i * 0.22, i % 2 ? P : "#d8d2c6"); a.box(6.5, 7.6, -0.8, 0.8, 1.3, 1.34, RED); for (const s of [1, -1]) a.box(6.8, 9.8, s * 2.1 - 0.18, s * 2.1 + 0.18, -0.5, 1.1, WHITE);
  tower(m, [0, 0], 9, T - PI / 9, [[1.3, 5, WALL], [6.6, 5, RED], [6.61, 5, RED]]);
  for (let i = 0; i < 9; i++) { const b = axis(m, [0, 0], T + (i * 2 * PI) / 9), u = 5 * cos(PI / 9); b.panel(u + 0.08, 1, [[-1.2, 1.35], [1.2, 1.35], [1.2, 4], [0.7, 5], [0, 6.1], [-0.7, 5], [-1.2, 4]], RED); b.panel(u + 0.14, 1, [[-1, 1.35], [1, 1.35], [1, 3.9], [0.55, 4.8], [0, 5.7], [-0.55, 4.8], [-1, 3.9]], GOLD); b.panel(u + 0.2, 1, [[-0.72, 1.35], [0.72, 1.35], [0.72, 3.7], [-0.72, 3.7]], DARK); const c = axis(m, [0, 0], T + ((i + 0.5) * 2 * PI) / 9); c.box(4.75, 5.35, -0.28, 0.28, 1.3, 6.3, WHITE); c.box(4.7, 5.6, -0.32, 0.32, 5.6, 6.5, GOLD); }
  tower(m, [0, 0], 27, 0, [[6.3, 6.2, RED], [6.6, 6.75, RED], [6.85, 6.75, GOLD], [7.15, 6.7, RED], [7.7, 4.4, RED], [8, 3.3, GOLD], [8.35, 3.05, BRIGHT], [8.7, 2.9, GOLD], [8.9, 2.75, BLUE], [11, 2.45, BLUE], [12, 2.05, BLUE], [12.4, 1.2, GOLD], [12.7, 0.95, GOLD], [13.1, 1.05, BRIGHT], [13.5, 0.7, GOLD], [14, 0.72, BRIGHT], [14.4, 0.42, GOLD], [15.2, 0.3, GOLD], [18, 0.03, GOLD], [18.01, 0.03, GOLD]]);
  for (let i = 0; i < 12; i++) { const c = axis(m, [0, 0], (i * PI) / 6); c.panel(2.95, 1, [[-0.5, 8.9], [0.5, 8.9], [0.3, 9.7], [0, 10.6], [-0.3, 9.7]], GOLD); }
  m.save("w554612054", "King Taksin the Great Shrine", "The round outline is OpenStreetMap's. The height of about 18 m, the nine sides, the roof like a hat, the doors and the colors are estimated from two open photos on Wikimedia Commons, one with its Thai name and King Taksin shrine (City Pillar), Chanthaburi.JPG. That the steps are on the south side is a guess from the footpath.");
}

// The city pillar shrine next to it: a white hall with crossed orange roofs and a tall golden spire.
{
  const m = model([12.6163, 102.1107]), T = rad(148.4), p = [0, 0], a = axis(m, p, T), TILE = "#c9622d", RED = "#8e2f2f", P = "#d5d0c6";
  a.box(-8.6, 8.6, -8.6, 8.6, -1, 1.6, P); for (const q of sides(m, p, T)) for (const [v0, v1] of q === undefined ? [] : [[-8.6, -2], [2, 8.6]]) { q.box(8.2, 8.5, v0, v1, 2.3, 2.5, WHITE); for (let v = v0 + 0.3; v < v1; v += 1.2) q.box(8.25, 8.45, v - 0.12, v + 0.12, 1.6, 2.3, WHITE); }
  for (let i = 0; i < 7; i++) a.box(8, 8.9 + i * 0.4, -1.9, 1.9, -0.5, 1.6 - i * 0.23, i % 2 ? P : "#c4beb2"); a.box(4, 8.7, -0.7, 0.7, 1.6, 1.64, RED);
  a.box(-4, 4, -4, 4, 1.6, 6.8, WHITE); for (const q of sides(m, p, T)) { q.box(3.9, 5, -2, 2, 1.6, 6.4, WHITE); q.panel(5.06, 1, [[-1, 1.65], [1, 1.65], [1, 4.6], [0, 5.7], [-1, 4.6]], GOLD); q.panel(5.12, 1, [[-0.65, 1.65], [0.65, 1.65], [0.65, 4.3], [-0.65, 4.3]], RED); for (const v of [-2.3, 2.3]) q.box(6.5, 6.9, v - 0.2, v + 0.2, 1.6, 6.3, WHITE); }
  for (const t of [T, T + PI / 2]) { const q = axis(m, p, t); q.roof({ u0: -7.2, u1: 7.2, w: 3.2, ridge: 9.6, eave: 6.1, tile: TILE, trim: GOLD }); q.roof({ u0: -5.6, u1: 5.6, w: 3, ridge: 10.8, eave: 7.4, tile: TILE, trim: GOLD }); for (const d of [1, -1]) { q.gable(d * 6.7, d, 3.1, 9.6, 6.1, DEEP); q.gable(d * 5.1, d, 2.9, 10.8, 7.4, DEEP); } }
  let z = 10, h = 2.3; for (let i = 0; i < 4; i++) { tower(m, p, 4, T, [[z, sq(h), WHITE], [z + 0.75, sq(h - 0.1), TILE], [z + 0.76, sq(h + 0.25), GOLD], [z + 1.15, sq(h - 0.4), GOLD], [z + 1.16, sq(h - 0.4), GOLD]]); z += 1.15; h -= 0.47; } tower(m, p, 8, 0, [[z, 0.75, GOLD], [z + 0.7, 0.55, BRIGHT], [z + 1.2, 0.6, GOLD], [z + 1.8, 0.3, GOLD], [z + 5.5, 0.03, GOLD], [z + 5.51, 0.03, GOLD]]);
  m.save("w554612059", "City Pillar Shrine", "The outline is OpenStreetMap's. The height of about 20 m, the crossed roofs, the spire and the colors are estimated from the open photos Tian Di Fu Mu Shrine, Chanthaburi 01 and 03.JPG on Wikimedia Commons, which show this shrine by the name on its front. That it faces northwest follows from the footpath.");
}

// Wat Phlap: the old white chedi in its walled yard with small chedis on the wall, and the two that stand in the pond.
{
  const m = model([12.584445, 102.056125]), T = rad(8), p = [0, 0], a = axis(m, p, T), W = "#e4e1da", G = "#8c8a86", K = "#5d5c5a";
  /** A small round chedi on a post of the wall. */
  const small = (m, c, k, base = 0) => { tower(m, c, 4, T, [[base - 0.6, sq(1.15 * k), W], [base + 1.7 * k, sq(1.15 * k), G], [base + 1.71 * k, sq(1.35 * k), W], [base + 2 * k, sq(1.35 * k), G]]); tower(m, c, 12, 0, [[base + 2 * k, 1.05 * k, G], [base + 2.3 * k, 0.95 * k, K], [base + 2.6 * k, 0.9 * k, G], [base + 2.9 * k, 0.75 * k, K], [base + 3.2 * k, 0.72 * k, G], [base + 3.9 * k, 0.4 * k, W], [base + 4.2 * k, 0.45 * k, K], [base + 4.4 * k, 0.28 * k, K], [base + 6.2 * k, 0.03, K], [base + 6.21 * k, 0.03, K]]); };
  for (const q of sides(m, p, T)) { q.box(10.2, 10.9, -10.5, 10.5, -1, 1.2, W); q.box(10, 11.1, -10.5, 10.5, 1.2, 1.5, G); small(m, spot2(q, 10.55, 10.55), 1); small(m, spot2(q, 10.55, 0), 0.8); }
  // The terraces, with stairs and redented corners.
  const step = (h, z0, z1, k = 0.72) => { a.box(-h, h, -h * k, h * k, z0, z1, W, G); a.box(-h * k, h * k, -h, h, z0, z1, W, G); a.box(-h * 0.88, h * 0.88, -h * 0.88, h * 0.88, z0, z1, W, G); };
  step(6.1, -1, 2.2); step(6.3, 2.2, 2.5); step(4.8, 2.5, 4.2); step(5, 4.2, 4.5); step(3.7, 4.5, 6); step(3.9, 6, 6.25); step(3, 6.25, 6.9); step(2.3, 6.9, 10); step(2.5, 10, 10.25); step(2, 10.25, 11); step(2.15, 11, 11.2);
  for (const q of sides(m, p, T)) { for (const v of [-3, 3]) q.panel(6.14, 1, [[v - 0.6, 0.2], [v + 0.6, 0.2], [v + 0.6, 1.3], [v, 1.9], [v - 0.6, 1.3]], K); q.box(2.1, 2.6, -0.85, 0.85, 6.9, 9.3, W); q.panel(2.64, 1, [[-0.45, 7.2], [0.45, 7.2], [0.45, 8.6], [0, 9.1], [-0.45, 8.6]], K); q.panel(2.34, 1, [[-1.1, 10.25], [1.1, 10.25], [0, 12.2]], W); for (let i = 0; i < 6; i++) q.box(4, 6.9 - i * 0.45, -1, 1, 0.3 + i * 0.65, 0.95 + i * 0.65, G, W); for (const s of [1, -1]) q.box(3.6, 6.6, s * 1.25 - 0.22, s * 1.25 + 0.22, 0, 3.6, W, G); }
  const rings = []; let z = 11.2, r = 1.75; for (let i = 0; i < 9; i++) { rings.push([z, r, K], [z + 0.22, r + 0.02, W]); z += 0.36; r -= 0.13; } tower(m, p, 8, T, [...rings, [z, 0.62, G], [z + 1.4, 0.5, W], [z + 1.5, 0.55, G], [z + 2.8, 0.36, W], [z + 2.9, 0.4, K], [z + 4, 0.05, GOLD], [z + 4.6, 0.03, GOLD], [z + 4.61, 0.03, GOLD]]);
  m.save("w1565160730", "Wat Phlap", "The spot and the size of the chedi are OpenStreetMap's. The height of about 19 m, the terraces, the walled yard with its small chedis and the colors are estimated from the open photo of Wat Phlap Bang Kacha numbered 0000817.JPG on Wikimedia Commons. The size of the yard and how it is turned are guesses.", [], { from: [0, 0, -0.3] });

  const n = model([12.58484, 102.05507]), q = [0, 0], c = n.spot([12.58493, 102.055155]);
  tower(n, q, 4, 0, [[-1.5, sq(3.2), K], [0.7, sq(3.2), G], [0.71, sq(2.6), K], [1.3, sq(2.6), G], [1.31, sq(2.1), K], [1.9, sq(2), G]]); { const l = []; let z = 1.9, r = 2; for (let i = 0; i < 8; i++) { l.push([z, r, K], [z + 0.4, r + 0.08, G]); z += 0.62; r -= 0.17; } tower(n, q, 12, 0, [...l, [z, 0.6, K], [z + 0.6, 0.35, G], [z + 3.6, 0.03, K], [z + 3.61, 0.03, K]]); }
  tower(n, c, 18, 0, [[-1.5, 4.6, G], [0.55, 4.6, "#b5aa9b"], [0.56, 4.6, G]]); tower(n, c, 4, 0, [[0.55, sq(1.5), "#d9cfc0"], [1.3, sq(1.4), "#d9cfc0"], [1.31, sq(1.1), "#d9cfc0"], [2.6, sq(0.95), "#d9cfc0"]]); tower(n, c, 8, 0, [[2.6, 0.95, "#d9cfc0"], [3.6, 0.7, "#c4b8a6"], [4.2, 0.75, "#d9cfc0"], [5.2, 0.35, "#c4b8a6"], [7.2, 0.03, "#c4b8a6"], [7.21, 0.03, "#c4b8a6"]]);
  for (let i = 0; i < 16; i++) { const t = (i * PI) / 8, u = [c[0] + 4.4 * cos(t), c[1] + 4.4 * sin(t)]; tower(n, u, 4, 0, [[0.55, 0.14, WHITE], [1.35, 0.14, WHITE], [1.36, 0.14, WHITE]]); }
  n.save("w1565160734", "Chedis in the pond at Wat Phlap", "The spots are OpenStreetMap's. The heights of about 11 m and 7 m, the shapes and the colors are estimated from the open photos Water pagoda 1, 4 and 7.jpg on Wikimedia Commons.", ["w1565160733"]);
}

// The map's own trees also stand on the models. Take those away.
if (existsSync(new URL("trees.bin", place))) {
  const { center } = JSON.parse(readFileSync(new URL("place.json", place))), file = new URL("trees.bin", place), raw = readFileSync(file), list = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), KX = KY * cos((center[0] * PI) / 180), kept = [];
  // Each: a spot, a turn in degrees, and how far to clear along and across.
  const CLEAR = [[[12.60924, 102.118645], -156.2, -33, 70, -16, 16], [[12.60922, 102.04026], -35, -22, 16, -16, 18], [[12.60523, 102.105915], 85.7, -18, 18, -18, 18], [[12.61648, 102.11006], 0, -10, 10, -14, 10], [[12.6163, 102.1107], 148.4, -10, 14, -10, 10], [[12.584445, 102.056125], 8, -13, 13, -13, 13], [[12.58489, 102.05511], 0, -14, 14, -12, 12]];
  for (let i = 0; i < list.length; i += 3) {
    const x = list[i] / 2, y = list[i + 1] / 2;
    if (!CLEAR.some(([[la, lo], deg, u0, u1, v0, v1]) => { const p = x - (lo - center[1]) * KX, q = y - (la - center[0]) * KY, t = rad(deg), u = p * cos(t) + q * sin(t), v = q * cos(t) - p * sin(t); return u > u0 && u < u1 && v > v0 && v < v1; })) kept.push(list[i], list[i + 1], list[i + 2]);
  }
  writeFileSync(file, Buffer.from(Int16Array.from(kept).buffer)); console.log(`Trees: ${(list.length - kept.length) / 3} taken away, ${kept.length / 3} kept`);
}
