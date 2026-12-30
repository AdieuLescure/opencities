// The streets of a French town as one network of surfaces: roadway, curb, sidewalk, verge and islands, with the crossings and traffic lights that the open map knows.
// A sidewalk lies between the roadway and the nearest private plot of the land register, and the infrared photo says whether that strip is paved or grass.
// Run it for a place that has its ground, before `france-country.mjs`: node packages/opencities/src/builder/france-paving.mjs places/fr/<place> [--extract .cache/osm-<place>.json.gz]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { surfacesOf } from "../engine/paving-format.mjs";
import { alignFor } from "./aligned.mjs";
import { GRASS, lowPlants } from "./france-country.mjs";
import { wfs } from "./france-shift.mjs";
import { inside, METERS, project } from "./geo.mjs";
import { overpass } from "./net.mjs";
import { usePack } from "./osm-pack.mjs";
import { layNet } from "./street-net.mjs";

export const EDGES = { name: "DGFiP, cadastre by IGN", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/parcellaire-express-pci", used: "Outer edges of sidewalks" };

/** How far apart a street's sides are looked at, in meters, and up to which distance from the curb a plot's edge is taken for the end of the sidewalk. Beyond that lie parking, squares and open ground. */
const EVERY = 2, MOST = 3.2;
/** The narrowest strip that is drawn as a sidewalk, and how wide one is taken to be where no plot ends it: beside a main street and beside any other. These two are estimates. */
const LEAST = 0.4, USUAL = [2.2, 1.5];
/** How much of a strip must be grass to be a verge, over how many looks to each side, and how close a house must stand for anyone to have built a sidewalk. */
const GREEN = 0.5, LOOKS = 6, HOUSE = 22;
/** How wide the ground is where a dead end widens for cars to turn, in meters from its middle, where the map doesn't say. */
const TURN = 6;

/** Finds the edges of outlines by where they lie. */
function edgesOf(rings, side = 24) {
  const grid = new Map(), put = (k, e) => { const l = grid.get(k); if (l) l.push(e); else grid.set(k, [e]); };
  for (const ring of rings) ring.forEach((b, i) => { const a = ring.at(i - 1), e = [...a, ...b]; for (let x = Math.floor(Math.min(a[0], b[0]) / side); x <= Math.floor(Math.max(a[0], b[0]) / side); x++) for (let y = Math.floor(Math.min(a[1], b[1]) / side); y <= Math.floor(Math.max(a[1], b[1]) / side); y++) put(`${x},${y}`, e); });
  const near = (x, y, far) => { const out = new Set(); for (let i = Math.floor((x - far) / side); i <= Math.floor((x + far) / side); i++) for (let j = Math.floor((y - far) / side); j <= Math.floor((y + far) / side); j++) for (const e of grid.get(`${i},${j}`) ?? []) out.add(e); return out; };
  return {
    /** How far a ray from a spot runs in a direction until it meets an edge. */
    ray([x, y], [u, v], far) { let least = Infinity; for (const [ax, ay, bx, by] of near(x + (u * far) / 2, y + (v * far) / 2, far / 2 + 0.1)) { const dx = bx - ax, dy = by - ay, det = dx * v - dy * u; if (Math.abs(det) < 1e-9) continue; const t = (dx * (ay - y) - dy * (ax - x)) / det, s = (u * (ay - y) - v * (ax - x)) / det; if (t >= 0 && s >= 0 && s <= 1) least = Math.min(least, t); } return least <= far ? least : Infinity; },
    /** How far the nearest edge is, up to a limit. */
    away(x, y, far) { let least = far; for (const [ax, ay, bx, by] of near(x, y, far)) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); least = Math.min(least, Math.hypot(ax + dx * t - x, ay + dy * t - y)); } return least; },
  };
}
/** Tells in which outline a spot lies. */
function rooms(rings, side = 64) {
  const grid = new Map();
  rings.forEach((ring, k) => { const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]); for (let i = Math.floor(Math.min(...xs) / side); i <= Math.floor(Math.max(...xs) / side); i++) for (let j = Math.floor(Math.min(...ys) / side); j <= Math.floor(Math.max(...ys) / side); j++) { const key = `${i},${j}`, l = grid.get(key); if (l) l.push(k); else grid.set(key, [k]); } });
  return (q) => (grid.get(`${Math.floor(q[0] / side)},${Math.floor(q[1] / side)}`) ?? []).find((k) => inside(q, rings[k]));
}
const middleOf = (list) => { const l = [...list].sort((a, b) => a - b); return l[l.length >> 1]; };

