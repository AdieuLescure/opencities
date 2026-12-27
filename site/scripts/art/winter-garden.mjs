// The Winter Garden in Sheffield, drawn in code: a glasshouse of larch arches that steps up toward its middle, with palms inside its glass ends.
// The outline comes from OpenStreetMap. The four heights of the arches (12, 15, 18 and 21 m) and where they step are measured from the Environment Agency's laser scan of March 2021 (1 m).
// The timber, the glass ends and the low glass sides are read from openly licensed photos. The number of arches and the plants are estimated.
// Run with: node site/scripts/art/winter-garden.mjs places/gb/sheffield
// Or save it as a file: node site/scripts/art/winter-garden.mjs --save out.glb
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { DOWN, ground, steps, UP } from "./football-ground.mjs";
import { glb } from "./tools.mjs";

const { PI, abs, cos, hypot, sin } = Math;
/** The middle of the outline, and how many degrees its long side points north of east. "u" runs along it and "v" across it, in meters. */
const MID = [53.379881, -1.468012], TURN = 59.93;
const LARCH = "paint #b5622c", DEEP = "paint #8f4a22", PANE = "paint #b4c6c6", GLASS = "glass #6f8a8c", STEEL = "metal #8b9294", LEAF = "plain #4f7a3a", LEAF2 = "plain #6b9147", TRUNK = "plain #6b5138", STONE = "stone #c2b08c";
/** Where the arches change height, along u: [from, to, height at the top]. */
const STAGES = [[-40.2, -30.6, 12.2], [-30.6, -23.4, 15.2], [-23.4, -13.6, 18.2], [-13.6, 7.6, 21.2], [7.6, 16.6, 18.2], [16.6, 23.4, 15.2], [23.4, 33.2, 12.2]], AXIS = 2.4, HALF = 10.9;

