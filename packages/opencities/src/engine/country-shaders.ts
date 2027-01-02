import { fog, photo, sunlight, tunnelMask } from "./shaders.ts";

/** Which crop is which in the shader. The order is that of CROPS in country-format.mjs. */
const names = /* glsl */ `
  bool isCrop(float kind, float one) { return abs(kind - one) < 0.5; }
`;
const chance = /* glsl */ `
  float roll(vec2 p) { p = mod(p, 1024.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float roll3(vec3 p) { p = mod(p, 1024.0); vec3 q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(roll(i), roll(i + vec2(1, 0)), f.x), mix(roll(i + vec2(0, 1)), roll(i + 1.0), f.x), f.y); }
  // Chance that changes smoothly, in clumps and blades, for edges that must not end in squares.
  float shred(vec2 p) { return smoothstep(0.22, 0.78, 0.6 * soft(p * 0.6) + 0.4 * soft(p * 1.9 + 3.0)); }
  // Short blades that lie every which way.
  float blades(vec2 p) { return 0.5 * soft(mat2(0.8, 0.6, -0.6, 0.8) * p * vec2(78.0, 27.0)) + 0.5 * soft(mat2(0.5, -0.866, 0.866, 0.5) * p * vec2(67.0, 23.0) + 5.0); }
  float soft3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(roll3(i), roll3(i + vec3(1, 0, 0)), f.x), mix(roll3(i + vec3(0, 1, 0)), roll3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(roll3(i + vec3(0, 0, 1)), roll3(i + vec3(1, 0, 1)), f.x), mix(roll3(i + vec3(0, 1, 1)), roll3(i + 1.0), f.x), f.y), f.z); }
`;
/** The light on leaves, the same as on the map's trees. */
const lit = /* glsl */ `
  uniform float uStorm;
  vec3 lightOn(vec3 c, vec3 n, float through) {
    float sun = (max(dot(n, uSun) * 0.85 + 0.15, 0.0) + through) * (1.0 - uStorm * 0.75) * reached(vPos, n);
    return c * sunned(uShade * mix(vec3(0.50, 0.54, 0.62), vec3(0.64, 0.68, 0.75), 0.5 + 0.5 * n.y) * mix(0.55, 1.0, openness(vPos, n)), uBeam * 0.72, sun)
    #ifdef FRENCH
      + c * uNight * vec3(1.05, 0.72, 0.38) * lamplit(vPos.xz) * (0.35 + 0.65 * max(n.y, 0.0)) * exp(-max(vUp, 0.0) / 9.0)
    #endif
    ;
  }
`;
const head = /* glsl */ `
  ${fog}
  varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp;
  ${sunlight}
  ${lit}
  ${chance}
  ${photo}
  /** The surface close by: its shades, and n turned the way it leans. */
  float felt(float layer, float size, float much, inout vec3 n) {
    #ifdef MATTER
    vec3 along = abs(n.y) > 0.7 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(n.z, 0.0, -n.x)), down = abs(n.y) > 0.7 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, -1.0, 0.0);
    vec2 m = vec2(dot(vPos, along), dot(vPos, down)); mtDx = dFdx(m); mtDy = dFdy(m);
    float k = much * (1.0 - smoothstep(0.03, 0.09, max(length(mtDx), length(mtDy)))); if (k <= 0.0) return 1.0;
    vec3 t = matterOn(layer, m, size); n = normalize(n + (along * t.x + down * t.y) * k); return mix(1.0, t.z, k);
    #else
    return 1.0;
    #endif
  }
`;

