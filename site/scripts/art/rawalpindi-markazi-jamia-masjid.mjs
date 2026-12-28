// High-detail procedural 3D model of Markazi Jamia Masjid (w23494272, 1902), Rawalpindi.
// Mughal-revival red-brick and white-marble congregational mosque built from the exact
// OpenStreetMap footprint w23494272 with true 3D recessed pointed-arch facade bays, molded
// cornices, three white-marble bulbous domes with gold finials, and four octagonal corner
// minarets with chhatri cupolas and warm balcony light rings.
// Heights are estimated from Wikimedia Commons photos (no published measured height found).
//   node site/scripts/art/rawalpindi-markazi-jamia-masjid.mjs .cache/rawalpindi-markazi-jamia-masjid.glb
import { readFileSync } from "node:fs";
import { kit } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: node site/scripts/art/rawalpindi-markazi-jamia-masjid.mjs OUT.glb");

const data = JSON.parse(readFileSync(".cache/rwp-osm-extra.json", "utf8").replace(/^\uFEFF/, ""));
const outline = data.w23494272.outline;
const clat = outline.reduce((s, p) => s + p[0], 0) / outline.length;
const clon = outline.reduce((s, p) => s + p[1], 0) / outline.length;
const cosLat = Math.cos((clat * Math.PI) / 180);
const pts = outline.map(([la, lo]) => [(lo - clon) * 111320 * cosLat, (la - clat) * 111320]);

const scalePoly = (ring, f) => ring.map(([x, y]) => [x * f, y * f]);

const k = kit();
const BRICK = "brick #a24e3e";
const DARK_BRICK = "brick #8a4134";
const MARBLE = "ashlar #eeeae0";
const TRIM = "ashlar #dfd9cc";
const GLASS = "glass #354754";
const GOLD = "gold #d1a94a";

// 1. Deep-seated courtyard plinth (-3.0 m to 1.2 m)
k.prism("ashlar #c8bfb0", pts, -3.0, 1.2);
// Raised marble courtyard floor cap
k.prism(TRIM, scalePoly(pts, 0.995), 1.2, 1.5);

// 2. Main prayer hall on the west half (x: -36 .. -10, y: -28 .. +28)
const hx0 = -36, hx1 = -10, hy0 = -28, hy1 = 28;
const hallRing = [[hx0, hy0], [hx1, hy0], [hx1, hy1], [hx0, hy1]];
k.prism(DARK_BRICK, [[hx0 + 0.9, hy0 + 0.9], [hx1 - 0.9, hy0 + 0.9], [hx1 - 0.9, hy1 - 0.9], [hx0 + 0.9, hy1 - 0.9]], 1.5, 11.4);
// Side & back walls
k.prism(BRICK, [[hx0, hy0], [hx1, hy0], [hx1, hy0 + 1.0], [hx0, hy0 + 1.0]], 1.5, 11.4);
k.prism(BRICK, [[hx0, hy1 - 1.0], [hx1, hy1 - 1.0], [hx1, hy1], [hx0, hy1]], 1.5, 11.4);
k.prism(BRICK, [[hx0, hy0], [hx0 + 1.0, hy0], [hx0 + 1.0, hy1], [hx0, hy1]], 1.5, 11.4);

// East prayer-hall facade facing courtyard with TRUE 3D recessed triple pointed arches
const eastWall = k.wall(BRICK, [hx1, hy0], [hx1, hy1], 1.5, 11.4);
for (const [u, w, sp] of [[12, 5.2, 5.8], [20, 5.6, 6.2], [28, 7.8, 7.2], [36, 5.6, 6.2], [44, 5.2, 5.8]]) {
  eastWall.window(u, 1.6, sp, w, {
    arch: "pointed", deep: 0.85, steps: 2, bars: 2, rows: 1,
    glass: GLASS, frame: MARBLE, jamb: TRIM, hood: 0.24, hoodOf: MARBLE, sill: 0.2
  });
}
eastWall.done();

// Molded white-marble cornice parapet around prayer hall
k.skin(MARBLE, [
  [hallRing, 11.2],
  [scalePoly(hallRing.map(([x, y]) => [x + 23, y]), 1.018).map(([x, y]) => [x - 23, y]), 11.6],
  [scalePoly(hallRing.map(([x, y]) => [x + 23, y]), 1.018).map(([x, y]) => [x - 23, y]), 12.4],
  [hallRing, 12.55],
], { cap: false });
k.flat(TRIM, hallRing, 12.45);

// Central raised pishtaq frame behind main dome
k.box(MARBLE, hx1 - 1.2, 0, 2.8, 13.5, 12.4, 15.2);
k.box(TRIM, hx1 - 1.2, 0, 3.2, 14.1, 15.2, 15.8);

// 3. Three iconic white-marble bulbous Mughal domes with gold finials
const dome = (cx, cy, r, h, baseZ = 12.45) => {
  k.lathe(TRIM, cx, cy, [[r * 0.92, baseZ], [r * 0.92, baseZ + 2.2], [r * 0.97, baseZ + 2.5]], 20);
  k.lathe(MARBLE, cx, cy, [
    [r * 0.93, baseZ + 2.5],
    [r * 1.06, baseZ + h * 0.34],
    [r * 1.02, baseZ + h * 0.56],
    [r * 0.72, baseZ + h * 0.78],
    [r * 0.28, baseZ + h * 0.92],
    [0.12, baseZ + h],
  ], 20);
  k.lathe(GOLD, cx, cy, [[0.22, baseZ + h], [0.14, baseZ + h + 1.8], [0.45, baseZ + h + 2.4], [0.1, baseZ + h + 3.4]], 8);
};
dome(-23, 0, 7.6, 11.4);      // Central main dome (~27 m total with finial)
dome(-23, -17.5, 4.8, 7.4);   // South dome
dome(-23, 17.5, 4.8, 7.4);    // North dome

// 4. Four slender octagonal red-brick & marble corner minarets with chhatri cupolas & warm lamp rings
for (const [mx, my] of [[-37.5, -29.5], [-37.5, 29.5], [-8.5, -29.5], [-8.5, 29.5]]) {
  k.lathe(TRIM, mx, my, [[2.3, 1.2], [2.3, 4.0], [1.95, 4.8]], 8);
  k.lathe(BRICK, mx, my, [[1.85, 4.8], [1.55, 19.5]], 8);
  // Lower balcony with warm glow ring
  k.lathe(MARBLE, mx, my, [[1.55, 19.0], [2.35, 19.8], [2.35, 21.0], [1.45, 21.0]], 8);
  k.lathe("lamp #f5dfb0", mx, my, [[1.6, 19.3], [2.0, 19.8], [1.6, 19.9]], 8);
  // Upper shaft
  k.lathe(MARBLE, mx, my, [[1.42, 21.0], [1.22, 26.5]], 8);
  // Chhatri cupola dome + gold finial
  k.lathe(MARBLE, mx, my, [[1.65, 26.5], [1.65, 28.0], [1.25, 29.4], [0.18, 30.6]], 8);
  k.lathe(GOLD, mx, my, [[0.18, 30.6], [0.1, 32.0]], 8);
}

// Low white-marble courtyard wall along perimeter
for (const [a, b] of [[[-8, -32], [2, -32]], [[-8, 30], [12, 28]]]) {
  k.bar(MARBLE, [...a, 2.8], [...b, 2.8], 1.2, 2.6);
}

k.save(out);
console.log(`Markazi Jamia Masjid center for --at: "${clat.toFixed(6)}, ${clon.toFixed(6)}"`);
