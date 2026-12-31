// Finds the cars that stand still in a French place's aerial photo: on its car parks, and at the sides of its streets.
//   node packages/opencities/src/builder/france-parking.mjs places/fr/marmande
// The laser scan leaves cars out, so only the photo knows them. A car is a spot the size of a car that differs from the ground around it and has straight edges.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { isParked, paintNear } from "../engine/parked-format.mjs";
import { surfacesOf } from "../engine/paving-format.mjs";
import { scanOf, shaded, sunsOf } from "./france-photo.mjs";
import { insideOf, METERS, project } from "./geo.mjs";
import { alignFor } from "./aligned.mjs";
import { getBytes, overpass } from "./net.mjs";
import { usePack } from "./osm-pack.mjs";

/** Meters in one spot of the photo, and the size of the car that is looked for. */
export const FINE = 0.2;
const LONG = 4.3, WIDE = 1.75;

/**
 * Cars in a picture of `w` by `h` spots of FINE meters. `rgb` holds its colors, `where` is 1 where a car may stand.
 * `turns(x, y)` gives the ways a car may point there, in radians from the picture's right to its bottom, or null for every way.
 * Returns `{ x, y, turn, score, color }` in spots, the best first. No two of them overlap.
 */
export function carsIn(rgb, w, h, where, turns = () => null) {
  const n = w * h, L = new Float32Array(n), f = new Float32Array(n), cell = 10, cw = Math.ceil(w / cell), ch = Math.ceil(h / cell), ground = new Float32Array(cw * ch * 3).fill(-1);
  for (let i = 0; i < n; i++) L[i] = 0.3 * rgb[i * 3] + 0.59 * rgb[i * 3 + 1] + 0.11 * rgb[i * 3 + 2];
  // The ground's own color is the usual one within 14 m, where cars may stand. Dark spots count less, since they are often shadows.
  const reach = 7;
  for (let r = 0; r < ch; r++) for (let c = 0; c < cw; c++) {
    const l = [];
    for (let y = Math.max(0, (r - reach) * cell); y < Math.min(h, (r + reach + 1) * cell); y += 4) for (let x = Math.max(0, (c - reach) * cell); x < Math.min(w, (c + reach + 1) * cell); x += 4) if (where[y * w + x]) l.push(y * w + x);
    if (l.length < 20) continue;
    l.sort((a, b) => L[a] - L[b]);
    const mid = l.slice(Math.floor(l.length * 0.42), Math.ceil(l.length * 0.7)), k = (r * cw + c) * 3;
    for (let j = 0; j < 3; j++) ground[k + j] = mid.reduce((s, i) => s + rgb[i * 3 + j], 0) / mid.length;
  }
  const base = (x, y) => (Math.min(ch - 1, Math.floor(y / cell)) * cw + Math.min(cw - 1, Math.floor(x / cell))) * 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, k = base(x, y), g = ground[k];
    if (g < 0) continue;
    const light = (0.3 * g + 0.59 * ground[k + 1] + 0.11 * ground[k + 2]) || 1, dl = Math.abs(L[i] - light), a = rgb[i * 3] - rgb[i * 3 + 1] - (g - ground[k + 1]), b = rgb[i * 3 + 2] - rgb[i * 3 + 1] - (ground[k + 2] - ground[k + 1]);
    f[i] = Math.min(1, Math.max(0, (Math.max(dl, 1.6 * Math.hypot(a, b)) - 14) / 26));
  }
  // How fast the light changes to the right and downwards.
  const gx = new Float32Array(n), gy = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; gx[i] = L[i + 1] - L[i - 1]; gy[i] = L[i + w] - L[i - w]; }
  const STEPS = 24, half = LONG / 2 / FINE, side = WIDE / 2 / FINE, shapes = [];
  for (let t = 0; t < STEPS; t++) {
    const c = Math.cos((t * Math.PI) / STEPS), s = Math.sin((t * Math.PI) / STEPS), at = (u, v) => [Math.round(u * c - v * s), Math.round(u * s + v * c)], inner = [], flanks = [[], []], ends = [[], []], around = [];
    for (let u = -half + 1; u <= half - 1; u += 1.5) for (let v = -side + 1; v <= side - 1; v += 1.5) inner.push(at(u, v));
    for (let u = -half + 1.5; u <= half - 1.5; u += 1) for (const k of [0, 1]) flanks[k].push(at(u, k ? side : -side));
    for (let v = -side + 1; v <= side - 1; v += 1) for (const k of [0, 1]) ends[k].push(at(k ? half : -half, v));
    for (let v = -side; v <= side; v += 1.5) for (const k of [-1, 1]) for (const m of [3.5, 5.5]) around.push(at(k * (half + m), v));
    shapes.push({ c, s, inner, flanks, ends, around, turn: (t * Math.PI) / STEPS });
  }
  const edge = (list, i, nx, ny) => { let s = 0; for (const [dx, dy] of list) { let best = 0; const o = i + dy * w + dx; for (const j of [o, o + Math.round(nx) + Math.round(ny) * w, o - Math.round(nx) - Math.round(ny) * w]) best = Math.max(best, Math.abs(gx[j] * nx + gy[j] * ny)); s += Math.min(1, best / 38); } return s / list.length; };
  const found = [], rim = Math.ceil(half + 8);
  for (let y = rim; y < h - rim; y += 2) for (let x = rim; x < w - rim; x += 2) {
    const i = y * w + x;
    if (!where[i] || f[i] < 0.05 && f[i + 3] < 0.05 && f[i - 3] < 0.05) continue;
    const ways = turns(x, y);
    let best = null;
    for (const q of shapes) {
      if (ways && !ways.some((a) => { const d = Math.abs(((q.turn - a) % Math.PI + Math.PI) % Math.PI); return Math.min(d, Math.PI - d) < 0.14; })) continue;
      let sum = 0, light = 0, square = 0, green = 0;
      for (const [dx, dy] of q.inner) { const j = i + dy * w + dx, l = L[j]; sum += f[j]; light += l; square += l * l; if (rgb[j * 3 + 1] > rgb[j * 3] + 6 && rgb[j * 3 + 1] > rgb[j * 3 + 2] + 6) green++; }
      const m = q.inner.length, full = sum / m;
      if (full < 0.6 || green > m * 0.35) continue;
      light /= m; const rough = Math.sqrt(Math.max(0, square / m - light * light)), k = base(x, y), low = light / (0.3 * ground[k] + 0.59 * ground[k + 1] + 0.11 * ground[k + 2] || 1);
      // A shadow is dark and even. A dark car still shines somewhere.
      if (low < 0.62 && rough < 13) continue;
      const a = q.flanks.map((e) => edge(e, i, -q.s, q.c)), b = q.ends.map((e) => edge(e, i, q.c, q.s));
      if (Math.min(...a) < 0.34 || Math.min(...b) < 0.26) continue;
      let out = 0; for (const [dx, dy] of q.around) out += f[i + dy * w + dx] ?? 0; out /= q.around.length;
      const score = full * 0.8 + (a[0] + a[1]) * 0.6 + (b[0] + b[1]) * 0.35 - out * 0.55 + Math.min(1, rough / 40) * 0.3;
      if (score > 1.35 && (!best || score > best.score)) best = { x, y, turn: q.turn, score, low };
    }
    if (best) found.push(best);
  }
  found.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const c of found) if (!kept.some((k) => Math.hypot(k.x - c.x, k.y - c.y) < 26 && touch(k, c))) kept.push(c);
  for (const c of kept) { const l = shapes.find((q) => q.turn === c.turn).inner.map(([dx, dy]) => (c.y + dy) * w + c.x + dx).sort((a, b) => L[a] - L[b]).slice(-Math.ceil(shapes[0].inner.length * 0.55)); c.color = [0, 1, 2].map((j) => Math.round(l.reduce((s, i) => s + rgb[i * 3 + j], 0) / l.length)); }
  return kept;
}