/** Hedges, bushes and brambles as solid bodies. aUp: 0 at the ground and 1 at the top. */
export const bushVertex = /* glsl */ `
  attribute float aUp; attribute float aFoot; attribute float aTall;
  uniform vec3 uEye; uniform float uReach; varying float vTall;
  varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp;
  void main() {
    // Far plants sink into the photo of themselves instead of vanishing at a line.
    float left = 1.0 - smoothstep(0.75, 1.0, distance(position, uEye) / uReach);
    vec3 at = vec3(position.x, mix(aFoot, position.y, left), position.z);
    vPos = at; vN = normal; vUp = aUp; vTall = aTall;
    vec4 mv = viewMatrix * vec4(at, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }
`;
export const bushFragment = /* glsl */ `
  ${head}
  uniform float uNearby; varying float vTall;
  void main() {
    vec3 n = normalize(vN);
    float px = max(length(dFdx(vPos)), length(dFdy(vPos)));
    float leaf = soft3(vPos * 17.0), clump = soft3(vPos * 3.1 + 7.0), whole = soft(vPos.xz * 0.045), fine = 1.0 - smoothstep(0.03, 0.12, px), mid = 1.0 - smoothstep(0.15, 0.7, px);
    // Laurel, thuja, privet and wild hedges differ in green, and each keeps its own along its length.
    vec3 c = mix(mix(vec3(0.225, 0.305, 0.125), vec3(0.315, 0.385, 0.165), smoothstep(0.25, 0.75, whole)), vec3(0.265, 0.315, 0.175), smoothstep(0.55, 0.9, soft(vPos.xz * 0.021 + 40.0)));
    vec3 above = fromAbove(vPos.xz); float bright = dot(above, vec3(0.3, 0.59, 0.11)), living = smoothstep(0.0, 0.05, above.g - max(above.r, above.b) + 0.03);
    c = mix(c, clamp(above * 0.95, vec3(0.10), vec3(0.46)), 0.38 * living);
    // The canopy of a wood is made of whole crowns, seen from far away too.
    float crown = soft3(vPos * vec3(0.24, 0.30, 0.24)), limb = soft3(vPos * 0.8 + 19.0), tallness = smoothstep(3.0, 5.0, vTall), wide2 = 1.0 - smoothstep(0.8, 3.5, px);
    if (tallness > 0.0) {
      // Someone under the trees looks between the trunks, below the lowest branches.
      if (uNearby > 0.5 && vUp < (0.36 + 0.26 * (soft3(vPos * 0.9) - 0.5) + 0.12 * (leaf - 0.5)) * (1.0 - smoothstep(60.0, 110.0, vDist))) discard;
      c = mix(c, mix(vec3(0.175, 0.245, 0.105), vec3(0.300, 0.350, 0.150), smoothstep(0.3, 0.7, crown)), tallness * 0.65);
      c *= mix(1.0, (0.66 + 0.68 * crown) * mix(1.0, 0.70 + 0.6 * limb, wide2), tallness);
      n = normalize(n + tallness * (vec3(crown, 0.5, soft3(vPos * vec3(0.24, 0.30, 0.24) + 41.0)) - 0.5) * 1.8 + tallness * wide2 * (vec3(limb, soft3(vPos * 0.8 + 61.0), soft3(vPos * 0.8 + 83.0)) - 0.5) * 1.6);
    }
    // Close by, real leaves with their own light and dark take over from the blurred ones.
    float real = 0.0;
    #ifdef MATTER
    float size = mix(0.95, 3.4, step(0.5, tallness)); real = 1.0 - smoothstep(0.021 * size, 0.063 * size, px);
    if (real > 0.0) {
      // Laid on along the nearest axis, because a hedge's rounded corners would smear them.
      vec3 a = abs(normalize(vN)), along = a.x > max(a.y, a.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), down = a.y > max(a.x, a.z) ? vec3(0.0, 0.0, 1.0) : vec3(0.0, -1.0, 0.0);
      vec2 m = vec2(dot(vPos, along), dot(vPos, down)); mtDx = vec2(dot(dFdx(vPos), along), dot(dFdx(vPos), down)); mtDy = vec2(dot(dFdy(vPos), along), dot(dFdy(vPos), down));
      vec3 t = matterOn(7.0, m, size); float leaves = t.z; n = normalize(n + (along * t.x + down * t.y) * 1.3 * real); c *= mix(1.0, clamp(0.25 + 0.80 * leaves, 0.3, 1.7), real); fine *= 1.0 - 0.75 * real;
    }
    #endif
    c *= mix(1.0, 0.62 + 0.76 * clump, mid * (1.0 - 0.4 * real)) * mix(1.0, 0.62 + 0.76 * leaf, fine);
    n = normalize(n + (vec3(leaf, soft3(vPos * 17.0 + 11.0), soft3(vPos * 17.0 + 23.0)) - 0.5) * 1.5 * fine + (vec3(clump, soft3(vPos * 3.1 + 31.0), soft3(vPos * 3.1 + 53.0)) - 0.5) * 1.1 * mid);
    c = mix(c, vec3(0.90, 0.93, 0.97), clamp(uSnow, 0.0, 1.0) * smoothstep(0.2, 0.7, n.y));
    c = lightOn(c, n, 0.10) * mix(0.52, 1.06, smoothstep(0.0, 0.85, vUp));
    // Behind its twigs, a hedge is dark inside.
    if (uNearby > 0.5) c *= mix(0.55, 1.0, smoothstep(18.0, 40.0, vDist));
    gl_FragColor = vec4(haze(c, vDist, vPos), 1.0);
  }
`;

