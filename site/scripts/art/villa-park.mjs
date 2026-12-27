// Villa Park football ground in Birmingham, drawn in code.
// The roofs, the beam and ridge above them and the stands' outlines are measured from the Environment Agency's laser scan (LIDAR Composite 2022, first return, 1 m).
// Fronts, rows and colors are read from openly licensed photos, so parts smaller than about a meter are estimated, and so is the inside of the stands, which the scan can't see. Names, ads and crests are left out.
// The North Stand is drawn as it stood before its rebuilding began in 2026.
// Run with: node site/scripts/art/villa-park.mjs places/gb/birmingham
// Or save it as a file: node site/scripts/art/villa-park.mjs --save out.glb
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { DOWN, ground, steps, UP } from "./football-ground.mjs";
import { glb, mix } from "./tools.mjs";

const { PI, cos, sin } = Math;
/** The middle of the pitch, and how many degrees north of east its long side runs. "Along" is toward the North Stand, "across" is toward the Trinity Road Stand. Heights are above the pitch, which is 98.5 m above the sea. */
const MID = [52.509119, -1.884791], TURN = 124.6, SPOT = [0, 0];

// The far-away version keeps 18 colors, so the whole ground uses no more than that.
const CLARET = "paint #6d1f36", SKY = "paint #86b9dc", ROOF = "paint #d3d5d4", UNDER = "paint #8d9294", WHITE = "paint #ecedec", STEEL = "metal #3d4a4c", CLAD = "metal #aeb4b6", BRICK = "brick #9c4a35", STONE = "stone #d8cdb8", GLASS = "glass #5f7f92", GREY = "concrete #a5a39b", DARK = "metal #34393e", STEP = "concrete #9a9c9b", RIDGE = "metal #6b5a52";

