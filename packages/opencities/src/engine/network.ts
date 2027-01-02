import type { Ground } from "./hills.ts";
import { KINDS, kindOf } from "./fleet-kinds.ts";
import type { VehicleSpot } from "./lanes.ts";
import { type Body, clearAhead, laneCenter, lightAt, type Stop } from "./traffic.ts";

/** A street that cars may use: its middle as east and north in meters, and heights on a bridge. `key` is its place in the list it came from. */
export type Way = { key: number; width: number; rank: number; one: boolean; line: number[]; heights?: number[] };

/** The narrowest street where two cars pass each other, and the narrowest one-way street, in meters. */
const PASSING = 4, SINGLE = 2.8;
/** How far an end may miss the street it belongs to, and how long a hole beside a bridge may be. */
const MISS = 5, HOLE = 30;
/** Two lanes meet where their middles come closer than this, or a little less when cars only pass each other. */
const APART = 2.35, PASS = 1.9, OVER = 3;
const LOOK = 1.25, NEAR_END = 26;
/** What a car leaves free before and after a crossing. */
const BEFORE = 1.8, AFTER = 0.8;
/** Seconds after which someone who waits goes first. */
const TIRED = 9;
/** How drivers go: m/s² to get faster, to brake as usual, and at most, the pull they take in a bend, and the slowest in a bend in m/s. */
const FASTER = 2.4, EASY = 2.4, BRAKE = 4.5, HARD = 9, ASIDE = 2.4, SLOWEST = 2.8;
/** How far ahead a driver knows the way, in meters. */
const PLAN = 190;
/** A shared stretch of a lane. `from` and `to` are for the middle of a car. */
type Shared = { from: number; to: number; with: Set<Shared>; held: Set<Driver> };
type Bar = { at: number };
export type Zebra = { x: number; z: number; /** Along the street. */ dx: number; dz: number; width: number; /** Who wants to cross, or does. */ busy: number; at: { lane: Lane; at: number }[] };
export type Lane = {
  id: number; key: number; rank: number; turn: boolean; total: number;
  at: Float32Array; x: Float32Array; z: Float32Array; /** Set where it leaves the ground. */ y: Float32Array | null;
  next: Lane[]; odds: number[]; /** The same street the other way. */ back?: Lane; /** Where a turn comes from and leads to. */ from?: Lane; to?: Lane;
  /** How much a turn turns: left is above zero. */ bend: number;
  /** m/s that the street allows, and the most in a turn. */ limit: number; slow: Float32Array;
  /** The map ends here, so cars leave it, or come from there. */ leaves: boolean; enters: boolean;
  /** Goes first where it meets others, or has to come to a halt. */ first: boolean; halt: boolean; /** The roundabout it belongs to, from 1. */ ring: number; /** Too narrow for a bus, too sharp a turn, or no way on from there for one. */ small: boolean;
  shared: Shared[]; lights: { at: number; first: boolean }[]; gates: { at: number; crossing: { shut: boolean } }[]; zebras: { at: number; zebra: Zebra }[];
  /** The cars on it right now, as far as they stick into it, from its start. */ cars: { car: Driver; at: number }[];
};
export type Driver = {
  /** The lanes behind, under and before it, and which of them its middle is on. */ path: Lane[]; on: number; at: number;
  now: number; /** How this driver takes a speed limit. */ bold: number; kind: number; seed: number; rolled: number; brake: number; clear?: number;
  claims: { what: Shared; left: number }[]; asked: number; waits: number; halted: Lane | null; dice: number; /** Stopped for people at this crossing. */ yields: Zebra | null; /** 1 left, -1 right: where it is about to turn. */ sign: number; stuck: number;
};

const half = (c: Driver) => KINDS[c.kind].long;
const STEP = 4;

/** Finds what lies close to a spot without looking at everything. */
function gridOf<T>(cell: number) {
  const m = new Map<number, T[]>(), key = (i: number, j: number) => (i + 32768) * 65536 + j + 32768;
  return {
    put(x: number, y: number, v: T) { const k = key(Math.floor(x / cell), Math.floor(y / cell)), l = m.get(k); if (l) l.push(v); else m.set(k, [v]); },
    *near(x: number, y: number, r: number) { for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((y - r) / cell); j <= Math.floor((y + r) / cell); j++) yield* m.get(key(i, j)) ?? []; },
  };
}

type Edge = Way & { a: string; b: string; lengths: number[]; total: number; /** Which roundabout it belongs to, from 1. */ ring: number; rim: [boolean, boolean] };

