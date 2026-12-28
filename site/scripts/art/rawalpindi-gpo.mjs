// High-detail procedural 3D model of Rawalpindi GPO (w23637309), Saddar, Rawalpindi.
// British-era red-brick and cream-ashlar General Post Office built from the exact 12-corner
// OpenStreetMap footprint with true 3D recessed round-arch verandah bays, molded cornices,
// cream pilasters, and pitched slate roof. Heights are estimated from photos.
//   node site/scripts/art/rawalpindi-gpo.mjs .cache/rawalpindi-gpo.glb
import { readFileSync } from "node:fs";
import { kit } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: node site/scripts/art/rawalpindi-gpo.mjs OUT.glb");

const data = JSON.parse(readFileSync(".cache/rwp-osm.json", "utf8").replace(/^\uFEFF/, ""));
const outline = data.w23637309.outline;
const clat = outline.reduce((s, p) => s + p[0], 0) / outline.length;
const clon = outline.reduce((s, p) => s + p[1], 0) / outline.length;
const cosLat = Math.cos((clat * Math.PI) / 180);
const pts = outline.map(([la, lo]) => [(lo - clon) * 111320 * cosLat, (la - clat) * 111320]);

const k = kit();
const BRICK = "brick #a65947";
const STONE = "ashlar #e6dfd2";
const DARK = "ashlar #c8beac";
const SLATE = "slate #56524e";
const GLASS = "glass #354550";

// Deep-seated cream-ashlar verandah plinth (-3.0 m to 1.6 m)
k.prism(DARK, pts, -3.0, 1.6);

// Solid slightly-inset brick core behind recessed verandah walls
k.prism("brick #944d3d", k.inset(pts, 0.75), 1.6, 9.6);

// True 3D recessed round-arch colonnade windows & cream pilasters on all long facades
for (let i = 0; i < pts.length; i++) {
  const a = pts[i], b = pts[(i + 1) % pts.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 8.0) continue;
  const w = k.wall(BRICK, a, b, 1.6, 9.6);
  const bays = Math.max(1, Math.floor((len - 3.0) / 5.5));
  const step = len / (bays + 1);
  for (let j = 1; j <= bays; j++) {
    const u = j * step;
    w.window(u, 2.2, 6.0, 2.6, {
      arch: "round", deep: 0.68, steps: 2, bars: 2, rows: 1,
      glass: GLASS, frame: STONE, jamb: DARK, hood: 0.22, hoodOf: STONE, sill: 0.2
    });
    // Cream ashlar pilaster between bays
    if (j < bays) {
      w.block(STONE, u + step / 2 - 0.35, u + step / 2 + 0.35, 1.6, 9.6, 0.25);
    }
  }
  w.done();
}

// Molded cream-ashlar string course & cornice parapet (bounded inset/outset so sharp corners never spike)
const scalePoly = (ring, f) => ring.map(([x, y]) => [x * f, y * f]);
k.skin(STONE, [
  [pts, 9.4],
  [scalePoly(pts, 1.015), 9.75],
  [scalePoly(pts, 1.018), 10.3],
  [scalePoly(pts, 1.005), 10.6],
  [pts, 10.7],
], { cap: false });
k.flat(DARK, pts, 10.55);

// Upper stepped brick drum & pitched dark-slate hipped roof
const inner = scalePoly(pts, 0.84);
k.prism(BRICK, inner, 10.55, 12.2);
k.skin(STONE, [
  [inner, 12.05],
  [scalePoly(pts, 0.855), 12.3],
  [scalePoly(pts, 0.855), 12.6],
  [inner, 12.7],
], { cap: false });
k.skin(SLATE, [
  [inner, 12.6],
  [scalePoly(pts, 0.56), 15.6],
]);

k.save(out);
console.log(`Rawalpindi GPO center for --at: "${clat.toFixed(6)}, ${clon.toFixed(6)}"`);
