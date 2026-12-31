/** What tells whoever plays who they are, who would get the ball, and where a shot would go. All of it lies in the hall itself, so the eyes never have to leave the game. */
import * as THREE from "three";
import { COURT } from "../plan.ts";

export function marksOf(scene: THREE.Scene) {
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), up = new THREE.PlaneGeometry(2, 2), owned: { dispose(): void }[] = [flat, up];
  const paint = (body: string) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { uMuch: { value: 0 }, uColor: { value: new THREE.Color() }, uShow: { value: 1 } }, vertexShader: "varying vec2 v; void main() { v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: `varying vec2 v; uniform float uMuch, uShow; uniform vec3 uColor; void main() { float r = length(v), w = fwidth(r) + 1e-4, a = 0.0; vec3 c = uColor; ${body} if (a < 0.01) discard; gl_FragColor = vec4(c, a * uShow); }` }); owned.push(m); return m; };
  const line = (at: string, thick: string) => `smoothstep(${thick} + w, ${thick}, abs(r - ${at}))`;
  const ring = paint(`a = ${line("0.82", "0.09")}; a += 0.18 * (1.0 - smoothstep(0.0, 0.8, r));`), dots = paint(`a = ${line("0.82", "0.08")} * step(0.35, fract(atan(v.y, v.x) * 1.2732 + 0.2)) * 0.9;`);
  // The circle around the aim fills up with the power of the shot.
  const sight = paint(`float turn = fract(atan(v.x, v.y) / 6.2832), full = step(turn, uMuch); a = max(${line("0.8", "0.13")} * mix(0.35, 1.0, full), 1.0 - smoothstep(0.1, 0.1 + w, r)); c = mix(vec3(1.0), uColor, max(full, step(r, 0.2)));`);
  const arrow = paint("float y = v.y * 0.5 + 0.5; a = smoothstep(0.0, 0.08, y - abs(v.x)) * step(y, 0.95);");
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, order: number) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; o.visible = false; o.frustumCulled = false; scene.add(o); return o; };
  // The rings lie on the floor under the players, who are drawn after them.
  const me = mesh(flat, ring, 11), next = mesh(flat, dots, 11), goal = mesh(up, sight, 20), over = mesh(up, arrow, 20); me.scale.setScalar(0.52); next.scale.setScalar(0.5); goal.scale.setScalar(0.2); over.scale.set(0.13, 0.1, 1);
  ring.uniforms.uColor.value.set("#ffd84a"); dots.uniforms.uColor.value.set("#ffffff"); arrow.uniforms.uColor.value.set("#ffd84a");
  const GOLD = new THREE.Color("#ffd21f"), HOT = new THREE.Color("#ff7a2e"), DARK = new THREE.Color("#ff4b3a");
  return {
    show(on: boolean) { me.visible = over.visible = on; if (!on) next.visible = goal.visible = false; },
    /** `aim` is where a shot would go, or null, and `power` how strong it is from 0 to 1. `best` is the top of a jump, when a shot is most precise. */
    place(p: { x: number; y: number; z: number }, to: { x: number; z: number } | null, aim: { x: number; y: number; z: number } | null, power: number, best: boolean, camera: THREE.Camera) {
      me.position.set(p.x, 0.012, p.z + COURT.middle); over.position.set(p.x, p.y + 2.22, p.z + COURT.middle); over.quaternion.copy(camera.quaternion);
      next.visible = to !== null; if (to) next.position.set(to.x, 0.012, to.z + COURT.middle);
      goal.visible = aim !== null; if (aim) { goal.position.set(aim.x, aim.y, aim.z + COURT.middle); goal.quaternion.copy(camera.quaternion); goal.scale.setScalar(Math.max(0.16, 0.0115 * camera.position.distanceTo(goal.position)) * (best ? 1.25 : 1)); sight.uniforms.uMuch.value = power; sight.uniforms.uColor.value.copy(best ? GOLD : power > 0.92 ? DARK : HOT); }
    },
    dispose() { for (const o of [me, next, goal, over]) o.removeFromParent(); for (const o of owned) o.dispose(); },
  };
}
