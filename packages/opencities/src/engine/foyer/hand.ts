/** Two hands that hold a phone on its side, as numbers. Each is a soft union of round bones, turned into a skin of triangles. The avatars' own hands have no fingers that bend. Apart from three.js, so it can be tested. */
export type V = [x: number, y: number, z: number];
type Bone = { a: V; b: V; ra: number; rb: number };
const bone = (a: V, ra: number, b: V, rb: number): Bone => ({ a, b, ra, rb });
/** Half of the phone: how wide, high and thick it is, and its screen. It lies in the middle with x to the right, y up, and z toward the eyes. */
export const PHONE = { x: 0.0815, y: 0.0405, z: 0.0042, screen: { x: 0.0675, y: 0.03797 } };
/** The right hand: the thumb rests on the frame beside the screen, and the fingers hold the back. */
export const HAND: Bone[] = [
  // The palm, beside and behind the edge.
  bone([0.0995, 0.014, -0.015], 0.0125, [0.108, -0.038, -0.012], 0.0165), bone([0.0925, 0.02, -0.0185], 0.0115, [0.099, -0.036, -0.0205], 0.0145),
  // The ball of the thumb and the thumb.
  bone([0.1125, -0.047, -0.003], 0.0165, [0.1025, -0.0195, 0.0075], 0.0118), bone([0.1025, -0.0195, 0.0075], 0.0112, [0.0895, 0.0015, 0.0135], 0.0091), bone([0.0895, 0.0015, 0.0135], 0.0089, [0.0788, 0.0172, 0.0118], 0.0077),
  // Four fingers.
  ...([[0.0265, 0.0088, 0.044], [0.009, 0.0092, 0.04], [-0.009, 0.0088, 0.042], [-0.0255, 0.0076, 0.05]] as const).flatMap(([y, r, tip]) => [bone([0.0985, y * 0.94, -0.018], r * 1.08, [0.086, y, -0.0215], r), bone([0.086, y, -0.0215], r, [tip + 0.016, y + 0.002, -0.0165], r * 0.95), bone([tip + 0.016, y + 0.002, -0.0165], r * 0.95, [tip, y + 0.002, -0.0128], r * 0.82)]),
  // The wrist and the arm: wider than thick.
  bone([0.105, -0.047, -0.013], 0.0165, [0.127, -0.104, 0.004], 0.0195), bone([0.1155, -0.048, -0.009], 0.0165, [0.142, -0.099, 0.012], 0.0195), bone([0.134, -0.102, 0.008], 0.0225, [0.172, -0.19, 0.045], 0.029),
];
/** The sleeve, with its cuff. */
export const SLEEVE: Bone[] = [bone([0.1455, -0.127, 0.019], 0.0305, [0.215, -0.29, 0.088], 0.044), bone([0.1395, -0.113, 0.0135], 0.0285, [0.1465, -0.1295, 0.0205], 0.0315)];
/** The nail of the thumb: its middle, the way it points, and half its length and width. */
export const NAIL = { x: 0.0801, y: 0.0155, way: [-0.563, 0.826], long: 0.0066, wide: 0.0052 };

