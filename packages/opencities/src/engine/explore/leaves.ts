// Twigs lit from the whole crown, after Jetpack Trees.
// Copyright (c) 2026 dannomayernotabot, MIT (see DATA-LICENSE.md).
import * as THREE from "three";
import type { buildCity } from "../build.ts";
import { CELL, crownOf, edgeOf, frondAt, tierOf, trunkOf } from "../detail.ts";
import { treeLight, treeTop } from "../shaders.ts";
import { BANYAN, COLUMN, CONE, LAYERED, LIVEOAK, OPEN, OVAL, PALM, PARASOL, RED, ROUND, SLENDER, SPREADING, UMBRELLA } from "../tree-shapes.mjs";
import { twigs } from "./twigs.ts";

type City = Awaited<ReturnType<typeof buildCity>>;
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
const REACH = 45, STEP = 2;
export const MOST = 40;
const V = THREE.Vector3;
export const TWIG_MEAN = 144;

/** Which pair of twigs in the picture, how many on each part of the crown and their reach as a share of the tree's height. */
const sprays: Record<number, number[]> = {
  [ROUND]: [0, 80, 0.079, 0.104], [SPREADING]: [0, 72, 0.079, 0.104], [OVAL]: [0, 80, 0.079, 0.104],
  [COLUMN]: [0, 85, 0.071, 0.082], [SLENDER]: [0, 39, 0.075, 0.089], [OPEN]: [1, 28, 0.075, 0.089],
  [LAYERED]: [2, 52, 0.082, 0.106], [UMBRELLA]: [2, 716, 0.098, 0.112], [PARASOL]: [3, 170, 0.079, 0.104],
  [BANYAN]: [4, 102, 0.106, 0.121], [LIVEOAK]: [5, 102, 0.108, 0.123], [RED]: [7, 85, 0.079, 0.104],
};