/** Leaves that stick out of a hedge near someone, and the plants of a field. Each is a crossed card or a small shape. aSpot: where it stands and its size. aOwn: how it turns, its seed, and its kind. */
export const sprigVertex = /* glsl */ `
  attribute vec4 aSpot; attribute vec3 aOwn; attribute vec4 aPart;
  uniform vec3 uEye; uniform float uReach; uniform float uTime;
  varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp; varying vec2 vUv2; varying vec3 vOwn2; varying float vPart;
  void main() {
    float left = 1.0 - smoothstep(0.72, 1.0, distance(aSpot.xyz, uEye) / uReach - 0.12 * fract(aOwn.y * 7.3)), c = cos(aOwn.x), s = sin(aOwn.x);
    vec3 p0 = position * aSpot.w * left, p = p0; vec3 n0 = normal;
    // Twigs on top of a hedge point up, and those on its sides hang out a little.
    if (aOwn.z < -0.5) { float up = aOwn.z < -1.5 ? 1.15 : 0.35 * (aOwn.y - 0.4), a = cos(up), b = sin(up); p = vec3(p0.x * a - p0.y * b, p0.x * b + p0.y * a, p0.z); n0 = vec3(normal.x * a - normal.y * b, normal.x * b + normal.y * a, normal.z); }
    vec3 q = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
    float bend = (aOwn.z < -0.5 ? position.x * position.x * 0.02 : position.y * position.y * 0.035) * aSpot.w;
    q.xz += bend * vec2(sin(uTime * 1.7 + aSpot.x * 0.6 + aOwn.y * 5.0), cos(uTime * 1.3 + aSpot.z * 0.6)) ;
    vPos = aSpot.xyz + q; vN = vec3(n0.x * c - n0.z * s, n0.y, n0.x * s + n0.z * c); vUp = position.y; vUv2 = aPart.xy; vPart = aPart.z; vOwn2 = aOwn;
    vec4 mv = viewMatrix * vec4(vPos, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }
`;
export const sprigFragment = /* glsl */ `
  ${head}
  varying vec2 vUv2; varying vec3 vOwn2; varying float vPart; uniform sampler2D uTwigs;
  ${names}
  void main() {
    vec3 n = normalize(vN); if (dot(n, cameraPosition - vPos) < 0.0) n = -n;
    float kind = vOwn2.z, seed = vOwn2.y, through = 0.18; vec3 c;
    if (kind < -0.5) {
      // Each stretch of hedge is one plant: privet, laurel or thuja.
      float plant = soft(vPos.xz * 0.045); vec2 cell = plant < 0.42 ? vec2(floor(seed * 1.99), 0.0) : plant < 0.62 ? vec2(2.0 + floor(seed * 1.99), 1.0) : vec2(2.0 + floor(seed * 1.99), 2.0);
      vec4 twig = texture2D(uTwigs, (cell + clamp(vUv2, 0.01, 0.99)) * 0.25); if (twig.a < 0.4) discard;
      vec3 above = fromAbove(vPos.xz); float living = smoothstep(0.0, 0.05, above.g - max(above.r, above.b) + 0.03);
      vec3 leaf = plant < 0.42 ? vec3(0.235, 0.300, 0.125) : plant < 0.62 ? vec3(0.185, 0.250, 0.105) : vec3(0.200, 0.250, 0.135);
      c = mix(leaf, clamp(above, vec3(0.12), vec3(0.46)), 0.25 * living) * (0.20 + 1.35 * dot(twig.rgb, vec3(0.333))) * (0.82 + 0.36 * seed) * mix(0.62, 1.1, smoothstep(0.1, 0.8, vUv2.x));
      n = normalize(n + (vec3(twig.r, twig.g, twig.b) - 0.5) * 0.8 + vec3(0.0, 0.45, 0.0)); through = 0.22;
    } else if (kind > 29.5) {
      c = mix(vec3(0.20, 0.17, 0.13), vec3(0.36, 0.32, 0.26), soft3(vec3(vPos.xz * 26.0, vPos.y * 3.0))) * mix(vec3(1.0), vec3(0.80, 0.95, 0.72), 0.6 * (1.0 - smoothstep(0.0, 0.25, vUp))); through = 0.0;
    } else if (isCrop(kind, 0.0) || isCrop(kind, 1.0) || isCrop(kind, 7.0) || isCrop(kind, 8.0)) {
      // Stalks: thin blades that lean apart, with ears on corn.
      bool corn = kind < 1.5; float many = corn ? 15.0 : 22.0, lean = (roll(vec2(floor(vUv2.x * many), seed * 91.0)) - 0.5) * (corn ? 1.6 : 9.0), x = vUv2.x * many + lean * vUv2.y * vUv2.y, col = floor(x), one = roll(vec2(col, seed * 57.0)), tall = 0.62 + 0.38 * one, y = vUv2.y / tall;
      if (y > 1.0 || col < 0.0 || col >= many) discard;
      float ear = corn ? smoothstep(0.80, 0.84, y) : one > 0.74 ? 0.75 * smoothstep(0.74, 0.86, y) : 0.0, wide = mix((corn ? 0.13 * (1.0 - 0.5 * y) : one > 0.74 ? 0.09 : 0.21 * (1.0 - y * y)), 0.27 * (1.0 - smoothstep(0.93, 1.0, y)), ear);
      if (abs(fract(x) - 0.5) > wide) discard;
      vec3 straw = isCrop(kind, 0.0) ? vec3(0.63, 0.53, 0.34) : isCrop(kind, 1.0) ? vec3(0.74, 0.64, 0.40) : isCrop(kind, 7.0) ? mix(vec3(0.27, 0.34, 0.15), vec3(0.38, 0.37, 0.21), step(0.80, one)) : mix(vec3(0.29, 0.33, 0.17), vec3(0.40, 0.37, 0.24), step(0.55, one));
      c = straw * (0.72 + 0.5 * one) * mix(0.55, 1.05, y) * mix(1.0, 1.1, ear);
      n = normalize(vec3(n.x, 0.9, n.z));
    } else {
      // Shapes made of real leaves. vPart: 0 stalk, 1 leaf, 2 petal, 3 the middle of a flower, 4 a tassel.
      vec3 green = isCrop(kind, 2.0) ? vec3(0.24, 0.34, 0.15) : isCrop(kind, 3.0) ? vec3(0.27, 0.35, 0.18) : isCrop(kind, 6.0) ? vec3(0.26, 0.34, 0.18) : vec3(0.25, 0.36, 0.17);
      c = vPart < 0.5 ? green * 1.12 : vPart < 1.5 ? green * (0.78 + 0.44 * fract(seed * 5.0 + vUp * 3.0)) : vPart < 2.5 ? vec3(0.84, 0.62, 0.12) : vPart < 3.5 ? vec3(0.27, 0.17, 0.07) : vec3(0.58, 0.52, 0.34);
      c *= mix(0.55, 1.05, smoothstep(0.0, 0.7, vUp)); through = vPart > 1.5 && vPart < 2.5 ? 0.35 : 0.2;
      n = normalize(n + vec3(0.0, 0.35, 0.0));
    }
    c = mix(c, vec3(0.90, 0.93, 0.97), clamp(uSnow, 0.0, 1.0) * 0.6);
    gl_FragColor = vec4(haze(lightOn(c, n, through), vDist, vPos), 1.0);
  }
`;

