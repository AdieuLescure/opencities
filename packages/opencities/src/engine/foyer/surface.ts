/** How the common room is painted: daylight that falls in through the round glass, the lamps in the ceiling, a floor that shines a little, and the real yard outside the panes. */
import * as THREE from "three";
import { BACK, CEILING, CUTS, EAVE, GLASS, LOOKOUT, onRing, POSTS, TABLES, TURN, WALLS, CHAIRS, STANDING } from "./plan.ts";

const f = (n: number) => { const s = String(+n.toFixed(4)); return /[.e]/.test(s) ? s : `${s}.0`; }, v2 = (p: { x: number; z: number }) => `vec2(${f(p.x)}, ${f(p.z)})`;
export type RoomUniforms = ReturnType<typeof roomUniforms>;
export const roomUniforms = () => ({
  /** The light of the sky outside, and how strongly the lamps shine. */
  uDay: { value: new THREE.Color(1, 1, 1) }, uLamp: { value: 1 },
  /** The city all around, seen from just outside the glass. */
  uCity: { value: null as THREE.CubeTexture | null },
  /** Where the light under tables and chairs is weaker, seen from above. */
  uUnder: { value: underneath() },
  /** Whoever walks around: x, z, how wide, how dark. */
  uFeet: { value: new THREE.Vector4(0, 0, 1, 0) },
});

/** The part of the floor that the picture of soft shadows covers, and how many points it has. */
const AREA = { x: -15, z: -19, wide: 32, deep: 11 }, FINE = 16;
/** Soft shadows of everything that stands still, once and for all. */
function underneath() {
  const w = AREA.wide * FINE, h = AREA.deep * FINE, light = new Float32Array(w * h).fill(1);
  const blot = (x: number, z: number, r: number, much: number, soft: number) => {
    const reach = r + soft * 2.2, x0 = Math.max(0, Math.floor((x - reach - AREA.x) * FINE)), x1 = Math.min(w - 1, Math.ceil((x + reach - AREA.x) * FINE)), z0 = Math.max(0, Math.floor((z - reach - AREA.z) * FINE)), z1 = Math.min(h - 1, Math.ceil((z + reach - AREA.z) * FINE));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(AREA.x + (i + 0.5) / FINE - x, AREA.z + (j + 0.5) / FINE - z), t = Math.max(0, Math.min(1, (d - r + soft) / (2 * soft))); light[j * w + i] *= 1 - much * (1 - t * t * (3 - 2 * t)); }
  };
  for (const t of TABLES) { blot(t.x, t.z, 0.55, 0.5, 0.42); blot(t.x, t.z, 0.2, 0.35, 0.16); }
  for (const c of CHAIRS) { blot(c.x, c.z, 0.2, c.taken ? 0.55 : 0.42, 0.2); if (c.taken) blot(c.x + Math.sin(c.turn) * 0.34, c.z + Math.cos(c.turn) * 0.34, 0.12, 0.4, 0.12); }
  for (const p of STANDING) blot(p.x, p.z, 0.14, 0.6, 0.2);
  for (const p of POSTS) blot(p.x, p.z, p.r, 0.45, 0.2);
  const map = new THREE.DataTexture(Uint8Array.from(light, (v) => Math.round(v * 255)), w, h, THREE.RedFormat, THREE.UnsignedByteType);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true;
  return map;
}

/** The outline of the glass, as corners along its top and its foot. The light of a whole window needs only its edge. */
const ARC = Array.from({ length: 8 }, (_, i) => onRing(GLASS.r, CUTS[0] + ((CUTS[CUTS.length - 1] - CUTS[0]) * i) / 7));

