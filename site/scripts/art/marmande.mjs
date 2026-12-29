// Shapes Marmande's landmarks from IGN's laser scan (LiDAR HD).
//   node site/scripts/art/marmande.mjs
// The church with its cloister, the town hall and the station are detailed models of their own, in marmande-eglise.mjs, marmande-mairie.mjs and marmande-gare.mjs.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lambert93 } from "../../../packages/opencities/src/builder/france.mjs";
import { scanned } from "./ign.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../../places/fr/marmande/buildings"), BY = "AdieuLescure";
const SCAN = "https://www.data.gouv.fr/datasets/mns-lidar-hd", ORTHO = "https://geoservices.ign.fr/bdortho";
const STONE = "#cbbb98", PALE = "#d8cbab", TILE = "#a5694d", OLD = "#8f6a57", IRON = "#4a4a48";
const PAINT = { tile: TILE, old: OLD, slate: "#74767a", pale: "#b3afa5", wall: PALE };
mkdirSync(OUT, { recursive: true });
const save = (id, name, sections, sources, notes) => {
  writeFileSync(join(OUT, `${id}.json`), `${JSON.stringify({ id, name, by: BY, shapeSources: [SCAN, ORTHO, ...sources], notes, sections }, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, "[$1, $2]")}\n`);
  console.log(id, name, `${sections.length} sections, up to ${Math.max(...sections.map((s) => s.top))} m`);
};
const round = (v) => Math.round(v * 100) / 100;

/** Tools to draw a building in meters along its own length (u) and across it (v), from a spot in it. `degrees` turns u away from east, counterclockwise. */
function drawing(LAT, LON, degrees) {
  const TURN = (degrees * Math.PI) / 180, c = Math.cos(TURN), s = Math.sin(TURN), [X, Y] = lambert93(LAT, LON), D = 1e-4;
  const [ax, ay] = lambert93(LAT + D, LON), [bx, by] = lambert93(LAT, LON + D), n = [(ax - X) / D, (ay - Y) / D], e = [(bx - X) / D, (by - Y) / D], det = e[0] * n[1] - e[1] * n[0];
  const earth = ([u, v]) => { const x = u * c - v * s, y = u * s + v * c; return [+(LAT + (e[0] * y - e[1] * x) / det).toFixed(7), +(LON + (x * n[1] - y * n[0]) / det).toFixed(7)]; };
  // The compass direction of +v, for roofs that slope.
  const lean = (Math.atan2(n[0], n[1]) * 180) / Math.PI, toward = (u, v) => Math.round(((Math.atan2(u * c - v * s, u * s + v * c) * 180) / Math.PI - lean + 720) % 360) % 360;
  const sections = [];
  const put = (ring, base, top, wall = STONE, more = {}) => { if (top - base > 0.04) sections.push({ outline: ring.map(earth), ...(base > 0 && { base: round(base) }), top: round(top), wall, roofColor: wall, windows: "none", ...more }); };
  const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  return { sections, put, rect, toward };
}

// ---------- The hall over the station's platforms ----------
{
  // u runs along the tracks and v toward them. The station itself is a detailed model, in marmande-gare.mjs.
  const { sections, put, rect, toward } = drawing(44.50304, 0.16811, -42.5);
  // Two long vaults on posts.
  const METAL = "#b9bbb6", [U0, U1] = [-33.5, 29];
  for (const [v0, v1, low, high, way] of [[9, 14.3, 7.6, 10, -1], [14.3, 20.2, 7.2, 10, 1], [20.2, 26, 7.2, 10.4, -1], [26, 30.6, 7.7, 10.4, 1]]) put(rect(U0, U1, v0, v1), low - 0.3, high, METAL, { roof: "slope", roofHeight: round(high - low), slopeToward: toward(0, way), roofColor: METAL });
  for (const v of [9.4, 20.2, 30.2]) for (let k = 0; k < 8; k++) put(rect(U0 + 1 + k * 8.6, U0 + 1.35 + k * 8.6, v - 0.17, v + 0.17), 0, 7.2, IRON);
  save("w155822749", "Halle de la gare de Marmande", sections, [], "The roof was measured in IGN's laser scan. The posts are estimated.");
}

// ---------- The other buildings, straight from the scan ----------
const NOTE = "Heights and roofs were measured in IGN's laser scan.";
const town = await scanned([44.4984, 0.164, 44.4996, 0.167], PAINT), east = await scanned([44.4933, 0.1737, 44.4944, 0.1751], PAINT), coussan = await scanned([44.4783, 0.1443, 44.4794, 0.1458], PAINT);
for (const [area, id, name, how, sources, notes] of [
  [town, "w155714123", "Musée Albert Marzelles", { most: 16, gain: 25, wall: PALE, tiled: true }, [], `${NOTE} The wall color and windows are estimated.`],
  [town, "w155823144", "Le Comœdia", { most: 24, gain: 30, wall: "#d9cfb9", tiled: true }, [], `${NOTE} The wall color and windows are estimated.`],
  [east, "w155589063", "Église Saint-Pierre", { most: 30, gain: 20, wall: STONE, windows: "none", tiled: true }, [], `${NOTE} The wall color is estimated, and the windows are left out.`],
  [coussan, "w155584649", "Chapelle Saint-Vincent", { most: 30, gain: 20, wall: STONE, windows: "none", tiled: true }, [], `${NOTE} The wall color is estimated, and the windows are left out.`],
]) { const { sections, left } = area.shape(id, how); console.log(`off by ${left.toFixed(2)} m`); save(id, name, sections, sources, notes); }
