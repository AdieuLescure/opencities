// The Principality Stadium in Cardiff with its roof open, as a simple shape and not a replica, because it is recent.
// The roof, its trusses, the four masts and the terraces are measured from the Welsh Government's laser scan (LiDAR 1 m, flown in November 2020 with the roof open). Fronts and colors are read from openly licensed photos, so parts smaller than about a meter are estimated, and so are the seats, which the scan can't see. Names and ads are left out.
// Run with: node site/scripts/art/cardiff-stadium.mjs places/gb/cardiff
// Or save it as a file: node site/scripts/art/cardiff-stadium.mjs --save out.glb
import { WALES } from "../../../packages/opencities/src/builder/wales.mjs";
import { landmark, mix } from "./london-kit.mjs";

const { PI, cos, sin, hypot, abs, max, min, sign } = Math;
const WHITE = "paint #e6e8e8", ROOF = "paint #c6cbce", UNDER = "paint #8b9196", CLAD = "metal #56616b", EDGE = "paint #3f6f9c", RED = "paint #b0323a", PANEL = "paint #a3a8b4", GLASS = "glass #47545e", SEAT = "paint #9c2f35", STEP = "concrete #a5a39d", CONCRETE = "concrete #8f8d88", GRASS = "paint #55883f", STRIPE = "paint #4b7b38", LINE = "paint #eef0ec";
/** The street is about 8.5 m above the sea. The pitch lies 2.5 m lower in truth. It is drawn at the street's height, because the map's ground would cover it. */
const ZERO = 8.5, FLOOR = 8.7;

/** Half of the roof's edge, from the south end to the north end: [across, along]. The other half is almost its mirror image. */
const EAST = [[42, -110], [56, -106], [67, -99], [80, -85], [88, -70], [91, -56], [91.4, 0], [91, 48], [89, 74], [84, 84], [77, 96], [66, 104], [56, 109], [44, 111.5]];
const WEST = [[-42, -110], [-56, -106], [-67, -98], [-77, -88], [-86, -72], [-90, -56], [-91.4, 0], [-91, 60], [-88, 76], [-81, 88], [-70, 98], [-56, 107], [-44, 111.5]];
/** Each mast: its foot, the end of its arm, and where its cables hold the roof, as [across, along], and the height of its top. */
const MASTS = [[[-84.5, 83.5], [-110, 93], [-44, 64], 89.5], [[82.5, 84.5], [112, 101], [44, 65], 88.6], [[-71.5, -92.5], [-89, -108], [-44, -66], 87.2], [[72.5, -91.5], [96, -112], [44, -59], 88.4]];

/** The line of the front seats, a rounded box around the pitch: spots with the direction away from it. */
const PATH = (() => {
  const L = 63.5, W = 40, R = 13, out = [], corner = 9;
  const go = (a, b, n) => { for (let i = 0; i < n; i++) out.push([[mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)], unitOf(a, b)]); };
  const unitOf = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  const bend = (cx, cy, from) => { for (let i = 0; i < corner; i++) { const a = from + (i / corner) * (PI / 2), n = [cos(a), sin(a)]; out.push([[cx + R * n[0], cy + R * n[1]], n]); } };
  go([W, -L + R], [W, L - R], 14); bend(W - R, L - R, 0); go([W - R, L], [-W + R, L], 8); bend(-W + R, L - R, PI / 2); go([-W, L - R], [-W, -L + R], 14); bend(-W + R, -L + R, PI); go([-W + R, -L], [W - R, -L], 8); bend(W - R, -L + R, 1.5 * PI);
  return out;
})();

