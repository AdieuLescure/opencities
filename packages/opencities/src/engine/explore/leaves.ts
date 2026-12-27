// Wind, tone and surface slopes adapted from Jetpack City, flora/skin.ts.
// Copyright (c) 2026 dannomayernotabot, MIT (see DATA-LICENSE.md).
import * as THREE from "three";
import type { buildCity } from "../build.ts";
import { CELL } from "../detail.ts";
import { treeLight, treeTop } from "../shaders.ts";
import { ROUND, SHAPES } from "../tree-shapes.mjs";
import { grow } from "./grow.ts";
import { twigs } from "./twigs.ts";

type City = Awaited<ReturnType<typeof buildCity>>;
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
const REACH = 45, STEP = 2;
export const MOST = 40;
export const variantOf = (shape: number, seed: number) => shape === ROUND ? Math.floor(seed * 74) % 2 : 0;

/** For the offline comparison. The viewer takes the same steps over several frames. */
export function leafy(shape: number = ROUND, variant = 0) {
  const steps = grow(shape || ROUND, variant);
  let step;
  do { step = steps.next(); } while (!step.done);
  return step.value;
}

const vertexShader = /* glsl */ `
  ${treeTop}
  attribute vec3 aOffset;
  attribute vec4 aBough;
  uniform float uWind;
  varying vec2 vTwig;
  varying vec4 vBough;
  vec3 sway(vec3 p, float t) {
    float gust = 0.55 + 0.45 * sin(t * 0.37 + dot(aTree.xy, vec2(0.021, 0.013)));
    float k = aTree.w * 6.283, b = aBough.z * 6.283, high = max(p.y, 0.0) * (aTree.z - 100.0 * shapeOf());
    vec2 trunk = vec2(sin(t * 0.83 + k + aTree.x * 0.02), cos(t * 0.67 + k * 1.7)) * high * min(high, 18.0) * 0.00034 * gust;
    float bough = (sin(t * 1.7 + b + k) + 0.5 * sin(t * 2.9 + b * 2.3)) * aBough.y * gust;
    float flutter = sin(t * 7.3 + b * 5.0 + dot(p, vec3(37.2, 27.6, 44.4))) * aBough.y * aLeaf * aBough.x * gust * gust;
    return vec3(trunk.x + bough * 0.035, bough * 0.055 + flutter * 0.012, trunk.y + bough * 0.03 + flutter * 0.012);
  }
  void main() {
    vTwig = uv; vBough = aBough;
    vec3 p = position + aOffset;
    plant(p, uWind > 0.0 ? sway(p, uWind) : vec3(0.0));
  }
`;
const fragmentShader = /* glsl */ `
  ${treeLight}
  uniform sampler2D uTwigs, uSlopes;
  uniform highp sampler2DArray uBark;
  varying vec2 vTwig;
  varying vec4 vBough;
  void main() {
    vec3 dx = dFdx(vPos), dy = dFdy(vPos);
    vec2 ux = dFdx(vTwig), uy = dFdy(vTwig);
    float turn = sign(ux.x * uy.y - uy.x * ux.y);
    vec3 along = normalize(dx * uy.y - dy * ux.y) * turn;
    vec3 up = normalize(dx * uy.x - dy * ux.x) * turn;
    float alpha = 1.0, through = 0.0;
    vec3 tint, slope;
    if (vLeaf > 0.5) {
      float size = float(textureSize(uTwigs, 0).x);
      float lod = clamp(log2(size * max(length(ux), length(uy))), 0.0, log2(size / 32.0));
      vec4 twig = textureLod(uTwigs, vTwig, lod);
      // A spray seen edge on would otherwise stretch one texel into a streak.
      twig.a *= smoothstep(0.025, 0.14, abs(dot(normalize(cross(dx, dy)), normalize(cameraPosition - vPos))));
      #ifdef COVER
      float edge = clamp(fwidth(twig.a) * 0.5, 0.01, 0.4);
      alpha = smoothstep(0.5 - edge, 0.5 + edge, twig.a);
      if (alpha <= 0.0) discard;
      #else
      if (twig.a < 0.5) discard;
      #endif
      slope = textureLod(uSlopes, vTwig, lod).rgb;
      float warmth = fract(vBough.z * 7.7) * 0.65 + clamp(vBough.x - 0.45, 0.0, 1.0) * 0.35;
      vec3 tone = mix(vec3(0.89, 0.95, 1.1), vec3(1.11, 1.05, 0.9), warmth);
      tint = twig.rgb * (255.0 / 144.0) * tone * vBough.x * (0.9 + 0.2 * fract(vBough.z * 23.1));
      through = 0.72 * slope.b * vBough.x * pow(max(0.0, dot(normalize(vPos - cameraPosition), uSun)), 3.0);
    } else {
      tint = texture(uBark, vec3(vTwig, vBough.w)).rgb * (255.0 / 144.0);
      slope = texture(uBark, vec3(vTwig, vBough.w + 4.0)).rgb;
      tint *= 0.77 + 0.46 * slope.b;
    }
    if (!twigsHere()) discard;
    vec3 bent = along * (slope.r - 0.502) + up * (slope.g - 0.502);
    vec3 n = normalize(normalize(vNormal2) + bent * (vLeaf > 0.5 ? (gl_FrontFacing ? 1.5 : -1.5) : 2.2));
    if (is(13.0) && vLeaf > 0.5) through += 0.16 * pow(max(0.0, dot(n, normalize(uSun + normalize(cameraPosition - vPos)))), 16.0);
    gl_FragColor = vec4(treeColor(tint, through, n), alpha);
  }
`;

