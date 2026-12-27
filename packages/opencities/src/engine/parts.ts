import * as THREE from "three";
import { cornersOf } from "./corners.ts";
import { CONTRIBUTED } from "./data.ts";
import { BAY, facadeOf, pairs, rollOf } from "./facades.ts";
import { footing, type Ground } from "./hills.ts";
import { FACADE } from "./shaders.ts";

/** One real section of a building, as OpenStreetMap or a contributor describes it. Heights are half meters. */
export type Part = [top: number, base: number, roof: number, rise: number, turn: number, look: number, wall: string, roofColor: string, group: number, id: string | 0, ...ring: number[]];
const ROOF = { point: 1, dome: 2, gable: 3, slope: 4, mansard: 5, arcade: 6 };
/** Moves the chosen sides of an outline inward. Null when it is too narrow for that. */
export function setBack(ring: THREE.Vector2[], free: boolean[], by: number) {
  // Plain numbers instead of vectors, because Paris has tens of thousands of these roofs and the opening view waits for them.
  const n = ring.length, sides = ring.map((a, i) => {
    const b = ring[(i + 1) % n], ux = b.x - a.x, uy = b.y - a.y, one = 1 / (Math.sqrt(ux * ux + uy * uy) || 1), dx = ux * one, dy = uy * one, k = free[i] ? by : 0;
    return { dx, dy, x: a.x - dy * k, y: a.y + dx * k };
  });
  const deck = ring.map((a, i) => {
    const s = sides[(i + n - 1) % n], t = sides[i], turn = s.dx * t.dy - s.dy * t.dx;
    // Where two sides run on in one line, the corner just moves with them.
    if (Math.abs(turn) < 0.12) return new THREE.Vector2(t.x, t.y);
    const k = ((t.x - s.x) * t.dy - (t.y - s.y) * t.dx) / turn, x = s.x + s.dx * k, y = s.y + s.dy * k, ox = x - a.x, oy = y - a.y;
    return Math.sqrt(ox * ox + oy * oy) > by * 4 ? new THREE.Vector2(t.x, t.y) : new THREE.Vector2(x, y);
  });
  // A side that turned around means two slopes met, so that corner stays where it was.
  for (let again = 0; again < 3; again++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, q = deck[i], r = deck[j];
    if ((r.x - q.x) * sides[i].dx + (r.y - q.y) * sides[i].dy < -0.05) { q.copy(ring[i]); r.copy(ring[j]); }
  }
  return THREE.ShapeUtils.area(deck) < THREE.ShapeUtils.area(ring) * 0.3 ? null : deck;
}
const LOOKS = [null, FACADE.glass, FACADE.ribbon, FACADE.plain, FACADE.punched, FACADE.lit];

/** Gives small, simple, low buildings a pitched tile roof. Typical of the place, not recorded for each building. */
export function pitched(buildings: [id: string | 0, height: number, ...ring: number[]][], tiles: string[]) {
  const flat: typeof buildings = [], tiled: Part[] = [];
  buildings.forEach((b, index) => {
    const [id, height, ...numbers] = b, ring = pairs(numbers), area = Math.abs(THREE.ShapeUtils.area(ring));
    let long = 0, along = new THREE.Vector2(1, 0);
    ring.forEach((a, i) => { const d = ring[(i + 1) % ring.length].clone().sub(a), l = d.length(); if (l > long) [long, along] = [l, d.divideScalar(l)]; });
    const span = (axis: THREE.Vector2) => { const at = ring.map((p) => p.dot(axis)); return Math.max(...at) - Math.min(...at); };
    const [l, w] = [span(along), span(new THREE.Vector2(-along.y, along.x))], narrow = Math.min(l, w);
    // A ridge only fits an outline close to a rectangle.
    if (height > 20 || area > 1100 || narrow > 26 || area < l * w * 0.78 || rollOf(index, 7) > 0.85) return void flat.push(b);
    const rise = Math.round(Math.min(3.4, narrow * 0.2) * 2);
    tiled.push([height + rise, 0, ROOF.point, rise, 0, 0, "", tiles[Math.floor(rollOf(index, 8) * tiles.length)], 100_000 + index, id, ...numbers]);
  });
  return { flat, tiled };
}

