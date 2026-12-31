// The buildings of the Lycée Val de Garonne in Marmande as detailed models, from the outside.
//   BY=your-github-username node site/scripts/art/marmande-lycee.mjs FOLDER [NAME ...]
// Every wall, roof and height comes from the raw points of IGN's laser scan (LiDAR HD). All of the school stands on one grid, turned 50 degrees from east.
// Fronts follow photos taken from the yard where there are any. `notes` of each model says what is a guess.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ShapeUtils, Vector2 } from "three";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { lambert93 } from "../../../packages/opencities/src/builder/france.mjs";
import { east, north, south, turnOnto, west } from "./marmande-tools.mjs";
import { masonry, sides } from "./masonry.mjs";

const [folder, ...names] = process.argv.slice(2), BY = process.env.BY;
if (!folder || !BY) { console.error("Name a folder for the models, and set BY to your GitHub username"); process.exit(1); }
const PLACE = fileURLToPath(new URL("../../../places/fr/marmande", import.meta.url));
const { PI, abs, atan2, cos, hypot, max, min, sin, sqrt } = Math;

// u runs northeast and v northwest, in meters from this spot on France's own grid. Heights count from 30.03 m above the sea, and the yards lie at about 0.25 m.
const ORIGIN = [474020, 6382540], TURN = 50, LOW = -1.2;
/** Where a spot of the school's grid is on the map. */
function spotOf(u, v) {
  const a = (TURN * PI) / 180, to = [ORIGIN[0] + u * cos(a) - v * sin(a), ORIGIN[1] + u * sin(a) + v * cos(a)]; let at = [44.5053, 0.1567];
  for (let i = 0; i < 6; i++) { const D = 1e-4, p = lambert93(...at), n = lambert93(at[0] + D, at[1]), e = lambert93(at[0], at[1] + D), A = (n[0] - p[0]) / D, B = (e[0] - p[0]) / D, C = (n[1] - p[1]) / D, E = (e[1] - p[1]) / D, x = to[0] - p[0], y = to[1] - p[1], d = A * E - B * C; at = [at[0] + (x * E - B * y) / d, at[1] + (A * y - C * x) / d]; }
  return at;
}

const PANEL = "paint #d6cabc", PILLAR = "paint #d8cfca", JOINT = "paint #a79f9b", BLUE = "paint #48696f", WHITE = "paint #e6e9ea", FRAME = "paint #dfe3e4", SHUTTER = "paint #d5d9db", GLASS = "glass #3d4950", RED = "glass #6d3238", ROOF = "concrete #474c58", DARK = "concrete #575450", METAL = "metal #d9dee0", GREY = "metal #8f989d", RIB = "metal #cfd6d6", SKY = "glass #a9b7b8", STONE = "concrete #a19f99", SETTS = ["paint #b5b1a7", "paint #a29e95", "paint #c2beb5"], JOINTS = "paint #6b675f", LOUVER = "paint #dadfe1";

/** Tools for one drawing. `far` is the light version for people who are far away: the same walls, roofs and openings, without frames and depth. */
function kit(far) {
  const k = masonry(), { s } = k;
  const t = {
    k, s, far,
    /** A wall from one spot of the ground plan to the next, with the outside on the right. */
    side: (a, b) => { const [f] = sides([a, b]); return f; },
    wall(m, f, a, b, y0, y1, holes = []) { if (far) { k.wall(m, f, a, b, y0, y1, 0); for (const h of holes) k.pane(h.m, f, h.u0, h.u1, h.y0, h.y1, 0.04); } else k.wall(m, f, a, b, y0, y1, 0, holes); },
    /** A window with frames: `cols` and `rows` are lists of parts, or how many equal ones. */
    window: (f, u0, u1, y0, y1, { deep = 0.18, cols = 1, rows = 1, m = GLASS, frame = FRAME, wide = 0.05 } = {}) => ({ u0, u1, y0, y1, deep, m, fill: (h, d) => t.panes(f, u0, u1, y0, y1, d, { cols, rows, m, frame, wide }) }),
    panes(f, u0, u1, y0, y1, d, { cols = 1, rows = 1, m = GLASS, frame = FRAME, wide = 0.05 } = {}) {
      k.pane(m, f, u0, u1, y0, y1, d);
      if (far) return;
      const cut = (n, a, b) => { const l = typeof n === "number" ? Array(n).fill(1) : n, all = l.reduce((p, q) => p + q, 0); let at = 0; return [a, ...l.map((q) => a + ((at += q) / all) * (b - a))]; }, bar = (v, a, b) => min(max(v, a + wide / 2), b - wide / 2);
      for (const y of cut(rows, y0, y1)) { const q = bar(y, y0, y1); k.block(frame, f, u0, u1, q - wide / 2, q + wide / 2, d, d + 0.05); }
      for (const u of cut(cols, u0, u1)) { const q = bar(u, u0, u1); k.block(frame, f, q - wide / 2, q + wide / 2, y0, y1, d, d + 0.055); }
    },
    /** A wall around a flat roof, with its inner side and a coping. `plan` runs counterclockwise. */
    parapet(plan, y0, y1, m, cap = METAL, thick = 0.25) {
      const inner = grown(plan, -thick), n = plan.length;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, h = (p) => (typeof y1 === "function" ? y1(p) : y1), P = (p, y) => [p[0], y, -p[1]], [a, b, c, d] = [plan[i], plan[j], inner[j], inner[i]]; s.quad(cap, P(a, h(a)), P(b, h(b)), P(c, h(c)), P(d, h(d))); if (!far) s.quad(m, P(c, y0), P(d, y0), P(d, h(d)), P(c, h(c))); }
    },
    /** A flat roof with corners at heights of their own. */
    lid: (m, plan, y) => k.lid(m, plan, y),
    column(m, u, v, r, y0, y1) { k.turned(m, u, v, [[r, y0], [r, y1]], far ? 6 : 16); },
    box(m, u0, u1, v0, v1, y0, y1) { s.box(m, (u0 + u1) / 2, -(v0 + v1) / 2, u1 - u0, v1 - v0, y0, y1); },
  };
  return t;
}
const grown = (plan, e) => plan.map((p, i) => { const a = plan.at(i - 1), b = plan[(i + 1) % plan.length], q = (x, y) => { const l = hypot(y[0] - x[0], y[1] - x[1]); return [(y[0] - x[0]) / l, (y[1] - x[1]) / l]; }, x = q(a, p), y = q(p, b), n = 1 + x[0] * y[0] + x[1] * y[1]; return [p[0] + ((x[1] + y[1]) * e) / n, p[1] - ((x[0] + y[0]) * e) / n]; });