function stadium(d) {
  const { s } = d, up = ([u, v], z) => [u, z, -v], n = PATH.length;
  const at = (i, far, z) => { const [[u, v], [a, b]] = PATH[i % n]; return [u + a * far, z, -(v + b * far)]; };
  /** A band around the stadium between two lines, given as [meters behind the front row, height] for each spot. It faces away from the pitch, or toward it. */
  const band = (m, low, high, { toward = false, only = () => true } = {}) => { for (let i = 0; i < n; i++) { if (!only(i) || !only((i + 1) % n)) continue; const q = [at(i, ...low(i)), at(i + 1, ...low((i + 1) % n)), at(i + 1, ...high((i + 1) % n)), at(i, ...high(i))]; s.quad(m, ...(toward ? q.reverse() : q)); } };
  const tube = (m, a, b, r, q = r, k = 6) => d.limb(m, a, b, r, q, k);
  // The north end backs onto the older ground next door, so it has no upper seats.
  const north = (i) => PATH[i][0][1] > 62, side = (i) => abs(PATH[i][1][0]) > 0.98, v = (i) => PATH[i][0][1];

  // ---------- The pitch ----------
  d.deck(CONCRETE, PATH.map(([p]) => p), [], FLOOR);
  for (let i = 0; i < 24; i++) d.deck(i % 2 ? GRASS : STRIPE, [[-37, -60 + i * 5], [37, -60 + i * 5], [37, -55 + i * 5], [-37, -55 + i * 5]], [], FLOOR + 0.1);
  const line = (a, b, c, e) => d.deck(LINE, [[a, c], [b, c], [b, e], [a, e]], [], FLOOR + 0.16);
  for (const g of [-1, 1]) { line(g * 34.5 - 0.12, g * 34.5 + 0.12, -57, 57); for (const y of [50, 28, 10, 57]) line(-34.5, 34.5, g * y - 0.12, g * y + 0.12); }
  line(-34.5, 34.5, -0.12, 0.12);
  // Rugby posts.
  for (const g of [-1, 1]) { for (const e of [-2.8, 2.8]) tube(WHITE, [e, g * 50, FLOOR], [e, g * 50, FLOOR + 16], 0.12, 0.07); tube(WHITE, [-2.8, g * 50, FLOOR + 3], [2.8, g * 50, FLOOR + 3], 0.08); }

  // ---------- The seats ----------
  const tier = (d0, z0, d1, z1, rows, only) => {
    for (let r = 0; r < rows; r++) {
      const a = mix(d0, d1, r / rows), b = mix(d0, d1, (r + 1) / rows), z = mix(z0, z1, r / (rows - 1)), low = r ? mix(z0, z1, (r - 1) / (rows - 1)) : z0 - 1;
      for (let i = 0; i < n; i++) {
        if (only && !(only(i) && only((i + 1) % n))) continue;
        // Every third block starts with stairs.
        const m = i % 3 ? SEAT : null, [p, q] = [i, i + 1], cut = (far, h, t) => at(p, far, h).map((x, k) => mix(x, at(q, far, h)[k], t));
        for (const [w, t0, t1] of m ? [[m, 0, 1]] : [[STEP, 0, 0.16], [SEAT, 0.16, 1]]) { s.quad(w, cut(a, z, t0), cut(b, z, t0), cut(b, z, t1), cut(a, z, t1)); s.quad(w, cut(a, low, t1), cut(a, low, t0), cut(a, z, t0), cut(a, z, t1)); }
      }
    }
  };
  tier(0, FLOOR + 1, 21, 17, 20);
  tier(20, 19.5, 27, 23, 8);
  tier(25, 26, 43, 40, 18, (i) => !north(i));
  for (const [far, z0, z1, m, only] of [[21, 17, 19.5, GLASS], [27, 23, 26, GLASS], [27, 26, 46, PANEL, north]]) band(m, () => [far, z0], () => [far, z1], { toward: true, only });
  // The ledges in front of the upper seats stand clear of the first row, or the two would flicker.
  for (const [far, z0, z1, only] of [[20, 18.6, 19.6], [25, 25, 26.1, (i) => !north(i)]]) { band(PANEL, () => [far - 0.25, z0], () => [far - 0.25, z1], { toward: true, only }); band(PANEL, () => [far + 0.05, z1], () => [far - 0.25, z1], { only }); }

  // ---------- The walls ----------
  /** The lower building bulges out on both long sides, where its terraces stand clear of the roof. */
  const low = (i) => 46 + (side(i) ? 13.5 * max(0, 1 - (v(i) / 56) ** 2) : 0), TOP = 28;
  const wall = (m, z0, z1, out = 0) => band(m, (i) => [low(i) + out, z0], (i) => [low(i) + out, z1]);
  wall(PANEL, ZERO - 1, 12); wall(GLASS, 12, 15); wall(PANEL, 15, 18.5); wall(GLASS, 18.5, 20.5); wall(RED, 20.5, 22.6, 0.5); wall(GLASS, 22.6, 25, 0.2); wall(RED, 25, TOP, 0.5);
  band(RED, (i) => [low(i), 20.5], (i) => [low(i) + 0.5, 20.5]);
  band(UNDER, (i) => [low(i) + 0.5, TOP], () => [37, TOP]);
  // Above it, the backs of the upper seats lean out to the roof, on white struts.
  band(CONCRETE, () => [37, TOP], () => [45, 37]);
  band(CLAD, () => [45, 37], () => [46.5, 42.2]); band(UNDER, () => [44.8, 37], () => [46.3, 43], { toward: true }); band(EDGE, () => [46.5, 42.2], () => [46.6, 43]);
  for (let i = 0; i < n; i++) { const p = at(i, 41, TOP), q = at(i, 45.4, 37.3); tube(WHITE, [p[0], -p[2], p[1]], [q[0], -q[2], q[1]], 0.38, 0.3, 5); }
  // The curved terraces have a plain lower wall with fins.
  for (let i = 0; i < n; i++) { const p = at(i, low(i) + 0.25, ZERO), q = at(i, low(i) + 0.25, 20.4); tube(UNDER, [p[0], -p[2], p[1]], [q[0], -q[2], q[1]], 0.22, 0.22, 4); }

  // ---------- The roof ----------
  const THICK = 1.3, RIDGE = 47.2;
  for (const [list, g] of [[EAST, 1], [WEST, -1]]) {
    const inner = ([, y]) => [g * 43.5, y];
    for (let i = 0; i + 1 < list.length; i++) {
      const [a, b] = [list[i], list[i + 1]], [p, q] = [inner(a), inner(b)], z = (w) => 43 + (1 - (abs(w[0]) - 43.5) / 48) * 0.4;
      d.roof(ROOF, [...a, z(a)], [...b, z(b)], [...q, RIDGE], [...p, RIDGE]);
      d.face(UNDER, [0, -1, 0], up(a, z(a) - THICK), up(b, z(b) - THICK), up(q, RIDGE - THICK), up(p, RIDGE - THICK));
      const o = [b[1] - a[1], 0, b[0] - a[0]].map((w) => w * g);
      for (const [m, e] of [[EDGE, 1], [UNDER, -1]]) d.face(m, o.map((w) => w * e), up(a, z(a) - THICK), up(b, z(b) - THICK), up(b, z(b)), up(a, z(a)));
    }
    // Seams of the metal sheets, seen as lines that run down to the edge.
    for (let y = -96; y <= 98; y += 12) { const edge = list.reduce((best, p, i) => { const q = list[i + 1]; return q && min(p[1], q[1]) <= y && max(p[1], q[1]) >= y ? mix(p[0], q[0], (y - p[1]) / (q[1] - p[1])) : best; }, 0); d.bar(UNDER, [g * 45, y, RIDGE + 0.05], [edge, y, 43.4], 0.25, 0.25); }
  }
  // The two halves of the sliding roof, open: each lies over the seats at one end, slightly arched.
  const arch = (u) => 47.6 + 3 * (1 - (u / 40) ** 2);
  for (const [a, b, rows] of [[57, 112, [60, 71, 81, 92, 101.5]], [-110, -56.5, [-61, -72, -82, -93, -102]]]) {
    for (let i = 0; i < 12; i++) {
      const [p, q] = [mix(-40, 40, i / 12), mix(-40, 40, (i + 1) / 12)];
      d.roof(ROOF, [p, a, arch(p)], [q, a, arch(q)], [q, b, arch(q)], [p, b, arch(p)]);
      d.face(UNDER, [0, -1, 0], up([p, a], arch(p) - 1.6), up([q, a], arch(q) - 1.6), up([q, b], arch(q) - 1.6), up([p, b], arch(p) - 1.6));
      for (const [y, o] of [[a, 1], [b, -1]]) d.face(WHITE, [0, 0, o], up([p, y], arch(p) - 1.6), up([q, y], arch(q) - 1.6), up([q, y], arch(q)), up([p, y], arch(p)));
    }
    for (const y of rows) {
      const top = (u) => arch(u) + 2.1 - 0.9 * (u / 38) ** 2;
      for (let i = 0; i < 12; i++) { const [p, q] = [mix(-38, 38, i / 12), mix(-38, 38, (i + 1) / 12)]; tube(WHITE, [p, y, top(p)], [q, y, top(q)], 0.24, 0.24, 5); for (const g of [-1, 1]) { tube(WHITE, [p, y + g * 1.5, arch(p)], [(p + q) / 2, y, top((p + q) / 2)], 0.13, 0.13, 4); tube(WHITE, [q, y + g * 1.5, arch(q)], [(p + q) / 2, y, top((p + q) / 2)], 0.13, 0.13, 4); } }
    }
  }
  // The two long trusses beside the opening carry the sliding roof. They are deepest over the halfway line.
  for (const g of [-1, 1]) {
    const crown = (y) => 49.3 + 5 * (1 - min(1, abs(y) / 78) ** 2), step = 7.5;
    for (const u of [39.2, 43.4]) { d.bar(WHITE, [g * u, -112, RIDGE], [g * u, 111, RIDGE], 0.8, 0.8); for (const e of [-1, 1]) d.face(UNDER, [e, 0, 0], ...[[-110, RIDGE - 3], [111, RIDGE - 3], [111, RIDGE], [-110, RIDGE]].map(([y, z]) => up([g * u + e * 0.1, y], z))); }
    for (let y = -112.5; y < 110; y += step) {
      const a = [g * 41.3, y, crown(y)], b = [g * 41.3, y + step, crown(y + step)];
      tube(WHITE, a, b, 0.42, 0.42, 6);
      for (const u of [39.2, 43.4]) { tube(WHITE, [g * u, y, RIDGE], a, 0.2, 0.2, 4); tube(WHITE, [g * u, y, RIDGE], b, 0.16, 0.16, 4); }
      if (abs(y) < 60) tube(WHITE, a, [g * 52, y, 46.6], 0.17, 0.17, 4);
    }
  }

  // ---------- The masts ----------
  for (const [foot, tip, hold, top] of MASTS) {
    const l = hypot(tip[0] - foot[0], tip[1] - foot[1]), o = [(tip[0] - foot[0]) / l, (tip[1] - foot[1]) / l], p = [-o[1], o[0]], spot = (a, b, z) => [foot[0] + o[0] * a + p[0] * b, foot[1] + o[1] * a + p[1] * b, z], legs = [[-2.6, -3.6], [-2.6, 3.6], [3.4, 3.6], [3.4, -3.6]], KNEE = 45, head = spot(0, 0, top - 1.2);
    // Four legs up to the roof, laced together, then four that lean in to the top.
    legs.forEach(([a, b], i) => {
      const [e, f] = legs[(i + 1) % 4], far = (t, x) => mix(x, 0, t);
      tube(WHITE, spot(a, b, ZERO - 1), spot(a, b, KNEE), 0.62, 0.62, 8); tube(WHITE, spot(a, b, KNEE), head, 0.6, 0.42, 8);
      for (let k = 0; k < 5; k++) { const [z0, z1] = [ZERO + k * 7.3, ZERO + (k + 1) * 7.3], [w, x] = k % 2 ? [[a, b], [e, f]] : [[e, f], [a, b]]; tube(WHITE, spot(...w, z0), spot(...x, z1), 0.2, 0.2, 4); tube(WHITE, spot(a, b, z1), spot(e, f, z1), 0.24, 0.24, 4); }
      for (const t of [0.3, 0.6]) tube(WHITE, spot(far(t, a), far(t, b), mix(KNEE, top, t)), spot(far(t, e), far(t, f), mix(KNEE, top, t)), 0.2, 0.2, 4);
    });
    d.limb(WHITE, [...head.slice(0, 2), top - 2.4], [...head.slice(0, 2), top], 1, 0.7, 8);
    // The arm that reaches outward, tied to the top and down to the foot.
    const end = [...tip, 41.5];
    for (const [b, z] of [[-3.6, KNEE], [3.6, KNEE], [-2.2, 38.5], [2.2, 38.5]]) tube(WHITE, spot(3.4, b, z), end, 0.42, 0.3, 6);
    for (let k = 1; k < 5; k++) { const t = k / 5, q = (b, z) => { const a = spot(3.4, b, z); return a.map((x, j) => mix(x, end[j], t)); }; tube(WHITE, q(-3.6, KNEE), q(3.6, KNEE), 0.16, 0.16, 4); tube(WHITE, q(-3.6, KNEE), q(-2.2, 38.5), 0.14, 0.14, 4); tube(WHITE, q(3.6, KNEE), q(2.2, 38.5), 0.14, 0.14, 4); }
    d.limb(WHITE, [...tip, 40.6], [...tip, 42.4], 0.7, 0.7, 8);
    for (const g of [-1, 1]) { tube(WHITE, spot(0, g * 0.5, top - 1), end, 0.24, 0.24, 5); tube(WHITE, end, spot(3.4, g * 3.6, ZERO + 2), 0.18, 0.18, 4); }
    // The cables that hold the long truss.
    for (const k of [-9, 0, 9]) tube(WHITE, spot(0, 0, top - 1), [sign(hold[0]) * 41.3, hold[1] + k, 50], 0.22, 0.22, 5);
  }
}

await landmark(stadium, {
  id: "principality-stadium", name: "Principality Stadium", building: "w1287329038", at: [51.478241, -3.18261], zero: ZERO, turn: 25, source: WALES.url, license: "ODbL-1.0", credit: "Welsh Government, LiDAR 1 m (2020 to 2023), Open Government Licence v3.0",
  replaces: ["w1287333672", "w1287333673", "w1287333674", "w1287333675", "r17649157", "r17653144", "r17653145", "r17653146", "w1287523679", "w1287540806"],
  notes: "Drawn in code by site/scripts/art/cardiff-stadium.mjs. The roof, trusses, masts and terraces are measured from the laser scan of November 2020. The seats, the pitch and small parts are estimated, and the pitch is drawn at street level.",
});
