// The bridges and underpasses of a French place, with the heights that IGN measured. The open map says where a bridge is, and not how high.
import { lambert93 } from "./france.mjs";
import { METERS } from "./geo.mjs";
import { wfs } from "./france-shift.mjs";
import { getBytes } from "./net.mjs";

const SIZE = 250, LAYER = "IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93";
/** How close the end of a street must lie to the end of a bridge or an underpass to be the same spot, in meters. */
const SAME = 4.5;

/** The road bridges of BD TOPO, as { points: [x, z, up][], wide }, in meters from the middle of the map. */
export async function bridgesIn([lat, lon], half, low) {
  const kx = METERS * Math.cos((lat * Math.PI) / 180), n = half / METERS, e = half / kx;
  return (await wfs("BDTOPO_V3:troncon_de_route", [lat - n, lon - e, lat + n, lon + e])).filter((f) => Number(f.properties.position_par_rapport_au_sol) > 0)
    .flatMap(({ geometry: g, properties: p }) => (g.type === "LineString" ? [g.coordinates] : g.coordinates).map((l) => ({ wide: p.largeur_de_chaussee, points: l.map(([a, o, up]) => [(a - lon) * kx, (lat - o) * METERS, up - low]) })))
    .filter((b) => b.points.every(([, , up]) => up > -50));
}

/** How high the top of everything is, from the laser scan, in the squares that hold these spots and a little around each. Reads only those. Answers with (x, z) => meters above the map's zero, or NaN. */
export async function surfaceAt([lat, lon], spots, low, room = 8) {
  const kx = METERS * Math.cos((lat * Math.PI) / 180), at = (x, z) => lambert93(lat - z / METERS, lon + x / kx), tiles = new Map(), key = (e, n) => `${Math.floor(e / SIZE)},${Math.floor(n / SIZE)}`;
  for (const [x, z] of spots) for (const [a, b] of [[0, 0], [room, room], [-room, room], [room, -room], [-room, -room]]) { const [e, n] = at(x + a, z + b); tiles.set(key(e, n), [Math.floor(e / SIZE) * SIZE, Math.floor(n / SIZE) * SIZE]); }
  const jobs = [...tiles], all = new Map();
  await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = jobs.pop()); ) {
    const [k, [x, y]] = t, b = await getBytes(`https://data.geopf.fr/wms-r?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: LAYER, STYLES: "", CRS: "EPSG:2154", BBOX: [x, y, x + SIZE, y + SIZE].join(","), WIDTH: SIZE * 2, HEIGHT: SIZE * 2, FORMAT: "image/x-bil;bits=32" })}`);
    if (b.length !== SIZE * SIZE * 16) throw new Error("France's heights came back in another form.");
    all.set(k, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
  } }));
  return (x, z) => { const [e, n] = at(x, z), own = all.get(key(e, n)); if (!own) return NaN; const c = Math.floor((e - Math.floor(e / SIZE) * SIZE) * 2), r = SIZE * 2 - 1 - Math.floor((n - Math.floor(n / SIZE) * SIZE) * 2), v = own[r * SIZE * 2 + c]; return v > -50 && v < 5000 ? v - low : NaN; };
}

/** The nearest spot on a line: how far, and its height. */
export const onto = (points, x, z) => { let best = [Infinity, 0]; for (let i = 1; i < points.length; i++) { const [a, b, h] = points[i - 1], [c, d, k] = points[i], dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))), away = Math.hypot(a + dx * t - x, b + dz * t - z); if (away < best[0]) best = [away, h + (k - h) * t]; } return best; };

/**
 * Makes a raised road of every street that is a long bridge or runs through an underpass, where the map has it on the ground, and joins the two streets that end at an underpass with one. In place. Answers with the old numbers of the streets that moved.
 * `facts` is the place's `road-facts.json`, whose lists have the same order as the streets. `dips` says how far the ground falls below a street on a bridge.
 */
export function fitBridges(scene, facts, { bridges = [], tunnels = [], dips = () => 0 }) {
  const ends = (l, step) => [[l[1] / 2, -l[2] / 2], [l.at(-step) / 2, -l.at(step === 3 ? -2 : -1) / 2]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), same = (l, step, a, b, room = SAME) => { const [p, q] = ends(l, step); return (far(p, a) < room && far(q, b) < room) || (far(p, b) < room && far(q, a) < room); };
  const gone = new Set(), lift = (i, up) => {
    const [w, ...l] = scene.roads[i], deck = [w]; for (let k = 0; k + 1 < l.length; k += 2) deck.push(l[k], l[k + 1], Math.round(up(l[k] / 2, -l[k + 1] / 2) * 20) / 10);
    add(deck, scene.ranks?.roads[i] ?? w, i); gone.add(i);
  };
  const add = (deck, rank, from) => {
    if (scene.oneWay && from !== undefined && scene.oneWay.roads.includes(from)) scene.oneWay.decks.push(scene.decks.length);
    scene.decks.push(deck); scene.ranks?.decks.push(rank); scene.deckColors?.push("");
    if (facts) for (const key of ["name", "kind"]) facts.decks[key].push(from === undefined ? (facts.roads[key][0] ?? 0) : facts.roads[key][from]);
  };
  for (const { from, to } of tunnels) {
    const up = (x, z) => { const t = ((x - from[0]) * (to[0] - from[0]) + (z - from[1]) * (to[1] - from[1])) / far(from, to) ** 2; return from[2] + (to[2] - from[2]) * Math.max(0, Math.min(1, t)); };
    if (scene.decks.some((d) => same(d, 3, from, to))) continue;
    const i = scene.roads.findIndex((r, k) => !gone.has(k) && same(r, 2, from, to)); if (i >= 0) { lift(i, up); continue; }
    const near = [from, to].map((e) => scene.roads.flatMap((r, k) => ends(r, 2).map((p) => [far(p, e), k, p])).sort((a, b) => a[0] - b[0])[0]); if (near.some((n) => n[0] > SAME)) continue;
    add([Math.min(...near.map((n) => scene.roads[n[1]][0])), ...near.flatMap(([, , [x, z]]) => [x * 2, -z * 2, Math.round(up(x, z) * 20) / 10])], scene.ranks?.roads[near[0][1]], near[0][1]);
  }
  scene.roads.forEach((r, i) => { if (gone.has(i) || dips(i) < 2) return; const [a, b] = ends(r, 2), over = bridges.find(({ points }) => far(points[0], points.at(-1)) > 20 && onto(points, ...a)[0] < SAME && onto(points, ...b)[0] < SAME && far(a, b) > 0.8 * far(points[0], points.at(-1))); if (over) lift(i, (x, z) => onto(over.points, x, z)[1]); });
  if (!gone.size) return gone;
  const now = new Map(); scene.roads.forEach((_, i) => { if (!gone.has(i)) now.set(i, now.size); }); const keep = (l) => l.filter((_, i) => !gone.has(i));
  scene.roads = keep(scene.roads); if (scene.ranks) scene.ranks.roads = keep(scene.ranks.roads); if (scene.oneWay) scene.oneWay.roads = scene.oneWay.roads.filter((i) => now.has(i)).map((i) => now.get(i));
  if (facts) for (const key of ["name", "kind"]) facts.roads[key] = keep(facts.roads[key]);
  return gone;
}
