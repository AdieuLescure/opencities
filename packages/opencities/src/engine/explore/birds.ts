import * as THREE from "three";

/** How many fly together, and how far from whoever explores a flock may be before another one is closer, in meters. */
const FLOCK = 16, AWAY = 230;
/** How many are in the air: none after dark, and few in the rain. */
export const flyingOf = (night: number, wet: number) => (night > 0.5 ? 0 : Math.round(FLOCK * (1 - night) * (1 - 0.8 * Math.min(1, wet))));

/** A flock that circles over the roofs and trees. Its birds are small and dark, of no particular kind, and are a guess. They are drawn at once, and the graphics card moves them. */
export function birdsOf(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>, ground: (x: number, z: number) => number, random: () => number = Math.random) {
  const g = new THREE.InstancedBufferGeometry(), own = new THREE.InstancedBufferAttribute(new Float32Array(FLOCK * 4).map(() => random()), 4), clock = { value: 0 }, home = { value: new THREE.Vector3(0, -1e4, 0) };
  // Beak, tail and two wings with a joint. x counts how far out on a wing a corner lies.
  const P = [0, 0, 0.17, 0.035, 0.01, 0, 0, 0, -0.2, 0, 0, 0.17, 0, 0, -0.2, -0.035, 0.01, 0, 0, 0, 0.17, 0, -0.045, 0, 0.035, 0.01, 0, 0, 0, 0.17, -0.035, 0.01, 0, 0, -0.045, 0, 0, 0, -0.2, 0.035, 0.01, 0, 0, -0.045, 0, 0, 0, -0.2, 0, -0.045, 0, -0.035, 0.01, 0];
  for (const s of [1, -1]) P.push(s * 0.02, 0, 0.08, s * 0.17, 0, 0.09, s * 0.02, 0, -0.07, s * 0.17, 0, 0.09, s * 0.17, 0, -0.05, s * 0.02, 0, -0.07, s * 0.17, 0, 0.09, s * 0.36, 0, -0.06, s * 0.17, 0, -0.05);
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aOwn", own);
  const paint = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...uniforms, uClock: clock, uHome: home },
    vertexShader: /* glsl */ `
      attribute vec4 aOwn; uniform float uClock; uniform vec3 uHome; varying float vDist, vUp;
      // They all follow one winding way, each a little to the side and a little late.
      vec3 way(float t) { return vec3(34.0 * sin(t * 0.23) + 13.0 * sin(t * 0.41 + 1.3), 5.0 * sin(t * 0.17) + 1.6 * sin(t * 0.9), 30.0 * cos(t * 0.19) + 11.0 * cos(t * 0.47)); }
      void main() {
        float t = uClock - aOwn.x * 1.1, d = 0.12;
        vec3 off = (aOwn.yzw - 0.5) * vec3(13.0, 5.0, 13.0) + vec3(sin(uClock * 0.7 + aOwn.y * 40.0), sin(uClock * 0.9 + aOwn.z * 40.0) * 0.6, cos(uClock * 0.6 + aOwn.w * 40.0));
        vec3 a = way(t), b = way(t + d), z = normalize(b - a), x = normalize(cross(vec3(0.0, 1.0, 0.0), z)), y = cross(z, x);
        // A bend leans them over.
        vec3 turn = way(t + d * 4.0) - 2.0 * way(t + d * 2.0) + a; float lean = clamp(-dot(turn, x) * 14.0, -0.8, 0.8);
        vec3 x2 = x * cos(lean) + y * sin(lean); y = y * cos(lean) - x * sin(lean); x = x2;
        // They beat their wings, and glide now and then.
        float beats = smoothstep(-0.35, 0.1, sin(uClock * 0.8 + aOwn.y * 20.0)), flap = sin(uClock * (19.0 + 5.0 * aOwn.z) + aOwn.w * 30.0) * 0.75 * beats + 0.12, out_ = abs(position.x);
        vec3 p = position; float tip = max(0.0, out_ - 0.17);
        p.y += min(out_, 0.17) * sin(flap) + tip * sin(flap * 1.5 - 0.15); p.x *= cos(flap * 0.8);
        vUp = p.y; vec3 at = uHome + off + a + (x * p.x + y * p.y + z * p.z) * (0.85 + 0.3 * aOwn.z);
        vec4 mv = modelViewMatrix * vec4(at, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: "uniform vec3 uShade, uHorizon; uniform float uFar; varying float vDist, vUp; void main() { gl_FragColor = vec4(mix(vec3(0.13, 0.13, 0.15) * uShade * (1.0 + vUp), uHorizon, smoothstep(60.0, 320.0, vDist) * 0.7), 1.0); }",
  }), mesh = new THREE.Mesh(g, paint);
  mesh.frustumCulled = false; mesh.renderOrder = 12; mesh.visible = false; g.instanceCount = 0; scene.add(mesh);
  return {
    mesh, home: home.value,
    follow(x: number, z: number, dt: number, air: { night: number; rain: number; snow: number }) {
      clock.value += dt;
      if (Math.hypot(home.value.x - x, home.value.z - z) > AWAY) { const a = random() * 2 * Math.PI, r = 45 + random() * 45, hx = x + Math.cos(a) * r, hz = z + Math.sin(a) * r; home.value.set(hx, ground(hx, hz) + 27, hz); }
      g.instanceCount = flyingOf(air.night, Math.max(air.rain, air.snow)); mesh.visible = g.instanceCount > 0;
    },
    dispose() { mesh.removeFromParent(); g.dispose(); paint.dispose(); },
  };
}
