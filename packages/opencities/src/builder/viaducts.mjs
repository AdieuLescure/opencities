// Metro viaducts that a city describes in its own file in `cities/`, such as the elevated lines of Paris: where they run, how high, and where their stations stand.
// Their rails are given in meters above the street, never above the sea, so the same numbers fit again after the map's ground has changed.
import { groundOf } from "../engine/hills.ts";
import { project } from "./geo.mjs";

const { max, min, abs, round, hypot, floor, ceil } = Math;
/** What stands under a viaduct, as in `engine/viaducts.ts`: two iron columns, two stone piers, two slim columns on a road bridge, or two piers and two columns under a station. */
export const COLUMNS = 0, STONES = 1, SLIM = 2, STATION = 3;
/** A track on a viaduct that is drawn as one. It has rails, sleepers and stones, but no bridge of its own. */
export const CARRIED = 6;
/** Meters between two points of the middle line, between two pairs of columns, and between two pairs on a road bridge. */
const STEP = 4, SPAN = 22.5, SHORT = 6;
/** How far from the middle a track can be, in meters, and how low the rails are where a wall takes over from the columns. */
const BESIDE = 5.5, WALLED = 4.2;

const unpack = (line, from = 0) => { const out = []; let x = 0, y = 0, up = 0; for (let i = from; i + 2 < line.length; i += 3) out.push({ x: (x += line[i]) / 10, y: (y += line[i + 1]) / 10, up: (up += line[i + 2]) / 10 }); return out; };
const pack = (line) => { let last = [0, 0, 0]; return line.flatMap((p) => { const v = [round(p.x * 10), round(p.y * 10), round(p.up * 10)], d = v.map((q, i) => q - last[i]); last = v; return d; }); };
const evened = (list, by) => list.map((_, i) => { let sum = 0, n = 0; for (let k = max(0, i - by); k <= min(list.length - 1, i + by); k++) { sum += list[k]; n++; } return sum / n; });
const high = (list, by, share) => list.map((_, i) => { const near = list.slice(max(0, i - by), i + by + 1).sort((a, b) => a - b); return near[floor((near.length - 1) * share)]; });

