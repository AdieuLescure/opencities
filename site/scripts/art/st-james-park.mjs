// St James' Park, Newcastle United's ground, drawn for the map. Usage, from the main folder: node site/scripts/art/st-james-park.mjs places/gb/newcastle-and-gateshead
// The plan, the height of every roof and the lines of its trusses are measured from the Environment Agency's 1 m laser scan. Colors, steel and walls are read from open photos on Wikimedia Commons.
import { ground } from "./football-ground.mjs";
import { put } from "./tyne-kit.mjs";

// Spots are [along the pitch toward the Leazes End, across it toward the Milburn Stand, meters above the sea].
const { PI, cos, sin, hypot, max, min, round } = Math, mix = (a, b, t) => a + (b - a) * t;
const k = ground({ turn: 119.8 }), { g, face, flat, walls, tube, strip, seats, field } = k, UP = [0, 0, 1], DOWN = [0, 0, -1];
const ROOF = "metal #e3e6e6", CLEAR = "paint #c3ced1", UNDER = "metal #b9bfc1", STEEL = "paint #eef0ef", GRAY = "metal #a5adb1", BLOCK = "ashlar #c0a78c", CLAD = "paint #d4d6d3", BOX = "glass #47555e", GLASS = "glass #9fb1b9", SEAT = "plain #50555c", PALE = "plain #8d9296", DARK = "plain #2e3236", STEP = "concrete #9a9c9b", FOOT = 54;

/** A line around the pitch at a distance from its edge, from one corner's number to another's: 0 north-west, 1 north-east, 2 south-east, 3 south-west. */
const CORNERS = [[62, 38], [62, -40], [-60, -40], [-60, 38]];
const corner = (i, d, n = 8, e = d) => Array.from({ length: n + 1 }, (_, j) => { const a = PI / 2 - ((i + j / n) * PI) / 2, [u, v] = CORNERS[i]; return [u + d * cos(a), v + e * sin(a)]; });
const straight = (a, b, n) => Array.from({ length: n }, (_, j) => [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)]);
/** The Milburn Stand, the corner and the Leazes End, which share one tall roof. */
const tall = (d) => { const c = corner(0, d), end = [-58, 38 + d]; return [...straight(end, c[0], 13), ...c, ...straight(c.at(-1), [62 + d, -40], 8).slice(1), [62 + d, -40]]; };
/** The whole bowl, closed. */
const bowl = (d, e = d) => { const c = [0, 1, 2, 3].map((i) => corner(i, i === 1 || i === 2 ? e : d, 6)); return c.flatMap((q, i) => [...q, ...straight(q.at(-1), c[(i + 1) % 4][0], i % 2 ? 14 : 10).slice(1)]); };
const lift = (line, h) => line.map(([u, v]) => [u, v, h]), closed = (l) => [...l, l[0]], inward = (line) => (i) => [2 - line[i][0], -line[i][1], 0], outward = (line) => (i) => [line[i][0] - 2, line[i][1], 0];

/** Rows of seats in blocks, with a narrow flight of stairs at the end of each block. */
const blocks = (front, back, rows) => {
  const cut = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), F = [front[0]], B = [back[0]], long = (a, b) => hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 0; i + 1 < front.length; i++) { const l = long(back[i], back[i + 1]), t = max(0.5, 1 - 1.3 / l); F.push(cut(front[i], front[i + 1], t), front[i + 1]); B.push(cut(back[i], back[i + 1], t), back[i + 1]); }
  seats(SEAT, F, B, rows, { mid: [2, 0], stairs: STEP, every: 2 });
};

