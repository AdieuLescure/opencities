// Draws Elland Road football ground: the tall East Stand with its long roof, and the lower stands that run around the other three sides.
//   node site/scripts/art/leeds-elland-road.mjs places/gb/leeds
// The roofs and the stands' outlines are measured from the Environment Agency's laser scan. The rows of seats, the fronts and the colors are estimated. Names, ads and crests are left out.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { DOWN, ground, UP } from "./football-ground.mjs";
import { glb, mix } from "./tools.mjs";

const { PI, cos, sin, hypot } = Math;
/** The middle of the pitch, and how many degrees north of east the "along" direction runs, which is toward the East Stand. Heights are above the pitch, 38.5 m above the sea. */
const MID = [53.777811, -1.572164], TURN = 29;
const BLUE = "paint #2a56a5", GOLD = "paint #e9c53c", ROOF = "paint #c9cdce", UNDER = "paint #8c9396", WHITE = "paint #eceeee", CLAD = "paint #dfe3e5", DARK = "metal #33393f", BRICK = "brick #8a4a3a", GLASS = "glass #3f5866", STEP = "concrete #9a9c9b", PANEL = "paint #3b66ad";

/** A line around the ground, from the south stand's western end, past the east side and the north, and down the west side. Each part has the same number of spots, so lines further in and out fit together. */
function loop({ west, north, east, south, r, from, to, z = 0, n = [9, 7, 10, 7, 9, 7, 13] }) {
  const out = [], h = typeof z === "function" ? z : () => z, add = (x, y, part, t) => out.push([x, y, h(part, t)]), line = (a, b, c, part) => { for (let i = part ? 1 : 0; i <= c; i++) add(mix(a[0], b[0], i / c), mix(a[1], b[1], i / c), part, i / c); }, arc = (x, y, a, c, part) => { for (let i = 1; i <= c; i++) { const q = ((a + (90 * i) / c) * PI) / 180; add(x + r * cos(q), y + r * sin(q), part, i / c); } };
  line([from, south], [east - r, south], n[0], 0); arc(east - r, south + r, -90, n[1], 1); line([east, south + r], [east, north - r], n[2], 2); arc(east - r, north - r, 0, n[3], 3); line([east - r, north], [west + r, north], n[4], 4); arc(west + r, north - r, 90, n[5], 5); line([west, north - r], [west, to], n[6], 6);
  return out;
}

