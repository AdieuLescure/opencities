// Run from the repository root on the original Barcelona map.
// Coordinates below use the city's half-meter grid. See Barcelona's SOURCES.md.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ShapeUtils, Vector2 } from "three";
import { shape, glb, round } from "./tools.mjs";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";

const folder = "places/es/barcelona";
const scene = JSON.parse(readFileSync(folder + "/scene.json"));
const ground = groundFrom(scene.hills, true);
const { cos, sin, PI, hypot } = Math;
const source = "https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/poble-sec.mjs";
const dark = "metal #333039",
  glass = "glass #45525c",
  trim = "stone #deceb2";
mkdirSync(".cache", { recursive: true });

async function save(s, id, building, name, [x, y], notes, options = {}) {
  const file = ".cache/" + id + ".glb";
  writeFileSync(file, glb(s));
  const at = [41.387 + y / 222640, 2.1701 + x / (222640 * cos((41.387 * PI) / 180))];
  await addLandmark(
    folder,
    file,
    {
      id,
      building,
      name,
      at,
      by: "enmarc4",
      source,
      license: "MIT",
      notes: notes + " References checked 2026-12-28 in SOURCES.md.",
      ...options,
    },
    console.log,
  );
}

async function molino() {
  // Local +Z looks out across the square. The old facade is 6 m ahead of the new one.
  const s = shape(),
    wall = "paint #ebddc6",
    gold = "metal #b59562",
    red = "neon #ff2446";
  const front = (m, x, y, z, w, h, d = 0.12) => s.box(m, x, z, w, d, y, y + h);
  const rod = (m, x, y, a, b, z, w) => s.bar(m, [x, y, z], [a, b, z], w);
  function arch(m, x, y, z, w, h) {
    front(m, x, y, z, w, h - w / 2);
    const center = [x, y + h - w / 2, z + 0.06];
    const edge = (a) => [x + (w / 2) * cos(a), center[1] + (w / 2) * sin(a), center[2]];
    for (let i = 0; i < 16; i++) s.tri(m, center, edge((i * PI) / 16), edge(((i + 1) * PI) / 16));
  }
  // The wall on Roser converges towards the rear.
  const ring = (y, d) => [
    [-7.52 + d * 0.075, y, -d],
    [7.52, y, -d],
    [7.52, y, -18.3],
    [-6.12, y, -19.35],
  ];
  s.skin(wall, [ring(0, 0), ring(11.9, 0)]);
  s.skin(glass, [ring(11.9, 6), ring(27.5, 6)]);
  for (let i = 0; i <= 37; i++) {
    const x = -7 + i * 0.388;
    const fin = (j) => [x, 11.9 + j * 1.3, -5.55 + 0.26 * sin(j * 0.47 + x * 0.35)];
    for (let j = 0; j < 12; j++) s.bar("metal #a7b3b8", fin(j), fin(j + 1), 0.115, 0.32);
  }
  for (let i = 0; i < 30; i++) {
    const d = 6.2 + i * 0.43;
    front("metal #a7b3b8", -7.56 + d * 0.075, 11.9, -d, 0.32, 15.6, 0.105);
  }
  for (let j = 0; j < 6; j++) front(dark, 0, 12 + j * 3, -5.97, 14, 0.12);
  front("stone #bfab91", 0, 0, 0.03, 15, 0.95);
  front(dark, 0, 0, 0.11, 7.5, 6.35);
  for (const x of [-2.32, 0, 2.32]) {
    front(glass, x, 0.05, 0.22, 2.04, 6);
    for (const i of [-1, 0, 1]) front(gold, x + i * 0.92, 0, 0.31, 0.05, 6);
    for (const h of [2.4, 3.55, 5.95]) front(gold, x, h, 0.32, 2.05, 0.08);
    for (let i = -5; i <= 5; i++) front(dark, x + i * 0.18, 3.55, 0.47, 0.035, 0.68, 0.04);
    front(gold, x, 4.2, 0.47, 2, 0.05);
  }
  for (const x of [-3.48, -1.16, 1.16, 3.48]) {
    s.skin(
      dark,
      [
        [0, 0.25],
        [0.8, 0.25],
        [0.95, 0.19],
        [5.87, 0.17],
        [6.22, 0.29],
      ].map(([y, r]) => round(r, y, 16, x, 0.44)),
    );
    for (const y of [0.8, 5.88, 6.1]) front(trim, x, y, 0.44, 0.53, 0.12, 0.53);
  }
  front(trim, 0, 6.22, 0.44, 7.76, 1.42, 0.84);
  for (const y of [6.22, 7.53, 7.75]) front(gold, 0, y, 0.49, 8.05, 0.14, 1);
  for (let i = -24; i <= 24; i++) front(trim, i * 0.16, 7.42, 0.88, 0.08, 0.14);
  // A tapered mill, a round-headed window and the two poster niches.
  s.skin(
    "stone #d1bda3",
    [
      [7.9, 3],
      [14.5, 1.45],
    ].map(([y, w]) => [
      [-w, y, 0.26],
      [w, y, 0.26],
      [w, y, -2],
      [-w, y, -2],
    ]),
  );
  arch(glass, 0, 7.95, 0.29, 2.15, 2.46);
  front(trim, 0, 7.95, 0.4, 0.09, 2.46);
  front(trim, 0, 9.25, 0.4, 2.15, 0.09);
  for (const k of [-1, 1]) {
    rod(dark, k * 1.94, 8.4, k * 1.66, 9.38, 0.34, 0.19);
    rod(trim, k * 1.5, 12.85, k * 5.7, 11.24, 0.14, 0.21);
    front(trim, k * 6.66, 10.15, 0.1, 0.76, 1.95, 0.36);
    arch("paint #873137", k * 5.69, 2.8, 0.12, 1.18, 4.12);
    for (const [x, y] of [
      [5.7, 7.36],
      [4.77, 5.41],
      [6.65, 5.41],
    ]) {
      front(dark, k * x, y, 0.23, 0.09, 0.43, 0.42);
      s.skin(
        "lamp #fff0cf",
        [-0.2, -0.12, 0.12, 0.2].map((h, i) => round(i === 0 || i === 3 ? 0.09 : 0.21, y + h, 12, k * x, 0.46)),
      );
    }
  }
  // Four open lattice sails with a luminous leading edge.
  for (let k = 0; k < 4; k++) {
    const a = PI / 7 + (k * PI) / 2;
    const point = (r, t, z) => [r * cos(a) - t * sin(a), 13.5 + r * sin(a) + t * cos(a), z];
    for (const t of [-1, 0, 1]) {
      s.bar(dark, point(0.25, t * 0.12, 0.91), point(5.1, t * 0.57, 0.91), 0.095);
      if (t) s.bar(red, point(0.25, t * 0.12, 0.99), point(5.1, t * 0.57, 0.99), 0.06);
    }
    for (let i = 1; i <= 9; i++) {
      const r = 0.24 + i * 0.54,
        w = 0.1 + r * 0.092;
      s.bar(i === 9 ? red : dark, point(r, -w, 0.94), point(r, w, 0.94), 0.077);
    }
  }
  const hub = (z) =>
    Array.from({ length: 24 }, (_, i) => [0.47 * cos((i * PI) / 12), 13.5 + 0.47 * sin((i * PI) / 12), z]);
  s.skin(dark, [hub(0.19), hub(1.13)], { base: true });
  // The landmark's own name in narrow illuminated strokes.
  const letters = {
    E: ["20000222", "0111"],
    L: ["000222"],
    M: ["0200112022"],
    O: ["0002222000"],
    I: ["1012"],
    N: ["02002220"],
  };
  [..."EL MOLINO"].forEach((c, i) => {
    for (const line of letters[c] ?? []) {
      const pt = (j) => [(i - 4) * 0.59 + (Number(line[j]) - 1) * 0.21, 7.22 - Number(line[j + 1]) * 0.26, 0.93];
      for (let j = 2; j < line.length; j += 2) s.bar("neon #ff9a76", pt(j - 2), pt(j), 0.052);
    }
  });
  await save(
    s.turn(158.35),
    "el-molino",
    "w1276469501",
    "El Molino",
    [-474.1, -2769.35],
    "OpenStreetMap footprint and eight levels. Height, fins, lights and facade proportions estimated from open photographs.",
  );
}
await molino();

