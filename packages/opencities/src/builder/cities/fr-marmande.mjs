import { COLUMN, OVAL, SPREADING, USUAL } from "../../engine/tree-shapes.mjs";
import { readFileSync } from "node:fs";
import { AGES, SHUTTERS, WALLS } from "../../engine/french.ts";
import { franceGround, LIDAR, nationalBuildings } from "../france.mjs";
import { franceAlign } from "../france-align.mjs";
import { franceRoofs } from "../france-roofs.mjs";
import { franceWidths, WIDTHS } from "../france-streets.mjs";
import { franceCrowns } from "../france-trees.mjs";
import { area, inside, METERS } from "../geo.mjs";

// Colors of canal tiles, and of everything else on a roof, from the aerial photo with its blue haze taken off.
const TILES = ["#7f5f4b", "#8f6b55", "#9b745c", "#a67f67", "#a06a4b", "#ae8064", "#978070", "#705649", "#b39078", "#a87557", "#ab8a74", "#9d7561"], OTHER = ["#5b6066", "#787b7d", "#8a7d73", "#a39589", "#96979a", "#b4b2ac", "#d0cec8"], BROAD = ["#5b6066", "#6b6f72", "#787b7d", "#888a8b", "#96979a", "#b4b2ac", "#d0cec8"];
// Pale stone and lime plaster, brick, the cream render of newer houses, plain concrete, and sheet metal.
const STONE = ["#d2c09b", "#c9b68f", "#dccdac", "#c2b190", "#d8c5a4"], LIME = ["#e2d5ba", "#dbc9a6", "#e6dcc8", "#d6c3a3", "#e0cdb4", "#cfc0a5"], BRICK = ["#b0694d", "#a86248", "#b97656"], RENDER = ["#ebe0c9", "#e6d5b5", "#eee7d9", "#dfc9a3", "#e9d3b2", "#e3dccd", "#e8cfb0"], CONCRETE = ["#d6d1c6", "#cbc6ba", "#dfdbd0"], METAL = ["#c6cac9", "#b3babd", "#dadad4", "#a9b0b0", "#cfc9ba"];

/** The national map knows the wall of about half the buildings and the year of a few more. For the rest, the wall is a typical one for its size and roof. */
function walls({ tags, wall, year, size, clay, roll }) {
  if (/^(church|chapel|cathedral|monastery)$/.test(tags.building ?? "") || tags.amenity === "place_of_worship") return "";
  const pick = (list) => list[Math.floor(roll(" wall") * list.length)], fresh = year >= 1945;
  if (/^(industrial|warehouse|retail|supermarket|hangar|farm_auxiliary|greenhouse)$/.test(tags.building ?? "") || (size > 700 && !clay && (fresh || !year))) return pick(METAL);
  if (tags.amenity === "hospital" || tags.building === "hospital") return pick(CONCRETE);
  // Records count hollow blocks as brick too, and those are always under render. Only some of the old brick shows.
  if (wall === "brick" && year < 1945) return pick(roll(" kind") < 0.35 ? BRICK : LIME);
  if (wall === "brick") return pick(roll(" kind") < 0.04 ? BRICK : RENDER);
  if (wall === "stone" || wall === "millstone") return pick(fresh ? RENDER : roll(" kind") < 0.6 ? STONE : LIME);
  if (wall === "concrete" && size > 250) return pick(CONCRETE);
  if (fresh || wall === "concrete" || wall === "plaster") return pick(RENDER);
  return pick(roll(" kind") < 0.3 ? STONE : roll(" kind") < 0.36 ? BRICK : LIME);
}

