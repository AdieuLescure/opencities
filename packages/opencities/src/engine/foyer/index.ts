/** The common room as someone meets it: they come in from the yard, walk between the tables, sit down at the free one and take out their phone. Loaded only when they go in. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadAvatar } from "../explore/avatar.ts";
import { pixelsOf } from "../explore/folk.ts";
import { gaitOf, HOP } from "../explore/gait.ts";
import { FALL, liftOf } from "../explore/jump.ts";
import { backOf, EYES, pulled, type Spin, spinFrom, turned, type View } from "../explore/views.ts";
import { type Noise, noiseOf } from "../hall/match/noise.ts";
import type { Interior } from "../interior.ts";
import type { buildLight } from "../light.ts";
import { keepIn, tiltedIn } from "../room.ts";
import { buildRoom } from "./build.ts";
import { deviceOf, type Rect } from "./device.ts";
import { atTable, atWayOut, freeFar, LOOKOUT, MINE, OUTLINE, ROUND, START } from "./plan.ts";
import { pupilsOf } from "./pupils.ts";

const RADIUS = 0.3, FAR = 3.2, ROOM = { outline: OUTLINE, columns: ROUND };
/** Draws the city as it looks from one spot, a side at a time, for what is outside the glass. */
export type Yard = { picture: THREE.CubeTexture; shoot(side: number): void; dispose(): void };

