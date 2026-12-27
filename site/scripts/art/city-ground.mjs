// The City Ground, home of Nottingham Forest beside the Trent: the Trent End with its red truss and curved glass, the Brian Clough Stand, the Bridgford Stand with a lower south half, and the Peter Taylor Stand.
// The lines and heights of the roofs come from the Environment Agency's laser scan, and the lines of the walls from OpenStreetMap. Fronts and colors are read off openly licensed photos, and the seats under the roofs are estimated.
// Run with: node site/scripts/art/city-ground.mjs places/gb/nottingham
import { DOWN, ground, steps, UP } from "./football-ground.mjs";
import { put } from "./nottingham-kit.mjs";
import { glb, mix } from "./tools.mjs";

const { PI, cos, sin, hypot, max, min } = Math;
// "Along" runs toward the Bridgford Stand, and "across" toward the river. Meters from the middle of the pitch.
const k = ground({ turn: -23.5 }), { face, strip, tube, seats, field, wall, walls, box, flat } = k;
const RED = "metal #c3222c", SEAT = "plain #ad2029", GRAY = "metal #aeb4b8", WALL = "metal #c6cacc", WHITE = "paint #e6e8e6", CONCRETE = "concrete #9d9c97", DARK = "plain #34373b", GLASS = "glass #37444f", BRICK = "brick #92513d";
const zigzag = (m, a, b, n, r) => { for (let i = 0; i < n; i++) { const p = (t, s) => s.map((v, q) => mix(v, (s === a[0] ? a[1] : b[1])[q], t)); tube(m, p(i / n, i % 2 ? a[0] : b[0]), p((i + 1) / n, i % 2 ? b[0] : a[0]), r, r, 4); } };

field(0.12, { long: 103, wide: 67.5, stripes: 16, edge: [4.2, 8] });

