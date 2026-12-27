// Sandy Park, the home of the Exeter Chiefs: node site/scripts/art/exeter-sandy-park.mjs places/gb/exeter
// The outlines of the four stands are from OpenStreetMap, and their roofs from the Environment Agency's laser scan. u runs from the main stand to the motorway, v up the field.
// The east stand was rebuilt in 2022, after the scan, so its height is estimated. Colors, seats, masts and signs follow openly licensed photos on Geograph.
import { around, box, mix, side } from "./london-kit.mjs";
import { run } from "./exeter.mjs";

const SEAT = "paint #2b2e33", STEP = "concrete #a3a49f", ROOF = "metal #c4c8c8", GRAY = "metal #b9bdba", DARK = "metal #3e4446", BLUE = "paint #2182c4", GRASS = ["grass #4f7f35", "grass #5b8f3d"], LINE = "paint #eef1ec", GLASS = "glass #3f5551", STEEL = "metal #d5d8d8";
const { PI, cos, sin } = Math, MID = [21.5, 13];

/** A stand along one side of the field, seen from the grass: `f` is its front edge, `rows` how far back and up the seats go. */
function stand(d, f, { deep, front = 0.6, back, roof, low, seats = SEAT, sign = "paint #e8e9e6", posts = 12, terrace = false, n = 14, wall = GRAY }) {
  const { k } = d, L = f.long; k.block(STEP, f, 0, L, -1, front, -0.3, 0);
  for (let i = 0; i < n; i++) { const a = -(deep * i) / n, b = -(deep * (i + 1)) / n, z = mix(front, back, i / n), y = mix(front, back, (i + 1) / n), m = terrace ? STEP : seats; k.pane(m, f, 0, L, z, y, a - 0.01); d.k.s.quad(m, f.at(0, y, a), f.at(L, y, a), f.at(L, y, b), f.at(0, y, b)); }
  // Gangways, end walls and the wall behind.
  const gaps = Math.max(2, Math.round(L / 11)); if (!terrace) for (let i = 1; i < gaps; i++) { const u = (L * i) / gaps; d.k.s.quad("concrete #c9cac5", f.at(u - 0.6, front + 0.35, 0.02), f.at(u + 0.6, front + 0.35, 0.02), f.at(u + 0.6, back + 0.35, -deep), f.at(u - 0.6, back + 0.35, -deep)); }
  for (const u of [0, L]) { const q = [f.at(u, -1, 0), f.at(u, front, 0), f.at(u, back, -deep), f.at(u, roof, -deep), f.at(u, -1, -deep)]; d.face(wall, [f.t[0] * (u ? 1 : -1), 0, -f.t[1] * (u ? 1 : -1)], ...q); d.face(wall, [f.t[0] * (u ? -1 : 1), 0, -f.t[1] * (u ? -1 : 1)], ...q); }
  const rear = side(f.plan(L, -deep), f.plan(0, -deep)); k.pane(wall, rear, 0, L, -1, roof, 0); k.pane(wall, { ...rear, at: (u, y, e = 0) => rear.at(L - u, y, -e) }, 0, L, back, roof, -0.05);
  // A thin roof that leans back, a strip of signs along its edge and posts under it.
  const [e, z0, z1] = [0.8, low, roof]; d.roof(ROOF, ...[[0, z0, e], [L, z0, e], [L, z1, -deep - 0.3], [0, z1, -deep - 0.3]].map(([u, z, o]) => [...f.plan(u, o), z])); d.k.s.quad(DARK, f.at(0, z1 - 0.3, -deep - 0.3), f.at(L, z1 - 0.3, -deep - 0.3), f.at(L, z0 - 0.3, e), f.at(0, z0 - 0.3, e));
  k.block(sign, f, 0, L, z0 - 0.75, z0 + 0.15, e - 0.15, e); const w = L / Math.max(3, Math.round(L / 9)); for (let u = 0, i = 0; u < L - 1; u += w, i++) k.pane(["paint #1f5f9a", "paint #a6342f", "paint #22262b", "paint #2f7d57"][i % 4], f, u + 0.6, u + w - 0.6, z0 - 0.65, z0 + 0.02, e + 0.02);
  for (let i = 0; posts && i <= posts; i++) { const spot = f.plan(mix(0.4, L - 0.4, i / posts), -deep * 0.45); d.limb(STEEL, [...spot, mix(front, back, 0.45)], [...spot, mix(z0, z1, 0.45) - 0.4], 0.09, 0.09, 6); }
}

