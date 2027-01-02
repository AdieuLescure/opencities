import * as THREE from "three";
import { mirrorOf } from "./explore/puddles.ts";
import { type Piece, roadsOf } from "./explore/roads.ts";
import { cutPits, finerFor, type Ground, heightsOf, type Hills } from "./hills.ts";
import { CURB, inShape, openTile, SURFACES, surfacesOf, TILE } from "./paving-format.mjs";
import type { Pit } from "./pit.ts";
import type { Solid } from "./pick.ts";
import { streetFragment, streetVertex } from "./shaders.ts";

/** Where the open map knows something painted or standing on a street: x and y in half meters. */
export type Marks = { crossings: number[][]; signals: number[][]; stops: number[][]; yields: number[][] };
type Road = [width: number, ...line: number[]];
type Skin = { defines: Record<string, unknown>; uniforms: Record<string, THREE.IUniform> };
export type Paving = ReturnType<typeof pavingOf>;

/** What the shader draws, by the number each corner carries. */
export const LOOK = { road: 0, walk: 1, plaza: 5, verge: 6, zebra: 7, line: 8, dashes: 9 };
/** The kinds that stand a curb above the roadway. */
const RAISED = new Set(["curb", "walk", "island"]);
/** Tiles in one piece of the town seen from afar, and in one seen up close. How far up close reaches, and how much farther a piece stays. */
const FAR = 16, NEAR = 4, REACH = 330, STAY = 60;
/** How far a street may leave the ground's own triangles before it is cut finer, in meters, from afar and up close. */
const LOOSE = 0.25, TIGHT = 0.03;
/** How long a painted crossing is along its street, how thick a stop line is, and how a curb comes down at a crossing. These are the usual measures of French streets. */
const ZEBRA = 3, LINE = 0.5, LOW = [1.6, 2.8];
/** How much a sidewalk falls for each meter away from its curb, and how high it always stands. */
const FALL = 0.06, LEVEL = 0.04;
/** Smaller bits than this are left out, in square meters. */
const SPECK = 1e-3;

/** Cuts a flat outline of x and z along a line, and keeps the side below (-1) or above (1) it. */
export function side(poly: number[], axis: 0 | 1, at: number, keep: 1 | -1) {
  const out: number[] = [];
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const a = (poly[j + axis] - at) * keep, b = (poly[i + axis] - at) * keep;
    if (a < 0 !== b < 0) { const t = a / (a - b); out.push(axis ? poly[j] + (poly[i] - poly[j]) * t : at, axis ? at : poly[j + 1] + (poly[i + 1] - poly[j + 1]) * t); }
    if (b >= 0) out.push(poly[i], poly[i + 1]);
  }
  return out;
}
const areaOf = (p: number[]) => { let s = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1]; return s / 2; };

