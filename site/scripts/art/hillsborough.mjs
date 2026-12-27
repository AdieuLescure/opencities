// Hillsborough Stadium in Sheffield, drawn in code: the South Stand of 1914 under its later roof, the cantilevered North Stand, the West Stand, and the Kop on its hill.
// The lines of the walls come from OpenStreetMap, and the roofs are measured from the Environment Agency's laser scan of March 2021 (1 m).
// Fronts and colors are read from openly licensed aerial photos of August 2023. The seats under the roofs, and parts under about a meter, are estimated. Names, letters, crests and ads are left out.
// Run with: node site/scripts/art/hillsborough.mjs places/gb/sheffield
// Or save it as a file: node site/scripts/art/hillsborough.mjs --save out.glb
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { DOWN, ground, steps, UP } from "./football-ground.mjs";
import { across, long, stands } from "./sheffield-grounds.mjs";
import { along, glb, mix } from "./tools.mjs";

const { PI, cos, sin } = Math;
/** The middle of the pitch, and how many degrees its long side points north of east. "u" runs along the pitch and "v" across it, in meters. Heights are above the pitch. */
const MID = [53.411417, -1.500711], TURN = -14.77, PITCH = 0.35;
const SEAT = "paint #2f6fb5", SKY = "metal #5aa9cd", DEEP = "metal #2b5c9c", ROOF = "metal #c3c5c2", CLEAR = "metal #979d9b", WHITE = "paint #e8e9e6", UNDER = "metal #66717a", BRICK = "brick #94543f", GLASS = "glass #4b5963", STEP = "concrete #b3ab95", GRAY = "concrete #8d8d89", SLATE = "slate #4b4e54", PALE = "metal #aeb6ba";

