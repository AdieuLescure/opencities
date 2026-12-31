import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { eased } from "./avatar.ts";
import { legsOf } from "./legs.ts";
import type { Foot, Shoe } from "./steps.ts";
import { stridesOf } from "./strides.ts";

/** The nine people of the avatars. All of them wear what whoever explores wears. */
export const PEOPLE = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
/** Up to how many meters away the whole figure is drawn, and then the one made of fewer shapes. */
const CLOSE = 15, MIDDLE = 42;
/** How large the squares are that become one corner in the two simpler figures, in meters. */
const COARSE = [0.03, 0.068];
/** The people within this many meters move in every picture, and those farther away in every other one. */
const SMOOTH = 45;
/** How long a street waits for every face, in milliseconds. After that, five of them are enough. */
const PATIENCE = 6000;
/** How many moments of standing and of walking are kept. */
const STANDS = 60, WALKS = 32;
/** How someone stands: to the side, ahead and turned out, as whoever explores does. */
const REST = [0, 1].map((k) => ({ wide: (k ? -1 : 1) * 0.105, ahead: k ? 0.065 : 0.005, out: (k ? -1 : 1) * (k ? 0.24 : 0.12) }));

type Shape = { position: Float32Array; normal: Float32Array; bone: Uint8Array; weight: Float32Array; /** From 0 to 1, three for each corner. */ color: Float32Array; index: Uint32Array };
/** A figure with fewer shapes: all corners in one small cube become one, with the mean of their places, directions and colors. It needs no picture, so nothing smears where the picture has a seam. `size` is in the units of `position`. */
export function coarser(s: Shape, size: number): Shape {
  const at = new Map<string, number>(), to = new Uint32Array(s.position.length / 3), sums: number[][] = [];
  for (let i = 0; i < to.length; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => s.position[i * 3 + k]), key = `${Math.floor(x / size)},${Math.floor(y / size)},${Math.floor(z / size)}`;
    let n = at.get(key);
    if (n === undefined) { n = sums.length; at.set(key, n); sums.push([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, i]); }
    to[i] = n;
    const o = sums[n];
    for (let k = 0; k < 3; k++) { o[k] += s.position[i * 3 + k]; o[3 + k] += s.normal[i * 3 + k]; o[6 + k] += s.color[i * 3 + k]; }
    o[9]++;
  }
  const n = sums.length, out: Shape = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), bone: new Uint8Array(n * 4), weight: new Float32Array(n * 4), color: new Float32Array(n * 3), index: new Uint32Array(0) };
  sums.forEach((o, i) => {
    const long = Math.hypot(o[3], o[4], o[5]) || 1;
    for (let k = 0; k < 3; k++) { out.position[i * 3 + k] = o[k] / o[9]; out.normal[i * 3 + k] = o[3 + k] / long; out.color[i * 3 + k] = o[6 + k] / o[9]; }
    // The bones of one of the corners, because a mean of bones has no meaning.
    for (let k = 0; k < 4; k++) { out.bone[i * 4 + k] = s.bone[o[10] * 4 + k]; out.weight[i * 4 + k] = s.weight[o[10] * 4 + k]; }
  });
  const list: number[] = [], seen = new Set<string>();
  for (let i = 0; i < s.index.length; i += 3) {
    const [a, b, c] = [to[s.index[i]], to[s.index[i + 1]], to[s.index[i + 2]]];
    if (a === b || b === c || a === c) continue;
    const low = Math.min(a, b, c), turned = low === a ? `${a},${b},${c}` : low === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (!seen.has(turned)) { seen.add(turned); list.push(a, b, c); }
  }
  out.index = Uint32Array.from(list);
  return out;
}

/** What a body does at every moment of a movement: ten numbers for every bone, its place, turn and size. */
type Tape = Float32Array;
type Figure = ReturnType<typeof figureOf>;
const skinIn = (body: THREE.Object3D) => { let found: THREE.SkinnedMesh | null = null; body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) found = o; }); return found as THREE.SkinnedMesh | null; };

