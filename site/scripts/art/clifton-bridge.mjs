// The Clifton Suspension Bridge in Bristol, drawn in code and put on the map with its measured road height.
// The line, the road's height, the towers, the chains and the abutments are measured from the Environment Agency's 1 m laser scan (LIDAR Composite, 2022). The span, the 81 pairs of rods and the towers' height are published. Arches, lattice, railings and colors are estimated from openly licensed photos on Wikimedia Commons.
// Run with: node site/scripts/art/clifton-bridge.mjs places/gb/bristol, then: npm run roads -- places/gb/bristol
// Or save it as a file: node site/scripts/art/clifton-bridge.mjs --save out.glb
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { along, glb, mix, shape } from "./tools.mjs";

const { PI, cos, hypot, max, min, round, sqrt, ceil } = Math;
const KY = 111320, FROM = [51.454453, -2.629122], TO = [51.455485, -2.626492], KX = KY * cos((51.4527 * PI) / 180);
const [E, N] = [(TO[1] - FROM[1]) * KX, (TO[0] - FROM[0]) * KY], LONG = hypot(E, N), EAST = E / LONG, NORTH = N / LONG;
/** The scan has the bridge 0.4 m north of the map's line. */
const OFF = 0.4, HOME = LONG / 2;
/** Meters above the sea, by how far along: the road from Leigh Woods in the west to Clifton in the east. */
const ROAD = [[-62, 80.1], [2, 79.95], [30, 80.2], [62, 80.55], [100, 80.8], [135, 80.95], [190, 80.85], [206, 80.85], [262, 81.2]];
const road = (s) => along(ROAD, s);
const place = (s, m = OFF) => [FROM[0] + (NORTH * s + EAST * m) / KY, FROM[1] + (EAST * s - NORTH * m) / KX].map((v) => round(v * 1e6) / 1e6);
/** `s` meters along from the west tower, `m` to the left of the middle (upstream is right), and `h` above the sea, as east, up and south of the model's own spot. */
const BASE = road(HOME);
const p = (s, m, h) => { const a = s - HOME; return [EAST * a - NORTH * m, h - BASE + 0.2, -(NORTH * a + EAST * m)]; };

const PAINT = "metal #d3d5d0", RUST = "metal #a9aca8", STONE = "stone #8d8574", TRIM = "ashlar #ded4c0", RED = "ashlar #94564a", BAND = "ashlar #8a7463", DARK = "stone #3f3b35", LAMP = "lamp #ffedc4";
const g = shape();
const bar = (mat, a, b, w, h = w) => g.bar(mat, p(...a), p(...b), w, h);
const stops = (a, b, step) => { const n = max(1, ceil((b - a) / step - 1e-6)); return Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n)); };
/** A long solid from `a` to `b`, whose top and bottom are meters above or below the road. */
function run(mat, a, b, left, right, top, bottom, step = 12) {
  const rows = stops(a, b, step).map((s) => [p(s, left, road(s) + bottom), p(s, right, road(s) + bottom), p(s, right, road(s) + top), p(s, left, road(s) + top)]);
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < 4; k++) g.quad(mat, rows[i][k], rows[i + 1][k], rows[i + 1][(k + 1) % 4], rows[i][(k + 1) % 4]);
  g.quad(mat, ...rows[0]); g.quad(mat, ...rows.at(-1).toReversed());
}
/** A block whose sides lean, from rings of [s0, s1, m0, m1, height]. */
const block = (mat, ...rings) => g.skin(mat, rings.map(([a, b, c, d, h]) => [p(a, c, h), p(b, c, h), p(b, d, h), p(a, d, h)]), { cap: true });