/** Cuts the streets where they meet. Ends that miss their street by a little are led to it, and so are bridges that stop short of their road. */
export function edgesOf(ways: Way[], reach: number): Edge[] {
  const name = (x: number, y: number) => `${Math.round(x * 2)},${Math.round(y * 2)}`;
  const list = ways.map((w) => ({ ...w, line: [...w.line], heights: w.heights && [...w.heights] }));
  const count = () => { const m = new Map<string, number>(); for (const { line: l } of list) for (let i = 0; i < l.length; i += 2) { const k = name(l[i], l[i + 1]); m.set(k, (m.get(k) ?? 0) + (i && i < l.length - 2 ? 2 : 1)); } return m; };
  let met = count();
  const pieces = gridOf<[number, number]>(40);
  list.forEach(({ line: l }, w) => { for (let i = 0; i + 3 < l.length; i += 2) { const n = Math.ceil(Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]) / 20); for (let k = 0; k <= n; k++) pieces.put(l[i] + ((l[i + 2] - l[i]) * k) / n, l[i + 1] + ((l[i + 3] - l[i + 1]) * k) / n, [w, i]); } });
  const cuts = new Map<number, { i: number; t: number; x: number; y: number }[]>(), rim = (x: number, y: number) => Math.max(Math.abs(x), Math.abs(y)) > reach - 6;
  const loose: { w: number; end: 0 | 1; x: number; y: number }[] = [];
  list.forEach((w, n) => ([0, 1] as const).forEach((end) => {
    const l = w.line, i = end ? l.length - 2 : 0, x = l[i], y = l[i + 1];
    if ((met.get(name(x, y)) ?? 0) > 1 || rim(x, y)) return;
    let best = MISS, hit: { w: number; i: number; t: number; x: number; y: number } | null = null;
    for (const [m, k] of pieces.near(x, y, MISS + 12)) {
      if (m === n || Boolean(list[m].heights) !== Boolean(w.heights) && list[m].heights) continue;
      const o = list[m].line, ux = o[k + 2] - o[k], uy = o[k + 3] - o[k + 1], t = Math.max(0, Math.min(1, ((x - o[k]) * ux + (y - o[k + 1]) * uy) / (ux * ux + uy * uy || 1))), px = o[k] + ux * t, py = o[k + 1] + uy * t, d = Math.hypot(px - x, py - y);
      if (d < best) { best = d; hit = { w: m, i: k, t, x: px, y: py }; }
    }
    if (!hit) { loose.push({ w: n, end, x, y }); return; }
    // The end moves onto the other street, which gets a corner there.
    const o = list[hit.w].line, c = hit.t < 0.02 ? hit.i : hit.t > 0.98 ? hit.i + 2 : -1;
    const px = c < 0 ? hit.x : o[c], py = c < 0 ? hit.y : o[c + 1];
    if (c < 0) { const l2 = cuts.get(hit.w) ?? []; l2.push({ i: hit.i, t: hit.t, x: px, y: py }); cuts.set(hit.w, l2); }
    l[i] = px; l[i + 1] = py;
  }));
  for (const [w, l] of cuts) for (const c of l.sort((a, b) => b.i - a.i || b.t - a.t)) { const way = list[w], h = way.heights; way.line.splice(c.i + 2, 0, c.x, c.y); if (h) h.splice(c.i / 2 + 1, 0, h[c.i / 2] + (h[c.i / 2 + 1] - h[c.i / 2]) * c.t); }
  // A bridge and its road may leave a hole between them.
  const used = new Set<object>();
  const holes = loose.flatMap((a, i) => loose.slice(i + 1).map((b) => ({ a, b, d: Math.hypot(a.x - b.x, a.y - b.y) }))).filter(({ a, b, d }) => a.w !== b.w && d < HOLE && (list[a.w].heights || list[b.w].heights)).sort((a, b) => a.d - b.d);
  for (const { a, b } of holes) {
    if (used.has(a) || used.has(b)) continue;
    const l = list[a.w].line, i = a.end ? l.length - 2 : 0, j = a.end ? i - 2 : 2, on = ((b.x - a.x) * (l[i] - l[j]) + (b.y - a.y) * (l[i + 1] - l[j + 1])) / (Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(l[i] - l[j], l[i + 1] - l[j + 1]));
    if (on < 0.8) continue;
    used.add(a); used.add(b);
    const h = (e: typeof a) => { const hs = list[e.w].heights; return hs ? hs[e.end ? hs.length - 1 : 0] : NaN; };
    list.push({ key: -1, width: Math.min(list[a.w].width, list[b.w].width), rank: Math.min(list[a.w].rank, list[b.w].rank), one: false, line: [a.x, a.y, b.x, b.y], heights: [h(a), h(b)] });
  }
  met = count();
  const out: Edge[] = [];
  for (const w of list) {
    const l = w.line, h = w.heights; let from = 0;
    for (let i = 2; i < l.length; i += 2) {
      if (i < l.length - 2 && met.get(name(l[i], l[i + 1])) === 2) continue;
      const line = l.slice(from, i + 2), lengths: number[] = []; let total = 0;
      for (let k = 2; k < line.length; k += 2) { const d = Math.hypot(line[k] - line[k - 2], line[k + 1] - line[k - 1]); lengths.push(d); total += d; }
      if (total > 0.3) out.push({ ...w, line, heights: h?.slice(from / 2, i / 2 + 1), a: name(line[0], line[1]), b: name(line.at(-2)!, line.at(-1)!), lengths, total, ring: 0, rim: [rim(line[0], line[1]), rim(line.at(-2)!, line.at(-1)!)] });
      from = i;
    }
  }
  // A roundabout: one-way pieces that lead back to where they began, always bending the same way.
  let rings = 0; const starts = new Map<string, Edge[]>();
  for (const e of out) if (e.one) { const s = starts.get(e.a); if (s) s.push(e); else starts.set(e.a, [e]); }
  const heading = (e: Edge, end: boolean) => { const l = e.line, i = end ? l.length - 4 : 0; return Math.atan2(l[i + 3] - l[i + 1], l[i + 2] - l[i]); };
  for (const e of out) {
    if (!e.one || e.ring) continue;
    const round = [e]; let long = e.total, at = e;
    while (at.b !== e.a && long < 260 && round.length < 24) {
      const h = heading(at, true), on = (starts.get(at.b) ?? []).filter((n) => !round.includes(n)).map((n) => ({ n, t: Math.atan2(Math.sin(heading(n, false) - h), Math.cos(heading(n, false) - h)) })).filter((q) => Math.abs(q.t) < 1.2).sort((a, b) => b.t - a.t)[0];
      if (!on) break;
      at = on.n; round.push(at); long += at.total;
    }
    if (at.b !== e.a || long > 260) continue;
    let area = 0; for (const r of round) for (let i = 0; i + 3 < r.line.length; i += 2) area += r.line[i] * r.line[i + 3] - r.line[i + 2] * r.line[i + 1];
    if (area / 2 > (long * long) / (4 * Math.PI) * 0.6) { rings++; for (const r of round) r.ring = rings; }
  }
  return out;
}

type Point = [x: number, y: number, up: number];
/** Moves a line to its right by some meters, and rounds its corners. */
function beside(line: Point[], off: number): Point[] {
  const l = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.05), n = l.length, dir = (i: number) => { const a = l[i], b = l[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  if (n < 2) return line;
  const moved: Point[] = l.map((p, i) => {
    const a = dir(Math.max(0, i - 1)), b = dir(Math.min(n - 2, i)), k = off / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[1] + b[1]) * k, p[1] - (a[0] + b[0]) * k, p[2]];
  });
  const out: Point[] = [moved[0]];
  for (let i = 1; i + 1 < n; i++) {
    const [a, p, b] = [moved[i - 1], moved[i], moved[i + 1]], da = Math.hypot(p[0] - a[0], p[1] - a[1]), db = Math.hypot(b[0] - p[0], b[1] - p[1]), turn = Math.abs(Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]))), cut = Math.min(4 + turn * 4, da / 2, db / 2);
    if (turn < 0.03 || cut < 0.2) { out.push(p); continue; }
    const s = p.map((v, k) => v + ((a[k] - v) * cut) / da), e = p.map((v, k) => v + ((b[k] - v) * cut) / db), m = Math.max(2, Math.min(8, Math.ceil(turn * 6)));
    for (let k = 0; k <= m; k++) { const t = k / m, u = 1 - t; out.push([0, 1, 2].map((c) => u * u * s[c] + 2 * u * t * p[c] + t * t * e[c]) as Point); }
  }
  out.push(moved[n - 1]);
  return out;
}
/** The way through a crossing: it leaves one lane and joins another without a corner. */
function through(a: Point, ta: number, b: Point, tb: number): { line: Point[]; bend: number; tight: number; /** The most m/s that the bend allows. */ fast: number } {
  const bend = Math.atan2(Math.sin(tb - ta), Math.cos(tb - ta)), chord = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.abs(bend), k = (w < 0.05 ? 1 / 3 : (4 / 3) * Math.tan(w / 4) / (2 * Math.sin(w / 2))) * chord;
  const p = [a, [a[0] + Math.cos(ta) * k, a[1] + Math.sin(ta) * k], [b[0] - Math.cos(tb) * k, b[1] - Math.sin(tb) * k], b], n = Math.max(2, Math.min(24, Math.ceil(chord / (w > 0.1 ? 0.7 : 3)))), line: Point[] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, q = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; line.push([p.reduce((s, v, j) => s + v[0] * q[j], 0), p.reduce((s, v, j) => s + v[1] * q[j], 0), a[2] + (b[2] - a[2]) * t]); }
  let sway = 0, long = 0; for (let i = 1; i <= n; i++) { const [p1, p2] = [line[i - 1], line[i]]; long += Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); if (i > 1) { const p0 = line[i - 2]; sway += Math.abs(Math.atan2((p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]), (p1[0] - p0[0]) * (p2[0] - p1[0]) + (p1[1] - p0[1]) * (p2[1] - p1[1]))); } }
  return { line, bend, tight: w > 0.3 ? chord / (2 * Math.sin(w / 2)) : Infinity, fast: sway < 0.05 ? 99 : Math.max(SLOWEST, Math.sqrt((ASIDE * long) / sway)) };
}

