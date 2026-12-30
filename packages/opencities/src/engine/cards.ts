import * as THREE from "three";
import { aside } from "./aside.ts";
import { crownCast } from "./sunny.ts";
import { cardFragment, cardVertex, tree } from "./shaders.ts";
import type { treeShapes } from "./detail.ts";
import { CONE, USUAL } from "./tree-shapes.mjs";

/** From how many sides and how high up each kind of tree is painted, and how many pixels one painting has. */
const SIDES = 10, HEIGHTS = [0, 0.42, 0.9, 1.35], PIXELS = 96;
/** How much of its cell a painting fills, so that no neighbor shines in when it is small. */
const INSET = 0.92;
/** How far trees are real shapes, in meters, on a computer and on a phone, over how many meters one melts into the other, and how far someone goes before they are sorted again. */
const NEAR = 240, NEAR_SMALL = 130, MELT = 30, STEP = 9;

type Uniforms = Record<string, THREE.IUniform>;
type Shapes = ReturnType<typeof treeShapes>;
/** All trees of one square of the map. */
export type CardCell = { middle: THREE.Vector3; card: THREE.Mesh<THREE.InstancedBufferGeometry>; shadow: THREE.Mesh };

/** How far a cone's branches reach, for each of the four kinds of conifer. The same sums as in the shader. */
const conifer = (form: number, t: number) => [0.79 + t * (1.85 + 0.6 * t), 0.77 + 0.12 * t, 1, 1.11 - 0.16 * t][form];

const paintVertex = /* glsl */ `
  ${tree}
  attribute vec4 aCell; // the middle of its cell, then the side and the height it is seen from
  uniform float uWide; uniform vec2 uHalf;
  varying vec3 vN; varying vec3 vRight; varying vec3 vUp; varying float vLeaf;
  void main() {
    vec3 p = position; float form = coniferForm();
    if (form >= 0.0 && aLeaf > 0.5) p = whorl(p, p.y, form);
    vec3 to = vec3(cos(aCell.z), 0.0, sin(aCell.z)), out3 = to * cos(aCell.w) + vec3(0.0, sin(aCell.w), 0.0);
    vRight = vec3(to.z, 0.0, -to.x); vUp = vec3(0.0, cos(aCell.w), 0.0) - to * sin(aCell.w);
    vN = normal; vLeaf = aLeaf; p.y -= 0.5;
    vec2 at = vec2(dot(p, vRight) / uWide, dot(p, vUp) / (0.5 * cos(aCell.w) + uWide * sin(aCell.w)));
    gl_Position = vec4(aCell.xy + at * uHalf, -dot(p, out3) * 0.4, 1.0);
  }
`;
const paintFragment = /* glsl */ `
  varying vec3 vN; varying vec3 vRight; varying vec3 vUp; varying float vLeaf;
  void main() { vec3 n = normalize(vN); gl_FragColor = vec4(dot(n, vRight) * 0.5 + 0.5, dot(n, vUp) * 0.5 + 0.5, vLeaf, 1.0); }
`;

/**
 * Trees for a map with a hundred thousand of them. Around the eye they are real shapes. Farther away each is two triangles that carry a painting of the same shape, seen from about the same side, and take the light, the season and the haze like the real one.
 * The paintings hold no color, only which way each leaf faces, so one set serves every tree, hour and weather.
 */