/** What France's building database (BDNB) says about each building: its floors, shutters, wall and year. Its spots are the middles of buildings. */
const DATABASE = { name: "CSTB, BDNB", license: "Licence Ouverte 2.0", url: "https://bdnb.io", used: "Floors, shutters, walls and years of buildings" };
const SQUARE_DEGREES = 0.001;
function databaseOf() {
  const { buildings } = JSON.parse(readFileSync(new URL("./fr-marmande-facades.json", import.meta.url), "utf8")), grid = new Map(), key = (lat, lon) => `${Math.floor(lat / SQUARE_DEGREES)},${Math.floor(lon / SQUARE_DEGREES)}`;
  for (const b of buildings) { const k = key(b[0], b[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); }
  return (ring) => {
    const lat = ring.reduce((s, q) => s + q.lat, 0) / ring.length, lon = ring.reduce((s, q) => s + q.lon, 0) / ring.length, kx = METERS * Math.cos((lat * Math.PI) / 180), flat = ring.map((q) => [q.lon, q.lat]);
    let best = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of grid.get(key(lat + i * SQUARE_DEGREES, lon + j * SQUARE_DEGREES)) ?? []) {
      // Inside the outline is best. Otherwise the outline must stand within the record's own width.
      const far = Math.hypot((b[1] - lon) * kx, (b[0] - lat) * METERS), off = inside([b[1], b[0]], flat) ? far / 100 : far <= b[2] + 3 ? 1 + far : Infinity;
      if (off < (best?.off ?? Infinity)) best = { off, b };
    }
    if (!best) return null;
    const [, , , floors, shutters, wall, year] = best.b;
    return { floors, shutters, wall: [null, "stone", "brick", "concrete", "wood"][wall], year };
  };
}

/** One number for what is known of a front: how sure it is, then what `engine/french.ts` reads. The masonry follows the color that `walls` picked. */
function record({ color, year, more, was, wall, tags, roll }) {
  const kind = STONE.includes(color) ? (roll(" stones") < 0.55 ? WALLS.cut : WALLS.rubble) : BRICK.includes(color) ? WALLS.brick : METAL.includes(color) ? WALLS.sheet : CONCRETE.includes(color) ? WALLS.concrete : wall === "wood" && !color ? WALLS.wood : color ? WALLS.render : WALLS.unknown;
  const floors = Math.min(7, more?.floors || was?.floors || 0), shutters = [SHUTTERS.unknown, SHUTTERS.hinged, SHUTTERS.rolling, SHUTTERS.none][more?.shutters ?? 0], age = year ? (year < 1948 ? AGES.old : AGES.modern) : AGES.unknown;
  const sure = more && (more.floors || more.shutters) ? 2 : was ? 1 : 0;
  return sure + 4 * (floors + 8 * shutters + 32 * kind + 256 * age);
}