export function winterGarden() {
  const { g, face, flat, wall, box, tube } = ground({ turn: TURN });
  // An arch is steep at its feet and round at its top. `t` runs from -1 to 1.
  const foot = 0.2, at = (u, t, h, out = 0) => { const v = t * HALF, z = foot + (h - foot) * (1 - abs(t) ** 2.45), e = 0.01, dz = (h - foot) * ((1 - abs(t + e) ** 2.45) - (1 - abs(t - e) ** 2.45)) / (2 * e * HALF), l = hypot(1, dz); return [u, AXIS + v + (-dz / l) * out, z + out / l]; };
  const ts = Array.from({ length: 25 }, (_, i) => { const s = i / 12 - 1; return Math.sign(s) * (1 - (1 - abs(s)) ** 1.25); });
  const rib = (u, h, deep = 0.75, wide = 0.42) => { for (let i = 0; i + 1 < ts.length; i++) { const [a, b] = [ts[i], ts[i + 1]], n = [0, (a + b) / 2, 0.4]; const P = (x, t, o) => at(u + x * wide / 2, t, h, o); face(LARCH, [P(-1, a, 0.12), P(1, a, 0.12), P(1, b, 0.12), P(-1, b, 0.12)], n); face(DEEP, [P(-1, a, -deep), P(1, a, -deep), P(1, b, -deep), P(-1, b, -deep)], n.map((v) => -v)); for (const x of [-1, 1]) face(LARCH, [P(x, a, 0.12), P(x, b, 0.12), P(x, b, -deep), P(x, a, -deep)], [x, 0, 0]); } };
  for (const [a, b, h] of STAGES) {
    const us = steps(a, b, 3.4); for (const [i, u] of us.entries()) rib(i === 0 ? u + 0.25 : i === us.length - 1 ? u - 0.25 : u, h);
    // Panes between the arches, with thin bars.
    for (let i = 3; i + 4 < ts.length; i++) { const [s, t] = [ts[i], ts[i + 1]], n = [0, (s + t) / 2, 0.4], P = (u, x, o = -0.05) => at(u, x, h, o); face(PANE, [P(a, s), P(b, s), P(b, t), P(a, t)], n); face(PANE, [P(a, s, -0.12), P(b, s, -0.12), P(b, t, -0.12), P(a, t, -0.12)], n.map((v) => -v)); const w = 0.012; face(STEEL, [P(a, s - w, 0.03), P(b, s - w, 0.03), P(b, s + w, 0.03), P(a, s + w, 0.03)], n); }
  }
  // Glass closes each step.
  for (let i = 0; i + 1 < STAGES.length; i++) { const [p, q] = [STAGES[i], STAGES[i + 1]], up = q[2] > p[2], lo = Math.min(p[2], q[2]), hi = Math.max(p[2], q[2]), u = q[0]; for (let k = 0; k + 1 < ts.length; k++) face(GLASS, [at(u, ts[k], lo, -0.1), at(u, ts[k + 1], lo, -0.1), at(u, ts[k + 1], hi, -0.1), at(u, ts[k], hi, -0.1)], [up ? -1 : 1, 0, 0]); }
  // The two ends: a glass wall set back under the first arch, with steel bars and doors.
  for (const [u, h, o] of [[-38.6, 12.2, -1], [31.6, 12.2, 1]]) {
    const top = (v) => at(u, (v - AXIS) / HALF, h, -0.7)[2]; const vs = steps(AXIS - 10.2, AXIS + 10.2, 1.7);
    for (let i = 0; i + 1 < vs.length; i++) { const [a, b] = [vs[i], vs[i + 1]]; for (const k of [1, -1]) wall([[GLASS, 0, Math.max(0.3, top(a)), Math.max(0.3, top(b)), 0]], [u, a], [u, b], [o * k, 0, 0]); tube(STEEL, [u + o * 0.08, a, 0], [u + o * 0.08, a, Math.max(0.3, top(a))], 0.05, 0.05, 4); }
    for (let z = 2.6; z < 11; z += 2.1) { const inner = vs.filter((v) => top(v) > z); if (inner.length > 1) tube(STEEL, [u + o * 0.08, inner[0], z], [u + o * 0.08, inner.at(-1), z], 0.05, 0.05, 4); }
    for (const v of [AXIS - 5.4, AXIS + 5.4]) box(STEEL, [u + o * 0.4, v], 0.8, 3, 0, 2.7);
  }
  // Low flat glass roofs along both sides, over stone walls.
  for (const [a, b, o] of [[-9.1, AXIS - HALF + 2.3, -1], [14.3, AXIS + HALF - 2.3, 1]]) { const p = [[-37, a], [30.6, a], [30.6, b], [-37, b]]; flat(PANE, p, 6.2); flat(PANE, p, 6, DOWN); wall([[STONE, -0.5, 1], [GLASS, 1, 5.7], [STEEL, 5.7, 6.3]], [-37, a], [30.6, a], [0, o, 0]); for (const [u, n] of [[-37, -1], [30.6, 1]]) wall([[GLASS, -0.3, 6.2]], [u, a], [u, b], [n, 0, 0]); for (const u of steps(-37, 30.6, 3.4)) tube(STEEL, [u, a + o * 0.05, 0], [u, a + o * 0.05, 6.2], 0.08, 0.08, 4); }
  // Palms and beds, seen through the ends.
  const palm = (u, v, h, r) => { tube(TRUNK, [u, v, 0], [u, v, h], 0.22, 0.16, 6); for (let i = 0; i < 9; i++) { const a = (i * 2 * PI) / 9, c = [cos(a), sin(a)], m = [u + c[0] * r * 0.55, v + c[1] * r * 0.55, h + r * 0.35], e = [u + c[0] * r, v + c[1] * r, h - r * 0.25], w = [-c[1] * 0.32, c[0] * 0.32]; for (const n of [UP, DOWN]) { face(i % 2 ? LEAF : LEAF2, [[u, v, h], [m[0] + w[0], m[1] + w[1], m[2]], [m[0] - w[0], m[1] - w[1], m[2]]], n); face(i % 2 ? LEAF : LEAF2, [[m[0] + w[0], m[1] + w[1], m[2]], e, [m[0] - w[0], m[1] - w[1], m[2]]], n); } } };
  for (const [u, v, h, r] of [[-32, 1, 6, 2.6], [-27, 6, 8, 3], [-20, -1, 9.5, 3.2], [-12, 5, 12, 3.4], [-3, 1, 13, 3.6], [6, 5, 11, 3.2], [14, 0, 9, 3], [21, 5, 7.5, 2.8], [27, 1.5, 6, 2.6]]) { palm(u, v, h, r); for (let i = 0; i < 5; i++) { const a = i * 1.3 + u, x = u + 2 * cos(a), y = v + 1.7 * sin(a), s = 1 + (i % 3) * 0.35; tube(i % 2 ? LEAF : LEAF2, [x, y, 0.4], [x, y, 1.4 * s + 0.6], 1.1 * s, 0.35, 6); } box(STONE, [u, v], 6, 5.4, 0, 0.5, { turn: 45, lid: LEAF }); }
  return g;
}

const save = process.argv.indexOf("--save");
if (save > 0) writeFileSync(process.argv[save + 1], glb(winterGarden()));
else if (process.argv[1]?.endsWith("winter-garden.mjs")) {
  const dir = mkdtempSync(join(tmpdir(), "winter-garden-")), file = join(dir, "winter-garden.glb");
  writeFileSync(file, glb(winterGarden()));
  await addLandmark(process.argv[2], file, {
    building: "w103906516", id: "winter-garden", name: "Winter Garden", by: "jasoncartwright", at: MID,
    source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, National LIDAR Programme",
    notes: "Drawn in site/scripts/art/winter-garden.mjs. The outline comes from OpenStreetMap, and the four heights of the arches are measured from the Environment Agency's 1 m laser scan of March 2021. Timber and glass are read from openly licensed photos. The number of arches, the low sides and the plants are estimated.",
  }, console.log);
  rmSync(dir, { recursive: true });
}
