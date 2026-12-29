import * as THREE from "three";

/** The layers of matter.webp, which builder/matter.mjs packs: render, asphalt, concrete, grass, gravel, canal tiles, tilled soil and dead leaves. */
const LAYERS = 8;

/** What surfaces feel like up close. The picture holds only slopes and shades of gray, so every wall, roof and field keeps its own color. */
export function matterOf(small: boolean, wake: () => void) {
  const none = new Uint8Array(LAYERS * 4).fill(128), blank = new THREE.DataArrayTexture(none, 1, 1, LAYERS), map = { value: blank as THREE.DataArrayTexture };
  blank.needsUpdate = true;
  let closed = false;
  const load = async () => {
    const image = await new THREE.ImageLoader().loadAsync("/drive/matter.webp"), side = image.width, size = small ? side / 2 : side, canvas = document.createElement("canvas");
    if (image.height !== side * LAYERS) throw new Error("Wrong size for matter");
    canvas.width = canvas.height = size;
    const brush = canvas.getContext("2d", { willReadFrequently: true }); if (!brush) throw new Error("Cannot read materials");
    const all = new Uint8Array(size * size * 4 * LAYERS);
    for (let k = 0; k < LAYERS; k++) {
      brush.drawImage(image, 0, side * k, side, side, 0, 0, size, size);
      all.set(brush.getImageData(0, 0, size, size).data, size * size * 4 * k);
      await new Promise((go) => setTimeout(go, 0));
      if (closed) return;
    }
    const t = new THREE.DataArrayTexture(all, size, size, LAYERS);
    Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
    map.value = t;
    wake();
  };
  void load().catch((e) => console.warn("Surfaces keep their drawn grain:", e));
  return { uniforms: { uMatter: map as THREE.IUniform }, dispose() { closed = true; map.value.dispose(); blank.dispose(); } };
}

/**
 * m: a spot on the surface in meters, right and down as in the picture. size: how many meters one picture covers.
 * The answer holds the slope toward the right and down, and the brightness, which is 1 on average. Farther away the slope and the shades even out by themselves.
 */
export const matter = /* glsl */ `
  // How much m changes from one pixel to the next, the way to the sun seen from the surface, and the slope of the ground here.
  vec2 mtDx = vec2(0.0), mtDy = vec2(0.0), mtSlope = vec2(0.0); vec3 mtSun = vec3(0.0, 0.0, 1.0);
  #ifdef MATTER
  uniform highp sampler2DArray uMatter;
  vec3 matterAt(float layer, vec2 uv, vec2 dx, vec2 dy) { vec3 s = textureGrad(uMatter, vec3(uv, layer), dx, dy).rgb; return vec3((s.x - 0.502) * 2.0, (0.502 - s.y) * 2.0, s.z * 1.992); }
  /** Two pictures, one of them turned, in patches that wander into each other, so nobody sees a repeat. */
  vec3 matterOn(float layer, vec2 m, float size) {
    const mat2 turn = mat2(0.819, 0.574, -0.574, 0.819);
    float k = smoothstep(0.40, 0.60, 0.5 + 0.5 * sin(m.x * 0.91 + 2.0 * sin(m.y * 0.63)) * sin(m.y * 0.77 + 1.7 * sin(m.x * 0.51))), wide = size * 1.23;
    vec3 a = matterAt(layer, m / size, mtDx / size, mtDy / size);
    if (k <= 0.0) return a;
    vec3 b = matterAt(layer, turn * m / wide + 0.37, turn * mtDx / wide, turn * mtDy / wide);
    b.xy = b.xy * turn;
    return mix(a, b, k);
  }
  #else
  vec3 matterAt(float layer, vec2 uv, vec2 dx, vec2 dy) { return vec3(0.0, 0.0, 1.0); }
  vec3 matterOn(float layer, vec2 m, float size) { return vec3(0.0, 0.0, 1.0); }
  #endif
  /** How much more or less sun the slope of level ground takes. */
  float sunOnSlope(float open) { return 1.0 + open * clamp(dot(mtSlope, uSun.xz) / max(uSun.y, 0.25) * 0.8, -0.5, 0.6); }
`;
