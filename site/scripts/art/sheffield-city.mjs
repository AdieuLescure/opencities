// Four buildings of Sheffield's center, drawn in code: the car park on Charles Street that people call the Cheesegrater, the Arts Tower, the Crucible Theatre and the City Hall.
// The plans come from OpenStreetMap, and the roofs are measured from the Environment Agency's laser scan of March 2021 (1 m).
// The fronts are read from openly licensed photos. Sides that no photo shows, and everything under about half a meter, are estimated. Signs are left out.
// Run with: node site/scripts/art/sheffield-city.mjs places/gb/sheffield, or add one name, such as arts-tower
// Or save them as files: node site/scripts/art/sheffield-city.mjs --save folder
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { DOWN, UP } from "./football-ground.mjs";
import { masons, rect } from "./sheffield-stone.mjs";
import { glb } from "./tools.mjs";

const B = -2.5, { PI, cos, sin, round, min } = Math;
/** The same numbers from 0 to 1 every time. */
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Metal squares, all of one shape: each leans out from one of its four sides, so half of them show their dark inside. */
export function charlesStreet() {
  const SKINS = ["paint #c3c2ba", "paint #cfcec6", "paint #b7b6ae"], SIDE = "paint #a9a89f", INSIDE = "plain #2f302d", ROOF = "lead #83868a", FRAME = "paint #6d6f70", GLASS = "glass #39424a", DARK = "plain #26282a";
  const k = masons({ turn: 40.25 }, { wall: SKINS[0], trim: FRAME, roof: ROOF, glass: GLASS, dark: DARK }), { g, face, flat, sides, panel, block } = k, plan = rect(-21.3, 29.2, -14.9, 19.4), LOW = 5.2, TOP = 41.6, roll = dice(77);
  for (const w of sides(plan)) {
    panel(INSIDE, w, 0, w.l, LOW, TOP, -0.35); panel(GLASS, w, 0, w.l, B, LOW, -0.8); face(FRAME, [w.at(0, LOW, -0.8), w.at(w.l, LOW, -0.8), w.at(w.l, LOW, 0.1), w.at(0, LOW, 0.1)], DOWN); const posts = round(w.l / 5.6); for (let i = 0; i <= posts; i++) block(FRAME, w, min(w.l - 0.5, (i * w.l) / posts), min(w.l, (i * w.l) / posts + 0.5), B, LOW, 0, -0.8);
    const n = round(w.l / 2.1), m = round((TOP - LOW) / 2.05), a = w.l / n, h = (TOP - LOW) / m, OUT = 1.15;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const s = i * a, z = LOW + j * h, c = [[s, z], [s + a, z], [s + a, z + h], [s, z + h]], from = Math.floor(roll() * 4), skin = SKINS[Math.floor(roll() * 3)], q = (e) => (from + e) % 4, P = (e, o) => w.at(...c[q(e)], o);
      // Corners 0 and 1 stay on the wall, and corners 2 and 3 lean out.
      const mid = [s + a / 2, z + h / 2], away = [c[q(2)][0] + c[q(3)][0] - 2 * mid[0], c[q(2)][1] + c[q(3)][1] - 2 * mid[1]], dir = (x, y, o) => [w.t[0] * x + w.n[0] * o, w.t[1] * x + w.n[1] * o, y];
      face(skin, [P(0, 0.05), P(1, 0.05), P(2, OUT), P(3, OUT)], dir(-away[0], -away[1], a)); face(INSIDE, [P(0, 0.04), P(1, 0.04), P(2, OUT - 0.01), P(3, OUT - 0.01)], dir(away[0], away[1], -a));
      for (const [e, f] of [[1, 2], [0, 3]]) { const d = [c[q(e)][0] - mid[0] + c[q(f)][0] - mid[0], c[q(e)][1] - mid[1] + c[q(f)][1] - mid[1]]; face(SIDE, [P(e, 0.05), P(f, 0.05), P(f, OUT)], dir(d[0], d[1], 0)); face(INSIDE, [P(e, 0.05), P(f, 0.05), P(f, OUT)], dir(-d[0], -d[1], 0)); }
    }
    panel(FRAME, w, 0, w.l, 39, TOP, -0.45); face(FRAME, [w.at(0, 39, -0.4), w.at(w.l, 39, -0.4), w.at(w.l, TOP, -0.4), w.at(0, TOP, -0.4)], w.N.map((v) => -v)); face(FRAME, [w.at(0, TOP, -0.45), w.at(w.l, TOP, -0.45), w.at(w.l, TOP, 0.05), w.at(0, TOP, 0.05)], UP);
  }
  flat(ROOF, plan, 39.2); const top = rect(9, 27.5, -13, 8.5); for (const w of sides(top)) panel(FRAME, w, 0, w.l, 39.2, 44); flat(ROOF, top, 44);
  return g;
}

