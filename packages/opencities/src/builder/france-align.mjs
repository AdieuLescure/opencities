// Lays OpenStreetMap over what the laser scan and the photo show. In Marmande its houses were 0.4 m off and its streets 0.9 m,
// and IGN's own outlines were 1.7 m off, because they came from the land register by way of an older map. So the scan decides, and no other map.
// Nothing is reshaped: buildings that touch move as one, and a street only slides sideways.
import { layOnScan, wfs } from "./france-shift.mjs";
import { inside, METERS } from "./geo.mjs";
import { laserFit } from "./laser-fit.mjs";

/** How far apart two records of one building may be, in meters, and how alike their sizes. */
const FAR = 6, ALIKE = [0.8, 1.25];
/** Which part of the way to its record a street moves. Both maps were traced by hand, each with faults of its own, so the middle of the two is closer than either. */
const PULL = 0.5;
/** How far a street may lie from its record, how alike their directions are as a cosine, and how much a street may still move beyond what is usual around it. */
const BESIDE = 8, ALONG = 0.92, MORE = 5;
/** How far a neighbor still counts for what is usual around a spot, in meters. */
const AROUND = 220;
const CELL = 60;

const push = (map, k, v) => { const l = map.get(k); if (l) l.push(v); else map.set(k, [v]); };
const median = (list) => { const l = [...list].sort((a, b) => a - b), n = l.length >> 1; return l.length % 2 ? l[n] : (l[n - 1] + l[n]) / 2; };
const cellOf = (x, y, cell = CELL) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
/** The middle and the size of a ring in meters. */
export function centerOf(ring) {
  const [ox, oy] = ring[0];
  let all = 0, x = 0, y = 0;
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], a = p[0] - ox, b = p[1] - oy, c = q[0] - ox, d = q[1] - oy, z = a * d - c * b; all += z; x += (a + c) * z; y += (b + d) * z; });
  return Math.abs(all) < 1e-6 ? null : { x: ox + x / (3 * all), y: oy + y / (3 * all), size: Math.abs(all / 2) };
}

/** For each of `rings`, how far east and north its record in `real` lies, or null. Two buildings match only if each is the other's nearest. */
export function pairUp(rings, real) {
  const ours = rings.map(centerOf), theirs = real.map(centerOf), grid = new Map();
  theirs.forEach((c, i) => { if (c) push(grid, cellOf(c.x, c.y, 20), i); });
  const best = ours.map((c) => {
    if (!c || c.size < 20) return null;
    let near = FAR, at = -1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of grid.get(`${Math.floor(c.x / 20) + i},${Math.floor(c.y / 20) + j}`) ?? []) { const o = theirs[k], r = o.size / c.size, d = Math.hypot(o.x - c.x, o.y - c.y); if (r > ALIKE[0] && r < ALIKE[1] && d < near) [near, at] = [d, k]; }
    return at < 0 ? null : { at, near };
  }), taken = new Map();
  best.forEach((b, i) => { if (b && !(taken.has(b.at) && best[taken.get(b.at)].near <= b.near)) taken.set(b.at, i); });
  return best.map((b, i) => (b && taken.get(b.at) === i ? { x: ours[i].x, y: ours[i].y, dx: theirs[b.at].x - ours[i].x, dy: theirs[b.at].y - ours[i].y } : null));
}