/** The top and the sides of a standing crop. aField: which crop, 0 at the ground and 1 at the top, then how high it stands. aRows: across the rows, and how far apart they are. */
export const cropVertex = /* glsl */ `
  attribute vec3 aField; attribute vec4 aRows;
  uniform vec3 uEye; uniform float uReach;
  varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp; varying float vKind; varying vec4 vRows; varying float vFlat;
  void main() {
    float left = 1.0 - smoothstep(0.8, 1.0, distance(position, uEye) / uReach);
    vec3 at = position + vec3(0.0, aField.y * aField.z * left, 0.0);
    vPos = at; vN = normal; vUp = aField.y; vKind = aField.x; vRows = aRows; vFlat = 1.0 - left;
    vec4 mv = viewMatrix * vec4(at, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }
`;
export const cropFragment = /* glsl */ `
  ${head}
  varying float vKind; varying vec4 vRows; varying float vFlat;
  uniform vec3 uEye; uniform float uNearby;
  ${names}
  void main() {
    // Beside someone the plants themselves stand here, so the surface opens up.
    float away = distance(vPos.xz, uEye.xz);
    if (isCrop(vKind, 9.0)) {
      // A row of vines keeps its mass there, with gaps between the leaves that show the sky.
      float open = 1.0 - smoothstep(12.0, 45.0, vDist); if (open > 0.0 && soft3(vPos * 8.5) * 0.7 + soft3(vPos * 21.0) * 0.3 < open * mix(0.40, 0.56, smoothstep(0.55, 1.0, abs(vUp - 0.45) * 2.0)) + 0.5 * (1.0 - smoothstep(6.0, 10.0, vDist))) discard;
    } else if (uNearby > 0.5 && away < uNearby * (0.5 + 0.42 * shred(vPos.xz * 9.0))) discard;
    vec3 n = normalize(vN); bool top = n.y > 0.5;
    float px = max(length(dFdx(vPos.xz)), length(dFdy(vPos.xz))), across = dot(vPos.xz, vRows.xy) - vRows.w, along = dot(vPos.xz, vec2(-vRows.y, vRows.x)), row = across / vRows.z;
    // The rows of a field, fading where a pixel is as wide as one. Tractors leave two bare tracks every 24 m.
    float fine = 1.0 - smoothstep(0.22, 0.6, px / vRows.z), crest = 0.5 + 0.5 * cos(row * 6.2832), near = 1.0 - smoothstep(0.05, 0.3, px), lane = abs(mod(across, 24.0) - 12.0), track = 1.0 - smoothstep(0.22, 0.34 + px, abs(lane - 0.9));
    float speck = roll(floor(vPos.xz * 8.0)), tuft = soft(vPos.xz * 5.0), patchy = soft(vPos.xz * 0.05), broad = soft(vPos.xz * 0.012 + 9.0);
    vec3 c, gap = vec3(0.34, 0.27, 0.18); float rows = 0.0;
    if (isCrop(vKind, 0.0)) { c = mix(vec3(0.60, 0.51, 0.33), vec3(0.67, 0.58, 0.40), patchy); rows = 0.12; }
    else if (isCrop(vKind, 1.0) || isCrop(vKind, 4.0)) { c = mix(vec3(0.68, 0.59, 0.37), vec3(0.74, 0.66, 0.45), patchy); rows = 0.25; track *= 0.6; }
    else if (isCrop(vKind, 2.0)) { c = mix(vec3(0.22, 0.31, 0.13), vec3(0.29, 0.37, 0.17), patchy); rows = 0.42; track = 0.0; gap = vec3(0.12, 0.17, 0.06); }
    else if (isCrop(vKind, 3.0)) {
      vec2 cell = floor(vec2(row, along / 0.45)), in2 = fract(vec2(row, along / 0.45)) - 0.5; float one = roll(cell), head = 1.0 - smoothstep(0.26, 0.32, length(in2 * vec2(vRows.z, 0.45) * 2.0 + 0.1 * (one - 0.5)));
      c = mix(vec3(0.27, 0.35, 0.16), vec3(0.32, 0.39, 0.19), patchy); float seen = top ? mix(0.30, head, fine * near) : 0.34 * smoothstep(0.75, 0.95, vUp);
      c = mix(c, vec3(0.76, 0.58, 0.16), seen * (0.75 + 0.25 * one)); rows = 0.35; track = 0.0; gap = vec3(0.15, 0.19, 0.08);
    }
    else if (isCrop(vKind, 5.0)) { c = mix(vec3(0.24, 0.35, 0.15), vec3(0.31, 0.41, 0.19), patchy); rows = 0.45; }
    else if (isCrop(vKind, 6.0)) { c = mix(vec3(0.25, 0.33, 0.16), vec3(0.31, 0.38, 0.20), patchy); rows = 0.42; track = 0.0; }
    else if (isCrop(vKind, 9.0)) { c = mix(vec3(0.23, 0.32, 0.14), vec3(0.30, 0.38, 0.18), patchy) * mix(1.0, 0.6 + 0.8 * soft3(vPos * 9.0), near); track = 0.0; n = normalize(n + (vec3(speck, tuft, soft3(vPos * 7.0)) - 0.5) * near); }
    else { c = mix(vec3(0.26, 0.38, 0.15), vec3(0.34, 0.43, 0.18), patchy); rows = 0.7; track = 0.0; }
    c *= mix(1.0, 0.80 + 0.4 * tuft, near) * mix(1.0, 0.86 + 0.28 * speck, near) * (0.93 + 0.14 * broad);
    // Seen from the air, no crop is even: thin spots, wetter hollows, and the passes of the seed drill.
    float uneven = 0.45 * soft(vPos.xz * 0.021 + 3.0) + 0.35 * soft(vPos.xz * 0.075 + 17.0) + 0.20 * soft(vPos.xz * 0.27), drill = soft(vec2(across * 0.34, along * 0.012)), pass = 1.0 - smoothstep(0.25, 0.7 + px, abs(mod(across, 12.0) - 6.0));
    c = mix(c, c * vec3(1.16, 1.06, 0.92), smoothstep(0.45, 0.72, uneven)) * (0.80 + 0.40 * uneven) * (0.92 + 0.16 * drill) * (1.0 - 0.09 * pass * (1.0 - smoothstep(0.5, 3.0, px)));
    if (top) { c = mix(c, gap, rows * mix(0.5, 1.0 - crest, fine)); c = mix(c, vec3(0.42, 0.34, 0.23), track * 0.6 * (1.0 - smoothstep(0.6, 2.0, px))); }
    else c *= mix(0.45, 1.0, vUp) * mix(1.0, 0.72 + 0.56 * roll(vec2(floor(along * 9.0 + across * 9.0), 3.0)), near);
    // The photo keeps the wet corners and thin spots that every real field has.
    vec3 above = fromAbove(vPos.xz); c *= clamp(0.72 + 0.62 * dot(above, vec3(0.3, 0.59, 0.11)), 0.72, 1.18);
    c = mix(c, vec3(0.90, 0.93, 0.97), clamp(uSnow, 0.0, 1.0) * 0.8);
    c = lightOn(c, n, 0.12);
    // Far away the photo itself takes over.
    float gone = smoothstep(0.35, 0.95, vFlat);
    if (gone > 0.98) discard;
    c = mix(c, lightOn(above * 0.9, vec3(0.0, 1.0, 0.0), 0.0), gone);
    gl_FragColor = vec4(haze(c, vDist, vPos), 1.0);
  }
`;