/** Lays flat outlines over the ground: cuts them where the ground bends, so each bit lies on one plane, give or take `loose` meters. */
export function draper(hills: Hills | undefined, loose: number, sharp?: (x: number, z: number) => boolean) {
  const half = hills?.half ?? 0, across = hills?.across ?? 0, cell = hills ? (2 * half) / (across - 1) : 16, up = hills && heightsOf(hills), finer = hills?.fine ? finerFor(hills) : undefined, n = hills?.fine?.across ?? 1;
  const known = new Map<number, Map<number, boolean>>();
  /** Whether a square of finer ground bends too much to be drawn as two triangles. */
  const bends = (key: number, own: Float32Array, a: number, b: number, size: number) => {
    let mine = known.get(key);
    if (!mine) known.set(key, (mine = new Map()));
    const k = size * 10_000 + b * 100 + a, had = mine.get(k);
    if (had !== undefined) return had;
    const w = n + 1, at = (i: number, j: number) => own[(b + j) * w + a + i], [p, q, r, s] = [at(0, 0), at(size, 0), at(0, size), at(size, size)];
    let is = false;
    for (let j = 0; j <= size && !is; j++) for (let i = 0; i <= size; i++) { const u = i / size, v = j / size; if (Math.abs((u + v <= 1 ? p + (q - p) * u + (r - p) * v : s + (r - s) * (1 - u) + (q - s) * (1 - v)) - at(i, j)) > loose) { is = true; break; } }
    mine.set(k, is);
    return is;
  };
  const level = (own: ArrayLike<number>, i: number, row: number, step: number) => Math.abs(own[i] + own[i + (row + 1) * step] - own[i + step] - own[i + row * step]) < loose;
  return (poly: number[], emit: (bit: number[]) => void) => {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); z0 = Math.min(z0, poly[i + 1]); z1 = Math.max(z1, poly[i + 1]); }
    const send = (bit: number[]) => { if (bit.length > 4 && Math.abs(areaOf(bit)) > SPECK) emit(bit); };
    /** Along the ground's own diagonal: where the two parts of a square add up to its size. */
    const diagonal = (bit: number[], x: number, z: number, size: number) => {
      for (const keep of [-1, 1] as const) {
        const out: number[] = [];
        for (let i = 0, j = bit.length - 2; i < bit.length; j = i, i += 2) {
          const a = (bit[j] - x + bit[j + 1] - z - size) * keep, b = (bit[i] - x + bit[i + 1] - z - size) * keep;
          if (a < 0 !== b < 0) { const t = a / (a - b); out.push(bit[j] + (bit[i] - bit[j]) * t, bit[j + 1] + (bit[i + 1] - bit[j + 1]) * t); }
          if (b >= 0) out.push(bit[i], bit[i + 1]);
        }
        send(out);
      }
    };
    const square = (bit: number[], key: number, own: Float32Array, a: number, b: number, size: number, x: number, z: number) => {
      if (bit.length < 6) return;
      const step = cell / n, long = size * step;
      if (size > 1 && (bends(key, own, a, b, size) || sharp?.(x + long / 2, z + long / 2))) {
        const h = size / 2, mx = x + h * step, mz = z + h * step, west = side(bit, 0, mx, -1), east = side(bit, 0, mx, 1);
        square(side(west, 1, mz, -1), key, own, a, b, h, x, z); square(side(west, 1, mz, 1), key, own, a, b + h, h, x, mz);
        square(side(east, 1, mz, -1), key, own, a + h, b, h, mx, z); square(side(east, 1, mz, 1), key, own, a + h, b + h, h, mx, mz);
      } else if (level(own, b * (n + 1) + a, n + 1, size)) send(bit);
      else diagonal(bit, x, z, long);
    };
    const i0 = Math.floor((x0 + half) / cell), i1 = Math.ceil((x1 + half) / cell), j0 = Math.floor((z0 + half) / cell), j1 = Math.ceil((z1 + half) / cell);
    for (let i = i0; i < i1; i++) {
      const x = i * cell - half;
      let strip = poly;
      if (i > i0) strip = side(strip, 0, x, 1);
      if (i + 1 < i1) strip = side(strip, 0, x + cell, -1);
      if (strip.length < 6) continue;
      for (let j = j0; j < j1; j++) {
        const z = j * cell - half;
        let bit = strip;
        if (j > j0) bit = side(bit, 1, z, 1);
        if (j + 1 < j1) bit = side(bit, 1, z + cell, -1);
        if (bit.length < 6) continue;
        const inside = up && i >= 0 && j >= 0 && i < across - 1 && j < across - 1, key = j * across + i, own = inside ? finer?.get(key) : undefined;
        if (own) square(bit, key, own, 0, 0, n, x, z);
        else if (!inside || level(up!, key, across, 1)) send(bit);
        else diagonal(bit, x, z, cell);
      }
    }
  };
}

/** Collects corners, each stored once, and packs them small. */
function meshOf(ox: number, oz: number, oy: number) {
  const at: number[] = [], owns: number[] = [], along: number[] = [], road: number[] = [], lie: number[] = [], index: number[] = [];
  // A table of corner numbers by where they are. A Map of large numbers takes twice as long, and a town has a million corners.
  let table = new Int32Array(1 << 12).fill(-1), filled = 0;
  const slot = (x: number, z: number, own: number) => {
    let k = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663) ^ Math.imul(own, 83492791)) & (table.length - 1);
    for (;;) { const i = table[k]; if (i < 0 || (at[i * 3] === x && at[i * 3 + 2] === z && owns[i] === own)) return k; k = (k + 1) & (table.length - 1); }
  };
  return {
    index,
    corner(x: number, z: number, own: number, make: () => { y: number; along: number; across: number; half: number; free: number; look: number; way: [number, number]; slope: [number, number] }) {
      const px = Math.round((x - ox) * 50), pz = Math.round((z - oz) * 50);
      if (own >= 0) { const had = table[slot(px, pz, own)]; if (had >= 0) return had; }
      const c = make(), i = along.length, clip = (v: number, by: number) => Math.max(-32767, Math.min(32767, Math.round(v * by))), byte = (v: number) => Math.max(-127, Math.min(127, Math.round(v * 127)));
      at.push(px, clip(c.y - oy, 100), pz);
      along.push(c.along);
      road.push(clip(c.across, 512), clip(c.half, 512), clip(c.free, 128), c.look);
      lie.push(byte(c.way[0]), byte(c.way[1]), byte(c.slope[0] * 2), byte(c.slope[1] * 2));
      owns.push(own);
      if (own >= 0) {
        table[slot(px, pz, own)] = i;
        if (++filled * 2 > table.length) { table = new Int32Array(table.length * 2).fill(-1); owns.forEach((o, k) => { if (o >= 0) table[slot(at[k * 3], at[k * 3 + 2], o)] = k; }); }
      }
      return i;
    },
    done() {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Int16Array(at), 3)).setAttribute("aAlong", new THREE.BufferAttribute(new Float32Array(along), 1))
        .setAttribute("aRoad", new THREE.BufferAttribute(new Int16Array(road), 4)).setAttribute("aSide", new THREE.BufferAttribute(new Int8Array(lie), 4, true));
      g.setIndex(new THREE.BufferAttribute(along.length < 65536 ? new Uint16Array(index) : new Uint32Array(index), 1));
      return g;
    },
  };
}

