/*! sheetmetalsigns, MIT, (c) 2026 andyszy: https://github.com/william-wei-zhu/opencities/blob/main/packages/opencities/src/engine/explore/signs/LICENSE */
import * as THREE from "three";
import type { Solid } from "../pick.ts";
import type { World } from "./collide.ts";
import type { Roads } from "./roads.ts";
import { type Board, flush, type shopsOf, signFragment, signVertex, stretches } from "./shops.ts";
import { draw, fontsFor, measure, type Sign, type StyleId } from "./signs/index.js";
import type { Post, thingsOf } from "./things.ts";

type Corner = [lat: number, lon: number, a: number, bearingA: number, b: number, bearingB: number];
export type SignFile = { style: StyleId; names: [name: string, name2?: string][]; corners: Corner[] };
type Plate = Board & { index: number; tall: number };
type Mount = { plates: Plate[]; post?: Post & { y: number } };
type Street = { index: number; dx: number; dz: number; wide: number; tall: number };
type Things = ReturnType<typeof thingsOf>;
type Shops = ReturnType<typeof shopsOf>;
const SEEN = 78, CELL = 60, W = 384, H = 96, COLS = 4, RADIUS = 0.036;
const onWall = (style: StyleId) => style === "london" || style === "paris";
const nameOf = ({ names }: SignFile, i: number): Sign => ({ name: names[i][0], name2: names[i][1] });
const street = (file: SignFile, index: number, bearing: number): Street => {
  const angle = bearing * Math.PI / 180, { width, height } = measure(file.style, nameOf(file, index));
  return { index, dx: Math.sin(angle), dz: -Math.cos(angle), wide: width, tall: height };
};

/** The two outside curbs, including both halves of a divided street. */
function curbs(roads: Roads, x: number, z: number, { dx, dz }: Street) {
  let low = Infinity, high = -Infinity;
  for (const p of roads.near(x, z, 14)) {
    if (Math.abs(p.dx * dz - p.dz * dx) > 0.35 || roads.away(p, x, z) > 14) continue;
    const along = Math.max(0, Math.min(p.long, (x - p.ax) * p.dx + (z - p.az) * p.dz));
    const side = (p.az + along * p.dz - z) * dx - (p.ax + along * p.dx - x) * dz;
    low = Math.min(low, side - p.width / 2);
    high = Math.max(high, side + p.width / 2);
  }
  return [low, high];
}

/** Intersect the two curb lines, not the two center lines. Try all four corners. */
function standing(world: World, roads: Roads, px: number, pz: number, a: Street, b: Street, clear: Things["clear"]): Mount | null {
  const det = a.dx * b.dz - a.dz * b.dx;
  if (Math.abs(det) < 0.2) return null;
  const first = curbs(roads, px, pz, a), second = curbs(roads, px, pz, b), tall = 2.9 + a.tall + b.tall + 0.1;
  if (!Number.isFinite(first[0]) || !Number.isFinite(second[0])) return null;
  for (const margin of [0.95, 1.65, 2.4]) for (const u of [first[0] - margin, first[1] + margin]) for (const v of [second[0] - margin, second[1] + margin]) {
    const x = px + (b.dx * u - a.dx * v) / det, z = pz + (b.dz * u - a.dz * v) / det;
    if (Math.hypot(x - px, z - pz) > 30 || !clear(x, z)) continue;
    const edge = roads.edge(x, z), y = world.ground(x, z);
    if (edge < 0.5 || edge > 3.5 || world.bridge(x, Infinity, z) > y || world.push({ x, y, z }, 0.15, tall)) continue;
    const plates: Plate[] = [];
    let bottom = y + 2.9;
    for (const { index, dx, dz, wide, tall } of [a, b]) {
      // Leave the letters clear of the pole. Prefer the end away from the crossing.
      const away = (x - px) * dx + (z - pz) * dz < 0 ? -1 : 1;
      for (const way of [away, -away]) {
        const along = way * (wide / 2 + 0.03), cx = x + dx * along, cz = z + dz * along;
        if (world.push({ x: cx, y: bottom, z: cz }, wide / 2 + 0.04, tall) || world.bridge(cx, Infinity, cz) > y) continue;
        plates.push({ index, x: cx, y: bottom + tall / 2, z: cz, nx: -dz * way, nz: dx * way, wide, tall });
        break;
      }
      bottom += tall + 0.055;
    }
    if (plates.length === 2) return { plates, post: { x, y, z, r: RADIUS, tall } };
  }
  return null;
}

