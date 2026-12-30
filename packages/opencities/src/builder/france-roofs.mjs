// The roof of every building in a French town, from IGN's laser scan (LiDAR HD) and aerial photo (BD ORTHO), and wall colors from what its national map says about each building. No account is needed.
import sharp from "sharp";
import { franceGround, lambert93 } from "./france.mjs";
import { area, inside, METERS, project, tidy } from "./geo.mjs";
import { cells } from "./measure.mjs";
import { getBytes } from "./net.mjs";
import { EMPTY, fitRoofs, linesOf } from "./prague.mjs";
import { solemn } from "./sections.mjs";

export const SURFACE = { name: "IGN, LiDAR HD", license: "Licence Ouverte 2.0", url: "https://www.data.gouv.fr/datasets/mns-lidar-hd", used: "Heights and shapes of roofs" };
const TILE = 1000, GRID = "ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93";
const layer = (name, format, [x, y]) => getBytes(`https://data.geopf.fr/wms-r?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: name, STYLES: "", CRS: "EPSG:2154", BBOX: [x, y, x + TILE, y + TILE].join(","), WIDTH: TILE, HEIGHT: TILE, FORMAT: format })}`, { timeout: 120_000 });

/** Outlines with a number from here on were mapped in 2022 or later, so they may be newer than the scan. */
const RECENT = 1e9;
/** Whether an outline without a roof is a house that is gone. `size` is its area and `open` how many of its cells the scan saw as open ground, so a roof under trees stays. */
export const vanished = (id, size, open) => id < RECENT && open >= 12 && open * 4 > size * 3;
/** Takes the blue haze off the photo. It also pales every color, so tiles get theirs back below. */
const HAZE = [1.07, 1, 0.9];