type Spot = readonly [x: number, y: number, up: number];

/** Real setbacks, tapers, domes and spires, in their real colors where someone recorded them. */
export function partGeometry(parts: Part[], known: (id: string | 0) => number, ground: Ground, glass?: number, beside: Part[] = []) {
  const all = cornersOf({ position: 3, normal: 3, aWall: 2, aBuild: 4, aPaint: 3 });
  const tops = new Map<number, number>();
  // `beside` holds the rest of the same buildings, when that is already drawn. They share its footing.
  const whole = beside.length ? [...beside, ...parts] : parts;
  for (const p of whole) tops.set(p[8], Math.max(tops.get(p[8]) ?? 0, p[0] / 2));

  // Sections of one building share its footing, or they would step apart on a slope.
  const rings = new Map(whole.map((p) => [p, pairs(p.slice(10) as number[])])), outlines = new Map<number, THREE.Vector2[]>(), feet = new Map<number, ReturnType<typeof footing>>();
  // Contributed towers don't count, so adding one never moves the building.
  for (const p of whole) if (p[8] < CONTRIBUTED || !p[1]) { const own = outlines.get(p[8]); if (own) own.push(...rings.get(p)!); else outlines.set(p[8], [...rings.get(p)!]); }
  for (const p of whole) if (!outlines.has(p[8])) outlines.set(p[8], rings.get(p)!);
  for (const [group, ring] of outlines) feet.set(group, footing(ground, ring));

  // Neighbors share a few colors, so each is read once.
  const colors = new Map<string, number[]>([["", [-1, -1, -1]]]), rgb = (c: string) => { let own = colors.get(c); if (!own) colors.set(c, (own = new THREE.Color(c).toArray())); return own; };
  for (const p of parts) {
    const [top2, base2, roof, rise2, turn, look, wallColor, roofColor, group, id] = p;
    const { foot, rise: lift } = feet.get(group)!;
    const ring = rings.get(p)!, top = top2 / 2 + lift, base = base2 ? base2 / 2 + lift : 0, rise = rise2 / 2, eaves = top - rise;
    // Nobody recorded glass, so anything short of a tower, or with a wall color, gets windows in a wall. Pyramid towers have tall piers.
    const guess = facadeOf(tops.get(group)!, rollOf(group, 5), glass), likely = rise > 60 ? FACADE.piers : guess !== FACADE.glass ? guess : tops.get(group)! < 80 ? FACADE.punched : wallColor ? FACADE.piers : guess;
    const facade = LOOKS[look] ?? likely;
    const kind = known(id);
    // A single window pane is glass up to its top edge, and has its own lights after dark instead of sharing them with its whole floor.
    let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9];
    if (facade === FACADE.glass) for (const { x, y } of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const single = facade === FACADE.glass && Math.hypot(x1 - x0, y1 - y0) < 2.5 && top - base < 3.5;
    const about = [(group * 7.31) % 97, kind, facade, single ? top + (top > 5.8 ? 1.2 : 0.3) : top];
    const wallPaint = rgb(wallColor), roofPaint = roofColor ? rgb(roofColor) : roof ? wallPaint : rgb("");
    const put = ([x, y, up]: Spot, n: number[], u: number, v: number, color: number[], back?: number) => all.put(x, up + foot, -y, n[0], n[1], n[2], u, v, about, color, back);
    const c = ring.reduce((m, p) => m.add(p), new THREE.Vector2()).divideScalar(ring.length);

    /** A sloping face. A steep one on a tall building is really a wall, so it has windows. */
    const face = (a: Spot, b: Spot, d: Spot) => {
      const n = new THREE.Vector3(b[0] - a[0], b[2] - a[2], a[1] - b[1]).cross(new THREE.Vector3(d[0] - a[0], d[2] - a[2], a[1] - d[1]));
      if (n.lengthSq() < 1e-6) return;
      n.normalize();
      const away = n.x * ((a[0] + b[0] + d[0]) / 3 - c.x) - n.z * ((a[1] + b[1] + d[1]) / 3 - c.y);
      if (Math.abs(n.y) > 0.02 ? n.y < 0 : away < 0) n.negate();
      const steep = n.y < 0.5 && rise > 12 && roof !== ROOF.dome && facade !== FACADE.plain;
      const side = Math.hypot(n.x, n.z) || 1;
      for (const p of [a, b, d]) put(p, [n.x, n.y, n.z], steep ? (p[0] * -n.z - p[1] * n.x) / side / BAY[facade] : 0, steep ? p[2] : -1, steep ? wallPaint : roofPaint);
    };
    const cover = (points: THREE.Vector2[], up: (p: THREE.Vector2) => number) => {
      if (points.length < 3) return;
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(points, [])) face([points[i].x, points[i].y, up(points[i])], [points[j].x, points[j].y, up(points[j])], [points[k].x, points[k].y, up(points[k])]);
    };

    // The longest wall sets which way a ridge runs.
    let along = new THREE.Vector2(1, 0), longest = 0;
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], x = b.x - a.x, y = b.y - a.y, l = Math.sqrt(x * x + y * y); if (l > longest) { longest = l; along.set(x, y).divideScalar(l); } });
    const reach = (axis: THREE.Vector2) => { const at = ring.map((p) => p.dot(axis)); return [Math.min(...at), Math.max(...at)]; };
    let across = new THREE.Vector2(-along.y, along.x);
    if ((roof === ROOF.gable || roof === ROOF.point) && (reach(across)[1] - reach(across)[0] > reach(along)[1] - reach(along)[0]) !== (turn === 1 && roof === ROOF.gable)) [along, across] = [across, along];

    let outline = ring;
    let upTo: (p: THREE.Vector2) => number = () => eaves;
    if (roof === ROOF.slope) {
      const bearing = (turn * Math.PI) / 180, down = new THREE.Vector2(Math.sin(bearing), Math.cos(bearing)), [low, high] = reach(down);
      upTo = (p) => eaves + (rise * (high - p.dot(down))) / (high - low || 1);
      cover(ring, upTo);
    } else if (roof === ROOF.gable) {
      const [low, high] = reach(across), ridge = (low + high) / 2, half = (high - low) / 2 || 1, off = (p: THREE.Vector2) => p.dot(across) - ridge;
      upTo = (p) => eaves + rise * (1 - Math.min(1, Math.abs(off(p)) / half));
      // Split the outline where the ridge crosses it, so both slopes stay flat.
      outline = ring.flatMap((a, i) => { const b = ring[(i + 1) % ring.length], p = off(a), q = off(b); return p * q < -1e-6 ? [a, a.clone().lerp(b, p / (p - q))] : [a]; });
      for (const s of [1, -1]) cover(outline.filter((p) => off(p) * s > -1e-3), upTo);
    } else if (roof === ROOF.point) {
      const [l0, l1] = reach(along), [w0, w1] = reach(across), long = (l1 - l0) / 2, wide = (w1 - w0) / 2, ridge = long > wide * 1.4 ? long - wide : 0;
      const tip = (p: THREE.Vector2): Spot => {
        if (!ridge) return [c.x, c.y, top];
        const q = along.clone().multiplyScalar((l0 + l1) / 2 + Math.max(-ridge, Math.min(ridge, p.dot(along) - (l0 + l1) / 2))).add(across.clone().multiplyScalar((w0 + w1) / 2));
        return [q.x, q.y, top];
      };
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], ta = tip(a), tb = tip(b); face([a.x, a.y, eaves], [b.x, b.y, eaves], tb); face([a.x, a.y, eaves], tb, ta); });
    } else if (roof === ROOF.mansard) {
      // Steep on the sides that face a street or courtyard, with nearly flat metal above. Walls shared with a neighbor go straight up.
      const free = ring.map((_, i) => Math.floor(turn / 2 ** i) % 2 === 0), deck = setBack(ring, free, rise * 0.45);
      if (deck) {
        upTo = () => eaves;
        ring.forEach((a, i) => {
          const j = (i + 1) % ring.length, b = ring[j], p = deck[i], q = deck[j], len = a.distanceTo(b);
          if (len < 0.01) return;
          const out = [(b.y - a.y) / len, 0, (b.x - a.x) / len], n = free[i] ? [out[0] * 0.9, 0.42, out[2] * 0.9] : out;
          // The lowest attic floor has windows, like the walls under it.
          const corner = (s: THREE.Vector2, up: number, u: number) => all.put(s.x, up + foot, -s.y, n[0], n[1], n[2], u / BAY[facade], free[i] ? up : -1, about, roofPaint);
          const first = corner(a, eaves, 0);
          corner(b, eaves, len);
          const over = corner(q, top, len);
          all.again(first);
          all.again(over);
          corner(p, top, 0);
        });
        all.cover(THREE.ShapeUtils.triangulateShape(deck, []), (i) => all.put(deck[i].x, top + foot, -deck[i].y, 0, 1, 0, 0, -1, about, roofPaint, ring.length));
      } else {
        upTo = () => top;
        for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of t) put([ring[i].x, ring[i].y, top], [0, 1, 0], 0, -1, roofPaint, ring.length);
      }
    } else if (roof === ROOF.dome) {
      const at = (p: THREE.Vector2, k: number): Spot => { const t = (k / 7) * (Math.PI / 2), q = c.clone().lerp(p, Math.cos(t)); return [q.x, q.y, eaves + rise * Math.sin(t)]; };
      for (let k = 0; k < 7; k++) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; face(at(a, k), at(b, k), at(b, k + 1)); face(at(a, k), at(b, k + 1), at(a, k + 1)); });
    } else {
      // A flat roof sits a little below the top of a wide wall.
      const deck = top - base > 6 && longest > 9 && facade !== FACADE.plain ? top - 1 : top;
      all.cover(THREE.ShapeUtils.triangulateShape(ring, []), (i) => all.put(ring[i].x, deck + foot, -ring[i].y, 0, 1, 0, 0, -1, about, roofPaint, ring.length));
    }

    // People walk under the floors of an arcade, so these have a ceiling.
    if (roof === ROOF.arcade) for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const i of [t[0], t[2], t[1]]) put([ring[i].x, ring[i].y, base], [0, -1, 0], 0, -1, [0.62, 0.6, 0.56]);

    let bays = single ? Math.floor(Math.abs(x0 * 31 + y0 * 17)) % 97 : 0;
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length], len = a.distanceTo(b);
      if (len < 0.01) return;
      const nx = (b.y - a.y) / len, nz = (b.x - a.x) / len, whole = len > BAY[facade] * 1.5, from = whole ? Math.ceil(bays) : bays;
      const to = from + (whole ? Math.round(len / BAY[facade]) : len / BAY[facade]);
      const ha = upTo(a), hb = upTo(b), low = base + foot;
      const first = all.put(a.x, low, -a.y, nx, 0, nz, from, base, about, wallPaint);
      all.put(b.x, low, -b.y, nx, 0, nz, to, base, about, wallPaint);
      const over = all.put(b.x, hb + foot, -b.y, nx, 0, nz, to, hb, about, wallPaint);
      all.again(first);
      all.again(over);
      all.put(a.x, ha + foot, -a.y, nx, 0, nz, from, ha, about, wallPaint);
      bays = to;
    });
  }
  return all.done();
}