/** One stone tower with its foot at `s`: a lower arch for the road, a tall one above it and a slot at the top. */
function tower(s, { side, tall }) {
  const R = road(s), wall = 22.9, across = (h) => mix(7.3, 5.25, max(0, h) / wall), deep = (h) => mix(4.9, 3.85, max(0, h) / wall);
  const lower = (h) => (h < 6.6 ? 3.15 : 3.15 * sqrt(max(0, 1 - ((h - 6.6) / 1.7) ** 2))), slot = () => 1.5;
  // Where the wall is open, from one height to another.
  const holes = [[-1, 8.3, lower], [9.8, 18.4, tall], [20.9, 22.6, slot]];
  const at = (h) => holes.find(([a, b]) => h > a && h < b), cuts = [...new Set([-0.6, ...holes.flatMap(([a, b]) => stops(max(a, -0.6), b, 0.55)), wall].map((v) => round(v * 1000) / 1000))].sort((a, b) => a - b);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]], hole = at((a + b) / 2), w = hole ? [hole[2](a), hole[2](b)] : [0, 0];
    for (const k of [-1, 1]) {
      for (const e of [-1, 1]) { const q = [p(s + e * deep(a), OFF + k * w[0], R + a), p(s + e * deep(a), OFF + k * across(a), R + a), p(s + e * deep(b), OFF + k * across(b), R + b), p(s + e * deep(b), OFF + k * w[1], R + b)]; g.quad(STONE, ...(k * e < 0 ? q.toReversed() : q)); }
      const face = [p(s - deep(a), OFF + k * across(a), R + a), p(s + deep(a), OFF + k * across(a), R + a), p(s + deep(b), OFF + k * across(b), R + b), p(s - deep(b), OFF + k * across(b), R + b)];
      g.quad(STONE, ...(k > 0 ? face.toReversed() : face));
      if (hole) { const inner = [p(s - deep(a), OFF + k * w[0], R + a), p(s + deep(a), OFF + k * w[0], R + a), p(s + deep(b), OFF + k * w[1], R + b), p(s - deep(b), OFF + k * w[1], R + b)]; g.quad(STONE, ...(k > 0 ? inner : inner.toReversed())); }
    }
  }
  // The floor and the ceiling of each opening.
  for (const [a, b, w] of holes) for (const [h, up] of [[a, true], [b, false]]) if (h > 0 && w(h) > 0.05) { const q = [p(s - deep(h), OFF - w(h), R + h), p(s + deep(h), OFF - w(h), R + h), p(s + deep(h), OFF + w(h), R + h), p(s - deep(h), OFF + w(h), R + h)]; g.quad(STONE, ...(up ? q : q.toReversed())); }
  const ring = (k, h) => [s - deep(wall) - k, s + deep(wall) + k, OFF - across(wall) - k, OFF + across(wall) + k, R + h];
  block(TRIM, ring(0.05, 22.6), ring(0.12, 23.1), ring(0.6, 24.5), ring(0.62, 25.5));
  // Tall narrow openings in the sides, which the Clifton tower has and the other one doesn't, and a wide one under the top.
  const panel = (k, h0, h1, half, arch) => {
    const out = (h) => OFF + k * (across(h) + 0.05), steps = arch ? stops(h1 - half * 1.6, h1, half * 0.4) : [h1], rows = [[h0, half], ...steps.map((h) => [h, arch ? half * sqrt(max(0, 1 - ((h - (h1 - half * 1.6)) / (half * 1.6)) ** 2)) : half])];
    for (let i = 0; i + 1 < rows.length; i++) { const [[a, u], [b, v]] = [rows[i], rows[i + 1]], q = [p(s - u, out(a), R + a), p(s + u, out(a), R + a), p(s + v, out(b), R + b), p(s - v, out(b), R + b)]; g.quad(DARK, ...(k > 0 ? q.toReversed() : q)); }
  };
  for (const k of [-1, 1]) { panel(k, 21.1, 22.4, 1.7); if (side) { panel(k, 1.2, 7.4, 0.8, true); panel(k, 9.8, 16.8, 0.8, true); } }
}
const WEST = -4.5, EASTERN = 209.7;
tower(WEST, { tall: (h) => 2.45 * (1 - ((h - 9.8) / 8.6) ** 2) ** 0.62 });
tower(EASTERN, { side: true, tall: (h) => (h < 14.2 ? 2.45 : 2.45 * sqrt(max(0, 1 - ((h - 14.2) / 4.2) ** 2))) });

