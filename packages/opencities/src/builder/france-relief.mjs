// Embankments, ditches and stream beds of a French place, from the ground that IGN's laser scan measured every meter (LiDAR HD, bare ground). The map's usual heights lie 16 m apart, which flattens all of these.
// Run it after `opencities new`: node packages/opencities/src/builder/france-relief.mjs places/fr/<place>
// Squares of the height grid that miss the real ground are cut into 8 by 8 smaller ones. Nothing else about the place changes, and a second run gives the same answer. No account is needed.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { packSteps } from "../engine/fine.ts";
import { deckOf, gradeStreets, inTunnel } from "./france-grade.mjs";
import { surfacesOf } from "../engine/paving-format.mjs";
import { lineOf } from "../engine/rails.ts";
import { fingerprint } from "../engine/road-facts.ts";
import { bridgesIn, fitBridges, onto, surfaceAt } from "./france-bridges.mjs";
import { lambert93 } from "./france.mjs";
import { boxOf, METERS } from "./geo.mjs";
import { wfs } from "./france-shift.mjs";
import { clearBeds, digBeds, streamsOf } from "./france-streams.mjs";
import { waterOf } from "./france-water.mjs";
import { getBytes } from "./net.mjs";

export const SMALL = 8;
/** Steps of 2 cm, so a paved street doesn't bump. */
const UNIT = 50;
const /** How far the usual heights may be off, in meters: on average over a square, and in its worst spot. */ ROUGH = 0.25, WORST = 0.8, /** The same on a street. */ EVEN = 0.06, SIZE = 2000, LAYER = "IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93";

/** Bare ground above the sea on `side` by `side` spots, row by row from the northwest corner of a map that reaches `half` meters from its center. NaN where nothing was measured. */
export async function bareGround([lat, lon], half, side, say) {
  const kx = METERS * Math.cos((lat * Math.PI) / 180), at = (x, z) => lambert93(lat - z / METERS, lon + x / kx), gap = (2 * half) / (side - 1);
  const [x0, y0, x1, y1] = boxOf([-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => at(a * half, b * half)))).map(Math.floor), across = Math.ceil((x1 - x0 + 3) / SIZE), down = Math.ceil((y1 - y0 + 3) / SIZE), wide = across * SIZE, tall = down * SIZE, all = new Float32Array(wide * tall), jobs = [];
  for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) jobs.push([i, j]);
  say(`Reading ${jobs.length} squares of bare ground from France's laser scan...`);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = jobs.pop()); ) {
    const [x, y] = [x0 + t[0] * SIZE, y0 + t[1] * SIZE], b = await getBytes(`https://data.geopf.fr/wms-r?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: LAYER, STYLES: "", CRS: "EPSG:2154", BBOX: [x, y, x + SIZE, y + SIZE].join(","), WIDTH: SIZE, HEIGHT: SIZE, FORMAT: "image/x-bil;bits=32" })}`);
    if (b.length !== SIZE * SIZE * 4) throw new Error("France's heights came back in another form.");
    const own = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), row0 = (down - 1 - t[1]) * SIZE;
    for (let r = 0; r < SIZE; r++) all.set(own.subarray(r * SIZE, (r + 1) * SIZE), (row0 + r) * wide + t[0] * SIZE);
  } }));
  const out = new Float32Array(side * side);
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) {
    const [e, n] = at(c * gap - half, r * gap - half), u = Math.max(0, e - x0 - 0.5), v = Math.max(0, y0 + tall - n - 0.5), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * wide + i;
    const four = [all[k], all[k + 1], all[k + wide], all[k + wide + 1]];
    out[r * side + c] = four.some((h) => !(h > -50 && h < 5000)) ? NaN : (four[0] * (1 - a) + four[1] * a) * (1 - b) + (four[2] * (1 - a) + four[3] * a) * b;
  }
  return out;
}

