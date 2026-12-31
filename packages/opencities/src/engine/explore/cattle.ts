import * as THREE from "three";

/** A pasture with a fence: its outline in the scene's meters, and its area. */
export type Pasture = { ring: [x: number, z: number][]; area: number };
/** The fields of grass that have a fence of posts and wires along much of their limit. `fences` are lines from x0, z0 to x1, z1. Only those are pastures: elsewhere the grass is cut for hay. */
export function pasturesOf(fields: { rings: [number, number][][] }[], fences: [number, number, number, number][]): Pasture[] {
  const CELL = 6, near = new Set<string>();
  for (const [a, b, c, d] of fences) { const n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 4)); for (let i = 0; i <= n; i++) { const x = Math.floor((a + ((c - a) * i) / n) / CELL), z = Math.floor((b + ((d - b) * i) / n) / CELL); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) near.add(`${x + u},${z + v}`); } }
  return fields.flatMap(({ rings: [ring] }) => {
    let area = 0, long = 0, shut = 0;
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length], l = Math.hypot(u - x, v - z), n = Math.max(1, Math.round(l / 5));
      area += x * v - u * z; long += l;
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; if (near.has(`${Math.floor((x + (u - x) * t) / CELL)},${Math.floor((z + (v - z) * t) / CELL)}`)) shut += l / n; }
    });
    area = Math.abs(area) / 2;
    return area > 4000 && shut > long * 0.4 ? [{ ring, area }] : [];
  });
}

/** How many graze in a pasture: about one for each 80 ares, and none in some of them. Nobody counted them, so this is a guess. `dice` runs from 0 to 1. */
export const herdOf = (area: number, dice: number) => (dice > 0.68 ? 0 : Math.max(3, Math.min(14, Math.round((area / 8000) * (0.8 + dice)))));

const inside = (ring: Pasture["ring"], x: number, z: number) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [u, v] = ring[j]; if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) c = !c; } return c; };
/** How far a spot is from the closest limit. */
const edge = (ring: Pasture["ring"], x: number, z: number) => { let best = Infinity; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[j], [u, v] = ring[i], dx = u - a, dz = v - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - a - dx * t, z - b - dz * t)); } return best; };

/** A walking step in meters, and the share of it that each hoof stands still for. The picture moves the hooves with these too, so that none of them slides. */
const STEP = 1.3, STAND = 0.68, PACE = 0.85;
/** Farther away than this nobody sees them, and this many are drawn at most. */
const SEEN = 420, MOST = 90;

export type Cow = { x: number; z: number; y: number; turn: number; pitch: number; gone: number; /** How it bends its way, in radians for each meter of a cow of full size. */ bend: number; /** 1 with the nose in the grass. */ head: number; /** 1 lying down. */ down: number; size: number; tint: number; doing: "graze" | "look" | "walk" | "lie"; left: number; to: { x: number; z: number } | null; home: Pasture };
export type Meadow = { ground: (x: number, z: number) => number; /** Whether nothing solid is there. */ free: (x: number, z: number) => boolean };

/** One herd stands together in a part of its pasture. */
export function herdIn(home: Pasture, { ground, free }: Meadow, random: () => number): Cow[] {
  const n = herdOf(home.area, random()), xs = home.ring.map((p) => p[0]), zs = home.ring.map((p) => p[1]), a = Math.min(...xs), b = Math.min(...zs), w = Math.max(...xs) - a, h = Math.max(...zs) - b, out: Cow[] = [];
  let cx = 0, cz = 0, best = -1;
  if (!n) return out;
  for (let i = 0; i < 24; i++) { const x = a + random() * w, z = b + random() * h; if (!inside(home.ring, x, z)) continue; const d = Math.min(25, edge(home.ring, x, z)) + random() * 8; if (d > best) { best = d; cx = x; cz = z; } }
  if (best < 0) return out;
  const wide = 10 + 4 * Math.sqrt(n);
  for (let i = 0; i < n * 14 && out.length < n; i++) {
    const r = Math.sqrt(random()) * wide, t = random() * 7, x = cx + Math.cos(t) * r, z = cz + Math.sin(t) * r;
    if (!inside(home.ring, x, z) || edge(home.ring, x, z) < 3 || !free(x, z) || out.some((c) => Math.hypot(c.x - x, c.z - z) < 3.2)) continue;
    // Some of them are this year's calves.
    const calf = random() < 0.18, lies = random() < 0.25, cow: Cow = { x, z, y: 0, turn: random() * 6.283, pitch: 0, gone: random() * 9, bend: 0, head: lies ? 0 : 1, down: lies ? 1 : 0, size: calf ? 0.58 + random() * 0.12 : 0.94 + random() * 0.12, tint: random(), doing: lies ? "lie" : "graze", left: random() * 25, to: null, home };
    settle(cow, ground); out.push(cow);
  }
  return out;
}
function settle(c: Cow, ground: Meadow["ground"]) {
  const s = Math.sin(c.turn) * 0.75 * c.size, k = Math.cos(c.turn) * 0.75 * c.size, front = ground(c.x + s, c.z + k), back = ground(c.x - s, c.z - k);
  c.y = (front + back) / 2; c.pitch = Math.atan2(front - back, 1.5 * c.size);
}