// The Leigh Woods abutment is 34 m of red sandstone with a darker band at its top, and a causeway leads to it. The Clifton one is a low wall on the cliff.
const top = (s) => road(s) - 0.25;
block(RED, [-15, 8, -13.4, 13.6, 43], [-14.2, 6.6, -11.9, 12.1, top(0) - 2.6]);
block(BAND, [-14.6, 7, -12.3, 12.5, top(0) - 2.6], [-14.6, 7, -12.3, 12.5, top(0) - 1.9], [-14.2, 6.6, -11.9, 12.1, top(0) - 1.8], [-14.2, 6.6, -11.9, 12.1, top(0)]);
block(BAND, [-40, -14, -9.6, 9.8, 62], [-40, -14, -9.1, 9.3, top(-20)]);
block(BAND, [199, 219, -11.6, 12.6, 62], [199.8, 219, -10.9, 11.9, top(206)]);
block(BAND, [218, 262, -9.6, 11, 70], [218, 262, -9.3, 10.6, top(240)]);
const wall = (a, b) => { const [s0, m0] = a, [s1, m1] = b; bar(BAND, [s0, m0, road(s0) + 0.45], [s1, m1, road(s1) + 0.45], 0.4, 1.5); };
for (const [a, b] of [[[6.4, -11.7], [-14, -11.7]], [[-14, -11.7], [-14, -8.9]], [[-14, -8.9], [-40, -8.9]], [[6.4, 11.9], [-14, 11.9]], [[-14, 11.9], [-14, 9.1]], [[-14, 9.1], [-40, 9.1]], [[6.4, -11.7], [6.4, -5]], [[6.4, 11.9], [6.4, 5.8]], [[200, -10.7], [219, -10.7]], [[200, 11.7], [219, 11.7]], [[200, -10.7], [200, -5]], [[200, 11.7], [200, 5.8]], [[219, -9.1], [258, -9.1]], [[219, 10.4], [258, 10.4]]]) wall(a, b);

// The deck: planks under the road, a lattice girder at each edge, and a cross girder at each pair of rods.
const A = 5.5, B = 200.5, STEP = 2.4384, MID = 104.9, H = 4.75, CHAIN = 3.35, rods = Array.from({ length: 81 }, (_, i) => MID + (i - 40) * STEP);
run("metal #8b8d88", A, B, OFF + H - 0.1, OFF - H + 0.1, -0.22, -0.42);
for (const k of [-1, 1]) {
  const m = OFF + k * H, girder = OFF + k * CHAIN;
  run(PAINT, A, B, m + 0.09, m - 0.09, 1.28, 1.14); run(PAINT, A, B, m + 0.09, m - 0.09, -0.12, -0.3);
  run(PAINT, A, B, girder + 0.16, girder - 0.16, 0.62, 0.5); run(PAINT, A, B, girder + 0.05, girder - 0.05, 0.55, -0.75); run(PAINT, A, B, girder + 0.2, girder - 0.2, -0.7, -0.85);
  for (const s of rods) {
    const R = road(s), next = min(s + STEP, B);
    bar(PAINT, [s, m, R - 0.5], [s, m, R + 1.2], 0.14, 0.2);
    // Each post goes on as a fence that curves in at the top.
    bar(PAINT, [s, m, R + 1.2], [s, m, R + 2.1], 0.05); bar(PAINT, [s, m, R + 2.1], [s, m - k * 0.35, R + 2.5], 0.05);
    for (let j = 0; j < 4; j++) { const [a, b] = [j, j + 1].map((v) => mix(s, next, v / 4)); bar(PAINT, [a, m, road(a) - 0.15], [b, m, road(b) + 1.16], 0.035, 0.09); bar(PAINT, [a, m, road(a) + 1.16], [b, m, road(b) - 0.15], 0.035, 0.09); }
    bar(PAINT, [s, m, R - 0.45], [s, girder, R - 1.05], 0.09, 0.16);
  }
  for (const h of [1.5, 1.75, 2]) run(RUST, A, B, m + 0.012, m - 0.012, h + 0.012, h - 0.012, 40);
}
for (const s of rods) { const R = road(s); bar(PAINT, [s, OFF - CHAIN, R - 0.7], [s, OFF + CHAIN, R - 0.7], 0.12, 0.6); }

