// Run after poble-sec.mjs, before adding the rows. Distances on the map are half meters.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { shape, glb } from "./tools.mjs";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";

const folder = "places/es/barcelona";
const scene = JSON.parse(readFileSync(folder + "/scene.json"));
const ground = groundFrom(scene.hills, true);
const { hypot, abs, min, max, round } = Math;
const path = [
  [-550, -2691],
  [-550, -2722],
  [-555, -2742],
  [-716, -3068],
  [-727, -3084],
  [-801, -3236],
  [-841, -3396],
  [-885, -3563],
  [-892.2, -3582.7],
];
const stops = [0];
const segments = path.slice(1).map(([a, b], i) => {
  const [x, y] = path[i],
    l = hypot(a - x, b - y),
    dx = (a - x) / l,
    dy = (b - y) / l;
  stops.push(stops[i] + l / 2);
  return { x, y, l, dx, dy };
});
function along(d, side = 0) {
  const i = segments.findIndex((_, j) => d <= stops[j + 1]);
  const { x, y, dx, dy } = segments[i];
  return [x + 2 * ((d - stops[i]) * dx - side * dy), y + 2 * ((d - stops[i]) * dy + side * dx)];
}
const blocks = [];
function add(id, h, flat) {
  if (flat[0] < -1050 || flat[0] > -400 || flat[1] > -2550 || flat[1] < -3700) return;
  const ring = [];
  for (let i = 0; i < flat.length; i += 2) ring.push(new Vector2(flat[i], flat[i + 1]));
  if (ShapeUtils.isClockWise(ring)) ring.reverse();
  const edges = ring.map(({ x, y }, i) => {
    const q = ring[(i + 1) % ring.length],
      u = q.x - x,
      v = q.y - y;
    return { x, y, u, v, len: hypot(u, v) / 2, id };
  });
  blocks.push({ id, h: h / 2, ring, edges });
}
for (const [id, h, ...flat] of scene.buildings) add(id, h, flat);
for (const p of scene.parts) add(p[9], p[0], p.slice(10));

// Sample both sides every 25 cm. Only the first wall facing the street gets balconies.
// Include the other wings of each selected house, preserving courtyards and roof heights.
const candidates = blocks.flatMap((b) => b.edges),
  fronts = new Map();
segments.forEach(({ x, y, l, dx, dy }, i) => {
  for (let j = 0; j < l; j += 0.5) {
    const a = x + j * dx,
      b = y + j * dy;
    for (const side of [-1, 1]) {
      let best = 16,
        hit;
      for (const e of candidates) {
        const k = e.u * dx + e.v * dy,
          t = ((a - e.x) * dx + (b - e.y) * dy) / k;
        if (!(t >= 0 && t <= 1)) continue;
        const distance = side * ((e.y + e.v * t - b) * dx - (e.x + e.u * t - a) * dy);
        if (distance > 0 && distance < best) {
          best = distance;
          hit = e;
        }
      }
      if (hit && abs(hit.u * dx + hit.v * dy) > hit.len * 1.6) {
        hit.front = true;
        if (!fronts.has(hit.id)) fronts.set(hit.id, stops[i] + j / 2);
      }
    }
  }
});
const colors = ["#e2d6bf", "#d3b88c", "#c9a28a", "#d5cfc2", "#e0c3aa", "#d7b29b", "#dccbaa", "#d9cdb6"];
const iron = "metal #343737",
  stone = "stone #ebdeca",
  glass = "glass #435360",
  roof = "brick #ae7964";
