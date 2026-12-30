import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { buildLight } from "../light.ts";
import { type Gear, gearOf } from "./gear/index.ts";
import type { Worn } from "./kit.ts";
import { poseOf } from "./gear/pose.ts";
import { jetsOf } from "./jets.ts";
import { type Open, strideOf } from "./stride.ts";

export type Clip = "idle" | "run" | "jump" | "walk" | "trot";
/** The movements that were recorded. */
const CLIPS = ["idle", "run", "jump"] as const;
/** The recorded walk is a stroll and the recorded run is a sprint. These open the legs up for a brisk walk, and hold them in for a trot. */
const OPEN: Record<"walk" | "trot" | "run", Open> = { walk: { hip: 1.7, knee: 1.1, arm: 1.4 }, trot: { hip: 0.42, knee: 0.6, arm: 0.5, upright: 0.62, bounce: 0.03 }, run: { hip: 0.75, knee: 0.85, arm: 0.8, upright: 0.36, bounce: 0.07 } };
/** A sprinter's foot is down for a moment only. At a slower pace it stays down longer, so the steps come a little quicker than the measured speed of the foot says. */
const QUICKER = { walk: 1, trot: 1.4, run: 1.2 };
/** Where a walk turns into a trot and a trot into a run, in meters per second, going faster and going slower. */
const CHANGE = { trot: [2.25, 1.95], run: [4.3, 3.9] };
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

/** A person, about 1.7 meters tall. Every avatar has the same skeleton, so one set of movements fits all of them. A name such as "a+astronaut" puts person "a" in another outfit. The light on them comes from `lampOf`. `shelf` holds files that several people share. */
export async function loadAvatar(folder: string, name: string, renderer: THREE.WebGLRenderer, lights: Light, shelf?: { get(url: string): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> }, /** Also learns to walk and trot at their real speeds. */ strides = false) {
  const loader = new GLTFLoader(), read = (url: string) => shelf?.get(url) ?? loader.loadAsync(url), [person, outfit] = name.split("+");
  const [{ scene: body }, head, ...clips] = await Promise.all([read(`${folder}/${outfit ? `outfits/${outfit}` : person}.glb`), outfit ? read(`${folder}/heads/${person}.glb`) : null, ...CLIPS.map((c) => read(`${folder}/clips/${c}.glb`))]);
  // Without the walk, people still run.
  const strolling = strides ? await read(`${folder}/clips/walk.glb`).catch(() => null) : null;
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
  body.position.y -= 0.9;
  middle.add(body);
  // Leaning into a turn comes after leaning forward.
  middle.rotation.order = "ZXY";
  group.add(middle, dot);
  const made = strolling && { walk: strideOf(body, strolling.animations[0], OPEN.walk, "walk"), trot: strideOf(body, clips[1].animations[0], OPEN.trot, "trot"), run: strideOf(body, clips[1].animations[0], OPEN.run, "stride") };
  const mixer = new THREE.AnimationMixer(body), actions = Object.fromEntries(CLIPS.map((c, i) => [c, mixer.clipAction(clips[i].animations[0])])) as Record<Clip, THREE.AnimationAction>;
  // Where a stride couldn't be made, the recorded run stands in.
  for (const c of ["walk", "trot"] as const) actions[c] = made?.[c] ? mixer.clipAction(made[c].clip) : actions.run;
  if (made?.run) actions.run = mixer.clipAction(made.run.clip);
  let now: Clip = "idle", landing = 0, left = 0, open = 0, tilt = 0, hovering = false, wearing = false, worn = 0, power = 0, burn = 0, nose = 0, tip = 0, lean = 0, bend = 0, bent = 0, seat: Seat | null = null, owed = 0, up = 0, pace = 0;
  actions.idle.play();
  /** How far they have sat down, each way. */
  const sat = { cross: 0, astride: 0, bench: 0, chair: 0 };
  const change = (clip: Clip) => {
    const was = now;
    if (clip === now) return;
    const quick = clip === "jump" ? 0.08 : 0.2, to = actions[clip], from = actions[now], part = from.time / from.getClip().duration, steps = (c: Clip) => (c === "walk" ? 3 : 1);
    now = clip;
    if (to === from) return;
    to.reset();
    // From one way of walking into another, the same foot stays in front.
    if (clip !== "jump" && clip !== "idle" && from !== actions.idle && from !== actions.jump) to.time = (((part * steps(was)) % 1) / steps(clip)) * to.getClip().duration;
    to.fadeIn(quick).play();
    from.fadeOut(quick);
  };
  return {
    group,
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
    /** On foot at a real speed, in meters per second: standing, walking, trotting or running, with steps as long as they get ahead. `forward` leans the body, in radians. */
    go(speed: number, forward = 0) {
      const on = now === "run" ? 2 : now === "trot" ? 1 : 0, way: Clip = speed < 0.12 ? "idle" : speed > CHANGE.run[Number(on > 1)] ? "run" : speed > CHANGE.trot[Number(on > 0)] ? "trot" : "walk";
      const own = way === "idle" ? 1 : (made?.[way]?.pace ?? 8.6) / QUICKER[way as keyof typeof QUICKER];
      this.play(way, way === "idle" ? 1 : Math.max(0.35, speed / own), forward);
      pace = Math.min(1, speed / 5.5);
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
    sit(how: Seat | null) { seat = how; dot.visible = !how; if (how) { left = 0; change("idle"); } },
    /** Makes the person brighter, where the light is meant for something else. */
    bright(by: number) { for (const m of skins) m.color.setScalar(by); },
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
      middle.position.y = 0.9 + (seat ? 0 : (glide ?? 0) * worn);
      middle.rotation.x = seat ? 0 : -left + open * (0.06 + far * tip) + bent;
      middle.rotation.z = seat ? 0 : tilt * 0.6;
      for (const s of Object.values(seats)) s.before();
      jetpack.before();
      mixer.update(dt);
      jetpack.after(seat ? 0 : glide === undefined ? open : Math.max(open, worn), seat ? 0 : worn, burn, dt, { up, pace });
      // Only the way someone sits now is laid over, so the others let the movement through.
      for (const [how, s] of Object.entries(seats).reverse()) { const to = Number(how === seat), was = sat[how as keyof typeof seats], by = strides ? was + Math.sign(to - was) * Math.min(Math.abs(to - was), dt * 2.4) : to; sat[how as keyof typeof seats] = by; s.after(by * by * (3 - 2 * by)); }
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
