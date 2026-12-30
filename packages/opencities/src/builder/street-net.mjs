// Joins the streets of a map into one network of surfaces that never overlap. A street used to be a row of rectangles, so crossings were stacked,
// corners were jagged, and a sidewalk could run over the next street. Here every street first becomes one shape with its neighbors, and each other surface only gets what is left.
// Lengths are meters, with x east and y north.
import clipper from "clipper-lib";
import { packTile, TILE, UNIT } from "../engine/paving-format.mjs";
import { simplify } from "./geo.mjs";

const { Clipper, ClipperOffset, ClipType, EndType, JoinType, PolyFillType, PolyTree, PolyType } = clipper;
/** Clipper counts in whole numbers, here millimeters. */
const MM = 1000, NON = PolyFillType.pftNonZero;
/** The network is worked out in blocks of this size, each with enough around it that its neighbors come to the same result. */
const BLOCK = 256, MARGIN = 72;

const to = (ring) => ring.map(([x, y]) => ({ X: Math.round(x * MM), Y: Math.round(y * MM) }));
const size = (path) => Math.abs(Clipper.Area(path)) / (MM * MM);
/** Runs one of Clipper's four operations on two lists of closed paths. */
function run(type, a, b = []) {
  if (!a.length) return type === ClipType.ctUnion && b.length ? run(type, b) : [];
  if (type === ClipType.ctIntersection && !b.length) return [];
  const c = new Clipper(), out = [];
  c.AddPaths(a, PolyType.ptSubject, true);
  if (b.length) c.AddPaths(b, PolyType.ptClip, true);
  c.Execute(type, out, NON, NON);
  return out;
}
const join = (...lists) => run(ClipType.ctUnion, lists.flat()), cut = (a, b) => run(ClipType.ctDifference, a, b), both = (a, b) => run(ClipType.ctIntersection, a, b);
/** Grows shapes by some meters, or shrinks them, with round corners. */
function grow(paths, by) {
  if (!paths.length) return [];
  const o = new ClipperOffset(2, 0.03 * MM), out = [];
  o.AddPaths(paths, JoinType.jtRound, EndType.etClosedPolygon);
  o.Execute(out, by * MM);
  return out;
}
/** A line with a width, square at its ends. */
function strip(line, wide) {
  const o = new ClipperOffset(2, 0.03 * MM), out = [];
  o.AddPath(to(line), JoinType.jtRound, EndType.etOpenButt);
  o.Execute(out, (wide / 2) * MM);
  return out;
}
/** Puts shapes on the grid that the file keeps, and drops corners that change them by less than 3 cm. It happens before other surfaces are cut along these, so both sides of an edge stay the same. */
function easy(paths, off = 0.03) {
  const step = MM / UNIT, out = [];
  for (const path of paths) {
    const pts = [];
    for (const { X, Y } of path) { const p = [Math.round(X / step), Math.round(Y / step)], q = pts.at(-1); if (!q || q[0] !== p[0] || q[1] !== p[1]) pts.push(p); }
    if (pts.length < 3) continue;
    // A ring is split at the corner farthest from its first one.
    let far = 0, most = -1;
    pts.forEach(([x, y], k) => { const d = (x - pts[0][0]) ** 2 + (y - pts[0][1]) ** 2; if (d > most) [most, far] = [d, k]; });
    const slim = [...simplify(pts.slice(0, far + 1), off * UNIT).slice(0, -1), ...simplify([...pts.slice(far), pts[0]], off * UNIT).slice(0, -1)];
    if (slim.length > 2) out.push(slim.map(([x, y]) => ({ X: x * step, Y: y * step })));
  }
  return out;
}
const disc = ([x, y], r, n = Math.max(12, Math.ceil(r * 4))) => to(Array.from({ length: n }, (_, i) => [x + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)]));
/** Outlines with their holes, from paths where holes run the other way. */
function shapesOf(paths, least) {
  if (!paths.length) return [];
  const c = new Clipper(), tree = new PolyTree(), out = [];
  c.AddPaths(paths, PolyType.ptSubject, true);
  c.Execute(ClipType.ctUnion, tree, NON, NON);
  const ring = (p) => p.flatMap(({ X, Y }) => [X / MM, Y / MM]);
  const walk = (node) => { for (const n of node.Childs()) { const own = n.Contour(); if (size(own) >= least) out.push([own, ...n.Childs().map((h) => h.Contour()).filter((h) => size(h) >= least)].map(ring)); for (const h of n.Childs()) walk(h); } };
  walk(tree);
  return out;
}

