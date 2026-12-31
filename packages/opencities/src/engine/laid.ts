import type { Ground } from "./hills.ts";
import type { Model } from "./models.ts";

/** Paving that is drawn lower than this over the ground is a floor to walk on, and anything higher is a bench, a wall or a roof. In meters. */
const MOST = 0.42;
/** Smaller triangles than this, in square meters, belong to plants and moldings. */
const LEAST = 0.03;
/** The side of a square in the index, in meters. */
const CELL = 4;
/** Flat triangles by the square they touch: nine numbers each. */
type Sheet = Map<number, number[]>;
const keyOf = (i: number, j: number) => (i + 20000) * 40000 + j + 20000;

/** The squares, paths and lawns that a landmark's own shape draws just over the ground, so that shoes and wheels stand on them and not in them. `corner` gives where a corner is, and `order` which three make a triangle. */
export function sheetOf(order: ArrayLike<number>, corner: (i: number) => [x: number, y: number, z: number], ground: Ground): Sheet {
  const sheet: Sheet = new Map();
  for (let t = 0; t + 2 < order.length; t += 3) {
    const a = corner(order[t]), b = corner(order[t + 1]), c = corner(order[t + 2]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, long = Math.hypot(nx, ny, nz);
    if (long < LEAST * 2 || ny < long * 0.94) continue;
    const over = (a[1] + b[1] + c[1]) / 3 - ground((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3);
    if (over <= 0.01 || over > MOST) continue;
    const x0 = Math.floor(Math.min(a[0], b[0], c[0]) / CELL), x1 = Math.floor(Math.max(a[0], b[0], c[0]) / CELL), z0 = Math.floor(Math.min(a[2], b[2], c[2]) / CELL), z1 = Math.floor(Math.max(a[2], b[2], c[2]) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = keyOf(i, j), l = sheet.get(k); if (l) l.push(...a, ...b, ...c); else sheet.set(k, [...a, ...b, ...c]); }
  }
  return sheet;
}

/** The same for a landmark's plain shape, whose corners are written as changes in decimeters. */
export function plainSheet({ corners, faces }: Pick<Model, "corners" | "faces">, ground: Ground): Sheet {
  const at = new Float64Array(corners.length), order: number[] = [];
  for (let i = 0; i < corners.length; i++) at[i] = corners[i] + (i > 2 ? at[i - 3] : 0);
  for (const face of faces) for (let i = 2; i < face.length; i++) order.push(face[i] as number);
  return sheetOf(order, (i) => [at[i * 3] / 10, at[i * 3 + 1] / 10, -at[i * 3 + 2] / 10], ground);
}

/** The height of the highest triangle over a spot, or -Infinity. */
export function heightOn(sheet: Sheet, x: number, z: number) {
  let up = -Infinity;
  const l = sheet.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (l) for (let i = 0; i < l.length; i += 9) {
    const ax = l[i], az = l[i + 2], bx = l[i + 3], bz = l[i + 5], cx = l[i + 6], cz = l[i + 8], all = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (!all) continue;
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / all, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / all;
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) up = Math.max(up, u * l[i + 1] + v * l[i + 4] + (1 - u - v) * l[i + 7]);
  }
  return up;
}

/** What landmarks lay on the ground, by their number. A detailed shape stands in for the plain one while it is shown. */
export function layingOf(ground: Ground) {
  const plain = new Map<number, Sheet>(), fine = new Map<number, Sheet>(), lawns = new Map<number, Sheet>();
  const at = (x: number, z: number) => { let up = -Infinity; for (const [index, sheet] of plain) up = Math.max(up, heightOn(fine.get(index) ?? sheet, x, z)); return up; };
  return {
    plain(index: number, model: Model) { if (!plain.has(index)) plain.set(index, plainSheet(model, ground)); },
    /** `lawn` is the part of it that is grass. It stays known after the detail has gone, because the ground doesn't change. */
    fine(index: number, sheet: Sheet | null, lawn?: Sheet) { if (sheet) fine.set(index, sheet); else fine.delete(index); if (lawn) lawns.set(index, lawn); },
    /** The height of what is laid over a spot, or -Infinity. */
    at,
    /** Whether a landmark lays grass or something hard on a spot, or null where it lays nothing. */
    kind(x: number, z: number): "lawn" | "hard" | null {
      let grass = -Infinity;
      for (const sheet of lawns.values()) grass = Math.max(grass, heightOn(sheet, x, z));
      const up = at(x, z);
      return grass > -Infinity && grass >= up - 0.01 ? "lawn" : up > -Infinity ? "hard" : null;
    },
  };
}
