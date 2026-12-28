// High-detail procedural 3D model of Christ Church (w230171999, 1852), Rawalpindi.
// Cruciform red-brick Gothic Revival garrison church with ashlar stone buttresses, true 3D recessed
// pointed lancet windows with tracery, rose window on the west gable, molded string courses,
// dark slate pitched roofs, bell tower with louvered Gothic belfry arches, crocket corner pinnacles,
// and slender octagonal slate spire. Heights are estimated from photos (no published measured height found).
//   node site/scripts/art/rawalpindi-christ-church.mjs .cache/rawalpindi-christ-church.glb
import { readFileSync } from "node:fs";
import { kit } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: node site/scripts/art/rawalpindi-christ-church.mjs OUT.glb");

const data = JSON.parse(readFileSync(".cache/rwp-osm.json", "utf8").replace(/^\uFEFF/, ""));
const outline = data.w230171999.outline;
const clat = outline.reduce((s, p) => s + p[0], 0) / outline.length;
const clon = outline.reduce((s, p) => s + p[1], 0) / outline.length;
const cosLat = Math.cos((clat * Math.PI) / 180);
const pts = outline.map(([la, lo]) => [(lo - clon) * 111320 * cosLat, (la - clat) * 111320]);

const k = kit();
const BRICK = "brick #9c5242";
const DARK_BRICK = "brick #864436";
const STONE = "ashlar #ddd3c0";
const SLATE = "slate #464a50";
const GLASS = "glass #384958";

// 1. Deep-seated ashlar foundation plinth (-3.5 m to 1.0 m)
k.prism("ashlar #c4b8a2", pts, -3.5, 1.0);

// 2. Cruciform red-brick body (core slightly inset so recessed windows render cleanly)
k.prism(DARK_BRICK, k.inset(pts, 0.85), 1.0, 10.2);

// True 3D recessed Gothic walls on the outer nave perimeter
const naveSouth = k.wall(BRICK, [-26.3, -5.4], [-3.4, -4.9], 1.0, 10.3);
for (const u of [4.2, 10.2, 16.2]) {
  naveSouth.window(u, 2.8, 6.2, 2.4, {
    arch: "pointed", deep: 0.65, steps: 2, tracery: true,
    glass: GLASS, frame: STONE, jamb: DARK_BRICK, hood: 0.22, hoodOf: STONE, sill: 0.2
  });
}
naveSouth.done();

const naveNorth = k.wall(BRICK, [-3.4, 6.7], [-26.5, 6.3], 1.0, 10.3);
for (const u of [6.5, 12.5, 18.5]) {
  naveNorth.window(u, 2.8, 6.2, 2.4, {
    arch: "pointed", deep: 0.65, steps: 2, tracery: true,
    glass: GLASS, frame: STONE, jamb: DARK_BRICK, hood: 0.22, hoodOf: STONE, sill: 0.2
  });
}
naveNorth.done();

// West front entrance gable with Gothic doorway + rose window
const westFront = k.wall(BRICK, [-26.5, 6.3], [-26.3, -5.4], 1.0, 10.3, {
  top: (u) => 10.3 + (1 - Math.abs(u - 5.85) / 5.85) * 7.8
});
westFront.window(5.85, 1.0, 4.4, 3.0, {
  arch: "pointed", deep: 0.8, steps: 3, bars: 2,
  glass: "paint #4a372a", frame: STONE, jamb: STONE, hood: 0.28, hoodOf: STONE
});
westFront.rose(5.85, 11.2, 1.9, { deep: 0.45, glass: "lamp #f2d599", frame: STONE, spokes: 8, hood: 0.24, bar: 0.11, n: 20 });
westFront.done();

// Transepts & east chancel brick walls with cornice molding
k.prism(BRICK, [[-4.0, -15.9], [7.7, -16.2], [7.7, -4.8], [-4.0, -4.8]], 1.0, 10.2);
k.prism(BRICK, [[-3.4, 6.6], [8.5, 6.6], [8.5, 17.7], [-3.4, 17.7]], 1.0, 10.2);
k.prism(BRICK, [[7.4, -6.5], [17.4, -6.1], [17.4, 3.3], [7.4, 3.3]], 1.0, 10.2);