/** Poles, crossarms, cabins and pylons. aStuff: what it is made of. */
export const poleVertex = /* glsl */ `
  attribute float aStuff;
  #ifdef MANY
  attribute vec2 aSeed;
  #endif
  varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp; varying float vStuff; varying float vSeed;
  void main() {
    #ifdef MANY
    vec4 at = instanceMatrix * vec4(position, 1.0); vN = mat3(instanceMatrix) * normal; vSeed = aSeed.x;
    #else
    vec4 at = vec4(position, 1.0); vN = normal; vSeed = 0.5;
    #endif
    vPos = at.xyz; vUp = position.y; vStuff = aStuff;
    vec4 mv = viewMatrix * at; vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }
`;
export const poleFragment = /* glsl */ `
  ${head}
  varying float vStuff; varying float vSeed;
  void main() {
    vec3 n = normalize(vN), c; float px = max(length(dFdx(vPos)), length(dFdy(vPos))), near = 1.0 - smoothstep(0.01, 0.06, px), grain = soft3(vec3(vPos.xz * 40.0, vPos.y * 3.0)), stain = soft3(vPos * vec3(6.0, 0.7, 6.0));
    // Half of the poles are drawn as wood and half as concrete. The register doesn't say which.
    if (vStuff < 0.5) c = vSeed < 0.5 ? mix(vec3(0.30, 0.25, 0.19), vec3(0.42, 0.37, 0.30), mix(0.5, grain, near)) : mix(vec3(0.60, 0.59, 0.55), vec3(0.68, 0.66, 0.61), stain);
    else if (vStuff < 1.5) c = vec3(0.50, 0.52, 0.53) * (0.85 + 0.3 * stain);
    else if (vStuff < 2.5) c = vec3(0.32, 0.20, 0.13);
    else if (vStuff < 3.5) c = vec3(0.55, 0.57, 0.56) * (0.9 + 0.2 * stain);
    else if (vStuff < 4.5) c = mix(vec3(0.66, 0.62, 0.52), vec3(0.74, 0.70, 0.60), stain) * mix(1.0, 0.9 + 0.2 * grain, near);
    else if (vStuff < 5.5) c = vec3(0.24, 0.33, 0.25);
    else if (vStuff < 6.5) c = vec3(0.47, 0.42, 0.37);
    else if (vStuff < 7.5) c = mix(vec3(0.33, 0.29, 0.24), vec3(0.47, 0.43, 0.37), grain);
    else if (vStuff < 8.5) c = mix(vec3(0.62, 0.57, 0.48), vec3(0.73, 0.68, 0.59), soft(vPos.xz * 0.05)) * (0.86 + 0.22 * stain) * mix(1.0, 0.92 + 0.16 * soft3(vPos * 60.0), near);
    else if (vStuff < 9.5) c = mix(vec3(0.52, 0.50, 0.46), vec3(0.60, 0.57, 0.52), stain);
    else if (vStuff < 10.5) c = mix(vec3(0.74, 0.74, 0.72), vec3(0.79, 0.79, 0.77), stain) * (1.0 - 0.25 * near * step(0.92, fract(vPos.y * 9.0)));
    else if (vStuff > 11.5) c = vec3(0.025);
    else c = mix(vec3(0.19, 0.21, 0.23), vec3(0.24, 0.26, 0.28), stain) * (1.0 - 0.25 * near * step(0.92, fract(vPos.y * 9.0)));
    if (vStuff > 3.5 && vStuff < 4.5 || vStuff > 7.5 && vStuff < 8.5) c *= felt(0.0, 2.0, 1.0, n); else if (vStuff > 8.5 && vStuff < 9.5) c *= felt(2.0, 1.6, 1.0, n);
    c = lightOn(c, n, 0.0);
    gl_FragColor = vec4(haze(c, vDist, vPos), 1.0);
  }
`;

