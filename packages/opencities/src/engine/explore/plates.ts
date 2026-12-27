import * as THREE from "three";
import type { Solid } from "../pick.ts";
import type { World } from "./collide.ts";
import { reach, signFragment, signVertex } from "./shops.ts";

/** The part of each city that has plates, from its southwest to its northeast corner. The Marais in Paris first. */
const PLATED: Record<string, [southwest: [lat: number, lon: number], northeast: [lat: number, lon: number]]> = { "fr/paris": [[48.853, 2.352], [48.866, 2.369]] };
export const platedIn = (id: string) => PLATED[id];
/** Where there are no houses beside the street that would carry its name. */
const BARE = /^(Pont|Passerelle|Souterrain|Tunnel|Voie|Boulevard Périphérique)(\s|$)/;
type Road = [width: number, ...line: number[]];
type Point = { x: number; z: number };
/** One side of a street, just after a crossing. `line` leads away from the crossing. */
export type Corner = { name: string; line: Point[]; /** Half the street's own width. */ half: number; side: 1 | -1 };
export type Plate = { name: string; x: number; y: number; z: number; nx: number; nz: number; wide: number };

// A little larger than the real ones, which are up to 1 m wide and 50 cm high, so they can be read from the middle of the street.
const TALL = 0.56, UP = 3.1, SEEN = 60, ALONG = 14, EDGE = 0.35, BACK = 8, CELL = 40, COLS = 4, W = 512, H = 168, LONG = 16;
const KIND = /^(RUE|BOULEVARD|AVENUE|PLACE|PASSAGE|IMPASSE|QUAI|SQUARE|COUR|VILLA|ALLÉE|CITÉ|GALERIE|PONT|RUELLE|SENTIER|CHEMIN)\s+(.+)$/;
/** The kind of street goes on its own line, over the name. A long name takes two lines, cut where they come out most alike. */
export const wordsOf = (name: string) => {
  const all = name.toLocaleUpperCase("fr"), m = KIND.exec(all), [kind, own] = m ? [m[1], m[2]] : ["", all];
  if (own.length <= LONG) return [kind, own];
  // After a space or a hyphen. The hyphen stays at the end of its line.
  const cuts = [...own.matchAll(/[ -]/g)].map(({ index }) => [own.slice(0, index + 1).trimEnd(), own.slice(index + 1)]), longest = (two: string[]) => Math.max(...two.map((l) => l.length));
  return [kind, ...(cuts.sort((a, b) => longest(a) - longest(b))[0] ?? [own])];
};
const widthOf = (name: string) => { const [, ...lines] = wordsOf(name); return Math.min(1.68, Math.max(0.95, 0.3 + Math.max(...lines.map((l) => l.length)) * (lines.length > 1 ? 0.07 : 0.085))); };

/** Both sides of every street with a name, where it meets another one. `nameOf` gives a road's name by its place in the list, and `within` says which spots have plates. */
export function cornersOf(roads: Road[], nameOf: (road: number) => string | undefined, within: (p: Point) => boolean = () => true): Corner[] {
  const arms = new Map<string, { dx: number; dz: number; name?: string }[]>(), out: Corner[] = [];
  const lines = roads.map(([width, ...l], i) => ({ half: width / 2, name: nameOf(i), line: Array.from({ length: l.length / 2 }, (_, i) => ({ x: l[i * 2] / 2, z: -l[i * 2 + 1] / 2 })) })), key = (p: Point) => `${p.x},${p.z}`;
  const toward = (a: Point, b: Point) => { const long = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { dx: (b.x - a.x) / long, dz: (b.z - a.z) / long }; };
  lines.forEach(({ name, line }) => line.forEach((p, i) => { for (const q of [line[i - 1], line[i + 1]]) if (q) { const k = key(p), l = arms.get(k), arm = { name, ...toward(p, q) }; if (l) l.push(arm); else arms.set(k, [arm]); } }));
  lines.forEach(({ half, name, line }) => {
    if (!name || BARE.test(name)) return;
    line.forEach((p, i) => {
      if (!within(p)) return;
      for (const away of [line.slice(0, i + 1).reverse(), line.slice(i)]) {
        if (away.length < 2) continue;
        const { dx, dz } = toward(away[0], away[1]);
        // The same street going on, or a bend in it, isn't a corner.
        const others = arms.get(key(p))!.filter((o) => o.name !== name && Math.abs(o.dx * dz - o.dz * dx) > 0.4);
        if (others.length) for (const side of [1, -1] as const) out.push({ name, line: away, half, side });
      }
    });
  });
  return out;
}

/** The strip of bare wall over the shopfronts, or over the first row of windows that is high enough. It follows the floors that `shaders.ts` draws, so every plate on a building is on one line. */
export function stripOf({ low, high }: Pick<Solid, "low" | "high">, ground: number) {
  const tall = high - low, base = tall > 12 ? 4.6 : 0, span = Math.max(2.6, tall - base - (tall > 7 ? 1.2 : 0.3)), floor = span / Math.max(1, Math.floor(span / 3.5 + 0.5));
  let y = base ? low + 4.1 : low + floor * 1.04;
  for (let n = 1; y < ground + 2.4; n++) y = low + base + floor * (n + 0.04);
  return Math.min(y, high - TALL / 2 - 0.15);
}

