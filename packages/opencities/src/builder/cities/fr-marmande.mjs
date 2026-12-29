import { COLUMN, OVAL, SPREADING, USUAL } from "../../engine/tree-shapes.mjs";
import { franceGround, LIDAR } from "../france.mjs";
import { franceRoofs } from "../france-roofs.mjs";
import { franceWidths, WIDTHS } from "../france-streets.mjs";
import { franceCrowns } from "../france-trees.mjs";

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
  streetWidths: franceWidths,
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
  houseRoofs: async (buildings, o) => { const more = await franceRoofs(buildings, o, { clay: TILES, other: OTHER, broad: BROAD, walls }); return { ...more, also: [...more.also, WIDTHS] }; },
};
