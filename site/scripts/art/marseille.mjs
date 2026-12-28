// Draws Marseille's landmarks: Notre-Dame de la Garde with the fort it stands on.
//   node site/scripts/art/marseille.mjs FOLDER [name]
// Saves a .glb file for each in FOLDER and puts it on the map. Run it again after "npm run new", which takes the models off the map.
// The plan, the terraces, the roofs and the tops of the tower, the dome and the statue are measured from IGN's LiDAR HD surface model (Licence Ouverte 2.0). Storeys, windows, stripes, ornaments and colors are estimated by eye from openly licensed photos, listed in places/fr/marseille/SOURCES.md.
import { mkdirSync, writeFileSync } from "node:fs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { box, grow, lift, masonry as plainMasonry, sides } from "./masonry.mjs";

const folder = process.argv[2], only = process.argv[3]; if (!folder) { console.error("Name a folder for the models"); process.exit(1); }
mkdirSync(folder, { recursive: true });
const PLACE = new URL("../../../places/fr/marseille", import.meta.url).pathname, { PI, cos, sin, hypot, abs, min } = Math;

/** The shared tools, with bars whose faces point outward. */
function masonry() {
  const k = plainMasonry(), { s } = k, unit = (v) => { const l = hypot(...v); return v.map((q) => q / l); }, cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
  s.bar = (m, a, b, w, h = w) => {
    const d = unit(b.map((v, i) => v - a[i])), side = unit(cross(d, abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), up = cross(side, d), at = (p, i, j) => p.map((v, n) => v + (side[n] * i * w) / 2 + (up[n] * j * h) / 2), c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    c.forEach(([i, j], n) => { const [x, y] = c[(n + 1) % 4]; s.quad(m, at(a, x, y), at(a, i, j), at(b, i, j), at(b, x, y)); });
    s.quad(m, ...[...c].reverse().map(([i, j]) => at(b, i, j))); s.quad(m, ...c.map(([i, j]) => at(a, i, j)));
  };
  return k;
}

const WHITE = "stone #e0d6c3", TRIM = "stone #d5c9b3", GREEN = "stone #5d6a66", RED = "stone #b27a63", ROOF = "stone #c6bca9", DOME = "stone #a89d8b", RIB = "stone #cabfab", GLASS = "glass #26343f", GOLD = "gold #dba83a", FORT = "ashlar #bba98a", PAVING = "stone #cfc5b4", DARK = "paint #3a3733";

/** Notre-Dame de la Garde. East is along the nave, away from the tower, and zero is the tower's middle on the map's ground, 141.8 m above the sea. */
function garde() {
  const k = masonry(), { s } = k, SEA = 141.8, z = (sea) => sea - SEA, FLOOR = z(155);
  const hole = (u, w, y0, y1, o) => ({ u0: u - w / 2, u1: u + w / 2, y0, y1, deep: 0.35, ...o });
  /** Green and white courses on a flat strip that stands out from a side. */
  const courses = (f, u0, u1, y0, y1, d0, d1, step = 0.62) => { const n = Math.max(1, Math.round((y1 - y0) / step)), h = (y1 - y0) / n; for (let i = 0; i < n; i++) k.block(i % 2 ? GREEN : WHITE, f, u0, u1, y0 + i * h, y0 + (i + 1) * h, d0, d1); };
  /** The stones of a round arch, green and white in turn, or all in one color. */
  const arch = (f, u, y, r0, r1, d, n = 15, back = 0.25, only) => {
    const at = (r, i, e) => { const a = PI - (i / n) * PI; return f.at(u + r * cos(a), y + r * sin(a), e); };
    for (let i = 0; i < n; i++) { const m = only ?? (i % 2 ? GREEN : WHITE); s.quad(m, at(r0, i, d), at(r0, i + 1, d), at(r1, i + 1, d), at(r1, i, d)); s.quad(m, at(r1, i, d), at(r1, i + 1, d), at(r1, i + 1, d - back), at(r1, i, d - back)); s.quad(m, at(r0, i + 1, d), at(r0, i, d), at(r0, i, d - back), at(r0, i + 1, d - back)); }
  };
  const glass = (f, bars = 1) => (h, d) => { k.pane(GLASS, f, h.u0, h.u1, h.y0, h.y1, d); for (let i = 1; i <= bars; i++) { const u = h.u0 + ((h.u1 - h.u0) * i) / (bars + 1); k.pane(DARK, f, u - 0.04, u + 0.04, h.y0, h.y1 - 0.15, d + 0.03); } for (let y = h.y0 + 1; y < h.y1 - 0.5; y += 1) k.pane(DARK, f, h.u0, h.u1, y - 0.03, y + 0.03, d + 0.03); };
  const column = (x, n, y0, y1, r, m = RED, sides = 8) => { k.turned(m, x, n, [[r, y0 + 0.3], [r * 0.9, y1 - 0.45]], sides); k.turned(TRIM, x, n, [[r * 1.5, y0], [r * 1.5, y0 + 0.18], [r, y0 + 0.3]], sides); k.turned(TRIM, x, n, [[r, y1 - 0.45], [r * 1.6, y1 - 0.12], [r * 1.6, y1]], sides); };
  const cornice = (plan, y, out = 0.45, m = TRIM) => { k.ledge(m, plan, [[0, y - 0.55], [out * 0.5, y - 0.35], [out, y - 0.2], [out, y], [-0.2, y]]); };
  /** A pierced stone rail: thin posts with a row of small arches, drawn as gaps. */
  const rail = (f, u0, u1, y, tall, d) => { k.block(TRIM, f, u0, u1, y, y + 0.16, d - 0.25, d); k.block(TRIM, f, u0, u1, y + tall - 0.2, y + tall, d - 0.28, d + 0.03); const n = Math.max(1, Math.round((u1 - u0) / 0.75)), w = (u1 - u0) / n; for (let i = 0; i <= n; i++) { const wide = i % 4 ? 0.13 : 0.3; k.block(TRIM, f, Math.max(u0, u0 + i * w - wide / 2), min(u1, u0 + i * w + wide / 2), y + 0.16, y + tall - 0.2, d - 0.22, d - 0.02); } };

  // The church.
  const mid = 0, NAVE = [4, 26.6], AISLE = 8.3;
  {
    // The aisles, with three great arches on each side.
    const top = z(168.2), plan = box(NAVE[0], NAVE[1], mid - AISLE, mid + AISLE), all = sides(plan);
    for (const f of [all[0], all[2]]) {
      const w = f.long / 2, bay = (f.long - 2.2) / 3, mids = [-1, 0, 1].map((i) => i * bay + (f === all[0] ? 0.6 : -0.6));
      k.wall(WHITE, f, -w, w, FLOOR - 0.5, top, 0, mids.map((u) => hole(u, 5.4, FLOOR + 1, FLOOR + 10.6, { arch: true, deep: 0.55, fill: (h, d) => { const c = (h.u0 + h.u1) / 2; k.wall(WHITE, f, h.u0, h.u1, h.y0, h.y1, d, [hole(c, 1.7, FLOOR + 3.4, FLOOR + 7.6, { arch: true, fill: glass(f, 2) })]); arch(f, c, FLOOR + 6.75, 0.95, 1.4, d + 0.12, 9, 0.12); } })));
      for (const u of mids) arch(f, u, FLOOR + 7.9, 2.7, 3.45, 0.14, 21);
      for (const u of [mids[0] - bay / 2, mids[0] + bay / 2, mids[1] + bay / 2, mids[2] + bay / 2]) courses(f, Math.max(-w, u - 0.62), min(w, u + 0.62), FLOOR, FLOOR + 8, 0, 0.3);
      k.block(TRIM, f, -w, w, FLOOR, FLOOR + 1, 0, 0.42);
      k.block(GREEN, f, -w, w, top - 1.5, top - 1.05, 0, 0.06);
      k.mould(TRIM, f, -w, w, [[0, top - 0.6], [0.25, top - 0.4], [0.5, top - 0.2], [0.5, top], [-0.2, top]]);
      rail(f, -w + 0.2, w, top, 1.15, 0.35);
    }
    k.wall(WHITE, all[3], -AISLE, AISLE, FLOOR - 0.5, top, 0);
    k.lid(ROOF, plan, top - 0.02);
    // The square ends beside the tower, a little higher than the aisles.
    for (const side of [-1, 1]) {
      const y0 = side < 0 ? mid - AISLE - 0.35 : mid + 4.3, p = box(3.4, 6.3, y0, y0 + 4.35);
      for (const f of sides(p)) { const w = f.long / 2; k.pane(WHITE, f, -w, w, FLOOR - 0.5, z(170.6), 0); courses(f, -w, -w + 0.8, FLOOR, z(169.6), 0, 0.12); courses(f, w - 0.8, w, FLOOR, z(169.6), 0, 0.12); }
      cornice(p, z(170.9)); k.lid(ROOF, p, z(170.9));
    }
    // The nave over the aisles, with its low stone roof.
    const high = box(NAVE[0] - 0.5, NAVE[1] + 1, mid - 4.7, mid + 4.7), eave = z(172.1), ridge = z(174.5);
    for (const f of sides(high)) k.pane(WHITE, f, -f.long / 2, f.long / 2, top - 0.1, eave, 0);
    for (const f of [sides(high)[0], sides(high)[2]]) { k.block(GREEN, f, -f.long / 2, f.long / 2, eave - 1.35, eave - 0.95, 0, 0.05); k.row(TRIM, f, -f.long / 2, f.long / 2, 0.8, 0.35, eave - 0.6, eave - 0.2, 0, 0.35); k.block(TRIM, f, -f.long / 2, f.long / 2, eave - 0.2, eave + 0.05, 0, 0.5); }
    const [x0, x1] = [NAVE[0] - 0.5, 31], gable = (x) => [[x, eave, -(mid - 5.1)], [x, eave, -(mid + 5.1)], [x, ridge, -mid]];
    const [a, b, c] = gable(x0), [d, e, g] = gable(x1);
    s.quad(ROOF, a, d, g, c); s.quad(ROOF, e, b, c, g); s.tri(WHITE, a, c, b);
  }
  // The transept, with a gable, a round window and a pair of windows on each side.
  const CROSS = 31.9, WIDE = 5.6, tm = 0, LONG = 9.1, eave = z(171.4), ridge = z(174.7);
  {
    const plan = box(CROSS - WIDE, CROSS + WIDE, tm - LONG, tm + LONG), all = sides(plan);
    for (const f of [all[0], all[2]]) {
      k.wall(WHITE, f, -WIDE, WIDE, FLOOR - 0.5, eave, 0, [hole(0, 6.6, FLOOR + 1, FLOOR + 14.2, { arch: true, deep: 0.55, fill: (h, d) => {
        k.wall(WHITE, f, h.u0, h.u1, h.y0, h.y1, d, [-1.05, 1.05].map((u) => hole(u, 1.5, FLOOR + 3.6, FLOOR + 8.4, { arch: true, fill: glass(f) })));
        for (const u of [-1.05, 1.05]) arch(f, u, FLOOR + 7.65, 0.8, 1.05, d + 0.1, 7, 0.1);
        const r = Array.from({ length: 20 }, (_, i) => [1.05 * cos((i / 20) * 2 * PI), FLOOR + 11.1 + 1.05 * sin((i / 20) * 2 * PI)]); k.slab(GLASS, f, r, d, d + 0.05);
        k.hoop(TRIM, f, [0, FLOOR + 11.1], [[1.4, d + 0.02], [1.4, d + 0.16], [1.0, d + 0.16], [1.0, d + 0.05]], 24);
        for (let i = 0; i < 4; i++) { const g = (i / 4) * PI; s.bar(TRIM, f.at(-cos(g), FLOOR + 11.1 - sin(g), d + 0.1), f.at(cos(g), FLOOR + 11.1 + sin(g), d + 0.1), 0.12); }
      } })]);
      arch(f, 0, FLOOR + 10.9, 3.3, 4.1, 0.14, 23);
      for (const q of [-1, 1]) courses(f, q < 0 ? -WIDE : WIDE - 1.25, q < 0 ? -WIDE + 1.25 : WIDE, FLOOR, FLOOR + 11, 0, 0.32);
      k.block(TRIM, f, -WIDE, WIDE, FLOOR, FLOOR + 1, 0, 0.45);
      k.slab(WHITE, f, [[-WIDE, eave], [WIDE, eave], [0, ridge]], -0.4, 0);
      for (const q of [-1, 1]) s.bar(TRIM, f.at(q * (WIDE + 0.5), eave - 0.1, 0.1), f.at(0, ridge + 0.18, 0.1), 0.8, 0.45);
      k.row(TRIM, f, -WIDE, WIDE, 0.7, 0.3, eave - 0.45, eave - 0.1, 0, 0.3);
    }
    for (const f of [all[1], all[3]]) { k.pane(WHITE, f, -LONG, LONG, FLOOR - 0.5, eave, 0); for (const q of [-1, 1]) courses(f, q < 0 ? -LONG : LONG - 1, q < 0 ? -LONG + 1 : LONG, FLOOR, FLOOR + 11, 0, 0.2); k.block(TRIM, f, -LONG, LONG, eave - 0.2, eave + 0.05, 0, 0.45); }
    const A = (x, y, n) => [x, y, -n];
    s.quad(ROOF, A(CROSS - WIDE - 0.4, eave, tm + LONG), A(CROSS - WIDE - 0.4, eave, tm - LONG), A(CROSS, ridge, tm - LONG), A(CROSS, ridge, tm + LONG));
    s.quad(ROOF, A(CROSS + WIDE + 0.4, eave, tm - LONG), A(CROSS + WIDE + 0.4, eave, tm + LONG), A(CROSS, ridge, tm + LONG), A(CROSS, ridge, tm - LONG));
  }
  // The dome: eight sides with a window and two red columns each, under 32 ribs.
  {
    const cx = CROSS + 0.1, cn = 0, R = 5.35, eight = (r) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * 2 * PI; return [cx + r * cos(a), cn + r * sin(a)]; });
    const y0 = z(172), y1 = z(175.3), y2 = z(181.2), spring = z(181);
    s.skin(WHITE, [lift(eight(R + 0.35), y0), lift(eight(R + 0.35), y1)]); cornice(eight(R + 0.35), y1 + 0.1, 0.3);
    for (const f of sides(eight(R))) {
      const w = f.long / 2;
      k.wall(WHITE, f, -w, w, y1, y2, 0, [hole(0, 1.25, y1 + 0.9, y1 + 4.7, { arch: true, deep: 0.3, fill: glass(f) })]);
      k.block(GREEN, f, -w, w, y1 + 0.1, y1 + 0.5, 0, 0.08);
      arch(f, 0, y1 + 4.05, 1.2, 1.65, 0.3, 11, 0.3);
      for (const q of [-1, 1]) { courses(f, q < 0 ? -w : w - 0.4, q < 0 ? -w + 0.4 : w, y1 + 0.5, y1 + 4.1, 0, 0.28, 0.5); const [x, , n] = f.at(q * (w - 0.72), 0, 0.12); column(x, -n, y1 + 0.5, y1 + 4.1, 0.17, RED, 6); }
      k.slab(WHITE, f, [[-w, y2 - 0.4], [w, y2 - 0.4], [0, y2 + 1.7]], -0.5, 0.22);
      for (const q of [-1, 1]) s.bar(TRIM, f.at(q * w, y2 - 0.3, 0.1), f.at(0, y2 + 1.85, 0.1), 0.55, 0.28);
    }
    const r0 = 4.85, tall = z(187.5) - spring, curve = (t) => [r0 * cos((t * PI) / 2) ** 0.92, spring + tall * sin((t * PI) / 2)], steps = Array.from({ length: 11 }, (_, i) => curve((i / 10) * 0.93));
    k.turned(DOME, cx, cn, steps, 32);
    for (let i = 0; i < 32; i++) { const a = ((i + 0.5) / 32) * 2 * PI; for (let j = 0; j + 1 < steps.length; j++) { const at = ([r, y]) => [cx + (r + 0.03) * cos(a), y, -(cn + (r + 0.03) * sin(a))]; s.bar(RIB, at(steps[j]), at(steps[j + 1]), 0.32 * (1 - j * 0.055), 0.3); } }
    const top = steps.at(-1)[1];
    k.turned(TRIM, cx, cn, [[0.75, top - 0.1], [0.8, top + 0.2], [0.4, top + 0.45], [0.32, top + 0.9], [0.55, top + 1.1], [0.6, top + 1.4], [0.45, top + 1.7], [0.1, top + 1.9]], 12);
    const c0 = top + 1.8; s.bar(GOLD, [cx, c0, -cn], [cx, c0 + 2.5, -cn], 0.12); s.bar(GOLD, [cx, c0 + 1.75, -cn - 0.75], [cx, c0 + 1.75, -cn + 0.75], 0.12);
  }
  // The choir: a low, plain block. Its south side has the door of the office and a barred window, each under a small arch and a stone grille. No photo shows the other two sides, so they stay plain.
  {
    const p = box(CROSS + WIDE, 46.2, -8.2, 8.2), top = z(161.3), all = sides(p), WOOD = "paint #4b3527";
    const low = [hole(-2.6, 0.95, FLOOR, FLOOR + 2.15, { fill: (h, d) => k.pane(WOOD, all[0], h.u0, h.u1, h.y0, h.y1, d) }), hole(0.3, 1.25, FLOOR + 0.7, FLOOR + 2.3, { fill: glass(all[0], 4) }), hole(-2.6, 0.75, FLOOR + 4.2, FLOOR + 4.75, { fill: (h, d) => k.pane(DARK, all[0], h.u0, h.u1, h.y0, h.y1, d) }), hole(0.3, 1.3, FLOOR + 4.2, FLOOR + 4.85, { fill: (h, d) => k.pane(DARK, all[0], h.u0, h.u1, h.y0, h.y1, d) })];
    all.forEach((f, i) => { const w = f.long / 2; k.wall(WHITE, f, -w, w, FLOOR - 0.5, top, 0, i ? [] : low); });
    for (const [u, r] of [[-2.6, 0.6], [0.3, 0.8]]) arch(all[0], u, FLOOR + 2.4, r, r + 0.26, 0.14, 11, 0.14, TRIM);
    cornice(p, top + 0.1, 0.3); k.lid(ROOF, p, top + 0.1);
    // The apse: a round wall with five blind arches on red columns, two green belts, a row of blocks and a crest of small points.
    const cx = CROSS + WIDE - 0.2, R = 4.35, yt = z(167.3), N = 15, ring = (n) => Array.from({ length: n + 1 }, (_, i) => { const a = -PI / 2 + (i / n) * PI; return [cx + R * cos(a), R * sin(a)]; }), half = ring(N), a0 = top + 1.75, spring = top + 3.7;
    for (const f of sides(half).slice(0, N)) {
      const w = f.long / 2;
      k.pane(WHITE, f, -w, w, top, yt, 0);
      for (const [y, tall] of [[top + 1.1, 0.4], [yt - 0.42, 0.32]]) k.block(GREEN, f, -w, w, y, y + tall, 0, 0.05);
      k.block(TRIM, f, -0.15, 0.15, yt - 0.85, yt - 0.48, 0, 0.26);
      k.slab(TRIM, f, [[-0.4, yt + 0.12], [0.4, yt + 0.12], [0.28, yt + 0.42], [0, yt + 0.72], [-0.28, yt + 0.42]], 0.12, 0.3);
    }
    for (const f of sides(ring(5)).slice(0, 5)) {
      arch(f, 0, spring, 0.72, 1.04, 0.36, 11, 0.4);
      for (const q of [-1, 1]) { const [x, , n] = f.at(q * 0.88, 0, 0.24); column(x, -n, a0, spring, 0.12, RED, 6); }
    }
    k.ledge(TRIM, half, [[0, yt - 0.12], [0.4, yt], [0.4, yt + 0.14], [-0.2, yt + 0.14]]);
    const edge = half.map(([x, n]) => [x, yt + 0.1, -n]); for (let i = 0; i < N; i++) s.tri(ROOF, edge[i], edge[i + 1], [cx, z(169.2), 0]);
  }
  // The bell tower. The scan gives its width and its terrace. The storeys are placed by eye, from a level photo.
  {
    const H = 4.35, plan = box(-H, H, -H, H), S1 = z(161), SM = z(169.2), S2 = z(177.4), S3 = z(185.4), TOP = z(187);
    for (const f of sides(plan)) {
      const inner = H - 1.45, porch = f.out[0] < 0.9, spring = FLOOR + 3.2;
      // The porch is open to the front and to both sides, under a wide arch in two rings of green and white. The fourth side stands against the church.
      k.wall(WHITE, f, -H, H, FLOOR - 0.5, S1, 0, porch ? [hole(0, 3.4, FLOOR, spring + 1.7, { arch: true, deep: 1.3, fill: (h, d) => { k.pane(DARK, f, h.u0, h.u1, h.y0, h.y1, d); arch(f, 0, spring, 1.25, 1.7, d + 0.5, 13, 0.5); } })] : []);
      if (porch) { arch(f, 0, spring, 1.75, 2.45, 0.16, 19); for (const q of [-1, 1]) k.block(TRIM, f, q < 0 ? -2.75 : 1.7, q < 0 ? -1.7 : 2.75, spring - 0.35, spring, 0, 0.24); }
      // Two storeys of five narrow arches. The middle one is a window with a balcony.
      for (const [a, b] of [[S1, SM], [SM, S2]]) {
        const w = (inner * 2) / 5, hs = [-2, -1, 0, 1, 2].map((i) => hole(i * w, w * 0.68, a + 1.5, a + 5.5, { arch: true, deep: i ? 0.22 : 0.4, fill: i ? (h, d) => k.pane(TRIM, f, h.u0, h.u1, h.y0, h.y1, d) : glass(f, 0) }));
        k.wall(WHITE, f, -H, H, a, b, 0, hs);
        k.block(TRIM, f, -0.75, 0.75, a + 1.2, a + 1.5, 0, 0.8); rail(f, -0.75, 0.75, a + 1.5, 0.9, 0.8);
        for (const u of [-1.6, 0, 1.6]) for (const [m, q, d] of [[TRIM, 0.48, 0.08], [DARK, 0.22, 0.1]]) k.slab(m, f, [[u - q, a + 7.05], [u, a + 7.05 - q], [u + q, a + 7.05], [u, a + 7.05 + q]], 0, d);
        k.block(GREEN, f, -inner, inner, a + 5.95, a + 6.3, 0, 0.05);
      }
      // The belfry: three tall arches with red columns and dark louvers.
      const w = (inner * 2) / 3;
      k.wall(WHITE, f, -H, H, S2, S3, 0, [-1, 0, 1].map((i) => hole(i * w, w * 0.8, S2 + 0.6, S2 + 6.6, { arch: true, deep: 0.8, fill: (h, d) => { k.pane(DARK, f, h.u0, h.u1, h.y0, h.y1, d); for (let y = h.y0 + 0.5; y < h.y1 - 0.9; y += 0.95) k.block("slate #5b5a57", f, h.u0, h.u1, y, y + 0.14, d, d + 0.45); } })));
      for (const i of [-1, 0, 1]) arch(f, i * w, S2 + 6.6 - w * 0.4, w * 0.4, w * 0.5, 0.12, 9, 0.12);
      for (const i of [-0.5, 0.5]) { const [x, , n] = f.at(i * w, 0, 0.1); column(x, -n, S2 + 0.6, S2 + 6.6 - w * 0.4, 0.2, RED, 7); }
      k.block(GREEN, f, -H, H, S3 - 0.95, S3 - 0.55, 0, 0.08);
      // Striped piers at the corners, and a ledge between the storeys.
      for (const q of [-1, 1]) courses(f, q < 0 ? -H - 0.3 : H - 1.3, q < 0 ? -H + 1.3 : H + 0.3, FLOOR, S3 - 0.4, 0, 0.3);
      k.row(TRIM, f, -H, H, 0.62, 0.3, S3 - 0.5, S3 + 0.2, 0, 0.5);
    }
    for (const y of [S1, SM, S2]) k.ledge(TRIM, plan, [[0.3, y - 0.3], [0.5, y - 0.12], [0.5, y + 0.12], [0.3, y + 0.25]]);
    k.block(TRIM, sides(plan)[3], -H - 0.4, H + 0.4, FLOOR, FLOOR + 0.6, 0, 0.45);
    k.ledge(TRIM, plan, [[0.3, S3], [0.6, S3 + 0.3], [1, S3 + 0.8], [1, TOP], [-0.2, TOP]]); k.lid(PAVING, grow(plan, 0.2), TOP);
    for (const f of sides(grow(plan, 0.8))) { rail(f, -f.long / 2 + 1.1, f.long / 2 - 1.1, TOP, 1.3, 0); k.slab(TRIM, f, [[-0.5, TOP + 0.6], [0, TOP], [0.5, TOP + 0.6], [0.5, TOP + 1.8], [-0.5, TOP + 1.8]], -0.3, 0.15); }
    // An angel on each corner, with a trumpet raised outward, and the shield of the city in the middle of each rail.
    for (const a of [1, 3, 5, 7]) {
      const g = (a * PI) / 4, x = (H + 0.25) * Math.SQRT2 * cos(g), n = (H + 0.25) * Math.SQRT2 * sin(g), o = [cos(g), sin(g)], P = (out, side, y) => [x + o[0] * out - o[1] * side, y, -(n + o[1] * out + o[0] * side)];
      k.square(TRIM, x, n, [[0.85, TOP], [0.85, TOP + 1.7], [0.95, TOP + 1.8], [0.95, TOP + 2]]);
      k.turned(TRIM, x, n, [[0.62, TOP + 2], [0.5, TOP + 2.8], [0.36, TOP + 3.6], [0.46, TOP + 4.1], [0.4, TOP + 4.5], [0.14, TOP + 4.7]], 9);
      k.turned(TRIM, x, n, [[0.05, TOP + 4.65], [0.23, TOP + 4.8], [0.25, TOP + 5], [0.05, TOP + 5.25]], 8);
      for (const q of [-1, 1]) { s.bar(TRIM, P(-0.35, q * 0.2, TOP + 4.2), P(-0.75, q * 1.0, TOP + 4.75), 0.16, 0.65); s.bar(TRIM, P(-0.5, q * 0.45, TOP + 4.1), P(-0.7, q * 0.95, TOP + 2.9), 0.14, 0.6); }
      s.bar(TRIM, P(0.2, 0.1, TOP + 4.85), P(1.2, 0.1, TOP + 5.5), 0.15); s.bar(TRIM, P(0.1, 0.35, TOP + 4.2), P(0.75, 0.15, TOP + 5.1), 0.18);
    }
    // The round pedestal with its sixteen red columns.
    const y = TOP, c0 = y + 3.3, c1 = y + 8.2;
    k.turned(TRIM, 0, 0, [[3.5, y], [3.3, y + 1.2], [2.9, y + 1.4], [2.65, y + 2.5], [2.8, y + 2.8], [2.8, c0]], 24);
    k.turned(WHITE, 0, 0, [[1.55, c0], [1.55, c1]], 16);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * PI; column(2.3 * cos(a), 2.3 * sin(a), c0, c1 - 0.5, 0.19, RED, 6); }
    k.turned(TRIM, 0, 0, [[2.25, c1 - 0.5], [2.6, c1 - 0.4], [2.6, c1], [2.95, c1 + 0.3], [2.95, c1 + 0.6], [2.2, c1 + 0.7], [1.95, c1 + 1.8], [1.7, c1 + 2], [1.6, c1 + 3.2], [1.85, c1 + 3.4], [1.85, y + 12]], 24);
    virgin(k, y + 12, z(210.2));
  }
  // The fort. Each terrace has the height the laser scan gives it, and a low wall around it.
  k.turn(-41.5);
  // Its walls lean in a little, with a ledge under the low wall. `openings` draws the windows that photos show on a side.
  const terrace = (m, plan, y0, y1, openings, wall = 0.9) => {
    const foot = grow(plan, 0.7), a = lift(foot, y0), b = lift(plan, y1);
    a.forEach((p, i) => { const j = (i + 1) % a.length; s.quad(m, p, a[j], b[j], b[i]); });
    if (y1 - y0 > 6) sides(plan).forEach((f, i) => { k.block(TRIM, f, -f.long / 2, f.long / 2, y1 - 0.55, y1 - 0.25, 0, 0.22); openings?.(f, i, y1); }); k.lid(PAVING, plan, y1); if (wall) k.ledge(m, plan, [[0, y1 - 0.2], [0, y1 + wall], [-0.45, y1 + wall], [-0.45, y1 - 0.02]]);
  };
  terrace(FORT, [[13.8, 29.9], [3.5, 17.7], [-1.0, 17.8], [-1.7, 11.3], [-12.1, 0.1], [-21.1, -1.5], [-30.9, -8.8], [-31.0, -11.8], [-10.1, -17.9], [-7.7, -20.0], [-7.8, -25.0], [-0.1, -32.8], [25.7, -55.4], [29.2, -55.5], [35.9, -47.8], [42.0, -47.4], [41.6, -27.9], [45.8, -20.1], [49.9, -18.2], [53.5, -13.8], [53.6, -10.8], [26.3, 13.5], [27.0, 17.6], [16.8, 29.7]], -6, z(152.3), (f, i, y) => {
    const opening = (u, w, from, to) => k.block(GLASS, f, u - w / 2, u + w / 2, y - from, y - to, 0, 0.24);
    if (i === 20) for (let j = 0; j < 6; j++) for (const q of [-0.55, 0.55]) opening((j - 2.5) * 5.6 + q, 0.85, 3, 1.7); // Six pairs on the long north-east side
    if (i === 22) { for (const u of [-5, -1.6, 0, 1.6, 5]) opening(u, 0.5, 2, 1.3); opening(0, 0.4, 5.6, 3.4); } // The north corner, to the north-east
    if (i === 0) for (let j = 0; j < 7; j++) opening((j - 3) * 2, 0.35, 2.5, 1.5); // The north corner, to the north-west
  });
  terrace(FORT, [[-30.0, -9.1], [-30.0, -11.5], [-10.1, -17.3], [-7.2, -19.5], [-7.3, -24.4], [-0.3, -23.6], [24.0, -45.1], [35.0, -45.4], [41.5, -46.5], [40.5, -29.4], [44.9, -20.2], [39.9, -15.4], [38.1, -10.3], [29.8, -2.6], [21.6, 4.7], [17.6, 8.4], [8.4, 17.1], [3.9, 17.2], [3.5, 12.2], [-7.4, 5.5], [-11.8, -0.5], [-21.2, -2.1]], z(151), FLOOR);
  // The low building beside the tower. Photos show narrow windows to the north-east and north-west, a wider one at the end of that side, and a large one to the south-east.
  // No photo shows the walls of the second one behind the apse, so it stays a plain block.
  const top0 = z(159.6), PALE = "stone #cfc6b5", slits = (f, n, from, to, top) => Array.from({ length: n }, (_, i) => hole(from + ((to - from) * (i + 0.5)) / n, 0.42, top - 2.3, top - 1.3, { deep: 0.25, fill: glass(f, 0) }));
  for (const [plan, top, windows] of [
    [[[16.4, 8.4], [25.0, 18.4], [15.4, 26.6], [6.9, 16.8]], top0, (f, i, w) => [[hole(-w + 2, 2.4, top0 - 2.9, top0 - 1.3, { deep: 0.25, fill: glass(f, 2) })], slits(f, 6, -w + 0.8, w - 0.8, top0), [...slits(f, 5, -w + 0.8, w - 2.4, top0), hole(w - 1.6, 1.2, top0 - 2.4, top0 - 1.2, { deep: 0.25, fill: glass(f, 1) })], []][i]],
    [[[31.9, -35.2], [31.6, -42.6], [39.7, -45.9], [41.0, -35.4], [37.1, -32.9]], z(158), () => []],
  ]) {
    sides(plan).forEach((f, i) => { const w = f.long / 2; k.wall(PALE, f, -w, w, z(151), top, 0, windows(f, i, w)); });
    cornice(plan, top + 0.1, 0.35, PALE); k.lid(PAVING, plan, top + 0.1); k.ledge(PALE, plan, [[0.1, top], [0.1, top + 0.8], [-0.35, top + 0.8], [-0.35, top + 0.1]]);
  }
  return k;
}