/** Thin plates can sit just around the corner from one another. Test the ends against each wall. */
function overlap(a: Board, b: Board) {
  const x = b.x - a.x, z = b.z - a.z, across = Math.abs(a.nx * b.nz - a.nz * b.nx) / 2;
  return Math.hypot(x, z) < (a.wide + b.wide) / 2 + 0.15 && Math.abs(x * a.nx + z * a.nz) < b.wide * across + 0.1 && Math.abs(x * b.nx + z * b.nz) < a.wide * across + 0.1;
}

function hanging(world: World, px: number, pz: number, { index, dx, dz, wide, tall }: Street, free: (s: Board) => boolean) {
  const options: { plate: Plate; away: number }[] = [];
  for (const wall of world.near(px, pz, 12)) {
    if (wall.rough) continue;
    for (const { a, ux, uz, nx, nz, near, away } of stretches(wall, px, pz, wide / 2 + 0.25)) {
      if (away > 12 || Math.abs(nx * dx + nz * dz) > 0.35) continue;
      const x = a.x + ux * near, z = -a.y + uz * near;
      if ((px - x) * nx + (pz - z) * nz < 1) continue;
      const y = world.ground(x + nx, z + nz) + 3;
      if (y - tall / 2 < wall.low || y + tall / 2 > wall.high) continue;
      options.push({ plate: { index, x, y, z, nx, nz, wide, tall }, away });
    }
  }
  for (const { plate } of options.sort((a, b) => a.away - b.away)) {
    if (flush(world, plate) && Math.hypot(plate.x - px, plate.z - pz) <= 12 && free(plate)) return plate;
  }
}

export function mountSigns(file: SignFile, corner: Corner, [x, z]: readonly [number, number], world: World, roads: Roads, clear: Things["clear"], free: (s: Board) => boolean): Mount | null {
  const a = street(file, corner[2], corner[3]), b = street(file, corner[4], corner[5]);
  if (!onWall(file.style)) return standing(world, roads, x, z, a, b, clear);
  const plates: Plate[] = [];
  for (const line of [a, b]) {
    const s = hanging(world, x, z, line, (p) => free(p) && !plates.some((o) => overlap(p, o)));
    if (s) plates.push(s);
  }
  return plates.length ? { plates } : null;
}

/** Left to right as seen from this side. Turn the sheet over, not the lettering. */
export function faceOf(s: Plate, side: number, wall: boolean) {
  const nx = s.nx * side, nz = s.nz * side, x = s.x + nx * (wall ? 0.025 : 0.008), z = s.z + nz * (wall ? 0.025 : 0.008);
  return { ax: x - nz * s.wide / 2, az: z + nx * s.wide / 2, bx: x + nz * s.wide / 2, bz: z - nx * s.wide / 2, nx, nz };
}