/** What one of them does next. `wary` is how far whoever explores is, `rest` is 1 at night, when most lie down. */
export function stepCow(c: Cow, herd: readonly Cow[], { ground, free }: Meadow, dt: number, wary: { x: number; z: number; far: number }, rest: number, random: () => number) {
  c.left -= dt;
  const close = wary.far < 6;
  if (c.left < 0 || (close && c.doing === "graze")) {
    const dice = random();
    c.to = null;
    if (close) { c.doing = "look"; c.left = 3 + dice * 4; }
    else if (c.doing === "lie" ? dice < 0.9 : dice < 0.05 + 0.75 * rest) { c.doing = "lie"; c.left = 60 + random() * 120; }
    else if (dice < 0.8 && c.doing !== "graze") { c.doing = "graze"; c.left = 12 + random() * 30; }
    else if (dice < 0.9) { c.doing = "look"; c.left = 3 + random() * 6; }
    else for (let i = 0; i < 6 && !c.to; i++) {
      // A few steps to fresher grass, mostly straight on.
      const t = c.turn + (random() - 0.5) * 2, r = 2.5 + random() * 7, x = c.x + Math.sin(t) * r, z = c.z + Math.cos(t) * r;
      if (inside(c.home.ring, x, z) && edge(c.home.ring, x, z) > 2.5 && !herd.some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < 3)) { c.to = { x, z }; c.doing = "walk"; c.left = 30; }
    }
    if (c.left < 0) { c.doing = "graze"; c.left = 8 + random() * 14; }
  }
  const ease = (v: number, to: number, pace: number) => v + Math.max(-dt * pace, Math.min(dt * pace, to - v));
  c.head = ease(c.head, c.doing === "graze" ? 1 : 0, 0.7); c.down = ease(c.down, c.doing === "lie" ? 1 : 0, 0.45);
  if (c.doing !== "walk" || !c.to || c.down > 0) return;
  const dx = c.to.x - c.x, dz = c.to.z - c.z, d = Math.hypot(dx, dz), off = Math.atan2(Math.sin(Math.atan2(dx, dz) - c.turn), Math.cos(Math.atan2(dx, dz) - c.turn));
  // It only turns while it walks, and never at once, so that no hoof twists on the ground.
  const go = Math.min(d, PACE * c.size * dt), far = go / c.size, want = Math.max(-0.6, Math.min(0.6, (off * 1.6 * c.size) / Math.max(1, d))), bend = c.bend + Math.max(-0.5 * far, Math.min(0.5 * far, want - c.bend)), x = c.x + Math.sin(c.turn) * go, z = c.z + Math.cos(c.turn) * go;
  if (d < 0.6 || Math.abs(off) > 1.5 || !free(x, z) || edge(c.home.ring, x, z) < 1.6 || herd.some((o) => o !== c && Math.hypot(o.x - x, o.z - z) < 1.9 && Math.hypot(o.x - x, o.z - z) < Math.hypot(o.x - c.x, o.z - c.z))) { c.to = null; c.left = 0; c.doing = "look"; return; }
  c.bend = bend; c.turn += bend * far; c.x = x; c.z = z; c.gone += far; settle(c, ground);
}