export function hillsborough() {
  const { g, face, flat, wall, walls, solid, box, tube, seats, field } = ground({ turn: TURN });
  const { roof, tier, truss } = stands({ face, tube, seats }, { seat: SEAT, edge: SKY, under: UNDER, steel: SKY, stairs: STEP, side: GRAY });

  // ---------- The pitch ----------
  flat("plain #5c6a55", [[-57, -38], [61, -38], [61, 38], [-57, 38]], 0.2); field(PITCH, { wide: 67.8, stripes: 16, edge: [3, 3] });

  // ---------- The South Stand ----------
  const S = [[-36.2, 18], [-52.4, 28.6], [-82, 25.3]];
  roof([ROOF, ROOF], S, -58, 60.5, long, { thick: 1.2 });
  // Its gable over the halfway line, with a clock and a finial.
  { const u = 3.4, w = 8.6, z = 18, top = 25.2; face(SKY, [[u - w, -36, z - 0.4], [u + w, -36, z - 0.4], [u, -36, top]], [0, 1, 0]); face(WHITE, [[u - 4.6, -35.9, z + 1], [u + 4.6, -35.9, z + 1], [u, -35.9, top - 1.4]], [0, 1, 0]); for (const k of [-1, 1]) face(ROOF, [[u + k * w, -36, z], [u, -36, top], [u, -47.3, top]], [k, 0, 1]); tube(DEEP, [u, -36, top], [u, -36, top + 2.4], 0.22, 0.03, 6); }
  tier(long, 59, -57, [-37.6, 1.2], [-66, 10.4], 27, [0, 0]); wall([[GLASS, 10.4, 13], [DEEP, 13, 14.4]], [-57, -65], [59, -65], [0, 1, 0]); tier(long, 59, -57, [-61, 14.6], [-79, 22.6], 16, [0, 0]); face(UNDER, [[-57, -61, 13.9], [59, -61, 13.9], [59, -66, 13.9], [-57, -66, 13.9]], DOWN);
  for (const [u, n] of [[-57.8, -1], [60.3, 1]]) { face(SKY, [[u, -46, -2], [u, -82, -2], [u, -82, 24.3], [u, -52.4, 27.5], [u, -40, 19.6]], [n, 0, 0]); for (const k of [-1, 1]) tube(WHITE, [u + n * 0.2, -66 + k * 3, 14], [u + n * 0.2, -66 - k * 0.5, 23], 0.35, 0.35, 5); }
  { const n = 20, at = (i) => mix(-58, 60.5, i / n); for (let i = 0; i < n; i++) walls([[BRICK, -3, 2.6], [i % 2 ? PALE : WHITE, 2.6, 6.4], [GLASS, 6.4, 8], [PALE, 8, 12], [GLASS, 12, 13.6], [PALE, 13.6, 24.4]], [[at(i), -82], [at(i + 1), -82]]);
    for (const [a, b] of [[-51.7, -41.8], [44, 53.7]]) solid(PALE, [[a, -82], [a, -90.6], [b, -90.6], [b, -82]].reverse(), -3, 23.4, ROOF);
    const m = [[-12, -82], [-12, -91], [10, -91], [10, -82]]; walls([[BRICK, -3, 3.4], [GLASS, 3.4, 9], [PALE, 9, 24]], m); flat(ROOF, m, (_, v) => mix(26.4, 24, (v + 82) / -9)); for (const [u, k] of [[-12, -1], [10, 1]]) face(PALE, [[u, -82, 24], [u, -91, 24], [u, -82, 26.4]], [k, 0, 0]); solid(WHITE, [[-20, -82], [-20, -95.6], [21, -95.6], [21, -82]].reverse(), -3, 3.4, GRAY); for (let u = -19; u < 20; u += 3) wall([[GLASS, -1.6, 2.6]], [u, -95.65], [u + 2.4, -95.65], [0, -1, 0]); }

  // ---------- The North Stand, under a roof that hangs from its trusses ----------
  const N = [[37.6, 17.6], [78, 18.1]];
  roof([ROOF], N, -53.6, 56.6, long, { edge: SKY, thick: 1 });
  for (let i = 0; i <= 15; i++) { const u = mix(-53, 56, i / 15), v = steps(39, 78, 4.9); truss(v.map((y) => [u, y, 18]), v.map((y) => [u, y, along([[39, 18.3], [58, 20.3], [78, 21.6]], y)]), 0.13); if (i < 15) face(CLEAR, [[u + 3, 42, 17.7], [u + 4.4, 42, 17.7], [u + 4.4, 74, 18.1], [u + 3, 74, 18.1]], UP);
    // Slanted legs carry the back of it.
    if (i < 15) { tube(SKY, [u, 78, 18], [u, 82, 9], 0.26, 0.26, 5); tube(SKY, [u, 82, 9], [u, 76, -0.5], 0.3, 0.3, 5); tube(SKY, [u, 78, 18], [u, 70, 10], 0.22, 0.22, 5); if (i) tube(SKY, [mix(-53, 56, (i - 1) / 15), 82, 9], [u, 82, 9], 0.16, 0.16, 4); } }
  tier(long, -53, 56, [38.4, 1.2], [75.6, 15.6], 34, [0, 0]);
  { const back = steps(56, -53, 7.3); for (let i = 0; i + 1 < back.length; i++) face(i % 2 ? GRAY : STEP, [[back[i], 58, 6], [back[i + 1], 58, 6], [back[i + 1], 76, 15.4], [back[i], 76, 15.4]], [0, 1, -2]); walls([[BRICK, -0.5, 4], [DEEP, 4, 6.4]], [[56, 66], [-53, 66]]); wall([[SKY, 15.4, 17.2]], [56, 76], [-53, 76], [0, 1, 0]); }
  // A lower hall stands behind it.
  { const p = [[-19.4, 83], [37.4, 83], [37.4, 96.5], [-19.4, 96.5]]; walls([[BRICK, -0.5, 2.6], [WHITE, 2.6, 7.6]], p, { closed: true }); flat(SLATE, [[-20, 82.6], [38, 82.6], [38, 86], [-20, 86]], (_, v) => mix(10.2, 11.4, (v - 82.6) / 3.4)); flat(SLATE, [[-20, 86], [38, 86], [38, 97], [-20, 97]], (_, v) => mix(11.4, 7.6, (v - 86) / 11)); for (const [u, k] of [[-19.4, -1], [37.4, 1]]) face(WHITE, [[u, 83, 7.6], [u, 96.5, 7.6], [u, 86, 11.3], [u, 83, 10.3]], [k, 0, 0]); }

  // ---------- The West Stand ----------
  const W = [[-59.6, 23.2], [-92, 18]];
  roof([ROOF], W, -37, 37, across, { thick: 1.4 });
  for (let v = -34; v < 34; v += 4.3) face(CLEAR, [[-70, v, 21.57], [-70, v + 1.5, 21.57], [-84, v + 1.5, 19.33], [-84, v, 19.33]], UP);
  tier(across, -36, 36, [-57.4, 1.2], [-66, 4], 9, [0, 0]); wall([[BRICK, 4, 5.4], [WHITE, 5.4, 6.4]], [-65, -36], [-65, 36], [1, 0, 0]); tier(across, -36, 36, [-65, 6.6], [-88, 16], 21, [0, 0]);
  for (const v of steps(-30, 30, 20)) tube(DEEP, [-65, v, 1], [-65, v, 22], 0.22, 0.22, 6);
  for (const [v, n] of [[-36.8, -1], [36.8, 1]]) face(SKY, [[-70, v, 6], [-91.6, v, 6], [-91.6, v, 17], [-70, v, 20.6]], [0, n, 0]);
  walls([[BRICK, -1, 6], [SKY, 6, 16.8]], [[-91.8, 37], [-91.8, -37]]); for (let v = 30; v > -34; v -= 9) wall([[DEEP, 0, 3.2]], [-91.9, v], [-91.9, v - 4], [-1, 0, 0]);
  for (const [v, n] of [[-36.9, -1], [36.9, 1]]) wall([[BRICK, -1, 6]], [-91.8, v], [-66, v], [0, n, 0]);

  // ---------- The open corner between them ----------
  { const C = [-56, 38.6], at = (r, t, z) => { const a = (t * PI) / 180; return [C[0] + r * cos(a), C[1] + r * sin(a), z]; }, ts = steps(90, 180, 9), rim = (t) => along([[90, 27.5], [120, 30], [150, 30], [180, 30]], t); const front = [], back = []; ts.forEach((t, i) => { front.push(at(2, t, 1.4)); back.push(at(rim(t) - 0.6, t, 8.6)); if (i + 1 < ts.length) { front.push(at(2, t + 8.1, 1.4)); back.push(at(rim(t) - 0.6, t + 8.1, 8.6)); } });
    seats(SEAT, front, back, 26, { mid: [0, 0], stairs: STEP, every: 2 }); for (let i = 0; i + 1 < ts.length; i++) { const a = at(rim(ts[i]), ts[i], 0), b = at(rim(ts[i + 1]), ts[i + 1], 0), n = [cos((ts[i] * PI) / 180), sin((ts[i] * PI) / 180), 0]; wall([[BRICK, -1, 6], [DEEP, 6, 10.6]], a.slice(0, 2), b.slice(0, 2), n); wall([[DEEP, 8, 10.6]], at(rim(ts[i]) - 0.4, ts[i], 0).slice(0, 2), at(rim(ts[i + 1]) - 0.4, ts[i + 1], 0).slice(0, 2), n.map((v) => -v)); } }

  // ---------- The Kop, on its hill to the east ----------
  { const z = (u) => along([[60, 18], [93, 23.1], [110, 21.3]], u), A = [[63.6, -52.4], [93, -52.4], [93, 43.9], [66, 43.9]], B = [[93, -52.4], [102.3, -52.4], [109.8, -40], [110, 31.4], [102.2, 43.9], [93, 43.9]], rim = [A[3], A[0], A[1], ...B.slice(1, 5), A[3]];
    for (const p of [A, B]) { flat(ROOF, p, z); flat(UNDER, p, (u) => z(u) - 1.2, DOWN); }
    for (let i = 0; i + 1 < rim.length; i++) { const a = rim[i], b = rim[i + 1]; wall([[SKY, z(a[0]) - 1.3, z(a[0]) + 0.1, z(b[0]) + 0.1, z(b[0]) - 1.3]], a, b, [b[1] - a[1], a[0] - b[0], 0]); }
    face(SKY, [[93, -52.4, 21.6], [93, 43.9, 21.6], [93, 43.9, 21.7], [93, -52.4, 21.7]], UP);
    for (let v = -44; v < 36; v += 3) face(CLEAR, [[98, v, z(98) + 0.06], [98, v + 1.4, z(98) + 0.06], [103, v + 1.4, z(103) + 0.06], [103, v, z(103) + 0.06]], UP);
    // Blue sheets hang down its back and its sides, as far as the hill.
    const low = [9, 8, 8, 8, 6, 3], back = [[84, -52.3], [102.2, -52.3], [109.7, -40], [109.9, 31.3], [102.1, 43.8], [78, 43.8]]; for (let i = 0; i + 1 < back.length; i++) { const a = back[i], b = back[i + 1]; wall([[SKY, low[i], z(a[0]) - 1.2, z(b[0]) - 1.2, low[i + 1]]], a, b, [b[1] - a[1], a[0] - b[0], 0]); }
    face(SKY, [[66, 43.8, 16.6], [78, 43.8, 3], [78, 43.8, 19.6], [66, 43.8, 17.7]], [0, 1, 0]); face(SKY, [[64, -52.3, 16.4], [84, -52.3, 9], [84, -52.3, 20.5], [64, -52.3, 17.4]], [0, -1, 0]);
    walls([[BRICK, -1, 9]], [[102, -52], [109.4, -40], [109.6, 31], [102, 43.4]].map(([u, v]) => [u - 0.6, v])); wall([[DEEP, 12, 17]], [102.24, 41], [106, 37.7], [1, 1, 0]);
    tier(across, -51.6, 42.6, [61.6, 1.2], [104, 16.4], 38, [0, 0]); for (const v of [-34, -5, 24]) tube(DEEP, [74, v, 4], [74, v, 19], 0.28, 0.28, 6); }
  // The white ramp beside it.
  solid(WHITE, [[63.6, 53.4], [62, 45], [90, 45], [79.4, 54.5], [78, 49.5]], -0.5, 3.2, GRAY);
  // Lamps along the edges of the roofs.
  for (const v of [38, -36.6]) for (const u of steps(-48, 52, 10)) { if (v < 0 && u > -8 && u < 14) continue; box(GRAY, [u, v], 2.4, 0.5, 18.5, 19.5); }
  return g;
}

const save = process.argv.indexOf("--save");
if (save > 0) writeFileSync(process.argv[save + 1], glb(hillsborough()));
else if (process.argv[1]?.endsWith("hillsborough.mjs")) {
  const dir = mkdtempSync(join(tmpdir(), "hillsborough-")), file = join(dir, "hillsborough.glb");
  writeFileSync(file, glb(hillsborough()));
  await addLandmark(process.argv[2], file, {
    building: "w217859580", id: "hillsborough", name: "Hillsborough Stadium", by: "jasoncartwright", at: MID, replaces: ["w217859581", "w217859582", "w217859583", "w91008498", "w1062376777"],
    source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, National LIDAR Programme",
    notes: "Drawn in site/scripts/art/hillsborough.mjs. Roofs measured from the Environment Agency's 1 m laser scan of March 2021, and the lines of the walls from OpenStreetMap. Fronts and colors read from openly licensed aerial photos of August 2023. The seats under the roofs, the river front of the South Stand, and parts under about 1 m, are estimated. Names, letters, crests and ads are left out.",
  }, console.log);
  rmSync(dir, { recursive: true });
}
