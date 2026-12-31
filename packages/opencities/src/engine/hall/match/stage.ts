/** A match as someone sees it: the twelve bodies, the ball and the camera, in the hall that is already there. */
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { folkOf } from "../../explore/folk.ts";
import type { Picture } from "../../explore/tailor.ts";
import { COURT, HALF } from "../plan.ts";
import { ballOf } from "./ball.ts";
import { type Crew, crewOf, type View } from "./crew.ts";
import { crowdOf, FANS } from "./crowd.ts";
import { KITS } from "./kits.ts";

const NEAR = 13, MIDDLE = 26;

export function stageOf(scene: THREE.Scene, camera: THREE.PerspectiveCamera, feet: THREE.Vector4[], load: { read: (file: string) => Promise<Pick<GLTF, "scene" | "animations">>; pixels: (t: THREE.Texture) => Picture | null }) {
  const folk = folkOf(scene, { uHorizon: { value: new THREE.Color(1, 1, 1) }, uFar: { value: 1e6 } }, KITS.length + FANS.length * 3, { ...load, looks: [...KITS, ...FANS], copies: 40, plain: (l) => FANS.includes(l) }), ball = ballOf();
  const crowd = crowdOf((look, start) => folk.puppet(look, start), KITS.length, () => folk.complete);
  folk.group.visible = ball.mesh.visible = false; scene.add(ball.mesh);
  let crew: Crew | null = null; const look = new THREE.Vector3(), focus = { x: 0, z: 0 }; let sat = false, sway = 0, apart = 0;
  return {
    folk,
    /** Done once everybody is dressed. False if somebody couldn't be loaded. */
    ready: folk.dressed(KITS.length).then(() => { const all = KITS.map((k, i) => folk.puppet(k, i / 12)); if (all.some((p) => !p)) return false; crew = crewOf(all as NonNullable<(typeof all)[number]>[]); return true; }),
    get here() { return crew !== null; }, get crew() { return crew; }, crowd,
    show(on: boolean) { folk.group.visible = ball.mesh.visible = on; sat = false; if (!on) for (let i = 1; i < 14; i++) feet[i].set(0, 0, 0, 0); },
    draw(v: View, dt: number) {
      if (!crew) return; crew.step(v, dt); const c = camera.position, near = Math.min(...v.dir.map((d) => Math.hypot(v.ball.x - d * COURT.x, v.ball.z))), fans = crowd.step(dt, v.phase === "live" ? Math.max(0, 1 - near / 14) : 0, { x: v.ball.x, y: v.ball.y, z: v.ball.z + COURT.middle });
      folk.show([...crew.bodies.map((b) => ({ row: b.id, puppet: b.puppet })), ...fans.moved], [...v.players.map((p) => { const d = Math.hypot(p.x - c.x, p.z + COURT.middle - c.z, 1 - c.y); return { look: KITS[p.id], row: p.id, x: p.x, y: p.y, z: p.z + COURT.middle, level: d < NEAR ? 0 : d < MIDDLE ? 1 : 2 }; }), ...fans.people.map((f) => ({ ...f, level: Math.hypot(f.x - c.x, f.z - c.z) < 9 ? 1 : 2 }))]);
      ball.place(v.ball, v.ball.z + COURT.middle, dt);
      v.players.forEach((p, i) => { feet[i + 1].set(p.x, p.z + COURT.middle, 0.36 + p.y * 0.4, 0.5 * Math.max(0, 1 - p.y / 2.2)); }); feet[13].set(v.ball.x, v.ball.z + COURT.middle, 0.1 + v.ball.y * 0.05, 0.42 * Math.max(0, 1 - v.ball.y / 3));
    },
    /** The next picture starts where the camera should be, without moving there. */
    cut() { sat = false; },
    /** In front of the two teams, a little to and fro. */
    present(dt: number) { sway += dt; const wide = Math.max(1, 1.75 / camera.aspect); camera.position.set(Math.sin(sway * 0.22) * 0.9, 2.1, COURT.middle + 7.6 * Math.min(1.12, wide)); look.set(Math.sin(sway * 0.22) * 0.5, 1.35, COURT.middle - 1.7); camera.lookAt(look); const fov = Math.min(80, 56 * wide); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); } },
    /** From beside the goal, to see a shot again. */
    beside(v: View, side: number, z: number, dt: number) {
      const b = v.ball, k = sat ? 1 - Math.exp(-dt * 6) : 1; focus.x += (b.x - focus.x) * k; focus.z += (b.z - focus.z) * k; sat = true;
      camera.position.set(side * (COURT.x - 3.4), 3.1, (z > 0 ? -1 : 1) * 6.2 + COURT.middle); look.set(focus.x, 0.7 + b.y * 0.35, focus.z + COURT.middle); camera.lookAt(look); if (camera.fov !== 46) { camera.fov = 46; camera.updateProjectionMatrix(); }
    },
    /** Behind the own team, always toward the other goal, with both the ball and whoever is played in the picture. It moves softly, and never leaves the hall. */
    follow(v: View, side: number, dt: number, me: { x: number; z: number }) {
      const b = v.ball, k = sat ? 1 - Math.exp(-dt * 3.2) : 1, front = Math.max(-18, Math.min(side * b.x, side * me.x + 1.8)), wide = Math.max(0, Math.abs(b.z - me.z) - 7); focus.x += (side * front - focus.x) * k; focus.z += (b.z * 0.62 + me.z * 0.38 - focus.z) * k; apart += (wide - apart) * k; sat = true;
      // Close to the other goal it stays a little further back, so the goal is in the picture. In front of the own goal the wall is close, so it looks down more.
      const back = 9.6 + Math.max(0, side * focus.x - 8) * 0.12 + apart * 0.35, x = Math.max(-HALF.x + 0.5, Math.min(HALF.x - 0.5, focus.x - side * back)), short = Math.max(0, back - Math.abs(focus.x - x));
      camera.position.set(x, 5.7 + Math.min(0.5, short * 0.12), focus.z * 0.6 + COURT.middle); look.set(focus.x + side * Math.max(0.6, 3.4 - short * 0.6), 0.7, focus.z * 0.8 + COURT.middle); camera.lookAt(look); const fov = Math.min(68, (camera.aspect < 1.2 ? 66 : 52) + short * 1.6); if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
    dispose() { folk.dispose(); ball.dispose(); ball.mesh.removeFromParent(); },
  };
}
export type Stage = ReturnType<typeof stageOf>;