/** Where streets end or three or more arms meet, and how wide the widest is there, for each road: how far along it. */
function meetsOf(roads: Road[]) {
  const ends = new Map<string, { n: number; half: number }>(), out: [at: number, half: number][][] = [];
  for (const [w, ...l] of roads) for (let i = 0; i < l.length; i += 2) { const k = `${l[i]},${l[i + 1]}`, a = ends.get(k) ?? { n: 0, half: 0 }; a.n += i === 0 || i === l.length - 2 ? 1 : 2; a.half = Math.max(a.half, w / 2); ends.set(k, a); }
  for (const [, ...l] of roads) {
    const mine: [number, number][] = [];
    let s = 0;
    for (let i = 0; i < l.length; i += 2) {
      if (i) s += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) / 2;
      const a = ends.get(`${l[i]},${l[i + 1]}`)!;
      if (a.n > 2 || a.n === 1) mine.push([s, a.half]);
    }
    out.push(mine);
  }
  return out;
}

/** A traffic light beside a street. `turn` faces the drivers, and `road`, `at` and `way` say which of them wait for it. */
export type Signal = { x: number; z: number; turn: number; first: boolean; road: number; at: number; way: 1 | -1 };
/** A stop sign, or one to give way. `turn` faces the drivers. */
export type Halt = { x: number; z: number; turn: number; stop: boolean };
/**
 * Stands lights where the map knows of some: one for each arm of a crossing, or for the drivers who come to the crossing ahead.
 * `clear` says whether a post can stand at a spot. `oneWay` tells which streets only run along their line.
 */
export function signalsAt(marks: number[][], roads: Road[], clear: (x: number, z: number) => boolean, { oneWay = () => false, left = false }: { oneWay?: (road: number) => boolean; left?: boolean } = {}): Signal[] {
  const net = roadsOf(roads), meets = meetsOf(roads), longs = new Map(net.pieces.map((p) => [p.road, p.from + p.long])), out: Signal[] = [];
  const angle = (p: Piece) => ((Math.atan2(p.dz, p.dx) % Math.PI) + Math.PI) % Math.PI;
  const put = (road: number, at: number, way: 1 | -1) => {
    if (oneWay(road) && way < 0) return;
    const p = net.pieces.find((q) => q.road === road && at >= q.from - 0.01 && at <= q.from + q.long + 0.01);
    if (!p) return;
    const hand = left ? -1 : 1, x = p.ax + p.dx * (at - p.from), z = p.az + p.dz * (at - p.from);
    // On the side people drive on, as close to the curb as there is room.
    for (let off = p.width / 2 + 0.5; off < p.width / 2 + 4; off += 0.25) {
      const a = x - p.dz * way * hand * off, b = z + p.dx * way * hand * off;
      if (!clear(a, b)) continue;
      if (!out.some((o) => Math.hypot(o.x - a, o.z - b) < 2.5)) out.push({ x: a, z: b, turn: Math.atan2(-p.dx * way, -p.dz * way), first: angle(p) < Math.PI / 2, road, at, way });
      return;
    }
  };
  for (const [mx, my] of marks) {
    const x = mx / 2, z = -my / 2, touch = [...net.near(x, z, 3)].filter((p) => net.away(p, x, z) < 1.2);
    const arms = new Map<number, number>();
    for (const p of touch) if (!arms.has(p.road)) arms.set(p.road, p.from + Math.max(0, Math.min(p.long, (x - p.ax) * p.dx + (z - p.az) * p.dz)));
    const widest = Math.max(0, ...touch.map((p) => p.width / 2));
    if (arms.size > 1) {
      // The map marks the crossing itself: every arm gets its own light, just before it.
      for (const [road, at] of arms) { const long = longs.get(road)!; if (at > widest + 6) put(road, at - widest - 3, 1); if (long - at > widest + 6) put(road, at + widest + 3, -1); }
      continue;
    }
    for (const [road, at] of arms) {
      const next = (meets[road] ?? []).filter(([, half]) => half > 0).map(([s, half]) => ({ far: Math.abs(s - at) - half, way: Math.sign(s - at) as 1 | -1 })).filter((m) => m.way).sort((a, b) => a.far - b.far)[0];
      if (oneWay(road)) put(road, at, 1);
      else if (next && next.far < 30) put(road, at, next.way);
      else { put(road, at - 2, 1); put(road, at + 2, -1); }
    }
  }
  return out;
}

