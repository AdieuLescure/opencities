// The square in front of Marmande's station: pale paving, the loop for buses and cars, and a garden around a fountain. `marmande-gare.mjs` draws it with the station.
// Its plan was drawn from IGN's aerial photo (BD ORTHO), and it lies on the bare ground of the laser scan (LiDAR HD). It is in the station's own meters.
import { box } from "./masonry.mjs";

const PAVING = "stone #c9c1ae", CURB = "stone #b9b2a2", ASPHALT = "stone #5f6063", BRICK = "stone #a5836f", GRASS = "stone #62793f", GRAVEL = "stone #b3a287", SOIL = "stone #75654c", WHITE = "paint #e4e3dd", LEAF = "stone #4f6a35", LIGHT = "stone #6f8648", STONE = "stone #cfc6b1", WATER = "glass #4d6468", SEAT = "wood #7a5a3e", IRON = "metal #45484a";
/** The ground every 10 m along the tracks from -60, and every 8 m from the station toward the street, in meters above the sea. */
const GROUND = [
  [31.64, 31.62, 31.60, 31.63, 31.64, 31.66, 31.67, 31.62, 31.65, 31.70, 31.63, 31.60, 31.43], [31.13, 31.41, 31.49, 31.48, 31.48, 31.55, 31.54, 31.45, 31.47, 31.50, 31.56, 31.58, 31.36], [30.97, 31.28, 31.31, 31.38, 31.30, 31.27, 31.35, 31.35, 31.34, 31.37, 31.49, 31.58, 31.45],
  [30.79, 31.10, 30.98, 31.01, 31.09, 31.10, 31.14, 31.18, 31.19, 31.21, 31.35, 31.59, 31.38], [30.45, 30.59, 30.69, 30.98, 31.12, 31.13, 31.14, 31.23, 31.10, 31.14, 31.22, 31.34, 31.21], [30.23, 30.38, 30.51, 30.95, 31.07, 31.03, 31.04, 31.21, 31.00, 31.01, 31.02, 31.34, 31.23],
  [30.06, 30.12, 30.17, 30.40, 30.91, 30.88, 31.01, 31.04, 30.78, 30.80, 30.97, 31.26, 31.33], [30.04, 30.10, 30.13, 30.13, 30.84, 30.86, 30.86, 30.92, 30.65, 30.67, 30.85, 31.11, 31.06], [29.98, 30.00, 30.13, 30.15, 30.23, 30.32, 30.69, 30.77, 30.44, 30.54, 30.49, 30.59, 30.83],
  [29.96, 30.04, 30.02, 30.02, 30.16, 30.24, 30.31, 30.31, 30.21, 30.29, 30.35, 30.37, 30.35], [29.17, 30.12, 30.03, 30.02, 30.07, 30.11, 30.13, 30.22, 30.21, 30.19, 30.18, 30.21, 30.27],
], ZERO = 31.64;
const { min, max, floor, hypot, cos, sin, PI } = Math;
/** How high the ground is at a spot, from the floor of the station. */
export function groundAt(u, v) {
  const x = max(0, min(11.999, (u + 60) / 10)), y = max(0, min(9.999, -v / 8)), i = floor(x), j = floor(y), a = x - i, b = y - j;
  return (GROUND[j][i] * (1 - a) + GROUND[j][i + 1] * a) * (1 - b) + (GROUND[j + 1][i] * (1 - a) + GROUND[j + 1][i + 1] * a) * b - ZERO;
}
/** What of an outline lies on one side of a line, where `side` is at least zero. */
const cut = (ring, side) => ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length], p = side(a), q = side(b), t = p / (p - q), mid = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; return p >= 0 ? (q >= 0 ? [a] : [a, mid]) : q >= 0 ? [mid] : []; });
const STEP = 4;

