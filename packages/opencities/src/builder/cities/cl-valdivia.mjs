import { OPEN_HEIGHTS, openHeights } from "../openheights.mjs";
import { overturePieces } from "../overture.mjs";
import { unmapped } from "../rio.mjs";

const SHEET = "97_EPSG_32718";
const lineOf = (b) => (b.geometry ?? b.members?.filter((m) => m.role === "outer").flatMap((m) => m.geometry ?? []) ?? []).filter(Boolean).map((q) => [q.lon, q.lat]);

/** Houses that the map lacks, and a height for every building without a height or floors on the map. */
async function valdiviaRoofs(buildings, box, { say }) {
  const pieces = await overturePieces(box, say), extra = unmapped(pieces, buildings.map(lineOf).filter((l) => l.length > 3));
  const unknown = buildings.filter((b) => !(parseFloat(b.tags?.height) > 0) && !(parseFloat(b.tags?.["building:levels"]) > 0) && lineOf(b).length > 3);
  const heights = await openHeights([...unknown.map(lineOf), ...extra.map((q) => q.ring)], SHEET, say);
  let added = 0;
  unknown.forEach((b, i) => { if (heights[i]) { b.tags.height = heights[i].toFixed(1); added++; } });
  return { added, houses: extra.map((q, i) => { const m = heights[unknown.length + i]; return m ? { ...q, m } : q; }) };
}

// Valdivia, a low city between rivers and wetlands. No open laser scan covers it, so heights come from a model that reads them from satellite pictures.
export default { box: [-39.95, -73.4, -39.7, -73.1], roofs: valdiviaRoofs, hilly: true, source: OPEN_HEIGHTS };
