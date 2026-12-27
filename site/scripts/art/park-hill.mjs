// Park Hill in Sheffield, drawn in code: four long wings from 1961 that climb a hill under one level roof, joined by bridges. Every third floor is an open deck, the "streets in the sky".
// The outline comes from OpenStreetMap. The roof is level at 98.7 m above the sea everywhere, measured from the Environment Agency's laser scan of March 2021 (1 m), so the wings are 4 floors tall at one end and 13 at the other.
// The rhythm of the floors and bays and the colors are read from openly licensed photos: bright panels in the northern wing, and brick that gets lighter from floor to floor in the others. Which window has its panel on which side, and how the ground floors look, is estimated.
// Run with: node site/scripts/art/park-hill.mjs places/gb/sheffield
// Or save it as a file: node site/scripts/art/park-hill.mjs --save out.glb
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { DOWN, ground, UP } from "./football-ground.mjs";
import { glb, mix } from "./tools.mjs";

const { PI, cos, hypot, max, min } = Math;
/** Corners are meters east and north of `MID`. The model hangs on the map in the yard at `SPOT`, which is 79.5 m above the sea. */
const MID = [53.3802, -1.4577], SPOT = [-60, -72], STREET = 79.5, ROOF = 98.7 - STREET;
const WINGS = {
  north: [[-107.8, 26.9], [-103.0, 28.8], [-103.6, 30.6], [-125.0, 90.8], [-99.2, 145.3], [-97.9, 148.3], [-96.7, 151.3], [-96.0, 153.3], [-92.7, 154.2], [-92.2, 152.4], [-32.7, 174.1], [-30.4, 175.1], [-34.8, 186.2], [-49.9, 180.7], [-103.3, 161.5], [-104.7, 157.9], [-106.5, 158.7], [-107.8, 155.7], [-109.2, 152.8], [-110.5, 149.8], [-114.0, 142.8], [-136.3, 95.8], [-134.6, 94.7], [-136.5, 91.1], [-135.2, 87.7], [-136.5, 87.2], [-135.3, 84.2], [-122.9, 46.5], [-116.5, 28.7], [-116.3, 28.2], [-114.9, 24.3], [-110.3, 26.0]],
  west: [[-91.4, -96.2], [-92.5, -95.0], [-124.8, -60.0], [-122.1, -14.0], [-119.7, -11.5], [-118.5, -13.1], [-103.7, 0.4], [-104.8, 1.6], [-103.6, 2.8], [-102.4, 3.9], [-98.9, 5.0], [-96.6, 5.0], [-95.6, 4.9], [-95.7, 3.2], [-65.7, 1.6], [-65.7, 3.3], [-62.4, 3.2], [-60.3, 0.9], [-61.7, -0.2], [-33.2, -31.6], [-27.0, -25.6], [-26.9, -25.5], [-24.5, -28.2], [-24.4, -28.3], [-21.9, -25.9], [-24.3, -23.2], [-57.5, 13.5], [-99.5, 15.3], [-103.4, 15.5], [-106.1, 14.2], [-132.4, -9.4], [-132.5, -13.6], [-134.2, -13.6], [-136.9, -59.5], [-133.9, -68.2], [-105.0, -99.5], [-103.0, -104.8], [-102.2, -107.1], [-102.5, -109.2], [-102.7, -116.0], [-104.1, -136.4], [-105.5, -158.5], [-103.7, -158.6], [-104.1, -162.7], [-101.2, -165.7], [-102.6, -167.0], [-74.1, -197.6], [-72.9, -196.5], [-70.7, -198.8], [-71.1, -205.4], [-90.6, -223.1], [-97.5, -222.8], [-120.8, -196.6], [-124.1, -199.6], [-121.8, -201.9], [-127.9, -207.3], [-106.3, -230.4], [-105.0, -229.2], [-102.1, -232.4], [-98.1, -232.6], [-98.2, -234.3], [-91.4, -234.6], [-91.3, -233.0], [-86.8, -233.2], [-83.8, -230.4], [-82.8, -231.6], [-63.1, -213.9], [-64.5, -212.8], [-61.4, -210.1], [-61.1, -205.9], [-59.4, -205.9], [-59.1, -199.1], [-60.6, -199.1], [-60.4, -195.2], [-93.7, -158.8], [-90.9, -116.5], [-90.7, -110.0], [-90.3, -107.9], [-89.8, -100.6], [-90.6, -98.5]],
  south: [[-85.7, -96.5], [-81.9, -95.2], [-79.5, -101.8], [-73.4, -99.6], [-69.7, -98.3], [-26.4, -82.3], [-27.0, -80.9], [-23.7, -79.4], [-22.6, -79.9], [-20.9, -80.7], [-21.6, -82.5], [5.3, -94.9], [6.0, -93.5], [9.0, -94.8], [11.0, -96.8], [12.3, -100.4], [10.8, -100.9], [23.2, -137.5], [24.8, -136.8], [26.0, -139.5], [23.1, -145.7], [-11.2, -158.0], [-17.3, -155.3], [-18.1, -152.9], [-27.6, -125.2], [-29.6, -119.2], [-33.1, -120.3], [-32.1, -123.4], [-40.2, -125.9], [-39.3, -128.6], [-28.4, -159.2], [-26.8, -158.7], [-25.7, -162.7], [-21.8, -164.4], [-22.5, -165.8], [-16.3, -168.8], [-15.7, -167.3], [-11.9, -169.0], [-8.1, -167.6], [-7.5, -169.3], [27.0, -156.9], [26.4, -155.2], [30.5, -153.8], [32.3, -150.0], [33.9, -150.7], [36.8, -144.7], [35.1, -144.0], [37.0, -140.2], [35.1, -134.7], [19.7, -90.3], [17.8, -88.0], [13.6, -85.8], [-18.0, -71.0], [-22.8, -68.7], [-68.8, -85.3], [-83.6, -90.7], [-83.1, -92.2], [-82.7, -93.1], [-86.3, -94.5]],
  east: [[31.6, -79.9], [35.0, -83.5], [53.3, -66.4], [69.2, -51.6], [68.1, -50.2], [71.4, -47.5], [73.8, -13.3], [19.6, 47.9], [10.7, 39.6], [59.9, -15.5], [61.1, -14.5], [63.3, -16.8], [63.1, -20.1], [61.1, -20.0], [59.9, -39.6], [61.6, -39.7], [61.4, -43.2], [26.4, -74.4], [29.6, -77.7]],
};
/** Where the wings are only joined by bridges. */
const BRIDGES = [[[19.7, -90.3], [25.7, -85.2], [31.6, -79.9], [29.6, -77.7], [23.7, -83.0], [17.8, -88.0]], [[-103.4, 15.5], [-107.1, 25.1], [-107.8, 26.9], [-110.3, 26.0], [-109.6, 24.2], [-107.2, 17.4], [-106.1, 14.2]], [[-86.3, -94.5], [-91.4, -96.2], [-90.6, -98.5], [-85.7, -96.5]]];
/** How high the ground is beside the wings, as [east, north, meters above the sea], from the same scan. */
const GROUND = [[9, -106, 83.3], [14, -120, 83.2], [19, -134, 83.2], [18, -144, 86.0], [5, -149, 86.0], [-8, -154, 86.0], [-20, -138, 83.5], [-41, -133, 83.5], [-37, -145, 83.8], [-33, -157, 83.9], [-2, -171, 86.1], [11, -166, 86.1], [24, -161, 86.1], [36, -128, 82.9], [30, -112, 83.1], [24, -95, 81.1], [46, -77, 81.0], [63, -61, 81.0], [75, -44, 80.9], [76, -31, 79.7], [77, -18, 79.8], [70, -4, 78.7], [49, 19, 78.0], [28, 43, 74.6], [13, 46, 74.5], [14, 31, 74.6], [33, 10, 76.1], [52, -11, 78.3], [58, -30, 79.7], [55, -45, 81.1], [42, -57, 81.1], [29, -68, 81.0], [11, -81, 79.6], [-1, -76, 79.5], [-13, -70, 79.5], [-29, -68, 79.5], [-47, -74, 79.5], [-64, -81, 79.6], [-77, -85, 79.5], [-94, -89, 78.5], [-106, -75, 78.5], [-119, -62, 78.3], [-122, -55, 76.1], [-120, -37, 75.8], [-119, -20, 75.8], [-109, -9, 75.1], [-81, -1, 75.8], [-60, -6, 75.9], [-50, -18, 75.8], [-39, -30, 76.0], [-26, -17, 75.5], [-39, -3, 75.5], [-51, 11, 75.5], [-62, 17, 74.3], [-78, 17, 73.3], [-94, 18, 73.3], [-102, 21, 73.3], [-103, 39, 72.0], [-112, 62, 70.3], [-120, 85, 69.4], [-119, 96, 68.2], [-109, 117, 68.3], [-100, 137, 64.8], [-84, 152, 64.6], [-61, 160, 64.5], [-39, 169, 64.6], [-30, 182, 62.3], [-43, 186, 60.5], [-57, 181, 61.2], [-78, 174, 62.0], [-98, 167, 62.0], [-119, 138, 68.3], [-128, 121, 68.1], [-136, 103, 68.2], [-137, 79, 70.0], [-132, 64, 70.7], [-127, 50, 70.8], [-123, 37, 72.0], [-111, 14, 73.2], [-121, 5, 73.0], [-131, -4, 75.6], [-138, -19, 75.2], [-139, -36, 75.9], [-140, -54, 76.8], [-138, -65, 77.3], [-133, -74, 78.2], [-122, -86, 78.6], [-111, -98, 78.6], [-106, -126, 79.7], [-108, -147, 83.4], [-101, -173, 83.6], [-91, -184, 86.1], [-80, -196, 85.9], [-83, -212, 88.5], [-98, -218, 88.6], [-107, -208, 88.7], [-116, -198, 88.6], [-128, -212, 85.3], [-119, -221, 87.6], [-111, -230, 88.0], [-71, -225, 88.4], [-62, -189, 86.3], [-75, -175, 86.1], [-87, -161, 83.9], [-90, -154, 83.2], [-89, -138, 82.2], [-88, -122, 79.6], [-64, -99, 79.6], [-47, -93, 79.6], [-31, -87, 79.6], [-9, -91, 79.6]];