/** The gilded Virgin and Child, looking west along the nave's line. Rings are ellipses, wider from side to side than from front to back. */
function virgin(k, y0, y1) {
  const { s } = k, u = (y1 - y0) / 11.2, ring = (y, front, side, x = 0, n = 0, fold = 0, N = 20) => Array.from({ length: N }, (_, i) => { const a = (i / N) * 2 * PI, r = 1 + fold * (i % 2 ? -1 : 1); return [x + front * r * cos(a) * u, y0 + y * u, -(n + side * r * sin(a) * u)]; });
  s.skin(GOLD, [ring(0, 1.35, 1.45), ring(0.35, 1.35, 1.45)]);
  s.skin(GOLD, [ring(0.3, 1.2, 1.4, 0, 0, 0.05), ring(1.6, 1.08, 1.3, 0, 0, 0.06), ring(3.4, 0.98, 1.22, 0, 0, 0.06), ring(5, 0.95, 1.25, -0.03, 0, 0.05), ring(6.3, 0.92, 1.35, -0.05, 0, 0.03), ring(7.3, 0.85, 1.38, 0, 0, 0.02), ring(8.2, 0.72, 1.18), ring(8.7, 0.45, 0.7), ring(9, 0.34, 0.42)]);
  // Her head under a veil, and the crown.
  s.skin(GOLD, [ring(8.75, 0.42, 0.52, 0.08), ring(9.3, 0.6, 0.62, 0.04), ring(9.9, 0.62, 0.6, 0), ring(10.35, 0.5, 0.48, 0), ring(10.5, 0.3, 0.3, 0)]);
  s.skin(GOLD, [ring(10.25, 0.52, 0.5), ring(10.45, 0.56, 0.54), ring(10.7, 0.6, 0.58, 0, 0, 0.12), ring(11.2, 0.62, 0.6, 0, 0, 0.3)], { cap: false });
  // The child on her left arm, with both hands raised.
  const cx = -0.62 * u, cn = -0.95 * u;
  s.skin(GOLD, [ring(6.1, 0.42, 0.42, cx, cn), ring(6.9, 0.46, 0.44, cx, cn), ring(7.7, 0.36, 0.42, cx, cn), ring(8.05, 0.18, 0.2, cx, cn)]);
  s.skin(GOLD, [ring(8, 0.16, 0.16, cx, cn, 0, 10), ring(8.25, 0.32, 0.3, cx, cn, 0, 10), ring(8.55, 0.32, 0.3, cx, cn, 0, 10), ring(8.8, 0.12, 0.12, cx, cn, 0, 10)]);
  for (const q of [-1, 1]) s.bar(GOLD, [cx, y0 + 7.6 * u, -(cn + q * 0.3 * u)], [cx - 0.45 * u, y0 + 8.6 * u, -(cn + q * 0.85 * u)], 0.24 * u);
  // Her arms: the left one under the child, the right one across.
  s.bar(GOLD, [0, y0 + 7.4 * u, 1.15 * u], [-0.95 * u, y0 + 6.1 * u, 1.05 * u], 0.5 * u);
  s.bar(GOLD, [0, y0 + 7.4 * u, -1.15 * u], [-0.95 * u, y0 + 6.3 * u, -0.45 * u], 0.48 * u);
}

const SCAN = "https://www.data.gouv.fr/datasets/mns-lidar-hd";
const ALL = {
  "notre-dame-de-la-garde": [garde, { name: "Notre-Dame de la Garde", building: "w69137913", at: [43.284082, 5.371028], replaces: ["w69140037", "w69134510", "w69126139", "w69124361", "w69139827"], notes: "Drawn in code by site/scripts/art/marseille.mjs. The plan, the terraces, the roofs and the tops of the tower, the dome and the statue are measured from the laser scan, which puts the top of the statue 210 m above the sea. The map has the dome 6 m too far east, so the scan's place is used. Everything else is estimated by eye from openly licensed photos: storeys, windows, stripes, sculptures and colors." }],
};
for (const [id, [draw, o]] of Object.entries(ALL)) {
  if (only && only !== id) continue;
  const file = `${folder}/${id}.glb`;
  writeFileSync(file, draw().save());
  if (!process.env.DRAW_ONLY) await addLandmark(PLACE, file, { id, by: "PhoceoCavallo", credit: "IGN, LiDAR HD surface model", source: SCAN, license: "ODbL-1.0", ...o }, console.log);
}
