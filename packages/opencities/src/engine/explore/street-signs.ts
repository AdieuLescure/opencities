/*! sheetmetalsigns, MIT, (c) 2026 andyszy: https://github.com/william-wei-zhu/opencities/blob/main/packages/opencities/src/engine/explore/signs/LICENSE */
import * as THREE from "three";
import type { Solid } from "../pick.ts";
import type { World } from "./collide.ts";
import type { Roads } from "./roads.ts";
import { type Board, flush, PLATE_DEPTH, type PlateFits, SHOP_BAND, type shopsOf, signFragment, signVertex, stretches, touchesPlate } from "./shops.ts";
import { draw, fontsFor, measure, type Sign, type StyleId } from "./signs/index.js";
import type { Post, thingsOf } from "./things.ts";

type Corner = [lat: number, lon: number, a: number, bearingA: number, b: number, bearingB: number];
export type SignFile = { style: StyleId; names: [name: string, name2?: string][]; corners: Corner[] };
type Plate = Board & { index: number };
type Mount = { plates: Plate[]; post?: Post & { y: number; side: number } };
type Paths = { net: Roads; walks: number };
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
function curbs(roads: Roads, x: number, z: number, { dx, dz }: Street, paths?: Paths) {
  let low = Infinity, high = -Infinity;
  const include = (net: Roads, end = Infinity) => {
    for (const p of net.near(x, z, 14)) {
      if (p.road >= end || Math.abs(p.dx * dz - p.dz * dx) > 0.35 || net.away(p, x, z) > 14) continue;
      const along = Math.max(0, Math.min(p.long, (x - p.ax) * p.dx + (z - p.az) * p.dz));
      const side = (p.az + along * p.dz - z) * dx - (p.ax + along * p.dx - x) * dz;
      low = Math.min(low, side - p.width / 2);
      high = Math.max(high, side + p.width / 2);
    }
  };
  include(roads);
  // Walking streets have curbs too. A cycle lane is not another street.
  if (paths) include(paths.net, paths.walks);
  return [low, high];
}

/** Two bits choose the curb of each street. Flipping both gives the opposite corner. */
function standing(world: World, roads: Roads, px: number, pz: number, a: Street, b: Street, clear: Things["clear"], paths?: Paths, keep?: Mount): Mount[] {
  const det = a.dx * b.dz - a.dz * b.dx;
  if (Math.abs(det) < 0.2) return [];
  const first = curbs(roads, px, pz, a, paths), second = curbs(roads, px, pz, b, paths), tall = 2.9 + a.tall + b.tall + 0.1;
  if (!Number.isFinite(first[0]) || !Number.isFinite(second[0])) return [];
  const found: Mount[] = [];
  if (keep?.post) found[keep.post.side] = keep;
  const sides = keep?.post ? [3 - keep.post.side] : [0, 3, 1, 2];
  for (const margin of paths ? [0.95, 1.65, 2.4, 3.4] : [0.95, 1.65, 2.4]) for (const side of sides) {
    if (found[side]) continue;
    const u = side & 1 ? first[1] + margin : first[0] - margin, v = side & 2 ? second[1] + margin : second[0] - margin;
    const x = px + (b.dx * u - a.dx * v) / det, z = pz + (b.dz * u - a.dz * v) / det;
    if (Math.hypot(x - px, z - pz) > 30 || !clear(x, z)) continue;
    const edge = roads.edge(x, z), path = paths?.net.edge(x, z) ?? Infinity, y = world.ground(x, z);
    if (edge < 0.5 || path < 0.3 || Math.min(edge, path) > 3.5 || world.bridge(x, Infinity, z) > y || world.push({ x, y, z }, 0.15, tall)) continue;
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
    if (plates.length !== 2) continue;
    const mount = { plates, post: { x, y, z, r: RADIUS, tall, side } };
    if (found[3 - side]) return [found[3 - side], mount];
    found[side] = mount;
  }
  const single = found.find(Boolean);
  return single ? [single] : [];
}