export function square(k) {
  const { s } = k;
  /** Lays an outline of [along, across] spots on the ground, `up` meters over it. With `edge`, its rim reaches down like a curb. */
  const lay = (m, ring, up, edge) => {
    const us = ring.map((q) => q[0]), vs = ring.map((q) => q[1]), at = ([u, v]) => [u, groundAt(u, v) + up, -v], left = ring.reduce((t, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return t + x * b - a * y; }, 0) > 0, r = left ? ring : [...ring].reverse();
    for (let u = floor(min(...us) / STEP) * STEP; u < max(...us); u += STEP) for (let v = floor(min(...vs) / STEP) * STEP; v < max(...vs); v += STEP) {
      const c = [(q) => q[0] - u, (q) => u + STEP - q[0], (q) => q[1] - v, (q) => v + STEP - q[1]].reduce((l, f) => (l.length ? cut(l, f) : l), r);
      for (let i = 1; i + 1 < c.length; i++) if (Math.abs((c[i][0] - c[0][0]) * (c[i + 1][1] - c[0][1]) - (c[i][1] - c[0][1]) * (c[i + 1][0] - c[0][0])) > 1e-3) s.tri(m, at(c[0]), at(c[i]), at(c[i + 1]));
    }
    if (edge) r.forEach((a, i) => { const b = r[(i + 1) % r.length], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / STEP); for (let j = 0; j < n; j++) { const [p, q] = [j / n, (j + 1) / n].map((t) => at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])); s.quad(edge, [p[0], p[1] - 0.6, p[2]], [q[0], q[1] - 0.6, q[2]], q, p); } });
  };
  // The loop from the boulevard along the station and back in two lanes, with brick where people cross.
  for (const ring of [[[-45.1, -19.2], [-38, -19.2], [-37.3, -34.4], [-38.7, -50.6], [-48.2, -47.7]], [[-38, -19.2], [-7.3, -19.1], [-8, -27.9], [-32.1, -28.3], [-37.3, -34.4]], [[3, -19.2], [37.3, -18.9], [36.9, -28.1], [2.6, -28.4]], [[21.5, -32.7], [28.3, -32], [27, -76.5], [19.6, -75.8]], [[30.5, -32.2], [37.1, -31.6], [35.9, -76.1], [30.5, -77.4]]]) lay(ASPHALT, ring, 0.12, ASPHALT);
  lay(BRICK, [[-7.3, -19.1], [3, -19.2], [2.6, -28.4], [-8, -27.9]], 0.13, BRICK); lay(BRICK, [[15, -28.5], [36.9, -28.1], [37.1, -31.6], [21.5, -32.7]], 0.13, BRICK);
  // Pale paving from the platforms' side to the loop, around the garden, and between the lanes.
  for (const ring of [[[-48, -14.5], [-45.1, -19.2], [37.3, -18.9], [41, -18.8], [41, 1], [-48, 1]], [[-51.2, -47], [-48.2, -47.7], [-45.1, -19.2], [-48, -14.5]], [[-10.5, -35.6], [-8, -27.9], [2.6, -28.4], [15, -28.5], [21.5, -32.7], [17.5, -36.5], [-2.7, -36.6]], [[17.5, -36.5], [21.5, -32.7], [19.6, -75.8], [15.7, -73.3]], [[28.3, -32], [30.5, -32.2], [30.5, -77.4], [27, -76.5]], [[37.3, -18.9], [41, -18.8], [39.4, -75], [35.9, -76.1]]]) lay(PAVING, ring, 0.24, CURB);
  // White lines: a row of parking spots on each side of the brick, and arrows' dashes in the lanes.
  for (let u = -34; u < 36; u += 5.6) if (u < -10 || u > 5) lay(WHITE, [[u, -21.3], [u + 0.12, -21.3], [u + 0.12, -19.25], [u, -19.25]], 0.135);
  for (const [u, v0, v1] of [[24.6, -72, -36], [33.4, -72, -36]]) for (let v = v0; v < v1; v += 6) lay(WHITE, [[u - 0.07, v], [u + 0.07, v], [u + 0.07, v + 2.4], [u - 0.07, v + 2.4]], 0.135);
  // The garden: grass, a round of gravel, four curved beds, and the fountain.
  const [fu, fv] = [-3.2, -51.3], ring = (r, a0 = 0, a1 = 2 * PI, n = 36) => Array.from({ length: n + (a1 - a0 < 6 ? 1 : 0) }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [fu + r * cos(a), fv + r * sin(a)]; });
  for (const r of [[[-37.3, -34.4], [-32.1, -28.3], [-8, -27.9], [-10.5, -35.6], [-20, -45], [-38.7, -50.6]], [[-10.5, -35.6], [-2.7, -36.6], [17.5, -36.5], [15.7, -73.3], [11.3, -72.6], [-20, -59.6], [-20, -45]], [[-38.7, -50.6], [-20, -45], [-20, -59.6], [-37.1, -53.2]]]) lay(GRASS, r, 0.18, CURB);
  lay(GRAVEL, ring(13.4), 0.21); lay(GRAVEL, [[-9, -36.4], [-3, -36.6], [-1, -39.5], [-7, -39.5]], 0.21);
  const base = groundAt(fu, fv);
  for (let q = 0; q < 4; q++) {
    const a0 = (q / 4) * 2 * PI + 0.35, a1 = a0 + 0.87, bed = [...ring(7.6, a0, a1, 8), ...ring(5.6, a0, a1, 8).reverse()]; lay(SOIL, bed, 0.3, CURB);
    for (let i = 0; i < 9; i++) { const a = a0 + ((i + 0.5) / 9) * (a1 - a0), r = i % 2 ? 6.2 : 7, u = fu + r * cos(a), v = fv + r * sin(a), y = groundAt(u, v) + 0.25; k.turned(i % 3 ? LEAF : LIGHT, u, v, [[0.38, y], [0.5, y + 0.22], [0.34, y + 0.46], [0.05, y + 0.56]], 7); }
  }
  k.turned(STONE, fu, fv, [[2.3, base - 0.3], [2.3, base + 0.55], [2.4, base + 0.6], [2.4, base + 0.72], [2.05, base + 0.72], [2.05, base + 0.5]], 28); k.lid(WATER, ring(2.06, 0, 2 * PI, 28), base + 0.56); k.turned(STONE, fu, fv, [[0.4, base + 0.5], [0.22, base + 0.8], [0.2, base + 1.4], [0.95, base + 1.62], [1, base + 1.72], [0.15, base + 1.66], [0.12, base + 2.1], [0.02, base + 2.2]], 16);
  // Beds with low shrubs on the paving, and benches between them.
  for (const [bed, n] of [[[[-34.8, -15.9], [-26.4, -14.8], [-27.2, -10.6], [-33.4, -12.4]], 7], [[[-23.6, -10.4], [-21.4, -10.8], [-13.4, -14.9], [-15, -15.7], [-21.6, -14.6]], 6], [[[13, -15.6], [16, -12.4], [31, -16], [30.6, -17.2]], 9], [[[20.4, -7.6], [22.4, -7.2], [32, -11.4], [30.2, -12.6]], 7]]) {
    lay(SOIL, bed, 0.36, CURB); const c = [0, 1].map((j) => bed.reduce((t, q) => t + q[j], 0) / bed.length);
    for (let i = 0; i < n; i++) { const e = bed[i % bed.length], f = bed[(i + 1) % bed.length], t = 0.35 + 0.3 * (i % 2), w = 0.45 + 0.12 * (i % 3), u = c[0] + ((e[0] + (f[0] - e[0]) * t) - c[0]) * w * 1.3, v = c[1] + ((e[1] + (f[1] - e[1]) * t) - c[1]) * w * 1.3, y = groundAt(u, v) + 0.3, h = 0.5 + 0.22 * (i % 3); k.turned(i % 3 ? LEAF : LIGHT, u, v, [[0.42, y], [0.6, y + h * 0.4], [0.42, y + h * 0.8], [0.06, y + h]], 8); }
  }
  for (const [u, v] of [[-9.8, -12.6], [-7.5, -10.4], [-4.4, -14.5], [-0.5, -9.9], [2.5, -11.9], [7.3, -9.8], [3.9, -16.3]]) { const y = groundAt(u, v) + 0.24, plan = box(u - 0.9, u + 0.9, v - 0.25, v + 0.25); k.lid(SEAT, plan, y + 0.46); k.ledge(SEAT, plan, [[0, y + 0.38], [0, y + 0.46]]); for (const e of [-0.7, 0.7]) s.box(IRON, u + e, -v, 0.1, 0.4, y, y + 0.4); }
}
