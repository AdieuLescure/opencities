/** The pupils in the common room. Everybody has a body and a mood of their own: at each table one of them talks and the others listen, look at a phone, write or drink. */
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { folkOf, type Moves, type Puppet } from "../explore/folk.ts";
import type { Look } from "../explore/looks.ts";
import type { Foot } from "../explore/steps.ts";
import type { Picture } from "../explore/tailor.ts";
import { type Arms, armsOf } from "../hall/match/arms.ts";
import { CHAIRS, STANDING } from "./plan.ts";

/** What they wear. Everything is made up. */
export const LOOKS: Look[] = [
  { name: "lilac hoodie", who: "b", woman: true, size: 0.95, top: { kind: "hoodie", color: 0x9a86c8, second: 0xffffff }, legs: { kind: "jeans", color: 0x6d8fb5 }, shoes: { color: 0xf0ede6, sole: 0xffffff } },
  { name: "green sweater", who: "c", woman: true, size: 0.96, hair: { color: 0x4a2a18 }, top: { kind: "sweat", color: 0x4d7d5f }, legs: { kind: "wide", color: 0xe3d8c2, waist: 0.2 }, shoes: { color: 0xffffff, sole: 0xffffff } },
  { name: "striped tee", who: "d", woman: true, size: 0.97, hair: { color: 0xa8643a, cut: 0 }, top: { kind: "tee", sleeve: 1.6, color: 0xf4f1ea, second: 0x24365c, pattern: "stripes" }, legs: { kind: "jeans", color: 0x33415c }, shoes: { color: 0xd8433b, sole: 0xffffff } },
  { name: "black puffer", who: "b", woman: true, size: 0.98, hair: { color: 0x15110f, cut: 0.35 }, skin: 0.8, top: { kind: "puffer", color: 0x23262e, zip: 0x8a8f98 }, legs: { kind: "leggings", color: 0x1b1c22 }, shoes: { color: 0xf5f3ee, sole: 0xffffff } },
  { name: "blond with a bun", who: "c", woman: true, size: 0.94, hair: { color: 0xd8ad62, cut: 1, left: 0.06, bun: "high" }, top: { kind: "hoodie", color: 0xe9b8bf, second: 0xffffff }, legs: { kind: "joggers", color: 0x9a9ca2 }, shoes: { color: 0xffffff, sole: 0xe9b8bf } },
  { name: "denim jacket", who: "d", woman: true, size: 0.96, hair: { color: 0x2b1a12 }, top: { kind: "jacket", color: 0x6f90b4, inner: 0xf6f4ee, open: true, vee: 0.4 }, legs: { kind: "wide", color: 0x2a2b31, waist: 0.2 }, shoes: { color: 0x23262b, sole: 0xf2f0ea } },
  { name: "red checked shirt", who: "b", woman: true, size: 0.96, hair: { color: 0xb5512b, long: 0.7 }, top: { kind: "shirt", color: 0xb23a3a, second: 0x2a2226, pattern: "check", sleeve: 1.9, collar: 0xb23a3a, vee: 0.25, inner: 0xf2f0ea }, legs: { kind: "jeans", color: 0x26344f }, shoes: { color: 0x7a5233, sole: 0x3b2718 } },
  { name: "mustard sweater", who: "d", woman: true, size: 0.95, hair: { color: 0x15110f }, skin: 0.72, top: { kind: "sweat", color: 0xd29a3a }, legs: { kind: "jeans", color: 0x4b6a94 }, shoes: { color: 0xf0ede6, sole: 0xffffff } },
  { name: "grey hoodie", who: "a", size: 0.99, top: { kind: "hoodie", color: 0x8d9197, second: 0xffffff }, legs: { kind: "jeans", color: 0x33415c }, shoes: { color: 0xf3f1ec, sole: 0xffffff } },
  { name: "navy sweatshirt", who: "e", size: 1.0, top: { kind: "sweat", color: 0x243352, second: 0xf4f1ea, pattern: "chest" }, legs: { kind: "joggers", color: 0x73767c }, shoes: { color: 0xffffff, sole: 0xffffff } },
  { name: "green bomber", who: "h", size: 0.98, hair: { color: 0x2a1c14 }, top: { kind: "puffer", color: 0x55643f, zip: 0x20301f }, legs: { kind: "chinos", color: 0x2d2f36 }, shoes: { color: 0x23262b, sole: 0xf2f0ea } },
  { name: "white tee", who: "i", size: 0.99, hair: { cut: 0.6, left: 0.09, color: 0x4b2f1e }, top: { kind: "tee", color: 0xf4f2ec }, legs: { kind: "jeans", color: 0x5b7499 }, shoes: { color: 0x2b2f3a, sole: 0xffffff } },
  { name: "red hoodie", who: "f", size: 1.0, hair: { color: 0x15110f, cut: 0.7 }, top: { kind: "hoodie", color: 0xb5383b, second: 0xffffff }, legs: { kind: "joggers", color: 0x1c1f27, stripe: 0xffffff }, shoes: { color: 0x1c1f27, sole: 0xffffff } },
  { name: "cap turned back", who: "a", size: 0.97, hair: { color: 0xc99a52 }, hat: { kind: "cap", color: 0x23262b, trim: 0x23262b, back: true }, top: { kind: "tee", color: 0x2e7d74, second: 0xf0c04a, pattern: "bands", sleeve: 0.95 }, legs: { kind: "wide", color: 0xb7a47e }, shoes: { color: 0x8a2f2f, sole: 0xf2f0ea } },
  { name: "black jacket", who: "e", size: 1.01, skin: 0.7, hair: { color: 0x120e0c }, top: { kind: "jacket", color: 0x26282e, inner: 0xe8e4da, open: true, vee: 0.4 }, legs: { kind: "jeans", color: 0x2a3550 }, shoes: { color: 0xf3f1ec, sole: 0xffffff } },
  { name: "sky blue shirt", who: "i", size: 1.0, hair: { color: 0x7a4a26 }, top: { kind: "shirt", color: 0xa9c4de, sleeve: 1.4, collar: 0xa9c4de, vee: 0.2, inner: 0xffffff }, legs: { kind: "chinos", color: 0xc9b48c }, shoes: { color: 0x5b3a24, sole: 0xe9dfcc } },
  { name: "purple sweatshirt", who: "h", size: 0.97, skin: 0.85, hair: { color: 0x1a1412 }, top: { kind: "sweat", color: 0x5a3f78 }, legs: { kind: "joggers", color: 0x3a3d45 }, shoes: { color: 0xffffff, sole: 0x9a86c8 } },
  { name: "sand hoodie", who: "f", size: 0.98, hair: { color: 0x5a3a22, cut: 0.4 }, top: { kind: "hoodie", color: 0xcbb792, second: 0x5a4a34 }, legs: { kind: "jeans", color: 0x20293c }, shoes: { color: 0xe8e6e0, sole: 0xffffff } },
];