// Three chains, one above the other, on each side. A link is three rods long, and each rod hangs from the next chain in turn. The curve fits the scan.
const LOW = 83.45, CURVE = 0.00171, up = (s) => LOW + CURVE * (s - MID) ** 2, GAP = 0.58, SADDLE = [WEST, EASTERN], LINK = STEP * 3;
for (const k of [-1, 1]) {
  const m = OFF + k * CHAIN;
  for (let c = 0; c < 3; c++) {
    const drop = c * GAP, joints = [];
    for (let s = rods[0] + c * STEP - LINK; s < EASTERN; s += LINK) if (s > WEST + 0.5) joints.push(s);
    const line = [WEST, ...joints, EASTERN].map((s) => [s, m, up(s) - drop]);
    for (let i = 0; i + 1 < line.length; i++) bar(PAINT, line[i], line[i + 1], 0.42, 0.2);
    for (const q of line.slice(1, -1)) bar(PAINT, [q[0] - 0.22, m, q[2]], [q[0] + 0.22, m, q[2]], 0.52, 0.36);
    // Behind the towers the chains run straight down into the rock.
    for (const [from, way, ground] of [[SADDLE[0], -1, 79.6], [SADDLE[1], 1, 80.6]]) { const h = up(from) - drop, far = (h - ground) / 0.5; bar(PAINT, [from, m, h], [from + way * far, m, ground], 0.42, 0.2); }
  }
  rods.forEach((s, i) => { const c = i % 3; bar(PAINT, [s, m, road(s) + 0.5], [s, m, up(s) - c * GAP], 0.055); });
  // Small lights along the chains.
  for (const s of rods) bar(LAMP, [s - 0.07, m, up(s) + 0.17], [s + 0.07, m, up(s) + 0.17], 0.14);
}

const [folder, out] = process.argv.slice(2);
if (folder === "--save") writeFileSync(out, glb(g));
else if (folder) {
  const dir = mkdtempSync(join(tmpdir(), "bridge-")), file = join(dir, "clifton.glb"), zero = JSON.parse(readFileSync(join(folder, "scene.json"), "utf8")).hills.low, n2 = (v) => round(v * 100) / 100;
  try {
    writeFileSync(file, glb(g));
    await addLandmark(folder, file, {
      id: "clifton-suspension-bridge", name: "Clifton Suspension Bridge", building: "w511802239", at: place(HOME, 0), by: "jasoncartwright", replaces: ["w379999559", "w379999560"],
      road: { height: n2(BASE - zero), width: 14, ends: [place(-14), place(219)], along: ROAD.map(([s, h]) => [...place(s, 0), n2(h - zero)]) },
      source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, LIDAR Composite 1 m (2022), edited by OpenCities",
      notes: "Drawn in code by site/scripts/art/clifton-bridge.mjs. The line, the road's height, the towers' size, the curve of the chains and the abutments are measured from the Environment Agency's laser scan. The 81 pairs of rods, 8 feet apart, are published. The arches, the lattice, the railings, the lights and all colors are estimated from openly licensed photos.",
    }, console.log);
  } finally { rmSync(dir, { recursive: true }); }
}