/** Buildings of the national map that OpenStreetMap doesn't have. Sheds under 20 m² and light shelters are left out. Their numbers start far above any real one. */
const USES = { Agricole: "farm_auxiliary", "Commercial et services": "retail", Industriel: "industrial", "Industriel, agricole ou commercial": "industrial", Résidentiel: "house", Serre: "greenhouse", Silo: "silo", Religieux: "yes" }, FIRST = 9e12;
async function missingFrom(buildings, { box, center }) {
  const { records, to } = await nationalBuildings(center, box), kx = METERS * Math.cos((center[0] * Math.PI) / 180), CELL = 40, grid = new Map(), out = [];
  for (const b of buildings) for (const line of b.geometry ? [b.geometry] : (b.members ?? []).filter((m) => m.role === "outer").map((m) => m.geometry ?? [])) {
    const ring = line.filter(Boolean).map((q) => to(q.lon, q.lat)), xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]);
    if (ring.length > 3) for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.floor(Math.max(...ys) / CELL); j++) { const k = `${i},${j}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(ring); }
  }
  for (const r of records) {
    const [x0, y0, x1, y1] = r.box;
    // `area` counts outlines in half meters.
    if (r.light || !r.number || Math.abs(area(r.ring.map(([x, y]) => [x * 2, y * 2]))) < 20) continue;
    let all = 0, taken = 0;
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const q = [x0 + ((i + 0.5) / 9) * (x1 - x0), y0 + ((j + 0.5) / 9) * (y1 - y0)]; if (inside(q, r.ring)) { all++; if (grid.get(`${Math.floor(q[0] / CELL)},${Math.floor(q[1] / CELL)}`)?.some((o) => inside(q, o))) taken++; } }
    if (!all || taken > all * 0.12) continue;
    out.push({ type: "way", id: FIRST + r.number, tags: { building: USES[r.use] ?? "yes" }, geometry: r.ring.map(([x, y]) => ({ lat: center[0] + y / METERS, lon: center[1] + x / kx })), official: { eaves: r.eaves, roof: r.roof, wall: r.wall, year: r.year, listed: r.listed, floors: r.floors } });
  }
  return out;
}

/** The most trees this map draws. */
const TREES = 110000;
/** The garden in front of the station. Its trees stand on the station's own model, and everywhere else one that a scan saw inside a building or over a railway is a chimney, a mast or a wire. */
const SQUARE = [44.50215, 0.1668, 44.50295, 0.1684];
/** The drawn tree whose crown is as wide for its height as the scanned one. */
const shapeFor = (tall, wide) => { const r = wide / 2 / tall; return r < 0.15 ? COLUMN : r < 0.31 ? OVAL : r < 0.5 ? USUAL : SPREADING; };

export default {
  // Marmande. The old town stands on a terrace over the Garonne's flood plain, and the laser scan has its bare ground. A height every 16 m keeps the edge of the terrace sharp, and wide water is leveled.
  box: [44.465, 0.12, 44.551, 0.24], ground: franceGround, groundSource: LIDAR, whole: true, calm: true, step: 16, paved: true,
  mostTrees: TREES,
  streetWidths: franceWidths, align: franceAlign,
  trees: {
    neat: true,
    // A tree whose crown leans over the street has its trunk beside it.
    curb: true, measured: true, every: true,
    source: { name: "IGN, LiDAR HD and BD ORTHO IRC", license: "Licence Ouverte 2.0", url: "https://www.data.gouv.fr/datasets/mns-lidar-hd", used: "Positions, heights and widths of trees, in gardens too" },
    // The town publishes no list of its trees, so each crown in the scan is one. A living crown is bright in infrared. A large tree with few leaves in the photo is darker, and a speck beside a roof must be brighter.
    async read(box) {
      const all = (await franceCrowns(box)).filter((t) => (t.wide >= 9 ? t.green > -0.25 : t.wide >= 3 ? t.green > -0.12 : t.green > 0.05 && t.tall >= 4)), WIDE = 30, kx = 111320 * Math.cos((box[0] * Math.PI) / 180), held = new Map();
      // Gardens and streets keep every tree. Only in a wood, where nobody can count them, the lowest of each square of 30 m are left out until the map has room.
      const ranked = all.sort((a, b) => b.tall - a.tall).map((t) => { const k = `${Math.floor((t.lon * kx) / WIDE)},${Math.floor((t.lat * 111320) / WIDE)}`, n = held.get(k) ?? 0; held.set(k, n + 1); return [n, t]; });
      let most = 40;
      while (most > 1 && ranked.filter(([n]) => n < most).length > TREES) most--;
      return ranked.filter(([n]) => n < most).map(([, { lat, lon, tall, wide }]) => ({ lat, lon, tall, shape: shapeFor(tall, wide), scanned: !(lat > SQUARE[0] && lon > SQUARE[1] && lat < SQUARE[2] && lon < SQUARE[3]) }));
    },
  },
  houseRoofs: async (buildings, o) => { const more = await franceRoofs(buildings, o, { clay: TILES, other: OTHER, broad: BROAD, walls, facts: databaseOf(), record, missing: await missingFrom(buildings, o) }); return { ...more, also: [...more.also, WIDTHS, DATABASE] }; },
};
