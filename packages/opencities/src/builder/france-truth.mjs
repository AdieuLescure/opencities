// Compares a place in France with IGN's laser scan, photo and national maps, and says where it is off.
// node packages/opencities/src/builder/france-truth.mjs places/fr/<place>            fails if a limit below is passed
//   --save truth.json     also writes the numbers to a file
//   --before truth.json   shows them beside those of an earlier version
// The scan and the photo say where houses and streets are. IGN's own outlines don't: around Marmande most are 1.7 m beside the roofs that its scan saw, so they are moved onto it first.
// Widths are the ones BD TOPO gives, mostly to half a meter, and it has its own mistakes.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { parseArgs } from "node:util";
import { groundOf } from "../engine/hills.ts";
import { centerOf, layFrance, pairUp } from "./france-align.mjs";
import { wfs } from "./france-shift.mjs";
import { inside, METERS, project } from "./geo.mjs";
import { openTile, surfacesOf } from "../engine/paving-format.mjs";
import { unpackLow, CANOPY, LAWN, SECTOR } from "../engine/country-format.mjs";
import { overlapsOf } from "./street-net.mjs";

/** The most a map may be off. `goal` numbers were promised for Marmande. The rest only keep it from getting worse. */
export const LIMITS = {
  "houses off the laser, median m": 0.3, "streets off laser and photo, town m": 0.3, "street width off, median m": 0.5, "street more than 1 m too wide, %": 10,
  "ground off, median m": 0.2, "ground under streets off, median m": 0.2, "poles on a roadway, %": 1, "poles in a building, %": 1, "trees on a roadway, %": 0.5, "trees in a building, %": 0.5, "solid buildings missing, %": 2,
  "street surfaces that overlap, m²": 1, "poles on the paved roadway": 0, "trees on the paved roadway": 0, "hedges on the paved roadway, m²": 0, "fences on the paved roadway": 0,
};
const NEAR = 9, ALONG = 0.9, CELL = 40, BIG = 40;
export const quantile = (list, share) => { const l = [...list].sort((a, b) => a - b); return l.length ? l[Math.floor((l.length - 1) * share)] : NaN; };

/** Things that can be found by where they are. `boxOf` gives [west, south, east, north] in meters. */
export function gridOf(list, boxOf, cell = CELL) {
  const cells = new Map();
  for (const item of list) { const [a, b, c, d] = boxOf(item); for (let i = Math.floor(a / cell); i <= Math.floor(c / cell); i++) for (let j = Math.floor(b / cell); j <= Math.floor(d / cell); j++) { const k = `${i},${j}`, l = cells.get(k); if (l) l.push(item); else cells.set(k, [item]); } }
  return (x, y) => cells.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) ?? [];
}
const boxOf = (ring) => { let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of ring) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
const piecesOf = (lines) => lines.flatMap(({ line, ...more }) => line.slice(1).map((b, i) => ({ a: line[i], b, long: Math.hypot(b[0] - line[i][0], b[1] - line[i][1]), ...more }))).filter((p) => p.long > 0.05);
const away = ({ a, b, long }, x, y) => { const t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (long * long))); return Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - y); };
const around = (p, far) => [Math.min(p.a[0], p.b[0]) - far, Math.min(p.a[1], p.b[1]) - far, Math.max(p.a[0], p.b[0]) + far, Math.max(p.a[1], p.b[1]) + far];

/** The streets and buildings of a scene, in meters from the middle, north up. */
export function readScene(scene) {
  const line = (flat, size = 2) => Array.from({ length: Math.floor(flat.length / size) }, (_, i) => [flat[i * size] / 2, flat[i * size + 1] / 2]);
  const outline = (r) => { const k = r.findLastIndex((v) => typeof v === "string"); return { id: r[k], ring: line(r.slice(k + 1).filter((v) => typeof v === "number")) }; };
  return { streets: scene.roads.map(([wide, ...flat], i) => ({ wide, rank: scene.ranks?.roads[i] ?? wide, line: line(flat) })), houses: (scene.parts ?? scene.buildings).map(outline).filter((h) => h.ring.length > 2) };
}

/** How far the streets of a map lie from their records, and how much wider they are drawn, one spot every 10 m. */
export function compareStreets(streets, records) {
  const at = gridOf(piecesOf(records), (p) => around(p, NEAR)), off = [], wider = [];
  let all = 0;
  for (const { a, b, long, wide } of piecesOf(streets)) for (let k = 0, n = Math.max(1, Math.round(long / 10)); k < n; k++) {
    const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    let best = null, near = NEAR;
    for (const p of at(x, y)) { if (Math.abs((p.b[0] - p.a[0]) * (b[0] - a[0]) + (p.b[1] - p.a[1]) * (b[1] - a[1])) / p.long / long < ALONG) continue; const d = away(p, x, y); if (d < near) [near, best] = [d, p]; }
    all++;
    if (!best) continue;
    off.push(near);
    if (best.wide > 0) wider.push(wide - best.wide);
  }
  return { off, wider, found: all ? off.length / all : 0 };
}

