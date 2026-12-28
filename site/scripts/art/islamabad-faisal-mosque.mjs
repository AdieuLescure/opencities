// Procedural 3D model of Faisal Mosque (r12715128), Islamabad.
// Based on OpenStreetMap footprint (r12715128), Vedat Dalokay's published 90 m minaret height,
// and openly licensed photos (four slender Turkish pencil minarets, eight-sided folded concrete tent hall,
// glazed triangular facades, and elevated marble courtyard podium).
//   node site/scripts/art/islamabad-faisal-mosque.mjs .cache/faisal-mosque.glb
import { readFileSync } from "node:fs";
import { kit, gon } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Usage: node site/scripts/art/islamabad-faisal-mosque.mjs OUT.glb");

const data = JSON.parse(readFileSync(".cache/isb-osm.json", "utf8").replace(/^\uFEFF/, ""));
const scene = JSON.parse(readFileSync("places/pk/islamabad/scene.json", "utf8"));
const place = JSON.parse(readFileSync("places/pk/islamabad/place.json", "utf8"));
const [plat, plon] = place.center;
const cosLat = Math.cos((plat * Math.PI) / 180);

// Minaret-square center and exact basis from scene.parts (0.5 m/unit)
const fp = scene.parts.filter((p) => p.includes("r12715128"));
const rawM = fp
  .filter((p) => p[0] / 2 === 90)
  .map((p) => {
    let sx = 0, sz = 0, n = 0;
    for (let i = 10; i < p.length; i += 2) { sx += p[i]; sz += p[i + 1]; n++; }
    return [sx / n * 0.5, sz / n * 0.5];
  });
const mcx = rawM.reduce((s, q) => s + q[0], 0) / 4;
const mcz = rawM.reduce((s, q) => s + q[1], 0) / 4;
const sm = [...rawM].sort((a, b) => Math.atan2(a[1] - mcz, a[0] - mcx) - Math.atan2(b[1] - mcz, b[0] - mcx));
// Vector along courtyard direction (toward +east / south-east)
const uxRaw = sm[1][0] - sm[0][0], uzRaw = sm[1][1] - sm[0][1];
const uLen = Math.hypot(uxRaw, uzRaw);
// Ensure ex points along +east/courtyard (we know podium extends +230 m from minaret center toward SE)
let ex = uxRaw / uLen, ez = uzRaw / uLen;
if (ex < 0.5) {
  // pick perpendicular vector facing positive E
  const vx = sm[3][0] - sm[0][0], vz = sm[3][1] - sm[0][1];
  const vLen = Math.hypot(vx, vz);
  ex = vx / vLen; ez = vz / vLen;
}
if (ex < 0) { ex = -ex; ez = -ez; }
const nx = -ez, nz = ex;

const k = kit();
// Transform local mosque (u = east-SE toward courtyard, v = north-NE) -> [east, north, up]
const T = (u, v, z) => [u * ex + v * nx, u * ez + v * nz, z];
const ringEN = (pts) => pts.map(([u, v]) => [u * ex + v * nx, u * ez + v * nz]);

// 1. Exact OSM outer podium polygon (deep-seated from -5 m to 8 m so it never floats on the Margalla slope)
const fmOuter = data.r12715128.outers[0].nodes.slice(0, -1);
const podEN = fmOuter.map(([la, lo]) => [
  (lo - plon) * 111320 * cosLat - mcx,
  (la - plat) * 111320 - mcz,
]);
// Solid marble podium body (no auto windows!)
k.prism("stone #e8e3d9", podEN, -5, 7.6);
// Slight crisp upper marble coping ledge
k.prism("stone #f2eee6", podEN, 7.6, 8.2);

// Courtyard dark marble strip inlays / broad reflecting pool (flat accents at z=8.26)
k.prism("glass #486b7f", ringEN([[72, -16], [148, -16], [148, 16], [72, 16]]), 8.2, 8.32);
k.prism("stone #ddd7cb", ringEN([[70, -18], [150, -18], [150, 18], [70, 18]]), 8.15, 8.24);

// Side courtyard low colonnaded arcades (clean low-rise marble walls along courtyard flanks)
for (const side of [-1, 1]) {
  const y0 = side * 66;
  k.prism("stone #ece7dd", ringEN([[58, y0 - 4.5], [168, y0 - 4.5], [168, y0 + 4.5], [58, y0 + 4.5]]), 8.2, 14.2);
  k.prism("concrete #f4f1ea", ringEN([[56, y0 - 5.2], [170, y0 - 5.2], [170, y0 + 5.2], [56, y0 + 5.2]]), 14.2, 15.0);
  // Subtle colonnade bays (recessed warm shadow strips)
  for (let u = 66; u <= 160; u += 12) {
    const faceY = side > 0 ? y0 - 4.55 : y0 + 4.55;
    k.quad(
      "lamp #f2dfb3",
      T(u - 3.2, faceY, 8.5),
      T(u + 3.2, faceY, 8.5),
      T(u + 3.2, faceY, 13.4),
      T(u - 3.2, faceY, 13.4)
    );
  }
}