const COMMON = /* glsl */ `
  const float R = ${f(GLASS.r)}, TALL = ${f(GLASS.high)}, H = ${f(CEILING)}, FIRST = ${f(CUTS[0])}, LAST = ${f(CUTS[CUTS.length - 1])};
  const vec2 BACK = vec2(${f(BACK.x)}, ${f(BACK.z)});
  uniform vec3 uDay; uniform float uLamp; uniform samplerCube uCity; uniform sampler2D uUnder;
  const vec3 LAMP = vec3(1.0, 0.965, 0.9);
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), k = fract(p); k = k * k * (3.0 - 2.0 * k); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), k.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), k.x), k.y); }
  vec3 linear(vec3 c) { return pow(max(c, 0.0), vec3(2.2)); }
  // From light to the screen, with soft highlights.
  vec3 shown(vec3 c) { c *= 1.12; c = c * (1.0 + c / 9.0) / (1.0 + c * 0.62); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
  float seam(float d, float w) { float p = max(fwidth(d), 1e-5); return clamp((w - abs(d)) / p + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / p); }
  float every(float x, float step_) { return (fract(x / step_ + 0.5) - 0.5) * step_; }
  vec3 edge(vec3 a, vec3 b) { float c = dot(a, b), s = 0.8543985 + (0.4965155 + 0.0145206 * abs(c)) * abs(c), t = 3.4175940 + (4.1616724 + abs(c)) * abs(c), v = s / t; v = c > 0.0 ? v : 0.5 * inversesqrt(max(1.0 - c * c, 1e-7)) - v; return cross(a, b) * v; }
  const vec2 ARC[8] = vec2[8](${ARC.map(v2).join(", ")});
  /** How much of the glass a spot faces. */
  float window(vec3 p, vec3 n) {
    vec3 sum = vec3(0.0), up = normalize(vec3(ARC[0].x, TALL, ARC[0].y) - p), low = normalize(vec3(ARC[0].x, 0.1, ARC[0].y) - p), end = edge(low, up);
    for (int i = 1; i < 8; i++) { vec3 u = normalize(vec3(ARC[i].x, TALL, ARC[i].y) - p), l = normalize(vec3(ARC[i].x, 0.1, ARC[i].y) - p); sum += edge(up, u) + edge(l, low); up = u; low = l; }
    sum = (sum + end + edge(up, low)) * -0.159155; float l = length(sum); return max(0.0, (l * l + dot(sum, n)) / (l + 1.0));
  }
  /** Lamps lie flat in the ceiling, one every 2.4 by 3 meters. */
  float lamps(vec2 p, float soft) { vec2 d = abs(vec2(every(p.x + 0.3, 2.4), every(p.y + 0.6, 3.0))) - vec2(0.29); return smoothstep(soft, -soft, d.x) * smoothstep(soft, -soft, d.y); }
  float corner(vec2 p) {
    float d = 9.0; ${WALLS.slice(1).map((w, i) => { const a = WALLS[i], x = w.x - a.x, z = w.z - a.z, l = x * x + z * z; return `{ vec2 q = p - ${v2(a)}, e = vec2(${f(x)}, ${f(z)}); d = min(d, length(q - e * clamp(dot(q, e) / ${f(l)}, 0.0, 1.0))); }`; }).join(" ")}
    return d;
  }
  float under(vec2 p) { return texture2D(uUnder, (p - vec2(${f(AREA.x)}, ${f(AREA.z)})) / vec2(${f(AREA.wide)}, ${f(AREA.deep)})).r; }
  /** All the light on a spot. */
  vec3 lit(vec3 p, vec3 n) {
    vec3 all = uDay * window(p, n) * 2.5 + LAMP * uLamp * (0.46 + 0.3 * n.y);
    // What the floor and the walls throw back.
    all += (uDay * 0.26 + LAMP * uLamp * 0.18) * mix(vec3(1.0), vec3(1.75, 1.68, 1.58), max(-n.y, 0.0));
    float d = corner(p.xz), wall = 1.0 - abs(n.y); all *= 1.0 - 0.34 * exp(-d * 2.4) * (1.0 - wall); all *= 1.0 - 0.3 * exp(-max(p.y, 0.0) * 3.0) * wall; all *= 1.0 - 0.22 * exp(-max(H - p.y, 0.0) * 3.0) * wall;
    // It is darker under the tables, close to the floor most of all.
    all *= mix(1.0, under(p.xz), 0.8 * smoothstep(0.72, 0.1, p.y));
    return all;
  }
  /** What someone sees outside, from a spot on the glass. Things that are near stand where they belong: the ground on the ground, and the rest as far away as the yard is wide. */
  vec3 outside(vec3 o, vec3 d) {
    vec3 eave = vec3(0.0); float covers = 0.0;
    if (d.y > 0.005) { float t = (${f(EAVE.high)} - o.y) / d.y; vec2 q = o.xz + d.xz * t; float r = length(q); covers = smoothstep(${f(EAVE.r)} + 0.03, ${f(EAVE.r)} - 0.03, r); eave = uDay * (0.34 + 0.22 * smoothstep(R, ${f(EAVE.r)}, r)) * (1.0 - 0.25 * seam(every(atan(q.y, q.x) * R, 1.05), 0.012)); if (covers >= 1.0) return eave; }
    float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - 1936.0, t = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-5); if (d.y < 0.0) t = min(t, (-0.12 - o.y) / d.y);
    vec3 q = o + d * t - vec3(${f(LOOKOUT.x)}, ${f(LOOKOUT.y)}, ${f(LOOKOUT.z)}); return mix(linear(textureCube(uCity, vec3(q.x * ${f(Math.cos(TURN))} + q.z * ${f(Math.sin(TURN))}, q.y, -q.x * ${f(Math.sin(TURN))} + q.z * ${f(Math.cos(TURN))})).rgb) * 1.45, eave, covers);
  }
  /** What a shiny thing mirrors: the ceiling with its lamps, the walls, and the glass with the yard behind it. */
  vec3 mirror(vec3 o, vec3 d, float rough, bool glass) {
    float tc = d.y > 1e-4 ? (H - o.y) / d.y : 1e4, a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), c = dot(o.xz, o.xz) - R * R, tg = (-b + sqrt(max(b * b - a * c, 0.0))) / max(a, 1e-5), tw = 1e4, toward = dot(d.xz, BACK);
    // The long wall behind, and the short ones at its ends.
    if (o.x > ${f(BACK.b.x)}) { if (d.z > 1e-4) tw = max(0.0, (${f(BACK.b.z)} - o.z) / d.z); } else if (o.x < ${f(BACK.a.x)}) { if (d.z > 1e-4) tw = max(0.0, (${f(BACK.a.z)} - o.z) / d.z); } else if (toward < -1e-4) tw = max(0.0, -dot(o.xz - vec2(${f(BACK.a.x)}, ${f(BACK.a.z)}), BACK) / toward);
    float level = dot(uDay, vec3(0.3)) * 0.5 + uLamp * 0.42; vec3 wall = vec3(0.62, 0.6, 0.56) * level;
    if (tc < tg && tc < tw) { vec3 h = o + d * tc; float soft = 0.03 + rough * tc; return mix(vec3(0.66) * level, LAMP * (0.4 + 3.2 * uLamp), lamps(h.xz, soft) * min(1.0, 0.3 / soft)); }
    vec3 hw = o + d * tw; wall = mix(vec3(0.3, 0.28, 0.26) * level, wall, smoothstep(0.0, 0.5, hw.y)); if (glass) return wall;
    // Where the wall and the glass meet, a dull floor blurs one into the other.
    float at_ = smoothstep(-0.05 - rough * 14.0, 0.05 + rough * 14.0, tw - tg); if (at_ <= 0.0) return wall;
    vec3 h = o + d * tg, seen = outside(h, d); if (rough > 0.02) seen = mix(seen, uDay * mix(0.4, 0.85, smoothstep(0.4, 2.6, h.y)), 0.55); return mix(wall, seen, at_);
  }
`;

