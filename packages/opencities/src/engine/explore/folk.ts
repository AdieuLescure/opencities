import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { eased } from "./avatar.ts";
import { legsOf } from "./legs.ts";
import { LOOKS, type Look } from "./looks.ts";
import { type Foot, mixOf, type Shoe } from "./steps.ts";
import { stridesOf } from "./strides.ts";
import { type Body, bodyWork, coarser, dressWork, type Picture, type Shape, WIDE } from "./tailor.ts";

/** The nine people of the avatars. `looks.ts` dresses them as thirty others, who all have the build of whoever explores and move the same way. */
export const PEOPLE = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
/** Up to how many meters away the whole figure is drawn, and then the one made of fewer shapes. */
const CLOSE = 15, MIDDLE = 42;
/** How large the squares are that become one corner in the two simpler figures, in meters. */
const COARSE = [0.03, 0.068];
/** The people within this many meters move in every picture, and those farther away in every other one. */
const SMOOTH = 45;
/** How many of them have to be dressed before the first ones come. */
const ENOUGH = 8;
/** How long the page works on their clothes at a time, in milliseconds, so that it stays smooth. */
const SPELL = 5;
/** How many moments of standing, and of a walk, a trot and a run, are kept. */
const STANDS = 60, WALKS = 32;
/** How someone stands: to the side, ahead and turned out, as whoever explores does. */
const REST = [0, 1].map((k) => ({ wide: (k ? -1 : 1) * 0.105, ahead: k ? 0.065 : 0.005, out: (k ? -1 : 1) * (k ? 0.24 : 0.12) }));

/** What a body does at every moment of a movement: ten numbers for every bone, its place, turn and size. */
type Tape = Float32Array;
type Figure = ReturnType<typeof figureOf>;
const skinIn = (body: THREE.Object3D) => { let found: THREE.SkinnedMesh | null = null; body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) found = o; }); return found as THREE.SkinnedMesh | null; };

/** Reads one person: their shape, how they stand, walk, trot and run, and what a copy of their skeleton needs. */
export function figureOf(body: THREE.Object3D, standing: THREE.AnimationClip) {
  const skin = skinIn(body);
  if (!skin) throw new Error("This person has no skeleton.");
  const g = skin.geometry, n = g.getAttribute("position").count, numbers = (name: string, size: number) => { const a = g.getAttribute(name), out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return out; };
  const uv = numbers("uv", 2), whole: Omit<Shape, "color"> = { position: numbers("position", 3), normal: numbers("normal", 3), bone: Uint8Array.from(numbers("skinIndex", 4)), weight: numbers("skinWeight", 4), index: g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i) };
  const names = skin.skeleton.bones.map((b) => b.name), joints = skin.skeleton.boneInverses.map((m) => new THREE.Vector3().setFromMatrixPosition(m.clone().invert()).toArray());
  // Only the soles are needed to fit the legs, so a copy for every passer costs next to nothing.
  const low: number[] = [], p = new THREE.Vector3();
  for (let i = 0; i < n; i++) if (p.fromArray(whole.position, i * 3).applyMatrix4(skin.bindMatrix).y < 0.03) low.push(i);
  const soles = new THREE.BufferGeometry(), some = (from: ArrayLike<number>, size: number) => new Float32Array(low.flatMap((i) => Array.from({ length: size }, (_, k) => from[i * size + k])));
  soles.setAttribute("position", new THREE.BufferAttribute(some(whole.position, 3), 3)); soles.setAttribute("skinIndex", new THREE.BufferAttribute(some(whole.bone, 4), 4)); soles.setAttribute("skinWeight", new THREE.BufferAttribute(some(whole.weight, 4), 4));
  skin.geometry = soles;
  body.updateMatrixWorld(true);
  const legs = legsOf(body), bones = skin.skeleton.bones, hips = bones.find((b) => b.name === "Hips"), root = hips?.parent;
  if (!legs || !hips || !root) throw new Error("This person has no legs.");
  const unit = root.getWorldScale(new THREE.Vector3()).y, { walk, trot, run } = stridesOf(1 / unit, legs.high), moved = new Set(walk.tracks.map((t) => t.name.split(".")[0]));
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
  const stands = record(eased(body, standing), STANDS, () => { body.updateMatrixWorld(true); legs.ankles().forEach((a, k) => { taller += (legs.shoes[k].high - a.y) / 2 / STANDS / unit; }); }), walks = record(walk, WALKS), trots = record(trot, WALKS), runs = record(run, WALKS);
  body.updateMatrixWorld(true);
  return { body, whole, uv, names, joints, stands, walks, trots, runs, taller, long: standing.duration, moves: bones.map((b) => moved.has(b.name)), carried: bones.indexOf(hips), shoes: legs.shoes };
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