// ---------- The hall with the round common room ----------
/** The common room's roof is part of a circle: its middle, and how far the roof and the glass are from it. The laser's points lie within 8 cm of the roof. The glass, its panes and the posts behind it come from the photo, once the spot it was taken from was worked out from the walls around it: from the end wall, 12 panes of 2.09 m, then two pairs of doors. */
const ROUND = { u: 23.01, v: 8.31, roof: 19.65, glass: 18.2, posts: 17 };
function foyer(far) {
  const t = kit(far), { k, s } = t, W0 = -20.95, W1 = 4.5, S = 11.15, N = 36.5, G = 0.05;
  // Parapets rise a little to the middle of each wing, as the roofs behind them do.
  const west1 = (v) => 8.5 + 0.42 * max(0, 1 - abs(v - 24) / 12.6), east1 = (v) => 8.5 + 0.42 * max(0, 1 - abs(v + 1.1) / 12.6);
  const bay = [[-8.25, S], [-4.4, 7]];
  const plan = [[W0, S], ...bay, [-4.4, 2.3], [4.15, 2.3], [4.15, -13.8], [29.4, -13.8], [29.4, 11.6], [13.3, 11.6], [13.3, 19.95], [8.62, 20], [W1, 24.2], [W1, N], [W0, N]];
  const top = ([u, v]) => (u < 13.4 && (v > 11.61 || u < 0) ? west1(v) : u < 4.2 ? 8.5 : east1(v));
  /** One straight front with bays between blue columns: strip windows above, and shutters or glass on the ground. */
  const strip = (f, a, b, ground) => [t.window(f, a, b, 5.9, 7.12, { deep: 0.3, cols: Math.max(1, Math.round((b - a) / 0.86)), wide: 0.07 }), { u0: a, u1: b, y0: G, y1: 3.42, deep: 0.45, m: ground === "glass" ? GLASS : SHUTTER, fill: (h, d) => {
    if (ground === "glass") return t.panes(f, a, b, G, 3.42, d, { cols: Math.round((b - a) / 1.5), rows: [1.05, 1.05, 1.2] });
    const door = ground === "door" ? 1.25 : 0; k.pane(SHUTTER, f, a, b - door, G, 3.42, d); if (door) t.panes(f, b - door, b, G, 3.42, d, { rows: [1.1, 1.1, 1.1], m: "glass #93a59f" });
    if (!far) { const n = Math.max(1, Math.round((b - a - door) / 1.75)); for (let i = 0; i <= n; i++) { const x = min(max(a + ((b - door - a) * i) / n, a + 0.04), b - 0.04); k.block(FRAME, f, x - 0.04, x + 0.04, G, 3.42, d, d + 0.05); } for (let y = 0.35; y < 3.4; y += 0.3) k.block(FRAME, f, a, b - door, y, y + 0.012, d, d + 0.012); }
  } }];
  const louvers = (f, a, b) => { if (!far) for (let i = 0; i < 4; i++) k.block(LOUVER, f, a, b, 6.62 + i * 0.17, 6.65 + i * 0.17, 0.12 + 0.05 * i, 0.42 + 0.05 * i); else k.block(LOUVER, f, a, b, 6.7, 7.2, 0.1, 0.5); };
  const front = (f, u0, u1, holes, y1, y = (u) => y1) => { t.wall(PANEL, f, u0, u1, LOW, 8.4, holes); const n = far ? 1 : 6; for (let i = 0; i < n; i++) { const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n; k.s.quad(PANEL, f.at(a, 8.4, 0), f.at(b, 8.4, 0), f.at(b, y(b), 0), f.at(a, y(a), 0)); } };
  const pillar = (u, v) => { t.box(PILLAR, u - 1.05, u + 1.05, v - 1.05, v + 1.05, LOW, 9.2); if (!far) for (let y = 1; y < 9; y += 1.02) t.box(JOINT, u - 1.056, u + 1.056, v - 1.056, v + 1.056, y - 0.014, y + 0.014); };
  const round = (u, v) => t.column(BLUE, u, v, 0.37, LOW, 8.3);

  // The west wing: the front to the yard, with two bays beside the round room and a pillar at the corner.
  { const f = east(W1); front(f, 24.2, N, [...strip(f, 24.75, 29.45, "shut"), ...strip(f, 30.15, 34.5, "door")], 0, west1); round(W1 + 0.05, 29.8); }
  // Around the corner, facing the white block: two more bays, then a plain wall with a door and a round window.
  { const f = north(N), b = [[-2.35, 2.2], [-7.65, -3.05], [-10.6, -8.35]].map(([a, c]) => [-c, -a]);
    front(f, -W1, -W0, [...strip(f, ...b[0], "shut"), ...strip(f, ...b[1], "shut"), t.window(f, ...b[2], 5.9, 7.12, { deep: 0.3, cols: 3, wide: 0.07 }), t.window(f, 8.5, 9.6, G, 3.42, { deep: 0.2, rows: [2.1, 1.2], m: "paint #c9cdcf" })], west1(N));
    for (const [a, c] of b) louvers(f, a, c); round(-2.7, N + 0.05); round(-8, N + 0.05);
    const y = 1.75, u = 14.6; for (let i = 0, n = far ? 8 : 20; i < n; i++) { const p = (j, r, d) => f.at(u + r * cos((j / n) * 2 * PI), y + r * sin((j / n) * 2 * PI), d); s.tri(GLASS, f.at(u, y, 0.02), p(i, 0.55, 0.02), p(i + 1, 0.55, 0.02)); if (!far) s.quad(JOINT, p(i, 0.62, 0.03), p(i + 1, 0.62, 0.03), p(i + 1, 0.54, 0.03), p(i, 0.54, 0.03)); } }
  // The front to the street. The photo on the school's website shows its first two bays from the south, and the others are drawn like them.
  const WEST = [[13.15, 17.95], [18.65, 23.45], [24.15, 28.95], [29.65, 34.45]];
  { const f = west(W0); front(f, -N, -S, WEST.flatMap(([a, b]) => strip(f, -b, -a, "glass")), 0, (u) => west1(-u)); for (const [a, b] of WEST) { louvers(f, -b, -a); if (b < 30) round(W0 - 0.05, b + 0.35); } }
  { const f = south(S); front(f, W0, bay[0][0], [...strip(f, -18.6, -14.4, "shut"), ...strip(f, -13.7, -8.75, "shut")], west1(S)); louvers(f, -18.6, -14.4); louvers(f, -13.7, -8.75); round(-14.05, S - 0.05); }
  // The two glazed entrances: one beside the round room, and one to the forecourt.
  const glazed = (a, b) => { const f = t.side(a, b), L = f.long / 2; t.wall(PANEL, f, -L, L, 7.95, 8.55); k.wall(PANEL, f, -L, L, LOW, G, 0); const cols = [0.66, 1.12, 1.12, 1.1, 1.1, 0.76]; t.panes(f, -L, L, 2.65, 7.95, -0.12, { cols: [0.66, 2.24, 2.2, 0.76], rows: 5, wide: 0.07 }); t.panes(f, -L, L, G, 2.65, -0.12, { cols, rows: [1.25, 1.35], wide: 0.09 }); if (!far) for (const u of [-L + 1.78, -L + 4.02]) for (const e of [-1, 1]) k.block(METAL, f, u + e * 0.16 - 0.015, u + e * 0.16 + 0.015, 0.85, 1.45, -0.07, 0.0); };
  glazed([8.62, 20], [W1, 24.2]); round(8.55, 20.08); round(W1 + 0.05, 24.3);
  glazed(...bay);
  round(-8.4, S); round(-4.4, 6.85);

  // The short walls between the wings, and the east wing.
  { const f = west(-4.4); front(f, -7, -2.3, [], 8.5); }
  { const f = north(19.95); front(f, -13.3, -8.62, [], 8.6); k.wall(PANEL, east(13.3), 11.6, 19.95, 4.5, 8.5, 0); k.wall(PANEL, north(11.6), -29.4, -13.3, 4.5, 8.5, 0); }
  { const f = east(29.4); front(f, -13.8, 11.6, [[-11.7, -6.9], [-6.1, -1.4], [-0.7, 4], [4.8, 9.4]].flatMap(([a, b]) => [t.window(f, a, b, 5.9, 7.12, { deep: 0.25, cols: 5, wide: 0.07 }), t.window(f, a, b, 1.35, 2.85, { deep: 0.25, cols: 5, wide: 0.07 })]), 0, east1); for (const v of [-6.5, -1.05, 4.4]) round(29.45, v); }
  { const f = south(-13.8); front(f, 4.15, 29.4, [[6.3, 11], [11.8, 16.4], [17.1, 21.7], [22.5, 27]].flatMap(([a, b]) => [t.window(f, a, b, 5.9, 7.12, { deep: 0.25, cols: 5, wide: 0.07 }), t.window(f, a, b, 1.35, 2.85, { deep: 0.25, cols: 5, wide: 0.07 })]), east1(-13.8)); for (const u of [11.4, 16.75, 22.1]) round(u, -13.85); }
  { const f = west(4.15); t.wall(PANEL, f, -2.3, 13.8, 4.3, 8.5, [t.window(f, 1.2, 4.95, 5.45, 6.5, { cols: 3, m: SHUTTER }), t.window(f, 5.3, 6.4, 4.4, 6.5), t.window(f, 6.9, 12, 5.45, 6.5, { cols: 3, m: SHUTTER })]); }
  // The low block with the kitchen yard's corner pillars.
  { const L = [[-4.4, -13.8], [4.15, -13.8], [4.15, 2.3], [-4.4, 2.3]]; const f = west(-4.4), g = south(-13.8);
    t.wall(PANEL, f, -2.3, 13.8, LOW, 4.75, [[-0.2, 6.5, 6], [7, 11.1, 4]].map(([a, b, cols]) => t.window(f, a, b, 1.15, 2.25, { cols }))); t.wall(PANEL, g, -4.4, 4.15, LOW, 4.75, [t.window(g, -1.6, 2.6, 1.3, 2.9, { cols: 4 })]); k.lid(DARK, L, 4.33); t.parapet(L, 4.33, 4.75, PANEL);
    for (const [u, v] of [[-3.75, -13.2]]) t.box(PILLAR, u - 1.05, u + 1.05, v - 1.05, v + 1.05, LOW, 5.75); }
  { k.wall(PANEL, south(2.3), -4.4, 4.15, 4.3, 8.5, 0); }
  for (const [u, v] of [[W0 + 0.55, N - 0.55], [W1 - 0.55, N - 0.55], [W0 + 0.55, S + 0.75], [28.85, 11.05], [28.85, -13.2], [4.75, -13.2], [-3.75, 2.9]]) pillar(u, v);

  // Roofs, a little lower than the walls around them.
  k.lid(ROOF, plan, 8.16); t.parapet(plan, 8.16, top, PANEL);
  if (!far) for (const [u, v] of [[-9.5, 29.5], [-12.7, 14.1], [-6.5, 14.4], [21.8, 8.6], [24.5, 1.4], [20.2, 9.6]]) { t.box(METAL, u - 0.55, u + 0.55, v - 0.55, v + 0.55, 8.16, 8.5); t.box(SKY, u - 0.42, u + 0.42, v - 0.42, v + 0.42, 8.5, 8.6); }
  // The tall box of the stage, turned a little against everything else.
  { const T = [[-3.53, 9.44], [6.3, 19.32], [-1.65, 27.05], [-11.38, 17.23]]; T.forEach((p, i) => { const f = t.side(p, T[(i + 1) % 4]), L = f.long / 2; k.wall(PILLAR, f, -L, L, 8.1, 11.95, 0); }); k.lid(DARK, T, 11.08); t.parapet(T, 11.08, 11.95, PILLAR); t.box(METAL, -3.1, -1.3, 16.8, 18.7, 11.08, 11.75); }
  // The glass pyramid stands on a band of windows.
  { const c = [10.5, 5.15], r = 6.55, y0 = 9.36, y1 = 11.28, R = [[c[0] - r, c[1] - r], [c[0] + r, c[1] - r], [c[0] + r, c[1] + r], [c[0] - r, c[1] + r]], I = grown(R, -0.55), P = ([u, v], y) => [u, y, -v];
    I.forEach((p, i) => { const f = t.side(p, I[(i + 1) % 4]), L = f.long / 2; t.panes(f, -L, L, 8.1, y0, 0, { cols: 6, wide: 0.08, m: "glass #59636a" }); });
    R.forEach((p, i) => { const q = R[(i + 1) % 4], n = 14; s.tri(SKY, P(p, y0), P(q, y0), P(c, y1)); s.quad(METAL, P(p, y0 - 0.14), P(q, y0 - 0.14), P(q, y0), P(p, y0)); s.quad(METAL, P(q, y0 - 0.14), P(p, y0 - 0.14), P(I[i], y0 - 0.14), P(I[(i + 1) % 4], y0 - 0.14));
      s.bar(RIB, P(p, y0 + 0.02), P(c, y1 + 0.02), 0.16, 0.08);
      if (!far) for (let j = 1; j < n; j++) { const w = j / n, g = [p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w], k0 = 1 - abs(w * 2 - 1), h = [c[0] + (p[0] - c[0]) * (1 - k0) * (w < 0.5 ? 1 : 0) + (q[0] - c[0]) * (1 - k0) * (w < 0.5 ? 0 : 1), c[1] + (p[1] - c[1]) * (1 - k0) * (w < 0.5 ? 1 : 0) + (q[1] - c[1]) * (1 - k0) * (w < 0.5 ? 0 : 1)]; s.bar(RIB, P(g, y0 + 0.02), P(h, y0 + (y1 - y0) * k0 + 0.02), 0.09, 0.05); } }); }

  // ---------- The round common room ----------
  const at = (r, a) => [ROUND.u + r * cos(a), ROUND.v + r * sin(a)], END = 17.45, D = PI / 180, HIGH = 4.38, base = 0.2, rows = [0.92, 1, 1.13, 1.13], PANE = 6.596 * D, first = 30.15 * D, cuts = [...Array.from({ length: 13 }, (_, i) => first + PANE * i), 114.3 * D, 119.3 * D, 126.5 * D, 133.7 * D, 140.9 * D];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const f = t.side(at(ROUND.glass, cuts[i]), at(ROUND.glass, cuts[i + 1])), L = f.long / 2, doors = i === 12 || i === 13;
    k.pane(FRAME, f, -L, L, LOW, base, 0.02);
    if (doors) { t.panes(f, -L, L, 2.25, HIGH, 0, { cols: 2, rows: [1, 1], wide: 0.06 }); t.panes(f, -L, L, base, 2.25, 0, { cols: 2, rows: [1, 1.1], wide: 0.11, frame: WHITE }); }
    // Every other pane opens in the third row.
    else { t.panes(f, -L, L, base, HIGH, 0, { rows, wide: 0.07 }); if (!far && i % 2 === 1) { const y = base + rows[0] + rows[1]; k.block(FRAME, f, -0.05, 0.05, y, y + rows[2], 0, 0.055); } }
  }
  const b2 = (i) => first + PANE * 1.75 + PANE * 3 * i;
  // Red posts and white heaters show behind the glass.
  for (let i = 0; i < 5; i++) { const a = b2(i), w = 0.0105, f = t.side(at(ROUND.glass, a - w), at(ROUND.glass, a + w)); k.pane(RED, f, -f.long / 2, f.long / 2, base, HIGH, 0.02); }
  if (!far) for (let i = 0; i < 12; i++) { const f = t.side(at(ROUND.glass, cuts[i]), at(ROUND.glass, cuts[i + 1])), L = f.long / 2; k.pane("glass #8b9698", f, -L + 0.75, L - 0.12, base + 0.08, 0.72, 0.012); }
  // The roof hangs out over the glass, with a tall white edge.
  const M = far ? 14 : 48, b0 = Math.asin((END - ROUND.v) / ROUND.roof), b1 = PI - Math.asin((20.75 - ROUND.v) / ROUND.roof), rim = Array.from({ length: M + 1 }, (_, i) => at(ROUND.roof, b0 + ((b1 - b0) * i) / M));
  for (let i = 0; i < M; i++) { const f = t.side(rim[i], rim[i + 1]), L = f.long / 2 + 0.002; k.pane(WHITE, f, -L, L, 4.5, 5.02, 0); k.block(METAL, f, -L, L, 5.02, 5.12, -0.3, 0.05); const p = at(ROUND.glass - 0.15, b0 + ((b1 - b0) * i) / M), q = at(ROUND.glass - 0.15, b0 + ((b1 - b0) * (i + 1)) / M), P = ([u, v], y) => [u, y, -v]; s.quad(GREY, P(p, HIGH), P(q, HIGH), P(rim[i + 1], 4.5), P(rim[i], 4.5)); }
  const flat = [...rim, [8.62, 20], [13.3, 19.95], [13.3, 11.6], [29.4, 11.6], [29.4, END]]; k.lid(ROOF, flat, 5.04);
  // The end wall runs on past the glass, and stands above the roof.
  { const f = south(END); t.wall(PILLAR, f, 29.4, 40.6, LOW, 5.9); k.pane(PILLAR, north(END + 0.28), -40.6, -29.4, 5, 5.9, 0); k.pane(PILLAR, north(END + 0.28), -40.6, -39.2, LOW, 5, 0); k.pane(PILLAR, east(40.6), END, END + 0.28, LOW, 5.9, 0); k.block(METAL, f, 29.4, 40.65, 5.9, 5.96, -0.33, 0.05); k.wall(PANEL, east(29.4), 11.6, END, LOW, 5.5, 0); k.pane(METAL, { at: (u, y) => [29.4 - y, 5.5, -u] }, 11.6, END, 0, 0.25, 0); k.pane(PANEL, west(29.15), -END, -11.6, 5, 5.5, 0); }

  // ---------- Around it ----------
  // The covered walk to the building across the yard.
  { const plates = [[32.4, 35.5, 7, 17.4], [29.45, 40.6, 3.3, 7], [37, 40.6, -21.2, 3.3]]; for (const [a, b, c, d] of plates) t.box(WHITE, a, b, c, d, 3.62, 3.9); if (!far) for (const [u, v] of [[32.6, 16], [35.3, 16], [32.6, 11.5], [35.3, 11.5], [35.3, 7.3], [37.2, 3.6], [40.4, 6.8], ...[-1.5, -6.5, -11.5, -16.5, -20.8].flatMap((v) => [[37.2, v], [40.4, v]])]) t.column(GREY, u, v, 0.07, LOW, 3.62); t.box(GREY, 28.6, 30.9, -21.2, -13.85, 2.62, 2.92); if (!far) for (const v of [-20.6, -14.4]) for (const u of [28.75, 30.75]) t.column(GREY, u, v, 0.06, LOW, 2.62); }
  // The curled shelter by the west wing, and the stone bowl in the yard, whose rim rises to the southeast.
  { const c = [-26.1, 29.9], r = 2.75, m = far ? 6 : 18, a = 0.25 * PI, b = 1.75 * PI, P = (w, q, y) => [c[0] + q * cos(w), y, -(c[1] + q * sin(w))]; for (let i = 0; i < m; i++) { const x = a + ((b - a) * i) / m, y = a + ((b - a) * (i + 1)) / m; s.quad(GREY, P(x, r, LOW), P(y, r, LOW), P(y, r, 2.55), P(x, r, 2.55)); s.quad(GREY, P(y, r - 0.1, LOW), P(x, r - 0.1, LOW), P(x, r - 0.1, 2.55), P(y, r - 0.1, 2.55)); s.quad(METAL, P(x, r + 0.1, 2.6), P(y, r + 0.1, 2.6), P(y, 0.9, 3.2), P(x, 0.9, 3.2)); } }
  { const c = [-14.45, -6.75], m = far ? 12 : 40, rings = [[6.5, 0, 0.25], [5.5, 0.62, 0.42], [4.5, 1.3, 0.35], [3.4, 1.47, 0.72], [2.5, 0.85, 1.2], [1.8, 0.82, 0.85], [1.1, 0.88, 0.2]], P = (i, [r, y, up]) => { const w = (i / m) * 2 * PI, lean = max(0, cos(w + PI * 0.28)); return [c[0] + r * cos(w), y ? y + up * lean : LOW, -(c[1] + r * sin(w))]; }; for (let i = 0; i < m; i++) { for (let j = 0; j + 1 < rings.length; j++) s.quad(far ? STONE : JOINTS, P(i, rings[j]), P(i + 1, rings[j]), P(i + 1, rings[j + 1]), P(i, rings[j + 1])); s.tri(DARK, [c[0], 0.9, -c[1]], P(i, rings.at(-1)), P(i + 1, rings.at(-1))); }
    // Rounds of small gray setts cover it.
    if (!far) { const on = (q, w) => { let j = 0; while (j + 2 < rings.length && q < rings[j + 1][0]) j++; const [a, b] = [rings[j], rings[j + 1]], x = (a[0] - q) / (a[0] - b[0]), lean = max(0, cos(w + PI * 0.28)), y = (l) => (l[1] ? l[1] + l[2] * lean : LOW); return [c[0] + q * cos(w), y(a) + (y(b) - y(a)) * x + 0.015, -(c[1] + q * sin(w))]; }; let seed = 5; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let q = 6.2; q > 1.3; q -= 0.235) { const count = Math.round((2 * PI * q) / 0.36), off = chance(); for (let i = 0; i < count; i++) { const w0 = ((i + off + 0.05) / count) * 2 * PI, w1 = ((i + off + 0.95) / count) * 2 * PI; s.quad(SETTS[Math.floor(chance() * 3)], on(q, w0), on(q, w1), on(q - 0.205, w1), on(q - 0.205, w0)); } } }
    // A block of white stone and a ball lie on its near side.
    t.box("stone #cfccc4", -15.45, -14.25, -5.75, -4.7, 0.9, 2.8); k.turned("stone #cfccc4", -14.95, -6.35, Array.from({ length: far ? 4 : 9 }, (_, i) => { const w = (i / (far ? 3 : 8)) * PI; return [max(0.01, 0.44 * sin(w)), 1.86 - 0.44 * cos(w)]; }), far ? 6 : 16); }
  // Two picnic tables stand where the photo of the yard was taken from.
  if (!far) for (const [u, v, turn] of [[38.7, 47.5, 38], [29.8, 47.1, 128]]) { const a = (turn * PI) / 180, w = "paint #7f7a6d", y = 0.24, P = (x, h, z) => [u + x * cos(a) - z * sin(a), y + h, -(v + x * sin(a) + z * cos(a))]; for (const [z, h, wide] of [[0, 0.74, 0.8], [-0.7, 0.44, 0.33], [0.7, 0.44, 0.33]]) { s.bar(w, P(-0.95, h, z), P(0.95, h, z), wide, 0.06); for (let i = 1 - Math.round(wide / 0.165), n = i; i <= -n; i += 2) s.quad("paint #4b483f", P(-0.95, h + 0.034, z + i * 0.08 + 0.008), P(0.95, h + 0.034, z + i * 0.08 + 0.008), P(0.95, h + 0.034, z + i * 0.08 - 0.008), P(-0.95, h + 0.034, z + i * 0.08 - 0.008)); } for (const x of [-0.6, 0.6]) { s.bar(w, P(x, 0.38, -0.85), P(x, 0.38, 0.85), 0.05, 0.13); s.bar(w, P(x, 0.69, -0.38), P(x, 0.69, 0.38), 0.05, 0.09); for (const e of [-1, 1]) s.bar(w, P(x + 0.05, -0.1, e * 0.62), P(x + 0.05, 0.7, e * 0.28), 0.05, 0.13); } }
  // The bus-stop shaped shelter by the white block.
  t.box(GREY, -10.9, -5.5, 37.8, 39.8, 2.45, 2.58); if (!far) for (const u of [-10.7, -5.7]) for (const v of [38, 39.6]) t.column(GREY, u, v, 0.05, LOW, 2.45);
  return k;
}