/** What the network of streets holds, and what stands on its roadway. `low` lists the spots of plants between knee and roof height, one for each square meter. */
export function measurePaving(tiles, { poles = [], trees = [], fences = [], low = [] } = {}) {
  const surface = surfacesOf(tiles), on = ([x, y]) => /^(road|curb)$/.test(surface(x, y) ?? ""), sums = {};
  // A fence stands on the limit between a plot and the street, so it counts from a hand's breadth over it.
  const deep = ([x, y]) => [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].every(([a, b]) => on([x + a, y + b]));
  let over = 0;
  for (const t of tiles) {
    const tile = openTile(t);
    over += Object.values(overlapsOf(tile)).reduce((a, b) => a + b, 0);
    for (const [kind, shapes] of Object.entries(tile.shapes)) for (const rings of shapes) sums[kind] = (sums[kind] ?? 0) + Math.abs(rings.reduce((s, r) => { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += (r[j] * r[i + 1] - r[i] * r[j + 1]) / 2; return s; }, 0));
  }
  return { "street surfaces that overlap, m²": two(over), ...Object.fromEntries(Object.entries(sums).map(([k, v]) => [`${k}, m²`, Math.round(v)])), "poles on the paved roadway": poles.filter(on).length, "trees on the paved roadway": trees.filter(on).length, "hedges on the paved roadway, m²": low.filter(on).length, "fences on the paved roadway": fences.filter((spots) => spots.some(deep)).length };
}

const share = (n, all) => (all ? Math.round((n / all) * 10000) / 100 : 0), two = (n) => Math.round(n * 100) / 100;