/** The heights with finer squares wherever `real` leaves the usual ones. `real` has the ground every eighth of a square, in meters above the map's zero, and NaN where nobody knows. */
export function relief(hills, real, { rough = ROUGH, worst = WORST, /** Squares that get finer ground anyway, such as those with a stream. */ must = new Set(), /** Which spots lie on a street, or right beside one. */ paved = null } = {}) {
  const { across, steps } = hills, side = (across - 1) * SMALL + 1, up = [];
  steps.reduce((s, v) => { up.push((s + v) / 10); return s + v; }, 0);
  // Every corner first gets its measured height, since the usual ones are smoothed.
  const round = (v) => Math.round(v * 10) / 10, height = (i, j) => round(real[j * side + i]);
  for (let r = 0; r < across; r++) for (let c = 0; c < across; c++) { const h = height(c * SMALL, r * SMALL); if (Number.isFinite(h)) up[r * across + c] = h; }
  // A street is never off by more than a hair, or it bumps. Every square that holds such a spot gets finer ground, also the one on the other side of a shared edge.
  const rides = new Set();
  if (paved) for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) if (paved[j * side + i]) {
    const c = Math.min(across - 2, Math.floor(i / SMALL)), r = Math.min(across - 2, Math.floor(j / SMALL)), k = r * across + c, s = i / SMALL - c, t = j / SMALL - r;
    if (Math.abs(real[j * side + i] - ((up[k] * (1 - s) + up[k + 1] * s) * (1 - t) + (up[k + across] * (1 - s) + up[k + across + 1] * s) * t)) > EVEN) for (const q of t ? [r] : [r - 1, r]) for (const p of s ? [c] : [c - 1, c]) if (p >= 0 && q >= 0) rides.add(q * across + p);
  }
  const chosen = [];
  for (let r = 0; r + 1 < across; r++) for (let c = 0; c + 1 < across; c++) {
    const k = r * across + c, [a, b, d, e] = [up[k], up[k + 1], up[k + across], up[k + across + 1]]; let sum = 0, most = 0;
    for (let j = 0; j <= SMALL; j++) for (let i = 0; i <= SMALL; i++) { const s = i / SMALL, t = j / SMALL, off = real[(r * SMALL + j) * side + c * SMALL + i] - ((a * (1 - s) + b * s) * (1 - t) + (d * (1 - s) + e * s) * t); sum += off * off; most = Math.max(most, Math.abs(off)); }
    if (Number.isFinite(sum) && (Math.sqrt(sum / (SMALL + 1) ** 2) > rough || most > worst || must.has(k) || rides.has(k))) chosen.push(k);
  }
  const change = (list, unit = 10) => { let last = 0; return list.map((v) => { const n = Math.round(v * unit), s = n - last; last = n; return s; }); };
  const inner = chosen.flatMap((k) => { const c = k % across, r = Math.floor(k / across); return Array.from({ length: SMALL ** 2 }, (_, n) => { const i = n % SMALL, j = Math.floor(n / SMALL); return real[(r * SMALL + j) * side + c * SMALL + i]; }); });
  const { fine: _, ...rest } = hills;
  if (!chosen.length) return { ...rest, steps: change(up) };
  return { ...rest, steps: change(up), fine: { across: SMALL, squares: chosen.map((k, n) => k - (n ? chosen[n - 1] : 0)), steps: packSteps(change(inner, UNIT)), unit: UNIT } };
}