/** Where cars like to drive. A big road has many more of them, and most go straight on. */
const LIKED = (rank: number) => (rank >= 13 ? 10 : rank >= 11 ? 7 : rank >= 9 ? 4 : 0.45);
const usual = (rank: number, long: number) => (rank >= 9 ? (long > 350 ? 80 : 50) : long > 500 ? 60 : 32) / 3.6;

/** Meters from the middle of a street to its lane. One lane alone keeps to the middle. On a narrow street both cars go as far aside as they need to pass. */
const aside = (w: Way) => (w.one ? (w.width < 4.6 ? 0 : laneCenter(w.width)) : Math.max(1, laneCenter(w.width)));

/** Every lane of a town and every way through its crossings, with only those from which a car can always go on. */
export function lanesFrom(ways: Way[], { reach, ground, left = false }: { reach: number; ground: Ground; left?: boolean }) {
  const edges = edgesOf(ways.filter((w) => w.rank >= 6 && w.width >= (w.one ? SINGLE : w.rank >= 9 ? 3 : PASSING)), reach), hand = left ? -1 : 1;
  type End = { e: Edge; out: boolean; dir: number; cut: number };
  const nodes = new Map<string, End[]>(), ends = new Map<Edge, [End, End]>();
  for (const e of edges) {
    const l = e.line, n = l.length, made: [End, End] = [{ e, out: true, dir: Math.atan2(l[3] - l[1], l[2] - l[0]), cut: 1 }, { e, out: false, dir: Math.atan2(l[n - 3] - l[n - 1], l[n - 4] - l[n - 2]), cut: 1 }];
    ends.set(e, made);
    [e.a, e.b].forEach((k, i) => { const at = nodes.get(k); if (at) at.push(made[i]); else nodes.set(k, [made[i]]); });
  }
  // How far before the middle of a crossing its lanes end: behind the corner of the other streets.
  for (const at of nodes.values()) for (const end of at) for (const o of at) {
    if (o === end) continue;
    const angle = Math.abs(Math.atan2(Math.sin(o.dir - end.dir), Math.cos(o.dir - end.dir)));
    const shift = Math.abs(aside(end.e) - aside(o.e)), need = angle > 2.75 ? 1.5 + shift * 9 : (o.e.width / 2 + (end.e.width / 2) * Math.cos(angle)) / Math.max(0.35, Math.sin(angle)) + (end.e.ring || o.e.ring ? 2.4 : 4.4) * Math.tan((Math.PI - angle) / 2);
    end.cut = Math.max(end.cut, Math.min(need, 16));
  }
  const lanes: Lane[] = [], leaving = new Map<End, Lane>(), coming = new Map<End, Lane>();
  const make = (p: Point[], raised: boolean, rest: Partial<Lane>): Lane => {
    const n = p.length, at = new Float32Array(n), x = new Float32Array(n), z = new Float32Array(n), y = raised ? new Float32Array(n) : null;
    p.forEach((q, i) => { x[i] = q[0]; z[i] = -q[1]; if (y) y[i] = q[2]; if (i) at[i] = at[i - 1] + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]); });
    return { id: -1, key: -1, rank: 0, turn: false, total: at[n - 1], at, x, z, y, next: [], odds: [], bend: 0, limit: 0, slow: new Float32Array(0), leaves: false, enters: false, first: false, halt: false, ring: 0, small: false, shared: [], lights: [], gates: [], zebras: [], cars: [], ...rest };
  };
  for (const e of edges) {
    const [s, t] = ends.get(e)!, most = Math.max(0.2, e.total * 0.42), a = Math.min(s.cut, most), b = Math.min(t.cut, most), line: Point[] = [];
    const h = (i: number) => (e.heights ? (Number.isNaN(e.heights[i]) ? ground(e.line[i * 2], -e.line[i * 2 + 1]) : e.heights[i]) : 0);
    let gone = 0;
    const put = (d: number, i: number) => { const t = (d - gone) / e.lengths[i], j = i * 2; line.push([e.line[j] + (e.line[j + 2] - e.line[j]) * t, e.line[j + 1] + (e.line[j + 3] - e.line[j + 1]) * t, h(i) + (h(i + 1) - h(i)) * t]); };
    for (let i = 0; i < e.lengths.length; i++) {
      const to = gone + e.lengths[i];
      if (a >= gone && a < to) put(a, i);
      if (e.total - b > gone && e.total - b <= to) put(e.total - b, i);
      else if (to > a && to < e.total - b) line.push([e.line[i * 2 + 2], e.line[i * 2 + 3], h(i + 1)]);
      gone = to;
    }
    const off = hand * aside(e), limit = usual(e.rank, e.total), wide = { rank: e.rank, key: e.key, small: e.rank < 9 || (!e.one && aside(e) < 1.4) };
    const go = make(beside(line, off), Boolean(e.heights), { ...wide, limit: e.ring ? 7 : limit, ring: e.ring, leaves: e.rim[1] && e.rank >= 9, enters: e.rim[0] && e.rank >= 9 });
    lanes.push(go); leaving.set(s, go); coming.set(t, go);
    if (e.one) continue;
    const back = make(beside([...line].reverse(), off), Boolean(e.heights), { ...wide, limit, leaves: e.rim[0] && e.rank >= 9, enters: e.rim[1] && e.rank >= 9 });
    go.back = back; back.back = go;
    lanes.push(back); leaving.set(t, back); coming.set(s, back);
  }
  const heading = (l: Lane, end: boolean) => { const n = l.x.length, i = end ? n - 2 : 0; return Math.atan2(l.z[i] - l.z[i + 1], l.x[i + 1] - l.x[i]); };
  const turns: Lane[] = [];
  for (const at of nodes.values()) {
    const top = Math.max(...at.map(({ e }) => e.rank)), low = Math.min(...at.map(({ e }) => e.rank)), ring = at.some(({ e }) => e.ring);
    for (const end of at) {
      const a = coming.get(end); if (!a) continue;
      a.first = ring ? end.e.ring > 0 : at.length > 2 && end.e.rank === top && top > low;
      const ways = at.flatMap((o) => {
        const b = o === end ? undefined : leaving.get(o); if (!b) return [];
        const n = a.x.length - 1, up = (l: Lane, i: number) => (l.y ? l.y[i] : ground(l.x[i], l.z[i])), t = through([a.x[n], -a.z[n], up(a, n)], heading(a, true), [b.x[0], -b.z[0], up(b, 0)], heading(b, false));
        return [{ b, t, o }];
      });
      // Nobody turns back on the spot, unless the street goes on that way alone.
      const fine = ways.filter(({ t }) => Math.abs(t.bend) < 2.6 && t.tight > (Math.abs(t.bend) > 1.9 ? 3.4 : 2.6));
      for (const { b, t, o } of fine.length ? fine : ways.length === 1 ? ways : []) {
        const lane = make(t.line, Boolean(a.y || b.y), { key: a.key, rank: Math.min(a.rank, b.rank), turn: true, from: a, to: b, bend: t.bend, limit: Math.min(a.limit, b.limit), first: a.first, ring: a.ring && a.ring === b.ring ? a.ring : 0, small: b.small || (Math.abs(t.bend) > 0.3 && t.tight < 7) });
        lane.next = [b]; lane.odds = [1]; lane.slow = new Float32Array([Math.min(lane.limit, t.fast)]);
        // Whoever goes round a roundabout leaves it before long.
        const on = end.e.ring && o.e.ring ? 0.75 : 0.35 + 0.65 * Math.max(0, Math.cos(t.bend)) ** 2;
        a.next.push(lane); a.odds.push((end.e.ring && o.e.ring ? 5 : LIKED(b.rank)) * on); turns.push(lane);
      }
    }
  }
  // Keep the largest part where every lane leads to every other. Whoever leaves the map comes in again on another road.
  let all = [...lanes, ...turns];
  const enter = lanes.filter((l) => l.enters), after = (l: Lane) => (l.leaves ? enter : l.next);
  all.forEach((l, i) => { l.id = i; });
  const best = largest(all, after);
  all = all.filter((l) => best.has(l));
  for (const l of all) { const keep = l.next.map((n) => best.has(n)); l.odds = l.odds.filter((_, i) => keep[i]); l.next = l.next.filter((_, i) => keep[i]); if (l.back && !best.has(l.back)) l.back = undefined; }
  all.forEach((l, i) => { l.id = i; });
  const wide = new Set(all.filter((l) => !l.small)), roomy = largest(all, (l) => (wide.has(l) ? (l.leaves ? enter : l.next).filter((n) => wide.has(n)) : []));
  for (const l of all) l.small = !roomy.has(l);
  for (const l of all) if (!l.turn) bends(l);
  meet(all, ground);
  return { lanes: all, streets: all.filter((l) => !l.turn), enter: enter.filter((l) => best.has(l)), edges };
}

