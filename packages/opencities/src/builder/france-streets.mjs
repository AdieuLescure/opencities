// How wide the roadway of each French street is, from IGN's national map (BD TOPO), which measured it in aerial photos. No account is needed.
import { laid } from "./france-shift.mjs";
import { METERS } from "./geo.mjs";
import { getJson } from "./net.mjs";
import { ROADS } from "./roads.mjs";

export const WIDTHS = { name: "IGN, BD TOPO", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/bdtopo", used: "Widths of streets" };
const PAGE = 5000, CELL = 40;
/** How far from a street its record may lie, in meters, and how much its direction may differ, as a cosine. */
const NEAR = 9, ALONG = 0.85;
/** The least width of a street that cars use, in meters. */
const MIN = 3;

/** The width most of a street has, from `pieces` of `[meters long, meters wide]`. */
const usual = (pieces) => { const sums = new Map(); for (const [long, wide] of pieces) sums.set(wide, (sums.get(wide) ?? 0) + long); return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0]; };

/** Sets `across`, in meters, and `measured` on each street in `ways` that has a record beside it for at least half its length. `records` are `{ line: [[lon, lat]…], wide }`. Returns how many it found. */
export function widen(ways, records) {
  if (!records.length) return 0;
  const lat0 = records[0].line[0][1], kx = METERS * Math.cos((lat0 * Math.PI) / 180), to = (lon, lat) => [lon * kx, lat * METERS], cells = new Map();
  for (const { line, wide } of records) for (let i = 0; i + 1 < line.length; i++) {
    const a = to(...line[i]), b = to(...line[i + 1]), item = { a, b, wide };
    for (let x = Math.floor((Math.min(a[0], b[0]) - NEAR) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + NEAR) / CELL); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - NEAR) / CELL); y <= Math.floor((Math.max(a[1], b[1]) + NEAR) / CELL); y++) { const k = `${x},${y}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(item); }
  }
  let found = 0;
  for (const w of ways) {
    const line = (w.geometry ?? []).filter(Boolean).map((q) => to(q.lon, q.lat));
    if (!ROADS[w.tags?.highway] || w.tags.across || line.length < 2) continue;
    const pieces = [];
    let all = 0;
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.round(long / 8)), d = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)];
      all += long;
      for (let j = 0; j < steps; j++) {
        const t = (j + 0.5) / steps, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        let best = NEAR, wide = 0;
        for (const r of cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []) {
          const u = r.b[0] - r.a[0], v = r.b[1] - r.a[1], l = Math.hypot(u, v) || 1;
          if (Math.abs((u * d[0] + v * d[1]) / l) < ALONG) continue;
          const s = Math.max(0, Math.min(1, ((x - r.a[0]) * u + (y - r.a[1]) * v) / (l * l))), off = Math.hypot(r.a[0] + u * s - x, r.a[1] + v * s - y);
          if (off < best) [best, wide] = [off, r.wide];
        }
        if (wide) pieces.push([long / steps, wide]);
      }
    }
    if (pieces.reduce((s, q) => s + q[0], 0) < all / 2) continue;
    w.tags = { ...w.tags, across: Math.max(MIN, Math.min(20, usual(pieces))), measured: true };
    found++;
  }
  return found;
}

/** Reads the widths for a box of [south, west, north, east] and gives them to the streets in `ways`. */
export async function franceWidths(ways, [s, w, n, e], say = () => {}) {
  const records = [];
  for (let from = 0; ; from += PAGE) {
    const page = await getJson(`https://data.geopf.fr/wfs/ows?${new URLSearchParams({ SERVICE: "WFS", VERSION: "2.0.0", REQUEST: "GetFeature", TYPENAMES: "BDTOPO_V3:troncon_de_route", OUTPUTFORMAT: "application/json", SRSNAME: "EPSG:4326", SORTBY: "cleabs", COUNT: String(PAGE), STARTINDEX: String(from), BBOX: `${[s, w, n, e].map((v) => v.toFixed(6)).join(",")},urn:ogc:def:crs:EPSG::4326` })}`);
    for (const f of laid("BDTOPO_V3:troncon_de_route", page.features)) if (f.properties.largeur_de_chaussee > 0 && f.geometry?.type === "LineString") records.push({ line: f.geometry.coordinates, wide: f.properties.largeur_de_chaussee });
    if (page.features.length < PAGE) break;
  }
  say(`Streets: ${widen(ways, records)} have their measured width, from ${records.length} records.`);
}