export function treeCards({ scene, shapes, style, defines, uniforms, near: bark, small, sunlit, shadowOf, shadowVertex, grown }: {
  scene: THREE.Scene; shapes: Shapes; style: string; defines: Record<string, unknown>; uniforms: Uniforms; near: THREE.ShaderMaterial; small: boolean; sunlit: boolean; shadowVertex: string; grown: { value: number };
  shadowOf: (vertex: string, geometry: THREE.BufferGeometry, grown: { value: number }) => THREE.Mesh;
}) {
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  const uNear = uniforms.uNear, reach = small ? NEAR_SMALL : NEAR;
  const uCards = { value: blank as THREE.Texture }, uRow = { value: new Array<number>(17).fill(0) }, uCrown = { value: new Array<number>(ROWS).fill(0.4) }, uRows = { value: 1 };
  const card = new THREE.ShaderMaterial({ defines, vertexShader: style + cardVertex, fragmentShader: cardFragment, uniforms: { ...uniforms, uCards, uRow, uCrown, uRows }, side: THREE.DoubleSide });
  const cast = sunlit ? crownCast(style, { ...uniforms, uSimple: { value: 1 } }, { ...defines, BEYOND: 1 }) : null, closeCast = sunlit ? crownCast(style, { ...uniforms, uSimple: { value: 0 } }, defines) : null;
  const quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
  const round = new THREE.IcosahedronGeometry(1, 0).scale(0.36, 0.38, 0.36).translate(0, 0.62, 0), roundLeaf = new THREE.BufferAttribute(new Float32Array(round.attributes.position.count).fill(1), 1);
  /** The kinds painted so far: a shape, and which of the conifers it is. */
  const rows: { shape: number; form: number }[] = [], cells = new Set<CardCell>();
  let target: THREE.WebGLRenderTarget | undefined, painted = 0;
  const know = (shape: number) => {
    const usual = shape === USUAL || shape === shapes.usual ? shapes.usual : shape;
    if (rows.some((r) => r.shape === usual)) return;
    const first = rows.length;
    for (const form of usual === CONE ? [0, 1, 2, 3] : [-1]) {
      const g = shapes.model(true, usual), p = g.attributes.position, leaf = g.attributes.aLeaf;
      let wide = 0;
      for (let i = 0; i < p.count; i++) wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)) * (form < 0 || leaf.getX(i) < 0.5 ? 1 : conifer(form, Math.max(0, (p.getY(i) - 0.12) / 0.88))));
      uCrown.value[rows.length] = wide * 1.03;
      rows.push({ shape: usual, form });
    }
    uRow.value[usual] = first;
    if (usual === shapes.usual) uRow.value[USUAL] = first;
  };
  /** Paints every kind of tree from all sides, in one go. */
  const paint = (renderer: THREE.WebGLRenderer) => {
    if (painted === rows.length || !rows.length) return;
    const across = SIDES * HEIGHTS.length, pixels = Math.min(PIXELS, Math.floor(renderer.capabilities.maxTextureSize / across));
    target?.dispose();
    target = new THREE.WebGLRenderTarget(across * pixels, rows.length * pixels, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    const only = new THREE.Scene(), eye = new THREE.OrthographicCamera(), used: { dispose: () => void }[] = [];
    rows.forEach(({ shape, form }, row) => {
      const model = shapes.model(true, shape), g = new THREE.InstancedBufferGeometry(), cell: number[] = [];
      for (const name of ["position", "normal", "aLeaf"]) g.setAttribute(name, model.attributes[name]);
      for (let h = 0; h < HEIGHTS.length; h++) for (let s = 0; s < SIDES; s++) cell.push(((h * SIDES + s + 0.5) / across) * 2 - 1, ((row + 0.5) / rows.length) * 2 - 1, (s / SIDES) * Math.PI * 2, HEIGHTS[h]);
      const n = cell.length / 4, seed = form < 0 ? 0 : (form + 0.5) / 76, spots = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) spots.set([0, 0, 1 + 100 * (form < 0 ? shape : shapes.usual === CONE ? 0 : CONE), seed], i * 4);
      g.setAttribute("aCell", new THREE.InstancedBufferAttribute(new Float32Array(cell), 4)).setAttribute("aTree", new THREE.InstancedBufferAttribute(spots, 4)).setAttribute("aGround", new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
      g.instanceCount = n;
      const m = new THREE.ShaderMaterial({ defines, vertexShader: style + paintVertex, fragmentShader: paintFragment, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { uGrown: { value: 1 }, uWide: { value: uCrown.value[row] }, uHalf: { value: new THREE.Vector2(INSET / across, INSET / rows.length) } } });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      only.add(mesh);
      used.push(m);
    });
    const before = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    aside(renderer, () => renderer.render(only, eye));
    renderer.setRenderTarget(before);
    renderer.setClearColor(color, alpha);
    used.forEach((u) => u.dispose());
    uCards.value = target.texture;
    uRows.value = rows.length;
    painted = rows.length;
  };

  /** The real trees around the eye, one mesh for each shape. */
  const close = new Map<number, { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; room: number; count: number }>(), sorted = new THREE.Vector3(1e9, 0, 0);
  let stale = true;
  const roomFor = (shape: number, need: number) => {
    let c = close.get(shape);
    if (c && c.room >= need) return c;
    const room = Math.max(64, Math.ceil(need * 1.5)), g = new THREE.InstancedBufferGeometry(), model = shapes.model(true, shape || shapes.usual);
    for (const name of ["position", "normal", "aLeaf"]) g.setAttribute(name, model.attributes[name]);
    for (const [name, n] of [["aTree", 4], ["aGround", 3]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * n), n).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(sorted, reach + 40);
    if (c) { c.mesh.geometry.dispose(); c.mesh.geometry = g; c.room = room; return c; }
    const mesh = new THREE.Mesh(g, bark);
    mesh.renderOrder = 11;
    // Which trees are near changes all the time, and far from the eye that changes no shadow.
    if (closeCast) Object.assign(mesh.userData, { casts: closeCast, quiet: true });
    scene.add(mesh);
    close.set(shape, (c = { mesh, room, count: 0 }));
    return c;
  };
  const sort = (eye: THREE.Vector3) => {
    if (!stale && sorted.distanceToSquared(eye) < STEP * STEP) return;
    stale = false;
    sorted.copy(eye);
    uNear.value.set(eye.x, eye.y, eye.z, reach);
    const found = new Map<number, number[]>(), most = reach + MELT;
    for (const { card: { geometry: g }, middle } of cells) {
      if (Math.abs(middle.x - eye.x) > most + 400 || Math.abs(middle.z - eye.z) > most + 400) continue;
      const spots = g.attributes.aTree.array as Float32Array, feet = g.attributes.aGround.array as Float32Array;
      for (let i = 0; i < g.instanceCount; i++) {
        const dx = spots[i * 4] - eye.x, dz = spots[i * 4 + 1] - eye.z, dy = feet[i * 3] - eye.y;
        if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
        const shape = Math.floor(spots[i * 4 + 2] / 100);
        let l = found.get(shape);
        if (!l) found.set(shape, (l = []));
        l.push(spots[i * 4], spots[i * 4 + 1], spots[i * 4 + 2], spots[i * 4 + 3], feet[i * 3], feet[i * 3 + 1], feet[i * 3 + 2]);
      }
    }
    for (const [shape, c] of close) if (!found.has(shape)) { c.count = c.mesh.geometry.instanceCount = 0; c.mesh.visible = false; }
    for (const [shape, l] of found) {
      const n = l.length / 7, { mesh: { geometry: g }, mesh } = roomFor(shape, n), { aTree, aGround } = g.attributes as Record<string, THREE.InstancedBufferAttribute>;
      for (let i = 0; i < n; i++) { aTree.setXYZW(i, l[i * 7], l[i * 7 + 1], l[i * 7 + 2], l[i * 7 + 3]); aGround.setXYZ(i, l[i * 7 + 4], l[i * 7 + 5], l[i * 7 + 6]); }
      for (const a of [aTree, aGround]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
      g.instanceCount = n;
      mesh.visible = true;
    }
  };

  return {
    materials: [bark, card],
    paint,
    /** The graphics chip lost its pictures. */
    restore() { painted = 0; },
    /** Plants all trees of one square. `spots` holds four numbers for each and `feet` three, as the shader reads them. */
    plant(spots: Float32Array, feet: Float32Array, sphere: THREE.Sphere): CardCell {
      const kinds = new Set<number>();
      for (let i = 0; i < spots.length; i += 4) {
        const shape = Math.floor(spots[i + 2] / 100);
        // A tree of the place's usual shape looks the same whether or not the file names it.
        if (shape === shapes.usual) spots[i + 2] -= 100 * shape;
        kinds.add(shape);
      }
      kinds.forEach(know);
      const aTree = new THREE.InstancedBufferAttribute(spots, 4), aGround = new THREE.InstancedBufferAttribute(feet, 3), flat = new THREE.InstancedBufferGeometry(), low = new THREE.InstancedBufferGeometry();
      flat.setAttribute("position", quad).setAttribute("aTree", aTree).setAttribute("aGround", aGround);
      low.setAttribute("position", round.attributes.position).setAttribute("normal", round.attributes.normal).setAttribute("aLeaf", roundLeaf).setAttribute("aTree", aTree).setAttribute("aGround", aGround);
      flat.instanceCount = low.instanceCount = spots.length / 4;
      flat.boundingSphere = low.boundingSphere = sphere;
      const mesh = new THREE.Mesh(flat, card), shadow = shadowOf(style + shadowVertex, low, grown);
      mesh.renderOrder = 11;
      scene.add(mesh);
      if (cast) {
        // Only the sun looks at this one.
        const dark = new THREE.Mesh(low, cast);
        dark.layers.mask = 0;
        dark.userData.casts = cast;
        mesh.add(dark);
      }
      const cell = { middle: sphere.center, card: mesh, shadow };
      cells.add(cell);
      stale = true;
      return cell;
    },
    remove(cell: CardCell) {
      cells.delete(cell);
      stale = true;
      cell.card.removeFromParent();
      cell.shadow.removeFromParent();
      cell.card.geometry.dispose();
      cell.shadow.geometry.dispose();
      for (const m of [cell.shadow.material].flat()) m.dispose();
    },
    follow(eye: THREE.Vector3, most: number, shade: number) {
      for (const c of cells) { const away = eye.distanceTo(c.middle); c.card.visible = away < most; c.shadow.visible = away < shade; }
      sort(eye);
    },
    status: () => ({ kinds: rows.length, near: [...close.values()].reduce((n, c) => n + c.mesh.geometry.instanceCount, 0), cells: cells.size }),
    dispose() { for (const c of close.values()) { c.mesh.removeFromParent(); c.mesh.geometry.dispose(); } target?.dispose(); blank.dispose(); card.dispose(); cast?.dispose(); closeCast?.dispose(); round.dispose(); },
  };
}
/** Room for every shape, with its four conifers. */
export const ROWS = 20;

