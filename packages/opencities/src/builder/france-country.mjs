// The country around a French town: overhead power lines on their real poles (Enedis and IGN), the crop that farmers declared for each field (RPG), and every hedge, bush and bramble between 0.6 and 3.2 m that IGN's laser scan saw.
// Run it for a place that has its ground: node packages/opencities/src/builder/france-country.mjs places/fr/<place>
// Where a place has a network of streets, run `france-paving.mjs` first, because poles, hedges and fences keep off it.
// It writes `country.json` and the folder `low`, and nothing else about the place changes. No account is needed.
import { layFrance } from "./france-align.mjs";
import { wfs } from "./france-shift.mjs";
import { alignsIn } from "./records.mjs";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { CANOPY, CROPS, FENCES, FLOORS, KINDS, LAWN, packLow, SECTOR, TALLEST } from "../engine/country-format.mjs";
import { openTile, surfacesOf } from "../engine/paving-format.mjs";
import { fencesOf, PLOTS } from "./france-fences.mjs";
import { lambert93 } from "./france.mjs";
import { COVER, coverOf } from "./france-cover.mjs";
import { bareGround, SMALL, streamsIn } from "./france-relief.mjs";
import { mouthsOf, openWater, WATERS } from "./france-streams.mjs";
import { boxOf, inside, METERS } from "./geo.mjs";
import { getBytes, getJson } from "./net.mjs";

export const FIELDS = { name: "ASP and IGN, RPG", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/rpg", used: "Fields and the crops that farmers declared" };
export const POLES = { name: "Enedis", license: "ODbL 1.0", url: "https://opendata.enedis.fr/datasets/position-geographique-des-poteaux-hta-et-bt", used: "Positions of electric poles" };
export const LINES = { name: "Enedis", license: "Licence Ouverte 2.0", url: "https://opendata.enedis.fr/datasets/reseau-bt", used: "Overhead power lines and transformers" };

/** Which crop each code of the farm register is drawn as. A code that isn't here keeps the photo of its field. */
const CROP = {
  wheat: ["BTH", "BTP", "BDH", "BDP", "EPE", "TTH", "SGH", "AVH", "AVP"], barley: ["ORH", "ORP"], maize: ["MIS", "MID", "MIE"], sunflower: ["TRN"], rape: ["CZH", "CZP"], soy: ["SOJ", "FVL", "FVP", "PHF", "PPO", "LUZ", "MLF", "TRE"], sorghum: ["SOG"],
  meadow: ["PPH", "PTR", "SPH", "SPL", "BTA", "BOR"], fallow: ["JAC", "J5M", "J6S", "J6P", "SNE"], vine: ["VRC", "VRG_VINE", "VRT"], rows: ["TOM", "PTC", "LBF", "CHU", "MDI", "FRA", "BTN", "FLA", "ART", "ARP"],
};
const cropOf = new Map(Object.entries(CROP).flatMap(([crop, codes]) => codes.map((c) => [c, crop])));

const enedis = async (name, [s, w, n, e], maxAge) => {
  const out = [];
  for (let next = `https://opendata.enedis.fr/data-fair/api/v1/datasets/${name}/lines?${new URLSearchParams({ bbox: [w, s, e, n].join(","), size: 2000, select: "geometry" })}`; next; ) {
    const page = await getJson(next, { maxAge });
    out.push(...page.results.map((r) => JSON.parse(r.geometry)));
    next = page.results.length === 2000 ? page.next : null;
  }
  return out;
};

/** Heights of low plants in tenths of a meter, on a grid of 1 m in the map's own frame, row by row from the north. Taller plants are 255. `leaf` says how much more infrared than red each spot sends back, from -100 to 100: grass is far above asphalt. `solid` has what stands up to 2.6 m high and isn't a plant, such as a wall or a car. */
export async function lowPlants(center, half, say) {
  const n = half * 2, kx = METERS * Math.cos((center[0] * Math.PI) / 180), at = (x, z) => lambert93(center[0] - z / METERS, center[1] + x / kx), SIZE = 2000, GRID = "ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93";
  const [x0, y0, x1, y1] = boxOf([[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => at(a * half, b * half))).map(Math.floor);
  const across = Math.ceil((x1 - x0 + 1) / SIZE), down = Math.ceil((y1 - y0 + 1) / SIZE), wide = across * SIZE, tall = down * SIZE, all = new Uint8Array(wide * tall), sky = new Int8Array(wide * tall), firm = new Uint8Array(wide * tall), crown = new Uint8Array(wide * tall), jobs = [];
  for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) jobs.push([i, j]);
  say(`Reading ${jobs.length} squares of low plants from France's laser scan...`);
  const layer = (name, format, x, y) => getBytes(`https://data.geopf.fr/wms-r?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: name, STYLES: "", CRS: "EPSG:2154", BBOX: [x, y, x + SIZE, y + SIZE].join(","), WIDTH: SIZE, HEIGHT: SIZE, FORMAT: format })}`);
  const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let t; (t = jobs.pop()); ) {
      const pixels = (b) => sharp(b).removeAlpha().raw().toBuffer(), [x, y] = [x0 + t[0] * SIZE, y0 + t[1] * SIZE], [top, ground, kinds, red] = await Promise.all([layer(`IGNF_LIDAR-HD_MNS_${GRID}`, "image/x-bil;bits=32", x, y).then(floats), layer(`IGNF_LIDAR-HD_MNT_${GRID}`, "image/x-bil;bits=32", x, y).then(floats), layer("IGNF_LIDAR-HD_CLASS", "image/png", x, y).then(pixels), layer("ORTHOIMAGERY.ORTHOPHOTOS.IRC", "image/jpeg", x, y).then(pixels)]);
      if (top.length !== SIZE * SIZE || ground.length !== top.length || kinds.length !== top.length * 3) throw new Error("France's heights came back in another form.");
      const row0 = (down - 1 - t[1]) * SIZE;
      for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
        const k = r * SIZE + c, h = top[k] - ground[k];
        // The infrared photo shows infrared as red, and red as green.
        sky[(row0 + r) * wide + t[0] * SIZE + c] = Math.round(((red[k * 3] - red[k * 3 + 1]) / (red[k * 3] + red[k * 3 + 1] + 1)) * 100);
        // The class map draws plants over 50 cm in one bright green.
        const plant = kinds[k * 3 + 1] > kinds[k * 3] + 50 && kinds[k * 3 + 1] > kinds[k * 3 + 2] + 50;
        if (!plant && h > 0.4 && h < 2.6) firm[(row0 + r) * wide + t[0] * SIZE + c] = Math.round(h * 10);
        if (h > 0.6 && h < 45 && plant) all[(row0 + r) * wide + t[0] * SIZE + c] = h > TALLEST ? 255 : Math.round(h * 10);
        if (h > TALLEST && h < 45 && plant) crown[(row0 + r) * wide + t[0] * SIZE + c] = Math.min(250, Math.round(h * 10));
      }
    }
  }));
  // France's grid turns against the map's by up to 3 m in a corner, so its spots are worked out every 64 m and lie on straight lines between those.
  const STEP = 64, side = Math.ceil(n / STEP) + 1, spots = new Float64Array(side * side * 2), up = new Uint8Array(n * n), leaf = new Int8Array(n * n), solid = new Uint8Array(n * n), high = new Uint8Array(n * n);
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) spots.set(at(c * STEP - half, r * STEP - half), (r * side + c) * 2);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const u = (c + 0.5) / STEP, v = (r + 0.5) / STEP, i = u | 0, j = v | 0, a = u - i, b = v - j, o = (j * side + i) * 2, p = o + side * 2;
    const x = Math.floor((spots[o] * (1 - a) + spots[o + 2] * a) * (1 - b) + (spots[p] * (1 - a) + spots[p + 2] * a) * b - x0), y = Math.floor(y0 + tall - ((spots[o + 1] * (1 - a) + spots[o + 3] * a) * (1 - b) + (spots[p + 1] * (1 - a) + spots[p + 3] * a) * b));
    if (x >= 0 && y >= 0 && x < wide && y < tall) { up[r * n + c] = all[y * wide + x]; leaf[r * n + c] = sky[y * wide + x]; solid[r * n + c] = firm[y * wide + x]; high[r * n + c] = crown[y * wide + x]; }
  }
  return { up, leaf, solid, high };
}

