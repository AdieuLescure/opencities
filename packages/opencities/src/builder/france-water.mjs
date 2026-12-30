// Which of the map's water areas really hold water, from the ground that IGN's laser scan measured. In France many of them came from the land register, where the area of a stream is its plot: both banks and all.
import { boxOf, inside } from "./geo.mjs";

const /** Side of the squares in which the height of the water is looked up, in meters. */ TILE = 20, /** Ground this far above the water nearby is dry. */ DRY = 0.5;
export const /** Less than this share of a water area is level where it is really the plot of a stream. */ LEVEL = 0.62, /** A river that is wetter than this keeps its outline. */ WET = 0.93;
const low = (l) => l.sort((a, b) => a - b)[Math.floor(l.length * 0.05)], area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** How a water area lies on the measured ground: which spots are inside it, and how far each lies below the line where the water ends. */
export function levelOf(ring, real, side, half) {
  const gap = (2 * half) / (side - 1), spot = (v) => (v + half) / gap, [a, b, c, d] = boxOf(ring), i0 = Math.max(0, Math.floor(spot(a)) - 1), j0 = Math.max(0, Math.floor(spot(b)) - 1), i1 = Math.min(side - 1, Math.ceil(spot(c)) + 1), j1 = Math.min(side - 1, Math.ceil(spot(d)) + 1), wide = i1 - i0 + 1, tall = j1 - j0 + 1, below = new Float32Array(wide * tall).fill(NaN), tiles = new Map();
  const key = (i, j) => [Math.floor((i * gap) / TILE), Math.floor((j * gap) / TILE)];
  // Crossings of each row with the outline, so a river of 8 km is read quickly.
  for (let j = 0; j < tall; j++) {
    const z = (j + j0) * gap - half, cuts = []; ring.forEach(([x, y], n) => { const [u, v] = ring[(n + 1) % ring.length]; if (y > z !== v > z) cuts.push(x + ((z - y) * (u - x)) / (v - y)); }); cuts.sort((p, q) => p - q);
    for (let n = 0; n + 1 < cuts.length; n += 2) for (let i = Math.max(i0, Math.ceil(spot(cuts[n]))); i <= Math.min(i1, Math.floor(spot(cuts[n + 1]))); i++) { const h = real[(j + j0) * side + i]; if (!Number.isFinite(h)) continue; below[j * wide + i - i0] = h; const k = key(i, j + j0).join(); if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(h); }
  }
  const levels = new Map(); let all = 0, wet = 0;
  for (const k of tiles.keys()) { const [p, q] = k.split(",").map(Number); levels.set(k, low([-1, 0, 1].flatMap((u) => [-1, 0, 1].flatMap((v) => tiles.get(`${p + u},${q + v}`) ?? [])))); }
  for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) { const k = j * wide + i; if (Number.isNaN(below[k])) continue; below[k] = levels.get(key(i + i0, j + j0).join()) + DRY - below[k]; all++; if (below[k] > 0) wet++; }
  return { below, wide, tall, at: (i, j) => [(i + i0) * gap - half, (j + j0) * gap - half], share: all > 3 ? wet / all : 1 };
}