/** Streams as ribbons between their banks. aRun: how far across from -1 to 1, half the width, how far along, and 1 for a bed that is damp in summer. */
export const streamVertex = /* glsl */ `
  attribute vec4 aRun; varying vec4 vRun; varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp;
  void main() { vPos = position; vN = vec3(0.0, 1.0, 0.0); vRun = aRun; vUp = 0.0; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; mv.xyz *= 0.99; gl_Position = projectionMatrix * mv; }
`;
export const streamFragment = /* glsl */ `
  ${head}
  varying vec4 vRun; uniform float uTime;
  void main() {
    float px = max(length(dFdx(vPos.xz)), length(dFdy(vPos.xz))), near = 1.0 - smoothstep(0.02, 0.15, px), off = abs(vRun.x) * vRun.y, shore = vRun.y - off - 0.35 * soft(vPos.xz * 1.7) - 0.12 * soft(vPos.xz * 7.0);
    vec3 n = vec3(0.0, 1.0, 0.0), mud = mix(vec3(0.27, 0.22, 0.16), vec3(0.40, 0.34, 0.25), soft(vPos.xz * 0.8));
    // A bed that the register calls intermittent keeps a few puddles in July.
    float pool = vRun.w > 0.5 ? smoothstep(0.62, 0.70, soft(vec2(vRun.z * 0.11, 3.0)) + 0.25 * (soft(vPos.xz * 1.9) - 0.5)) * smoothstep(0.05, 0.25, shore) : smoothstep(0.0, 0.16, shore);
    vec3 bed = mix(mud, vec3(0.30, 0.34, 0.17), 0.7 * smoothstep(0.45, 0.7, soft(vPos.xz * 1.1 + 8.0))); bed *= felt(6.0, 2.0, 1.0, n) * mix(1.0, 0.72, pool);
    vec3 c = lightOn(bed, n, 0.0);
    if (pool > 0.0) {
      // Shallow brown water that mirrors the sky between the banks, with small ripples that run along with it.
      vec2 q = vPos.xz * 2.6; float t = uTime * 0.7, run = vRun.w > 0.5 ? 0.15 : 1.0;
      vec2 tip = (vec2(soft(q + t), soft(q + 31.0 - t)) - 0.5) * 0.22 + (vec2(soft(q * 3.1 - t * 1.7), soft(q * 3.1 + 17.0 + t * 1.4)) - 0.5) * 0.16;
      vec3 eye = normalize(cameraPosition - vPos), w = normalize(vec3(tip.x * near * run, 1.0, tip.y * near * run)), back = reflect(-eye, w); back.y = abs(back.y);
      float mirror = 0.10 + 0.90 * pow(1.0 - clamp(dot(eye, w), 0.0, 1.0), 4.0), sky = openness(vPos + vec3(0.0, 0.3, 0.0), n);
      vec3 deep = lightOn(mix(vec3(0.105, 0.125, 0.080), mud * 0.55, exp(-max(shore, 0.0) * 3.2)) * (0.86 + 0.28 * soft(vec2(vRun.x * 3.0, vRun.z * 0.5 - t * 0.5))), n, 0.0);
      vec3 water = mix(deep, mix(vec3(0.07, 0.10, 0.05), airAt(back), 0.25 + 0.75 * sky), mirror) + uGlare * pow(max(dot(back, normalize(uDisc)), 0.0), 220.0) * reached(vPos, n) * (1.0 - uStorm);
      c = mix(c, water, pool);
    }
    gl_FragColor = vec4(haze(c, vDist, vPos), 1.0);
  }
`;

/** Wires as thin ribbons that face the eye. A wire is far thinner than a pixel, so it is drawn a pixel wide and lets the rest through. aAlong: which way it runs, and which side this corner is on. */
export const wireVertex = /* glsl */ `
  attribute vec4 aAlong; attribute float aThick;
  uniform float uPixel;
  varying vec3 vPos; varying float vDist; varying float vThin; varying float vThick;
  void main() {
    vec3 eye = position - cameraPosition; float far = max(length(eye), 0.1), px = far * uPixel / projectionMatrix[1][1], wide = max(aThick, px * 1.15);
    vec3 side = cross(normalize(aAlong.xyz), eye / far); side /= max(length(side), 0.001);
    vPos = position + side * aAlong.w * wide * 0.5; vThin = min(1.0, aThick / wide); vThick = aThick;
    vec4 mv = viewMatrix * vec4(vPos, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
  }
`;
export const wireFragment = /* glsl */ `
  ${fog}
  varying vec3 vPos; varying float vDist; varying float vThin; varying float vThick;
  void main() {
    float reach = vThick > 0.032 ? 2600.0 : 750.0, seen = pow(vThin, 0.55) * (1.0 - smoothstep(reach * 0.5, reach, vDist));
    if (seen < 0.02) discard;
    gl_FragColor = vec4(haze(vec3(0.10, 0.10, 0.11) * (0.35 + 0.65 * uGround), vDist, vPos), seen);
  }
`;