// ---------- The pitch and the lower rows ----------
flat(STEP, bowl(4), 65.6); field(65.8, { long: 105, wide: 68, stripes: 20, edge: [3, 2.4] });
{
  const a = closed(bowl(1)), b = closed(bowl(22)), low = lift(a, 66.8), high = lift(b, 77.5);
  strip(DARK, lift(a, 65.5), low, inward(a)); blocks(low, high, 16);
  strip(BOX, high, lift(b, 80), inward(b)); strip(GRAY, lift(b, 80), lift(b, 82), inward(b));
}
// ---------- The upper rows of the two tall sides ----------
{
  const a = tall(19), b = tall(61); blocks(lift(a, 83.4), lift(b, 104), 26);
  strip(PALE, lift(a, 81.8), lift(a, 83.4), inward(a)); strip(UNDER, lift(a, 81.8), lift(tall(23), 81.8), DOWN); strip(BOX, lift(tall(23), 77), lift(tall(23), 82), inward(tall(23)));
}
// ---------- Their roof, half of it clear, and the walls behind ----------
{
  const [a, m, b] = [tall(1.5), tall(38), tall(65)], H = 107.6, under = 106.6;
  strip(CLEAR, lift(a, H), lift(m, H + 0.3), UP); strip(ROOF, lift(m, H + 0.3), lift(b, H), UP); strip(UNDER, lift(a, under), lift(b, under), DOWN);
  strip(STEEL, lift(a, under), lift(a, H), inward(a)); strip(STEEL, lift(b, under), lift(b, H), outward(b));
  const w = tall(62); strip(BLOCK, lift(w, FOOT), lift(w, 71), outward(w)); strip(BOX, lift(w, 71), lift(w, 74), outward(w)); strip(CLAD, lift(w, 74), lift(w, 88), outward(w)); strip(GRAY, lift(w, 88), lift(w, 91), outward(w)); strip(CLAD, lift(w, 91), lift(w, under), outward(w)); { const q = tall(61.6); strip(UNDER, lift(q, 82), lift(q, under), inward(q)); }
  // The two ends, closed with a screen of glass and steel in front and a plain wall behind
  for (const [spot, n] of [[(d) => [-58, 38 + d], [-1, 0, 0]], [(d) => [62 + d, -40], [0, -1, 0]]]) {
    const q = (d, h) => [...spot(d), h], back = n.map((x) => -x), both = (m, pts) => { face(m, pts, n); face(m, pts.map((p) => p.map((x, i) => x + back[i] * 0.1)), back); };
    both(GLASS, [q(2, 89), q(38, 89), q(38, 107.85), q(2, 107.55)]); both(CLAD, [q(38, FOOT), q(62, FOOT), q(62, 107.55), q(38, 107.85)]); both(GRAY, [q(19, 81.8), q(38, 81.8), q(38, 89), q(19, 89)]); both(BLOCK, [q(22, FOOT), q(38, FOOT), q(38, 81.8), q(22, 81.8)]);
    const out = (p) => p.map((x, i) => x + n[i] * 0.3); for (let d = 2; d <= 38; d += 6) tube(STEEL, out(q(d, 89)), out(q(d, under)), 0.13, 0.13, 4); for (const h of [89, 93.4, 97.8, 102.2]) tube(STEEL, out(q(2, h)), out(q(38, h)), 0.13, 0.13, 4); for (let d = 2; d < 38; d += 6) tube(STEEL, out(q(d, d % 12 === 2 ? 89 : under)), out(q(d + 6, d % 12 === 2 ? under : 89)), 0.1, 0.1, 4);
  }
  // White trusses on top, with their ends sticking out over the street, and round columns below
  const ribs = [...Array.from({ length: 13 }, (_, i) => (d) => [-55.5 + i * 9.4, 38 + d]), ...Array.from({ length: 9 }, (_, i) => (d) => { const t = ((i + 1) / 10) * (PI / 2); return [62 + d * sin(t), 38 + d * cos(t)]; }), ...Array.from({ length: 10 }, (_, i) => (d) => [62 + d, 37 - i * 8.3])];
  const start = (i) => (i > 12 && i < 22 ? 12 : 2);
  for (const [i, r] of ribs.entries()) {
    const at = (d, h) => [...r(d), h], s = start(i), n = 8, x = (j) => mix(s, 65, j / n), top = (j) => 110 + 2.6 * sin((PI * min(j + 1.2, n)) / (n + 1.5));
    tube(STEEL, at(s, 107.9), at(66, 107.9), 0.2, 0.2, 4);
    for (let j = 0; j < n; j++) { tube(STEEL, at(x(j), top(j)), at(x(j + 1), top(j + 1)), 0.22, 0.22, 4); tube(STEEL, at(x(j), j % 2 ? 107.9 : top(j)), at(x(j + 1), j % 2 ? top(j + 1) : 107.9), 0.13, 0.13, 4); }
    tube(STEEL, at(s, 107.9), at(s, top(0)), 0.14, 0.14, 4); tube(STEEL, at(65, top(n)), at(70, 105.4), 0.2, 0.1, 4); tube(STEEL, at(65, 101), at(70, 105.4), 0.16, 0.1, 4); tube(GRAY, at(65, FOOT), at(65, 111), 0.55, 0.4, 8);
  }
  for (const d of [20, 39]) { const l = tall(d); for (let i = 0; i + 1 < l.length; i++) { tube(STEEL, [...l[i], 111.4], [...l[i + 1], 111.4], 0.16, 0.16, 4); tube(STEEL, [...l[i], i % 2 ? 108 : 111.4], [...l[i + 1], i % 2 ? 111.4 : 108], 0.1, 0.1, 4); } }
}
// ---------- The East Stand and the two corners beside it ----------
{
  const line = (d) => [...corner(1, d, 8), ...straight([62, -40 - d], [-60, -40 - d], 13).slice(1), ...corner(2, d, 8)], a = line(1), b = line(26.5), end = a.length - 1, mid = (i) => i >= 9 && i <= 19;
  for (let i = 0; i < end; i++) { const m = mid(i) ? CLEAR : ROOF; strip(m, [[...a[i], 87], [...a[i + 1], 87]], [[...b[i], 82.2], [...b[i + 1], 82.2]], UP); }
  strip(UNDER, lift(a, 86.4), lift(b, 81.6), DOWN); strip(STEEL, lift(a, 86.4), lift(a, 87), inward(a)); strip(STEEL, lift(b, 81.6), lift(b, 82.2), outward(b));
  const w = line(25); strip(BLOCK, lift(w, FOOT), lift(w, 71), outward(w)); strip(CLAD, lift(w, 71), lift(w, 81.7), outward(w)); { const q = line(24.6); strip(UNDER, lift(q, 77), lift(q, 81.7), inward(q)); }
  // The north end of this roof meets the wall of the Leazes End, the south end runs under the roof of the Gallowgate
  for (let i = 0; i <= end; i += i < 8 || i > 20 ? 2 : 1) { const [p, q] = [line(30)[i], a[i]]; tube(GRAY, [...p, FOOT], [...p, 84], 0.3, 0.25, 6); tube(STEEL, [...p, 84], [mix(p[0], q[0], 0.35), mix(p[1], q[1], 0.35), 86], 0.16, 0.12, 4); tube(STEEL, [...b[i], 82.4], [...q, 87.4], 0.16, 0.16, 4); }
}
// ---------- The Gallowgate End, and the round corner beside the Milburn Stand ----------
{
  const side = (u, h) => [[u, 39.5, h], [u, -39.5, h]], F = -58.5, R = -86, B = -105;
  strip(ROOF, side(F, 88), side(R, 93.4), UP); strip(ROOF, side(R, 93.4), side(B, 91.8), UP); strip(UNDER, side(F, 87.2), side(R, 92.4), DOWN); strip(UNDER, side(R, 92.4), side(B, 90.8), DOWN); strip(STEEL, side(F, 87.2), side(F, 88), [1, 0, 0]); strip(STEEL, side(B, 90.8), side(B, 91.8), [-1, 0, 0]);
  strip(PALE, side(-80, 79), side(-80, 81), [1, 0, 0]); blocks(straight([-80, 39.5], [-80, -39.5], 10).concat([[-80, -39.5]]).map((p) => [...p, 81]), straight([-100, 39.5], [-100, -39.5], 10).concat([[-100, -39.5]]).map((p) => [...p, 90]), 11);
  for (const v of [39.5, -39.5]) { const n = [0, v, 0], m = [0, -v, 0]; for (const [w, q] of [[0, n], [-0.1 * Math.sign(v), m]]) { face(CLAD, [[F, v + w, 84], [F, v + w, 87.95], [R, v + w, 93.35], [B, v + w, 91.75], [B, v + w, 78], [R, v + w, 78]], q); face(CLAD, [[-84, v + w, FOOT], [-84, v + w, 80], [-102, v + w, 80], [-102, v + w, FOOT]], q); } }
  const wall = (m, a, b, u = -102) => face(m, [[u, 39.5, a], [u, -39.5, a], [u, -39.5, b], [u, 39.5, b]], [-1, 0, 0]); wall(BLOCK, FOOT, 62); wall(BOX, 62, 74); wall(CLAD, 74, 77); wall(BOX, 77, 82); wall(CLAD, 82, 91); face(UNDER, [[-101.8, 39.5, FOOT], [-101.8, -39.5, FOOT], [-101.8, -39.5, 91], [-101.8, 39.5, 91]], [1, 0, 0]);
  for (let i = 0; i < 10; i++) { const v = -39 + i * 8.67, o = -110; for (const w of [-0.9, 0.9]) tube(STEEL, [o, v + w, FOOT], [o, v, 99.5], 0.3, 0.22, 5); for (const h of [66, 78, 90]) tube(STEEL, [o, v, h], [-102, v, h], 0.2, 0.2, 4); tube(STEEL, [o, v, 99.5], [-90, v, 97], 0.24, 0.2, 5); tube(STEEL, [-90, v, 97], [-70, v, 91.2], 0.2, 0.16, 4); tube(STEEL, [-90, v, 97], [-90, v, 93.2], 0.14, 0.14, 4); tube(STEEL, [-90, v, 97], [-104, v, 92], 0.14, 0.14, 4); if (i < 9) for (const h of [66, 78, 90, 99]) tube(STEEL, [o, v, h], [o, v + 8.67, h], 0.16, 0.16, 4); if (i === 0 || i === 8) for (const [lo, hi] of [[66, 78], [78, 90]]) { tube(STEEL, [o, v, lo], [o, v + 8.67, hi], 0.12, 0.12, 4); tube(STEEL, [o, v, hi], [o, v + 8.67, lo], 0.12, 0.12, 4); } }
  const c = (d, e) => corner(3, d, 10, e), a = c(1, 1), b = c(44, 41), m = c(24, 22);
  strip(ROOF, lift(a, 86.5), lift(m, 89.6), UP); strip(ROOF, lift(m, 89.6), lift(b, 84), UP); strip(UNDER, lift(a, 85.8), lift(m, 88.8), DOWN); strip(UNDER, lift(m, 88.8), lift(b, 83.2), DOWN); strip(STEEL, lift(a, 85.8), lift(a, 86.5), inward(a)); strip(STEEL, lift(b, 83.2), lift(b, 84), outward(b));
  const w = c(41, 38); strip(BLOCK, lift(w, FOOT), lift(w, 68), outward(w)); strip(BOX, lift(w, 68), lift(w, 71), outward(w)); strip(CLAD, lift(w, 71), lift(w, 83.4), outward(w)); { const q = c(40.5, 37.5); strip(UNDER, lift(q, 70), lift(q, 83.4), inward(q)); }
  for (let i = 0; i < 11; i += 2) { const p = c(47, 44)[i]; tube(GRAY, [...p, FOOT], [...p, 87], 0.32, 0.25, 6); tube(STEEL, [...p, 87], [...m[i], 89.9], 0.16, 0.14, 4); }
}
// Floodlights along the edges of the roofs
for (const [u, v, h, along] of [[-30, 40.4, 108.4, 1], [2, 40.4, 108.4, 1], [34, 40.4, 108.4, 1], [-20, -40.6, 87.7, 1], [24, -40.6, 87.7, 1], [-59, 26, 88.7, 0], [-59, -26, 88.7, 0]]) for (let i = -3; i <= 3; i++) k.box("lamp #f2efe2", along ? [u + i * 1.3, v] : [u, v + i * 1.3], 0.8, 0.8, h, h + 0.8);

const FLOOR = 63.4; for (const p of g.sets.values()) for (let i = 1; i < p.length; i += 3) p[i] -= FLOOR;
console.log(`St James' Park, ${round([...g.sets.values()].reduce((n, p) => n + p.length / 9, 0))} triangles`);
await put(g, process.argv[2] ?? "places/gb/newcastle-and-gateshead", { id: "st-james-park", name: "St James' Park", building: "w23381655", at: [54.9756 - 10 / 111320, -1.6217 + 6.5 / (111320 * cos((54.9756 * PI) / 180))], notes: "Drawn in code by site/scripts/art/st-james-park.mjs. The plan, the roofs and the lines of their trusses are measured from the scan. The seats, walls, columns and colors are read from open photos, and their sizes are estimated. The lettering on the stands is left out." });