/** What stands on the flat roofs, as the laser saw it: the middle, the two sizes and how far it rises. The low ones are rooflights. */
const TOPS = {
  north: [[-11.6,-28.3,0.9,1.2,0.4],[-5.5,-27.3,2.7,1.4,1],[-1.4,-27.6,4.7,1.2,0.6],[-1.4,-34.3,3.4,1,1],[-14,-40.1,0.7,0.5,0.3],[-6.5,-29.8,0.8,0.5,0.3],[5.9,-29.9,0.4,1.1,0.4],[36.5,-36.1,1,1.1,0.4],[73.3,-28.3,1.1,1.4,0.5],[19.2,-30,0.5,0.8,0.5]],
  white: [[19.4,58.9,0.8,0.9,0.6],[19.4,55.9,1,3.8,0.8],[-30.4,58.9,0.9,0.9,0.6],[-44.4,92,0.9,1.1,0.4],[-2.7,81.9,1.1,0.9,0.3],[1.8,89.3,1.5,1.1,0.8],[20.5,108.3,1.9,1.1,0.3],[20.7,120.5,0.7,0.7,0.2],[28.1,120.5,1.4,1.2,0.3],[28.1,108.3,1.8,1.1,0.4],[35.2,108.5,1.8,1.3,0.3],[20.8,104.5,0.9,1,0.3],[28,104.3,0.8,0.8,0.3],[20.7,97.7,1.3,1,0.2]],
  shops: [[-40.7,162.1,1.2,0.9,0.3],[-30.5,169.3,2.4,1.9,0.3],[-38.5,205.4,1.5,1.6,0.3],[-38.4,198,1.5,1.4,0.3],[-28.3,205.4,1.8,1.9,0.3],[-38.8,195.4,0.9,0.9,0.7],[-33.5,198.2,1.1,1.3,0.3],[-28.2,198.2,1.8,1.7,0.4],[-30.7,176.5,1.8,2,0.3],[-20.8,176.7,1.7,1.7,0.3],[-22.3,181.4,0.9,0.8,1],[-30.9,162.5,1.9,2.5,0.3],[-26,162.2,1.2,1,0.3],[-20.6,162.1,1.5,1.5,0.3],[-26,169.3,1.1,1.3,0.3],[-25.9,176.6,0.8,1.1,0.3],[10,213.1,2.2,2.1,0.3],[5.9,205,1,1.1,0.8],[10.2,207.4,1.6,1.6,0.3],[10,189.5,2,2,0.3],[10.2,179.5,1.9,1.9,0.4],[8.5,202.8,1.4,1.2,0.3],[5.2,179.4,1.2,1.4,0.3]],
  homes: [[-62.1,-86.6,1.1,1.3,0.7],[-58.5,-100.6,0.6,0.7,1.3],[-57.4,-73.4,1.3,1.9,1.5],[-60.4,-78.5,2,1.3,0.4],[-62.1,-109.8,1,1.1,0.7],[-62.1,-107.3,1.8,0.6,0.5],[-64.1,-109.4,1.1,1.2,0.8],[-76.9,-107.5,1.6,0.7,1.4],[-76.7,-109,1.1,0.7,1.5],[-76.9,-123.7,1.4,0.8,0.3],[-81.3,-135.3,2.3,1.1,0.3],[-78.9,-130.3,0.8,3.6,0.8],[-77.8,-140.7,0.9,1.6,1.4],[-82.4,-118,0.7,1,1.3],[-79.7,-134.3,1.1,0.8,1.1]],
  meals: [[-30.6,-114.4,0.9,2.6,0.3],[-30.6,-119,1.2,1.2,0.7],[-18.1,-117.1,0.8,1.7,1.4],[-11.3,-117.6,4.5,0.7,0.8],[-13.5,-119.8,5.5,2.1,1],[4.7,-116.2,0.6,1.5,1],[-31,-110.2,1,2.8,0.3],[-23.9,-116.2,0.7,1.2,1.1]],
  lodge: [[-44.4,-7,1.2,0.9,1.4],[-43,-6.5,0.7,1.1,1.3],[-45,-14.2,2.8,2,1],[-42.5,-17.5,1.6,1.1,1.1],[-46.9,-24.1,1.6,0.7,1.3],[-46.8,-17.1,1.3,0.7,2.1],[-43.2,-24.5,1.1,1.2,1.3]],
};