/** What is usual around a spot, from `spots` with the shift `dx, dy` seen at each: the middle one of the nearest, so a few wrong pairs don't count. */
export function usualAround(spots, least = 9) {
  const grid = new Map(), kept = new Map(), all = spots.length ? [median(spots.map((s) => s.dx)), median(spots.map((s) => s.dy))] : [0, 0];
  for (const s of spots) push(grid, cellOf(s.x, s.y), s);
  const at = (i, j) => {
    const k = `${i},${j}`;
    if (kept.has(k)) return kept.get(k);
    const x = i * CELL, y = j * CELL, n = Math.ceil(AROUND / CELL), near = [];
    for (let a = -n; a < n; a++) for (let b = -n; b < n; b++) for (const s of grid.get(`${i + a},${j + b}`) ?? []) { const d = Math.hypot(s.x - x, s.y - y); if (d < AROUND) near.push([d, s]); }
    near.sort((a, b) => a[0] - b[0]);
    const list = near.slice(0, 40).map(([, s]) => s), shift = list.length < least ? all : [median(list.map((s) => s.dx)), median(list.map((s) => s.dy))];
    kept.set(k, shift);
    return shift;
  };
  // Between four corners the shift changes evenly, so no wall is torn.
  return (x, y) => { const u = x / CELL, v = y / CELL, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, [a, b, c, d] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]; return [0, 1].map((k) => (a[k] * (1 - f) + b[k] * f) * (1 - g) + (c[k] * (1 - f) + d[k] * f) * g); };
}

/** Pieces of `lines` that can be found by where they are. */
function piecesOf(lines) {
  const grid = new Map(), SIDE = 40;
  for (const line of lines) for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long < 0.05) continue;
    const item = { a, u: (b[0] - a[0]) / long, v: (b[1] - a[1]) / long, long };
    for (let x = Math.floor((Math.min(a[0], b[0]) - 14) / SIDE); x <= Math.floor((Math.max(a[0], b[0]) + 14) / SIDE); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - 14) / SIDE); y <= Math.floor((Math.max(a[1], b[1]) + 14) / SIDE); y++) push(grid, `${x},${y}`, item);
  }
  /** How far to the left of a spot the nearest line runs that goes the same way as `u, v`. `around` is where it is expected. */
  return (x, y, u, v, around = 0, most = BESIDE) => {
    let best = null, off = most;
    for (const p of grid.get(`${Math.floor(x / SIDE)},${Math.floor(y / SIDE)}`) ?? []) {
      if (Math.abs(p.u * u + p.v * v) < ALONG) continue;
      const wx = x - around * v - p.a[0], wy = y + around * u - p.a[1], t = wx * p.u + wy * p.v;
      if (t < -2 || t > p.long + 2) continue;
      const side = (p.a[0] + p.u * t - x) * -v + (p.a[1] + p.v * t - y) * u;
      if (Math.abs(side - around) < off) { off = Math.abs(side - around); best = side; }
    }
    return best;
  };
}

/** What is usual around a spot for streets. One street only shows a shift across itself, so streets that run different ways are solved together. */
function usualForStreets(ways, beside) {
  const seen = [];
  for (const line of ways) for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long < 8) continue;
    const u = (b[0] - a[0]) / long, v = (b[1] - a[1]) / long, n = Math.max(1, Math.round(long / 25));
    for (let k = 0; k < n; k++) { const x = a[0] + u * long * ((k + 0.5) / n), y = a[1] + v * long * ((k + 0.5) / n), side = beside(x, y, u, v); if (side !== null) seen.push({ x, y, nx: -v, ny: u, side }); }
  }
  const solve = (list, start = [0, 0], hold = 0) => {
    let shift = start;
    for (let turn = 0; turn < 8; turn++) {
      let [xx, xy, yy, x, y] = [hold, 0, hold, hold * start[0], hold * start[1]];
      for (const s of list) { const w = 1 / Math.max(0.4, Math.abs(s.side - s.nx * shift[0] - s.ny * shift[1])); xx += w * s.nx * s.nx; xy += w * s.nx * s.ny; yy += w * s.ny * s.ny; x += w * s.nx * s.side; y += w * s.ny * s.side; }
      const d = xx * yy - xy * xy;
      if (d < 1e-6) return start;
      shift = [(x * yy - y * xy) / d, (xx * y - xy * x) / d];
    }
    return shift;
  };
  const all = solve(seen), grid = new Map(), SIDE = 150;
  for (const s of seen) push(grid, cellOf(s.x, s.y, SIDE), s);
  const spots = [...grid.keys()].map((k) => { const [i, j] = k.split(",").map(Number), list = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) list.push(...(grid.get(`${i + a},${j + b}`) ?? [])); const [dx, dy] = solve(list, all, 12); return { x: (i + 0.5) * SIDE, y: (j + 0.5) * SIDE, dx, dy }; });
  return { all, seen: seen.length, at: usualAround(spots, 1) };
}