/** A place for the plate on the first flat wall after a crossing, the same short way from the building's corner each time, or null. */
export function mount(world: World, { name, line, half, side }: Corner): Plate | null {
  const wide = widthOf(name), room = wide / 2 + EDGE, [first] = line, walls = world.near(first.x, first.z, 45).filter((s) => !s.rough && !s.open);
  const long = line.slice(1).map((p, i) => Math.hypot(p.x - line[i].x, p.z - line[i].z)), all = long.reduce((sum, l) => sum + l, 0);
  const at = (t: number, on?: Solid): { plate: Plate; solid: Solid } | null => {
    let i = 0, left = t;
    while (i < long.length - 1 && left > long[i]) left -= long[i++];
    const a = line[i], b = line[i + 1], dx = (b.x - a.x) / (long[i] || 1), dz = (b.z - a.z) / (long[i] || 1), nx = -dz * side, nz = dx * side, x = a.x + dx * left, z = a.z + dz * left, ground = world.ground(x + nx * half, z + nz * half);
    let solid: Solid | undefined, mid = half + 9;
    for (const s of walls) { const far = reach([s], x, ground + UP, z, nx, nz); if (far < mid) { mid = far; solid = s; } }
    if (!solid || mid < 1 || (on && solid !== on)) return null;
    const y = stripOf(solid, ground), across = [-room, -room / 2, room / 2, room].map((o) => reach(walls, x + dx * o, y, z + dz * o, nx, nz)), lean = (across[3] - across[0]) / (2 * room);
    if (!(Math.abs(lean) < 0.5) || across.some((far, k) => !(Math.abs(far - mid - lean * [-room, -room / 2, room / 2, room][k]) < 0.05))) return null;
    // Along the wall itself, which may not run quite like the street.
    const size = Math.hypot(1, lean), ux = (dx + nx * lean) / size, uz = (dz + nz * lean) / size;
    return { solid, plate: { name, x: x + nx * mid, y, z: z + nz * mid, nx: uz * side, nz: -ux * side, wide } };
  };
  for (let t = 0; t < Math.min(all, ALONG + half); t += 0.4) {
    const found = at(t);
    if (!found) continue;
    // Back to the building's corner, in large steps and then small ones, so both plates there are as close to it. It can be a little before the crossing. A wall that just goes on has no corner to go to.
    let back = 0, best = found.plate;
    for (const step of [0.4, 0.05]) for (;;) {
      const closer = at(t - back - step, found.solid);
      if (!closer) break;
      back += step; best = closer.plate;
      if (back > BACK) return found.plate;
    }
    return best;
  }
  return null;
}

