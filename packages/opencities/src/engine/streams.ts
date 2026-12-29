import * as THREE from "three";
import { streamFragment, streamVertex } from "./country-shaders.ts";

/** Every stream of a place as one ribbon of water, a little wider than its bed, so the banks cut its edge. */
export function streamsOf(list: number[][], skin: { defines: Record<string, number>; uniforms: Record<string, THREE.IUniform> }) {
  const at: number[] = [], run: number[] = [], index: number[] = [];
  for (const [kind, ...l] of list) {
    const n = l.length / 4, spot = (i: number) => [l[i * 4] / 10, l[i * 4 + 1] / 10];
    let along = 0, before = -1;
    for (let i = 0; i < n; i++) {
      const [x, z] = spot(i), [ax, az] = spot(Math.max(0, i - 1)), [bx, bz] = spot(Math.min(n - 1, i + 1)), long = Math.hypot(bx - ax, bz - az) || 1, wide = l[i * 4 + 3] / 20;
      along += Math.hypot(x - ax, z - az);
      if (!wide) { before = -1; continue; }
      // It narrows where it goes underground, so it doesn't end in a straight cut.
      const end = !i || i === n - 1 || !l[(i - 1) * 4 + 3] || !l[(i + 1) * 4 + 3], half = end ? wide * 0.35 : wide + 0.45, y = l[i * 4 + 2] / 100, k = at.length / 3;
      for (const side of [-1, 1]) { at.push(x - ((bz - az) / long) * half * side, y, z + ((bx - ax) / long) * half * side); run.push(side, half, along, kind); }
      if (before >= 0) index.push(before, before + 1, k, before + 1, k + 1, k);
      before = k;
    }
  }
  if (!index.length) return null;
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setAttribute("aRun", new THREE.Float32BufferAttribute(run, 4)); g.setIndex(index);
  const paint = new THREE.ShaderMaterial({ defines: skin.defines, vertexShader: streamVertex, fragmentShader: streamFragment, uniforms: skin.uniforms, side: THREE.DoubleSide }), mesh = new THREE.Mesh(g, paint);
  mesh.renderOrder = 6;
  return { mesh, dispose() { g.dispose(); paint.dispose(); } };
}
