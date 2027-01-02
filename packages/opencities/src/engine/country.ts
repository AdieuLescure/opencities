import * as THREE from "three";
import { streamsOf } from "./streams.ts";
import { castOf } from "./sunny.ts";
import { bushFragment, bushVertex, cropFragment, cropVertex, meshFragment, meshVertex, poleFragment, poleVertex, soilFragment, soilVertex, sprigFragment, sprigVertex, wireFragment, wireVertex } from "./country-shaders.ts";
import { CANOPY, CROPS, FENCES, FLOORS, KINDS, LAWN, SECTOR, unpackLow } from "./country-format.mjs";
import { pasturesOf } from "./explore/cattle.ts";
import { twigs } from "./explore/twigs.ts";
import { barriersOf } from "./explore/barriers.ts";
import { UNDER } from "./explore/wheels.ts";
import { type Ground, portals } from "./hills.ts";
import type { Tunnel } from "./tunnel.ts";

/**
 * `country.json`, which builder/france-country.mjs writes. Everything is in tenths of a meter east and south of the place's middle.
 * A field is its crop, which way its rows run in degrees from the east, how far apart they are and where the first one lies in centimeters (0 where nobody saw them), and its outlines, each point as the change from the one before.
 * A span is its kind and its two ends: the number of a pole, or -1 and a spot on a wall.
 */
export type CountryFile = {
  half: number; fields: [crop: number, turn: number, gap: number, from: number, ...rings: number[][]][]; poles: number[]; spans: number[][]; boxes: number[]; towers: number[]; high: number[][]; sectors: string[];
  /** Tracks that aren't paved: 1 stone, 2 earth or 3 a footpath, then the width and the line. */ tracks: number[][]; /** Outlines of ditches. */ ditches: number[][];
  /** Streams: 0 for running water or 1 for a bed that is damp in summer, then for each point its spot in decimeters, the height of its water in centimeters, and its width, which is 0 where it runs under something. */ streams?: number[][];
  /** Where a stream goes under a road: its spot, the heights of the water and the road, its width, the way the road runs, and 1 where IGN knows a bridge. What the wall looks like is a guess. */ mouths?: number[][];
  /** What stands on the limits of plots: its kind, its height, and both ends. Then gates: their kind, spot, turn in degrees and width. */ fences: number[][]; gates: number[][];
  /** For each street of the scene, 1 where grass comes up to its left side, plus 2 for its right side. */ verges: number[];
};
type Skin = { defines: Record<string, number>; uniforms: Record<string, THREE.IUniform> };
type Spot = [x: number, z: number];
type Field = { crop: number; turn: number; gap: number; from: number; rings: Spot[][]; box: [number, number, number, number] };

/** How high a crop stands at the start of July, and how far apart its rows are, in meters. Heights and stages are typical ones for that week and not measured. */
const STANDS: Record<string, { high: number; rows: number; /** Meters between two plants in a row. */ step: number; size: number }> = {
  wheat: { high: 0.8, rows: 0.17, step: 0.34, size: 0.92 }, barley: { high: 0.13, rows: 0.3, step: 0.5, size: 0.2 }, maize: { high: 1.95, rows: 0.8, step: 0.34, size: 2.15 }, sunflower: { high: 1.4, rows: 0.75, step: 0.45, size: 1.55 },
  rape: { high: 0.13, rows: 0.3, step: 0.5, size: 0.2 }, soy: { high: 0.5, rows: 0.5, step: 0.42, size: 0.6 }, sorghum: { high: 1.0, rows: 0.5, step: 0.3, size: 1.15 }, meadow: { high: 0, rows: 1, step: 0.5, size: 0.42 }, fallow: { high: 0, rows: 1, step: 0.5, size: 0.7 }, vine: { high: 1.7, rows: 2.3, step: 1, size: 1 }, rows: { high: 0.42, rows: 1.1, step: 0.5, size: 0.55 },
};
const [WHEAT, BARLEY, MAIZE, SUNFLOWER, RAPE, SOY, SORGHUM, MEADOW, FALLOW, VINE, ROWS] = CROPS.map((_, i) => i);
/** How far each layer is drawn, in meters. A field sector has the same size as one of plants. */
const FAR = { large: { bushes: 1500, fine: 380, crops: 1900, fences: 420, leaves: 46, plants: 34 }, small: { bushes: 600, fine: 160, crops: 900, fences: 160, leaves: 22, plants: 16 } };
const MOST = { leaves: 26000, stalks: 14000, shapes: 11000 };

const dice = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

/** Triangles with a list of numbers for each corner. */
class Shape {
  at: number[] = []; normal: number[] = []; more: number[] = []; index: number[] = [];
  corner(p: number[], n: number[], ...more: number[]) { this.at.push(...p); this.normal.push(...n); this.more.push(...more); return this.at.length / 3 - 1; }
  quad(ps: number[][], n: number[], more: number[][]) { const [a, b, c, d] = ps.map((p, i) => this.corner(p, n, ...more[i])); this.index.push(a, b, c, a, c, d); }
  done(name: string, size: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.normal.map((v) => Math.round(v * 127))), 3, true)); g.setAttribute(name, new THREE.Float32BufferAttribute(this.more, size)); g.setIndex(this.index);
    return g;
  }
  /** A round post, or any beam with as many sides as asked, from one spot to another. */
  beam([x0, y0, z0]: number[], [x1, y1, z1]: number[], r0: number, r1: number, sides: number, stuff: number) {
    const way = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0).normalize(), u = Math.abs(way.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), v = new THREE.Vector3().crossVectors(way, u).normalize(); u.crossVectors(v, way).normalize();
    const rim = Array.from({ length: sides }, (_, i) => { const a = ((i + 0.5) / sides) * 2 * Math.PI, n = [0, 1, 2].map((k) => u.getComponent(k) * Math.cos(a) + v.getComponent(k) * Math.sin(a)); return [this.corner([x0 + n[0] * r0, y0 + n[1] * r0, z0 + n[2] * r0], n, stuff), this.corner([x1 + n[0] * r1, y1 + n[1] * r1, z1 + n[2] * r1], n, stuff)]; });
    rim.forEach(([a, b], i) => { const [c, d] = rim[(i + 1) % sides]; this.index.push(a, b, c, b, d, c); });
  }
  box([x, y, z]: number[], [w, h, d]: number[], stuff: number) {
    for (const [n, a, b] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) {
      const size = [w / 2, h / 2, d / 2], at = (i: number, j: number) => [0, 1, 2].map((k) => [x, y, z][k] + (n[k] + a[k] * i + b[k] * j) * size[k]);
      this.quad([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], n, [[stuff], [stuff], [stuff], [stuff]]);
    }
  }
}

/** Sutherland and Hodgman: an outline cut to a rectangle. */
function cutTo(ring: Spot[], [x0, z0, x1, z1]: number[]): Spot[] {
  let out = ring;
  for (const [k, edge, keep] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]] as const) {
    const now: Spot[] = [];
    out.forEach((b, i) => { const a = out.at(i - 1)!, p = (a[k] - edge) * keep >= 0, q = (b[k] - edge) * keep >= 0; if (p !== q) { const t = (edge - a[k]) / (b[k] - a[k]); now.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (q) now.push(b); });
    out = now;
    if (out.length < 3) return [];
  }
  return out;
}
const within = (x: number, z: number, rings: Spot[][]) => { let odd = false; for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = [ring[i], ring[j]]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd; } return odd; };

/** One square of low plants as a body with a rounded and uneven outline. `step` 2 joins four square meters into one, for plants far away. */
export function bushesOf(cells: Uint8Array, x0: number, z0: number, ground: Ground, step: 1 | 2, /** Draws the canopy of woods instead of the low plants. */ wood = false) {
  const mine = (v: number) => (wood ? v > CANOPY : v > LAWN && v <= CANOPY);
  const n = SECTOR / step, high = new Float32Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (step === 1) { const v = cells[r * n + c]; high[r * n + c] = mine(v) ? v / 10 : 0; continue; }
    const four = [0, 1, SECTOR, SECTOR + 1].map((d) => cells[r * 2 * SECTOR + c * 2 + d]).filter(mine);
    if (four.length > 1) high[r * n + c] = four.reduce((a, b) => a + b, 0) / four.length / 10;
  }
  const own = new Int32Array((n + 1) * (n + 1)).fill(-1), at: number[] = [], normal: number[] = [], up: number[] = [], foot: number[] = [], heights: number[] = [], index: number[] = [], h = (c: number, r: number) => (c < 0 || r < 0 || c >= n || r >= n ? 0 : high[r * n + c]);
  const corner = (c: number, r: number) => {
    const k = r * (n + 1) + c;
    if (own[k] >= 0) return own[k];
    const [a, b, d, e] = [h(c - 1, r - 1), h(c, r - 1), h(c - 1, r), h(c, r)], held = [a, b, d, e].filter(Boolean), wide = held.length, open = wide < 4, gx = (a + d - b - e) / 2, gz = (a + b - d - e) / 2;
    const wx = x0 + c * step, wz = z0 + r * step, tall = (held.reduce((s, v) => s + v, 0) / wide) * (open ? 0.86 : 1.04) * (0.9 + 0.2 * dice(wx, wz)), off = step * 0.22, x = wx + (dice(wx, wz + 5) - 0.5) * 2 * off, z = wz + (dice(wx + 9, wz) - 0.5) * 2 * off, y = ground(x, z), long = Math.hypot(gx, gz) || 1, out = open ? 1 : Math.min(0.6, long);
    own[k] = at.length / 3;
    at.push(x, y + tall, z, x, y - 0.15, z);
    for (const [side, lift] of [[out, open ? 0.75 : 1], [1, 0.15]]) { const [nx, nz] = [(gx / long) * side, (gz / long) * side], size = Math.hypot(nx, lift, nz) || 1; normal.push((nx / size) * 127, (lift / size) * 127, (nz / size) * 127); }
    up.push(1, 0); foot.push(y - 0.15, y - 0.15); heights.push(tall, tall);
    return own[k];
  };
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!high[r * n + c]) continue;
    const [a, b, d, e] = [corner(c, r), corner(c + 1, r), corner(c, r + 1), corner(c + 1, r + 1)];
    index.push(a, d, b, b, d, e);
    for (const [i, j, p, q] of [[c, r - 1, b, a], [c, r + 1, d, e], [c - 1, r, a, d], [c + 1, r, e, b]]) if (!h(i, j)) index.push(p, p + 1, q, q, p + 1, q + 1);
  }
  if (!index.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(normal), 3, true)); g.setAttribute("aUp", new THREE.BufferAttribute(new Uint8Array(up), 1)); g.setAttribute("aFoot", new THREE.Float32BufferAttribute(foot, 1)); g.setAttribute("aTall", new THREE.Float32BufferAttribute(heights, 1)); g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** The standing crops inside one square: their tops on the ground's own slope, their sides along the edge of each field, and vines as rows. */