/** The most that the bends of a street allow, every few meters. */
function bends(l: Lane) {
  const n = Math.ceil(l.total / STEP) + 1, spot = { x: 0, y: 0, z: 0, i: 0 }; l.slow = new Float32Array(n).fill(99);
  if (l.x.length > 2) for (let i = 0; i < n; i++) {
    const [a, b, d] = [-5, 0, 5].map((o) => { along(l, Math.max(0, Math.min(l.total, i * STEP + o)), spot); return [spot.x, spot.z]; });
    const turn = Math.abs(Math.atan2((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]), (b[0] - a[0]) * (d[0] - b[0]) + (b[1] - a[1]) * (d[1] - b[1])));
    if (turn > 0.05) l.slow[i] = Math.max(SLOWEST, Math.sqrt((ASIDE * 5) / turn));
  }
  for (let i = n - 2; i >= 0; i--) l.slow[i] = Math.min(l.slow[i], Math.sqrt(l.slow[i + 1] ** 2 + 2 * EASY * 0.8 * STEP));
}
export function along(l: Lane, at: number, out: { x: number; y: number; z: number; i: number }) {
  let lo = 0, hi = l.at.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (l.at[m] <= at) lo = m; else hi = m - 1; }
  const t = (at - l.at[lo]) / (l.at[lo + 1] - l.at[lo] || 1);
  out.i = lo; out.x = l.x[lo] + (l.x[lo + 1] - l.x[lo]) * t; out.z = l.z[lo] + (l.z[lo + 1] - l.z[lo]) * t; out.y = l.y ? l.y[lo] + (l.y[lo + 1] - l.y[lo]) * t : NaN;
  return out;
}
/** Tarjan's way to find the largest part of a graph where everything leads to everything else. */
function largest(all: Lane[], after: (l: Lane) => Lane[]) {
  const n = all.length, seen = new Int32Array(n).fill(-1), low = new Int32Array(n), on = new Uint8Array(n), stack: number[] = [], call: [number, number][] = []; let clock = 0, best: number[] = [];
  for (let r = 0; r < n; r++) {
    if (seen[r] >= 0) continue;
    call.push([r, 0]);
    while (call.length) {
      const top = call[call.length - 1], v = top[0], to = after(all[v]);
      if (!top[1]) { seen[v] = low[v] = clock++; stack.push(v); on[v] = 1; }
      let deeper = false;
      while (top[1] < to.length) { const w = to[top[1]++].id; if (seen[w] < 0) { call.push([w, 0]); deeper = true; break; } if (on[w]) low[v] = Math.min(low[v], seen[w]); }
      if (deeper) continue;
      if (!to.length) top[1] = 1;
      call.pop();
      if (call.length) { const p = call[call.length - 1][0]; low[p] = Math.min(low[p], low[v]); }
      if (low[v] !== seen[v]) continue;
      const part: number[] = []; let w; do { w = stack.pop()!; on[w] = 0; part.push(w); } while (w !== v);
      if (part.length > best.length) best = part;
    }
  }
  return new Set(best.map((i) => all[i]));
}
/** Marks where lanes come too close for two cars at once. Only crossings and the ends of streets can do that. */
function meet(all: Lane[], ground: Ground) {
  const spots: { lane: Lane; at: number; k: number; x: number; y: number; z: number; ux: number; uz: number }[] = [], grid = gridOf<number>(4), p = { x: 0, y: 0, z: 0, i: 0 };
  // Away from crossings, look only where another street comes close.
  const rough = gridOf<Lane>(8), close = new Map<Lane, Uint8Array>(), COARSE = 4;
  for (const lane of all) if (!lane.turn) for (let at = 0; at <= lane.total; at += COARSE) { along(lane, at, p); rough.put(p.x, p.z, lane); }
  for (const lane of all) if (!lane.turn && lane.total > NEAR_END * 2) { const marks = new Uint8Array(Math.ceil(lane.total / COARSE) + 2); for (let i = Math.floor(NEAR_END / COARSE); i * COARSE < lane.total - NEAR_END; i++) { along(lane, i * COARSE, p); for (const o of rough.near(p.x, p.z, 2)) if (o !== lane && o !== lane.back) { marks[i] = marks[i + 1] = 1; if (i) marks[i - 1] = 1; break; } } close.set(lane, marks); }
  for (const lane of all) {
    const n = Math.max(1, Math.ceil(lane.total / LOOK));
    for (let k = 0; k <= n; k++) {
      const at = Math.min(lane.total, k * LOOK);
      if (!lane.turn && at > NEAR_END && at < lane.total - NEAR_END && !close.get(lane)?.[Math.floor(at / COARSE)]) continue;
      along(lane, at, p);
      const d = Math.hypot(lane.x[p.i + 1] - lane.x[p.i], lane.z[p.i + 1] - lane.z[p.i]) || 1;
      grid.put(p.x, p.z, spots.length); spots.push({ lane, at, k, x: p.x, y: lane.y ? p.y : ground(p.x, p.z), z: p.z, ux: (lane.x[p.i + 1] - lane.x[p.i]) / d, uz: (lane.z[p.i + 1] - lane.z[p.i]) / d });
    }
  }
  const near: number[][] = spots.map((a) => {
    const out: number[] = [];
    for (const j of grid.near(a.x, a.z, APART)) {
      const b = spots[j];
      if (b.lane === a.lane || b.lane === a.lane.back || a.lane.next.includes(b.lane) || b.lane.next.includes(a.lane)) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z), facing = a.ux * b.ux + a.uz * b.uz < -0.96;
      if (d > (facing ? PASS : APART) || Math.abs(a.y - b.y) > OVER) continue;
      out.push(j);
    }
    return out;
  });
  const of: Shared[] = []; let last: Shared | null = null, was: (typeof spots)[number] | null = null;
  spots.forEach((s, i) => {
    if (!near[i].length) return;
    if (!last || was!.lane !== s.lane || s.k - was!.k > 3) { last = { from: s.at, to: s.at, with: new Set(), held: new Set() }; s.lane.shared.push(last); }
    last.to = s.at; was = s; of[i] = last;
  });
  near.forEach((l, i) => { for (const j of l) of[i].with.add(of[j]); });
}