/** Twenty floors of glass on concrete legs, with a tall closed top. */
export function artsTower() {
  const GLASS = "glass #8fb0bc", SPAN = "paint #3a4447", BAR = "paint #ced4d3", FIN = "paint #9aa0a2", CONCRETE = "concrete #a99a85", ROOF = "lead #7f8386", DARK = "plain #26292b", LOBBY = "glass #46545a";
  const k = masons({ turn: 18.77 }, { wall: CONCRETE, trim: BAR, roof: ROOF, glass: GLASS, dark: DARK }), { g, face, flat, sides, panel, block, body } = k, plan = rect(-16.4, 19.9, -10.3, 10.3), Z = 7.4, FLOORS = 19, H = 3.28, TOP = 78, END = Z + FLOORS * H;
  for (const w of sides(plan)) {
    const n = round(w.l / 1.2);
    for (let j = 0; j < FLOORS; j++) { const z = Z + j * H; panel(SPAN, w, 0, w.l, z, z + 0.95); panel(GLASS, w, 0, w.l, z + 0.95, z + H); panel(BAR, w, 0, w.l, z + 0.92, z + 1.04, 0.05); panel(BAR, w, 0, w.l, z + 2.45, z + 2.53, 0.05); }
    panel(FIN, w, 0, w.l, END, TOP); panel(DARK, w, 0, w.l, END, END + 0.5, 0.03);
    for (let i = 0; i <= n; i++) { const s = min(w.l - 0.12, Math.max(0, (i * w.l) / n - 0.06)); block(BAR, w, s, s + 0.12, Z, TOP, 0.18); }
    block(CONCRETE, w, 0, w.l, Z - 1.3, Z, 0.25); face(CONCRETE, [w.at(0, Z - 1.3, -4), w.at(w.l, Z - 1.3, -4), w.at(w.l, Z - 1.3, 0), w.at(0, Z - 1.3, 0)], DOWN);
    const legs = round(w.l / 3.65); for (let i = 0; i <= legs; i++) { const s = min(w.l - 0.8, (i * w.l) / legs); for (const [c, d, o] of [[0, 0.8, 0]]) block(CONCRETE, w, s + c, s + d, B, Z - 1.3, o, -0.9); face(CONCRETE, [w.at(s, B, -0.9), w.at(s, Z - 1.3, -0.9), w.at(s + 0.8, Z - 1.3, -0.9), w.at(s + 0.8, B, -0.9)], w.N.map((v) => -v)); }
  }
  const lobby = rect(-13.4, 16.9, -7.3, 7.3); body(lobby, B, Z - 1.3, LOBBY); for (const w of sides(lobby)) for (let s = 0; s < w.l; s += 2.4) panel(BAR, w, s, s + 0.14, B, Z - 1.3, 0.05);
  flat(ROOF, plan, TOP - 0.8); for (const w of sides(plan)) face(FIN, [w.at(0, TOP - 0.8, -0.3), w.at(w.l, TOP - 0.8, -0.3), w.at(w.l, TOP, -0.3), w.at(0, TOP, -0.3)], w.N.map((v) => -v)), face(FIN, [w.at(0, TOP, -0.3), w.at(w.l, TOP, -0.3), w.at(w.l, TOP, 0), w.at(0, TOP, 0)], UP);
  const plant = rect(-7, 10, -8, 2); body(plant, TOP - 0.8, 80, FIN); flat(ROOF, plant, 80);
  return g;
}