/** Things that can be found by the box they lie in. */
function boxed(items, boxOf) {
  const SIDE = 128, grid = new Map();
  items.forEach((item, k) => { const [a, b, c, d] = boxOf(item); for (let i = Math.floor(a / SIDE); i <= Math.floor(c / SIDE); i++) for (let j = Math.floor(b / SIDE); j <= Math.floor(d / SIDE); j++) { const key = `${i},${j}`, l = grid.get(key); if (l) l.push(k); else grid.set(key, [k]); } });
  return ([a, b, c, d]) => { const found = new Set(); for (let i = Math.floor(a / SIDE); i <= Math.floor(c / SIDE); i++) for (let j = Math.floor(b / SIDE); j <= Math.floor(d / SIDE); j++) for (const k of grid.get(`${i},${j}`) ?? []) found.add(k); return [...found].sort((x, y) => x - y).map((k) => items[k]); };
}
const boxOfLine = (line, off = 0) => { let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of line) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a - off, b - off, c + off, d + off]; };

/** How round a corner between two streets is, in meters, and the largest corner that this may fill. Anything larger is ground between two streets that run side by side. */
const ROUND = 4, CORNER = 45;
/** The smallest and largest ground that counts as an island in a roadway, in square meters, and up to which size it is paved. */
const ISLAND = [2.5, 2600], PAVED = 70;
/** Ground up to this wide between a sidewalk and its roadway belongs to the sidewalk, in meters. */
const GAP = 2.6;
/** How much ground a railway track keeps free of sidewalks, in meters. */
const TRACK = 3.4;
/** How wide a curb stone is, and the ground beside a street without a sidewalk that its surface is blended into. */
const STONE = 0.15, VERGE = 1;

/**
 * Lays the network. `roads` are `{ line, wide }` with x and y in meters, `houses` and `plots` are outlines, `spots` are places where a dead end widens to turn around, as `{ at, r }`,
 * `plazas` are paved outlines, and `sides(road)` gives the ground beside a street that is a sidewalk, as outlines. `plots` are only the ones that no street runs on.
 * `tracks` are railway lines: a street crosses them level, so no curb or sidewalk does.
 * Returns the tiles, and how large each kind of surface is.
 */
