/** Builds the common room from the numbers in `plan.ts`: walls, the round glass, posts, tables, chairs and what lies on them. */
import * as THREE from "three";
import { type Kind, shapes } from "../hall/shape.ts";
import { CEILING, CHAIR, CHAIRS, CUTS, DOORS, DOOR_HIGH, GLASS, onRing, OUTLINE, POSTS, type Spot, TABLE, TABLES, WALLS } from "./plan.ts";
import { panes, roomUniforms, surfaces, tiles } from "./surface.ts";

const WHITE = "#eceae4", FRAME = "#e6e7e5", RED = "#9c2f38", WALL = "#e9e4d8", TEAL = "#1f6264", STEEL = "#9aa1a6", TOP = "#e9e6de", RIM = "#26282b", BEECH = "#c79a62", DARK = "#33373c", CORK = "#b98c5a", BIN = "#50575c";
/** The chairs and tables are those of the school's library, as the school's own photos show them: beech on blue or yellow tubes, and white tops with a black edge. */
const TUBES = ["#20409a", "#e0ab25"];
type P = [number, number, number];

export function buildRoom() {
  const s = shapes(), u = roomUniforms(), scene = new THREE.Scene(), owned: { dispose(): void }[] = [];
  let seed = 9; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // ---------- Walls ----------
  /** Something flat on a wall, from `a` to `b` along it and `off` in front of it. */
  const wall = (i: number) => {
    const p = WALLS[i], q = WALLS[i + 1], long = Math.hypot(q.x - p.x, q.z - p.z), dx = (q.x - p.x) / long, dz = (q.z - p.z) / long, at = (along: number, y: number, off: number): P => [p.x + dx * along + dz * off, y, p.z + dz * along - dx * off];
    const face = (k: Kind, c: string, a: number, b: number, y0: number, y1: number, off = 0) => s.quad(k, c, at(a, y0, off), at(b, y0, off), at(b, y1, off), at(a, y1, off));
    return { long, at, face, slab(k: Kind, c: string, a: number, b: number, y0: number, y1: number, deep: number, from = 0) { face(k, c, a, b, y0, y1, from + deep); s.quad(k, c, at(a, y0, from), at(a, y0, from + deep), at(a, y1, from + deep), at(a, y1, from)); s.quad(k, c, at(b, y0, from + deep), at(b, y0, from), at(b, y1, from), at(b, y1, from + deep)); s.quad(k, c, at(a, y1, from + deep), at(b, y1, from + deep), at(b, y1, from), at(a, y1, from)); s.quad(k, c, at(a, y0, from), at(b, y0, from), at(b, y0, from + deep), at(a, y0, from + deep)); } };
  };
  for (let i = 0; i + 1 < WALLS.length; i++) { const w = wall(i); w.face("wall", WALL, 0, w.long, 0, CEILING); if (w.long > 1) w.slab("plastic", "#8a8276", 0, w.long, 0, 0.09, 0.014); }
  /** A pair of doors with a round window in each. */
  const doors = (w: ReturnType<typeof wall>, mid: number) => {
    for (const e of [-1, 1]) { const a = Math.min(mid, mid + e * 0.86), b = Math.max(mid, mid + e * 0.86); w.slab("paint", TEAL, a + 0.006, b - 0.006, 0.01, 2.08, 0.03); const x = mid + e * 0.43; w.slab("steel", STEEL, a + 0.03, b - 0.03, 0.03, 0.26, 0.004, 0.03); w.slab("paint", "#20303c", x - 0.12, x + 0.12, 1.35, 1.75, 0.006, 0.03); w.slab("steel", STEEL, mid + e * 0.07 - 0.015, mid + e * 0.07 + 0.015, 0.95, 1.25, 0.05, 0.03); }
    for (const [a, b, y0, y1] of [[mid - 0.95, mid - 0.86, 0, 2.17], [mid + 0.86, mid + 0.95, 0, 2.17], [mid - 0.86, mid + 0.86, 2.08, 2.17]]) w.slab("paint", FRAME, a, b, y0, y1, 0.05);
  };
  const tail = wall(1), long = wall(2), end = wall(3);
  doors(long, 2.1); doors(long, 14.2);
  /** A cork board with sheets of paper. Nothing can be read on them. */
  const board = (w: ReturnType<typeof wall>, a: number, b: number) => {
    w.slab("concrete", CORK, a, b, 1.15, 2.2, 0.018); for (const [x0, x1, y0, y1] of [[a - 0.03, b + 0.03, 1.12, 1.15], [a - 0.03, b + 0.03, 2.2, 2.23], [a - 0.03, a, 1.15, 2.2], [b, b + 0.03, 1.15, 2.2]]) w.slab("steel", STEEL, x0, x1, y0, y1, 0.03);
    for (let x = a + 0.1; x < b - 0.3; x += 0.27 + random() * 0.12) for (let y = 1.22; y < 1.9; y += 0.36 + random() * 0.08) { if (random() < 0.22) continue; const turned = random() < 0.25, wide = turned ? 0.297 : 0.21, high = turned ? 0.21 : 0.297, c = ["#f7f5ee", "#f7f5ee", "#f1e39a", "#f4c9b8", "#bfe0c4", "#bcd8ee"][Math.floor(random() * 6)], y0 = y + random() * 0.05, off = 0.019 + random() * 0.003; w.face("paint", c, x, x + wide, y0, y0 + high, off); for (let k = 0; k < 6; k++) { const at = y0 + high - 0.04 - k * high * 0.13; w.face("paint", k ? "#a3a6a8" : "#565c66", x + 0.02, x + 0.02 + (wide - 0.04) * (k ? 0.6 + random() * 0.4 : 0.7), at - (k ? 0.006 : 0.016), at, off + 0.001); } }
  };
  board(tail, 1.6, 3.8); board(long, 4.6, 7.8); board(long, 10.2, 12.4);
  // A clock without a name on it, over the board.
  { const [x, y, z] = long.at(9, 2.75, 0), at = (off: number): P => long.at(9, y, off); void x; void z; s.tube("plastic", DARK, [at(0), at(0.05)], 0.19, 28); s.tube("paint", "#f7f6f1", [at(0.05), at(0.052)], 0.17, 28); const hand = (a: number, l: number, w: number, off: number) => { const p = at(off), q = long.at(9 - Math.sin(a) * l, y + Math.cos(a) * l, off); s.bar("paint", "#1f2328", p, q, w, w); }; hand(2.2, 0.09, 0.012, 0.058); hand(-1.05, 0.135, 0.008, 0.062); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832, p = long.at(9 - Math.sin(a) * 0.145, y + Math.cos(a) * 0.145, 0.055), q = long.at(9 - Math.sin(a) * 0.16, y + Math.cos(a) * 0.16, 0.055); s.bar("paint", "#1f2328", p, q, 0.008, 0.004); } }
  // Bins by the doors.
  for (const [w, a] of [[long, 3.5], [long, 12.85], [end, 5.6]] as const) { const p = w.at(a, 0, 0.3), q = w.at(a, 0.78, 0.3); s.tube("plastic", BIN, [p, q], 0.21, 20); s.tube("plastic", "#23272a", [w.at(a, 0.781, 0.3), w.at(a, 0.784, 0.3)], 0.17, 20); }

  // ---------- The glass ----------
  const glass = { position: [] as number[], normal: [] as number[], index: [] as number[] }, spot = (r: number, a: number, y: number): P => { const p = onRing(r, a); return [p.x, y, p.z]; };
  for (let i = 0; i + 1 < CUTS.length; i++) {
    const a = CUTS[i], b = CUTS[i + 1], m = (a + b) / 2, n = [-Math.cos(m), 0, Math.sin(m)], o = glass.position.length / 3, door = DOORS.includes(i), p = spot(GLASS.r, a, 0), q = spot(GLASS.r, b, 0);
    for (const [e, y] of [[p, 0.02], [q, 0.02], [q, GLASS.high], [p, GLASS.high]] as [P, number][]) { glass.position.push(e[0], y, e[2]); glass.normal.push(...n); }
    glass.index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    const x = (t: number, y: number, off = 0.03): P => [p[0] + (q[0] - p[0]) * t + n[0] * off, y, p[2] + (q[2] - p[2]) * t + n[2] * off], rail = (y: number, wide: number, deep = 0.06, t0 = 0, t1 = 1) => s.bar("paint", FRAME, x(t0, y), x(t1, y), deep, wide), post = (t: number, y0: number, y1: number, wide: number, deep = 0.06) => s.bar("paint", FRAME, x(t, y0), x(t, y1), Math.max(wide, 0.02), deep);
    rail(0.05, 0.1); rail(GLASS.high - 0.04, 0.08);
    if (door) { rail(DOOR_HIGH + 0.04, 0.08); rail((DOOR_HIGH + GLASS.high) / 2 + 0.02, 0.06); post(0.5, DOOR_HIGH, GLASS.high, 0.05); for (const [t0, t1] of [[0.03, 0.495], [0.505, 0.97]]) { for (const t of [t0, t1]) post(t + (t === t0 ? 0.02 : -0.02), 0.06, DOOR_HIGH, 0.08, 0.05); rail(0.16, 0.18, 0.05, t0, t1); rail(1.02, 0.09, 0.05, t0, t1); rail(DOOR_HIGH - 0.05, 0.09, 0.05, t0, t1); } for (const t of [0.44, 0.56]) s.tube("steel", STEEL, [x(t, 0.8, 0.1), x(t, 1.3, 0.1)], 0.014, 8); }
    else { let y = 0; GLASS.rows.slice(0, 3).forEach((h, r) => { y += h; rail(y, 0.065); if (r === 2 && i % 2 === 1) post(0.5, y - h, y, 0.1); }); }
    // The upright between two panes, turned halfway between them.
    s.bar("paint", FRAME, spot(GLASS.r - 0.05, a, 0), spot(GLASS.r - 0.05, a, GLASS.high), 0.075, 0.1);
    // Heaters stand behind most panes.
    if (i < 12) { const t0 = 0.36, t1 = 0.94; for (const [y0, y1, off] of [[0.1, 0.7, 0.14], [0.1, 0.7, 0.2]]) { s.quad("paint", WHITE, x(t0, y0, off), x(t1, y0, off), x(t1, y1, off), x(t0, y1, off)); } s.bar("paint", WHITE, x(t0, 0.7, 0.17), x(t1, 0.7, 0.17), 0.1, 0.02); for (let k = 0; k <= 22; k++) { const t = t0 + ((t1 - t0) * k) / 22; s.bar("paint", "#d5d6d2", x(t, 0.13, 0.203), x(t, 0.67, 0.203), 0.012, 0.01); } for (const t of [t0 + 0.05, t1 - 0.05]) s.bar("steel", STEEL, x(t, 0, 0.17), x(t, 0.1, 0.17), 0.03, 0.03); }
  }
  for (const p of POSTS) { s.tube("paint", RED, [[p.x, 0, p.z], [p.x, CEILING, p.z]], p.r, 28, false); s.tube("steel", "#6d2329", [[p.x, 0, p.z], [p.x, 0.1, p.z]], p.r + 0.012, 28, false); }

  // ---------- Tables and chairs ----------
  const foot = (x: number, z: number, turn: number) => { for (let k = 0; k < 4; k++) { const a = turn + (k * Math.PI) / 2; s.bar("steel", DARK, [x, 0.045, z], [x + Math.sin(a) * 0.36, 0.025, z + Math.cos(a) * 0.36], 0.05, 0.03); } };
  TABLES.forEach((t, i) => { s.tube("plastic", TOP, [[t.x, TABLE.high - 0.004, t.z], [t.x, TABLE.high, t.z]], TABLE.r - 0.004, 40); s.tube("plastic", RIM, [[t.x, TABLE.high - 0.03, t.z], [t.x, TABLE.high - 0.002, t.z]], TABLE.r, 40); s.tube("steel", DARK, [[t.x, 0.04, t.z], [t.x, TABLE.high - 0.03, t.z]], 0.038, 14, false); s.tube("steel", DARK, [[t.x, TABLE.high - 0.05, t.z], [t.x, TABLE.high - 0.03, t.z]], 0.17, 14); foot(t.x, t.z, i * 0.7); });
  CHAIRS.forEach((c, i) => {
    const sin = Math.sin(c.turn), cos = Math.cos(c.turn), at = (x: number, y: number, z: number): P => [c.x + x * cos + z * sin, y, c.z - x * sin + z * cos], h = CHAIR.high, w = CHAIR.wide / 2 - 0.02, color = TUBES[(i * 5) % 8 < 5 ? 0 : 1];
    /** A bent board of beech, 9 mm thick, from rows of its middle: how far back, how high, half as wide as that, and how much it curves. */
    const board = (rows: [z: number, y: number, half: number, bow: number][], thick: P) => {
      const side = (k: number) => rows.map(([z, y, half, bow]) => [-1, -0.5, 0, 0.5, 1].map((x) => at(x * half, y + (thick[1] ? bow * x * x : 0) + thick[1] * k, z + (thick[1] ? 0 : bow * x * x) + thick[2] * k))), front = side(0), back = side(1), n = rows.length - 1;
      for (let j = 0; j < n; j++) { for (let k = 0; k < 4; k++) { s.quad("wood", BEECH, front[j][k], front[j][k + 1], front[j + 1][k + 1], front[j + 1][k]); s.quad("wood", BEECH, back[j][k], back[j + 1][k], back[j + 1][k + 1], back[j][k + 1]); } for (const k of [0, 4]) s.quad("wood", BEECH, front[j][k], front[j + 1][k], back[j + 1][k], back[j][k]); }
      for (const j of [0, n]) for (let k = 0; k < 4; k++) s.quad("wood", BEECH, front[j][k], front[j][k + 1], back[j][k + 1], back[j][k]);
    };
    board([[0.2, h - 0.028, w * 0.9, 0.004], [0.17, h - 0.008, w, 0.006], [0, h - 0.008, w, 0.012], [-0.15, h, w, 0.012], [-0.18, h, w * 0.92, 0.01]], [0, -0.009, 0]);
    board([[-0.232, h + 0.2, w * 0.9, 0.03], [-0.238, h + 0.23, w, 0.032], [-0.258, h + 0.35, w, 0.032], [-0.262, h + 0.38, w * 0.9, 0.03]], [0, 0, -0.009]);
    // Each side is a leg in front, a rail under the seat, and a leg behind that runs up to the back.
    for (const e of [-1, 1]) { const x = e * (w - 0.012); s.tube("paint", color, [at(x + e * 0.015, 0, 0.19), at(x, h - 0.05, 0.16), at(x, h - 0.024, 0.14), at(x, h - 0.024, -0.15)], 0.0115, 6, false); s.tube("paint", color, [at(x + e * 0.015, 0, -0.27), at(x, h - 0.03, -0.185), at(x, h + 0.14, -0.205), at(x, h + 0.37, -0.238)], 0.0115, 6, false); }
    s.bar("paint", color, at(-w, h - 0.03, 0.13), at(w, h - 0.03, 0.13), 0.02, 0.02); s.bar("paint", color, at(-w, h - 0.03, -0.17), at(w, h - 0.03, -0.17), 0.02, 0.02);
  });

  // ---------- What lies on the tables ----------
  const taken = CHAIRS.filter((c) => c.taken), lying = (t: Spot, a: number, r: number) => ({ x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r });
  for (const c of taken) {
    const t = TABLES[c.table], a = c.turn + Math.PI, y = TABLE.high, what = random();
    /** A thin box that lies on the table, turned any way. */
    const lay = (k: Kind, color: string, p: Spot, wide: number, deep: number, y0: number, y1: number, turn: number) => { const sn = Math.sin(turn), cs = Math.cos(turn); s.bar(k, color, [p.x - (sn * deep) / 2, (y0 + y1) / 2, p.z - (cs * deep) / 2], [p.x + (sn * deep) / 2, (y0 + y1) / 2, p.z + (cs * deep) / 2], wide, y1 - y0); };
    if (what < 0.34) { const p = lying(t, a + 0.18, 0.31), turn = a + (random() - 0.5) * 0.5; lay("paint", ["#2f5d8a", "#b43c3a", "#3f7d57", "#d9a441"][Math.floor(random() * 4)], p, 0.21, 0.29, y, y + 0.012, turn); if (random() < 0.6) lay("paint", "#f6f4ec", { x: p.x + 0.02, z: p.z - 0.01 }, 0.2, 0.28, y + 0.012, y + 0.018, turn + 0.12); }
    else if (what < 0.56) { const p = lying(t, a - 0.3, 0.36); s.tube("plastic", "#cfe3ea", [[p.x, y, p.z], [p.x, y + 0.15, p.z], [p.x, y + 0.18, p.z]], 0.03, 12); s.tube("plastic", "#2c6fb0", [[p.x, y + 0.18, p.z], [p.x, y + 0.2, p.z]], 0.014, 10); }
    else if (what < 0.72) { const p = lying(t, a + 0.35, 0.33); lay("paint", "#c9913f", p, 0.09, 0.14, y + 0.004, y + 0.03, a + 0.6); lay("paint", "#f1efe8", p, 0.15, 0.19, y, y + 0.004, a + 0.4); }
    else if (what < 0.84) lay("plastic", "#17191c", lying(t, a - 0.22, 0.4), 0.072, 0.15, y, y + 0.009, a + random() * 0.8);
  }
  // School bags on the floor beside some chairs.
  for (const c of taken) if (random() < 0.42) { const sn = Math.sin(c.turn), cs = Math.cos(c.turn), e = random() < 0.5 ? -1 : 1, x = c.x + e * cs * 0.36 - sn * 0.1, z = c.z - e * sn * 0.36 - cs * 0.1, color = ["#23272e", "#2f4a6d", "#6e2c36", "#4c5b45", "#3a3a44"][Math.floor(random() * 5)]; s.tube("concrete", color, [[x - sn * 0.02, 0.0, z - cs * 0.02], [x, 0.1, z], [x + sn * 0.01, 0.28, z + cs * 0.01], [x + sn * 0.03, 0.4, z + cs * 0.03]], 0.13, 12); s.tube("concrete", color, [[x + sn * 0.1, 0.05, z + cs * 0.1], [x + sn * 0.11, 0.24, z + cs * 0.11]], 0.085, 10); }

  const solid = new THREE.Mesh(s.geometry(), surfaces(u)), plate = (y: number, up: boolean) => { const shape = new THREE.Shape(OUTLINE.map(([e, n]) => new THREE.Vector2(e, n))), g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); if (!up) { const i = g.index!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } g.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [0, -1, 0]).flat(), 3)); } return g; };
  const over = plate(CEILING, false), corners = over.attributes.position.count; over.setAttribute("aPaint", new THREE.Float32BufferAttribute(Array.from({ length: corners }, () => [0.93, 0.925, 0.9]).flat(), 3)); over.setAttribute("aKind", new THREE.Float32BufferAttribute(new Float32Array(corners).fill(2), 1));
  const ceiling = new THREE.Mesh(over, solid.material), floor = new THREE.Mesh(plate(0, true), tiles(u)), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(glass.position, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(glass.normal, 3)); g.setIndex(glass.index);
  const sheet = new THREE.Mesh(g, panes(u));
  for (const m of [solid, ceiling, floor, sheet]) { m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); owned.push(m.geometry, m.material as THREE.Material); }
  owned.push(u.uUnder.value);
  return { scene, uniforms: u, dispose() { for (const o of owned) o.dispose(); } };
}