/** Reads one person: their shapes at three levels of detail, how they stand and walk, and what a copy of their skeleton needs. */
export function figureOf(body: THREE.Object3D, standing: THREE.AnimationClip, /** The picture as four numbers a point, or null without one. */ colors: { width: number; height: number; data: Uint8ClampedArray } | null) {
  const skin = skinIn(body);
  if (!skin) throw new Error("This person has no skeleton.");
  const g = skin.geometry, n = g.getAttribute("position").count, numbers = (name: string, size: number) => { const a = g.getAttribute(name), out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return out; };
  const uv = numbers("uv", 2), color = new Float32Array(n * 3).fill(1);
  if (colors) for (let i = 0; i < n; i++) {
    const wrap = (v: number) => v - Math.floor(v), o = (Math.min(colors.height - 1, Math.floor(wrap(uv[i * 2 + 1]) * colors.height)) * colors.width + Math.min(colors.width - 1, Math.floor(wrap(uv[i * 2]) * colors.width))) * 4;
    for (let k = 0; k < 3; k++) color[i * 3 + k] = colors.data[o + k] / 255;
  }
  const whole: Shape = { position: numbers("position", 3), normal: numbers("normal", 3), bone: Uint8Array.from(numbers("skinIndex", 4)), weight: numbers("skinWeight", 4), color, index: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i) };
  // Only the soles are needed to fit the legs, so a copy for every passer costs next to nothing.
  const low: number[] = [], p = new THREE.Vector3();
  for (let i = 0; i < n; i++) if (p.fromArray(whole.position, i * 3).applyMatrix4(skin.bindMatrix).y < 0.03) low.push(i);
  const soles = new THREE.BufferGeometry(), some = (from: ArrayLike<number>, size: number) => new Float32Array(low.flatMap((i) => Array.from({ length: size }, (_, k) => from[i * size + k])));
  soles.setAttribute("position", new THREE.BufferAttribute(some(whole.position, 3), 3)); soles.setAttribute("skinIndex", new THREE.BufferAttribute(some(whole.bone, 4), 4)); soles.setAttribute("skinWeight", new THREE.BufferAttribute(some(whole.weight, 4), 4));
  skin.geometry = soles;
  body.updateMatrixWorld(true);
  const legs = legsOf(body), bones = skin.skeleton.bones, hips = bones.find((b) => b.name === "Hips"), root = hips?.parent;
  if (!legs || !hips || !root) throw new Error("This person has no legs.");
  const unit = root.getWorldScale(new THREE.Vector3()).y, walk = stridesOf(1 / unit, legs.high).walk, moved = new Set(walk.tracks.map((t) => t.name.split(".")[0]));
  const mixer = new THREE.AnimationMixer(body), rest = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()] as const);
  let taller = 0;
  const record = (clip: THREE.AnimationClip, count: number, each?: () => void): Tape => {
    const out = new Float32Array(count * bones.length * 10), action = mixer.clipAction(clip).play();
    for (let f = 0; f < count; f++) {
      mixer.setTime((clip.duration * f) / count);
      bones.forEach((b, i) => { const o = (f * bones.length + i) * 10; b.position.toArray(out, o); b.quaternion.toArray(out, o + 3); b.scale.toArray(out, o + 7); });
      each?.();
    }
    action.stop(); mixer.uncacheClip(clip);
    bones.forEach((b, i) => { b.position.copy(rest[i][0]); b.quaternion.copy(rest[i][1]); b.scale.copy(rest[i][2]); });
    return out;
  };
  // The recorded way of standing sinks the shoes into the ground, so the hips come up by that much.
  const stands = record(eased(body, standing), STANDS, () => { body.updateMatrixWorld(true); legs.ankles().forEach((a, k) => { taller += (legs.shoes[k].high - a.y) / 2 / STANDS / unit; }); }), walks = record(walk, WALKS);
  body.updateMatrixWorld(true);
  return { body, whole, uv, stands, walks, taller, long: standing.duration, moves: bones.map((b) => moved.has(b.name)), carried: bones.indexOf(hips), levels: [whole, ...COARSE.map((c) => coarser(whole, c))], shoes: legs.shoes };
}