// Stepped ashlar eaves cornice around entire cruciform outline
k.molding(STONE, pts, [[0, 10.1], [0.32, 10.4], [0.38, 10.8], [0.15, 11.0], [0, 11.05]]);

// Stepped stone buttresses along nave sides
for (const x of [-23.5, -17.5, -11.5, -5.5]) {
  k.box(STONE, x, -5.65, 0.95, 1.15, 1.0, 7.6);
  k.box(STONE, x, -5.55, 0.95, 0.8, 7.6, 9.8);
  k.box(STONE, x, 6.9, 0.95, 1.15, 1.0, 7.6);
  k.box(STONE, x, 6.8, 0.95, 0.8, 7.6, 9.8);
}

// 3. Steep pitched dark slate roofs meeting over the crossing
k.skin(SLATE, [
  [[[-26.6, -5.7], [17.5, -5.7], [17.5, 6.4], [-26.6, 6.4]], 10.9],
  [[[-25.9, 0.1], [16.8, 0.1], [16.8, 0.7], [-25.9, 0.7]], 18.2],
]);
k.skin(SLATE, [
  [[[-4.0, -16.2], [8.7, -16.2], [8.7, 17.8], [-4.0, 17.8]], 10.9],
  [[[2.0, -15.5], [2.7, -15.5], [2.7, 17.1], [2.0, 17.1]], 18.0],
]);

// 4. Tall square Gothic bell tower at crossing (x=2.4, y=0.4) with real recessed belfry arches
const tx = 2.4, ty = 0.4, tw = 4.6;
k.box(DARK_BRICK, tx, ty, 7.8, 7.8, 1.0, 23.0);
for (const [ax, ay, bx, by] of [
  [tx - tw, ty - tw, tx + tw, ty - tw],
  [tx + tw, ty - tw, tx + tw, ty + tw],
  [tx + tw, ty + tw, tx - tw, ty + tw],
  [tx - tw, ty + tw, tx - tw, ty - tw],
]) {
  const twall = k.wall(BRICK, [ax, ay], [bx, by], 1.0, 23.0);
  twall.window(tw, 17.0, 20.1, 2.8, {
    arch: "pointed", deep: 0.75, steps: 2, bars: 2, rows: 3,
    glass: "lamp #f2d59c", frame: STONE, jamb: DARK_BRICK, hood: 0.24, hoodOf: STONE, sill: 0.22
  });
  twall.done();
}
// Molded sandstone string courses around tower
const tRing = [[tx - tw, ty - tw], [tx + tw, ty - tw], [tx + tw, ty + tw], [tx - tw, ty + tw]];
k.molding(STONE, tRing, [[0, 15.6], [0.4, 15.9], [0.4, 16.45], [0, 16.6]]);
k.molding(STONE, tRing, [[0, 22.6], [0.55, 22.95], [0.6, 23.5], [0.15, 23.75], [0, 23.85]]);

// Four corner stone buttresses + Gothic crocket pinnacles
for (const sx of [-1, 1]) {
  for (const sy of [-1, 1]) {
    k.box(STONE, tx + sx * tw, ty + sy * tw, 1.45, 1.45, 1.0, 23.8);
    k.pinnacle(STONE, tx + sx * tw, ty + sy * tw, 0.85, 23.8, 28.6, { n: 4, crockets: true, finial: STONE });
  }
}

// Slender octagonal dark-slate spire + gold cross finial (~37 m)
k.lathe(SLATE, tx, ty, [[3.85, 23.6], [2.4, 28.8], [0.4, 35.6]], 8);
k.lathe("gold #c9a74f", tx, ty, [[0.22, 35.6], [0.12, 37.2]], 6);

k.save(out);
console.log(`Christ Church center for --at: "${clat.toFixed(6)}, ${clon.toFixed(6)}"`);