const GRAVEL = "concrete #5f5755", GREEN = "paint #66776a", EDGE = "paint #e9e9e6", CLAD = "paint #e2e8ec", BASE = "paint #c9c8c6", CORNER = "paint #2f4256", PALE = "paint #d9d6cf", SHEET = "paint #d4d7d8", RIBBED = "paint #4b4e55", PINK = "paint #a8a0a4", TILE = "paint #b98784", PV = "glass #2b2e3a";
/** The same for the kitchen's fans and ducts, which stand close together. */
const KITCHEN = [[-9.5,-131.9,11,5,1.49],[-12.75,-126.4,4.5,6,1.41],[-6.25,-126.4,4.5,6,1.43],[-5.25,-137.4,17.5,1,1.37],[-21.5,-130.65,1,13.5,1.32],[-22.5,-144.65,8,1.5,1.68],[-24.75,-142.9,10.5,1,1.32],[4.75,-131.4,0.5,18,1.29],[-17.25,-123.15,2.5,3.5,3.53],[-18,-140.65,3,2.5,3.44],[-18,-126.65,3,2.5,2.33],[-2.5,-130.4,2,3,2.12],[2.25,-136.15,3.5,1.5,1.29],[-2.5,-125.9,1,5,1.49],[-16.75,-134.9,1.5,3,1.43],[-5,-136.65,9,0.5,1.37],[-9.5,-127.9,2,2,3.78],[-4.75,-121.65,7.5,0.5,3.62],[-27.75,-142.15,6.5,0.5,0.83],[-9.5,-124.15,2,1.5,1.39],[2.5,-126.15,2,1.5,1.95],[-0.25,-123.15,5.5,0.5,1.23],[-19.75,-136.9,2.5,1,1.43],[-16.5,-137.65,5,0.5,1.42],[4,-139.65,1,2.5,1.38],[-16.25,-137.15,4.5,0.5,2.36],[-15.75,-126.15,1.5,1.5,1.76],[-12.25,-136.65,4.5,0.5,1.38],[4.25,-124.65,0.5,4.5,1.72],[-26,-143.65,4,0.5,1.33],[6,-129.9,2,1,1.19],[-17.25,-139.15,3.5,0.5,0.83],[5.25,-137.15,0.5,3.5,1.27],[8.25,-121.65,3.5,0.5,3.63],[-21.5,-141.65,1,1.5,1.74],[-20.5,-121.65,3,0.5,3.58],[-15.75,-132.9,1.5,1,1.41],[-10,-125.65,1,1.5,3.61],[-1.5,-127.15,1,1.5,1.62],[2,-128.15,1,1.5,1.75]];
/** Straight fronts in the school's own numbers. `side` names where a front looks: `e` and `w` run along v, `n` and `s` along u. */
const LOOKS = { e: [east, 1], n: [north, -1], w: [west, -1], s: [south, 1] };
/**
 * One front with its windows. Each row is [from, to, low, high, options]: a strip of windows with a post about every `bay` meters.
 * `band` paints the wall above a height in another color, as cladding does.
 */
function front(t, side, at, a, b, y0, y1, m, rows = [], band = null) {
  const [look, sign] = LOOKS[side], f = look(at), span = (p, q) => (sign > 0 ? [p, q] : [-q, -p]), [u0, u1] = span(a, b), hole = ([p, q, lo, hi, o = {}]) => { const [x, y] = span(p, q); return t.window(f, x, y, lo, hi, { deep: 0.16, wide: 0.07, ...o, cols: o.cols ?? max(1, Math.round((q - p) / (o.bay ?? 1.55))) }); };
  if (!band) t.wall(m, f, u0, u1, y0, y1, rows.map(hole));
  else { t.wall(m, f, u0, u1, y0, band[0], rows.filter((r) => r[3] <= band[0]).map(hole)); t.wall(band[1], f, u0, u1, band[0], y1, rows.filter((r) => r[2] >= band[0]).map(hole)); }
  return f;
}
/** A flat roof with a low wall around it. */
function top(t, plan, y, high, roof, m, cap = EDGE) { t.k.lid(roof, plan, y); t.parapet(plan, y, high, m, cap); }
const rectangle = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
/** Rooflights and machines on a roof. `roofAt` gives the roof's height under them. */
function tops(t, list, roofAt) { if (t.far) return; for (const [u, v, w, d, h] of list) { const y = roofAt(u, v); t.box(h < 0.5 ? EDGE : GREY, u - w / 2, u + w / 2, v - d / 2, v + d / 2, y - 0.1, y + h); if (h < 0.5) t.box(SKY, u - w / 2 + 0.1, u + w / 2 - 0.1, v - d / 2 + 0.1, v + d / 2 - 0.1, y + h, y + h + 0.06); } }
/** Cladding: thin shadow lines between the boards. */
function boards(t, f, a, b, y0, y1, step, m) { if (!t.far) for (let y = y0 + step; y < y1 - 0.1; y += step) t.k.pane(m, f, a, b, y - 0.012, y + 0.012, 0.006); }
/** Slats that hold off the sun, in front of a row of windows. */
function shades(t, f, a, b, y, out = 0.9) {
  const { k } = t; if (t.far) { k.block(LOUVER, f, a, b, y - 0.05, y + 0.05, 0, out); return; }
  for (let i = 0; i < 5; i++) k.block(LOUVER, f, a, b, y - 0.03, y + 0.03, out * (0.12 + i * 0.2), out * (0.12 + i * 0.2) + 0.1);
  const n = Math.round((b - a) / 3.4); for (let i = 0; i <= n; i++) { const x = a + ((b - a - 0.08) * i) / n; k.block(LOUVER, f, x, x + 0.08, y - 0.08, y + 0.02, 0, out); }
}

