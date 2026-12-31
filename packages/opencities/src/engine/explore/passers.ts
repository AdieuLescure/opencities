import * as THREE from "three";
import type { folkOf, Puppet } from "./folk.ts";
import { gaitOf, PACES } from "./gait.ts";
import type { Piece, Roads } from "./roads.ts";
import { ankleOver, type Foot, type Shoe, stepsOf } from "./steps.ts";
import type { Moving } from "./ticks.ts";

type Spot = { x: number; z: number };
/** A stretch of sidewalk that someone can walk along, one spot for every meter. */
export type Path = { id: string; line: Spot[] };
export type Land = { /** What lies at a spot: "walk" is a sidewalk. */ surface: (x: number, z: number) => string | null | undefined; ground: (x: number, z: number) => number; /** Whether nothing stands there. */ free: (x: number, z: number) => boolean };

/** The narrowest sidewalk that people use, how far from its edge toward the street they walk at most, and the shortest stretch that is worth it, in meters. */
const NARROW = 0.9, INSIDE = 1.1, SHORT = 14;
/** How far away people are drawn, and how close new ones may appear, in meters. */
export const SEEN = 120, FRESH = 75;
/** The most people at once. */
export const MOST = 40;

/** The sidewalk along one side of a street, as the middle of where people walk. It breaks off where there is none, or where something stands in the way. */
export function pathsAlong(p: Piece, side: 1 | -1, { surface, free }: Land): Path[] {
  const out: Path[] = [];
  let line: Spot[] = [], was = 0;
  const end = (s: number) => { if (line.length >= SHORT) out.push({ id: `${p.road},${p.from.toFixed(1)},${side},${s}`, line }); line = []; };
  for (let s = 0; s <= p.long; s++) {
    const at = (o: number): Spot => ({ x: p.ax + p.dx * s - p.dz * o * side, z: p.az + p.dz * s + p.dx * o * side });
    let a = NaN, b = NaN;
    for (let o = Math.max(0.5, p.width / 2 - 1.5); o < p.width / 2 + 5; o += 0.2) {
      const q = at(o), on = surface(q.x, q.z) === "walk";
      if (on && Number.isNaN(a)) a = o;
      if (on) b = o;
      if (!on && !Number.isNaN(a)) { if (b - a >= NARROW) break; a = NaN; }
    }
    const wide = b - a, mid = a + Math.min(wide / 2, INSIDE), spot = at(mid);
    if (!(wide >= NARROW) || !free(spot.x, spot.z)) { end(s); continue; }
    if (line.length && Math.abs(mid - was) > 0.5) end(s);
    was = mid; line.push(spot);
  }
  end(p.long + 1);
  return out;
}
/** A painted crossing as the streets know it. `busy` counts who wants to cross or does, and cars stop for them. */
export type Crossing = { x: number; z: number; dx: number; dz: number; width: number; busy: number };
export type Crossings = { list: Crossing[]; /** Whether every car near it has stopped or is this many seconds away. */ clear: (c: never, seconds: number) => boolean };
/** The way over a crossing, from one sidewalk to the other. */
export type Over = Path & { over: Crossing };
/** Null where one side has no sidewalk to come from or to go to. */
export function overOf(c: Crossing, { surface, free }: Land): Over | null {
  const end = (side: 1 | -1) => { for (let o = Math.max(1, c.width / 2 - 0.6); o < c.width / 2 + 3.2; o += 0.15) { const x = c.x - c.dz * o * side, z = c.z + c.dx * o * side, x2 = x - c.dz * 0.45 * side, z2 = z + c.dx * 0.45 * side; if (surface(x, z) === "walk" && surface(x2, z2) === "walk") return free(x2, z2) ? { x: x2, z: z2 } : null; } return null; };
  const a = end(1), b = end(-1);
  if (!a || !b) return null;
  const long = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(2, Math.round(long));
  return { id: `over ${c.x.toFixed(1)},${c.z.toFixed(1)}`, over: c, line: Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })) };
}

/** Whether someone can go straight from one spot to another without leaving the sidewalk. */
export function joined(a: Spot, b: Spot, { surface, free }: Land) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3);
  for (let i = 1; i < n; i++) { const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n; if (surface(x, z) !== "walk" || !free(x, z)) return false; }
  return true;
}

