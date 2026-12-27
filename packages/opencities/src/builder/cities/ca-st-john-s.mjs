import { canada, HRDEM } from "../canada.mjs";
import { METERS } from "../geo.mjs";
import { CONE, ROUND } from "../../engine/tree-shapes.mjs";

// St. John's. Its harbor lies behind the Narrows, between Signal Hill and the Southside Hills, and downtown climbs a steep bank above it. So the ground needs a height every 10 m or so, and bare rock. Canada's laser scan measures its roofs, bare ground and trees.
// `moved` was measured on the walls of 999 free-standing buildings. The outlines on the map lie this far east and north of the same roofs in the scan on the whole, and up to 2 m from it in some neighborhoods.
const scan = canada({ moved: [0.5, 1] }), WEST = METERS * Math.cos((47.5665 * Math.PI) / 180);
/** How far a spot is from another, in meters. */
const away = (lat, lon, [a, b]) => Math.hypot((lon - b) * WEST, (lat - a) * METERS), roll = (n) => { const x = Math.sin((n % 100003) * 12.9898) * 43758.5453; return x - Math.floor(x); };

/** The painted clapboard of the old town. No map records who painted what, so these are typical colors, picked by the building's number, and only for small houses near the harbor that the map gives no color. The style's own walls are calmer, because they are also for the hospitals and offices. */
const PAINT = ["#ecebe2", "#8f2f2b", "#e3d2a6", "#2d5378", "#d9b563", "#a0a8a8", "#2f7473", "#96493a", "#8fb8a0", "#546270", "#e9e4d8", "#b9793f"], TOWN = [47.5665, -52.7085];
function paint(tags, line, id = 0) {
  if (!/^(yes|house|detached|residential|terrace|semidetached_house)$/.test(tags.building) || tags["building:colour"] || line.length < 4 || away(line[0][1], line[0][0], TOWN) > 1700) return undefined;
  const p = line.map(([lon, lat]) => [(lon - TOWN[1]) * WEST, (lat - TOWN[0]) * METERS]), size = Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  if (size < 220) tags["building:colour"] = PAINT[(id * 7919) % PAINT.length];
  return undefined;
}

/** The hills are spruce and fir, and the streets were planted with trees that have leaves. The scan can't tell them apart, so two in three within the built-up part get a round crown. That share is a guess. */
const STREETS = [47.5665, -52.7285];
const kinds = (trees) => trees.map((t, k) => ({ ...t, shape: away(t.lat, t.lon, STREETS) < 3300 && roll(k * 7 + 3) < 0.65 ? ROUND : CONE }));

export default {
  box: [47.5193, -52.7782, 47.6143, -52.6373], ground: scan.ground, whole: true, mountains: true, step: 10, hilly: true, roofs: scan.roofs, clay: paint,
  source: { ...HRDEM, used: "Bare ground, and heights and shapes of roofs" },
  trees: { source: { ...HRDEM, used: "Positions and heights of trees" }, read: async (box) => kinds(await scan.trees({ most: 60000 })(box)), every: true },
};