// ---------- The long building of classrooms with the green roof, and the shelter behind it ----------
function long(far) {
  const t = kit(far), { k } = t, RIM = [10.86, "paint #474d54"], WHITE2 = "paint #dcdad3", U0 = -15.8, U1 = 77.6, S = -41.3, N = -23.3, H = 11.1, plan = [[U0, S], [U1, S], [U1, -21.5], [73.6, -21.5], [73.6, N], [-11.9, N], [-11.9, -21.5], [U0, -21.5]], floors = [1.7, 5.1, 8.5];
  /** Windows with a pier between every two, as the photo of the north front shows them. */
  const piers = (a, b, y0, y1) => { if (far) return [[a, b, y0, y1]]; const n = Math.round((b - a) / 1.5), w = (b - a) / n; return Array.from({ length: n }, (_, i) => [a + i * w + 0.17, a + (i + 1) * w - 0.17, y0, y1, { cols: 1 }]); };
  front(t, "s", S, U0, U1, LOW, H, PALE, floors.flatMap((y) => [[-15, 33, y, y + 1.7], [37.6, 76.8, y, y + 1.7]]), RIM);
  front(t, "n", N, -11.9, 73.6, LOW, H, PALE, [[1.15, 3.15], [4.95, 6.65], [8.5, 10.2]].flatMap(([y0, y1]) => [...piers(-11.3, 28, y0, y1), ...piers(31.6, 73, y0, y1)]), RIM);
  front(t, "e", U1, S, -21.5, LOW, H, EDGE, floors.map((y) => [-32.2, -30, y, y + 1.7]));
  // The end by the gate: tall windows at the corner, a panel of tan brick, a stair tower and a low room before the panel.
  front(t, "w", U0, -23.3, -21.5, LOW, H, WHITE2, [[-23.05, -21.95, 0.6, 3, { rows: 2 }], [-23.05, -21.95, 3.7, 6.6, { rows: 2 }], [-23.05, -21.95, 7.1, 10, { rows: 2 }]], RIM); front(t, "w", U0, S, -23.3, LOW, 5, WHITE2); front(t, "w", U0, S, -30.6, 5, H, WHITE2, [], RIM); front(t, "w", U0, -30.6, -23.6, 5, 10.35, "brick #8f7f60"); front(t, "w", U0, -23.6, -23.3, 5, 10.35, RIM[1]); front(t, "w", U0, -30.6, -23.3, 10.35, H, WHITE2, [], RIM);
  { const [a, b, c, d, y] = [-18, -15.7, -36, -30.55, 13.8]; front(t, "w", a, c, d, LOW, y, WHITE2, [[1.1, 3.4], [5, 6.8], [8.4, 10.3]].map(([p, q]) => [-32.1, -31.1, p, q, { cols: 1 }])); front(t, "n", d, a, b, LOW, y, WHITE2); front(t, "s", c, a, b, LOW, y, WHITE2); front(t, "e", b, c, d, 10.8, y, WHITE2); top(t, rectangle(a, b, c, d), 13.52, y, GRAVEL, WHITE2); }
  { const [a, b, c, d, y] = [-18, -15.8, -30.55, -23.35, 5.5]; front(t, "w", a, c, d, LOW, y, WHITE2, [[-30, -29.1, 0.3, 2.5, { cols: 1, m: "paint #4c5257" }]]); front(t, "n", d, a, b, LOW, y, WHITE2); top(t, rectangle(a, b, c, d), 3.6, y, GRAVEL, WHITE2); }
  for (const [a, b] of [[U0, -11.9], [73.6, U1]]) front(t, "n", -21.5, a, b, LOW, H, WHITE2, [], RIM); front(t, "e", -11.9, N, -21.5, LOW, H, WHITE2, [], RIM); front(t, "w", 73.6, N, -21.5, LOW, H, EDGE);
  top(t, plan, 10.88, H, GREEN, PALE, RIM[1]); tops(t, TOPS.north, () => 10.88);
  // The stair stands out in front to the south.
  front(t, "s", -42.4, 33.4, 37.1, LOW, 10.6, EDGE, [[34.2, 36.3, 3.2, 9.6, { cols: 2, rows: 5 }], [34.2, 36.3, 0.3, 2.6, { cols: 2 }]]); front(t, "e", 37.1, -42.4, S, LOW, 10.6, EDGE); front(t, "w", 33.4, -42.4, S, LOW, 10.6, EDGE); k.lid(GREEN, rectangle(33.4, 37.1, -42.4, S), 10.6);
  // The shelter in the yard, under solar panels.
  const [a, b, c, d] = [9, 43.9, -62.3, -44.7], y = 3.82; for (const [p, q, e, h] of [[a, b, c, d], [12.2, 16.1, d, S], [37, 40.6, d, S]]) t.box(EDGE, p, q, e, h, y - 0.25, y);
  for (let i = 0; i < 4; i++) { const v = -59.8 + i * 3.6, P = (u, w, h) => [u, h, -w]; t.s.quad(PV, P(12, v, y + 0.06), P(41.5, v, y + 0.06), P(41.5, v + 3.3, y + 0.24), P(12, v + 3.3, y + 0.24)); if (!far) for (let j = 1; j < 18; j++) t.s.bar(GREY, P(12 + j * 1.64, v, y + 0.07), P(12 + j * 1.64, v + 3.3, y + 0.25), 0.03, 0.02); }
  if (!far) for (let u = 10; u < 44; u += 5.48) for (const v of [-61.4, -53.2, -45.2]) t.column(GREY, u, v, 0.09, LOW, y - 0.25);
  return k;
}

