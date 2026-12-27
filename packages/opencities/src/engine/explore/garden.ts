import * as THREE from "three";
import type { World } from "./collide.ts";

// ponytail: a test of hedges and flower beds from the map, for two gardens. Heights without a tag and all flower colors are guesses.
type Line = [lat: number, lon: number][];
/** `garden.json`. `area` means that the line goes around the hedge, not along it. */
export type GardenFile = { hedges: { line: Line; high: number; wide: number; area?: boolean }[]; beds: Line[]; shrubs: [lat: number, lon: number][] };
type Flat = THREE.Vector2; // x is east and y is north, in meters

const REACH = 140, AGAIN = 25, MOST = 130_000;
const FLOWERS = [["#f4f1ea", "#e58fb0", "#b85c9e"], ["#f0c53a", "#e9803a", "#f6ead0"], ["#8d6cc0", "#c9b6ea", "#f4f1ea"], ["#d23c4b", "#f0a7b2", "#f7efe6"], ["#5b6fc4", "#d5dcf5", "#f3d25a"]];
const rgb = (c: string) => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace).toArray();

const vertex = /* glsl */ `
  attribute vec4 aAt; attribute vec4 aFace; attribute vec4 aTint;
  varying vec2 vUv; varying vec3 vTint; varying float vKind; varying vec3 vOut; varying float vDist; varying float vOpen;
  void main() {
    vec3 n = normalize(aFace.xyz), side = normalize(cross(abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), n)), up = cross(n, side);
    float c = cos(aFace.w), s = sin(aFace.w);
    vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * aAt.w;
    vec4 mv = viewMatrix * vec4(aAt.xyz + side * q.x + up * q.y, 1.0);
    vUv = position.xy + 0.5; vTint = aTint.rgb; vKind = floor(aTint.w); vOpen = fract(aTint.w); vOut = n; vDist = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const light = /* glsl */ `
  uniform vec3 uSun, uBeam, uShade, uHorizon; uniform float uStorm, uFar;
  vec3 lit(vec3 c, vec3 n, float open) { float d = dot(n, uSun); return c * (uShade * 0.85 * (0.35 + 0.65 * open) + uBeam * 0.42 * max(d * 0.75 + 0.25, 0.0) * open * (1.0 - uStorm * 0.75)); }
  vec3 far(vec3 c, float d) { return mix(c, uHorizon, smoothstep(uFar * 0.32, uFar * 1.25, d)); }`;
const fragment = /* glsl */ `
  uniform sampler2D uLeaves; ${light}
  varying vec2 vUv; varying vec3 vTint; varying float vKind; varying vec3 vOut; varying float vDist; varying float vOpen;
  void main() {
    vec3 c = vTint;
    if (vKind > 1.5) {
      // Five petals around a yellow eye.
      vec2 p = vUv - 0.5; float r = length(p) * 2.0, petal = 0.62 + 0.36 * abs(cos(atan(p.y, p.x) * 2.5));
      if (r > petal) discard;
      c = mix(vec3(0.86, 0.68, 0.2), c * (0.78 + 0.26 * r), smoothstep(0.16, 0.26, r));
    } else {
      // The small leaves in the third row of the sheet.
      vec2 cell = vec2(vKind * 0.25, 0.25) + clamp(vUv, 0.02, 0.98) * 0.25;
      vec4 t = texture2D(uLeaves, cell);
      if (t.a < 0.4) discard;
      c *= t.rgb * 1.9;
    }
    vec3 n = normalize(vOut);
    gl_FragColor = vec4(far(lit(c, n, 0.25 + 0.75 * vOpen), vDist), 1.0);
  }`;
const solidVertex = /* glsl */ `attribute vec3 aColor; varying vec3 vColor; varying vec3 vOut; varying float vDist; varying vec3 vAt;
  void main() { vColor = aColor; vOut = normal; vAt = position; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`;
const solidFragment = /* glsl */ `${light} varying vec3 vColor; varying vec3 vOut; varying float vDist; varying vec3 vAt;
  float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void main() { gl_FragColor = vec4(far(lit(vColor * (0.7 + 0.6 * h(floor(vAt * 14.0))), normalize(vOut), 0.6), vDist), 1.0); }`;

export function gardenOf(scene: THREE.Scene, world: World, uniforms: Record<string, THREE.IUniform>, file: GardenFile, spot: (at: [number, number]) => readonly [x: number, z: number]) {
  const flat = (l: Line): Flat[] => l.map((p) => { const [x, z] = spot(p); return new THREE.Vector2(x, -z); });
  const open = (l: Flat[]) => (l.length > 3 && l[0].distanceTo(l[l.length - 1]) < 0.05 ? l.slice(0, -1) : l);
  const hedges = file.hedges.map((h, i) => ({ ...h, i, line: h.area ? open(flat(h.line)) : flat(h.line) })), beds = file.beds.map((l, i) => ({ i, line: open(flat(l)) })), shrubs = file.shrubs.map(spot);
  const sheet = new THREE.TextureLoader().load("/drive/leaves.webp");
  sheet.anisotropy = 4;
  const leaves = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide, uniforms: { ...uniforms, uLeaves: { value: sheet } } });
  const solid = new THREE.ShaderMaterial({ vertexShader: solidVertex, fragmentShader: solidFragment, side: THREE.DoubleSide, uniforms });
  const shade = new THREE.MeshBasicMaterial({ color: "#10160f", transparent: true, opacity: 0.34, depthWrite: true, side: THREE.DoubleSide });
  const card = new THREE.InstancedBufferGeometry();
  card.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); card.setIndex([0, 1, 2, 0, 2, 3]);
  const rows = (["aAt", "aFace", "aTint"] as const).map((name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); card.setAttribute(name, a); return a; });
  const cards = new THREE.Mesh(card, leaves); cards.frustumCulled = false; cards.renderOrder = 10;
  const body = new THREE.Mesh(new THREE.BufferGeometry(), solid), dark = new THREE.Mesh(new THREE.BufferGeometry(), shade);
  body.frustumCulled = dark.frustumCulled = false; body.renderOrder = 10; dark.renderOrder = 9;
  scene.add(dark, body, cards);
  let count = 0, seed = 1, position: number[] = [], normal: number[] = [], color: number[] = [], dim: number[] = [];
  const roll = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const put = (x: number, y: number, n: number, size: number, face: [number, number, number], tint: number[], kind: number, sky: number) => {
    if (count >= MOST) return;
    rows[0].setXYZW(count, x, y, -n, size); rows[1].setXYZW(count, ...face, roll() * 6.28); rows[2].setXYZW(count++, tint[0], tint[1], tint[2], kind + Math.min(0.99, Math.max(0, sky)));
  };
  /** Three corners, each east, up and north. */
  const face = (a: number[], b: number[], c: number[], n: [number, number, number], tint: number[]) => { for (const [x, y, z] of [a, b, c]) { position.push(x, y, -z); normal.push(...n); color.push(...tint); } };
  const BARK = rgb("#3a4c25"), EARTH = rgb("#38371f");
  const SUN = (uniforms.uSun?.value as THREE.Vector3 | undefined) ?? new THREE.Vector3(-0.6, 0.6, 0.5);
  const triangles = (ring: Flat[]) => THREE.ShapeUtils.triangulateShape(ring, []).map((t) => t.map((i) => ring[i]));
  /** A leafy skin over one flat side of a hedge. `across` and `up` span it from `from`. */
  const green = (i: number) => { const t = rgb(["#5d7d38", "#557436", "#668440", "#4e6d35"][i % 4]), k = 0.82 + 0.36 * roll(); return [t[0] * k * (0.92 + 0.2 * roll()), t[1] * k, t[2] * k]; };
  const wall = (a: Flat, b: Flat, high: number, i: number) => {
    const long = a.distanceTo(b);
    if (long < 0.02) return;
    const dx = (b.x - a.x) / long, dy = (b.y - a.y) / long, nx = dy, ny = -dx, ya = world.ground(a.x, -a.y), yb = world.ground(b.x, -b.y);
    const p = (q: Flat, y: number) => [q.x - nx * 0.05, y, q.y - ny * 0.05];
    face(p(a, ya - 0.2), p(b, yb - 0.2), p(b, yb + high - 0.05), [nx, 0, -ny], BARK); face(p(a, ya - 0.2), p(b, yb + high - 0.05), p(a, ya + high - 0.05), [nx, 0, -ny], BARK);
    const part = share((a.x + b.x) / 2, (a.y + b.y) / 2), grow = 1 / Math.sqrt(part);
    for (let k = 0, n = Math.ceil(long * high * 95 * part); k < n; k++) {
      const t = roll(), u = roll(), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, wob = 0.05 * roll();
      put(x + nx * wob, ya + (yb - ya) * t + high * u, y + ny * wob, (0.15 + 0.1 * roll()) * grow, [nx + 0.8 * (roll() - 0.5), 0.1 + 0.5 * roll(), -ny + 0.8 * (roll() - 0.5)], green(i), Math.floor(roll() * 2), 0.42 + 0.55 * u);
    }
    // Where the sun does not reach, on the side away from it.
    const sx = (-SUN.x / SUN.y) * high, sy = (SUN.z / SUN.y) * high, g = (x: number, y: number) => [x, world.ground(x, -y) + 0.035, -y];
    const [c, d, e, f] = [g(a.x, a.y), g(b.x, b.y), g(b.x + sx, b.y + sy), g(a.x + sx, a.y + sy)];
    dim.push(...c, ...d, ...e, ...c, ...e, ...f);
  };
  const top = (ring: Flat[], high: number, i: number) => {
    for (const [a, b, c] of triangles(ring)) {
      const y = (q: Flat) => world.ground(q.x, -q.y) + high - 0.05, area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
      face([a.x, y(a), a.y], [b.x, y(b), b.y], [c.x, y(c), c.y], [0, 1, 0], BARK);
      const part = share((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3), grow = 1 / Math.sqrt(part);
      for (let k = 0, n = Math.floor(area * 85 * part + roll()); k < n; k++) {
        let u = roll(), v = roll(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const x = a.x + (b.x - a.x) * u + (c.x - a.x) * v, z = a.y + (b.y - a.y) * u + (c.y - a.y) * v;
        put(x, world.ground(x, -z) + high + 0.05 * roll() - 0.02, z, (0.15 + 0.1 * roll()) * grow, [0.8 * (roll() - 0.5), 1, 0.8 * (roll() - 0.5)], green(i), Math.floor(roll() * 2), 0.98);
      }
    }
  };
  const around = (ring: Flat[], high: number, i: number) => { const r = THREE.ShapeUtils.isClockWise(ring) ? [...ring].reverse() : ring; r.forEach((p, k) => wall(p, r[(k + 1) % r.length], high, i)); top(r, high, i); };
  /** How much of the full detail a spot gets, from how far away it is. Fewer leaves are larger, so they cover the same. */
  const share = (x: number, y: number) => { const d = Math.hypot(x - cx, y + cz); return d < 22 ? 1 : Math.max(0.09, 22 / d) ** 1.4; };
  const near = (l: Flat[], x: number, z: number) => l.some((p) => Math.hypot(p.x - x, p.y + z) < REACH);
  let cx = Infinity, cz = Infinity;
  return {
    get size() { return { cards: count, triangles: position.length / 9 + dim.length / 9 + count * 2 }; },
    follow(x: number, z: number) {
      if (Math.hypot(x - cx, z - cz) < AGAIN) return;
      cx = x; cz = z; count = 0; position = []; normal = []; color = []; dim = [];
      for (const h of hedges) {
        if (!near(h.line, x, z)) continue;
        seed = h.i * 7919 + 17;
        if (h.area) { around(h.line, h.high, h.i); continue; }
        for (let k = 1; k < h.line.length; k++) {
          // Each piece reaches half its width past its ends, so corners close.
          const a = h.line[k - 1], b = h.line[k], d = b.clone().sub(a), long = d.length();
          if (long < 0.05) continue;
          d.multiplyScalar(h.wide / 2 / long);
          const s = new THREE.Vector2(-d.y, d.x), ends = k === 1 ? 0 : 1;
          around([a.clone().sub(d.clone().multiplyScalar(ends)).sub(s), b.clone().add(d).sub(s), b.clone().add(d).add(s), a.clone().sub(d.clone().multiplyScalar(ends)).add(s)], h.high, h.i);
        }
      }
      shrubs.forEach(([sx, sz], i) => {
        if (Math.hypot(sx - x, sz - z) > REACH) return;
        seed = i * 6007 + 29;
        const r = 0.65 + 0.25 * roll(), y = world.ground(sx, sz);
        for (let k = 0; k < 230; k++) { const u = roll() * 6.28, v = roll() * 1.05 - 0.05, c = Math.sqrt(1 - v * v), n: [number, number, number] = [Math.cos(u) * c, v + 0.15, Math.sin(u) * c], d = 0.7 + 0.32 * roll(); put(sx + n[0] * r * d, y + 0.12 + v * r * 1.5 * d, -(sz + n[2] * r * d), 0.36 + 0.14 * roll(), n, green(i), Math.floor(roll() * 2), 0.25 + 0.7 * v * d); }
      });
      for (const b of beds) {
        if (!near(b.line, x, z)) continue;
        seed = b.i * 104729 + 71;
        const own = FLOWERS[b.i % FLOWERS.length].map(rgb), drift = roll() * 100;
        for (const [p, q, r] of triangles(b.line)) {
          const y = (v: Flat) => world.ground(v.x, -v.y) + 0.045, area = Math.abs((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)) / 2;
          face([p.x, y(p), p.y], [q.x, y(q), q.y], [r.x, y(r), r.y], [0, 1, 0], EARTH);
          const part = share((p.x + q.x + r.x) / 3, (p.y + q.y + r.y) / 3), grow = Math.min(2.2, 1 / Math.sqrt(part));
          for (let k = 0, n = Math.floor(area * 95 * part + roll()); k < n; k++) {
            let u = roll(), v = roll(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
            const px = p.x + (q.x - p.x) * u + (r.x - p.x) * v, pz = p.y + (q.y - p.y) * u + (r.y - p.y) * v, g = world.ground(px, -pz);
            // Plants of one kind stand together, and the taller kinds make low waves.
            const wave = Math.sin(px * 0.9 + drift) + Math.sin(pz * 1.1 - drift) + Math.sin((px + pz) * 0.6), high = 0.32 + 0.035 * wave + 0.1 * roll();
            if (k % 5 < 3) put(px, g + high * (0.3 + 0.45 * roll()), pz, (0.22 + 0.1 * roll()) * grow, [roll() - 0.5, 0.45, roll() - 0.5], green(b.i + 1), Math.floor(roll() * 2), 0.45 + 0.3 * roll());
            else { const tone = own[(Math.floor(wave * 1.4 + 10) + (roll() < 0.18 ? 1 : 0)) % 3], t = 0.88 + 0.2 * roll(); put(px, g + high, pz, (0.07 + 0.055 * roll()) * grow, [0.9 * (roll() - 0.5), 1, 0.9 * (roll() - 0.5)], tone.map((c) => c * t), 2, 0.9); }
          }
        }
      }
      card.instanceCount = count;
      for (const a of rows) a.needsUpdate = true;
      for (const [mesh, list] of [[body, [["position", position], ["normal", normal], ["aColor", color]]], [dark, [["position", dim]]]] as const) { mesh.geometry.dispose(); mesh.geometry = new THREE.BufferGeometry(); for (const [name, a] of list) mesh.geometry.setAttribute(name, new THREE.Float32BufferAttribute(a, 3)); }
    },
    dispose() { for (const m of [cards, body, dark]) { m.removeFromParent(); m.geometry.dispose(); } leaves.dispose(); solid.dispose(); shade.dispose(); sheet.dispose(); },
  };
}
