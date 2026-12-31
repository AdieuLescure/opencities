/** Builds the inside of the sports hall from the numbers in `plan.ts`: walls, windows, trusses, lamps, the duct, doors, goals, stands and benches. */
import * as THREE from "three";
import { axis, BAY, BENCH, BENCHES, ceilingOver, CHORD, CHORD_END, COURT, DUCT, EXIT, EXITS, HALF, LAMPS, LOBBY, middleOf, RIDGE, ROW, ROWS, seats, SLOPE, STAND_FRONT, STANDS, TABLE, TRUSSES, WAYS, WINDOW } from "./plan.ts";
import { atlas, type Spot } from "./banners.ts";
import { type Kind, shapes } from "./shape.ts";
import { hallUniforms, netting, parquet, pictured, surfaces } from "./surface.ts";

const GREY = "#a3a5aa", PALE = "#e4e3df", BEIGE = "#cdaa80", BORDER = "#aaa295", STEEL = "#1f638c", WHITE = "#f1f2f0", DOOR = "#ecece6", BLUE = "#1d4a66", DARK = "#20262b", WOOD = "#b98a58", ZINC = "#b9bfc3", SEAT = "#2a6fb0", STEP = "#8c9096", RED = "#c8362c", TUBE = "#ffffff", BLACK = "#24272b";
type P = [number, number, number];