/** Takes away narrow humps at the foot of houses. The scan can't see the ground under a roof or a heap of building soil, and guesses one that would block a door. Slopes, banks and terraces stay, because they go on for more than 12 m or don't stand by a house. `houses` are outlines in meters. */
export function clearDoors(houses, real, side, half, { near = 7, high = 0.3 } = {}) {
  const gap = (2 * half) / (side - 1), R = Math.round(6 / gap), mask = new Uint8Array(side * side), spot = (v) => (v + half) / gap;
  for (const ring of houses) { const [a, b, c, d] = boxOf(ring); for (let r = Math.max(0, Math.floor(spot(b - near))); r <= Math.min(side - 1, Math.ceil(spot(d + near))); r++) for (let q = Math.max(0, Math.floor(spot(a - near))); q <= Math.min(side - 1, Math.ceil(spot(c + near))); q++) mask[r * side + q] = 1; }
  // The lowest spots around, and then the highest of those: what is left is the ground without its humps.
  const pass = (from, step, pick) => { const to = new Float32Array(from.length); for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) { const at = step === 1 ? c : r, k = r * side + c; let v = from[k]; for (let i = -Math.min(R, at); i <= Math.min(R, side - 1 - at); i++) { const h = from[k + i * step]; if (pick(h, v)) v = h; } to[k] = v; } return to; };
  const less = (a, b) => a < b, more = (a, b) => a > b, open = pass(pass(pass(pass(real, 1, less), side, less), 1, more), side, more);
  let cleared = 0;
  for (let k = 0; k < real.length; k++) if (mask[k] && real[k] > open[k] + high) { real[k] = open[k] + 0.05; cleared++; }
  return cleared;
}


/** Lowers the ground below a bridge whose model draws its own roadway, so the banks at both ends don't come through its asphalt. `models` are those of the place. */
export function clearUnder(models, [lat, lon], real, side, half, below = 0.6) {
  const gap = (2 * half) / (side - 1), kx = METERS * Math.cos((lat * Math.PI) / 180); let lowered = 0;
  for (const { road } of models) if (road?.paved) {
    const line = road.along.map(([a, o, up]) => [(o - lon) * kx, (lat - a) * METERS, up]), [a, b, c, d] = boxOf(line), room = road.width / 2 + 1.2, i = (v) => (v + half) / gap;
    for (let r = Math.max(0, Math.floor(i(b - room))); r <= Math.min(side - 1, Math.ceil(i(d + room))); r++) for (let q = Math.max(0, Math.floor(i(a - room))); q <= Math.min(side - 1, Math.ceil(i(c + room))); q++) {
      const x = q * gap - half, z = r * gap - half, k = r * side + q;
      for (let n = 1; n < line.length; n++) { const [p, s] = [line[n - 1], line[n]], dx = s[0] - p[0], dz = s[1] - p[1], t = ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz); if (t < 0 || t > 1 || Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z) > room) continue; const top = p[2] + (s[2] - p[2]) * t - below; if (real[k] > top) { real[k] = top; lowered++; } break; }
    }
  }
  return lowered;
}

const outline = (w) => Array.from({ length: w.length >> 1 }, (_, i) => [w[i * 2] / 2, -w[i * 2 + 1] / 2]);
/** The lines of streams and rivers around a place, from BD TOPO. */
const waterLines = (center, half, maxAge = Infinity) => { const n = half / METERS, e = n / Math.cos((center[0] * Math.PI) / 180); return wfs("BDTOPO_V3:troncon_hydrographique", [center[0] - n, center[1] - e, center[0] + n, center[1] + e], maxAge); };

/** The streams of a place on its measured ground. */
export async function streamsIn(center, hills, real, side, water = [], maxAge = Infinity) {
  // BD TOPO marks a line inside a water area as made up. The part of it on dry ground is where that area was only the plot of a stream.
  const lines = (await waterLines(center, hills.half, maxAge)).map((f) => ({ ...f, properties: { ...f.properties, fictif: false } }));
  return streamsOf(lines, real, side, hills.half, center, water.map(outline));
}

/** The water areas of a scene without the plots of streams, and with the river up to its measured shore. */
export async function waterIn(center, hills, real, side, water = []) {
  const kx = METERS * Math.cos((center[0] * Math.PI) / 180), lines = (await waterLines(center, hills.half)).filter((f) => f.properties.position_par_rapport_au_sol === "0" && f.properties.nature !== "Conduit buse").flatMap(({ geometry: g, properties: p }) => (g.type === "LineString" ? [g.coordinates] : g.coordinates).map((l) => ({ wide: p.classe_de_largeur === "Plus de 50 m", points: l.map(([e, n]) => [(e - center[1]) * kx, (center[0] - n) * METERS]) })));
  const found = waterOf(water.map(outline), lines, real, side, hills.half);
  return { ...found, water: found.water.map((r) => r.flatMap(([x, z]) => [Math.round(x * 2), Math.round(-z * 2)])) };
}

