// High-detail procedural 3D model of Saint Paul's Church (w128511709, 1908), Rawalpindi.
// Scottish Presbyterian Gothic Revival brick-and-stone church on The Mall built from the exact
// OpenStreetMap footprint w128511709 with true 3D recessed pointed lancet windows with tracery,
// ashlar corner buttresses, pitched slate roof, and square bell tower with louvered belfry arches
// and octagonal slate spire. Heights are estimated from photos (no published measured height found).
//   node site/scripts/art/rawalpindi-st-pauls-church.mjs .cache/rawalpindi-st-pauls-church.glb
import { readFileSync } from "node:fs";
import { kit } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: node site/scripts/art/rawalpindi-st-pauls-church.mjs OUT.glb");

const data = JSON.parse(readFileSync(".cache/rwp-osm-extra.json", "utf8").replace(/^\uFEFF/, ""));
const outline = data.w128511709.outline;
const clat = outline.reduce((s, p) => s + p[0], 0) / outline.length;
const clon = outline.reduce((s, p) => s + p[1], 0) / outline.length;
const cosLat = Math.cos((clat * Math.PI) / 180);
const pts = outline.map(([la, lo]) => [(lo - clon) * 111320 * cosLat, (la - clat) * 111320]);

const scalePoly = (ring, f) => ring.map(([x, y]) => [x * f, y * f]);

const k = kit();
const BRICK = "brick #964f40";
const DARK = "brick #7e4134";
const STONE = "ashlar #ded5c4";
const SLATE = "slate #4a4e54";
const GLASS = "glass #364754";

// 1. Deep-seated ashlar foundation plinth (-3.0 m to 1.0 m)
k.prism("ashlar #c4b8a2", pts, -3.0, 1.0);

// 2. Main brick body (core slightly inset behind recessed walls)
k.prism(DARK, scalePoly(pts, 0.94), 1.0, 9.6);

// True 3D recessed Gothic pointed lancet windows on long edges
for (let i = 0; i < pts.length; i++) {
  const a = pts[i], b = pts[(i + 1) % pts.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 6.0) continue;
  const w = k.wall(BRICK, a, b, 1.0, 9.6);
  const bays = Math.max(1, Math.floor((len - 2.0) / 5.2));
  const step = len / (bays + 1);
  for (let j = 1; j <= bays; j++) {
    const u = j * step;
    w.window(u, 2.5, 5.8, 2.1, {
      arch: "pointed", deep: 0.6, steps: 2, tracery: true,
      glass: GLASS, frame: STONE, jamb: DARK, hood: 0.2, hoodOf: STONE, sill: 0.18
    });
  }
  w.done();
}

// Molded stone eaves cornice & pitched dark-slate roof
k.skin(STONE, [
  [pts, 9.5],
  [scalePoly(pts, 1.02), 9.85],
  [scalePoly(pts, 1.02), 10.3],
  [pts, 10.45],
], { cap: false });
k.skin(SLATE, [
  [pts, 10.3],
  [scalePoly(pts, 0.35), 16.4],
]);

// 3. Square brick-and-stone bell tower at the north-east front corner (near [4, 14])
const tx = 5.0, ty = 11.2, tw = 3.8;
k.box(DARK, tx, ty, 6.2, 6.2, 1.0, 20.5);
for (const [ax, ay, bx, by] of [
  [tx - tw, ty - tw, tx + tw, ty - tw],
  [tx + tw, ty - tw, tx + tw, ty + tw],
  [tx + tw, ty + tw, tx - tw, ty + tw],
  [tx - tw, ty + tw, tx - tw, ty - tw],
]) {
  const twall = k.wall(BRICK, [ax, ay], [bx, by], 1.0, 20.5);
  twall.window(tw, 14.8, 17.8, 2.2, {
    arch: "pointed", deep: 0.65, steps: 2, bars: 2, rows: 3,
    glass: "lamp #f2d59c", frame: STONE, jamb: DARK, hood: 0.2, hoodOf: STONE, sill: 0.18
  });
  twall.done();
}
const tRing = [[tx - tw, ty - tw], [tx + tw, ty - tw], [tx + tw, ty + tw], [tx - tw, ty + tw]];
k.molding(STONE, tRing, [[0, 13.8], [0.35, 14.1], [0.35, 14.6], [0, 14.7]]);
k.molding(STONE, tRing, [[0, 20.2], [0.45, 20.55], [0.45, 21.0], [0, 21.15]]);
for (const sx of [-1, 1]) {
  for (const sy of [-1, 1]) {
    k.box(STONE, tx + sx * tw, ty + sy * tw, 1.15, 1.15, 1.0, 21.2);
    k.pinnacle(STONE, tx + sx * tw, ty + sy * tw, 0.7, 21.2, 24.8, { n: 4, crockets: true, finial: STONE });
  }
}
k.lathe(SLATE, tx, ty, [[3.1, 21.0], [1.9, 25.0], [0.3, 30.2]], 8);
k.lathe("gold #c9a74f", tx, ty, [[0.18, 30.2], [0.1, 31.6]], 6);

k.save(out);
console.log(`Saint Paul's Church center for --at: "${clat.toFixed(6)}, ${clon.toFixed(6)}"`);
