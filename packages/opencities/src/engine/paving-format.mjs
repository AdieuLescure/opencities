// The streets of a map as one network of surfaces that never overlap: roadway, curb, sidewalk, verge, paving for people on foot, and islands.
// The builder cuts it into square tiles, and the viewer draws the same outlines from any distance.

/** How wide a tile is, in meters, and how many steps of an outline make a meter. */
export const TILE = 64, UNIT = 50;
/** Each kind of surface, in the order they are kept. */
export const SURFACES = ["road", "curb", "walk", "verge", "plaza", "island"];
/** How high a curb, a sidewalk and an island stand above the roadway, in meters. */
export const CURB = 0.16;

/** One tile: its column east and row north of the center, and for each kind of surface its shapes. A shape is an outline and its holes, each as a list of x and y in meters from the center. */
/** @typedef {{ i: number, j: number, shapes: Record<string, number[][][]> }} Tile */

/** Writes a tile as numbers: column, row, then for each kind its number of shapes, and for each shape its rings, as steps from the corner before. @param {Tile} tile */
export function packTile({ i, j, shapes }) {
  const out = [i, j], x0 = i * TILE * UNIT, y0 = j * TILE * UNIT;
  for (const kind of SURFACES) {
    const list = shapes[kind] ?? [];
    out.push(list.length);
    for (const rings of list) {
      out.push(rings.length);
      for (const ring of rings) {
        out.push(ring.length / 2);
        let [a, b] = [x0, y0];
        for (let k = 0; k < ring.length; k += 2) { const x = Math.round(ring[k] * UNIT), y = Math.round(ring[k + 1] * UNIT); out.push(x - a, y - b); [a, b] = [x, y]; }
      }
    }
  }
  return out;
}

/** Reads one tile again. @param {number[]} list @returns {Tile} */
export function openTile(list) {
  let at = 2;
  const [i, j] = list, x0 = i * TILE * UNIT, y0 = j * TILE * UNIT, /** @type {Tile["shapes"]} */ shapes = {};
  for (const kind of SURFACES) shapes[kind] = Array.from({ length: list[at++] }, () => Array.from({ length: list[at++] }, () => {
    const ring = new Array(list[at++] * 2);
    let [a, b] = [x0, y0];
    for (let k = 0; k < ring.length; k += 2) { a += list[at++]; b += list[at++]; ring[k] = a / UNIT; ring[k + 1] = b / UNIT; }
    return ring;
  }));
  return { i, j, shapes };
}

/** Whether a spot lies in a shape, counting its holes. @param {number[][]} rings @param {number} x @param {number} y */
export function inShape(rings, x, y) {
  let is = false;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) is = !is;
  return is;
}

/** Tells which kind of surface lies at a spot, in meters east and north of the center, or null beside the streets. @param {number[][]} tiles */
export function surfacesOf(tiles) {
  const lists = new Map(tiles.map((t) => [`${t[0]},${t[1]}`, t])), open = new Map();
  const at = (/** @type {number} */ i, /** @type {number} */ j) => {
    const k = `${i},${j}`;
    if (!open.has(k)) {
      const list = lists.get(k), tile = list && openTile(list);
      open.set(k, tile ? SURFACES.flatMap((kind) => tile.shapes[kind].map((rings) => {
        const r = rings[0]; let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let n = 0; n < r.length; n += 2) { a = Math.min(a, r[n]); b = Math.min(b, r[n + 1]); c = Math.max(c, r[n]); d = Math.max(d, r[n + 1]); }
        return { kind, rings, a, b, c, d };
      })) : []);
    }
    return open.get(k);
  };
  return (/** @type {number} */ x, /** @type {number} */ y) => {
    for (const s of at(Math.floor(x / TILE), Math.floor(y / TILE))) if (x >= s.a && x <= s.c && y >= s.b && y <= s.d && inShape(s.rings, x, y)) return s.kind;
    return null;
  };
}