type Does = "talk" | "listen" | "lean" | "phone" | "write" | "drink";
type V = [number, number, number];
type Pupil = { look: Look; row: number; puppet: Puppet | null; arms: Arms | null; feet: [Foot, Foot]; x: number; z: number; turn: number; group: number; sits: boolean; /** What they do when nobody at the table interests them. */ habit: Does; does: Does; until: number; time: number; hands: [V, V]; bend: number; twist: number; gaze: V; big: number; laugh: number; phone: number; waited: number };
/** How far hips go down to sit on these chairs. */
const SEATED = 0.4;
const ease = (a: number, b: number, dt: number, rate: number) => a + (b - a) * (1 - Math.exp(-dt * rate));

export function pupilsOf(scene: THREE.Scene, load: { read: (file: string) => Promise<Pick<GLTF, "scene" | "animations">>; pixels: (t: THREE.Texture) => Picture | null; spell: () => number }) {
  const spots = [...CHAIRS.filter((c) => c.taken).map((c) => ({ x: c.x, z: c.z, turn: c.turn, group: c.table, sits: true })), ...STANDING.map((p) => ({ ...p, group: 100 + p.group, sits: false }))];
  const folk = folkOf(scene, { uHorizon: { value: new THREE.Color(1, 1, 1) }, uFar: { value: 1e6 } }, spots.length, { ...load, looks: LOOKS, copies: 12 });
  // The room's own floor already has everybody's shadow.
  let seed = 31; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const list: Pupil[] = [], uses = new Map<Look, number>();
  spots.forEach((s, row) => {
    // The same clothes are as far apart as they can be, and never twice at a table.
    const far = (l: Look) => Math.min(99, ...list.filter((p) => p.look === l).map((p) => (p.group === s.group ? -9 : Math.hypot(p.x - s.x, p.z - s.z)))), look = [...LOOKS].sort((a, b) => (uses.get(a) ?? 0) * 3 - Math.min(9, far(a)) - ((uses.get(b) ?? 0) * 3 - Math.min(9, far(b))) + (random() - 0.5) * 0.01)[0]; uses.set(look, (uses.get(look) ?? 0) + 1);
    const sn = Math.sin(s.turn), cs = Math.cos(s.turn), foot = (k: number): Foot => { const side = k ? -1 : 1, lx = side * (0.1 + random() * 0.03), lz = s.sits ? 0.3 + random() * 0.14 : random() * 0.08 - 0.04, x = (s.x + lx * cs + lz * sn) / look.size, z = (s.z - lx * sn + lz * cs) / look.size; return { down: true, x, y: 0, z, turn: s.turn + side * 0.16, slope: 0, pitch: 0, bend: 0, ax: x, ay: 0.08, az: z, way: 0, part: 0, from: { x: 0, y: 0, z: 0, pitch: 0, turn: 0, bend: 0 }, settling: false, goal: null, left: 0, ahead: 0, gone: 0, shift: 0, room: 0, clear: 0, over: 0, strain: 0, used: 0 }; };
    const r = random(), habit: Does = !s.sits ? "listen" : r < 0.24 ? "phone" : r < 0.36 ? "write" : r < 0.54 ? "drink" : r < 0.76 ? "lean" : "listen";
    list.push({ look, row, puppet: null, arms: null, feet: [foot(0), foot(1)], x: s.x, z: s.z, turn: s.turn, group: s.group, sits: s.sits, habit, does: habit, until: random() * 5, time: random() * 50, hands: [[0.16, 0.72, 0.34], [-0.16, 0.72, 0.34]], bend: 0.12, twist: 0, gaze: [0, 1.1, 1], big: 0.6 + random() * 0.6, laugh: 0, phone: habit === "phone" ? 1 : 0, waited: 0 });
  });
  const groups = [...new Set(list.map((p) => p.group))].map((id) => { const who = list.filter((p) => p.group === id); return { who, speaker: Math.floor(random() * who.length), until: random() * 5, joke: 0 }; });
  const at = new Map(groups.flatMap((g) => g.who.map((p) => [p, g] as const)));

  // Phones and cups that somebody holds.
  const phone = new THREE.InstancedMesh(new THREE.BoxGeometry(0.074, 0.152, 0.009), new THREE.MeshLambertMaterial({ color: "#1a1c20" }), list.length), glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.066, 0.142).translate(0, 0, 0.0052), new THREE.MeshBasicMaterial({ color: "#a9c3df" }), list.length), cup = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.036, 0.027, 0.095, 14), new THREE.MeshLambertMaterial({ color: "#efece4" }), list.length), things = [phone, glow, cup];
  const none = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(), side = new THREE.Vector3(), out = new THREE.Vector3();
  for (const t of things) { t.frustumCulled = false; for (let i = 0; i < list.length; i++) t.setMatrixAt(i, none); scene.add(t); }
  let turn = 0, dressedAll = false;

  const dress = () => { let all = true; for (const p of list) { if (p.puppet) continue; const made = folk.puppet(p.look, random()); if (!made) { all = false; continue; } p.puppet = made; let top: THREE.Object3D = made.bones[0], s: THREE.Skeleton | null = null; while (top.parent) top = top.parent; top.traverse((o) => { if (o instanceof THREE.SkinnedMesh) s = o.skeleton; }); p.arms = armsOf(made.bones, (s as unknown as THREE.Skeleton).boneInverses); p.feet.forEach((f, k) => { f.ay = made.shoes[k].high; }); p.waited = 1; } dressedAll = all || folk.complete; };

  /** One moment of one of them. */
  const live = (p: Pupil, dt: number) => {
    const g = at.get(p)!, me = g.who.indexOf(p), s = p.puppet!.size, sn = Math.sin(p.turn), cs = Math.cos(p.turn), talks = g.who.length > 1 && g.speaker === me; p.time += dt; p.until -= dt;
    if (p.until < 0) { p.does = p.habit; if (p.habit !== "listen" && Math.random() < 0.45) p.does = Math.random() < 0.5 ? "listen" : "lean"; p.until = 3 + Math.random() * 7; }
    const does: Does = talks && p.habit !== "phone" ? "talk" : p.does, speaker = g.who[g.speaker], t = p.time;
    // Where they look: at whoever talks, at one of the others while they talk themselves, or at what they hold.
    const other = talks ? g.who[(me + 1 + (Math.floor(t / 2.6) % Math.max(1, g.who.length - 1))) % g.who.length] : speaker, sees = (o: Pupil): V => { const x = o.x - p.x, z = o.z - p.z; return [x * cs - z * sn, (o.sits ? 1.12 : 1.5) * o.look.size, x * sn + z * cs]; };
    let gaze: V = other === p ? [Math.sin(t * 0.2) * 0.8, 1.0, 1.6] : sees(other), lean = 0.13, twist = 0, hands: [V, V] = [[0.15, 0.715, 0.34], [-0.13, 0.715, 0.36]];
    const wave = (k: number, f: number) => Math.sin(t * f + k * 2.1) * 0.6 + Math.sin(t * f * 1.7 + k * 4.2) * 0.4;
    if (does === "talk") { const e = p.big * (0.55 + 0.45 * Math.sin(t * 0.9)); hands = [[0.2 + 0.05 * wave(0, 3.1) * e, 0.82 + 0.06 * wave(1, 3.7) * e, 0.36 + 0.05 * wave(2, 2.6)], [-0.2 - 0.05 * wave(3, 2.9) * e, (Math.sin(t * 0.5) > 0 ? 0.83 : 0.715) + 0.06 * wave(4, 3.4) * e * (Math.sin(t * 0.5) > 0 ? 1 : 0), 0.37 + 0.05 * wave(5, 2.4)]]; lean = 0.16 + 0.04 * wave(6, 1.1); twist = 0.12 * wave(7, 0.7); }
    else if (does === "phone") { hands = [[0.052, 0.79, 0.29], [-0.052, 0.79 + 0.005 * wave(0, 6), 0.29]]; gaze = [0, 0.82, 0.42]; lean = 0.18; if (Math.sin(t * 0.37) > 0.86) gaze = sees(other); }
    else if (does === "write") { hands = [[0.13, 0.715, 0.33], [-0.1 + 0.05 * ((t * 0.5) % 1), 0.72 + 0.008 * Math.abs(Math.sin(t * 9)), 0.34 + 0.02 * Math.sin(t * 0.25)]]; gaze = [-0.05, 0.7, 0.42]; lean = 0.22; if (Math.sin(t * 0.3) > 0.8) gaze = sees(other); }
    else if (does === "drink") { const sip = Math.max(0, Math.sin(t * 0.55) - 0.82) / 0.18; hands[1] = [-0.12 + 0.07 * sip, 0.735 + 0.2 * sip, 0.36 - 0.13 * sip]; lean = 0.13 - 0.06 * sip; }
    else if (does === "lean") { const chin = Math.sin(t * 0.13 + p.row) > 0; hands = chin ? [[0.075, 0.86, 0.23], [-0.1, 0.715, 0.32]] : [[0.02, 0.715, 0.31], [-0.02, 0.73, 0.34]]; lean = 0.2; }
    // A joke makes the whole table laugh for a moment.
    p.laugh = ease(p.laugh, g.joke > 0 && does !== "phone" ? 1 : 0, dt, 5); if (p.laugh > 0.02) { lean += p.laugh * (-0.17 + 0.05 * Math.sin(t * 13)); gaze = [gaze[0], gaze[1] + 0.12 * p.laugh, gaze[2]]; }
    if (!p.sits) { lean = 0.03 + 0.03 * wave(1, 0.5) + 0.06 * p.laugh * Math.sin(t * 13); hands = does === "talk" ? [[hands[0][0], 1.16 + 0.1 * wave(1, 3.7), 0.32], [-0.2, Math.sin(t * 0.5) > 0 ? 1.14 + 0.1 * wave(4, 3.4) : 0.82, Math.sin(t * 0.5) > 0 ? 0.32 : 0.06]] : (p.row % 2 ? [[0.03, 1.12, 0.17], [-0.03, 1.09, 0.2]] : [[0.23, 0.82, 0.05], [-0.23, 0.82, 0.05]]); }
    const rate = does === "talk" ? 9 : 4.5; hands.forEach((h, k) => h.forEach((v, j) => { p.hands[k][j] = ease(p.hands[k][j], v, dt, rate); })); p.bend = ease(p.bend, lean, dt, 3); p.twist = ease(p.twist, twist + Math.max(-0.35, Math.min(0.35, Math.atan2(gaze[0], Math.max(0.3, gaze[2])) * 0.25)), dt, 2.5); gaze.forEach((v, j) => { p.gaze[j] = ease(p.gaze[j], v, dt, 4); });
    const place = ([x, y, z]: V) => ({ x: (p.x + x * cs + z * sn) / s, y: y / s, z: (p.z - x * sn + z * cs) / s }), reach = p.hands.map((h) => ({ ...place(h), much: 1 })) as [{ x: number; y: number; z: number; much: number }, { x: number; y: number; z: number; much: number }], see = place(p.gaze);
    const moves: Moves = { lower: p.sits ? SEATED / s : 0.004 * Math.sin(t * 0.8), back() { p.arms!.bend(p.turn, p.twist, p.bend, 0.03 * Math.sin(t * 0.31 + p.row)); }, arms() { p.arms!.look(p.turn, see.x, see.y, see.z, 0.85); p.arms!.hold(p.turn, reach); } };
    p.puppet!.pose(dt, { x: p.x / s, y: 0, z: p.z / s, turn: p.turn }, p.feet, 0, 0, moves);
    // What they hold goes where the palms really are.
    if (p.habit === "phone" || p.habit === "drink") {
      const [a, b] = p.arms!.palms().map((v) => v.multiplyScalar(s)), i = p.row;
      if (p.habit === "drink") { const tip = Math.max(0, (b.y - 0.8) / 0.13); q.setFromAxisAngle(side.set(cs, 0, -sn), -Math.min(0.8, tip * 0.7)); cup.setMatrixAt(i, m.compose(pos.copy(b).add(out.set(cs * 0.035, 0.005, -sn * 0.035)), q, one)); cup.instanceMatrix.needsUpdate = true; }
      else { const flat = does === "phone" ? 0 : 1; pos.copy(flat ? b : a.add(b).multiplyScalar(0.5)); out.set(-sn, flat ? 5 : 0.85, -cs).normalize(); side.set(-cs, 0, sn); up.crossVectors(out, side).normalize(); m.makeBasis(side, up, out).setPosition(pos.addScaledVector(up, 0.03).addScaledVector(out, flat ? 0.012 : 0.004)); phone.setMatrixAt(i, m); glow.setMatrixAt(i, m); phone.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = true; }
    }
  };

  return {
    folk, list,
    /** Whether everybody who can be dressed is there. */
    get complete() { return dressedAll; },
    /** One moment. `eye` is the camera: those close to it move in every picture, and the others take turns. */
    step(dt: number, eye: THREE.Camera) {
      if (!dressedAll) dress();
      turn++;
      for (const g of groups) { g.until -= dt; g.joke -= dt; if (g.until < 0) { const last = g.speaker; g.speaker = Math.floor(Math.random() * g.who.length); g.until = 2.5 + Math.random() * 5; if (g.speaker !== last && Math.random() < 0.3) g.joke = 1.2 + Math.random() * 1.4; } }
      const e = eye.matrixWorld.elements, cx = e[12], cz = e[14], fx = -e[8], fz = -e[10], moved: { row: number; puppet: Puppet }[] = [], people: { look: Look; row: number; x: number; y: number; z: number; level: number }[] = [];
      for (const p of list) {
        if (!p.puppet) continue; const x = p.x - cx, z = p.z - cz, far = Math.hypot(x, z), seen = far < 2.5 || x * fx + z * fz > -0.5, often = far < 4 ? 1 : far < 8 ? 3 : 5; p.waited += dt;
        if (!seen) continue;
        if ((turn + p.row) % often === 0 || p.waited > 0.5) { live(p, Math.min(0.12, p.waited)); p.waited = 0; moved.push({ row: p.row, puppet: p.puppet }); }
        people.push({ look: p.look, row: p.row, x: p.x, y: 0, z: p.z, level: far < 5.5 ? 0 : far < 12 ? 1 : 2 });
      }
      folk.show(moved, people);
    },
    dispose() { folk.dispose(); for (const t of things) { t.removeFromParent(); t.geometry.dispose(); (t.material as THREE.Material).dispose(); t.dispose(); } },
  };
}
export type Pupils = ReturnType<typeof pupilsOf>;

