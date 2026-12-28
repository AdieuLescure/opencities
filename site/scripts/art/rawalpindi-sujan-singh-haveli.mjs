// High-detail procedural 3D model of Sujan Singh Haveli (w782097539, 1893), Bhabra Bazaar, Rawalpindi.
// Exact 19-corner OpenStreetMap footprint with weathered red brick, molded ashlar string courses,
// protruding carved-timber jharoka balconies with recessed glazed bays, and recessed rooftop pavilion.
// Heights are estimated from the four-storey description on Wikipedia and openly licensed photos.
//   node site/scripts/art/rawalpindi-sujan-singh-haveli.mjs .cache/rawalpindi-sujan-singh-haveli.glb
import { readFileSync } from "node:fs";
import { kit } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: node site/scripts/art/rawalpindi-sujan-singh-haveli.mjs OUT.glb");

const data = JSON.parse(readFileSync(".cache/rwp-osm.json", "utf8").replace(/^\uFEFF/, ""));
const outline = data.w782097539.outline;
const clat = outline.reduce((s, p) => s + p[0], 0) / outline.length;
const clon = outline.reduce((s, p) => s + p[1], 0) / outline.length;
const cosLat = Math.cos((clat * Math.PI) / 180);
const pts = outline.map(([la, lo]) => [(lo - clon) * 111320 * cosLat, (la - clat) * 111320]);

const k = kit();
const BRICK = "brick #9e5040";
const STONE = "ashlar #d8cab3";
const WOOD = "paint #5e3d2b";
const TRIM_WOOD = "paint #7a523b";
const GLASS = "glass #384652";

// Deep-seated sandstone plinth (-3.0 m to 0.8 m)
k.prism("ashlar #bdb09a", pts, -3.0, 0.8);

// Solid slightly-inset red-brick core (ground -> 3rd floor, 0.8 m -> 10.6 m)
k.prism(BRICK, k.inset(pts, 0.15), 0.8, 10.6);

// True 3D arched windows & protruding carved-wood jharoka balconies along major edges
for (let i = 0; i < pts.length; i++) {
  const a = pts[i], b = pts[(i + 1) % pts.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 7.0) continue;
  const w = k.wall(BRICK, a, b, 0.8, 10.6);
  const bays = Math.max(1, Math.floor((len - 2.0) / 4.2));
  const step = len / (bays + 1);
  for (let j = 1; j <= bays; j++) {
    const u = j * step;
    // Lower storey arched window
    w.window(u, 1.8, 4.0, 1.5, { arch: "round", deep: 0.48, glass: GLASS, frame: STONE, hood: 0.16, hoodOf: STONE, sill: 0.16 });
    // Second storey recessed window
    w.window(u, 5.2, 7.2, 1.4, { arch: "round", deep: 0.48, glass: GLASS, frame: STONE, hood: 0.14, hoodOf: STONE, sill: 0.14 });
    // Carved dark-timber jharoka balcony projecting on 3rd floor
    w.block(WOOD, u - 1.15, u + 1.15, 7.8, 10.2, 0.85, { back: -0.05 });
    w.block(TRIM_WOOD, u - 1.28, u + 1.28, 7.6, 7.95, 0.98, { back: -0.05 });
    w.block(TRIM_WOOD, u - 1.32, u + 1.32, 10.05, 10.4, 1.05, { back: -0.05 });
  }
  w.done();
}

// Molded sandstone string courses between storeys
k.molding(STONE, pts, [[0, 4.4], [0.22, 4.6], [0.22, 4.85], [0, 4.95]]);
k.molding(STONE, pts, [[0, 7.5], [0.26, 7.7], [0.26, 7.95], [0, 8.05]]);
k.molding(STONE, pts, [[0, 10.5], [0.35, 10.8], [0.4, 11.15], [0, 11.3]]);

// 4th storey recessed brick-and-timber gallery pavilion (11.2 -> 14.5 m)
const topRing = k.inset(pts, 1.8);
k.prism(WOOD, topRing, 11.2, 13.8);
k.molding(STONE, topRing, [[0, 13.7], [0.3, 13.95], [0.3, 14.25], [0, 14.35]]);
// Recessed central courtyard rooftop cap (14.2 -> 16.4 m)
const crown = k.inset(pts, 4.8);
k.prism(BRICK, crown, 14.2, 16.0);
k.flat("ashlar #b8aa95", crown, 16.05);

k.save(out);
console.log(`Sujan Singh Haveli center for --at: "${clat.toFixed(6)}, ${clon.toFixed(6)}"`);