const vertex = /* glsl */ `
  attribute vec3 aPaint; attribute float aKind; varying vec3 vPos, vNormal2, vPaint; varying float vKind;
  void main() { vPos = position; vNormal2 = normal; vPaint = aPaint; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

/** Everything but the floor and the glass. The kinds are those of `hall/shape.ts`. */
export const surfaces = (u: RoomUniforms) => new THREE.ShaderMaterial({
  uniforms: u, side: THREE.DoubleSide, vertexShader: vertex,
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vPos, vNormal2, vPaint; varying float vKind;
  void main() {
    int kind = int(vKind + 0.5); vec3 n = normalize(vNormal2), eye = normalize(cameraPosition - vPos); if (dot(n, eye) < 0.0) n = -n;
    vec3 c = linear(vPaint), glow = vec3(0.0); float shine = 0.0, sharp = 30.0;
    vec2 flat_ = abs(n.x) > abs(n.z) ? vPos.zy : vPos.xy;
    if (kind == 1) { c *= 0.965 + 0.05 * noise(flat_ * vec2(0.8, 1.2)) + 0.02 * noise(flat_ * 40.0); c *= 1.0 - 0.1 * exp(-vPos.y * 4.0) * noise(flat_ * vec2(3.0, 1.0)); shine = 0.03; }
    else if (kind == 2) { // Tiles of 60 cm that hang in a white grid, and flat lamps in some of them.
      vec2 id = floor(vPos.xz / 0.6); float lines = max(seam(every(vPos.x, 0.6), 0.011), seam(every(vPos.z, 0.6), 0.011)), lamp = lamps(vPos.xz, max(fwidth(vPos.x) + fwidth(vPos.z), 0.004));
      c *= 0.95 + 0.05 * hash(id); c *= 1.0 - 0.1 * smoothstep(0.62, 0.72, noise(vPos.xz * 55.0)) * smoothstep(0.02, 0.004, fwidth(vPos.x)); c = mix(c, vec3(0.8), lines * 0.75); glow = LAMP * lamp * (0.35 + 2.6 * uLamp); }
    else if (kind == 3) { shine = 0.6; sharp = 40.0; }
    else if (kind == 6) { glow = LAMP * (0.2 + uLamp * 2.6); }
    else if (kind == 7) { vec2 g = abs(n.y) > 0.5 ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y); c *= 0.9 + 0.16 * noise(g * vec2(2.4, 38.0)) + 0.04 * noise(g * vec2(9.0, 160.0)); shine = 0.3; sharp = 26.0; }
    else if (kind == 10) { shine = 0.3; sharp = 24.0; }
    else if (kind == 11) { c *= 0.88 + 0.16 * noise(vec2(vPos.x + vPos.z, vPos.y) * 60.0); }
    vec3 light = lit(vPos, n); float bright = 0.0;
    if (shine > 0.05) { vec3 r = reflect(-eye, n); float e = 0.05 + 0.95 * pow(1.0 - max(dot(n, eye), 0.0), 5.0), win = smoothstep(-0.1, -0.7, r.z) * smoothstep(-0.2, 0.1, r.y) * smoothstep(0.8, 0.4, r.y); glow += (uDay * win * 0.9 + LAMP * uLamp * pow(max(r.y, 0.0), sharp * 0.25) * 0.5) * shine * (0.12 + 0.88 * e); }
    gl_FragColor = vec4(shown(c * light + glow), 1.0);
  }`,
});