/** Whether two cars in the picture overlap. Cars side by side may be 10 cm closer than they are wide, since the photo isn't that sharp. */
function touch(p, q, long = LONG / FINE, wide = (WIDE - 0.1) / FINE) {
  for (const a of [p.turn, p.turn + Math.PI / 2, q.turn, q.turn + Math.PI / 2]) {
    const x = Math.cos(a), y = Math.sin(a), size = (c) => (Math.abs(Math.cos(c.turn - a)) * long + Math.abs(Math.sin(c.turn - a)) * wide) / 2;
    if (Math.abs((p.x - q.x) * x + (p.y - q.y) * y) >= size(p) + size(q)) return false;
  }
  return true;
}

/** Cars on the same ground stand in rows. One that is hard to see counts only if a clear one near it points the same way or across. */
export function inRows(cars, sure = 2.15, near = 45) {
  const clear = cars.filter((c) => c.score >= sure);
  return cars.filter((c) => c.score >= sure || clear.some((k) => { const d = Math.abs((k.turn - c.turn) % (Math.PI / 2)); return Math.hypot(k.x - c.x, k.y - c.y) * FINE < near && Math.min(d, Math.PI / 2 - d) < 0.2; }));
}

/** Meters in one picture that is looked at, and how much of its neighbors it shows too. */
const TILE = 360, MARGIN = 20;
/** Anything higher than this isn't a car, and hides what is under it. */
const TALL = 2.4;

