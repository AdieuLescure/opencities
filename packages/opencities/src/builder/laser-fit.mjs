// Finds how far a map's outlines lie from what the laser scan and the photo show, a little differently in each quarter.
// A vector map has a record of every house, but it can be off by two meters where it came from the land register. The scan has no names, and its roofs are where they are.
// One house says little, because its eaves hang over and trees touch it. So all houses around a spot are asked together which shift fits them best.

/** How far a map may be off, and the steps that are tried, in meters. */
const FAR = 4, STEP = 0.5, SIDE = Math.round((2 * FAR) / STEP) + 1;
/** How far around a spot houses and streets are asked, and how many samples a spot needs before it has a say. */
const CELL = 150, LEAST = 400;

/** The top of the parabola that lies closest to five values in a row, in steps from the middle one, or null where they don't rise to a top. */
const topOf = (v) => { const curve = (2 * v[0] - v[1] - 2 * v[2] - v[3] + 2 * v[4]) / 14, slope = (2 * v[4] + v[3] - v[1] - 2 * v[0]) / 10; return curve < 0 ? -slope / (2 * curve) : null; };
/** Where the shift of a table of scores is best, between the steps too, or null when the best lies at the rim or doesn't stand out. */
export function peakOf(table) {
  let at = 0;
  for (let k = 0; k < table.length; k++) if (table[k] > table[at]) at = k;
  let [i, j, dx, dy] = [at % SIDE, Math.floor(at / SIDE), 0, 0];
  // Around a flat top, the first look can be beside its middle.
  for (let turn = 0; turn < 3; turn++) {
    if (i < 2 || j < 2 || i > SIDE - 3 || j > SIDE - 3) return null;
    const near = [-2, -1, 0, 1, 2];
    [dx, dy] = [topOf(near.map((d) => table[j * SIDE + i + d])), topOf(near.map((d) => table[(j + d) * SIDE + i]))];
    if (dx === null || dy === null) return null;
    const [a, b] = [Math.round(Math.max(-1, Math.min(1, dx))), Math.round(Math.max(-1, Math.min(1, dy)))];
    if (!a && !b) break;
    i += a; j += b;
  }
  return Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5 ? null : { dx: (i + dx) * STEP - FAR, dy: (j + dy) * STEP - FAR };
}

/** Adds up `pairs` of spots, [inside x, y, outside x, y], for every shift. `full` says how much of a spot is covered, from 0 to 1. */
function tally(tables, pairs, full) {
  for (const [ax, ay, bx, by, w = 1] of pairs) {
    const x = (ax + bx) / 2, y = (ay + by) / 2, k = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
    let t = tables.get(k);
    if (!t) tables.set(k, (t = { n: 0, x: 0, y: 0, score: new Float64Array(SIDE * SIDE) }));
    t.n++; t.x += x; t.y += y;
    for (let j = 0, at = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++, at++) { const dx = i * STEP - FAR, dy = j * STEP - FAR; t.score[at] += w * (full(ax + dx, ay + dy) - full(bx + dx, by + dy)); }
  }
}
/** One shift for each square of the town, from it and the eight around it. */
function spotsOf(tables) {
  const out = [];
  for (const [k, t] of tables) {
    const [i, j] = k.split(",").map(Number), score = new Float64Array(SIDE * SIDE);
    let n = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const o = tables.get(`${i + a},${j + b}`); if (!o) continue; const w = a || b ? 0.5 : 1; n += o.n * w; for (let q = 0; q < score.length; q++) score[q] += o.score[q] * w; }
    const peak = n >= LEAST ? peakOf(score) : null;
    if (peak) out.push({ x: t.x / t.n, y: t.y / t.n, n, ...peak });
  }
  return out;
}
const total = (tables) => { const score = new Float64Array(SIDE * SIDE); for (const t of tables.values()) for (let q = 0; q < score.length; q++) score[q] += t.score[q]; return peakOf(score); };

/**
 * `grids` are what `readGrids` in `france-roofs.mjs` returns: heights in decimeters and a photo, both with a value for each square meter.
 * `houses(rings)` and `streets(lines)` return `{ all, spots }`: the shift that fits everything, and one for each quarter. Rings and lines are in meters from the center, and each line has its width first.
 */
export function laserFit({ up, photo, n, half }, { empty = -32768 } = {}) {
  const cell = (x, y) => { const c = Math.floor(x + half), r = Math.floor(half - y); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
  const roof = (x, y) => { const k = cell(x, y); return k < 0 || up[k] === empty ? 0.5 : up[k] >= 20 ? 1 : 0; };
  /** A road has nothing on it and isn't green. */
  const taken = (x, y) => { const k = cell(x, y); if (k < 0) return 0.5; if (up[k] === empty) return 0.7; if (up[k] >= 8) return 1; const [r, g, b] = [photo[k * 3], photo[k * 3 + 1], photo[k * 3 + 2]]; return Math.min(1, Math.max(0, (g - Math.max(r, b) + 4) / 12)); };
  const result = (tables) => ({ all: total(tables), spots: spotsOf(tables) });
  return {
    houses(rings) {
      const tables = new Map();
      for (const ring of rings) {
        const turn = Math.sign(ring.reduce((s, [x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return s + (x - ring[0][0]) * (b - ring[0][1]) - (a - ring[0][0]) * (y - ring[0][1]); }, 0)), pairs = [];
        ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long < 3) return; const u = (b[0] - a[0]) / long, v = (b[1] - a[1]) / long, m = Math.floor(long - 1); for (let k = 0; k <= m; k++) { const t = (long - m) / 2 + k, x = a[0] + u * t, y = a[1] + v * t, d = 1 * turn; pairs.push([x - v * d, y + u * d, x + v * d, y - u * d]); } });
        tally(tables, pairs, roof);
      }
      return result(tables);
    },
    streets(lines) {
      const tables = new Map();
      for (const [wide, line] of lines) for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [line[i], line[i + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), pairs = [];
        if (long < 12) continue;
        const u = (b[0] - a[0]) / long, v = (b[1] - a[1]) / long;
        for (let t = 5; t < long - 5; t += 2) for (const side of [1, -1]) for (const [near, far] of [[wide / 2 - 0.7, wide / 2 + 0.8], [wide / 2 - 1.5, wide / 2 + 2]]) { const x = a[0] + u * t, y = a[1] + v * t; pairs.push([x - v * far * side, y + u * far * side, x - v * near * side, y + u * near * side]); }
        tally(tables, pairs, taken);
      }
      return result(tables);
    },
  };
}