export function cropsOf(fields: Field[], [x0, z0, x1, z1]: [number, number, number, number], ground: Ground) {
  const CELL = 16, at: number[] = [], normal: number[] = [], about: number[] = [], rows: number[] = [], index: number[] = [];
  for (const f of fields) {
    const name = CROPS[f.crop], { high, rows: usual } = STANDS[name], a = (f.turn * Math.PI) / 180, gap = f.gap || usual, across = [-Math.sin(a), Math.cos(a), gap, f.from];
    if (!high) continue;
    const put = (x: number, z: number, top: number, n: number[], tall = high, lift = 0) => { at.push(x, ground(x, z) + lift, z); normal.push(...n.map((v) => v * 127)); about.push(f.crop, top, tall); rows.push(...across); return at.length / 3 - 1; };
    const wall = (p: Spot, q: Spot, tall = high, lift = 0, both = false) => { const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, n = [(q[1] - p[1]) / long, 0.1, -(q[0] - p[0]) / long], [i, j, k, l] = [put(...p, 0, n, tall, lift), put(...q, 0, n, tall, lift), put(...q, 1, n, tall, lift), put(...p, 1, n, tall, lift)]; index.push(i, j, k, i, k, l); if (both) index.push(i, k, j, i, l, k); };
    if (f.crop === VINE) {
      // One row after another, from one side of the field to the other, in pieces that follow the ground.
      const [nx, nz] = across, corners = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => x * nx + z * nz), low = Math.min(...corners), most = Math.max(...corners);
      for (let line = Math.ceil((low - f.from) / gap); line * gap + f.from < most; line++) {
        const d = line * gap + f.from, cuts: number[] = [];
        for (const ring of f.rings) ring.forEach((q, i) => { const p = ring.at(i - 1)!, u = p[0] * nx + p[1] * nz - d, v = q[0] * nx + q[1] * nz - d; if (u > 0 !== v > 0) { const t = u / (u - v), x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; cuts.push(x * -nz + z * nx); } });
        cuts.sort((p, q) => p - q);
        const spot = (t: number, side: number): Spot => [nx * (d + side) - nz * t, nz * (d + side) + nx * t];
        // Room for a tractor to turn at both ends.
        for (let i = 0; i + 1 < cuts.length; i += 2) for (let t = cuts[i] + 3; t < cuts[i + 1] - 4; t += 4) {
          const mid = spot(t + 2, 0); if (mid[0] < x0 || mid[0] >= x1 || mid[1] < z0 || mid[1] >= z1) continue;
          const end = Math.min(t + 4, cuts[i + 1] - 3), tall = 1.05 + 0.25 * dice(line, Math.round(t)), half = 0.2 + 0.1 * dice(Math.round(t), line), top = [spot(t, -half), spot(end, -half), spot(end, half), spot(t, half)];
          wall(spot(end, -half), spot(t, -half), tall, 0.45); wall(spot(t, half), spot(end, half), tall, 0.45);
          const [p, q, r, s] = top.map((v) => put(...v, 1, [0, 1, 0], tall, 0.45)); index.push(p, r, q, p, s, r, p, q, r, p, r, s);
        }
      }
      continue;
    }
    for (let x = Math.max(x0, Math.floor(f.box[0] / CELL) * CELL); x < Math.min(x1, f.box[2]); x += CELL) for (let z = Math.max(z0, Math.floor(f.box[1] / CELL) * CELL); z < Math.min(z1, f.box[3]); z += CELL) {
      const pieces = f.rings.map((ring) => cutTo(ring, [x, z, x + CELL, z + CELL])), [outer, ...holes] = pieces;
      if (outer.length < 3) continue;
      const v = [outer, ...holes.filter((h) => h.length > 2)].map((r) => r.map((p) => new THREE.Vector2(...p))), first = at.length / 3;
      for (const p of v.flat()) put(p.x, p.y, 1, [0, 1, 0]);
      // The scene's south is down on paper, so triangles turn the other way.
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v[0], v.slice(1))) { const all = v.flat(), turn = (all[j].x - all[i].x) * (all[k].y - all[i].y) - (all[j].y - all[i].y) * (all[k].x - all[i].x); index.push(first + i, first + (turn > 0 ? k : j), first + (turn > 0 ? j : k)); }
    }
    for (const ring of f.rings) ring.forEach((q, i) => {
      const p = ring.at(i - 1)!, long = Math.hypot(q[0] - p[0], q[1] - p[1]), pieces = Math.max(1, Math.ceil(long / 8)), on = (t: number): Spot => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      for (let k = 0; k < pieces; k++) { const m = on((k + 0.5) / pieces); if (m[0] >= x0 && m[0] < x1 && m[1] >= z0 && m[1] < z1) wall(on(k / pieces), on((k + 1) / pieces), high, 0, true); }
    });
  }
  if (!index.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(normal), 3, true)); g.setAttribute("aField", new THREE.Float32BufferAttribute(about, 3)); g.setAttribute("aRows", new THREE.Float32BufferAttribute(rows, 4)); g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** Two crossed cards, one meter wide and high. */
const cards = (count: number, low = 0) => { const s = new Shape(); for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI + 0.3, [c, d] = [Math.cos(a) / 2, Math.sin(a) / 2]; s.quad([[-c, low, -d], [c, low, d], [c, 1 + low, d], [-c, 1 + low, -d]], [-d * 2, 0, c * 2], [[0, 0, 0, 0], [1, 0, 0, 0], [1, 1, 0, 0], [0, 1, 0, 0]]); } return s; };
/** A twig one meter long that grows to the east, as two crossed cards. */
const spray = () => { const s = new Shape(), uv = [[0, 0, 0, 0], [1, 0, 0, 0], [1, 1, 0, 0], [0, 1, 0, 0]]; s.quad([[0, 0.02, -0.48], [1, 0.08, -0.48], [1, 0.08, 0.48], [0, 0.02, 0.48]], [0, 1, 0], uv); s.quad([[0, -0.48, 0], [1, -0.48, 0.06], [1, 0.48, 0.06], [0, 0.48, 0]], [0, 0, 1], uv); return s; };
/** A bare trunk one meter high with two boughs. */
const trunk = () => { const s = new Shape(), post = ([x0, y0, z0]: number[], [x1, y1, z1]: number[], r0: number, r1: number) => { for (let i = 0; i < 6; i++) { const [a, b] = [i, i + 1].map((k) => (k / 6) * 2 * Math.PI), on = (x: number, y: number, z: number, r: number, t: number) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r]; s.quad([on(x0, y0, z0, r0, a), on(x0, y0, z0, r0, b), on(x1, y1, z1, r1, b), on(x1, y1, z1, r1, a)], [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)], Array(4).fill([0, 0, 0, 0])); } }; post([0, 0, 0], [0.02, 1, 0.01], 0.017, 0.009); post([0.01, 0.55, 0], [0.17, 0.92, 0.05], 0.007, 0.003); post([0.01, 0.66, 0], [-0.13, 0.95, -0.08], 0.006, 0.003); return s; };
/** A stalk with leaves that arch outward, one meter high. `flower` puts a sunflower on it, and `tassel` the top of maize or sorghum. */
function plant({ leaves, long, wide, from, to, flower, tassel, stalk = 0.012 }: { leaves: number; long: number; wide: number; from: number; to: number; flower?: boolean; tassel?: boolean; stalk?: number }) {
  const s = new Shape(), tip = flower ? 0.93 : 0.96;
  for (const a of [0, 2.1, 4.2]) { const [x, z, u, w] = [Math.cos(a) * stalk, Math.sin(a) * stalk, Math.cos(a + 2.1) * stalk, Math.sin(a + 2.1) * stalk]; s.quad([[x, 0, z], [u, 0, w], [u, tip, w], [x, tip, z]], [Math.cos(a + 1), 0, Math.sin(a + 1)], Array(4).fill([0, 0, 0, 0])); }
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.4, y = from + ((to - from) * i) / Math.max(1, leaves - 1), [c, d] = [Math.cos(a), Math.sin(a)], reach = long * (1 - 0.35 * (i / leaves)), half = wide * (1 - 0.3 * (i / leaves)), on = (r: number, h: number, side: number) => [c * r - d * side, y + h, d * r + c * side], n = [c * 0.4, 0.9, d * 0.4], one = [0, 0, 1, 0];
    s.quad([on(0.01, 0, -half * 0.4), on(0.01, 0, half * 0.4), on(reach * 0.55, long * 0.35, half), on(reach * 0.55, long * 0.35, -half)], n, [one, one, one, one]);
    s.quad([on(reach * 0.55, long * 0.35, -half), on(reach * 0.55, long * 0.35, half), on(reach, long * 0.08, half * 0.15), on(reach, long * 0.08, -half * 0.15)], n, [one, one, one, one]);
  }
  if (flower) {
    // Open flowers look to the east, a little downward.
    const mid = [0.05, 0.95, 0], ring = (r: number, k: number, out: number) => { const a = (k / 10) * 2 * Math.PI; return [mid[0] + out - Math.sin(a) * r * 0.2, mid[1] + Math.sin(a) * r, Math.cos(a) * r]; };
    for (let k = 0; k < 10; k += 2) s.quad([[mid[0] + 0.012, mid[1], 0], ring(0.055, k, 0.012), ring(0.055, k + 1, 0.012), ring(0.055, k + 2, 0.012)], [0.97, -0.2, 0], Array(4).fill([0, 0, 3, 0]));
    for (let k = 0; k < 10; k++) s.quad([ring(0.05, k, 0), ring(0.05, k + 1, 0), ring(0.105, k + 0.75, 0.006), ring(0.105, k + 0.25, 0.006)], [0.97, -0.2, 0], Array(4).fill([0, 0, 2, 0]));
  }
  if (tassel) for (const a of [0, 1.05, 2.1]) { const [c, d] = [Math.cos(a) * 0.03, Math.sin(a) * 0.03]; s.quad([[-c * 0.3, 0.92, -d * 0.3], [c * 0.3, 0.92, d * 0.3], [c, 1.02, d], [-c, 1.02, -d]], [d, 0.3, -c].map((v) => v * 8 / Math.hypot(d * 8, 2.4, c * 8)), Array(4).fill([0, 0, 4, 0])); }
  return s;
}

