import * as THREE from "three";
import { ankleOver, type Foot, type Shoe } from "./steps.ts";

const SIDES = ["Left", "Right"] as const, UP = new THREE.Vector3(0, 1, 0);
/** How straight a leg may get. A knee never locks. */
const STRAIGHT = 0.992;
/** The furthest that the body sinks so that both feet reach the ground, in meters. */
const SINK = 0.16;

/** Turns that take a bone's own axes to the axes of the body: along the bone, and the way the knee points. */
export function frameOf(along: THREE.Vector3, knee: THREE.Vector3, out: THREE.Quaternion) {
  const y = along.clone().normalize(), z = knee.clone().addScaledVector(y, -knee.dot(y)).normalize(), x = y.clone().cross(z);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/**
 * The legs of a figure, which follow its feet. Every leg has two bones of a fixed length, so where the hip and the ankle are leaves one way for the knee to go, and it always points between where the body and the shoe point.
 * Call it while the figure still rests as it was loaded, in `body`, whose own up is up. It reads the size of the legs and the shape of the shoes from the figure itself, so it fits every one of them.
 */
export function legsOf(body: THREE.Object3D) {
  let skin: THREE.SkinnedMesh | null = null;
  body.traverse((o) => { if (o instanceof THREE.SkinnedMesh && (!skin || o.geometry.getAttribute("position").count > skin.geometry.getAttribute("position").count)) skin = o; });
  const from = skin as THREE.SkinnedMesh | null, bones = from?.skeleton.bones, by = (n: string) => bones?.find((b) => b.name === n);
  const hips = by("Hips");
  if (!from || !bones || !hips) return null;
  /** Where a bone was when the skin was fitted to it: that is when the figure stood flat on the ground. */
  const bind = new Map(bones.map((b, i) => [b, from.skeleton.boneInverses[i].clone().invert()])), at = (b: THREE.Bone) => new THREE.Vector3().setFromMatrixPosition(bind.get(b)!), turn = (b: THREE.Bone) => { const q = new THREE.Quaternion(); bind.get(b)!.decompose(new THREE.Vector3(), q, new THREE.Vector3()); return q; };
  const spots = from.geometry.getAttribute("position"), which = from.geometry.getAttribute("skinIndex"), much = from.geometry.getAttribute("skinWeight"), p = new THREE.Vector3();
  const legs = SIDES.map((side) => {
    const [thigh, shin, foot, toes] = ["UpLeg", "Leg", "Foot", "ToeBase"].map((n) => by(side + n));
    if (!thigh || !shin || !foot || !toes) return null;
    const a = at(thigh), b = at(shin), c = at(foot), d = at(toes), ids = [bones.indexOf(shin), bones.indexOf(foot), bones.indexOf(toes)], sole: THREE.Vector3[] = [];
    // The sole is whatever of the shoe is close to the ground.
    for (let i = 0; i < spots.count; i++) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (ids.includes(which.getComponent(i, k))) w += much.getComponent(i, k);
      if (w > 0.5 && p.fromBufferAttribute(spots, i).applyMatrix4(from.bindMatrix).y < 0.03) sole.push(p.clone());
    }
    if (sole.length < 8) return null;
    // The shoe points the way its sole is longest.
    let mx = 0, mz = 0, xx = 0, xz = 0, zz = 0;
    for (const s of sole) { mx += s.x / sole.length; mz += s.z / sole.length; }
    for (const s of sole) { xx += (s.x - mx) ** 2; xz += (s.x - mx) * (s.z - mz); zz += (s.z - mz) ** 2; }
    const out = 0.5 * Math.atan2(2 * xz, zz - xx), ahead = (v: THREE.Vector3) => (v.x - c.x) * Math.sin(out) + (v.z - c.z) * Math.cos(out), along = sole.map(ahead);
    const shoe: Shoe = { high: c.y, heel: Math.min(...along) * 0.92, tip: Math.max(...along), toe: Math.max(0.05, ahead(d)), toeHigh: Math.min(d.y, c.y * 0.6) }, front = new THREE.Vector3(0, 0, 1);
    const own = (q: THREE.Quaternion, u: THREE.Vector3) => frameOf(u, front, new THREE.Quaternion()).invert().multiply(q);
    const flat = new THREE.Quaternion().setFromAxisAngle(UP, -out);
    return { thigh, shin, foot, toes, shoe, out, upper: a.distanceTo(b), lower: b.distanceTo(c), hip: a, thighOwn: own(turn(thigh), b.clone().sub(a)), shinOwn: own(turn(shin), c.clone().sub(b)), footOwn: flat.clone().multiply(turn(foot)), toesOwn: flat.clone().multiply(turn(toes)), ankle: c };
  });
  const [left, right] = legs;
  if (!left || !right) return null;
  const pair = [left, right], hip = new THREE.Vector3(), knee = new THREE.Vector3(), to = new THREE.Vector3(), way = new THREE.Vector3(), front = new THREE.Vector3(), over = new THREE.Quaternion(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), yaw = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), size = new THREE.Vector3(), spot = { x: 0, y: 0, z: 0 };
  let sunk = 0, held = false;
  const all = [hips, ...pair.flatMap((l) => [l.thigh, l.shin, l.foot, l.toes])], was = all.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }));
  /** Turns a bone so that it stands a certain way in the city, and gives by how much that counts. */
  const stand = (bone: THREE.Bone, turned: THREE.Quaternion, grip: number) => { bone.parent!.getWorldQuaternion(over); turned.premultiply(over.invert()); if (grip >= 1) bone.quaternion.copy(turned); else bone.quaternion.slerp(turned, grip); bone.updateWorldMatrix(false, false); };
  return {
    shoes: pair.map((l) => l.shoe) as [Shoe, Shoe], pair,
    /** The height of the hips over the ground when the figure stands straight, in meters. */
    high: at(hips).y,
    /** Where the ankles are now, in the city. */
    ankles: () => pair.map((l) => { const v = l.foot.getWorldPosition(new THREE.Vector3()); return { x: v.x, y: v.y, z: v.z }; }),
    /** Undoes `stand`, so the movement underneath carries on from where it was. */
    before() { if (held) all.forEach((b, i) => { b.position.copy(was[i].p); b.quaternion.copy(was[i].q); }); held = false; },
    /** Stands both legs on the feet, `grip` from 0 for the movement underneath to 1 for the feet. `forward` is where the body faces. */
    stand(feet: Foot[], forward: number, grip: number, dt: number, /** How much higher the hips are than in the movement underneath, in the skeleton's own units. */ taller = 0) {
      all.forEach((b, i) => { was[i].p.copy(b.position); was[i].q.copy(b.quaternion); });
      held = true;
      hips.position.y += taller * grip;
      hips.updateWorldMatrix(true, false);
      // The recordings stretch some bones a little.
      const unit = hips.parent!.getWorldScale(size).y;
      for (const l of pair) { l.upper = l.shin.position.length() * unit; l.lower = l.foot.position.length() * unit; }
      let need = 0;
      const gap = (l: (typeof pair)[number], f: Foot) => { l.thigh.updateWorldMatrix(false, false); hip.setFromMatrixPosition(l.thigh.matrixWorld); const long = (l.upper + l.lower) * STRAIGHT, flat = Math.hypot(f.ax - hip.x, f.az - hip.z); return hip.y - f.ay - Math.sqrt(Math.max(0, long * long - flat * flat)); };
      pair.forEach((l, k) => {
        const f = feet[k];
        f.strain = 0;
        if (!f.down) return;
        // Whoever pushes off lifts the heel as far as the leg needs.
        if (f.used > 0.35) for (let i = 0; i < 40 && f.pitch > -1.15 && gap(l, f) > 0.004; i++) { f.pitch = Math.min(0, f.pitch) - 0.03; f.bend = -f.pitch; ankleOver(l.shoe, f, f.pitch, spot); f.ax = spot.x; f.ay = spot.y; f.az = spot.z; }
        f.strain = gap(l, f); need = Math.max(need, f.strain);
      });
      need = Math.min(SINK, need);
      sunk = need > sunk ? sunk + (need - sunk) * (1 - Math.exp(-dt * 34)) : sunk + (need - sunk) * (1 - Math.exp(-dt * 9));
      const sink = sunk * grip;
      if (sink > 1e-4) { hips.position.y -= sink / unit; hips.updateWorldMatrix(false, false); }
      pair.forEach((l, k) => {
        const f = feet[k];
        l.thigh.updateWorldMatrix(false, false); hip.setFromMatrixPosition(l.thigh.matrixWorld);
        to.set(f.ax, f.ay, f.az); way.copy(to).sub(hip);
        const a = l.upper, b = l.lower, far = Math.min((a + b) * 0.9985, Math.max(Math.abs(a - b) + 0.02, way.length()));
        way.normalize();
        const mid = forward + Math.atan2(Math.sin(f.turn - forward), Math.cos(f.turn - forward)) * 0.55, cos = (a * a + far * far - b * b) / (2 * a * far), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
        // Far behind, the shin points back and the knee down rather than ahead.
        front.set(Math.sin(mid), 0.25 * Math.max(0, Math.min(1, (0.65 + way.y) / 0.3)), Math.cos(mid)); front.addScaledVector(way, -front.dot(way)).normalize();
        knee.copy(hip).addScaledVector(way, a * cos).addScaledVector(front, a * sin); to.copy(hip).addScaledVector(way, far);
        stand(l.thigh, frameOf(knee.clone().sub(hip), front, q).multiply(l.thighOwn), grip);
        stand(l.shin, frameOf(to.clone().sub(knee), front, q).multiply(l.shinOwn), grip);
        yaw.setFromAxisAngle(UP, f.turn);
        stand(l.foot, q.copy(yaw).multiply(tilt.setFromAxisAngle(X, -(f.pitch + f.slope))).multiply(l.footOwn), grip);
        stand(l.toes, q.copy(yaw).multiply(tilt.setFromAxisAngle(X, -(f.pitch + f.bend + f.slope))).multiply(l.toesOwn), grip);
      });
    },
  };
}