/** Where a hoof is ahead of its hip and above the ground, for a share of a step. The same as in the picture. */
export function hoofAt(p: number) { const k = p - Math.floor(p); if (k < STAND) return { ahead: STEP * STAND * (0.5 - k / STAND), up: 0 }; const t = (k - STAND) / (1 - STAND), s = t * t * (3 - 2 * t); return { ahead: STEP * STAND * (s - 0.5), up: Math.sin(t * Math.PI) * 0.12 }; }
/** The same in a bend: the body goes along an arc over a hoof that stays where it is. `x` and `z` are the hip's, and it returns how far the hoof is from there. */
export function hoofIn(ahead: number, bend: number, x: number, z: number) { const k = Math.abs(bend) < 1e-3 ? 1e-3 : bend, a = -k * ahead, c = Math.cos(a), s = Math.sin(a), u = x - (1 - c) / k, v = z - s / k; return { x: u * c - v * s - x, z: u * s + v * c - z }; }

/** One cow of 1.42 m at the shoulder, nose to +z. `part` says what moves: 0 body, 1 to 4 legs, 5 head and neck, 6 tail. */
function shape() {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], tint: number[] = [], index: number[] = [];
  /** A skin over rings around a line: middle, half width, half height, and how light the coat is there. */
  const tube = (rings: [x: number, y: number, z: number, rx: number, ry: number, light: number][], id: number, sides: number, level = false) => {
    const from = pos.length / 3;
    rings.forEach(([x, y, z, rx, ry, light], i) => {
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)], dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), side = new THREE.Vector3(1, 0, 0), up = level ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3().crossVectors(dir, side).normalize(), slope = ((a[3] + a[4]) - (b[3] + b[4])) / 2 / (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1);
      for (let k = 0; k < sides; k++) {
        const t = (k / sides) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t), n = side.clone().multiplyScalar(c / rx).add(up.clone().multiplyScalar(s / ry)).normalize().add(dir.clone().multiplyScalar(slope)).normalize();
        pos.push(x + side.x * c * rx + up.x * s * ry, y + side.y * c * rx + up.y * s * ry, z + side.z * c * rx + up.z * s * ry); nor.push(n.x, n.y, n.z); part.push(id);
        // The belly and the inside of the legs are paler.
        tint.push(light + (id === 0 ? -0.1 * s * up.y : 0));
      }
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const a = from + i * sides + k, b = from + i * sides + ((k + 1) % sides); index.push(a, a + sides, b, b, a + sides, b + sides); }
    for (const [ring, flip] of [[0, 1], [rings.length - 1, 0]]) for (let k = 1; k + 1 < sides; k++) { const o = from + ring * sides; index.push(o, o + (flip ? k : k + 1), o + (flip ? k + 1 : k)); }
  };
  // Rump, a deep belly, the shoulder and the root of the neck.
  tube([[0, 1.13, -0.92, 0.1, 0.12, 1], [0, 1.12, -0.86, 0.24, 0.24, 1], [0, 1.09, -0.68, 0.32, 0.33, 1], [0, 1.03, -0.4, 0.33, 0.37, 1], [0, 0.98, -0.05, 0.37, 0.41, 1], [0, 0.99, 0.28, 0.35, 0.41, 1], [0, 1.03, 0.55, 0.29, 0.4, 1], [0, 1.07, 0.74, 0.21, 0.33, 1], [0, 1.1, 0.86, 0.13, 0.22, 1]], 0, 12, true);
  // Neck and head, held level.
  tube([[0, 1.08, 0.4, 0.08, 0.14, 1], [0, 1.1, 0.6, 0.17, 0.27, 1], [0, 1.2, 0.88, 0.14, 0.23, 1], [0, 1.29, 1.1, 0.12, 0.17, 1], [0, 1.36, 1.24, 0.125, 0.15, 1.02], [0, 1.33, 1.36, 0.115, 0.14, 1.06], [0, 1.23, 1.5, 0.085, 0.105, 1.12], [0, 1.14, 1.61, 0.08, 0.085, 1.22], [0, 1.1, 1.66, 0.055, 0.055, 0.9]], 5, 9);
  for (const s of [1, -1]) {
    tube([[s * 0.1, 1.42, 1.22, 0.03, 0.035, 1], [s * 0.2, 1.43, 1.19, 0.045, 0.06, 0.95], [s * 0.29, 1.38, 1.18, 0.012, 0.02, 0.9]], 5, 5);
    tube([[s * 0.075, 1.48, 1.24, 0.024, 0.024, 1.25], [s * 0.15, 1.53, 1.27, 0.018, 0.018, 1.3], [s * 0.19, 1.58, 1.33, 0.005, 0.005, 0.5]], 5, 4);
    // An eye, dark.
    tube([[s * 0.105, 1.36, 1.36, 0.022, 0.022, 0.12], [s * 0.125, 1.36, 1.365, 0.01, 0.01, 0.12]], 5, 5);
    for (const [z, id] of [[0.56, s > 0 ? 1 : 2], [-0.66, s > 0 ? 3 : 4]]) {
      const back = z < 0;
      tube([[s * 0.1, 1.24, z + (back ? -0.02 : 0.02), 0.03, 0.05, 1], [s * 0.15, 1.12, z, 0.11, back ? 0.17 : 0.12, 1], [s * 0.175, 0.98, z, 0.125, back ? 0.21 : 0.15, 1], [s * 0.19, 0.78, z + (back ? 0.03 : 0), 0.1, back ? 0.15 : 0.11, 1], [s * 0.19, 0.55, z + (back ? -0.04 : 0.01), 0.055, back ? 0.075 : 0.065, 1.02], [s * 0.19, 0.42, z + (back ? -0.07 : 0.015), 0.05, 0.058, 1.05], [s * 0.19, 0.16, z + (back ? -0.03 : 0), 0.038, 0.042, 1.1], [s * 0.19, 0.09, z, 0.05, 0.055, 1.05], [s * 0.19, 0.075, z + 0.01, 0.052, 0.06, 0.3], [s * 0.19, 0, z + 0.025, 0.06, 0.075, 0.25]], id, 7);
    }
  }
  tube([[0, 1.24, -0.88, 0.03, 0.03, 1], [0, 1.12, -0.97, 0.024, 0.024, 1], [0, 0.7, -0.99, 0.016, 0.016, 1], [0, 0.52, -0.99, 0.035, 0.035, 0.85], [0, 0.36, -0.99, 0.008, 0.008, 0.8]], 6, 5);
  // The shadow on the ground.
  const from = pos.length / 3;
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, 0, z); nor.push(0, 1, 0); part.push(9); tint.push(0); }
  const flat = [from, from + 2, from + 1, from, from + 3, from + 2];
  const g = new THREE.InstancedBufferGeometry().setIndex([...flat, ...index]);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1)); g.setAttribute("aTint", new THREE.Float32BufferAttribute(tint, 1));
  return g;
}