function hanging(world: World, px: number, pz: number, { index, dx, dz, wide, tall }: Street, free: PlateFits) {
  const room = wide / 2 + 0.25, options = [];
  for (const wall of world.near(px, pz, 12)) {
    if (wall.rough) continue;
    for (const { a, long, ux, uz, nx, nz, near, away } of stretches(wall, px, pz, room)) {
      if (away > 12 || Math.abs(nx * dx + nz * dz) > 0.35) continue;
      const x = a.x + ux * near, z = -a.y + uz * near;
      const off = (px - x) * nx + (pz - z) * nz;
      if (off < 1) continue;
      // Where the wall meets the circle 12 m around the crossing.
      const along = (px - x) * ux + (pz - z) * uz, span = Math.sqrt(Math.max(0, 144 - off * off));
      const left = Math.min(near - room, span - along), right = Math.min(long - room - near, span + along);
      options.push({ wall, away, x, z, ux, uz, nx, nz, left, right });
    }
  }
  options.sort((a, b) => a.away - b.away);
  // Try the whole band above the shop windows before going up a row.
  for (const height of [SHOP_BAND, 5]) for (const w of options) {
    const { nx, nz, wall } = w;
    let left = 0, right = 0;
    // Jump straight to the ends of a sign on this wall, nearer end first.
    const skip = (b: Board, gap: number) => {
      const along = (b.x - w.x) * w.ux + (b.z - w.z) * w.uz;
      left = Math.max(left, gap - along); right = Math.max(right, gap + along);
    };
    while (left <= w.left || right <= w.right) {
      const t = right > w.right || (left <= w.left && left < right) ? -left : right;
      const x = w.x + w.ux * t, z = w.z + w.uz * t, y = world.ground(x + nx, z + nz) + height;
      const p = { index, x, y, z, nx, nz, wide, tall };
      if (y - tall / 2 < wall.low || y + tall / 2 > wall.high || !flush(world, p) || Math.hypot(p.x - x, p.z - z) > 0.12) {
        if (t === 0) break;
        if (t < 0) left = Infinity; else right = Infinity;
        continue;
      }
      if (Math.hypot(p.x - px, p.z - pz) <= 12 && free(p, skip)) return p;
      // A sign on a return wall can jut into the way.
      if (t <= 0 && left === -t) left += 0.05;
      if (t >= 0 && right === t) right += 0.05;
    }
  }
}

export function mountSigns(file: SignFile, corner: Corner, [x, z]: readonly [number, number], world: World, roads: Roads, clear: Things["clear"], free: PlateFits, paths?: Paths, keep?: Mount): Mount[] {
  const a = street(file, corner[2], corner[3]), b = street(file, corner[4], corner[5]);
  if (!onWall(file.style)) return standing(world, roads, x, z, a, b, clear, paths, keep);
  const plates: Plate[] = [];
  for (const line of [a, b]) {
    const s = hanging(world, x, z, line, (p, blocked) => free(p, blocked) && !plates.some((o) => touchesPlate(p, o, blocked)));
    if (s) plates.push(s);
  }
  return plates.length ? [{ plates }] : [];
}

/** Left to right as seen from this side. Turn the sheet over, not the lettering. */
export function faceOf(s: Plate, side: number, wall: boolean) {
  const nx = s.nx * side, nz = s.nz * side, x = s.x + nx * (wall ? PLATE_DEPTH : 0.008), z = s.z + nz * (wall ? PLATE_DEPTH : 0.008);
  return { ax: x - nz * s.wide / 2, az: z + nx * s.wide / 2, bx: x + nz * s.wide / 2, bz: z - nx * s.wide / 2, nx, nz };
}