/** One car on its lanes. The nose and the tail follow them on their own, so a long car swings as a real one does. */
const spare = { x: 0, y: 0, z: 0, i: 0 };
function axle(c: Driver, off: number, ground: Ground) {
  let i = c.on, at = c.at + off;
  while (at < 0 && i > 0) at += c.path[--i].total;
  while (at > c.path[i].total && i + 1 < c.path.length) at -= c.path[i++].total;
  const l = c.path[i]; along(l, at, spare);
  if (!l.y) spare.y = ground(spare.x, spare.z);
  return spare;
}

/** How often drivers look around, in seconds. */
const GLANCE = 1 / 20;
export type Air = { round: number } | null;
/** All cars of a town. Each one picks its way from crossing to crossing, keeps its distance, and waits for its turn, for red lights, for trains and for people. */
export function townTraffic(net: Pick<ReturnType<typeof lanesFrom>, "lanes" | "streets" | "enter">, { ground, country = "", random, count }: { ground: Ground; country?: string; random: () => number; /** How many at most. */ count?: number }) {
  const { lanes, streets, enter } = net, cars: Driver[] = [];
  /** Meters of street for each car, as busy as each kind of street usually is. A guess: nobody counted them. */
  const share = (l: Lane) => l.total / (l.rank >= 13 ? 95 : l.rank >= 11 ? 130 : l.rank >= 9 ? 210 : 1300);
  const sums: number[] = []; let sum = 0; for (const l of streets) sums.push((sum += share(l)));
  const dice = (c: Driver) => ((c.dice = (Math.imul(c.dice, 1103515245) + 12345) & 0x7fffffff) >>> 8) / 0x800000;
  const extend = (c: Driver) => {
    let long = c.path[c.on].total - c.at;
    for (let i = c.on + 1; i < c.path.length; i++) long += c.path[i].total;
    while (long < PLAN) {
      const l = c.path[c.path.length - 1];
      if (l.leaves || !l.next.length) break;
      let pick = 0;
      if (l.next.length > 1) {
        // A bus keeps to the wider streets where it can.
        const bus = KINDS[c.kind].body === "bus", odds = l.odds.map((o, i) => (bus && l.next[i].small ? 0 : o));
        let q = dice(c) * odds.reduce((a, b) => a + b, 0);
        while (pick < odds.length - 1 && (q -= odds[pick]) >= 0) pick++;
      }
      c.path.push(l.next[pick]); long += l.next[pick].total;
    }
    while (c.on > 0) { let behind = c.at; for (let i = 1; i < c.on; i++) behind += c.path[i].total; if (behind < 9) break; c.path.shift(); c.on--; }
  };
  const list = () => {
    for (const l of lanes) l.cars.length = 0;
    for (const c of cars) {
      const long = half(c) + 1; c.path[c.on].cars.push({ car: c, at: c.at });
      for (let i = c.on - 1, at = c.at; i >= 0 && at < long; i--) { c.path[i].cars.push({ car: c, at: c.path[i].total + at }); at += c.path[i].total; }
    }
    for (const l of lanes) if (l.cars.length > 1) l.cars.sort((a, b) => a.at - b.at);
  };
  /** The next car on the way of this one, and the meters between the middles of both. */
  const ahead = (c: Driver) => {
    let off = -c.at;
    for (let i = c.on; i < c.path.length && off < PLAN; i++) { for (const o of c.path[i].cars) if (o.car !== c && (i > c.on || o.at > c.at || (o.at === c.at && cars.indexOf(o.car) > cars.indexOf(c)))) return { car: o.car, gap: off + o.at }; off += c.path[i].total; }
    return null;
  };
  const start = (s: Shared, c: Driver) => s.from - half(c) - BEFORE, end = (s: Shared, c: Driver) => s.to + half(c) + AFTER;
  /** The shared stretches on the way of a car that it has not left yet, with the meters to where each begins and ends. */
  const coming = (c: Driver, far: number) => {
    const out: { s: Shared; from: number; to: number; lane: Lane }[] = [];
    let off = -c.at; for (let i = 0; i < c.on; i++) off -= c.path[i].total;
    for (const l of c.path) { if (off > far) break; for (const s of l.shared) { const to = off + end(s, c); if (to > 0) out.push({ s, from: off + start(s, c), to, lane: l }); } off += l.total; }
    return out.sort((a, b) => a.from - b.from);
  };
  const has = (c: Driver, s: Shared, to: number) => { for (const q of c.claims) if (q.what === s && Math.abs(q.left - to) < 1) return true; return false; };
  /** The nearest of them that a car has not claimed yet. */
  const unclaimed = (c: Driver, far: number) => {
    let off = -c.at, best = far, lane: Lane | null = null; for (let i = 0; i < c.on; i++) off -= c.path[i].total;
    for (const l of c.path) { if (off - 12 > best) break; for (const s of l.shared) { const from = off + start(s, c), to = off + end(s, c); if (to > 0 && from < best && !has(c, s, to)) { best = from; lane = l; } } off += l.total; }
    return lane && { from: best, lane };
  };
  const free = (l: { s: Shared }[], c: Driver) => l.every(({ s }) => [...s.with].every((o) => { for (const h of o.held) if (h !== c) return false; return true; }));
  const claim = (c: Driver, l: { s: Shared; to: number }[]) => { for (const { s, to } of l) if (!has(c, s, to)) { c.claims.push({ what: s, left: to }); s.held.add(c); } };
  /** Everything a car has to claim at once: until there is room to wait again. */
  const chain = (c: Driver, l: ReturnType<typeof coming>, i: number) => { let to = l[i].to, n = i + 1; while (n < l.length && (l[n].from - to < 0.5 || turning(c, l[n].from))) to = Math.max(to, l[n++].to); return l.slice(i, n); };
  /** Whether a spot on the way is inside a crossing or a roundabout, or on a short piece between two, where nobody should wait. */
  const turning = (c: Driver, far: number) => { let off = -c.at; for (let i = c.on; i < c.path.length; i++) { off += c.path[i].total; if (far < off) return c.path[i].turn || c.path[i].total < 14 || c.path[i].ring > 0; } return false; };
  const seat = (lane: Lane, at: number, seed: number): Driver => {
    const c: Driver = { path: [lane], on: 0, at, now: 0, bold: 0.86 + 0.2 * ((seed * 37) % 1), kind: kindOf(country, (seed * 997) % 1, lane.rank >= 13 && lane.total > 60 && !lane.small), seed, rolled: 0, brake: 0, claims: [], asked: 0, waits: 0, halted: null, dice: Math.floor(seed * 0x7ffffffe), yields: null, sign: 0, stuck: 0 };
    return c;
  };
  // Everybody starts on a stretch of street that belongs to nobody else.
  const wanted = Math.min(count ?? 480, Math.round(sum));
  for (let n = 0, tries = 0; n < wanted && tries < wanted * 12; tries++) {
    const q = random() * sum, k = random(), seed = random(); let lo = 0, hi = sums.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (sums[m] > q) hi = m; else lo = m + 1; }
    const lane = streets[lo], c = seat(lane, k * lane.total, seed), h = half(c) + 1;
    if (c.at < h || c.at > lane.total - h || lane.shared.some((s) => c.at > start(s, c) - 0.5 && c.at < end(s, c) + 0.5) || lane.cars.some((o) => Math.abs(o.at - c.at) < half(c) + half(o.car) + 4)) continue;
    lane.cars.push({ car: c, at: c.at }); cars.push(c); n++;
    c.now = 4;
  }
  for (const c of cars) extend(c);
  list();
  let clock = 0;
  const zebras: Zebra[] = [];

  /** Says for everybody how far they may go now, and hands out the crossings. */
  function decide(dt: number, round: number, lit: boolean, lead: Map<Driver, { car: Driver; gap: number }>, most: Map<Driver, number>) {
    const asks: { c: Driver; claims: ReturnType<typeof coming>; ready: boolean; /** Has waited for long, and only the car in front is still in the way. */ soon: boolean }[] = [];
    for (const c of cars) {
      const lane = c.path[c.on], limit = Math.min(lane.limit * c.bold, KINDS[c.kind].body === "bus" ? 14 : 99);
      let v = Math.min(limit, c.now + FASTER * dt), off = -c.at;
      const stop = (d: number, gentle = BRAKE) => { if ((c.now * c.now) / (2 * HARD) <= d + 0.3) v = Math.min(v, d < 0.15 ? 0 : Math.sqrt(2 * gentle * d)); };
      const far = Math.max(12, (c.now * c.now) / (2 * EASY) + c.now * 1.2 + 6);
      c.yields = null; c.sign = 0;
      let wait = Infinity;
      for (let i = c.on; i < c.path.length && off < far; i++) {
        const l = c.path[i], here = i === c.on;
        // Bends, and streets where one has to go slower.
        if (here) v = Math.min(v, l.slow[Math.min(l.slow.length - 1, l.turn ? 0 : Math.floor(Math.max(0, c.at) / STEP))]);
        else v = Math.min(v, Math.sqrt(Math.min(l.slow[0], l.limit * c.bold) ** 2 + 2 * EASY * Math.max(0, off - 1)));
        if (l.turn && !c.sign && Math.abs(l.bend) > 0.6 && off < 32) c.sign = Math.sign(l.bend);
        for (const s of l.lights) { const d = off + s.at - half(c) - 0.6; if (lit && d > -0.5 && lightAt(round, s.first) !== "green") { stop(Math.max(0, d)); if (d > -0.5 && (c.now * c.now) / (2 * HARD) <= d + 0.3) wait = Math.min(wait, d); } }
        for (const g of l.gates) { const d = off + g.at - half(c); if (g.crossing.shut && d > -0.5) { stop(Math.max(0, d)); wait = Math.min(wait, d); } }
        for (const z of l.zebras) { const d = off + z.at - half(c) - 2.6; if (z.zebra.busy > 0 && d > -0.8 && d < far && (c.now * c.now) / (2 * BRAKE) <= d + 0.5) { stop(Math.max(0, d), 3); c.yields ??= z.zebra; wait = Math.min(wait, d); } }
        off += l.total;
      }
      if (c.clear !== undefined && c.clear < 45) v = Math.min(v, c.clear < 0.2 ? 0 : Math.sqrt(2 * BRAKE * c.clear));
      const next = lead.get(c);
      if (next) {
        const gap = next.gap - half(c) - half(next.car) - 1.6;
        v = Math.min(v, gap < 0 ? Math.max(0, next.car.now + 2 * gap) : Math.sqrt(next.car.now ** 2 + 2 * 3.2 * Math.max(0, gap - c.now * 0.55)));
      }
      // The next crossing that is not theirs yet.
      const reach = (c.now * c.now) / (2 * EASY) + c.now * 1.9 + 4, first = unclaimed(c, reach), mine = first && (first.lane.from ?? first.lane), near = first ? Math.max(0, first.from) : Infinity;
      if (mine && near < reach - (mine.first ? 0 : c.now * 1.2)) {
        const l = coming(c, far + 110), i = l.findIndex(({ s, to }) => !has(c, s, to));
        const claims = chain(c, l, i), out = Math.max(...claims.map((q) => q.to)), must = mine.halt && c.halted !== mine;
        stop(near, EASY); most.set(c, near);
        if (must && near < 1.2 && c.now < 0.15) c.halted = mine;
        if (wait > near + 1 && (!must || c.halted === mine)) {
          c.asked ||= clock; c.waits += dt;
          // The car in front leaves the crossing for sure once it has claimed the way out of it.
          const room = next ? next.gap + Math.max(0, ...next.car.claims.map((q) => q.left)) - half(next.car) - 1 : Infinity;
          asks.push({ c, claims, ready: room > out + half(c) + 0.7, soon: c.waits > TIRED && Boolean(next && next.car.now > 0.5) });
        } else c.asked = 0;
      } else { c.asked = 0; c.waits = 0; }
      want.set(c, v);
    }
    // Whoever has priority goes first, then who came first, and somebody who has waited for long before them all.
    const rank = ({ c, claims }: (typeof asks)[number]) => c.asked - (c.claims.length && (c.path[c.on].turn || c.path[c.on].ring) ? 1e4 : c.waits > TIRED ? 60 : (claims[0].lane.from ?? claims[0].lane).first ? 12 : 0);
    asks.sort((a, b) => rank(a) - rank(b));
    const kept = new Set<Shared>();
    for (const { c, claims, ready, soon } of asks) {
      if (!ready && !soon) continue;
      if (!ready || !free(claims, c) || claims.some(({ s }) => [...s.with].some((o) => kept.has(o)))) { for (const { s } of claims) kept.add(s); continue; }
      claim(c, claims); c.asked = c.waits = 0; most.delete(c);
    }
  }
  const want = new Map<Driver, number>(), lead = new Map<Driver, { car: Driver; gap: number }>(), most = new Map<Driver, number>();
  /** Decides how fast everybody goes for the next `dt` seconds. */
  function plan(dt: number, air: Air) {
    clock += dt; lead.clear(); most.clear();
    for (const c of cars) { const n = ahead(c); if (n) lead.set(c, n); }
    decide(dt, air?.round ?? 0, Boolean(air), lead, most);
    for (const c of cars) {
      const gap = lead.get(c), room = gap ? Math.max(0, gap.gap - half(c) - half(gap.car) - 0.4) : Infinity, limit = most.get(c) ?? Infinity;
      const now = Math.max(0, Math.min(Math.max(want.get(c)!, c.now - HARD * dt), room / dt, limit / dt));
      c.brake += (Number(now < 0.2 || c.now - now > 0.8 * dt) - c.brake) * Math.min(1, 12 * dt);
      c.now = now; c.stuck = now < 0.1 ? c.stuck + dt : 0;
    }
  }
  /** Moves everybody on at the speed of their plan. */
  function advance(dt: number) {
    for (const c of cars) {
      const by = c.now * dt; c.at += by;
      if (c.claims.length) { for (const q of c.claims) q.left -= by; if (c.claims.some((q) => q.left <= 0)) { const gone = c.claims.filter((q) => q.left <= 0); c.claims = c.claims.filter((q) => q.left > 0); for (const { what } of gone) if (!c.claims.some((q) => q.what === what)) what.held.delete(c); } }
      while (c.at > c.path[c.on].total) {
        if (c.on + 1 < c.path.length) { c.at -= c.path[c.on++].total; continue; }
        // Out of the map, and in again where another road enters it.
        const at = half(c) + 1, open = KINDS[c.kind].body === "bus" ? enter.filter((l) => !l.small) : enter, into = open[Math.floor(dice(c) * open.length)];
        c.at = c.path[c.on].total;
        if (into && !into.cars.some((o) => o.at < at + half(c) + half(o.car) + 6)) { for (const q of c.claims) q.what.held.delete(c); c.claims = []; c.path = [into]; c.on = 0; c.at = at; into.cars.push({ car: c, at }); }
        break;
      }
      extend(c);
    }
    list();
  }
  function step(dt: number, air: Air) { if (!dt) return; plan(dt, air); advance(dt); }
  /** Seconds that the cars have gone on since everybody last looked around. */
  let late = 0;
  /** The same as `step` for a picture, but drivers look around only so many times a second. In between each goes on at its own speed, so nothing stutters, and looking around is most of the work. */
  function drive(dt: number, air: Air) {
    late += dt;
    while (late >= GLANCE) { advance(GLANCE); plan(GLANCE, air); late -= GLANCE; }
  }
  return {
    cars, zebras, lanes, step, drive,
    /** For checks: what a car waits for. */
    why(c: Driver) { const l = coming(c, 60), i = l.findIndex(({ s, to }) => !c.claims.some((q) => q.what === s && Math.abs(q.left - to) < 1)); if (i < 0) return null; const q = chain(c, l, i), n = ahead(c); return { near: l[i].from, out: Math.max(...q.map((e) => e.to)), room: n ? n.gap - half(n.car) - 1 : Infinity, by: [...new Set(q.flatMap(({ s }) => [...s.with].flatMap((o) => [...o.held].filter((h) => h !== c))))], next: n?.car }; },
    /** Puts a car where it is now into the picture. */
    place(c: Driver, spot: VehicleSpot, dt: number, who?: Body[]) {
      const k = KINDS[c.kind], on = c.now * late, f = axle(c, k.front + on, ground), fx = f.x, fy = f.y, fz = f.z, r = axle(c, on - k.rear, ground), dx = fx - r.x, dy = fy - r.y, dz = fz - r.z, run = Math.hypot(dx, dz), t = k.rear / (k.front + k.rear), x = r.x + dx * t, y = r.y + dy * t, z = r.z + dz * t;
      if (dt) c.rolled += c.now * dt;
      spot.x = x; spot.y = y; spot.z = z; spot.pitch = Math.atan2(dy, run);
      if (run > 0.01) { spot.sin = dx / run; spot.cos = dz / run; }
      spot.long = k.long; spot.wide = k.wide; spot.tall = k.tall; spot.kind = c.kind; spot.seed = c.seed; spot.rolled = c.rolled; spot.brake = c.brake; spot.sign = c.sign;
      if (who) c.clear = clearAhead(who, x, y, z, spot.sin, spot.cos, spot.long, spot.wide, spot.tall);
    },
    /** Leaves out the spots of parked cars that the traffic drives through. */
    beside<T extends { x: number; z: number; turn: number }>(list: T[], long = 2.3, wide = 0.95) {
      const near = new Map<string, number[]>(), taken = new Set<number>(), CELL = 8, room = 1.05;
      list.forEach((p, i) => { const k = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`, l = near.get(k); if (l) l.push(i); else near.set(k, [i]); });
      for (const l of lanes) for (let i = 0; i + 1 < l.x.length; i++) {
        const n = Math.max(1, Math.ceil(Math.hypot(l.x[i + 1] - l.x[i], l.z[i + 1] - l.z[i])));
        for (let k = 0; k < n; k++) {
          const x = l.x[i] + ((l.x[i + 1] - l.x[i]) * k) / n, z = l.z[i] + ((l.z[i + 1] - l.z[i]) * k) / n, a = Math.floor(x / CELL), b = Math.floor(z / CELL);
          for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of near.get(`${a + u},${b + v}`) ?? []) {
            const p = list[j], dx = x - p.x, dz = z - p.z, s = Math.sin(p.turn), c = Math.cos(p.turn);
            if (Math.abs(dx * s + dz * c) < long + 0.6 && Math.abs(dx * c - dz * s) < wide + room) taken.add(j);
          }
        }
      }
      return list.filter((_, i) => !taken.has(i));
    },
    /** Finds the lane that goes a given way at a spot, and how far along it that is. */
    find(x: number, z: number, dx: number, dz: number, off = 5) { return find(streets, x, z, dx, dz, off); },
    /** The lights of the streets, as far along each line as `Stop` says. */
    lights(roads: number[][], stops: Stop[][]) {
      for (const l of lanes) l.lights.length = 0;
      stops.forEach((list, i) => { for (const s of list) { const p = pointOf(roads[i], s.at); if (!p) continue; const hit = find(streets, p.x, p.z, p.dx * s.way, p.dz * s.way, 6); hit?.lane.lights.push({ at: hit.at, first: s.first }); } });
    },
    /** Where drivers have to come to a halt first. */
    halts(list: { x: number; z: number; turn: number; stop: boolean }[]) {
      for (const h of list) {
        const dx = -Math.sin(h.turn), dz = -Math.cos(h.turn), hit = find(streets, h.x, h.z, dx, dz, 7);
        if (!hit || hit.lane.total - hit.at > 18) continue;
        hit.lane.first = false; hit.lane.halt = h.stop;
        for (const t of hit.lane.next) t.first = false;
      }
    },
    /** Where people cross. */
    cross(list: { x: number; z: number; dx: number; dz: number; width: number }[]) {
      for (const l of lanes) l.zebras.length = 0;
      zebras.length = 0;
      for (const q of list) {
        const z: Zebra = { ...q, busy: 0, at: [] };
        for (const l of lanes) if (Math.abs(l.x[0] - q.x) < l.total + 20 && Math.abs(l.z[0] - q.z) < l.total + 20) {
          // Where the lane passes through the line that people walk along.
          for (let i = 0; i + 1 < l.x.length; i++) {
            const a = (l.x[i] - q.x) * q.dx + (l.z[i] - q.z) * q.dz, b = (l.x[i + 1] - q.x) * q.dx + (l.z[i + 1] - q.z) * q.dz;
            if (a * b > 0 || a === b) continue;
            const t = a / (a - b), side = Math.abs((l.x[i] + (l.x[i + 1] - l.x[i]) * t - q.x) * q.dz - (l.z[i] + (l.z[i + 1] - l.z[i]) * t - q.z) * q.dx);
            if (side > q.width / 2 + 0.3) continue;
            const at = l.at[i] + (l.at[i + 1] - l.at[i]) * t; z.at.push({ lane: l, at }); l.zebras.push({ at, zebra: z }); break;
          }
        }
        zebras.push(z);
      }
      return zebras;
    },
    /** Whether people may step onto a crossing now: every car close to it has stopped, waits, or is far enough away for this many seconds. */
    clear(z: Zebra, seconds: number) {
      // Only the first car of each lane counts, since the others can't pass it.
      const first = new Map<Lane, { d: number; c: Driver }>();
      for (const c of cars) {
        let off = -c.at; for (let i = 0; i < c.on; i++) off -= c.path[i].total;
        for (let i = 0; i < c.path.length && off < 90; i++) {
          const l = c.path[i];
          for (const q of l.zebras) if (q.zebra === z) { const d = off + q.at; if (d > -half(c) - 1.6 && d < half(c) + 1.6) return false; if (d > 0 && d < (first.get(l)?.d ?? Infinity)) first.set(l, { d, c }); }
          off += l.total;
        }
      }
      for (const { d, c } of first.values()) if (d < Math.max(8, c.now * seconds) && !(c.yields === z && c.now < 2.5) && !(c.now < 0.1 && c.stuck > 1)) return false;
      return true;
    },
    /** What the map says about how fast one may go, in km/h, by the number of the street. */
    limits(of: (key: number) => number | undefined) { for (const l of lanes) { const v = of(l.key); if (!v) continue; const was = l.limit; l.limit = v / 3.6; if (l.turn) l.slow[0] = Math.min(l.limit, l.slow[0] === was ? 99 : l.slow[0]); } },
    /** Goes on from where the cars of an equal town were. */
    resume(previous: Driver[]) {
      if (previous.length !== cars.length || previous.some((o, i) => !o.path || o.seed !== cars[i].seed || o.path.some((l) => !lanes[l.id] || lanes[l.id].total !== l.total))) return false;
      for (const l of lanes) for (const s of l.shared) s.held.clear();
      cars.forEach((c, i) => { const o = previous[i]; Object.assign(c, { ...o, path: o.path.map((l) => lanes[l.id]), claims: [], halted: null, yields: null }); });
      for (const c of cars) { const l = coming(c, 40), i = l.findIndex((q) => q.from <= 0 && q.to > 0); if (i >= 0) claim(c, chain(c, l, i)); }
      list();
      return true;
    },
  };
}
export type TownTraffic = ReturnType<typeof townTraffic>;

function find(lanes: Lane[], x: number, z: number, dx: number, dz: number, off: number) {
  let best = off, hit: { lane: Lane; at: number } | null = null;
  for (const l of lanes) {
    if (Math.abs(l.x[0] - x) > l.total + off || Math.abs(l.z[0] - z) > l.total + off) continue;
    for (let i = 0; i + 1 < l.x.length; i++) {
      const ux = l.x[i + 1] - l.x[i], uz = l.z[i + 1] - l.z[i], d2 = ux * ux + uz * uz; if (!d2) continue;
      if ((ux * dx + uz * dz) / Math.sqrt(d2) < 0.8 * Math.hypot(dx, dz)) continue;
      const t = Math.max(0, Math.min(1, ((x - l.x[i]) * ux + (z - l.z[i]) * uz) / d2)), d = Math.hypot(l.x[i] + ux * t - x, l.z[i] + uz * t - z);
      if (d < best) { best = d; hit = { lane: l, at: l.at[i] + Math.sqrt(d2) * t }; }
    }
  }
  return hit;
}
/** A spot along a street as places write it: its width, then east and north in half meters. */
function pointOf(road: number[], at: number) {
  for (let i = 1; i + 3 < road.length; i += 2) { const ux = (road[i + 2] - road[i]) / 2, uy = (road[i + 3] - road[i + 1]) / 2, d = Math.hypot(ux, uy); if (at <= d || i + 5 >= road.length) return d ? { x: road[i] / 2 + (ux * at) / d, z: -(road[i + 1] / 2 + (uy * at) / d), dx: ux / d, dz: -uy / d } : null; at -= d; }
  return null;
}