/** Low pale walls around an eight-sided auditorium, with a bright glass box over the doors. */
export function crucible() {
  const WALL = "concrete #b4ab9c", MAUVE = "paint #4c3d45", ROOF = "lead #6d6a6c", WHITE = "paint #dfe5dc", LINE = "paint #b9c4bb", GLASS = "glass #39434a", POST = "concrete #c9c1ae", DARK = "plain #26282a";
  const k = masons({ turn: -46.41 }, { wall: WALL, trim: POST, roof: ROOF, glass: GLASS, dark: DARK }), { g, face, flat, sides, panel, body, turned } = k;
  const low = [[-8.2, -25.1], [6.5, -25.2], [17.7, -23.6], [22.5, -23.9], [33.3, -13.5], [33.8, -0.3], [31.7, 1.7], [31.8, 14.1], [21.5, 23], [17.8, 23.7], [17.4, 26.8], [7.3, 27.7], [2.9, 23.2], [-7.7, 23.2], [-24.9, 22.1], [-29.2, 14.7], [-27, 8.5], [-27.3, 3.1], [-30.3, 0.1], [-30.2, -13.2], [-26, -15.8], [-26.7, -19.4], [-19.3, -27.1], [-14.6, -27.2], [-11.5, -24.4]];
  body(low, B, 9.3); flat(ROOF, low, 9); for (const w of sides(low)) for (const z of [2.2, 4.4, 6.6]) panel("concrete #9c9385", w, 0, w.l, z, z + 0.08, 0.02);
  { const w = sides(low)[0]; panel(MAUVE, w, 0.5, w.l, 0, 9.2, 0.05); for (let s = 1; s < w.l - 1; s += 1.6) panel(GLASS, w, s, s + 1.4, 0.3, 3.4, 0.08); }
  const ring = (r, z) => Array.from({ length: 8 }, (_, i) => [3 + r * cos(((i + 0.5) / 8) * 2 * PI), 0.8 + r * sin(((i + 0.5) / 8) * 2 * PI), z]);
  for (const [r0, z0, r1, z1, c] of [[23.5, 9, 23.5, 11.6, MAUVE], [23.5, 11.6, 19.5, 12.1, ROOF], [19.5, 12.1, 0, 15, ROOF]]) { const a = ring(r0, z0), b = ring(r1, z1); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, t = ((i + 1) / 8) * 2 * PI; face(c, r1 ? [a[i], a[j], b[j], b[i]] : [a[i], a[j], b[i]], [cos(t), sin(t), r0 === r1 ? 0 : 3]); } }
  { const box = rect(6.5, 17.7, -32.6, -23), Z = 3.3; body(box, Z, 6.6, GLASS); body(box, 6.6, 11, WHITE); flat(ROOF, box, 10.6); face(POST, box.map((p) => [...p, Z]), DOWN); for (const w of sides(box)) { for (let i = 0; i <= 8; i++) { const s = min(w.l - 0.1, (i * w.l) / 8); panel(POST, w, s, s + 0.1, Z, 6.6, 0.05); panel(LINE, w, s, s + 0.06, 6.6, 11, 0.03); } for (const z of [7.6, 8.7, 9.8]) panel(LINE, w, 0, w.l, z, z + 0.06, 0.03); panel(POST, w, 0, w.l, 10.8, 11.1, 0.06); panel(POST, w, 0, w.l, Z, Z + 0.25, 0.06); } for (const [x, y] of [[7.3, -31.8], [16.9, -31.8], [7.3, -28], [16.9, -28]]) turned(POST, [x, y], [[0.28, B], [0.28, Z]], 10); }
  { const t = rect(11.5, 17.3, 21.5, 27); body(t, 9, 13.4, WALL); flat(ROOF, t, 13.4); }
  return g;
}