// ---------- The white block, the low building around the yard, and the workshop beside it ----------
/** The colors of the arched roof between them, from its southwest end, with how much of its length each takes, as the aerial photo shows them. */
const Y = "paint #e3c65a", R = "paint #b3463f", B = "paint #44618f", G = "paint #5d7d52", W = "paint #d9dadc", ARCH = [[Y, 25], [B, 25], [Y, 45], [W, 22], [R, 18], [W, 15], [G, 20], [Y, 17], [R, 30], [Y, 15], [G, 17], [Y, 8], [R, 10], [W, 20], [Y, 10], [G, 20], [Y, 55], [W, 20], [R, 20], [W, 15], [B, 28], [W, 17], [R, 13], [Y, 10], [G, 12], [Y, 30]];
function yard(far) {
  const t = kit(far), { k, s } = t, P = (u, v, y) => [u, y, -v];
  // The white block: metal boards above a pale base, with dark blue corners.
  { const [a, b, c, d] = [-34.6, 23.5, 46.1, 64.15], H = 14.25, rows = (p, q) => [[p, q, 1.45, 3.15], ...[4.9, 8.2, 11.6].map((y) => [p, q, y, y + 1.65])], band = [3.4, CLAD];
    const f = [front(t, "s", c, a, b, LOW, H, BASE, rows(a + 1, b - 1), band), front(t, "n", d, a, b, LOW, H, BASE, rows(a + 1, b - 1), band), front(t, "e", b, c, d, LOW, H, BASE, [], band), front(t, "w", a, c, d, LOW, H, BASE, [], band)];
    boards(t, f[2], c, d, 3.4, H, 0.42, "paint #b9c2c8"); boards(t, f[3], -d, -c, 3.4, H, 0.42, "paint #b9c2c8");
    for (const [u, v] of [[a, c], [b, c], [b, d], [a, d]]) t.box(CORNER, u - 0.12, u + 0.12, v - 0.12, v + 0.12, 3.4, H + 0.02);
    top(t, rectangle(a, b, c, d), 13.98, H, GRAVEL, CLAD);
    // The stair tower at its end.
    front(t, "e", 26.2, 53.3, 59.4, LOW, 16.6, CLAD, [[55, 57.6, 1.4, 15.4, { cols: 2, rows: 9 }]]); front(t, "n", 59.4, b, 26.2, LOW, 16.6, CLAD); front(t, "s", 53.3, b, 26.2, LOW, 16.6, CLAD); k.wall(CLAD, west(b), -59.4, -53.3, H - 0.1, 16.6, 0); k.lid(GRAVEL, rectangle(b, 26.2, 53.3, 59.4), 16.55); }
  // The low building runs around the yard in three wings. Its south corner is round.
  { const H = 7.5, arc = Array.from({ length: far ? 3 : 8 }, (_, i) => { const w = PI + ((i / (far ? 2 : 7)) * PI) / 2; return [-40.6 + 4.7 * cos(w), 47.7 + 4.7 * sin(w)]; }), plan = [...arc, [-34.5, 43], [-34.5, 80.6], [39.2, 80.6], [39.2, 92.4], [-35.6, 92.4], [-35.6, 135.7], [-45.5, 135.7], [-45.5, 78.4], [-45.3, 78.4]];
    front(t, "w", -45.3, 47.7, 78.4, LOW, H, PALE, [[49, 56.3, 2.65, 5.9], [58, 67.6, 2.65, 5.9], [69.4, 77.4, 2.65, 5.9]]);
    front(t, "w", -45.5, 78.4, 135.7, LOW, H, PALE, [[81, 90.4, 1.25, 4.55], [92.4, 110.6, 1.25, 4.55], [111.4, 129.6, 1.25, 4.55]]); { const f = west(-45.5); shades(t, f, -130, -81, 4.75, 0.6); }
    for (let i = 0; i + 1 < arc.length; i++) { const f = t.side(arc[i], arc[i + 1]), L = f.long / 2; k.pane(PALE, f, -L, L, LOW, H, 0); if (i > 0 && i + 2 < arc.length) t.panes(f, -L, L, 2.65, 5.9, 0.01, {}); }
    front(t, "s", 43, -40.6, -34.5, LOW, H, PALE, [[-39.6, -35.4, 2.65, 5.9]]);
    front(t, "e", -34.5, 43, 80.6, LOW, H, PALE, [[60.8, 63.6, 0.3, 2.7, { cols: 2 }], [60.8, 79.4, 4.8, 6.4]]);
    front(t, "s", 80.6, -34.5, 39.2, LOW, H, PALE, [[-33.6, -2.4, 1.25, 3.15], [3.2, 38.4, 1.25, 3.15], [-33.6, 38.4, 4.85, 6.4], [-1.6, 2.4, 0.3, 3.15, { bay: 1 }]]);
    front(t, "n", 92.4, -35.6, 16.8, LOW, H, PALE, [[-32.4, -6.8, 1.25, 3.2], [-32.4, -6.8, 3.75, 4.85], [5.4, 15.4, 1.25, 3.2]]); front(t, "n", 92.4, 16.8, 39.2, 5.7, H, PALE);
    front(t, "e", 39.2, 80.6, 92.4, LOW, H, PALE, [[85.2, 87.8, 0.3, 6.4, { cols: 2, rows: 4 }]]);
    front(t, "e", -35.6, 92.4, 135.7, LOW, H, PALE, [[95, 113, 1.25, 4.55], [114, 133, 1.25, 4.55]]); front(t, "n", 135.7, -45.5, -35.6, LOW, H, PALE, [[-42, -39, 0.3, 3, { cols: 2 }]]);
    top(t, plan, 7.32, H, GRAVEL, PALE); }
  // The workshop beside it.
  { const plan = [[17, 92.4], [39.1, 92.4], [39.1, 128.3], [4.4, 128.3], [4.4, 101.2], [17, 101.2]], H = 6.25; front(t, "e", 39.1, 92.4, 128.3, LOW, H, SHEET, [[95, 126, 3.6, 5]]); front(t, "n", 128.3, 4.4, 39.1, LOW, H, SHEET, [[7, 14, 0.2, 3.9, { m: SHUTTER, cols: 6 }], [17, 36, 3.6, 5]]); front(t, "w", 4.4, 101.2, 128.3, LOW, H, SHEET, [[104, 125, 1.3, 4.4]]); front(t, "s", 101.2, 4.4, 17, LOW, H, SHEET, [[6, 15, 1.3, 4.4]]); k.wall(SHEET, west(17), -101.2, -92.4, LOW, H, 0); top(t, plan, 5.95, H, RIBBED, SHEET); }
  tops(t, TOPS.white, (u, v) => (v < 61 ? 13.98 : v > 92.4 && u > 0 ? 5.95 : 7.32));
  // The arched roof of many colors over the walk between them, and the lower roof beside it.
  { const [a, b, c, d] = [-30, 16.2, 70.95, 76.45], n = far ? 5 : 12, all = ARCH.reduce((q, r) => q + r[1], 0), rad = 3.48, mid = [73.7, 4.81 - rad], half = Math.asin((d - c) / 2 / rad), ring = Array.from({ length: n + 1 }, (_, i) => { const w = half - (2 * half * i) / n; return [mid[0] + rad * sin(w), mid[1] + rad * cos(w)]; }); let u = a;
    for (const [m, part] of ARCH) { const q = u + ((b - a) * part) / all; for (let i = 0; i < n; i++) { const [v0, y0] = ring[i], [v1, y1] = ring[i + 1]; s.quad(m, P(u, v0, y0), P(u, v1, y1), P(q, v1, y1), P(q, v0, y0)); if (!far) s.quad(m, P(q, v0, y0 - 0.04), P(q, v1, y1 - 0.04), P(u, v1, y1 - 0.04), P(u, v0, y0 - 0.04)); } u = q; }
    t.box(Y, -1.8, 2.8, 76.2, 80.6, 3.65, 3.8); for (const [p, q] of [[-24, -16.5], [9, 16.5]]) { s.quad(GRAVEL, P(p, 70.95, 3.5), P(p, 64.15, 3.95), P(q, 64.15, 3.95), P(q, 70.95, 3.5)); s.quad(PALE, P(p, 64.15, 3.8), P(p, 70.95, 3.35), P(q, 70.95, 3.35), P(q, 64.15, 3.8)); for (const u of [p, q]) t.box(PALE, u - 0.08, u + 0.08, 70.8, 71, LOW, 3.5); }
    // A glass porch with a steep roof leans on the white block, and a tall glass hall stands on the yard's side.
    { const [p, q, e, h, y] = [-7.6, -0.8, 69.6, 10.4, 7], f = north(e); t.panes(f, -q, -p, -0.2, y, 0, { cols: 5, rows: 4 }); for (const [u, g] of [[p, west(p)], [q, east(q)]]) { const [m, n] = u === p ? [-e, -64.15] : [64.15, e]; t.panes(g, m, n, -0.2, y, 0, { cols: 4, rows: 4 }); s.tri(GLASS, g.at(m, y, 0), g.at(n, y, 0), g.at(u === p ? n : m, h, 0)); } s.quad(SKY, P(p, e, y), P(q, e, y), P(q, 64.15, h), P(p, 64.15, h)); if (!far) for (let i = 0; i <= 6; i++) { const u = p + ((q - p) * i) / 6; s.bar(FRAME, P(u, e, y + 0.02), P(u, 64.15, h + 0.02), 0.07, 0.05); } }
    { const [p, q, e] = [-7, 4.3, 95.9]; t.panes(north(e), -q, -p, -0.2, 6.6, 0, { cols: 8, rows: 4 }); t.panes(west(p), -e, -92.4, -0.2, 6.6, 0, { cols: 2, rows: 4 }); t.panes(east(q), 92.4, e, -0.2, 6.6, 0, { cols: 2, rows: 4 }); t.box(PALE, p - 0.1, q + 0.1, 92.4, e + 0.1, 6.6, 7.42); }
    if (!far) { for (let x = a + 0.5; x < b; x += 4.3) for (const v of [c + 0.1, d - 0.1]) t.column(GREY, x, v, 0.07, LOW, 3.45); for (const x of [-24, -20, 8, 13]) t.box(GREY, x - 0.1, x + 0.1, 76.4, 80.6, 3.5, 3.75); } }
  return k;
}