async function square() {
  const s = shape(),
    origin = [-500, -2730],
    base = ground(origin);
  const local = (x, y, h) => [(x - origin[0]) / 2, ground([x, y]) - base + h, (origin[1] - y) / 2];
  // Pedestrian area w136363076. Split long triangles to follow the sloping terrain.
  const path = [
    [-604.3, -2717.4],
    [-545.7, -2740.9],
    [-488.1, -2763.8],
    [-460.1, -2774.9],
    [-451.7, -2768.8],
    [-440.2, -2762],
    [-421.6, -2769],
    [-404.5, -2711.8],
    [-402.4, -2702.6],
    [-550.2, -2701.9],
    [-597.9, -2701.7],
  ];
  const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  function pave(a, b, c, depth) {
    if (!depth) {
      s.tri("concrete #bfb6ab", ...[a, b, c].map((p) => local(...p, 0.12)));
      return;
    }
    const u = mid(a, b),
      v = mid(b, c),
      w = mid(c, a);
    for (const t of [
      [a, u, w],
      [b, v, u],
      [c, w, v],
      [u, v, w],
    ])
      pave(...t, depth - 1);
  }
  for (const f of ShapeUtils.triangulateShape(
    path.map((p) => new Vector2(...p)),
    [],
  ))
    pave(...f.map((i) => path[i]), 3);
  // Bicycle stands, two OSM nodes with capacities of 10 and 8.
  for (const [a, b, n] of [
    [-514.5, -2709.5, 5],
    [-518.2, -2732.4, 4],
  ]) {
    for (let i = 0; i < n; i++) {
      const [x, y, z] = local(a + (i - (n - 1) / 2) * 1.9, b, 0.12);
      for (const end of [-0.38, 0.38]) s.bar(dark, [x, y, z + end], [x, y + 0.83, z + end], 0.065);
      s.bar(dark, [x, y + 0.83, z - 0.41], [x, y + 0.83, z + 0.41], 0.065);
    }
  }
  const [x, y, z] = local(-485.6, -2720.3, 0.12);
  s.skin(
    "metal #394847",
    [
      [0, 0.27],
      [0.12, 0.27],
      [0.24, 0.15],
      [1.02, 0.15],
      [1.1, 0.2],
      [1.19, 0.15],
      [1.28, 0.04],
    ].map(([h, r]) => round(r, y + h, 16, x, z)),
  );
  s.bar("metal #b9965b", [x, y + 0.91, z], [x, y + 0.91, z + 0.32], 0.07);
  s.box(dark, x, z + 0.41, 0.48, 0.48, y, y + 0.03);
  await save(
    s,
    "bella-dorita",
    "w136363076",
    "Plaça de la Bella Dorita",
    origin,
    "Pedestrian outline, drinking fountain, cycle stand positions and capacities from OpenStreetMap. Estimated paving color, furniture shapes and spacing.",
    { open: true, land: true, terrainFit: true },
  );
}
await square();

