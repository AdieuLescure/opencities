import * as THREE from "three";
import { aside } from "./aside.ts";
import { gateOf } from "./gate.ts";
import { treeVertex } from "./shaders.ts";

/** How many shadow pixels lie along each side of the two pictures. They share one texture with a third place, where the next one is drawn while both are still in use. */
const SIDE = 3072, OPEN = 1024, PLACES = 3;
/** A new picture is drawn over several frames, about this many triangles in each. All at once, a million of them made every such frame stutter. It takes at most `MOST` frames. */
const ROOM = 220_000, MOST = 8;
/** How far the sharp picture reaches around someone in the street, in meters, and the wide one. */
const NEAR = 52, MID = 430, LAYER = 5;
type Cast = THREE.ShaderMaterial;
/** How far a picture from the sun looks each way from its middle, in meters. The shaders leave out what lies further. */
export const depthOf = (size: number) => Math.max(700, size * 1.5 + 250);
/** Meters that a surface in the wide picture may lie behind itself before it counts as shaded. */
const SLACK = 0.084;

/** Shares things with these weights out over a few turns, in their own order, so that no turn gets much more than `room`. */
export function turnsOf(weights: number[], room = ROOM, most = MOST) {
  const share = Math.max(room, weights.reduce((a, b) => a + b, 0) / most), turns: number[][] = [];
  let sum = Infinity;
  weights.forEach((w, i) => { if (sum + w > share && sum > 0) { if (turns.length < most) { turns.push([]); sum = 0; } } turns[turns.length - 1].push(i); sum += w; });
  return turns;
}
const weigh = (m: THREE.Mesh) => {
  const g = m.geometry as THREE.InstancedBufferGeometry, n = Math.min(g.index?.count ?? g.attributes.position?.count ?? 0, g.drawRange.count) / 3;
  return n * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : g.isInstancedBufferGeometry && Number.isFinite(g.instanceCount) ? g.instanceCount : 1);
};

/** A material that only leaves a shape in the shadow pictures. `cut` drops the gaps, such as those between leaves, and `cover` says how much of the sky the shape hides. */
export function castOf(vertexShader: string, uniforms: Record<string, THREE.IUniform>, { cut = "", cover = 1, defines = {}, head = "" }: { cut?: string; cover?: number; defines?: Record<string, unknown>; head?: string } = {}): Cast {
  return new THREE.ShaderMaterial({ defines, vertexShader, uniforms: { ...uniforms, uBase: base }, side: THREE.DoubleSide, blending: THREE.NoBlending,
    fragmentShader: `uniform float uBase; varying vec3 vPos; ${head}\nvoid main() { ${cut} gl_FragColor = vec4((vPos.y - uBase) * ${cover.toFixed(2)}, ${cover.toFixed(2)}, 0.0, 1.0); }` });
}
const base = { value: 0 };
/** For any shape that needs no more than its own place. */
const plainVertex = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vec4 at = vec4(position, 1.0);
    #ifdef USE_INSTANCING
    at = instanceMatrix * at;
    #endif
    at = modelMatrix * at; vPos = at.xyz; gl_Position = projectionMatrix * viewMatrix * at;
  }