// 2. Iconic elevated prayer-hall square deck (z=8.2 -> 9.6 m)
const deck = 48.5;
k.prism("stone #efeae0", ringEN([[-deck, -deck], [deck, -deck], [deck, deck], [-deck, deck]]), 8.1, 9.6);
// Grand central entrance steps facing the courtyard (+u side)
for (let s = 0; s < 3; s++) {
  const u1 = 48.5 + (3 - s) * 2.4;
  k.prism("stone #e2ddd2", ringEN([[47, -18], [u1, -18], [u1, 18], [47, 18]]), 8.15, 8.2 + (s + 1) * 0.48);
}

// 3. Eight-sided folded concrete Bedouin tent prayer hall (base z=9.6 m, apex z=49.6 m)
const B = 43.0; // half-width of tent corner bases
const BASE_Z = 9.6;
const APEX_Z = 49.6;
const GAP = 1.6; // crisp skylight slot width between the 4 tent shells
const C = [
  [-B, -B, BASE_Z],
  [B, -B, BASE_Z],
  [B, B, BASE_Z],
  [-B, B, BASE_Z],
];
// Inner recessed warm-glowing triangular clerestory walls facing the 4 cardinal directions
for (let i = 0; i < 4; i++) {
  const a = C[i];
  const b = C[(i + 1) % 4];
  const midU = (a[0] + b[0]) / 2;
  const midV = (a[1] + b[1]) / 2;
  const peak = [midU * 0.72, midV * 0.72, APEX_Z - 3.5];
  // Glowing inner wall slightly inset behind the glass/mullions
  const ins = 0.88;
  const ia = [a[0] * ins, a[1] * ins, BASE_Z];
  const ib = [b[0] * ins, b[1] * ins, BASE_Z];
  const ip = [peak[0] * ins, peak[1] * ins, peak[2] - 0.5];
  k.tri("lamp #f5dfb0", T(...ia), T(...ib), T(...ip));
  // Dark glazing screen slightly in front of lamp glow
  const gIns = 0.91;
  const ga = [a[0] * gIns, a[1] * gIns, BASE_Z];
  const gb = [b[0] * gIns, b[1] * gIns, BASE_Z];
  const gp = [peak[0] * gIns, peak[1] * gIns, peak[2]];
  // Crisp white concrete triangular facade frame / mullions
  for (let m = 1; m <= 6; m++) {
    const f = m / 7;
    const bu = ga[0] + (gb[0] - ga[0]) * f;
    const bv = ga[1] + (gb[1] - ga[1]) * f;
    const topF = 1 - Math.abs(f - 0.5) * 2;
    const tu = bu + (gp[0] - bu) * 0.02;
    const tv = bv + (gp[1] - bv) * 0.02;
    const tz = BASE_Z + (gp[2] - BASE_Z) * topF;
    k.bar("concrete #f2eee6", T(bu, bv, BASE_Z), T(tu, tv, tz), 0.75, 0.75);
  }
  for (let r = 1; r <= 4; r++) {
    const rf = r / 5;
    const lU = ga[0] + (gp[0] - ga[0]) * rf;
    const lV = ga[1] + (gp[1] - ga[1]) * rf;
    const rU = gb[0] + (gp[0] - gb[0]) * rf;
    const rV = gb[1] + (gp[1] - gb[1]) * rf;
    const rz = BASE_Z + (gp[2] - BASE_Z) * rf;
    k.bar("concrete #f2eee6", T(lU, lV, rz), T(rU, rV, rz), 0.55, 0.55);
  }
}