/** Plants that stand around someone. They are set again after every few meters. */
class Sprigs {
  readonly mesh: THREE.Mesh; private readonly g = new THREE.InstancedBufferGeometry(); private readonly spot: THREE.InstancedBufferAttribute; private readonly own: THREE.InstancedBufferAttribute; count = 0; private readonly most: number;
  constructor(shape: Shape, most: number, paint: THREE.Material) {
    this.most = most;
    const b = shape.done("aPart", 4);
    for (const k of ["position", "normal", "aPart"]) this.g.setAttribute(k, b.getAttribute(k));
    this.g.setIndex(b.index); this.g.instanceCount = 0;
    this.g.setAttribute("aSpot", (this.spot = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4))); this.g.setAttribute("aOwn", (this.own = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3)));
    this.mesh = new THREE.Mesh(this.g, paint); this.mesh.frustumCulled = false;
  }
  start() { this.count = 0; }
  put(x: number, y: number, z: number, size: number, turn: number, seed: number, kind: number) { if (this.count >= this.most) return; this.spot.setXYZW(this.count, x, y, z, size); this.own.setXYZ(this.count++, turn, seed, kind); }
  end(show = true) { if (!show) this.count = 0; this.g.instanceCount = this.count; this.mesh.visible = this.count > 0; if (!this.count) return; for (const [a, size] of [[this.spot, 4], [this.own, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * size); a.needsUpdate = true; } }
  dispose() { this.g.dispose(); }
}

/** A lattice pylon one meter high, which each real one stretches to its own height. Its arms reach across the line. */
function lattice() {
  const s = new Shape(), half = (y: number) => (y < 0.62 ? 0.105 - (0.105 - 0.028) * (y / 0.62) : 0.028 - 0.014 * ((y - 0.62) / 0.38)), levels = [0, 0.16, 0.3, 0.42, 0.53, 0.62, 0.72, 0.82, 0.92, 1], corner = (y: number, k: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]][k % 4].map((v) => v * half(y));
  for (let i = 0; i + 1 < levels.length; i++) for (let k = 0; k < 4; k++) {
    const [a, b] = [levels[i], levels[i + 1]], [p, q, r, t] = [corner(a, k), corner(b, k), corner(a, k + 1), corner(b, k + 1)];
    s.beam([p[0], a, p[1]], [q[0], b, q[1]], 0.0042, 0.0038, 4, 1);
    s.beam([p[0], a, p[1]], [t[0], b, t[1]], 0.0022, 0.0022, 3, 1); s.beam([r[0], a, r[1]], [q[0], b, q[1]], 0.0022, 0.0022, 3, 1);
  }
  for (const [y, reach] of ARMS) for (const side of [-1, 1]) for (const z of [-1, 1]) { s.beam([side * half(y), y, z * half(y)], [side * reach, y, 0], 0.0026, 0.0016, 3, 1); s.beam([side * half(y + 0.05), y + 0.05, z * half(y)], [side * reach, y, 0], 0.0022, 0.0016, 3, 1); }
  return s;
}
const ARMS = [[0.66, 0.15], [0.78, 0.18], [0.9, 0.13]] as const;
/** Usual heights of pylons in meters, for those that the map gives none. */
const USUAL: Record<number, number> = { 63: 22, 90: 24, 225: 34, 400: 45 };

/** The overhead network: poles, crossarms, transformers, cabins, pylons, and wires that sag between them. */
function network(file: CountryFile, ground: Ground, skin: Skin) {
  const group = new THREE.Group(), owned: { dispose(): void }[] = [];
  /** Wires and poles in squares, so only those in the picture are drawn. A wire fades away at a distance, and its square stays out of the picture from there on. */
  const WIDE = 1200, squares = new Map<string, { along: number[]; at: number[]; thick: number[]; index: number[]; reach: number }>(), parts: { mesh: THREE.Mesh; reach: number }[] = [];
  const wire = (a: THREE.Vector3, b: THREE.Vector3, wide: number, loose = 1) => {
    const reach = wide > 0.032 ? 2600 : 750, key = `${Math.floor((a.x + b.x) / 2 / WIDE)},${Math.floor((a.z + b.z) / 2 / WIDE)},${reach}`;
    let square = squares.get(key); if (!square) squares.set(key, (square = { along: [], at: [], thick: [], index: [], reach }));
    const { along, at, thick, index } = square;
    const flat = Math.hypot(b.x - a.x, b.z - a.z), sag = (flat * 0.005 + (flat * flat) / 6000) * loose, pieces = Math.max(1, Math.min(12, Math.ceil(flat / 9))), on = (t: number) => new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -4 * sag * t * (1 - t), 0));
    for (let i = 0; i <= pieces; i++) {
      const t = i / pieces, p = on(t), way = on(Math.min(1, t + 0.02)).sub(on(Math.max(0, t - 0.02))).normalize(), k = at.length / 3;
      for (const side of [-1, 1]) { at.push(p.x, p.y, p.z); along.push(way.x, way.y, way.z, side); thick.push(wide); }
      if (i) index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  };
  const poles = Array.from({ length: file.poles.length / 3 }, (_, i) => { const [x, z, kind] = file.poles.slice(i * 3, i * 3 + 3); return { x: x / 10, z: z / 10, y: ground(x / 10, z / 10), kind, turn: [0, 0] as [number, number], seed: dice(x, z) }; });
  const spans = file.spans.map(([kind, ...rest]) => { const ends: { pole: number; x: number; z: number }[] = []; for (let i = 0; i < rest.length; ) { if (rest[i] < 0) { ends.push({ pole: -1, x: rest[i + 1] / 10, z: rest[i + 2] / 10 }); i += 3; } else { const p = poles[rest[i]]; ends.push({ pole: rest[i++], x: p.x, z: p.z }); } } return { kind, ends }; });
  // A crossarm stands across the line. The two ways a line can run count as one, so their angle is doubled first.
  for (const { kind, ends: [a, b] } of spans) if (kind & KINDS.middle) { const t = 2 * Math.atan2(b.z - a.z, b.x - a.x); for (const e of [a, b]) if (e.pole >= 0) { poles[e.pole].turn[0] += Math.cos(t); poles[e.pole].turn[1] += Math.sin(t); } }
  const way = (p: (typeof poles)[number]) => Math.atan2(p.turn[1], p.turn[0]) / 2, arms = [-0.75, 0, 0.75];
  const HIGH = 10.6, LOW = 7.6;
  for (const { kind, ends } of spans) {
    const spot = (e: (typeof ends)[number], arm: number) => {
      const p = poles[e.pole];
      if (!p) return new THREE.Vector3(e.x, ground(e.x, e.z) + (kind & KINDS.middle ? 7 : 4.8), e.z);
      if (!(kind & KINDS.middle)) return new THREE.Vector3(p.x, p.y + LOW, p.z);
      const t = way(p) + Math.PI / 2, off = arms[arm]; return new THREE.Vector3(p.x + Math.cos(t) * off, p.y + HIGH + (arm === 1 ? 0.42 : 0.28), p.z + Math.sin(t) * off);
    };
    if (!(kind & KINDS.middle)) { wire(spot(ends[0], 0), spot(ends[1], 0), 0.03); continue; }
    // Two crossarms may be turned against each other, and the wires never cross.
    const [a, b] = ends.map((e) => [0, 1, 2].map((i) => spot(e, i))), cross = a[0].distanceTo(b[0]) + a[2].distanceTo(b[2]) > a[0].distanceTo(b[2]) + a[2].distanceTo(b[0]);
    for (const i of [0, 1, 2]) wire(a[i], b[cross ? 2 - i : i], 0.016);
  }
  const paint = new THREE.ShaderMaterial({ defines: { ...skin.defines, MANY: 1 }, vertexShader: poleVertex, fragmentShader: poleFragment, uniforms: skin.uniforms, side: THREE.DoubleSide }), cast = skin.defines?.SUNNY ? castOf(poleVertex, skin.uniforms, { defines: { MANY: 1 } }) : null; owned.push(paint); if (cast) owned.push(cast);
  type Stand = { x: number; y: number; z: number; turn: number; size?: number; seed: number };
  const seat = new THREE.Object3D(), many = (shape: Shape, all: Stand[]) => {
    const cells = new Map<string, Stand[]>(), whole = shape.done("aStuff", 1); owned.push(whole);
    for (const p of all) { const k = `${Math.floor(p.x / WIDE)},${Math.floor(p.z / WIDE)}`, l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); }
    for (const list of cells.values()) some(whole, list);
  }, some = (whole: THREE.BufferGeometry, list: Stand[]) => {
    // The squares share one shape, and each has its own list of spots.
    const g = new THREE.BufferGeometry().setIndex(whole.index); for (const k in whole.attributes) g.setAttribute(k, whole.attributes[k]);
    const m = new THREE.InstancedMesh(g, paint, list.length);
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((p) => [p.seed, 0])), 2));
    list.forEach((p, i) => { seat.position.set(p.x, p.y, p.z); seat.rotation.set(0, -p.turn, 0); seat.scale.setScalar(p.size ?? 1); seat.updateMatrix(); m.setMatrixAt(i, seat.matrix); });
    m.computeBoundingSphere(); if (cast) m.userData.casts = cast; owned.push(g, m); group.add(m);
  };
  const low = new Shape(), middle = new Shape(), drum = new Shape(), cabin = new Shape();
  low.beam([0, -0.5, 0], [0, LOW + 0.45, 0], 0.15, 0.095, 8, 0); low.box([0.13, LOW, 0], [0.1, 0.16, 0.06], 1);
  middle.beam([0, -0.5, 0], [0, HIGH + 0.25, 0], 0.19, 0.115, 8, 0); middle.box([0, HIGH, 0], [0.09, 0.09, 1.75], 1);
  for (const z of arms) middle.beam([0, HIGH + 0.04, z], [0, HIGH + (z ? 0.28 : 0.42), z], 0.045, 0.03, 6, 2);
  drum.box([0.45, 6.3, 0], [0.62, 0.95, 0.75], 3); drum.box([0.22, 6.0, 0], [0.4, 0.08, 0.2], 1); for (const z of [-0.22, 0, 0.22]) drum.beam([0.45, 6.77, z], [0.45, 7.02, z], 0.04, 0.025, 6, 2);
  cabin.box([0, 0.95, 0], [2.6, 1.9, 1.9], 4); cabin.box([0, 1.95, 0], [2.8, 0.16, 2.1], 1); cabin.box([0, 0.9, 0.96], [1.3, 1.6, 0.04], 5);
  const stand = (p: (typeof poles)[number]) => ({ x: p.x, y: p.y, z: p.z, turn: way(p), seed: p.seed });
  many(low, poles.filter((p) => !(p.kind & KINDS.middle)).map(stand)); many(middle, poles.filter((p) => p.kind & KINDS.middle).map(stand)); many(drum, poles.filter((p) => p.kind & KINDS.transformer).map(stand));
  many(cabin, Array.from({ length: file.boxes.length / 2 }, (_, i) => { const [x, z] = [file.boxes[i * 2] / 10, file.boxes[i * 2 + 1] / 10]; return { x, y: ground(x, z) - 0.05, z, turn: dice(x, z) * 3.1, seed: 0.5 }; }));
  // Each pylon carries the line that bends at its foot, and stands across it.
  const towers = Array.from({ length: file.towers.length / 3 }, (_, i) => { const [x, z, high] = file.towers.slice(i * 3, i * 3 + 3); return { x: x / 10, z: z / 10, y: ground(x / 10, z / 10), high, turn: [0, 0] as [number, number], used: false }; });
  for (const [kv, ...line] of file.high) {
    const usual = USUAL[kv] ?? 22, spots = Array.from({ length: line.length / 2 }, (_, i) => { const x = line[i * 2] / 10, z = line[i * 2 + 1] / 10, own = towers.filter((t) => Math.hypot(t.x - x, t.z - z) < 12).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; if (own) { own.used = true; own.high ||= usual; } return own ?? { x, z, y: ground(x, z), high: usual, turn: [0, 0] as [number, number], used: false }; });
    spots.forEach((s, i) => { if (i) { const p = spots[i - 1], t = 2 * Math.atan2(s.z - p.z, s.x - p.x); for (const q of [s, p]) { q.turn[0] += Math.cos(t); q.turn[1] += Math.sin(t); } } });
    for (let i = 1; i < spots.length; i++) {
      const hang = (t: (typeof spots)[number]) => { const a = Math.atan2(t.turn[1], t.turn[0]) / 2 + Math.PI / 2; return ARMS.flatMap(([y, reach]) => [-1, 1].map((side) => new THREE.Vector3(t.x + Math.cos(a) * reach * t.high * side, t.y + (y - 0.03) * t.high, t.z + Math.sin(a) * reach * t.high * side))); };
      const [a, b] = [hang(spots[i - 1]), hang(spots[i])], cross = a[0].distanceTo(b[0]) > a[0].distanceTo(b[1]);
      for (let k = 0; k < 6; k++) wire(a[k], b[cross ? k ^ 1 : k], 0.035, 1.1);
    }
  }
  many(lattice(), towers.map((t) => ({ x: t.x, y: t.y, z: t.z, turn: Math.atan2(t.turn[1], t.turn[0]) / 2 + Math.PI / 2, size: t.high || USUAL[63], seed: 0.5 })));
  const wires = new THREE.ShaderMaterial({ vertexShader: wireVertex, fragmentShader: wireFragment, uniforms: skin.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  owned.push(wires);
  for (const { at, along, thick, index, reach } of squares.values()) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 4)); g.setAttribute("aThick", new THREE.Float32BufferAttribute(thick, 1)); g.setIndex(index);
    g.computeBoundingSphere(); g.boundingSphere!.radius += 4;
    const mesh = new THREE.Mesh(g, wires); mesh.renderOrder = 12; owned.push(g); group.add(mesh); parts.push({ mesh, reach });
  }
  // The shader fades a wire by its depth, which is less than its distance at the edge of a wide picture.
  const follow = (eye: THREE.Vector3) => { for (const { mesh, reach } of parts) { const s = mesh.geometry.boundingSphere!; mesh.visible = s.center.distanceTo(eye) - s.radius < reach * 1.5; } };
  return { group, follow, dispose() { for (const o of owned) o.dispose(); } };
}