const turnA = new THREE.Quaternion(), turnB = new THREE.Quaternion();
/** Puts the skeleton in one moment of a tape, and `much` of the way toward it from where it is. */
function play(bones: THREE.Bone[], tape: Tape, count: number, at: number, much: number, only?: boolean[], carried = -1) {
  const f = (at - Math.floor(at)) * count, a = Math.floor(f) % count, b = (a + 1) % count, t = f - Math.floor(f);
  bones.forEach((bone, i) => {
    if (only && !only[i]) return;
    const o = (a * bones.length + i) * 10, q = (b * bones.length + i) * 10, mix = (k: number) => tape[o + k] + (tape[q + k] - tape[o + k]) * t;
    turnA.fromArray(tape, o + 3).slerp(turnB.fromArray(tape, q + 3), t);
    if (much >= 1) bone.quaternion.copy(turnA); else bone.quaternion.slerp(turnA, much);
    // The walk only carries the hips. Every other bone keeps its length.
    if (only && i !== carried) return;
    const x = mix(0), y = mix(1), z = mix(2);
    if (much >= 1) bone.position.set(x, y, z); else bone.position.set(bone.position.x + (x - bone.position.x) * much, bone.position.y + (y - bone.position.y) * much, bone.position.z + (z - bone.position.z) * much);
    if (!only) bone.scale.set(mix(7), mix(8), mix(9));
  });
}

export type Puppet = ReturnType<typeof puppetOf>;
/** The skeleton of one passer. Their feet are planned like those of whoever explores, and the same legs stand on them. */
export function puppetOf(figure: Figure, size: number, /** So that not everybody breathes at once, from 0 to 1. */ start = 0) {
  const stage = new THREE.Group(), body = clone(figure.body), skin = skinIn(body)!, bones = skin.skeleton.bones, back = skin.skeleton.boneInverses.map((m) => m.clone().multiply(skin.bindMatrix)), m = new THREE.Matrix4();
  stage.add(body); stage.scale.setScalar(size); stage.updateMatrixWorld(true);
  const legs = legsOf(body)!, rows = new Float32Array(bones.length * 12);
  for (const { shoe } of legs.pair) for (const k of ["high", "heel", "toe", "toeHigh", "tip"] as const) shoe[k] *= size;
  let time = start * figure.long;
  return {
    figure, bones, shoes: legs.shoes as [Shoe, Shoe], rest: REST.map((r) => ({ ...r, wide: r.wide * size, ahead: r.ahead * size })),
    /** Where every bone is, as the three rows that move a corner of the figure, seen from the spot where they stand. */
    rows,
    /** One moment: `phase` counts rounds of two steps, and `speed` is in meters per second. */
    pose(dt: number, at: { x: number; y: number; z: number; turn: number }, feet: Foot[], phase: number, speed: number) {
      time += dt;
      const stood = 1 - Math.min(1, speed / 0.9) ** 1.4;
      play(bones, figure.stands, STANDS, time / figure.long, 1);
      if (stood < 1) play(bones, figure.walks, WALKS, phase, 1 - stood, figure.moves, figure.carried);
      stage.position.set(at.x, at.y, at.z); stage.rotation.y = at.turn;
      stage.updateMatrixWorld(true);
      legs.stand(feet, at.turn, 1, dt, figure.taller * stood);
      stage.updateMatrixWorld(true);
      bones.forEach((b, i) => {
        const e = m.multiplyMatrices(b.matrixWorld, back[i]).elements, o = i * 12;
        rows[o] = e[0]; rows[o + 1] = e[4]; rows[o + 2] = e[8]; rows[o + 3] = e[12] - at.x;
        rows[o + 4] = e[1]; rows[o + 5] = e[5]; rows[o + 6] = e[9]; rows[o + 7] = e[13] - at.y;
        rows[o + 8] = e[2]; rows[o + 9] = e[6]; rows[o + 10] = e[10]; rows[o + 11] = e[14] - at.z;
      });
    },
  };
}