// ---------- The big workshops ----------
/** The two dark roofs rise a little to the middle, and sit behind a wall that is higher than they are. */
function shops(far) {
  const t = kit(far), { k, s } = t, P = (u, v, y) => [u, y, -v], ends = [143.9, 217.1], round = (c, r, from) => Array.from({ length: far ? 3 : 8 }, (_, i) => { const w = from + ((i / (far ? 2 : 7)) * PI) / 2; return [c[0] + r * cos(w), c[1] + r * sin(w)]; });
  const shop = (plan, u0, u1, v0, v1) => { const mid = (u0 + u1) / 2, high = (u) => 6.6 + 0.5 * (1 - abs(u - mid) / ((u1 - u0) / 2)), inside = grown(plan, -0.2);
    // The roof is cut along its ridge.
    for (const e of [0, 1]) { const part = []; inside.forEach((p, i) => { const q = inside[(i + 1) % inside.length], on = (x) => (e ? x[0] >= mid : x[0] <= mid); if (on(p)) part.push(p); if (on(p) !== on(q)) { const w = (mid - p[0]) / (q[0] - p[0]); part.push([mid, p[1] + (q[1] - p[1]) * w]); } }); ShapeUtils.triangulateShape(part.map((p) => new Vector2(...p)), []).forEach((c) => { const [x, y, z] = c.map((i) => part[i]), left = (y[0] - x[0]) * (z[1] - x[1]) - (y[1] - x[1]) * (z[0] - x[0]) > 0; s.tri(RIBBED, ...(left ? [x, y, z] : [x, z, y]).map((p) => P(...p, high(p[0])))); }); }
    t.parapet(plan, 6.5, 7.6, SHEET, EDGE, 0.2);
    if (!far) for (let v = v0 + 1.2; v < v1 - 5; v += 1.2) for (const [a, b] of [[u0 + 0.4, mid], [mid, u1 - 0.4]]) s.bar("paint #575a61", P(a, v, high(a) + 0.02), P(b, v, high(b) + 0.02), 0.09, 0.05); };
  { const plan = [[-45.1, ends[0]], [-14.05, ends[0]], [-14.05, ends[1]], ...round([-38.6, ends[1] - 6.5], 6.5, PI / 2)]; shop(plan, -45.1, -14.05, ...ends);
    const f = front(t, "w", -45.1, ends[0], ends[1] - 6.5, LOW, 7.6, SHEET, [[145, 172, 1.6, 4.6], [178.5, 189, 1.6, 4.6], [193, 197, 0.2, 4, { m: SHUTTER, cols: 4 }]]); boards(t, f, -ends[1] + 6.5, -ends[0], 4.7, 7.6, 0.5, "paint #b4b8ba");
    front(t, "e", -14.05, ...ends, LOW, 7.6, SHEET, [[146, 171, 4.2, 5.8], [173, 177.5, 0.2, 4, { m: SHUTTER, cols: 4 }], [180, 213, 4.2, 5.8]]); front(t, "s", ends[0], -45.1, -14.05, LOW, 7.6, SHEET, [[-42, -17, 4.2, 5.8], [-32, -28, 0.2, 3.6, { m: SHUTTER, cols: 4 }]]); front(t, "n", ends[1], -38.6, -14.05, LOW, 7.6, SHEET, [[-36, -17, 4.2, 5.8]]);
    const arc = round([-38.6, ends[1] - 6.5], 6.5, PI / 2); for (let i = 0; i + 1 < arc.length; i++) { const g = t.side(arc[i], arc[i + 1]), L = g.long / 2; k.pane(SHEET, g, -L, L, LOW, 7.6, 0); } }
  { const [v0, v1] = [175.8, 217], plan = [[-6.05, v0], [24, v0], [24, v1], ...round([0, v1 - 6], 6.05, PI / 2)]; shop(plan, -6.05, 24, v0, v1);
    front(t, "w", -6.05, v0, v1 - 6, LOW, 7.6, SHEET, [[178, 184, 4.2, 5.8], [186, 190.5, 0.2, 4, { m: SHUTTER, cols: 4 }]]); front(t, "s", v0, -6.05, 24, LOW, 7.6, SHEET, [[-3, 21, 4.2, 5.8]]); front(t, "e", 24, v0, v1, LOW, 7.6, SHEET, [[178, 197, 4.2, 5.8]]); front(t, "n", v1, 0, 24, LOW, 7.6, SHEET, [[4, 8.5, 0.2, 4, { m: SHUTTER, cols: 4 }], [10, 22, 4.2, 5.8]]);
    const arc = round([0, v1 - 6], 6.05, PI / 2); for (let i = 0; i + 1 < arc.length; i++) { const g = t.side(arc[i], arc[i + 1]), L = g.long / 2; k.pane(SHEET, g, -L, L, LOW, 7.6, 0); }
    // The store behind it.
for (const [a, b, c, d, y] of [[24, 27.6, 209, 216.4, 6.6], [27.6, 35.2, 201.4, 216.4, 4.86]]) { front(t, "e", b, c, d, LOW, y, SHEET); front(t, "s", c, a, b, LOW, y, SHEET); front(t, "n", d, a, b, LOW, y, SHEET); front(t, "w", a, c, d, LOW, y, SHEET); k.lid(RIBBED, rectangle(a, b, c, d), y); } }
  tops(t, TOPS.shops, (u) => (u < -10 ? 6.6 + 0.5 * (1 - abs(u + 29.6) / 15.5) : 6.6 + 0.5 * (1 - abs(u - 9) / 15)));
  // The older workshop: a roof in waves, 5 m each, with two rows of panes in it.
  { const [a, b, c, d] = [-6.1, 37.7, 138, 168.4], rise = (v) => (v < 159 ? 5.14 + ((v - c) * 1.26) / 21 : 6.4 - ((v - 159) * 0.55) / 9.4), wave = [[0, 0.72], [0.45, 1.32], [1, 1.62], [2, 1.78], [3, 1.74], [4, 1.32], [4.7, 0.78]].map(([x, y]) => [x, y - 0.72]), at = []; for (let u = -9; u < 38; u += 5) for (const [x, y] of wave) if (u + x > a && u + x < b) at.push([u + x, y]);
    at.unshift([a, 0.9]); at.push([b, 0.9]); const vs = [c, 141.5, 145.6, 147.8, 152, 159, d]; for (let i = 0; i + 1 < at.length; i++) for (let j = 0; j + 1 < vs.length; j++) { const [u0, y0] = at[i], [u1, y1] = at[i + 1], steep = abs(y1 - y0) / (u1 - u0) > 0.5, pane = (j === 1 || j === 3) && u0 > -4 && u1 < 32 && !steep && (y0 + y1) / 2 > 0.8; s.quad(steep ? TILE : pane ? "glass #77727a" : PINK, P(u0, vs[j], rise(vs[j]) + 0.72 + y0), P(u1, vs[j], rise(vs[j]) + 0.72 + y1), P(u1, vs[j + 1], rise(vs[j + 1]) + 0.72 + y1), P(u0, vs[j + 1], rise(vs[j + 1]) + 0.72 + y0)); }
    for (const [v, look] of [[c, south], [d, north]]) { const f = look(v), g = look === south ? 1 : -1; for (let i = 0; i + 1 < at.length; i++) { const [p, q] = g > 0 ? [at[i], at[i + 1]] : [at[i + 1], at[i]], y = rise(v) + 0.72; s.quad(PALE, f.at(p[0] * g, 5.3, 0), f.at(q[0] * g, 5.3, 0), f.at(q[0] * g, y + q[1], 0), f.at(p[0] * g, y + p[1], 0)); } }
    front(t, "s", c, a, b, LOW, 5.3, PALE, [[-3, 11, 1.5, 4.4], [13, 17, 0.2, 4, { m: SHUTTER, cols: 4 }], [19, 35, 1.5, 4.4]]); front(t, "n", d, a, b, LOW, 5.3, PALE, [[-3, 35, 2.6, 4.6]]);
    for (const [u, look, g] of [[a, west, -1], [b, east, 1]]) { const f = look(u); t.wall(PALE, f, g > 0 ? c : -d, g > 0 ? d : -c, LOW, 5.3, []); const ends = g > 0 ? [c, 159, d] : [-d, -159, -c]; for (let i = 0; i < 2; i++) s.quad(PALE, f.at(ends[i], 5.3, 0), f.at(ends[i + 1], 5.3, 0), f.at(ends[i + 1], rise(abs(ends[i + 1])) + 1.62, 0), f.at(ends[i], rise(abs(ends[i])) + 1.62, 0)); } }
  return k;
}

// ---------- The sports hall ----------
function sports(far) {
  const t = kit(far), { k, s } = t, P = (u, v, y) => [u, y, -v], [a, b, c, d] = [63.2, 104.3, -1.8, 39.5], ridge = 18.5, H = 8.55;
  front(t, "s", c, a, b, 3.6, H, SHEET, [[66, 101.5, 5.2, 7.6, { m: SKY }]]); front(t, "n", d, a, b, LOW, H, SHEET, [[66, 101.5, 5.2, 7.6, { m: SKY }]]);
  for (const [u, side] of [[a, "w"], [b, "e"]]) { const f = front(t, side, u, c, d, LOW, H, SHEET), g = side === "e" ? 1 : -1; s.tri(SHEET, f.at(g > 0 ? c : -d, H, 0), f.at(g > 0 ? d : -c, H, 0), f.at(ridge * g, 10.1, 0)); boards(t, f, g > 0 ? c : -d, g > 0 ? d : -c, 0.4, H, 0.9, "paint #bcc0c1"); }
  s.quad(RIBBED, P(a, c, H), P(b, c, H), P(b, ridge, 10.1), P(a, ridge, 10.1)); s.quad("paint #55575d", P(a, ridge, 10.1), P(b, ridge, 10.1), P(b, d, H), P(a, d, H));
  for (const v of [c, d]) t.box(EDGE, a - 0.05, b + 0.05, v - 0.12, v + 0.12, H - 0.18, H + 0.06);
  // The changing rooms along two sides.
  { const plan = [[48.9, -1.4], [55.5, -1.4], [55.5, -9.7], [103, -9.7], [103, c], [a, c], [a, 43.2], [58.6, 43.2], [58.6, 55], [48.9, 55]], y = 3.75, m = PALE; front(t, "w", 48.9, -1.4, 55, LOW, 4, m, [[2, 18, 2.4, 3.3], [20, 22.2, 0.2, 2.5, { cols: 2 }], [24, 52, 2.4, 3.3]]); front(t, "s", -9.7, 55.5, 103, LOW, 4, m, [[57, 74, 2.4, 3.3], [76, 78.4, 0.2, 2.5, { cols: 2 }], [80, 101, 2.4, 3.3]]); front(t, "w", 55.5, -9.7, -1.4, LOW, 4, m); front(t, "s", -1.4, 48.9, 55.5, LOW, 4, m); front(t, "e", 103, -9.7, c, LOW, 4, m); front(t, "e", 58.6, 43.2, 55, LOW, 4, m); front(t, "e", a, d, 43.2, LOW, 4, m); front(t, "n", 43.2, 58.6, a, LOW, 4, m); front(t, "n", 55, 48.9, 58.6, LOW, 4, m); k.lid("concrete #8a8078", plan, y); t.parapet(plan, y, 4, m, EDGE); }
  // The small hall with its own gable to the northeast.
  { const [u, v0, v1, m] = [110.9, 0.8, 14.5, 7.9]; front(t, "s", v0, b, u, LOW, 2.85, SHEET); front(t, "n", v1, b, u, LOW, 2.85, SHEET); const f = front(t, "e", u, v0, v1, LOW, 2.85, SHEET, [[6.6, 9.2, 0.2, 2.4, { cols: 2 }]]); s.tri(SHEET, f.at(v0, 2.85, 0), f.at(v1, 2.85, 0), f.at(m, 4.1, 0)); s.quad(SHEET, P(b, v0 - 0.2, 2.82), P(u + 0.2, v0 - 0.2, 2.82), P(u + 0.2, m, 4.12), P(b, m, 4.12)); s.quad(SHEET, P(b, m, 4.12), P(u + 0.2, m, 4.12), P(u + 0.2, v1 + 0.2, 2.82), P(b, v1 + 0.2, 2.82)); }
  return k;
}

// ---------- The dining hall ----------
function meals(far) {
  const t = kit(far), { k } = t; { const [a, b, c, d] = [-32.9, 13.7, -121.7, -107.2], H = 7.75; front(t, "n", d, a, b, LOW, H, PALE, [[-26.5, -21.5, 1.9, 2.6], [-20, -9, 1.9, 3.5], [-6, 2, 1.9, 3.5], [-26.8, -21.8, 5.1, 6.8], [-20, -12.8, 5.1, 6.8], [-11, -7.6, 5.1, 6.8], [-6, 1, 5.1, 6.8], [3, 8, 5.1, 6.8]]); front(t, "s", c, a, b, 4, H, PALE, [[-30, 11, 5.6, 6.9]]); front(t, "w", a, c, d, LOW, H, PALE, [[-119, -110.6, 1.6, 4.9]]); front(t, "e", b, c, d, LOW, H, PALE, [[-119, -110, 5.1, 6.8]]); top(t, rectangle(a, b, c, d), 7.58, H, RIBBED, PALE); }
  { const [a, b, c, d] = [-33, 13.9, -148.4, -121.7]; front(t, "w", a, c, d, LOW, 5.5, PALE, [[-126.5, -123, 1.4, 3]]); front(t, "e", b, c, d, LOW, 5.5, PALE, [[-146, -125, 1.5, 3.2]]); front(t, "s", c, a, b, LOW, 5.5, PALE, [[-30, -10, 1.5, 3.2], [-6, -1.5, 0.2, 3.4, { m: SHUTTER, cols: 3 }], [2, 13, 1.5, 3.2]]); top(t, rectangle(a, b, c, d), 4.2, 5.5, RIBBED, PALE); }
  t.box(SHUTTER, -40.7, -33, -142.9, -128.7, 3.25, 3.5); if (!far) for (const v of [-142.4, -135.8, -129.2]) t.column(GREY, -40.4, v, 0.08, LOW, 3.25);
  t.box(SHUTTER, 13.9, 18.3, -141.6, -128.6, 3.5, 3.72); if (!far) for (const v of [-141, -135, -129]) t.column(GREY, 18, v, 0.08, LOW, 3.3);
  // The kitchen's fans and ducts.
for (const [u, v, w, d, h] of KITCHEN) t.box(h > 2.4 ? GREY : METAL, u - w / 2, u + w / 2, v - d / 2, v + d / 2, 4.2, 4.2 + h); tops(t, TOPS.meals, (u, v) => (v > -121.7 ? 7.58 : 4.2));
  return k;
}