/** Read the instances actually planted, so the turn, foot and even the rounding on a slope stay the same. */
export function closest(grove: City["grove"], at: THREE.Vector3, limit: number) {
  const found: { distance: number; tree: Attribute; ground: Attribute; i: number }[] = [];
  for (const cell of grove.cells) {
    if (Math.abs(cell.middle.x - at.x) > CELL / 2 + REACH || Math.abs(cell.middle.z - at.z) > CELL / 2 + REACH) continue;
    for (const mesh of cell.near) {
      const { aTree: tree, aGround: ground } = mesh.geometry.attributes;
      for (let i = 0; i < tree.count; i++) {
        const dx = tree.getX(i) - at.x, dz = tree.getY(i) - at.z;
        if (Math.abs(dx) > REACH || Math.abs(dz) > REACH) continue;
        const distance = Math.hypot(dx, dz, ground.getX(i) - at.y);
        if (distance <= REACH) found.push({ distance, tree, ground, i });
      }
    }
  }
  found.sort((a, b) => a.distance - b.distance);
  const edge = found[limit]?.distance ?? REACH;
  if (found.length > limit) found.length = limit;
  return { found, edge };
}

export function leavesOf(city: City, renderer: THREE.WebGLRenderer) {
  const { grove, scene, skin } = city, { uWalker, uGrown } = grove, limit = city.closeUp.small ? 16 : MOST;
  const still = matchMedia("(prefers-reduced-motion: reduce)"), uWind = { value: 0 }, last = new THREE.Vector3();
  const meshes = new Map<number, THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>>();
  let material: THREE.ShaderMaterial | undefined, pictures: Awaited<ReturnType<typeof twigs>> | undefined;
  let growing: { key: number; steps: ReturnType<typeof grow> } | undefined;
  let gone = false, change = -1, edge = 0, nearby: ReturnType<typeof closest>;
  void twigs(city.closeUp.small).then((loaded) => {
    if (gone) return loaded.dispose();
    pictures = loaded;
    const cover = !!renderer.getContext().getContextAttributes()?.antialias;
    material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, alphaToCoverage: cover, alphaTest: 0.5,
      defines: { ...skin.defines, TWIGS: 1, ...(cover && { COVER: 1 }) },
      uniforms: { ...skin.uniforms, uWalker, uGrown, uWind, uTwigs: { value: loaded.sheet }, uSlopes: { value: loaded.bumps }, uBark: { value: loaded.bark } } });
  }, (error) => console.warn("Trees keep their plain crowns:", error));
  return {
    follow(at: THREE.Vector3, dt: number) {
      if (!material || gone) return;
      uWind.value = still.matches ? 0 : uWind.value + dt;
      let moved = last.distanceTo(at);
      const sort = moved >= STEP || change !== grove.change;
      if (sort) {
        change = grove.change;
        last.copy(at);
        moved = 0;
        nearby = closest(grove, at, limit);
      }
      if (sort || growing) {
        edge = nearby.edge;
        for (const m of meshes.values()) m.geometry.instanceCount = 0;
        const previous = growing;
        growing = undefined;
        let made = false;
        const end = performance.now() + 1.5;
        for (const { tree, ground, i, distance } of nearby.found) {
          const shape = Math.floor(tree.getZ(i) / 100) || grove.usual, variant = variantOf(shape, tree.getW(i));
          const key = shape + variant * SHAPES.length;
          let m = meshes.get(key);
          if (!m) {
            // The plain shader gives up everything inside one radius. Stop it at the first unfinished tree.
            growing = previous?.key === key ? previous : { key, steps: grow(shape, variant) };
            if (made) { edge = distance; break; }
            let step;
            do { step = growing.steps.next(); } while (!step.done && performance.now() < end);
            if (!step.done) { edge = distance; break; }
            const g = step.value;
            growing = undefined;
            made = true;
            g.setAttribute("aTree", new THREE.InstancedBufferAttribute(new Float32Array(limit * 4), 4));
            g.setAttribute("aGround", new THREE.InstancedBufferAttribute(new Float32Array(limit * 3), 3));
            g.instanceCount = 0;
            m = new THREE.Mesh(g, material);
            m.frustumCulled = false;
            m.renderOrder = 11;
            meshes.set(key, m);
            scene.add(m);
          }
          const g = m.geometry, j = g.instanceCount++;
          g.attributes.aTree.setXYZW(j, tree.getX(i), tree.getY(i), tree.getZ(i), tree.getW(i));
          g.attributes.aGround.setXYZ(j, ground.getX(i), ground.getY(i), ground.getZ(i));
        }
        for (const m of meshes.values()) {
          m.visible = m.geometry.instanceCount > 0;
          if (m.visible) m.geometry.attributes.aTree.needsUpdate = m.geometry.attributes.aGround.needsUpdate = true;
        }
      }
      // Until the next sort, the first tree we left out can come at most `moved` meters closer.
      uWalker.value.set(at.x, at.y, at.z, Math.max(0, Math.min(edge - moved - 0.01, uWalker.value.w + dt * 80)));
    },
    dispose() {
      gone = true;
      uWalker.value.w = 0;
      for (const m of meshes.values()) { scene.remove(m); m.geometry.dispose(); }
      growing = undefined;
      pictures?.dispose();
      material?.dispose();
    },
  };
}