/** One sheet of enamel and one mesh, including the galvanized posts. */
export function streetSigns(scene: THREE.Scene, world: World, roads: Roads, things: Things, file: SignFile, spot: (at: [number, number]) => readonly [number, number], uniforms: Record<string, THREE.IUniform>, small: boolean, base: string, paths?: Paths) {
  const wall = onWall(file.style), sided = ["korea", "tokyo", "hong-kong", "los-angeles"].includes(file.style);
  const slots = small ? 32 : 64, rows = slots / COLS, most = slots / (sided ? 4 : 2), quads = most * (wall ? 2 : 24);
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
  const sides = wall ? [1] : [1, -1], mounted = new Map<Corner, Mount[]>();
  const build = () => {
    count = 0;
    const posts: Post[] = [];
    for (const group of mounted.values()) for (const m of group) {
      if (m.plates.some((p) => sides.some((s) => !pictures.get(key(p, s))?.painted))) continue;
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
  const free: PlateFits = (s, blocked) => {
    for (const group of mounted.values()) for (const m of group) if (m.plates.some((o) => touchesPlate(s, o, blocked))) return false;
    return true;
  };
  const clear = (x: number, z: number) => {
    if (!things.clear(x, z)) return false;
    for (const group of mounted.values()) for (const { post } of group) if (post && Math.hypot(x - post.x, z - post.z) < 1.2) return false;
    return true;
  };
  return {
    follow(renderer: THREE.WebGLRenderer, x: number, z: number, walls: Solid[], shops: Shops | null) {
      const until = performance.now() + 2;
      while (indexed < file.corners.length) {
        const c = file.corners[indexed++], [a, b] = point(c), k = `${cell(a)},${cell(b)}`, list = cells.get(k);
        if (list) list.push(c); else cells.set(k, [c]);
        if (indexed % 256 === 0 && performance.now() >= until) return;
      }
      const now = wall ? shops?.revision ?? 0 : things.revision, wallsChanged = walls !== lastWalls, changed = wallsChanged || now !== revision;
      let dirty = changed || Math.hypot(x - lastX, z - lastZ) > 12;
      if (dirty) {
        lastX = x; lastZ = z; lastWalls = walls; revision = now;
        const near: [number, Corner][] = [];
        for (let i = cell(x) - 2; i <= cell(x) + 2; i++) for (let j = cell(z) - 2; j <= cell(z) + 2; j++) for (const c of cells.get(`${i},${j}`) ?? []) {
          const [a, b] = point(c), d = Math.hypot(a - x, b - z);
          if (d < SEEN + 40) near.push([d, c]);
        }
        const wanted = near.sort(([a], [b]) => a - b).slice(0, most).map(([, c]) => c);
        for (const [c, group] of mounted) {
          if (!wanted.includes(c) || (changed && wall)) mounted.delete(c);
          else if (changed) {
            // Lamps are listed anew every 70 m. Keep each post unless its own spot is taken.
            const still = group.filter(({ post, plates }) => post && things.clear(post.x, post.z) && (!wallsChanged ||
              (!world.push({ ...post }, 0.15, post.tall) && plates.every((p) => !world.push({ x: p.x, y: p.y - p.tall / 2, z: p.z }, p.wide / 2 + 0.04, p.tall)))));
            if (still.length) mounted.set(c, still); else mounted.delete(c);
          }
        }
        todo = wanted.filter((c) => !mounted.has(c) || (changed && mounted.get(c)?.length === 1));
      }
      while (todo.length && performance.now() < until) {
        const c = todo.shift()!;
        mounted.set(c, mountSigns(file, c, point(c), world, roads, clear, (s, blocked) => free(s, blocked) && (!shops || shops.free(s, blocked)), paths, mounted.get(c)?.[0]));
        dirty = true;
      }
      if (dirty) {
        const wanted = new Map<number, Plate>();
        for (const group of mounted.values()) for (const m of group) for (const p of m.plates) for (const side of sides) wanted.set(key(p, side), p);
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