/** A number from 0 to 1 that is always the same for one building. */
export const rollOf = (id, salt = "") => { let h = 2166136261; for (const c of `${id}${salt}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32; };

/** The color in `list` closest to one from the photo. */
export const nearest = (list, [r, g, b]) => list.reduce((best, c) => { const d = [1, 3, 5].reduce((s, i, k) => s + (parseInt(c.slice(i, i + 2), 16) - [r, g, b][k]) ** 2, 0); return d < best[0] ? [d, c] : best; }, [Infinity, ""])[1];

/** Every square meter of the map, row by row from the northwest: how high its roof stands above the bare ground in decimeters, and its color in the photo. Trees over a roof count as not seen. */
export async function readGrids(box, center, say) {
  const half = Math.ceil(((box[2] - box[0]) * METERS) / 2), n = half * 2, up = new Int16Array(n * n).fill(EMPTY), photo = new Uint8Array(n * n * 3), { from } = project(center), bare = await franceGround(box, say);
  // The turn between France's grid and the map changes so little that a straight line between spots 64 m apart is right to a millimeter.
  const STEP = 64, wide = Math.ceil(n / STEP) + 1, FLOOR = 8, broad = Math.ceil(n / FLOOR) + 1, east = new Float64Array(wide * wide), north = new Float64Array(wide * wide), floor = new Float32Array(broad * broad);
  const spot = (c, r) => { const { lat, lon } = from([(c - half) * 2, (half - r) * 2]); return [lat, lon]; };
  for (let r = 0; r < wide; r++) for (let c = 0; c < wide; c++) [east[r * wide + c], north[r * wide + c]] = lambert93(...spot(c * STEP, r * STEP));
  for (let r = 0; r < broad; r++) for (let c = 0; c < broad; c++) floor[r * broad + c] = bare(...spot(c * FLOOR, r * FLOOR)) ?? NaN;
  const between = (list, w, x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, at = j * w + i; return (list[at] * (1 - u) + list[at + 1] * u) * (1 - v) + (list[at + w] * (1 - u) + list[at + w + 1] * u) * v; };
  const wanted = new Map();
  for (let r = 0; r < n; r += STEP / 2) for (let c = 0; c < n; c += STEP / 2) { const x = Math.floor(between(east, wide, c / STEP, r / STEP) / TILE), y = Math.floor(between(north, wide, c / STEP, r / STEP) / TILE); for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) wanted.set(`${x + i},${y + j}`, [(x + i) * TILE, (y + j) * TILE]); }
  const jobs = [...wanted.values()], all = jobs.length;
  say(`Reading ${all} squares of roofs and photo from France's laser scan...`);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job; (job = jobs.pop()); ) {
      const [seen, kinds, sky] = await Promise.all([layer(`IGNF_LIDAR-HD_MNS_${GRID}`, "image/x-bil;bits=32", job), ...[["IGNF_LIDAR-HD_CLASS", "image/png"], ["ORTHOIMAGERY.ORTHOPHOTOS", "image/jpeg"]].map(([name, format]) => layer(name, format, job).then((b) => sharp(b).removeAlpha().raw().toBuffer()))]);
      if (seen.length !== TILE * TILE * 4 || kinds.length !== TILE * TILE * 3 || sky.length !== kinds.length) throw new Error("France's roofs came back in another form.");
      const read = new DataView(seen.buffer, seen.byteOffset, seen.length), corners = [[0, 0], [TILE, 0], [0, TILE], [TILE, TILE]];
      // The square in the map's own rows and columns, with room for the turn between the two grids.
      const e0 = between(east, wide, 0, 0), n0 = between(north, wide, 0, 0), far = wide - 1.001, ex = (between(east, wide, far, 0) - e0) / (far * STEP), nx = (between(north, wide, far, 0) - n0) / (far * STEP), ey = (between(east, wide, 0, far) - e0) / (far * STEP), ny = (between(north, wide, 0, far) - n0) / (far * STEP), det = ex * ny - ey * nx;
      const at = corners.map(([x, y]) => { const a = job[0] + x - e0, b = job[1] + y - n0; return [(a * ny - b * ey) / det, (b * ex - a * nx) / det]; }), [cs, rs] = [0, 1].map((k) => at.map((q) => q[k]));
      for (let r = Math.max(0, Math.floor(Math.min(...rs)) - 4); r < Math.min(n, Math.max(...rs) + 4); r++) for (let c = Math.max(0, Math.floor(Math.min(...cs)) - 4); c < Math.min(n, Math.max(...cs) + 4); c++) {
        const u = (c + 0.5) / STEP, v = (r + 0.5) / STEP, x = Math.floor(between(east, wide, u, v) - job[0]), y = Math.floor(job[1] + TILE - between(north, wide, u, v));
        if (x < 0 || y < 0 || x >= TILE || y >= TILE) continue;
        const k = r * n + c, t = y * TILE + x, high = read.getFloat32(t * 4, true), low = between(floor, broad, (c + 0.5) / FLOOR, (r + 0.5) / FLOOR), [red, green, blue] = [kinds[t * 3], kinds[t * 3 + 1], kinds[t * 3 + 2]];
        // The class map draws plants in green. Lawn and low bushes show the open ground of a yard.
        if (high > -50 && high < 5000 && !Number.isNaN(low) && (high - low < 1.5 || !(green > red + 30 && green > blue + 30))) up[k] = Math.round((high - low) * 10);
        for (let i = 0; i < 3; i++) photo[k * 3 + i] = sky[t * 3 + i];
      }
    }
  }));
  return { up, n, half, photo };
}

/** The two directions of an outline, along its longest wall and across it, with the middle and half the width in each. The longer one comes first. */
function axesOf(ring) {
  let long = 0, turn = 0;
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > long) [long, turn] = [d, Math.atan2(b[1] - a[1], b[0] - a[0])]; });
  return [turn, turn + Math.PI / 2].map((a) => { const on = ([x, y]) => x * Math.cos(a) + y * Math.sin(a), v = ring.map(on), low = Math.min(...v), high = Math.max(...v); return { a, on, mid: (low + high) / 2, half: (high - low) / 2 || 1 }; }).sort((p, q) => q.half - p.half);
}
/** How much of the rectangle around it an outline fills, from 0 to 1. */
const fills = (ring) => { const [p, q] = axesOf(ring); return area(ring) / (p.half * q.half); };