/** The middle line of a viaduct, with a point every 4 m, and a way to find the spot on it that is closest to another. */
export function pathOf(points) {
  const at = [0]; for (let i = 1; i < points.length; i++) at.push(at[i - 1] + hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  const long = at.at(-1), spot = (s) => { let i = 0; while (i + 2 < at.length && at[i + 1] <= s) i++; const a = points[i], b = points[i + 1], d = at[i + 1] - at[i] || 1, t = (s - at[i]) / d, mix = (k) => a[k] + (b[k] - a[k]) * t; return { x: mix("x"), y: mix("y"), up: mix("up"), dx: (b.x - a.x) / d, dy: (b.y - a.y) / d }; };
  const find = (x, y) => { let off = Infinity, s = 0; for (let i = 0; i + 1 < points.length; i++) { const a = points[i], b = points[i + 1], u = b.x - a.x, v = b.y - a.y, t = max(0, min(1, ((x - a.x) * u + (y - a.y) * v) / (u * u + v * v || 1))), d = hypot(x - a.x - u * t, y - a.y - v * t); if (d < off) { off = d; s = at[i] + (at[i + 1] - at[i]) * t; } } return { off, s }; };
  return { points, at, long, spot, find };
}

/** Puts a city's viaducts into its railways. Tracks, trains and platforms on them take their height. Running it again changes nothing, unless the ground or the list has changed. */
export function layViaducts(rails, list, scene, center) {
  const flat = ([lat, lon]) => project(center).exact({ lat, lon }).map((v) => v / 2), under = groundOf(scene.hills), ground = (x, y) => under(x, -y), roads = [], decks = [];
  const pieces = (line, size, into) => { for (let i = 1; i + size * 2 <= line.length; i += size) { const [a, b, c, d] = [line[i], line[i + 1], line[i + size], line[i + size + 1]].map((v) => v / 2); into.push({ a, b, c, d, half: line[0] / 2, up: line[i + 2] / 2, to: line[i + 5] / 2 }); } };
  for (const r of scene.roads) if (r[0] >= 5) pieces(r, 2, roads);
  for (const r of scene.decks ?? []) if (r[0] > 3) pieces(r, 3, decks);
  const nearest = (p, x, y) => { const u = p.c - p.a, v = p.d - p.b, t = max(0, min(1, ((x - p.a) * u + (y - p.b) * v) / (u * u + v * v || 1))); return [hypot(x - p.a - u * t, y - p.b - v * t), t]; };
  const viaducts = list.map((v) => {
    const plan = pathOf(v.along.map((q) => { const [x, y] = flat(q); return { x, y, up: q[2] }; })), n = ceil(plan.long / STEP), spots = Array.from({ length: n + 1 }, (_, i) => plan.spot((i / n) * plan.long)), where = (q) => plan.find(...flat(q)).s;
    const slim = v.bridge?.map(where), onBridge = (s) => Boolean(slim) && s >= slim[0] && s <= slim[1];
    /** The street here: the road bridge that carries the viaduct, or the ground. */
    const street = (x, y, s) => { let up = -Infinity; if (onBridge(s)) for (const d of decks) { const [off, t] = nearest(d, x, y); if (off < d.half + 9) up = max(up, d.up + (d.to - d.up) * t); } return up > -Infinity ? up : ground(x, y); };
    // The rails follow the street, but not each of its bumps, and stay well clear of all of them.
    const rough = spots.map((p, i) => street(p.x, p.y, (i / n) * plan.long)), calm = evened(high(rough, 10, 0.6), 8), clear = spots.map((p, i) => max(calm[i] + p.up, p.up > WALLED ? rough[i] + min(p.up, 5.4) : -Infinity));
    let ups = evened(clear, 8); ups = evened(ups.map((u, i) => (spots[i].up > WALLED ? max(u, clear[i] - 0.6) : u)), 4);
    // No metro climbs steeper than 1 in 20. Where the street falls faster, the columns get taller instead.
    for (const way of [1, -1]) for (let k = 1; k <= n; k++) { const i = way > 0 ? k : n - k; if (spots[i].up > WALLED) ups[i] = max(ups[i], ups[i - way] - (0.05 * plan.long) / n); }
    ups = evened(ups, 3);
    const path = pathOf(spots.map((p, i) => ({ x: p.x, y: p.y, up: ups[i] })));
    const halls = (v.halls ?? []).map((h) => [where(h.slice(0, 2)), where(h.slice(2, 4))].sort((a, b) => a - b)), long = (v.long ?? []).map((h) => [where(h.slice(0, 2)), where(h.slice(2, 4))].sort((a, b) => a - b));
    // Columns stand between the streets that cross. The lanes of a boulevard that run along under it don't count.
    const across = (p, r) => { const u = r.c - r.a, v = r.d - r.b; return abs(u * p.dx + v * p.dy) < 0.85 * hypot(u, v); };
    const blocked = (s, wide) => { const p = path.spot(s); return [-1, 1].some((k) => { const x = p.x - p.dy * k * wide, y = p.y + p.dx * k * wide; return roads.some((r) => across(p, r) && nearest(r, x, y)[0] < r.half + 1); }); };
    const crossed = (s) => [-9, -6, 6, 9].some((d) => { const p = path.spot(max(0, min(path.long, s + d))); return roads.some((r) => across(p, r) && nearest(r, p.x, p.y)[0] < min(3, r.half)); });
    const free = (s, wide, most) => { for (let k = 0; k <= most; k++) for (const w of k ? [-1, 1] : [1]) if (!blocked(s + k * w, wide)) return s + k * w; return null; };
    const lifted = spots.findIndex((p) => p.up > WALLED), sunk = spots.findLastIndex((p) => p.up > WALLED), first = lifted > 0 ? (lifted / n) * plan.long : 0, last = sunk < n ? (sunk / n) * plan.long : plan.long;
    const fixed = [...new Set([first, last, ...halls.flat(), ...long.flat(), ...(slim ?? [])].filter((s) => s >= first && s <= last))].sort((a, b) => a - b), posts = [];
    const put = (s, kind) => { const p = path.spot(s), low = min(...[-1, 1].map((k) => street(p.x - p.dy * k * 3.2, p.y + p.dx * k * 3.2, s))); posts.push([s, low, kind]); };
    fixed.forEach((a, i) => {
      put(a, onBridge(a) && !halls.flat().includes(a) ? SLIM : STONES);
      const b = fixed[i + 1]; if (b === undefined) return;
      const mid = (a + b) / 2, inside = (l) => l.some(([p, q]) => mid > p && mid < q); if (inside(long)) return;
      const hall = inside(halls), step = hall ? 15 : onBridge(mid) ? SHORT : SPAN, many = max(1, round((b - a) / step));
      for (let k = 1; k < many; k++) { const s = a + ((b - a) * k) / many; if (onBridge(mid)) { put(s, SLIM); continue; } const at = free(s, hall ? 6 : 3.2, hall ? 6 : 10); if (at !== null) put(at, hall ? STATION : crossed(at) ? STONES : COLUMNS); }
    });
    return { path, halls, raised: [first, last], posts, open: v.open };
  });

  /** The height of the viaduct beside a spot, or null away from it. Tracks that lead up to it meet it within 80 m. */
  const over = (x, y, off = BESIDE) => { for (const v of viaducts) { const q = v.path.find(x, y); if (q.off < off) return { v, s: q.s, up: v.path.spot(q.s).up }; } return null; };
  const joins = viaducts.flatMap(({ path }) => [path.points[0], path.points.at(-1)]);
  const fit = (line) => {
    const fine = []; line.forEach((p, i) => { if (i) { const a = line[i - 1], k = ceil(hypot(p.x - a.x, p.y - a.y) / 8); for (let j = 1; j < k; j++) fine.push({ x: a.x + ((p.x - a.x) * j) / k, y: a.y + ((p.y - a.y) * j) / k, up: a.up + ((p.up - a.up) * j) / k }); } fine.push(p); });
    const on = fine.map((p, i) => { const q = over(p.x, p.y); if (!q) return null; const a = fine[max(0, i - 1)], b = fine[min(fine.length - 1, i + 1)], t = q.v.path.spot(q.s); return abs((b.x - a.x) * t.dx + (b.y - a.y) * t.dy) > 0.9 * hypot(b.x - a.x, b.y - a.y) ? q : null; });
    // Tracks that only cross under it stay as they are.
    if (!on.some(Boolean)) return null;
    const off = fine.map((p, i) => (on[i] ? on[i].up - p.up : null));
    // The change fades out over the tracks beyond the viaduct.
    const out = fine.map((p, i) => {
      if (on[i]) return { ...p, up: on[i].up };
      if (!joins.some((j) => hypot(j.x - p.x, j.y - p.y) < 90)) return p;
      let near = 80, change = 0;
      for (const way of [-1, 1]) for (let d = 0, k = i; fine[k + way] && d < near; k += way) { d += hypot(fine[k + way].x - fine[k].x, fine[k + way].y - fine[k].y); if (d < near && off[k + way] !== null) { near = d; change = off[k + way]; } }
      return { ...p, up: p.up + change * (1 - near / 80) };
    });
    return { line: out, on };
  };
  const thin = (line, off) => { const keep = new Set([0, line.length - 1]), stack = [[0, line.length - 1]]; while (stack.length) { const [i, j] = stack.pop(), a = line[i], b = line[j], u = b.x - a.x, v = b.y - a.y, l = u * u + v * v || 1; let most = off, at = 0; for (let k = i + 1; k < j; k++) { const p = line[k], t = max(0, min(1, ((p.x - a.x) * u + (p.y - a.y) * v) / l)), d = max(hypot(p.x - a.x - u * t, p.y - a.y - v * t), abs(p.up - a.up - (b.up - a.up) * t)); if (d > most) { most = d; at = k; } } if (at) { keep.add(at); stack.push([i, at], [at, j]); } } return line.filter((_, i) => keep.has(i)); };

  const tracks = rails.tracks.flatMap((t) => {
    const done = fit(unpack(t, 1)); if (!done) return [t];
    // A track is cut where it comes onto the viaduct, because it has a bed of its own beyond.
    const parts = []; done.line.forEach((p, i) => { const on = Boolean(done.on[i]), part = parts.at(-1); if (part && part.on === on) part.line.push(p); else { if (part) part.line.push(p); parts.push({ on, line: [p] }); } });
    return parts.filter((p) => p.line.length > 1).map((p) => [p.on ? CARRIED : t[0] === CARRIED ? 1 : t[0], ...pack(thin(p.line, 0.08))]);
  });
  const names = new Set(list.map((v) => v.name)), routes = rails.routes.map((r) => { const done = names.has(r.name) && fit(unpack(r.line)); return done ? { ...r, line: pack(thin(done.line, 0.08)) } : r; });
  // The stations are drawn with platforms and roofs of their own.
  const elsewhere = (r) => !unpack(r).every((p) => { const q = over(p.x, p.y, 9); return q?.v.halls.some(([a, b]) => q.s > a - 12 && q.s < b + 12); }), platforms = rails.platforms.filter(elsewhere), roofs = (rails.roofs ?? []).filter(elsewhere);
  // Trains on a viaduct like these take their power from a rail, so no wires hang over it.
  let at = [0, 0, 0]; const masts = []; for (let i = 0; i < (rails.masts ?? []).length; i += 4) { at = at.map((v, k) => v + rails.masts[i + k]); if (!over(at[0] / 10, at[1] / 10)) masts.push([...at, rails.masts[i + 3]]); }
  return {
    ...rails, tracks, platforms, roofs, routes, masts: masts.flatMap((m, i) => [...m.slice(0, 3).map((v, k) => v - (masts[i - 1]?.[k] ?? 0)), m[3]]),
    viaducts: viaducts.map(({ path, halls, raised, posts, open }) => {
      const line = thin(path.points, 0.06), short = pathOf(line), k = short.long / path.long, dm = (s) => round(s * k * 10);
      return { line: pack(line), raised: raised.map(dm), posts: posts.flatMap(([s, low, kind]) => [dm(s), round(low * 10), kind]), halls: halls.map((h) => h.map(dm)), ...(open && { open }) };
    }),
  };
}

/** Takes the plain blocks of buildings off a finished scene, where something else stands for them, and gives those in `low` their height in meters. The others keep their looks. */
export function clearBlocks(scene, ids, low = {}) {
  const away = new Set(ids), gone = [...(scene.gone ?? [])], old = new Set(gone); let at = -1;
  for (const [id] of scene.buildings) { do at++; while (old.has(at)); if (away.has(id)) gone.push(at); }
  return { ...scene, buildings: scene.buildings.filter(([id]) => !away.has(id)).map((b) => (low[b[0]] ? [b[0], round(low[b[0]] * 2), ...b.slice(2)] : b)), ...(scene.parts && { parts: scene.parts.filter((p) => !away.has(p[9])) }), ...(gone.length && { gone: gone.sort((a, b) => a - b) }) };
}
