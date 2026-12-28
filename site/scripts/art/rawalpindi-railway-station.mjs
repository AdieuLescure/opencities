// High-detail procedural 3D model of Rawalpindi Railway Station (w810454622, 1881), Saddar, Rawalpindi.
// Uses OpenStreetMap footprint w810454622 and openly licensed architectural photos:
// ashlar yellow-sandstone masonry, true recessed pointed-arch verandah colonnades with stepped jambs,
// molded cornices, triple grand entrance arches, spoked rose clock medallion, octagonal corner turrets
// with chhatri domes and gold finials, and ribbed metal trackside platform canopy.
// Heights are estimated from photos (no published measured height found).
//   node site/scripts/art/rawalpindi-railway-station.mjs .cache/rawalpindi-railway-station.glb
import { readFileSync } from "node:fs";
import { kit } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: node site/scripts/art/rawalpindi-railway-station.mjs OUT.glb");

const data = JSON.parse(readFileSync(".cache/rwp-osm.json", "utf8").replace(/^\uFEFF/, ""));
const outline = data.w810454622.outline;
const clat = outline.reduce((s, p) => s + p[0], 0) / outline.length;
const clon = outline.reduce((s, p) => s + p[1], 0) / outline.length;
const cosLat = Math.cos((clat * Math.PI) / 180);
const pts = outline.map(([la, lo]) => [(lo - clon) * 111320 * cosLat, (la - clat) * 111320]);

const dx = pts[2][0] - pts[1][0], dy = pts[2][1] - pts[1][1];
const len = Math.hypot(dx, dy);
const ex = dx / len, ey = dy / len;
const nx = -ey, ny = ex;
const midX = (pts[1][0] + pts[2][0]) / 2;
const midY = (pts[1][1] + pts[2][1]) / 2;

const k = kit();
// Transform local (u along frontage, v toward track side) -> [east, north]
const P = (u, v) => [midX + u * ex + v * nx, midY + u * ey + v * ny];
const R = (ring) => ring.map(([u, v]) => P(u, v));

const halfL = len / 2;
const mainD = 22.5;
const SAND = "ashlar #d8c08f";
const TRIM = "ashlar #e5d1a6";
const DARK = "ashlar #b89d6b";
const SLATE = "slate #5c5a57";
const GLASS = "glass #2e404d";

// 1. Deep-seated exact OSM sandstone plinth (-3.5 m to 1.2 m)
k.prism("ashlar #b59d70", pts, -3.5, 1.2);

// 2. Main long Victorian sandstone wings (solid core slightly behind front wall so real holes show cleanly)
k.prism("ashlar #ccb382", R([[-halfL + 1.8, -mainD + 1.1], [halfL - 1.8, -mainD + 1.1], [halfL - 1.8, -1.1], [-halfL + 1.8, -1.1]]), 1.2, 8.6);
// Back & side wing walls
k.prism(SAND, R([[-halfL + 1, -mainD], [-halfL + 1.9, -mainD], [-halfL + 1.9, 0], [-halfL + 1, 0]]), 1.2, 8.6);
k.prism(SAND, R([[halfL - 1.9, -mainD], [halfL - 1, -mainD], [halfL - 1, 0], [halfL - 1.9, 0]]), 1.2, 8.6);

// True 3D recessed pointed-arch colonnade along south forecourt facade (left -> right seen from outside)
const southWing = k.wall(SAND, P(-halfL + 1, -mainD), P(halfL - 1, -mainD), 1.2, 8.8);
const bayStep = 9.5;
for (let u = -halfL + 11; u <= halfL - 11; u += bayStep) {
  if (Math.abs(u) < 22) continue;
  const localU = u - (-halfL + 1);
  southWing.window(localU, 1.5, 5.2, 5.2, {
    arch: "pointed", deep: 0.9, steps: 2, bars: 3, rows: 2,
    glass: GLASS, frame: TRIM, jamb: DARK, hood: 0.26, hoodOf: TRIM, hoodWide: 0.22, sill: 0.24, parts: 10
  });
}
southWing.done();

