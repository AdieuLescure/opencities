/** How the hall is painted: light that falls in through its windows and from its lamps, the varnished parquet with its lines, and the nets. */
import * as THREE from "three";
import { BAY, COURT, HALF, LAMPS, RIDGE, ROW, SLOPE, STAND_FRONT, STANDS, WINDOW } from "./plan.ts";

const f = (n: number) => { const s = String(+n.toFixed(4)); return /[.e]/.test(s) ? s : `${s}.0`; };
/** How many people and things can lay a soft shadow on the floor. */
export const SHADOWS = 24;
export type HallUniforms = ReturnType<typeof hallUniforms>;
export const hallUniforms = () => ({
  /** The light behind the frosted windows, and how strongly the lamps shine. */
  uWindow: { value: new THREE.Color(1, 1, 1) }, uLamp: { value: 1 },
  /** What lies on the floor: x, z, how wide, how dark. */
  uFeet: { value: Array.from({ length: SHADOWS }, () => new THREE.Vector4(0, 0, 1, 0)) },
});

const COMMON = /* glsl */ `
  const float HX = ${f(HALF.x)}, HZ = ${f(HALF.z)}, RIDGE = ${f(RIDGE)}, SLOPE = ${f(SLOPE)}, BAY = ${f(BAY)}, SILL = ${f(WINDOW.sill)}, HEAD = ${f(WINDOW.head)}, GLASS = ${f((BAY - WINDOW.pier) / 2)};
  uniform vec3 uWindow; uniform float uLamp;
  const vec3 LAMP = vec3(1.0, 0.96, 0.86);
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), k = fract(p); k = k * k * (3.0 - 2.0 * k); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), k.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), k.x), k.y); }
  vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
  // From light to the screen, with soft highlights.
  vec3 shown(vec3 c) { c *= 1.12; c = c * (1.0 + c / 9.0) / (1.0 + c * 0.62); return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
  vec3 edge(vec3 a, vec3 b) { float c = dot(a, b), s = 0.8543985 + (0.4965155 + 0.0145206 * abs(c)) * abs(c), t = 3.4175940 + (4.1616724 + abs(c)) * abs(c), v = s / t; v = c > 0.0 ? v : 0.5 * inversesqrt(max(1.0 - c * c, 1e-7)) - v; return cross(a, b) * v; }
  // How much of a band of windows on a long wall a spot faces, from 0 to 1.
  float band(vec3 p, vec3 n, float wall) {
    vec3 a = normalize(vec3(-HX + BAY, SILL, wall) - p), b = normalize(vec3(HX, SILL, wall) - p), c = normalize(vec3(HX, HEAD, wall) - p), d = normalize(vec3(-HX + BAY, HEAD, wall) - p);
    vec3 v = (edge(a, b) + edge(b, c) + edge(c, d) + edge(d, a)) * (wall > 0.0 ? -1.0 : 1.0) * 0.159155;
    float l = length(v); return max(0.0, (l * l + dot(v, n)) / (l + 1.0));
  }
  // The rows of lamps are long, so each is a line.
  float row(vec3 p, vec3 n, float z) {
    vec2 d = vec2(RIDGE - SLOPE * abs(z) - 0.12 - p.y, z - p.z); float r = max(1.1, length(d)), far = atan((HX - 1.0 - p.x) / r) - atan((-HX + 1.0 - p.x) / r);
    return max(0.0, dot(n.yz, d / r) * 0.8 + 0.2) * far / (r * 3.1416);
  }
  /** All the light on a spot. */
  vec3 lit(vec3 p, vec3 n) {
    vec3 day = uWindow * (band(p, n, -HZ) + band(p, n, HZ)) * 3.2;
    float lamps = ${LAMPS.map((z) => `row(p, n, ${f(z)})`).join(" + ")};
    vec3 all = day + LAMP * uLamp * lamps * 2.3;
    // What the parquet and the walls throw back.
    vec3 back = (uWindow * 0.27 + LAMP * uLamp * 0.23) * mix(vec3(1.0), n.y < 0.0 ? vec3(1.18, 1.0, 0.82) : vec3(0.98, 1.0, 1.04), abs(n.y));
    // Less light reaches the corners.
    float shut = 1.0; vec3 room = vec3(HX - abs(p.x), p.y, HZ - abs(p.z)), side = abs(n);
    shut *= 1.0 - 0.38 * exp(-max(room.x, 0.0) * 2.2) * (1.0 - side.x); shut *= 1.0 - 0.38 * exp(-max(room.z, 0.0) * 2.2) * (1.0 - side.z); shut *= 1.0 - 0.34 * exp(-max(room.y, 0.0) * 2.4) * (1.0 - max(n.y, 0.0));
    float roof = RIDGE - SLOPE * abs(p.z) - p.y; shut *= 1.0 - 0.3 * exp(-max(roof, 0.0) * 2.0) * (1.0 - max(-n.y, 0.0));
    return (all + back) * shut;
  }
`;