/** A classical concert hall from 1932, with eight giant columns on Barker's Pool and a round end behind. */
export function cityHall() {
  const WALL = "ashlar #b5a88b", TRIM = "stone #c2b698", ROOF = "lead #83868a", GLASS = "glass #39424a", DARK = "plain #2a2824", BRONZE = "metal #4d4437";
  const k = masons({ turn: -74.2 }, { wall: WALL, trim: TRIM, roof: ROOF, glass: GLASS, dark: DARK }), { g, face, flat, side, sides, panel, block, window, turned, body, band } = k, W = 13.9;
  const mass = (plan, z0, z1, top = z1 - 0.7) => { body(plan, z0, z1); flat(ROOF, plan, top); for (const w of sides(plan)) face(WALL, [w.at(0, top, -0.4), w.at(w.l, top, -0.4), w.at(w.l, z1, -0.4), w.at(0, z1, -0.4)], w.N.map((v) => -v)), face(TRIM, [w.at(0, z1, -0.4), w.at(w.l, z1, -0.4), w.at(w.l, z1, 0.1), w.at(0, z1, 0.1)], UP), band(w, z1 - 1.5, 0.45, 0.4); };
  const main = rect(-15.7, 33.8, -18.5, 18.5); mass(main, B, 16.4);
  for (const s of [-1, 1]) { const wing = s < 0 ? rect(-13.5, 33.6, -24.7, -18.5) : rect(-14.4, 33.4, 18.5, 25.1); mass(wing, B, W); const w = s < 0 ? side([-13.5, -24.7], [33.6, -24.7]) : side([33.4, 25.1], [-14.4, 25.1]); band(w, 4.6, 0.35, 0.25); for (let i = 0; i < 9; i++) { const x = ((i + 0.5) * w.l) / 9; window(w, x, 1.9, 6, 10.4, { cols: 3, rows: 4, frame: 0.3 }); window(w, x, 1.6, 1, 3.4, { cols: 2, rows: 2, frame: 0.22 }); } }
  for (const [a, b] of [[rect(-18.6, -13.5, -24.1, -18.9), 3.2], [rect(-19, -14.3, 19, 24.3), 3.2], [rect(33.6, 38.6, -23.7, -18.2), 4], [rect(33.4, 38, 19.3, 24.4), 4]]) { body(a, B, b); flat(TRIM, a, b); }
  // The big hall above, with its round ends.
  { const hall = [[-12.5, -13.5], [22, -13.5], [29.8, -9], [32, -3], [32, 3], [29.8, 9], [22, 13.5], [-12.5, 13.5]]; mass(hall, 15.7, 20.2); const high = rect(-10, 21.5, -8.5, 8.5); mass(high, 19.5, 23.6); }
  // The memorial hall behind, half round.
  { const arc = Array.from({ length: 15 }, (_, i) => { const a = PI / 2 + (i / 14) * PI; return [-16 + 16.8 * cos(a), 0.1 + 17 * sin(a)]; }), plan = [...arc]; mass([...plan], B, 8.9, 8.2); for (let i = 1; i < 13; i += 1) window(side(arc[i], arc[i + 1]), side(arc[i], arc[i + 1]).l / 2, 1.5, 3.4, 6.4, { cols: 2, rows: 3, frame: 0.25 }); }
  // The portico.
  { const E = 43.6, y0 = -15.4, y1 = 16.4, Z = 1.2, C = 13.2, p = rect(33.8, E, y0, y1), wall = side([36.2, y0], [36.2, y1]); body(p, B, Z, TRIM); flat(TRIM, p, Z);
    body(p, C, 16.4); face(TRIM, p.map((q) => [...q, C]), DOWN); flat(ROOF, p, 15.7); for (const w of sides(p)) { band(w, 14.6, 0.5, 0.7); band(w, C, 0.4, 0.12); }
    for (const [a, b] of [[y0, y0 + 2.6], [y1 - 2.6, y1]]) body(rect(33.8, E - 0.6, a, b), Z, C);
    panel(WALL, wall, 0, wall.l, Z, C); for (let i = 0; i < 5; i++) { const s = 7 + i * 4.45; block(TRIM, wall, s - 1.35, s + 1.35, Z, 6, 0.15); panel(BRONZE, wall, s - 1, s + 1, Z, 5.4, 0.18); window(wall, s, 1.6, 7.6, 11.2, { cols: 2, rows: 3, frame: 0.25 }); }
    for (let i = 0; i < 8; i++) { const y = y0 + 4 + (i * (y1 - y0 - 8)) / 7; turned(TRIM, [E - 1.2, y], [[1, Z], [1, Z + 0.35], [0.8, Z + 0.6], [0.78, Z + 4], [0.66, C - 1.5], [0.72, C - 1.45], [0.7, C - 1.2], [1.05, C - 0.25], [1.05, C]], 14); }
    for (let i = 0; i < 6; i++) { const z = Z - (i + 1) * 0.2, x = E + (i + 1) * 0.36, st = rect(E - 0.1, x, y0 + 2.6, y1 - 2.6); flat(TRIM, st, z); panel(TRIM, side([x, y0 + 2.6], [x, y1 - 2.6]), 0, y1 - y0 - 5.2, z - 0.2, z); } }
  return g;
}

