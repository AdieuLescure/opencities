import * as THREE from "three";

/** How far a movement of the legs is opened up or held in: at the hips, at the knees, and in the arms. 1 leaves it as it was recorded. */
export type Open = { hip: number; knee: number; arm: number; /** How far the upper body straightens up, in radians, for a sprinter who only jogs. */ upright?: number; /** The highest the lower foot gets between two steps, in meters. */ bounce?: number };

const ACROSS = new THREE.Vector3(1, 0, 0);

/** The middle of all the ways a bone turns in a movement. */
function middleOf(all: THREE.Quaternion[]) {
  const sum = new THREE.Vector4();
  for (const q of all) { const s = all[0].dot(q) < 0 ? -1 : 1; sum.x += q.x * s; sum.y += q.y * s; sum.z += q.z * s; sum.w += q.w * s; }
  sum.normalize();
  return new THREE.Quaternion(sum.x, sum.y, sum.z, sum.w);
}

/**
 * Makes a new movement from a recorded one with longer or shorter steps, for speeds that nobody recorded. The feet keep the slope they had on the ground, and the hips go up and down so that the lower foot stays where it was.
 * It also measures how fast somebody would go with it, in meters per second, so the feet never slide. The body is left as it was found.
 */
export function strideOf(body: THREE.Object3D, clip: THREE.AnimationClip, open: Open, name: string) {
  const bones: THREE.Object3D[] = [], mixer = new THREE.AnimationMixer(body), moved = new Set(clip.tracks.map((t) => t.name.split(".")[0]));
  body.traverse((o) => { if (moved.has(o.name)) bones.push(o); });
  const rest = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()] as const), put = () => { bones.forEach((b, i) => { b.position.copy(rest[i][0]); b.quaternion.copy(rest[i][1]); b.scale.copy(rest[i][2]); }); body.updateWorldMatrix(true, true); };
  const by = (n: string) => bones.find((b) => b.name === n), hips = by("Hips"), feet = [by("LeftFoot"), by("RightFoot")], toes = [by("LeftToeBase") ?? feet[0], by("RightToeBase") ?? feet[1]];
  if (!hips?.parent || !feet[0] || !feet[1]) return null;
  const much = new Map<THREE.Object3D, number>(), add = (n: string, k: number) => { for (const side of ["Left", "Right"]) { const b = by(side + n); if (b) much.set(b, k); } };
  add("UpLeg", open.hip); add("Leg", open.knee); add("Arm", open.arm); add("ForeArm", open.arm);
  const count = Math.max(60, Math.round(clip.duration * 30)), action = mixer.clipAction(clip), frames: THREE.Quaternion[][] = [], spots: THREE.Vector3[] = [], flat: THREE.Quaternion[][] = [], low: number[] = [];
  const p = new THREE.Vector3(), turned = body.getWorldQuaternion(new THREE.Quaternion()).invert(), local = (o: THREE.Object3D) => body.worldToLocal(o.getWorldPosition(p).clone());
  action.play();
  for (let i = 0; i <= count; i++) {
    mixer.setTime((clip.duration * Math.min(i, count - 0.001)) / count);
    body.updateWorldMatrix(true, true);
    frames.push(bones.map((b) => b.quaternion.clone())); spots.push(hips.position.clone());
    flat.push(feet.map((f) => turned.clone().multiply(f!.getWorldQuaternion(new THREE.Quaternion()))));
    low.push(Math.min(...toes.map((t) => local(t!).y), ...feet.map((t) => local(t!).y - 0.07)));
  }
  action.stop(); mixer.uncacheRoot(body);
  const floor = Math.min(...low), middles = bones.map((b, k) => (much.has(b) ? middleOf(frames.map((f) => f[k])) : null)), out = bones.map(() => [] as number[]), ups: number[] = [], times: number[] = [], where: THREE.Vector3[][] = [];
  const tip = new THREE.Quaternion(), spine = ([["Hips", 0.6], ["Spine", 0.2], ["Spine01", 0.1], ["Spine1", 0.1], ["Spine02", 0.1], ["Spine2", 0.1]] as const).flatMap(([n, much_]) => { const o = by(n); return o ? [{ o, by: much_ }] : []; });
  const back = new THREE.Quaternion(), none = new THREE.Quaternion(), up = hips.parent.getWorldScale(new THREE.Vector3()).y / body.getWorldScale(new THREE.Vector3()).y || 1;
  // The hips' own up may point another way than the body's.
  const lift = new THREE.Vector3(0, 1, 0).applyQuaternion(turned.clone().multiply(hips.parent.getWorldQuaternion(new THREE.Quaternion())).invert()).divideScalar(up);
  for (let i = 0; i <= count; i++) {
    bones.forEach((b, k) => {
      b.quaternion.copy(frames[i][k]);
      const mid = middles[k];
      if (!mid) return;
      // Further from the middle by so many times. It stays on the short way round.
      back.copy(mid).invert().multiply(b.quaternion); if (back.w < 0) back.set(-back.x, -back.y, -back.z, -back.w);
      const angle = 2 * Math.acos(Math.min(1, back.w)), s = Math.sin(angle / 2);
      if (s > 1e-5) back.setFromAxisAngle(p.set(back.x / s, back.y / s, back.z / s), angle * much.get(b)!); else back.copy(none);
      b.quaternion.copy(mid).multiply(back);
    });
    if (open.upright) for (const b of spine) {
      // Around the axis from hip to hip. The hips take the legs along, so those turn back.
      const legs = b.o === hips ? [by("LeftUpLeg"), by("RightUpLeg")].flatMap((l) => (l ? [{ l, was: l.getWorldQuaternion(new THREE.Quaternion()) }] : [])) : [];
      b.o.parent!.updateWorldMatrix(true, false);
      const over = turned.clone().multiply(b.o.parent!.getWorldQuaternion(new THREE.Quaternion()));
      b.o.quaternion.premultiply(over.clone().invert().multiply(tip.setFromAxisAngle(ACROSS, -open.upright * b.by)).multiply(over));
      b.o.updateWorldMatrix(false, true);
      for (const { l, was } of legs) { l.quaternion.copy(l.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(was)); l.updateWorldMatrix(false, true); }
    }
    hips.position.copy(spots[i]);
    body.updateWorldMatrix(true, true);
    feet.forEach((f, k) => { const over = turned.clone().multiply(f!.parent!.getWorldQuaternion(new THREE.Quaternion())); f!.quaternion.copy(over.invert().multiply(flat[i][k])); });
    body.updateWorldMatrix(true, true);
    const now = Math.min(...toes.map((t) => local(t!).y), ...feet.map((t) => local(t!).y - 0.07));
    hips.position.addScaledVector(lift, Math.min(low[i], floor + (open.bounce ?? 1)) - now);
    body.updateWorldMatrix(true, true);
    times.push((clip.duration * i) / count);
    bones.forEach((b, k) => { const q = b.quaternion, o = out[k], n = o.length; const s = n && o[n - 4] * q.x + o[n - 3] * q.y + o[n - 2] * q.z + o[n - 1] * q.w < 0 ? -1 : 1; o.push(q.x * s, q.y * s, q.z * s, q.w * s); });
    ups.push(hips.position.x, hips.position.y, hips.position.z);
    where.push(toes.map((t) => local(t!)));
  }
  put();
  // While a foot is down it goes back as fast as the body goes on.
  const ground = Math.min(...where.flat().map((w) => w.y)), speeds: number[] = [];
  for (let i = 1; i <= count; i++) for (const k of [0, 1]) { const a = where[i - 1][k], b = where[i][k]; if (a.y < ground + 0.035 && b.y < ground + 0.035 && b.z < a.z) speeds.push((a.z - b.z) / (clip.duration / count)); }
  speeds.sort((a, b) => a - b);
  const tracks: THREE.KeyframeTrack[] = bones.map((b, k) => new THREE.QuaternionKeyframeTrack(`${b.name}.quaternion`, times, out[k]));
  tracks.push(new THREE.VectorKeyframeTrack("Hips.position", times, ups));
  return { clip: new THREE.AnimationClip(name, clip.duration, tracks), pace: speeds[speeds.length >> 1] || 1 };
}
