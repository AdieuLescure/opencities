// Writes the shape of Titanic Belfast: four silver bows as high as the Titanic's own, leaning out around a glass hall. The corners and roofs come from Northern Ireland's laser scan of the coast in 2021. Run it with `node site/scripts/art/titanic-belfast.mjs`.
import { mkdirSync, writeFileSync } from "node:fs";

const at = [54.60813, -5.90993], GROUND = 4.13, KY = 111320, KX = KY * Math.cos((at[0] * Math.PI) / 180), SLICES = 16, SILVER = "#c6ccd0";
const spot = ([x, y]) => [at[0] + y / KY, at[1] + x / KX].map((v) => Math.round(v * 1e7) / 1e7), round = (v) => Math.round(v * 100) / 100;
/** Corners in meters east and north of the middle, with the roof's height above the sea and how far the wall leans out over its foot. */
const BOWS = [
  [[-24.6, 42, 36.7, 7.5], [2.7, 28.4, 33.5, 2], [1.4, 19.3, 32.6, 0], [-19.3, 6.6, 32.7, 0], [-27.1, 9.3, 33.5, 2]],
  [[17.2, 22.8, 33.5, 2], [42.1, 18.3, 36.3, 7.5], [24.4, -6.3, 33.3, 2], [18.8, -5.4, 32.7, 0], [13.3, 15.7, 32.8, 0]],
  [[22, -13.3, 33.9, 2], [15.5, -42.2, 35.7, 7.5], [-7.1, -26.7, 33.3, 2], [6.1, -17.7, 33.4, 0], [18, -11.5, 33.5, 0]],
  [[-21.6, -1, 35, 2], [-38.3, -25.3, 36.4, 7.5], [-14.1, -29, 32.9, 2], [-11.4, -22, 32.8, 0], [-19.3, -2.5, 34.6, 0]],
];
const sections = [];
for (const bow of BOWS) {
  const tops = bow.map(([, , h]) => h - GROUND), low = Math.min(...tops), high = Math.max(...tops), tip = bow[tops.indexOf(high)], far = Math.hypot(tip[0], tip[1]);
  for (let i = 0; i < SLICES; i++) {
    const last = i === SLICES - 1, lean = 1 - (i + 0.5) / SLICES, base = (i / SLICES) * low, top = last ? high : ((i + 1) / SLICES) * low;
    const outline = bow.map(([x, y, , out]) => { const d = Math.hypot(x, y); return spot([x - (x / d) * out * lean, y - (y / d) * out * lean]); });
    sections.push({ outline, ...(i && { base: round(base) }), top: round(top), ...(last && { roof: "slope", roofHeight: round(high - low), slopeToward: Math.round(((Math.atan2(-tip[0] / far, -tip[1] / far) * 180) / Math.PI + 360) % 360), roofColor: "#a9b0b5" }), wall: SILVER, windows: "none" });
  }
}
// The glass hall between them, whose roof rises toward the river.
sections.push({ outline: [[9.3, 24.9], [20.2, -11.5], [-9.3, -27.1], [-22.2, 4.4]].map(spot), top: 39.4, roof: "slope", roofHeight: 7.1, slopeToward: 200, wall: "#5d7480", roofColor: "#7d8a92", windows: "glass" });

const folder = new URL("../../../places/gb/belfast/buildings/", import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL("w399604756.json", folder), `${JSON.stringify({
  id: "w399604756", name: "Titanic Belfast", by: "jasoncartwright",
  facts: { height: { value: 38.5, source: "https://en.wikipedia.org/wiki/Titanic_Belfast", checked: "2026-12-27" } },
  shapeSources: ["https://www.arcgis.com/home/item.html?id=a8cc7cc1603443139e41b9c6ef5b67f1"],
  notes: "The corners and the heights of the roofs come from the 2021 NI 3D Coastal Survey, whose highest point is 39.4 m above the ground. How far the bows lean out was read from the same points. Each bow is drawn in 16 steps, and the colors are estimated.",
  sections,
}, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, "[$1, $2]")}\n`);
console.log(`${sections.length} sections`);
