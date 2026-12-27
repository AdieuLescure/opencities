// node --experimental-strip-types packages/opencities/tests/crowns.mjs
// The same tree twice from the street. Count leaves inside the plain crown, not inside a box or just where the twigs reached.
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as THREE from "three";
import { treeGeometry } from "../src/engine/detail.ts";
import { leafy, TWIG_MEAN } from "../src/engine/explore/leaves.ts";
import { levelsOf } from "../src/engine/explore/twigs.ts";
import { HOURS } from "../src/engine/light.ts";
import { BANYAN, LIVEOAK, OPEN, RED, ROUND, SHAPES, UMBRELLA } from "../src/engine/tree-shapes.mjs";

const { sun, beam } = HOURS.afternoon, light = new THREE.Vector3(...sun).normalize();
const sky = [166, 206, 238], mix = (a, b, t) => a + (b - a) * t;
export async function sheet() {
  const path = fileURLToPath(new URL("../../../site/public/drive/leaves.webp", import.meta.url));
  const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true });
  return levelsOf(data, info.width);
}

/** Sample the same mip chain, including the colors that bleed out into the gaps. */
function sample({ data, width }, u, v, channel) {
  const x = u * width - 0.5, y = v * width - 0.5, i = Math.floor(x), j = Math.floor(y), k = (j * width + i) * 4 + channel, l = k + width * 4;
  return mix(mix(data[k], data[k + 4], x - i), mix(data[l], data[l + 4], x - i), y - j);
}

/** `green` before lighting in treeColor. */
function green(shape, seed) {
  const c = [0.22 + 0.12 * seed, 0.28 + 0.09 * seed, 0.15 + 0.06 * seed];
  if (shape === RED) return [0.27 + 0.09 * seed, 0.12 + 0.04 * seed, 0.14 + 0.04 * seed];
  if (shape === OPEN) return c.map((v, i) => mix(v, [0.37, 0.42, 0.34][i], 0.75));
  const tint = [null, null, [0.72, 0.84, 0.92], [1.02, 1.08, 0.88], [0.70, 0.82, 0.80], [1.22, 1.20, 1.02], [1.20, 1.16, 0.96], [0.74, 0.92, 0.72], [1.20, 1.28, 0.88], null, null, [1.09, 1.23, 0.89], [0.65, 0.83, 0.78], [0.78, 0.99, 0.78], [0.76, 0.85, 0.73]][shape];
  return tint ? c.map((v, i) => v * tint[i]) : c;
}