/** How a figure is put together, in meters, for someone 1.72 m tall. */
const HIP = 0.888, APART = 0.088, THIGH = 0.425, SHIN = 0.41, SINK = 0.14;
const SHOE: Shoe = { high: 0.08, heel: -0.06, toe: 0.12, toeHigh: 0.03, tip: 0.19 };
/** Someone's build and clothes. Whoever passes is made up: nobody was counted or recorded. */
type Looks = { size: number; pace: number; top: number; legs: number; hair: number; skin: number; long: boolean; coat: boolean; bag: boolean };
const TOPS = [0x2f3b4d, 0x5b6470, 0x8a3b34, 0x3e5a46, 0xb9ad98, 0x22262b, 0x6d5a78, 0xc7c9cc, 0x9a6b3f, 0x3f6f8c], LEGS = [0x26313f, 0x1f2226, 0x4a5568, 0x6b6354, 0x3a3f45, 0x7d7262], HAIR = [0x2a1d16, 0x15110f, 0x5a3a22, 0x8a6a42, 0x9b9a98, 0xd0cec8], SKIN = [0xe3b594, 0xd19d78, 0xb07a55, 0x7d5238, 0xefc7aa];

export type Passer = ReturnType<typeof passerOf>;
/** One person on foot. Their steps are planned like those of whoever explores, so a shoe on the ground stays where it is. */
export function passerOf(path: Path, i: number, way: 1 | -1, looks: Looks, land: Land, push: (p: Moving, me: object) => boolean, /** The skeleton of an avatar, for someone who looks like whoever explores. */ puppet?: Puppet) {
  const at: Moving = { ...path.line[i], turn: 0 }, me = { at, puppet, looks, path, i, way, waits: 0, /** Stands at the curb until the cars let them pass. */ hold: false, /** The crossing they are on, and the last one they came to. */ over: null as Over | null, /** Counts to 1 while they look left and right. */ ready: 0, last: null as Over | null, sunk: 0, gone: 0, step, near: Infinity, get speed() { return gait.speed; }, get feet() { return steps.feet; }, steps: null as unknown as ReturnType<typeof stepsOf>, y: 0, knees: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] };
  const s = looks.size, shoe: Shoe = { high: SHOE.high * s, heel: SHOE.heel * s, toe: SHOE.toe * s, toeHigh: SHOE.toeHigh * s, tip: SHOE.tip * s };
  const steps = stepsOf(puppet?.shoes ?? [shoe, shoe], puppet?.rest ?? [0, 1].map((k) => ({ wide: (k ? -1 : 1) * 0.1 * s, ahead: k ? 0.05 : 0, out: (k ? -1 : 1) * 0.14 }))), gait = gaitOf((p) => push(p, me));
  me.steps = steps;
  const next = path.line[Math.max(0, Math.min(path.line.length - 1, i + way))];
  at.turn = Math.atan2(next.x - at.x, next.z - at.z);
  me.y = land.ground(at.x, at.z);
  const body = { x: 0, y: 0, z: 0, turn: 0 }, sync = () => { body.x = at.x; body.z = at.z; body.turn = at.turn; body.y = me.y; };
  sync();
  gait.set(0, at.turn);
  steps.start([0, 1].map((k) => ({ x: at.x + Math.cos(at.turn) * (k ? -0.1 : 0.1), y: me.y + (puppet?.shoes[k] ?? shoe).high, z: at.z - Math.sin(at.turn) * (k ? -0.1 : 0.1) })), body, land.ground, false);
  const spot = { x: 0, y: 0, z: 0 };
  function pose(dt: number) {
    // An avatar stands on the same feet with its own legs, once it is drawn.
    if (puppet) return;
    const sin = Math.sin(at.turn), cos = Math.cos(at.turn), upper = THIGH * s, lower = SHIN * s, long = (upper + lower) * 0.994, top = me.y + HIP * s;
    const hip = (k: number) => ({ x: at.x + cos * (k ? -1 : 1) * APART * s, z: at.z - sin * (k ? -1 : 1) * APART * s });
    const gap = (f: Foot, k: number) => { const h = hip(k), flat = Math.hypot(f.ax - h.x, f.az - h.z); return top - (f.ay + Math.sqrt(Math.max(0, long * long - flat * flat))); };
    let need = 0;
    steps.feet.forEach((f, k) => {
      f.strain = 0;
      if (!f.down) return;
      // Whoever pushes off lifts the heel as far as the leg needs, over the toes, which stay.
      if (f.used > 0.35) for (let n = 0; n < 30 && f.pitch > -1.1 && gap(f, k) > 0.004; n++) { f.pitch = Math.min(0, f.pitch) - 0.04; f.bend = -f.pitch; ankleOver(shoe, f, f.pitch, spot); f.ax = spot.x; f.ay = spot.y; f.az = spot.z; }
      f.strain = Math.max(0, gap(f, k)); need = Math.max(need, f.strain);
    });
    // The hips are already on their way down as the other shoe is about to land.
    steps.feet.forEach((f, k) => { if (!f.down && f.way > 0.6) need = Math.max(need, gap(f, k) * Math.min(1, (f.way - 0.6) * 5)); });
    need = Math.min(SINK, need);
    me.sunk += (need - me.sunk) * (1 - Math.exp(-dt * (need > me.sunk ? 34 : 9)));
    steps.feet.forEach((f, k) => {
      const h = hip(k), y = top - me.sunk, dx = f.ax - h.x, dy = f.ay - y, dz = f.az - h.z, d = Math.min(long, Math.hypot(dx, dy, dz)) || 1, a = (d * d + upper * upper - lower * lower) / (2 * d), out = Math.sqrt(Math.max(0, upper * upper - a * a));
      // The knee points between where the body and the shoe point, straight out from the leg.
      const t = at.turn + Math.atan2(Math.sin(f.turn - at.turn), Math.cos(f.turn - at.turn)) / 2, ux = dx / d, uy = dy / d, uz = dz / d, kx = Math.sin(t), kz = Math.cos(t), on = kx * ux + kz * uz;
      const px = kx - ux * on, py = -uy * on, pz = kz - uz * on, l = Math.hypot(px, py, pz) || 1;
      Object.assign(me.knees[k], { x: h.x + ux * a + (px / l) * out, y: y + uy * a + (py / l) * out, z: h.z + uz * a + (pz / l) * out });
    });
  }
  /** One moment. `others` are the people they keep clear of, with how wide each is. */
  function step(dt: number, others: Iterable<{ x: number; z: number; r: number }>, onward: (me: Passer) => void) {
    // They look a little ahead, so they cut no corner and don't sway from meter to meter.
    let to = me.path.line[me.i];
    while (Math.hypot(to.x - at.x, to.z - at.z) < 1.4) {
      const n = me.i + me.way;
      if (n < 0 || n >= me.path.line.length) {
        const before = me.path;
        onward(me);
        if (me.path === before && !me.over) me.i = Math.max(0, Math.min(before.line.length - 1, me.i + me.way));
        to = me.path.line[me.i];
        break;
      }
      me.i = n; to = me.path.line[n];
    }
    let dx = to.x - at.x, dz = to.z - at.z; const far = Math.hypot(dx, dz) || 1; dx /= far; dz /= far;
    // Everybody keeps a little to the right, and more so while somebody comes toward them.
    let aside = me.over ? 0.45 : 0.18, wait = me.hold;
    for (const o of others) {
      const ox = o.x - at.x, oz = o.z - at.z, ahead = ox * dx + oz * dz, side = -ox * dz + oz * dx;
      if (ahead < 0.1 || ahead > 2.6 + o.r || Math.abs(side) > 0.5 + o.r) continue;
      aside = Math.max(aside, side > 0.35 ? -0.35 : 0.55);
      // On a crossing they pass closer by each other, since nobody can stay in the street.
      if (ahead < (me.over ? 0.2 : 0.55) + o.r && Math.abs(side) < (me.over && me.waits > 0.6 ? -1 : 0.3) + o.r) wait = true;
    }
    const tx = to.x - dz * aside, tz = to.z + dx * aside, on = Boolean(me.over) || land.surface(tx, tz) === "walk";
    me.waits = wait ? me.waits + dt : 0;
    // Whoever has waited a while turns round, but not in the middle of the street.
    if (me.waits > 3 && !me.over) { me.way = me.way === 1 ? -1 : 1; me.i = Math.max(0, Math.min(me.path.line.length - 1, me.i + 2 * me.way)); me.waits = 0; }
    gait.step(at, dt, { way: wait ? null : Math.atan2((on ? tx : to.x) - at.x, (on ? tz : to.z) - at.z), lean: (looks.pace / PACES.walk) * 0.6, stick: true, hurry: false, air: false });
    const y = land.ground(at.x, at.z);
    me.y += (y - me.y) * (1 - Math.exp(-dt * 12));
    sync();
    steps.step(dt, body, gait.going, 0, land.ground);
    pose(dt);
  }
  pose(0);
  return me;
}