/** Cuts an outline with wings into pieces close to rectangles, along the lines of its own walls. No piece is under `least` square meters. Outlines are in half meters. */
export function wingsOf(ring, least = 46, depth = 3) {
  const own = fills(ring), size = area(ring), n = ring.length;
  if (own > 0.8 || depth === 0 || size < least * 2) return [ring];
  let best = null;
  const clockwise = ring.reduce((s, a, i) => { const b = ring[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) < 0;
  for (let i = 0; i < n; i++) {
    const at = ring[i], before = ring[(i + n - 1) % n], after = ring[(i + 1) % n], turn = (at[0] - before[0]) * (after[1] - at[1]) - (at[1] - before[1]) * (after[0] - at[0]);
    if (clockwise ? turn <= 0.5 : turn >= -0.5) continue;
    for (const from of [before, after]) {
      const l = Math.hypot(at[0] - from[0], at[1] - from[1]) || 1, d = [(at[0] - from[0]) / l, (at[1] - from[1]) / l];
      let near = Infinity, hit = null;
      for (let j = 0; j < n; j++) {
        if (j === i || (j + 1) % n === i) continue;
        const a = ring[j], b = ring[(j + 1) % n], e = [b[0] - a[0], b[1] - a[1]], k = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(k) < 1e-6) continue;
        const s = ((a[0] - at[0]) * e[1] - (a[1] - at[1]) * e[0]) / k, u = ((a[0] - at[0]) * d[1] - (a[1] - at[1]) * d[0]) / k;
        if (s > 0.5 && s < near && u >= 0 && u <= 1) [near, hit] = [s, [j, [at[0] + d[0] * s, at[1] + d[1] * s]]];
      }
      if (!hit) continue;
      const [j, q] = hit, one = [at], two = [q];
      for (let k = (i + 1) % n; ; k = (k + 1) % n) { one.push(ring[k]); if (k === j) break; }
      one.push(q);
      for (let k = (j + 1) % n; ; k = (k + 1) % n) { two.push(ring[k]); if (k === i) break; }
      const pair = [one, two].map((r) => tidy(r));
      if (pair.some((r) => !r || area(r) < least)) continue;
      const score = pair.reduce((s, r) => s + area(r) * fills(r), 0) / size;
      if (!best || score > best.score) best = { score, pair };
    }
  }
  return best && best.score > own + 0.05 ? best.pair.flatMap((r) => wingsOf(r, least, depth - 1)) : [ring];
}

/** Cuts an outline along a line. `on` tells how far a spot lies along the direction that the cut goes across. Gives the pieces below the line and above it. */
export function cutRing(ring, on, at) {
  const out = [], side = (q) => { const d = on(q) - at; return Math.abs(d) < 1e-6 ? 0 : Math.sign(d); };
  const split = (r) => {
    const hits = [], n = r.length;
    r.forEach((a, i) => { const b = r[(i + 1) % n], s = side(a), u = side(b); if (s * u < 0) { const t = (at - on(a)) / (on(b) - on(a)); hits.push({ i, q: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], up: u }); } else if (s === 0) { let j = i, k = i; do j = (j + n - 1) % n; while (side(r[j]) === 0 && j !== i); do k = (k + 1) % n; while (side(r[k]) === 0 && k !== i); if (side(r[j]) * side(r[k]) < 0 && side(r[(i + 1) % n]) !== 0) hits.push({ i, q: a, up: side(r[k]) }); } });
    if (hits.length < 2) { const s = r.reduce((t, q) => t + Math.max(-1, Math.min(1, on(q) - at)), 0); out.push({ ring: r, side: Math.sign(s) || 1 }); return; }
    // Along the line the outline goes in and out by turns, so its first two crossings are the ends of one cut through the inside.
    const [a, b] = hits, from = a.q, d = [b.q[0] - from[0], b.q[1] - from[1]], l = Math.hypot(...d) || 1, along = (q) => ((q[0] - from[0]) * d[0] + (q[1] - from[1]) * d[1]) / l;
    hits.sort((p, q) => along(p.q) - along(q.q));
    const [p, q] = hits.slice(0, 2).sort((x, y) => x.i - y.i), one = [p.q], two = [q.q];
    for (let k = p.i + 1; k <= q.i; k++) one.push(r[k]);
    one.push(q.q);
    for (let k = q.i + 1; k <= p.i + n; k++) two.push(r[k % n]);
    two.push(p.q);
    for (const piece of [one, two]) { const kept = piece.filter((v, i) => { const w = piece[(i + 1) % piece.length]; return Math.hypot(v[0] - w[0], v[1] - w[1]) > 1e-3; }); if (kept.length > 2) { if (kept.length < r.length + 2) split(kept); else out.push({ ring: kept, side: 1 }); } }
  };
  split(ring);
  return out;
}

