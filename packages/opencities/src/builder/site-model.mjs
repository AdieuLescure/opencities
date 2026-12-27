import { ShapeUtils, Vector2, Vector3 } from "three";
import { boxOf, inside } from "./geo.mjs";

const beacon = "#ef4232";

/** Find space for the whole jib, even in a narrow or concave lot. Coordinates here are meters east, north and up. */
function clearing(ring) {
  const [w, s, e, n] = boxOf(ring);
  let radius = 0, center = ring[0];
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const q = [w + (e - w) * i / 12, s + (n - s) * j / 12];
    if (!inside(q, ring)) continue;
    const r = Math.min(...ring.map(([x, y], k) => {
      const [a, b] = ring[(k + 1) % ring.length], dx = a - x, dy = b - y;
      const t = Math.max(0, Math.min(1, ((q[0] - x) * dx + (q[1] - y) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(q[0] - x - t * dx, q[1] - y - t * dy);
    }));
    if (r > radius) { radius = r; center = q; }
  }
  return { center, radius };
}

export function siteModel(id, outline, level) {
  const ring = outline.map(([x, y]) => [x / 2, y / 2]), { center: [cx, cy], radius } = clearing(ring);
  const ground = (x, y) => level(x, -y), floor = ground(cx, cy);
  const corners = [], faces = new Map(), last = [0, 0, 0];
  const point = ([x, y, z]) => {
    const index = corners.length / 3;
    for (const [i, v] of [x, z, y].entries()) {
      const next = Math.round(v * 10);
      corners.push(next - last[i]);
      last[i] = next;
    }
    return index;
  };
  const face = (color, ...indices) => {
    if (!faces.has(color)) faces.set(color, [color, color === beacon ? "lit" : "plain"]);
    faces.get(color).push(...indices);
  };
  const quad = (color, a, b, c, d) => face(color, a, b, c, a, c, d);
  const beam = (from, to, width, depth, color) => {
    const axis = new Vector3(...to).sub(new Vector3(...from)).normalize();
    const u = new Vector3(-axis.y, axis.x, 0);
    if (!u.lengthSq()) u.set(1, 0, 0);
    u.setLength(width / 2);
    const v = new Vector3().crossVectors(axis, u).setLength(depth / 2);
    const end = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => point(new Vector3(...p).addScaledVector(u, a).addScaledVector(v, b)));
    const a = end(from), b = end(to);
    quad(color, ...a.slice().reverse());
    quad(color, ...b);
    for (let i = 0; i < 4; i++) quad(color, a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]);
  };

  // Short triangles keep the dirt close to the terrain instead of bridging an entire sloping block.
  const dirt = new Map();
  const onGround = ([x, y]) => {
    const key = `${x},${y}`;
    if (!dirt.has(key)) dirt.set(key, point([x, y, ground(x, y) + 0.15]));
    return dirt.get(key);
  };
  const fill = (a, b, c) => {
    const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a);
    if (Math.max(ab, bc, ca) < 16) return face("#b39a79", onGround(a), onGround(b), onGround(c));
    if (bc > ab && bc >= ca) return fill(b, c, a);
    if (ca > ab) return fill(c, a, b);
    const mid = a.clone().lerp(b, 0.5);
    fill(a, mid, c);
    fill(mid, b, c);
  };
  const boundary = ring.map(([x, y]) => new Vector2(x, y));
  for (const [a, b, c] of ShapeUtils.triangulateShape(boundary, [])) fill(boundary[a], boundary[b], boundary[c]);
  // Follow the slope in short panels. Leave a truck gate in the longest side.
  const lengths = ring.map(([x, y], i) => Math.hypot(x - ring.at(i - 1)[0], y - ring.at(i - 1)[1]));
  const gate = lengths.indexOf(Math.max(...lengths));
  ring.forEach(([x, y], i) => {
    const [a, b] = ring.at(i - 1), count = Math.ceil(lengths[i] / 5);
    const at = (j, h) => {
      const u = a + (x - a) * j / count, v = b + (y - b) * j / count;
      return [u, v, ground(u, v) + h];
    };
    for (let j = 0; j < count; j++) {
      if (i === gate && count > 2 && j === Math.floor(count / 2)) continue;
      beam(at(j, 1), at(j + 1, 1), 0.2, 2.3, j % 2 ? "#688487" : "#587478");
      beam(at(j, 2.2), at(j + 1, 2.2), 0.25, 0.2, "#dcd7c7");
    }
  });

  const angle = Number(id.slice(1)) % 180 * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const at = (x, y, z) => [cx + x * cos - y * sin, cy + x * sin + y * cos, floor + z];
  const r = Math.min(radius, 40);
  if (r > 4) {
    // Broken concrete and earth in two uneven heaps, with a stack of steel beside them.
    for (let i = 0; i < 36; i++) {
      const t = angle + i * 2.4, spread = Math.sqrt(i / 36);
      const x = r * (0.37 + 0.24 * spread * Math.cos(t)), y = r * ((i % 2 ? 0.32 : -0.4) + 0.14 * spread * Math.sin(t));
      const [a, b] = at(x, y, 0), size = Math.min(r, 30) * (0.18 - 0.13 * spread);
      const color = ["#988875", "#c3baaa", "#90745b", "#787777", "#aba395"][i % 5];
      const base = [], top = [];
      for (let k = 0; k < 4; k++) {
        const u = size * Math.cos(t + 1.57 * k), v = size * Math.sin(t + 1.57 * k) * 0.79;
        base.push(point([a + u, b + v, ground(a + u, b + v) - 0.2]));
        top.push(point([a + u * 0.55, b + v * 0.46, ground(a, b) + 0.25 + size * (0.48 + 0.24 * Math.sin(k + t))]));
      }
      quad(color, ...top);
      base.forEach((v, k) => quad(color, v, base[(k + 1) % 4], top[(k + 1) % 4], top[k]));
    }
    for (let i = 0; i < 4; i++) {
      const y = r * (0.2 + i * 0.09);
      const end = (x) => { const [a, b] = at(x, y, 0); return [a, b, ground(a, b) + 0.5]; };
      beam(end(-r * 0.7), end(-r * 0.14), Math.min(1, r * 0.08), 0.9, "#92583e");
    }
  }
  if (r >= 14) {
    const gold = "#e6a432", dark = "#4c575a", h = Math.round(16 + r * 0.68), tail = -r * 0.34, tip = r - 1;
    const bar = (a, b, w = 0.25, color = gold) => beam(at(...a), at(...b), w, w, color);
    beam(at(-2, 0, 0.4), at(2, 0, 0.4), 4, 1.4, "#99978e");
    for (const d of [-1, 1]) {
      for (const x of [-1, 1]) bar([x, d, 0], [x, d, h], 0.32);
      for (let z = 0, k = 1; z < h; z += 4, k *= -1) {
        const next = Math.min(h, z + 4);
        bar([k, d, z], [-k, d, next]);
        bar([d, k, z], [d, -k, next]);
      }
      bar([tail, d * 0.8, h], [tip, d * 0.8, h], 0.36);
      const count = Math.ceil((tip - tail) / 3);
      for (let i = 0; i < count; i++) {
        const x = tail + (tip - tail) * i / count, y = tail + (tip - tail) * (i + 1) / count;
        bar([x, d * 0.8, h], [(x + y) / 2, 0, h + 1.5], 0.2);
        bar([(x + y) / 2, 0, h + 1.5], [y, d * 0.8, h], 0.2);
      }
      bar([d, 0, h], [0, 0, h + 6], 0.35);
    }
    bar([tail, 0, h + 1.5], [tip, 0, h + 1.5]);
    for (const x of [tail, tip * 0.75]) bar([0, 0, h + 6], [x, 0, h + 1.5], 0.16, dark);
    beam(at(tail, 0, h - 1), at(tail + 3, 0, h - 1), 2.3, 2.2, "#858581");
    beam(at(0, 0, h - 1), at(3, 0, h - 1), 2.6, 2.3, "#eae3ce");
    beam(at(1.2, 0, h - 0.9), at(3.1, 0, h - 0.9), 2.7, 1.3, "#38515b");
    bar([tip * 0.7, 0, h], [tip * 0.7, 0, h * 0.48], 0.16, dark);
    bar([tip * 0.7, 0, h * 0.48], [tip * 0.7, 0, h * 0.48 - 1.3], 0.85, "#c8542c");
    bar([0, 0, h + 6], [0, 0, h + 6.6], 0.5, beacon);
    bar([tip, 0, h + 1.4], [tip, 0, h + 1.9], 0.45, beacon);
  }
  return { id, open: true, hollow: true, foot: Math.round(floor * 10), corners, faces: [...faces.values()] };
}