/** What a player on a court does with the body besides running. */
export type Moves = { lower: number; back(bones: THREE.Bone[]): void; arms(bones: THREE.Bone[]): void };
export type Puppet = ReturnType<typeof puppetOf>;
/** The skeleton of one passer. Their feet are planned like those of whoever explores, and the same legs stand on them. It is always as large as whoever explores: for a child, all spots and speeds are divided by the child's size, and the figure is made smaller when it is drawn. So a child takes shorter and quicker steps, and no shoe slides. */
export function puppetOf(figure: Figure, look: Look, size: number, /** So that not everybody breathes at once, from 0 to 1. */ start = 0) {
  const stage = new THREE.Group(), body = clone(figure.body), skin = skinIn(body)!, bones = skin.skeleton.bones, back = skin.skeleton.boneInverses.map((m) => m.clone().multiply(skin.bindMatrix)), m = new THREE.Matrix4();
  stage.add(body); stage.updateMatrixWorld(true);
  const legs = legsOf(body)!, rows = new Float32Array(bones.length * 12);
  const unit = bones.find((b) => b.name === "Hips")!.parent!.getWorldScale(new THREE.Vector3()).y;
  let time = start * figure.long;
  return {
    figure, look, size, bones, shoes: legs.shoes as [Shoe, Shoe], rest: REST,
    /** Where every bone is, as the three rows that move a corner of the figure, seen from the spot where they stand. */
    rows,
    /** One moment: `phase` counts rounds of two steps, and `speed` is in meters per second. All of it is divided by `size`. */
    pose(dt: number, at: { x: number; y: number; z: number; turn: number }, feet: Foot[], phase: number, speed: number, /** Changes the back before the legs are stood on the feet, and the arms and the head after it. `lower` bends the knees, in meters. */ more?: Moves) {
      time += dt;
      const stood = 1 - Math.min(1, speed / 0.9) ** 1.4;
      play(bones, figure.stands, STANDS, time / figure.long, 1);
      const { walk, trot, run } = mixOf(speed);
      if (stood < 1 && walk > 0) play(bones, figure.walks, WALKS, phase, 1 - stood, figure.moves, figure.carried);
      if (trot > 0) play(bones, figure.trots, WALKS, phase, trot / (walk + trot), figure.moves, figure.carried);
      if (run > 0) play(bones, figure.runs, WALKS, phase, run, figure.moves, figure.carried);
      stage.position.set(at.x, at.y, at.z); stage.rotation.y = at.turn;
      stage.updateMatrixWorld(true);
      more?.back(bones);
      legs.stand(feet, at.turn, 1, dt, figure.taller * stood - (more ? more.lower / unit : 0));
      stage.updateMatrixWorld(true);
      more?.arms(bones);
      bones.forEach((b, i) => {
        const e = m.multiplyMatrices(b.matrixWorld, back[i]).elements, o = i * 12;
        rows[o] = e[0]; rows[o + 1] = e[4]; rows[o + 2] = e[8]; rows[o + 3] = e[12] - at.x;
        rows[o + 4] = e[1]; rows[o + 5] = e[5]; rows[o + 6] = e[9]; rows[o + 7] = e[13] - at.y;
        rows[o + 8] = e[2]; rows[o + 9] = e[6]; rows[o + 10] = e[10]; rows[o + 11] = e[14] - at.z;
        for (let k = 0; k < 12; k++) rows[o + k] *= size;
      });
    },
  };
}