/** The spots where cars are looked for: `parks` are outlines and `streets` are lines with their width, in meters east and north. */
export function placesOf(parks, streets, half) {
  const tiles = new Map(), n = Math.ceil((half * 2) / TILE), into = (x, y, what, item) => { const i = Math.floor((x + half) / TILE), j = Math.floor((half - y) / TILE); if (i < 0 || j < 0 || i >= n || j >= n) return; const k = `${i},${j}`; let t = tiles.get(k); if (!t) tiles.set(k, (t = { i, j, parks: new Set(), streets: new Set() })); t[what].add(item); };
  for (const p of parks) { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); for (let x = Math.min(...xs); x < Math.max(...xs) + 40; x += 40) for (let y = Math.min(...ys); y < Math.max(...ys) + 40; y += 40) into(Math.min(x, Math.max(...xs)), Math.min(y, Math.max(...ys)), "parks", p); }
  for (const s of streets) for (let i = 1; i < s.line.length; i++) { const [a, b] = [s.line[i - 1], s.line[i]], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40)); for (let k = 0; k <= m; k++) into(a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m, "streets", { a, b, width: s.width }); }
  return [...tiles.values()];
}

const RELATION = (e) => (e.type === "relation" ? (e.members ?? []).filter((m) => m.role === "outer" && m.geometry).map((m) => m.geometry) : e.geometry ? [e.geometry] : []);