/** The figure: tubes along the bones, drawn for everybody at once. `aPart` says which bone a corner follows, how far along it lies, and which color it has. */
function figure() {
  const P: number[] = [], N: number[] = [], A: number[] = [];
  const add = (g: THREE.BufferGeometry, part: number, paint: number, along: (y: number) => number = () => 0, keepY = true) => {
    const f = g.index ? g.toNonIndexed() : g, p = f.attributes.position, n = f.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), keepY ? p.getY(i) : 0, p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); A.push(part, along(p.getY(i)), paint); }
    g.dispose(); if (f !== g) f.dispose();
  };
  const lathe = (list: [r: number, y: number][], sides = 10, deep = 0.68) => new THREE.LatheGeometry(list.map(([r, y]) => new THREE.Vector2(r, y)), sides).scale(1, 1, deep);
  const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z);
  /** A tube from one joint to the next: `t` runs from 0 to 1, and round ends close it. */
  const limb = (part: number, paint: number, a: number, b: number, sides = 7) => add(new THREE.LatheGeometry([[0.001, 1.06], [b, 1], [(a + b) / 2 * 1.03, 0.45], [a, 0], [0.001, -0.08]].reverse().map(([r, t]) => new THREE.Vector2(r, t)), sides), part, paint, (t) => t, false);
  // The shadow comes first, so everything else is drawn over it.
  add(new THREE.CircleGeometry(0.36, 16).rotateX(-Math.PI / 2), 9, 0);
  // The body stands on the hips, and 0 is their height.
  add(lathe([[0.001, -0.1], [0.12, -0.09], [0.158, 0], [0.15, 0.12], [0.168, 0.3], [0.182, 0.43], [0.15, 0.5], [0.07, 0.545], [0.05, 0.56]]), 0, 1);
  add(lathe([[0.05, 0.52], [0.047, 0.6], [0.001, 0.62]], 8, 1), 0, 4);
  add(ball(0.108, 0, 0.7, 0.012, 0.92, 1.18, 1.04, 10, 7), 0, 4);
  add(ball(0.116, 0, 0.735, -0.012, 0.95, 0.98, 1.03, 9, 6), 0, 3);
  add(ball(0.018, 0, 0.685, 0.125, 0.8, 1.1, 1, 6, 5), 0, 4);
  // Long hair, a coat below the hips and a shoulder bag: not everybody has one.
  add(ball(0.1, 0, 0.62, -0.055, 1.02, 1.5, 0.62, 10, 6), 6, 3);
  add(new THREE.LatheGeometry([[0.212, -0.17], [0.19, -0.05], [0.158, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 10).scale(1, 1, 0.86), 7, 1);
  add(new THREE.BoxGeometry(0.09, 0.24, 0.26).translate(-0.225, 0.02, -0.02), 8, 3);
  for (const k of [0, 1]) {
    limb(10 + k, 2, 0.085, 0.056); limb(12 + k, 2, 0.057, 0.045);
    limb(20 + k, 1, 0.052, 0.041, 6); limb(22 + k, 1, 0.042, 0.033, 6);
    add(ball(0.042, 0, 0, 0, 0.7, 1.25, 1, 7, 5), 24 + k, 4);
    // The shoe, from its ankle.
    add(ball(0.05, 0, -0.045, 0.055, 0.88, 0.72, 2.45, 9, 6), 14 + k, 0);
    add(ball(0.045, 0, -0.02, -0.01, 0.95, 1.1, 1.15, 8, 5), 14 + k, 0);
  }
  const g = new THREE.InstancedBufferGeometry();
  for (const [name, a] of [["position", P], ["normal", N], ["aPart", A]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
  return g;
}
const vertex = /* glsl */ `
  attribute vec3 aPart; attribute vec4 iAt, iBody, iKneeL, iKneeR, iFootL, iFootR, iArms, iPaint; attribute vec3 iHas;
  varying vec3 vColor, vOut; varying float vDist, vDark; varying vec2 vSpot;
  vec3 unpack(float c) { return vec3(floor(c / 65536.0), floor(mod(c, 65536.0) / 256.0), mod(c, 256.0)) / 255.0; }
  vec3 bent(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
  void main() {
    float part = aPart.x, t = aPart.y, size = iAt.w, high = iBody.x;
    vec3 p = position * size, n = normal;
    float k = mod(part, 2.0), side = k > 0.5 ? -1.0 : 1.0;
    vec3 hip = vec3(${APART} * side * size, high, 0.0), knee = k > 0.5 ? iKneeR.xyz : iKneeL.xyz, foot = k > 0.5 ? iFootR.xyz : iFootL.xyz;
    vDark = 0.0; vSpot = position.xz / 0.36;
    if (part > 9.5 && part < 13.5) {
      vec3 a = part < 11.5 ? hip : knee, b = part < 11.5 ? knee : foot, y = normalize(b - a), x = normalize(cross(y, vec3(0.0, 0.0, 1.0))), z = cross(x, y);
      p = mix(a, b, t) + x * p.x + z * p.z; n = x * n.x + y * n.y + z * n.z;
    } else if (part > 13.5 && part < 15.5) {
      float up = -(k > 0.5 ? iKneeR.w : iKneeL.w), out_ = k > 0.5 ? iFootR.w : iFootL.w, c = cos(out_), s = sin(out_);
      p = bent(p, up); n = bent(n, up);
      p = foot + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); n = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
    } else if (part > 19.5) {
      // The arms hang from the shoulders and swing against the legs.
      float swing = k > 0.5 ? iArms.y : iArms.x, fold = k > 0.5 ? iArms.w : iArms.z;
      vec3 from = vec3(0.188 * side, 0.45, 0.0) * size, down = normalize(vec3(0.14 * side, -cos(swing), sin(swing))), more = normalize(vec3(0.02 * side, -cos(swing + fold), sin(swing + fold)));
      vec3 elbow = from + down * 0.285 * size, hand = elbow + more * 0.25 * size;
      vec3 y = part < 21.5 ? down : more, x = normalize(cross(y, vec3(0.0, 0.0, 1.0))), z = cross(x, y), a = part < 21.5 ? from : elbow;
      p = part > 23.5 ? hand + more * 0.045 * size + x * p.x + y * p.y + z * p.z : a + y * t * (part < 21.5 ? 0.285 : 0.25) * size + x * p.x + z * p.z;
      n = x * n.x + y * n.y + z * n.z;
      p = bent(p, iBody.y); n = bent(n, iBody.y); p.y += high;
    } else if (part > 8.5) { p.y += 0.03; vDark = 1.0; }
    else {
      if (part > 5.5) p *= part < 6.5 ? iHas.x : part < 7.5 ? iHas.y : iHas.z;
      // The shoulders turn a little against the hips.
      float w = iBody.z * smoothstep(0.0, 0.45, position.y), c = cos(w), s = sin(w);
      p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); n = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
      p = bent(p, iBody.y); n = bent(n, iBody.y); p.y += high;
    }
    float c = cos(iBody.w), s = sin(iBody.w);
    p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + iAt.xyz; vOut = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
    vColor = aPart.z < 0.5 ? vec3(0.16, 0.15, 0.15) : unpack(aPart.z < 1.5 ? iPaint.x : aPart.z < 2.5 ? iPaint.y : aPart.z < 3.5 ? iPaint.z : iPaint.w);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }`;
const fragment = /* glsl */ `
  uniform vec3 uSun, uBeam, uShade, uHorizon; uniform float uNight, uStorm, uFar;
  varying vec3 vColor, vOut; varying float vDist, vDark; varying vec2 vSpot;
  void main() {
    float far = smoothstep(uFar * 0.32, uFar * 1.25, vDist);
    if (vDark > 0.5) { gl_FragColor = vec4(0.05, 0.06, 0.08, 0.42 * smoothstep(1.0, 0.15, length(vSpot)) * (1.0 - far)); return; }
    vec3 n = normalize(vOut), c = vColor * (uShade * (0.66 + 0.18 * n.y) + uBeam * 0.46 * max(dot(n, uSun), 0.0) * (1.0 - uStorm * 0.75) + vec3(0.13, 0.11, 0.07) * uNight);
    gl_FragColor = vec4(mix(c, uHorizon, far), 1.0);
  }`;

/** How many people are out: more in the middle of town, few at night and in the rain. It is a guess for every 100 m of sidewalk. */
export const crowdOf = (town: number, night: number, wet: number) => (0.25 + 1.75 * town * town) * (1 - 0.88 * night) * (1 - 0.55 * Math.min(1, wet));

/** The people on the sidewalks around whoever explores. They walk to and fro where the map has a sidewalk, cross the street only where a crossing is painted, and are all drawn at once. */
export function passersOf(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>, roads: Pick<Roads, "near">, land: Land, { random = Math.random, town, crossings, folk }: { /** Draws them as avatars. Without it they are plain figures. */ folk?: ReturnType<typeof folkOf>; random?: () => number; crossings?: Crossings | null; /** How built up a spot is, from 0 to 1. */ town: (x: number, z: number) => number }) {
  const g = figure(), sizes = { iAt: 4, iBody: 4, iKneeL: 4, iKneeR: 4, iFootL: 4, iFootR: 4, iArms: 4, iPaint: 4, iHas: 3 }, set = Object.fromEntries(Object.entries(sizes).map(([n, s]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return [n, a]; })) as Record<keyof typeof sizes, THREE.InstancedBufferAttribute>;
  const paint = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true }), mesh = new THREE.Mesh(g, paint);
  mesh.frustumCulled = false; mesh.renderOrder = 12; g.instanceCount = 0; mesh.visible = false; scene.add(mesh);
  const people: Passer[] = [], known = new Map<string, Path[]>(), todo: [Piece, 1 | -1, string][] = [];
  let paths: Path[] = [], long = 0, cx = Infinity, cz = Infinity, dense = 0, first = true;
  const pick = <T>(l: T[]) => l[Math.floor(random() * l.length)], pushes: { x: number; z: number; r: number }[] = [];
  /** Nobody walks through a car or through whoever explores: they step out of the way. */
  const push = (p: Moving) => { let hit = false; for (const o of pushes) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < o.r + 0.24 && d > 1e-4) { p.x = o.x + (dx / d) * (o.r + 0.24); p.z = o.z + (dz / d) * (o.r + 0.24); hit = true; } } return hit; };
  /** At the end of a sidewalk they go on along another one that it runs into, or turn round. */
  const onward = (me: Passer) => {
    if (me.over) return;
    const end = me.path.line[me.i], next = paths.flatMap((p) => (p === me.path ? [] : [[p, 0, 1], [p, p.line.length - 1, -1]] as [Path, number, 1 | -1][])).filter(([p, i]) => Math.hypot(p.line[i].x - end.x, p.line[i].z - end.z) < 7 && joined(end, p.line[i], land));
    if (next.length) { const [p, i, way] = pick(next); me.path = p; me.i = i; me.way = way; } else me.way = me.way === 1 ? -1 : 1;
  };
  /** The crossings around, and who wants to use one. */
  let overs: Over[] = []; const seen = new Map<Crossing, Over | null>();
  const leave = (me: Passer) => { if (me.over) { if (me.over.over.busy > 0) me.over.over.busy--; me.over = null; me.hold = false; } };
  const crossing = (me: Passer, dt: number) => {
    if (!me.over) {
      // Each time somebody comes by a crossing, they choose once whether to use it.
      const near = overs.find((o) => Math.min(Math.hypot(o.line[0].x - me.at.x, o.line[0].z - me.at.z), Math.hypot(o.line.at(-1)!.x - me.at.x, o.line.at(-1)!.z - me.at.z)) < 1.5);
      if (!near) { me.last = null; return; }
      if (near === me.last) return;
      me.last = near;
      if (random() > 0.45) return;
      const first = Math.hypot(near.line[0].x - me.at.x, near.line[0].z - me.at.z) < 1.5;
      me.over = near; me.path = near; me.i = first ? 0 : near.line.length - 1; me.way = first ? 1 : -1; me.hold = false; me.waits = 0; me.ready = 0; near.over.busy++;
      return;
    }
    const l = me.over.line, from = me.way > 0 ? l[0] : l.at(-1)!, to = me.way > 0 ? l.at(-1)! : l[0], gone = ((me.at.x - from.x) * (to.x - from.x) + (me.at.z - from.z) * (to.z - from.z)) / (Math.hypot(to.x - from.x, to.z - from.z) || 1), long = Math.hypot(to.x - from.x, to.z - from.z);
    if (me.ready < 1) {
      // They look first, and go once the cars have stopped or are far away.
      me.hold = gone > -0.35; if (me.hold) me.ready += crossings!.clear(me.over.over as never, long / 1.1 + 1.5) ? dt * 1.6 : -me.ready;
      if (me.ready >= 1) me.hold = false;
    } else if (gone > long - 0.5) {
      const here = paths.flatMap((p) => { let k = -1, best = 3; p.line.forEach((q, i) => { const d = Math.hypot(q.x - me.at.x, q.z - me.at.z); if (d < best) { best = d; k = i; } }); return k < 0 ? [] : [{ p, k, best }]; }).sort((a, b) => a.best - b.best)[0];
      const over = me.over; leave(me); me.last = over;
      if (here) { me.path = here.p; me.i = here.k; me.way = random() < 0.5 ? 1 : -1; }
    }
  };
  const gather = (x: number, z: number) => {
    overs = (crossings?.list ?? []).flatMap((c) => { if (Math.hypot(c.x - x, c.z - z) > SEEN + 20) { seen.delete(c); return []; } let o = seen.get(c); if (o === undefined) seen.set(c, (o = overOf(c, land))); return o ? [o] : []; });
    const keep = new Set<string>(), out: Path[] = [];
    todo.length = 0;
    for (const p of roads.near(x, z, SEEN)) for (const side of [1, -1] as const) { const key = `${p.road},${p.from},${side}`; keep.add(key); const l = known.get(key); if (l) out.push(...l); else todo.push([p, side, key]); }
    for (const k of known.keys()) if (!keep.has(k)) known.delete(k);
    paths = out; long = out.reduce((n, p) => n + p.line.length, 0);
  };
  const looks = (): Looks => { const long = random() < 0.45; return { size: (long ? 0.95 : 1.02) * (0.95 + random() * 0.09), pace: 1.12 + random() * 0.42, top: pick(TOPS), legs: pick(LEGS), hair: pick(HAIR), skin: pick(SKIN), long, coat: random() < 0.35, bag: random() < 0.3 }; };
  return {
    people, mesh,
    get paths() { return paths; }, get overs() { return overs; },
    /** `solid` is whoever explores, or their car, with how wide it is. `air` says how dark and how wet it is. */
    follow(x: number, z: number, high: number, dt: number, solid: { x: number; z: number; r: number }[], air: { night: number; rain: number; snow: number }, /** Where the camera is and where it looks. */ eye = { x, z, dx: 0, dz: 0 }) {
      if (Math.hypot(x - cx, z - cz) > 25) { if (Math.hypot(x - cx, z - cz) > SEEN) { first = true; people.forEach(leave); people.length = 0; } cx = x; cz = z; gather(x, z); dense = town(x, z); }
      // A few stretches in each picture, so nobody notices the work.
      for (const until = performance.now() + (first ? 6 : 0.7); todo.length && performance.now() < until;) { const [p, side, key] = todo.pop()!, l = pathsAlong(p, side, land); known.set(key, l); paths.push(...l); for (const q of l) long += q.line.length; }
      if (!dt) return;
      const want = high > 60 ? 0 : Math.min(MOST, Math.round((long / 100) * crowdOf(dense, air.night, Math.max(air.rain, air.snow * 0.6))));
      for (let i = people.length; i--;) { const p = people[i], d = p.near = Math.hypot(p.at.x - x, p.at.z - z); if (d > SEEN + 15 || (people.length > want + 2 && d > FRESH)) { leave(p); people.splice(i, 1); } }
      // The first ones may stand anywhere. Later ones come from far enough away.
      if (!todo.length && paths.length && (!folk || folk.here || folk.failed)) {
        for (let tries = first ? MOST * 3 : 2; tries-- && people.length < want;) {
          const p = pick(paths), i = Math.floor(random() * p.line.length), s = p.line[i], d = Math.hypot(s.x - x, s.z - z);
          if (d > SEEN || d < (first ? 6 : FRESH) || people.some((q) => Math.hypot(q.at.x - s.x, q.at.z - s.z) < 2.5)) continue;
          const l = looks(), puppet = folk?.here ? folk.dress(l.size, people, random) : undefined;
          people.push(passerOf(p, i, random() < 0.5 ? 1 : -1, l, land, push, puppet));
        }
        first = false;
      }
      pushes.length = 0; pushes.push(...solid);
      people.forEach((p, n) => {
        const others = solid.concat(people.flatMap((q) => (q !== p && Math.abs(q.at.x - p.at.x) < 3 && Math.abs(q.at.z - p.at.z) < 3 ? [{ x: q.at.x, z: q.at.z, r: 0.22 }] : [])));
        if (overs.length || p.over) crossing(p, dt);
        p.step(dt, others, onward);
        if (p.puppet) return;
        const { at, looks: l } = p, s = l.size, sin = Math.sin(at.turn), cos = Math.cos(at.turn), own = (q: { x: number; y: number; z: number }) => { const dx = q.x - at.x, dz = q.z - at.z; return [dx * cos - dz * sin, q.y - p.y, dx * sin + dz * cos] as const; }, much = Math.min(1, p.speed / 1.3), beat = Math.cos(p.steps.phase * 2 * Math.PI);
        const [kl, kr] = p.knees.map(own), [fl, fr] = p.feet.map((f) => own({ x: f.ax, y: f.ay, z: f.az })), [a, b] = p.feet;
        set.iAt.setXYZW(n, at.x, p.y, at.z, s); set.iBody.setXYZW(n, HIP * s - p.sunk, 0.03 * much, 0.09 * much * beat, at.turn);
        set.iKneeL.setXYZW(n, ...kl, a.pitch + a.slope); set.iKneeR.setXYZW(n, ...kr, b.pitch + b.slope);
        set.iFootL.setXYZW(n, ...fl, a.turn - at.turn); set.iFootR.setXYZW(n, ...fr, b.turn - at.turn);
        // The left foot lands as its round starts, and then the left arm is behind.
        set.iArms.setXYZW(n, 0.04 - beat * 0.36 * much, 0.04 + beat * 0.36 * much, 0.16 + (0.14 - beat * 0.12) * much, 0.16 + (0.14 + beat * 0.12) * much);
        set.iPaint.setXYZW(n, l.top, l.legs, l.hair, l.skin); set.iHas.setXYZ(n, +l.long, +l.coat, +l.bag);
      });
      if (folk?.here) { folk.draw(people, dt, eye); return; }
      g.instanceCount = people.length; mesh.visible = people.length > 0;
      for (const a of Object.values(set)) a.needsUpdate = true;
    },
    /** Keeps whoever explores from walking through somebody. */
    push(p: { x: number; z: number }, radius: number) {
      let hit = false;
      for (const q of people) { const dx = p.x - q.at.x, dz = p.z - q.at.z, d = Math.hypot(dx, dz), r = radius + 0.18; if (d < r && d > 1e-4) { p.x = q.at.x + (dx / d) * r; p.z = q.at.z + (dz / d) * r; hit = true; } }
      return hit;
    },
    dispose() { folk?.dispose(); mesh.removeFromParent(); g.dispose(); paint.dispose(); people.forEach(leave); people.length = 0; },
  };
}
