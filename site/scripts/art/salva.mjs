// Run after poble-sec.mjs, before adding the rows. Distances on the map are half meters.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { shape, glb } from "./tools.mjs";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { addToScene, saveModel, addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";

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

const survey = JSON.parse(readFileSync(new URL("./salva.json", import.meta.url)));
for (const [id, levels, ...flat] of survey.missing) if (!blocks.some((b) => b.id === id)) add(id, levels * 7, flat);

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
// Project each public street number onto a single street-facing wall. The shop
// names and hours continue to come from street.json through the viewer.
const facades = candidates.filter((e) => e.front && e.len >= 2.1);
function nearest(x, y) {
  let best;
  for (const e of facades) {
    const along = max(0, min(e.len, ((x - e.x) * e.u + (y - e.y) * e.v) / (4 * e.len)));
    const distance = hypot(x - e.x - (e.u * along) / e.len, y - e.y - (e.v * along) / e.len) / 2;
    if (!best || distance < best.distance) best = { edge: e, along, distance };
  }
  return best;
}
for (const [number, , x, y] of survey.numbers) {
  if (number === "1") continue; // Already modeled as the corner by the square.
  const { edge, along, distance } = nearest(x, y);
  if (distance > 5) console.log("Address set back from facade", number, distance);
  (edge.numbers ??= []).push({ number, along });
}
const shops = JSON.parse(readFileSync(folder + "/street.json")).shops;
for (const shop of shops) {
  if (!survey.shops.includes(shop.id)) continue;
  const location = survey.numbers.find(([n]) => shop.address?.startsWith(n + " Carrer de Salvà"));
  const [lat, lon] = shop.at;
  const x = location?.[2] ?? (lon - 2.1701) * 222640 * Math.cos((41.387 * Math.PI) / 180),
    y = location?.[3] ?? (lat - 41.387) * 222640;
  const { edge, along, distance } = nearest(x, y);
  if (distance < 6 || location) (edge.shops ??= []).push({ along, kind: shop.kind, id: shop.id });
}
const palette = [
  "#f1cc98",
  "#d78c71",
  "#efdbb0",
  "#d9ccb8",
  "#d2aa84",
  "#e7c2ac",
  "#d5d9c6",
  "#f6e4c5",
  "#be8469",
  "#c2b9a2",
];
const shopPaint = {
  bar: "#6e3241",
  restaurant: "#34605c",
  bakery: "#9b5b32",
  pharmacy: "#166a56",
  nightclub: "#3f3551",
  theatre: "#913f37",
  bicycle: "#376280",
  hairdresser: "#495566",
  supermarket: "#657345",
  laundry: "#357381",
  pub: "#692e2d",
};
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
  const model = await addLandmark(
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
  // A building left out of the dense city has no existing ring for --houses.
  // Supply its OSM outline and rebuild the row with the usual placement code.
  if (model.houses) {
    const missing = survey.missing.filter(
      ([id]) => [building, ...model.replaces].includes(id) && !model.houses.some((h) => h.building === id),
    );
    for (const [id] of missing) {
      const { ring } = blocks.find((b) => b.id === id);
      model.houses.push({
        building: id,
        outline: ring.map(({ x, y }) => [
          41.387 + y / 222640,
          2.1701 + x / (222640 * Math.cos((41.387 * Math.PI) / 180)),
        ]),
      });
    }
    if (missing.length) {
      saveModel(folder, model);
      const path = folder + "/scene.json";
      writeFileSync(path, JSON.stringify(addToScene(JSON.parse(readFileSync(path)), model, [41.387, 2.1701])));
    }
  }
}
function row(origin, ids) {
  const base = ground(origin),
    s = shape(),
    far = shape();
  const at = (x, y, h) => [(x - origin[0]) / 2, h - base, (origin[1] - y) / 2];
  for (const { id, h, edges, ring } of blocks) {
    if (!ids.includes(id)) continue;
    const seed = Number(id.slice(1)),
      wall = "paint " + palette[(seed * 7 + Math.floor(seed / 10)) % palette.length],
      blind = shutters[seed % 4];
    const heights = ring.map((p) => ground([p.x, p.y])),
      low = min(...heights) - 0.6,
      foot = heights.reduce((a, b) => a + b) / heights.length,
      top = foot + h;
    for (const f of ShapeUtils.triangulateShape(ring, [])) {
      const tri = f.map((i) => at(ring[i].x, ring[i].y, top));
      for (const m of [s, far]) m.tri(roof, ...tri);
    }
    for (const { x, y, u, v, len, front, numbers = [], shops = [] } of edges) {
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
      const variant = seed % 6,
        stonework = variant % 2 === 0 ? "stone #e9d8bd" : "stone #c8b49a";
      const timber = [
        "paint #584138",
        "paint #315654",
        "paint #603938",
        "paint #435062",
        "paint #655c49",
        "paint #493a32",
      ][variant];
      const floors = max(1, round(h / 3.5)),
        pitch = (h - 4) / max(1, floors - 1),
        bays = max(1, round(len / [3, 2.7, 3.8, 3.2, 2.85, 3.4][variant])),
        bay = len / bays;
      if (front) {
        const doorWall = variant === 1 || variant === 4 ? "brick #a36a54" : stonework;
        slab(stonework, 0, len, top - 0.24, top, 0.26);
        slab(stonework, 0, len, foot + 3.46, foot + 3.65, 0.21);
        rect(s, doorWall, 0, len, low, foot + 3.46, 0.03);
        for (const a of [0, len - 0.22]) rect(s, stonework, a, a + 0.22, foot + 3.64, top, 0.06);
        // Keep door jambs clear of the neighboring shopfronts.
        let left = 0.14;
        const doors = numbers
          .map(({ number, along }) => ({ number, c: max(0.86, min(len - 0.86, along)) }))
          .sort((a, b) => a.c - b.c);
        const spans = [];
        for (const { number, c } of doors) {
          if (c - 0.84 - left > 0.92) spans.push([left, c - 0.84]);
          left = c + 0.84;
          const groundAt = ground([x + (c * u) / len, y + (c * v) / len]);
          const z = min(groundAt, foot + 0.42);
          rect(s, iron, c - 0.78, c + 0.78, low, z + 2.96, 0.07);
          rect(s, timber, c - 0.66, c + 0.66, low, z + 2.34, 0.1);
          for (const k of [-1, 1]) {
            const a = c + k * 0.315;
            rect(s, glass, a - 0.22, a + 0.22, z + 0.82, z + 2.18, 0.13);
            rect(s, "metal #b69055", c + k * 0.08 - 0.025, c + k * 0.08 + 0.025, z + 0.81, z + 1.25, 0.16);
          }
          rect(s, glass, c - 0.65, c + 0.65, z + 2.42, z + 2.85, 0.1);
          slab(stone, c - 0.83, c + 0.83, z + 2.94, z + 3.05, 0.26);
          // Street numbers in light strokes on a dark plate.
          const digits = number
            .split("-")
            .sort((a, b) => a - b)
            .join("-");
          const width = digits.length * 0.139 + 0.09;
          rect(s, iron, c - width / 2, c + width / 2, z + 2.49, z + 2.8, 0.15);
          const segments = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgecd", "abc", "abcdefg", "abcdfg"];
          for (let i = 0; i < digits.length; i++) {
            const l = c + (i - digits.length / 2) * 0.139 + 0.019,
              b = z + 2.54;
            for (const q of digits[i] === "-" ? "g" : segments[digits[i]]) {
              const [a, h, w, t] = {
                a: [0, 0.2, 0.1, 0.02],
                b: [0.08, 0.1, 0.02, 0.1],
                c: [0.08, 0, 0.02, 0.1],
                d: [0, 0, 0.1, 0.02],
                e: [0, 0, 0.02, 0.1],
                f: [0, 0.1, 0.02, 0.1],
                g: [0, 0.1, 0.1, 0.02],
              }[q];
              rect(s, stone, l + a, l + a + w, b + h, b + h + t, 0.17);
            }
          }
        }
        if (len - left > 0.98) spans.push([left, len - 0.14]);
        for (const shop of shops) {
          const nearest = spans
            .filter((a) => !a.shop)
            .sort((a, b) => abs((a[0] + a[1]) / 2 - shop.along) - abs((b[0] + b[1]) / 2 - shop.along))[0];
          if (nearest) nearest.shop = shop;
        }
        for (const span of spans) {
          const [a, b] = span,
            w = b - a,
            kind = span.shop?.kind;
          const color = kind ? "paint " + (shopPaint[kind] ?? "#485d59") : timber;
          rect(s, color, a, b, low, foot + 3.23, 0.075);
          const panes = max(1, round(w / (kind ? 1.32 : 1.75)));
          const closed = !kind && variant === 2;
          for (let i = 0; i < panes; i++) {
            const l = a + (w * i) / panes + 0.06,
              r = a + (w * (i + 1)) / panes - 0.06;
            rect(s, closed ? "metal #877f74" : kind ? "glass #344452" : glass, l, r, low, foot + 2.61, 0.11);
            if (closed)
              for (let k = 0; k < 8; k++) rect(s, "metal #645f59", l, r, foot + 0.3 * k, foot + 0.3 * k + 0.028, 0.13);
            if (kind) rect(s, "lamp #ffdea4", l, r, foot + 2.4, foot + 2.47, 0.15);
          }
          if (kind) {
            const awning = ["bar", "pub", "restaurant", "bakery", "convenience"].includes(kind);
            if (awning) {
              const count = 2 * round(w * 1.35) + 1;
              for (let i = 0; i < count; i++) {
                const l = a + (i * w) / count,
                  r = l + w / count;
                s.quad(
                  i % 2 ? stone : color,
                  p(l, foot + 3.3, 0.16),
                  p(l, foot + 2.82, 0.92),
                  p(r, foot + 2.82, 0.92),
                  p(r, foot + 3.3, 0.16),
                );
              }
              rect(s, color, a, b, foot + 2.68, foot + 2.82, 0.92);
            }
          }
        }
      }
      for (let j = 0; j < bays; j++) {
        const c = (j + 0.5) * bay,
          w = min(bay * (variant === 4 ? 0.34 : 0.27), variant === 3 ? 0.9 : 0.73);
        for (let k = 1; k < floors; k++) {
          const z = foot + 3.94 + (k - 1) * pitch,
            t = z + min(2.51, pitch - 0.61);
          const balcony =
            front &&
            (k === 1 ||
              variant === 0 ||
              variant === 4 ||
              (variant === 1 && j % 2 === 0) ||
              (variant === 3 && k % 2 === 1) ||
              (variant === 5 && j === 0));
          const sill = balcony ? z : z + 0.81;
          rect(s, glass, c - w, c + w, sill, t, 0.065);
          if (!front) continue;
          rect(far, glass, c - w, c + w, sill, t, 0.13);
          rect(s, stone, c - w - 0.1, c + w + 0.1, sill - 0.06, t + 0.13, 0.03);
          rect(s, iron, c - 0.035, c + 0.035, sill, t, 0.1);
          if ((seed + k * 7 + j) % 5 === 0) rect(s, blind, c - w, c + w, t - 0.87, t, 0.115);
          if (variant === 3 || variant === 1) {
            for (const a of [c - w - 0.24, c + w]) rect(s, blind, a, a + 0.24, sill, t, 0.12);
          }
          if (variant % 2 === 0) rect(s, stonework, c - w - 0.16, c + w + 0.16, t, t + 0.17, 0.15);
          if (!balcony) continue;
          const r = variant === 4 || k === 1 ? bay * 0.493 : min(bay * 0.43, 1.12),
            d = 0.63 + (seed % 3) * 0.095;
          slab(stone, c - r, c + r, z - 0.14, z, d);
          rect(s, iron, c - r, c + r, z + 0.94, z + 1, d);
          rect(s, iron, c - r, c + r, z + 0.12, z + 0.17, d);
          if (variant === 4) rect(s, stonework, c - r, c + r, z, z + 0.76, d);
          else
            for (let n = -4; n <= 4; n++) {
              const a = c + (n * r) / 4;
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
    "Barcelona map and OpenStreetMap outlines, numbers and levels. Estimated balconies, roller blinds, colors and ground-floor openings from the neighborhood reference in SOURCES.md, checked 2026-12-28.",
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