/** The streets of a map as the builder's network of surfaces: the same outlines from any distance, laid on the ground, with real curbs up close. */
export function pavingOf({ tiles, marks, roads, hills, pits = [] }: { tiles: number[][]; marks?: Marks; roads: Road[]; hills?: Hills; pits?: Pit[] }, ground: Ground, skin: Skin, wake: () => void = () => {}) {
  const net = roadsOf(roads), kindAt = surfacesOf(tiles), surface = (x: number, z: number) => kindAt(x, -z), mirror = mirrorOf(), meets = meetsOf(roads), group = new THREE.Group(), byPlace = new Map(tiles.map((t) => [`${t[0]},${t[1]}`, t]));
  const material = new THREE.ShaderMaterial({ defines: { ...skin.defines, PAVED: 1 }, vertexShader: streetVertex, fragmentShader: streetFragment, uniforms: { ...skin.uniforms, ...mirror.uniforms }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 });
  if (pits.length) cutPits(material, pits);

  /** The street a spot belongs to: the one it lies deepest in, or whose edge is nearest. */
  const cells = new Map<number, Piece[]>();
  const nearby = (x: number, z: number) => { const i = Math.floor(x / 16), j = Math.floor(z / 16), k = (i + 4096) * 8192 + j + 4096; let l = cells.get(k); if (!l) cells.set(k, (l = [...net.near(i * 16 + 8, j * 16 + 8, 30)].filter((p) => net.away(p, i * 16 + 8, j * 16 + 8) < p.width / 2 + 20))); return l; };
  const streetAt = (x: number, z: number) => { let best: Piece | undefined, least = Infinity; for (const p of nearby(x, z)) { const d = net.away(p, x, z) - p.width / 2; if (d < least) { least = d; best = p; } } return best; };
  const numbers = new Map(net.pieces.map((p, i) => [p, i]));
  // Painted crossings, each square across its street.
  const zebras = (marks?.crossings ?? []).flatMap(([a, b]) => { const x = a / 2, z = -b / 2, p = streetAt(x, z); return p ? [{ p, s: (x - p.ax) * p.dx + (z - p.az) * p.dz }] : []; });
  const zebraCells = new Map<string, typeof zebras>();
  for (const c of zebras) { const x = c.p.ax + c.p.dx * c.s, z = c.p.az + c.p.dz * c.s; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(x / 16) + i},${Math.floor(z / 16) + j}`, l = zebraCells.get(k); if (l) l.push(c); else zebraCells.set(k, [c]); } }
  /** How far a curb is lowered for a crossing: 1 is level with the roadway. */
  const lowered = (x: number, z: number) => {
    let most = 0;
    for (const { p, s } of zebraCells.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`) ?? []) {
      const along = Math.abs((x - p.ax) * p.dx + (z - p.az) * p.dz - s), off = Math.abs((x - p.ax) * p.dz - (z - p.az) * p.dx) - p.width / 2;
      if (off > 2.4 || along > LOW[1]) continue;
      most = Math.max(most, Math.min(1, (LOW[1] - along) / (LOW[1] - LOW[0])) * Math.min(1, (2.4 - Math.max(0.4, off)) / 2));
    }
    return most;
  };
  /** How high the paving stands above the ground at a spot. A sidewalk falls away from its curb, so it ends almost level with the plot behind it. */
  const lift = (kind: string | null, x: number, z: number) => {
    if (!kind || !RAISED.has(kind)) return 0;
    const p = kind === "walk" ? streetAt(x, z) : undefined, off = p ? net.away(p, x, z) - p.width / 2 : 0;
    return Math.max(LEVEL, CURB - FALL * Math.max(0, off - 0.15)) * (1 - lowered(x, z));
  };
  // A road that mostly runs between verges is a country road.
  const wild = new Map<number, boolean>();
  const rural = (road: number) => {
    let is = wild.get(road);
    if (is === undefined) {
      let [green, all] = [0, 0];
      const line = roads[road];
      for (let i = 3; i + 1 < line.length; i += 2) {
        const [ax, az, bx, bz] = [line[i - 2] / 2, -line[i - 1] / 2, line[i] / 2, -line[i + 1] / 2], long = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(long / 25));
        for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const t = (k + 0.5) / n, o = (s * (line[0] / 2 + 0.6)) / (long || 1), on = surface(ax + (bx - ax) * t + (bz - az) * o, az + (bz - az) * t - (bx - ax) * o); all += long; if (on === "verge" || on === null) green += long; }
      }
      wild.set(road, (is = all > 0 && green / all > 0.6));
    }
    return is;
  };
  const freeOf = (p: Piece, along: number) => { let least = 99; for (const [s, half] of meets[p.road]) least = Math.min(least, Math.abs(along - s) - half); for (const c of zebraAlong.get(p.road) ?? []) least = Math.min(least, Math.abs(along - c) - ZEBRA / 2 - 1); return Math.max(0, least); };
  const zebraAlong = new Map<number, number[]>();
  for (const { p, s } of zebras) { const l = zebraAlong.get(p.road); if (l) l.push(p.from + s); else zebraAlong.set(p.road, [p.from + s]); }
  const slope = (x: number, z: number): [number, number] => [(ground(x + 8, z) - ground(x - 8, z)) / 16, (ground(x, z + 8) - ground(x, z - 8)) / 16];
  /** Squares with small stones, once a place has told of them. */
  let setts: number[][] = [];

  // What is painted, as flat outlines with their street: crossings, and the lines where drivers stop or give way.
  type Paint = { poly: number[]; look: number; p: Piece; origin: number };
  const paints = new Map<string, Paint[]>();
  const paint = (p: Piece, from: number, to: number, a: number, b: number, look: number) => {
    const at = (s: number, o: number) => [p.ax + p.dx * s + p.dz * o, p.az + p.dz * s - p.dx * o], poly = [...at(from, a), ...at(to, a), ...at(to, b), ...at(from, b)];
    const mx = (poly[0] + poly[4]) / 2, mz = (poly[1] + poly[5]) / 2, k = `${Math.floor(mx / TILE)},${Math.floor(-mz / TILE)}`, l = paints.get(k), made = { poly, look, p, origin: from };
    if (l) l.push(made); else paints.set(k, [made]);
  };
  for (const { p, s } of zebras) if (p.width >= 3) paint(p, s - ZEBRA / 2, s + ZEBRA / 2, -(p.width / 2 - 0.25), p.width / 2 - 0.25, LOOK.zebra);
  /** The signs that go with those lines: where the drivers who wait see them, on their right. */
  const halts: Halt[] = [];
  for (const [list, look] of [[marks?.stops, LOOK.line], [marks?.yields, LOOK.dashes]] as const) for (const [a, b] of list ?? []) {
    const x = a / 2, z = -b / 2, p = streetAt(x, z);
    if (!p) continue;
    const s = (x - p.ax) * p.dx + (z - p.az) * p.dz, along = p.from + s, next = meets[p.road].map(([m, half]) => ({ far: Math.abs(m - along), way: Math.sign(m - along), half })).sort((q, r) => q.far - r.far)[0];
    // On the crossing itself, or far from any, the map doesn't say who waits.
    if (!next || next.far < 1 || next.far > 40) continue;
    const back = next.far < next.half + 1 ? next.half + 1 - next.far : 0, spot = s - next.way * back;
    if (spot < 0.5 || spot > p.long - 0.5) continue;
    // Drivers keep right: to the right of someone who goes along the street, `across` is below zero.
    paint(p, spot - LINE / 2, spot + LINE / 2, next.way > 0 ? -(p.width / 2 - 0.2) : 0.1, next.way > 0 ? -0.1 : p.width / 2 - 0.2, look);
    for (let off = p.width / 2 + 0.45; off < p.width / 2 + 3.5; off += 0.25) {
      const x = p.ax + p.dx * (spot - next.way * 0.8) - p.dz * off * next.way, z = p.az + p.dz * (spot - next.way * 0.8) + p.dx * off * next.way;
      // Its plate is wider than its post, and neither hangs over the roadway.
      if ([[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].some(([u, v]) => /^(road|curb)$/.test(surface(x + u, z + v) ?? ""))) continue;
      if (!halts.some((h) => Math.hypot(h.x - x, h.z - z) < 2)) halts.push({ x, z, turn: Math.atan2(-p.dx * next.way, -p.dz * next.way), stop: look === LOOK.line });
      break;
    }
  }

  type Drape = ReturnType<typeof draper>;
  /** Draws some tiles, one after the other, in short steps. */
  function* build(places: [number, number][], drape: Drape, close: boolean) {
    const [i0, j0] = places.reduce(([a, b], [i, j]) => [Math.min(a, i), Math.min(b, j)], [Infinity, Infinity]), [i1, j1] = places.reduce(([a, b], [i, j]) => [Math.max(a, i), Math.max(b, j)], [-Infinity, -Infinity]);
    const ox = Math.round(((i0 + i1 + 1) / 2) * TILE), oz = -Math.round(((j0 + j1 + 1) / 2) * TILE), oy = Math.round(ground(ox, oz)), mesh = meshOf(ox, oz, oy), ends: number[] = [];
    for (const [i, j] of places) {
      const tile = openTile(byPlace.get(`${i},${j}`)!), last: (() => void)[] = [];
      for (const kind of SURFACES) {
        // From afar the ground's own photo shows what lies beside a country road, and a curb is far thinner than a pixel.
        if (!close && (kind === "verge" || kind === "curb")) continue;
        for (const rings of tile.shapes[kind]) {
          const flat = rings.flat(), holes: number[] = [];
          let n = 0;
          for (const r of rings.slice(0, -1)) holes.push((n += r.length / 2));
          const points = Array.from({ length: flat.length / 2 }, (_, k) => new THREE.Vector2(flat[k * 2], flat[k * 2 + 1])), look = kind === "curb" || kind === "island" ? LOOK.walk : LOOK[kind as "road" | "walk" | "verge" | "plaza"];
          const cut = [0, ...holes, points.length], faces = THREE.ShapeUtils.triangulateShape(points.slice(0, cut[1]), holes.map((from, k) => points.slice(from, cut[k + 2])));
          let cuts = 0;
          for (const [a, b, c] of faces) {
            // A tile with many curbs takes longer than one picture has, so it goes on in the next.
            if (++cuts % 12 === 0) yield;
            drape([points[a].x, -points[a].y, points[b].x, -points[b].y, points[c].x, -points[c].y], (bit) => {
            let [mx, mz] = [0, 0];
            for (let k = 0; k < bit.length; k += 2) { mx += bit[k]; mz += bit[k + 1]; }
            mx /= bit.length / 2; mz /= bit.length / 2;
            put(bit, look, kind, streetAt(mx, mz));
            });
          }
          if (close) yield;
          if (close && RAISED.has(kind)) for (const [r, ring] of rings.entries()) {
            // Outlines run one way and their holes the other, so the paving is always on the same hand.
            const turned = areaOf(ring) > 0 === (r === 0);
            for (let k = 0, m = ring.length - 2; k < ring.length; m = k, k += 2) {
              const [ax, ay, bx, by] = turned ? [ring[m], ring[m + 1], ring[k], ring[k + 1]] : [ring[k], ring[k + 1], ring[m], ring[m + 1]], long = Math.hypot(bx - ax, by - ay);
              if (long < 0.03) continue;
              const ex = (bx - ax) / long, ey = (by - ay) / long, beyond = surface((ax + bx) / 2 + ey * 0.05, -((ay + by) / 2 - ex * 0.05));
              if (!beyond || !RAISED.has(beyond)) last.push(() => rise(ax, -ay, bx, -by, long, kind));
            }
          }
        }
      }
      for (const [k, draw] of last.entries()) { if (k % 24 === 23) yield; draw(); }
      for (const { poly, look, p, origin } of paints.get(`${i},${j}`) ?? []) drape(areaOf(poly) > 0 ? poly : [6, 4, 2, 0].flatMap((k) => [poly[k], poly[k + 1]]), (bit) => put(bit, look, "road", p, origin));
      ends.push(mesh.index.length);
      yield;
    }
    function put(bit: number[], look: number, kind: string, p: Piece | undefined, origin?: number) {
      const own = (p ? numbers.get(p)! + 1 : 0) * 16 + (kind === "curb" ? 15 : look), country = look === LOOK.road && p && rural(p.road) ? -1 : 1;
      const ids: number[] = [];
      for (let k = 0; k < bit.length; k += 2) {
        const x = bit[k], z = bit[k + 1], painted = origin !== undefined;
        ids.push(mesh.corner(x, z, painted ? -1 : own, () => {
          const s = p ? (x - p.ax) * p.dx + (z - p.az) * p.dz : z, across = p ? (x - p.ax) * p.dz - (z - p.az) * p.dx : x, off = Math.abs(across), along = (p?.from ?? 0) + s;
          // The shader knows a curb by how close it is to the roadway. This network draws it as a surface of its own.
          const half = kind === "curb" ? off - 0.1 : kind === "walk" || kind === "island" ? Math.min(p ? p.width / 2 : 0, off - 0.25) : (p ? p.width / 2 : 4) * country;
          const small = look === LOOK.plaza ? (setts.some((r) => inShape([r], x, -z)) ? 0 : 1) : 0;
          return { y: ground(x, z) + (close ? lift(kind, x, z) : RAISED.has(kind) ? CURB : 0), along: painted ? s - origin : along, across, half, free: look === LOOK.plaza ? small : p && look === LOOK.road ? freeOf(p, along) : 99, look, way: p ? [p.dx, p.dz] : [1, 0], slope: close ? slope(x, z) : [0, 0] };
        }));
      }
      // Seen from above, corners run against the clock.
      const up = areaOf(bit) < 0;
      for (let k = 1; k + 1 < ids.length; k++) { const [a, b, c] = [ids[0], ids[k], ids[k + 1]]; if (a !== b && b !== c && a !== c) mesh.index.push(a, up ? b : c, up ? c : b); }
    }
    function rise(ax: number, az: number, bx: number, bz: number, long: number, kind: string) {
      const n = Math.max(1, Math.ceil(long / 2)), dx = (bx - ax) / long, dz = (bz - az) / long;
      const at = (k: number, top: boolean) => { const s = (long * k) / n, x = ax + dx * s, z = az + dz * s; return mesh.corner(x, z, -1, () => ({ y: ground(x, z) + (top ? lift(kind, x, z) : -0.05), along: s, across: 3.1, half: 3, free: 99, look: LOOK.walk, way: [dx, dz], slope: [0, 0] })); };
      for (let k = 0; k < n; k++) { const [a, b, c, d] = [at(k, false), at(k + 1, false), at(k + 1, true), at(k, true)]; mesh.index.push(a, b, c, a, c, d); }
    }
    return { geometry: mesh.done(), at: [ox, oy, oz] as const, ends };
  }
  const stand = ({ geometry, at: [x, y, z] }: { geometry: THREE.BufferGeometry; at: readonly [number, number, number] }) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); m.scale.set(1 / 50, 1 / 100, 1 / 50); m.renderOrder = 5.1;
    group.add(m);
    return m;
  };
  const blocks = (size: number) => { const out = new Map<string, [number, number][]>(); for (const [i, j] of tiles) { const k = `${Math.floor(i / size)},${Math.floor(j / size)}`, l = out.get(k); if (l) l.push([i, j]); else out.set(k, [[i, j]]); } return out; };

  // The whole town, coarser. A part that is drawn up close leaves its place here.
  type Wide = { mesh: THREE.Mesh; all: ArrayLike<number>; spans: Map<string, [number, number]>; stale: boolean };
  const wides: Wide[] = [], wideOf = new Map<string, Wide>(), near = blocks(NEAR), shown = new Map<string, THREE.Mesh>();
  function show(key: string, m: THREE.Mesh | null) {
    const old = shown.get(key), wide = wideOf.get(key);
    if (old) { old.removeFromParent(); old.geometry.dispose(); shown.delete(key); }
    if (m) shown.set(key, m);
    if (wide) wide.stale = true;
  }
  function refresh() {
    for (const w of wides) if (w.stale) {
      w.stale = false;
      const index = w.mesh.geometry.index!, into = index.array as Uint32Array;
      let n = 0;
      for (const [key, [from, to]] of w.spans) if (!shown.has(key)) for (let k = from; k < to; k++) into[n++] = w.all[k];
      index.needsUpdate = true;
      w.mesh.geometry.setDrawRange(0, n);
      w.mesh.visible = n > 0;
    }
  }
  let work: { key: string; steps: ReturnType<typeof build> } | undefined, closed = false;
  const fine = draper(hills, TIGHT, (x, z) => zebraCells.has(`${Math.floor(x / 16)},${Math.floor(z / 16)}`));
  const awayFrom = (key: string, eye: THREE.Vector3) => { const [i, j] = key.split(",").map(Number), size = NEAR * TILE, x0 = i * size, z1 = -j * size, dx = Math.max(x0 - eye.x, 0, eye.x - x0 - size), dz = Math.max(z1 - size - eye.z, 0, eye.z - z1); return Math.hypot(dx, dz, Math.max(0, eye.y - ground(Math.min(Math.max(eye.x, x0), x0 + size), Math.min(Math.max(eye.z, z1 - size), z1)))); };

  return {
    group, material,
    /** Where the map knows of traffic lights, in half meters. */
    signals: marks?.signals ?? [],
    /** Stop and yield signs, where the map knows of them. */
    halts,
    /** The painted crossings, each in the middle of its street, with the way the street goes. */
    zebras: zebras.filter(({ p }) => p.width >= 3).map(({ p, s }) => ({ x: p.ax + p.dx * s, z: p.az + p.dz * s, dx: p.dx, dz: p.dz, width: p.width })),
    /** What lies at a spot in the scene: the kind of surface, or null beside the streets. */
    surface,
    lift: (x: number, z: number) => lift(surface(x, z), x, z),
    /** Whether a road mostly runs between verges, out in the country. */
    rural,
    /** The closest spot with room for a person on a sidewalk, or null where none is within reach. */
    sidewalkNear(x: number, z: number, far = 30) {
      for (let r = 0; r <= far; r += 0.5) for (let k = 0, n = Math.max(1, Math.round(r * 6)); k < n; k++) {
        const a = x + Math.cos((k / n) * 2 * Math.PI) * r, b = z + Math.sin((k / n) * 2 * Math.PI) * r;
        if ([[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([u, v]) => surface(a + u, b + v) === "walk")) return { x: a, z: b };
      }
      return null;
    },
    /** Lays the whole town, a tile at a time, so the page can answer in between. */
    *lay() {
      const loose = draper(hills, LOOSE);
      for (const list of blocks(FAR).values()) {
        const key = ([i, j]: [number, number]) => `${Math.floor(i / NEAR)},${Math.floor(j / NEAR)}`;
        list.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
        const steps = build(list, loose, false);
        let r = steps.next();
        while (!r.done) { yield; r = steps.next(); }
        const mesh = stand(r.value), wide: Wide = { mesh, all: mesh.geometry.index!.array.slice(), spans: new Map(), stale: false };
        list.forEach((t, k) => { const own = key(t), from = k ? r.value!.ends[k - 1] : 0, to = r.value!.ends[k], had = wide.spans.get(own); wide.spans.set(own, [had ? had[0] : from, to]); wideOf.set(own, wide); });
        wides.push(wide);
      }
    },
    /** Draws the streets around the eye in full, a little in each picture. Says whether there is more to do. */
    follow(eye: THREE.Vector3, budget = 3) {
      if (closed) return false;
      const until = performance.now() + budget;
      let next: string | undefined;
      const look = () => {
        next = undefined;
        let least = REACH;
        const size = NEAR * TILE, r = Math.ceil(REACH / size), ci = Math.floor(eye.x / size), cj = Math.floor(-eye.z / size);
        for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) { const k = `${i},${j}`; if (!near.has(k) || shown.has(k)) continue; const d = awayFrom(k, eye); if (d < least) { least = d; next = k; } }
      };
      for (const key of [...shown.keys()]) if (awayFrom(key, eye) > REACH + STAY) show(key, null);
      if (work && awayFrom(work.key, eye) > REACH + STAY) work = undefined;
      do {
        if (!work) { look(); if (!next) break; work = { key: next, steps: build(near.get(next)!, fine, true) }; }
        const r = work.steps.next();
        if (r.done) { show(work.key, stand(r.value)); work = undefined; }
      } while (performance.now() < until);
      refresh();
      if (!work) look();
      const more = Boolean(work ?? next);
      if (more) wake();
      return more;
    },
    /** What someone on foot needs from the streets around them. */
    walker() {
      let mirrored: Solid[] | undefined, cx = Infinity, cz = Infinity;
      const floor = (x: number, base: number, z: number) => (Math.abs(base - ground(x, z)) > 0.05 ? base : base + lift(surface(x, z), x, z));
      return {
        floor,
        // A tree's bed is a square in the sidewalk. Its whole rim must lie there, away from a lowered curb.
        treeBed(x: number, z: number, dx: number, dz: number, radius: number) {
          const at = (u: number, v: number) => { const a = x + u * dx - v * dz, b = z + u * dz + v * dx; return surface(a, b) === "walk" && !lowered(a, b) ? ground(a, b) + lift("walk", a, b) : NaN; }, center = at(0, 0), r = radius;
          const along = (at(r, 0) - at(-r, 0)) / (2 * r), across = (at(0, r) - at(0, -r)) / (2 * r), height = (u: number, v: number) => center + along * u + across * v;
          for (const u of [-r, r]) for (const v of [-r, r]) if (!(Math.abs(at(u, v) - height(u, v)) < 0.04)) return null;
          return height;
        },
        materials: () => [material],
        sidewalks() {},
        paths(data: { plazas: number[][]; setts?: [walk: number, plazas: number] }) {
          setts = data.setts ? data.plazas.slice(0, data.setts[1]).map((r) => r.map((v) => v / 2)) : [];
          if (setts.length) { work = undefined; for (const key of [...shown.keys()]) show(key, null); }
        },
        follow(x: number, z: number, solids: Solid[]) {
          const moved = Math.hypot(x - cx, z - cz) >= 70;
          if (moved) { cx = x; cz = z; }
          if (moved || solids !== mirrored) { mirrored = solids; mirror.draw(solids, cx, cz); }
        },
        dispose() {},
      };
    },
    status: () => ({ near: shown.size, far: wides.length, pending: work ? 1 : 0 }),
    dispose() { if (closed) return; closed = true; work = undefined; for (const m of [...group.children] as THREE.Mesh[]) { m.removeFromParent(); m.geometry.dispose(); } material.dispose(); mirror.dispose(); shown.clear(); },
  };
}
