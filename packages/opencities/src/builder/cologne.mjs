// Cologne's own open data: the city's aerial photos without leaning buildings, and its list of trees (Stadt Köln).
import { boxOf, fromMercator } from "./geo.mjs";
import { wallsOnly } from "./eubucco.mjs";
import { formOf } from "./lazio.mjs";
import { getJson } from "./net.mjs";
import { toGrid } from "./nrw.mjs";
import { shapeOf } from "./plants.mjs";

/** The part of the city that the map covers, as [south, west, north, east]. The photos and trees end at the city's border, a little further out. */
export const COLOGNE = [50.885, 6.87, 50.998, 7.046];
const PHOTO = "https://geoportal.stadt-koeln.de/arcgis/rest/services/luftbilder", LIST = "https://geoportal.stadt-koeln.de/wss/service/baumkataster_extern_wfs/guest";

const picture = (layer, box, size) => `${PHOTO}/${layer}/ImageServer/exportImage?${new URLSearchParams({ bbox: box.map((v) => v.toFixed(8)).join(","), bboxSR: "4326", imageSR: "4326", size: `${size},${size}`, adjustAspectRatio: "false", format: "jpg", compressionQuality: "92", interpolation: "RSP_BilinearInterpolation", f: "image" })}`;
/** The city's photo of July 12, 2022, in which no building leans, and the infrared one of 2020, which holds infrared, red and green in that order. */
export const COLOGNE_PHOTO = {
  country: "de", area: COLOGNE, leaves: true,
  at: (box, size, { infrared } = {}) => picture(infrared ? "luftbild_ir_2020" : "luftbild_2022", box, size),
  source: { name: "Stadt Köln, true orthophotos of July 12, 2022, and infrared orthophotos of 2020, edited by OpenCities", license: "Datenlizenz Deutschland Zero 2.0 (2022), CC BY 3.0 DE (2020)", url: "https://geoportal.stadt-koeln.de/arcgis/rest/services/luftbilder/luftbild_2022/ImageServer" },
};
export const COLOGNE_TREES = { name: "Stadt Köln, Baumkataster, edited by OpenCities", license: "Datenlizenz Deutschland Zero 2.0", url: "https://www.offenedaten-koeln.de/dataset/baumkataster-koeln", used: "Positions, heights and kinds of the city's own trees" };

/** One tree of the city's list. A height of 0 means that nobody measured it, so a usual one takes its place. */
export function readTree({ properties: p, geometry }, i = 0) {
  const at = geometry?.coordinates, tall = Number(p?.["Höhe_-_m"]);
  if (!at) return null;
  const [lon, lat] = fromMercator(at[0] - 500000, at[1], 9, 0.9996);
  return { lat, lon, tall: tall >= 2 && tall <= 45 ? tall : 7 + ((i * 7919) % 100) / 25, shape: shapeOf(p["Botanischer_Name"]) };
}
/** Every tree that the city looks after inside a box of [south, west, north, east]. */
export async function cologneTrees([s, w, n, e]) {
  const box = boxOf([[w, s], [e, s], [e, n], [w, n]].map(toGrid)).map(Math.round), out = [], PAGE = 10_000;
  for (let from = 0; ; from += PAGE) {
    const { features } = await getJson(`${LIST}?${new URLSearchParams({ SERVICE: "WFS", VERSION: "2.0.0", REQUEST: "GetFeature", TYPENAMES: "ms:baumkataster", BBOX: `${box.join(",")},urn:ogc:def:crs:EPSG::25832`, COUNT: PAGE, STARTINDEX: from, OUTPUTFORMAT: "application/json; subtype=geojson" })}`, { timeout: 180_000 });
    out.push(...features.map((f, i) => readTree(f, from + i)).filter(Boolean));
    if (features.length < PAGE) return out;
  }
}

/** The old town between the town hall and the river, as [south, west, north, east]. In the city's photo nearly every house there has a steep slate roof. */
const OLD_TOWN = [50.9345, 6.9585, 50.9402, 6.9640], SLATE = ["#4b4f55", "#555a60", "#5f6368", "#50545a", "#666769"];
/** The old town's houses keep their own outlines instead of being joined into blocks, with a slate roof. It is typical of the street, not measured. */
export function slate(tags, line) {
  if (!/^(yes|house|apartments|residential|retail|commercial|hotel|terrace)$/.test(tags.building ?? "") || line.length < 4) return null;
  const [lon, lat] = line[0], [s, w, n, e] = OLD_TOWN, { size, wide: narrow, full } = formOf(line);
  if (lat < s || lat > n || lon < w || lon > e || size < 35 || size > 700 || narrow < 3.5 || narrow > 24) return null;
  return { keep: true, whole: true, low: 6, high: 28, shape: full > 0.8 ? 3 : 1, rise: Math.min(7, Math.max(2.5, narrow * 0.5)), color: SLATE[Math.floor(size * 7) % SLATE.length] };
}
/** The survey's walls end at the gutter. In the old town a typical roof goes on top, elsewhere the engine decides. */
export function cologneRoof(tags, line, m) {
  const roof = tags["roof:shape"] || m < 6 || m > 26 ? null : slate(tags, line), walls = wallsOnly(tags, line, m);
  return roof ? { ...walls, rise: roof.rise, shape: roof.shape, across: 0, color: roof.color, lowered: true } : walls;
}