/** Wood and twigs in the same one-meter tree. The wind moves a twig about its middle. */
export function leafy(shape: number = ROUND) {
  const position: number[] = [], normal: number[] = [], offset: number[] = [], uv: number[] = [], leaf: number[] = [], faces: number[] = [];
  let seed = shape * 101 + 29;
  const pick = (a: number, b: number) => a + (b - a) * ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const wood = (a: THREE.Vector3, b: THREE.Vector3, foot: number, top: number, sides = 4) => {
    const way = b.clone().sub(a).normalize(), across = new V(-way.z, 0, way.x);
    if (across.lengthSq() < 0.0001) across.set(1, 0, 0);
    const start = leaf.length;
    across.normalize();
    for (let i = 0; i < sides; i++) {
      const n = across.clone().applyAxisAngle(way, i * 2 * Math.PI / sides);
      for (const p of [a, b]) {
        const r = p === a ? foot : top;
        position.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
        normal.push(n.x, n.y, n.z);
        offset.push(0, 0, 0); uv.push(0, 0); leaf.push(0);
      }
      const j = start + 2 * i, k = start + 2 * ((i + 1) % sides);
      faces.push(j, k, j + 1, k, k + 1, j + 1);
    }
  };
  const card = (p: THREE.Vector3, along: THREE.Vector3, side: THREE.Vector3, n: THREE.Vector3, kind: number, light: number) => {
    const first = leaf.length, tile = kind * 2 + Math.floor(pick(0, 2));
    for (const y of [-1, 1]) for (const x of [-1, 1]) {
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      offset.push((along.x * y + side.x * x) / 2, (along.y * y + side.y * x) / 2, (along.z * y + side.z * x) / 2);
      // One texel of clear space on each side at the smallest size we sample (eight across).
      uv.push((tile % 4 + 0.5 + x * 0.375) / 4, (Math.floor(tile / 4) + 0.5 - y * 0.375) / 4);
      leaf.push(light);
    }
    faces.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
  };

  const [fork, radius] = trunkOf(shape);
  wood(new V(0, -0.01, 0), new V(0, 0.08, 0), radius * 1.35, radius, 8);
  wood(new V(0, 0.08, 0), new V(0, fork, 0), radius, shape === CONE ? 0.002 : radius * 0.76, 8);
  if (shape === PALM) {
    for (let i = 0; i < 18; i++) for (let k = 0; k < 3; k++) {
      const a = new V().fromArray(frondAt(i, k)), b = new V().fromArray(frondAt(i, k + 1)), way = b.clone().sub(a).normalize();
      const side = new V(-way.z, 0, way.x).normalize().applyAxisAngle(way, pick(-0.21, 0.21));
      wood(a, b, 0.005 - k * 0.0014, 0.0036 - k * 0.0014, 3);
      for (let j = 0; j < 4; j++) {
        const t = (j + 0.5) / 4, p = a.clone().lerp(b, t), n = new V(p.x, p.y - 0.7, p.z).normalize();
        const width = 0.031 + 0.067 * Math.sin((k + t) * Math.PI / 3);
        card(p, way.clone().multiplyScalar(a.distanceTo(b) * 0.31), side.clone().multiplyScalar(width), n, 6, 1);
      }
    }
  } else if (shape === CONE) {
    for (let i = 0; i < 6; i++) {
      const [low, high, wide] = tierOf(i);
      for (let j = 0; j < 8; j++) {
        const a = i * 1.3 + j * Math.PI / 4, start = new V(0, high - 0.05, 0), tip = new V(wide * Math.cos(a), low - 0.02, wide * Math.sin(a));
        wood(start, tip, 0.005, 0.001, 3);
        for (let k = 0; k < 7; k++) {
          const t = Math.sqrt((k + pick(0.1, 0.9)) / 7), p = start.clone().lerp(tip, t).applyAxisAngle(new V(0, 1, 0), pick(-0.37, 0.37));
          const face = new V(p.x, wide * 0.4, p.z).normalize(), along = new V(face.x, pick(-2.4, -0.65), face.z).normalize();
          const side = new V(-face.z, 0, face.x).normalize().applyAxisAngle(along, pick(-0.63, 0.63));
          const n = new V(p.x, (p.y - 0.55) * 1.1, p.z).normalize().multiplyScalar(0.65).addScaledVector(face, 0.35).normalize();
          card(p, along.multiplyScalar(pick(0.076, 0.095)), side.multiplyScalar(pick(0.067, 0.084)), n, 3, 0.76 + t * 0.28);
        }
      }
    }
  } else {
    const [kind, count, short, long] = sprays[shape || ROUND];
    const roof = shape === UMBRELLA || shape === PARASOL, wideTree = shape === BANYAN || shape === LIVEOAK || shape === UMBRELLA;
    const lumps = crownOf(shape);
    if (shape === UMBRELLA) {
      // Four low forks carry the roof. Turn outward, then up, and stop short of the rim.
      for (let j = 0; j < 4; j++) {
        const a = j * Math.PI / 2 + pick(-0.25, 0.25);
        const at = (angle: number, reach: number, y: number) => new V(Math.cos(angle) * reach, y, Math.sin(angle) * reach);
        const start = new V(0, fork - j * 0.018, 0), knee = at(a - 0.22, 0.12, 0.34 + pick(-0.04, 0.04)), split = at(a, 0.27, pick(0.43, 0.5));
        wood(start, knee, 0.023, 0.018, 5);
        wood(knee, split, 0.018, 0.012);
        for (const s of [-1, 1]) {
          const bend = at(a + s * 0.26, 0.44, pick(0.51, 0.59));
          wood(split, bend, 0.01, 0.006);
          wood(bend, at(a + s * 0.43, 0.56, 0.71), 0.006, 0.001, 3);
        }
        wood(knee, at(a - 0.51, 0.17, 0.76), 0.012, 0.002, 3);
      }
    } else for (const [x, y, z, wide, high, k] of lumps) {
      const middle = new V(x, y, z), start = new V(0, fork - (shape >= UMBRELLA ? 0.015 * (k % 3) : pick(0, 0.06)), 0);
      const elbow = shape === LIVEOAK && k > 1 ? new V(x * 0.79, fork + 0.06, z * 0.79) : start.clone().lerp(middle, 0.48).add(new V(pick(-0.03, 0.03), shape === PARASOL ? 0 : -0.045, pick(-0.03, 0.03)));
      wood(start, elbow, radius * 0.63, radius * 0.39, 5);
      wood(elbow, middle, radius * 0.43, 0.005);
      if (shape === BANYAN && k > 1) {
        const root = elbow.clone().lerp(middle, (k % 3) * 0.38);
        wood(new V(root.x, 0, root.z), root, 0.011, 0.007, 3);
      }
      const at = (ray: THREE.Vector3, depth: number) => middle.clone().addScaledVector(new V(ray.x * wide, ray.y * high, ray.z * wide), depth * edgeOf(ray, k));
      const shoots = wideTree ? 3 : shape === OPEN ? 12 : 6;
      for (let j = 0; j < shoots; j++) {
        const a = 2.4 * j + k, up = (j + 0.5) * 2 / shoots - 1, out = Math.sqrt(1 - up * up);
        wood(j < 2 ? elbow : middle, at(new V(Math.cos(a) * out, up, Math.sin(a) * out), 0.75), 0.006, 0.001, 3);
      }
    }
    // A stone pine or a rain tree has one roof. Cover its top and rim and hang pads underneath.
    const pads = shape === UMBRELLA ? [[0, 0.73, 0, 0.85, 0.26, 1]] : shape === PARASOL ? [[0, 0.85, 0, 0.35, 0.14, 1]] : lumps;
    for (const [x, y, z, wide, high, k] of pads) {
      // A loose spiral over the whole surface, then a darker one behind it.
      const inside = Math.round(count * (roof ? 0.21 : 0.27));
      for (const inner of [false, true]) {
        const many = inner ? inside : count - inside;
        for (let i = 0; i < many; i++) {
          const turn = i * 2.39996 + k * 1.7 + pick(-0.12, 0.12), up = (i + pick(0.15, 0.85)) * 2 / many - 1, out = Math.sqrt(1 - up * up);
          const ray = new V(Math.cos(turn) * out, up, Math.sin(turn) * out);
          const edge = roof ? 1 + 0.045 * Math.cos(turn * 6) : 1 + (edgeOf(ray, k) - 1) * 0.59;
          const depth = edge * (inner ? pick(0.58, 0.71) : pick(0.87, 1)), rise = roof && up < 0 ? high * 0.5 : high;
          const p = new V(x + wide * ray.x * depth, y + rise * up * depth, z + wide * ray.z * depth);
          const face = new V(ray.x, up * wide / rise, ray.z).normalize();
          // Under a wide roof, shade the lower sprays as the solid crown would.
          const mid = wideTree ? 0.67 : 0.55;
          const n = new V(p.x, shape === COLUMN ? (p.y - 0.5) * 0.2 : (p.y - mid) * 1.1, p.z).normalize().multiplyScalar(0.65).addScaledVector(face, 0.35).normalize();
          const side = new V(-Math.sin(turn), 0, Math.cos(turn)).applyAxisAngle(face, shape === OPEN ? pick(-0.41, 0.41) : pick(0, 6.28));
          const along = new V().crossVectors(face, side).applyAxisAngle(side, pick(0.44, 0.7) * (i % 2 ? 1 : -1));
          const size = pick(short, long);
          const width = size * (shape === OPEN ? pick(0.58, 0.81) : pick(0.92, 1.03));
          card(p, along.multiplyScalar(size), side.multiplyScalar(width), n, kind, inner ? 0.8 : 1.04);
        }
      }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(faces);
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("aOffset", new THREE.Float32BufferAttribute(offset, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aLeaf", new THREE.Float32BufferAttribute(leaf, 1));
  return g;
}

const vertexShader = /* glsl */ `
  ${treeTop}
  attribute vec3 aOffset;
  uniform float uWind;
  varying vec2 vTwig;
  void main() {
    vTwig = uv;
    vec3 off = vec3(0.0);
    if (aLeaf > 0.0 && uWind > 0.0) {
      float wave = sin(uWind * 1.7 + aTree.w * 12.0 + dot(position, vec3(5.0, 3.0, 7.0)));
      off = vec3(0.028, 0.015, 0.012) * wave * (0.7 + 8.0 * aOffset.y);
    }
    plant(position + aOffset, off);
  }
`;
const fragmentShader = /* glsl */ `
  ${treeLight}
  uniform sampler2D uTwigs;
  varying vec2 vTwig;
  void main() {
    float alpha = 1.0, through = 0.0;
    vec3 tint = vec3(1.0);
    if (vLeaf > 0.5) {
      // Even edge on, don't sample the next twig in the sheet.
      vec2 footprint = fwidth(vTwig) * 1024.0;
      float lod = log2(max(1.0, max(footprint.x, footprint.y)));
      vec4 twig = texture2D(uTwigs, vTwig, min(0.0, 5.0 - lod));
      #ifdef COVER
      float edge = clamp(fwidth(twig.a) * 0.5, 0.01, 0.4);
      alpha = smoothstep(0.5 - edge, 0.5 + edge, twig.a);
      if (alpha <= 0.0) discard;
      #else
      if (twig.a < 0.5) discard;
      #endif
      tint = vec3(twig.g * (255.0 / ${TWIG_MEAN.toFixed(1)}) * vLeaf);
      through = 0.56 * vLeaf * pow(max(0.0, dot(normalize(vPos - cameraPosition), uSun)), 3.0);
      if (is(13.0)) through += 0.16 * pow(max(0.0, dot(normalize(vNormal2), normalize(uSun + normalize(cameraPosition - vPos)))), 16.0);
    }
    if (!twigsHere()) discard;
    gl_FragColor = vec4(treeColor(tint, through), alpha);
  }
`;

/** Read the instances actually planted, so the turn, foot and even the rounding on a slope stay the same. */
export function closest(grove: City["grove"], at: THREE.Vector3, limit: number) {
  const found: { distance: number; tree: Attribute; ground: Attribute; i: number }[] = [];
  const reach = REACH + STEP;
  for (const cell of grove.cells) {
    if (Math.abs(cell.middle.x - at.x) > CELL / 2 + reach || Math.abs(cell.middle.z - at.z) > CELL / 2 + reach) continue;
    for (const mesh of cell.near) {
      const { aTree: tree, aGround: ground } = mesh.geometry.attributes;
      for (let i = 0; i < tree.count; i++) {
        const dx = tree.getX(i) - at.x, dz = tree.getY(i) - at.z;
        if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
        const distance = Math.hypot(dx, dz, ground.getX(i) - at.y);
        if (distance <= reach) found.push({ distance, tree, ground, i });
      }
    }
  }
  found.sort((a, b) => a.distance - b.distance);
  const edge = found[limit]?.distance ?? reach;
  if (found.length > limit) found.length = limit;
  return { found, edge };
}

export function leavesOf(city: City, renderer: THREE.WebGLRenderer) {
  const { grove, scene, skin } = city, { uWalker, uGrown } = grove, limit = city.closeUp.small ? 16 : MOST;
  const still = matchMedia("(prefers-reduced-motion: reduce)"), uWind = { value: 0 }, last = new V();
  const meshes = new Map<number, THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>>();
  let material: THREE.ShaderMaterial | undefined, gone = false, change = -1, edge = 0;
  void twigs().then((sheet) => {
    if (gone) return sheet.dispose();
    const cover = !!renderer.getContext().getContextAttributes()?.antialias;
    material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, alphaToCoverage: cover, alphaTest: 0.5,
      defines: { ...skin.defines, TWIGS: 1, ...(cover && { COVER: 1 }) }, uniforms: { ...skin.uniforms, uWalker, uGrown, uWind, uTwigs: { value: sheet } } });
  }, (error) => console.warn("Trees keep their plain crowns:", error));
  return {
    follow(at: THREE.Vector3, dt: number) {
      if (!material) return;
      uWind.value = still.matches ? 0 : uWind.value + dt;
      let moved = last.distanceTo(at);
      if (moved >= STEP || change !== grove.change) {
        change = grove.change;
        last.copy(at);
        moved = 0;
        const next = closest(grove, at, limit);
        edge = next.edge;
        for (const m of meshes.values()) m.geometry.instanceCount = 0;
        for (const { tree, ground, i } of next.found) {
          const shape = Math.floor(tree.getZ(i) / 100) || grove.usual;
          let m = meshes.get(shape);
          if (!m) {
            const g = leafy(shape);
            g.setAttribute("aTree", new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4));
            g.setAttribute("aGround", new THREE.InstancedBufferAttribute(new Float32Array(limit * 3), 3));
            g.instanceCount = 0;
            m = new THREE.Mesh(g, material);
            m.frustumCulled = false;
            m.renderOrder = 11;
            meshes.set(shape, m);
            scene.add(m);
          }
          const g = m.geometry, j = g.instanceCount++;
          g.attributes.aTree.setXYZW(j, tree.getX(i), tree.getY(i), tree.getZ(i), tree.getW(i));
          g.attributes.aGround.setXYZ(j, ground.getX(i), ground.getY(i), ground.getZ(i));
        }
        for (const m of meshes.values()) {
          m.visible = m.geometry.instanceCount > 0;
          m.geometry.attributes.aTree.needsUpdate = m.geometry.attributes.aGround.needsUpdate = true;
        }
      }
      // Until the next sort, the first tree we left out can come at most `moved` meters closer.
      uWalker.value.set(at.x, at.y, at.z, Math.max(0, Math.min(REACH, edge - moved - 0.01, uWalker.value.w + dt * 80)));
    },
    dispose() {
      gone = true;
      uWalker.value.w = 0;
      for (const m of meshes.values()) { scene.remove(m); m.geometry.dispose(); }
      material?.uniforms.uTwigs.value.dispose();
      material?.dispose();
    },
  };
}