// True 3D recessed pointed-arch openings along north trackside wall
const northWing = k.wall(SAND, P(halfL - 1, 0), P(-halfL + 1, 0), 1.2, 8.8);
for (let u = -halfL + 14; u <= halfL - 14; u += 12) {
  if (Math.abs(u) < 22) continue;
  const localU = (halfL - 1) - u;
  northWing.window(localU, 1.8, 5.0, 4.4, {
    arch: "round", deep: 0.75, steps: 2, bars: 2, rows: 1,
    glass: GLASS, frame: TRIM, jamb: DARK, hood: 0.2, hoodOf: TRIM, sill: 0.2, parts: 8
  });
}
northWing.done();

// Molded sandstone cornice & parapet along wings
k.molding(DARK, R([[-halfL + 0.8, -mainD], [halfL - 0.8, -mainD], [halfL - 0.8, 0], [-halfL + 0.8, 0]]), [
  [0, 8.6], [0.45, 8.9], [0.55, 9.3], [0.25, 9.65], [0, 9.75]
]);
k.prism(SLATE, R([[-halfL + 1.0, -mainD + 0.4], [halfL - 1.0, -mainD + 0.4], [halfL - 1.0, -0.4], [-halfL + 1.0, -0.4]]), 9.55, 9.9);
k.skin(SLATE, [
  [R([[-halfL + 1.2, -mainD + 0.6], [halfL - 1.2, -mainD + 0.6], [halfL - 1.2, -0.6], [-halfL + 1.2, -0.6]]), 9.9],
  [R([[-halfL + 4.5, -mainD / 2 - 1.4], [halfL - 4.5, -mainD / 2 - 1.4], [halfL - 4.5, -mainD / 2 + 1.4], [-halfL + 4.5, -mainD / 2 + 1.4]]), 12.6],
]);

// Ribbed metal platform canopy on track side (v = 0 -> +7.6)
k.prism("metal #6c6a66", R([[-halfL + 4, 0], [halfL - 4, 0], [halfL - 4, 7.6], [-halfL + 4, 7.6]]), 5.2, 5.7);
k.prism("metal #807d78", R([[-halfL + 4, 0], [halfL - 4, 0], [halfL - 4, 7.9], [-halfL + 4, 7.9]]), 5.7, 5.95);
for (let u = -halfL + 10; u <= halfL - 10; u += 14) {
  k.prism("metal #4c4a47", R([[u - 0.35, 6.2], [u + 0.35, 6.2], [u + 0.35, 6.9], [u - 0.35, 6.9]]), 0.6, 5.3);
}

// 3. Grand central Indo-Saracenic entrance pavilion (u: -20.5..+20.5, v: -mainD-3.6 .. +1.5)
const pvW = 20.5, pvS = -mainD - 3.6, pvN = 1.5;
const pvRing = R([[-pvW, pvS], [pvW, pvS], [pvW, pvN], [-pvW, pvN]]);
k.prism("ashlar #d1b785", R([[-pvW + 1.3, pvS + 1.3], [pvW - 1.3, pvS + 1.3], [pvW - 1.3, pvN - 1.3], [-pvW + 1.3, pvN - 1.3]]), 1.2, 13.4);
// Side & back walls of pavilion
k.prism(TRIM, R([[-pvW, pvS], [-pvW + 1.4, pvS], [-pvW + 1.4, pvN], [-pvW, pvN]]), 1.2, 13.4);
k.prism(TRIM, R([[pvW - 1.4, pvS], [pvW, pvS], [pvW, pvN], [pvW - 1.4, pvN]]), 1.2, 13.4);
k.prism(TRIM, R([[-pvW, pvN - 1.4], [pvW, pvN - 1.4], [pvW, pvN], [-pvW, pvN]]), 1.2, 13.4);

// Front pavilion wall with TRUE 3D recessed triple pointed grand entrance arches + glowing depth
const pvFront = k.wall("ashlar #dec898", P(-pvW, pvS), P(pvW, pvS), 1.2, 13.4);
for (const [au, aw, sp] of [[-11.5, 6.4, 6.2], [0, 8.6, 7.6], [11.5, 6.4, 6.2]]) {
  pvFront.window(au + pvW, 1.3, sp, aw, {
    arch: "pointed", deep: 1.2, steps: 2, bars: 3, rows: 2,
    glass: GLASS, frame: TRIM, jamb: DARK, hood: 0.34, hoodOf: TRIM, hoodWide: 0.28, sill: 0.2, parts: 12
  });
}
pvFront.done();
// Stepped cornice molding around central pavilion
k.molding(DARK, pvRing, [
  [0, 13.3], [0.55, 13.65], [0.7, 14.25], [0.4, 14.7], [0, 14.85]
]);
k.flat("ashlar #b8a074", pvRing, 14.75);