/** The fewest looks in a row that change what a side is. Fewer are a gate, a corner or a tree, and would only notch the sidewalk. */
const SHORT = 4;
/** Gives each short run the kind and the width of the longer run beside it, in place. */
export function steady(kinds, short) {
  const runs = [];
  kinds.forEach((k, i) => { if (runs.length && kinds[runs.at(-1).from].kind === k.kind) runs.at(-1).to = i + 1; else runs.push({ from: i, to: i + 1 }); });
  const long = (r) => (r ? r.to - r.from : 0);
  runs.forEach((r, i) => {
    if (long(r) >= short) return;
    const [a, b] = [runs[i - 1], runs[i + 1]], use = long(a) >= long(b) ? a : b;
    if (long(use) < short) return;
    const like = kinds[use === a ? a.to - 1 : b.from];
    for (let k = r.from; k < r.to; k++) kinds[k] = { ...like, real: undefined };
  });
  return kinds;
}

/** Plots that hold no street. A street over private ground, or over a plot that was never divided, leaves no edge to go by. */
export function closedPlots(plots, roads) {
  const at = rooms(plots), long = new Map();
  for (const { line } of roads) for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], far = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(far / 2)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, p = at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); if (p !== undefined) long.set(p, (long.get(p) ?? 0) + far / n); } }
  return plots.filter((_, k) => (long.get(k) ?? 0) < 4);
}

/**
 * Looks along both sides of every street. `leaf(x, y)` is how green the ground is, or null where something hides it.
 * Returns, for each street, the outlines of its sidewalks, and how many meters of side are measured, estimated, too narrow for a sidewalk, or a verge.
 */
export function sidewalksOf(roads, { plots, houses, leaf }) {
  const ends = edgesOf([...plots, ...houses]), walls = edgesOf(houses), closed = rooms([...plots, ...houses]), count = { measured: 0, estimated: 0, narrow: 0, verge: 0 }, widths = [];
  const lay = ({ line, wide, main }) => {
    const spots = [];
    line.forEach((p, i) => {
      const next = line[i + 1], prev = line[i - 1], one = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }, out = next && one(p, next), before = prev && one(prev, p), mean = out && before ? [out[0] + before[0], out[1] + before[1]] : (out ?? before), long = Math.hypot(...mean) || 1, turn = Math.max(0.5, long / 2);
      spots.push({ p, d: [mean[0] / long, mean[1] / long], turn: out && before ? turn : 1 });
      if (!next) return;
      const far = Math.hypot(next[0] - p[0], next[1] - p[1]), n = Math.floor(far / EVERY);
      for (let k = 1; k < n; k++) spots.push({ p: [p[0] + (out[0] * far * k) / n, p[1] + (out[1] * far * k) / n], d: out, turn: 1 });
    });
    return [1, -1].flatMap((sign) => {
      const seen = spots.map(({ p, d, turn }) => {
        // Left of a line that runs east is north.
        const n = [-d[1] * sign, d[0] * sign], curb = [p[0] + (n[0] * wide) / 2 / turn, p[1] + (n[1] * wide) / 2 / turn], wall = walls.away(...curb, HOUSE), end = closed(curb) !== undefined ? 0 : ends.ray(curb, n, MOST);
        const looks = [0.7, 1.4, 2].filter((o) => o < Math.max(end, 0.8)).map((o) => leaf(curb[0] + n[0] * o, curb[1] + n[1] * o)).filter((v) => v !== null);
        return { p, n, turn, end, wall, green: looks.filter((v) => v > GRASS).length, looks: looks.length };
      });
      const kinds = seen.map((_, i) => {
        const around = seen.slice(Math.max(0, i - LOOKS), i + LOOKS + 1), looks = around.reduce((s, q) => s + q.looks, 0), green = around.reduce((s, q) => s + q.green, 0);
        if (Math.min(...around.map((q) => q.wall)) >= HOUSE || (looks > 3 && green / looks > GREEN)) return { kind: "verge", w: 0 };
        // The usual distance around a spot, so a gate or a pillar doesn't notch the sidewalk.
        const w = middleOf(seen.slice(Math.max(0, i - 2), i + 3).map((q) => q.end));
        return w === Infinity ? { kind: "estimated", w: USUAL[main ? 0 : 1] } : w < LEAST ? { kind: "narrow", w: 0 } : { kind: "measured", w: w + 0.35, real: w };
      });
      steady(kinds, SHORT);
      const out = [];
      let run = [];
      const close = () => { if (run.length > 1) out.push([...run.map(({ q }) => [q.p[0], q.p[1]]), ...run.reverse().map(({ q, w }) => { const o = (wide / 2 + w) / q.turn; return [q.p[0] + q.n[0] * o, q.p[1] + q.n[1] * o]; })]); run = []; };
      kinds.forEach((k, i) => { count[k.kind] += EVERY; if (k.real) widths.push(k.real); if (k.w) run.push({ q: seen[i], w: k.w }); else close(); });
      close();
      return out;
    });
  };
  const sides = new Map(roads.map((r) => [r, lay(r)]));
  return { sides: (r) => sides.get(r), count, usual: middleOf(widths) ?? 0 };
}