/** The fences, walls and gates of one square. Walls and posts are solid, and wire mesh lets the view through. */
function fencesIn({ fences, gates }: { fences: number[][]; gates: number[][] }, ground: Ground, solid: THREE.Material, open: THREE.Material) {
  const s = new Shape(), at: number[] = [], normal: number[] = [], about: number[] = [], index: number[] = [], out = new THREE.Group();
  /** A sheet of wire or bars from one spot to another. `kind`: 0 mesh, 1 bars, 2 wires of a pasture. */
  const sheet = ([ax, ay, az]: number[], [bx, by, bz]: number[], low: number, high: number, kind: number, along: number) => { const long = Math.hypot(bx - ax, bz - az), n = [-(bz - az) / long, 0, (bx - ax) / long], k = at.length / 3; at.push(ax, ay + low, az, bx, by + low, bz, bx, by + high, bz, ax, ay + high, az); for (let i = 0; i < 4; i++) normal.push(...n); about.push(along, 0, kind, high - low, along + long, 0, kind, high - low, along + long, high - low, kind, high - low, along, high - low, kind, high - low); index.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  /** A straight wall between two spots, as a prism that follows the ground. */
  const wall = ([ax, ay, az]: number[], [bx, by, bz]: number[], high: number, thick: number, stuff: number, /** How far it reaches below its spots. */ deep = 0.3) => {
    const long = Math.hypot(bx - ax, bz - az), [nx, nz] = [(-(bz - az) / long) * thick / 2, ((bx - ax) / long) * thick / 2], p = (e: number[], side: number, h: number) => [e[0] + nx * side, e[1] + h, e[2] + nz * side], [a, b] = [[ax, ay, az], [bx, by, bz]], m = [[stuff], [stuff], [stuff], [stuff]], u = [nx / (thick / 2), 0, nz / (thick / 2)];
    s.quad([p(a, 1, -deep), p(b, 1, -deep), p(b, 1, high), p(a, 1, high)], u, m); s.quad([p(b, -1, -deep), p(a, -1, -deep), p(a, -1, high), p(b, -1, high)], u.map((v) => -v), m); s.quad([p(a, 1, high), p(b, 1, high), p(b, -1, high), p(a, -1, high)], [0, 1, 0], m);
    for (const [e, w] of [[a, -1], [b, 1]] as const) s.quad([p(e, 1, -deep), p(e, -1, -deep), p(e, -1, high), p(e, 1, high)], [((bx - ax) / long) * w, 0, ((bz - az) / long) * w], m);
  };
  const spot = (x: number, z: number) => [x, ground(x, z), z];
  for (const [kind, h, x0, z0, x1, z1] of fences) {
    const [a, b] = [[x0 / 10, z0 / 10], [x1 / 10, z1 / 10]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), high = h / 10, gap = kind === FENCES.pasture ? 4 : 2.5, pieces = Math.max(1, Math.round(long / gap)), taste = dice(Math.round(a[0] / 25), Math.round(a[1] / 25));
    if (long < 0.4) continue;
    for (let i = 0; i <= pieces; i++) {
      const on = (t: number) => spot(a[0] + ((b[0] - a[0]) * t) / pieces, a[1] + ((b[1] - a[1]) * t) / pieces), p = on(i), q = i < pieces ? on(i + 1) : null;
      if (kind === FENCES.pasture) { const lean = (dice(p[0], p[2]) - 0.5) * 0.12; s.beam([p[0], p[1] - 0.3, p[2]], [p[0] + lean, p[1] + high + 0.12, p[2] + lean], 0.055, 0.045, 5, 7); if (q) sheet(p, q, 0, high, 2, 0); }
      else if (kind === FENCES.meshGuess) { s.beam([p[0], p[1] - 0.2, p[2]], [p[0], p[1] + high + 0.04, p[2]], 0.022, 0.022, 4, taste < 0.6 ? 5 : 1); if (q) sheet(p, q, 0.03, high, 0, (i * long) / pieces); }
      else if (q) { wall(p, q, high, 0.2, taste < 0.7 ? 8 : 9); wall(p.map((v, k) => v + (k === 1 ? high : 0)), q.map((v, k) => v + (k === 1 ? high : 0)), 0.05, 0.27, 9, 0.01); if (kind === FENCES.railGuess) sheet(p, q, high + 0.05, high + 0.75, 1, (i * long) / pieces); }
    }
  }
  for (const [kind, x, z, turn, w] of gates) {
    // Two pillars, two leaves between them, and a mailbox on one side.
    const t = (turn * Math.PI) / 180, [dx, dz] = [Math.cos(t), Math.sin(t)], half = w / 20, at2 = (d: number) => spot(x / 10 + dx * d, z / 10 + dz * d), [a, m, b] = [at2(-half), at2(0), at2(half)], taste = dice(Math.round(x), Math.round(z));
    for (const e of [a, b]) { wall([e[0] - dx * 0.17, e[1], e[2] - dz * 0.17], [e[0] + dx * 0.17, e[1], e[2] + dz * 0.17], 1.62, 0.34, 8); wall([e[0] - dx * 0.21, e[1] + 1.62, e[2] - dz * 0.21], [e[0] + dx * 0.21, e[1] + 1.62, e[2] + dz * 0.21], 0.07, 0.42, 9, 0.01); }
    const inner = (e: number[], side: number) => [e[0] + dx * side, e[1], e[2] + dz * side];
    for (const [p, q] of [[inner(a, 0.2), inner(m, -0.02)], [inner(m, 0.02), inner(b, -0.2)]]) { if (kind === 1) sheet(p, q, 0.08, 1.45, 1, 0); else { const up = 0.08; wall([p[0], p[1] + up + 0.3, p[2]], [q[0], q[1] + up + 0.3, q[2]], 1.05, 0.05, kind === 2 ? 10 : 11); } }
    const post = at2(half + 0.55); s.beam([post[0], post[1] - 0.1, post[2]], [post[0], post[1] + 1.05, post[2]], 0.025, 0.025, 4, 1); wall([post[0] - dx * 0.17, post[1] + 1.35, post[2] - dz * 0.17], [post[0] + dx * 0.17, post[1] + 1.35, post[2] + dz * 0.17], 0.04, 0.3, taste < 0.5 ? 5 : 1);
  }
  if (s.index.length) out.add(new THREE.Mesh(s.done("aStuff", 1), solid));
  if (index.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute("aSheet", new THREE.Float32BufferAttribute(about, 4)); g.setIndex(index); const m = new THREE.Mesh(g, open); m.renderOrder = 11; out.add(m); }
  return out;
}

/** Everything in the country around a town that isn't a tree, a road or a building. `where` is the folder of the place. */
/** The end walls of culverts, with a dark opening. Where IGN knows a bridge, they rise above the road as a parapet. */
function mouthsAt(list: number[][]) {
  const s = new Shape(), seat = new THREE.Object3D(), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (const [x, z, y, top, wide, turn, wall] of list) {
    const from = s.at.length, low = y / 100, high = top / 100 + (wall ? 0.75 : 0.02), w = wide / 10, open = Math.min(high - low - (wall ? 1.05 : 0.3), 1.3), hole = Math.max(0.7, w * 0.8);
    s.box([0, (low - 0.6 + high) / 2, 0], [w + 2.4, high - low + 0.6, 0.34], 9);
    s.box([0, high + 0.04, 0], [w + 2.6, 0.12, 0.46], 9);
    if (open > 0.25) s.box([0, low - 0.3 + (open + 0.3) / 2, 0], [hole, open + 0.3, 0.37], 12);
    seat.position.set(x / 10, 0, z / 10); seat.rotation.y = (-turn * Math.PI) / 180; seat.updateMatrix();
    for (let k = from; k < s.at.length; k += 3) { p.fromArray(s.at, k).applyMatrix4(seat.matrix).toArray(s.at, k); n.fromArray(s.normal, k).transformDirection(seat.matrix).toArray(s.normal, k); }
  }
  return s.index.length ? s.done("aStuff", 1) : null;
}

export function buildCountry(file: CountryFile, ground: Ground, skin: Skin, { small, where, wake, roads, surface, tunnels }: { tunnels?: Tunnel[]; small: boolean; where: string; wake: () => void; roads: number[][]; /** What a network of streets has at a spot, where a place has one. */ surface?: (x: number, z: number) => string | null }) {
  const far = small ? FAR.small : FAR.large, group = new THREE.Group(), stop = new AbortController(), eye = new THREE.Vector3(1e6, 0, 0), kinds = new Set(file.sectors);
  const own = (reach: number) => ({ ...skin.uniforms, uEye: { value: eye }, uReach: { value: reach }, uPixel: pixel, uNearby: nearby, uTwigs: sheet }), pixel = { value: 0.001 }, nearby = { value: 0 }, sheet: { value: THREE.Texture | null } = { value: null };
  const paints = {
    bush: new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: bushVertex, fragmentShader: bushFragment, uniforms: own(far.bushes), side: THREE.DoubleSide }), crop: new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: cropVertex, fragmentShader: cropFragment, uniforms: own(far.crops), side: THREE.FrontSide }),
    leaf: new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: sprigVertex, fragmentShader: sprigFragment, uniforms: own(far.leaves), side: THREE.DoubleSide }), plant: new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: sprigVertex, fragmentShader: sprigFragment, uniforms: own(far.plants), side: THREE.DoubleSide }),
    soil: new THREE.ShaderMaterial({ defines: { ...skin.defines }, vertexShader: soilVertex, fragmentShader: soilFragment, uniforms: own(far.plants), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  };
  if (tunnels) portals(paints.soil, tunnels);
  // What each of these leaves in the shadow pictures.
  const sunny = !!skin.defines?.SUNNY, twig = "varying vec2 vUv2; varying vec3 vOwn2; uniform sampler2D uTwigs;", casts = {
    bush: castOf(bushVertex, own(far.bushes), { cover: 0.85, head: "varying float vTall; varying float vUp;", cut: "if (vTall > 4.0 && vUp < 0.34) discard;" }),
    leaf: castOf(sprigVertex, own(far.leaves), { cover: 0.7, head: twig, cut: "if (vOwn2.z < -0.5 && texture2D(uTwigs, (vec2(floor(vOwn2.y * 1.99), 0.0) + clamp(vUv2, 0.01, 0.99)) * 0.25).a < 0.4) discard;" }),
    plant: castOf(sprigVertex, own(far.plants), { cover: 0.6 }), pole: castOf(poleVertex, skin.uniforms),
  };
  const lines = network(file, ground, { defines: skin.defines, uniforms: { ...skin.uniforms, uPixel: pixel } }); group.add(lines.group);
  const fields = file.fields.map(([crop, turn, gap, from, ...rings]): Field => { const out = rings.map((r) => { let [x, z] = [0, 0]; return Array.from({ length: r.length / 2 }, (_, i): Spot => [(x += r[i * 2]) / 10, (z += r[i * 2 + 1]) / 10]); }), xs = out[0].map((p) => p[0]), zs = out[0].map((p) => p[1]); return { crop, turn, gap: gap / 100, from: from / 100, rings: out, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }; });
  const brooks = streamsOf(file.streams ?? [], { defines: skin.defines, uniforms: own(far.fine) }); if (brooks) group.add(brooks.mesh);
  const mouths = mouthsAt(file.mouths ?? []);
  // Fences and gates belong to the square that their middle lies in.
  const plots = new Map<string, { fences: number[][]; gates: number[][] }>(), plot = (x: number, z: number) => { const k = `${Math.floor((x / 10 + file.half) / SECTOR)}_${Math.floor((z / 10 + file.half) / SECTOR)}`; if (!plots.has(k)) plots.set(k, { fences: [], gates: [] }); return plots.get(k)!; };
  for (const f of file.fences) plot((f[2] + f[4]) / 2, (f[3] + f[5]) / 2).fences.push(f);
  for (const g of file.gates) plot(g[1], g[2]).gates.push(g);
  const poles = new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: poleVertex, fragmentShader: poleFragment, uniforms: skin.uniforms, side: THREE.DoubleSide }), wires = new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: meshVertex, fragmentShader: meshFragment, uniforms: skin.uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false });
  if (mouths) { const m = new THREE.Mesh(mouths, poles); if (sunny) m.userData.casts = casts.pole; group.add(m); }
  type Sector = { fence?: THREE.Group | null; i: number; j: number; x: number; z: number; here: Field[]; cells?: Uint8Array | null; /** What covers the bare cells, as in FLOORS. */ floor?: Uint8Array; asked?: boolean; bush: (THREE.Mesh | null)[]; wood?: THREE.Mesh | null; crop?: THREE.Mesh | null; soil?: THREE.Mesh | null };
  const side = Math.ceil((file.half * 2) / SECTOR), sectors: Sector[] = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { const x = i * SECTOR - file.half, z = j * SECTOR - file.half; sectors.push({ i, j, x, z, bush: [], here: fields.filter(({ box: [a, b, c, d] }) => a < x + SECTOR && c > x && b < z + SECTOR && d > z) }); }
  const reach = (s: Sector, x: number, z: number) => Math.hypot(Math.max(s.x - x, 0, x - s.x - SECTOR), Math.max(s.z - z, 0, z - s.z - SECTOR));
  let loading = 0, settled = false;
  const ask = async (s: Sector) => {
    s.asked = true; loading++;
    try {
      const r = await fetch(`${where}/low/${s.i}_${s.j}.bin`, { signal: stop.signal });
      if (!r.ok) throw new Error(`${r.status}`);
      const raw = new Uint8Array(await r.arrayBuffer());
      // Some servers unpack the file on the way.
      s.cells = unpackLow(raw[0] === 31 && raw[1] === 139 ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : raw);
      s.floor = new Uint8Array(s.cells.length); for (let k = 0; k < s.cells.length; k++) if (s.cells[k] >= FLOORS.wild) { s.floor[k] = s.cells[k]; s.cells[k] = s.cells[k] === FLOORS.wild ? LAWN : 0; }
    } catch { if (!stop.signal.aborted) setTimeout(() => { s.asked = false; }, 10_000); } finally { loading--; wake(); }
  };
  const sprigs = {
    trunks: new Sprigs(trunk(), 700, paints.leaf), leaves: new Sprigs(spray(), small ? 1200 : MOST.leaves, paints.leaf), stalks: new Sprigs(cards(2), small ? 1500 : MOST.stalks, paints.plant), maize: new Sprigs(plant({ leaves: 8, long: 0.36, wide: 0.02, from: 0.15, to: 0.8, tassel: true }), MOST.shapes, paints.plant),
    sun: new Sprigs(plant({ leaves: 7, long: 0.19, wide: 0.055, from: 0.2, to: 0.85, flower: true }), MOST.shapes, paints.plant), bean: new Sprigs(plant({ leaves: 9, long: 0.4, wide: 0.13, from: 0.15, to: 0.8, stalk: 0.02 }), 3000, paints.plant), sorghum: new Sprigs(plant({ leaves: 7, long: 0.4, wide: 0.03, from: 0.15, to: 0.85 }), MOST.shapes, paints.plant),
  };
  for (const s of Object.values(sprigs)) group.add(s.mesh);
  if (sunny) { sprigs.trunks.mesh.userData.casts = sprigs.leaves.mesh.userData.casts = casts.leaf; for (const s of [sprigs.maize, sprigs.sun, sprigs.bean, sprigs.sorghum]) s.mesh.userData.casts = casts.plant; }
  // Empty at first, but with everything that its program depends on, so that the right one is made while the map loads.
  const bare = new THREE.BufferGeometry(); for (const [k, n] of [["position", 3], ["normal", 3], ["aField", 3], ["aRows", 4]] as const) bare.setAttribute(k, new THREE.Float32BufferAttribute([], n));
  const verge = new THREE.Mesh(bare, paints.soil); verge.frustumCulled = false; verge.visible = false; group.add(verge);
  let leafed: Awaited<ReturnType<typeof twigs>> | null = null, wanted = false;
  const last = new THREE.Vector3(1e6, 0, 0);
  let sown = 0, sowing: Generator<void> | null = null;
  /** Sets the leaves and plants around someone. Only those within a few steps of the ground are worth it. It works in short steps, because all at once it made every fifth meter of a walk stutter. The old plants stay until the new ones are all there. */
  const sow = function* (eye: THREE.Vector3): Generator<void> {
    for (const s of Object.values(sprigs)) s.start();
    close = roads.flatMap((r, i) => { for (let k = 1; k + 1 < r.length; k += 2) if (k + 3 < r.length) { const [a, b, c, d] = [r[k] / 2, -r[k + 1] / 2, r[k + 2] / 2, -r[k + 3] / 2]; if (Math.min(a, c) < eye.x + 45 && Math.max(a, c) > eye.x - 45 && Math.min(b, d) < eye.z + 45 && Math.max(b, d) > eye.z - 45) return [i]; } return []; });
    const near = sectors.filter((s) => reach(s, eye.x, eye.z) < Math.max(far.leaves, far.plants));
    sown = near.filter((s) => s.cells).length;
    for (const s of near) if (s.cells) {
      const c0 = Math.max(0, Math.floor(eye.x - far.leaves - s.x)), c1 = Math.min(SECTOR, Math.ceil(eye.x + far.leaves - s.x)), r0 = Math.max(0, Math.floor(eye.z - far.leaves - s.z)), r1 = Math.min(SECTOR, Math.ceil(eye.z + far.leaves - s.z));
      for (let r = r0; r < r1; r++, yield) for (let c = c0; c < c1; c++) {
        const v = s.cells[r * SECTOR + c], h = v / 10; if (v <= LAWN) continue;
        const x = s.x + c + 0.5, z = s.z + r + 0.5, away = Math.hypot(x - eye.x, z - eye.z); if (away > far.leaves) continue;
        const y = ground(x, z), near = away < far.leaves * 0.6, layers = Math.max(1, Math.round(Math.min(h, 7) / (v > CANOPY ? 0.7 : near ? 0.36 : 0.6))), at2 = (i: number, j: number) => (c + i < 0 || r + j < 0 || c + i >= SECTOR || r + j >= SECTOR ? 0 : s.cells![(r + j) * SECTOR + c + i] / 10);
        // Twigs grow up from the top, and outward where nothing stands in front of them.
        const tree = v > CANOPY, foot = tree ? h * 0.4 : 0, body = tree ? Math.min(h - foot, 7) : h;
        // Under a wood nobody knows where each trunk stands. One for every 25 m² is usual, with brambles between them.
        if (tree) {
          const one = dice(x * 1.7, z), two = dice(z * 1.3, x);
          if (one < 0.04) sprigs.trunks.put(x, y - 0.2, z, h * 0.72, two * 6.28, two, 30);
          else if (one < 0.13) sprigs.leaves.put(x, y + 0.02, z, 0.45 + 0.5 * two, two * 6.28, two, -2);
        }
        if (!tree) for (let l = 0; l < (near ? 5 : 2); l++) { const one = dice(x + l * 3, z), two = dice(z, x + l * 7); sprigs.leaves.put(x + (one - 0.5) * 0.9, y + h - 0.38, z + (two - 0.5) * 0.9, 0.5 + 0.3 * one, two * 6.28, one, -2); }
        for (const [i, j] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (at2(i, j) < h * 0.6 && (eye.x - x) * i + (eye.z - z) * j > -2) for (let l = 0; l < layers; l++) for (let m = near ? 3 : 2; m--; ) {
          const one = dice(x + l * 3 + i * 5, z + m * 11 + j), two = dice(z + i + m * 3, x + l * 7 + j * 2), side = (one - 0.5) * 1.1;
          sprigs.leaves.put(x + i * 0.12 - j * side, y + foot + Math.max(0.12, (body * (l + 0.25 + 0.6 * two)) / layers - 0.12), z + j * 0.12 + i * side, (tree ? 1.3 : 0.5) + 0.3 * two, Math.atan2(j, i) + (two - 0.5) * 2.5, one, -1);
        }
      }
    }
    for (const f of fields) {
      const { box: [a, b, c, d], crop } = f, R = far.plants; if (a > eye.x + R || c < eye.x - R || b > eye.z + R || d < eye.z - R) continue;
      if (crop === VINE) {
        // The rows stand as cropsOf lays them. Beside someone they get their stocks, a stake every fifth one, and leaves around the mass that the row keeps.
        const r = Math.min(R, 15), turn = (f.turn * Math.PI) / 180, [nx, nz] = [-Math.sin(turn), Math.cos(turn)], gap = f.gap || STANDS.vine.rows, across = eye.x * nx + eye.z * nz - f.from, along = -eye.x * nz + eye.z * nx;
        for (let u = Math.ceil((across - r) / gap); u * gap < across + r; u++, yield) for (let v = Math.ceil(along - r); v < along + r; v++) {
          const d2 = u * gap + f.from, x = nx * d2 - nz * v, z = nz * d2 + nx * v, away = Math.hypot(x - eye.x, z - eye.z); if (away > r || !within(x - nz * 3, z + nx * 3, f.rings) || !within(x + nz * 3, z - nx * 3, f.rings)) continue;
          const y = ground(x, z), one = dice(u, v), stake = v % 5 === 0; sprigs.trunks.put(x, y - 0.04, z, stake ? 1.75 : 1.05 + 0.15 * one, one * 6.28, one, 30);
          for (let l = 0; l < (away < 9 ? 18 : 6); l++) { const p = dice(u + l * 5, v), q = dice(v + l * 3, u), side = l % 2 ? 1 : -1, up = 0.5 + 1.05 * dice(l + u, v * 3); sprigs.leaves.put(x - nz * (p - 0.5) + nx * side * 0.14, y + up, z + nx * (p - 0.5) + nz * side * 0.14, 0.32 + 0.2 * q, Math.atan2(nz * side, nx * side) + (q - 0.5) * 2, p, l % 5 === 4 ? -2 : -1); }
        }
        continue;
      }
      const { rows, step, size } = STANDS[CROPS[crop]], t = (f.turn * Math.PI) / 180, [nx, nz] = [-Math.sin(t), Math.cos(t)], set = crop === MAIZE ? sprigs.maize : crop === SUNFLOWER ? sprigs.sun : crop === SORGHUM ? sprigs.sorghum : crop === SOY || crop === ROWS ? sprigs.bean : sprigs.stalks, line = crop === WHEAT ? 0.42 : crop === MEADOW || crop === FALLOW ? 0.62 : crop === BARLEY || crop === RAPE ? 0.45 : rows;
      const across = eye.x * nx + eye.z * nz, along = -eye.x * nz + eye.z * nx;
      for (let u = Math.ceil((across - R) / line); u * line < across + R; u++, yield) for (let v = Math.ceil((along - R) / step); v * step < along + R; v++) {
        const one = dice(u, v), two = dice(v, u + 3), loose = crop === MEADOW || crop === FALLOW ? 0.9 : 0.2, p = u * line + (one - 0.5) * line * loose, q = v * step + (two - 0.5) * step * 0.8, x = nx * p - nz * q, z = nz * p + nx * q;
        const away = Math.hypot(x - eye.x, z - eye.z); if (away > R || (away > 11 && dice(u + 5, v) > 0.36 + (0.64 * (R - away)) / R / 2) || ((crop === MEADOW || crop === FALLOW) && one < 0.25) || !within(x, z, f.rings)) continue;
        set.put(x, ground(x, z) - 0.02, z, size * (0.85 + 0.3 * two), crop === SUNFLOWER ? (one - 0.5) * 0.9 : one * 6.28, two, crop === RAPE ? BARLEY : crop);
      }
    }
    // Grass along the roads that have no sidewalk. It grows longer away from the asphalt.
    const turf = { at: [] as number[], n: [] as number[], f: [] as number[], r: [] as number[], i: [] as number[] };
    // On a bank it takes the light like the ground below it.
    const lay = (x: number, z: number) => { const y = ground(x, z), a = ground(x + 0.8, z) - ground(x - 0.8, z), b = ground(x, z + 0.8) - ground(x, z - 0.8), l = Math.hypot(a, 1.6, b); turf.at.push(x, y, z); turf.n.push(-a / l, 1.6 / l, -b / l); };
    for (const [i, [wide, ...line]] of roads.entries()) {
      const grass = file.verges[i]; if (!grass) continue;
      for (let k = 2; k + 1 < line.length; k += 2) {
        const [ax, az, bx, bz] = [line[k - 2] / 2, -line[k - 1] / 2, line[k] / 2, -line[k + 1] / 2], long = Math.hypot(bx - ax, bz - az), R = far.plants; if (long < 1) continue;
        const [dx, dz] = [(bx - ax) / long, (bz - az) / long], mid = (eye.x - ax) * dx + (eye.z - az) * dz, off = Math.abs((eye.x - ax) * dz - (eye.z - az) * dx); if (off > R || mid < -R || mid > long + R) continue;
        yield;
        for (const [bit, sign] of [[1, 1], [2, -1]]) if (grass & bit) {
          const from = Math.max(0, mid - R - 4), to = Math.min(long, mid + R + 4), pieces = Math.ceil((to - from) / 1.6);
          for (let p = 0; p <= pieces; p++) for (const [q, off] of [0.05, 0.9, 1.9, 3].entries()) {
            const t = from + ((to - from) * p) / pieces, d = (wide / 2 + off) * sign, x = ax + dx * t + dz * d, z = az + dz * t - dx * d, v = turf.at.length / 3;
            lay(x, z); turf.f.push(20, off / 3, 0); turf.r.push(1, 0, 1, 0);
            if (p && q && !paved((x + turf.at[(v - 5) * 3]) / 2, (z + turf.at[(v - 5) * 3 + 2]) / 2, i)) turf.i.push(...(sign > 0 ? [v - 5, v - 1, v - 4, v - 4, v - 1, v] : [v - 5, v - 4, v - 1, v - 4, v, v - 1]));
          }
        }
        for (let t = Math.max(0, Math.ceil(mid - R)); t < Math.min(long, mid + R); t += 0.4) for (const [bit, sign] of [[1, 1], [2, -1]]) if (grass & bit) for (let row = 0; row < 4; row++) {
          const one = dice(ax + t * 3 + row, az + sign), two = dice(az + t * 5 - row, ax + sign * 3), d = (wide / 2 + 0.12 + row * 0.42 + two * 0.4) * sign, x = ax + dx * (t + one * 0.5) + dz * d, z = az + dz * (t + one * 0.5) - dx * d, away = Math.hypot(x - eye.x, z - eye.z);
          if (away > R || (away > 16 && one > 0.6) || paved(x, z, i)) continue;
          sprigs.stalks.put(x, ground(x, z) - 0.02, z, (0.12 + 0.05 * row) * (0.8 + 0.6 * two), one * 6.28, two, one > 0.8 ? FALLOW : MEADOW);
        }
      }
    }
    // Lawns, meadows and every other spot where the photos see grass. The ground turns green in soft patches, with blades close by.
    for (const s of near) if (s.cells) {
      const R = far.plants + 8, c0 = Math.max(0, Math.floor(eye.x - R - s.x)), c1 = Math.min(SECTOR, Math.ceil(eye.x + R - s.x)), r0 = Math.max(0, Math.floor(eye.z - R - s.z)), r1 = Math.min(SECTOR, Math.ceil(eye.z + R - s.z)), wide = c1 - c0 + 1, own = new Int32Array(Math.max(0, wide * (r1 - r0 + 1))).fill(-1);
      const floor = s.floor!, grass = (c: number, r: number) => (c < 0 || r < 0 || c >= SECTOR || r >= SECTOR ? -1 : s.cells![r * SECTOR + c] ? 1 : 0), shade = (c: number, r: number) => (c < 0 || r < 0 || c >= SECTOR || r >= SECTOR ? 0 : s.cells![r * SECTOR + c] > CANOPY ? 1 : 0);
      const corner = (c: number, r: number) => {
        const k = (r - r0) * wide + c - c0; if (own[k] >= 0) return own[k];
        const four = [grass(c - 1, r - 1), grass(c, r - 1), grass(c - 1, r), grass(c, r)].filter((v) => v >= 0), x = s.x + c, z = s.z + r, roof = [shade(c - 1, r - 1), shade(c, r - 1), shade(c - 1, r), shade(c, r)].reduce((a, b) => a + b, 0);
        lay(x, z); turf.f.push(24, 0.5, 0); turf.r.push(four.reduce((a, b) => a + b, 0) / four.length, roof / 4, 1, 0);
        return (own[k] = turf.at.length / 3 - 1);
      };
      for (let r = r0; r < r1; r++, yield) for (let c = c0; c < c1; c++) {
        const around = grass(c, r) > 0 || grass(c - 1, r) > 0 || grass(c + 1, r) > 0 || grass(c, r - 1) > 0 || grass(c, r + 1) > 0; if (!around) continue;
        const x = s.x + c, z = s.z + r, away = Math.hypot(x - eye.x, z - eye.z); if (away > R) continue;
        const [p, q, u, v] = [corner(c, r), corner(c + 1, r), corner(c, r + 1), corner(c + 1, r + 1)]; turf.i.push(p, u, q, q, u, v);
        if (s.cells[r * SECTOR + c] !== LAWN || away > far.plants * (floor[r * SECTOR + c] ? 1 : 0.75)) continue;
        // Nobody mows here, so the grass is as tall as it gets in July, with dry stems and weeds in it.
        if (floor[r * SECTOR + c] === FLOORS.wild) { for (let l = away < 9 ? 6 : away < 18 ? 4 : 2; l--; ) { const one = dice(x + l * 3, z), two = dice(z, x + l * 7), a = x + one, b = z + two; sprigs.stalks.put(a, ground(a, b) - 0.03, b, (0.30 + 0.55 * two * two) * (0.65 + 0.7 * dice(Math.floor(x / 5), Math.floor(z / 5))), one * 6.28, two, one > 0.45 ? FALLOW : MEADOW); } continue; }
        for (let l = away < 9 ? 4 : away < 16 ? 2 : 1; l--; ) { const one = dice(x + l * 3, z), two = dice(z, x + l * 7), a = x + one, b = z + two; sprigs.stalks.put(a, ground(a, b) - 0.02, b, 0.09 + 0.09 * two * two, one * 6.28, two, one > 0.93 ? FALLOW : MEADOW); }
      }
    }
    // Yards of asphalt, gravel or earth.
    for (const s of near) if (s.floor) {
      const R = far.plants + 8, c0 = Math.max(0, Math.floor(eye.x - R - s.x)), c1 = Math.min(SECTOR, Math.ceil(eye.x + R - s.x)), r0 = Math.max(0, Math.floor(eye.z - R - s.z)), r1 = Math.min(SECTOR, Math.ceil(eye.z + R - s.z)), wide = c1 - c0 + 1; if (c1 <= c0 || r1 <= r0) continue;
      for (const [n, floor] of [FLOORS.paved, FLOORS.gravel, FLOORS.earth].entries()) {
        const own = new Int32Array(wide * (r1 - r0 + 1)).fill(-1), is = (c: number, r: number) => (c < 0 || r < 0 || c >= SECTOR || r >= SECTOR ? -1 : s.floor![r * SECTOR + c] === floor ? 1 : 0);
        const corner = (c: number, r: number) => { const k = (r - r0) * wide + c - c0; if (own[k] >= 0) return own[k]; const four = [is(c - 1, r - 1), is(c, r - 1), is(c - 1, r), is(c, r)].filter((v) => v >= 0); lay(s.x + c, s.z + r); turf.f.push(25 + n, 0.5, 0); turf.r.push(four.reduce((a, b) => a + b, 0) / four.length, 0, 1, 0); return (own[k] = turf.at.length / 3 - 1); };
        for (let r = r0; r < r1; r++, yield) for (let c = c0; c < c1; c++) if ((is(c, r) > 0 || is(c - 1, r) > 0 || is(c + 1, r) > 0 || is(c, r - 1) > 0 || is(c, r + 1) > 0) && Math.hypot(s.x + c - eye.x, s.z + r - eye.z) < R) { const [p, q, u, v] = [corner(c, r), corner(c + 1, r), corner(c, r + 1), corner(c + 1, r + 1)]; turf.i.push(p, u, q, q, u, v); }
      }
    }
    // Tracks of stone or earth, with two bare ruts and grass between them.
    for (const [kind, w, ...l] of file.tracks) for (let k = 2; k + 1 < l.length; k += 2) {
      const [ax, az, bx, bz] = [l[k - 2] / 10, l[k - 1] / 10, l[k] / 10, l[k + 1] / 10], long = Math.hypot(bx - ax, bz - az), R = far.plants + 6, wide = w / 10; if (long < 0.5 || Math.hypot((ax + bx) / 2 - eye.x, (az + bz) / 2 - eye.z) > R) continue;
      yield;
      const [dx, dz] = [(bx - ax) / long, (bz - az) / long], pieces = Math.max(1, Math.round(long / 1.2));
      for (let p = 0; p <= pieces; p++) for (let q = 0; q < 5; q++) {
        const t = (long * p) / pieces, d = (q / 4 - 0.5) * (wide + 0.8), x = ax + dx * t + dz * d, z = az + dz * t - dx * d, v = turf.at.length / 3;
        lay(x, z); turf.f.push(20 + kind, 0.5, 0); turf.r.push(wide, d, 1, 0);
        if (p && q) turf.i.push(v - 6, v - 1, v - 5, v - 5, v - 1, v);
      }
      if (kind < 3) for (let t = 0; t < long; t += 0.45) for (const at of [0, 1, -1]) { const one = dice(ax + t * 3, az + at), two = dice(az + t * 5, ax + at), d = at * (wide / 2 + 0.35 * two) + (at ? 0 : (one - 0.5) * 0.7), x = ax + dx * t + dz * d, z = az + dz * t - dx * d; if (Math.hypot(x - eye.x, z - eye.z) < far.plants && (at || one > 0.35)) sprigs.stalks.put(x, ground(x, z) - 0.02, z, (at ? 0.3 : 0.13) * (0.7 + 0.6 * two), one * 6.28, two, one > 0.8 ? FALLOW : MEADOW); }
    }
    // Tall grass on the banks of a ditch. Its shape is that of the ground itself.
    for (const l of file.ditches) for (let k = 0; k < l.length; k += 2) {
      if (k % 64 === 0) yield;
      const [bx, bz] = [l[k] / 10, l[k + 1] / 10], [ax, az] = [l.at(k - 2)! / 10, l.at(k - 1)! / 10], long = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t < long; t += 0.4) { const one = dice(ax + t * 3, az), two = dice(az + t * 5, ax), x = ax + ((bx - ax) * t) / long + (one - 0.5) * 0.8, z = az + ((bz - az) * t) / long + (two - 0.5) * 0.8; if (Math.hypot(x - eye.x, z - eye.z) < far.plants) sprigs.stalks.put(x, ground(x, z) - 0.03, z, 0.6 + 0.6 * two, one * 6.28, two, two > 0.6 ? FALLOW : MEADOW); }
    }
    yield;
    const g = verge.geometry; g.dispose(); verge.geometry = new THREE.BufferGeometry();
    for (const [k, a, n] of [["position", turf.at, 3], ["normal", turf.n, 3], ["aField", turf.f, 3], ["aRows", turf.r, 4]] as const) verge.geometry.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    verge.geometry.setIndex(turf.i); verge.visible = turf.i.length > 0;
    for (const s of Object.values(sprigs)) s.end(s !== sprigs.leaves || !!sheet.value);
  };
  /** Whether another street or its sidewalk covers a spot. */
  const paved = (x: number, z: number, own: number) => surface ? ![null, "verge"].includes(surface(x, z)) : close.some((i) => { if (i === own) return false; const [wide, ...l] = roads[i]; for (let k = 2; k + 1 < l.length; k += 2) { const [ax, az, bx, bz] = [l[k - 2] / 2, -l[k - 1] / 2, l[k] / 2, -l[k + 1] / 2], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < wide / 2 + 0.1) return true; } return false; });
  const cellAt = (x: number, z: number) => { const i = Math.floor((x + file.half) / SECTOR), j = Math.floor((z + file.half) / SECTOR), s = i >= 0 && j >= 0 && i < side && j < side ? sectors[j * side + i] : null; return s?.cells ? { s, k: Math.floor(z - s.z) * SECTOR + Math.floor(x - s.x) } : null; };
  const barriers = barriersOf(file, (x, z) => { const c = cellAt(x, z); return c ? c.s.cells![c.k] : 0; }, ground, (x, z) => surface?.(x, z) === "road");
  /** Whether sidewalks or squares are close, as in a town. Out in the country, roads run between verges. */
  const towns = new Map<number, boolean>(), inTown = (x: number, z: number) => {
    const i = Math.floor(x / 16), j = Math.floor(z / 16), k = (i + 4096) * 8192 + j + 4096;
    let is = towns.get(k);
    if (is === undefined) {
      is = false;
      for (const r of [0, 16, 32, 48, 64, 96, 128]) for (let a = 0; a < 12 && !is; a++) is = /^(walk|plaza)$/.test(surface?.(i * 16 + 8 + Math.cos(a * 0.5236) * r, j * 16 + 8 + Math.sin(a * 0.5236) * r) ?? "");
      towns.set(k, is);
    }
    return is;
  };
  /** What a wheel stands on beside the streets. The photo shows where grass grows, so bare ground in a town is a yard or a car park. */
  const under = (x: number, z: number) => {
    const c = cellAt(x, z), floor = c?.s.floor?.[c.k];
    if (floor === FLOORS.paved) return UNDER.paved;
    if (floor === FLOORS.gravel) return UNDER.gravel;
    if (floor === FLOORS.earth) return UNDER.earth;
    for (const f of c?.s.here ?? []) if (x > f.box[0] && z > f.box[1] && x < f.box[2] && z < f.box[3] && within(x, z, f.rings)) return f.crop === MEADOW || f.crop === FALLOW ? UNDER.grass : UNDER.earth;
    if (surface?.(x, z) === "verge" || (c && c.s.cells![c.k])) return UNDER.grass;
    return inTown(x, z) ? UNDER.paved : c ? UNDER.earth : UNDER.grass;
  };
  let close: number[] = [];
  const clear = (g?: THREE.Group | null) => { if (g) { group.remove(g); for (const m of g.children) (m as THREE.Mesh).geometry.dispose(); } };
  const place = (g: THREE.BufferGeometry | null, paint: THREE.Material) => { if (!g) return null; const m = new THREE.Mesh(g, paint); if (sunny && paint === paints.bush) m.userData.casts = casts.bush; group.add(m); return m; }, drop = (m?: THREE.Mesh | null) => { if (m) { group.remove(m); m.geometry.dispose(); } };
  return {
    group, barriers, under,
    /** The meadows with a pasture fence, where cattle can be. */
    pastures: pasturesOf(fields.filter((f) => f.crop === CROPS.indexOf("meadow")), file.fences.filter((f) => f[0] === FENCES.pasture).map(([, , a, b, c, d]) => [a / 10, b / 10, c / 10, d / 10])),
    /** For the pictures: how much is still on its way. */
    status: () => ({ loading, settled, leafed: !!leafed, bushes: sectors.filter((s) => s.bush.some(Boolean)).length, crops: sectors.filter((s) => s.crop).length, leaves: sprigs.leaves.count, plants: Object.values(sprigs).reduce((n, s) => n + s.count, 0) - sprigs.leaves.count }),
    /** Draws what lies around the eye, or around what it looks at from the air. A few squares are made in each frame. */
    follow(at: THREE.Vector3, target: THREE.Vector3, distance: number, /** How many pixels high the picture is. */ tall: number) {
      pixel.value = 2 / tall; eye.copy(at); lines.follow(at);
      const low = at.y - ground(at.x, at.z) < 14, [x, z] = low ? [at.x, at.z] : [target.x, target.z];
      nearby.value = low ? far.plants : 0;
      // The leaves of the trees also grow on hedges. Only someone on foot needs them.
      if (low && !wanted) { wanted = true; void twigs(small).then((t) => { if (stop.signal.aborted) return t.dispose(); leafed = t; t.bumps.dispose(); t.bark.dispose(); sheet.value = t.sheet; last.set(1e6, 0, 0); wake(); }, () => {}); }
      // One square always gets made, and more of them only while the picture has time left.
      const until = performance.now() + 5; let first = true, more = false;
      const time = () => { const is = first || performance.now() < until; first = false; return is; };
      const order = sectors.map((s) => ({ s, d: Math.min(reach(s, at.x, at.z), low ? Infinity : reach(s, target.x, target.z) + Math.min(distance, 900) * 0.3) })).sort((p, q) => p.d - q.d);
      for (const { s, d } of order) {
        const seen = d < far.bushes && kinds.has(`${s.i}_${s.j}`), level = d < far.fine ? 0 : 1;
        if (seen && !s.asked && loading < 6) void ask(s);
        if (seen && s.cells && s.bush[level] === undefined) { if (time()) { s.bush[level] = place(bushesOf(s.cells, s.x, s.z, ground, level ? 2 : 1), paints.bush); } else more = true; }
        if (seen && s.cells && s.wood === undefined) { if (time()) { s.wood = place(bushesOf(s.cells, s.x, s.z, ground, 2, true), paints.bush); } else more = true; }
        if (s.wood) s.wood.visible = seen;
        const shown = s.bush[level] !== undefined ? level : 1 - level;
        s.bush.forEach((m, i) => { if (m) m.visible = seen && i === shown; });
        if (d < far.crops && s.here.length && s.crop === undefined) { if (time()) { s.crop = place(cropsOf(s.here, [s.x, s.z, s.x + SECTOR, s.z + SECTOR], ground), paints.crop); } else more = true; }
        const own = plots.get(`${s.i}_${s.j}`);
        if (own && d < far.fences && s.fence === undefined) { if (time()) { s.fence = fencesIn(own, ground, poles, wires); if (sunny) for (const m of s.fence.children) if ((m as THREE.Mesh).material === poles) m.userData.casts = casts.pole; group.add(s.fence); } else more = true; }
        if (s.fence) { s.fence.visible = d < far.fences; if (d > far.fences * 1.5) { clear(s.fence); s.fence = undefined; } }
        if (s.crop) {
          s.crop.visible = d < far.crops;
          const under = low && d < far.plants;
          if (under && !s.soil) { s.soil = new THREE.Mesh(s.crop.geometry, paints.soil); group.add(s.soil); }
          if (s.soil) s.soil.visible = under;
        }
        // Squares far behind give their memory back.
        if (d > far.bushes * 1.4 && s.bush.length) { s.bush.forEach(drop); s.bush = []; }
        if (d > far.bushes * 1.4 && s.wood !== undefined) { drop(s.wood); s.wood = undefined; }
        if (d > far.crops * 1.3 && s.crop !== undefined) { if (s.soil) group.remove(s.soil); drop(s.crop); s.crop = s.soil = undefined; }
      }
      const ready = sectors.filter((s) => s.cells && reach(s, at.x, at.z) < Math.max(far.leaves, far.plants)).length;
      if (low) {
        // Someone who lands far away doesn't need the plants of where they were.
        if (sowing && last.distanceTo(at) > 40) sowing = null;
        if (!sowing && (last.distanceTo(at) > 5 || ready !== sown)) { last.copy(at); sowing = sow(at.clone()); }
      } else if (last.x < 1e5) { sowing = null; last.set(1e6, 0, 0); verge.visible = false; for (const s of Object.values(sprigs)) { s.start(); s.end(); } }
      if (sowing) { const until = performance.now() + 2; while (sowing && performance.now() < until) if (sowing.next().done) sowing = null; more ||= !!sowing; }
      settled = !more && !loading;
      if (more) wake();
    },
    dispose() { stop.abort(); leafed?.dispose(); verge.geometry.dispose(); lines.dispose(); for (const s of sectors) { s.bush.forEach(drop); drop(s.wood); drop(s.crop); clear(s.fence); } poles.dispose(); wires.dispose(); for (const s of Object.values(sprigs)) s.dispose(); for (const p of [...Object.values(paints), ...Object.values(casts)]) p.dispose(); brooks?.dispose(); mouths?.dispose(); },
  };
}