/** One sheet of enamel and one mesh, including the galvanized posts. */
export function streetSigns(scene: THREE.Scene, world: World, roads: Roads, things: Things, file: SignFile, spot: (at: [number, number]) => readonly [number, number], uniforms: Record<string, THREE.IUniform>, small: boolean, base: string) {
  const wall = onWall(file.style), sided = ["korea", "tokyo", "hong-kong", "los-angeles"].includes(file.style);
  const slots = small ? 32 : 64, rows = slots / COLS, most = slots / (sided ? 4 : 2), quads = most * 12;
  const sheet = new THREE.DataTexture(new Uint8Array(COLS * W * rows * H * 4), COLS * W, rows * H);
  Object.assign(sheet, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  const strip = Object.assign(document.createElement("canvas"), { width: W, height: H }), pen = strip.getContext("2d")!, page = new THREE.CanvasTexture(strip);
  page.flipY = false;
  const at = new Float32Array(quads * 12), uv = new Float32Array(quads * 8), out = new Float32Array(quads * 12), g = new THREE.BufferGeometry(), indices = [];
  for (let i = 0; i < quads * 4; i += 4) indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  g.setIndex(indices); g.setDrawRange(0, 0);
  for (const [name, a, n] of [["position", at, 3], ["aAt", uv, 2], ["aOut", out, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { STREET_NAMES: 1 }, vertexShader: signVertex, fragmentShader: signFragment(SEEN), uniforms: { ...uniforms, uSheet: { value: sheet } } }));
  mesh.frustumCulled = false; mesh.renderOrder = 12;
  scene.add(mesh);

  type Picture = { sign: Sign; plate: Plate; slot: number; ready: boolean; painted: boolean };
  const fonts = new Map<string, FontFace>(), pictures = new Map<number, Picture>();
  const key = (p: Plate, side: number) => 2 * p.index + Number(sided && side < 0);
  const prepare = async (picture: Picture) => {
    await Promise.all(fontsFor(file.style, picture.sign).map(({ family, weight, file }) => {
      let font = fonts.get(file);
      if (!font) {
        font = new FontFace(family, `url("${new URL(file, new URL(base, location.href))}")`, { weight: String(weight) });
        fonts.set(file, font);
        document.fonts.add(font);
      }
      return font.load();
    }));
    picture.ready = true;
  };
  const paint = (renderer: THREE.WebGLRenderer, { sign, slot, plate }: Picture) => {
    const width = H * plate.wide / plate.tall;
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, W, H);
    pen.scale(W / width, 1);
    draw(pen, file.style, sign, { width, height: H });
    page.needsUpdate = true;
    renderer.initTexture(sheet);
    renderer.copyTextureToTexture(page, sheet, null, new THREE.Vector2((slot % COLS) * W, Math.floor(slot / COLS) * H));
  };
  let count = 0;
  const quad = (ax: number, az: number, bx: number, bz: number, low: number, high: number, nx: number, nz: number, slot = -1) => {
    const k = count++, u = (slot % COLS) / COLS, v = Math.floor(slot / COLS) / rows, right = slot < 0 ? u : u + 1 / COLS, bottom = v + 1 / rows;
    at.set([ax, low, az, bx, low, bz, bx, high, bz, ax, high, az], 12 * k);
    uv.set([u, bottom, right, bottom, right, v, u, v], 8 * k);
    for (let i = 0; i < 4; i++) out.set([nx, 0, nz], 12 * k + i * 3);
  };
  const sides = wall ? [1] : [1, -1], mounted = new Map<Corner, Mount | null>();
  const build = () => {
    count = 0;
    const posts: Post[] = [];
    for (const m of mounted.values()) {
      if (!m || m.plates.some((p) => sides.some((s) => !pictures.get(key(p, s))?.painted))) continue;
      for (const p of m.plates) for (const side of sides) {
        const { ax, az, bx, bz, nx, nz } = faceOf(p, side, wall);
        quad(ax, az, bx, bz, p.y - p.tall / 2, p.y + p.tall / 2, nx, nz, pictures.get(key(p, side))!.slot);
      }
      if (!m.post) continue;
      posts.push(m.post);
      const { x, y, z, r, tall } = m.post;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, b = (i + 1) * Math.PI / 4, mid = (a + b) / 2;
        quad(x + r * Math.sin(a), z + r * Math.cos(a), x + r * Math.sin(b), z + r * Math.cos(b), y - 0.15, y + tall, Math.sin(mid), Math.cos(mid));
      }
    }
    if (!wall) things.stand(posts, true);
    g.setDrawRange(0, count * 6);
    for (const a of Object.values(g.attributes)) a.needsUpdate = true;
  };

  const cells = new Map<string, Corner[]>(), cell = (x: number) => Math.floor(x / CELL);
  const point = (c: Corner) => spot([c[0], c[1]]);
  let indexed = 0, lastX = Infinity, lastZ = 0, revision = -1, lastWalls: Solid[] | undefined, todo: Corner[] = [];
  const free = (s: Board) => !Array.from(mounted.values()).some((m) => m?.plates.some((o) => overlap(s, o)));
  const clear = (x: number, z: number) => things.clear(x, z) && !Array.from(mounted.values()).some((m) => m?.post && Math.hypot(x - m.post.x, z - m.post.z) < 1.2);
  return {
    follow(renderer: THREE.WebGLRenderer, x: number, z: number, walls: Solid[], shops: Shops | null) {
      const until = performance.now() + 2;
      while (indexed < file.corners.length) {
        const c = file.corners[indexed++], [a, b] = point(c), k = `${cell(a)},${cell(b)}`, list = cells.get(k);
        if (list) list.push(c); else cells.set(k, [c]);
        if (indexed % 256 === 0 && performance.now() >= until) return;
      }
      const now = wall ? shops?.revision ?? 0 : things.revision, changed = walls !== lastWalls || now !== revision;
      let dirty = changed || Math.hypot(x - lastX, z - lastZ) > 12;
      if (dirty) {
        lastX = x; lastZ = z; lastWalls = walls; revision = now;
        const near: [number, Corner][] = [];
        for (let i = cell(x) - 2; i <= cell(x) + 2; i++) for (let j = cell(z) - 2; j <= cell(z) + 2; j++) for (const c of cells.get(`${i},${j}`) ?? []) {
          const [a, b] = point(c), d = Math.hypot(a - x, b - z);
          if (d < SEEN + 40) near.push([d, c]);
        }
        const wanted = near.sort(([a], [b]) => a - b).slice(0, most).map(([, c]) => c);
        for (const c of mounted.keys()) if (changed || !wanted.includes(c)) mounted.delete(c);
        todo = wanted.filter((c) => !mounted.has(c));
      }
      while (todo.length && performance.now() < until) {
        const c = todo.shift()!;
        mounted.set(c, mountSigns(file, c, point(c), world, roads, clear, (s) => free(s) && (!shops || shops.free(s))));
        dirty = true;
      }
      if (dirty) {
        const wanted = new Map<number, Plate>();
        for (const m of mounted.values()) if (m) for (const p of m.plates) for (const side of sides) wanted.set(key(p, side), p);
        const used = new Set<number>();
        for (const [k, picture] of pictures) if (wanted.has(k)) used.add(picture.slot); else pictures.delete(k);
        let slot = 0;
        for (const [k, plate] of wanted) if (!pictures.has(k)) {
          while (used.has(slot)) slot++;
          const sign = nameOf(file, plate.index);
          if (sided) sign.outer = k % 2 ? "left" : "right";
          const picture = { sign, plate, slot: slot++, ready: false, painted: false };
          pictures.set(k, picture);
          void prepare(picture).catch((e) => console.warn("Street sign font:", e));
        }
      }
      let left = 2;
      for (const picture of pictures.values()) if (picture.ready && !picture.painted) {
        if (performance.now() >= until) break;
        paint(renderer, picture); picture.painted = dirty = true;
        if (!--left) break;
      }
      if (dirty) build();
    },
    dispose() {
      if (!wall) things.stand([], true);
      for (const font of fonts.values()) document.fonts.delete(font);
      mesh.removeFromParent(); g.dispose(); mesh.material.dispose(); sheet.dispose(); page.dispose();
    },
  };
}