const SCAN = "The plan comes from OpenStreetMap, and the roofs are measured from the Environment Agency's 1 m laser scan of March 2021. ";
const ALL = [
  { id: "charles-street-car-park", make: charlesStreet, building: "w107291235", name: "Charles Street", at: [53.378641, -1.468861], notes: SCAN + "The metal panels are read from openly licensed photos: they are all one shape, leaning out from one of its four sides. Their number, and which side each leans from, are estimated, and so is the ground floor." },
  { id: "arts-tower", make: artsTower, building: "w16165929", name: "Arts Tower", at: [53.382742, -1.487308], notes: SCAN + "The front is read from openly licensed photos. Floors are spread evenly, and the lobby is estimated. The bridge to the library is left out." },
  { id: "crucible-theatre", make: crucible, building: "w175579051", name: "The Crucible", at: [53.381087, -1.466768], notes: SCAN + "The front on Tudor Square is read from an openly licensed photo. The back is estimated. Its sign is left out." },
  { id: "sheffield-city-hall", make: cityHall, building: "w4398703", name: "Sheffield City Hall", at: [53.380929, -1.472478], notes: SCAN + "The portico is read from openly licensed photos. The windows of the sides and the back, and the doors, are estimated." },
];
const save = process.argv.indexOf("--save");
if (save > 0) for (const m of ALL) writeFileSync(join(process.argv[save + 1], `${m.id}.glb`), glb(m.make()));
else if (process.argv[1]?.endsWith("sheffield-city.mjs")) {
  const dir = mkdtempSync(join(tmpdir(), "sheffield-city-"));
  for (const { id, make, building, name, at, notes } of ALL.filter((m) => !process.argv[3] || m.id === process.argv[3])) {
    const file = join(dir, `${id}.glb`);
    writeFileSync(file, glb(make()));
    await addLandmark(process.argv[2], file, { building, id, name, by: "jasoncartwright", at, source: "https://environment.data.gov.uk/survey", license: "ODbL-1.0", credit: "Environment Agency, National LIDAR Programme", notes }, console.log);
  }
  rmSync(dir, { recursive: true });
}