/** Runs `each(column, row)` for every cell whose middle lies in an outline with holes. */
function fill(rings, half, each) {
  const n = half * 2, ys = rings[0].map((q) => q[1]);
  for (let r = Math.max(0, Math.floor(Math.min(...ys) + half)); r < Math.min(n, Math.max(...ys) + half); r++) {
    const z = r + 0.5 - half, cuts = [];
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = [ring[j], ring[i]]; if (a[1] > z !== b[1] > z) cuts.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) for (let c = Math.max(0, Math.ceil(cuts[i] + half - 0.5)); c < Math.min(n, cuts[i + 1] + half - 0.5); c++) each(c, r);
  }
}

/** Which way the rows of a vineyard run and how far apart they are, from the plants the laser saw: the direction whose sums across it rise and fall the most. Null where it saw too few. */
export function rowsOf(spots) {
  if (spots.length < 150) return null;
  const most = 6000, use = spots.length > most ? spots.filter((_, i) => i % Math.ceil(spots.length / most) === 0) : spots, [mx, mz] = [0, 1].map((k) => use.reduce((s, q) => s + q[k], 0) / use.length);
  let best = null, sum = 0, count = 0;
  for (let turn = 0; turn < 180; turn += 1) {
    const a = (turn * Math.PI) / 180, nx = -Math.sin(a), nz = Math.cos(a);
    for (let gap = 1.6; gap <= 4; gap += 0.05) {
      let c = 0, s = 0;
      for (const [x, z] of use) { const p = (((x - mx) * nx + (z - mz) * nz) / gap) * 2 * Math.PI; c += Math.cos(p); s += Math.sin(p); }
      const much = Math.hypot(c, s) / use.length;
      sum += much; count++;
      if (much > (best?.much ?? 0)) best = { much, turn, gap: Math.round(gap * 100) / 100, shift: Math.atan2(s, c) / (2 * Math.PI) };
    }
  }
  // Without rows every direction is about the same.
  if (best.much < 0.12 || best.much < (sum / count) * 5) return null;
  const a = (best.turn * Math.PI) / 180;
  return { turn: best.turn, gap: best.gap, from: best.shift * best.gap + mx * -Math.sin(a) + mz * Math.cos(a) };
}
const longest = (ring) => { let long = 0, turn = 0; ring.forEach((b, i) => { const a = ring.at(i - 1), d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > long) [long, turn] = [d, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI]; }); return Math.round((turn + 360) % 180); };