`;
/** The simple crowns. Where a leafy tree stands in for one, the leafy tree casts the shadow. */
export const crownCast = (style: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, unknown>) => castOf(style + treeVertex, uniforms, { defines, cover: 0.62,
  head: `flat varying float vTwigs; varying float vLeaf;
    float dot3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    float puff(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(dot3(i), dot3(i + vec3(1, 0, 0)), f.x), mix(dot3(i + vec3(0, 1, 0)), dot3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(dot3(i + vec3(0, 0, 1)), dot3(i + vec3(1, 0, 1)), f.x), mix(dot3(i + vec3(0, 1, 1)), dot3(i + 1.0), f.x), f.y), f.z); }`,
  cut: "if (vTwigs > 0.5 || (vLeaf > 0.5 && puff(vPos * 2.6) > 0.66)) discard;" });

/**
 * Shadows of everything that stands: houses with their eaves, trees, hedges, walls, gates and poles. One sharp picture and one wide one, both seen from the sun, follow the view.
 * A third, seen from above, says how much of the sky each corner sees, so walls darken toward the ground and under trees.
 * Nothing here moves by itself, so each picture is drawn again only after someone has gone on a little.
 */
export function sunny(scene: THREE.Scene, light: Record<string, THREE.IUniform>, ground: (x: number, z: number) => number) {
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = none.needsUpdate = true;
  const uniforms = { uSunMap: { value: blank as THREE.Texture }, uCloseView: { value: new THREE.Matrix4() }, uMidView: { value: new THREE.Matrix4() }, /** Whether each picture is there, and the size of its pixels in meters. */ uClose: { value: new THREE.Vector4(0, 0.03, 0, 0.3) }, /** Which third of the texture holds the sharp picture, and which the wide one. */ uSunTiles: { value: new THREE.Vector2(0, 1) }, /** How much of the wide picture's depth a surface may lie behind itself. */ uMidSlack: { value: SLACK / 1400 }, uOpenMap: { value: none as THREE.Texture }, uOpenAt: { value: new THREE.Vector4(0, 0, 1, 0) } };
  const plain = new THREE.ShaderMaterial({ vertexShader: plainVertex, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { uBase: base }, fragmentShader: "uniform float uBase; varying vec3 vPos; void main() { gl_FragColor = vec4(vPos.y - uBase, 1.0, 0.0, 1.0); }" });
  let map: THREE.WebGLRenderTarget | undefined, open: THREE.WebGLRenderTarget | undefined, nextOpen: THREE.WebGLRenderTarget | undefined, checked = 0, seen = "", side = SIDE, free = 2, gate: ReturnType<typeof gateOf> | undefined;
  type View = { reach: number; at: THREE.Vector3; want: THREE.Vector3; size: number; old: boolean; drawn: number };
  const view = (): View => ({ reach: 0, at: new THREE.Vector3(1e9, 0, 0), want: new THREE.Vector3(), size: 1, old: true, drawn: 0 }), close = view(), mid = view(), sky = view(), sun = new THREE.Vector3(), eyes = new THREE.OrthographicCamera(), way = new THREE.Vector3();
  eyes.layers.set(LAYER);
  const casters = () => { const all: THREE.Mesh[] = []; scene.traverseVisible((o) => { if (o.userData.casts && (o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh); }); return all; };
  /** A picture on its way: who still has to be in it, and what makes it the one in use. */
  type Job = { target: THREE.WebGLRenderTarget; port?: [number, number, number, number]; turns: THREE.Mesh[][]; first: boolean; done: () => void };
  let job: Job | null = null, drawing = close;
  const dress = (list: THREE.Mesh[], draw: () => void) => {
    const kept = list.map((m) => m.material);
    for (const m of list) m.material = m.userData.casts === true ? plain : (m.userData.casts as Cast);
    try { draw(); } finally { list.forEach((m, i) => { m.material = kept[i]; }); }
  };
  /** Sets who gets into a picture. Answers false while the graphics chip still prepares how one of them is drawn. */
  const begin = (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, port: Job["port"], done: () => void) => {
    const seenBy = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eyes.projectionMatrix, eyes.matrixWorldInverse), eyes.coordinateSystem);
    const list = casters().filter((m) => { if (!m.frustumCulled) return true; m.updateWorldMatrix(true, false); return seenBy.intersectsObject(m); }), before = renderer.getRenderTarget();
    let ready = false;
    gate ??= gateOf(renderer, scene);
    renderer.setRenderTarget(target);
    try { dress(list, () => { ready = gate!.ready(list, eyes); }); } finally { renderer.setRenderTarget(before); }
    if (!ready) return false;
    job = { target, port, turns: turnsOf(list.map(weigh)).map((turn) => turn.map((i) => list[i])), first: true, done };
    return true;
  };
  /** Draws the next turn of the picture that is on its way. */
  const go = (renderer: THREE.WebGLRenderer) => {
    const { target, port, turns, first, done } = job!, list = turns.shift() ?? [], before = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), { autoClear } = renderer;
    // Nothing reads the texture while it is being drawn on.
    const held = uniforms.uSunMap.value; uniforms.uSunMap.value = blank;
    if (port) { target.viewport.set(...port); target.scissor.set(...port); target.scissorTest = true; }
    renderer.setRenderTarget(target);
    if (first) { renderer.setClearColor(0, 0); renderer.clear(); job!.first = false; }
    renderer.autoClear = false;
    if (target.texture.userData.levels) target.texture.generateMipmaps = !turns.length;
    for (const m of list) m.layers.enable(LAYER);
    try { dress(list, () => aside(renderer, () => renderer.render(scene, eyes))); } finally {
      for (const m of list) m.layers.disable(LAYER);
      renderer.autoClear = autoClear; renderer.setClearColor(color, alpha); renderer.setRenderTarget(before); uniforms.uSunMap.value = held;
    }
    if (!turns.length) { job = null; done(); }
  };
  /** One of the two pictures from the sun. It moves in whole pixels, so its edges never crawl. */
  const fromSun = (renderer: THREE.WebGLRenderer, v: View, wide: 0 | 1) => {
    if (!map) {
      side = Math.min(SIDE, Math.floor(renderer.capabilities.maxTextureSize / PLACES));
      map = new THREE.WebGLRenderTarget(side * PLACES, side, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(side * PLACES, side, THREE.UnsignedIntType) });
    }
    // Around an eye high up the picture is wide, so it has to be deep too.
    const back = depthOf(v.size), pixel = (2 * v.size) / side, place = free;
    eyes.up.set(0, 1, 0); eyes.position.copy(sun); eyes.lookAt(0, 0, 0); eyes.updateMatrixWorld();
    const [right, up] = [new THREE.Vector3().setFromMatrixColumn(eyes.matrixWorld, 0), new THREE.Vector3().setFromMatrixColumn(eyes.matrixWorld, 1)], middle = v.want.clone();
    for (const axis of [right, up]) { const d = middle.dot(axis); middle.addScaledVector(axis, Math.round(d / pixel) * pixel - d); }
    Object.assign(eyes, { left: -v.size, right: v.size, top: v.size, bottom: -v.size, near: 1, far: back * 2 });
    eyes.position.copy(middle).addScaledVector(sun, back); eyes.updateProjectionMatrix(); eyes.updateMatrixWorld();
    const seenFrom = new THREE.Matrix4().multiplyMatrices(eyes.projectionMatrix, eyes.matrixWorldInverse);
    return begin(renderer, map, [place * side, 0, side, side], () => {
      const tiles = uniforms.uSunTiles.value;
      free = wide ? tiles.y : tiles.x;
      if (wide) tiles.y = place; else tiles.x = place;
      uniforms.uSunMap.value = map!.depthTexture!;
      (wide ? uniforms.uMidView : uniforms.uCloseView).value.copy(seenFrom);
      if (wide) { uniforms.uClose.value.setZ(1).setW(pixel); uniforms.uMidSlack.value = SLACK / (2 * back); } else uniforms.uClose.value.setX(1).setY(pixel);
    });
  };
  const fromAbove = (renderer: THREE.WebGLRenderer, v: View) => {
    if (!nextOpen) {
      nextOpen = new THREE.WebGLRenderTarget(OPEN, OPEN, { format: THREE.RGFormat, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      nextOpen.texture.userData.levels = true;
      // It gets room for its smaller copies now. They are only filled after the last turn.
      renderer.initRenderTarget(nextOpen);
    }
    const target = nextOpen, { size } = v, pixel = (2 * size) / OPEN, x = Math.round(v.want.x / pixel) * pixel, z = Math.round(v.want.z / pixel) * pixel, low = ground(x, z);
    base.value = low;
    Object.assign(eyes, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 1200 });
    eyes.up.set(0, 0, -1); eyes.position.set(x, low + 600, z); eyes.lookAt(x, low, z); eyes.updateProjectionMatrix(); eyes.updateMatrixWorld();
    return begin(renderer, target, undefined, () => {
      nextOpen = open; open = target;
      uniforms.uOpenMap.value = target.texture;
      uniforms.uOpenAt.value.set(x, z, size, low);
    });
  };
  let fast = false;
  return {
    uniforms,
    /** Fast leaves out the sharp picture and the dark corners, which cost a slow graphics chip the most. Trees and hedges keep a softer shadow. */
    choose(quick: boolean) { if (quick === fast) return; fast = quick; job = null; close.old = sky.old = mid.old = true; if (fast) { uniforms.uClose.value.setX(0); uniforms.uOpenMap.value = none; } },
    /** Around what the pictures are needed. `distance` is that of the eye, and 60 or less in the street. */
    follow(eye: THREE.Vector3, target: THREE.Vector3, distance: number) {
      const walking = distance <= 60, size = walking ? NEAR : Math.min(620, Math.max(NEAR, distance * 0.6));
      way.set(target.x - eye.x, 0, target.z - eye.z);
      if (walking) way.setLength(Math.min(way.length() || 1, 1)).multiplyScalar(NEAR * 0.55).add(eye); else way.copy(target);
      way.y = ground(way.x, way.z);
      for (const [v, s] of [[close, size], [mid, Math.min(2600, Math.max(MID, size * 5))], [sky, size * 1.15]] as const) {
        v.want.copy(way);
        if (Math.abs(s / v.reach - 1) > 0.12) { v.reach = s; v.old = true; }
        if (v.at.distanceTo(way) > v.reach * 0.14) v.old = true;
      }
    },
    /** Draws a turn of one picture that is out of date, before the view itself. */
    draw(renderer: THREE.WebGLRenderer, wake: () => void) {
      const now = performance.now(), from = light.uSun.value as THREE.Vector3;
      if (!sun.equals(from)) { sun.copy(from); close.old = mid.old = true; }
      if (now - checked > 600) {
        checked = now;
        let sum = 0, n = 0; for (const m of casters()) { if (m.userData.quiet) continue; n++; sum += m.id + m.geometry.id * 3 + ((m.geometry as THREE.InstancedBufferGeometry).instanceCount || 0) % 1e6 + ((m as THREE.InstancedMesh).instanceMatrix?.version ?? 0) * 7 + ((m as THREE.InstancedMesh).count || 0); }
        const is = `${n} ${sum}`; if (is !== seen) { seen = is; close.old = mid.old = sky.old = true; }
      }
      const next = (fast ? [mid] : [close, sky, mid]).filter((v) => v.old && v.reach && now - v.drawn > 90).sort((a, b) => a.drawn - b.drawn)[0];
      if (!job && !next) return;
      if (!job) {
        next.size = next.reach;
        if (!(next === sky ? fromAbove(renderer, sky) : fromSun(renderer, next, next === mid ? 1 : 0))) return wake();
        next.old = false; next.at.copy(next.want); drawing = next;
      }
      go(renderer);
      if (!job) drawing.drawn = performance.now();
      wake();
    },
    dispose() { map?.dispose(); open?.dispose(); nextOpen?.dispose(); plain.dispose(); blank.dispose(); none.dispose(); },
  };
}