// Keep the street block's existing outline, height and identity. Add iron balconies
// to the long street face and a parapet around the flat roof.
async function corner(id, building, name, floors, paint) {
  const s = shape(),
    [, height, ...coords] = scene.buildings.find((b) => b[0] === building);
  const pts = [];
  for (let i = 0; i < coords.length; i += 2) pts.push(coords.slice(i, i + 2));
  const origin = midpoint(pts[0], pts[1]),
    top = height / 2;
  function midpoint(a, b) {
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  const area = ShapeUtils.area(pts.map((p) => new Vector2(...p)));
  const at = ([a, b], h) => [(a - origin[0]) / 2, h, (origin[1] - b) / 2];
  for (const f of ShapeUtils.triangulateShape(
    pts.map((p) => new Vector2(...p)),
    [],
  ))
    s.tri("brick #af7962", ...f.map((i) => at(pts[i], top - 0.38)));
  for (let i = 0; i < pts.length; i++) {
    let a = pts[i],
      b = pts[(i + 1) % pts.length];
    if (area < 0) [a, b] = [b, a];
    const [x, , z] = at(a, 0),
      dx = (b[0] - a[0]) / 2,
      dz = (a[1] - b[1]) / 2,
      len = hypot(dx, dz);
    const p = (u, h, d = 0) => [x + (u * dx - d * dz) / len, h, z + (u * dz + d * dx) / len];
    const panel = (m, l, r, low, high, d) => s.quad(m, p(l, low, d), p(r, low, d), p(r, high, d), p(l, high, d));
    const ledge = (m, l, r, h, d, t) => s.bar(m, p(l, h, d / 2), p(r, h, d / 2), d, t);
    panel(paint, 0, len, 0, top, 0);
    ledge(trim, 0, len, top - 0.12, 0.36, 0.24);
    if (len < 2.8) continue;
    const bays = Math.floor(len / 2.8),
      width = len / bays;
    ledge(trim, 0, len, 3.8, 0.4, 0.22);
    for (let j = 0; j < bays; j++) {
      const c = (j + 0.5) * width;
      panel(glass, c - width * 0.39, c + width * 0.39, 0, 3.48, 0.06);
      panel(dark, c - 0.06, c + 0.06, 0, 3.48, 0.1);
      for (let f = 1; f < floors; f++) {
        const h = 4 + ((f - 1) * (top - 4)) / (floors - 1),
          balcony = i === (id === "salva" ? 1 : 0);
        panel(trim, c - 0.81, c + 0.81, h, h + 2.65, 0.05);
        panel(glass, c - 0.68, c + 0.68, h + 0.06, h + 2.49, 0.1);
        panel(dark, c - 0.045, c + 0.045, h, h + 2.49, 0.14);
        if (!balcony) continue;
        ledge(trim, c - 1.11, c + 1.11, h, 0.94, 0.18);
        for (const k of [-1, 1]) s.bar(dark, p(c + k, h + 1, 0.04), p(c + k, h + 1, 0.89), 0.06);
        s.bar(dark, p(c - 1, h + 1, 0.89), p(c + 1, h + 1, 0.89), 0.067);
        for (let k = -5; k <= 5; k++) s.bar(dark, p(c + k * 0.2, h, 0.89), p(c + k * 0.2, h + 1, 0.89), 0.039);
      }
    }
  }
  await save(
    s,
    id,
    building,
    name,
    origin,
    "Barcelona map footprint and height. Facade rhythm, balconies and colors are estimates from neighborhood photographs and the Barcelona palette.",
    { houses: true },
  );
}
await corner("salva", "r17519386", "Carrer de Salvà", 11, "paint #e2d6bf");
await corner("poeta-cabanyes", "w1278065071", "Carrer del Poeta Cabanyes", 5, "paint #cd997a");