/** How much of each side of a street is grass, from 0 to 1, or -1 where too little of it can be seen: [left, right] of the way its line runs. Trees and hedges hide what is under them, so those spots don't count. */
export function vergesOf([wide, ...line], leaf, up, half) {
  const n = half * 2, seen = [0, 0], green = [0, 0];
  for (let i = 2; i + 1 < line.length; i += 2) {
    const [ax, az, bx, bz] = [line[i - 2] / 2, -line[i - 1] / 2, line[i] / 2, -line[i + 1] / 2], long = Math.hypot(bx - ax, bz - az);
    if (long < 6) continue;
    const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
    // Left is north of a line that runs east.
    for (let t = 3; t < long - 3; t += 3) for (const [k, sign] of [[0, 1], [1, -1]]) for (const off of [1.2, 2.2]) {
      const d = (wide / 2 + off) * sign, c = Math.floor(ax + dx * t + dz * d + half), r = Math.floor(az + dz * t - dx * d + half);
      if (c < 0 || r < 0 || c >= n || r >= n || up[r * n + c] > 15) continue;
      seen[k]++; if (leaf[r * n + c] > GRASS) green[k]++;
    }
  }
  return seen.map((s, k) => (s < 6 ? -1 : green[k] / s));
}
export const GRASS = 8;
/** Where each tree of a `trees.bin` stands, in meters east and south. */
const treesIn = (file) => { if (!existsSync(file)) return []; const b = readFileSync(file), out = []; for (let i = 0; i + 5 < b.length; i += 6) out.push([b.readInt16LE(i) / 2, -b.readInt16LE(i + 2) / 2]); return out; };
/** The canopy of woods in tenths of a meter, and 0 elsewhere. A wood is a spot where most of the ground within 12 m is under crowns, and enough of those have no drawn tree within 7 m. Heights are the middle of each spot's own and its neighbors', to one meter, so single twigs don't stick out. */
export function canopyOf(crowns, trees, half) {
  const n = half * 2, REACH = 12, near = new Uint8Array(n * n), sum = (test) => { const s = new Uint32Array((n + 1) * (n + 1)); for (let r = 0; r < n; r++) { let row = 0; for (let c = 0; c < n; c++) { row += test(r * n + c); s[(r + 1) * (n + 1) + c + 1] = s[r * (n + 1) + c + 1] + row; } } return s; };
  for (const [x, z] of trees) for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) if (i * i + j * j < 50) { const c = Math.floor(x + half) + i, r = Math.floor(z + half) + j; if (c >= 0 && r >= 0 && c < n && r < n) near[r * n + c] = 1; }
  const all = sum((k) => (crowns[k] ? 1 : 0)), bare = sum((k) => (crowns[k] && !near[k] ? 1 : 0)), out = new Uint8Array(n * n);
  for (let r = 1; r < n - 1; r++) for (let c = 1; c < n - 1; c++) {
    const k = r * n + c; if (!crowns[k]) continue;
    const [a, b, d, e] = [Math.max(0, c - REACH), Math.max(0, r - REACH), Math.min(n, c + REACH + 1), Math.min(n, r + REACH + 1)], area = (d - a) * (e - b), count = (s) => s[e * (n + 1) + d] - s[b * (n + 1) + d] - s[e * (n + 1) + a] + s[b * (n + 1) + a];
    if (count(all) < area * 0.55 || count(bare) < area * 0.12) continue;
    const five = [crowns[k], crowns[k - 1], crowns[k + 1], crowns[k - n], crowns[k + n]].filter(Boolean).sort((p, q) => p - q), high = five[five.length >> 1] * 0.88;
    out[k] = Math.max(CANOPY + 2, Math.min(250, Math.round(high / 10) * 10));
  }
  return out;
}
/** How far a pole may be moved, in meters. The register is about that exact, and a pole that stands deeper in a street is on an island, or its spot is wrong. */
const NUDGE = 2, FARTHEST = 6;
/**
 * Moves each pole that stands on a roadway or in a building to the closest free spot, in place. `roads` are as in a scene, and `built` says whether a spot is in a building.
 * `on` says whether a spot is on the roadway or its curb, where a place has a network of streets. Its crossings are wider than its lines.
 * Returns how many moved, and how many have no free spot close by. Those stand as close to the street's edge as they can.
 */
export function clearPoles(poles, roads, built = () => false, on = null) {
  const pieces = new Map(), SIDE = 40, OFF = 0.3;
  for (const [wide, ...l] of roads) for (let i = 2; i + 1 < l.length; i += 2) {
    const [ax, az, bx, bz] = [l[i - 2] / 2, -l[i - 1] / 2, l[i] / 2, -l[i + 1] / 2], far = wide / 2 + 1, piece = [ax, az, bx - ax, bz - az, wide / 2];
    for (let x = Math.floor((Math.min(ax, bx) - far) / SIDE); x <= Math.floor((Math.max(ax, bx) + far) / SIDE); x++) for (let z = Math.floor((Math.min(az, bz) - far) / SIDE); z <= Math.floor((Math.max(az, bz) + far) / SIDE); z++) { const k = `${x},${z}`; if (!pieces.has(k)) pieces.set(k, []); pieces.get(k).push(piece); }
  }
  /** How far a spot lies inside the closest roadway, in meters, and less than nothing outside. */
  const deep = (x, z) => (pieces.get(`${Math.floor(x / SIDE)},${Math.floor(z / SIDE)}`) ?? []).reduce((most, [ax, az, dx, dz, half]) => { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.max(most, half - Math.hypot(ax + dx * t - x, az + dz * t - z)); }, -9);
  const paved = on ? (x, z, spare) => on(x, z) || (spare > 0 && [[spare, 0], [-spare, 0], [0, spare], [0, -spare]].some(([a, b]) => on(x + a, z + b))) : (x, z, spare) => deep(x, z) > -spare;
  // A pole is as thick as an arm is long, so it doesn't stand in the wall either.
  const walled = ([x, z]) => [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].some(([a, b]) => built([x + a, z + b]));
  // On a network of streets no pole stays on the roadway, even where the nearest wall leaves no room beside it.
  // The file keeps tenths of a meter, so spots are tried as they will be written. First clear of walls too, then at least outside houses.
  const tenth = (v) => Math.round(v * 10) / 10;
  const beside = ([x, z]) => {
    for (const no of [walled, built, () => false]) for (let r = 0.1; r <= FARTHEST; r += 0.1) for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * Math.PI, q = [tenth(x + Math.cos(a) * r), tenth(z + Math.sin(a) * r)]; if (!on(...q) && !no(q)) return q; }
    return null;
  };
  let moved = 0, stuck = 0;
  for (const p of poles) {
    if (on) [p[0], p[1]] = [tenth(p[0]), tenth(p[1])];
    if (!paved(p[0], p[1], 0) && !built([p[0], p[1]])) continue;
    let spot = null, edge = null, least = deep(p[0], p[1]) - 0.2;
    if (built([p[0], p[1]])) least = 9;
    for (let r = 0.1; r <= NUDGE && !spot; r += 0.1) for (let k = 0; k < 24 && !spot; k++) {
      const a = (k / 24) * 2 * Math.PI, at = [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r], q = on ? at.map(tenth) : at;
      if (walled(q)) continue;
      if (!paved(...q, r < NUDGE - 0.4 ? OFF : 0)) spot = q; else if (deep(...q) < least) { edge = q; least = deep(...q); }
    }
    // Where houses stand right at the roadway, no spot is free, and a pole stands against the wall.
    if (!spot && on) edge = beside(p) ?? edge;
    if (spot ?? edge) { [p[0], p[1]] = spot ?? edge; moved++; }
    if (!spot) stuck++;
  }
  return { moved, stuck };
}