/** All numbers for one place. `records` come from IGN, already in meters. */
export function measureTruth({ scene, country, trees, models = [] }, { streets: roads, buildings, heights = [], fit }) {
  const { streets, houses } = readScene(scene), half = scene.reach, out = {}, streetsAt = gridOf(piecesOf(streets), (p) => around(p, p.wide / 2 + 1)), housesAt = gridOf(houses, (h) => boxOf(h.ring));
  const onStreet = (x, y, spare = 0) => streetsAt(x, y).some((p) => away(p, x, y) < p.wide / 2 - spare), inHouse = (x, y) => housesAt(x, y).some((h) => inside([x, y], h.ring));
  if (fit) {
    // Each quarter of the town is asked which shift would fit its houses best. Streets show less, so all of them are asked together.
    const { spots, all } = fit.houses(houses.map((h) => h.ring)), list = spots.map((s) => Math.hypot(s.dx, s.dy)), road = fit.streets(streets.map((s) => [s.wide, s.line])).all;
    Object.assign(out, { "quarters compared": spots.length, "houses off the laser, median m": two(quantile(list, 0.5)), "houses off the laser, 9 of 10 under m": two(quantile(list, 0.9)), "houses off the laser, town m": all ? two(Math.hypot(all.dx, all.dy)) : NaN, "streets off laser and photo, town m": road ? two(Math.hypot(road.dx, road.dy)) : NaN });
  }
  // Buildings that were taken from IGN lie where it has them, so only the others say anything.
  const pairs = pairUp(houses.filter((h) => !/^w9\d{12}$/.test(h.id)).map((h) => h.ring), buildings.map((b) => b.ring)).filter(Boolean), far = pairs.map((p) => Math.hypot(p.dx, p.dy));
  Object.assign(out, { "houses found on IGN's map": pairs.length, "houses beside IGN's, median m": two(quantile(far, 0.5)), "houses beside IGN's, 9 of 10 under m": two(quantile(far, 0.9)), "houses beside IGN's east, median m": two(-quantile(pairs.map((p) => p.dx), 0.5)), "houses beside IGN's north, median m": two(-quantile(pairs.map((p) => p.dy), 0.5)) });
  const s = compareStreets(streets, roads), wrong = s.wider.map(Math.abs);
  Object.assign(out, { "streets found, %": two(s.found * 100), "streets beside IGN's, median m": two(quantile(s.off, 0.5)), "streets beside IGN's, 9 of 10 under m": two(quantile(s.off, 0.9)), "street wider than measured, median m": two(quantile(s.wider, 0.5)), "street width off, median m": two(quantile(wrong, 0.5)), "street width off, 9 of 10 under m": two(quantile(wrong, 0.9)), "street more than 1 m too wide, %": share(s.wider.filter((w) => w > 1).length, s.wider.length), "street more than 1 m too narrow, %": share(s.wider.filter((w) => w < -1).length, s.wider.length) });
  if (heights.length) for (const [name, under] of [["ground", false], ["ground under streets", true]]) { const l = heights.filter((h) => h.street === under).map((h) => Math.abs(h.off)); Object.assign(out, { [`${name} off, median m`]: two(quantile(l, 0.5)), [`${name} off, 9 of 10 under m`]: two(quantile(l, 0.9)), [`${name} off, 99 of 100 under m`]: two(quantile(l, 0.99)) }); }
  if (country) {
    const poles = Array.from({ length: country.poles.length / 3 }, (_, i) => [country.poles[i * 3] / 10, -country.poles[i * 3 + 1] / 10]);
    Object.assign(out, { poles: poles.length, "poles on a roadway, %": share(poles.filter(([x, y]) => onStreet(x, y, 0.2)).length, poles.length), "poles in a building, %": share(poles.filter(([x, y]) => inHouse(x, y)).length, poles.length) });
  }
  if (trees) Object.assign(out, { trees: trees.length, "trees on a roadway, %": share(trees.filter(([x, y]) => onStreet(x, y, 0.3)).length, trees.length), "trees in a building, %": share(trees.filter(([x, y]) => inHouse(x, y)).length, trees.length) });
  // A model drawn by hand takes the place of its outline, so it isn't in the scene.
  const drawn = (b) => models.some((m) => inside(m, b.ring) || Math.hypot(m[0] - b.x, m[1] - b.y) < 15), solid = buildings.filter((b) => !b.light && b.size > BIG && !drawn(b) && Math.max(Math.abs(b.x), Math.abs(b.y)) < half), missing = solid.filter(({ ring }) => {
    // The middle can lie in a yard, so spots all over the outline are asked, and one in eight has to be built on.
    const [x0, y0, x1, y1] = boxOf(ring);
    let all = 0, built = 0;
    for (let i = 0; i < 81; i++) { const q = [x0 + (((i % 9) + 0.5) / 9) * (x1 - x0), y0 + ((Math.floor(i / 9) + 0.5) / 9) * (y1 - y0)]; if (inside(q, ring)) { all++; if (inHouse(...q)) built++; } }
    return built <= all * 0.12;
  });
  Object.assign(out, { "solid buildings on IGN's map": solid.length, "solid buildings missing": missing.length, "solid buildings missing, %": share(missing.length, solid.length) });
  Object.assign(out, { "reach m": scene.reach, "outlines drawn": houses.length, "streets drawn": streets.length, "street km": Math.round(piecesOf(streets).reduce((l, p) => l + p.long, 0) / 100) / 10 });
  return { numbers: out, missing };
}

/** Reads IGN's side for a place, in meters from its middle. */
export async function readTruth(center, reach) {
  const p = project(center), k = reach * 2.1, a = p.from([-k, -k]), b = p.from([k, k]), box = [a.lat, a.lon, b.lat, b.lon], to = ([lon, lat]) => p.exact({ lat, lon }).map((v) => v / 2), { fit } = await layFrance(center, reach);
  const [streets, houses] = await Promise.all([wfs("BDTOPO_V3:troncon_de_route", box), wfs("BDTOPO_V3:batiment", box)]);
  return {
    fit,
    streets: streets.filter((f) => f.geometry?.type === "LineString").map((f) => ({ line: f.geometry.coordinates.map(to), wide: f.properties.largeur_de_chaussee })),
    buildings: houses.flatMap((f) => (f.geometry?.type === "Polygon" ? [f.geometry.coordinates] : f.geometry?.type === "MultiPolygon" ? f.geometry.coordinates : []).map((r) => ({ ring: r[0].slice(0, -1).map(to), light: f.properties.construction_legere === true || /^(Serre|Silo)$/.test(f.properties.nature), use: f.properties.usage_1, nature: f.properties.nature, state: f.properties.etat_de_l_objet, made: f.properties.date_d_apparition ?? f.properties.date_creation, id: f.properties.cleabs }))).flatMap((r) => { const c = centerOf(r.ring); return c ? [{ ...r, ...c }] : []; }),
  };
}