/** Lays all streets and bridges of a place on even lines, and makes bridges of those that are one. Changes the scene and its `road-facts.json`. */
async function streets(folder, place, scene, real, side) {
  const { half, low = 0 } = scene.hills, kx = METERS * Math.cos((place.center[0] * Math.PI) / 180), to = ([lat, lon, up]) => [(lon - place.center[1]) * kx, (place.center[0] - lat) * METERS, up - low], file = join(folder, "road-facts.json"), facts = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  const tunnels = (place.tunnels ?? []).map((t) => ({ ...t, from: to(t.from), to: to(t.to) })), bridges = await bridgesIn(place.center, half, low), up = (x, z) => real[Math.round(((z + half) / (2 * half)) * (side - 1)) * side + Math.round(((x + half) / (2 * half)) * (side - 1))];
  const dips = (i) => { const [, ...l] = scene.roads[i], h = []; if (Math.hypot(l[0] - l.at(-2), l[1] - l.at(-1)) > 400) return 0; for (let k = 2; k + 1 < l.length; k += 2) for (let t = 0; t <= 10; t++) h.push(up((l[k - 2] + ((l[k] - l[k - 2]) * t) / 10) / 2, -(l[k - 1] + ((l[k + 1] - l[k - 1]) * t) / 10) / 2)); return Math.min(h[0], h.at(-1)) - Math.min(...h); };
  const raised = fitBridges(scene, facts, { bridges, tunnels, dips }), spots = scene.decks.map(([, ...d]) => { const out = []; for (let k = 3; k + 2 < d.length; k += 3) { const [a, b, c, e] = [d[k - 3] / 2, -d[k - 2] / 2, d[k] / 2, -d[k + 1] / 2], n = Math.ceil(Math.hypot(c - a, e - b) / 60); for (let t = 0; t <= n; t++) out.push([a + ((c - a) * t) / n, b + ((e - b) * t) / n]); } return out; });
  const inside = new Map(scene.decks.flatMap((d, i) => { const t = tunnels.find((t) => [0, d.length - 4].every((k) => inTunnel([t], d[k + 1] / 2, -d[k + 2] / 2, 5))); return t ? [[i, t]] : []; })), fixed = new Set([...Object.keys(scene.deckPaths ?? {}).map(Number), ...inside.keys()]), top = await surfaceAt(place.center, spots.flatMap((s, i) => (fixed.has(i) ? [] : s)), low);
  // An earth ramp is bare ground. On a bridge the scan sees cars and trees too, so a spot counts only when it is as high as the map of roads says.
  const earth = new Set(scene.banks), above = (x, z, i) => { const v = top(x, z), near = bridges.map(({ points }) => onto(points, x, z)).sort((a, b) => a[0] - b[0])[0]; return near?.[0] < 3 ? (Math.abs(v - near[1]) < 1 ? v : near[1]) : earth.has(i) ? up(x, z) : near?.[0] < 40 && Math.abs(v - near[1]) > 1 ? NaN : v; };
  // A street goes over the rails at a crossing, and not through them.
  const rails = join(folder, "rails.json"), sleepers = new Set(), square = (x, z) => `${Math.round(x / 2)},${Math.round(z / 2)}`;
  for (const t of existsSync(rails) ? JSON.parse(readFileSync(rails, "utf8")).tracks : []) if (t[0] < 2) { const line = lineOf(t, 1); for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); for (let k = 0; k <= n; k++) for (const [u, v] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) sleepers.add(square(a.x + ((b.x - a.x) * k) / n + u, a.z + ((b.z - a.z) * k) / n + v)); } }
  const surface = scene.paving && surfacesOf(scene.paving.tiles ?? scene.paving), walk = surface && ((x, z) => [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, b]) => { const s = surface(x + a, -z - b); return s === "walk" || s === "curb"; }));
  const { changed, paved, decks } = gradeStreets(scene.roads, real, side, half, { decks: scene.decks, above, fixed, tunnels, firm: (x, z) => sleepers.has(square(x, z)), walk });
  const before = scene.decks; scene.decks = before.map((d, i) => (fixed.has(i) ? d : deckOf(d, decks[i])));
  for (const q of scene.posts ?? []) { let best = [1, 0]; before.forEach((d, i) => { const line = decks[i]; for (const p of line) { const away = Math.hypot(p.x - q[0] / 2, p.z + q[1] / 2); if (away < best[0]) best = [away, p.up]; } }); if (best[1]) q[2] = Math.round(best[1] * 20) / 10; }
  // The country beside each street is listed in the same order.
  const land = join(folder, "country.json"); if (raised.size && existsSync(land)) { const c = JSON.parse(readFileSync(land, "utf8")); if (c.verges) { c.verges = c.verges.filter((_, i) => !raised.has(i)); writeFileSync(land, JSON.stringify(c)); } }
  if (facts) { facts.fits = fingerprint(scene); writeFileSync(file, `${JSON.stringify(facts)}\n`); }
  console.log(`${raised.size} streets are bridges or underpasses, out of ${scene.decks.length} raised ones, and ${bridges.length} bridges have a measured height.`);
  return { graded: changed, paved };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const folder = process.argv[2]; if (!folder) throw new Error("Which place? For example: places/fr/marmande");
  const place = JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), file = join(folder, "scene.json"), scene = JSON.parse(readFileSync(file, "utf8")), { hills } = scene, side = (hills.across - 1) * SMALL + 1;
  const real = (await bareGround(place.center, hills.half, side, console.log)).map((v) => v - (hills.low ?? 0));
  if (process.argv[3] === "count") for (const [rough, worst] of [[0.12, 0.45], [0.16, 0.55], [0.2, 0.7], [0.3, 1], [0.35, 9]]) console.log(rough, worst, relief(hills, real, { rough, worst }).fine?.squares.length);
  else {
    const found = await waterIn(place.center, hills, real, side, scene.water); scene.water = found.water;
    console.log(`${found.plots.length} water areas are only the plots of streams, and ${found.shores} got their measured shore.`);
    const models = existsSync(join(folder, "models")) ? readdirSync(join(folder, "models")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(folder, "models", f), "utf8"))) : [], streams = await streamsIn(place.center, hills, real, side, scene.water), cleared = clearDoors([...(scene.buildings ?? []).map((b) => b.slice(2)), ...(scene.parts ?? []).map((p) => p.slice(10))].map((l) => Array.from({ length: l.length >> 1 }, (_, i) => [l[i * 2] / 2, -l[i * 2 + 1] / 2])), real, side, hills.half);
    const { graded, paved } = await streets(folder, place, scene, real, side), under = clearUnder(models, place.center, real, side, hills.half), level = real.slice(), must = digBeds(streams, real, side, hills.half, hills.across - 1), forest = join(folder, "trees.bin");
    if (existsSync(forest)) { const trees = readFileSync(forest), moved = clearBeds(trees, streams); if (moved) writeFileSync(forest, trees); console.log(`${moved} trunks moved out of the water.`); }
    console.log(`${graded} spots graded below streets, ${cleared} humps cleared beside houses, and ${under} spots lowered below a bridge's own road.`);
    // A stream goes below a street in a pipe, so its bed doesn't cut the roadway.
    for (let k = 0; k < real.length; k++) if (paved[k]) real[k] = Math.max(real[k], level[k]);
    scene.hills = relief(hills, real, { must, paved }); writeFileSync(file, JSON.stringify(scene)); console.log(`${scene.hills.fine?.squares.length ?? 0} of ${(hills.across - 1) ** 2} squares have finer ground.`); }
}