/** The bare earth, straw or grass under a crop, where someone stands among its plants. */
export const soilVertex = /* glsl */ `
  attribute vec3 aField; attribute vec4 aRows;
  varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp; varying float vKind; varying vec4 vRows;
  void main() { vPos = position + vec3(0.0, aField.x > 23.5 ? 0.03 : aField.x > 20.5 ? 0.075 : aField.x > 19.5 ? 0.05 : abs(aField.x - 9.0) < 0.5 ? 0.035 - 0.45 : 0.035, 0.0); // The leaves of vines start 45 cm up, and their soil doesn't.
    vN = normal; vUp = aField.y; vKind = aField.x; vRows = aRows; vec4 mv = viewMatrix * vec4(vPos, 1.0); vDist = -mv.z;
    // The squares of a field are wider than those of the ground, so a small hump would show through. A bit nearer to the eye, the soil still covers the same spot of the picture.
    // Around someone's own feet it stays where it is, or it would cover their shoes.
    mv.xyz *= mix(0.997, aField.x < 19.5 ? 0.94 : 0.988, smoothstep(4.0, 22.0, vDist));
    gl_Position = projectionMatrix * mv;
  }
`;
export const soilFragment = /* glsl */ `
  ${head}
  varying float vKind; varying vec4 vRows; uniform vec3 uEye; uniform float uNearby;
  ${names}
  ${tunnelMask}
  void main() {
    openTunnels(vPos, 0.3);
    if (vN.y < 0.5 || uNearby < 0.5 || distance(vPos.xz, uEye.xz) > uNearby) discard;
    float px = max(length(dFdx(vPos.xz)), length(dFdy(vPos.xz))), near = 1.0 - smoothstep(0.01, 0.07, px), clod = soft(vPos.xz * 14.0), grit = soft(vPos.xz * 60.0), wide = soft(vPos.xz * 1.3), row = (dot(vPos.xz, vRows.xy) - vRows.w) / vRows.z;
    // A verge: short grass with bare spots, and its outer edge lost in what the photo shows.
    if (vKind > 24.5) {
      // A yard, in the color that the photo has there. vRows.x says how much of the ground around here is one.
      bool paved = vKind < 25.5, stone = !paved && vKind < 26.5;
      if (vRows.x < (paved ? 0.44 + 0.12 * soft(vPos.xz * 2.3) : 0.30 + 0.42 * mix(soft(vPos.xz * 2.7), clod, 0.4)) || distance(vPos.xz, uEye.xz) > uNearby * (0.80 + 0.3 * soft(vPos.xz * 0.5)) * (0.94 + 0.06 * shred(vPos.xz * 9.0))) discard;
      vec3 seen = calm(fromAbove(vPos.xz)), usual = paved ? mix(vec3(0.40, 0.395, 0.385), vec3(0.50, 0.49, 0.47), wide) : stone ? vec3(0.53, 0.50, 0.44) : vec3(0.47, 0.39, 0.29), n = normalize(vN);
      // Green on a hard floor is a tree above it or its light, so only how bright it is counts there.
      if (paved || stone) seen = mix(seen, usual * clamp(dot(seen, vec3(0.3, 0.59, 0.11)) / 0.40, 0.75, 1.15), smoothstep(0.0, 0.05, seen.g - max(seen.r, seen.b) + 0.01));
      vec3 y = mix(usual, seen, paved ? 0.6 : 0.5);
      float pebble = shred(vPos.xz * 29.0) * 0.5 + grit * 0.5;
      if (paved) {
        y *= felt(1.0, 3.2, 1.0, n) * (0.93 + 0.14 * soft(vPos.xz * 0.35));
        // Fine cracks and older patches, as on every yard. Weeds grow at its edge.
        float crack = abs(soft(vPos.xz * 0.55) + 0.10 * (soft(vPos.xz * 5.0) - 0.5) + 0.05 * (soft(vPos.xz * 17.0) - 0.5) - 0.5); y *= 1.0 - 0.26 * near * (1.0 - smoothstep(0.0015, 0.007, crack)) * smoothstep(0.45, 0.6, soft(vPos.xz * 0.21 + 4.0));
        y = mix(y, vec3(0.30, 0.34, 0.18), (1.0 - smoothstep(0.50, 0.80, vRows.x)) * smoothstep(0.45, 0.62, clod) * 0.7);
      } else { y *= mix(1.0, 0.72 + 0.56 * mix(clod, pebble, 0.6), near) * (stone ? felt(4.0, 2.2, 1.0, n) : felt(6.0, 2.4, 0.8, n)); y = mix(y, vec3(0.33, 0.36, 0.20), smoothstep(0.62, 0.78, soft(vPos.xz * 0.6 + 2.0)) * smoothstep(0.4, 0.6, clod) * 0.6); }
      gl_FragColor = vec4(haze(lightOn(y, n, 0.0), vDist, vPos), 1.0); return;
    }
    if (vKind > 23.5) {
      // Where the photos see grass. vRows.x says how much of the ground around here is.
      if (vRows.x < 0.30 + 0.42 * mix(soft(vPos.xz * 3.1), clod, 0.5) || distance(vPos.xz, uEye.xz) > uNearby * (0.72 + 0.5 * soft(vPos.xz * 0.6)) * (0.9 + 0.1 * shred(vPos.xz * 9.0))) discard;
      vec3 seen = fromAbove(vPos.xz); float dry = clamp(0.5 + 5.0 * (seen.r - seen.g), 0.0, 1.0) * 0.6 + 0.4 * smoothstep(0.35, 0.7, soft(vPos.xz * 0.7)), blade = blades(vPos.xz);
      vec3 g = mix(vec3(0.255, 0.315, 0.150), vec3(0.43, 0.41, 0.26), dry * 0.85) * (0.80 + 0.5 * dot(seen, vec3(0.3, 0.59, 0.11)));
      // Under trees lie dead leaves, with moss and a few green spots.
      vec3 litter = mix(vec3(0.25, 0.19, 0.12), vec3(0.42, 0.32, 0.20), 0.5 * soft(vPos.xz * 23.0) + 0.5 * shred(vPos.xz * 31.0 + clod * 2.0));
      g = mix(g, litter, smoothstep(0.25, 0.75, vRows.y + 0.7 * (soft(vPos.xz * 0.9) - 0.5)) * 0.92);
      g *= mix(1.0, 0.64 + 0.72 * mix(clod, blade, 0.6), near) * (0.90 + 0.20 * soft(vPos.xz * 2.1));
      vec3 n = normalize(vN); g *= vRows.y > 0.5 ? felt(7.0, 1.26, 1.0, n) : felt(3.0, 1.7, 1.0, n);
      gl_FragColor = vec4(haze(lightOn(g, n, 0.0), vDist, vPos), 1.0); return;
    }
    if (vKind > 20.5) {
      // A track. vRows.x is its width, and vRows.y how far across it this is.
      float off = abs(vRows.y), half_ = vRows.x * 0.5, ragged = 0.20 * soft(vPos.xz * 1.1) + 0.22 * soft(vPos.xz * 6.0);
      if (off > half_ + 0.3 - ragged || distance(vPos.xz, uEye.xz) > uNearby * (0.8 + 0.2 * shred(vPos.xz * 9.0))) discard;
      bool stone = vKind < 21.5, foot = vKind > 22.5; float pebble = shred(vPos.xz * 29.0) * 0.5 + grit * 0.5;
      vec3 t = stone ? mix(vec3(0.44, 0.41, 0.36), vec3(0.56, 0.53, 0.47), wide * 0.5 + pebble * 0.5) : mix(vec3(0.40, 0.33, 0.24), vec3(0.53, 0.45, 0.34), wide * 0.6 + clod * 0.4);
      float middle = foot ? 0.0 : (1.0 - smoothstep(0.18, 0.42, off + 0.2 * (clod - 0.5))) * smoothstep(0.35, 0.6, soft(vPos.xz * 0.5) + 0.2);
      t = mix(t, mix(vec3(0.29, 0.35, 0.16), vec3(0.44, 0.42, 0.25), clod), middle * (stone ? 0.6 : 0.85));
      t *= mix(1.0, 0.66 + 0.68 * mix(clod, pebble, 0.6), near) * (1.0 - 0.10 * (1.0 - smoothstep(0.1, 0.35, abs(off - 0.8))));
      vec3 n = normalize(vN); t *= stone ? felt(4.0, 2.2, 1.0, n) : felt(6.0, 2.4, 0.7, n);
      gl_FragColor = vec4(haze(lightOn(t, n, 0.0), vDist, vPos), 1.0); return;
    }
    if (vKind > 19.5) {
      if (vUp > 0.62 + 0.38 * shred(vPos.xz * 18.0) || vUp < 0.05 * shred(vPos.xz * 24.0 + 7.0)) discard;
      float dry = smoothstep(0.35, 0.75, soft(vPos.xz * 0.9)), blade = blades(vPos.xz);
      vec3 g = mix(vec3(0.255, 0.31, 0.150), vec3(0.43, 0.41, 0.26), dry); g = mix(vec3(0.40, 0.35, 0.27), g, smoothstep(0.02, 0.22, vUp + 0.12 * (clod - 0.5)));
      vec3 n = normalize(vN); g *= mix(1.0, 0.70 + 0.60 * mix(clod, blade, 0.6), near) * felt(3.0, 1.7, 1.0, n);
      gl_FragColor = vec4(haze(lightOn(g, n, 0.0), vDist, vPos), 1.0); return;
    }
    vec3 c = mix(vec3(0.37, 0.30, 0.22), vec3(0.50, 0.42, 0.32), wide * 0.6 + clod * 0.4);
    bool vine = isCrop(vKind, 9.0); if (vine) c = mix(c, mix(vec3(0.30, 0.36, 0.18), vec3(0.45, 0.44, 0.26), clod), smoothstep(0.20, 0.32, abs(fract(row + 0.5) - 0.5)) * 0.8);
    if (isCrop(vKind, 1.0) || isCrop(vKind, 4.0)) c = mix(c, vec3(0.64, 0.56, 0.38), 0.55 + 0.3 * grit);
    c *= mix(1.0, 0.7 + 0.6 * mix(clod, grit, 0.5), near);
    vec3 n = normalize(vN); c *= felt(6.0, 2.0, 1.0, n);
    gl_FragColor = vec4(haze(lightOn(c, n, 0.0) * 0.85, vDist, vPos), 1.0);
  }
`;

