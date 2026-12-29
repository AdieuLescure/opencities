// What `country.json` and the files in `low` hold. The builder writes them and the engine reads them.

/** The crops a field can be drawn as. Never move one, because the files count on the order. */
export const CROPS = ["wheat", "barley", "maize", "sunflower", "rape", "soy", "sorghum", "meadow", "fallow", "vine", "rows"];
/** What a pole carries: low voltage, or middle voltage with a crossarm. A transformer is added to either, and so is a mark for a pole that isn't in the register. */
export const KINDS = { low: 0, middle: 1, transformer: 2, guess: 4 };
/** Each file in `low` is a square with this many meters on a side, and the first one starts in the northwest corner. */
export const SECTOR = 256;
/** Plants above this many meters are trees, and stand in `trees.bin`. */
export const TALLEST = 3.2;

/** Heights in tenths of a meter, 0 where nothing grows. Kept as an empty stretch, a planted stretch, and the planted heights, over and over. The heights are to 20 cm, which packs far better.
 * @param {Uint8Array} cells */
export function packLow(cells) {
  const runs = [], high = [], put = (v) => { for (; v > 127; v >>= 7) runs.push((v & 127) | 128); runs.push(v); };
  for (let k = 0; k < cells.length; ) {
    let a = k; while (a < cells.length && !cells[a]) a++;
    let b = a; while (b < cells.length && cells[b]) high.push(Math.max(1, Math.round(cells[b++] / 2)));
    put(a - k); put(b - a); k = b;
  }
  const out = new Uint8Array(4 + runs.length + high.length);
  new DataView(out.buffer).setUint32(0, runs.length, true); out.set(runs, 4); out.set(high, 4 + runs.length);
  return out;
}
/** @param {Uint8Array} bytes */
export function unpackLow(bytes) {
  const cells = new Uint8Array(SECTOR * SECTOR), long = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
  let at = 4, high = 4 + long, k = 0;
  const take = () => { let v = 0; for (let s = 0; ; s += 7) { const b = bytes[at++]; v |= (b & 127) << s; if (b < 128) return v; } };
  while (at < 4 + long) { k += take(); for (let run = take(); run > 0; run--) cells[k++] = bytes[high++] * 2; }
  return cells;
}

/** A cell above this many tenths of a meter is the canopy of a wood, where the map has too many trees to draw each one. */
export const CANOPY = 34;
/** A cell of a sector with this value has grass and no plant that stands up. */
export const LAWN = 2;
/** A cell with one of these values has no plant that stands up either, but a floor that the land cover names. In `wild` nobody mows the grass. Every canopy is lower. */
export const FLOORS = { paved: 254, gravel: 252, earth: 250, wild: 248 };
/** What stands on the limit of a plot. Only `wall` was seen by the laser. The others are guesses: a low wall, a low wall with a railing, a wire mesh, and the posts and wires around a pasture. */
export const FENCES = { wall: 1, wallGuess: 2, railGuess: 3, meshGuess: 4, pasture: 5 };

/** How many squares of the height grid one piece of ground has along each side. See PATCH_CELLS in terrain.ts. */
export const PATCH = 32;
/** What a line of water is: one that always runs, or a bed that is only damp in summer. */
export const STREAMS = { water: 0, damp: 1 };
