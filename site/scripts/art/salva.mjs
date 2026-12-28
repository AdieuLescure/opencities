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
// Some straight facades are split at a doorway. Combine adjacent sections in
// street order for decoration, retaining the entire original roof and footprint.
for (const block of blocks) {
  const row = block.edges.filter((e) => e.front && e.len >= 2.1);
  if (row.length < 2) continue;
  const first = row.find((e) => !row.some((a) => a.x + a.u === e.x && a.y + a.v === e.y));
  const last = row.find((e) => !row.some((a) => e.x + e.u === a.x && e.y + e.v === a.y));
  if (!first || !last || first === last || row.some((e) => e.u * first.u + e.v * first.v < 3.92 * first.len * e.len))
    continue;
  first.u = last.x + last.u - first.x;
  first.v = last.y + last.v - first.y;
  first.len = hypot(first.u, first.v) / 2;
  block.edges = block.edges.filter((e) => e === first || !row.includes(e));
  for (const e of row) if (e !== first) e.front = false;
}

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
  // Number 23 is a shop node inside the next parcel. The cadastral
  // photograph shows its entrance on the low building between 21 and 25.
  const target = number === "23" ? facades.find((e) => e.id === "w1276469469") : edge;
  (target.numbers ??= []).push({ number, along });
}
const shops = JSON.parse(readFileSync(folder + "/street.json")).shops;
for (const shop of shops) {
  if (!survey.shops.includes(shop.id)) continue;
  const location = survey.numbers.find(([n]) => shop.address?.startsWith(n + " Carrer de Salvà"));
  const [lat, lon] = shop.at;
  const x = location?.[2] ?? (lon - 2.1701) * 222640 * Math.cos((41.387 * Math.PI) / 180),
    y = location?.[3] ?? (lat - 41.387) * 222640;
  const { edge, along, distance } = nearest(x, y);
  const target = shop.id === "n4903475306" ? facades.find((e) => e.id === "w1276469469") : edge;
  if (distance < 6 || location) (target.shops ??= []).push({ along, kind: shop.kind, id: shop.id });
}
// Cadastre photo observations in salva.json, read from left to right as
// seen from the pavement. Rectangles are estimates in metres.
// Ground: A arched, D wood, M grille, P recessed entrance, S roller,
// G garage, H arched bay, W barred window, J glazed bay, L storefront.
// Upper: b balcony, f French balcony, t continuous terrace, w window.
const custom = {
  17: [
    ["S", 0.19, 0.265],
    ["M", 0.51, 0.158],
    ["W", 0.793, 0.142],
  ],
  19: [
    ["H", 0.19, 0.274],
    ["A", 0.5, 0.138],
    ["H", 0.8, 0.275],
  ],
  20: [
    ["G", 0.3, 0.42],
    ["P", 0.757, 0.403],
  ],
};
for (const e of facades) {
  if (!e.numbers?.length) continue;
  const number = e.numbers[0].number.split("-").pop();
  const record = survey.frontages[number];
  if (!record) continue;
  const [, paint, base, upper] = record;
  const weights = [...base].map((k) => ({ A: 1.55, M: 1.5, D: 1.55, W: 1.55, G: 3.8, P: 2.1 })[k] ?? 2.65);
  const unit = 1 / weights.reduce((a, b) => a + b);
  let x = 0;
  const plan =
    custom[number] ??
    [...base].map((k, i) => {
      const span = unit * weights[i];
      x += span;
      return [k, x - span / 2, span * 0.78];
    });
  e.layout = { number, paint, plan, upper };
  for (const n of e.numbers) n.along = e.len * plan.find(([k]) => "ADMP".includes(k))[1];
  const openings = plan.filter(([k]) => "LSHJG".includes(k));
  for (const shop of e.shops ?? []) {
    openings.sort(
      ([a, x], [b, y]) =>
        Number(b === "L") - Number(a === "L") || abs(x * e.len - shop.along) - abs(y * e.len - shop.along),
    );
    if (openings.length) shop.along = openings.shift()[1] * e.len;
  }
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
function frontage({ layout, len, foot, low, top, s, far, rect, p, slab, shops, numbers }) {
  const { number: n, paint, plan, upper } = layout;
  const plaster = "paint " + paint,
    cream = "stone #ede4ce",
    black = "metal #26252a",
    white = "metal #ece9dd",
    brass = "metal #c29658",
    wood = "paint #875632",
    shade = "paint #28252a";
  const z = foot,
    band = Math.min(top - 0.3, z + 3.86);
  const wall = (color, a, b, y, t, d = 0.03) => rect(s, color, a, b, y, t, d);
  const line = (color, a, y, b, t, d, w = 0.045) => s.bar(color, p(a, y, d), p(b, t, d), w);
  const arch = (color, c, r, h, rise, d) => {
    for (let i = 0; i < 12; i++) {
      const pt = (j) => p(c + r * Math.cos((j * Math.PI) / 12), h + rise * Math.sin((j * Math.PI) / 12), d);
      s.tri(color, p(c, h, d), pt(i), pt(i + 1));
    }
  };
  const grille = (a, b, y, t, d, col, spacing = 0.18) => {
    const count = max(2, round((b - a) / spacing));
    for (let j = 0; j <= count; j++) {
      const l = a + ((b - a) * j) / count;
      wall(col, l - 0.019, l + 0.019, y, t, d);
    }
  };
  const highlighted = ["17", "19", "20"].includes(n);
  const skirt =
    n === "19"
      ? "stone #c9b797"
      : n === "17"
        ? "stone #e7deca"
        : n === "20"
          ? "stone #5c514b"
          : n === "83"
            ? "stone #513d36"
            : n === "13"
              ? "brick #a76248"
              : cream;
  rect(far, plaster, 0, len, low, top, 0);
  wall(plaster, 0, len, band, top, 0);
  // Leave real depth behind both openings at 20.
  if (n !== "20") wall(skirt, 0, len, low, band, 0);
  else {
    let start = 0;
    for (const [, mid, width] of plan) {
      const a = (mid - width / 2) * len,
        b = (mid + width / 2) * len;
      wall(skirt, start, a, low, band, 0);
      wall(skirt, a, b, z + 3.48, band, 0);
      for (const l of [a, b]) s.quad(cream, p(l, low), p(l, z + 3.48), p(l, z + 3.48, -1.47), p(l, low, -1.47));
      s.quad(shade, p(a, z + 3.48), p(b, z + 3.48), p(b, z + 3.48, -1.47), p(a, z + 3.48, -1.47));
      wall(shade, a, b, low, z + 3.48, -1.47);
      start = b;
    }
    wall(cream, start, len, low, band, 0);
  }
  slab(n === "20" ? skirt : stone, 0, len, band - 0.15, band, 0.19);
  slab(cream, 0, len, top - 0.17, top, 0.26);
  if (n === "19") for (let j = 1; j <= 7; j++) wall("stone #8c7c62", 0, len, z + 0.45 * j, z + 0.45 * j + 0.039, 0.017);
  for (const [k, mid, width] of plan) {
    const c = mid * len,
      r = (width * len) / 2,
      a = c - r,
      b = c + r;
    const shop = shops.find((q) => abs(q.along - c) < 0.3);
    const color = shop ? "paint " + (shopPaint[shop.kind] ?? "#485d59") : black;
    const entrance = "ADMP".includes(k);
    const y = k === "W" ? z + 0.74 : low,
      h = z + (k === "A" ? 2.7 : k === "H" ? 2.86 : k === "W" ? 2.51 : entrance ? 3.29 : 2.96);
    const rise = k === "A" ? min(0.87, r) : k === "H" || (n === "17" && k === "M") ? 0.31 : 0;
    if (n === "20") {
      if (k === "G") {
        // Enamel parking sign beside the garage.
        const blue = "paint #254785";
        slab(white, b + 0.06, b + 0.58, z + 2.62, z + 3.26, 0.17);
        wall(blue, b + 0.09, b + 0.55, z + 2.65, z + 3.23, 0.18);
        wall(white, b + 0.195, b + 0.25, z + 2.73, z + 3.16, 0.193);
        wall(white, b + 0.24, b + 0.431, z + 2.945, z + 3.16, 0.193);
        wall(blue, b + 0.248, b + 0.373, z + 2.993, z + 3.108, 0.203);
        wall("metal #464348", a - 0.09, b + 0.09, z + 2.86, z + 3.48, 0.04);
        for (let j = 0; j < 5; j++) wall(iron, a, b, z + 2.9 + j * 0.117, z + 2.93 + j * 0.117, 0.065);
        s.quad("stone #66605b", p(a, z), p(b, z), p(b, z - 0.25, -1.47), p(a, z - 0.25, -1.47));
      } else {
        const honey = "paint #ad743e";
        wall(honey, a, b, low, z + 3.48, -1.44);
        for (let j = 0; j < 3; j++) {
          const y = z + 0.14 + 0.12 * (j + 1),
            d = 0.08 - j * 0.45;
          wall("stone #a39886", a, b, low, y, d);
          s.quad("stone #c1b6a4", p(a, y, d), p(b, y, d), p(b, y, d - 0.46), p(a, y, d - 0.46));
        }
        for (let x = a + 0.08; x < b; x += 0.105) wall(wood, x, x + 0.024, z + 2.58, z + 3.46, -1.415);
        for (const x of [c - 0.85, c + 0.05]) {
          wall(shade, x, x + 0.79, z + 0.61, z + 2.54, -1.39);
          wall(honey, x, x + 0.79, z + 1.13, z + 1.29, -1.36);
          wall(brass, x + 0.35, x + 0.43, z + 1.26, z + 1.48, -1.32);
        }
        for (const x of [a + 0.09, b - 0.82]) wall(cream, x, x + 0.72, z + 0.5, z + 2.56, -1.38);
        wall(black, b - 0.69, b - 0.46, z + 1.29, z + 1.66, -1.33);
      }
    } else {
      wall(
        n === "17" ? "stone #c4b397" : stone,
        a - 0.115,
        b + 0.115,
        k === "W" ? y - 0.1 : low,
        h + (rise ? 0 : 0.1),
        0.04,
      );
      wall(color, a, b, y, h, 0.075);
      if (rise) {
        arch(cream, c, r + 0.12, h, rise + 0.12, 0.06);
        arch(color, c, r, h, rise, 0.09);
      }
      if (k === "G" || k === "S" || k === "H") {
        wall(n === "17" ? black : "metal #5c5859", a, b, low, h, 0.1);
        for (let j = 0; j < (highlighted ? 23 : 10); j++) {
          const t = z + ((h - z) * j) / (highlighted ? 23 : 10);
          wall(iron, a, b, t, t + 0.024, 0.116);
        }
      } else if (k === "M" || k === "W") {
        const bars = n === "17" && k === "M" ? "metal #948879" : iron;
        wall(shade, a, b, y, h, 0.09);
        grille(a + 0.07, b - 0.07, max(y, z), h - 0.05, 0.14, bars, highlighted ? 0.155 : 0.195);
        for (const t of k === "M" ? [0.12, 1, 1.97, 2.14, 2.96] : [0.86, 1.5, 2.42])
          wall(bars, a, b, z + t, z + t + 0.065, 0.15);
        if (n === "17" && k === "M") {
          wall(shade, a + 0.05, b - 0.05, z + 2.12, z + 3.27, 0.155);
          for (const l of [a + 0.09, c - 0.02, b - 0.105]) wall(bars, l, l + 0.042, z + 2.12, z + 3.27, 0.17);
          wall(bars, a + 0.05, b - 0.05, z + 2.82, z + 2.86, 0.17);
          wall(bars, a + 0.04, b - 0.04, z + 0.94, z + 1.04, 0.17);
        }
        if (n === "17" && k === "W") {
          slab(stone, a - 0.1, b + 0.1, y - 0.15, y, 0.29);
          for (let j = -2; j <= 2; j++) {
            const x = c + j * 0.27;
            line(iron, x - 0.13, z + 1.21, x, z + 0.94, 0.23);
            line(iron, x, z + 0.94, x + 0.13, z + 1.21, 0.23);
          }
        }
      } else if (k === "D" || k === "A") {
        wall(k === "D" ? wood : shade, a + 0.065, b - 0.065, low, z + 2.43, 0.1);
        for (const t of [c - r * 0.5, c + r * 0.5]) {
          wall(k === "D" ? "paint #67432e" : "glass #212226", t - r * 0.39, t + r * 0.39, z + 0.47, z + 2.32, 0.127);
          wall(brass, t - 0.02, t + 0.02, z + 0.89, z + 1.21, 0.146);
        }
        if (n === "19") {
          for (const x of [a - 0.18, b + 0.02]) wall(cream, x, x + 0.16, low, h, 0.1);
          wall(iron, a + 0.05, b - 0.05, z + 2.3, z + 2.46, 0.162);
          wall("glass #3c4144", a + 0.12, b - 0.12, z + 0.19, z + 2.27, 0.15);
          wall(iron, c - 0.035, c + 0.035, z + 0.19, z + 2.27, 0.157);
          wall(brass, c + 0.046, c + 0.095, z + 1.01, z + 1.36, 0.174);
          wall(iron, b + 0.48, b + 0.83, low, z + 1.65, 0.18);
          wall(white, b + 0.51, b + 0.8, z + 1.21, z + 1.46, 0.21);
        }
      } else {
        const count = max(2, round((2 * r) / 1.04));
        for (let j = 0; j < count; j++)
          wall(glass, a + (2 * r * j) / count + 0.06, a + (2 * r * (j + 1)) / count - 0.06, z + 0.17, h - 0.34, 0.11);
      }
      if (n === "18" && shop) {
        wall("metal #585455", a, b, low, h, 0.125);
        for (let j = 0; j < 20; j++) wall(iron, a, b, z + j * 0.144, z + j * 0.144 + 0.02, 0.134);
      }
      if (shop || (n === "17" && !entrance) || (n === "19" && k === "H")) {
        const sign = n === "18" ? white : shop ? color : n === "19" ? "paint #b89969" : white;
        slab(sign, a - 0.05, b + 0.05, h + 0.025, h + 0.41, 0.18);
        if (shop) wall("lamp #ffd49d", a, b, h + 0.04, h + 0.082, 0.203);
      }
    }
    if (entrance)
      plate(
        c,
        z + (n === "19" ? 2.95 : n === "17" ? 3.57 : n === "20" ? 3.33 : 2.62),
        numbers[0].number,
        n === "20" ? -0.1 : 0.21,
      );
  }
  function plate(c, center, number, d) {
    const text = number.split("-").reverse().join("-"),
      w = n === "19" ? 0.214 : n === "17" ? 0.17 : 0.126;
    if (n !== "19")
      wall(
        n === "17" ? "paint #223e62" : black,
        c - (text.length * w) / 2 - 0.035,
        c + (text.length * w) / 2 + 0.035,
        center - w * 1.1,
        center + w * 1.1,
        d,
      );
    const digits = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgecd", "abc", "abcdefg", "abcdfg"];
    for (let i = 0; i < text.length; i++) {
      const l = c + (i - text.length / 2 + 0.15) * w,
        b = center - w * 0.78;
      for (const seg of text[i] === "-" ? "g" : digits[text[i]]) {
        const [x, y, u, v] = {
          a: [0, 1.5, 0.7, 0.1],
          b: [0.6, 0.8, 0.1, 0.8],
          c: [0.6, 0, 0.1, 0.8],
          d: [0, 0, 0.7, 0.1],
          e: [0, 0, 0.1, 0.8],
          f: [0, 0.8, 0.1, 0.8],
          g: [0, 0.75, 0.7, 0.1],
        }[seg];
        wall(n === "19" ? brass : white, l + w * x, l + w * (x + u), b + w * y, b + w * (y + v), d + 0.016);
      }
    }
  }
  const floors = { 17: 4, 19: 5, 20: 5, 13: 1, 86: 0 }[n] ?? max(0, round((top - band) / 3.52));
  const pitch = (top - band) / floors;
  const metal = n === "20" || n === "25" ? white : iron;
  function rail(a, b, y, d, solid = false) {
    if (d > 0.32) slab(n === "20" ? plaster : stone, a, b, y - 0.145, y, d);
    wall(metal, a, b, y + 0.9, y + 0.967, d);
    wall(metal, a, b, y + 0.09, y + 0.136, d);
    if (solid) wall(white, a, b, y + 0.12, y + 0.83, d - 0.02);
    grille(a, b, y + 0.11, y + 0.95, d + 0.01, metal, highlighted ? 0.155 : 0.235);
    for (const x of [a, b]) s.bar(metal, p(x, y + 0.94, 0.08), p(x, y + 0.94, d), 0.055);
  }
  for (let f = 0; f < floors; f++) {
    const y = band + pitch * f + 0.1,
      t = y + min(2.48, pitch - 0.62);
    if (highlighted && n !== "20") {
      slab(stone, 0, len, y - 0.16, y - 0.06, 0.105);
      for (const x of [0, len - 0.28]) wall(cream, x, x + 0.28, y - 0.08, y + pitch - 0.26, 0.05);
    }
    if (upper.includes("t")) rail(0.24, len - 0.24, y, 0.76);
    for (let i = 0; i < upper.length; i++) {
      const k = upper[i],
        bay = len / upper.length;
      const c =
        len *
        ((n === "20" ? [0.15, 0.39, 0.755] : n === "17" || n === "19" ? [0.18, 0.419, 0.578, 0.817] : [])[i] ??
          (i + 0.5) / upper.length);
      const r =
        n === "20"
          ? i === 2
            ? 1.48
            : 0.83
          : highlighted
            ? i === 1 || i === 2
              ? 0.565
              : 0.78
            : min(0.74, bay * 0.285);
      const sill = k === "w" && n !== "20" ? y + 0.79 : y;
      const trim = n === "20" ? white : stone;
      rect(far, glass, c - r, c + r, sill, t, 0.105);
      wall(trim, c - r - 0.098, c + r + 0.098, sill - 0.05, t + 0.12, 0.068);
      wall(glass, c - r, c + r, sill, t, 0.084);
      wall(n === "20" ? white : iron, c - 0.035, c + 0.035, sill, t, 0.116);
      if (n === "20" || (i + f * 3 + Number(n)) % 5 === 1) {
        const bottom = n === "20" ? t - (f === 0 && i !== 2 ? 2.16 : ((i + 2 * f) % 4) * 0.47) : t - 0.89;
        wall(n === "20" ? white : "paint #937b66", c - r, c + r, bottom, t, 0.102);
      }
      if (n === "17" || n === "19") {
        for (const x of [c - r - 0.13, c + r + 0.055]) wall(cream, x, x + 0.075, sill - 0.08, t + 0.18, 0.135);
        slab(cream, c - r - 0.15, c + r + 0.15, t + 0.115, t + 0.175, 0.18);
        if (n === "17" && k === "w") slab(cream, c - r - 0.13, c + r + 0.13, sill - 0.105, sill, 0.2);
      }
      if (k === "b")
        rail(
          c - bay * (n === "20" ? 0.55 : 0.43),
          c + bay * (n === "20" ? 0.55 : 0.43),
          y,
          n === "20" ? 1.17 : 0.793,
          n === "20" && f === 0,
        );
      if (k === "f" || (n === "20" && k === "w")) rail(c - r - 0.04, c + r + 0.04, y, 0.225, n === "20" && f === 0);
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
    for (const { x, y, u, v, len, front, layout, numbers = [], shops = [] } of edges) {
      if (!len) continue;
      const p = (a, z, d = 0) => at(x + (a * u + d * v) / len, y + (a * v - d * u) / len, z);
      const rect = (m, c, a, b, z, t, d) => m.quad(c, p(a, z, d), p(b, z, d), p(b, t, d), p(a, t, d));
      const slab = (c, a, b, z, t, d) => {
        rect(s, c, a, b, z, t, d);
        s.quad(c, p(a, t, d), p(b, t, d), p(b, t), p(a, t));
        s.quad(c, p(a, z), p(b, z), p(b, z, d), p(a, z, d));
        for (const k of [a, b]) s.quad(c, p(k, z), p(k, z, d), p(k, t, d), p(k, t));
      };
      if (layout) {
        frontage({
          layout,
          len,
          foot: ground([x + u / 2, y + v / 2]),
          low,
          top,
          s,
          far,
          rect,
          p,
          slab,
          shops,
          numbers,
        });
        continue;
      }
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
    "Barcelona map and OpenStreetMap outlines, numbers and levels. Facade bays, balconies and entrances estimated from Dirección General del Catastro photos and references in SOURCES.md, checked 2026-12-28.",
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
