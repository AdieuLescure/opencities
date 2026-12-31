/** What the shaders read. Comes in place of the picture around the middle of the map. */
export const closeSun = /* glsl */ `
  uniform mat4 uCloseView; uniform mat4 uMidView; uniform vec4 uClose; uniform float uMidSlack; uniform vec2 uSunTiles; uniform sampler2D uOpenMap; uniform vec4 uOpenAt;
  /** How much sunlight passes at s, in one of the three places of the texture. Outer samples count by how far the spot sits into its pixel, so an edge is a smooth line. */
  float lit4(vec3 s, float place, float slack) {
    vec2 size = vec2(float(textureSize(uSunMap, 0).y)), at = s.xy * size - 0.5, f = fract(at), all = vec2(3.0, 1.0) * size; float open = 0.0;
    for (int i = -1; i <= 2; i++) for (int j = -1; j <= 2; j++) open += (i == -1 ? 1.0 - f.x : i == 2 ? f.x : 1.0) * (j == -1 ? 1.0 - f.y : j == 2 ? f.y : 1.0) * step(s.z - slack, texture2D(uSunMap, (floor(at) + 0.5 + vec2(float(i), float(j)) + vec2(place * size.x, 0.0)) / all).r);
    return open / 9.0;
  }
  /** 1 where the wide picture says all, 0 at its edge and past it. Under a low sun the ground also runs out of its depth, and what lies there isn't shaded. */
  float inMid(vec3 p) { vec3 s = abs((uMidView * vec4(p, 1.0)).xyz); return uClose.z * (1.0 - smoothstep(0.88, 0.985, max(max(s.x, s.y), s.z))); }
  float reached(vec3 p, vec3 n) {
    float slope = 1.0 + 2.0 * (1.0 - clamp(dot(n, uSun), 0.0, 1.0));
    vec3 a = (uCloseView * vec4(p + n * uClose.y * slope, 1.0)).xyz;
    float near = uClose.x * (1.0 - smoothstep(0.88, 0.985, max(abs(a.x), abs(a.y)))), far = 1.0;
    if (near < 1.0) {
      float mid = inMid(p); far = mid < 1.0 ? wide(p + n * 1.6) : 1.0;
      if (mid > 0.0) far = mix(far, lit4((uMidView * vec4(p + n * uClose.w * slope, 1.0)).xyz * 0.5 + 0.5, uSunTiles.y, uMidSlack), mid);
    }
    return near > 0.0 ? mix(far, lit4(a * 0.5 + 0.5, uSunTiles.x, 0.00002), near) : far;
  }
  /** How much of the sky a spot sees: 1 in the open, less beside a wall, under a tree or in a corner. */
  float openness(vec3 p, vec3 n) {
    vec2 at = (p.xz - uOpenAt.xy) / uOpenAt.z; float edge = 1.0 - smoothstep(0.80, 0.96, max(abs(at.x), abs(at.y)));
    if (edge <= 0.0) return 1.0;
    float high = p.y - uOpenAt.w, shut = 0.0, r = 0.35, pixel = 2.0 * uOpenAt.z / float(textureSize(uOpenMap, 0).x);
    for (int i = 0; i < 4; i++) {
      vec2 q = at + n.xz * r * 1.3 / uOpenAt.z;
      vec4 s = textureLod(uOpenMap, vec2(q.x, -q.y) * 0.5 + 0.5, max(0.0, log2(2.0 * r / pixel)));
      shut += (i < 1 ? 0.20 : i < 2 ? 0.26 : i < 3 ? 0.30 : 0.24) * s.g * smoothstep(0.05 * r, 1.3 * r, s.r / max(s.g, 0.001) - high);
      r *= 3.0;
    }
    return 1.0 - edge * shut;
  }
`;
