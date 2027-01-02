import * as THREE from "three";
import type { Ground, Hills } from "./hills.ts";
import type { terrainGrid } from "./terrain.ts";

/** How many squares of the height grid the smallest piece spans, and how finely every piece is looked at: a power of two, so it can be halved again and again. */
const SPAN = 16, CUT = 128;
/** A piece is used while it lies farther away than this many times its own width. Closer by, its four quarters take over. */
const APART = 1.15;
/** Within this many meters the ground is drawn exactly as people walk on it. */
const EXACT = 40;
/** How far a piece may leave the real ground, in meters, by how far away it is. Always less than a pixel of a large screen. */
const LOOSE: [number, number][] = [[130, 0.03], [320, 0.08], [700, 0.2], [1500, 0.5], [3200, 1.1], [Infinity, 2.2]];
/** How much farther someone goes before a piece turns coarse again, so none flips back and forth. */
const KEEP = 1.15;

export type Piece = { positions: Float32Array; normals: Float32Array; index: Uint16Array | Uint32Array; off: number };

/**
 * One square piece of ground with as few triangles as its bends allow. It is halved along its longest side wherever the real ground lies more than `loose` meters away, so flat fields need two triangles and a riverbank keeps its shape.
 * It is laid as deep as it is off, so nothing that stands or lies on the ground is ever buried, and an apron around it closes the gap to its neighbors.
 */
export function pieceOf(ground: Ground, x0: number, z0: number, wide: number, loose: number, half: number, cut = CUT): Piece {
  const steps = pieceSteps(ground, x0, z0, wide, loose, half, cut);
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}
/** The same in short steps of well under a millisecond, for while someone walks. */
export function* pieceSteps(ground: Ground, x0: number, z0: number, wide: number, loose: number, half: number, cut = CUT): Generator<void, Piece> {
  const w = cut + 1, step = wide / cut, up = new Float32Array(w * w), off = new Float32Array(w * w);
  const px = (i: number) => Math.min(half, x0 + i * step), pz = (j: number) => Math.min(half, z0 + j * step);
  for (let j = 0; j < w; j++) { for (let i = 0; i < w; i++) up[j * w + i] = ground(px(i), pz(j)); if (j % 8 === 7) yield; }
  // The smallest triangles first. Each learns how far off its own middle is, and the worst of the two it would be cut into.
  const count = cut * cut * 2 - 2, parents = count - cut * cut, at = new Int32Array(6);
  const corners = (n: number) => {
    let id = n + 2, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0;
    if (id & 1) { bx = by = cx = cut; } else { ax = ay = cy = cut; }
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
      if (id & 1) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; }
      cx = mx; cy = my;
    }
    at[0] = ax; at[1] = ay; at[2] = bx; at[3] = by; at[4] = cx; at[5] = cy;
  };
  for (let n = count - 1; n >= 0; n--) {
    if (n % 4096 === 0) yield;
    corners(n);
    const [ax, ay, bx, by] = at, mx = (ax + bx) >> 1, my = (ay + by) >> 1, cx = mx + my - ay, cy = my + ax - mx, m = my * w + mx;
    let e = Math.abs((up[ay * w + ax] + up[by * w + bx]) / 2 - up[m]);
    if (n < parents) e = Math.max(e, off[((ay + cy) >> 1) * w + ((ax + cx) >> 1)], off[((by + cy) >> 1) * w + ((bx + cx) >> 1)]);
    off[m] = Math.max(off[m], e);
  }
  const own = new Int32Array(w * w), spots: number[] = [], index: number[] = [];
  let worst = 0;
  const corner = (x: number, y: number) => { const k = y * w + x; if (!own[k]) { spots.push(x, y); own[k] = spots.length / 2; } return own[k] - 1; };
  const lay = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => {
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1) {
      const e = off[my * w + mx];
      if (e > loose) { lay(cx, cy, ax, ay, mx, my); lay(bx, by, cx, cy, mx, my); return; }
      worst = Math.max(worst, e);
    }
    // Past the edge of the map nothing is left of a triangle.
    if (step * Math.min(ax, bx, cx) >= half - x0 || step * Math.min(ay, by, cy) >= half - z0) return;
    index.push(corner(ax, ay), corner(bx, by), corner(cx, cy));
  };
  lay(0, 0, cut, cut, cut, 0);
  lay(cut, cut, 0, 0, 0, cut);
  yield;
  // Several corners of a halved triangle can each be a little off, so the depth leaves room for two of them.
  const low = worst * 1.5, n = spots.length / 2, edges = [[], [], [], []] as number[][];
  for (let k = 0; k < n; k++) { const x = spots[k * 2], y = spots[k * 2 + 1]; if (!y) edges[0].push(k); if (y === cut) edges[1].push(k); if (!x) edges[2].push(k); if (x === cut) edges[3].push(k); }
  const all = n + edges.reduce((s, l) => s + l.length, 0), positions = new Float32Array(all * 3), normals = new Float32Array(all * 3), reach = Math.max(step, 2);
  for (let k = 0; k < n; k++) {
    if (k % 512 === 511) yield;
    const i = spots[k * 2], j = spots[k * 2 + 1], x = px(i), z = pz(j), nx = ground(x - reach, z) - ground(x + reach, z), nz = ground(x, z - reach) - ground(x, z + reach), long = Math.hypot(nx, 2 * reach, nz);
    positions.set([x, up[j * w + i] - low, z], k * 3);
    normals.set([nx / long, (2 * reach) / long, nz / long], k * 3);
  }
  yield;
  let next = n;
  const deep = low * 2 + loose * 3 + 0.3;
  edges.forEach((list, side) => {
    const along = side < 2 ? 0 : 1, turned = side === 0 || side === 3;
    list.sort((a, b) => spots[a * 2 + along] - spots[b * 2 + along]);
    list.forEach((k, i) => {
      positions.set([positions[k * 3], positions[k * 3 + 1] - deep, positions[k * 3 + 2]], (next + i) * 3);
      normals.set(normals.subarray(k * 3, k * 3 + 3), (next + i) * 3);
      if (!i) return;
      const p = list[i - 1], a = next + i - 1, b = next + i;
      if (turned) index.push(p, k, a, k, b, a); else index.push(p, a, k, k, a, b);
    });
    next += list.length;
  });
  return { positions, normals, index: all < 65536 ? new Uint16Array(index) : new Uint32Array(index), off: worst };
}