export async function foyerOf(folder: string, avatar: string, renderer: THREE.WebGLRenderer, lights: ReturnType<typeof buildLight>["uniforms"], yardFrom: (high: number) => Yard): Promise<Foyer> {
  const person = await loadAvatar(folder, avatar, renderer, lights, undefined, true), room = buildRoom(), { scene, uniforms } = room, camera = new THREE.PerspectiveCamera(62, 1, 0.08, 120), yard = yardFrom(LOOKOUT.y);
  for (let i = 0; i < 6; i++) yard.shoot(i); uniforms.uCity.value = yard.picture;
  // People are lit by lights like the walls are by the shader: the glass in front, a little from the walls, and the lamps from above.
  const sky = new THREE.HemisphereLight(), glass = [-0.75, 0.05, 0.85].map((x) => { const l = new THREE.DirectionalLight(); l.position.set(x, 0.42, -1); return l; }), lamp = new THREE.DirectionalLight("#fff3e2"); lamp.position.set(0.1, 1, 0.2);
  scene.add(sky, ...glass, lamp, person.group, camera);
  const pale = new THREE.Color(); let shot = "", side = 6;
  const shine = () => {
    const night = Math.max(0, Math.min(1, lights.uNight.value)), b = lights.uBeam.value, sun = Math.min(1, (b.x + b.y + b.z) / 3), day = (1 - night) * (0.6 + 0.4 * sun);
    pale.copy(lights.uHorizon.value).lerp(WHITE, 0.6); const most = Math.max(pale.r, pale.g, pale.b, 1e-3);
    uniforms.uDay.value.setRGB((pale.r / most) * day + 0.012 * night, (pale.g / most) * day + 0.016 * night, (pale.b / most) * day + 0.03 * night);
    const w = uniforms.uDay.value, on = uniforms.uLamp.value = 0.42 + 0.58 * (1 - day);
    sky.color.setRGB(0.5 * w.r + 0.66 * on, 0.5 * w.g + 0.64 * on, 0.5 * w.b + 0.58 * on); sky.groundColor.copy(sky.color).multiply(FLOOR); sky.intensity = 1.7;
    for (const l of glass) { l.color.copy(w); l.intensity = 0.62; } lamp.intensity = 0.7 * on;
    // When the time of day has changed, the yard is drawn again, one side in each picture.
    const now = [night, b.x, b.y, b.z, lights.uSun.value.x, lights.uAir.value].map((v) => v.toFixed(2)).join(); if (now !== shot && side >= 6) { shot = now; side = 0; } if (side < 6) yard.shoot(side++);
  };
  shine(); side = 6;

  const at = new THREE.Vector3(START.x, 0, START.z), held = new Set<string>(), size = new THREE.Vector2(), aim = new THREE.Vector3(), eye = new THREE.Vector3();
  let yaw = START.turn + Math.PI, turn = START.turn, pitch = 0.08, view: View = "behind", sideways = 0, forward = 0, gone = false, spin: Spin = { yaw: 0, pitch: 0, far: FAR, eyes: false };
  let air = false, rising = 0, speed = 1, far = FAR, noise: Noise | null = null, stride = 0;
  // One file that doesn't come would leave chairs empty, so it is asked for again.
  const read = async (file: string) => { for (const wait of [1, 3, 8]) { try { return await new GLTFLoader().loadAsync(`${folder}/${file}`); } catch { await new Promise((go) => setTimeout(go, wait * 1000)); if (gone) break; } } return new GLTFLoader().loadAsync(`${folder}/${file}`); };
  // While the picture is dark at the door, their clothes get all the time there is, and later half as long as each picture takes.
  let waits = true, slow = 0; const pupils = pupilsOf(scene, { read, pixels: pixelsOf, spell: () => (waits ? 45 : Math.max(9, Math.min(60, slow * 500))) }), device = deviceOf(camera, person.group);
  const gait = gaitOf((p) => { const { x, z } = p; keepIn(ROOM, p, RADIUS); return Math.abs(p.x - x) + Math.abs(p.z - z) > 1e-6; });
  person.group.children[1].visible = false;
  const place = () => { uniforms.uFeet.value.set(at.x, at.z, 0.32 + at.y * 0.4, 0.5 * Math.max(0, 1 - at.y / 2.2)); };
  place();
  const sized = () => { renderer.getSize(size); return size.x / Math.max(1, size.y); };
  camera.aspect = sized(); camera.position.set(at.x, 1.7, at.z); camera.updateProjectionMatrix();
  // Nobody comes into a room where the pupils appear one by one, unless this computer is slow.
  await Promise.race([pupils.folk.ready, new Promise((go) => setTimeout(go, 12000))]); waits = false; pupils.step(0.02, camera);
  await renderer.compileAsync(scene, camera).catch(() => {});

  // ---------- At the table ----------
  /** How far they have sat down, from 0 to 1, and how far the phone is in front of their eyes. */
  let sat = 0, shows = 0, wants = false, rest = 0; const from = { at: new THREE.Vector3(), way: new THREE.Quaternion(), fov: 62 }, seat = new THREE.Vector3(MINE.x, 1.14, MINE.z + 0.12), low = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, Math.PI, 0, "YXZ")), soft = (t: number) => t * t * (3 - 2 * t);
  const sitting = (dt: number) => {
    // First they sit down, and then the phone comes up. The other way around, the phone goes first.
    if (wants) { sat = Math.min(1, sat + dt / 1.25); if (sat > 0.72) shows = Math.min(1, shows + dt / 0.7); } else { shows = Math.max(0, shows - dt / 0.45); if (shows < 0.35) sat = Math.max(0, sat - dt / 1.0); }
    const k = soft(sat); person.group.visible = false; uniforms.uFeet.value.w = 0;
    camera.position.lerpVectors(from.at, seat, k); camera.position.y += Math.sin(k * Math.PI) * 0.12; camera.quaternion.slerpQuaternions(from.way, low, k);
    camera.aspect = sized(); camera.fov = from.fov + ((camera.aspect < 1 ? 70 : 44) - from.fov) * k; camera.near = 0.03; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    device.step(dt, soft(shows), camera);
    if (!wants && sat === 0) { camera.near = 0.08; device.step(0, 0, camera); }
  };
  return {
    scene, camera, held, at,
    /** Lets the room be heard, or not. */
    async hear(on: boolean) { if (on && !noise && !gone) noise = noiseOf(undefined, 0.45); await noise?.set(on); },
    table: {
      /** Whether they stand beside the free table. */
      near: () => !air && !wants && sat === 0 && view !== "orbit" && atTable(at),
      /** Sits down and takes out the phone, or puts it away and stands up. */
      sit(on: boolean) { held.clear(); sideways = forward = 0; if (on && sat === 0) { from.at.copy(camera.position); from.way.copy(camera.quaternion); from.fov = camera.fov; } wants = on; return true; },
      /** Whether the phone is where it stays, and where its screen is, in pixels of the page. */
      shown: () => ({ up: shows === 1 && wants, away: sat === 0 && !wants, rect: device.rect(camera, size) }),
    },
    jump() { if (gone || air || view === "orbit" || sat > 0) return false; rising = speed = Math.sqrt(2 * FALL * HOP); air = true; return false; },
    hover: () => false, watch() {}, dive() {},
    push(x: number, y: number) { if (sat > 0) return; sideways = x; forward = y; },
    look(dx: number, dy: number) { if (sat > 0) return; if (view === "orbit") { spin = turned(spin, dx, dy); return; } yaw -= dx * 0.005; pitch = tiltedIn(view, pitch + dy * 0.004); },
    zoom(by: number) { if (view === "orbit") { spin = pulled(spin, by); spin.far = Math.min(14, spin.far); } },
    view: () => view,
    setView(next: View) { if (sat > 0) return; if (next === "orbit" && view !== "orbit") { held.clear(); sideways = forward = 0; spin = spinFrom(view, yaw, pitch, FAR); } else pitch = tiltedIn(next, pitch); view = next; },
    wayOut: () => sat === 0 && atWayOut(at),
    /** One moment. False if nothing has to be drawn: while they play, the room behind the phone moves less often, so that the game has the graphics card. */
    step(dt: number) {
      slow = dt;
      if (gone) return;
      noise?.calm(wants ? 0.12 : 0.42, dt);
      if (wants && shows === 1) { rest += dt; if (rest < 0.09) return false; dt = Math.min(0.15, rest); rest = 0; }
      shine();
      if (wants || sat > 0) { sitting(dt); pupils.step(dt, camera); return; }
      const still = view === "orbit", ahead = still ? 0 : Number(held.has("up")) - Number(held.has("down")) + forward, across = still ? 0 : Number(held.has("right")) - Number(held.has("left")) + sideways, pressed = Math.hypot(ahead, across) > 0.15, spot = { x: at.x, z: at.z, turn };
      gait.step(spot, dt, { way: pressed ? Math.atan2(-Math.sin(yaw) * ahead + Math.cos(yaw) * across, -Math.cos(yaw) * ahead - Math.sin(yaw) * across) : null, lean: Math.min(1, Math.hypot(ahead, across)), stick: Math.hypot(sideways, forward) > 0.15, hurry: held.has("fast"), air });
      at.x = spot.x; at.z = spot.z; turn = spot.turn;
      if (air) { rising -= FALL * dt; at.y = liftOf(at.y, rising, 0, dt); if (rising <= 0 && at.y <= 0) { at.y = 0; rising = 0; air = false; person.land(); } }
      if (air) person.fly(rising / speed, at.y); else person.go(gait.going, () => 0);
      person.group.position.copy(at); person.group.rotation.set(0, turn, 0); person.step(dt); place();
      if (!air && gait.going.speed > 0.5) { stride += (gait.going.speed * dt) / 0.72; if (stride > 1) { stride -= 1; noise?.shoe(0.22 + 0.05 * gait.going.speed, false, { pan: 0, near: 1 }); } }

      camera.aspect = sized(); camera.fov = camera.aspect < 1 ? 78 : 62; camera.updateProjectionMatrix();
      const [x, y, z] = still ? backOf(spin.yaw, spin.pitch) : backOf(yaw, pitch);
      if (view === "first" || (still && spin.eyes)) { person.group.visible = false; camera.position.set(at.x, at.y + EYES.standing, at.z); camera.lookAt(at.x - x, at.y + EYES.standing - y, at.z - z); }
      else {
        aim.set(at.x, at.y + 1.55, at.z); const free = freeFar(aim, { x, y, z }, still ? spin.far : FAR);
        // It comes closer at once, so no wall is ever between, and moves away softly.
        far = free < far || still ? free : far + (free - far) * (1 - Math.exp(-dt * 4)); person.group.visible = far > 0.7;
        eye.set(aim.x + x * far, aim.y + y * far, aim.z + z * far); camera.position.copy(eye); camera.lookAt(eye.x - x, eye.y - y, eye.z - z);
      }
      camera.updateMatrixWorld(); pupils.step(dt, camera);
    },
    leave() { if (gone) return; gone = true; pupils.dispose(); device.dispose(); noise?.dispose(); person.dispose(); room.dispose(); yard.dispose(); for (const l of [sky, ...glass, lamp]) l.dispose(); },
  };
}
export type Foyer = Interior & { hear(on: boolean): Promise<void>; table: Table };
/** What the page needs to let somebody sit down and play on the phone. */
export type Table = { near(): boolean; sit(on: boolean): boolean; shown(): { up: boolean; away: boolean; rect: Rect } };
const WHITE = new THREE.Color(1, 1, 1), FLOOR = new THREE.Color(0.7, 0.66, 0.6);