// The Trent End.
{
  const V = [-41.4, 40.6], line = (u, h) => [[u, V[0], h], [u, V[1], h]];
  const over = [[-56, 23.2], [-67, 23.6], [-88, 22.2], [-93.5, 20.6]], under = [[-56, 21.6], [-88, 20.2], [-92.6, 19.4]];
  for (let i = 0; i + 1 < over.length; i++) strip(GRAY, line(...over[i]), line(...over[i + 1]), UP);
  for (let i = 0; i + 1 < under.length; i++) strip(DARK, line(...under[i]), line(...under[i + 1]), DOWN);
  strip(WHITE, line(...over[0]), line(...under[0]), [1, 0, 0]); strip(GRAY, line(...over.at(-1)), line(...under.at(-1)), [-1, 0, -0.2]);
  for (const e of [0, 1]) { const n = [0, e * 2 - 1, 0]; for (const [a, b, c, d] of [[over[0], over[1], under[1], under[0]], [over[1], over[2], under[1], under[1]], [over[2], over[3], under[2], under[1]]]) face(GRAY, [a, b, c, d].map(([u, h]) => [u, V[e], h]), n); face(WALL, [[-60, 0], [-86, -2], [-88, 20.2], [-72, 21], [-60, 8]].map(([u, h]) => [u, V[e], h]), n); face(CONCRETE, [[-60, 0], [-86, -2], [-88, 20.2], [-72, 21], [-60, 8]].map(([u, h]) => [u, V[e] - n[1] * 0.4, h]), [0, -n[1], 0]); }
  // The glass bows out toward the river, over a row of brick pillars.
  const bow = steps(V[0], V[1], 4.1).map((v) => [-86.5 - 5 * cos(((v + 0.4) / 82) * PI), v]), up = (h, out = 0) => bow.map(([u, v]) => [u - out, v, h]), W = [-1, 0, 0];
  strip(DARK, up(-2.5, -9), up(6, -9), W); strip(CONCRETE, up(6, -9), up(6), DOWN); strip(WHITE, up(6), up(7), W); strip(GLASS, up(7, 0.02), up(14.6, 0.9), W); strip(WHITE, up(14.6, 0.95), up(15.2, 0.95), W); strip(CONCRETE, up(15.2, 0.9), up(19.6, -0.6), W);
  for (const [u, v] of bow) tube("paint #5d646a", [u - 0.1, v, 7], [u - 1, v, 14.6], 0.09, 0.09, 4);
  for (const h of [9.5, 12]) for (let i = 0; i + 1 < bow.length; i++) { const o = 0.1 + ((h - 7) / 7.6) * 0.9; tube("paint #5d646a", [bow[i][0] - o, bow[i][1], h], [bow[i + 1][0] - o, bow[i + 1][1], h], 0.07, 0.07, 4); }
  for (let i = 0; i < bow.length; i += 2) box(BRICK, [bow[i][0] + 1, bow[i][1]], 1.1, 1.1, -3, 6);
  tube(GRAY, [-91, V[0], 18.3], [-91, V[1], 18.3], 1.25, 1.25, 12);
  seats(SEAT, [[-57.5, V[0] + 1, 0.9], [-57.5, V[1] - 1, 0.9]], [[-72, V[0] + 1, 7.4], [-72, V[1] - 1, 7.4]], 16); seats(SEAT, [[-69.5, V[0] + 1, 10], [-69.5, V[1] - 1, 10]], [[-86, V[0] + 1, 19.4], [-86, V[1] - 1, 19.4]], 19);
  strip(WHITE, line(-69.4, 7.6), line(-69.4, 10), [1, 0, 0]); strip(DARK, line(-69.4, 7.6), line(-72, 7.6), DOWN); strip(WHITE, line(-57.2, 0), line(-57.2, 1.1), [1, 0, 0]);
  // The red truss over the roof, on a tall frame at each end.
  const T = (u, h) => [[u, -46, h], [u, 46, h]], a = T(-67, 28), b = T(-65.6, 24.4), c = T(-68.6, 24.4);
  for (const l of [a, b, c]) tube(RED, ...l, 0.24); zigzag(RED, a, b, 18, 0.13); zigzag(RED, a, c, 18, 0.13);
  for (const e of [-1, 1]) { const v = e * 46; for (const u of [-65.6, -68.6]) { tube(RED, [u, v, -1], [u, v, 24.4], 0.24); tube(RED, [u, v, 24.4], [-67, v, 28], 0.2); tube(RED, [u, e * 50, -1], [u, v, 16], 0.18); } for (let h = 0; h < 24; h += 4) tube(RED, [h % 8 ? -65.6 : -68.6, v, h], [h % 8 ? -68.6 : -65.6, v, h + 4], 0.12, 0.12, 4); }
}
// The Brian Clough Stand: a wedge that leans out over its concrete fins.
{
  const U = [-55, 57], line = (v, h) => [[U[0], v, h], [U[1], v, h]], N = [0, 1, 0], S = [0, -1, 0];
  strip(GRAY, line(37.5, 23), line(77, 25.8), UP); strip(DARK, line(37.5, 21.2), line(74, 23.4), DOWN); strip(WHITE, line(37.5, 21.2), line(37.5, 23), S);
  strip(WALL, line(77, 21.5), line(77, 26), N); strip(CONCRETE, line(77, 19.6), line(77, 21.5), N); strip(WALL, line(77, 17), line(77, 19.6), N); strip(CONCRETE, line(70, 11.6), line(77, 17), [0, 0.6, -1]); strip(DARK, line(65, -1), line(65, 5), N); strip(CONCRETE, line(65, 5), line(70, 11.6), [0, 1, -0.7]);
  for (const u of steps(U[0] + 1, U[1] - 1, 7)) { const side = (e) => [[u + e, 65, -1.5], [u + e, 70.5, -1.5], [u + e, 73.5, 14.3], [u + e, 70, 11.6], [u + e, 65, 5]]; for (const e of [-0.45, 0.45]) face(CONCRETE, side(e), [e, 0, 0]); for (const [i, j, n] of [[1, 2, N], [2, 3, UP]]) { const [p, q] = [side(-0.45), side(0.45)]; face(CONCRETE, [p[i], q[i], q[j], p[j]], n); } tube(RED, [u + 3.4, 68, 2], [u + 3.4, 74, 15], 0.22, 0.22, 4); }
  for (const [i, n] of [[0, [-1, 0, 0]], [1, [1, 0, 0]]]) { const side = [[41, 0], [65, -1], [70, 11.6], [77, 17], [77, 25.8], [38.5, 22.9], [38.5, 21], [52, 18], [41, 5]].map(([v, h]) => [v, h]); const flatSide = (m, d, q) => { const at = ([v, h]) => [U[i] + d, v, h]; for (const t of [[0, 1, 2, 8], [2, 3, 7, 8], [3, 4, 5, 7], [5, 6, 7]]) face(m, t.map((j) => at(side[j])), q); }; flatSide(WALL, 0, n); flatSide(CONCRETE, -n[0] * 0.5, n.map((v) => -v)); }
  seats(SEAT, [[U[0] + 1, 39, 0.9], [U[1] - 1, 39, 0.9]], [[U[0] + 1, 53.5, 8], [U[1] - 1, 53.5, 8]], 16); strip(GLASS, line(53.4, 8), line(53.4, 11), S); strip(WHITE, line(50.4, 11), line(50.4, 12.2), S); strip(DARK, line(50.4, 11), line(53.5, 11), DOWN);
  seats(SEAT, [[U[0] + 1, 50.6, 11.8], [U[1] - 1, 50.6, 11.8]], [[U[0] + 1, 73, 22.6], [U[1] - 1, 73, 22.6]], 24); strip(WHITE, line(38.7, 0), line(38.7, 1.1), S);
}
// The Bridgford Stand. Its south end is lower, so the houses behind it keep their light, and red frames hold the roof from above.
{
  const back = [[57.5, 67], [66, 65.8], [72.5, 63], [79, 57.5], [84.2, 50.7], [86.7, 42], [87.7, 30], [87.8, 18], [87.8, 6], [87.8, -7], [87.8, -14], [87.4, -22], [86.2, -31], [83.5, -38], [80, -43], [73.5, -52]];
  const front = [[57, 38.2], [57, 37.6], [57, 36.8], [57, 35.4], [57, 33], [57, 30], [57, 24], [57, 14], [57, 4], [57, -7], [57, -14], [57, -22], [57, -30], [57.6, -37], [59, -43], [62, -56]];
  const high = back.map((_, i) => (i <= 9 ? 1 : 0)), A = front.map(([u, v], i) => [u, v, mix(12.8, 18, high[i])]), B = back.map(([u, v], i) => [u, v, mix(9.6, 16.4, high[i])]), low = (l, d) => l.map(([u, v, h]) => [u, v, h - d]), between = (t, h) => front.map(([u, v], i) => [mix(u, back[i][0], t), mix(v, back[i][1], t), typeof h === "function" ? h(i) : h]);
  const out = (i) => { const j = min(i + 1, back.length - 1), p = back[max(0, j - 1)], q = back[j]; return [-(q[1] - p[1]), q[0] - p[0], 0]; };
  strip(GRAY, A, B, UP); strip(DARK, low(A, 0.9), low(B, 0.9), DOWN); strip(WHITE, A, low(A, 0.9), [-1, 0, 0]); strip(GRAY, B, low(B, 1.2), out);
  strip(BRICK, back.map((p) => [...p, -1.5]), back.map((p) => [...p, 1.6]), out); strip(WHITE, back.map((p) => [...p, 1.6]), back.map((p) => [...p, 5.4]), out); strip(CONCRETE, between(0.97, 5.4), low(B, 1.2), out);
  seats(SEAT, between(0.05, 0.9), between(0.46, 6), 14, { mid: [0, 0] }); seats(SEAT, between(0.4, 8), between(0.95, (i) => B[i][2] - 1.4), 16, { mid: [0, 0] }); strip(WHITE, between(0.4, 6), between(0.4, 8.2), [-1, 0, 0]); strip(WHITE, between(0.03, 0), between(0.03, 1.1), [-1, 0, 0]);
  // The step in the roof, and both ends.
  for (const [i, n] of [[0, [-1, 1, 0]], [front.length - 1, [0, -1, 0]]]) for (const s of [1, -1]) face(WALL, [[...front[i], A[i][2] - 6], [...back[i], -1], [...back[i], B[i][2]], A[i]], n.map((v) => v * s));
  const n = back.length;
  for (let q = 0; q < 17; q++) {
    const t = (q / 16) * (n - 1.001), i = Math.floor(t), f = t - i, p = (l) => l[i].map((v, j) => mix(v, l[i + 1][j], f)), a = p(A), b = p(B), d = hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], at = (x, h) => [b[0] + e[0] * x, b[1] + e[1] * x, h], over = (x, up) => at(x, b[2] + ((a[2] - b[2]) * -x) / d + up);
    const knee = [[at(0.3, 5), at(1.6, 6)], [at(2.2, b[2] - 1.5), at(3.8, b[2] - 0.5)], [over(0, 0.6), over(0.6, 2.6)], [over(-d * 0.55, 0.4), over(-d * 0.55, 1.9)], [over(-d * 0.96, 0.2), over(-d * 0.96, 0.5)]];
    for (const s of [0, 1]) for (let j = 0; j + 1 < knee.length; j++) tube(RED, knee[j][s], knee[j + 1][s], 0.2, 0.2, 4);
    for (let j = 0; j + 1 < knee.length; j++) { const c = 3; for (let r = 0; r < c; r++) { const m = (w, s) => knee[j][s].map((v, z) => mix(v, knee[j + 1][s][z], w)); tube(RED, m(r / c, r % 2), m((r + 1) / c, 1 - (r % 2)), 0.12, 0.12, 4); } }
  }
}
// The Peter Taylor Stand, the oldest and lowest.
{
  const front = [[-55, -43.4], [-36, -44.8], [-18.4, -45.7], [0, -46], [17, -45.7], [35, -44.5], [52.2, -42.8]], back = [[-57.6, -67.3], [-36, -70], [-14.5, -71.3], [2, -71.4], [20, -71], [38, -69], [55, -66.1]], up = (l, h) => l.map((p) => [...p, h]), between = (t, h) => front.map(([u, v], i) => [mix(u, back[i][0], t), mix(v, back[i][1], t), h]), S = [0, -1, 0], N = [0, 1, 0];
  strip(GRAY, up(front, 13.2), up(back, 10.8), UP); strip(DARK, up(front, 12.2), up(back, 10), DOWN); strip(WHITE, up(front, 13.2), up(front, 12.2), N);
  strip(BRICK, up(back, -1.5), up(back, 4), S); strip(WHITE, up(back, 4), up(back, 7.4), S); strip(RED, up(back, 7.4), up(back, 10.8), S);
  for (const [i, n] of [[0, [-1, 0, 0]], [6, [1, 0, 0]]]) for (const s of [1, -1]) face(BRICK, [[...between(0.25, 0)[i].slice(0, 2), -1], [...back[i], -1], [...back[i], 10.8], [...between(0.25, 0)[i].slice(0, 2), 12.5]], n.map((v) => v * s));
  seats(SEAT, between(0.04, 0.9), between(0.92, 8.8), 24); strip(WHITE, between(0.03, 0), between(0.03, 1.1), N);
  for (const p of between(0.3, 0)) tube(DARK, [p[0], p[1], 0], [p[0], p[1], 12.5], 0.18, 0.18, 6);
}
// A floodlight stands on four legs behind the corner of the Trent End.
{
  const [u, v] = [-63, -53], top = 39, leg = (i, j, t) => { const r = mix(1.9, 0.8, t); return [u + i * r, v + j * r, mix(-1, top, t)]; }, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  C.forEach(([i, j], q) => { tube(GRAY, leg(i, j, 0), leg(i, j, 1), 0.14, 0.12, 4); const [x, y] = C[(q + 1) % 4]; for (let h = 0; h < 12; h++) tube(GRAY, leg(...(h % 2 ? [i, j] : [x, y]), h / 12), leg(...(h % 2 ? [x, y] : [i, j]), (h + 1) / 12), 0.07, 0.07, 4); });
  const turn = 0.62, right = [cos(turn + PI / 2), sin(turn + PI / 2)], fwd = [cos(turn), sin(turn)];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) { const x = (c - 3) * 0.95, h = top + 0.4 + r * 1.1, p = [u + right[0] * x + fwd[0] * 1.1, v + right[1] * x + fwd[1] * 1.1], q = (d, z) => [p[0] + right[0] * d, p[1] + right[1] * d, h + z]; face("lamp #f4f2e6", [q(-0.38, 0), q(0.38, 0), q(0.38, 0.8), q(-0.38, 0.8)], [...fwd, 0]); face(DARK, [q(-0.4, 0), q(0.4, 0), q(0.4, 0.82), q(-0.4, 0.82)].map(([a, b, z]) => [a - fwd[0] * 0.2, b - fwd[1] * 0.2, z]), [-fwd[0], -fwd[1], 0]); }
}
await put(process.argv[2], glb(k.g), {
  id: "city-ground", name: "The City Ground", building: "w24724754", replaces: ["w77810520", "w77810521", "w77810522", "w77810524"], at: [52.939938, -1.132887],
  notes: "Drawn in code by site/scripts/art/city-ground.mjs. Roofs and the truss are measured from the Environment Agency's laser scan, and the walls follow OpenStreetMap. Fronts and colors are read off openly licensed photos on Geograph. The seats under the roofs, the floodlight and small parts are estimated. Names, crests and ads are left out.",
});
