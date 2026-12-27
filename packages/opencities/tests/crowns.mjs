// node --experimental-strip-types packages/opencities/tests/crowns.mjs
// Surface lighting adapted from Jetpack City, Copyright (c) 2026 dannomayernotabot, MIT (see DATA-LICENSE.md).
// The same tree at each level. Count leaves inside the plain crown, not inside a box or just where the twigs reached.
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import * as THREE from "three";
import { treeGeometry } from "../src/engine/detail.ts";
import { leafy, variantOf } from "../src/engine/explore/leaves.ts";
import { levelsOf } from "../src/engine/explore/twigs.ts";
import { HOURS } from "../src/engine/light.ts";
import { BANYAN, LIVEOAK, OPEN, PALM, PARASOL, RED, ROUND, SHAPES, SLENDER, SPREADING, UMBRELLA } from "../src/engine/tree-shapes.mjs";

const { sun, beam } = HOURS.afternoon, light = new THREE.Vector3(...sun).normalize();
const sky = [166, 206, 238], mix = (a, b, t) => a + (b - a) * t;
const fract = (n) => n - Math.floor(n);
export async function sheet(small = false) {
  const load = (name) => sharp(fileURLToPath(new URL(`../../../site/public/drive/${name}${small ? "-small" : ""}.webp`, import.meta.url))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [color, normal, bark] = await Promise.all(["leaves", "leaves-n", "bark"].map(load));
  const size = color.info.width, part = bark.info.width;
  function mips(data, width) {
    const list = [{ data, width }];
    while (width > 1) {
      width /= 2;
      const small = new Uint8Array(width * width * 4), step = width * 8;
      for (let i = 0; i < small.length; i++) {
        const j = (i >> 2) * 8 + Math.floor(i / 4 / width) * step + i % 4;
        small[i] = Math.round((data[j] + data[j + 4] + data[j + step] + data[j + step + 4]) / 4);
      }
      list.push({ data: small, width });
      data = small;
    }
    return list;
  }
  return {
    color: await levelsOf(color.data, size), normal: mips(normal.data, size),
    bark: Array.from({ length: 8 }, (_, i) => mips(bark.data.subarray(i * part * part * 4, (i + 1) * part * part * 4), part)),
  };
}

/** Sample the same mip chain, including the colors that bleed out into the gaps. */
function sample({ data, width }, u, v, channel) {
  const x = u * width - 0.5, y = v * width - 0.5, i = Math.floor(x), j = Math.floor(y);
  const left = (i & (width - 1)) * 4 + channel, right = ((i + 1) & (width - 1)) * 4 + channel;
  const top = (j & (width - 1)) * width * 4, bottom = ((j + 1) & (width - 1)) * width * 4;
  return mix(mix(data[top + left], data[top + right], x - i), mix(data[bottom + left], data[bottom + right], x - i), y - j);
}

function texel(list, lod, u, v, k) {
  const l = Math.floor(lod);
  return mix(sample(list[l], u, v, k), sample(list[Math.min(l + 1, list.length - 1)], u, v, k), lod - l);
}

/** `green` before lighting in treeColor. */
function green(shape, seed) {
  const c = [0.22 + 0.12 * seed, 0.28 + 0.09 * seed, 0.15 + 0.06 * seed];
  if (shape === RED) return [0.27 + 0.09 * seed, 0.12 + 0.04 * seed, 0.14 + 0.04 * seed];
  if (shape === OPEN) return c.map((v, i) => mix(v, [0.37, 0.42, 0.34][i], 0.75));
  const tint = [null, null, [0.72, 0.84, 0.92], [1.02, 1.08, 0.88], [0.70, 0.82, 0.80], [1.22, 1.20, 1.02], [1.20, 1.16, 0.96], [0.74, 0.92, 0.72], [1.20, 1.28, 0.88], null, null, [1.09, 1.23, 0.89], [0.65, 0.83, 0.78], [0.78, 0.99, 0.78], [0.76, 0.85, 0.73]][shape];
  return tint ? c.map((v, i) => v * tint[i]) : c;
}

function wood(shape) {
  if (shape === PALM) return [0.45, 0.4, 0.33];
  if (shape === SLENDER) return [0.68, 0.67, 0.64];
  if (shape === SPREADING) return [0.55, 0.53, 0.42];
  if (shape === OPEN) return [0.70, 0.64, 0.56];
  if (shape === PARASOL) return [0.42, 0.29, 0.22];
  if (shape === BANYAN) return [0.49, 0.44, 0.38];
  return [0.34, 0.29, 0.24];
}

export function compare(shape, levels, seed = 0.137, tall = 12, size = 320, distance = 15, level = 0) {
  const angle = seed * 43, wide = 0.85 + 0.4 * (seed * 17.3 % 1), color = green(shape, seed * 91.7 % 1);
  const camera = new THREE.PerspectiveCamera(), bark = wood(shape);
  camera.position.set(0, 1.65, distance);
  const across = THREE.MathUtils.smoothstep(camera.position.length(), 15, 42);
  camera.lookAt(0, distance === 6 && (shape === PALM || shape === PARASOL) ? tall * 0.72 : tall / 2, 0);
  camera.updateMatrixWorld();
  const scale = distance === 6 ? size * 0.86 : size * (distance >= 30 ? 2.2 : 1) / (tall / 12) / (shape === UMBRELLA || shape === LIVEOAK ? 2.25 : shape === BANYAN ? 1.65 : 1.06);
  const draw = (g, cards) => {
    const { position, normal, aLeaf, aOffset, aBough, uv } = g.attributes, index = g.index?.array;
    const pixels = new Uint8ClampedArray(size * size * 3), depth = new Float32Array(size * size), leaves = new Float32Array(size * size);
    for (let i = 0; i < pixels.length; i += 3) pixels.set(sky, i);
    const points = Array.from({ length: position.count }, (_, i) => {
      const p = new THREE.Vector3().fromBufferAttribute(position, i), n = new THREE.Vector3().fromBufferAttribute(normal, i);
      const off = cards ? new THREE.Vector3().fromBufferAttribute(aOffset, i) : new THREE.Vector3();
      if (cards && aLeaf.getX(i) && (shape === UMBRELLA || shape === LIVEOAK || shape === BANYAN)) {
        n.y += level ? -(1 - across) * 0.29 : across * (shape === UMBRELLA ? 0.2 : 0.32);
        n.normalize();
      }
      p.add(off).multiply(new THREE.Vector3(wide, 1, wide)).multiplyScalar(tall);
      p.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -angle);
      n.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -angle);
      const up = p.y / tall, q = p.clone().applyMatrix4(camera.matrixWorldInverse);
      const w = -1 / q.z;
      return { x: size / 2 + q.x * w * scale, y: size / 2 - q.y * w * scale, w, n, up, p, u: cards ? uv.getX(i) : 0, v: cards ? uv.getY(i) : 0,
        leaf: aLeaf.getX(i), light: aBough?.getX(i), beat: aBough?.getZ(i), layer: aBough?.getW(i) };
    });
    const n = new THREE.Vector3(), eye = new THREE.Vector3(), half = new THREE.Vector3(), along = new THREE.Vector3(), up = new THREE.Vector3(), face = new THREE.Vector3();
    const tint = [1, 1, 1];
    for (let f = 0; f < (index?.length ?? points.length); f += 3) {
      const a = points[index ? index[f] : f], b = points[index ? index[f + 1] : f + 1], c = points[index ? index[f + 2] : f + 2];
      const bx = b.x - a.x, by = b.y - a.y, cx = c.x - a.x, cy = c.y - a.y, det = bx * cy - cx * by;
      if (Math.abs(det) < 1e-7 || a.w <= 0 || b.w <= 0 || c.w <= 0) continue;
      const minX = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))), maxX = Math.min(size - 1, Math.floor(Math.max(a.x, b.x, c.x)));
      const minY = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))), maxY = Math.min(size - 1, Math.floor(Math.max(a.y, b.y, c.y)));
      const paint = a.leaf ? color : bark;
      const base = a.leaf ? levels.color : levels.bark[a.layer], slopes = a.leaf ? levels.normal : levels.bark[a.layer + 4];
      if (cards) {
        const ab = b.p.clone().sub(a.p), ac = c.p.clone().sub(a.p);
        face.crossVectors(ab, ac).normalize();
        const turn = Math.sign((b.u - a.u) * (c.v - a.v) - (c.u - a.u) * (b.v - a.v));
        along.copy(ab).multiplyScalar(c.v - a.v).addScaledVector(ac, a.v - b.v).normalize().multiplyScalar(turn);
        up.copy(ab).multiplyScalar(c.u - a.u).addScaledVector(ac, a.u - b.u).normalize().multiplyScalar(turn);
      }
      const slopeScale = a.leaf ? (det < 0 ? 1.5 : -1.5) : 2.2;
      const step = (key, x, y) => ((b[key] * b.w - a[key] * a.w) * x - (c[key] * c.w - a[key] * a.w) * y) / det;
      const wx = ((b.w - a.w) * cy - (c.w - a.w) * by) / det, wy = ((c.w - a.w) * bx - (b.w - a.w) * cx) / det;
      const ux = step("u", cy, by), uy = step("u", -cx, -bx), vx = step("v", cy, by), vy = step("v", -cx, -bx);
      for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
        const i = y * size + x, s = ((x - a.x) * cy - (y - a.y) * cx) / det, t = ((y - a.y) * bx - (x - a.x) * by) / det;
        if (s < 0 || t < 0 || s + t > 1) continue;
        const w = a.w * (1 - s - t) + b.w * s + c.w * t;
        if (w <= depth[i]) continue;
        const l = (1 - s - t) * a.w / w, m = s * b.w / w, r = t * c.w / w;
        n.copy(a.n).multiplyScalar(l).addScaledVector(b.n, m).addScaledVector(c.n, r).normalize();
        let through = 0;
        if (cards) {
          const u = a.u * l + b.u * m + c.u * r, v = a.v * l + b.v * m + c.v * r;
          const step = Math.max(Math.hypot(ux - u * wx, vx - v * wx), Math.hypot(uy - u * wy, vy - v * wy)) / w;
          const lod = Math.min(base.length - (a.leaf ? 6 : 1), Math.max(0, Math.log2(base[0].width * step)));
          if (a.leaf) {
            eye.set(size / 2 - x, y - size / 2, scale).normalize().applyQuaternion(camera.quaternion);
            if (texel(base, lod, u, v, 3) * THREE.MathUtils.smoothstep(Math.abs(face.dot(eye)), 0.025, 0.14) < 127.5) continue;
          }
          const slope = (k) => texel(slopes, lod, u, v, k) / 255;
          n.addScaledVector(along, (slope(0) - 0.502) * slopeScale).addScaledVector(up, (slope(1) - 0.502) * slopeScale).normalize();
          const open = l * a.light + m * b.light + r * c.light, thin = slope(2);
          const warmth = fract(a.beat * 7.7) * 0.65 + THREE.MathUtils.clamp(open - 0.45, 0, 1) * 0.35;
          for (let k = 0; k < 3; k++) {
            const tone = mix([0.89, 0.95, 1.1][k], [1.11, 1.05, 0.9][k], warmth);
            tint[k] = texel(base, lod, u, v, k) / 144 * (a.leaf ? tone * open * (0.9 + 0.2 * fract(a.beat * 23.1)) : 0.77 + 0.46 * thin);
          }
          if (a.leaf) {
            through = 0.72 * thin * open * Math.max(0, -eye.dot(light)) ** 3;
            if (shape === BANYAN) through += 0.16 * Math.max(0, n.dot(half.copy(light).add(eye).normalize())) ** 16;
          }
        }
        depth[i] = w;
        leaves[i] = a.leaf ? tint[1] : 0;
        // Clear afternoon, with the shader's clump noise at its mean.
        const sun = (Math.max(n.dot(light) * 0.75 + 0.25, 0) + through) * 0.72, rise = 0.62 + 0.43 * THREE.MathUtils.smoothstep(a.up * l + b.up * m + c.up * r, 0.25, 0.85);
        for (let k = 0; k < 3; k++) pixels[i * 3 + k] = 255 * paint[k] * tint[k] * rise * ([0.57, 0.61, 0.685][k] + (k === 2 ? 0.065 : 0.07) * n.y + beam[k] * sun);
      }
    }
    g.dispose();
    return { pixels, leaves, triangles: (index?.length ?? points.length) / 3 };
  };
  const plain = draw(treeGeometry(true, shape || ROUND), false), near = draw(leafy(shape, level ? 0 : variantOf(shape || ROUND, seed), level), true);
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
  return { plain: plain.pixels, near: near.pixels, triangles: near.triangles, share: hits / crown, gain: gain / total, lit: nearRGB.map((v, i) => v / total / (plainRGB[i] / crown)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const levels = await sheet(), size = 420, width = size * 8, height = (size + 38) * 8, tiles = [];
  for (const [i, name] of SHAPES.entries()) {
    const seed = i === ROUND ? 0.135 : 0.137;
    const { plain, near, share, gain, lit, triangles } = compare(i, levels, seed, 12, size);
    const close = compare(i, levels, seed, 12, size, 6);
    const label = `${name}   ${triangles} triangles    15 m: plain / leafy ${(100 * share).toFixed(1)}%    6 m: plain / leafy ${(100 * close.share).toFixed(1)}%    ${(100 * gain).toFixed(1)}% of base color`;
    console.log(label, "  lit RGB ratios:", lit.map((n) => n.toFixed(3)).join(" "));
    const left = (i % 2) * size * 4, top = Math.floor(i / 2) * (size + 38);
    tiles.push({ input: Buffer.from(`<svg width="${size * 4}" height="38"><text x="14" y="26" fill="white" font-family="sans-serif" font-size="20">${label}</text></svg>`), left, top });
    for (const [j, pixels] of [plain, near, close.plain, close.near].entries()) tiles.push({ input: Buffer.from(pixels), raw: { width: size, height: size, channels: 3 }, top: top + 38, left: left + j * size });
  }
  mkdirSync(".cache", { recursive: true });
  await sharp({ create: { width, height, channels: 3, background: "#203340" } }).composite(tiles).png().toFile(".cache/crowns.png");
  await street(levels);
}

export async function street(levels) {
  const size = 240, width = size * 12, height = SHAPES.length * (size + 26), tiles = [];
  for (const [shape, name] of SHAPES.entries()) {
    const top = shape * (size + 26), seed = shape === ROUND ? 0.135 : 0.137;
    for (const [i, distance] of [30, 60, 120].entries()) {
      const views = [0, 1, 2].map((level) => compare(shape, levels, seed, 12, size, distance, level));
      const shares = views.map((v) => (100 * v.share).toFixed(1)).join(" / ");
      const label = `${name}    ${distance} m     plain / full / half / few     ${shares}%`;
      console.log(label, " triangles", views.map((v) => v.triangles).join("/"), "lit", views.map((v) => v.lit[1].toFixed(2)).join("/"));
      const left = i * size * 4;
      tiles.push({ input: Buffer.from(`<svg width="${size * 4}" height="26"><text x="10" y="19" fill="white" font-family="sans-serif" font-size="16">${label}</text></svg>`), left, top });
      for (const [j, pixels] of [views[0].plain, ...views.map((v) => v.near)].entries()) {
        tiles.push({ input: Buffer.from(pixels), raw: { width: size, height: size, channels: 3 }, top: top + 26, left: left + j * size });
      }
    }
  }
  await sharp({ create: { width, height, channels: 3, background: "#203340" } }).composite(tiles).png().toFile(".cache/middle.png");
}
