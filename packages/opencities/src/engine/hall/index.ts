/** The sports hall as someone meets it: they walk in, look around, and go out again. Its shapes come from `build.ts`. Loaded only when they go in. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadAvatar } from "../explore/avatar.ts";
import { pixelsOf } from "../explore/folk.ts";
import { gaitOf, HOP } from "../explore/gait.ts";
import { FALL, liftOf } from "../explore/jump.ts";
import { backOf, EYES, pulled, type Spin, spinFrom, turned, type View } from "../explore/views.ts";
import type { Interior } from "../interior.ts";
import type { buildLight } from "../light.ts";
import { tiltedIn } from "../room.ts";
import { buildHall } from "./build.ts";
import type { Level } from "./match/mind.ts";
import { type Noise, noiseOf } from "./match/noise.ts";
import type { Game } from "./match/game.ts";
import { playOf, type Press, type Shown } from "./match/play.ts";
import { stageOf } from "./match/stage.ts";
import { atWayOut, COURT, freeFar, keepIn, START } from "./plan.ts";

const RADIUS = 0.32, FAR = 3.9;

export async function hallOf(folder: string, avatar: string, renderer: THREE.WebGLRenderer, lights: ReturnType<typeof buildLight>["uniforms"]): Promise<Hall> {
  const person = await loadAvatar(folder, avatar, renderer, lights, undefined, true), hall = buildHall(), { scene, uniforms } = hall, camera = new THREE.PerspectiveCamera(62, 1, 0.08, 120);
  // People are lit by lights like the walls are by the shader: the windows on both sides, and the lamps and the ceiling from above.
  const sky = new THREE.HemisphereLight(), sides = [-1, 1].map((e) => { const l = new THREE.DirectionalLight(); l.position.set(0.25 * e, 0.55, e); return l; }), lamp = new THREE.DirectionalLight("#fff3dc"); lamp.position.set(0, 1, 0.12);
  scene.add(sky, ...sides, lamp, person.group);
  const pale = new THREE.Color(), shine = () => {
    const night = Math.max(0, Math.min(1, lights.uNight.value)), b = lights.uBeam.value, sun = Math.min(1, (b.x + b.y + b.z) / 3), day = (1 - night) * (0.62 + 0.38 * sun);
    // The windows are frosted, so they take the color of the sky, but only a little of it.
    pale.copy(lights.uHorizon.value).lerp(WHITE, 0.55); const most = Math.max(pale.r, pale.g, pale.b, 1e-3);
    uniforms.uWindow.value.setRGB((pale.r / most) * day + 0.012 * night, (pale.g / most) * day + 0.016 * night, (pale.b / most) * day + 0.03 * night);
    uniforms.uLamp.value = 0.62 + 0.38 * (1 - day);
    const w = uniforms.uWindow.value, on = uniforms.uLamp.value;
    sky.color.setRGB(0.55 * w.r + 0.62 * on, 0.55 * w.g + 0.6 * on, 0.55 * w.b + 0.55 * on); sky.groundColor.copy(sky.color).multiply(WOOD); sky.intensity = 1.75;
    for (const l of sides) { l.color.copy(w); l.intensity = 0.85; } lamp.intensity = 0.85 * on;
  };
  shine();

  const at = new THREE.Vector3(START.x, 0, START.z), held = new Set<string>(), size = new THREE.Vector2(), aim = new THREE.Vector3(), eye = new THREE.Vector3();
  let yaw = START.turn + Math.PI, turn = START.turn, pitch = 0.06, view: View = "behind", sideways = 0, forward = 0, gone = false, spin: Spin = { yaw: 0, pitch: 0, far: FAR, eyes: false };
  let air = false, rising = 0, speed = 1, far = FAR;
  // The teams and the people in the stands get dressed while someone already looks around.
  // One file that doesn't come would mean no match at all, so it is asked for again.
  const read = async (file: string) => { for (const wait of [1, 3, 8]) { try { return await new GLTFLoader().loadAsync(`${folder}/${file}`); } catch { await new Promise((go) => setTimeout(go, wait * 1000)); if (gone) break; } } return new GLTFLoader().loadAsync(`${folder}/${file}`); };
  const stage = stageOf(scene, camera, uniforms.uFeet.value, { read, pixels: pixelsOf }); let noise: Noise | null = null, stride = 0;
  const play = playOf(scene, camera, stage, hall.board, () => (noise?.on ? noise : null));
  const gait = gaitOf((p) => {
    let hit = keepIn(p, RADIUS);
    for (const q of play.people ?? []) { const dx = p.x - q.x, dz = p.z - q.z - COURT.middle, d = Math.hypot(dx, dz); if (d < 0.6) { p.x += (dx / (d || 1)) * (0.6 - d); p.z += (dz / (d || 1)) * (0.6 - d); hit = true; } }
    return hit;
  });
  // The round shadow for the street would hide the varnish, and the floor draws its own.
  person.group.children[1].visible = false;
  const place = () => { uniforms.uFeet.value[0].set(at.x, at.z, 0.34 + at.y * 0.4, 0.5 * Math.max(0, 1 - at.y / 2.2)); };
  place();
  const sized = () => { renderer.getSize(size); return size.x / Math.max(1, size.y); };
  renderer.getSize(size); camera.aspect = size.x / Math.max(1, size.y); camera.position.set(at.x, 1.7, at.z); camera.updateProjectionMatrix();
  // Everything is ready before the picture changes, so going in doesn't stutter.
  await renderer.compileAsync(scene, camera).catch(() => {});
  return {
    scene, camera, held, at,
    /** Lets the hall be heard, or not. */
    async hear(on: boolean) { if (on && !noise && !gone) noise = noiseOf(); await noise?.set(on); },
    match: {
      /** Whether they stand at the middle of the court, and the teams are there. */
      near: () => !air && view !== "orbit" && play.near(at),
      present(on: boolean) { held.clear(); sideways = forward = 0; return play.present(on); },
      begin: (level: Level, seconds?: number) => { held.clear(); sideways = forward = 0; return play.begin(level, seconds); },
      /** They stand where they began, beside the middle, and look around again. */
      quit() { play.quit(); far = FAR; },
      pause: play.pause, press: (k: Press, on: boolean) => play.press(k, on), release: play.release, point: play.point, push: play.push, shown: play.shown, spots: play.spots, get game() { return play.game; },
    },
    jump() { if (gone || air || view === "orbit") return false; rising = speed = Math.sqrt(2 * FALL * HOP); air = true; return false; },
    // Nobody flies in here.
    hover: () => false, watch() {}, dive() {},
    push(x: number, y: number) { sideways = x; forward = y; },
    look(dx: number, dy: number) { if (view === "orbit") { spin = turned(spin, dx, dy); return; } yaw -= dx * 0.005; pitch = tiltedIn(view, pitch + dy * 0.004); },
    zoom(by: number) { if (view === "orbit") { spin = pulled(spin, by); spin.far = Math.min(30, spin.far); } },
    view: () => view,
    setView(next: View) { if (next === "orbit" && view !== "orbit") { held.clear(); sideways = forward = 0; spin = spinFrom(view, yaw, pitch, FAR); } else pitch = tiltedIn(next, pitch); view = next; },
    /** Whether they stand at the doors that lead out. */
    wayOut: () => atWayOut(at),
    step(dt: number) {
      if (gone) return;
      shine();
      if (play.step(dt, at)) {
        // The match is seen from the camera of the court, and whoever walked around isn't on it.
        person.group.visible = false; uniforms.uFeet.value[0].w = 0; const aspect = sized(); if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); } return;
      }
      const still = view === "orbit", ahead = still ? 0 : Number(held.has("up")) - Number(held.has("down")) + forward, side = still ? 0 : Number(held.has("right")) - Number(held.has("left")) + sideways, pressed = Math.hypot(ahead, side) > 0.15, spot = { x: at.x, z: at.z, turn };
      gait.step(spot, dt, { way: pressed ? Math.atan2(-Math.sin(yaw) * ahead + Math.cos(yaw) * side, -Math.cos(yaw) * ahead - Math.sin(yaw) * side) : null, lean: Math.min(1, Math.hypot(ahead, side)), stick: Math.hypot(sideways, forward) > 0.15, hurry: held.has("fast"), air });
      at.x = spot.x; at.z = spot.z; turn = spot.turn;
      if (air) { rising -= FALL * dt; at.y = liftOf(at.y, rising, 0, dt); if (rising <= 0 && at.y <= 0) { at.y = 0; rising = 0; air = false; person.land(); } }
      if (air) person.fly(rising / speed, at.y); else person.go(gait.going, () => 0);
      person.group.position.copy(at); person.group.rotation.set(0, turn, 0); person.step(dt); place();
      if (!air && gait.going.speed > 0.5) { stride += (gait.going.speed * dt) / 0.72; if (stride > 1) { stride -= 1; noise?.shoe(0.5 + 0.1 * gait.going.speed, false, { pan: 0, near: 1 }); } }

      camera.aspect = sized(); camera.fov = camera.aspect < 1 ? 78 : 62; camera.updateProjectionMatrix();
      if (view === "first" || (still && spin.eyes)) {
        person.group.visible = false;
        const [x, y, z] = still ? backOf(spin.yaw, spin.pitch) : backOf(yaw, pitch);
        camera.position.set(at.x, at.y + EYES.standing, at.z); camera.lookAt(at.x - x, at.y + EYES.standing - y, at.z - z);
        return;
      }
      aim.set(at.x, at.y + 1.45, at.z);
      const [x, y, z] = still ? backOf(spin.yaw, spin.pitch) : backOf(yaw, pitch), room = freeFar(aim, { x, y, z }, still ? spin.far : FAR);
      // It comes closer at once, so no wall is ever between, and moves away softly.
      far = room < far || still ? room : far + (room - far) * (1 - Math.exp(-dt * 4));
      person.group.visible = far > 0.7;
      eye.set(aim.x + x * far, aim.y + y * far, aim.z + z * far); camera.position.copy(eye); camera.lookAt(eye.x - x, eye.y - y, eye.z - z);
    },
    leave() { if (gone) return; gone = true; play.dispose(); noise?.dispose(); person.dispose(); hall.dispose(); for (const l of [sky, ...sides, lamp]) l.dispose(); },
  };
}
export type Hall = Interior & { hear(on: boolean): Promise<void>; match: Match };
/** What the page needs to let somebody play. */
export type Match = { near(): boolean; present(on: boolean): boolean; begin(level: Level, seconds?: number): boolean; quit(): void; pause(on: boolean): void; press(key: Press, on: boolean): void; release(): void; point(dx: number, dy: number): void; push(x: number, y: number): void; shown(): Shown; spots(to: Float32Array): boolean; readonly game: Game | null };
const WHITE = new THREE.Color(1, 1, 1), WOOD = new THREE.Color(0.78, 0.66, 0.55);
