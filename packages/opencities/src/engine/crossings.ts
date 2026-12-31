import type { Ground } from "./hills.ts";
import { KINDS } from "./fleet-kinds.ts";
import { pathOf } from "./lanes.ts";
import type { Car } from "./traffic.ts";

/** Two lanes meet where their middles come closer than this, in meters, and their roads are as high. */
const APART = 2.35, OVER = 3;
/** Meters between two looks along a lane, and how far past the ends of a street a car sticks out. */
const LOOK = 1.25, BEYOND = 3;
/** What a car leaves free before and after a crossing, in meters. */
const BEFORE = 1.2, AFTER = 0.6;
/** Someone who waited this long, in seconds, no longer asks for room behind the crossing. */
const PATIENT = 20;
/** The pull that a driver takes in a bend, in m/s², and the slowest that anybody goes round one. */
const ASIDE = 2.6, SLOWEST = 3.2;

/** A stretch of a lane that another lane also uses. `from` and `to` count along the way the cars go, for the body of a car. */
type Shared = { lane: number; from: number; to: number; with: Set<Shared>; /** Who is on it now. */ held: Set<Car> };
type Lane = { total: number; rank: number; shared: Shared[]; /** The most that the bends allow, every `STEP` meters. */ slow: Float32Array };
type Mind = { lane: number; /** The stretches that a car this long gets to. */ shared: Shared[]; /** What it holds, and how many meters until its rear is out. */ claims: { what: Shared; left: number }[]; asked: number; waits: number };
const STEP = 4;

const keyOf = (c: Car) => `${c.route}${c.speed > 0 ? "+" : "-"}${c.lane ?? ""}`;
const half = (c: Car) => KINDS[c.kind]?.long ?? 2.2;
const onward = (c: Car) => (c.speed > 0 ? c.at : (c.total - c.at) % c.total);

/**
 * Lets cars of different streets take turns where their lanes meet. A car claims every stretch that it can't wait between, all at once, and only when it can leave them again,
 * so nobody stands in the middle and no two cars are ever in one spot. Who asked first goes first, and a wide street a little earlier.
 */
