/** Collects boxes, bars and tubes of the hall into one mesh, so all of it is drawn at once. Every corner has a color and a kind, which says how `surface.ts` paints it. */
import * as THREE from "three";

/** How a surface is painted. Never move one, because the shader counts on the numbers. */
export const KIND = { paint: 0, wall: 1, ceiling: 2, steel: 3, duct: 4, window: 5, lamp: 6, wood: 7, glass: 8, brick: 9, plastic: 10, concrete: 11 };
export type Kind = keyof typeof KIND;
type P = [x: number, y: number, z: number];

export function shapes() {
  const position: number[] = [], normal: number[] = [], color: number[] = [], kind: number[] = [], index: number[] = [], paints = new Map<string, number[]>();
  const paint = (hex: string) => { let c = paints.get(hex); if (!c) paints.set(hex, c = new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace).toArray()); return c; };
  const put = (p: P, n: P, k: Kind, c: string) => { position.push(...p); normal.push(...n); color.push(...paint(c)); kind.push(KIND[k]); return position.length / 3 - 1; };
  /** Four corners, counterclockwise from the side people see. */
  const quad = (k: Kind, c: string, a: P, b: P, d: P, e: P) => {
    // From the diagonals, because a triangle repeats a corner.
    const u = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], v = [e[0] - b[0], e[1] - b[1], e[2] - b[2]], n: P = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    n[0] /= l; n[1] /= l; n[2] /= l;
    const i = put(a, n, k, c); put(b, n, k, c); put(d, n, k, c); put(e, n, k, c); index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const box = (k: Kind, c: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, /** Sides nobody sees. */ skip = "") => {
    if (!skip.includes("x")) quad(k, c, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!skip.includes("X")) quad(k, c, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    if (!skip.includes("y")) quad(k, c, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (!skip.includes("Y")) quad(k, c, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes("z")) quad(k, c, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    if (!skip.includes("Z")) quad(k, c, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3();
  /** A straight bar with a rectangular section, `wide` across the hall's length or, for bars along it, sideways. */
  const bar = (k: Kind, c: string, a: P, b: P, wide: number, high: number) => {
    A.set(...a); B.set(...b); D.copy(B).sub(A).normalize();
    S.set(1, 0, 0); if (Math.abs(D.x) > 0.9) S.set(0, 0, 1);
    U.crossVectors(S, D).normalize(); S.crossVectors(D, U).normalize();
    const at = (e: THREE.Vector3, s: number, u: number): P => [e.x + S.x * s * wide / 2 + U.x * u * high / 2, e.y + S.y * s * wide / 2 + U.y * u * high / 2, e.z + S.z * s * wide / 2 + U.z * u * high / 2];
    const ring: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [p, q] = [ring[i], ring[(i + 1) % 4]]; quad(k, c, at(A, ...q), at(A, ...p), at(B, ...p), at(B, ...q)); }
    quad(k, c, at(A, -1, -1), at(A, 1, -1), at(A, 1, 1), at(A, -1, 1)); quad(k, c, at(B, 1, -1), at(B, -1, -1), at(B, -1, 1), at(B, 1, 1));
  };
  /** A round tube through several spots, with smooth sides. */
  const tube = (k: Kind, c: string, line: P[], r: number, sides = 16, caps = true) => {
    const spots = line.map((p) => new THREE.Vector3(...p)), up = new THREE.Vector3(), rings: number[] = [];
    let side = new THREE.Vector3();
    spots.forEach((p, i) => {
      const way = new THREE.Vector3().subVectors(spots[Math.min(spots.length - 1, i + 1)], spots[Math.max(0, i - 1)]).normalize();
      if (!i) side.crossVectors(way, Math.abs(way.y) > 0.9 ? up.set(1, 0, 0) : up.set(0, 1, 0)).normalize(); else side = side.clone().addScaledVector(way, -side.dot(way)).normalize();
      const other = new THREE.Vector3().crossVectors(way, side);
      rings.push(position.length / 3);
      for (let j = 0; j <= sides; j++) { const a = (j / sides) * Math.PI * 2, n: P = [0, 0, 0]; (["x", "y", "z"] as const).forEach((q, m) => { n[m] = side[q] * Math.cos(a) + other[q] * Math.sin(a); }); put([p.x + n[0] * r, p.y + n[1] * r, p.z + n[2] * r], n, k, c); }
      if (caps && (!i || i === spots.length - 1)) { const e = i ? 1 : -1, n: P = [way.x * e, way.y * e, way.z * e], m = put([p.x, p.y, p.z], n, k, c); for (let j = 0; j <= sides; j++) { const q = (rings[i] + j) * 3; put([position[q], position[q + 1], position[q + 2]], n, k, c); } for (let j = 0; j < sides; j++) index.push(m, i ? m + 1 + j : m + 2 + j, i ? m + 2 + j : m + 1 + j); }
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < sides; j++) { const a = rings[i] + j, b = rings[i + 1] + j; index.push(a, a + 1, b, b, a + 1, b + 1); }
  };
  return {
    quad, box, bar, tube,
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute("aPaint", new THREE.Float32BufferAttribute(color, 3)); g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 1));
      g.setIndex(index);
      return g;
    },
  };
}