/** The nearest spot on a street, for something that the map puts on one. Null where none is close, such as on a driveway. */
function onStreets(roads) {
  const grid = new Map(), side = 40;
  roads.forEach(({ line }) => { for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]]; for (let x = Math.floor((Math.min(a[0], b[0]) - 2) / side); x <= Math.floor((Math.max(a[0], b[0]) + 2) / side); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - 2) / side); y <= Math.floor((Math.max(a[1], b[1]) + 2) / side); y++) { const k = `${x},${y}`, l = grid.get(k); if (l) l.push([a, b]); else grid.set(k, [[a, b]]); } } });
  return ([x, y], far = 1.6) => { let best = null, least = far; for (const [a, b] of grid.get(`${Math.floor(x / side)},${Math.floor(y / side)}`) ?? []) { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), q = [a[0] + dx * t, a[1] + dy * t], d = Math.hypot(q[0] - x, q[1] - y); if (d < least) [least, best] = [d, q]; } return best; };
}
/** Whether the map says that a crossing is painted on the road. One that it says nothing about isn't drawn. */
export const isPainted = (t) => t.highway === "crossing" && !/^(no|surface)$/.test(t["crossing:markings"] ?? "") && (/^(yes|zebra|lines|ladder|dashes|dots)/.test(t["crossing:markings"] ?? "") || /^(marked|zebra|uncontrolled|traffic_signals)$/.test(t.crossing ?? ""));
const isLit = (t) => t.highway === "traffic_signals" || (t.highway === "crossing" && (t.crossing === "traffic_signals" || t["crossing:signals"] === "yes"));

/** A track of `rails.json` as x and y in meters. It is kept in decimeters, each point as the step from the one before, with its height third. */
export const trackLine = ([, ...l]) => { let [x, y] = [0, 0]; return Array.from({ length: Math.floor(l.length / 3) }, (_, i) => [(x += l[i * 3]) / 10, (y += l[i * 3 + 1]) / 10]); };

/** Moves each tree that stands on the roadway or its curb to the closest spot beside it, up to 4 m away, in place. `trees` holds east and north in half meters, and a third number. Returns how many moved. */
export function clearTrees(trees, surface) {
  const on = (x, y) => /^(road|curb)$/.test(surface(x / 2, y / 2) ?? "");
  let moved = 0;
  for (let i = 0; i + 2 < trees.length; i += 3) {
    if (!on(trees[i], trees[i + 1])) continue;
    let spot = null;
    for (let r = 1; r <= 8 && !spot; r++) for (let k = 0; k < 16 && !spot; k++) { const q = [Math.round(trees[i] + Math.cos((k * Math.PI) / 8) * r), Math.round(trees[i + 1] + Math.sin((k * Math.PI) / 8) * r)]; if (!on(...q)) spot = q; }
    if (spot) { [trees[i], trees[i + 1]] = spot; moved++; }
  }
  return moved;
}

