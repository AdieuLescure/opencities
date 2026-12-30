import * as THREE from "three";
import { aside } from "./aside.ts";
import { treeVertex } from "./shaders.ts";

/** How many shadow pixels lie along each side of the two pictures, which share one texture. */
const SIDE = 3072, OPEN = 1024;
/** How far the sharp picture reaches around someone in the street, in meters, and the wide one. */
const NEAR = 52, MID = 430, LAYER = 5;
type Cast = THREE.ShaderMaterial;
/** How far a picture from the sun looks each way from its middle, in meters. The shaders leave out what lies further. */
export const depthOf = (size: number) => Math.max(700, size * 1.5 + 250);
/** Meters that a surface in the wide picture may lie behind itself before it counts as shaded. */
const SLACK = 0.084;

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
  const uniforms = { uSunMap: { value: blank as THREE.Texture }, uCloseView: { value: new THREE.Matrix4() }, uMidView: { value: new THREE.Matrix4() }, /** Whether each picture is there, and the size of its pixels in meters. */ uClose: { value: new THREE.Vector4(0, 0.03, 0, 0.3) }, /** How much of the wide picture's depth a surface may lie behind itself. */ uMidSlack: { value: SLACK / 1400 }, uOpenMap: { value: none as THREE.Texture }, uOpenAt: { value: new THREE.Vector4(0, 0, 1, 0) } };
  const plain = new THREE.ShaderMaterial({ vertexShader: plainVertex, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { uBase: base }, fragmentShader: "uniform float uBase; varying vec3 vPos; void main() { gl_FragColor = vec4(vPos.y - uBase, 1.0, 0.0, 1.0); }" });
  let map: THREE.WebGLRenderTarget | undefined, open: THREE.WebGLRenderTarget | undefined, checked = 0, seen = "";
  type View = { reach: number; at: THREE.Vector3; want: THREE.Vector3; size: number; old: boolean; drawn: number };
  const view = (): View => ({ reach: 0, at: new THREE.Vector3(1e9, 0, 0), want: new THREE.Vector3(), size: 1, old: true, drawn: 0 }), close = view(), mid = view(), sky = view(), sun = new THREE.Vector3(), eyes = new THREE.OrthographicCamera(), way = new THREE.Vector3();
  eyes.layers.set(LAYER);
  const casters = () => { const all: THREE.Mesh[] = []; scene.traverseVisible((o) => { if (o.userData.casts && (o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh); }); return all; };
  const shoot = (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, port?: [number, number, number, number]) => {
    const list = casters(), kept = list.map((m) => m.material), before = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    for (const m of list) { m.layers.enable(LAYER); m.material = m.userData.casts === true ? plain : (m.userData.casts as Cast); }
    renderer.setClearColor(0, 0);
    if (port) { target.viewport.set(...port); target.scissor.set(...port); target.scissorTest = true; }
    renderer.setRenderTarget(target);
    renderer.clear();
    try { aside(renderer, () => renderer.render(scene, eyes)); } finally { list.forEach((m, i) => { m.material = kept[i]; }); renderer.setClearColor(color, alpha); renderer.setRenderTarget(before); }
  };
  /** One of the two pictures from the sun. It moves in whole pixels, so its edges never crawl. */
  const fromSun = (renderer: THREE.WebGLRenderer, v: View, side: 0 | 1) => {
    map ??= new THREE.WebGLRenderTarget(SIDE * 2, SIDE, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(SIDE * 2, SIDE, THREE.UnsignedIntType) });
    // Around an eye high up the picture is wide, so it has to be deep too.
    const back = depthOf(v.size), pixel = (2 * v.size) / SIDE;
    eyes.up.set(0, 1, 0); eyes.position.copy(sun); eyes.lookAt(0, 0, 0); eyes.updateMatrixWorld();
    const [right, up] = [new THREE.Vector3().setFromMatrixColumn(eyes.matrixWorld, 0), new THREE.Vector3().setFromMatrixColumn(eyes.matrixWorld, 1)], middle = v.want.clone();
    for (const axis of [right, up]) { const d = middle.dot(axis); middle.addScaledVector(axis, Math.round(d / pixel) * pixel - d); }
    Object.assign(eyes, { left: -v.size, right: v.size, top: v.size, bottom: -v.size, near: 1, far: back * 2 });
    eyes.position.copy(middle).addScaledVector(sun, back); eyes.updateProjectionMatrix(); eyes.updateMatrixWorld();
    // Nothing reads the picture while it is being drawn.
    const held = uniforms.uSunMap.value; uniforms.uSunMap.value = blank;
    shoot(renderer, map, [side * SIDE, 0, SIDE, SIDE]);
    uniforms.uSunMap.value = held === blank ? map.depthTexture! : held;
    (side ? uniforms.uMidView : uniforms.uCloseView).value.multiplyMatrices(eyes.projectionMatrix, eyes.matrixWorldInverse);
    if (side) { uniforms.uClose.value.setZ(1).setW(pixel); uniforms.uMidSlack.value = SLACK / (2 * back); } else uniforms.uClose.value.setX(1).setY(pixel);
  };
  const fromAbove = (renderer: THREE.WebGLRenderer, v: View) => {
    open ??= new THREE.WebGLRenderTarget(OPEN, OPEN, { format: THREE.RGFormat, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    const pixel = (2 * v.size) / OPEN, x = Math.round(v.want.x / pixel) * pixel, z = Math.round(v.want.z / pixel) * pixel;
    base.value = ground(x, z);
    Object.assign(eyes, { left: -v.size, right: v.size, top: v.size, bottom: -v.size, near: 1, far: 1200 });
    eyes.up.set(0, 0, -1); eyes.position.set(x, base.value + 600, z); eyes.lookAt(x, base.value, z); eyes.updateProjectionMatrix(); eyes.updateMatrixWorld();
    uniforms.uOpenMap.value = none;
    shoot(renderer, open);
    uniforms.uOpenMap.value = open.texture;
    uniforms.uOpenAt.value.set(x, z, v.size, base.value);
  };
  let fast = false;
  return {
    uniforms,
    /** Fast leaves out the sharp picture and the dark corners, which cost a slow graphics chip the most. Trees and hedges keep a softer shadow. */
    choose(quick: boolean) { if (quick === fast) return; fast = quick; close.old = sky.old = mid.old = true; if (fast) { uniforms.uClose.value.setX(0); uniforms.uOpenMap.value = none; } },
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
    /** Draws at most one picture that is out of date, before the view itself. */
    draw(renderer: THREE.WebGLRenderer, wake: () => void) {
      const now = performance.now(), from = light.uSun.value as THREE.Vector3;
      if (!sun.equals(from)) { sun.copy(from); close.old = mid.old = true; }
      if (now - checked > 600) {
        checked = now;
        let sum = 0, n = 0; for (const m of casters()) { if (m.userData.quiet) continue; n++; sum += m.id + m.geometry.id * 3 + ((m.geometry as THREE.InstancedBufferGeometry).instanceCount || 0) % 1e6 + ((m as THREE.InstancedMesh).instanceMatrix?.version ?? 0) * 7 + ((m as THREE.InstancedMesh).count || 0); }
        const is = `${n} ${sum}`; if (is !== seen) { seen = is; close.old = mid.old = sky.old = true; }
      }
      const next = (fast ? [mid] : [close, sky, mid]).filter((v) => v.old && v.reach && now - v.drawn > 90).sort((a, b) => a.drawn - b.drawn)[0];
      if (!next) return;
      next.old = false; next.drawn = now; next.size = next.reach; next.at.copy(next.want);
      if (next === sky) fromAbove(renderer, sky); else fromSun(renderer, next, next === mid ? 1 : 0);
      wake();
    },
    dispose() { map?.dispose(); open?.dispose(); plain.dispose(); blank.dispose(); none.dispose(); },
  };
}