/** How much higher one side of a cut must stand, in decimeters, and the least area and width of a piece, in square meters and half meters. */
const STEP_UP = 16, LEAST = 14, THIN = 5;
/**
 * Cuts an outline where its roof jumps from one height to another, as between a tower and its low wing, or a house and its shed. The cuts run along or across its longest wall.
 * `spots` are [east, north, height] in half meters and decimeters, with the open ground too. Returns `{ ring, own }` for each piece.
 */
export function levelsOf(ring, spots, { least = LEAST, depth = 6 } = {}) {
  const axes = axesOf(ring), cut = (piece, own, left) => {
    if (!left || own.length < least * 2 || area(piece) < least * 2) return [{ ring: piece, own }];
    const ways = [];
    for (const { on } of axes) {
      const v = own.map(on), low = Math.min(...v), n = Math.ceil((Math.max(...v) - low) / 2) + 1, count = new Float64Array(n + 1), sum = new Float64Array(n + 1), square = new Float64Array(n + 1);
      own.forEach((q, i) => { const k = Math.floor((v[i] - low) / 2) + 1; count[k]++; sum[k] += q[2]; square[k] += q[2] * q[2]; });
      for (let k = 1; k <= n; k++) { count[k] += count[k - 1]; sum[k] += sum[k - 1]; square[k] += square[k - 1]; }
      const off = (i, j) => { const c = count[j] - count[i], s = sum[j] - sum[i]; return c ? square[j] - square[i] - (s * s) / c : 0; }, mean = (i, j) => { const a = Math.max(0, i), b = Math.min(n, j); return (sum[b] - sum[a]) / (count[b] - count[a] || 1); }, all = off(0, n);
      for (let k = Math.ceil(THIN / 2); k <= n - Math.ceil(THIN / 2); k++) {
        if (count[k] < least || count[n] - count[k] < least) continue;
        const gain = all - off(0, k) - off(k, n);
        // A slope also has a low and a high side, but only a wall jumps within three meters.
        if (gain >= own.length * 60 && Math.abs(mean(k - 3, k - 1) - mean(k + 1, k + 3)) >= STEP_UP) ways.push({ gain, on, at: low - 1 + k * 2, near: low - 1 + k * 2 });
      }
    }
    // Where the best cut would leave a sliver, the next one can still work. Without any, a whole building would get the slope of its tower and its wing together.
    for (const best of ways.sort((p, q) => q.gain - p.gain)) {
      // The scan is a meter coarse, so a cut beside a corner of the outline goes through that corner.
      best.at = piece.map(best.on).reduce((s, v) => (Math.abs(v - best.at) < Math.abs(s - best.at) ? v : s), best.at + 3);
      if (Math.abs(best.at - best.near) >= 3) best.at = best.near;
      const pieces = cutRing(piece, best.on, best.at).map((q) => ({ ring: tidy(q.ring), side: q.side }));
      if (pieces.length < 2 || pieces.some((q) => !q.ring || area(q.ring) < 4)) continue;
      return pieces.flatMap((q) => cut(q.ring, own.filter((s) => (best.on(s) > best.at) === q.side > 0 && (pieces.length === 2 || inside(s, q.ring))), left - 1));
    }
    return [{ ring: piece, own }];
  };
  return cut(ring, spots, depth);
}

