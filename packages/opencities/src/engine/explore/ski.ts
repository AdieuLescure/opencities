import * as THREE from "three";
import type { Gear } from "./gear/index.ts";
import { poseOf } from "./gear/pose.ts";

/** Skiing on real ground. Meters and seconds. The first half is only the movement, and the second what it looks like. */
export type Run = {
  x: number; y: number; z: number;
  /** Where the skis point, as the person's `turn`: forward is `[sin, cos]`. */
  heading: number;
  /** Over the ground, along the heading. */
  speed: number;
  /** Up or down. */
  vy: number;
  air: boolean;
  /** Seconds left lying in the snow after a fall. */
  down: number;
  /** How far they have skied, over the ground. */
  meters: number;
};
/** `steer` is from -1, left, to 1, right. */
export type Keys = { steer: number; tuck: boolean; brake: boolean; hop: boolean };
export type Slope = {
  /** The height of what is under a spot, seen from `y`. */
  floor(x: number, y: number, z: number): number;
  /** Moves a spot out of a tree or a wall, and says whether it had to. */
  push(p: { x: number; y: number; z: number }): boolean;
};

const G = 9.81, FRICTION = 0.04, /** Air drag, standing and tucked. */ DRAG = 0.0045, TUCKED = 0.0025, BRAKE = 8, EDGE = 0.12;
export const TOP = 36, HOP = 4.4;
/** Hitting the snow or a tree harder than this throws them down. */
const HARD = 12, BUMP = 9, DOWN = 1.6;

export const start = (x: number, y: number, z: number, heading: number): Run => ({ x, y, z, heading, speed: 0, vy: 0, air: false, down: 0, meters: 0 });
/** How fast the skis can be turned, in radians a second. Less the faster they go. */
export const turning = (speed: number) => 2.2 / (1 + speed / 18);
/** How far the ground rises for each meter ahead. */
export const gradeOf = (world: Pick<Slope, "floor">, r: { x: number; y: number; z: number }, heading: number) => {
  const dx = Math.sin(heading) * 1.5, dz = Math.cos(heading) * 1.5;
  return (world.floor(r.x + dx, r.y + 1.5, r.z + dz) - world.floor(r.x - dx, r.y + 1.5, r.z - dz)) / 3;
};

/** One step. It changes `r`, and says whether they just fell. */
export function skiStep(r: Run, keys: Keys, world: Slope, dt: number): boolean {
  let fell = false;
  const fall = () => { if (r.down <= 0) { r.down = DOWN; r.speed *= 0.3; fell = true; } };
  r.down = Math.max(0, r.down - dt);
  const up = r.down <= 0, steer = up ? Math.max(-1, Math.min(1, keys.steer)) : 0;
  const rate = turning(r.speed) * (keys.brake ? 1.3 : 1) * (r.air ? 0.4 : 1);
  r.heading -= steer * rate * dt;
  if (!r.air) {
    const grade = gradeOf(world, r, r.heading), flat = 1 / Math.hypot(1, grade);
    let pull = -G * grade * flat;
    pull -= (up && keys.tuck ? TUCKED : DRAG) * r.speed * r.speed;
    // Snow and edges only ever hold them back.
    let drag = FRICTION * G * flat + Math.abs(steer) * rate * r.speed * EDGE;
    if (up && keys.brake) drag += BRAKE;
    if (!up) drag += 12;
    // From nearly standing, they push off like a skater.
    if (up && keys.tuck && r.speed < 6) pull += 3;
    r.speed = Math.max(0, r.speed + pull * dt);
    r.speed = Math.min(TOP, Math.max(0, r.speed - drag * dt));
    // Standing across a slope, the skis swing around to point down it.
    if (up && !keys.brake && !steer && r.speed < 4) {
      const across = gradeOf(world, r, r.heading - Math.PI / 2);
      if (Math.abs(across) > 0.08 || grade > 0.08) r.heading += (across > 0 ? 1 : -1) * Math.min(1.5, Math.hypot(across, grade) * 3) * (1 - r.speed / 4) * dt;
    }
    if (up && keys.hop) { r.air = true; r.vy = gradeOf(world, r, r.heading) * r.speed + HOP; }
  }
  // Small steps, so nobody goes through a tree when fast or when the computer is slow.
  const far = r.speed * dt, n = Math.max(1, Math.ceil(far / 0.25));
  for (let i = 0; i < n; i++) {
    const x = r.x + (Math.sin(r.heading) * far) / n, z = r.z + (Math.cos(r.heading) * far) / n, p = { x, y: r.y, z };
    const hit = world.push(p);
    r.meters += Math.hypot(p.x - r.x, p.z - r.z);
    r.x = p.x; r.z = p.z;
    if (hit) {
      // Only what stands in the way counts. Brushing past slows them a little.
      const ahead = ((x - p.x) * Math.sin(r.heading) + (z - p.z) * Math.cos(r.heading)) / (far / n || 1);
      if (ahead > 0.5 && r.speed > BUMP) fall();
      r.speed *= 1 - 0.5 * Math.max(0, Math.min(1, ahead));
      break;
    }
  }
  const dt2 = dt || 1e-6;
  if (r.air) {
    r.vy -= G * dt;
    r.y += r.vy * dt;
    const floor = world.floor(r.x, r.y + 1.5, r.z);
    if (r.y <= floor) {
      // How hard the skis meet the snow: landing along a slope is soft.
      if (gradeOf(world, r, r.heading) * r.speed - r.vy > HARD) fall();
      r.y = floor; r.vy = 0; r.air = false;
    }
  } else {
    const floor = world.floor(r.x, r.y + 0.5, r.z), flying = r.vy - G * dt2;
    // Over a crest or a cliff, the ground drops away faster than they can fall.
    if (floor < r.y + flying * dt - 0.12) { r.air = true; r.vy = flying; r.y += flying * dt; }
    else { r.vy = (floor - r.y) / dt2; r.y = floor; }
  }
  return fell;
}