export function crossingsOf(cars: Car[], ground: Ground, left = false) {
  const index = new Map<string, number>(), lanes: Lane[] = [], spots: { lane: number; k: number; x: number; y: number; z: number }[] = [], grid = new Map<string, number[]>();
  for (const c of cars) {
    const key = keyOf(c);
    if (index.has(key)) continue;
    const at = pathOf(c, ground, left), n = Math.ceil((c.total + BEYOND * 2) / LOOK), lane = lanes.length, slow = new Float32Array(Math.ceil(c.total / STEP) + 1).fill(99);
    index.set(key, lane); lanes.push({ total: c.total, rank: c.offset, shared: [], slow });
    for (let k = 0; k <= n; k++) {
      const go = -BEYOND + k * LOOK, p = at(c.speed > 0 ? go : c.total - go), i = spots.length, cell = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
      spots.push({ lane, k, x: p.x, y: p.y, z: p.z });
      const g = grid.get(cell); if (g) g.push(i); else grid.set(cell, [i]);
    }
    for (let i = 0; i < slow.length; i++) {
      const go = i * STEP, [a, b, d] = [go - 5, go, go + 5].map((g) => at(Math.max(0, Math.min(c.total, c.speed > 0 ? g : c.total - g))));
      const turn = Math.abs(Math.atan2((b.x - a.x) * (d.z - b.z) - (b.z - a.z) * (d.x - b.x), (b.x - a.x) * (d.x - b.x) + (b.z - a.z) * (d.z - b.z)));
      if (turn > 0.06) slow[i] = Math.max(SLOWEST, Math.sqrt((ASIDE * 5) / turn));
    }
    // Whoever comes to a bend has already slowed down.
    for (let i = slow.length - 2; i >= 0; i--) slow[i] = Math.min(slow[i], Math.sqrt(slow[i + 1] ** 2 + 2 * 1.8 * STEP));
  }
  // Which looks along one lane are close to a look along another.
  const meets = new Map<number, Set<number>>();
  spots.forEach((p, i) => {
    const cx = Math.floor(p.x / 4), cz = Math.floor(p.z / 4);
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) for (const j of grid.get(`${a},${b}`) ?? []) {
      const q = spots[j];
      if (q.lane === p.lane || (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > APART * APART || Math.abs(p.y - q.y) > OVER) continue;
      const s = meets.get(i); if (s) s.add(j); else meets.set(i, new Set([j]));
    }
  });
  const of = new Map<number, Shared>();
  let last: Shared | null = null, was = -9;
  for (const i of [...meets.keys()].sort((a, b) => a - b)) {
    const { lane, k } = spots[i], go = -BEYOND + k * LOOK;
    if (!last || last.lane !== lane || k - was > 3) { last = { lane, from: go, to: go, with: new Set(), held: new Set() }; lanes[lane].shared.push(last); }
    last.to = go; was = k; of.set(i, last);
  }
  for (const [i, js] of meets) for (const j of js) of.get(i)!.with.add(of.get(j)!);

  const minds = new Map<Car, Mind>();
  let clock = 0;
  const start = (s: Shared, c: Car) => Math.max(0, s.from - half(c) - BEFORE), end = (s: Shared, c: Car) => Math.min(lanes[s.lane].total, s.to + half(c) + AFTER);
  /** Everything a car has to claim at once with one stretch, with the way to where it is out of each. */
  const chain = (c: Car, first: number, at: number) => {
    const { shared, lane } = minds.get(c)!, { total } = lanes[lane], out: Mind["claims"] = [];
    let far = (((start(shared[first], c) - at) % total) + total) % total;
    for (let n = 0, i = first; n < shared.length; n++, i = (i + 1) % shared.length) {
      const s = shared[i], long = end(s, c) - start(s, c);
      out.push({ what: s, left: far + long });
      const next = shared[(i + 1) % shared.length], gap = (((start(next, c) - start(s, c)) % total) + total) % total || total;
      // There is room to wait before the next one.
      if (gap - long > 0.5) break;
      far += gap;
    }
    return out;
  };
  const inside = (s: Shared, c: Car, at: number) => at >= start(s, c) && at <= end(s, c);
  const free = (claims: Mind["claims"], c: Car) => claims.every(({ what }) => [...what.with].every((o) => ![...o.held].some((h) => h !== c)));
  const settle = () => {
    minds.clear();
    for (const l of lanes) for (const s of l.shared) s.held.clear();
    for (const c of cars) {
      const lane = index.get(keyOf(c))!, { total } = lanes[lane], at = onward(c), shared = lanes[lane].shared.filter((s) => s.to + half(c) + AFTER > 0 && s.from - half(c) - BEFORE < total), mind: Mind = { lane, shared, claims: [], asked: 0, waits: 0 };
      minds.set(c, mind);
      const i = shared.findIndex((s) => inside(s, c, at));
      if (i < 0) continue;
      for (const claim of chain(c, i, at)) { const left = claim.what === shared[i] ? end(shared[i], c) - at : claim.left % total; mind.claims.push({ what: claim.what, left }); claim.what.held.add(c); }
    }
  };
  settle();
  return {
    lanes,
    /** For checks: which lane a car is in. */
    laneOf: (c: Car) => minds.get(c)?.lane,
    /** Starts over from where the cars are now. */
    settle,
    /** Puts every car where nobody else is, and leaves out those without room. Do it once, before anybody sees them. */
    seat(random: () => number) {
      const kept: Car[] = [];
      for (const l of lanes) for (const s of l.shared) s.held.clear();
      for (const c of cars) {
        const lane = lanes[index.get(keyOf(c))!], mates = kept.filter((o) => keyOf(o) === keyOf(c));
        for (let tries = 0; tries < 30; tries++) {
          const at = tries ? random() * c.total : c.at, go = c.speed > 0 ? at : c.total - at;
          if (go < half(c) + BEYOND || go > c.total - half(c) - BEYOND || lane.shared.some((s) => inside(s, c, go)) || mates.some((o) => { const d = Math.abs(o.at - at); return Math.min(d, c.total - d) < half(c) + half(o) + 3; })) continue;
          c.at = at; kept.push(c); break;
        }
      }
      cars.splice(0, cars.length, ...kept);
      settle();
    },
    /** How fast a car may go because of the bend it is in. */
    bend(c: Car) { const { slow } = lanes[minds.get(c)!.lane]; return slow[Math.min(slow.length - 1, Math.floor(onward(c) / STEP))]; },
    /** Says for every car how many meters it may still go. `ahead` is the free way to the car in front, and `shut` whether a red light or a train stops it first. */
    decide(dt: number, ahead: (c: Car) => number, shut: (c: Car, before: number) => boolean) {
      clock += dt;
      const asks: { c: Car; mind: Mind; claims: Mind["claims"]; ready: boolean }[] = [];
      for (const c of cars) {
        const mind = minds.get(c)!, { shared } = mind, { total, rank } = lanes[mind.lane];
        c.hold = undefined;
        if (!shared.length) continue;
        const at = onward(c); let which = -1, near = Infinity;
        shared.forEach((s, i) => { if (mind.claims.some((q) => q.what === s)) return; const d = (((start(s, c) - at) % total) + total) % total; if (d < near) { near = d; which = i; } });
        if (which < 0 || near > (c.now * c.now) / 5 + c.now * 0.6 + 4) { mind.asked = 0; mind.waits = 0; continue; }
        c.hold = near;
        const claims = chain(c, which, at);
        if (shut(c, near)) { mind.asked = 0; continue; }
        mind.asked ||= clock - rank * 0.4;
        mind.waits += dt;
        const out = Math.max(...claims.map((q) => q.left)), room = ahead(c);
        asks.push({ c, mind, claims, ready: room > out + half(c) || (mind.waits > PATIENT && room > near + half(c) + 1) });
      }
      asks.sort((a, b) => a.mind.asked - b.mind.asked);
      const first = new Set<Shared>();
      for (const { c, mind, claims, ready } of asks) {
        if (!ready) continue;
        const goes = free(claims, c) && !claims.some(({ what }) => [...what.with].some((o) => first.has(o)));
        if (!goes) { for (const { what } of claims) first.add(what); continue; }
        for (const q of claims) { mind.claims.push(q); q.what.held.add(c); }
        mind.asked = mind.waits = 0; c.hold = undefined;
      }
    },
    /** After a car went some meters: it gives back what its rear has left. */
    went(c: Car, by: number) {
      const mind = minds.get(c)!;
      for (const q of mind.claims) q.left -= by;
      if (mind.claims.some((q) => q.left <= 0)) { for (const q of mind.claims) if (q.left <= 0) q.what.held.delete(c); mind.claims = mind.claims.filter((q) => q.left > 0); }
    },
  };
}
export type Crossings = ReturnType<typeof crossingsOf>;