export function compare(shape, levels, seed = 0.137, tall = 12, size = 320) {
  const angle = seed * 43, wide = 0.85 + 0.4 * (seed * 17.3 % 1), color = green(shape, seed * 91.7 % 1);
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.65, 15);
  camera.lookAt(0, tall / 2, 0);
  camera.updateMatrixWorld();
  const scale = size / (tall / 12) / (shape === UMBRELLA || shape === LIVEOAK ? 2.25 : shape === BANYAN ? 1.65 : 1.06);
  const draw = (g, cards) => {
    const { position, normal, aLeaf, aOffset, uv } = g.attributes, index = g.index?.array;
    const pixels = new Uint8ClampedArray(size * size * 3), depth = new Float32Array(size * size), leaves = new Float32Array(size * size);
    for (let i = 0; i < pixels.length; i += 3) pixels.set(sky, i);
    const points = Array.from({ length: position.count }, (_, i) => {
      const p = new THREE.Vector3().fromBufferAttribute(position, i), n = new THREE.Vector3().fromBufferAttribute(normal, i);
      const off = cards ? new THREE.Vector3().fromBufferAttribute(aOffset, i) : new THREE.Vector3();
      p.add(off).multiply(new THREE.Vector3(wide, 1, wide)).multiplyScalar(tall);
      p.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -angle);
      n.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -angle);
      const up = p.y / tall;
      p.applyMatrix4(camera.matrixWorldInverse);
      const w = -1 / p.z;
      return { x: size / 2 + p.x * w * scale, y: size / 2 - p.y * w * scale, w, n, up, u: cards ? uv.getX(i) : 0, v: cards ? uv.getY(i) : 0, leaf: aLeaf.getX(i) };
    });
    const n = new THREE.Vector3(), eye = new THREE.Vector3(), half = new THREE.Vector3();
    for (let f = 0; f < (index?.length ?? points.length); f += 3) {
      const a = points[index ? index[f] : f], b = points[index ? index[f + 1] : f + 1], c = points[index ? index[f + 2] : f + 2];
      const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y, det = bx * cy - cx * by;
      if (Math.abs(det) < 1e-7) continue;
      const minX = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))), maxX = Math.min(size - 1, Math.floor(Math.max(a.x, b.x, c.x)));
      const minY = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))), maxY = Math.min(size - 1, Math.floor(Math.max(a.y, b.y, c.y)));
      const step = (x, y) => Math.hypot((b.u - a.u) * x - (c.u - a.u) * y, (b.v - a.v) * x - (c.v - a.v) * y) / Math.abs(det);
      const lod = Math.min(5, Math.max(0, Math.log2(1024 * Math.max(step(cy, by), step(cx, bx)))));
      const level = Math.floor(lod);
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const i = y * size + x, s = ((x - a.x) * cy - (y - a.y) * cx) / det, t = ((y - a.y) * bx - (x - a.x) * by) / det;
        if (s < 0 || t < 0 || s + t > 1) continue;
        const w = a.w * (1 - s - t) + b.w * s + c.w * t;
        if (w <= depth[i]) continue;
        const l = (1 - s - t) * a.w / w, m = s * b.w / w, r = t * c.w / w;
        let tint = 1;
        if (cards && a.leaf) {
          const u = a.u * l + b.u * m + c.u * r, v = a.v * l + b.v * m + c.v * r;
          const texel = (k) => mix(sample(levels[level], u, v, k), sample(levels[level + 1], u, v, k), lod - level);
          if (texel(3) < 127.5) continue;
          tint = texel(1) / TWIG_MEAN * a.leaf;
        }
        depth[i] = w;
        leaves[i] = a.leaf ? tint : 0;
        n.copy(a.n).multiplyScalar(l).addScaledVector(b.n, m).addScaledVector(c.n, r).normalize();
        // Clear afternoon, with the shader's clump noise at its mean.
        let through = 0;
        if (cards && a.leaf) {
          eye.set(size / 2 - x, y - size / 2, scale).normalize().applyQuaternion(camera.quaternion);
          through = 0.56 * a.leaf * Math.max(0, -eye.dot(light)) ** 3;
          if (shape === BANYAN) through += 0.16 * Math.max(0, n.dot(half.copy(light).add(eye).normalize())) ** 16;
        }
        const sun = (Math.max(n.dot(light) * 0.75 + 0.25, 0) + through) * 0.72, rise = 0.62 + 0.43 * THREE.MathUtils.smoothstep(a.up * l + b.up * m + c.up * r, 0.25, 0.85);
        const paint = a.leaf ? color : [0.34, 0.29, 0.24];
        for (let k = 0; k < 3; k++) pixels[i * 3 + k] = 255 * paint[k] * tint * rise * ([0.57, 0.61, 0.685][k] + 0.07 * n.y + beam[k] * sun);
      }
    }
    g.dispose();
    return { pixels, leaves };
  };
  const plain = draw(treeGeometry(true, shape || ROUND), false), near = draw(leafy(shape || ROUND), true);
  let crown = 0, hits = 0, total = 0, gain = 0;
  const plainRGB = [0, 0, 0], nearRGB = [0, 0, 0];
  for (let i = 0; i < plain.leaves.length; i++) {
    if (plain.leaves[i]) { crown++; if (near.leaves[i]) hits++; }
    if (near.leaves[i]) { total++; gain += near.leaves[i]; }
    for (let k = 0; k < 3; k++) {
      if (plain.leaves[i]) plainRGB[k] += plain.pixels[i * 3 + k];
      if (near.leaves[i]) nearRGB[k] += near.pixels[i * 3 + k];
    }
  }
  return { plain: plain.pixels, near: near.pixels, share: hits / crown, gain: gain / total, lit: nearRGB.map((v, i) => v / total / (plainRGB[i] / crown)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const levels = await sheet(), size = 420, width = size * 6, height = (size + 38) * 5, tiles = [];
  for (const [i, name] of SHAPES.entries()) {
    const { plain, near, share, gain, lit } = compare(i, levels, 0.137, 12, size);
    const label = `${name}     plain  /  leafy     ${(100 * share).toFixed(1)}% leaves     ${(100 * gain).toFixed(1)}% of base color`;
    console.log(label, "  lit RGB ratios:", lit.map((n) => n.toFixed(3)).join(" "));
    const left = (i % 3) * size * 2, top = Math.floor(i / 3) * (size + 38);
    tiles.push({ input: Buffer.from(`<svg width="${size * 2}" height="38"><text x="14" y="26" fill="white" font-family="sans-serif" font-size="20">${label}</text></svg>`), left, top });
    for (const [j, pixels] of [plain, near].entries()) tiles.push({ input: Buffer.from(pixels), raw: { width: size, height: size, channels: 3 }, top: top + 38, left: left + j * size });
  }
  mkdirSync(".cache", { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: "#203340" } }).composite(tiles).png().toFile(".cache/crowns.png");
}
