import * as THREE from "three";
import { BONES, FRAMES, RECORDED, TURNS } from "./strides-data.ts";

/** The walk, the trot and the run as movements of one second, for a whole round of two steps that starts when the left foot lands. They move the body and the arms. The legs follow the feet, in `legs.ts`. */
export function stridesOf(/** How many of the skeleton's own units make a meter. */ unit: number, /** How high the hips of this figure are over the ground, in meters. The recordings were made for one of 0.863 m. */ high = 0.863) {
  const raw = Uint8Array.from(atob(TURNS), (c) => c.charCodeAt(0)), turns = new Int16Array(raw.buffer), times = Array.from({ length: FRAMES + 1 }, (_, i) => i / FRAMES), size = high / 0.863;
  return Object.fromEntries((["walk", "trot", "run"] as const).map((name, n) => {
    const tracks: THREE.KeyframeTrack[] = BONES.map((bone, b) => {
      const list: number[] = [];
      for (let i = 0; i <= FRAMES; i++) { const o = (n * FRAMES * BONES.length + (i % FRAMES) * BONES.length + b) * 4, q = [0, 1, 2, 3].map((k) => turns[o + k] / 32767), s = i && q.reduce((d, v, k) => d + v * list[list.length - 4 + k], 0) < 0 ? -1 : 1; list.push(...q.map((v) => v * s)); }
      return new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, list);
    });
    const at = RECORDED[name].hips;
    tracks.push(new THREE.VectorKeyframeTrack("Hips.position", times, times.flatMap((_, i) => [0, 1, 2].map((k) => at[(i % FRAMES) * 3 + k] * unit * size))));
    return [name, new THREE.AnimationClip(name, 1, tracks)];
  })) as Record<"walk" | "trot" | "run", THREE.AnimationClip>;
}