type Node = { x: number; z: number; wide: number; level: number; box: THREE.Box3; kids: Node[]; mesh?: THREE.Mesh; loose: number; wanted: number };

/** The ground in pieces: exact around the eye, and larger and simpler ones farther away. Pieces are made a few in each picture, and an old one stays until what takes its place is ready. */
export function groundTiles(hills: Hills, grid: ReturnType<typeof terrainGrid>, ground: Ground, material: THREE.ShaderMaterial, wake: () => void = () => {}) {
  const group = new THREE.Group(), { half, across } = hills, cell = (2 * half) / (across - 1), leaf = SPAN * cell;
  let deep = 0;
  while (leaf * 2 ** deep < half) deep++;
  const top = leaf * 2 ** deep, made = new Set<Node>();
  let closed = false, tall = -Infinity, flat = Infinity;
  for (let j = 0; j < across; j += 4) for (let i = 0; i < across; i += 4) { const y = ground(i * cell - half, j * cell - half); tall = Math.max(tall, y); flat = Math.min(flat, y); }
  const nodeOf = (x: number, z: number, wide: number, level: number): Node => {
    const kids: Node[] = [];
    if (level) for (const b of [0, 1]) for (const a of [0, 1]) { const nx = x + (a * wide) / 2, nz = z + (b * wide) / 2; if (nx < half && nz < half) kids.push(nodeOf(nx, nz, wide / 2, level - 1)); }
    // Until a piece is made, it may be as high as any ground of the map.
    return { x, z, wide, level, kids, box: new THREE.Box3(new THREE.Vector3(x, flat, z), new THREE.Vector3(Math.min(half, x + wide), tall, Math.min(half, z + wide))), loose: Infinity, wanted: Infinity };
  };
  const roots: Node[] = [];
  for (let z = -half; z < half; z += top) for (let x = -half; x < half; x += top) roots.push(nodeOf(x, z, top, deep));

  const drop = (n: Node) => { if (!n.mesh) return; n.mesh.removeFromParent(); n.mesh.geometry.dispose(); n.mesh = undefined; n.loose = Infinity; made.delete(n); };
  const make = (n: Node, loose: number) => { const steps = making(n, loose); while (!steps.next().done); };
  const making = function* (n: Node, loose: number): Generator<void> {
    let g: THREE.BufferGeometry;
    if (!loose) {
      const i = Math.round((n.x + half) / cell), j = Math.round((n.z + half) / cell);
      g = grid.exact({ x0: i, z0: j, x1: Math.min(across - 1, i + SPAN), z1: Math.min(across - 1, j + SPAN) }, true);
    } else {
      const p = yield* pieceSteps(ground, n.x, n.z, n.wide, loose, half);
      g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(p.positions, 3)).setAttribute("normal", new THREE.BufferAttribute(p.normals, 3)).setIndex(new THREE.BufferAttribute(p.index, 1));
    }
    yield;
    if (closed) return g.dispose();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const old = n.mesh, mesh = new THREE.Mesh(g, material);
    mesh.renderOrder = material.userData.order ?? 5;
    mesh.visible = old?.visible ?? false;
    old?.removeFromParent();
    old?.geometry.dispose();
    n.box.min.y = g.boundingBox!.min.y; n.box.max.y = g.boundingBox!.max.y;
    n.mesh = mesh; n.loose = loose;
    made.add(n);
    group.add(mesh);
  };
  const looseAt = (n: Node, away: number) => {
    if (!n.level && away < (n.loose === 0 ? EXACT * KEEP : EXACT)) return 0;
    const now = LOOSE.find(([far]) => away < far)![1];
    // Finer than needed is kept for a while.
    return n.mesh && n.loose < now && n.loose > 0 && away < (LOOSE.find(([, l]) => l === n.loose)?.[0] ?? 0) * KEEP ? n.loose : now;
  };
  let going: { n: Node; loose: number; steps: Generator<void> } | null = null;
  const follow = (eye: { x: number; y?: number; z: number }, budget: number) => {
    if (closed) return false;
    const at = new THREE.Vector3(eye.x, eye.y ?? ground(eye.x, eye.z), eye.z), until = performance.now() + budget, jobs: { n: Node; loose: number; away: number }[] = [], show = new Set<Node>();
    /** Whether all the ground under a piece can be drawn right now. */
    const visit = (n: Node): boolean => {
      const away = n.box.distanceToPoint(at), split = n.kids.length > 0 && away < n.wide * APART * (n.mesh ? 1 : KEEP);
      if (split) {
        const before = [...show];
        let ready = true;
        for (const kid of n.kids) ready = visit(kid) && ready;
        if (ready) return true;
        // Its quarters aren't there yet, so this one covers for them.
        if (n.mesh) { show.clear(); for (const s of before) show.add(s); show.add(n); return true; }
        return false;
      }
      const loose = looseAt(n, away);
      if (n.loose !== loose) jobs.push({ n, loose, away });
      if (!n.mesh) return false;
      show.add(n);
      return true;
    };
    const walk = () => { jobs.length = 0; show.clear(); for (const r of roots) visit(r); };
    walk();
    jobs.sort((a, b) => a.away - b.away || a.n.level - b.n.level);
    let done = 0;
    // One piece can take longer than this picture has. It goes on in the next one, unless nobody needs it anymore.
    if (going && !jobs.some((j) => j.n === going!.n && j.loose === going!.loose)) going = null;
    for (const job of going ? [going, ...jobs.filter((j) => j.n !== going!.n)] : jobs) {
      if (done && performance.now() >= until) break;
      going = "steps" in job ? job : { ...job, steps: making(job.n, job.loose) };
      let step = going.steps.next();
      while (!step.done && performance.now() < until) step = going.steps.next();
      if (!step.done) break;
      going = null; done++;
    }
    const more = jobs.length > done;
    if (done) { walk(); }
    for (const n of made) n.mesh!.visible = show.has(n);
    if (!more) for (const n of [...made]) if (!show.has(n)) {
      // A larger piece that covers what is shown is kept, so going back up never shows a hole.
      if (n.level < 2) drop(n);
    }
    if (more) wake();
    return more;
  };
  return {
    mesh: group,
    /** Lays all of the ground coarsely, a piece at a time, so there is something to see from the start. */
    *lay() { const each = function* (n: Node): Generator<void> { if (n.level <= Math.max(0, deep - 1)) { if (!n.mesh) make(n, LOOSE[LOOSE.length - 1][1]); n.mesh!.visible = true; yield; } else for (const kid of n.kids) yield* each(kid); }; for (const r of roots) yield* each(r); },
    follow(eye: THREE.Vector3) { follow(eye, 3); },
    /** Everything at once, for a first picture or a test. */
    settle(eye: { x: number; y?: number; z: number }) { let guard = 0; while (follow(eye, 1e9) && guard++ < 20); },
    status() {
      let bytes = 0, fine = 0, triangles = 0, pending = 0;
      for (const n of made) { const g = n.mesh!.geometry; bytes += g.index!.array.byteLength + g.attributes.position.array.byteLength + g.attributes.normal.array.byteLength; if (n.mesh!.visible) { triangles += g.index!.count / 3; if (!n.loose) fine++; } }
      return { fine, coarse: made.size - fine, bytes, pending, triangles };
    },
    /** What is drawn now, for tests. */
    shown: () => [...made].filter((n) => n.mesh!.visible).map((n) => ({ x: n.x, z: n.z, wide: n.wide, loose: n.loose, geometry: n.mesh!.geometry })),
    dispose() { if (closed) return; closed = true; for (const n of [...made]) drop(n); material.dispose(); },
  };
}