const vertex = /* glsl */ `
  attribute vec3 aPaint; attribute float aKind; varying vec3 vPos, vNormal2, vPaint; varying float vKind;
  void main() { vPos = position; vNormal2 = normal; vPaint = aPaint; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

/** Everything but the floor, the nets and what hangs on the walls. */
export const surfaces = (u: HallUniforms) => new THREE.ShaderMaterial({
  uniforms: u, side: THREE.DoubleSide, vertexShader: vertex,
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vPos, vNormal2, vPaint; varying float vKind;
  float seam(float d, float w) { float p = max(fwidth(d), 1e-5); return clamp((w - abs(d)) / p + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / p); }
  float every(float x, float step_) { return (fract(x / step_ + 0.5) - 0.5) * step_; }
  void main() {
    int kind = int(vKind + 0.5); vec3 n = normalize(vNormal2), eye = normalize(cameraPosition - vPos); if (dot(n, eye) < 0.0) n = -n;
    vec3 c = linear(vPaint), glow = vec3(0.0); float shine = 0.0, sharp = 30.0;
    vec2 flat_ = abs(n.x) > 0.7 ? vPos.zy : abs(n.z) > 0.7 ? vPos.xy : vPos.xz;
    if (kind == 1) { c *= 0.95 + 0.07 * noise(flat_ * vec2(0.7, 1.1)) + 0.03 * noise(flat_ * 9.0); c *= 1.0 - 0.16 * exp(-vPos.y * 5.0) * noise(flat_ * vec2(3.0, 1.0)); shine = 0.03; }
    else if (kind == 2) {
      // Panels in pale battens, some a little darker, as in the photos.
      float along = every(vPos.x, BAY * 0.5), up = every(abs(vPos.z), 1.23), lines = max(seam(along, 0.02), seam(up, 0.02)); vec2 id = floor(vec2(vPos.x / (BAY * 0.5) + 0.5, abs(vPos.z) / 1.23 + 0.5));
      c *= 0.93 + 0.12 * hash(id + step(0.0, vPos.z) * 57.0) + 0.03 * noise(vPos.xz * 6.0); c = mix(c, c * 1.22 + 0.03, lines * 0.6);
    }
    else if (kind == 3) { shine = 0.35; sharp = 40.0; }
    else if (kind == 4) { float s = every(vPos.z + atan(vPos.y - 7.55, abs(vPos.x) - HX) * 0.02, 0.14); c *= 0.9 + 0.14 * noise(vec2(vPos.z * 1.3, 4.0)); c *= 1.0 - 0.3 * seam(s, 0.006); shine = 0.9; sharp = 14.0; }
    else if (kind == 5) { // Frosted glass with the day behind it. The lower panes see a bit of the hedge and the street.
      float low = smoothstep(SILL, HEAD, vPos.y); glow = uWindow * mix(vec3(0.62, 0.76, 0.86), vec3(0.95, 1.0, 1.02), low) * (0.88 + 0.2 * noise(vPos.xy * vec2(0.5, 0.8))) * 1.25; c *= 0.07; shine = 0.25; }
    else if (kind == 6) { glow = LAMP * (0.12 + uLamp * 3.4); }
    else if (kind == 7) { vec2 g = abs(n.y) > 0.5 ? vPos.xz : vec2(vPos.x + vPos.z, vPos.y); c *= 0.88 + 0.2 * noise(g * vec2(2.0, 60.0)); shine = 0.12; }
    else if (kind == 8) { shine = 1.0; sharp = 90.0; }
    else if (kind == 9) { vec2 b = vec2(every(vPos.z, 0.2), every(vPos.y, 0.2)); float joint = max(seam(b.x - 0.1 * sign(b.x), 0.012), seam(b.y - 0.1 * sign(b.y), 0.012)); glow = uWindow * mix(vec3(0.42, 0.52, 0.55), vec3(0.0), joint) * (0.7 + 0.5 * noise(floor(vPos.zy / 0.2) * 7.0)); shine = 0.3; }
    else if (kind == 10) { shine = 0.22; sharp = 24.0; }
    else if (kind == 11) { c *= 0.9 + 0.14 * noise(flat_ * 22.0); }
    vec3 light = lit(vPos, n);
    vec3 r = reflect(-eye, n); float edge_ = pow(1.0 - max(dot(n, eye), 0.0), 5.0);
    // Highlights of the windows and the lamps, soft enough to need no picture of the room.
    float win = smoothstep(0.25, 0.8, abs(r.z)) * smoothstep(-0.25, 0.1, r.y) * smoothstep(0.75, 0.35, r.y), top = pow(max(r.y, 0.0), sharp * 0.3);
    vec3 gloss = (uWindow * win * 0.55 + LAMP * uLamp * top * 0.5) * shine * (kind == 4 ? 0.8 : 0.16 + 0.84 * edge_);
    gl_FragColor = vec4(shown(c * light + gloss + glow), 1.0);
  }`,
});