const near = (x: number, y: number, z: number, { a, b, ra, rb }: Bone) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - ra - (rb - ra) * t; };
/** How far a spot is from the skin: below 0 inside. `soft` is how wide two bones melt into each other. */
export function fieldOf(bones: Bone[], soft: number) {
  return (x: number, y: number, z: number) => { let d = near(x, y, z, bones[0]); for (let i = 1; i < bones.length; i++) { const e = near(x, y, z, bones[i]), h = Math.max(0, soft - Math.abs(d - e)) / soft; d = Math.min(d, e) - h * h * soft * 0.25; } return d; };
}
export type Skin = { position: Float32Array; normal: Float32Array; index: Uint32Array };
/** The surface where a field is 0, as smooth triangles about `step` wide. */
export function skinOf(field: (x: number, y: number, z: number) => number, from: V, to: V, step: number): Skin {
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((to[k] - from[k]) / step) + 1), value = new Float32Array(nx * ny * nz).fill(1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), B = 6, reach = step * B * 0.9;
  // Whole blocks far from the skin are left out.
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const m = field(from[0] + (i0 + B / 2) * step, from[1] + (j0 + B / 2) * step, from[2] + (k0 + B / 2) * step), far = Math.abs(m) > reach + step * 2;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) value[at(i, j, k)] = far ? m : field(from[0] + i * step, from[1] + j * step, from[2] + k * step);
  }
  const position: number[] = [], normal: number[] = [], index: number[] = [], cell = new Int32Array(nx * ny * nz).fill(-1), e = step * 0.5;
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
    let mask = 0; for (let c = 0; c < 8; c++) if (value[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c; if (!mask || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let c = 0; c < 8; c++) for (const b of [1, 2, 4]) { if (c & b) continue; const o = c | b; if (((mask >> c) & 1) === ((mask >> o) & 1)) continue; const p = value[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))], q = value[at(i + (o & 1), j + ((o >> 1) & 1), k + (o >> 2))], t = p / (p - q); sx += (c & 1) + (b === 1 ? t : 0); sy += ((c >> 1) & 1) + (b === 2 ? t : 0); sz += (c >> 2) + (b === 4 ? t : 0); n++; }
    let x = from[0] + (i + sx / n) * step, y = from[1] + (j + sy / n) * step, z = from[2] + (k + sz / n) * step, gx = 0, gy = 0, gz = 0;
    for (let r = 0; r < 2; r++) { const d = field(x, y, z); gx = field(x + e, y, z) - field(x - e, y, z); gy = field(x, y + e, z) - field(x, y - e, z); gz = field(x, y, z + e) - field(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; if (r === 0) { const m = Math.max(-step, Math.min(step, d)) * 0.8; x -= gx * m; y -= gy * m; z -= gz * m; } }
    cell[at(i, j, k)] = position.length / 3; position.push(x, y, z); normal.push(gx, gy, gz);
  }
  const quad = (a: number, b: number, c: number, d: number, turn: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (turn) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c); };
  for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
    const v = value[at(i, j, k)] < 0;
    if (v !== value[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], v);
    if (v !== value[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], v);
    if (v !== value[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], v);
  }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), index: Uint32Array.from(index) };
}
/** Everything of the right hand, or of its sleeve. */
export const handSkin = (step = 0.0013) => skinOf(fieldOf(HAND, 0.0065), [0.03, -0.215, -0.045], [0.215, 0.05, 0.085], step);
export const sleeveSkin = (step = 0.0034) => skinOf(fieldOf(SLEEVE, 0.004), [0.095, -0.345, -0.04], [0.27, -0.075, 0.145], step);
/** The nail, as a thin sheet just above the skin. `rings` goes from 0 in its middle to 1 at its edge, and `along` from -1 at its root to 1 at its tip. */
export function nailSkin(turns = 40, rounds = 7): Skin & { ring: Float32Array; along: Float32Array } {
  const field = fieldOf(HAND, 0.0065), [wx, wy] = NAIL.way, position: number[] = [], normal: number[] = [], ring: number[] = [], along: number[] = [], index: number[] = [], e = 0.0003;
  const add = (t: number, k: number) => {
    // A rounded rectangle, with a flatter tip.
    const c = Math.cos(t), s = Math.sin(t), l = (Math.abs(c) ** 2.7 + Math.abs(s) ** 2.7) ** (-1 / 2.7) * k, a = c * l, b = s * l, x = NAIL.x + wx * a * NAIL.long + wy * b * NAIL.wide, y = NAIL.y + wy * a * NAIL.long - wx * b * NAIL.wide;
    let high = 0.04, low = 0.011; for (let i = 0; i < 26; i++) { const m = (high + low) / 2; if (field(x, y, m) > 0) high = m; else low = m; }
    const g: V = [field(x + e, y, high) - field(x - e, y, high), field(x, y + e, high) - field(x, y - e, high), field(x, y, high + e) - field(x, y, high - e)], n = Math.hypot(...g), up = 0.00012 + 0.00028 * (1 - k ** 4);
    position.push(x + (g[0] / n) * up, y + (g[1] / n) * up, high + (g[2] / n) * up); normal.push(g[0] / n, g[1] / n, g[2] / n); ring.push(k); along.push(a);
  };
  add(0, 0); for (let i = 1; i <= rounds; i++) for (let j = 0; j < turns; j++) add((j / turns) * Math.PI * 2, i / rounds);
  for (let j = 0; j < turns; j++) { const n = (j + 1) % turns; index.push(0, 1 + n, 1 + j); for (let i = 0; i + 1 < rounds; i++) { const o = 1 + i * turns, q = o + turns; index.push(o + j, o + n, q + n, o + j, q + n, q + j); } }
  return { position: Float32Array.from(position), normal: Float32Array.from(normal), index: Uint32Array.from(index), ring: Float32Array.from(ring), along: Float32Array.from(along) };
}