const FRAME = "concrete #a89a82", TOP = "concrete #7f7d78", INSIDE = "concrete #7d7466", GLASS = "glass #4d5c68", LIFT = "brick #a57a63", SHOP = "glass #39434b";
/** The colors of the floors from the roof down. `null` is a deck. */
const BRIGHT = ["paint #b9c63c", null, "paint #b9c63c", "paint #cf8f2e", null, "paint #cf8f2e", "paint #c63a2c", null, "paint #c63a2c", "paint #7e2a33", null, "paint #7e2a33", "paint #7e2a33"];
const EARTH = ["brick #cdb88e", null, "brick #cdb88e", "brick #b98f66", null, "brick #b98f66", "brick #a5694c", null, "brick #a5694c", "brick #7c5650", null, "brick #7c5650", "brick #7c5650"];
const FLOOR = 2.66, BAY = 3.6;

const landAt = (x, y) => { let sum = 0, w = 0; for (const [a, b, z] of GROUND) { const k = 1 / (hypot(a - x, b - y) ** 3 + 0.01); sum += k * z; w += k; } return sum / w - STREET; };

export function parkHill() {
  const { g, face, flat, solid, box } = ground({ spot: SPOT });
  for (const [name, plan] of Object.entries(WINGS)) {
    const colors = name === "north" ? BRIGHT : EARTH;
    flat(TOP, plan, ROOF - 0.5);
    for (let i = 0; i < plan.length; i++) {
      const a = plan[i], b = plan[(i + 1) % plan.length], l = hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l], P = (s, z, out = 0) => [mix(a[0], b[0], s / l) + n[0] * out, mix(a[1], b[1], s / l) + n[1] * out, z], N = [...n, 0];
      const low = min(landAt(...a), landAt(...b)) - 2.5;
      // The parapet, seen from both sides.
      face(FRAME, [P(0, ROOF - 0.7), P(l, ROOF - 0.7), P(l, ROOF), P(0, ROOF)], N); face(FRAME, [P(0, ROOF - 0.5, -0.02), P(l, ROOF - 0.5, -0.02), P(l, ROOF, -0.02), P(0, ROOF, -0.02)], N.map((v) => -v));
      // Short pieces are the plain ends and corners of the frame.
      if (l < 5.6) { face(l > 3 ? LIFT : FRAME, [P(0, low), P(l, low), P(l, ROOF - 0.7), P(0, ROOF - 0.7)], N); continue; }
      const bays = max(1, Math.round(l / BAY)), w = l / bays;
      for (let k = 0; k < bays; k++) {
        const s0 = k * w, s1 = s0 + w, land = min(landAt(...P(s0, 0)), landAt(...P(s1, 0)));
        for (let f = 0; f < 13; f++) {
          const top = ROOF - 0.7 - f * FLOOR, foot = top - FLOOR; if (top < land + 0.4) break;
          const m = colors[f], beam = 0.32, lo = max(foot, land - 2.5), last = foot < land + 1.2;
          // The edge of the floor above.
          face(FRAME, [P(s0, top - beam, 0.12), P(s1, top - beam, 0.12), P(s1, top, 0.12), P(s0, top, 0.12)], N); face(INSIDE, [P(s0, top - beam, 0.12), P(s1, top - beam, 0.12), P(s1, top - beam, -1.3), P(s0, top - beam, -1.3)], DOWN);
          if (last) { face(SHOP, [P(s0, land - 2.5), P(s1, land - 2.5), P(s1, top - beam), P(s0, top - beam)], N); break; }
          if (!m) {
            // An open deck: a dark wall set back behind a balustrade.
            face(INSIDE, [P(s0, lo, -1.3), P(s1, lo, -1.3), P(s1, top - beam, -1.3), P(s0, top - beam, -1.3)], N); face(TOP, [P(s0, lo, -1.3), P(s1, lo, -1.3), P(s1, lo, 0.12), P(s0, lo, 0.12)], UP);
            const d = (s0 + s1) / 2 - 0.45; face((k + f) % 3 ? GLASS : LIFT, [P(d, lo, -1.25), P(d + 0.9, lo, -1.25), P(d + 0.9, lo + 2, -1.25), P(d, lo + 2, -1.25)], N);
            for (let r = 0; r < 9; r++) { const u = mix(s0 + 0.2, s1 - 0.2, (r + 0.5) / 9); face(FRAME, [P(u - 0.09, lo, 0), P(u + 0.09, lo, 0), P(u + 0.09, lo + 0.95, 0), P(u - 0.09, lo + 0.95, 0)], N); } face(FRAME, [P(s0, lo + 0.92, 0.04), P(s1, lo + 0.92, 0.04), P(s1, lo + 1.08, 0.04), P(s0, lo + 1.08, 0.04)], N);
          } else {
            // A window with its panel, which changes sides from bay to bay.
            const wide = name === "north" ? 0.4 : 0.52, left = (k * 7 + f * 3) % 5 < 2, mid = left ? s0 + w * wide : s1 - w * wide;
            face(m, [P(left ? s0 : mid, lo), P(left ? mid : s1, lo), P(left ? mid : s1, top - beam), P(left ? s0 : mid, top - beam)], N); face(GLASS, [P(left ? mid : s0, lo), P(left ? s1 : mid, lo), P(left ? s1 : mid, top - beam), P(left ? mid : s0, top - beam)], N);
          }
        }
        // The posts of the frame.
        const p = s0, q = 0.17, o = 0.2; for (const [u, v, x, y, d] of [[p - q, p + q, o, o, N], [p - q, p - q, 0, o, [-(b[0] - a[0]), -(b[1] - a[1]), 0]], [p + q, p + q, o, 0, [b[0] - a[0], b[1] - a[1], 0]]]) face(FRAME, [P(u, land - 2.5, x), P(v, land - 2.5, y), P(v, ROOF - 0.7, y), P(u, ROOF - 0.7, x)], d);
      }
    }
  }
  // Bridges carry the decks from wing to wing.
  for (const plan of BRIDGES) for (const f of [1, 4, 7]) { const z = ROOF - 0.7 - (f + 1) * FLOOR; if (z < landAt(...plan[0]) + 3) continue; solid(FRAME, plan, z - 0.35, z + 1.1); flat(FRAME, plan, z - 0.35, DOWN); }
  // Lift rooms on the roof.
  for (const [x, y, w, d, h, turn] of [[-95, -101, 4.5, 5, 3, 20], [-76, -98, 4.5, 5, 3.6, 20], [13, -94, 5, 5, 2.9, -25], [32.5, -80, 4, 4, 3, 45], [-99, 6.5, 5, 4, 3, 0], [-110.5, 27, 4, 5, 3.6, 20], [12, 39.5, 4, 4, 3.6, 45], [-33.5, 177.5, 4, 6, 3.6, 20]]) box(LIFT, [x, y], w, d, ROOF - 0.6, ROOF + h, { turn, lid: TOP });
  return g;
}

const save = process.argv.indexOf("--save");
if (save > 0) writeFileSync(process.argv[save + 1], glb(parkHill()));
else if (process.argv[1]?.endsWith("park-hill.mjs")) {
  const dir = mkdtempSync(join(tmpdir(), "park-hill-")), file = join(dir, "park-hill.glb"), at = [MID[0] + SPOT[1] / 111320, MID[1] + SPOT[0] / (111320 * cos((MID[0] * PI) / 180))];
  writeFileSync(file, glb(parkHill()));
  await addLandmark(process.argv[2], file, {
    building: "w23032889", id: "park-hill", name: "Park Hill", by: "jasoncartwright", at, hollow: true,
    source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, National LIDAR Programme",
    notes: "Drawn in site/scripts/art/park-hill.mjs. The outline comes from OpenStreetMap. The roof is level at 98.7 m above the sea, measured from the Environment Agency's 1 m laser scan of March 2021. Floors, bays and colors are read from openly licensed photos. The order of the panels, the ground floors and the bridges' heights are estimated.",
  }, console.log);
  rmSync(dir, { recursive: true });
}