/** The slopes that lie closest to what the scan saw over an outline: two that meet in a ridge, or one. `spots` are [east, north, height] in half meters and decimeters. Null where the roof is level. */
export function slopesOf(ring, spots, { clay }) {
  const axes = axesOf(ring), list = spots.map((q) => q[2]).sort((a, b) => a - b), median = list[list.length >> 1];
  // Dormers, chimneys and the yard's edge aren't the roof.
  const used = spots.filter((q) => Math.abs(q[2] - median) < 40);
  const line = (x) => { let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0; const n = used.length; for (const q of used) { const v = x(q), h = q[2]; sx += v; sy += h; xx += v * v; yy += h * h; xy += v * h; } const by = (n * xy - sx * sy) / (n * xx - sx * sx || 1); return { by, at: (sy - by * sx) / n, wide: xx - (sx * sx) / n, tall: yy - (sy * sy) / n, fit: (n * xy - sx * sy) / (Math.sqrt((n * xx - sx * sx) * (n * yy - sy * sy)) || 1) }; };
  // How far a line lies from the scan once its slope is another one than the best.
  const miss = (l, by) => l.tall * (1 - l.fit * l.fit) + (by - l.by) ** 2 * l.wide;
  const ways = axes.flatMap(({ on, mid, half, a }, i) => {
    const two = line((q) => Math.abs(on(q) - mid) / half), one = line((q) => (on(q) - mid) / half);
    return [{ shape: 3, across: i ? 0 : 1, half, seen: two, fit: -two.fit, eaves: (two.at + two.by) / 10, rise: -two.by / 10 }, { shape: 4, across: Math.round(90 - ((one.by > 0 ? a + Math.PI : a) * 180) / Math.PI + 720) % 360, half: half * 2, seen: one, fit: Math.abs(one.fit), eaves: (one.at - Math.abs(one.by)) / 10, rise: Math.abs(one.by) / 5 }];
  });
  const fair = used.length < 12 ? [] : ways.filter((w) => w.fit > 0.35 && w.rise > (clay ? 0.3 : 0.6)).map((w) => {
    const run = w.half / 2, rise = Math.max(clay ? run * 0.18 : 0, Math.min(run * (w.shape === 4 ? 0.45 : clay ? 0.6 : 0.9), w.rise));
    return { shape: w.shape, across: w.across, rise, eaves: w.eaves + (w.rise - rise) / 2, miss: miss(w.seen, w.shape === 3 ? -rise * 10 : Math.sign(w.seen.by) * rise * 5) };
  });
  // Tiles need a slope, so where the scan is too coarse to show it, a clay roof gets the usual one with its ridge lengthwise.
  // It also gets that one where the least slope of tiles, counted along a long house, would make one end a tower.
  if (clay) { const rise = Math.min(2.2, (axes[1].half / 2) * 0.3); fair.push({ shape: 3, across: 0, rise, eaves: median / 10 - rise / 2, miss: fair.length ? miss(ways[2].seen, -rise * 10) : 0 }); }
  if (!fair.length) return null;
  const { shape, across, rise, eaves } = fair.reduce((p, q) => (q.miss < p.miss ? q : p));
  return { shape, across, rise, eaves };
}

/**
 * Gives every building the roof that the scan measured, in a color close to the photo's, and walls in the color that `walls` picks.
 * `clay` and `other` list the colors that roofs may have, and `broad` those of wide level roofs, which are never old tiles. `walls({ tags, wall, year, size, rise, clay, roll })` gets what the national map says: the wall's material and the year it first appears.
 */
