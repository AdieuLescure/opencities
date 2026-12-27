// Bramall Lane in Sheffield, drawn in code: four stands, the round corner by John Street and the white office block in the opposite one.
// The lines of the walls come from OpenStreetMap, and the roofs and trusses are measured from the Environment Agency's laser scan of March 2021 (1 m).
// Fronts and colors are read from openly licensed aerial photos of August 2023. The seats under the roofs, and parts under about a meter, are estimated. Names, letters, crests and ads are left out.
// Run with: node site/scripts/art/bramall-lane.mjs places/gb/sheffield
// Or save it as a file: node site/scripts/art/bramall-lane.mjs --save out.glb
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { DOWN, ground, steps, UP } from "./football-ground.mjs";
import { across, long, stands } from "./sheffield-grounds.mjs";
import { along, glb, mix } from "./tools.mjs";

const { PI, cos, sin, hypot } = Math;
/** The middle of the pitch, and how many degrees its long side points north of east. "u" runs along the pitch and "v" across it, in meters. Heights are above the pitch. */
const MID = [53.370389, -1.470866], TURN = 11.59, PITCH = 0.35;
const RED = "paint #c4262e", ROOF = "metal #c6c8c6", CLEAR = "metal #9ba19f", WHITE = "paint #ebecea", UNDER = "metal #6d7274", BRICK = "brick #9c5840", DARK = "metal #2d2f32", GLASS = "glass #4b5963", PALE = "paint #dcdedd", STEP = "concrete #a9a49b", GRAY = "concrete #8d8d89";