function draw(d) {
  const { k } = d;
  // The field, 100 meters between the posts.
  const X = 35, Y = 50, IN = 9, g = 0.4, flat = (m, a, b, c, e, z) => d.roof(m, [a, c, z], [b, c, z], [b, e, z], [a, e, z]); flat("grass #54843a", -20.5, 64, -60.5, 83, g - 0.04);
  for (let i = 0; i < 20; i++) flat(GRASS[i % 2], MID[0] - X, MID[0] + X, MID[1] - Y + i * 5, MID[1] - Y + i * 5 + 5, g);
  const across = (v, w = 0.1) => flat(LINE, MID[0] - X, MID[0] + X, MID[1] + v - w, MID[1] + v + w, g + 0.04); for (const v of [-Y - IN, -Y, -28, 0, 28, Y, Y + IN]) across(v); for (const v of [-10, 10, -45, 45]) for (let u = -X; u < X; u += 5) flat(LINE, MID[0] + u, MID[0] + u + 2.5, MID[1] + v - 0.09, MID[1] + v + 0.09, g + 0.04); for (const u of [-X, X]) flat(LINE, MID[0] + u - 0.1, MID[0] + u + 0.1, MID[1] - Y - IN, MID[1] + Y + IN, g + 0.04);
  for (const v of [-Y, Y]) { for (const u of [-2.8, 2.8]) d.limb("paint #f3f3f0", [MID[0] + u, MID[1] + v, 0], [MID[0] + u, MID[1] + v, 14], 0.11, 0.07, 6); d.bar("paint #f3f3f0", [MID[0] - 2.8, MID[1] + v, 3], [MID[0] + 2.8, MID[1] + v, 3], 0.14, 0.07); }

  // The main stand on the west side, with the club's rooms behind the seats and long steel beams over its roof.
  const main = side([-23.6, -50.8], [-23, 74.6]); stand(d, main, { deep: 17, back: 9.6, roof: 13.4, low: 14.6, n: 20, posts: 0, seats: SEAT });
  const L = main.long; for (let i = 0; i <= 8; i++) { const u = mix(1, L - 1, i / 8), at = (o, z) => [...main.plan(u, o), z]; d.bar(STEEL, at(0.6, 15), at(-12, 16.6), 0.28, 0.28); d.bar(STEEL, at(-12, 16.6), at(-24, 13.6), 0.28, 0.28); for (const o of [-4, -8, -12, -16, -20]) d.bar(STEEL, at(o, 13.9), at(o - 0.01, o > -12 ? 15 - (o - 0.6) * 0.127 : 16.6 - (-12 - o) * 0.25), 0.16, 0.16); } d.bar(STEEL, [...main.plan(1, -12), 16.6], [...main.plan(L - 1, -12), 16.6], 0.24, 0.24);
  const rooms = [[-40.4, -50.6], [-40.2, 74.7], [-50.4, 74.8], [-50.8, 57.6], [-58.5, 57.4], [-58.7, 51.2], [-61.8, 51], [-61.9, -24.8], [-59.8, -25.2], [-59.7, -31.3], [-51.6, -31.4], [-51.5, -50.4]]; k.lid("metal #aeb2b0", rooms, 13.3); k.lid("metal #aeb2b0", [[-40.4, -50.6], [-37, -50.6], [-37, 74.7], [-40.2, 74.7]].map((p) => p), 13.32);
  for (const f of around(rooms)) {
    if (f.plan(f.long / 2)[0] > -45 && f.long > 60) continue; const n = Math.max(1, Math.round(f.long / 9)), holes = f.long < 5 ? [] : bays2(f, n).flatMap((u) => [{ u0: u - 3, u1: u + 3, y0: 1, y1: 3.8 }, { u0: u - 3, u1: u + 3, y0: 6, y1: 10.6 }].map((h) => ({ ...h, u0: Math.max(0.4, h.u0), u1: Math.min(f.long - 0.4, h.u1), deep: 0.2, fill: d.sash(f, 5, 3, { m: DARK, glass: GLASS, bar: 0.09 }) }))); k.wall(GRAY, f, 0, f.long, -1, 13.3, 0, holes); d.band(f, 0, f.long, 12.7, 13.6, 0.35, "metal #8e9492", [1, 1]); d.band(f, 0, f.long, -1, 0.7, 0.08, "brick #8a5a48", [1, 1]);
  }
  // The blue tower beside the entrance.
  d.prism(BLUE, DARK, box(-70.5, -62, 10, 21.5), -1, 15.2); d.prism("paint #1b6ea8", DARK, box(-66.5, -62, 8.2, 10), -1, 16.4); const t = side([-70.5, 21.5], [-70.5, 10]); k.slab("paint #f0efe9", t, [[4.2, 6.4], [7.4, 6.4], [7.4, 11], [4.2, 11]], 0, 0.1); k.slab("paint #20262c", t, Array.from({ length: 16 }, (_, i) => [5.8 + 1.2 * cos((i / 16) * 2 * PI), 8.9 + 1.2 * sin((i / 16) * 2 * PI)]), 0.1, 0.16);

  // Lower stands behind the posts and along the motorway.
  stand(d, side([-13.2, 84.4], [58.8, 84.4]), { deep: 11.4, front: 0.5, back: 4.2, roof: 7.3, low: 8.7, terrace: true, posts: 13, n: 12 });
  stand(d, side([67.7, -62.8], [-17.3, -61.9]), { deep: 13.8, front: 0.5, back: 4.4, roof: 6.2, low: 7, terrace: true, posts: 15, n: 13 });
  stand(d, side([65.4, 69.8], [65.4, -51.6]), { deep: 10.6, front: 0.8, back: 6.6, roof: 9.6, low: 11, seats: "paint #2566a0", posts: 14, n: 15 });
  // Four masts with floodlights, and a screen in the corner.
  for (const [u, v, a] of [[-19, -57, 45], [62, -57, 135], [63, 78, 225], [-18, 80, 315]]) { d.limb(STEEL, [u, v, 0], [u, v, 27], 0.36, 0.2, 8); const c = cos((a * PI) / 180), s = sin((a * PI) / 180), f = side([u + s * 2 + c * 0.4, v - c * 2 + s * 0.4], [u - s * 2 + c * 0.4, v + c * 2 + s * 0.4]); for (let i = 0; i < 3; i++) { k.block(DARK, f, 0, 4, 25.4 + i * 1.15, 25.55 + i * 1.15, -0.5, 0); for (let j = 0; j < 5; j++) d.curb("lamp #fff6dc", f, 0.15 + j * 0.78, 0.7 + j * 0.78, 25.6 + i * 1.15, 26.15 + i * 1.15, -0.25, 0.05); } }
  const s = side([-17, 82], [-21.5, 77]); d.curb(DARK, s, 0, s.long, 3.5, 8.6, -0.6, 0); k.pane("glass #24303a", s, 0.3, s.long - 0.3, 3.8, 8.3, 0.03); for (const u of [1, s.long - 1]) d.pole(...s.plan(u, -0.3), 0, 3.6, STEEL);
}
const bays2 = (f, n) => Array.from({ length: n }, (_, i) => (f.long * (i + 0.5)) / n);

run({ sandypark: { building: "w656477599", name: "Sandy Park", at: [3180, -857], turn: -15.7, replaces: ["w656477600", "w656477601", "w656477602"], draw, open: true, notes: "The outlines of the four stands are from OpenStreetMap, and the heights of the roofs are from the Environment Agency's laser scan. The east stand was rebuilt after that scan, so its height is estimated. Seats, masts, signs and the blue tower follow openly licensed photos on Geograph." } });