export function villaPark() {
  const { g, face, flat, walls, wall, solid, box, tube, strip, seats, field } = ground({ turn: TURN, spot: SPOT });
  const FOOT = -2.5;
  field(0.05, { edge: [6, 3] });

  /** Two tiers of seats along one straight side. `at(s, d)` gives the spot `s` along the stand and `d` back from its front. */
  const stand = (at, [s0, s1], look, tiers) => {
    const far = [-look[0] * 400, -look[1] * 400], cuts = steps(s0, s1, 11).flatMap((s, i, all) => (i + 1 < all.length ? [s, mix(s, all[i + 1], 0.88)] : [s]));
    for (const [m, d0, d1, z0, z1, rows] of tiers) {
      const A = cuts.map((s) => [...at(s, d0), z0]), B = cuts.map((s) => [...at(s, d1), z1]), mid = [A[0][0] - far[0], A[0][1] - far[1]];
      seats(m, A, B, rows, { mid, every: 2, stairs: STEP });
      strip(WHITE, A.map(([x, y, z]) => [x, y, z - 1.2]), A, look);
      if (z0 > 3) strip(UNDER, A.map(([x, y, z]) => [x, y, z - 1.2]), B.map(([x, y, z]) => [x, y, z - 1.2]), DOWN);
      strip(DARK, B, B.map(([x, y, z]) => [x, y, z + 2.8]), look);
    }
  };
  /** A sheet of roof over a plan, with its underside and the edge around it. */
  const roof = (plan, h, thick = 0.9, top = ROOF) => { flat(top, plan, h); flat(UNDER, plan, (x, y) => h(x, y) - thick, DOWN); const turn = plan.reduce((t, a, i) => { const b = plan[(i + 1) % plan.length]; return t + a[0] * b[1] - b[0] * a[1]; }, 0) > 0 ? 1 : -1; plan.forEach((a, i) => { const b = plan[(i + 1) % plan.length]; face(WHITE, [[...a, h(...a) - thick], [...b, h(...b) - thick], [...b, h(...b)], [...a, h(...a)]], [(b[1] - a[1]) * turn, (a[0] - b[0]) * turn, 0]); }); };

  // ---------- Trinity Road Stand, on the west side: three tiers, with a road running under the back ----------
  const T = (x, y) => 24.4 + (y - 38) * 0.137;
  stand((s, d) => [s, 38 + d], [-66, 70], [0, -1, 0], [[SKY, 1, 19, 1, 8.4, 13], [CLARET, 17, 36, 11.4, 17.2, 11], [CLARET, 36, 50, 19.6, 27.2, 10]]);
  roof([[-70, 38], [74, 38], [74, 78], [44.5, 92.5], [-36, 92.5], [-70, 74]], T);
  const BACK = [[74, 38], [74, 80], [45, 97], [-36, 97], [-70, 77], [-70, 38]];
  // The front to the street is open below, then two rows of large windows in a brick frame, then cladding with the roof's steel outside.
  walls([[GREY, FOOT, 6.2], [BRICK, 6.2, 7.4], [GLASS, 7.4, 11], [BRICK, 11, 12], [GLASS, 12, 15.6], [BRICK, 15.6, 16.8], [CLAD, 16.8, 23.4]], BACK.slice(1, 5));
  flat(ROOF, [[74, 77], [74, 80], [45, 97], [-36, 97], [-70, 77], [-70, 73], [-36, 91.5], [44.5, 91.5]], 23.4);
  walls([[CLAD, 23.4, 29]], [[74, 78], [44.5, 92.5], [-36, 92.5], [-70, 74]]);
  for (const [u, k] of [[74, 1], [-70, -1]]) face(CLAD, [[u, 57, FOOT], [u, k > 0 ? 80 : 77, FOOT], [u, k > 0 ? 80 : 77, 23.4], [u, 57, 23.4]], [k, 0, 0]);
  for (let i = 1; i < 4; i++) { const [a, b] = [BACK[i], BACK[i + 1]], n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6); for (let j = 0; j <= n; j++) { const [x, y] = [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]; box(BRICK, [x, y], 0.9, 0.9, FOOT, 16.8); } }
  for (const u of steps(-66, 70, 9.7)) {
    const end = u < -36 ? mix(74, 92.5, (u + 70) / 34) : u > 44.5 ? mix(92.5, 78, (u - 44.5) / 29.5) : 92.5, peak = [u, end - 1, T(0, end) + 4.2], out = [u, end + 4.6, 23.4];
    tube(STEEL, [u, 39, T(0, 39) + 0.4], peak, 0.26, 0.3, 5); tube(STEEL, peak, out, 0.26, 0.26, 5); tube(STEEL, out, [u, end + 4.6, 16.8], 0.22, 0.22, 4);
    for (const t of [0.4, 0.7]) { const y = mix(39, end - 1, t); tube(STEEL, [u, y, T(0, y)], [u, y, mix(T(0, 39) + 0.4, peak[2], t)], 0.16, 0.16, 4); tube(STEEL, [u, y, T(0, y)], [u, mix(39, end - 1, t + 0.28), mix(T(0, 39) + 0.4, peak[2], t + 0.28)], 0.14, 0.14, 4); }
  }

  // ---------- Doug Ellis Stand, on the east side: two tiers under a thin roof that nothing holds up at the front ----------
  const D = (x, y) => 23.8 + (y + 37) * 0.058;
  stand((s, d) => [s, -37 - d], [-58, 70], [0, 1, 0], [[SKY, 0.5, 15.5, 1, 7, 11], [CLARET, 14, 31, 10.4, 18.6, 13]]);
  roof([[-65, -37], [-65, -70], [72, -70], [72, -37]], D, 1.5);
  walls([[BRICK, FOOT, 10.5], [CLAD, 10.5, 20.6]], [[-65, -70], [72, -70]]);
  for (const [u, k] of [[-65, -1], [72, 1]]) { face(BRICK, [[u, -70, FOOT], [u, -48, FOOT], [u, -48, 9], [u, -70, 17]], [k, 0, 0]); face(GLASS, [[u, -70, 17], [u, -48, 9], [u, -44, 21.8], [u, -70, 20.4]], [k, 0, 0]); }
  for (const u of steps(-62, 69, 7.7)) box(BRICK, [u, -70.3], 1, 0.8, FOOT, 10.5);

  // ---------- Holte End, on the south side: the largest stand, with a raised ridge across its roof ----------
  const H = (x) => (x > -76 ? 25.2 + (-60 - x) * 0.15 : 28.1 + (-81 - x) * 0.04);
  stand((s, d) => [-60 - d, s], [-55, 41], [1, 0, 0], [[SKY, 1, 25, 1, 10.2, 17], [CLARET, 24, 48, 13, 25, 17]]);
  roof([[-60, 43], [-60, -40], [-66, -40], [-66, -57], [-78, -57], [-78, 43]], H);
  roof([[-78, 43], [-78, -57], [-117, -57], [-117, 30], [-92, 43]], H, 1.2);
  solid(RIDGE, [[-76, -56.8], [-76, 42.8], [-81, 42.8], [-81, -56.8]], 26, 31.4, ROOF);
  strip(ROOF, [[-76, -56.8, 28], [-76, 42.8, 28]], [[-76.2, -56.8, 31.4], [-76.2, 42.8, 31.4]], [1, 0, 0]);
  // Skylights on the roof behind the ridge.
  for (const v of steps(-48, 24, 9)) for (const u of [-88, -97, -106]) flat(UNDER, [[u - 3.4, v - 0.9], [u + 3.4, v - 0.9], [u + 3.4, v + 0.9], [u - 3.4, v + 0.9]], (x) => H(x) + 0.12);
  walls([[BRICK, FOOT, 15.5], [CLAD, 15.5, 26.8]], [[-92, 42], [-116, 29.5], [-116, -56], [-66, -56]]);
  for (const v of steps(-50, 26, 6.3)) tube(STEEL, [-116.3, v, 14], [-116.3, v, 27.4], 0.18, 0.18, 4);
  // The brick front: a wide block with gables, two flights of steps and a terrace between them.
  const F = -120.5;
  walls([[BRICK, FOOT, 4.2], [STONE, 4.2, 4.7], [BRICK, 4.7, 15]], [[-116, 14], [F, 14], [F, -37], [-116, -37]]); flat(ROOF, [[-116, 14], [F, 14], [F, -37], [-116, -37]], 15);
  const gable = (v, w, top, rounded) => { const pts = rounded ? [[-w, 15], [-w, 16.4], [-w * 0.62, 16.8], [-w * 0.5, 18.4], ...steps(180, 0, 22.5).map((a) => [w * 0.38 * cos((a * PI) / 180), 18.4 + (top - 18.4) * sin((a * PI) / 180)]), [w * 0.5, 18.4], [w * 0.62, 16.8], [w, 16.4], [w, 15]] : [[-w, 15], [-w, 15.8], [0, top], [w, 15.8], [w, 15]]; for (const [x, n] of [[F - 0.4, -1], [F + 1.2, 1]]) { const mid = [x, v, 15.2]; for (let i = 0; i + 1 < pts.length; i++) face(BRICK, [mid, [x, v + pts[i][0], pts[i][1]], [x, v + pts[i + 1][0], pts[i + 1][1]]], [n, 0, 0]); } for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]]; face(STONE, [[F - 0.6, v + a[0], a[1]], [F + 1.4, v + a[0], a[1]], [F + 1.4, v + b[0], b[1]], [F - 0.6, v + b[0], b[1]]], [0, 0, 1]); } };
  for (const [v, w, top, r] of [[-34, 4.6, 18.6], [-23, 5, 18.6], [-11.5, 6.4, 22.4, true], [0, 5, 18.6], [11, 4.6, 18.6]]) { box(BRICK, [F, v], 1, w * 2, FOOT, 15); gable(v, w, top, r); wall([[GLASS, 9.6, 12]], [F - 0.62, v - w * 0.45], [F - 0.62, v + w * 0.45], [-1, 0, 0]); wall([[GLASS, 5.6, 7.8]], [F - 0.62, v - w * 0.3], [F - 0.62, v + w * 0.3], [-1, 0, 0]); }
  solid(BRICK, [[F - 0.5, -3], [F - 0.5, -20], [-134, -20], [-134, -3]], FOOT, 7.6, GREY);
  for (const [a, b] of [[-3, 13], [-36, -20]]) for (let i = 0; i < 12; i++) { const x0 = mix(-121, -139, i / 12), x1 = mix(-121, -139, (i + 1) / 12), z = mix(9.6, 2.4, i / 12); solid(STEP, [[x0, a], [x1, a], [x1, b], [x0, b]], FOOT, z); }
  for (const v of [-37, -20, -3, 14]) for (let i = 0; i < 4; i++) box(BRICK, [mix(-122, -139, i / 3), v], 1, 1, FOOT, mix(12, 5.4, i / 3), { lid: STONE });

  // ---------- North Stand: two tiers in rough concrete, under a roof hung from one long beam ----------
  const N = (x) => (x < 72.5 ? 23.4 - (x - 60) * 0.05 : 22.5 + (x - 72.5) * 0.075);
  stand((s, d) => [60 + d, s], [-31, 33], [-1, 0, 0], [[SKY, 1, 15, 1, 6.6, 10], [CLARET, 15, 35, 11.4, 20.2, 14]]);
  roof([[60, 35], [60, -33], [72.5, -33], [72.5, 35]], N); roof([[72.5, 35], [72.5, -33], [102, -33], [102, 35]], N);
  box(WHITE, [73, 0.8], 1.5, 76, 24.4, 27);
  for (const v of [-35.6, 37.2]) { box(GREY, [73, v], 2.6, 2.4, FOOT, 27.2); }
  for (const v of steps(-30, 32, 6.9)) { tube(WHITE, [73, v, 26.6], [61, v, N(61) + 0.2], 0.16, 0.16, 4); tube(WHITE, [73, v, 26.6], [90, v, N(90) + 0.2], 0.16, 0.16, 4); }
  walls([[GREY, FOOT, 5], [DARK, 5, 6.4], [GREY, 6.4, 9.6], [DARK, 9.6, 11], [GREY, 11, 14.2], [DARK, 14.2, 15.6], [GREY, 15.6, 23.6]], [[102, -33], [102, 35]]);
  for (const v of [-33, 35]) face(GREY, [[102, v, FOOT], [80, v, FOOT], [80, v, 11], [96, v, 19.6], [102, v, 23.6]], [0, v, 0]);
  for (const v of steps(-33, 35, 8.5)) box(GREY, [102.4, v], 1.4, 1.2, FOOT, 23.8);

  // ---------- Low buildings in two of the corners ----------
  solid(BRICK, [[74, 36], [92, 36], [92, 56], [74, 56]], FOOT, 10, ROOF);
  solid(BRICK, [[74, -33.5], [102, -33.5], [102, -48], [76, -52]], FOOT, 7.2, ROOF);
  return g;
}

const save = process.argv.indexOf("--save");
if (save > 0) writeFileSync(process.argv[save + 1], glb(villaPark()));
else if (process.argv[1]?.endsWith("villa-park.mjs")) {
  const dir = mkdtempSync(join(tmpdir(), "villa-park-")), file = join(dir, "villa-park.glb");
  writeFileSync(file, glb(villaPark()));
  await addLandmark(process.argv[2], file, {
    building: "w23136743", id: "villa-park", name: "Villa Park", by: "jasoncartwright", at: MID,
    source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, LIDAR Composite",
    notes: "Drawn in site/scripts/art/villa-park.mjs. Roofs and outlines measured from the Environment Agency's 1 m laser scan. Fronts and colors read from open photos. The seats and tiers under the roofs, and parts under about 1 m, are estimated. The North Stand is as it stood before its rebuilding began in 2026. Names, crests and ads are left out.",
  }, console.log);
  rmSync(dir, { recursive: true });
}