/** Which rings share a corner, so that a row of houses stays a row. */
function rowsOf(rings) {
  const parent = rings.map((_, i) => i), find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; }, corners = new Map();
  rings.forEach((ring, i) => { for (const [x, y] of ring) { const k = `${Math.round(x * 20)},${Math.round(y * 20)}`; if (corners.has(k)) parent[find(i)] = find(corners.get(k)); else corners.set(k, i); } });
  return rings.map((_, i) => find(i));
}

/** Streets that cars use. Sidewalks and paths beside them have no record of their own, so they follow what is usual around them. */
const STREET = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|service|track)(_link)?$/;
const lineOf = (e) => (e.geometry ?? []).filter(Boolean);

const keyOf = (q) => `${q.lat.toFixed(7)},${q.lon.toFixed(7)}`;

/**
 * Works out where the open map belongs. `elements` are its buildings and streets as the free service gives them. `houses(rings)` returns the shift that houses need at a spot, as a function of x and y in meters, and `roads` are the measured middle lines of streets in [lon, lat].
 * Returns `move`, which shifts any elements of the same map in place, so a shop, a sign or a hedge goes with the house or the street it belongs to.
 */
export function alignerOf(elements, { roads, houses: shiftFor, center, pull = PULL }) {
  const kx = METERS * Math.cos((center[0] * Math.PI) / 180), to = (lon, lat) => [(lon - center[1]) * kx, (lat - center[0]) * METERS], tidy = (n) => Math.round(n * 1e7) / 1e7, places = new Map();
  const put = (q, x, y) => { const k = keyOf(q); if (!places.has(k)) places.set(k, [tidy(center[0] + y / METERS), tidy(center[1] + x / kx)]); };

  // Buildings.
  const houses = [];
  for (const e of elements) if (e.tags?.building || e.tags?.["building:part"]) for (const line of e.type === "way" ? [lineOf(e)] : (e.members ?? []).filter((m) => m.type === "way").map(lineOf)) if (line.length > 3) houses.push({ line, ring: line.slice(0, -1).map((q) => to(q.lon, q.lat)), part: !e.tags.building });
  const usual = shiftFor(houses.filter((h) => !h.part).map((h) => h.ring));
  const rows = rowsOf(houses.map((h) => h.ring)), sums = new Map(), boxes = new Map(), HUNDRED = 100;
  houses.forEach((h, i) => { const c = centerOf(h.ring), xs = h.ring.map((q) => q[0]), ys = h.ring.map((q) => q[1]); h.at = c ? [c.x, c.y] : h.ring[0]; if (!h.part) for (let a = Math.floor(Math.min(...xs) / HUNDRED); a <= Math.floor(Math.max(...xs) / HUNDRED); a++) for (let b = Math.floor(Math.min(...ys) / HUNDRED); b <= Math.floor(Math.max(...ys) / HUNDRED); b++) push(boxes, `${a},${b}`, i); });
  const houseAt = (q) => (boxes.get(cellOf(...q, HUNDRED)) ?? []).find((k) => inside(q, houses[k].ring));
  // A section lies inside its building without sharing its corners.
  houses.forEach((h, i) => { const k = h.part ? houseAt(h.at) : undefined; if (k !== undefined) rows[i] = rows[k]; });
  houses.forEach((h, i) => { const s = sums.get(rows[i]) ?? sums.set(rows[i], [0, 0, 0]).get(rows[i]); s[0] += h.at[0]; s[1] += h.at[1]; s[2]++; });
  const shifts = new Map([...sums].map(([row, [x, y, n]]) => [row, usual(x / n, y / n)]));
  houses.forEach((h, i) => { const [dx, dy] = shifts.get(rows[i]); h.line.forEach((q) => { const [x, y] = to(q.lon, q.lat); put(q, x + dx, y + dy); }); });

  // Streets. Each corner goes where all the pieces that meet there say.
  const streets = elements.filter((e) => e.type === "way" && STREET.test(e.tags?.highway ?? "")).map(lineOf).filter((l) => l.length > 1), beside = piecesOf(roads.map((l) => l.map(([lon, lat]) => to(lon, lat))));
  const flat = streets.map((line) => line.map((q) => to(q.lon, q.lat))), around = usualForStreets(flat, beside), corners = new Map(), nameOf = ([x, y]) => `${Math.round(x * 50)},${Math.round(y * 50)}`;
  // What all streets share is a fault of the open map alone. Beyond that, a street meets its record partway.
  const part = (dx, dy) => [around.all[0] + (dx - around.all[0]) * pull, around.all[1] + (dy - around.all[1]) * pull];
  let long = 0, found = 0;
  for (const line of flat) for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < 0.05) continue;
    const u = (b[0] - a[0]) / d, v = (b[1] - a[1]) / d, [ex, ey] = around.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), expected = -ex * v + ey * u;
    long += d;
    // Close to each corner, so a long bend keeps its curve, but not in the middle of the crossing.
    for (const [end, t] of [[a, Math.min(d / 2, 6)], [b, d - Math.min(d / 2, 6)]]) { const side = beside(a[0] + u * t, a[1] + v * t, u, v, expected, MORE); if (side !== null) { found += d / 2; push(corners, nameOf(end), { nx: -v, ny: u, side, w: Math.min(d, 20) }); } }
  }
  streets.forEach((line, i) => line.forEach((q, j) => {
    const p = flat[i][j], [ex, ey] = around.at(...p), HOLD = 1.5;
    let [xx, xy, yy, x, y] = [HOLD, 0, HOLD, HOLD * ex, HOLD * ey];
    for (const s of corners.get(nameOf(p)) ?? []) { xx += s.w * s.nx * s.nx; xy += s.w * s.nx * s.ny; yy += s.w * s.ny * s.ny; x += s.w * s.nx * s.side; y += s.w * s.ny * s.side; }
    const d = xx * yy - xy * xy, dx = (x * yy - y * xy) / d, dy = (xx * y - xy * x) / d, far = Math.hypot(dx - ex, dy - ey) > MORE;
    const [mx, my] = far ? part(ex, ey) : part(dx, dy);
    put(q, p[0] + mx, p[1] + my);
  }));

  const move = (list) => {
    const moved = new WeakSet(), go = (q, alone) => {
      if (!q || moved.has(q) || !Number.isFinite(q.lat)) return;
      moved.add(q);
      const own = places.get(keyOf(q));
      if (own) { [q.lat, q.lon] = own; return; }
      const [x, y] = to(q.lon, q.lat), house = alone ? houseAt([x, y]) : undefined, [dx, dy] = house === undefined ? part(...around.at(x, y)) : shifts.get(rows[house]);
      q.lon = tidy(center[1] + (x + dx) / kx);
      q.lat = tidy(center[0] + (y + dy) / METERS);
    };
    for (const e of list) { if (e.type === "node") go(e, true); go(e.center, true); (e.geometry ?? []).forEach((q) => go(q)); for (const m of e.members ?? []) { go(m, true); (m.geometry ?? []).forEach((q) => go(q)); } delete e.bounds; }
    return list;
  };
  const middle = (k) => (shifts.size ? median([...shifts.values()].map((s) => s[k])) : 0);
  return { move, houses: houses.length, rows: sums.size, buildings: [middle(0), middle(1)], streets: around.all, found: long ? found / long : 0 };
}