// ---------- The boarders' house, and the lodge by the gate ----------
/** Four floors of rooms in two blocks side by side, with white slats over the windows to the southwest. */
function homes(far) {
  const t = kit(far), { k } = t, H = 14.35, floors = [1.55, 5, 8.4, 11.85], plan = [[-87.6, -142.1], [-73.8, -142.1], [-73.8, -111], [-67.7, -111], [-67.7, -114.3], [-53.4, -114.3], [-53.4, -71.5], [-67.7, -71.5], [-67.7, -102.8], [-73.8, -102.8], [-73.8, -101.2], [-87.6, -101.2]], strip = (a, b, l = floors) => l.map((y) => [a, b, y, y + 1.65]);
  for (const [u, a, b] of [[-87.6, -142.1, -101.2], [-67.7, -102.8, -71.5]]) { const f = front(t, "w", u, a, b, LOW, H, PALE, strip(a + 0.8, b - 0.8)); for (const y of floors) shades(t, f, -b + 0.4, -a - 0.4, y + 1.85); }
  front(t, "e", -73.8, -142.1, -111, LOW, H, PALE, [...strip(-134.6, -130.4), ...strip(-122.4, -115)]); front(t, "e", -53.4, -114.3, -71.5, LOW, H, PALE, [...strip(-113.6, -81.4), ...strip(-76, -72.2)]);
  front(t, "s", -142.1, -87.6, -73.8, LOW, H, EDGE, strip(-81.7, -79.7)); front(t, "s", -114.3, -67.7, -53.4, LOW, H, EDGE, strip(-61.5, -59.5, floors.slice(1))); front(t, "s", -111, -73.8, -67.7, LOW, H, EDGE); front(t, "w", -67.7, -114.3, -111, LOW, H, EDGE); front(t, "n", -102.8, -73.8, -67.7, LOW, H, EDGE, strip(-72, -69.5)); front(t, "e", -73.8, -102.8, -101.2, LOW, H, EDGE); front(t, "n", -71.5, -67.7, -53.4, LOW, H, EDGE, strip(-61.5, -59.5)); front(t, "n", -101.2, -87.6, -73.8, LOW, H, EDGE, strip(-80, -78));
  top(t, plan, 14.12, H, RIBBED, PALE); tops(t, TOPS.homes, () => 14.12);
  // Two stairs stand out from the fronts.
  { const y = 13.85; front(t, "e", -52.2, -80.6, -76.9, LOW, y, EDGE, [[-79.9, -77.6, 0.3, 12.8, { cols: 2, rows: 8 }]]); front(t, "n", -76.9, -53.4, -52.2, LOW, y, EDGE); front(t, "s", -80.6, -53.4, -52.2, LOW, y, EDGE); k.lid(GREY, rectangle(-53.4, -52.2, -80.6, -76.9), y); front(t, "e", -72.4, -129.9, -123.7, LOW, 8, EDGE, [[-129, -124.6, 0.3, 7, { cols: 3, rows: 4 }]]); front(t, "n", -123.7, -73.8, -72.4, LOW, 8, EDGE); front(t, "s", -129.9, -73.8, -72.4, LOW, 8, EDGE); k.lid(GREY, rectangle(-73.8, -72.4, -129.9, -123.7), 8); }
  return k;
}
function lodge(far) {
  const t = kit(far), { k, s } = t, [a, b, c, d] = [-50.4, -40.9, -29.95, -1.25], H = 17.3, floors = [5.05, 8.25, 11.45, 14.7], P = (u, v, y) => [u, y, -v]; const f = front(t, "w", a, c, d, LOW, H, PALE, [...floors.map((y) => [c + 0.7, d - 0.7, y, y + 1.6]), [-27.5, -21.5, 1.6, 3.1], [-19, -11.6, 0.3, 3.4, { rows: 2 }]]); for (const y of floors) shades(t, f, -d + 0.2, -c - 0.2, y + 1.8, 1);
  front(t, "e", b, c, d, LOW, H, PALE, [...floors.map((y) => [c + 1.2, -18.4, y, y + 1.5]), ...floors.map((y) => [-13, d - 1.2, y, y + 1.5]), [-17.2, -14.4, 0.3, 16, { cols: 2, rows: 10 }]]); front(t, "s", c, a, b, LOW, H, EDGE); front(t, "n", d, a, b, LOW, H, EDGE); top(t, rectangle(a, b, c, d), 17.08, H, GRAVEL, PALE); tops(t, TOPS.lodge, () => 17.08);
  // The low roof by the entrance has one slanted side.
  const roof = [[-55.8, -17.4], [-50.4, -20], [-50.4, -10.9], [-54.6, -11.4]]; for (const y of [3.85, 4.1]) k.lid(y > 4 ? RIBBED : PALE, y > 4 ? roof : [...roof].reverse(), y); roof.forEach((p, i) => { const q = roof[(i + 1) % 4]; s.quad(EDGE, P(...p, 3.85), P(...q, 3.85), P(...q, 4.1), P(...p, 4.1)); }); if (!far) for (const [u, v] of [[-55.2, -17], [-54.2, -12]]) t.column(GREY, u, v, 0.1, LOW, 3.85);
  return k;
}

const FROM = "Drawn in code by site/scripts/art/marmande-lycee.mjs. Measured in the raw points of IGN's laser scan (LiDAR HD, Licence Ouverte 2.0): ", GUESS = " Roof colors follow IGN's aerial photo. Estimated, for want of a photo from the ground: the colors of the walls, and the doors.";
const SHAPES = {
  foyer: { draw: foyer, at: [6, 12], id: "lycee-val-de-garonne-foyer", name: "Lycée Val de Garonne, foyer", building: "w155656930", replaces: ["w155655760"],
    notes: "Drawn in code by site/scripts/art/marmande-lycee.mjs. Measured in the raw points of IGN's laser scan (LiDAR HD, Licence Ouverte 2.0): every wall and roof, the circle of the common room, the glass pyramid, pillars, the covered walk and the stone bowl. The fronts to the yard and the glass follow a visitor's photo, and those to the forecourt a photo on the school's website. Estimated: the other fronts, and the north half of the street front." },
  long: { draw: long, at: [31, -32], id: "lycee-val-de-garonne-classrooms", name: "Lycée Val de Garonne, classrooms", building: "w155656134", replaces: ["w155663715"], notes: `${FROM}walls, floors, rows of windows, the stairs, the roof and the shelter behind it. The north front and the west end follow a photo on the school's website.${GUESS}` },
  yard: { draw: yard, at: [-3, 85], id: "lycee-val-de-garonne-yard", name: "Lycée Val de Garonne, white block and low wings", building: "w155660543", replaces: ["w155656617"], notes: `${FROM}walls, heights, rows of windows and the arched roof, whose stripes follow the aerial photo. The white block's boards, base and blue corners follow a visitor's photo.${GUESS}` },
  shops: { draw: shops, at: [-4, 178], id: "lycee-val-de-garonne-workshops", name: "Lycée Val de Garonne, workshops", building: "w155663446", replaces: ["w155663272", "w155663412"], notes: `${FROM}walls, round corners, the slopes and waves of the roofs, and rooflights.${GUESS} The windows are guesses too.` },
  sports: { draw: sports, at: [80, 18], id: "lycee-val-de-garonne-sports-hall", name: "Lycée Val de Garonne, sports hall", building: "w155656812", replaces: [], notes: `${FROM}walls, the slopes of the roofs and the changing rooms.${GUESS} The windows are guesses too.` },
  meals: { draw: meals, at: [-9, -128], id: "lycee-val-de-garonne-dining-hall", name: "Lycée Val de Garonne, dining hall", building: "w155712547", replaces: ["w155713828"], notes: `${FROM}walls, windows to the north, roofs and the machines on them.${GUESS} The windows on the other sides are guesses too.` },
  homes: { draw: homes, at: [-70, -107], id: "lycee-val-de-garonne-south", name: "Lycée Val de Garonne, south building", building: "w155712571", replaces: [], notes: `${FROM}walls, floors, rows of windows, stairs and machines on the roof. The white slats follow the aerial photo.${GUESS}` },
  lodge: { draw: lodge, at: [-46, -15], id: "lycee-val-de-garonne-lodge", name: "Lycée Val de Garonne, building by the gate", building: "w155717008", replaces: ["w155716786"], notes: `${FROM}walls, floors, rows of windows, the roof by the entrance and machines on the roof. The white slats follow the aerial photo.${GUESS}` },
};

for (const [key, m] of Object.entries(SHAPES)) {
  if (names.length && !names.includes(key)) continue;
  const at = spotOf(...m.at), made = [false, true].map((far) => { const k = m.draw(far); k.move(-m.at[0], -(m.ground ?? 0.24), m.at[1]); turnOnto(k, at, TURN); const file = join(folder, `${m.id}${far ? "-light" : ""}.glb`); writeFileSync(file, k.save()); return file; }), plain = join(PLACE, "buildings", `${m.building}.json`);
  if (existsSync(plain)) rmSync(plain);
  await addLandmark(PLACE, made[0], { id: m.id, name: m.name, building: m.building, replaces: m.replaces, at, by: BY, plain: made[1], fine: 0.04, terrainFit: true, credit: "OpenStreetMap contributors; IGN, LiDAR HD point cloud", source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0", notes: m.notes }, console.log);
}