/** Wire mesh, bars and pasture wires, drawn on a flat sheet. aSheet: how far along it, how high, what it is, and how high the sheet is. */
export const meshVertex = /* glsl */ `
  attribute vec4 aSheet; varying vec4 vSheet; varying vec3 vPos; varying vec3 vN; varying float vDist; varying float vUp;
  void main() { vPos = position; vN = normal; vSheet = aSheet; vUp = aSheet.y; vec4 mv = viewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }
`;
export const meshFragment = /* glsl */ `
  ${head}
  varying vec4 vSheet;
  // How much of a pixel lines at this distance from each other cover, so that they turn into a veil far away.
  float bars(float at, float gap, float thick) { float px = max(fwidth(at), 0.0001), off = abs(fract(at / gap + 0.5) - 0.5) * gap; return mix(clamp((thick * 0.5 + px * 0.5 - off) / px, 0.0, 1.0) * min(1.0, thick / px + 0.15), thick / gap, smoothstep(0.35, 1.0, px / gap)); }
  void main() {
    float kind = vSheet.z, a; vec3 c;
    if (kind < 0.5) { a = max(bars(vSheet.x, 0.05, 0.0045), bars(vSheet.y, 0.10, 0.0045)); a = max(a, bars(vSheet.y - vSheet.w + 0.01, 9.0, 0.012)); c = roll(floor(vPos.xz / 25.0)) < 0.6 ? vec3(0.17, 0.27, 0.19) : vec3(0.42, 0.44, 0.44); }
    else if (kind < 1.5) { a = max(bars(vSheet.x, 0.115, 0.018), max(1.0 - step(0.045, vSheet.y), step(vSheet.w - 0.045, vSheet.y))); c = roll(floor(vPos.xz / 25.0) + 3.0) < 0.5 ? vec3(0.70, 0.70, 0.68) : vec3(0.16, 0.18, 0.19); }
    else { a = bars(vSheet.y - 0.05, vSheet.w / 3.0, 0.006); c = vec3(0.36, 0.36, 0.35); }
    a *= 1.0 - smoothstep(200.0, 400.0, vDist); if (a < 0.015) discard;
    gl_FragColor = vec4(haze(lightOn(c, normalize(vN), 0.1), vDist, vPos), a);
  }
`;
