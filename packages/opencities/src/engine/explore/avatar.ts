import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { buildLight } from "../light.ts";
import { type Gear, gearOf } from "./gear/index.ts";
import type { Worn } from "./kit.ts";
import { poseOf } from "./gear/pose.ts";
import { jetsOf } from "./jets.ts";
import { type Going, PACES } from "./gait.ts";
import { legsOf } from "./legs.ts";
import { mixOf, stepsOf } from "./steps.ts";
import { stridesOf } from "./strides.ts";

export type Clip = "idle" | "run" | "jump";
/** What someone does: a recorded movement, or steps at a real speed. */
type Doing = Clip | "steps";
/** The movements that were recorded. */
const CLIPS = ["idle", "run", "jump"] as const;
/** Someone who gets going leans into it, and into a turn, by so much for every meter per second, every second, and never by more than this, in radians. */
const PRESS = 0.02, BANK = 0.028, MOST = 0.17, BANKED = 0.26;
/** Seconds into the jump clip: leaving the ground, tucked at the top, feet down, and standing again. */
const OFF = 0.53, TOP = 0.83, DOWN = 1.1, UP = 1.85;
type Light = ReturnType<typeof buildLight>["uniforms"];

/** Puts a person's head on the skeleton of an outfit, so both move as one. */
function wear(outfit: THREE.Object3D, head: THREE.Object3D) {
  const skin = (o: THREE.Object3D) => { let found: THREE.SkinnedMesh | null = null; o.traverse((x) => { if (x instanceof THREE.SkinnedMesh) found = x; }); return found as THREE.SkinnedMesh | null; };
  const clothes = skin(outfit), face = skin(head);
  if (!clothes || !face) throw new Error("This avatar has no skeleton.");
  const bones = new Map(clothes.skeleton.bones.map((b) => [b.name, b]));
  clothes.parent!.add(face);
  face.bind(new THREE.Skeleton(face.skeleton.bones.map((b) => bones.get(b.name)!), face.skeleton.boneInverses), face.bindMatrix);
}

/** Someone at rest was recorded with the arms held away from the body. They hang down for whoever walks at real speeds. */
export function eased(body: THREE.Object3D, clip: THREE.AnimationClip) {
  const made = clip.clone(), q = new THREE.Quaternion();
  for (const [side, by] of [["Left", -0.2], ["Right", 0.2]] as const) {
    const arm = body.getObjectByName(`${side}Arm`), track = made.tracks.find((t) => t.name === `${side}Arm.quaternion`);
    if (!arm?.parent || !track) continue;
    const over = arm.parent.getWorldQuaternion(new THREE.Quaternion()), turn = over.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), by)).multiply(over);
    for (let i = 0; i < track.values.length; i += 4) q.fromArray(track.values, i).premultiply(turn).toArray(track.values, i);
  }
  return made;
}

