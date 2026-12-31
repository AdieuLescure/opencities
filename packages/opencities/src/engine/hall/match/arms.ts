/** The back, the arms and the head of a player. The hands go to where the ball is, so the ball is never drawn into a hand that isn't there. All spots are in the city's or the hall's own axes, divided by the player's size. */
import * as THREE from "three";
import { frameOf } from "../../explore/legs.ts";

const UP = new THREE.Vector3(0, 1, 0), PALM = 0.085;
type Reach = { x: number; y: number; z: number; /** How much the hand goes there, from 0, as in the run, to 1. */ much: number };

export function armsOf(bones: THREE.Bone[], inverses: THREE.Matrix4[]) {
  const by = (n: string) => { const i = bones.findIndex((b) => b.name === n); if (i < 0) throw new Error(`No bone ${n}`); return { bone: bones[i], bind: inverses[i].clone().invert() }; };
  const at = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m), turn = (m: THREE.Matrix4) => { const q = new THREE.Quaternion(); m.decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
  const BACK = new THREE.Vector3(0, -0.35, -1).normalize(), own = (m: THREE.Matrix4, along: THREE.Vector3) => frameOf(along, BACK, new THREE.Quaternion()).invert().multiply(turn(m));
  const sides = (["Left", "Right"] as const).map((side) => {
    const [collar, upper, lower, hand] = ["Shoulder", "Arm", "ForeArm", "Hand"].map((n) => by(side + n)), a = at(upper.bind), b = at(lower.bind), c = at(hand.bind);
    return { collar: collar.bone, upper: upper.bone, lower: lower.bone, hand: hand.bone, long: a.distanceTo(b), more: b.distanceTo(c) + PALM, upperOwn: own(upper.bind, b.clone().sub(a)), lowerOwn: own(lower.bind, c.clone().sub(b)), handOwn: own(hand.bind, c.clone().sub(b)) };
  });
  const back = ["Spine", "Spine01", "Spine02"].flatMap((n) => { const i = bones.findIndex((b) => b.name === n); return i < 0 ? [] : [bones[i]]; }).sort((p, q) => depth(p) - depth(q)), neck = by("neck").bone, head = by("Head").bone;
  function depth(b: THREE.Object3D): number { return b.parent ? 1 + depth(b.parent) : 0; }
  const over = new THREE.Quaternion(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), shoulder = new THREE.Vector3(), way = new THREE.Vector3(), out = new THREE.Vector3(), elbow = new THREE.Vector3(), end = new THREE.Vector3(), axis = new THREE.Vector3(), hint = new THREE.Vector3();
  /** Turns a bone about axes of the hall, on top of how it is. */
  const twist = (bone: THREE.Bone, by_: THREE.Quaternion) => { bone.parent!.getWorldQuaternion(over); bone.quaternion.premultiply(over).premultiply(by_).premultiply(over.invert()); bone.updateWorldMatrix(false, true); };
  const stand = (bone: THREE.Bone, world: THREE.Quaternion, much: number) => { bone.parent!.getWorldQuaternion(over); world.premultiply(over.invert()); if (much >= 1) bone.quaternion.copy(world); else bone.quaternion.slerp(world, much); bone.updateWorldMatrix(false, false); };
  return {
    /** Bends the back: turned to the left, forward, and over to the left, in radians. `facing` is where the body faces. */
    bend(facing: number, turned: number, lean: number, tilt: number) {
      const n = back.length || 1, s = Math.sin(facing), c = Math.cos(facing);
      q.setFromAxisAngle(UP, turned / n).multiply(r.setFromAxisAngle(axis.set(c, 0, -s), lean / n)).multiply(r.setFromAxisAngle(axis.set(s, 0, c), -tilt / n));
      const each = q.clone(); for (const b of back) twist(b, each);
    },
    /** Looks at a spot, as far as a neck turns. */
    look(facing: number, x: number, y: number, z: number, much: number) {
      head.getWorldPosition(end); const dx = x - end.x, dz = z - end.z, d = Math.hypot(dx, dz), yaw = Math.max(-1.15, Math.min(1.15, Math.atan2(Math.sin(Math.atan2(dx, dz) - facing), Math.cos(Math.atan2(dx, dz) - facing)))) * much, up = Math.max(-0.75, Math.min(0.6, Math.atan2(y - end.y - 0.12, Math.max(0.5, d)))) * much;
      const s = Math.sin(facing + yaw), c = Math.cos(facing + yaw); for (const [b, k] of [[neck, 0.45], [head, 0.55]] as const) twist(b, q.setFromAxisAngle(UP, yaw * k).premultiply(r.setFromAxisAngle(axis.set(c, 0, -s), -up * k)).clone());
    },
    /** Puts the palms where they belong: the left hand first. The elbows point out and down, or `high` ones out and back. */
    hold(facing: number, reaches: [Reach, Reach], high: [number, number] = [0, 0]) {
      const s = Math.sin(facing), c = Math.cos(facing);
      sides.forEach((arm, k) => {
        const to = reaches[k]; if (to.much < 0.01) return;
        const side = k ? -1 : 1; arm.upper.getWorldPosition(shoulder); way.set(to.x, to.y, to.z).sub(shoulder);
        // The shoulder comes up along with a raised arm, and forward with one that reaches out.
        const lift = Math.max(0, Math.min(1, way.y / 0.45)) * 0.42 * to.much; if (lift > 0.01) { twist(arm.collar, q.setFromAxisAngle(axis.set(s, 0, c), side * lift).clone()); arm.upper.getWorldPosition(shoulder); way.set(to.x, to.y, to.z).sub(shoulder); }
        const a = arm.long, b = arm.more, far = Math.min((a + b) * 0.995, Math.max(Math.abs(a - b) + 0.03, way.length())); way.normalize();
        const cos = (a * a + far * far - b * b) / (2 * a * far), sin = Math.sqrt(Math.max(0, 1 - cos * cos)), h = high[k];
        hint.set(side * c * (0.55 + 0.6 * h) - s * (0.35 + 0.5 * h), -1 + 0.8 * h, -side * s * (0.55 + 0.6 * h) - c * (0.35 + 0.5 * h)); out.copy(hint).addScaledVector(way, -hint.dot(way)); if (out.lengthSq() < 1e-4) out.set(side * c, 0, -side * s); out.normalize();
        elbow.copy(shoulder).addScaledVector(way, a * cos).addScaledVector(out, a * sin); end.copy(shoulder).addScaledVector(way, far);
        stand(arm.upper, frameOf(elbow.clone().sub(shoulder), out, q).multiply(arm.upperOwn), to.much); const fore = end.clone().sub(elbow);
        stand(arm.lower, frameOf(fore, out, q).multiply(arm.lowerOwn), to.much); stand(arm.hand, frameOf(fore, out, q).multiply(arm.handOwn), to.much);
      });
    },
    /** Where the palms are now, left first. */
    palms: () => sides.map((arm) => { const p = arm.hand.getWorldPosition(new THREE.Vector3()), e = arm.lower.getWorldPosition(new THREE.Vector3()); return p.addScaledVector(p.clone().sub(e).normalize(), PALM); }) as [THREE.Vector3, THREE.Vector3],
  };
}
export type Arms = ReturnType<typeof armsOf>;