/** Ways of BD TOPO that aren't paved: 1 stone, 2 earth, 3 a footpath. */
const TRACKS = { "Route empierrée": 1, Chemin: 2, Sentier: 3 };

/**
 * Joins poles and lines. A wire goes from one support to the next: a pole within 3 m of the line's bend, or a wall within 1.5 m of it.
 * Any other bend only keeps two lines apart on the paper map, so it is left out. Where a line ends in the open, or a middle voltage line turns there, a pole must stand that the register doesn't list, and it is marked as a guess.
 */
export function networkOf({ poles, middle, low, stations }, { built, wall }) {
  const spots = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`, out = { poles: [], spans: [], boxes: [] };
  const find = ([x, z], far = 3) => { let best = -1, close = far; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of spots.get(key(x + i * 4, z + j * 4)) ?? []) { const d = Math.hypot(out.poles[k][0] - x, out.poles[k][1] - z); if (d < close) [best, close] = [k, d]; } return best; };
  const stand = ([x, z], kind) => { const k = key(x, z); if (!spots.has(k)) spots.set(k, []); spots.get(k).push(out.poles.length); out.poles.push([x, z, kind]); return out.poles.length - 1; };
  for (const q of poles) if (find(q, 0.6) < 0) stand(q, KINDS.low);
  const seen = new Set();
  for (const [lines, kind] of [[middle, KINDS.middle], [low, KINDS.low]]) for (const line of lines) {
    const held = [];
    line.forEach((q, i) => {
      const end = i === 0 || i === line.length - 1, k = find(q);
      if (k >= 0) { if (held.at(-1) !== k) held.push(k); } else if (kind === KINDS.low && wall(q) < 1.5) held.push(q); else if (end || kind === KINDS.middle) held.push(stand(q, KINDS.guess));
    });
    if (kind === KINDS.middle) for (const k of held) if (typeof k === "number") out.poles[k][2] |= KINDS.middle;
    for (let i = 1; i < held.length; i++) {
      const [a, b] = [held[i - 1], held[i]], at = (h) => (typeof h === "number" ? out.poles[h] : h), long = Math.hypot(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1]);
      if (long < 1.5) continue;
      // Two circuits that share their poles are in the register twice.
      const id = [a, b].map((h) => (typeof h === "number" ? h : h.map(Math.round).join())).sort().join("|") + kind;
      if (!seen.has(id)) { seen.add(id); out.spans.push([kind, a, b]); }
    }
  }
  // A transformer beside a pole hangs on it. One in a building is inside, and any other stands in a cabin of its own.
  for (const q of stations) { const k = find(q, 3.5); if (k >= 0) out.poles[k][2] |= KINDS.transformer; else if (!built(q)) out.boxes.push(q); }
  return out;
}

/** Keeps the stretches of a line that lie inside the map. */
function clip(line, half) {
  const out = [], inside2 = ([x, z]) => Math.max(Math.abs(x), Math.abs(z)) <= half;
  let now = null;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    let [t0, t1] = [0, 1];
    for (const k of [0, 1]) { const d = b[k] - a[k]; if (!d) { if (Math.abs(a[k]) > half) t1 = -1; continue; } const [p, q] = [(-half - a[k]) / d, (half - a[k]) / d].sort((x, y) => x - y); t0 = Math.max(t0, p); t1 = Math.min(t1, q); }
    if (t0 >= t1) { now = null; continue; }
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (!now) out.push((now = [at(t0)]));
    now.push(at(t1));
    if (!inside2(b)) now = null;
  }
  return out;
}

/** Reads the country around a place and writes its files. */
export async function country(folder, { say = console.log, maxAge = Infinity } = {}) {
  const place = JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), scene = JSON.parse(readFileSync(join(folder, "scene.json"), "utf8")), { center } = place, half = scene.hills?.half ?? Math.ceil(scene.reach * 1.05), kx = METERS * Math.cos((center[0] * Math.PI) / 180), n = half * 2;
  const to = ([lon, lat]) => [(lon - center[1]) * kx, (center[0] - lat) * METERS], box = [center[0] - half / METERS, center[1] - half / kx, center[0] + half / METERS, center[1] + half / kx], within = ([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < half - 5;
  if (alignsIn(center)) await layFrance(center, place.reach, say);
  const [parcels, pylons, high, ways, bare, poles, middle, low, stations, parcelsOfLand, { up, leaf, solid, high: crowns }] = await Promise.all([wfs("RPG.LATEST:parcelles_graphiques", box, maxAge), wfs("BDTOPO_V3:pylone", box, maxAge), wfs("BDTOPO_V3:ligne_electrique", box, maxAge), wfs("BDTOPO_V3:troncon_de_route", box, maxAge), wfs("IGNF_RPG_SURFACES-NON-AGRICOLES_2025:surfaces_non_agricoles_autres_elements", box, maxAge), enedis("position-geographique-des-poteaux-hta-et-bt", box, maxAge), enedis("reseau-hta", box, maxAge), enedis("reseau-bt", box, maxAge), enedis("poste-electrique", box, maxAge), wfs("CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle", box, maxAge), lowPlants(center, half, say)]);
  // What stands in a field in summer isn't a hedge. A strip of 2 m along the edge stays, because hedges stand there.
  const fields = [], sown = new Uint8Array(n * n), counts = {};
  for (const { geometry, properties: p } of parcels) for (const poly of geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates) {
    const rings = poly.map((r) => r.slice(0, -1).map(to)), crop = cropOf.get(p.code_cultu);
    if (!crop || rings[0].length < 3) continue;
    counts[crop] = (counts[crop] ?? 0) + 1;
    const spots = [];
    if (crop === "vine") fill(rings, half, (c, r) => { const v = up[r * n + c]; if (v && v < 255) spots.push([c + 0.5 - half, r + 0.5 - half]); });
    const rows = crop === "vine" ? rowsOf(spots) : null, turn = rows?.turn ?? longest(rings[0]);
    if (crop !== "meadow" && crop !== "fallow") fill(rings, half, (c, r) => { sown[r * n + c] = 1; });
    fields.push([CROPS.indexOf(crop), turn, rows ? Math.round(rows.gap * 100) : 0, rows ? Math.round((((rows.from % rows.gap) + rows.gap) % rows.gap) * 100) : 0, ...rings.map((ring) => { let [a, b] = [0, 0]; return ring.flatMap(([x, z]) => { const [u, v] = [Math.round(x * 10), Math.round(z * 10)], step = [u - a, v - b]; [a, b] = [u, v]; return step; }); })]);
  }
  const deep = (k) => sown[k] && sown[k - 2] && sown[k + 2] && sown[k - 2 * n] && sown[k + 2 * n], sow = new Uint8Array(n * n);
  for (let k = 2 * n; k < n * n - 2 * n; k++) sow[k] = deep(k) ? 1 : 0;
  for (let k = 0; k < n * n; k++) if (sow[k]) up[k] = 0;
  // The lowest leaves around a crown belong to its tree, and one or two cells alone are a car, a post or a single stalk.
  const plants = new Uint8Array(n * n), seen = new Uint8Array(n * n), around = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1];
  for (let k = n + 1; k < n * n - n - 1; k++) if (up[k] && up[k] < 255 && !around.some((d) => up[k + d] === 255)) plants[k] = up[k];
  for (let k = n + 1; k < n * n - n - 1; k++) if (plants[k] && !seen[k]) { const group = [k]; seen[k] = 1; for (let i = 0; i < group.length; i++) for (const d of around) { const o = group[i] + d; if (plants[o] && !seen[o]) { seen[o] = 1; group.push(o); } } if (group.length < 3) for (const o of group) plants[o] = 0; }
  // Nothing grows on a street or in a house.
  const roads = scene.roads ?? [];
  for (const [wide, ...line] of roads) for (let i = 2; i + 1 < line.length; i += 2) { const a = [line[i - 2] / 2, -line[i - 1] / 2], b = [line[i] / 2, -line[i + 1] / 2], long = Math.hypot(b[0] - a[0], b[1] - a[1]), r = wide / 2 + 0.2; for (let t = 0; t <= long; t += 0.7) { const [x, z] = [a[0] + ((b[0] - a[0]) * t) / long, a[1] + ((b[1] - a[1]) * t) / long]; for (let u = -r; u <= r; u += 0.8) for (let v = -r; v <= r; v += 0.8) if (u * u + v * v <= r * r) { const c = Math.floor(x + u + half), q = Math.floor(z + v + half); if (c >= 0 && q >= 0 && c < n && q < n) plants[q * n + c] = 0; } } }
  // The network of streets says exactly what is roadway and what is sidewalk. A plant fills its square, so none stands where a corner of one would hang over the curb.
  const surface = scene.paving && surfacesOf(scene.paving), kindAt = (x, z) => surface?.(x, -z) ?? null, laid = new Uint8Array(scene.paving ? n * n : 0);
  for (const tile of scene.paving ?? []) for (const [kind, shapes] of Object.entries(openTile(tile).shapes)) if (kind !== "verge") for (const rings of shapes) {
    for (const [a, b] of kind === "road" || kind === "curb" ? [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]] : [[0, 0]]) fill(rings.map((r) => Array.from({ length: r.length >> 1 }, (_, i) => [r[i * 2] + a, b - r[i * 2 + 1]])), half, (c, r) => { laid[r * n + c] = 1; });
  }
  for (let k = 0; k < laid.length; k++) if (laid[k]) plants[k] = 0;
  const houses = [...(scene.buildings ?? []).map((b) => b.slice(2)), ...(scene.parts ?? []).map((p) => p.slice(10))].map((l) => Array.from({ length: l.length >> 1 }, (_, i) => [l[i * 2] / 2, -l[i * 2 + 1] / 2])), CELL = 40, walls = new Map();
  for (const ring of houses) { fill([ring], half, (c, r) => { plants[r * n + c] = 0; }); const [a, b, c, d] = boxOf(ring); for (let i = Math.floor(a / CELL); i <= Math.floor(c / CELL); i++) for (let j = Math.floor(b / CELL); j <= Math.floor(d / CELL); j++) { const k = `${i},${j}`; if (!walls.has(k)) walls.set(k, []); walls.get(k).push(ring); } }
  const wall = ([x, z]) => { let close = 99; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const ring of walls.get(`${Math.floor(x / CELL) + i},${Math.floor(z / CELL) + j}`) ?? []) ring.forEach((b, k) => { const a = ring.at(k - 1), dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); close = Math.min(close, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)); }); return close; };
  const built = (q) => (walls.get(`${Math.floor(q[0] / CELL)},${Math.floor(q[1] / CELL)}`) ?? []).some((ring) => inside(q, ring)), points = (list) => list.map((g) => to(g.coordinates)).filter(within), lines = (list) => list.flatMap((g) => (g.type === "LineString" ? [g.coordinates] : g.coordinates)).map((l) => l.map(to)).filter((l) => l.every(within));
  const net = networkOf({ poles: points(poles), middle: lines(middle), low: lines(low), stations: points(stations) }, { built, wall });
  const cleared = clearPoles(net.poles, roads, built, surface && ((x, z) => /^(road|curb)$/.test(kindAt(x, z) ?? ""))), dm = (v) => Math.round(v * 10);
  // Grass comes up to a country road, and towns have a sidewalk. The infrared photo tells them apart, and where no house stands along a side, nobody built a sidewalk either.
  const verges = roads.map((road) => {
    if (surface) {
      // The network has looked already, and what is drawn must agree with it.
      const open = [0, 0], line = road.slice(1);
      let all = 0;
      for (let i = 2; i + 1 < line.length; i += 2) { const [ax, az, bx, bz] = [line[i - 2] / 2, -line[i - 1] / 2, line[i] / 2, -line[i + 1] / 2], long = Math.hypot(bx - ax, bz - az) || 1; for (let t = 1; t < long; t += 5) { all++; for (const [k, sign] of [[0, 1], [1, -1]]) { const d = (road[0] / 2 + 0.6) * sign; if ([null, "verge"].includes(kindAt(ax + ((bx - ax) * t + (bz - az) * d) / long, az + ((bz - az) * t - (bx - ax) * d) / long))) open[k]++; } } }
      return open.reduce((bits, v, k) => bits | (v > all / 2 ? 1 << k : 0), 0);
    }
    const seen = vergesOf(road, leaf, up, half), near = [0, 0], line = road.slice(1);
    let all = 0;
    for (let i = 2; i + 1 < line.length; i += 2) { const [ax, az, bx, bz] = [line[i - 2] / 2, -line[i - 1] / 2, line[i] / 2, -line[i + 1] / 2], long = Math.hypot(bx - ax, bz - az) || 1; for (let t = 0; t < long; t += 10) { all++; for (const [k, sign] of [[0, 1], [1, -1]]) { const d = (road[0] / 2 + 14) * sign; if (wall([ax + ((bx - ax) * t + (bz - az) * d) / long, az + ((bz - az) * t - (bx - ax) * d) / long]) < 16) near[k]++; } } }
    return [0, 1].reduce((bits, k) => bits | ((seen[k] >= 0 ? seen[k] > 0.4 || (seen[k] > 0.15 && near[k] < all * 0.2) || !near[k] : near[k] < all * 0.2) ? 1 << k : 0), 0);
  });
  // Where there is a sidewalk, no hedge stands on it.
  if (!surface) roads.forEach(([w, ...line], k) => { for (let i = 2; i + 1 < line.length; i += 2) { const [ax, az, bx, bz] = [line[i - 2] / 2, -line[i - 1] / 2, line[i] / 2, -line[i + 1] / 2], long = Math.hypot(bx - ax, bz - az) || 1; for (const [bit, sign] of [[1, 1], [2, -1]]) if (!(verges[k] & bit)) for (let t = 0; t <= long; t += 0.6) for (let d = 0; d <= w / 2 + 1.2; d += 0.6) { const c = Math.floor(ax + ((bx - ax) * t + (bz - az) * d * sign) / long + half), r = Math.floor(az + ((bz - az) * t - (bx - ax) * d * sign) / long + half); if (c >= 0 && r >= 0 && c < n && r < n) plants[r * n + c] = 0; } } });
  // Tracks of stone and earth that the map doesn't have. A piece that runs along one of its streets or paths is left out.
  const known = new Uint8Array(n * n), street = existsSync(join(folder, "street.json")) ? JSON.parse(readFileSync(join(folder, "street.json"), "utf8")) : {}, walks = (street.paths?.walk ?? []).map((r) => r.slice(1));
  for (const line of [...roads.map((r) => r.slice(1)), ...walks]) for (let i = 2; i + 1 < line.length; i += 2) { const a = [line[i - 2] / 2, -line[i - 1] / 2], b = [line[i] / 2, -line[i + 1] / 2], long = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0; t <= long; t++) for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) { const c = Math.floor(a[0] + ((b[0] - a[0]) * t) / (long || 1) + half) + u, r = Math.floor(a[1] + ((b[1] - a[1]) * t) / (long || 1) + half) + v; if (c >= 0 && r >= 0 && c < n && r < n) known[r * n + c] = 1; } }
  const tracks = ways.filter((f) => TRACKS[f.properties.nature]).flatMap((f) => clip(f.geometry.coordinates.map(to), half - 5).flatMap((l) => {
    const runs = [], fine = l.flatMap((q, i) => { if (!i) return [q]; const p = l[i - 1], m = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6)); return Array.from({ length: m }, (_, k) => [p[0] + ((q[0] - p[0]) * (k + 1)) / m, p[1] + ((q[1] - p[1]) * (k + 1)) / m]); });
    let run = [];
    for (const q of fine) { if (known[Math.floor(q[1] + half) * n + Math.floor(q[0] + half)]) { if (run.length > 1) runs.push(run); run = []; } else run.push(q); }
    if (run.length > 1) runs.push(run);
    return runs.map((r) => [TRACKS[f.properties.nature], Math.round((+f.properties.largeur_de_chaussee || (f.properties.nature === "Sentier" ? 1 : 2.8)) * 10), ...r.flatMap((q) => q.map(dm))]);
  }));
  const ditches = bare.filter((f) => /^Fossé/.test(f.properties.type)).flatMap((f) => (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : f.geometry.type === "Polygon" ? [f.geometry.coordinates] : []).map((p) => p[0].slice(0, -1).map(to)).filter((r) => r.length > 2 && r.every(within)).map((r) => r.flatMap((q) => q.map(dm))));
  // What the photos see as grass, wherever nothing stands on it.
  const house1 = new Uint8Array(n * n), street1 = new Uint8Array(n * n);
  for (const ring of houses) fill([ring], half, (c, r) => { house1[r * n + c] = 1; });
  for (const [w, ...line] of [...roads, ...(street.paths?.walk ?? []), ...tracks.map(([, w, ...l]) => [w / 10 - 0.6, ...l.map((v, i) => (i % 2 ? -v : v) / 5)])]) for (let i = 2; i + 1 < line.length; i += 2) { const a = [line[i - 2] / 2, -line[i - 1] / 2], b = [line[i] / 2, -line[i + 1] / 2], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let t = 0; t <= long; t += 0.7) for (let u = -w / 2; u <= w / 2; u += 0.7) { const c = Math.floor(a[0] + ((b[0] - a[0]) * t - (b[1] - a[1]) * u) / long + half), r = Math.floor(a[1] + ((b[1] - a[1]) * t + (b[0] - a[0]) * u) / long + half); if (c >= 0 && r >= 0 && c < n && r < n) street1[r * n + c] = 1; } }
  // Fences stand on the limits of plots, where a sidewalk ends, so they ask the network itself.
  const lanes = laid.length ? street1.slice() : street1;
  for (let k = 0; k < laid.length; k++) if (laid[k]) street1[k] = 1;
  const wet = new Uint8Array(n * n);
  for (const w of scene.water ?? []) fill([Array.from({ length: w.length >> 1 }, (_, i) => [w[i * 2] / 2, -w[i * 2 + 1] / 2])], half, (c, r) => { wet[r * n + c] = 1; });
  // Streams lie on the measured ground, where france-relief.mjs dug their beds.
  const side = (scene.hills.across - 1) * SMALL + 1, real = (await bareGround(center, half, side, say)).map((v) => v - (scene.hills.low ?? 0)), water = await streamsIn(center, scene.hills, real, side, scene.water, maxAge);
  // Nothing grows in the open bed of a stream, except the crowns above it.
  for (const stream of water) for (const s of openWater(stream)) { const r = Math.max(0.7, s.wide / 2); for (let a = Math.floor(s.x - r + half); a <= s.x + r + half; a++) for (let b = Math.floor(s.z - r + half); b <= s.z + r + half; b++) if (a >= 0 && b >= 0 && a < n && b < n && Math.hypot(a + 0.5 - half - s.x, b + 0.5 - half - s.z) <= r) { wet[b * n + a] = 1; plants[b * n + a] = 0; } }
  // A single green spot is noise, and so is a single bare one.
  const green = (k) => (leaf[k] > GRASS ? 1 : 0);
  let lawn = 0;
  for (let k = n + 1; k < n * n - n - 1; k++) if (!plants[k] && up[k] !== 255 && !house1[k] && !street1[k] && !sow[k] && !wet[k] && green(k) + green(k - 1) + green(k + 1) + green(k - n) + green(k + n) >= 3) { plants[k] = LAWN; lawn++; }
  // In a wood the map draws only its tallest trees. Where many crowns have none, the canopy is drawn as one surface at the heights the laser saw.
  const wood = canopyOf(crowns, treesIn(join(folder, "trees.bin")), half);
  let woods = 0;
  for (let k = 0; k < n * n; k++) if (wood[k] && !house1[k] && !street1[k]) { plants[k] = Math.min(wood[k], FLOORS.wild - 2); woods++; }
  // Nobody mows a bank down to the water. That it is overgrown is usual, and not something the photo shows.
  for (const stream of water) for (const s of openWater(stream)) { const r = s.wide / 2 + 2.6; for (let a = Math.floor(s.x - r + half); a <= s.x + r + half; a++) for (let b = Math.floor(s.z - r + half); b <= s.z + r + half; b++) { const k = b * n + a; if (a >= 0 && b >= 0 && a < n && b < n && !house1[k] && !street1[k] && !wet[k] && !sow[k] && (!plants[k] || plants[k] === LAWN) && Math.hypot(a + 0.5 - half - s.x, b + 0.5 - half - s.z) <= r) plants[k] = FLOORS.wild; } }
  // Yards keep the floor that the land cover names wherever the photo saw no plant, and land without a use keeps its long grass.
  const near = await wfs("BDTOPO_V3:departement", [center[0], center[1], center[0] + 1e-5, center[1] + 1e-5], maxAge), pieces = near[0] ? await coverOf(center, half, near[0].properties.code_insee, say) : null, floors = {};
  for (const { floor, rings } of pieces ?? []) fill(rings, half, (c, r) => { const k = r * n + c; if (floor === FLOORS.wild ? plants[k] === LAWN || (!plants[k] && !house1[k] && !street1[k] && !wet[k] && !sow[k]) : !plants[k] && !house1[k] && !street1[k] && !wet[k] && !sow[k]) { plants[k] = floor; floors[floor] = (floors[floor] ?? 0) + 1; } });
  const plots = parcelsOfLand.flatMap((f) => f.geometry.coordinates.map((p) => p[0].slice(0, -1).map(to))).filter((r) => r.length > 2 && r.every(within)).map((ring) => ({ ring, area: Math.abs(ring.reduce((s, b, i) => s + ring.at(i - 1)[0] * b[1] - b[0] * ring.at(i - 1)[1], 0)) / 2 }));
  const paved = (x, z) => [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].every(([a, b]) => ![null, "verge"].includes(kindAt(x + a, z + b)));
  const { fences, gates } = fencesOf({ plots, houses, half, fill, up, solid, built: house1, street: lanes, ...(surface && { paved }) });
  // A pasture has posts and wires around it, except along a hedge. Only permanent pasture counts, because hay fields are open.
  for (const { geometry, properties: p } of parcels) if (/^(PPH|SPH|SPL)$/.test(p.code_cultu)) for (const poly of geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates) {
    const ring = poly[0].slice(0, -1).map(to); if (!ring.every(within)) continue;
    ring.forEach((b, i) => { const a = ring.at(i - 1), long = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(long / 4)); let from = null; for (let k = 0; k <= m; k++) { const q = [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m], c = Math.floor(q[1] + half) * n + Math.floor(q[0] + half), free = !paved(...q) && ![-2, -1, 0, 1, 2].some((d) => up[c + d] || up[c + d * n] || house1[c + d] || street1[c + d]); if (free && !from) from = q; if (from && (!free || k === m)) { const end = free ? q : [a[0] + ((b[0] - a[0]) * (k - 1)) / m, a[1] + ((b[1] - a[1]) * (k - 1)) / m]; if (Math.hypot(end[0] - from[0], end[1] - from[1]) > 6) fences.push([FENCES.pasture, 11, ...from, ...end]); from = null; } } });
  }
  const bridges = (await wfs("BDTOPO_V3:construction_lineaire", box, maxAge)).filter((f) => f.properties.nature === "Pont").flatMap((f) => (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates)).map((l) => l.map(to)), mouths = mouthsOf(water, real, side, half, roads, bridges);
  const towers = pylons.map((f) => [...to(f.geometry.coordinates), +f.properties.hauteur || 0]).filter(within);
  const file = {
    read: new Date().toISOString().slice(0, 10), half,
    fields, poles: net.poles.flatMap(([x, z, kind]) => [dm(x), dm(z), kind]), spans: net.spans.map(([kind, a, b]) => [kind, ...[a, b].flatMap((q) => (Array.isArray(q) ? [-1, dm(q[0]), dm(q[1])] : [q]))]), boxes: net.boxes.flatMap((q) => q.map(dm)),
    towers: towers.flatMap(([x, z, h]) => [dm(x), dm(z), Math.round(h)]), high: high.flatMap((f) => { const kv = parseInt(f.properties.voltage) || 63; return (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap((l) => clip(l.map(to), half - 5)).map((l) => [kv, ...l.flatMap((q) => q.map(dm))]); }), verges, tracks, ditches, streams: water.map(({ kind, spots }) => [kind, ...spots.flatMap((s) => [dm(s.x), dm(s.z), Math.round(s.y * 100), s.shut ? 0 : dm(s.wide)])]), mouths: mouths.map((m) => [dm(m.x), dm(m.z), Math.round(m.y * 100), Math.round(m.top * 100), dm(m.wide), Math.round((m.along * 180) / Math.PI), Number(m.wall)]), fences: fences.map(([k, h, ...l]) => [k, h, ...l.map(dm)]), gates: gates.map(([k, x, z, t, w]) => [k, dm(x), dm(z), Math.round(t), dm(w)]), sectors: [],
  };
  rmSync(join(folder, "low"), { recursive: true, force: true }); mkdirSync(join(folder, "low"));
  let cells = 0, bytes = 0;
  for (let j = 0; j * SECTOR < n; j++) for (let i = 0; i * SECTOR < n; i++) {
    const cut = new Uint8Array(SECTOR * SECTOR);
    let some = 0;
    for (let r = 0; r < SECTOR && j * SECTOR + r < n; r++) for (let c = 0; c < SECTOR && i * SECTOR + c < n; c++) if ((cut[r * SECTOR + c] = plants[(j * SECTOR + r) * n + i * SECTOR + c]) > LAWN && cut[r * SECTOR + c] <= CANOPY) some++;
    if (!some && !cut.includes(LAWN) && !Object.values(FLOORS).some((f) => cut.includes(f))) continue;
    const packed = gzipSync(packLow(cut), { level: 9 });
    cells += some; bytes += packed.length;
    file.sectors.push(`${i}_${j}`);
    writeFileSync(join(folder, "low", `${i}_${j}.bin`), packed);
  }
  writeFileSync(join(folder, "country.json"), `${JSON.stringify(file)}\n`);
  say(`${fields.length} fields (${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ")}), ${fields.filter((f) => f[0] === CROPS.indexOf("vine") && f[2]).length} vineyards with rows the laser saw.`);
  say(`${cleared.moved} poles moved off a roadway or out of a building, and ${cleared.stuck} have no free spot close by.`);
  say(`${net.poles.length} poles, ${net.spans.length} spans (${net.spans.flatMap((s) => s.slice(1)).filter(Array.isArray).length} ends on walls), ${net.poles.filter((p) => p[2] & KINDS.guess).length} of the poles guessed, ${net.poles.filter((p) => p[2] & KINDS.transformer).length} transformers on poles, ${net.boxes.length} cabins, ${towers.length} pylons, ${file.high.length} high lines.`);
  say(`${verges.filter((v) => v === 3).length} of ${verges.length} streets have grass on both sides, and ${verges.filter((v) => v === 1 || v === 2).length} on one. ${tracks.length} tracks, ${ditches.length} ditches. ${water.length} streams, ${mouths.length} of their mouths at a road, ${mouths.filter((m) => m.wall).length} with a bridge that IGN knows.`);
  say(`${cells} square meters of hedges and bushes in ${file.sectors.length} files, ${(bytes / 1e6).toFixed(1)} MB.`);
  say(`${woods} square meters of woods. ${lawn} square meters of grass, ${plots.length} plots, ${fences.length} pieces of fence, ${fences.filter((f) => f[0] === FENCES.wall).length} of them walls that the laser saw, and ${gates.length} gates.`);
  say(`${Object.entries(FLOORS).map(([k, v]) => `${floors[v] ?? 0} square meters ${k}`).join(", ")}.`);
  // The credits are the place's.
  place.sources = [...(place.sources ?? []).filter((s) => ![FIELDS, POLES, LINES, PLOTS, WATERS, COVER].some((t) => t.used === s.used)), FIELDS, POLES, LINES, PLOTS, WATERS, ...(pieces ? [COVER] : [])];
  writeFileSync(join(folder, "place.json"), `${JSON.stringify(place, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2];
  if (!folder || !existsSync(join(folder, "scene.json"))) { console.error("Name the folder of a place, such as places/fr/marmande"); process.exit(1); }
  await country(folder);
}