export async function franceRoofs(buildings, { box, center, drawn = [], say = () => {} }, { clay, other, broad = other, walls, facts, record, missing = [] }) {
  const { to, from } = project(center), grids = await readGrids(box, center, say), { up, n, half, photo } = grids;
  // Buildings that only the national map has stand when the scan sees a roof there too, or when they are newer than it. A record often has no year, but it says when the building was put on that map.
  const extra = missing.filter((b) => { const ring = tidy(b.geometry.map(to)); let roofed = 0, all = 0; if (ring) cells(ring, half, n, (k) => { all++; if (up[k] >= 20) roofed++; }); return all >= 12 && (roofed >= all * 0.5 || (b.official.year ?? b.official.listed) >= 2022); });
  buildings.push(...extra);
  if (extra.length) say(`${extra.length} buildings come from the national map alone.`);
  const known = new Map(buildings.map((b) => [b, b.official]));
  // The photo has a blue haze, and old canal tiles are gray with lichen, so a little more red than blue is clay already.
  // Slate and asphalt have 0.92 times as much red as blue in it, and white gravel is brighter than any tile.
  const isClay = ([r, g, b]) => r > g * 1.015 && r > b * 1.045 && r + g + b < 570;
  // The sunny half of a roof has its real color. Skylights and sheds don't make a clay roof gray.
  const paint = (spots, list = other) => {
    const seen = spots.map(([c, r]) => { const k = (r * n + c) * 3; return [photo[k], photo[k + 1], photo[k + 2]]; }).sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]), warm = seen.filter(isClay), mostly = warm.length > seen.length * 0.4, sunny = mostly ? warm.slice(warm.length >> 1) : seen.slice(seen.length >> 1);
    const mean = [0, 1, 2].map((k) => (sunny.reduce((s, q) => s + q[k], 0) / sunny.length) * HAZE[k]), light = (mean[0] + mean[1] + mean[2]) / 3;
    return nearest(mostly ? clay : list, mean.map((v) => light + (v - light) * (mostly ? 1.6 : 1)));
  };
  const fitted = fitRoofs(buildings, { up, n, half, center, drawn, say, paint, whose: "scan", newer: true }), counts = { sloped: 0, winged: 0, level: 0, unseen: 0, stepped: 0 }, warm = new Set(clay), sections = [...fitted.sections];
  // A building that the map already draws in sections keeps those.
  const middlesOf = (list) => list.flatMap((p) => linesOf(p, "outer")).map((l) => l.filter(Boolean).map(to)).filter((l) => l.length).map((l) => [0, 1].map((k) => l.reduce((s, q) => s + q[k], 0) / l.length)), ready = middlesOf(drawn), towers = middlesOf(fitted.sections), free = (ring) => !ready.some((q) => inside(q, ring)), drawnIn = (ring) => free(ring) && !towers.some((q) => inside(q, ring));
  // Cuts say more than the one tower that was found before them, so they replace it.
  const recut = new Set();
  // An outline from an old land register, where the scan sees only open ground and the national map has no building either, is a house that is gone.
  const gone = new Set();
  for (const b of buildings) {
    const t = (b.tags ??= {}), rings = linesOf(b, "outer").map((l) => tidy(l.filter(Boolean).map(to))).filter(Boolean).sort((p, q) => area(q) - area(p)), ring = rings[0], was = known.get(b);
    if (!ring) continue;
    let o = b.official === was ? null : b.official, color = o?.color ?? "";
    const seen = [], holy = solemn(t);
    cells(ring, half, n, (k, c, r) => { if (up[k] >= 20) seen.push([c, r, up[k]]); });
    if (!color && seen.length >= 4) color = paint(seen, seen.length > 400 ? broad : other);
    const isTiled = warm.has(color), yard = linesOf(b, "inner").length > 0, mapped = t["roof:shape"] && t["roof:shape"] !== "flat";
    let pieces = null;
    // A building whose parts stand at different heights is drawn part by part. Ground that the scan sees inside its outline is a yard.
    if (seen.length >= 40 && !holy && !mapped && free(ring)) {
      const spots = [];
      cells(ring, half, n, (k, c, r) => { if (up[k] !== EMPTY) spots.push([(c + 0.5 - half) * 2, (half - r - 0.5) * 2, Math.max(0, up[k]), c, r]); });
      const levels = levelsOf(ring, spots);
      if (levels.length > 1) {
        const parts = levels.flatMap((l) => {
          const roofed = l.own.filter((q) => q[2] >= 20);
          if (roofed.length < 6 || roofed.length < l.own.length * 0.4) return [];
          const shade = roofed.length >= 12 ? paint(roofed.map((q) => [q[3], q[4]]), roofed.length > 160 ? broad : other) : color, tiled = warm.has(shade), wings = tiled ? wingsOf(l.ring) : [l.ring];
          return wings.map((w) => { const own = wings.length > 1 ? roofed.filter((q) => inside(q, w)) : roofed; return own.length ? { ring: w, own, color: shade, roof: tiled || area(w) < 160 ? slopesOf(w, own, { clay: tiled }) : null } : null; }).filter(Boolean);
        });
        if (parts.length > 1) { pieces = parts; counts.stepped++; recut.add(b.id); }
      }
    }
    if (seen.length < 4) counts.unseen++;
    if (seen.length < 4 && !was && !holy) { let open = 0; cells(ring, half, n, (k) => { if (up[k] !== EMPTY) open++; }); if (vanished(b.id, area(ring), open)) gone.add(b); }
    if (seen.length < 4) { /* Nothing to measure. */ }
    else if (pieces) { /* Its parts have their roofs already. */ }
    else if (!holy && !yard && !mapped && area(ring) >= 20 && (o ? o.shape !== 1 : isTiled || area(ring) < 400)) {
      const spots = seen.map(([c, r, m]) => [(c + 0.5 - half) * 2, (half - r - 0.5) * 2, m]), alone = drawnIn(ring), wings = alone ? wingsOf(ring) : [ring];
      pieces = wings.map((w) => { const own = wings.length > 1 ? spots.filter((q) => inside(q, w)) : spots; return { ring: w, own, roof: own.length ? slopesOf(w, own, { clay: isTiled }) : null }; });
      if (pieces.length === 1) { const [{ roof }] = pieces; pieces = null; if (roof) o = b.official = { ...roof, color }; else if (o) { o = null; b.official = was; } }
      else if (pieces.some((q) => !q.own.length)) pieces = null;
    }
    if (o && !pieces && o.shape === 5 && !holy) { o.rise = Math.min(o.rise, 1.2); o.lowered = true; }
    if (pieces) counts.winged += pieces[0].color ? 0 : 1;
    else if (o) counts.sloped++;
    else if (seen.length >= 4) {
      counts.level++;
      const list = seen.map((q) => q[2]).sort((x, y) => x - y);
      if (!(parseFloat(t.height) > 0)) t.height = (list[list.length >> 1] / 10).toFixed(1);
      if (!t["roof:shape"]) t["roof:shape"] = "flat";
    }
    const more = facts?.(ring.map(from)), year = was?.year || more?.year || null;
    const size = area(ring), paintOn = t["building:colour"] || t["building:material"] ? "" : walls({ tags: t, wall: more?.wall ?? was?.wall ?? null, year, size, rise: o?.rise ?? 0, clay: isTiled, roll: (salt) => rollOf(b.id, salt) });
    if (paintOn) { if (o) o.walls = paintOn; t["building:colour"] = paintOn; }
    if (record) t["facade:record"] = String(record({ tags: t, color: t["building:colour"] ?? "", wall: more?.wall ?? was?.wall ?? null, year, more, was, roll: (salt) => rollOf(b.id, salt) }));
    if (color && !t["roof:colour"] && !t["roof:material"]) t["roof:colour"] = color;
    pieces?.forEach(({ ring: w, own, roof, color: shade = color }, k) => {
      const list = own.map((q) => q[2]).sort((x, y) => x - y), top = roof ? roof.eaves + roof.rise : list[list.length >> 1] / 10;
      sections.push({ type: "way", id: b.id * 100 + 40 + k, of: `${b.type[0]}${b.id}`, tags: { "building:part": "yes", height: Math.max(2.4, top).toFixed(1), ...(roof && { "roof:shape": roof.shape === 3 ? "gabled" : "skillion", "roof:height": Math.min(roof.rise, Math.max(2.4, top) - 2).toFixed(1), ...(roof.shape === 4 ? { "roof:direction": String(roof.across) } : roof.across && { "roof:orientation": "across" }) }), ...(t["building:colour"] && { "building:colour": t["building:colour"] }), ...(shade && { "roof:colour": shade }) }, geometry: [...w, w[0]].map(from) });
    });
  }
  if (gone.size) { const kept = buildings.filter((b) => !gone.has(b)); buildings.splice(0, buildings.length, ...kept); say(`${gone.size} outlines are left out, because neither the scan nor the national map has a building there.`); }
  say(`Roofs: ${counts.sloped} pitched, ${counts.winged} with wings, ${counts.stepped} in steps, ${counts.level} level, ${counts.unseen} not seen by the scan.`);
  return { added: fitted.added, sections: sections.filter((s) => s.id % 100 >= 40 || !recut.has(Math.floor(s.id / 100))), also: [SURFACE] };
}
