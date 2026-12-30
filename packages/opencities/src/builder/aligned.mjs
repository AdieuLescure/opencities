// Lays the open map over a more exact national one, for a city that says so with `align`. Every command then gets the same shift, because `net.mjs` applies it to each answer.
import { layOnScan } from "./france-shift.mjs";
import { moveWith } from "./net.mjs";

/** Works out the shift around a place before anything else is read. Without `align` in the city's own file it only forgets the last place. */
export async function alignFor({ center, reach }, extract, say) {
  moveWith(null);
  layOnScan(null);
  const { alignsIn } = await import("./records.mjs"), align = alignsIn(center);
  if (!align) return;
  const { project } = await import("./geo.mjs"), p = project(center), k = reach * 2.2, a = p.from([-k, -k]), b = p.from([k, k]), box = [a.lat, a.lon, b.lat, b.lon], filters = ['way["building"]', 'relation["building"]', 'way["building:part"]', 'relation["building:part"]', 'way["highway"]'];
  const elements = extract ? (await import("./extract.mjs")).readExtract(extract, [filters], box)[0]
    : await (await import("./net.mjs")).overpass(`[out:json][timeout:180][maxsize:1000000000];(${filters.map((f) => `${f}(${box.map((n) => n.toFixed(5)).join(",")});`).join("")});out body geom;`);
  moveWith(await align(elements, center, box, say));
}
