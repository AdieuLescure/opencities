// Shapes Marmande's landmarks from IGN's laser scan (LiDAR HD).
//   node site/scripts/art/marmande.mjs
// The church is drawn by hand: its walls, roofs and tower stand where the scan has them, and its windows, rose, buttresses and cloister follow openly licensed photos.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lambert93 } from "../../../packages/opencities/src/builder/france.mjs";
import { scanned } from "./ign.mjs";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "../../../places/fr/marmande/buildings"), BY = "AdieuLescure";
const SCAN = "https://www.data.gouv.fr/datasets/mns-lidar-hd", ORTHO = "https://geoservices.ign.fr/bdortho";
const photo = (name) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(name.replaceAll(" ", "_"))}`;
const STONE = "#cbbb98", PALE = "#d8cbab", SHADE = "#b5a582", TILE = "#a5694d", OLD = "#8f6a57", SLATE = "#5f656d", GLASS = "#3b4148", DARK = "#2f2c29", DOOR = "#7d2a26", IRON = "#4a4a48";
const PAINT = { tile: TILE, old: OLD, slate: "#74767a", pale: "#b3afa5", wall: PALE };
mkdirSync(OUT, { recursive: true });
const save = (id, name, sections, sources, notes) => {
  writeFileSync(join(OUT, `${id}.json`), `${JSON.stringify({ id, name, by: BY, shapeSources: [SCAN, ORTHO, ...sources], notes, sections }, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, "[$1, $2]")}\n`);
  console.log(id, name, `${sections.length} sections, up to ${Math.max(...sections.map((s) => s.top))} m`);
};
const round = (v) => Math.round(v * 100) / 100;

/** Tools to draw a building in meters along its own length (u) and across it (v), from a spot in it. `degrees` turns u away from east, counterclockwise. */
function drawing(LAT, LON, degrees) {
  const TURN = (degrees * Math.PI) / 180, c = Math.cos(TURN), s = Math.sin(TURN), [X, Y] = lambert93(LAT, LON), D = 1e-4;
  const [ax, ay] = lambert93(LAT + D, LON), [bx, by] = lambert93(LAT, LON + D), n = [(ax - X) / D, (ay - Y) / D], e = [(bx - X) / D, (by - Y) / D], det = e[0] * n[1] - e[1] * n[0];
  const earth = ([u, v]) => { const x = u * c - v * s, y = u * s + v * c; return [+(LAT + (e[0] * y - e[1] * x) / det).toFixed(7), +(LON + (x * n[1] - y * n[0]) / det).toFixed(7)]; };
  // The compass direction of +v, for roofs that slope.
  const lean = (Math.atan2(n[0], n[1]) * 180) / Math.PI, toward = (u, v) => Math.round(((Math.atan2(u * c - v * s, u * s + v * c) * 180) / Math.PI - lean + 720) % 360) % 360;
  const sections = [];
  const put = (ring, base, top, wall = STONE, more = {}) => { if (top - base > 0.04) sections.push({ outline: ring.map(earth), ...(base > 0 && { base: round(base) }), top: round(top), wall, roofColor: wall, windows: "none", ...more }); };
  const rect = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const ring = (u, v, r, sides = 8, from = 0.5) => Array.from({ length: sides }, (_, i) => { const a = ((i + from) / sides) * 2 * Math.PI; return [u + r * Math.cos(a), v + r * Math.sin(a)]; });
  const slope = (rise, u, v, color = OLD) => ({ roof: "slope", roofHeight: rise, slopeToward: toward(u, v), roofColor: color });
  /** A wall to draw on: `at` gives the spot `m` meters along it and `f` meters in front. */
  const south = (v) => (m, f) => [m, v - f], north = (v) => (m, f) => [m, v + f], west = (u) => (m, f) => [u - f, m];
  const panel = (at, m0, m1, z0, z1, f0, f1, color) => {
    // A thin piece reaches back into the wall, because the smallest one allowed is 0.02 square meters.
    f0 = Math.min(f0, f1 - 0.026 / (m1 - m0));
    put([at(m0, f0), at(m1, f0), at(m1, f1), at(m0, f1)], z0, z1, color);
  };
  /** Half the width of a pointed arch, `z` above its spring, when it is `w` wide. */
  const pointed = (w) => { const R = w * 0.86, d = R - w / 2; return { rise: Math.sqrt(R * R - d * d), high: (m) => Math.sqrt(Math.max(0, R * R - (Math.abs(m) + d) ** 2)) }; };
  /** A pointed window: dark glass in narrow strips, stone posts, and a ring of tracery in its head. */
  function lancet(at, m, w, z0, spring, { posts = 2, strips = 10, color = GLASS, deep = 0.1 } = {}) {
    const arch = pointed(w);
    for (let k = 0; k < strips; k++) { const a = -w / 2 + (k * w) / strips, b = a + w / strips; panel(at, m + a, m + b, z0, spring + arch.high((a + b) / 2), -0.05, deep, color); }
    for (let k = 1; k <= posts; k++) { const p = -w / 2 + (k * w) / (posts + 1); panel(at, m + p - 0.08, m + p + 0.08, z0, spring + arch.high(p) * (posts > 1 ? 0.45 : 1), 0, deep + 0.08, PALE); }
    if (posts > 1) panel(at, m - w * 0.36, m + w * 0.36, spring + arch.rise * 0.3, spring + arch.rise * 0.3 + 0.16, 0, deep + 0.08, PALE);
    if (posts > 1) { const z = spring + arch.rise * 0.62, r = w * 0.15; for (const [a, b, d, g] of [[-r, r, r, r + 0.14], [-r, r, -r - 0.14, -r]]) panel(at, m + a, m + b, z + d, z + g, 0, deep + 0.08, PALE); for (const q of [-r - 0.07, r - 0.07]) panel(at, m + q, m + q + 0.14, z - r, z + r, 0, deep + 0.08, PALE); }
  }
  return { sections, put, rect, ring, slope, south, north, west, panel, pointed, lancet, toward };
}

// ---------- Église Notre-Dame and its cloister ----------
{
  // u runs along the nave, toward the choir, and v across it, toward the street.
  const { sections, put, rect, ring, slope, south, north, west, panel, pointed, lancet, toward } = drawing(44.49776, 0.16422, -32.5);

  // The nave: a high wall with a low tiled roof.
  const [W, E, S, N] = [-24, 10, -0.7, 12.5], MID = (S + N) / 2, EAVES = 19.9, RIDGE = 22.2;
  put(rect(W, E, S, N), 0, EAVES - 0.35);
  put(rect(W - 0.1, E + 0.1, S - 0.35, N + 0.35), EAVES - 0.35, EAVES, SHADE);
  put(rect(W + 0.5, E, S - 0.4, MID), EAVES, RIDGE, SHADE, slope(RIDGE - EAVES, 0, -1));
  put(rect(W + 0.5, E, MID, N + 0.4), EAVES, RIDGE, SHADE, slope(RIDGE - EAVES, 0, 1));
  // The gable over the front, a little above the roof, with its cross.
  put(rect(W, W + 0.5, S - 0.2, MID), EAVES, RIDGE + 0.35, SHADE, slope(RIDGE + 0.35 - EAVES, 0, -1, SHADE));
  put(rect(W, W + 0.5, MID, N + 0.2), EAVES, RIDGE + 0.35, SHADE, slope(RIDGE + 0.35 - EAVES, 0, 1, SHADE));
  put(rect(W + 0.05, W + 0.45, MID - 0.3, MID + 0.3), RIDGE, RIDGE + 0.8, SHADE);
  put(rect(W + 0.17, W + 0.33, MID - 0.09, MID + 0.09), RIDGE + 0.8, RIDGE + 2.4, SHADE);
  put(rect(W + 0.17, W + 0.33, MID - 0.55, MID + 0.55), RIDGE + 1.55, RIDGE + 1.75, SHADE);

  // The front: two buttresses, a ledge, the rose and the portal.
  const front = west(W);
  for (const m of [S + 1.1, N - 0.9]) { put(rect(W - 1.5, W, m - 0.95, m + 0.95), 0, 11.6); put(rect(W - 1.1, W, m - 0.85, m + 0.85), 11.6, 17.6, STONE, slope(1.6, -1, 0, SHADE)); }
  panel(front, S, N, 11.35, 11.7, 0, 0.4, SHADE);
  // The rose, drawn as narrow strips: twelve petals, a ring of small round windows, and a stone rim.
  const RISE = 15.3, R = 3.1, STEP = 0.2, stone = (m, z) => {
    const r = Math.hypot(m, z), a = Math.atan2(z, m), petal = Math.abs((((a / (2 * Math.PI)) * 12) % 1 + 1) % 1 - 0.5);
    if (r > R - 0.22 || r < 0.28) return true;
    if (r < 0.62) return false;
    if (r < 0.8) return true;
    if (r < 1.75) return petal > 0.5 - 0.09 / ((2 * Math.PI * r) / 12);
    if (r < 1.93) return true;
    // Two rows of round windows between petals.
    const q = (r - 2.42) / 0.45, t = ((petal - 0.25) * 2 * Math.PI * r) / 12 / 0.33; return Math.hypot(q, t) > 1;
  };
  for (let k = -16; k < 16; k++) {
    const m = (k + 0.5) * STEP, half = Math.sqrt(Math.max(0, R * R - m * m)); if (half < 0.1) continue;
    panel(front, MID + k * STEP, MID + (k + 1) * STEP, RISE - half, RISE + half, 0, 0.1, GLASS);
    let from = null;
    for (let z = -half; z <= half + 0.05; z += 0.1) { const on = z < half && stone(m, z); if (on && from === null) from = z; if (!on && from !== null) { panel(front, MID + k * STEP, MID + (k + 1) * STEP, RISE + from, RISE + Math.min(z, half), 0.1, 0.22, PALE); from = null; } }
  }
  // The portal: arches inside arches, a stone field over two red doors.
  for (const [w, f, color] of [[6.6, 0.75, STONE], [5.6, 0.62, SHADE], [4.8, 0.5, STONE], [4.1, 0.38, SHADE], [3.5, 0.27, PALE]]) {
    const arch = pointed(w), inner = pointed(w - 0.8), k = 18;
    for (let i = 0; i < k; i++) { const a = -w / 2 + (i * w) / k, b = a + w / k, m = (a + b) / 2, open = Math.abs(m) < (w - 0.8) / 2; panel(front, MID + a, MID + b, open ? 5 + inner.high(m) : 0, 5 + arch.high(m), 0, f, color); }
  }
  { const arch = pointed(2.9); for (let i = 0; i < 12; i++) { const a = -1.45 + (i * 2.9) / 12, b = a + 2.9 / 12; panel(front, MID + a, MID + b, 4.6, 5 + arch.high((a + b) / 2), 0, 0.2, PALE); } }
  for (const m of [-0.8, 0.8]) panel(front, MID + m - 0.65, MID + m + 0.65, 0, 4.6, 0, 0.12, DOOR);
  panel(front, MID - 0.15, MID + 0.15, 0, 4.6, 0, 0.3, PALE);

  // The stair tower beside the front, with its spire.
  const TU = [W + 0.6, S - 1];
  put(ring(...TU, 1.75), 0, 15); put(ring(...TU, 1.5), 15, 22.2); put(ring(...TU, 1.72), 22, 22.35, SHADE);
  put(ring(...TU, 1.7), 22.35, 26.6, SHADE, { roof: "pointed", roofHeight: 4.25, roofColor: "#8c8069" });

  // The aisles. The north one has a terrace with a railing, the south one a tiled roof.
  const NV = 17.7, SV = -5.3, BAYS = [-22.4, -16, -9.6, -3.2, 3.2, 9.4], mids = BAYS.slice(1).map((b, i) => (b + BAYS[i]) / 2);
  put(rect(-24, 9.2, N, NV), 0, 10.2, STONE, { roofColor: "#a39a86" });
  panel(north(NV), -24, 9.2, 9.9, 10.2, 0, 0.25, SHADE);
  const rail = (at, a, b, z) => { panel(at, a, b, z + 0.85, z + 1.02, -0.3, 0, PALE); for (let m = a + 0.15; m < b; m += 0.5) panel(at, m, m + 0.2, z, z + 0.85, -0.25, -0.05, PALE); };
  rail(north(NV), -24, 9.2, 10.2); rail(west(-24), N, NV, 10.2);
  put(rect(-25, 10.8, SV, S), 0, 11.3, STONE, slope(1.5, 0, -1));
  lancet(west(-24), 15.3, 1.7, 3.2, 6.2, { strips: 6, posts: 2 });
  for (const m of mids) {
    lancet(south(S), m, 3.5, 12.1, 15.8, { posts: 3 }); lancet(north(N), m, 3.5, 12.1, 15.8, { posts: 3 });
    lancet(north(NV), m, 2, 3, 6.4, { strips: 6, posts: 1 });
  }
  // Buttresses that rise over the aisles, each with an arch to the nave and a pinnacle.
  const flying = (u, at, foot, wall, far) => {
    panel(at, u - 0.55, u + 0.55, 0, 11.2, far, far + 1.3, STONE); panel(at, u - 0.5, u + 0.5, 11.2, 16.2, far - 0.8, far + 0.9, STONE);
    panel(at, u - 0.6, u + 0.6, 16.2, 16.45, far - 0.9, far + 1, SHADE);
    const mid = at(u, far + 0.05); put(rect(mid[0] - 0.4, mid[0] + 0.4, mid[1] - 0.4, mid[1] + 0.4), 16.45, 17.5); put(ring(...mid, 0.62, 4), 17.5, 19.4, SHADE, { roof: "pointed", roofHeight: 1.85, roofColor: "#8c8069" });
    const span = far - 0.8, steps = 6;
    for (let k = 0; k < steps; k++) { const a = (k * span) / steps, b = a + span / steps, t = (a + b) / 2 / span; panel(at, u - 0.3, u + 0.3, 17.4 - 2.6 * t - 0.8 - 1.3 * t * t, 17.6 - 2.2 * t, a, b, STONE); }
  };
  for (const u of BAYS.slice(1, 5)) flying(u, north(N), 0, N, NV - N);
  for (const u of BAYS.slice(1)) flying(u, south(S), 0, S, S - SV);
  put(rect(-25.4, -23, 16.6, 18.8), 0, 10.4); put(rect(-23, -21.8, 17.5, 18.8), 0, 10.4);

  // The bell tower, with a clock, openings for the bells and a slate dome on eight sides.
  const T = [8.9, 15.5, 11.1, 18.6], tm = [(T[0] + T[1]) / 2, (T[2] + T[3]) / 2], TOP = 27.6;
  put(rect(...T), 0, TOP); for (const z of [9.6, 19.4]) put(rect(T[0] - 0.2, T[1] + 0.2, T[2] - 0.2, T[3] + 0.2), z, z + 0.35, SHADE);
  put(rect(T[0] - 0.4, T[1] + 0.4, T[2] - 0.4, T[3] + 0.4), TOP, TOP + 0.5, SHADE);
  const sides = [[west(T[0]), tm[1]], [(m, f) => [T[1] + f, m], tm[1]], [north(T[3]), tm[0]], [south(T[2]), tm[0]]];
  for (const [at, m] of sides) {
    for (let k = 0; k < 6; k++) { const a = -0.75 + k * 0.25, x = a + 0.125; panel(at, m + a, m + a + 0.25, 21, 25 + Math.sqrt(0.5625 - x * x), 0, 0.06, DARK); }
    for (let z = 21.5; z < 25; z += 0.7) panel(at, m - 0.75, m + 0.75, z, z + 0.18, 0, 0.14, "#6d675c");
    for (const q of [-2.5, 2.5]) panel(at, m + q - 0.45, m + q + 0.45, 19.75, TOP, 0, 0.18, PALE);
  }
  for (const at of [west(T[0]), north(T[3])]) { const m = at === undefined ? 0 : at(0, 0)[0] === T[0] ? tm[1] : tm[0]; for (let k = -4; k < 4; k++) { const x = (k + 0.5) * 0.2, h = Math.sqrt(0.64 - x * x); panel(at, m + k * 0.2, m + (k + 1) * 0.2, 18.1 - h, 18.1 + h, 0, 0.2, "#eeeae0"); } panel(at, m - 0.05, m + 0.05, 18.1, 18.7, 0.2, 0.26, DARK); panel(at, m, m + 0.42, 18.06, 18.16, 0.2, 0.26, DARK); }
  // The dome: thin steps that follow its curve, flat on four sides with cut corners.
  const half = [(T[1] - T[0]) / 2 + 0.35, (T[3] - T[2]) / 2 + 0.35], HIGH = 4.2;
  for (let k = 0; k < 12; k++) { const z = k / 12, f = Math.sqrt(1 - (z * 0.985) ** 2.4), a = half[0] * f, b = half[1] * f, q = 0.72 + 0.1 * z; put([[a, b * q], [a * q, b], [-a * q, b], [-a, b * q], [-a, -b * q], [-a * q, -b], [a * q, -b], [a, -b * q]].map(([u, v]) => [tm[0] + u, tm[1] + v]).reverse(), TOP + 0.5 + z * HIGH, TOP + 0.5 + ((k + 1) / 12) * HIGH, SLATE); }
  put(rect(tm[0] - 0.08, tm[0] + 0.08, tm[1] - 0.08, tm[1] + 0.08), TOP + 0.5 + HIGH, TOP + 0.5 + HIGH + 2.2, IRON); put(rect(tm[0] - 0.45, tm[0] + 0.45, tm[1] - 0.05, tm[1] + 0.05), TOP + 0.5 + HIGH + 1.3, TOP + 0.5 + HIGH + 1.42, IRON);

  // The choir, lower than the nave, ends in five sides.
  const apse = [[10, -1.2], [19.5, -1.2], [23.2, 1.8], [24.2, 5], [23.2, 8.4], [19.5, 11.2], [10, 11.2]];
  put(apse, 0, 13.6); put(apse.map(([u, v]) => [u + (u > 10 ? 0.35 : 0), v + (v > 5 ? 0.35 : v < 5 ? -0.35 : 0)]), 13.6, 13.9, SHADE);
  // Its roof falls to every side, in steps too low to see as steps.
  for (let k = 0; k < 8; k++) { const f = 1 - k / 8; put(apse.map(([u, v]) => [u > 10 ? 10 + (u - 10) * (0.55 + 0.45 * f) : 10, 5 + (v - 5) * f * 1.05]), 13.9 + k * 0.3, 13.9 + (k + 1) * 0.3, OLD); }
  for (const [u, v, du, dv] of [[23.2, 1.8, 0.8, -0.6], [24.2, 5, 1, 0], [23.2, 8.4, 0.8, 0.6]]) put([[u - dv * 0.5, v + du * 0.5], [u - dv * 0.5 + du * 1.4, v + du * 0.5 + dv * 1.4], [u + dv * 0.5 + du * 1.4, v - du * 0.5 + dv * 1.4], [u + dv * 0.5, v - du * 0.5]].reverse(), 0, 10.5);
  put(rect(15.5, 21, 11.2, 18.3), 0, 10.6, STONE, slope(0.9, 0, 1));
  put(rect(10.8, 20, -7, -1.2), 0, 7.4, STONE, slope(0.6, 0, -1));

  // The wing west of the cloister, and the building on its east side.
  put(rect(-27.2, -22, -20, SV), 0, 5.5, PALE, { roof: "gable", roofHeight: 1, roofColor: OLD });
  put([[16, -30], [18, -30], [18, -7], [14, -7]], 0, 9.3, PALE, { ...slope(2.6, -1, 0) }); put(rect(18, 25.6, -26, -7), 0, 10.4, PALE, { roof: "slope", roofHeight: 0.8, slopeToward: toward(-1, 0), roofColor: OLD });

  save("w155591116", "Église Notre-Dame", sections, [photo("Marmande Église Notre-Dame 01.jpg"), photo("Marmande - Église Notre-Dame - Façade occidentale -1.JPG"), photo("Notre-Dame de Marmande church from the church gardens - Église Notre-Dame de Marmande prise depuis les jardins de l’église.jpg")],
    "The walls, roofs, choir and bell tower stand where IGN's laser scan has them, with its heights. The scan misses the thin stair tower, pinnacles and crosses, so their heights are estimated from photos, like the rose, windows, portal, buttresses and colors.");
  // The cloister beside the garden is a building of its own on the map: a tiled roof on columns with round arches.
  sections.length = 0;
  const [CW, CE, CV] = [-22, 11.2, -13.3];
  put([[CW, CV - 0.3], [CE, CV - 0.3], [CE, SV], [CW, SV]], 4.35, 7.2, PALE, slope(2.5, 0, -1));
  const arcade = (at, a, b) => {
    const count = Math.round((b - a) / 1.75), w = (b - a) / count, open = w / 2 - 0.16;
    panel(at, a, b, 0, 0.85, -0.45, 0, PALE);
    for (let k = 0; k <= count; k++) panel(at, a + k * w - 0.16, a + k * w + 0.16, 0.85, 2.9, -0.4, -0.08, PALE);
    for (let k = 0; k < count; k++) for (let q = 0; q < 6; q++) { const m0 = a + k * w + (q * w) / 6, x = (q + 0.5 - 3) * (w / 6); panel(at, m0, m0 + w / 6, 2.9 + Math.sqrt(Math.max(0, open * open - x * x)), 4.4, -0.45, 0, PALE); }
  };
  arcade(south(CV), CW, CW + 14.9); arcade(south(CV), CE - 14.9, CE);
  for (const m of [CW + 15.2, CE - 15.2]) panel(south(CV), m - 0.45, m + 0.45, 0, 4.4, -0.5, 0.35, PALE);
  put([[CE, -7], [CE, -19.3], [15.9, -18.6], [14, -7]], 0, 6.6, PALE, slope(1.6, -1, 0));
  save("w155591508", "Cloître de l'église Notre-Dame", sections, [photo("Notre-Dame de Marmande church from the church gardens - Église Notre-Dame de Marmande prise depuis les jardins de l’église.jpg")], "The roof was measured in IGN's laser scan. The columns, arches and colors are estimated from a photo.");
}

// ---------- Gare de Marmande ----------
{
  // u runs along the tracks and v toward them. The front looks to -v.
  const { sections, put, rect, slope, south, panel, toward } = drawing(44.50304, 0.16811, -42.5), WHITE = "#e9e4d8", TRIM = "#f3efe6", BRICK = "#c4693f", ROOF = "#5a5f67";
  /** A roof that falls to all four sides, up to a flat top, in steps. */
  const mansard = (u0, u1, v0, v1, z0, z1, inset) => { for (let k = 0; k < 9; k++) { const t = (k / 8.5) ** 1.35 * inset; put(rect(u0 + t, u1 - t, v0 + t, v1 - t), z0 + (k * (z1 - z0)) / 9, z0 + ((k + 1) * (z1 - z0)) / 9, ROOF); } };
  const arch = (at, m, w, z0, spring, f, color) => { for (let k = 0; k < 10; k++) { const a = -w / 2 + (k * w) / 10, x = a + w / 20; panel(at, m + a, m + a + w / 10, z0, spring + Math.sqrt(w * w / 4 - x * x), 0, f, color); } };
  const pavilion = (u0, u1, v0, v1, z, top, arches, inset) => {
    const at = south(v0), w = (u1 - u0 - 1.6) / arches;
    put(rect(u0, u1, v0, v1), 0, z, WHITE); put(rect(u0 - 0.35, u1 + 0.35, v0 - 0.35, v1 + 0.2), z, z + 0.3, TRIM); put(rect(u0, u1, v0, v1), z + 0.3, z + 0.95, WHITE, { roofColor: ROOF });
    mansard(u0 + 0.4, u1 - 0.4, v0 + 0.4, v1 - 0.4, z + 0.95, top, inset);
    panel(at, u0 + 0.8, u1 - 0.8, 4.4, 6.9, 0, 0.05, BRICK);
    for (let k = 0; k < arches; k++) { const m = u0 + 0.8 + (k + 0.5) * w; arch(at, m, w * 0.88, 4.4, 4.7, 0.12, TRIM); arch(at, m, w * 0.62, 4.4, 4.7, 0.17, GLASS); panel(at, m - w * 0.33, m + w * 0.33, 0.1, 3.6, 0, 0.1, DARK); panel(at, m - w * 0.62 / 2 + 0.25, m - w * 0.62 / 2 + 0.4, 0.1, 3.6, 0, 0.16, TRIM); }
  };
  // The middle hall with its five arches, and a smaller pavilion near each end.
  pavilion(-13, 7.8, -5.1, 7.2, 7.4, 11.3, 5, 3.6); pavilion(-41.9, -32.6, -3.9, 7.3, 6.6, 10.4, 2, 2.6); pavilion(26.9, 36.1, -4.1, 7.1, 6.6, 10.5, 2, 2.6);
  // The wings between them, with brick panels and two rows of windows.
  for (const [u0, u1] of [[-32.6, -13], [7.8, 26.9], [36.1, 44]]) {
    const at = south(-1.5), n = Math.round((u1 - u0) / 3.2), w = (u1 - u0) / n;
    put(rect(u0, u1, -1.5, 7.1), 0, 6.7, WHITE); put(rect(u0, u1, -1.9, 2.8), 6.7, 8.2, TRIM, slope(1.45, 0, -1, ROOF)); put(rect(u0, u1, 2.8, 7.4), 6.7, 8.2, TRIM, slope(1.45, 0, 1, ROOF));
    for (let k = 0; k < n; k++) { const m = u0 + (k + 0.5) * w; panel(at, m - 0.55, m + 0.55, 0.1, 2.9, 0, 0.08, GLASS); panel(at, m - 0.55, m + 0.55, 4.2, 5.9, 0, 0.08, GLASS); if (k) panel(at, u0 + k * w - 0.5, u0 + k * w + 0.5, 0.9, 5.9, 0, 0.06, BRICK); }
  }
  // The clock over the hall, and the glass canopy with the station's name.
  { const at = south(-5.1), m = -2.6; panel(at, m - 1.35, m + 1.35, 7.7, 10.3, -0.8, 0.3, WHITE); for (let k = 0; k < 6; k++) panel(at, m - 1.6 + k * 0.27, m + 1.6 - k * 0.27, 10.3 + k * 0.1, 10.4 + k * 0.1, -0.9, 0.45, TRIM); for (let k = -4; k < 4; k++) { const x = (k + 0.5) * 0.2, h = Math.sqrt(0.64 - x * x); panel(at, m + k * 0.2, m + (k + 1) * 0.2, 9.1 - h, 9.1 + h, 0.2, 0.42, "#f8f6ef"); } panel(at, m - 0.05, m + 0.05, 9.1, 9.65, 0.42, 0.48, DARK); panel(at, m, m + 0.4, 9.05, 9.15, 0.42, 0.48, DARK);
    panel(at, -14.5, 9.3, 3.9, 4.1, 0, 3, "#7f868a"); panel(at, -14.5, 9.3, 3.75, 4.3, 2.9, 3.05, IRON); panel(at, -8.4, 1.6, 3.6, 4.45, 3.05, 3.15, "#26282b"); }
  save("w155712582", "Gare de Marmande", sections, [photo("Marmande Gare 01.jpg")], "Heights and roofs were measured in IGN's laser scan. The arches, windows, clock, canopy, brick panels and colors are estimated from a photo.");

  // The hall over the platforms: two long vaults on posts.
  sections.length = 0;
  const METAL = "#b9bbb6", [U0, U1] = [-33.5, 29];
  for (const [v0, v1, low, high, way] of [[9, 14.3, 7.6, 10, -1], [14.3, 20.2, 7.2, 10, 1], [20.2, 26, 7.2, 10.4, -1], [26, 30.6, 7.7, 10.4, 1]]) put(rect(U0, U1, v0, v1), low - 0.3, high, METAL, { roof: "slope", roofHeight: round(high - low), slopeToward: toward(0, way), roofColor: METAL });
  for (const v of [9.4, 20.2, 30.2]) for (let k = 0; k < 8; k++) put(rect(U0 + 1 + k * 8.6, U0 + 1.35 + k * 8.6, v - 0.17, v + 0.17), 0, 7.2, IRON);
  save("w155822749", "Halle de la gare de Marmande", sections, [], "The roof was measured in IGN's laser scan. The posts are estimated.");
}

// ---------- The other buildings, straight from the scan ----------
const NOTE = "Heights and roofs were measured in IGN's laser scan.";
const town = await scanned([44.4984, 0.164, 44.4996, 0.167], PAINT), east = await scanned([44.4933, 0.1737, 44.4944, 0.1751], PAINT), coussan = await scanned([44.4783, 0.1443, 44.4794, 0.1458], PAINT);
for (const [area, id, name, how, sources, notes] of [
  [town, "w155714123", "Musée Albert Marzelles", { most: 16, gain: 25, wall: PALE, tiled: true }, [], `${NOTE} The wall color and windows are estimated.`],
  [town, "w155823144", "Le Comœdia", { most: 24, gain: 30, wall: "#d9cfb9", tiled: true }, [], `${NOTE} The wall color and windows are estimated.`],
  [town, "w155712575", "Mairie de Marmande", { most: 20, gain: 30, wall: "#e0d6bd", tiled: true }, [photo("Marmande Hôtel de ville.jpg")], `${NOTE} The wall color and windows are estimated from a photo.`],
  [east, "w155589063", "Église Saint-Pierre", { most: 30, gain: 20, wall: STONE, windows: "none", tiled: true }, [], `${NOTE} The wall color is estimated, and the windows are left out.`],
  [coussan, "w155584649", "Chapelle Saint-Vincent", { most: 30, gain: 20, wall: STONE, windows: "none", tiled: true }, [], `${NOTE} The wall color is estimated, and the windows are left out.`],
]) { const { sections, left } = area.shape(id, how); console.log(`off by ${left.toFixed(2)} m`); save(id, name, sections, sources, notes); }