/** The floor: pale tiles of 30 cm, clean enough to show the bright glass and the lamps in them. */
export const tiles = (u: RoomUniforms) => new THREE.ShaderMaterial({
  uniforms: u,
  vertexShader: "varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vPos; uniform vec4 uFeet;
  void main() {
    vec2 p = vPos.xz; vec3 eye = cameraPosition - vPos; eye /= length(eye);
    vec2 id = floor(p / 0.3 + 0.5); float px = max(fwidth(p.x), fwidth(p.y)), near = smoothstep(0.05, 0.01, px), joint = max(seam(0.15 - abs(every(p.x, 0.3)), 0.002), seam(0.15 - abs(every(p.y, 0.3)), 0.002)), tint = hash(id);
    vec3 c = vec3(0.52, 0.49, 0.44) * (0.94 + 0.1 * tint) * (0.95 + 0.08 * noise(p * 3.1 + id * 7.0) + 0.05 * noise(p * 0.6)); c = mix(c, c * vec3(0.93, 0.95, 1.0), step(0.8, hash(id + 31.0)));
    // Speckles in the tile, and joints that have become darker with the years.
    c *= 1.0 - 0.14 * smoothstep(0.7, 0.85, noise(p * 210.0)) * smoothstep(0.004, 0.001, px); c = mix(c, vec3(0.2, 0.19, 0.17), joint * 0.7);
    float worn = noise(p * 0.7) * 0.6 + noise(p * 2.7) * 0.4, dark = under(p);
    vec3 light = lit(vPos, vec3(0.0, 1.0, 0.0)); vec2 k = (p - uFeet.xy) / uFeet.z; light *= 1.0 - uFeet.w * exp(-dot(k, k));
    vec3 n = normalize(vec3((tint - 0.5) * 0.008 * near, 1.0, (hash(id + 9.0) - 0.5) * 0.008 * near)); float glance = (0.035 + 0.9 * pow(1.0 - max(dot(n, eye), 0.0), 4.6)) * (1.0 - joint * 0.8 * near) * (0.75 + 0.25 * worn);
    vec3 d = reflect(-eye, n); d.y = max(d.y, 0.004);
    // Tables, chairs and people stand between the floor and what it would mirror.
    float hid = mix(1.0, 0.4 + 0.6 * under(p + d.xz * 0.35 / max(d.y, 0.2)), 0.8) * mix(1.0, dark, 0.5);
    gl_FragColor = vec4(shown(c * light * (1.0 - glance * 0.5) + mirror(vPos, normalize(d), 0.05, false) * glance * 0.8 * hid), 1.0);
  }`,
});

/** The panes. They let the yard through, and at night they mirror the lit room. */
export const panes = (u: RoomUniforms) => new THREE.ShaderMaterial({
  uniforms: u, side: THREE.DoubleSide,
  vertexShader: "varying vec3 vPos, vN; void main() { vPos = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vPos, vN;
  void main() {
    vec3 d = normalize(vPos - cameraPosition), n = normalize(vN); if (dot(n, d) > 0.0) n = -n;
    float e = 0.045 + 0.9 * pow(1.0 - max(dot(n, -d), 0.0), 5.0);
    vec3 through = outside(vPos, d) * vec3(0.93, 0.975, 0.955), back = mirror(vPos - d * 0.01, reflect(d, n), 0.0, true);
    gl_FragColor = vec4(shown(through * (1.0 - e) + back * e * 1.4), 1.0);
  }`,
});