/** The parquet: strips of maple under varnish, with the lines of every sport painted on. The lines are part of the wood, so nothing flickers, and they stay sharp at any distance. */
export const parquet = (u: HallUniforms) => new THREE.ShaderMaterial({
  uniforms: u,
  vertexShader: "varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vPos; uniform vec4 uFeet[${SHADOWS}];
  const float CX = ${f(COURT.x)}, CZ = ${f(COURT.z)}, MID = ${f(COURT.middle)}, POST = ${f(COURT.goal)};
  float cover(float d, float half_, float p) { return clamp((half_ - abs(d)) / p + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / p); }
  float within(float d, float p) { return clamp(-d / p + 0.5, 0.0, 1.0); }
  /** What the varnish mirrors: the walls with their windows, and the ceiling with its lamps. The farther away and the flatter the look, the softer. */
  vec3 room(vec3 o, vec3 d, float rough) {
    float tz = ((d.z > 0.0 ? HZ : -HZ) - o.z) / (abs(d.z) < 1e-5 ? 1e-5 : d.z), tx = ((d.x > 0.0 ? HX : -HX) - o.x) / (abs(d.x) < 1e-5 ? 1e-5 : d.x);
    float a = d.y + SLOPE * d.z, b = d.y - SLOPE * d.z, t1 = a > 1e-4 ? (RIDGE - SLOPE * o.z) / a : 1e5, t2 = b > 1e-4 ? (RIDGE + SLOPE * o.z) / b : 1e5, tc = min(t1, t2), t = min(tc, min(tx, tz));
    vec3 h = o + d * t; float soft = 0.02 + rough * t, tall = soft * 3.4;
    float level = dot(uWindow, vec3(0.30)) * 0.62 + uLamp * 0.5;
    // Where two walls meet, the mirror runs from one into the other.
    float long_ = smoothstep(-0.5 - soft * 3.0, 0.5 + soft * 3.0, tx - tz);
    vec3 wall = mix(vec3(0.23, 0.235, 0.25), vec3(0.66, 0.66, 0.65), smoothstep(-tall, tall, h.y - mix(4.2, SILL, long_))) * level, sky = mix(vec3(0.34, 0.30, 0.25), vec3(0.52, 0.38, 0.25), smoothstep(9.8 + soft, 9.8 - soft, abs(h.z))) * level * 0.9;
    // The gable is paneled like the ceiling.
    wall = mix(wall, sky, (1.0 - long_) * smoothstep(6.6 - tall * 1.6, 6.6 + tall * 1.6, h.y));
    // Windows. Where the blur is wider than a pier, they run together.
    float q = (h.x + HX) / BAY, m = (abs(fract(q) - 0.5)) * BAY, wx = mix(1.0 - smoothstep(GLASS - soft, GLASS + soft, m), 2.0 * GLASS / BAY, smoothstep(0.35, 1.1, soft)) * smoothstep(1.0 - soft, 1.0 + soft, q) * step(q, 16.0);
    float wy = smoothstep(SILL - tall, SILL + tall, h.y) * (1.0 - smoothstep(HEAD - tall, HEAD + tall, h.y)), side = smoothstep(0.0, 1.6 + soft * 2.0, tx - tz);
    wall = mix(wall, uWindow * 1.35, wx * wy * side);
    // Lamps.
    float lamps = 0.0; ${LAMPS.map((z) => `lamps += exp(-pow((h.z - ${f(z)}) / (0.09 + soft), 2.0)) * 0.09 / (0.09 + soft);`).join(" ")}
    sky += LAMP * uLamp * 3.0 * lamps;
    return mix(wall, sky, smoothstep(-tall - 0.6, tall + 0.6, min(tx, tz) - tc));
  }
  void main() {
    vec2 p = vPos.xz; vec3 eye = cameraPosition - vPos; float far = length(eye); eye /= far;
    vec2 dx = dFdx(p), dy = dFdy(p); float px = max(1e-4, sqrt(max(dot(dx, dx), dot(dy, dy)))), pz = max(1e-4, abs(dx.y) + abs(dy.y)), pl = max(1e-4, abs(dx.x) + abs(dy.x));
    // Strips of 7 cm, each made of pieces of its own length.
    float strip = p.y / 0.07, line_ = floor(strip), piece = (p.x + hash(vec2(line_, 3.0)) * 9.0) / (0.75 + 0.5 * hash(vec2(line_, 8.0))), which = floor(piece);
    float tint = hash(vec2(line_, which)), tint2 = hash(vec2(which, line_ + 40.0)), near = smoothstep(0.09, 0.02, pz), close = smoothstep(0.012, 0.002, pz);
    vec3 c = mix(vec3(0.435, 0.292, 0.196), vec3(0.525, 0.366, 0.252), mix(0.5, tint, 0.2 + 0.6 * near)); c *= mix(vec3(1.0), vec3(1.05, 0.98, 0.92), (tint2 - 0.5) * near);
    c *= 1.0 + (noise(vec2(p.x * 2.2 + tint * 40.0, p.y * 130.0)) - 0.5) * 0.17 * close + (noise(vec2(p.x * 0.9 + tint * 9.0, p.y * 34.0)) - 0.5) * 0.12 * near;
    float joint = max(cover((fract(strip) - 0.5) * 0.07 - 0.035 * sign(fract(strip) - 0.5), 0.0007, pz), cover((fract(piece) - 0.5) - 0.5 * sign(fract(piece) - 0.5), 0.0009, pl)); c *= 1.0 - 0.55 * joint;
    // A few years of shoes: duller where most is played, and faint marks.
    float worn = noise(p * 0.55) * 0.6 + noise(p * 2.3) * 0.4, scuff = smoothstep(0.80, 0.90, noise(vec2(p.x * 0.8 + p.y * 1.7, p.y * 6.0 - p.x * 4.2))) * smoothstep(0.55, 0.75, noise(p * 0.8 + 7.0)) * near; c *= 0.97 + 0.06 * worn - 0.09 * scuff;

    // ---------- Lines ----------
    vec2 q = vec2(abs(p.x), p.y - MID); float w = abs(q.y), gx = CX - q.x, dz = max(w - POST, 0.0), ring = length(vec2(max(gx, 0.0), dz)), pr = max(1e-4, fwidth(ring)), inside = within(max(q.x - CX, w - CZ), px);
    float yellow = 0.0, clear_ = 1.0;
    #define YELLOW(d, half_, p_, ok) { float d_ = d, o_ = ok; yellow = max(yellow, cover(d_, half_, p_) * o_); clear_ = min(clear_, 1.0 - (1.0 - smoothstep((half_) + 0.05, (half_) + 0.07 + p_, abs(d_))) * o_); }
    YELLOW(w - CZ + 0.025, 0.025, pz, within(q.x - CX, pl))
    YELLOW(gx - (w < POST ? 0.04 : 0.025), w < POST ? 0.04 : 0.025, pl, within(w - CZ, pz))
    YELLOW(p.x, 0.025, pl, within(w - CZ, pz))
    YELLOW(ring - ${f(COURT.area)} + 0.025, 0.025, pr, inside)
    float s = w < POST ? w : POST + atan(dz, max(gx, 1e-3)) * ${f(COURT.free)}, ps = max(1e-4, px), dash = mix(clamp((0.075 - abs(fract(s / 0.3) - 0.5) * 0.3) / ps + 0.5, 0.0, 1.0), 0.5, smoothstep(0.1, 0.3, ps));
    YELLOW(ring - ${f(COURT.free)} + 0.025, 0.025, pr, inside * dash)
    YELLOW(gx - ${f(COURT.seven)} + 0.025, 0.025, pl, within(w - 0.5, pz))
    YELLOW(gx - ${f(COURT.four)} + 0.025, 0.025, pl, within(w - 0.075, pz))
    YELLOW(q.x - ${f(COURT.change)}, 0.025, pl, within(abs(q.y - CZ) - 0.15, pz))
    float navy = 0.0, blue = 0.0;
    { // Six badminton courts, three beside each other.
      float bx = abs(q.x - 12.7), bz = p.y + 7.05; bz = abs(bz - 7.1 * clamp(floor(bz / 7.1 + 0.5), 0.0, 2.0)); float ends = within(bx - 6.7, pl), sides = within(bz - 3.05, pz);
      navy = max(max(cover(bz - 3.03, 0.02, pz), cover(bz - 2.57, 0.02, pz)) * ends, max(max(cover(bx - 6.68, 0.02, pl), cover(bx - 5.92, 0.02, pl)), cover(bx - 2.0, 0.02, pl)) * sides);
      navy = max(navy, cover(bz, 0.02, pz) * within(2.0 - bx, pl) * ends);
      // Basketball.
      float hoop = 14.0 - 1.575; vec2 b = vec2(q.x - hoop, q.y); float r3 = length(b) - 6.75, on = within(max(q.x - 14.0, w - 7.5), px);
      navy = max(navy, max(cover(w - 7.475, 0.025, pz) * within(q.x - 14.0, pl), cover(q.x - 13.975, 0.025, pl) * within(w - 7.5, pz)));
      navy = max(navy, cover(r3 + 0.025, 0.025, max(1e-4, fwidth(r3))) * within(q.x - 11.0, pl) * on);
      navy = max(navy, cover(w - 6.6, 0.025, pz) * within(11.0 - q.x, pl) * on);
      navy = max(navy, max(cover(w - 2.425, 0.025, pz) * within(8.2 - q.x, pl), cover(q.x - 8.225, 0.025, pl) * within(w - 2.45, pz)) * on);
      float mid = length(vec2(q.x, q.y)) - 1.775, free_ = length(vec2(q.x - 8.2, q.y)) - 1.775; navy = max(navy, cover(mid, 0.025, max(1e-4, fwidth(mid)))); navy = max(navy, cover(free_, 0.025, max(1e-4, fwidth(free_))) * within(q.x - 8.2, pl));
      // Volleyball.
      blue = max(cover(w - 4.475, 0.025, pz) * within(q.x - 9.0, pl), max(cover(q.x - 8.975, 0.025, pl), cover(q.x - 3.0, 0.025, pl)) * within(w - 4.5, pz));
    }
    float rubbed = 0.90 + 0.10 * noise(p * vec2(5.0, 21.0));
    c = mix(c, vec3(0.035, 0.05, 0.105), navy * clear_ * rubbed * 0.92); c = mix(c, vec3(0.045, 0.16, 0.46), blue * clear_ * rubbed * 0.92); c = mix(c, vec3(0.70, 0.62, 0.10), yellow * rubbed);

    // ---------- Light ----------
    vec3 up = vec3(0.0, 1.0, 0.0), light = lit(vPos, up);
    for (int i = 0; i < ${SHADOWS}; i++) { vec4 k = uFeet[i]; if (k.w > 0.0) { vec2 d = (p - k.xy) / k.z; light *= 1.0 - k.w * exp(-dot(d, d)); } }
    ${STANDS.map((b) => `{ vec2 d = max(vec2(max(${f(b.from)} - p.x, p.x - ${f(b.to)}), p.y - ${f(STAND_FRONT)}), 0.0); light *= 1.0 - 0.5 * exp(-length(d) * 2.6); }`).join(" ")}
    // Varnish: every strip lies a hair differently, and the whole floor waves a little.
    vec3 n = normalize(vec3((tint - 0.5) * 0.010 * near + (noise(p * vec2(0.9, 1.4)) - 0.5) * 0.012, 1.0, (tint2 - 0.5) * 0.014 * near + (noise(p * vec2(1.3, 0.8) + 5.0) - 0.5) * 0.012));
    float face = max(dot(n, eye), 0.0), glance = 0.05 + 0.95 * pow(1.0 - face, 4.4); vec3 d = reflect(-eye, n); d.y = max(d.y, 0.004);
    vec3 mirror = room(vPos, normalize(d), 0.026 + 0.022 * worn + 0.05 * scuff);
    // Someone in front of a window takes its shine from the floor.
    float hid = 1.0; for (int i = 0; i < ${SHADOWS}; i++) { vec4 k = uFeet[i]; if (k.w > 0.0) { vec2 a = k.xy - p, e = normalize(d.xz + 1e-5); float along = dot(a, e), off = abs(a.x * e.y - a.y * e.x); hid *= 1.0 - 0.75 * step(0.0, along) * smoothstep(0.42, 0.12, off) * smoothstep(1.9, 1.5, along * d.y / max(1e-3, length(d.xz))) * smoothstep(0.0, 0.3, k.w); } }
    gl_FragColor = vec4(shown(c * light * (1.0 - glance * 0.6) + mirror * glance * 0.92 * mix(0.45, 1.0, hid)), 1.0);
  }`,
});

/** Knotted cord, as squares of 10 cm. Far away, where a cord is thinner than a pixel, it turns into a veil instead of flickering. */
export const netting = (u: HallUniforms) => new THREE.ShaderMaterial({
  uniforms: u, side: THREE.DoubleSide, transparent: true, depthWrite: false,
  vertexShader: "varying vec3 vPos; varying vec2 vUv2; void main() { vPos = position; vUv2 = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
  fragmentShader: /* glsl */ `${COMMON}
  varying vec3 vPos; varying vec2 vUv2;
  void main() {
    vec2 m = vUv2 / 0.1, p = max(fwidth(m), 1e-4), d = abs(fract(m) - 0.5), t = clamp((d - 0.5 + 0.022) / p + 0.5, 0.0, 1.0) * min(vec2(1.0), 0.044 / p);
    float a = 1.0 - (1.0 - t.x) * (1.0 - t.y); if (a < 0.01) discard;
    gl_FragColor = vec4(shown(vec3(0.72) * lit(vPos, vec3(0.0, 1.0, 0.0))), a * 0.9);
  }`,
});

/** Banners and the scoreboard: a picture on cloth or glass, lit like the wall behind it. */
export const pictured = (u: HallUniforms, map: THREE.Texture, /** Shines by itself, as a scoreboard does. */ shines = 0) => new THREE.ShaderMaterial({
  uniforms: { ...u, uMap: { value: map } }, side: THREE.DoubleSide,
  vertexShader: "varying vec3 vPos, vN; varying vec2 vUv2; void main() { vPos = position; vN = normal; vUv2 = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
  fragmentShader: `${COMMON} uniform sampler2D uMap; varying vec3 vPos, vN; varying vec2 vUv2; void main() { vec3 c = linear(texture2D(uMap, vUv2).rgb); gl_FragColor = vec4(shown(c * (lit(vPos, normalize(vN)) + ${f(shines)})), 1.0); }`,
});
