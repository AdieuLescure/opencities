/** The ball: two colors in patches, sewn, and it rolls the way it flies. */
import * as THREE from "three";
import { BALL } from "./court.ts";

export function ballOf() {
  // Twelve patches around the sphere, like the faces of a dodecahedron, with a dark seam between them.
  const W = 192, H = 96, data = new Uint8Array(W * H * 4), f = (1 + Math.sqrt(5)) / 2, faces = [[0, 1, f], [0, 1, -f], [0, -1, f], [0, -1, -f], [1, f, 0], [1, -f, 0], [-1, f, 0], [-1, -f, 0], [f, 0, 1], [-f, 0, 1], [f, 0, -1], [-f, 0, -1]].map((v) => new THREE.Vector3(...(v as [number, number, number])).normalize()), p = new THREE.Vector3();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = (x / W) * 2 * Math.PI, b = ((y + 0.5) / H) * Math.PI; p.set(-Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b));
    let one = -1, two = -1, who = 0; faces.forEach((n, i) => { const d = p.dot(n); if (d > one) { two = one; one = d; who = i; } else if (d > two) two = d; });
    const seam = one - two < 0.035 ? 0.55 : 1, c = who % 3 === 0 ? [32, 78, 168] : [246, 196, 38], o = (y * W + x) * 4; for (let k = 0; k < 3; k++) data[o + k] = c[k] * seam; data[o + 3] = 255;
  }
  const map = new THREE.DataTexture(data, W, H); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.wrapS = THREE.RepeatWrapping; map.needsUpdate = true;
  const shape = new THREE.SphereGeometry(BALL, 24, 16), paint = new THREE.MeshLambertMaterial({ map }), mesh = new THREE.Mesh(shape, paint), axis = new THREE.Vector3(), q = new THREE.Quaternion();
  mesh.renderOrder = 13;
  return {
    mesh,
    place(b: { x: number; y: number; z: number; vx: number; vz: number }, z: number, dt: number) { mesh.position.set(b.x, b.y, z); const v = Math.hypot(b.vx, b.vz); if (v > 0.05) { axis.set(b.vz / v, 0, -b.vx / v); mesh.quaternion.premultiply(q.setFromAxisAngle(axis, Math.min(14, v / BALL) * dt)); } },
    dispose() { shape.dispose(); paint.dispose(); map.dispose(); },
  };
}