const shutters = ["paint #566c61", "paint #926852", "paint #70797b", "paint #52605e"];
const source = "https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/salva.mjs";
mkdirSync(".cache", { recursive: true });
async function put(id, origin, detail, plain, building, options, notes) {
  const file = ".cache/" + id + ".glb",
    light = ".cache/" + id + "-plain.glb";
  writeFileSync(file, glb(detail));
  writeFileSync(light, glb(plain));
  const [x, y] = origin,
    at = [41.387 + y / 222640, 2.1701 + x / (222640 * Math.cos((41.387 * Math.PI) / 180))];
  await addLandmark(
    folder,
    file,
    {
      id,
      building,
      at,
      by: "enmarc4",
      name: "Carrer de Salvà",
      source,
      license: "MIT",
      plain: light,
      terrainFit: true,
      notes,
      ...options,
    },
    console.log,
  );
}
function row(origin, ids) {
  const base = ground(origin),
    s = shape(),
    far = shape();
  const at = (x, y, h) => [(x - origin[0]) / 2, h - base, (origin[1] - y) / 2];
  for (const { id, h, edges, ring } of blocks) {
    if (!ids.includes(id)) continue;
    const seed = Number(id.slice(1)),
      wall = "paint " + colors[seed % colors.length],
      blind = shutters[seed % 4];
    const heights = ring.map((p) => ground([p.x, p.y])),
      low = min(...heights) - 0.6,
      foot = heights.reduce((a, b) => a + b) / heights.length,
      top = foot + h;
    for (const f of ShapeUtils.triangulateShape(ring, [])) {
      const tri = f.map((i) => at(ring[i].x, ring[i].y, top));
      for (const m of [s, far]) m.tri(roof, ...tri);
    }
    for (const { x, y, u, v, len, front } of edges) {
      if (!len) continue;
      const p = (a, z, d = 0) => at(x + (a * u + d * v) / len, y + (a * v - d * u) / len, z);
      const rect = (m, c, a, b, z, t, d) => m.quad(c, p(a, z, d), p(b, z, d), p(b, t, d), p(a, t, d));
      const slab = (c, a, b, z, t, d) => {
        rect(s, c, a, b, z, t, d);
        s.quad(c, p(a, t, d), p(b, t, d), p(b, t), p(a, t));
        s.quad(c, p(a, z), p(b, z), p(b, z, d), p(a, z, d));
        for (const k of [a, b]) s.quad(c, p(k, z), p(k, z, d), p(k, t, d), p(k, t));
      };
      for (const m of [s, far]) rect(m, wall, 0, len, low, top, 0);
      if (len < 2.1) continue;
      const floors = max(1, round(h / 3.5)),
        pitch = (h - 4) / max(1, floors - 1),
        bays = max(1, round(len / 3.1)),
        bay = len / bays;
      if (front) {
        slab(stone, 0, len, top - 0.24, top, 0.26);
        slab(stone, 0, len, foot + 3.46, foot + 3.65, 0.21);
        rect(s, "stone #a79682", 0, len, low, foot + 0.85, 0.03);
      }
      for (let j = 0; j < bays; j++) {
        const c = (j + 0.5) * bay,
          w = min(bay * 0.29, 0.73);
        if (front) {
          const portal = j === seed % bays,
            span = portal ? w : bay * 0.435;
          rect(s, portal ? blind : glass, c - span, c + span, low, foot + 3.3, 0.07);
          rect(s, iron, c - 0.045, c + 0.045, low, foot + 3.26, 0.105);
          rect(s, iron, c - span, c + span, foot + 2.55, foot + 2.64, 0.11);
          if (!portal && seed % 3 === 1) {
            s.quad(
              blind,
              p(c - span, foot + 3.3),
              p(c - span, foot + 2.89, 0.81),
              p(c + span, foot + 2.89, 0.81),
              p(c + span, foot + 3.3),
            );
            rect(s, blind, c - span, c + span, foot + 2.76, foot + 2.89, 0.81);
          }
        }
        for (let k = 1; k < floors; k++) {
          const z = foot + 3.94 + (k - 1) * pitch,
            t = z + min(2.51, pitch - 0.61);
          const balcony = front && (k === 1 || seed % 4 !== 0 || j % 2 === 0);
          const sill = balcony ? z : z + 0.81;
          rect(s, glass, c - w, c + w, sill, t, 0.065);
          if (!front) continue;
          rect(far, glass, c - w, c + w, sill, t, 0.13);
          rect(s, stone, c - w - 0.1, c + w + 0.1, sill - 0.06, t + 0.13, 0.03);
          rect(s, iron, c - 0.035, c + 0.035, sill, t, 0.1);
          if ((seed + k * 7 + j) % 5 === 0) rect(s, blind, c - w, c + w, t - 0.87, t, 0.115);
          if (!balcony) continue;
          const r = min(bay * 0.43, 1.12),
            d = 0.63 + (seed % 3) * 0.095;
          slab(stone, c - r, c + r, z - 0.14, z, d);
          rect(s, iron, c - r, c + r, z + 0.94, z + 1, d);
          rect(s, iron, c - r, c + r, z + 0.12, z + 0.17, d);
          for (let n = -5; n <= 5; n++) {
            const a = c + (n * r) / 5;
            rect(s, iron, a - 0.023, a + 0.023, z, z + 0.96, d);
          }
          for (const a of [c - r, c + r]) s.bar(iron, p(a, z + 0.97), p(a, z + 0.97, d), 0.055);
        }
      }
    }
  }
  return [s, far];
}
const cuts = [0, 112, 212, 301, 380, 482];
console.log(fronts.size, "street buildings in addition to the corner by the square");
if (fronts.size < 80) throw Error("Start with the Barcelona scene after poble-sec.mjs");
for (let i = 1; i < cuts.length; i++) {
  const ids = [...fronts].filter(([, d]) => d >= cuts[i - 1] && d < cuts[i]).map(([id]) => id);
  const origin = along((cuts[i - 1] + cuts[i]) / 2);
  const [s, far] = row(origin, ids);
  await put(
    "salva-" + i,
    origin,
    s,
    far,
    ids[0],
    { houses: true, replaces: ids.slice(1), hollow: true },
    "Barcelona map outlines and levels. Estimated balconies, roller blinds, colors and ground-floor openings from the neighborhood reference in SOURCES.md, checked 2026-12-28.",
  );
}