const vertex = /* glsl */ `
  attribute float aPart, aTint; attribute vec4 iAt, iPose, iMore; uniform float uClock;
  varying vec3 vOut, vColor; varying float vDist, vDark; varying vec2 vSpot;
  const float STEP = ${STEP.toFixed(3)}, STAND = ${STAND.toFixed(3)};
  vec2 hoof(float p) { float k = fract(p); if (k < STAND) return vec2(STEP * STAND * (0.5 - k / STAND), 0.0); float t = (k - STAND) / (1.0 - STAND), s = t * t * (3.0 - 2.0 * t); return vec2(STEP * STAND * (s - 0.5), sin(t * 3.14159) * 0.12); }
  void roll(inout vec2 p, float a) { float c = cos(a), s = sin(a); p = vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
  void main() {
    vec3 p = position, n = normal; float graze = iPose.y, down = iPose.z, low = smoothstep(0.0, 1.0, down) * 0.56, own = iMore.x * 40.0;
    vDark = step(8.5, aPart); vSpot = p.xz;
    if (vDark > 0.5) { p.xz *= vec2(0.62, 1.35); p.z += 0.12; p.y = 0.04; }
    else if (aPart > 0.5 && aPart < 4.5) {
      // The legs cross over: left behind, left in front, right behind, right in front. While it stands, all four stay under it.
      float late = aPart < 1.5 ? 0.25 : aPart < 2.5 ? 0.75 : aPart < 3.5 ? 0.0 : 0.5, k = clamp(1.0 - p.y / 0.95, 0.0, 1.0);
      float hip = aPart > 2.5 ? -0.66 : 0.56;
      vec2 f = hoof(iPose.x / STEP + late), rest = vec2(aPart < 1.5 || (aPart > 2.5 && aPart < 3.5) ? 0.19 : -0.19, hip);
      float bend = abs(iMore.y) < 1e-3 ? 1e-3 : iMore.y, turn = -bend * f.x, tc = cos(turn), ts = sin(turn); vec2 g = rest - vec2(1.0 - tc, ts) / bend;
      p.xz += (vec2(g.x * tc - g.y * ts, g.x * ts + g.y * tc) - rest) * k; p.y += f.y * smoothstep(0.0, 0.8, k); p.z -= f.y * 1.1 * sin(k * 3.14159) * (aPart > 2.5 ? -0.6 : -1.0);
      // Lying down, the legs fold in under the belly.
      p.y = mix(p.y, 0.09 + p.y * 0.42, down); p.z = mix(p.z, hip + 0.18 + (p.z - hip) * 0.9 + k * (aPart > 2.5 ? 0.34 : 0.1), down); p.x *= 1.0 + 0.35 * down * k;
    } else {
      if (aPart > 4.5 && aPart < 5.5) {
        // The neck bends from the shoulder and the head tips a little less. A chewing jaw and a slow look around keep it alive.
        float t = smoothstep(0.62, 1.25, position.z), a = graze * (1.0 - 0.75 * down);
        float bend = a * 1.22 * smoothstep(0.55, 0.95, position.z) + 0.04 * sin(uClock * 0.7 + own);
        vec2 q = vec2(p.z - 0.66, p.y - 1.1), m = vec2(n.z, n.y); roll(q, -bend); roll(m, -bend); p.z = q.x + 0.66 - 0.1 * a * t; p.y = q.y + 1.1; n.z = m.x; n.y = m.y;
        float look = (1.0 - a) * 0.55 * sin(uClock * 0.23 + own) * t + a * 0.16 * sin(uClock * 0.6 + own) * t; vec2 h = vec2(p.x, p.z - 0.66), o = vec2(n.x, n.z); roll(h, look); roll(o, look); p.x = h.x; p.z = h.y + 0.66; n.x = o.x; n.z = o.y;
      }
      if (aPart > 5.5) { float k = clamp((1.24 - position.y) / 0.9, 0.0, 1.0), flick = sin(uClock * 1.7 + own) * smoothstep(0.2, 0.9, sin(uClock * 0.31 + own * 1.7)); p.x += k * k * 0.42 * flick; p.y += k * k * 0.1 * abs(flick); }
      p.y -= low; if (aPart < 0.5) { p.x *= 1.0 + 0.012 * sin(uClock * 1.4 + own) + 0.1 * down; }
      p.y = max(p.y, 0.03);
    }
    float c = cos(iPose.w), s = sin(iPose.w); p *= iAt.w; p.yz = vec2(p.y * c + p.z * s, p.z * c - p.y * s); n.yz = vec2(n.y * c + n.z * s, n.z * c - n.y * s);
    float a = iMore.z, C = cos(a), S = sin(a); p.xz = vec2(p.x * C + p.z * S, p.z * C - p.x * S); n.xz = vec2(n.x * C + n.z * S, n.z * C - n.x * S);
    vOut = n;
    // Wheat-colored coats, from cream to a warm fawn. Hooves, eyes and muzzle say how light they are themselves.
    vec3 coat = mix(vec3(0.76, 0.68, 0.54), vec3(0.60, 0.47, 0.32), iMore.x * iMore.x);
    // Less light gets under the belly and between the legs.
    float under = aPart < 0.5 ? smoothstep(-0.9, 0.5, normal.y) : aPart < 4.5 ? 1.0 - 0.55 * smoothstep(0.45, 0.8, position.y) * (1.0 - smoothstep(0.85, 1.0, position.y)) * step(0.0, -normal.x * position.x) : 1.0;
    vColor = coat * aTint * (0.62 + 0.38 * under) + max(0.0, aTint - 1.05) * vec3(0.25, 0.2, 0.18);
    vec4 mv = modelViewMatrix * vec4(iAt.xyz + p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }`;