// Four sweeping white folded-concrete roof shells (thickened double-sided wedges)
const shellOut = "concrete #f5f2eb";
const shellRib = "concrete #e1dcd1";
const apex = [0, 0, APEX_Z];
for (let i = 0; i < 4; i++) {
  const c0 = C[i];
  const c1 = C[(i + 1) % 4];
  const next = C[(i + 2) % 4];
  // Outer mid-point peak (pulled outward at base so each triangular shell flares dramatically)
  const dirU = (c0[0] + c1[0]) * 0.5 / B; // ±1 or 0
  const dirV = (c0[1] + c1[1]) * 0.5 / B;
  // Each shell meets the central ridge near apex and spans outward to a sharp corner ridge
  const pLeft = [c0[0] * 0.99, c0[1] * 0.99, BASE_Z + 0.5];
  const pMid = [dirU * (B * 0.76), dirV * (B * 0.76), APEX_Z - 1.2];
  const pTop = [dirU * GAP, dirV * GAP, APEX_Z];
  const pCenter = [0, 0, APEX_Z - 2.0];
  // Left & right folded planes of the iconic tent roof
  k.tri(shellOut, T(...pLeft), T(...pMid), T(...pTop));
  k.tri(shellOut, T(...pLeft), T(...pTop), T(...pCenter));
  k.tri(shellOut, T(...pMid), T(...pLeft), T(...pTop));
  const pRight = [c1[0] * 0.99, c1[1] * 0.99, BASE_Z + 0.5];
  k.tri(shellOut, T(...pMid), T(...pRight), T(...pTop));
  k.tri(shellOut, T(...pRight), T(...pCenter), T(...pTop));
  k.tri(shellOut, T(...pRight), T(...pMid), T(...pTop));

  // Inner soffit / ceiling overhang for crisp solid appearance from below
  k.tri(shellRib, T(pLeft[0], pLeft[1], BASE_Z), T(pMid[0], pMid[1], APEX_Z - 3.6), T(pRight[0], pRight[1], BASE_Z));
  // Structural corner spine rib & ridge beam
  k.bar(shellRib, T(...pLeft), T(...pTop), 2.2, 2.2);
  k.bar(shellRib, T(...pMid), T(...pTop), 1.8, 1.8);
  k.bar(shellRib, T(...pMid), T(...pLeft), 1.5, 1.5);
  k.bar(shellRib, T(...pMid), T(...pRight), 1.5, 1.5);
  // Dark skylight glazing strip between roof leaves
  k.bar("glass #3f5566", T(pLeft[0] * 0.96, pLeft[1] * 0.96, BASE_Z + 1.2), T(pTop[0] * 0.8, pTop[1] * 0.8, APEX_Z - 1.0), 1.4, 0.8);
  // Avoid unused lint warning
  void next;
}
// Central crown cap + golden crescent/alem finial
k.lathe("concrete #ebe7de", 0, 0, [[4.5, APEX_Z - 2.5], [3.2, APEX_Z + 0.2], [0.8, APEX_Z + 1.2]], 8);
k.lathe("gold #d4ae4c", 0, 0, [[0.5, APEX_Z + 1.2], [0.35, APEX_Z + 5.8], [0.9, APEX_Z + 6.8], [0.2, APEX_Z + 8.4]], 8);
void apex;

// 4. Four 90 m slender octagonal Turkish pencil minarets at the exact corner positions
const minaretCoords = [
  [-46.5, -46.6],
  [-46.5, 46.6],
  [46.5, -46.6],
  [46.5, 46.6],
];
for (const [mu, mv] of minaretCoords) {
  const [mx, my] = T(mu, mv, 0);
  // Octagonal pedestal & transition base
  k.lathe("stone #ebe6dc", mx, my, [
    [4.4, -2.0], [4.4, 8.2], [4.1, 14.0], [3.4, 17.0],
  ], 8);
  // Tall slender tapered octagonal shaft
  k.lathe("stone #f2eee6", mx, my, [
    [3.35, 17.0], [2.95, 53.0],
  ], 8);
  // Lower projecting balcony (sherefe 1)
  k.lathe("stone #dfd9cc", mx, my, [
    [2.95, 52.0], [4.15, 53.6], [4.15, 55.6], [2.85, 55.6],
  ], 8);
  // Warm subtle glow ring under lower balcony
  k.lathe("lamp #f5dfb0", mx, my, [
    [3.05, 52.6], [3.85, 53.4], [3.05, 53.6],
  ], 8);
  // Upper shaft section
  k.lathe("stone #f2eee6", mx, my, [
    [2.82, 55.6], [2.52, 65.5],
  ], 8);
  // Upper projecting balcony (sherefe 2)
  k.lathe("stone #dfd9cc", mx, my, [
    [2.52, 64.5], [3.65, 66.0], [3.65, 67.8], [2.38, 67.8],
  ], 8);
  // Warm subtle glow ring under upper balcony
  k.lathe("lamp #f5dfb0", mx, my, [
    [2.62, 65.0], [3.35, 65.8], [2.62, 66.0],
  ], 8);
  // Tapered pencil cone tip reaching 86.2 m
  k.lathe("concrete #ece8df", mx, my, [
    [2.38, 67.8], [2.1, 71.0], [0.42, 86.2],
  ], 8);
  // Gold finial / alem reaching exactly 90.0 m
  k.lathe("gold #d4ae4c", mx, my, [
    [0.42, 86.2], [0.22, 88.0], [0.68, 88.9], [0.16, 90.0],
  ], 8);
}

k.save(out);
console.log(`Faisal Mosque center for --at: "${(plat + mcz / 111320).toFixed(6)}, ${(plon + mcx / (111320 * cosLat)).toFixed(6)}"`);
void gon;
