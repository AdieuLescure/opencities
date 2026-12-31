import * as THREE from "three";

/** How far from its foot a street lamp still lights the ground, in meters. */
const REACH = 30;
/** How bright the ground is at a distance from the foot of an 8 m lamp. It falls with the square of the way to the light, and with the angle at which it meets the ground. */
export const poolAt = (away: number) => (away >= REACH ? 0 : (1 + (away * away) / 64) ** -1.5 * (1 - (away / REACH) ** 2));

/** The light of every lamp on the ground, drawn from above into one byte per spot. `half` is meters from the center to the edge. */
export function lampLight(lamps: readonly (readonly [x: number, y: number, z: number, ...rest: number[]])[], half: number, size: number) {
  const out = new Uint8Array(size * size), cell = (2 * half) / size, reach = Math.ceil(REACH / cell);
  for (const [x, , z] of lamps) {
    const i = Math.floor((x + half) / cell), j = Math.floor((z + half) / cell);
    for (let b = Math.max(0, j - reach); b <= Math.min(size - 1, j + reach); b++) for (let a = Math.max(0, i - reach); a <= Math.min(size - 1, i + reach); a++) {
      const k = b * size + a, much = poolAt(Math.hypot((a + 0.5) * cell - half - x, (b + 0.5) * cell - half - z));
      if (much > 0) out[k] = Math.min(255, out[k] + Math.round(much * 170));
    }
  }
  return out;
}

/** What the shaders need to find it. Until `fill` it is dark everywhere. */
export function lampUniforms() {
  const none = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat), uniforms = { uLit: { value: none as THREE.Texture }, uLitHalf: { value: 1 } };
  none.needsUpdate = true;
  let made: THREE.DataTexture | null = null;
  return {
    uniforms,
    fill(lamps: Parameters<typeof lampLight>[0], half: number, size: number) {
      made?.dispose();
      made = new THREE.DataTexture(lampLight(lamps, half, size), size, size, THREE.RedFormat);
      made.magFilter = THREE.LinearFilter; made.minFilter = THREE.LinearMipmapLinearFilter; made.generateMipmaps = true; made.unpackAlignment = 1; made.needsUpdate = true;
      uniforms.uLit.value = made; uniforms.uLitHalf.value = half;
    },
    dispose() { made?.dispose(); none.dispose(); },
  };
}

/** `lamplit(at)`: how much lamplight falls there, from 0 to 1.5. Only the ground needs it after dark, so by day the picture isn't read. */
export const lampGlsl = /* glsl */ `
  uniform sampler2D uLit; uniform float uLitHalf;
  float lamplit(vec2 at) { return uNight > 0.01 ? textureLod(uLit, at / (2.0 * uLitHalf) + 0.5, 0.0).r * 1.5 : 0.0; }
`;