/** A person, about 1.7 meters tall. Every avatar has the same skeleton, so one set of movements fits all of them. A name such as "a+astronaut" puts person "a" in another outfit. The light on them comes from `lampOf`. `shelf` holds files that several people share. */
export async function loadAvatar(folder: string, name: string, renderer: THREE.WebGLRenderer, lights: Light, shelf?: { get(url: string): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> }, /** Also learns to walk, trot and run at real speeds, with feet that stay where they are put. */ strides = false) {
  const loader = new GLTFLoader(), read = (url: string) => shelf?.get(url) ?? loader.loadAsync(url), [person, outfit] = name.split("+");
  const [{ scene: body }, head, ...clips] = await Promise.all([read(`${folder}/${outfit ? `outfits/${outfit}` : person}.glb`), outfit ? read(`${folder}/heads/${person}.glb`) : null, ...CLIPS.map((c) => read(`${folder}/clips/${c}.glb`))]);
  if (head) wear(body, head.scene);
  const group = new THREE.Group(), skins: THREE.MeshLambertMaterial[] = [], owned: { dispose: () => void }[] = [];
  body.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const old = o.material as THREE.MeshStandardMaterial;
    // The city works in screen colors, so the picture is used as it is.
    if (old.map) { old.map.colorSpace = THREE.NoColorSpace; old.map.needsUpdate = true; if (!shelf) owned.push(old.map); }
    skins.push(o.material = new THREE.MeshLambertMaterial({ map: old.map }));
    o.frustumCulled = false;
    o.renderOrder = 12;
    owned.push(o.material);
    if (!shelf) { owned.push(o.geometry); old.dispose(); }
  });
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ vertexShader: "varying vec2 v; void main() { v = position.xz / 0.42; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 v; void main() { gl_FragColor = vec4(0.05, 0.06, 0.1, 0.5 * smoothstep(1.0, 0.1, length(v))); }", transparent: true, depthWrite: false }));
  dot.position.y = 0.04;
  dot.renderOrder = 11;
  owned.push(dot.geometry, dot.material);
  // Somersaults turn around the hips, not the feet.
  const middle = new THREE.Group();
  middle.position.y = 0.9;
  body.updateMatrixWorld(true);
  // How the body rests, because new gear is fitted to it.
  const bones: THREE.Object3D[] = [];
  body.traverse((o) => { if (o instanceof THREE.Bone) bones.push(o); });
  const hold = () => bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()] as const), put = (h: ReturnType<typeof hold>) => { bones.forEach((b, i) => { b.position.copy(h[i][0]); b.quaternion.copy(h[i][1]); b.scale.copy(h[i][2]); }); body.updateMatrixWorld(true); }, rest = hold();
  const seats = seatsOf(body);
  let gear: Worn | ((body: THREE.Object3D) => Gear) = "jetpack", jetpack = gearOf("jetpack", body), jets = jetsOf(renderer, lights, jetpack.trail?.color);
  const legs = strides ? legsOf(body) : null;
  body.position.y -= 0.9;
  middle.add(body);
  // Leaning into a turn comes after leaning forward.
  middle.rotation.order = "ZXY";
  group.add(middle, dot);
  const mixer = new THREE.AnimationMixer(body), actions = Object.fromEntries(CLIPS.map((c, i) => [c, mixer.clipAction(legs && c === "idle" ? eased(body, clips[i].animations[0]) : clips[i].animations[0])])) as Record<Clip, THREE.AnimationAction>;
  const root = body.getObjectByName("Hips")?.parent, made = legs && root ? stridesOf(1 / root.getWorldScale(new THREE.Vector3()).y, legs.high) : null, paces = made && (["walk", "trot", "run"] as const).map((g) => ({ g, action: mixer.clipAction(made[g]) }));
  // Standing still is as straight as it was recorded, with the feet a little apart.
  const steps = legs && made ? stepsOf(legs.shoes, legs.pair.map((l, k) => ({ wide: (k ? -1 : 1) * 0.105, ahead: k ? 0.065 : 0.005, out: (k ? -1 : 1) * (k ? 0.24 : 0.12) }))) : null;
  let now: Doing = "idle", landing = 0, left = 0, open = 0, tilt = 0, hovering = false, wearing = false, worn = 0, power = 0, burn = 0, nose = 0, tip = 0, lean = 0, bend = 0, bent = 0, seat: Seat | null = null, owed = 0, up = 0, pace = 0;
  /** How much of each movement there is right now. */
  const share: Record<Doing, number> = { idle: 1, run: 0, jump: 0, steps: 0 };
  /** For steps: how they move, the ground, how firmly the feet hold, the lean ahead and to the side, where they look, and what is left of a curb that the body still rises or sinks over. */
  const flat = () => group.position.y, still: Going = { speed: 0, aim: 0, pull: 0, turning: 0, off: 0 };
  let stood = 1, going = still, ground: (x: number, z: number) => number = flat, grip = 0, press = 0, bank = 0, look = 0, curb = 0, last = new THREE.Vector3(NaN, 0, 0), lastTurn = 0;
  /** How the neck was before it turned to look. */
  const craned: THREE.Quaternion[] = [];
  const neck = (["Spine01", "Spine", "neck", "Head"] as const).flatMap((n) => { const o = body.getObjectByName(n); return o ? [o] : []; }), spun = new THREE.Quaternion(), over = new THREE.Quaternion(), TALLER = new THREE.Vector3(0, 1, 0);
  /** The recorded way of standing sinks the shoes into the ground. The hips come up by this much, in the skeleton's own units. */
  let taller = 0;
  if (legs && steps) { body.position.y += 0.9; actions.idle.play(); for (const t of [0, 2.5, 5, 7.5]) { mixer.setTime(t); body.updateWorldMatrix(true, true); legs.ankles().forEach((a, k) => { taller += (legs.shoes[k].high - (a.y - group.getWorldPosition(new THREE.Vector3()).y - middle.position.y)) / 8; }); } actions.idle.time = 0; body.position.y -= 0.9; taller /= root!.getWorldScale(new THREE.Vector3()).y; }
  for (const a of [...Object.values(actions), ...(paces ?? []).map((q) => q.action)]) { a.play(); a.setEffectiveWeight(0); }
  actions.idle.setEffectiveWeight(1);
  /** How far they have sat down, each way. */
  const sat = { cross: 0, astride: 0, bench: 0, chair: 0 };
  const change = (to: Doing) => {
    if (to === now) return;
    now = to;
    if (to !== "steps" && share[to] < 0.02) { actions[to].time = 0; actions[to].timeScale = 1; }
  };
  /** Mixes the movements, and stands the feet on the ground. */
  const move = (dt: number) => {
    const quick = dt / (now === "jump" ? 0.09 : 0.2);
    let sum = 0;
    for (const d of Object.keys(share) as Doing[]) sum += share[d] = Math.max(0, Math.min(1, share[d] + (d === now ? quick : -quick)));
    const body_ = { x: group.position.x, y: group.position.y, z: group.position.z, turn: group.rotation.y }, on = share.steps / sum, { speed } = going, mix = mixOf(speed);
    // Whoever hardly moves mostly stands.
    const stand = steps ? 1 - Math.min(1, speed / 0.9) ** 1.4 : 1;
    stood = share.idle / sum + on * stand;
    actions.idle.setEffectiveWeight(stood); actions.run.setEffectiveWeight(share.run / sum); actions.jump.setEffectiveWeight(share.jump / sum);
    if (steps && legs) {
      const far = Math.hypot(body_.x - last.x, body_.y - last.y, body_.z - last.z), fresh = !(far < 1.5);
      if (now === "steps" && (fresh || share.steps < 1e-6 + quick)) { curb = 0; if (grip < 0.02 || fresh) { body.updateWorldMatrix(true, true); steps.start(legs.ankles(), body_, ground, speed > 1); } }
      else if (now === "steps") { const rose = body_.y - last.y; if (Math.abs(rose) > 0.035 + 0.5 * Math.hypot(body_.x - last.x, body_.z - last.z)) curb = Math.max(-0.5, Math.min(0.5, curb + rose)); }
      last.set(body_.x, body_.y, body_.z);
      if (now !== "steps") curb *= Math.exp(-dt * 9);
      else { const low = Math.max(-0.3, Math.min(0.3, steps.low(body_))); curb += (low - curb) * (1 - Math.exp(-dt * 10)); }
      if (now === "steps") steps.step(dt, body_, going, Math.sin(bank) * 0.83, ground);
      for (const { g, action } of paces!) { action.timeScale = 0; action.time = steps.phase % 1; action.setEffectiveWeight(on * (1 - stand) * mix[g]); }
      const to = now === "steps" ? 1 : 0;
      grip += Math.sign(to - grip) * Math.min(Math.abs(to - grip), dt / (to ? 0.16 : 0.1));
    }
    mixer.update(dt);
  };
  /** After everything that lays itself over the movement: where they look, and the legs. */
  const plant = (dt: number) => {
    if (!steps || !legs || grip <= 0) return;
    // The head turns first, then the shoulders, and the hips last.
    if (Math.abs(look) > 1e-3) neck.forEach((o, i) => { craned[i] = o.quaternion.clone(); o.parent!.getWorldQuaternion(over); spun.setFromAxisAngle(TALLER, look * [0.14, 0.2, 0.3, 0.36][i] * grip); o.quaternion.premultiply(spun.premultiply(over.clone().invert()).multiply(over)); o.updateWorldMatrix(false, false); });
    legs.stand(steps.feet, group.rotation.y, grip, dt, taller * stood);
  };
  return {
    group,
    /** The feet and the shapes of the shoes, while someone walks at real speeds. */
    feet: steps?.feet, shoes: legs?.shoes,
    /** Its trail, which stays behind in the city. */
    get jets() { return jets.points; },
    /** Changes what holds them up, at any moment. The new one grows in as if just put on. */
    wear(name: Worn | ((body: THREE.Object3D) => Gear)) {
      if (name === gear) return;
      gear = name;
      const scene = jets.points.parent;
      for (const s of Object.values(seats)) s.before();
      jetpack.before();
      const moving = hold();
      jetpack.dispose(); jets.dispose();
      // Fitted away from wherever the person is, because it measures the body where it stands.
      const place = body.position.clone();
      body.removeFromParent();
      body.position.y += 0.9;
      put(rest);
      jetpack = typeof name === "function" ? name(body) : gearOf(name, body); jets = jetsOf(renderer, lights, jetpack.trail?.color);
      body.position.copy(place);
      middle.add(body);
      put(moving);
      jetpack.after(0, 0, 0, 0);
      worn = owed = 0;
      scene?.add(jets.points);
    },
    /** `forward` leans the whole body, in radians. */
    play(clip: Clip, speed = 1, forward = 0) {
      going = still;
      bend = forward;
      pace = clip === "run" ? Math.min(1, speed / 1.8) : 0;
      // What glides carries them, so their legs rest.
      if (wearing && jetpack.glide !== undefined) { clip = "idle"; speed = 1; bend = pace * 0.12; }
      // Someone who stands still after a jump straightens up first.
      if (clip === "idle" && landing > 0) return;
      landing = 0;
      actions[clip].timeScale = speed;
      change(clip);
    },
    /** On foot at a real speed: standing, walking, trotting or running, with every step planned for how they move. `floor` gives the height of the ground under a shoe. */
    go(how: Going, floor: (x: number, z: number) => number = flat) {
      if (!steps || (wearing && jetpack.glide !== undefined)) return this.play(how.speed > 0.3 ? "run" : "idle", Math.max(0.4, how.speed / 8.6));
      going = how; ground = floor; bend = 0;
      pace = Math.min(1, how.speed / PACES.run);
      // Someone who stands still after a jump straightens up first.
      if (landing > 0 && how.speed < 0.3 && !how.aim) return;
      landing = 0;
      change("steps");
    },
    /** In the air. `rise` goes from 1 at the start of a jump to 0 at the top, and `high` is how far below the ground is. */
    fly(rise: number, high: number) {
      bend = 0;
      landing = 0;
      change("jump");
      // The shadow stays on the ground, and shows where someone will land.
      dot.position.y = 0.04 - high;
      dot.scale.setScalar(Math.min(8, 1 + high / 12));
      actions.jump.timeScale = 0;
      actions.jump.time = rise > 0 ? TOP - (TOP - OFF) * Math.min(1, rise) : DOWN - (DOWN - TOP) * Math.min(1, high / 5);
    },
    land() { landing = (UP - DOWN) / 1.3; change("jump"); actions.jump.time = DOWN; actions.jump.timeScale = 1.3; },
    /** `on` while the gear holds someone up, and `pack` while they have it with them, on the ground too. `turn` leans from -1 to 1, `ahead` is how fast they fly, up to 1, and `push` is how hard it burns. */
    hover(on: boolean, pack: boolean, turn: number, ahead: number, push: number) { hovering = on; wearing = pack; lean = turn; nose = ahead; power = push; },
    /** Sits down on something to ride, or stands up again with null. Whoever carries them moves the whole group. */
    sit(how: Seat | null) { seat = how; dot.visible = !how; if (how) { left = 0; going = still; change("idle"); } },
    /** Makes the person brighter, where the light is meant for something else. */
    bright(by: number) { for (const m of skins) m.color.setScalar(by); },
    /** Tells someone each time a shoe comes down on the ground. */
    footfall(told: (foot: number) => void) { if (steps) steps.struck = told; },
    /** A somersault. Quick jumps add up to more turns. */
    flip() { left += Math.PI * 2; },
    step(dt: number) {
      const trail = jetpack.trail ?? { big: 0.34, fast: 15, many: 1 }, far = jetpack.lean ?? 0.8;
      landing = Math.max(0, landing - dt);
      const glide = jetpack.glide, aloft = now === "jump" && !landing && !seat;
      up += (Number(aloft) - up) * Math.min(1, dt * 7);
      if (aloft) pace = 0;
      if (now !== "jump" || landing) { dot.position.y = 0.04; dot.scale.setScalar(1); }
      left = Math.max(0, left - dt * (4 + left * 1.2));
      open += (Number(hovering) - open) * Math.min(1, dt * 7);
      if (!hovering && open < 0.01) open = 0;
      worn += (Number(wearing) - worn) * Math.min(1, dt * 9);
      if (!wearing && worn < 0.01) worn = 0;
      burn += ((!wearing ? 0 : aloft ? power : glide === undefined ? 0 : pace * 0.5) - burn) * Math.min(1, dt * 10);
      tip += (nose - tip) * Math.min(1, dt * 5);
      tilt += ((hovering ? lean : 0) - tilt) * Math.min(1, dt * 4);
      bent += (bend - bent) * Math.min(1, dt * 8);
      const walks = now === "steps" && !seat, hold = (v: number) => Math.max(-MOST, Math.min(MOST, v)), soft = 1 - Math.exp(-dt * 7);
      press += ((walks ? hold(going.pull * PRESS) : 0) - press) * soft; bank += ((walks ? Math.max(-BANKED, Math.min(BANKED, -going.speed * going.turning * BANK)) : 0) - bank) * (1 - Math.exp(-dt * 5));
      look += ((walks ? Math.max(-0.8, Math.min(0.8, going.off * 0.8)) : 0) - look) * (1 - Math.exp(-dt * 9));
      middle.position.y = 0.9 + (seat ? 0 : (glide ?? 0) * worn);
      middle.rotation.x = seat ? 0 : -left + open * (0.06 + far * tip) + bent + press + grip * 0.07 * Math.max(0, Math.min(1, (going.speed - 2.2) / 3.4));
      middle.rotation.z = seat ? 0 : tilt * 0.6 + bank;
      legs?.before();
      craned.forEach((q, i) => neck[i].quaternion.copy(q)); craned.length = 0;
      for (const s of Object.values(seats)) s.before();
      jetpack.before();
      move(dt);
      if (!seat) middle.position.y -= curb * grip;
      jetpack.after(seat ? 0 : glide === undefined ? open : Math.max(open, worn), seat ? 0 : worn, burn, dt, { up, pace });
      // Only the way someone sits now is laid over, so the others let the movement through.
      for (const [how, s] of Object.entries(seats).reverse()) { const to = Number(how === seat), was = sat[how as keyof typeof seats], by = strides ? was + Math.sign(to - was) * Math.min(Math.abs(to - was), dt * 2.4) : to; sat[how as keyof typeof seats] = by; s.after(by * by * (3 - 2 * by)); }
      if (!seat) plant(dt);
      if (typeof seat === "function") seat(body, group);
      jets.follow(group.position, dt);
      // Slow trails, such as wisps and feathers, come less than once a step.
      owed = burn > 0.15 && worn > 0.5 && !seat ? owed + trail.many * (burn > 0.8 ? 2 : 1) : 0;
      for (; owed >= 1; owed--) jetpack.nozzles((at, way) => jets.puff(at, way, trail.big, trail.fast));
      jets.step(dt, group.position, 0.04 - dot.position.y);
    },
    dispose() { mixer.stopAllAction(); group.removeFromParent(); body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); }); jetpack.dispose(); jets.dispose(); owned.forEach((o) => o.dispose()); },
  };
}