/** How IGN's outlines have to move to lie on its own scan, by how each was made. Those from the land register are up to 2 m off, and those from the scan are not. */
const HOW = "methode_d_acquisition_planimetrique";
const held = new Map();
/**
 * What the scan says about every map of a box: `fit` for any outlines, `streets` for IGN's roads as one shift, and `building(feature)` for one of IGN's buildings as a function of a spot.
 * All of France's builders ask for this, so it is kept.
 */
export function shiftsOf(center, box, say = () => {}) {
  const key = JSON.stringify([center, box]);
  if (!held.has(key)) held.set(key, (async () => {
    const { readGrids } = await import("./france-roofs.mjs");
    const [grids, streets, houses, land] = [await readGrids(box, center, say), await wfs("BDTOPO_V3:troncon_de_route", box, undefined, true), await wfs("BDTOPO_V3:batiment", box, undefined, true), await wfs("CADASTRALPARCELS.PARCELLAIRE_EXPRESS:batiment", box, undefined, true)];
    const kx = METERS * Math.cos((center[0] * Math.PI) / 180), to = ([lon, lat]) => [(lon - center[1]) * kx, (lat - center[0]) * METERS], fit = laserFit(grids);
    const lines = streets.flatMap((f) => (f.properties.largeur_de_chaussee >= 3 ? linesIn(f.geometry).map((l) => [f.properties.largeur_de_chaussee, l.map(to)]) : [])), road = fit.streets(lines).all ?? { dx: 0, dy: 0 };
    const field = (features) => fieldOf(fit.houses(features.flatMap((f) => ringsIn(f.geometry).map((r) => r.slice(0, -1).map(to))).filter((r) => r.length > 2))), ways = new Map();
    for (const f of houses) push(ways, f.properties[HOW] ?? "", f);
    const by = new Map([...ways].map(([k, list]) => [k, field(list)]));
    return { fit, streets: [road.dx, road.dy], building: (f) => by.get(f.properties[HOW] ?? "") ?? (() => [0, 0]), land: field(land) };
  })());
  return held.get(key);
}
/** The shift at a spot. Where the scan says too little about its quarter, it is what fits the whole town. */
export function fieldOf({ all, spots }) {
  if (spots.length < 9) return () => (all ? [all.dx, all.dy] : [0, 0]);
  return usualAround(spots, 3);
}
const ringsIn = (g) => (g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : []).map((r) => r[0]);
const linesIn = (g) => (g?.type === "LineString" ? [g.coordinates] : g?.type === "MultiLineString" ? g.coordinates : []);