/** Reads the photo and writes the cars into `scene.json`. */
export async function parking(folder, { say = console.log, show, /** For tries: which pieces of the photo to look at. */ only = () => true } = {}) {
  const [place, scene] = ["place.json", "scene.json"].map((f) => JSON.parse(readFileSync(join(folder, f), "utf8"))), { center, reach } = place, half = Math.ceil(reach * 1.05), kx = METERS * Math.cos((center[0] * Math.PI) / 180), p = project(center);
  const box = [center[0] - half / METERS, center[1] - half / kx, center[0] + half / METERS, center[1] + half / kx].map((v) => v.toFixed(5)).join(","), [found, scan] = await Promise.all([overpass(`[out:json][timeout:180];(way["amenity"="parking"](${box});relation["amenity"="parking"](${box}););out geom;`), scanOf(center, half, say)]);
  const parks = found.filter((e) => !/^(underground|multi-storey|rooftop|carports|sheds|garage_boxes)$/.test(e.tags?.parking ?? "")).flatMap(RELATION).map((l) => l.map((q) => p.exact(q).map((v) => v / 2))).filter((r) => r.length > 3);
  const pairs = (l) => Array.from({ length: l.length >> 1 }, (_, i) => [l[i * 2] / 2, l[i * 2 + 1] / 2]), n = half * 2, high = (x, y) => { const c = Math.floor(x + half), r = Math.floor(half - y); return c < 0 || r < 0 || c >= n || r >= n ? 99 : scan.up[r * n + c]; };
  // Roofs hang over, and the photo sees them from a little to the side.
  const clear = (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (high(x + i * 1.5, y + j * 1.5) >= TALL) return false; return true; };
  const suns = sunsOf(scan, say), spot = (x, y) => [Math.floor(x + half), Math.floor(half - y)];
  /** What only looks like a car: plants, which shine in infrared, and the shadow of something tall. */
  const odd = (x, y, turn, low) => { let green = 0, dark = 0; for (const o of [-1.5, 0, 1.5]) { const [c, r] = spot(x + Math.cos(turn) * o, y - Math.sin(turn) * o); if (scan.leaf[r * n + c] > 6) green++; if (low < 0.8) { if (shaded(scan, c, r, ...suns(c, r))) dark++; } } return green > 1 || dark > 0; };
  // A building can be newer than the scan.
  const walls = new Map(); for (const ring of [...scene.buildings.map((b) => pairs(b.slice(2))), ...scene.parts.map((b) => pairs(b.slice(10)))]) { if (ring.length < 3) continue; const test = insideOf(ring), xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]); for (let i = Math.floor(Math.min(...xs) / 50); i <= Math.floor(Math.max(...xs) / 50); i++) for (let j = Math.floor(Math.min(...ys) / 50); j <= Math.floor(Math.max(...ys) / 50); j++) { const k = `${i},${j}`; if (!walls.has(k)) walls.set(k, []); walls.get(k).push(test); } }
  const indoors = (x, y, turn) => [-1.8, 0, 1.8].some((o) => { const u = x + Math.cos(turn) * o, v = y - Math.sin(turn) * o; return (walls.get(`${Math.floor(u / 50)},${Math.floor(v / 50)}`) ?? []).some((f) => f([u, v])); });
  const crossings = (scene.marks?.crossings ?? []), painted = (x, y) => crossings.some(([a, b]) => Math.hypot(a / 2 - x, b / 2 - y) < 6);
  // Along a street only between rows of houses, where it has a sidewalk. Elsewhere, hedges and their shadows look too much like cars.
  const homes = new Set([...scene.buildings.map((b) => pairs(b.slice(2, 4))[0]), ...scene.parts.map((b) => pairs(b.slice(10, 12))[0])].filter(Boolean).map(([x, y]) => `${Math.floor(x / 50)},${Math.floor(y / 50)}`)), town = ([x, y]) => { let k = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (homes.has(`${Math.floor(x / 50) + i},${Math.floor(y / 50) + j}`)) k++; return k > 6; };
  const streets = []; scene.roads.forEach(([w, ...l], i) => { const line = pairs(l), rank = scene.ranks?.roads[i] ?? w; if (rank >= 5 && rank < 13 && w >= 4) for (let k = 1; k < line.length; k++) if (town(line[k - 1]) && town(line[k])) streets.push({ width: w, line: [line[k - 1], line[k]] }); });
  const tiles = placesOf(parks, streets, half).filter(only), S = Math.round((TILE + 2 * MARGIN) / FINE), all = [];
  say(`${parks.length} car parks and ${Math.round(streets.reduce((s, r) => s + Math.hypot(r.line[1][0] - r.line[0][0], r.line[1][1] - r.line[0][1]), 0) / 1000)} km of streets, in ${tiles.length} pieces of the photo.`);
  const surface = scene.paving ? surfacesOf(scene.paving) : () => "road", lined = (x, y, dx, dy, k) => { for (let o = 0; o < 3; o += 0.4) if (surface(x - dy * o * k, y + dx * o * k) === "walk") return true; return false; };
  const lat = (y) => center[0] + y / METERS, lon = (x) => center[1] + x / kx, jobs = [...tiles];
  await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = jobs.pop()); ) {
    const x0 = t.i * TILE - half - MARGIN, y1 = half - t.j * TILE + MARGIN, side = S * FINE;
    const bytes = await getBytes(`https://data.geopf.fr/wms-r?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", STYLES: "", LAYERS: "ORTHOIMAGERY.ORTHOPHOTOS", FORMAT: "image/jpeg", CRS: "EPSG:4326", BBOX: [lat(y1 - side), lon(x0), lat(y1), lon(x0 + side)].map((v) => v.toFixed(7)).join(","), WIDTH: S, HEIGHT: S })}`);
    const rgb = await sharp(bytes).removeAlpha().raw().toBuffer(), lots = new Uint8Array(S * S), curbs = new Uint8Array(S * S), ways = new Float32Array(S * S), free = clear;
    for (const ring of t.parks) { const inside = insideOf(ring), [a, b, c, d] = ring.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]); for (let r = Math.max(0, Math.floor((y1 - d) / FINE)); r < Math.min(S, (y1 - b) / FINE); r++) for (let q = Math.max(0, Math.floor((a - x0) / FINE)); q < Math.min(S, (c - x0) / FINE); q++) { const x = x0 + (q + 0.5) * FINE, y = y1 - (r + 0.5) * FINE; if (!lots[r * S + q] && free(x, y) && inside([x, y])) lots[r * S + q] = 1; } }
    for (const { a, b, width } of t.streets) {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / long, dy = (b[1] - a[1]) / long; if (!(long > 1)) continue;
      for (let s = 0; s < long; s += FINE * 0.7) for (const k of [-1, 1]) for (let o = Math.max(0.9, width / 2 - 1.5); o < width / 2 + 1; o += FINE * 0.7) { const x = a[0] + dx * s - dy * o * k, y = a[1] + dy * s + dx * o * k, q = Math.floor((x - x0) / FINE), r = Math.floor((y1 - y) / FINE); if (q < 0 || r < 0 || q >= S || r >= S || lots[r * S + q] || curbs[r * S + q] || !free(x, y) || !lined(x, y, dx, dy, k)) continue; curbs[r * S + q] = 1; ways[r * S + q] = Math.atan2(-dy, dx); }
    }
    const right = (c) => { const x = x0 + (c.x + 0.5) * FINE, y = y1 - (c.y + 0.5) * FINE; return !odd(x, y, c.turn, c.low) && !painted(x, y) && !indoors(x, y, c.turn); };
    const here = [...inRows(carsIn(rgb, S, S, lots).filter(right)).map((c) => ({ ...c, lot: true })), ...carsIn(rgb, S, S, curbs, (x, y) => [ways[y * S + x]]).filter((c) => c.score > 2.1 && (c.low > 0.8 || c.score > 2.35) && right(c) && /^(road|curb)$/.test(surface(x0 + (c.x + 0.5) * FINE, y1 - (c.y + 0.5) * FINE) ?? ""))].filter((c) => c.x >= MARGIN / FINE && c.y >= MARGIN / FINE && c.x < S - MARGIN / FINE && c.y < S - MARGIN / FINE);
    for (const c of here) all.push({ x: x0 + (c.x + 0.5) * FINE, y: y1 - (c.y + 0.5) * FINE, turn: c.turn, color: c.color, lot: c.lot, score: c.score });
    await show?.(t, { rgb, S, lots, curbs, cars: here });
  } }));
  // A picture from above doesn't say which end is the front, so chance decides. The order in the file doesn't depend on which piece came first.
  all.sort((a, b) => a.x - b.x || a.y - b.y);
  scene.parked = all.flatMap((c, i) => [Math.round(c.x * 10), Math.round(c.y * 10), (Math.round(90 + (c.turn * 180) / Math.PI) + (((i * 7919) >> 3) % 2 ? 180 : 0)) % 360, paintNear(c.color)]);
  if (!isParked(scene.parked, half)) throw new Error("A parked car lies outside the map");
  writeFileSync(join(folder, "scene.json"), JSON.stringify(scene));
  say(`${all.filter((c) => c.lot).length} cars on car parks and ${all.filter((c) => !c.lot).length} at the sides of streets.`);
  return all;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values, positionals: [folder] } = parseArgs({ allowPositionals: true, options: { extract: { type: "string" } } });
  if (!folder || !existsSync(join(folder, "scene.json"))) { console.error("Name the folder of a place, such as places/fr/marmande"); process.exit(1); }
  if (values.extract) usePack(values.extract);
  await alignFor(JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), undefined, console.log);
  await parking(folder);
}