/** Blue enamel plates with the street's name, on the walls at each corner. Only the nearest are up, and they share one picture. */
export function platesOf(scene: THREE.Scene, world: World, roads: Road[], nameOf: (road: number) => string | undefined, [[west, south], [east, north]]: (readonly [x: number, z: number])[], uniforms: Record<string, THREE.IUniform>, small: boolean) {
  const slots = small ? 16 : 32, rows = slots / COLS, cells = new Map<string, Corner[]>(), found = new Map<Corner, Plate | null>();
  let before = new Map<Corner, Plate | null>();
  for (const c of cornersOf(roads, nameOf, ({ x, z }) => x > west && x < east && z < south && z > north)) { const k = `${Math.floor(c.line[0].x / CELL)},${Math.floor(c.line[0].z / CELL)}`, l = cells.get(k); if (l) l.push(c); else cells.set(k, [c]); }
  const sheet = new THREE.DataTexture(new Uint8Array(COLS * W * rows * H * 4), COLS * W, rows * H), strip = Object.assign(document.createElement("canvas"), { width: W, height: H }), pen = strip.getContext("2d")!, page = new THREE.CanvasTexture(strip);
  Object.assign(sheet, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  page.flipY = false;
  const at = new Float32Array(slots * 18), uv = new Float32Array(slots * 12), out = new Float32Array(slots * 18), g = new THREE.BufferGeometry();
  for (const [name, a, n] of [["position", at, 3], ["aAt", uv, 2], ["aOut", out, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  // Enamel has no light of its own, so after dark it only catches some from the street.
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: signVertex, fragmentShader: signFragment(SEEN, 0.4), uniforms: { ...uniforms, uSheet: { value: sheet } }, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.renderOrder = 12;
  scene.add(mesh);
  const shown: (Plate | null)[] = Array(slots).fill(null);
  let lastX = Infinity, lastZ = 0, lastWalls: Solid[] | undefined, todo: Corner[] = [], around: Corner[] = [], settled = true;

  const placed = (c: Corner) => {
    if (!found.has(c)) { const p = mount(world, c), old = before.get(c); found.set(c, p && old && Math.hypot(p.x - old.x, p.y - old.y, p.z - old.z) < 0.01 ? old : p); }
    return found.get(c)!;
  };
  const near = (x: number, z: number, n: number) => { const out: Corner[] = [], cx = Math.floor(x / CELL), cz = Math.floor(z / CELL); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) out.push(...(cells.get(`${cx + i},${cz + j}`) ?? [])); return out; };

  const paint = (renderer: THREE.WebGLRenderer, { name, wide }: Plate, k: number) => {
    const scale = H / TALL, w = wide * scale, [kind, ...lines] = wordsOf(name), font = (n: number) => (pen.font = `700 ${n}px "Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif`);
    pen.fillStyle = "#1d5a3c"; pen.fillRect(0, 0, W, H);
    pen.fillStyle = "#f4f4ee"; pen.fillRect(11, 11, w - 22, H - 22);
    pen.fillStyle = "#17439b"; pen.fillRect(14, 14, w - 28, H - 28);
    pen.fillStyle = "#ffffff"; pen.textAlign = "center"; pen.textBaseline = "middle";
    const two = lines.length > 1;
    let size = two ? 48 : 62;
    while (size > 20 && (font(size), Math.max(...lines.map((l) => pen.measureText(l).width)) > w - 52)) size -= 2;
    font(size); lines.forEach((l, i) => pen.fillText(l, w / 2, two ? H * (kind ? [0.5, 0.79] : [0.33, 0.69])[i] : kind ? H * 0.64 : H / 2 + 3));
    if (kind) { font(two ? 32 : 40); pen.fillText(kind, w / 2, H * (two ? 0.235 : 0.3)); }
    page.needsUpdate = true;
    renderer.initTexture(sheet);
    renderer.copyTextureToTexture(page, sheet, null, new THREE.Vector2((k % COLS) * W, Math.floor(k / COLS) * H));
  };
  const build = ({ x, y, z, nx, nz, wide }: Plate, k: number) => {
    const u0 = (k % COLS) / COLS, v0 = Math.floor(k / COLS) / rows, u1 = u0 + ((wide / TALL) * H) / (COLS * W), v1 = v0 + 1 / rows;
    // From the street, the left end is where the text starts.
    const p = (along: number, high: number) => [x + (nz * along * wide) / 2 + nx * 0.05, y + (high * TALL) / 2, z - (nx * along * wide) / 2 + nz * 0.05];
    const c = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], t = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]];
    [0, 1, 2, 0, 2, 3].forEach((q, i) => { const o = k * 6 + i; at.set(c[q], o * 3); uv.set(t[q], o * 2); out.set([nx, 0, nz], o * 3); });
  };

  return {
    /** The plates near a spot, whether they are up yet or not, so that shop signs leave them room. */
    around: (x: number, z: number) => near(x, z, 1).map(placed).filter((p): p is Plate => Boolean(p)),
    /** Keeps the nearest plates up as someone moves. A little work each frame, so nothing stutters. `solids` are the walls when they come and go. */
    follow(renderer: THREE.WebGLRenderer, x: number, z: number, solids?: Solid[]) {
      const walls = solids !== lastWalls;
      // Most walls are the same after others arrive, so a plate that didn't move isn't painted again.
      if (walls) { lastWalls = solids; before = new Map([...before, ...found]); found.clear(); }
      if (walls || Math.hypot(x - lastX, z - lastZ) > 6) {
        lastX = x; lastZ = z; settled = false;
        around = near(x, z, Math.ceil((SEEN + ALONG) / CELL));
        const far = (c: Corner) => Math.hypot(c.line[0].x - x, c.line[0].z - z);
        todo = around.filter((c) => !found.has(c)).sort((a, b) => far(a) - far(b));
      }
      if (settled) return;
      const until = performance.now() + 2;
      while (todo.length && performance.now() < until) placed(todo.shift()!);
      if (todo.length) return;
      const wanted: Plate[] = [], away = (p: Plate) => Math.hypot(p.x - x, p.z - z);
      for (const p of around.map((c) => found.get(c)).filter((p): p is Plate => Boolean(p) && away(p!) < SEEN + 6).sort((a, b) => away(a) - away(b))) {
        if (wanted.length === slots) break;
        // Short blocks and split crossings would repeat a name, and two plates never share a spot.
        if (!wanted.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < (o.name === p.name && o.nx * p.nx + o.nz * p.nz > 0.5 ? 8 : (o.wide + p.wide) / 2 + 0.1))) wanted.push(p);
      }
      const keep = new Set(wanted), has = new Set(shown);
      let changed = 0;
      for (const [k, p] of shown.entries()) if (p && !keep.has(p)) { shown[k] = null; at.fill(0, k * 18, (k + 1) * 18); changed++; }
      let painted = 0;
      for (const p of wanted) {
        if (has.has(p)) continue;
        if (painted >= 3) break;
        const k = shown.indexOf(null);
        shown[k] = p; paint(renderer, p, k); build(p, k);
        painted++; changed++;
      }
      settled = painted < 3;
      if (changed) for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
    },
    /** The plates that are up, for tests. */
    up: () => shown.filter((p): p is Plate => Boolean(p)),
    dispose() { mesh.removeFromParent(); g.dispose(); mesh.material.dispose(); sheet.dispose(); page.dispose(); },
  };
}