/** The same light as on whoever explores, and the haze of the city. Every corner follows the bones of the passer it is drawn for. */
function cloth(uniforms: Record<string, THREE.IUniform>, bones: THREE.IUniform, map: THREE.Texture | null) {
  const made = new THREE.MeshLambertMaterial(map ? { map } : { vertexColors: true });
  made.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uBones: bones, uHorizon: uniforms.uHorizon, uFar: uniforms.uFar });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 iAt, aBone, aWeight; uniform highp sampler2D uBones; varying float vFar;
      mat4 follow(float b) { int x = int(b + 0.5) * 3, y = int(iAt.w + 0.5); vec4 p = texelFetch(uBones, ivec2(x, y), 0), q = texelFetch(uBones, ivec2(x + 1, y), 0), r = texelFetch(uBones, ivec2(x + 2, y), 0); return transpose(mat4(p, q, r, vec4(0.0, 0.0, 0.0, 1.0))); }`)
      .replace("#include <beginnormal_vertex>", "mat4 how = follow(aBone.x) * aWeight.x + follow(aBone.y) * aWeight.y + follow(aBone.z) * aWeight.z + follow(aBone.w) * aWeight.w; vec3 objectNormal = mat3(how) * normal;")
      .replace("#include <begin_vertex>", "vec3 transformed = (how * vec4(position, 1.0)).xyz + iAt.xyz;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFar = -mvPosition.z;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uHorizon; uniform float uFar; varying float vFar;")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizon, smoothstep(uFar * 0.32, uFar * 1.25, vFar));");
  };
  made.customProgramCacheKey = () => "folk";
  return made;
}

/** One passer as they are drawn: where they are, their skeleton, and how far from the eye. */
export type Seen = { at: { x: number; z: number; turn: number }; y: number; puppet?: Puppet; steps: { feet: Foot[]; phase: number }; speed: number };
/** Draws passers as copies of the avatars, all copies of one figure at once. `read` gives the files, and `pixels` the points of a picture. */
export function folkOf(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>, most: number, { read, pixels }: { read: (file: string) => Promise<Pick<GLTF, "scene" | "animations">>; pixels: (t: THREE.Texture) => { width: number; height: number; data: Uint8ClampedArray } | null }) {
  const group = new THREE.Group(), JOINTS = 24, table = new Float32Array(JOINTS * 3 * most * 4), bones = { value: new THREE.DataTexture(table, JOINTS * 3, most, THREE.RGBAFormat, THREE.FloatType) };
  bones.value.needsUpdate = true;
  type Drawn = { figure: Figure; levels: { mesh: THREE.Mesh; geometry: THREE.InstancedBufferGeometry; at: THREE.InstancedBufferAttribute }[]; map: THREE.Texture | null };
  const drawn: Drawn[] = [], owned: { dispose(): void }[] = [bones.value], rows = new Map<Seen, number>(), free = Array.from({ length: most }, (_, i) => most - 1 - i);
  let waiting = PEOPLE.length, gone = false, turn = 0; const began = performance.now();
  const plain = cloth(uniforms, bones, null), copies = (g: THREE.InstancedBufferGeometry) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("iAt", at); g.instanceCount = 0; return at; };
  owned.push(plain);
  const show = (geometry: THREE.InstancedBufferGeometry, material: THREE.Material, order: number) => { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; group.add(mesh); owned.push(geometry); return mesh; };
  const add = (figure: Figure, map: THREE.Texture | null) => {
    const textured = map && cloth(uniforms, bones, map);
    if (map) owned.push(map); if (textured) owned.push(textured);
    drawn.push({ figure, map, levels: figure.levels.map((s, i) => {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(s.position, 3)); geometry.setAttribute("normal", new THREE.BufferAttribute(s.normal, 3));
      geometry.setAttribute("aBone", new THREE.BufferAttribute(s.bone, 4)); geometry.setAttribute("aWeight", new THREE.BufferAttribute(s.weight, 4));
      const close = !i && textured;
      if (close) geometry.setAttribute("uv", new THREE.BufferAttribute(figure.uv, 2)); else geometry.setAttribute("color", new THREE.BufferAttribute(s.color, 3));
      geometry.setIndex(new THREE.BufferAttribute(s.position.length / 3 < 65536 ? Uint16Array.from(s.index) : s.index, 1));
      const at = copies(geometry);
      return { geometry, at, mesh: show(geometry, close ? textured : plain, 12) };
    }) });
  };
  // A soft dark spot under everybody, as under whoever explores.
  const spot = new THREE.InstancedBufferGeometry(), disc = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2); spot.setAttribute("position", disc.getAttribute("position")); spot.setIndex(disc.index);
  const spots = copies(spot), dark = new THREE.ShaderMaterial({ uniforms: { uFar: uniforms.uFar }, transparent: true, depthWrite: false, vertexShader: "attribute vec4 iAt; varying vec2 v; varying float vFar; void main() { v = position.xz / 0.42; vec4 p = modelViewMatrix * vec4(position + iAt.xyz + vec3(0.0, 0.04, 0.0), 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }", fragmentShader: "uniform float uFar; varying vec2 v; varying float vFar; void main() { gl_FragColor = vec4(0.05, 0.06, 0.08, 0.42 * smoothstep(1.0, 0.2, length(v)) * (1.0 - smoothstep(uFar * 0.32, uFar * 1.25, vFar))); }" });
  owned.push(dark);
  const under = show(spot, dark, 11);
  scene.add(group);
  /** Everybody comes from their own file, one after the other, so that no picture takes long. */
  const ready = (async () => {
    const standing = read("clips/idle.glb"); standing.catch(() => {});
    const files = PEOPLE.map((p) => { const f = read(`${p}.glb`); f.catch(() => {}); return f; });
    for (const file of files) {
      try {
        const [{ scene: body }, { animations }] = await Promise.all([file, standing]);
        if (gone) return;
        const old = skinIn(body)?.material as THREE.MeshStandardMaterial | undefined, map = old?.map ?? null;
        // The city works in screen colors, so the picture is used as it is.
        if (map) { map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true; }
        add(figureOf(body, animations[0], map && pixels(map)), map);
      } catch (e) { console.warn("A passer:", e); }
      waiting--;
      await new Promise((next) => setTimeout(next, 30));
    }
  })();
  const leave = (p: Seen) => { const row = rows.get(p); if (row !== undefined) { rows.delete(p); free.push(row); } };
  return {
    group, ready,
    /** Whether somebody can be drawn already, with enough different faces for a street. */
    get here() { return drawn.length > 0 && (waiting <= 0 || (drawn.length >= 5 && performance.now() - began > PATIENCE)); },
    /** Nobody could be loaded. */
    get failed() { return waiting <= 0 && !drawn.length; },
    /** A skeleton for somebody new, with the face that the fewest others have. */
    dress(size: number, others: Iterable<Seen>, random: () => number) {
      const many = new Map<Figure, number>(drawn.map((d) => [d.figure, 0]));
      for (const o of others) if (o.puppet) many.set(o.puppet.figure, (many.get(o.puppet.figure) ?? 0) + 1);
      const least = Math.min(...many.values()), pick = [...many].filter(([, n]) => n === least);
      return puppetOf(pick[Math.floor(random() * pick.length)][0], size, random());
    },
    leave,
    /** Moves and draws everybody in view. `eye` is where the camera is and where it looks. */
    draw(people: Seen[], dt: number, eye: { x: number; z: number; dx: number; dz: number }) {
      for (const p of rows.keys()) if (!people.includes(p)) leave(p);
      for (const d of drawn) for (const l of d.levels) l.geometry.instanceCount = 0;
      turn++;
      let shown = 0, changed = false;
      people.forEach((p, i) => {
        const d = p.puppet && drawn.find((q) => q.figure === p.puppet!.figure);
        if (!d || !p.puppet) return;
        const x = p.at.x - eye.x, z = p.at.z - eye.z, far = Math.hypot(x, z);
        // Nobody sees who is behind the camera.
        if (far > 4 && x * eye.dx + z * eye.dz < 0) return;
        let row = rows.get(p); const fresh = row === undefined;
        if (row === undefined) { row = free.pop(); if (row === undefined) return; rows.set(p, row); }
        const o = row * JOINTS * 12;
        if (fresh || far < SMOOTH || (turn + i) % 2 === 0) { p.puppet.pose(far < SMOOTH ? dt : dt * 2, { x: p.at.x, y: p.y, z: p.at.z, turn: p.at.turn }, p.steps.feet, p.steps.phase, p.speed); table.set(p.puppet.rows.subarray(0, JOINTS * 12), o); places.set(p, [p.at.x, p.y, p.at.z]); changed = true; }
        const l = d.levels[far < CLOSE ? 0 : far < MIDDLE ? 1 : 2], [px, py, pz] = places.get(p)!;
        l.at.setXYZW(l.geometry.instanceCount++, px, py, pz, row); spots.setXYZW(shown++, px, py, pz, row);
      });
      for (const d of drawn) for (const l of d.levels) { l.mesh.visible = l.geometry.instanceCount > 0; if (l.mesh.visible) l.at.needsUpdate = true; }
      spot.instanceCount = shown; under.visible = shown > 0; spots.needsUpdate = true;
      if (changed) bones.value.needsUpdate = true;
    },
    dispose() { gone = true; group.removeFromParent(); for (const o of owned) o.dispose(); for (const d of drawn) d.figure.body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.geometry.dispose(); o.skeleton.dispose(); } }); },
  };
}
/** Where each passer was when they last moved, since those far away move in every other picture. */
const places = new WeakMap<Seen, [number, number, number]>();