export function bramallLane() {
  const { g, face, flat, wall, walls, solid, box, tube, seats, field } = ground({ turn: TURN });
  const { roof, tier, truss } = stands({ face, tube, seats }, { seat: RED, edge: WHITE, under: UNDER, steel: WHITE, stairs: STEP, side: GRAY });

  // ---------- The pitch ----------
  flat("plain #5c6a55", [[-57, -41], [55, -41], [56, 38], [-57, 38]], 0.2); field(PITCH, { wide: 68, stripes: 16, edge: [2.4, 2.6] });

  // ---------- John Street, the north side ----------
  const N = [[37, 20.9], [50, 19.9], [62, 18.9], [74.3, 15.8]];
  roof([ROOF, ROOF, ROOF], N, -58, 56.3, long);
  for (let u = -52; u < 54; u += 7.4) face(CLEAR, [[u, 50, 20], [u + 1.3, 50, 20], [u + 1.3, 73, 16.25], [u + 1.3, 62, 19], [u, 62, 19]].filter((_, i) => i !== 2), UP);
  tier(long, -56, 56, [37.5, 1.2], [58, 9.2], 22, [0, 0]);
  wall([[GLASS, 9.2, 11.6], [WHITE, 11.6, 12.4]], [-57, 58], [56, 58], [0, -1, 0]); tier(long, -56, 56, [58, 12.6], [65, 16], 7, [0, 0]);
  // The gable over the halfway line.
  face(WHITE, [[-4.5, 36.9, 20.9], [4.5, 36.9, 20.9], [0, 36.9, 23.4]], [0, -1, 0]); for (const k of [-1, 1]) face(ROOF, [[k * 4.5, 36.9, 20.9], [0, 36.9, 23.4], [0, 43, 20.6]], [k, 0, 2]);
  // Its street front: brick below and at the stairs, white panels between, and a glass entrance.
  { const parts = [-58, -47, -40, -28, -21, -8, 8, 21, 28, 41, 48, 56.3];
    for (let i = 0; i + 1 < parts.length; i++) { const a = parts[i], b = parts[i + 1], tall = i % 2 === 1, out = tall ? 74.7 : 74.3; walls(tall && i !== 5 ? [[BRICK, -1, 15.6]] : [[BRICK, -1, 7.4], [i === 5 ? GLASS : WHITE, 7.4, 13.2], [BRICK, 13.2, 15.3]], [[b, out], [a, out]]); if (tall) for (const [x, n] of [[a, -1], [b, 1]]) wall([[BRICK, -1, 15.6]], [x, 74.3], [x, 74.7], [n, 0, 0]);
      if (!tall) for (let u = a + 2; u < b - 2.4; u += 3.6) wall([[GLASS, 8.8, 11.6]], [u + 1.8, 74.36], [u, 74.36], [0, 1, 0]);
      if (i === 5) for (let u = a; u <= b; u += 2) wall([[WHITE, 0.2, 13.2]], [u + 0.12, 74.8], [u - 0.12, 74.8], [0, 1, 0]);
      else for (let u = a + 1.6; u < b - 2; u += 4) wall([[RED, 0, 2.7]], [u + 1.7, out + 0.05], [u, out + 0.05], [0, 1, 0]); } }

  // ---------- The Kop, on its hill to the east ----------
  const K = [[54.8, 20.5], [66.4, 23], [95.6, 16.6]];
  roof([ROOF, ROOF], K, -57.2, 42.5, across, { ends: RED, thick: 1.1 });
  for (let v = -53; v < 40; v += 3.1) face(CLEAR, [[84, v, 19.17], [84, v + 1.4, 19.17], [89, v + 1.4, 18.08], [89, v, 18.08]], UP);
  tier(across, -40, 41, [57.2, 1.2], [92, 15.2], 34, [0, 0]);
  tier(across, -56.5, -41.5, [62, 3.1], [92, 15.2], 28, [0, 0]);
  walls([[DARK, 3, 15.6]], [[95.4, -57], [95.4, 42]]);
  for (const [v, n] of [[-57, -1], [42.2, 1]]) face(DARK, [[58, v, -0.5], [95.4, v, 3], [95.4, v, 16], [66.4, v, 21.8], [57, v, 19.6]], [0, n, 0]);
  for (const v of [-22, 16]) tube(WHITE, [62, v, 1], [62, v, 21], 0.24, 0.24, 6);
  // The raised walk behind it, on white posts.
  flat(STEP, [[95.4, -57], [101.8, -57], [102.6, 24], [95.4, 38]], 11.5); flat(UNDER, [[95.4, -57], [101.8, -57], [102.6, 24], [95.4, 38]], 11, DOWN);
  { const edge = [[95.4, -57], [101.8, -57], [102.2, -17], [102.6, 24], [95.4, 38]]; walls([[RED, 11, 12.6]], edge); for (let v = -56; v < 24; v += 6.6) { tube(WHITE, [101.7, v, 1.5], [101.7, v, 11], 0.18, 0.18, 4); tube(WHITE, [101.7, v, 1.5], [101.7, v + 6.6, 11], 0.1, 0.1, 4); } }

  // ---------- The south side, with its black fins ----------
  const S = [[-41, 20.2], [-60, 19.5], [-77.6, 18.6]];
  roof([ROOF, ROOF], S, -51, 55.3, long, { edge: RED });
  for (let i = 0; i <= 16; i++) { const u = mix(-50, 54.4, i / 16), v = steps(-42, -77, 5), z = (y) => mix(20.1, 18.6, (y + 42) / -35); truss(v.map((y) => [u, y, z(y) + 0.2]), v.map((y) => [u, y, z(y) + along([[0, 0.9], [10, 1.8], [25, 3], [35, 3.6]], -42 - y)]), 0.11);
    if (i < 16) face(CLEAR, [[u + 2.4, -44, 20.13], [u + 4, -44, 20.13], [u + 4, -59, 19.6], [u + 2.4, -59, 19.6]], UP); }
  tier(long, 54, -50, [-39.5, 1.2], [-73, 15.4], 32, [0, 0]);
  { const n = 17, at = (i) => mix(-51, 55.3, i / n); for (let i = 0; i < n; i++) { const m = i % 3 === 1 ? RED : i % 3 === 2 ? WHITE : DARK; walls([[BRICK, -1, 3.4], [m, 3.4, 8.4], [GLASS, 8.4, 9.8], [m, 9.8, 13.6], [WHITE, 13.6, 17.4], [DARK, 17.4, 18.4]], [[at(i), -77.6], [at(i + 1), -77.6]]); }
    for (let i = 0; i <= n; i++) box(DARK, [at(i), -78.9], 0.7, 2.6, -1, 22.2); solid(DARK, [[-12, -77.6], [-12, -82.4], [14, -82.4], [14, -77.6]].reverse(), 3.6, 5.2); for (const u of [-11.5, 13.5]) box(DARK, [u, -82], 0.4, 0.4, -1, 3.6); }
  for (const [u, n] of [[55.3, 1]]) face(DARK, [[u, -41, -0.5], [u, -77.6, -0.5], [u, -77.6, 18.4], [u, -41, 19.6]], [n, 0, 0]);

  // ---------- Bramall Lane, the west side, and the corner to the south ----------
  const W = [[-57.6, 20.9], [-67, 20.4], [-80, 19.4]];
  roof([ROOF, ROOF], W, -58, 45, across, { edge: RED });
  { const c = [[-51.2, -41], [-57.6, -35.2], [-57.6, -58], [-51.2, -58]]; flat(ROOF, c, (u) => mix(20.9, 20.6, (u + 57.6) / 6.4)); flat(UNDER, c, 20.1, DOWN); wall([[RED, 20.1, 20.8]], c[1], c[0], [1, 1, 0]);
    const d = [[-80, -58], [-51.2, -58], [-51.2, -72.8], [-59.3, -72.7], [-71.7, -58.2]]; flat(ROOF, d.slice(1), 20.7); walls([[BRICK, -1, 12], [PALE, 12, 20.7]], [[-71.7, -58.1], [-59.3, -72.7], [-51.2, -72.8]]); }
  truss(steps(-72, 45, 4.9).map((v) => [-67, v, 20.6]), steps(-72, 45, 4.9).map((v) => [-67, v, along([[-72, 23], [-64, 25.6], [34, 25.6], [45, 23]], v)]), 0.2);
  for (const v of steps(-56, 43, 9.9)) { tube(WHITE, [-67, v, 25.4], [-58.4, v, 21], 0.12, 0.12, 4); tube(WHITE, [-67, v, 25.4], [-79, v, 19.7], 0.12, 0.12, 4); }
  tier(across, -34, 36, [-57, 1.2], [-67, 6], 12, [0, 0]); wall([[DARK, 6, 8.4], [WHITE, 8.4, 9.2]], [-66, -56], [-66, 44], [1, 0, 0]); tier(across, -56, 44, [-66, 9.4], [-78, 16.8], 13, [0, 0]);
  tier((a, d, z) => { const k = cos(PI / 4); return [-55 - d * k + a * k, -39 - d * k - a * k, z]; }, -5.5, 5.5, [0.5, 1.2], [13, 7], 12, [0, 0]);
  { const parts = steps(45, -58, 9.4); for (let i = 0; i + 1 < parts.length; i++) walls([[RED, -1, 5.6], [i % 2 ? BRICK : PALE, 5.6, 11.4], [GLASS, 11.4, 13], [PALE, 13, 18.8]], [[-80, parts[i]], [-80, parts[i + 1]]]); walls([[BRICK, -1, 11.4], [PALE, 11.4, 18.8]], [[-80, -58], [-71.7, -58]]); }

  // ---------- The white offices on the corner of John Street ----------
  { const plan = [[-79.1, 45.2], [-58, 45.2], [-58, 74.6], [-79.1, 74.6]], bands = [[BRICK, -1, 3.6]]; for (let f = 0; f < 5; f++) bands.push([WHITE, 3.6 + f * 3.7, 5 + f * 3.7], [GLASS, 5 + f * 3.7, 7.3 + f * 3.7]); walls([...bands, [WHITE, 22.1, 22.9]], plan, { closed: true }); flat(PALE, plan, 22.2);
    for (let i = 0; i < 4; i++) { const a = plan[i], b = plan[(i + 1) % 4], l = hypot(b[0] - a[0], b[1] - a[1]), o = [(b[1] - a[1]) / l * 0.06, (a[0] - b[0]) / l * 0.06], q = (t) => [mix(a[0], b[0], t) + o[0], mix(a[1], b[1], t) + o[1]]; for (let t = 0; t <= l; t += 2.95) wall([[WHITE, 3.6, 22.1]], q(Math.max(0, t - 0.55) / l), q(Math.min(l, t + 0.55) / l), [o[0], o[1], 0]); }
    solid(WHITE, [[-66.4, 53], [-60, 53], [-60, 73.5], [-66.4, 73.5]], 22.2, 25.4, PALE); }

  // ---------- The round corner ----------
  { const C = [56.3, 42.5], R = 31.6, at = (r, t, z) => { const a = (t * PI) / 180; return [C[0] + r * cos(a), C[1] + r * sin(a), z]; }, ts = steps(0, 90, 7.5), z = (r) => along([[0, 19.4], [20, 17.9], [23, 17.4], [R, 15.4]], r), rings = [0, 11, 21, R];
    for (let i = 0; i + 1 < ts.length; i++) { const [a, b] = [ts[i], ts[i + 1]]; for (let k = 0; k + 1 < rings.length; k++) { const [p, q] = [rings[k], rings[k + 1]], pts = [at(p, a, z(p)), at(q, a, z(q)), at(q, b, z(q)), at(p, b, z(p))].slice(k ? 0 : 1); face(ROOF, pts, UP); face(UNDER, pts.map(([x, y, h]) => [x, y, h - 0.6]), DOWN); }
      const n = [cos(((a + b) * PI) / 360), sin(((a + b) * PI) / 360), 0]; wall([[BRICK, -1, 8.4], [WHITE, 8.4, 12.6], [BRICK, 12.6, 14.9], [WHITE, 14.9, 15.5]], at(R, a, 0).slice(0, 2), at(R, b, 0).slice(0, 2), n); }
    for (const t of steps(0, 90, 11.25)) { tube(WHITE, at(22, t, 17.4), at(22, t, 20.6), 0.16, 0.16, 4); tube(WHITE, at(22, t, 20.5), at(3, t, 19.3), 0.11, 0.11, 4); tube(WHITE, at(22, t, 20.5), at(R, t, 15.6), 0.11, 0.11, 4); }
    const hoop = steps(0, 90, 11.25).map((t) => at(22, t, 20.5)); for (let i = 0; i + 1 < hoop.length; i++) tube(WHITE, hoop[i], hoop[i + 1], 0.14, 0.14, 4);
    tier((a, d, h) => { const k = cos(PI / 4); return [56 + d * k - a * k, 40 + d * k + a * k, h]; }, 6, -6, [0.5, 1.2], [24, 10], 22, [0, 0]); }
  // Floodlights along the edges of the roofs.
  for (const v of [38, -42]) for (const u of steps(-48, 48, 6)) box(DARK, [u, v], 1.6, 0.5, (v > 0 ? 20.9 : 20.2) + 0.7, (v > 0 ? 20.9 : 20.2) + 1.5);
  return g;
}

const save = process.argv.indexOf("--save");
if (save > 0) writeFileSync(process.argv[save + 1], glb(bramallLane()));
else if (process.argv[1]?.endsWith("bramall-lane.mjs")) {
  const dir = mkdtempSync(join(tmpdir(), "bramall-lane-")), file = join(dir, "bramall-lane.glb");
  writeFileSync(file, glb(bramallLane()));
  await addLandmark(process.argv[2], file, {
    building: "w140644373", id: "bramall-lane", name: "Bramall Lane", by: "jasoncartwright", at: MID, replaces: ["w140644368", "w140644370", "w140644372", "w140644374", "w140644375", "w1062376781"],
    source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, National LIDAR Programme",
    notes: "Drawn in site/scripts/art/bramall-lane.mjs. Roofs and trusses measured from the Environment Agency's 1 m laser scan of March 2021, and the lines of the walls from OpenStreetMap. Fronts and colors read from openly licensed aerial photos of August 2023. The seats under the roofs, and parts under about 1 m, are estimated. Names, letters, crests and ads are left out.",
  }, console.log);
  rmSync(dir, { recursive: true });
}