/** The outline of the wet part of a water area. Small puddles and small dry spots are left out, and a dry island is cut out through a slit, since a water area has no holes. */
export function shoreOf({ below, wide, tall, at }, { least = 300 } = {}) {
  const v = (i, j) => { const b = i < 0 || j < 0 || i >= wide || j >= tall ? NaN : below[j * wide + i]; return Number.isNaN(b) ? -0.5 : Math.max(-0.5, Math.min(0.5, b)) || -1e-3; }, next = new Map();
  const point = (i, j, u, w) => { const t = v(i, j) / (v(i, j) - v(u, w)), [a, b] = at(i, j), [c, d] = at(u, w); return [a + (c - a) * t, b + (d - b) * t]; }, name = (p) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
  const go = (a, b) => { if (name(a) !== name(b)) next.set(name(a), { p: a, to: name(b) }); };
  // Each square between four spots adds the piece of shore that crosses it, with the water on the same side.
  for (let j = -1; j < tall; j++) for (let i = -1; i < wide; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], w = c.map((q) => v(...q) > 0), inn = [], out = [];
    if (w.every(Boolean) || !w.some(Boolean)) continue;
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; if (w[k] && !w[n]) out.push([k, point(...c[k], ...c[n])]); if (!w[k] && w[n]) inn.push([k, point(...c[n], ...c[k])]); }
    for (const [k, p] of out) { const [, q] = inn.toSorted((a, b) => ((a[0] - k + 4) % 4) - ((b[0] - k + 4) % 4))[0]; go(p, q); }
  }
  const rings = [];
  while (next.size) { const ring = []; let k = next.keys().next().value; while (next.has(k)) { const n = next.get(k); next.delete(k); ring.push(n.p); k = n.to; } if (ring.length > 3) rings.push(ring); }
  const big = rings.filter((r) => Math.abs(area(r)) >= least).map((r) => plain(r, 0.8)).filter((r) => r.length > 3); if (!big.length) return [];
  const sign = Math.sign(area(big.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a)))), outer = big.filter((r) => Math.sign(area(r)) === sign), holes = big.filter((r) => Math.sign(area(r)) !== sign);
  return outer.map((ring) => {
    let own = holes.filter((h) => inside(h[0], ring));
    while (own.length) {
      // The nearest dry island first, so that no slit runs through another one.
      let best = [Infinity]; for (const h of own) for (let i = 0; i < h.length; i++) for (let j = 0; j < ring.length; j++) { const d = Math.hypot(h[i][0] - ring[j][0], h[i][1] - ring[j][1]); if (d < best[0]) best = [d, h, i, j]; }
      const [, h, i, j] = best; ring = [...ring.slice(0, j + 1), ...h.slice(i), ...h.slice(0, i + 1), ...ring.slice(j)]; own = own.filter((o) => o !== h);
    }
    return ring;
  });
}

/** Leaves out points of a closed outline that lie within `off` meters of the line between others. */
function plain(ring, off) {
  const keep = new Uint8Array(ring.length + 1), all = [...ring, ring[0]], far = ring.reduce((m, p, i) => (Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]) > Math.hypot(ring[m][0] - ring[0][0], ring[m][1] - ring[0][1]) ? i : m), 0), todo = [[0, far], [far, ring.length]]; keep[0] = keep[far] = 1;
  while (todo.length) { const [a, b] = todo.pop(), [p, q] = [all[a], all[b]], dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy || 1; let most = off, at = -1; for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((all[i][0] - p[0]) * dx + (all[i][1] - p[1]) * dy) / l)), d = Math.hypot(p[0] + dx * t - all[i][0], p[1] + dy * t - all[i][1]); if (d > most) { most = d; at = i; } } if (at > 0) { keep[at] = 1; todo.push([a, at], [at, b]); } }
  return ring.filter((_, i) => keep[i]);
}

/**
 * The water areas that hold water, as { water, plots, shores }. `rings` and `lines` are in meters, east and south, and `lines` are the streams and rivers of BD TOPO as { wide, points }.
 * An area that isn't level, with a stream in it, is that stream's plot: it goes into `plots`, and the stream is drawn in its measured bed. A river's area ends at its measured shore.
 */
export function waterOf(rings, lines, real, side, half) {
  const water = [], plots = []; let shores = 0;
  for (const ring of rings) {
    const [a, b, c, d] = boxOf(ring), through = lines.filter((l) => l.points.some((p) => p[0] > a && p[0] < c && p[1] > b && p[1] < d && inside(p, ring)));
    if (!through.length) { water.push(ring); continue; }
    const level = levelOf(ring, real, side, half), river = through.some((l) => l.wide);
    if (!river && level.share < LEVEL) { plots.push(ring); continue; }
    const shore = river && level.share < WET ? shoreOf(level) : []; if (shore.length) { shores++; water.push(...shore); } else water.push(ring);
  }
  return { water, plots, shores };
}