const paint = (hex: number) => new THREE.MeshLambertMaterial({ color: new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace) });
/** From the ankle down to the snow. */
const SKI = 0.03;

export type Skis = Gear & {
  /** How far they are tucked, from 0 to 1. */
  tuck: number;
  /** How far the skis lean sideways, in radians. */
  roll: number;
};

/** Skis, poles and the way of standing on them, for a body that still rests as it was loaded. Snow sprays from the tails when someone runs. */
export function skisOf(body: THREE.Object3D): Skis {
  const heel = (name: string) => { const o = body.getObjectByName(name); return o ? body.worldToLocal(o.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3(); };
  const rest = heel("LeftFoot").y;
  /** Knees bent and hands forward. `deep` folds them further, for a tuck. */
  const stand = (deep: boolean) => poseOf(body, (aim, side) => side((name, s) => {
    aim(`${name}UpLeg`, `${name}Leg`, s * 0.12, deep ? -0.45 : -0.82, deep ? 0.9 : 0.57);
    aim(`${name}Leg`, `${name}Foot`, s * 0.01, deep ? -0.6 : -0.8, deep ? -0.8 : -0.6);
    aim(`${name}Arm`, `${name}ForeArm`, s * (deep ? 0.3 : 0.55), -0.75, deep ? 0.6 : 0.3);
    aim(`${name}ForeArm`, `${name}Hand`, -s * (deep ? 0.15 : 0), deep ? 0.15 : -0.2, 1);
  }));
  const easy = stand(false), tight = stand(true);
  const red = paint(0xd9493a), dark = paint(0x2b3038), shapes: THREE.BufferGeometry[] = [];
  const kit = new THREE.Group();
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { shapes.push(g); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.renderOrder = 12; o.frustumCulled = false; kit.add(o); return o; };
  const feet = (["LeftFoot", "RightFoot"] as const).map((n) => {
    const x = easy.at(n).x, long = new THREE.Group();
    long.add(put(new THREE.BoxGeometry(0.11, 0.025, 1.65), red, 0, 0, 0.12), put(new THREE.BoxGeometry(0.11, 0.022, 0.2), red, 0, 0.05, 1.02).rotateX(-0.55));
    long.position.x = x;
    kit.add(long);
    return long;
  });
  const poles = (["LeftHand", "RightHand"] as const).map((n) => {
    const pole = new THREE.Group();
    pole.add(put(new THREE.CylinderGeometry(0.012, 0.012, 1.05, 6), dark, 0, -0.45, 0), put(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 10), dark, 0, -0.9, 0));
    // Back and a little out from the hands.
    pole.rotation.set(0.75, 0, n === "LeftHand" ? 0.16 : -0.16);
    kit.add(pole);
    return pole;
  });
  body.add(kit);
  let shown = 0, roll = 0;
  /** Where the feet and hands are, part way into a tuck. */
  const fit = () => {
    const between = (name: string) => easy.at(name).lerp(tight.at(name), shown);
    // Each ski moves up or down with the slope under its own foot.
    feet.forEach((f, i) => (f.position.y = between(i ? "RightFoot" : "LeftFoot").y - rest - SKI / 2 + Math.tan(roll) * f.position.x));
    poles.forEach((p, i) => p.position.copy(between(i ? "RightHand" : "LeftHand")));
  };
  fit();
  const skis: Skis = {
    tuck: 0,
    roll: 0,
    // Crouching lifts the feet, so the whole body comes down as far.
    get glide() { return rest - THREE.MathUtils.lerp(easy.at("LeftFoot").y, tight.at("LeftFoot").y, shown) + SKI; },
    lean: 0.06,
    trail: { color: [0.97, 0.985, 1], big: 0.32, fast: 4, many: 2 },
    before() { tight.before(); easy.before(); },
    after(open, worn, _power, dt) {
      shown += (skis.tuck - shown) * Math.min(1, dt * 6);
      easy.after(open);
      tight.after(open * shown);
      kit.visible = worn > 0.02;
      roll = skis.roll;
      feet.forEach((f) => (f.rotation.z = roll));
      fit();
    },
    nozzles(each) {
      kit.updateWorldMatrix(true, false);
      for (const f of feet) {
        const at = kit.localToWorld(new THREE.Vector3(f.position.x, f.position.y + 0.08, -0.65)), back = kit.localToWorld(new THREE.Vector3(f.position.x * 3, f.position.y + 0.7, -1.6));
        each(at, back.sub(at).normalize());
      }
    },
    dispose() { kit.removeFromParent(); shapes.forEach((g) => g.dispose()); red.dispose(); dark.dispose(); },
  };
  return skis;
}