/** The ground of a map beside RGE ALTI, at the same spots every time: 400 anywhere and 400 on streets. */
async function heightsOf(scene, center) {
  const { getJson } = await import("./net.mjs"), ground = groundOf(scene.hills), p = project(center), { streets } = readScene(scene), pieces = piecesOf(streets), spots = [];
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) spots.push({ at: [(next() - 0.5) * scene.reach * 1.95, (next() - 0.5) * scene.reach * 1.95], street: false });
  for (let i = 0; i < 400; i++) { const { a, b } = pieces[Math.floor(next() * pieces.length)]; spots.push({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], street: true }); }
  const out = [];
  for (let i = 0; i < spots.length; i += 100) {
    const part = spots.slice(i, i + 100), where = part.map(({ at: [x, y] }) => p.from([x * 2, y * 2]));
    const { elevations } = await getJson(`https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?resource=ign_rge_alti_wld&zonly=true&lon=${where.map((q) => q.lon.toFixed(7)).join("|")}&lat=${where.map((q) => q.lat.toFixed(7)).join("|")}`);
    part.forEach((s, j) => { if (elevations[j] > -100) out.push({ street: s.street, off: ground(s.at[0], -s.at[1]) + scene.hills.low - elevations[j] }); });
  }
  return out;
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals: [folder] } = parseArgs({ allowPositionals: true, options: { save: { type: "string" }, before: { type: "string" }, missing: { type: "string" } } });
  if (!folder || !existsSync(join(folder, "scene.json"))) { console.error("Name the folder of a place, such as places/fr/marmande"); process.exit(1); }
  const json = (name) => (existsSync(join(folder, name)) ? JSON.parse(readFileSync(join(folder, name), "utf8")) : null), scene = json("scene.json"), { center } = json("place.json");
  let bytes = readFileSync(join(folder, "trees.bin"));
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes);
  const raw = new Int16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)), trees = Array.from({ length: raw.length / 3 }, (_, i) => [raw[i * 3] / 2, raw[i * 3 + 1] / 2]);
  const { to } = project(center), models = (scene.models ?? []).map((m) => json(`models/${m.name}.json`)?.at).filter(Boolean).map(([lat, lon]) => to({ lat, lon }).map((v) => v / 2));
  const truth = await readTruth(center, scene.reach), { numbers, missing } = measureTruth({ scene, country: json("country.json"), trees, models }, { ...truth, heights: scene.hills ? await heightsOf(scene, center) : [] });
  if (scene.paving) {
    const country = json("country.json"), low = [], spots = (country?.fences ?? []).map(([, , ...l]) => { const out = []; for (let i = 2; i + 1 < l.length; i += 2) { const [ax, ay, bx, by] = [l[i - 2] / 10, -l[i - 1] / 10, l[i] / 10, -l[i + 1] / 10], m = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay))); for (let k = 0; k <= m; k++) out.push([ax + ((bx - ax) * k) / m, ay + ((by - ay) * k) / m]); } return out; });
    for (const name of country?.sectors ?? []) {
      const [i, j] = name.split("_").map(Number), packed = readFileSync(join(folder, "low", `${name}.bin`)), cells = unpackLow(packed[0] === 0x1f && packed[1] === 0x8b ? gunzipSync(packed) : packed);
      cells.forEach((v, k) => { if (v > LAWN && v <= CANOPY) low.push([i * SECTOR + (k % SECTOR) + 0.5 - country.half, country.half - j * SECTOR - Math.floor(k / SECTOR) - 0.5]); });
    }
    Object.assign(numbers, measurePaving(scene.paving, { poles: Array.from({ length: (country?.poles.length ?? 0) / 3 }, (_, i) => [country.poles[i * 3] / 10, -country.poles[i * 3 + 1] / 10]), trees, fences: spots, low }));
  }
  const before = values.before && JSON.parse(readFileSync(values.before, "utf8"));
  let failed = 0;
  for (const [name, n] of Object.entries(numbers)) { const most = LIMITS[name], bad = most !== undefined && !(n <= most); failed += bad ? 1 : 0; console.log(`${most === undefined ? "    " : bad ? "FAIL" : "ok  "} ${name.padEnd(40)} ${String(n).padStart(8)}${before ? `   before ${String(before[name] ?? "-").padStart(8)}` : ""}${most === undefined ? "" : `   at most ${most}`}`); }
  if (values.save) writeFileSync(values.save, `${JSON.stringify(numbers, null, 2)}\n`);
  if (values.missing) writeFileSync(values.missing, `${JSON.stringify(missing.map(({ ring: _, ...m }) => m), null, 1)}\n`);
  console.log(failed ? `${failed} numbers are past their limit.` : "Every number is within its limit.");
  process.exit(failed ? 1 : 0);
}