export function layNet({ roads, houses = [], plots = [], spots = [], plazas = [], tracks = [], sides = () => [], half = Infinity }) {
  const lines = roads.map((r) => ({ ...r, strip: strip(r.line, r.wide), sides: sides(r).map(to) })), ends = new Map();
  // Where lines meet, a round piece as wide as the second widest fills the gap between their square ends.
  for (const r of lines) r.line.forEach((p, i) => { const k = p.join(), l = ends.get(k) ?? ends.set(k, { at: p, wide: [] }).get(k); l.wide.push(r.wide); if (i && i < r.line.length - 1) l.wide.push(r.wide); });
  const joints = [...ends.values()].filter((e) => e.wide.length > 1).map(({ at, wide }) => ({ at, r: wide.sort((a, b) => b - a)[1] / 2 }));
  const find = { lines: boxed(lines, (r) => boxOfLine(r.line, r.wide / 2 + 6)), joints: boxed(joints, (j) => boxOfLine([j.at], j.r)), spots: boxed(spots, (j) => boxOfLine([j.at], j.r)), houses: boxed(houses, (r) => boxOfLine(r)), plots: boxed(plots, (r) => boxOfLine(r)), plazas: boxed(plazas, (r) => boxOfLine(r)), tracks: boxed(tracks.flatMap((l) => l.slice(1).map((q, k) => [l[k], q])), (l) => boxOfLine(l, TRACK)) };
  const [a, b, c, d] = lines.reduce((m, r) => { const q = boxOfLine(r.line, 20); return [Math.min(m[0], q[0]), Math.min(m[1], q[1]), Math.max(m[2], q[2]), Math.max(m[3], q[3])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
  const tiles = [], sums = {}, edge = Math.min(half, 1e6);
  for (let i = Math.floor(a / BLOCK); i <= Math.floor(c / BLOCK); i++) for (let j = Math.floor(b / BLOCK); j <= Math.floor(d / BLOCK); j++) {
    const box = [i * BLOCK - MARGIN, j * BLOCK - MARGIN, (i + 1) * BLOCK + MARGIN, (j + 1) * BLOCK + MARGIN], near = find.lines(box);
    if (!near.length) continue;
    const frame = [to([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]])], here = (list) => both(join(list), frame);
    // Most plots and houses lie nowhere near a street, and would only slow this down.
    const reach = boxed(near.flatMap(({ line, wide }) => line.slice(1).map((q, k) => boxOfLine([line[k], q], wide / 2 + 6))), (q) => q), beside = (list) => list.filter((r) => { const q = boxOfLine(r); return reach(q).some((o) => o[0] < q[2] && o[2] > q[0] && o[1] < q[3] && o[3] > q[1]); }).map(to);
    const built = here(beside(find.houses(box))), land = here(beside(find.plots(box)));
    const raw = here([...near.flatMap((r) => r.strip), ...find.joints(box).map((s) => disc(s.at, s.r)), ...cut(find.spots(box).map((s) => disc(s.at, s.r)), join(land, built))]);
    // Growing and shrinking again rounds every inner corner. Only small pieces of what that adds are corners.
    const corners = cut(cut(grow(grow(raw, ROUND), -ROUND), raw), join(built, land)).filter((p) => { const s = size(p); return s > 0.05 && s < CORNER; });
    let road = join(raw, corners);
    // Islands are holes in the plain streets, before their corners were filled.
    const holes = raw.filter((p) => !Clipper.Orientation(p) && size(p) >= ISLAND[0] && size(p) <= ISLAND[1]).map((p) => [...p].reverse()).filter((p) => !both([p], built).length);
    const islands = easy(join(grow(grow(holes, -0.6), 0.45)));
    road = easy(cut(road, islands));
    const small = islands.filter((p) => size(p) < PAVED), large = islands.filter((p) => size(p) >= PAVED), inner = easy(grow(large, -0.9));
    const rails = here(find.tracks(box).flatMap((l) => strip(l, TRACK)));
    const plaza = cut(here(find.plazas(box).map(to)), join(road, islands, built));
    // A sidewalk turns the corner too, as wide as beside the streets.
    const flanks = here(near.flatMap((r) => r.sides)), turned = flanks.length ? both(grow(corners, 1.5), grow(flanks, 2)) : [];
    let walk = cut(join(flanks, turned), join(road, islands, built, land, plaza, rails));
    // Where a wide street goes on as a narrow one, its sidewalk would end up apart from the roadway, with a strip of gravel between them.
    const held = join(walk, road), gaps = walk.length ? cut(grow(grow(held, GAP / 2), -GAP / 2), join(held, islands, built, land, plaza, rails)).filter((p) => { const wide = grow([p], 0.05); return Clipper.Orientation(p) && both(wide, walk).length && both(wide, road).length; }) : [];
    walk = join(walk, gaps);
    walk = cut(easy(both(grow(grow(walk, -0.2), 0.21), walk).filter((p) => size(p) > 0.8 || !Clipper.Orientation(p))), join(road, islands));
    const rim = both(grow(road, STONE), join(walk, islands)), curb = join(rim), pave = cut(walk, curb), island = cut(join(small, cut(large, inner)), curb);
    const verge = cut(easy(grow(road, VERGE), 0.06), join(road, walk, curb, islands, built, plaza));
    const all = { road, curb, walk: pave, verge, plaza, island }, n = BLOCK / TILE;
    for (let u = 0; u < n; u++) for (let v = 0; v < n; v++) {
      const [x, y] = [i * BLOCK + u * TILE, j * BLOCK + v * TILE], x1 = Math.min(edge, x + TILE), y1 = Math.min(edge, y + TILE), x0 = Math.max(-edge, x), y0 = Math.max(-edge, y);
      if (x0 >= x1 || y0 >= y1) continue;
      const square = [to([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])], shapes = {};
      for (const [kind, paths] of Object.entries(all)) {
        const list = shapesOf(both(paths, square), 0.02).map((rings) => rings.map((r) => slim(r, x, y)).filter((r) => r.length >= 6)).filter((r) => r.length);
        shapes[kind] = list;
        for (const rings of list) rings.forEach((r, k) => { sums[kind] = (sums[kind] ?? 0) + (k ? -1 : 1) * measure(r); });
      }
      if (Object.values(shapes).some((l) => l.length)) tiles.push(packTile({ i: i * n + u, j: j * n + v, shapes }));
    }
  }
  return { tiles, sums };
}

const measure = (r) => { let s = 0; for (let k = 0, p = r.length - 2; k < r.length; p = k, k += 2) s += r[p] * r[k + 1] - r[k] * r[p + 1]; return Math.abs(s) / 2; };
/** Drops corners that lie within a step of the line between their neighbors, but none on a side of the tile, where the next one has the same. Each corner is first put on the grid that the file keeps. */
function slim(ring, x0, y0) {
  const pts = [];
  for (let k = 0; k < ring.length; k += 2) { const p = [Math.round(ring[k] * UNIT), Math.round(ring[k + 1] * UNIT)], q = pts.at(-1); if (!q || q[0] !== p[0] || q[1] !== p[1]) pts.push(p); }
  while (pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
  const side = ([x, y]) => x === x0 * UNIT || y === y0 * UNIT || x === (x0 + TILE) * UNIT || y === (y0 + TILE) * UNIT;
  for (let k = 0; k < pts.length && pts.length > 3;) {
    const a = pts.at(k - 1), p = pts[k], c = pts[(k + 1) % pts.length], u = c[0] - a[0], v = c[1] - a[1], long = Math.hypot(u, v) || 1, off = Math.abs((p[0] - a[0]) * v - (p[1] - a[1]) * u) / long, t = ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (long * long);
    if (!side(p) && off < 0.05 && t > 0 && t < 1) pts.splice(k, 1); else k++;
  }
  return pts.flatMap(([x, y]) => [x / UNIT, y / UNIT]);
}

/** How many square meters of a tile's surfaces lie on another one, and which pairs do. A strip thinner than two steps of the file's grid is only rounding. */
export function overlapsOf({ shapes }) {
  const kinds = Object.entries(shapes).filter(([, l]) => l.length).map(([kind, l]) => [kind, l.map((rings) => rings.map((r) => { const ring = Array.from({ length: r.length / 2 }, (_, k) => [r[k * 2], r[k * 2 + 1]]); return ring; }))]), out = {};
  const paths = ([, l]) => { const c = new Clipper(), res = []; c.AddPaths(l.flatMap((rings) => rings.map(to)), PolyType.ptSubject, true); c.Execute(ClipType.ctUnion, res, PolyFillType.pftEvenOdd, PolyFillType.pftEvenOdd); return res; };
  const ready = kinds.map((k) => [k[0], paths(k)]);
  for (let a = 0; a < ready.length; a++) for (let b = a + 1; b < ready.length; b++) { const s = grow(both(ready[a][1], ready[b][1]), -1 / UNIT).reduce((n, p) => n + (Clipper.Orientation(p) ? 1 : -1) * size(p), 0); if (s > 0) out[`${ready[a][0]} and ${ready[b][0]}`] = s; }
  return out;
}