/** Reads what a place's network needs and writes it into `scene.json`. */
export async function paving(folder, { say = console.log } = {}) {
  const [place, scene] = ["place.json", "scene.json"].map((f) => JSON.parse(readFileSync(join(folder, f), "utf8"))), { center, reach } = place, half = scene.hills?.half ?? Math.ceil(reach * 1.05), kx = METERS * Math.cos((center[0] * Math.PI) / 180), n = half * 2;
  const to = ([lon, lat]) => [(lon - center[1]) * kx, (lat - center[0]) * METERS], box = [center[0] - half / METERS, center[1] - half / kx, center[0] + half / METERS, center[1] + half / kx], p = project(center), pairs = (l) => Array.from({ length: l.length >> 1 }, (_, i) => [l[i * 2] / 2, l[i * 2 + 1] / 2]);
  const roads = scene.roads.map(([wide, ...l], i) => ({ wide, main: (scene.ranks?.roads[i] ?? wide) >= 9, line: pairs(l) })), houses = [...scene.buildings.map((b) => pairs(b.slice(2))), ...scene.parts.map((q) => pairs(q.slice(10)))];
  const [nodes, land, { up, leaf }] = await Promise.all([overpass(`[out:json][timeout:180];(node["highway"~"^(crossing|traffic_signals|turning_circle|turning_loop|mini_roundabout|stop|give_way)$"](${box.map((v) => v.toFixed(5)).join(",")}););out body;`), wfs("CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle", box), lowPlants(center, half, say)]);
  const plots = closedPlots(land.flatMap((f) => f.geometry.coordinates.map((q) => q[0].slice(0, -1).map(to))).filter((r) => r.length > 2), roads);
  const found = sidewalksOf(roads, { plots, houses, leaf: (x, y) => { const c = Math.floor(x + half), r = Math.floor(half - y); return c < 0 || r < 0 || c >= n || r >= n || up[r * n + c] > 15 ? null : leaf[r * n + c]; } });
  const snap = onStreets(roads), at = (e) => p.exact(e).map((v) => v / 2), spots = [], marks = { crossings: [], signals: [], stops: [], yields: [] };
  let beside = 0;
  for (const e of nodes) {
    const t = e.tags ?? {}, q = snap(at(e));
    if (!q) { beside++; continue; }
    const flat = q.map((v) => Math.round(v * 20) / 10);
    if (/^turning_|^mini_/.test(t.highway)) spots.push({ at: q, r: Math.min(12, Number.parseFloat(t.diameter) / 2 || TURN) });
    if (isPainted(t)) marks.crossings.push(flat);
    if (isLit(t)) marks.signals.push(flat);
    if (t.highway === "stop") marks.stops.push(flat);
    if (t.highway === "give_way") marks.yields.push(flat);
  }
  const street = existsSync(join(folder, "street.json")) ? JSON.parse(readFileSync(join(folder, "street.json"), "utf8")) : {}, plazas = (street.paths?.plazas ?? []).map(pairs);
  const rails = existsSync(join(folder, "rails.json")) ? JSON.parse(readFileSync(join(folder, "rails.json"), "utf8")) : {}, tracks = (rails.tracks ?? []).map((l) => trackLine(l));
  const { tiles, sums } = layNet({ roads, houses, plots, spots, plazas, tracks, sides: found.sides, half });
  const surface = surfacesOf(tiles), file = join(folder, "trees.bin");
  let moved = 0;
  if (existsSync(file)) {
    const raw = readFileSync(file), trees = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 2)));
    // A packed file starts with the mark of gzip, and the builder writes none for a new place.
    if (!(raw[0] === 0x1f && raw[1] === 0x8b)) { moved = clearTrees(trees, surface); if (moved) writeFileSync(file, Buffer.from(trees.buffer)); }
  }
  scene.paving = tiles;
  scene.marks = marks;
  writeFileSync(join(folder, "scene.json"), JSON.stringify(scene));
  place.sources = [...(place.sources ?? []).filter((s) => s.used !== EDGES.used), EDGES];
  writeFileSync(join(folder, "place.json"), `${JSON.stringify(place, null, 2)}\n`);
  const km = (v) => (v / 1000).toFixed(1), all = Object.values(found.count).reduce((a, b) => a + b, 0);
  say(`Streets: ${tiles.length} tiles, ${Object.entries(sums).map(([k, v]) => `${Math.round(v)} m2 of ${k}`).join(", ")}.`);
  say(`Sides of streets: ${km(all)} km. ${km(found.count.measured)} km have a sidewalk that a plot ends, usually ${found.usual.toFixed(1)} m wide, ${km(found.count.estimated)} km one whose width is estimated, ${km(found.count.narrow)} km have no room for one, and ${km(found.count.verge)} km are a verge.`);
  say(`${marks.crossings.length} painted crossings, ${marks.signals.length} spots with traffic lights, ${marks.stops.length} stop signs, ${marks.yields.length} yield signs and ${spots.length} places to turn around. ${beside} of these spots lie on no street of the map.`);
  say(`${moved} trees moved off the roadway.`);
  return { scene, surface };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values, positionals: [folder] } = parseArgs({ allowPositionals: true, options: { extract: { type: "string" } } });
  if (!folder || !existsSync(join(folder, "scene.json"))) { console.error("Name the folder of a place, such as places/fr/marmande"); process.exit(1); }
  if (values.extract) usePack(values.extract);
  await alignFor(JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), undefined, console.log);
  await paving(folder);
}