/** From here on, every builder reads IGN's maps where the scan has them. */
export async function layFrance(center, reach, say) { const { project } = await import("./geo.mjs"), p = project(center), k = reach * 2.2, a = p.from([-k, -k]), b = p.from([k, k]), measured = await shiftsOf(center, [a.lat, a.lon, b.lat, b.lon], say); layOnScan(measured, center); return measured; }

/** For `align` of a city: lays the open map in a box of [south, west, north, east] over the scan. */
export async function franceAlign(elements, center, box, say = () => {}) {
  const { fit, streets: [dx, dy] } = await shiftsOf(center, box, say), kx = METERS * Math.cos((center[0] * Math.PI) / 180), streets = await wfs("BDTOPO_V3:troncon_de_route", box, undefined, true);
  layOnScan(await shiftsOf(center, box), center);
  const out = alignerOf(elements, { center, houses: (rings) => fieldOf(fit.houses(rings)), roads: streets.flatMap((f) => linesIn(f.geometry).map((l) => l.map(([lon, lat]) => [lon + dx / kx, lat + dy / METERS]))) });
  const say2 = ([x, y]) => `${x.toFixed(2)} m east and ${y.toFixed(2)} m north`;
  say(`Laid the map over the laser scan: most of ${out.houses} building outlines moved ${say2(out.buildings)}, and most streets ${say2(out.streets)}. IGN's own streets are ${say2([dx, dy])} away from it.`);
  return out.move;
}