const fragment = /* glsl */ `
  uniform vec3 uSun, uBeam, uShade, uHorizon; uniform float uStorm, uFar;
  varying vec3 vColor, vOut; varying float vDist, vDark; varying vec2 vSpot;
  void main() {
    float far = smoothstep(uFar * 0.32, uFar * 1.25, vDist);
    if (vDark > 0.5) { gl_FragColor = vec4(0.05, 0.07, 0.05, 0.5 * smoothstep(1.0, 0.25, length(vSpot)) * (1.0 - far)); return; }
    vec3 n = normalize(vOut), c = vColor * (uShade * (0.6 + 0.24 * n.y) + uBeam * 0.46 * max(dot(n, uSun), 0.0) * (1.0 - uStorm * 0.75));
    gl_FragColor = vec4(mix(c, uHorizon, far), 1.0);
  }`;

/** The cows of the fenced pastures around whoever explores: they graze, look up, take a few steps and lie down. Blonde cattle, as most in the Garonne valley. Where a herd is and how large is a guess. All are drawn at once. */
export function cattleOf(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>, pastures: () => Pasture[] | null, land: Meadow, random: () => number = Math.random) {
  const g = shape(), clock = { value: 0 }, sets = [4, 4, 3].map((s, i) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(["iAt", "iPose", "iMore"][i], a); return a; });
  const paint = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { ...uniforms, uClock: clock }, transparent: true }), mesh = new THREE.Mesh(g, paint);
  mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.visible = false; g.instanceCount = 0; scene.add(mesh);
  const herds = new Map<Pasture, Cow[]>(); let near: Cow[] = [], since = 9;
  return {
    mesh, get cows() { return near; },
    follow(x: number, z: number, dt: number, air: { night: number; rain: number; snow: number }) {
      const list = pastures();
      if (!list || !dt) return;
      clock.value += dt;
      if ((since += dt) > 0.7) {
        since = 0; near = []; let made = false;
        for (const p of list) {
          let d = Infinity; for (const [a, b] of p.ring) d = Math.min(d, Math.hypot(a - x, b - z));
          if (d > SEEN && !inside(p.ring, x, z)) continue;
          let herd = herds.get(p); if (!herd && !made) { herds.set(p, (herd = herdIn(p, land, random))); made = true; }
          if (herd) near.push(...herd);
        }
        near = near.filter((c) => Math.hypot(c.x - x, c.z - z) < SEEN).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, MOST);
      }
      const rest = Math.max(air.night, air.rain * 0.4);
      near.forEach((c, i) => {
        const far = Math.hypot(c.x - x, c.z - z);
        stepCow(c, herds.get(c.home)!, land, dt, { x, z, far }, rest, random);
        sets[0].setXYZW(i, c.x, c.y, c.z, c.size); sets[1].setXYZW(i, c.gone, c.head, c.down, c.pitch); sets[2].setXYZ(i, c.tint, c.bend, c.turn);
      });
      g.instanceCount = near.length; mesh.visible = near.length > 0;
      for (const a of sets) a.needsUpdate = true;
    },
    /** Nobody walks through a cow. */
    push(p: { x: number; z: number }, radius: number) {
      let hit = false;
      for (const c of near) {
        if (Math.abs(c.x - p.x) > 4 || Math.abs(c.z - p.z) > 4) continue;
        // Three circles from tail to chest.
        for (const o of [-0.6, 0, 0.6]) { const cx = c.x + Math.sin(c.turn) * o * c.size, cz = c.z + Math.cos(c.turn) * o * c.size, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), r = radius + 0.38 * c.size; if (d < r && d > 1e-4) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; hit = true; } }
      }
      return hit;
    },
    dispose() { mesh.removeFromParent(); g.dispose(); paint.dispose(); herds.clear(); near = []; },
  };
}