function ellandRoad() {
  const { g, face, wall, walls, box, tube, strip, seats, field, flat } = ground({ turn: TURN });
  const inward = (line) => (i) => [-line[i][0], -line[i][1], 0], outward = (line) => (i) => [line[i][0], line[i][1], 0], up = (line, z) => line.map(([x, y, h]) => [x, y, h + z]), at = (line, z) => line.map(([x, y]) => [x, y, z]);
  field(0.12, { edge: [5, 4], turned: 90 });

  // ---------- The lower seats, all the way around ----------
  const front = loop({ west: -38.6, north: 57.4, east: 38.6, south: -58.2, r: 4, from: -38, to: -60, z: 1.1 }), back = loop({ west: -67.5, north: 85.5, east: 64, south: -87, r: 28, from: -38, to: -77, z: (part) => ([2].includes(part) ? 11 : 10.6) });
  strip(BLUE, at(front, -0.4), front, inward(front)); seats(BLUE, front, back, 24, { every: 3, stairs: STEP });
  strip(DARK, back, up(back, 2.2), inward(back));

  // ---------- The low roofs: a ridge along the west and south stands and around the corners, and one slope over the north stand ----------
  const Z = (corner, north) => (part, t) => (part === 4 ? north : part === 3 ? mix(corner, north, t) : part === 5 ? mix(north, corner, t) : corner), thick = 0.8;
  const eave = loop({ west: -40, north: 60.4, east: 41, south: -59.6, r: 5, from: -38, to: -77.4, z: Z(13.2, 14.4) }), ridge = loop({ west: -57, north: 72, east: 58, south: -78.5, r: 21, from: -38, to: -77.4, z: Z(16.6, 13.9) }), rear = loop({ west: -70.6, north: 88.4, east: 69, south: -89.4, r: 32, from: -38, to: -77.4, z: Z(12.4, 13) });
  const parts = [[0, 17], [26, front.length]]; // Everything but the east side.
  for (const [a, b] of parts) {
    const [e, m, r] = [eave, ridge, rear].map((l) => l.slice(a, b));
    strip(ROOF, e, m, UP); strip(ROOF, m, r, UP); strip(UNDER, up(e, -thick), up(m, -thick), DOWN); strip(UNDER, up(m, -thick), up(r, -thick), DOWN);
    strip(WHITE, up(e, -1.1), up(e, 0.1), inward(e)); strip(BLUE, up(e, -1.5), up(e, -1.1), inward(e)); strip(WHITE, up(r, -thick), up(r, 0.1), outward(r));
    // The outer walls: brick at the foot, then pale sheets, with a blue band under the roof.
    const w = r.map(([x, y, z]) => [x * 0.992, y * 0.992, z]); strip(BRICK, at(w, -2), at(w, 3.4), outward(w)); strip(CLAD, at(w, 3.4), at(w, 9.6), outward(w)); strip(PANEL, at(w, 9.6), up(w, -0.6), outward(w)); strip(DARK, at(w, 9), up(w, -0.6), inward(w));
    for (let i = 0; i + 1 < w.length; i++) { const [p, q] = [w[i], w[i + 1]], l = hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, (p[0] - q[0]) / l], s = n[0] * p[0] + n[1] * p[1] < 0 ? -1 : 1, o = (v, t) => [mix(p[0], q[0], t) + n[0] * s * v, mix(p[1], q[1], t) + n[1] * s * v]; if (l > 5) { wall([[DARK, -1.4, 1.6]], o(0.06, 0.2), o(0.06, 0.45), [n[0] * s, n[1] * s, 0]); wall([[GLASS, 5, 6.6]], o(0.06, 0.15), o(0.06, 0.85), [n[0] * s, n[1] * s, 0]); } for (const c of [0]) tube(WHITE, [...o(0.25, c), -1.5], [...o(0.25, c), 12], 0.16, 0.16, 5); }
    // Posts hold the roof up in front of the last rows.
    m.forEach(([x, y, z], i) => { if (i % 2 === 0 && a + i !== 8) tube(WHITE, [x * 0.93, y * 0.93, 5.4], [x * 0.93, y * 0.93, z - thick - 0.4], 0.16, 0.16, 6); });
  }
  // The open ends of the west and south stands, and where the roofs meet the East Stand.
  for (const [i, n] of [[0, [-1, 0, 0]], [front.length - 1, [0, -1, 0]]]) { const o = [front[i], back[i], rear[i], ridge[i], eave[i]], b = rear[i], f = front[i]; for (const s of [1, -1]) { const d = n.map((v) => v * s); face(CLAD, [[f[0], f[1], -2], [b[0], b[1], -2], [b[0], b[1], b[2]], [o[1][0], o[1][1], o[1][2]], f], d); face(CLAD, [[...o[1].slice(0, 2), o[1][2]], b, ridge[i], [mix(ridge[i][0], o[1][0], 0.4), mix(ridge[i][1], o[1][1], 0.4), 9]], d); } }

  // ---------- The East Stand: two rows of seats with glass boxes between them, under one long roof ----------
  const [Y0, Y1] = [-57.4, 55.4], row = (x, z) => Array.from({ length: 23 }, (_, i) => [x, mix(Y0 + 1, Y1 - 1, i / 22), z]);
  { const f = row(59, 17.4), b = row(88, 30.5); seats(BLUE, f, b, 24, { every: 3, stairs: STEP }); strip(CLAD, up(f, -1.6), up(f, 0.9), [-1, 0, 0]); strip(UNDER, up(f, -1.6), row(88, 27), DOWN); strip(DARK, b, row(88, 32.6), [-1, 0, 0]); strip(GLASS, row(64, 11), row(64, 16.2), [-1, 0, 0]); strip(WHITE, row(63.8, 13.3), row(63.8, 13.8), [-1, 0, 0]); }
  const top = (x) => (x < 75 ? mix(26.6, 35.3, (x - 40.6) / 34.4) : mix(35.3, 32, (x - 75) / 17.6)), line = (x, z = 0) => [[x, Y0, top(x) + z], [x, Y1, top(x) + z]];
  for (const [a, b] of [[40.6, 75], [75, 92.6]]) { strip(ROOF, line(a), line(b), UP); strip(UNDER, line(a, -1.4), line(b, -1.4), DOWN); }
  strip(WHITE, line(40.6, -1.6), line(40.6, 0.1), [-1, 0, 0]); strip(BLUE, line(40.6, -2.2), line(40.6, -1.6), [-1, 0, 0]); strip(WHITE, line(92.6, -1.5), line(92.6, 0.1), [1, 0, 0]);
  for (let i = 0; i <= 12; i++) { const y = mix(Y0 + 0.6, Y1 - 0.6, i / 12); face(WHITE, [[41, y, top(41) + 0.05], [75, y, top(75) + 0.05], [75, y, top(75) + 0.9], [41, y, top(41) + 0.4]], [0, 1, 0]); face(WHITE, [[41, y, top(41) + 0.05], [75, y, top(75) + 0.05], [75, y, top(75) + 0.9], [41, y, top(41) + 0.4]], [0, -1, 0]); }
  // Its ends and its back.
  for (const [y, s] of [[Y0, -1], [Y1, 1]]) { for (const d of [s, -s]) { const n = [0, d, 0], e = y - (d === s ? 0 : s * 0.4); face(BRICK, [[62, e, -2], [92, e, -2], [92, e, 6], [62, e, 6]], n); face(CLAD, [[62, e, 6], [92, e, 6], [92, e, top(92) - 1], [75, e, top(75) - 1], [62, e, top(62) - 1]], n); face(CLAD, [[44, e, top(44) - 1.2], [62, e, 17], [62, e, top(62) - 1]], n); } for (const [z0, z1] of [[8, 9.4], [16.6, 17.4]]) wall([[PANEL, z0, z1]], [62, y + s * 0.06], [92, y + s * 0.06], [0, s, 0]); for (let j = 0; j < 4; j++) wall([[GLASS, 20 + j * 2.6, 21.6 + j * 2.6]], [79, y + s * 0.06], [90, y + s * 0.06], [0, s, 0]); }
  walls([[BRICK, -2, 6], [CLAD, 6, 11], [GLASS, 11, 13.4], [CLAD, 13.4, 19], [GLASS, 19, 21.4], [CLAD, 21.4, 28.4], [PANEL, 28.4, top(92.4) - 1.2]], [[92, Y0], [92, Y1]]);
  for (let i = 0; i <= 14; i++) { const y = mix(Y0 + 0.4, Y1 - 0.4, i / 14); box(WHITE, [92.4, y], 0.8, 0.5, -2, top(92) - 1.2); }
  // The glass entrance, with the escalators above it.
  box(GLASS, [97.4, 1.4], 10, 27, -2, 17, { lid: ROOF }); box(CLAD, [97.4, 1.4], 10.4, 27.4, 16.4, 17.3, { lid: ROOF }); box(GLASS, [107, 0.6], 9.4, 21, -2, 2.6, { lid: ROOF }); box(BLUE, [107, 0.6], 10, 21.6, 2.4, 3.2, { lid: ROOF }); for (let i = 0; i <= 9; i++) box(WHITE, [102.5, mix(-11.8, 14.6, i / 9)], 0.3, 0.3, -2, 16.4); for (let j = 1; j < 5; j++) box(WHITE, [102.5, 1.4], 0.25, 27, -2 + j * 3.8, -1.7 + j * 3.8);

  // The dugouts, the tunnel, and a row of gold seats at the front of the west side.
  for (const y of [-9, 9]) box(GLASS, [-36.6, y], 1.6, 8, 0, 2, { lid: WHITE }); flat(STEP, [[-68, -60], [68, -60], [68, 86], [-68, 86]], 0.05); strip(GOLD, [[-38.4, -40, 1.15], [-38.4, 40, 1.15]], [[-39.4, -40, 1.6], [-39.4, 40, 1.6]], [1, 0, 1]);
  return g;
}

const file = glb(ellandRoad());
if (process.argv[2] === "--save") writeFileSync(process.argv[3], file);
else if (process.argv[2]) {
  const dir = mkdtempSync(join(tmpdir(), "landmark-")), path = join(dir, "elland-road.glb");
  writeFileSync(path, file);
  await addLandmark(process.argv[2], path, { id: "elland-road", name: "Elland Road", building: "w41438140", at: MID, by: "jasoncartwright", source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, National LIDAR Programme", hollow: true, replaces: ["w193807773", "w193807774", "w193807775", "w193807776", "w193807777", "w193807778", "w193807779"], notes: "The roofs and outlines are measured from the Environment Agency's laser scan of December 2019. The seats, the fronts and the colors are estimated. Names, ads and crests are left out." }, console.log);
  rmSync(dir, { recursive: true });
}