export function buildHall() {
  const s = shapes(), { x: X, z: Z } = HALF, u = hallUniforms(), scene = new THREE.Scene(), owned: { dispose(): void }[] = [];

  // ---------- Long walls ----------
  for (const e of [-1, 1]) {
    const z = e * Z, face = (k: Kind, c: string, x0: number, x1: number, y0: number, y1: number, at = z) => (e < 0 ? s.quad(k, c, [x0, y0, at], [x1, y0, at], [x1, y1, at], [x0, y1, at]) : s.quad(k, c, [x1, y0, at], [x0, y0, at], [x0, y1, at], [x1, y1, at]));
    const doors = (e < 0 ? EXITS.alley : EXITS.garden).map(middleOf), top = ceilingOver(Z), { sill, head, pier, deep } = WINDOW;
    // Grey up to the sills, around the fire exits.
    let from = -X;
    for (const d of doors) { face("wall", GREY, from, d - EXIT.half, 0, sill); face("wall", GREY, d - EXIT.half, d + EXIT.half, EXIT.high, sill); from = d + EXIT.half; }
    face("wall", GREY, from, X, 0, sill);
    face("wall", PALE, -X, X, head, top);
    face("wall", PALE, axis(0), axis(1) + pier / 2, sill, head);
    for (let j = 1; j <= 16; j++) if (j < 16) face("wall", PALE, axis(j + 1) - pier / 2, j === 15 ? X : axis(j + 1) + pier / 2, sill, head);
    for (let bay = WINDOW.first; bay <= WINDOW.last; bay++) {
      const a = axis(bay) + pier / 2, b = axis(bay + 1) - pier / 2, back = z + e * deep, mid = (sill + head) / 2, m = (a + b) / 2;
      face("window", WHITE, a, b, sill, head, back);
      const zs: [number, number] = e < 0 ? [back, z] : [z, back];
      s.quad("paint", WHITE, ...(e < 0 ? [[a, sill, z], [b, sill, z], [b, sill, back], [a, sill, back]] : [[a, sill, back], [b, sill, back], [b, sill, z], [a, sill, z]]) as [P, P, P, P]);
      s.quad("wall", PALE, [a, head, zs[1]], [a, head, zs[0]], [b, head, zs[0]], [b, head, zs[1]]);
      for (const [x, k] of [[a, 1], [b, -1]] as const) s.quad("wall", PALE, ...((k > 0 ? [[x, sill, zs[1]], [x, sill, zs[0]], [x, head, zs[0]], [x, head, zs[1]]] : [[x, sill, zs[0]], [x, sill, zs[1]], [x, head, zs[1]], [x, head, zs[0]]]) as [P, P, P, P]));
      // Two frames over each other, each with a bar across its middle.
      const f = back - e * 0.05, slab = (x0: number, x1: number, y0: number, y1: number, d = 0.05) => s.box("paint", WHITE, x0, x1, y0, y1, Math.min(back, back - e * d), Math.max(back, back - e * d), e < 0 ? "z" : "Z");
      for (const [x, w] of [[a, 0.07], [b - 0.07, 0.07]]) slab(x, x + w, sill, head, 0.07);
      for (const y of [sill, head - 0.07]) slab(a, b, y, y + 0.07, 0.07);
      slab(a, b, mid - 0.075, mid + 0.075, 0.09);
      for (const y of [(sill + mid) / 2, (mid + head) / 2]) slab(a, b, y - 0.028, y + 0.028, 0.06);
      void f; void m;
    }
    // Fire exits: white, a little into the wall, with a bar to push.
    for (const d of doors) {
      const w = EXIT.half, back = z + e * 0.1, zs = [Math.min(z, back), Math.max(z, back)] as const;
      face("paint", DOOR, d - w, d + w, 0, EXIT.high, back); s.box("concrete", STEP, d - w, d + w, -0.02, 0.012, Math.min(z - e * 0.01, back), Math.max(z - e * 0.01, back));
      const [f0, f1] = [Math.min(z - e * 0.03, back), Math.max(z - e * 0.03, back)];
      s.box("paint", WHITE, d - w - 0.06, d - w, 0, EXIT.high + 0.06, f0, f1); s.box("paint", WHITE, d + w, d + w + 0.06, 0, EXIT.high + 0.06, f0, f1); s.box("paint", WHITE, d - w, d + w, EXIT.high, EXIT.high + 0.06, f0, f1);
      const inn = back - e * 0.03; s.box("steel", RED, d - w * 0.72, d + w * 0.72, 1.0, 1.06, Math.min(inn, inn - e * 0.05), Math.max(inn, inn - e * 0.05));
      s.box("steel", ZINC, d - w * 0.72, d - w * 0.66, 0.97, 1.09, zs[0], zs[1]); s.box("steel", ZINC, d + w * 0.66, d + w * 0.72, 0.97, 1.09, zs[0], zs[1]);
      const lamp = z - e * 0.04; s.box("lamp", "#ffffff", d - 0.16, d + 0.16, EXIT.high + 0.16, EXIT.high + 0.26, Math.min(z, lamp), Math.max(z, lamp)); }
    // Skirting of wood, without the doors.
    from = -X; for (const d of [...doors, Infinity]) { const to = Math.min(X, d - EXIT.half - 0.06), a = z, b = z - e * 0.022; if (to > from) s.box("wood", WOOD, from, to, 0, 0.09, Math.min(a, b), Math.max(a, b)); from = d + EXIT.half + 0.06; }
    // Heaters with a bracket on some piers, and loudspeakers.
    for (const j of [4, 9, 13]) { const x = axis(j), a = z - e * 0.28, b = z - e * 0.78; s.box("paint", "#dfe0dd", x - 0.42, x + 0.42, 3.55, 4.4, Math.min(a, b), Math.max(a, b)); s.box("steel", "#6d7276", x - 0.34, x + 0.34, 3.63, 4.32, Math.min(b, b - e * 0.012), Math.max(b, b - e * 0.012)); for (let i = 0; i < 6; i++) { const y = 3.7 + i * 0.1; s.box("paint", "#c9cac7", x - 0.34, x + 0.34, y, y + 0.03, Math.min(b - e * 0.01, b - e * 0.04), Math.max(b - e * 0.01, b - e * 0.04)); } s.bar("steel", ZINC, [x - 0.3, 3.5, z], [x - 0.3, 3.5, b], 0.04, 0.04); s.bar("steel", ZINC, [x + 0.3, 3.5, z], [x + 0.3, 3.5, b], 0.04, 0.04); s.bar("steel", ZINC, [x, 3.95, z], [x, 3.95, a], 0.12, 0.12); }
    for (const j of [3, 7, 11]) { const x = axis(j) + 0.02, y = 5.25; s.bar("plastic", BLACK, [x, y - 0.24, z - e * 0.24], [x, y + 0.24, z - e * 0.34], 0.3, 0.24); s.bar("steel", ZINC, [x, y + 0.05, z], [x, y + 0.05, z - e * 0.2], 0.05, 0.05); }
  }

  // ---------- End walls ----------
  for (const e of [-1, 1]) {
    const x = e * X, mid = 4.2, face = (k: Kind, c: string, z0: number, z1: number, y0: number, y1: number | ((z: number) => number), at = x) => { const t = typeof y1 === "number" ? () => y1 : y1; return e > 0 ? s.quad(k, c, [at, y0, z0], [at, y0, z1], [at, t(z1), z1], [at, t(z0), z0]) : s.quad(k, c, [at, y0, z1], [at, y0, z0], [at, t(z0), z0], [at, t(z1), z1]); };
    const holes = e > 0 ? [WAYS.lobby, WAYS.store] : [], ledge = ceilingOver(Z);
    let from = -Z;
    for (const h of holes) { face("wall", GREY, from, h.from, 0, mid); face("wall", GREY, h.from, h.to, h.high, mid); from = h.to; }
    face("wall", GREY, from, Z, 0, mid);
    // White above, and the ceiling's panels in the gable.
    face("wall", PALE, -Z, Z, mid, ledge);
    const w = (RIDGE - ledge) / SLOPE; for (const [a, b] of [[-w, 0], [0, w]]) face("ceiling", BEIGE, a, b, ledge, ceilingOver);
    // Posts that stick out of the wall.
    for (const z of [-8.24, -4.12, 0, 4.12, 8.24]) { const a = x, b = x - e * 0.16; s.box("wall", PALE, Math.min(a, b), Math.max(a, b), mid, ceilingOver(z), z - 0.11, z + 0.11, "Y"); }
    s.box("wall", GREY, Math.min(x, x - e * 0.03), Math.max(x, x - e * 0.03), mid - 0.05, mid, -Z, Z);
    from = -Z; for (const h of [...holes, { from: Z, to: Z }]) { s.box("wood", WOOD, Math.min(x, x - e * 0.022), Math.max(x, x - e * 0.022), 0, 0.09, from, h.from); from = h.to; }
    // The duct, on straps from the posts, with a bend up to the fan in the middle.
    const dx = x - e * DUCT.off;
    s.tube("duct", ZINC, [[dx, DUCT.y, DUCT.from], [dx, DUCT.y, DUCT.to]], DUCT.r, 20);
    for (const z of [-8.24, -4.12, 0, 4.12, 8.24]) { s.bar("steel", ZINC, [x, DUCT.y, z], [dx, DUCT.y, z], 0.05, 0.05); s.tube("steel", "#8f979c", [[dx, DUCT.y, z - 0.03], [dx, DUCT.y, z + 0.03]], DUCT.r + 0.012, 20, false); }
    s.tube("duct", ZINC, Array.from({ length: 13 }, (_, i): P => { const t = i / 12, y = DUCT.y + 0.25 + 1.45 * Math.min(1, t * 1.4), z = 0.75 - 2.6 * Math.max(0, t - 0.25) / 0.75; return [dx, y - (t > 0.75 ? 0 : 0), z]; }), 0.2, 16);
    s.box("steel", "#9ba3a8", Math.min(dx - 0.36, dx + 0.36), Math.max(dx - 0.36, dx + 0.36), 9.02, 9.62, -1.9, -1.0); s.box("paint", "#5f666b", dx - 0.2, dx + 0.2, 8.96, 9.03, -1.65, -1.25);
    for (const z of [-7, -3, 2.2, 6.4]) s.box("paint", "#5d6469", dx - 0.1, dx + 0.1, DUCT.y - DUCT.r - 0.012, DUCT.y - DUCT.r + 0.03, z - 0.3, z + 0.3);
  }
  // The entrance side: two pairs of blue doors that stand open.
  for (const [name, w] of Object.entries(WAYS)) {
    for (const z of [w.from, w.to - 0.06]) s.box("steel", BLUE, X - 0.05, X + 0.14, 0, w.high, z, z + 0.06); s.box("steel", BLUE, X - 0.05, X + 0.14, w.high - 0.06, w.high, w.from, w.to);
    const leaf = (hinge: number, out: number, way: 1 | -1) => { // A leaf, turned out of the hall against the lobby's wall.
      const x0 = X + 0.12, x1 = x0 + 0.86, z0 = hinge, z1 = hinge + 0.05 * way, [a, b] = [Math.min(z0, z1), Math.max(z0, z1)]; void out;
      s.box("steel", BLUE, x0, x1, 0.02, 0.9, a, b); s.box("steel", BLUE, x0, x0 + 0.1, 0.9, w.high - 0.08, a, b); s.box("steel", BLUE, x1 - 0.1, x1, 0.9, w.high - 0.08, a, b); s.box("steel", BLUE, x0, x1, w.high - 0.18, w.high - 0.08, a, b); s.box("glass", "#3b4a52", x0 + 0.1, x1 - 0.1, 0.9, w.high - 0.18, a + 0.015, b - 0.015); };
    if (name === "lobby") {
      // Side panels of glass, and the leaves between them.
      for (const [a, b] of [[w.from + 0.06, w.from + 0.78], [w.to - 0.78, w.to - 0.06]]) { s.box("steel", BLUE, X - 0.02, X + 0.04, 0, 0.9, a, b); s.box("glass", "#4c5d66", X, X + 0.02, 0.9, w.high - 0.06, a, b); s.box("steel", BLUE, X - 0.03, X + 0.05, 0.88, 0.96, a, b); for (const z of [a, b - 0.06]) s.box("steel", BLUE, X - 0.03, X + 0.05, 0, w.high, z, z + 0.06); }
      leaf(w.from + 0.8, 1, 1); leaf(w.to - 0.8, 1, -1);
      // The lobby behind it, with the stairs that the photo shows.
      const a = -Z, b = w.to + 3.2, far = X + LOBBY + 1.6, high = 2.9, near = X + 0.13;
      // The back of the hall's wall, around the doors.
      for (const [z0, z1, y0] of [[a, w.from, 0], [w.to, b, 0], [w.from, w.to, w.high]]) s.quad("wall", PALE, [near, y0, z1], [near, y0, z0], [near, high, z0], [near, high, z1]);
      s.quad("concrete", "#a59c90", [X, 0, a], [X, 0, b], [far, 0, b], [far, 0, a]); s.quad("paint", PALE, [X, high, a], [far, high, a], [far, high, b], [X, high, b]);
      s.quad("wall", PALE, [far, 0, a], [far, 0, b], [far, high, b], [far, high, a]); s.quad("wall", PALE, [far, 0, b], [X, 0, b], [X, high, b], [far, high, b]); s.quad("wall", PALE, [X, 0, a], [far, 0, a], [far, high, a], [X, high, a]);
      for (let i = 0; i < 9; i++) s.box("wood", WOOD, far - 1.35, far - 0.05, i * 0.18, i * 0.18 + 0.05, b - 3.0 + i * 0.27, b - 2.7 + i * 0.27);
      for (const x of [far - 1.4, far - 0.02]) s.bar("steel", BLUE, [x, 0.02, b - 3.05], [x, 1.7, b - 0.55], 0.05, 0.2);
      s.bar("steel", ZINC, [far - 1.42, 0.95, b - 3.0], [far - 1.42, 2.6, b - 0.55], 0.04, 0.04);
      s.box("lamp", TUBE, X + 1.4, X + 2.8, high - 0.06, high - 0.02, a + 2.2, a + 2.35); s.box("lamp", TUBE, X + 1.4, X + 2.8, high - 0.06, high - 0.02, a + 4.6, a + 4.75);
      s.box("wood", "#9c7444", X + 0.5, X + 1.9, 0.42, 0.47, b - 0.5, b - 0.12); for (const x of [X + 0.6, X + 1.75]) s.box("steel", BLACK, x, x + 0.05, 0, 0.42, b - 0.45, b - 0.17);
    } else {
      leaf(w.from + 0.06, 1, 1); leaf(w.to - 0.06, 1, -1);
      const a = w.from - 0.4, b = Z, far = X + 2.6; // The store: mats, a rack of balls and a folded table.
      s.quad("concrete", "#8f8a82", [X, 0, a], [X, 0, b], [far, 0, b], [far, 0, a]); s.quad("wall", GREY, [far, 0, a], [far, 0, b], [far, 2.7, b], [far, 2.7, a]); s.quad("wall", GREY, [far, 0, b], [X, 0, b], [X, 2.7, b], [far, 2.7, b]); s.quad("wall", GREY, [X, 0, a], [far, 0, a], [far, 2.7, a], [X, 2.7, a]); s.quad("paint", GREY, [X, 2.7, a], [far, 2.7, a], [far, 2.7, b], [X, 2.7, b]);
      for (let i = 0; i < 6; i++) s.box("plastic", i % 2 ? "#2c5f94" : "#3672ab", X + 1.4, X + 2.5, i * 0.16, i * 0.16 + 0.15, a + 0.3, a + 1.6);
      s.box("lamp", TUBE, X + 0.9, X + 1.0, 2.62, 2.66, a + 0.8, b - 0.8);
    }
    s.box("lamp", "#ffffff", X - 0.04, X, w.high + 0.12, w.high + 0.24, (w.from + w.to) / 2 - 0.18, (w.from + w.to) / 2 + 0.18);
  }
  // The end toward Rue du Stade: a narrow and a wide door, a window of the room behind it, and glass bricks. Looking at it, the garden is on the left.
  {
    const x = -X, d = x + 0.03, at = (k: Kind, c: string, z0: number, z1: number, y0: number, y1: number, deep = 0.03) => s.box(k, c, x, x + deep, y0, y1, z0, z1, "x");
    at("steel", "#3a3f45", Z - 1.35, Z - 0.5, 0, 2.08); at("steel", "#30353b", Z - 3.75, Z - 2.1, 0, 2.15); at("steel", "#1f2327", Z - 2.94, Z - 2.91, 0, 2.15, 0.035);
    for (const z of [Z - 2.72, Z - 3.13]) s.box("steel", ZINC, d, d + 0.05, 1.0, 1.03, z - 0.07, z + 0.07);
    at("paint", WHITE, Z - 8.55, Z - 6.65, 0.92, 2.05, 0.05); at("glass", "#2c3a42", Z - 8.47, Z - 6.73, 1.0, 1.97, 0.06); at("paint", WHITE, Z - 7.63, Z - 7.57, 1.0, 1.97, 0.07);
    at("brick", "#8fa3a6", 4.45, 6.35, 4.75, 6.25, 0.02);
  }
  // What hangs beside the doors: the extinguishers, a first aid box and notices.
  for (const [x, z, wall] of [[X, 9.05, "x"], [X, -8.2, "x"], [-X, Z - 4.1, "x"]] as const) { const e = Math.sign(x); void wall; s.tube("plastic", RED, [[x - e * 0.11, 0.72, z], [x - e * 0.11, 1.18, z]], 0.075, 12); s.tube("steel", BLACK, [[x - e * 0.11, 1.18, z], [x - e * 0.11, 1.27, z]], 0.03, 8); s.box("paint", RED, Math.min(x, x - e * 0.015), Math.max(x, x - e * 0.015), 1.5, 1.72, z - 0.1, z + 0.1); }
  s.box("paint", WHITE, 14.6, 15.35, 1.15, 1.85, Z - 0.03, Z, "Z"); s.box("paint", WHITE, 10.1, 10.55, 1.25, 1.8, Z - 0.02, Z, "Z"); s.box("paint", "#3f8f5a", X - 0.1, X, 1.35, 1.65, -8.0 + 0.35, -7.35);

  // ---------- The ceiling ----------
  const edge = 9.8;
  for (const e of [-1, 1]) for (const [a, b, c] of [[0, edge, BEIGE], [edge, Z, BORDER]] as const) { const p = (x: number, z: number): P => [x, ceilingOver(z), e * z]; if (e < 0) s.quad("ceiling", c, p(-X, b), p(-X, a), p(X, a), p(X, b)); else s.quad("ceiling", c, p(-X, a), p(-X, b), p(X, b), p(X, a)); }
  // Purlins, pale like the ceiling, and the rows of lamps under it.
  for (const z of [-10.4, -7.2, -5.4, -1.4, 1.4, 5.4, 7.2, 10.4]) s.bar("paint", "#cdb48f", [-X, ceilingOver(z) - 0.05, z], [X, ceilingOver(z) - 0.05, z], 0.09, 0.12);
  for (const z of LAMPS) {
    const y = ceilingOver(z) - 0.1; s.box("paint", WHITE, -X + 0.6, X - 0.6, y, y + 0.05, z - 0.06, z + 0.06);
    for (let x = -X + 0.9; x + 1.45 < X - 0.6; x += 1.62) { s.box("paint", WHITE, x - 0.03, x + 1.49, y - 0.035, y, z - 0.11, z + 0.11); s.tube("lamp", TUBE, [[x + 0.02, y - 0.062, z], [x + 1.44, y - 0.062, z]], 0.028, 8); }
  }

  // ---------- Trusses ----------
  for (const j of TRUSSES) {
    const x = axis(j), E = CHORD_END, under = (z: number) => ceilingOver(z) - 0.06, joint = (z: number, big: boolean) => { const w = big ? 0.34 : 0.15, h = big ? 0.3 : 0.2; s.quad("steel", STEEL, [x + 0.012, CHORD - 0.05, z - w], [x + 0.012, CHORD - 0.05, z + w], [x + 0.012, CHORD + h, z + w * 0.45], [x + 0.012, CHORD + h, z - w * 0.45]); };
    // The lowest bar is two angles, back to back.
    for (const o of [-0.035, 0.035]) s.bar("steel", STEEL, [x + o, CHORD, -E], [x + o, CHORD, E], 0.05, 0.1);
    const strut = (z0: number, y0: number, z1: number, y1: number, w = 0.05) => s.bar("steel", STEEL, [x, y0, z0], [x, y1, z1], w, w);
    strut(0, CHORD, 0, under(0), 0.06);
    for (const e of [-1, 1]) {
      strut(e * (Z - 0.02), 5.45, e * E, CHORD, 0.08); strut(e * E, CHORD, e * E, under(E), 0.06);
      // A fan of five from the third points, and posts with a slanted bar toward the wall.
      for (const o of [-2.1, -1.0, 0, 1.0, 2.1]) strut(e * 3.6, CHORD, e * (3.6 + o), under(3.6 + o), Math.abs(o) > 2 ? 0.06 : 0.045);
      for (const z of [1.8, 5.7, 7.4, 9.0]) { strut(e * z, CHORD, e * z, under(z), 0.045); if (z > 2) strut(e * z, CHORD, e * (z + 0.95), under(z + 0.95), 0.04); joint(e * z, false); }
      joint(e * 3.6, true); joint(e * E, true);
      s.box("steel", STEEL, x - 0.08, x + 0.08, 5.2, 5.6, Math.min(e * Z, e * (Z - 0.03)), Math.max(e * Z, e * (Z - 0.03)));
    }
    joint(0, false);
  }

  // ---------- Goals ----------
  for (const e of [-1, 1]) {
    const g = COURT.goal, w = COURT.post, x = e * COURT.x, m = COURT.middle, x0 = x - w / 2, x1 = x + w / 2, stripes = (len: number, cut: (a: number, b: number, c: string) => void) => { const n = Math.round(len / 0.2); for (let i = 0; i < n; i++) cut((i * len) / n, ((i + 1) * len) / n, i % 2 ? WHITE : RED); };
    for (const k of [-1, 1]) { const a = m + k * g, b = m + k * (g + w); stripes(COURT.high, (y0, y1, c) => s.box("plastic", c, x0, x1, y0, y1, Math.min(a, b), Math.max(a, b), "yY")); s.box("plastic", RED, x0, x1, COURT.high, COURT.high + w, Math.min(a, b), Math.max(a, b)); }
    stripes(2 * g, (a, b, c) => s.box("plastic", c, x0, x1, COURT.high, COURT.high + w, m - g + a, m - g + b, "zZ"));
    // The frame that carries the net.
    for (const k of [-1, 1]) { const z = m + k * (g + w / 2); s.bar("steel", WHITE, [x, COURT.high, z], [x + e * 0.8, COURT.high - 0.02, z], 0.03, 0.03); s.bar("steel", WHITE, [x + e * 0.8, COURT.high - 0.02, z], [x + e * 1.0, 0.03, z], 0.03, 0.03); s.bar("steel", WHITE, [x, 0.025, z], [x + e * 1.0, 0.025, z], 0.04, 0.04); }
    s.bar("steel", WHITE, [x + e * 1.0, 0.025, m - g - w / 2], [x + e * 1.0, 0.025, m + g + w / 2], 0.04, 0.04); s.bar("steel", WHITE, [x + e * 0.8, COURT.high - 0.02, m - g - w / 2], [x + e * 0.8, COURT.high - 0.02, m + g + w / 2], 0.03, 0.03);
  }

  // ---------- Stands, benches and the table ----------
  for (const b of STANDS) {
    for (let r = 0; r < ROWS; r++) { const z1 = STAND_FRONT - ROW.deep * r, y = ROW.high * (r + 1); s.box("concrete", STEP, b.from, b.to, y - 0.05, y, -Z + 0.01, z1, "z"); s.quad("concrete", "#6e7278", [b.from, y - ROW.high, z1 - 0.02], [b.to, y - ROW.high, z1 - 0.02], [b.to, y - 0.05, z1 - 0.02], [b.from, y - 0.05, z1 - 0.02]); s.box("steel", "#e8c33a", b.from, b.to, y - 0.045, y + 0.002, z1 - 0.004, z1 + 0.004); for (const x of [b.from, b.to]) s.quad("concrete", "#6e7278", [x, y - ROW.high, z1], [x, y - ROW.high, -Z], [x, y, -Z], [x, y, z1]); }
    // Rails at both ends and along the back.
    for (const [x, n] of [[b.from, 1], [b.to, -1]] as const) { void n; for (let r = 0; r <= ROWS; r++) { const z = r === ROWS ? -Z + 0.08 : STAND_FRONT - ROW.deep * r - 0.05, y = ROW.high * Math.min(ROWS, r + 1); s.bar("steel", ZINC, [x, y, z], [x, y + 0.95, z], 0.035, 0.035); if (r < ROWS) { const z2 = r === ROWS - 1 ? -Z + 0.08 : STAND_FRONT - ROW.deep * (r + 1) - 0.05, y2 = ROW.high * Math.min(ROWS, r + 2); for (const h of [0.5, 0.95]) s.bar("steel", ZINC, [x, y + h, z], [x, y2 + h, z2], 0.035, 0.035); } } }
  }
  for (const q of seats()) { const c = (q.block * 24 + Math.floor((q.x + 20) * 2)) % 7 === 3 ? "#e6e8ea" : SEAT, y = q.y + 0.42; s.box("plastic", c, q.x - 0.21, q.x + 0.21, y - 0.035, y, q.z - 0.19, q.z + 0.21); s.bar("plastic", c, [q.x, y - 0.02, q.z - 0.19], [q.x, y + 0.32, q.z - 0.255], 0.42, 0.03); s.box("steel", "#7d8388", q.x - 0.03, q.x + 0.03, q.y, y - 0.035, q.z - 0.03, q.z + 0.03, "yY"); }
  for (const b of BENCHES) { s.box("wood", WOOD, b.from, b.to, BENCH.high - 0.04, BENCH.high, BENCH.z - BENCH.deep / 2, BENCH.z + BENCH.deep / 2); for (const x of [b.from + 0.4, (b.from + b.to) / 2, b.to - 0.4]) s.box("steel", "#5c6268", x - 0.025, x + 0.025, 0, BENCH.high - 0.04, BENCH.z - 0.13, BENCH.z + 0.13); }
  s.box("wood", "#d9d4c8", TABLE.from, TABLE.to, TABLE.high - 0.03, TABLE.high, TABLE.z - TABLE.deep / 2, TABLE.z + TABLE.deep / 2); s.box("paint", BLUE, TABLE.from + 0.04, TABLE.to - 0.04, 0.12, TABLE.high - 0.03, TABLE.z - TABLE.deep / 2 + 0.03, TABLE.z - TABLE.deep / 2 + 0.05);
  for (const x of [TABLE.from + 0.1, TABLE.to - 0.1]) s.box("steel", "#5c6268", x - 0.02, x + 0.02, 0, TABLE.high - 0.03, TABLE.z - 0.18, TABLE.z + 0.18);

  const add = (g: THREE.BufferGeometry, m: THREE.Material, order = 0) => { const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; scene.add(mesh); owned.push(g, m); return mesh; };
  const shell = add(s.geometry(), surfaces(u));
  const floor = new THREE.PlaneGeometry(X * 2, Z * 2).rotateX(-Math.PI / 2); add(floor, parquet(u));

  // ---------- Nets ----------
  {
    const at: number[] = [], uv: number[] = [], index: number[] = [], panel = (a: P, b: P, c: P, d: P, n = 1, sag = 0) => { // From a to b along the top, down to d and c.
      const wide = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), high = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]), from = at.length / 3;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const p = i / n, q = j / n, l = (k: number) => (a[k] * (1 - p) + b[k] * p) * (1 - q) + (d[k] * (1 - p) + c[k] * p) * q, out = Math.sin(Math.PI * p) * Math.sin(Math.PI * q) * sag; at.push(l(0) + out, l(1), l(2)); uv.push(p * wide, q * high); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = from + i * (n + 1) + j; index.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } };
    for (const e of [-1, 1]) {
      const x = e * COURT.x, m = COURT.middle, g = COURT.goal + COURT.post / 2, H = COURT.high, t0 = x + e * 0.8, b0 = x + e * 1.0;
      panel([t0, H, m - g], [t0, H, m + g], [b0, 0.03, m + g], [b0, 0.03, m - g], 10, e * 0.12); panel([x, H + 0.04, m - g], [x, H + 0.04, m + g], [t0, H, m + g], [t0, H, m - g], 6);
      for (const z of [m - g, m + g]) panel([x, H, z], [t0, H, z], [b0, 0.03, z], [x, 0.03, z], 4);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); add(g, netting(u), 5);
  }

  // ---------- Banners and scoreboards ----------
  const cloth = atlas(), board = cloth.board;
  {
    const at: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], pin = (spot: Spot, a: P, right: P, wide: number, high: number, n: P) => { const i = at.length / 3; for (const [p, q] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { at.push(a[0] + right[0] * wide * p, a[1] + high * q, a[2] + right[2] * wide * p); normal.push(...n); uv.push(spot[0] + (spot[2] - spot[0]) * p, spot[1] + (spot[3] - spot[1]) * q); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    const { posters, long, small, panes } = cloth.spots;
    // Six posters between the posts, and three long ones over the goal, at the entrance end. Fewer at the other end.
    [-10.5, -6.3, -2.2, 2.0, 6.2, 10.0].forEach((z, i) => pin(posters[i], [X - 0.05, 4.6, z - 0.78], [0, 0, 1], 1.56, 2.2, [-1, 0, 0]));
    [-1.6, 1.5, 4.6].forEach((z, i) => pin(long[i], [X - 0.05, 3.2, z - 1.53], [0, 0, 1], 3.06, 0.95, [-1, 0, 0]));
    pin(small[0], [X - 0.05, 2.78, -11.3], [0, 0, 1], 2.15, 1.4, [-1, 0, 0]); pin(small[1], [X - 0.05, 2.7, 9.1], [0, 0, 1], 2.8, 0.69, [-1, 0, 0]);
    [10.2, 7.25].forEach((z, i) => pin(posters[(i + 3) % 6], [-X + 0.05, 4.5, z + 0.75], [0, 0, -1], 1.5, 2.12, [1, 0, 0])); pin(small[2], [-X + 0.05, 2.85, 11.4], [0, 0, -1], 1.9, 1.24, [1, 0, 0]); pin(long[2], [-X + 0.05, 3.1, 3.4], [0, 0, -1], 3.1, 0.92, [1, 0, 0]);
    // Cloths on some windows of both sides.
    [9, 10, 11, 12, 13].forEach((bay, i) => pin(panes[i], [axis(bay) + 0.42 + 1.9, 2.42, Z - 0.02], [-1, 0, 0], 1.88, 0.72, [0, 0, -1])); [10, 11, 13].forEach((bay, i) => pin(panes[(i + 2) % 5], [axis(bay) + 0.42, 2.42, -Z + 0.02], [1, 0, 0], 1.88, 0.72, [0, 0, 1]));
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); add(g, pictured(u, cloth.texture)); owned.push(cloth.texture);
    // The large scoreboard toward Rue du Stade, and a small one over the entrance's goal.
    const b = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [], t: number[] = [], k: number[] = []; for (const [x, z0, y, wide, high, way] of [[-X + 0.2, 1.4, 4.55, 3.0, 1.5, -1], [X - 0.2, 0.05 - 0.78, 5.2, 1.56, 0.78, 1]] as const) { const i = p.length / 3; for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { p.push(x, y + high * c, z0 + way * wide * a); n.push(way < 0 ? 1 : -1, 0, 0); t.push(a, c); } k.push(i, i + 1, i + 2, i, i + 2, i + 3); }
    b.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); b.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); b.setAttribute("uv", new THREE.Float32BufferAttribute(t, 2)); b.setIndex(k); add(b, pictured(u, board.texture, 0.9)); owned.push(board.texture);
  }
  return { scene, uniforms: u, board, triangles: shell.geometry.index!.count / 3, dispose() { owned.forEach((o) => o.dispose()); } };
}
export type Hall = ReturnType<typeof buildHall>;
