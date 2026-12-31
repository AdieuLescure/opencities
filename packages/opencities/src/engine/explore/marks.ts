import * as THREE from "three";

/** The most stretches of track that stay, how long each is, and how wide a tire is, in meters. */
export const STAYS = 900, PART = 0.34, TIRE = 0.19;
/** How strong a mark is: a tire that slides leaves rubber on a hard floor, and any tire presses into a soft one. */
export const markOf = (soft: boolean, slide: number, speed: number) => (speed < 0.6 ? 0 : soft ? 0.3 + 0.25 * Math.max(0, slide - 0.6) : Math.max(0, Math.min(1, (slide - 0.9) * 9)) * Math.min(1, speed / 5) * 0.6);

/** What the tires of a car leave behind. The oldest marks go first, and all of them are drawn at once. */
export function tracksOf(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>, floor: (x: number, y: number, z: number) => number) {
  const g = new THREE.BufferGeometry(), spots = new THREE.BufferAttribute(new Float32Array(STAYS * 12), 3).setUsage(THREE.DynamicDrawUsage), dark = new THREE.BufferAttribute(new Float32Array(STAYS * 8), 2).setUsage(THREE.DynamicDrawUsage), index: number[] = [];
  for (let i = 0; i < STAYS; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  g.setAttribute("position", spots); g.setAttribute("aMark", dark); g.setIndex(index); g.setDrawRange(0, 0);
  const paint = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, uniforms,
    vertexShader: "attribute vec2 aMark; varying vec2 vMark; varying float vDist; void main() { vMark = aMark; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform vec3 uShade; varying vec2 vMark; varying float vDist; void main() { gl_FragColor = vec4(mix(vec3(0.035), vec3(0.17, 0.125, 0.08), vMark.y) * uShade, vMark.x * smoothstep(140.0, 60.0, vDist)); }",
  });
  const mesh = new THREE.Mesh(g, paint), last: ({ x: number; y: number; z: number; ax: number; az: number; bx: number; bz: number; much: number } | null)[] = [null, null, null, null];
  mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.visible = false; scene.add(mesh);
  let next = 0, count = 0;
  return {
    get count() { return count; },
    /** Where each wheel is now, and what it leaves. Null while the car is in the air or stands parked. */
    follow(wheels: { x: number; z: number; much: number; soft: boolean }[] | null, y: number) {
      if (!wheels) { last.fill(null); return; }
      wheels.forEach((w, i) => {
        const l = last[i];
        if (l && Math.hypot(w.x - l.x, w.z - l.z) < PART) return;
        const h = floor(w.x, y, w.z) + 0.015;
        // After a jump or a trip to another place no mark crosses the map.
        if (!l || Math.hypot(w.x - l.x, w.z - l.z) > 3 || Math.abs(h - l.y) > 0.6) { last[i] = { x: w.x, y: h, z: w.z, ax: NaN, az: 0, bx: 0, bz: 0, much: w.much }; return; }
        const d = Math.hypot(w.x - l.x, w.z - l.z), nx = (-(w.z - l.z) / d) * TIRE * 0.5, nz = ((w.x - l.x) / d) * TIRE * 0.5, now = { x: w.x, y: h, z: w.z, ax: w.x + nx, az: w.z + nz, bx: w.x - nx, bz: w.z - nz, much: w.much };
        if (w.much > 0.02 || l.much > 0.02) {
          const v = next * 4, from = Number.isNaN(l.ax) ? { ax: l.x + nx, az: l.z + nz, bx: l.x - nx, bz: l.z - nz } : l;
          spots.setXYZ(v, from.ax, l.y, from.az); spots.setXYZ(v + 1, from.bx, l.y, from.bz); spots.setXYZ(v + 2, now.ax, h, now.az); spots.setXYZ(v + 3, now.bx, h, now.bz);
          for (let k = 0; k < 4; k++) dark.setXY(v + k, k < 2 ? l.much : w.much, +w.soft);
          next = (next + 1) % STAYS; count = Math.min(STAYS, count + 1);
          spots.needsUpdate = dark.needsUpdate = true; g.setDrawRange(0, count * 6); mesh.visible = true;
        }
        last[i] = now;
      });
    },
    dispose() { mesh.removeFromParent(); g.dispose(); paint.dispose(); },
  };
}
