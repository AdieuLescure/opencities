/** The inside of a building, as a scene of its own that someone walks in. Loaded only when they go in. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { loadAvatar } from "./explore/avatar.ts";
import { backOf, EYES, tilted, type View, zoomed } from "./explore/views.ts";
import type { buildLight } from "./light.ts";
import { keepIn, roomFor, type RoomFile } from "./room.ts";

/** Indoors people go at their own pace, not at the city's. Meters per second. */
const WALK = 4, RUN = 8, RADIUS = 0.35;

export async function interiorOf(room: RoomFile, url: string, folder: string, avatar: string, renderer: THREE.WebGLRenderer, lights: ReturnType<typeof buildLight>["uniforms"]) {
  const [{ scene: hall }, person] = await Promise.all([new GLTFLoader().loadAsync(url), loadAvatar(folder, avatar, renderer, lights)]);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1, 0.15, 400), owned: { dispose(): void }[] = [];
  scene.background = new THREE.Color(0x9fc4e8);
  hall.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const old = o.material as THREE.MeshStandardMaterial;
    // The viewer works in screen colors.
    o.material = new THREE.MeshLambertMaterial({ color: old.color.clone().convertLinearToSRGB(), side: THREE.DoubleSide, flatShading: true });
    owned.push(o.geometry, o.material);
    old.dispose();
  });
  // Soft light from all around, a lamp under the opening, and the sun through it.
  const sky = new THREE.HemisphereLight(0xfff3df, 0x8f8272, 1.9), lamp = new THREE.PointLight(0xfff0d8, 1.1, 0, 0), sun = new THREE.SpotLight(0xfff0c4, 2.2, 0, 0.145, 0.15, 0);
  lamp.position.set(0, 30, 0);
  sun.position.set(0, 72.8, 6.3); sun.target.position.set(0, 0, -9);
  scene.add(hall, sky, lamp, sun, sun.target, person.group, person.jets);

  const at = new THREE.Vector3(room.start.at[0], 0, -room.start.at[1]), held = new Set<string>(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), size = new THREE.Vector2();
  let yaw = (-room.start.facing * Math.PI) / 180, turn = yaw + Math.PI, pitch = -0.08, view: View = "behind", sideways = 0, forward = 0, away = 4.6, gone = false;
  const spin = { yaw: 0, pitch: 0, far: 4.6 };
  return {
    scene, camera, held, at,
    /** A thumb stick, from -1 to 1 each way. */
    push(x: number, y: number) { sideways = x; forward = y; },
    look(dx: number, dy: number) {
      if (view === "orbit") { spin.yaw -= dx * 0.005; spin.pitch = tilted(view, spin.pitch + dy * 0.004); return; }
      yaw -= dx * 0.005; pitch = tilted(view, pitch + dy * 0.004);
    },
    zoom(by: number) { if (view === "orbit") spin.far = Math.min(60, zoomed(spin.far, by)); },
    view: () => view,
    setView(next: View) {
      if (next === "orbit" && view !== "orbit") { held.clear(); sideways = forward = 0; Object.assign(spin, { yaw, pitch: tilted("orbit", Math.max(0.12, pitch)), far: 4.6 }); }
      view = next;
      pitch = tilted(view, pitch);
    },
    step(dt: number) {
      if (gone) return;
      const still = view === "orbit", ahead = still ? 0 : Number(held.has("up")) - Number(held.has("down")) + forward, side = still ? 0 : Number(held.has("right")) - Number(held.has("left")) + sideways;
      const going = Math.hypot(ahead, side) > 0.15, fast = held.has("fast");
      if (going) {
        const way = Math.atan2(-Math.sin(yaw) * ahead + Math.cos(yaw) * side, -Math.cos(yaw) * ahead - Math.sin(yaw) * side), pace = fast ? RUN : WALK;
        turn += Math.atan2(Math.sin(way - turn), Math.cos(way - turn)) * Math.min(1, dt * 12);
        const n = Math.max(1, Math.ceil((pace * dt) / 0.2));
        for (let i = 0; i < n; i++) { at.x += (Math.sin(way) * pace * dt) / n; at.z += (Math.cos(way) * pace * dt) / n; keepIn(room, at, RADIUS); }
      }
      person.play(going ? "run" : "idle", going ? (fast ? 1.8 : 1.1) : 1, going ? (fast ? 0.16 : -0.1) : 0);
      person.group.position.copy(at);
      person.group.rotation.set(0, turn, 0);
      person.step(dt);

      renderer.getSize(size);
      camera.aspect = size.x / Math.max(1, size.y);
      // A tall screen needs a wider look to show the room.
      camera.fov = camera.aspect < 1 ? 80 : 65;
      camera.updateProjectionMatrix();
      if (view === "first") {
        person.group.visible = false;
        camera.position.set(at.x, EYES.standing, at.z);
        const [x, y, z] = backOf(yaw, pitch);
        camera.lookAt(at.x - x, EYES.standing - y, at.z - z);
        return;
      }
      aim.set(at.x, 1.5, at.z);
      const way = still ? backOf(spin.yaw, spin.pitch) : backOf(yaw, pitch), want = still ? spin.far : 4.6, most = roomFor(room, aim, way, want);
      // In at once, so a wall never fills the view, and out slowly.
      away = most < away ? most : away + (most - away) * Math.min(1, dt * 6);
      person.group.visible = away > 1.2;
      eye.set(aim.x + way[0] * away, Math.max(0.3, aim.y + way[1] * away), aim.z + way[2] * away);
      camera.position.copy(eye);
      // With no room behind, look on past the person.
      camera.lookAt(aim.x - way[0], aim.y - way[1], aim.z - way[2]);
    },
    leave() { if (gone) return; gone = true; person.dispose(); owned.forEach((o) => o.dispose()); sun.dispose(); },
  };
}
export type Interior = Awaited<ReturnType<typeof interiorOf>>;