/** The same light as on whoever explores, and the haze of the city. A corner whose color has no alpha takes it from the picture. Every corner follows the bones of the passer it is drawn for. */
function cloth(uniforms: Record<string, THREE.IUniform>, bones: THREE.IUniform, map: THREE.Texture | null) {
  const made = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  made.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uBones: bones, uHorizon: uniforms.uHorizon, uFar: uniforms.uFar });
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
      attribute vec4 iAt, aBone, aWeight; uniform highp sampler2D uBones; varying float vFar;
      mat4 follow(float b) { int x = int(b + 0.5) * 3, y = int(iAt.w + 0.5); vec4 p = texelFetch(uBones, ivec2(x, y), 0), q = texelFetch(uBones, ivec2(x + 1, y), 0), r = texelFetch(uBones, ivec2(x + 2, y), 0); return transpose(mat4(p, q, r, vec4(0.0, 0.0, 0.0, 1.0))); }`)
      .replace("#include <beginnormal_vertex>", "mat4 how = follow(aBone.x) * aWeight.x + follow(aBone.y) * aWeight.y + follow(aBone.z) * aWeight.z + follow(aBone.w) * aWeight.w; vec3 objectNormal = mat3(how) * normal;")
      .replace("#include <begin_vertex>", "vec3 transformed = (how * vec4(position, 1.0)).xyz + iAt.xyz;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvFar = -mvPosition.z;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uHorizon; uniform float uFar; varying float vFar;")
      .replace("#include <map_fragment>", "diffuseColor.rgb = vColor.rgb;\n#ifdef USE_MAP\n vec4 worn = texture2D(map, vMapUv); if (vColor.a < 0.5) diffuseColor.rgb = worn.rgb;\n#endif").replace("#include <color_fragment>", "")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizon, smoothstep(uFar * 0.32, uFar * 1.25, vFar));");
  };
  made.customProgramCacheKey = () => "folk";
  return made;
}

/** One passer as they are drawn: where they are, their skeleton, and how far from the eye. */
export type Seen = { at: { x: number; z: number; turn: number }; y: number; puppet?: Puppet; steps: { feet: Foot[]; phase: number }; speed: number };
/** Draws passers as dressed copies of the avatars, everybody who wears the same at once. `read` gives the files, and `pixels` the points of a picture. */
export function folkOf(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>, most: number, { read, pixels, looks = LOOKS, copies: room = most, plain: simple, spell = () => SPELL }: { /** How long the page works on their clothes at a time, in milliseconds. */ spell?: () => number; /** Who there is, if not the people of the street. */ looks?: Look[]; /** How many can wear the same, if several share a skeleton. */ copies?: number; /** Who is only seen from some way off, and so needs no picture. */ plain?: (look: Look) => boolean; read: (file: string) => Promise<Pick<GLTF, "scene" | "animations">>; pixels: (t: THREE.Texture) => Picture | null }) {
  const group = new THREE.Group(), JOINTS = 24, table = new Float32Array(JOINTS * 3 * most * 4), bones = { value: new THREE.DataTexture(table, JOINTS * 3, most, THREE.RGBAFormat, THREE.FloatType) };
  bones.value.needsUpdate = true;
  type Drawn = { figure: Figure; look: Look; levels: { mesh: THREE.Mesh; geometry: THREE.InstancedBufferGeometry; at: THREE.InstancedBufferAttribute }[] };
  const drawn: Drawn[] = [], bodies: THREE.Object3D[] = [], owned: { dispose(): void }[] = [bones.value], rows = new Map<Seen, number>(), free = Array.from({ length: most }, (_, i) => most - 1 - i);
  let waiting = looks.length, gone = false, turn = 0; const eager: { count: number; go: () => void }[] = [];
  const tell = () => { for (const e of eager.splice(0)) if (looks.length - waiting >= e.count || gone) e.go(); else eager.push(e); };
  const plain = cloth(uniforms, bones, null), copies = (g: THREE.InstancedBufferGeometry) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("iAt", at); g.instanceCount = 0; return at; };
  owned.push(plain);
  const show = (geometry: THREE.InstancedBufferGeometry, material: THREE.Material, order: number) => { const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; group.add(mesh); owned.push(geometry); return mesh; };
  const bytes = (from: Float32Array) => Int8Array.from(from, (v) => Math.round(v * 127)), shares = (from: Float32Array) => Uint16Array.from(from, (v) => Math.round(v * 65535));
  const add = (figure: Figure, look: Look, shapes: Shape[], uv: Float32Array, picture: Uint8Array | null) => {
    if (!picture) { drawn.push({ figure, look, levels: shapes.map((s) => levelOf(s, plain, false, 0)) }); return; }
    // The city works in screen colors, so the picture is used as it is.
    const map = new THREE.DataTexture(picture, WIDE, WIDE); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 4; map.needsUpdate = true;
    // The graphics card keeps it, so the page doesn't have to.
    map.onUpdate = () => { map.onUpdate = null; map.image = { data: null as never, width: WIDE, height: WIDE }; };
    const textured = cloth(uniforms, bones, map), own = figure.whole.position.length / 3;
    owned.push(map, textured);
    drawn.push({ figure, look, levels: shapes.map((s, i) => levelOf(s, i ? plain : textured, !i, own, uv)) });
  };
  const levelOf = (s: Shape, material: THREE.Material, pictured: boolean, own: number, uv?: Float32Array) => {
    const geometry = new THREE.InstancedBufferGeometry(), color = new Uint8Array((s.color.length / 3) * 4);
    for (let k = 0; k < color.length / 4; k++) { for (let c = 0; c < 3; c++) color[k * 4 + c] = Math.round(Math.max(0, Math.min(1, s.color[k * 3 + c])) * 255); color[k * 4 + 3] = pictured && k < own ? 0 : 255; }
    geometry.setAttribute("position", new THREE.BufferAttribute(s.position, 3)); geometry.setAttribute("normal", new THREE.BufferAttribute(bytes(s.normal), 3, true)); geometry.setAttribute("color", new THREE.BufferAttribute(color, 4, true));
    geometry.setAttribute("aBone", new THREE.BufferAttribute(s.bone, 4)); geometry.setAttribute("aWeight", new THREE.BufferAttribute(shares(s.weight), 4, true));
    if (pictured) geometry.setAttribute("uv", new THREE.BufferAttribute(uv!, 2));
    geometry.setIndex(new THREE.BufferAttribute(s.position.length / 3 < 65536 ? Uint16Array.from(s.index) : s.index, 1));
    const at = copies(geometry);
    return { geometry, at, mesh: show(geometry, material, 12) };
  };
  // A soft dark spot under everybody, as under whoever explores.
  const spot = new THREE.InstancedBufferGeometry(), disc = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2); spot.setAttribute("position", disc.getAttribute("position")); spot.setIndex(disc.index);
  const spots = copies(spot), dark = new THREE.ShaderMaterial({ uniforms: { uFar: uniforms.uFar }, transparent: true, depthWrite: false, vertexShader: "attribute vec4 iAt; varying vec2 v; varying float vFar; void main() { v = position.xz / 0.42; vec4 p = modelViewMatrix * vec4(position + iAt.xyz + vec3(0.0, 0.04, 0.0), 1.0); vFar = -p.z; gl_Position = projectionMatrix * p; }", fragmentShader: "uniform float uFar; varying vec2 v; varying float vFar; void main() { gl_FragColor = vec4(0.05, 0.06, 0.08, 0.42 * smoothstep(1.0, 0.2, length(v)) * (1.0 - smoothstep(uFar * 0.32, uFar * 1.25, vFar))); }" });
  owned.push(dark);
  const under = show(spot, dark, 11);
  scene.add(group);
  /** Does some work a little at a time. */
  const calmly = async <T,>(work: Generator<void, T>): Promise<T | null> => { for (;;) { for (const until = performance.now() + spell(); performance.now() < until;) { const step = work.next(); if (step.done) return step.value; } await new Promise((next) => setTimeout(next, 12)); if (gone) return null; } };
  /** Every avatar comes from its own file, one after the other. Then they are dressed, in an order that mixes women, men and children from the start. */
  const ready = (async () => {
    const standing = read("clips/idle.glb"), known = new Map<string, { figure: Figure; body: Body }>(); standing.catch(() => {});
    const files = PEOPLE.filter((p) => looks.some((l) => l.who === p)).map((p) => { const f = read(`${p}.glb`); f.catch(() => {}); return [p, f] as const; });
    for (const [who, file] of files) {
      try {
        const [{ scene: body }, { animations }] = await Promise.all([file, standing]);
        if (gone) return;
        const map = (skinIn(body)?.material as THREE.MeshStandardMaterial | undefined)?.map ?? null, picture = map && pixels(map);
        if (!picture) throw new Error("no picture");
        bodies.push(body);
        const figure = figureOf(body, animations[0]), read_ = await calmly(bodyWork(figure.whole, figure.uv, figure.names, figure.joints, picture));
        if (!read_) return;
        known.set(who, { figure, body: read_ }); map.dispose(); (map.image as Partial<ImageBitmap> | null)?.close?.();
      } catch (e) { console.warn("A passer:", e); }
    }
    for (let i = 0; i < looks.length; i++) {
      const look = looks === LOOKS ? looks[(i * 7) % looks.length] : looks[i], one = known.get(look.who);
      try {
        const made = one && await calmly((function* () { const m = yield* dressWork(one.body, look, simple?.(look)), few: Shape[] = []; for (const c of COARSE) { yield; few.push(coarser(m.shape, c)); } yield; return { ...m, few }; })());
        if (gone) return;
        if (made) add(one.figure, look, made.picture ? [made.shape, ...made.few] : [made.few[0], ...made.few], made.uv, made.picture);
      } catch (e) { console.warn("A passer:", e); }
      waiting--; tell();
    }
  })().finally(() => { waiting = 0; tell(); });
  const leave = (p: Seen) => { const row = rows.get(p); if (row !== undefined) { rows.delete(p); free.push(row); } };
  return {
    group, ready,
    /** Once the first ones of the list are dressed, or nobody more will be. */
    dressed: (count: number) => new Promise<void>((go) => { eager.push({ count, go }); tell(); }),
    /** Whether somebody can be drawn already, with enough different people for a street. */
    get here() { return drawn.length > 0 && (waiting <= 0 || drawn.length >= ENOUGH); },
    /** Whether everybody is dressed. Until then the street fills one by one. */
    get complete() { return waiting <= 0; },
    /** Nobody could be loaded. */
    get failed() { return waiting <= 0 && !drawn.length; },
    /** Somebody new, in the clothes that the fewest others wear. Null if nobody else is dressed yet, because nobody comes twice before all of them were there. */
    dress(child: boolean, others: Iterable<Seen>, random: () => number): Puppet | null {
      const many = new Map<Drawn, number>(drawn.filter((d) => Boolean(d.look.child) === child).map((d) => [d, 0]));
      for (const o of others) for (const d of many.keys()) if (o.puppet?.look === d.look) many.set(d, many.get(d)! + 1);
      const least = Math.min(...many.values()), pick = [...many].filter(([, n]) => n === least);
      if (!pick.length || (waiting > 0 && least > 0)) return null;
      const { figure, look } = pick[Math.floor(random() * pick.length)][0];
      return puppetOf(figure, look, look.size * (0.98 + random() * 0.04), random());
    },
    leave,
    /** The skeleton of one certain person, or null if they aren't dressed yet. */
    puppet(look: Look, start = 0) { const d = drawn.find((q) => q.look === look); return d ? puppetOf(d.figure, look, look.size, start) : null; },
    /** Draws exactly those who are given, for a match. `moved` holds the skeletons that have changed and the row each of them has, and several people may share a row. The lowest level is the finest. */
    show(moved: { row: number; puppet: Puppet }[], people: { look: Look; row: number; x: number; y: number; z: number; level: number }[]) {
      for (const d of drawn) for (const l of d.levels) l.geometry.instanceCount = 0;
      for (const { row, puppet } of moved) table.set(puppet.rows.subarray(0, JOINTS * 12), row * JOINTS * 12);
      for (const p of people) { const l = drawn.find((d) => d.look === p.look)?.levels[p.level]; if (l && l.geometry.instanceCount < room) l.at.setXYZW(l.geometry.instanceCount++, p.x, p.y, p.z, p.row); }
      for (const d of drawn) for (const l of d.levels) { l.mesh.visible = l.geometry.instanceCount > 0; if (l.mesh.visible) l.at.needsUpdate = true; }
      if (moved.length) bones.value.needsUpdate = true;
    },
    /** Moves and draws everybody in view. `eye` is where the camera is and where it looks. */
    draw(people: Seen[], dt: number, eye: { x: number; z: number; dx: number; dz: number }) {
      for (const p of rows.keys()) if (!people.includes(p)) leave(p);
      for (const d of drawn) for (const l of d.levels) l.geometry.instanceCount = 0;
      turn++;
      let shown = 0, changed = false;
      people.forEach((p, i) => {
        const d = p.puppet && drawn.find((q) => q.look === p.puppet!.look);
        if (!d || !p.puppet) return;
        const x = p.at.x - eye.x, z = p.at.z - eye.z, far = Math.hypot(x, z);
        // Nobody sees who is behind the camera.
        if (far > 4 && x * eye.dx + z * eye.dz < 0) return;
        let row = rows.get(p); const fresh = row === undefined;
        if (row === undefined) { row = free.pop(); if (row === undefined) return; rows.set(p, row); }
        const o = row * JOINTS * 12;
        if (fresh || far < SMOOTH || (turn + i) % 2 === 0) { const { size } = p.puppet; p.puppet.pose(far < SMOOTH ? dt : dt * 2, { x: p.at.x / size, y: p.y / size, z: p.at.z / size, turn: p.at.turn }, p.steps.feet, p.steps.phase, p.speed / size); table.set(p.puppet.rows.subarray(0, JOINTS * 12), o); places.set(p, [p.at.x, p.y, p.at.z]); changed = true; }
        const l = d.levels[far < CLOSE ? 0 : far < MIDDLE ? 1 : 2], [px, py, pz] = places.get(p)!;
        l.at.setXYZW(l.geometry.instanceCount++, px, py, pz, row); spots.setXYZW(shown++, px, py, pz, row);
      });
      for (const d of drawn) for (const l of d.levels) { l.mesh.visible = l.geometry.instanceCount > 0; if (l.mesh.visible) l.at.needsUpdate = true; }
      spot.instanceCount = shown; under.visible = shown > 0; spots.needsUpdate = true;
      if (changed) bones.value.needsUpdate = true;
    },
    dispose() { gone = true; group.removeFromParent(); for (const o of owned) o.dispose(); for (const b of bodies) b.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.geometry.dispose(); o.skeleton.dispose(); } }); },
  };
}
/** Where each passer was when they last moved, since those far away move in every other picture. */
const places = new WeakMap<Seen, [number, number, number]>();
/** The points of a picture, to change what an avatar wears. */
export function pixelsOf(t: THREE.Texture) {
  const image = t.image as CanvasImageSource & { width: number; height: number }, canvas = document.createElement("canvas"), pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen || !image?.width) return null;
  canvas.width = canvas.height = 1024;
  pen.drawImage(image, 0, 0, 1024, 1024);
  return { width: 1024, height: 1024, data: pen.getImageData(0, 0, 1024, 1024).data };
}