/** The ways to sit on something. */
export type Seat = "cross" | "astride" | "bench" | "chair" | ((body: THREE.Object3D, group: THREE.Object3D) => void);
function seatsOf(body: THREE.Object3D) {
  return {
    // Legs folded, hands on the knees.
    cross: poseOf(body, (aim, side) => side((name, s) => {
      aim(`${name}UpLeg`, `${name}Leg`, s * 0.85, -0.12, 0.55);
      aim(`${name}Leg`, `${name}Foot`, -s * 0.9, -0.1, 0.35);
      aim(`${name}Arm`, `${name}ForeArm`, s * 0.45, -0.85, 0.3);
      aim(`${name}ForeArm`, `${name}Hand`, s * 0.2, -0.55, 0.8);
    })),
    // A leg on each side, hands forward.
    astride: poseOf(body, (aim, side) => side((name, s) => {
      aim(`${name}UpLeg`, `${name}Leg`, s * 0.62, -0.5, 0.6);
      aim(`${name}Leg`, `${name}Foot`, s * 0.1, -0.95, -0.2);
      aim(`${name}Arm`, `${name}ForeArm`, s * 0.25, -0.8, 0.5);
      aim(`${name}ForeArm`, `${name}Hand`, -s * 0.2, -0.45, 0.85);
    })),
    // As on a chair with the legs out in front, hands on the sides.
    bench: poseOf(body, (aim, side) => side((name, s) => {
      aim(`${name}UpLeg`, `${name}Leg`, s * 0.16, -0.05, 1);
      aim(`${name}Leg`, `${name}Foot`, s * 0.04, -0.22, 1);
      aim(`${name}Arm`, `${name}ForeArm`, s * 0.55, -0.75, 0.3);
      aim(`${name}ForeArm`, `${name}Hand`, s * 0.25, -0.35, 0.85);
    })),
    // As in a car: low, with the feet out in front on the floor, and the hands on the lap.
    chair: poseOf(body, (aim, side) => side((name, s) => {
      aim(`${name}UpLeg`, `${name}Leg`, s * 0.1, -0.12, 1);
      aim(`${name}Leg`, `${name}Foot`, s * 0.02, -0.45, 1);
      aim(`${name}Arm`, `${name}ForeArm`, s * 0.3, -0.85, 0.35);
      aim(`${name}ForeArm`, `${name}Hand`, -s * 0.15, -0.4, 0.9);
    })),
  };
}