// Named flight to Passeig de l'Exposició. Keep the stairs passable on the terrain.
async function stairs() {
  const s = shape(),
    start = stops[7],
    end = stops[8],
    origin = along(start),
    base = ground(origin);
  const rise = ground(along(end)) - base,
    count = round(rise / 0.16),
    tread = (end - start) / count;
  const p = (n, side, up) => {
    const [x, y] = along(min(end, start + n * tread), side);
    return [(x - origin[0]) / 2, up, (origin[1] - y) / 2];
  };
  for (let i = 0; i < count; i++) {
    const h = (rise * (i + 1)) / count + 0.08;
    s.quad(stone, p(i, -1.7, h), p(i + 1, -1.7, h), p(i + 1, 1.7, h), p(i, 1.7, h));
    s.quad("concrete #948e84", p(i, -1.7, h - 0.35), p(i, -1.7, h), p(i, 1.7, h), p(i, 1.7, h - 0.35));
    for (const side of [-1.7, 1.7])
      s.quad(stone, p(i, side, h - 0.4), p(i + 1, side, h - 0.4), p(i + 1, side, h), p(i, side, h));
  }
  for (const side of [-1.55, 1.55]) {
    for (let i = 0; i <= count; i += 2)
      s.bar(iron, p(i, side, (i * rise) / count), p(i, side, (i * rise) / count + 1.12), 0.065);
    s.bar(iron, p(0, side, 1.12), p(count, side, rise + 1.12), 0.08);
  }
  await put(
    "salva-escales",
    origin,
    s,
    s,
    "w753439997",
    { open: true, land: true, hollow: true },
    "OpenStreetMap steps and handrail at Passeig de l'Exposició. Width, finish and tread count estimated from the terrain, checked 2026-12-28.",
  );
}
await stairs();