// Central clock/gable tower with real spoked 3D rose clock face
const ctS = pvS + 2.6, ctN = pvN - 2.6;
const ctRing = R([[-9.8, ctS], [9.8, ctS], [9.8, ctN], [-9.8, ctN]]);
k.prism("ashlar #dbc493", R([[-8.8, ctS + 1.0], [8.8, ctS + 1.0], [8.8, ctN - 1.0], [-8.8, ctN - 1.0]]), 14.7, 18.4);
k.prism("ashlar #e2cc9f", R([[-9.8, ctS], [-8.7, ctS], [-8.7, ctN], [-9.8, ctN]]), 14.7, 18.4);
k.prism("ashlar #e2cc9f", R([[8.7, ctS], [9.8, ctS], [9.8, ctN], [8.7, ctN]]), 14.7, 18.4);
k.prism("ashlar #e2cc9f", R([[-9.8, ctN - 1.1], [9.8, ctN - 1.1], [9.8, ctN], [-9.8, ctN]]), 14.7, 18.4);

const ctFront = k.wall("ashlar #e2cc9f", P(-9.8, ctS), P(9.8, ctS), 14.7, 18.4);
ctFront.rose(9.8, 16.55, 1.5, { deep: 0.45, glass: "lamp #f7e4b8", frame: DARK, spokes: 12, hood: 0.24, bar: 0.12, n: 24 });
ctFront.done();
k.molding(DARK, ctRing, [[0, 18.3], [0.5, 18.65], [0.6, 19.1], [0.2, 19.35], [0, 19.45]]);
k.skin(SLATE, [
  [R([[-9.6, ctS + 0.2], [9.6, ctS + 0.2], [9.6, ctN - 0.2], [-9.6, ctN - 0.2]]), 19.3],
  [R([[-2.6, (ctS + ctN) / 2 - 2.6], [2.6, (ctS + ctN) / 2 - 2.6], [2.6, (ctS + ctN) / 2 + 2.6], [-2.6, (ctS + ctN) / 2 + 2.6]]), 22.0],
]);

// Four ornamental octagonal ashlar turrets with chhatri domes & gold finials
for (const [tu, tv] of [[-pvW, pvS], [pvW, pvS], [-pvW, pvN], [pvW, pvN]]) {
  const [tx, ty] = P(tu, tv);
  k.lathe(DARK, tx, ty, [[2.45, 1.2], [2.35, 14.6], [2.75, 15.2], [2.25, 15.7]], 8);
  k.lathe(TRIM, tx, ty, [[2.15, 15.7], [2.15, 18.6], [2.65, 19.1], [2.0, 19.6], [1.2, 21.0], [0.25, 21.8]], 8);
  k.lathe("gold #cfa84c", tx, ty, [[0.26, 21.8], [0.16, 23.2]], 8);
}

// End-wing corner pavilions with cornice moldings & slate hipped roofs
for (const side of [-1, 1]) {
  const eu = side * (halfL - 6.5);
  const eRing = R([[eu - 6.0, -mainD - 1.2], [eu + 6.0, -mainD - 1.2], [eu + 6.0, 0.8], [eu - 6.0, 0.8]]);
  k.prism("ashlar #dfc999", eRing, 1.2, 11.4);
  k.molding(DARK, eRing, [[0, 11.3], [0.45, 11.65], [0.55, 12.15], [0.18, 12.45], [0, 12.5]]);
  k.skin(SLATE, [
    [R([[eu - 5.9, -mainD - 1.1], [eu + 5.9, -mainD - 1.1], [eu + 5.9, 0.7], [eu - 5.9, 0.7]]), 12.4],
    [R([[eu - 0.8, -mainD / 2 - 1.0], [eu + 0.8, -mainD / 2 - 1.0], [eu + 0.8, -mainD / 2 + 1.0], [eu - 0.8, -mainD / 2 + 1.0]]), 14.8],
  ]);
}

k.save(out);
console.log(`Rawalpindi Railway Station center for --at: "${clat.toFixed(6)}, ${clon.toFixed(6)}"`);
