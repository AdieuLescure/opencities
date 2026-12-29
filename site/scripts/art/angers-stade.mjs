// node site/scripts/art/angers-stade.mjs
// A simple envelope for the four stands of Stade Raymond-Kopa. Axes in metres
// from the centre of OSM way 31053176, roofs from IGN's MNS. See SOURCES.md.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { packNear } from "../../../packages/opencities/src/builder/detail.mjs";
import { readGlb } from "../../../packages/opencities/src/builder/glb.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { glb, rect, shape } from "./tools.mjs";

const concrete = "concrete #ada99e", canopy = "metal #c5c6c2", shade = "metal #555a60";
const line = "paint #edece2", dark = "paint #383a3d";
const at = [47.4604005, -0.5307817], field = 0.42;

// The corner sections and individual chairs are only in the two on-demand files.
// The roof outline stays schematic, based on the same OSM and IGN measurements.
// Seating colours and aisles from the club photographs and the city's view of
// Colombier, checked 2026-12-29. Row spacing and the number of seats are estimates.
// https://angers-sco.fr/club/stade/
// https://www.angersloiremetropole.fr/fileadmin/user_upload/f3-1bis_annexe-psmv_informations_complementaires_rlpi_lt.pdf#page=62
const chalk = "paint #f2f1e7", rail = "metal #939fa4", fascia = "metal #41474c";
const seats = ["paint #242831", "paint #2d3138", "paint #21252b"];
// A plain dot matrix made of white chairs, read from the pitch.
const letters = [
  "011110 011110 011110",
  "110000 110011 110011",
  "110000 110000 110011",
  "011110 110000 110011",
  "000011 110000 110011",
  "000011 110011 110011",
  "011110 011110 011110",
];

function terraces(g, mode, stand, point, slab, depth, width, front, back) {
  const full = mode === "full", end = stand === "colombier" || stand === "coubertin", north = stand === "leonard";
  const centre = end ? stand === "colombier" ? -16.5 : 16.5 : 0;
  const span = end ? 83.7 : width - .3, min = centre - span / 2, max = centre + span / 2;
  const bays = end ? stand === "colombier" ? 5 : 6 : north ? 8 : 10;
  const aisle = 1.46, bay = (span - aisle) / bays;
  const rows = end ? 31 : north ? 26 : 20, lower = end ? 16 : north ? 14 : 12;
  const mid = north ? 3.2 : 1.65, lift = north ? 2.45 : .3;
  const run = (depth - 5.3 - mid) / rows, rise = (back - 5.55 - lift) / rows;
  const floor = (j) => 1.04 + j * rise + (j < lower ? 0 : lift);
  const xStart = (i) => min + bay * i;
  function wall(m, a, b, d, low, high) {
    const n = Math.ceil((b - a) / 5.5);
    for (let i = 0; i < n; i++) {
      const x = a + (b - a) * i / n, y = a + (b - a) * (i + 1) / n;
      g.quad(m, point(x, d, low), point(x, d, high), point(y, d, high), point(y, d, low));
    }
  }
  const pad = (m, a, b, d, e, y) =>
    g.quad(m, point(a, e, y), point(b, e, y), point(b, d, y), point(a, d, y));

  // The field faces local -z. Cut each dark terrace short of the light stair
  // treads instead of placing two faces at the same height.
  const ledge = lower * run, landing = floor(lower) - rise;
  wall(fascia, min, max, 0, -1.5, floor(0) - rise);
  pad(concrete, min, max, ledge, ledge + mid, landing);
  wall(north ? "glass #64889b" : fascia, min, max, ledge, landing - lift, landing);
  if (north) {
    for (let x = min; x < max; x += 3.5) slab(shade, x, .13, ledge - .07, ledge + .1, landing - lift, landing);
    wall(rail, min, max, ledge - .3, landing - .23, landing);
  }
  for (let i = 0; i < bays; i++) {
    const a = xStart(i) + aisle, b = xStart(i + 1);
    // Wide crossing at the break between lower and upper seats.
    wall(rail, a + .35, b - .35, ledge, landing + .88, landing + .98);
    for (let x = a + .35; x <= b - .34; x += (b - a - .7) / 4) {
      slab(rail, x, .12, ledge - .055, ledge + .065, landing, landing + .9);
    }
    for (let j = 0; j < rows; j++) {
      // On phones, merge neighbouring dark seats. Keep each white seat over
      // the lower central bays of Colombier so the letters survive minification.
      const lettersHere = stand === "colombier" && j < lower && i > 0 && i < bays - 1;
      const group = full || lettersHere ? 1 : j < lower ? 5 : 8;
      const count = Math.ceil((b - a - .25) / (.59 * group)), pitch = (b - a - .25) / count;
      const y = floor(j), z = j * run + (j >= lower ? mid : 0);
      wall(dark, a, b, z, y - rise, y);
      pad("concrete #686968", a, b, z, z + run, y);
      // A shaft of afternoon light catches the sloping backs. Keep a gap
      // between chairs and fold the seat pan up towards its backrest.
      for (let k = 0; k < count; k++) {
        const x = a + .125 + (k + .5) * pitch;
        const letter = lettersHere && j >= 1 && j <= 14 &&
          letters[6 - Math.floor((j - 1) / 2)][Math.floor(10 + (centre - x) / 1.93)] === "1";
        const paint = letter ? chalk : seats[(j * 17 + k * 11 + i + j * k) % seats.length];
        const w = pitch * .438, d = z + run * .66;
        const p = (dx, dz, dh) => point(x + dx, d + dz, y + dh);
        if (!full) {
          // A single, broad face reads as a chair on the phone.
          g.quad(paint, p(-w, -.18, 0), p(-w, .08, .83), p(w, .08, .83), p(w, -.18, 0));
          continue;
        }
        // Taper the near seats and fold their pans up against the backrest.
        const lb = p(-w, -.1, 0), rb = p(w, -.1, 0), ls = p(-w, .05, .75), rs = p(w, .05, .75);
        g.quad(paint, lb, ls, rs, rb);
        if (j < lower) g.quad(paint, ls, p(-w + .067, .055, .825), p(w - .067, .055, .825), rs);
        if (j < lower) g.quad(letter ? "paint #d6d6c9" : "paint #40434a", p(-w, -.048, .26), p(-w, -.32, .51), p(w, -.32, .51), p(w, -.048, .26));
      }
    }
  }
  for (let i = 0; i <= bays; i++) {
    const a = xStart(i), b = a + aisle;
    for (let j = 0; j < rows; j++) {
      const y = floor(j), z = j * run + (j >= lower ? mid : 0);
      const n = full ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const d = z + k * run / n, h = y + (k + 1 - n) * rise / n;
        wall("concrete #b3b0a7", a, b, d, h - rise / n, h);
        pad("concrete #e6e3d9", a, b, d, d + run / n, h);
      }
    }
    // Dark portals in the back wall, clear of the last row.
    const top = floor(rows - 1);
    wall("paint #181d21", a, b, depth - 5.1, top, top + 2.2);
  }

  // Return the two edges of the bleachers to the ground.
  for (const x of [min, max]) {
    for (let j = 0; j < rows; j++) {
      const z = j * run + (j >= lower ? mid : 0), y = floor(j), end = z + run + (j === lower - 1 ? mid : 0);
      g.quad(fascia, point(x, z, y), point(x, end, y), point(x, end, -.3), point(x, z, -.3));
    }
  }
  // Close the two northern corners with shallow fans under the roof
  // rectangles. Radii start clear of the pitch and finish inside each block.
  if (end) {
    const side = stand === "colombier" ? 1 : -1;
    const fan = (r, a, h) => point(centre + side * (42 + Math.sin(a) * r), Math.cos(a) * r, h);
    for (let j = 0; j < rows; j++) {
      const d = j * run + (j >= lower ? mid : 0), e = j === lower - 1 ? d + run + mid : d + run;
      const subdivisions = full ? 12 : 5;
      for (let i = 0; i < subdivisions; i++) {
        const a = i * Math.PI / (2 * subdivisions), b = (i + 1) * Math.PI / (2 * subdivisions);
        const y = floor(j), y0 = j ? floor(j - 1) : .15;
        if (d) g.quad(fascia, fan(d, a, y0), fan(d, b, y0), fan(d, b, y), fan(d, a, y));
        if (d) g.quad(dark, fan(d, a, y), fan(d, b, y), fan(e, b, y), fan(e, a, y));
        else g.tri(dark, fan(d, a, y), fan(e, b, y), fan(e, a, y));
        if (j < 4 || i === Math.floor(subdivisions / 2)) continue;
        const n = full ? Math.max(1, Math.round(d * (b - a) / .61)) : 1;
        for (let k = 0; k < n; k++) {
          const left = a + (k + .09) * (b - a) / n, right = a + (k + .91) * (b - a) / n;
          g.quad(seats[j % 3], fan(d + .3, left, y), fan(d + .53, left, y + .81), fan(d + .53, right, y + .81), fan(d + .3, right, y));
        }
      }
    }
  }

  // The support ribs sit below the roof plane. They stop behind the LEDs.
  const slope = (back - front) / depth;
  for (let i = 0; i <= bays + 2; i++) {
    const x = (i / (bays + 2) - .5) * (width - .5);
    slab(fascia, x, .23, .42, depth - 5, front - 1.25, front - .75, slope);
    if (full) slab(rail, x, .09, .18, depth - .1, front - .05, front + .055, slope);
  }
  for (let z = 2; z < depth - 5; z += 5) {
    const low = front - 1.04 + slope * z, high = front - .77 + slope * z;
    if (full || z < 8) wall(shade, .2 - width / 2, width / 2 - .2, z, low, high);
  }
  // Plain unbranded pitch-side boards, with a central opening in the north stand.
  const count = Math.floor(span / (full ? 3 : 6)), panel = span / count;
  for (let i = 0; i < count; i++) {
    const x = min + (i + .5) * panel;
    if (north && Math.abs(x) < panel) continue;
    slab(i % 5 === 2 ? fascia : "paint #953b39", x, panel - .045, -1.14, -.98, field - .09, field + .72);
  }
}

function stadium(mode) {
  const g = shape();
  function stand(id, cx, cz, angle, width, depth, front, back) {
    const u = Math.cos(angle), v = Math.sin(angle);
    const point = (x, z, y) => [cx + x * u - z * v, y, cz + z * u + x * v];
    // Each rectangle goes around the stand with the inner edge facing the field.
    function slab(m, x, w, a, b, low, high, slope = 0) {
      const ring = (y) => [[x - w / 2, b], [x + w / 2, b], [x + w / 2, a], [x - w / 2, a]].map(([p, q]) => point(p, q, y + slope * (q - a)));
      g.skin(m, [ring(low), ring(high)], { base: true });
    }
    slab(concrete, 0, width, depth - 5, depth, -2, back - 1);
    slab(shade, 0, width, depth - 5.3, depth + 0.15, back - 3, back - 1);
    slab(canopy, 0, width, 0, depth, front - 0.8, front, (back - front) / depth);
    if (mode === "phone") {
      for (let i = 0; i < 20; i++) {
        const a = width * (i / 20 - .5), b = a + width / 20;
        g.quad(shade, point(a, 0, front - .96), point(a, 0, front - .56), point(b, 0, front - .56), point(b, 0, front - .96));
      }
    } else slab(shade, 0, width, 0, 0.3, front - 0.96, front - 0.56);
    // Integrated lights, without the old free-standing pylons. The count,
    // position and tilt are estimates. Keep the recent roof a simple plane.
    const groups = Math.round(width / 9);
    for (let i = 0; i < groups; i++) {
      const x = ((i + 0.5) / groups - 0.5) * (width - 7);
      slab(shade, x, 3.11, -0.15, 0.34, front - 1.41, front - 0.55);
      slab(shade, x, 3.11, -0.5, 0.1, front - 1.4, front - 1.29);
      for (const dx of [-1, 0, 1]) {
        const lens = (t, y) => point(x + dx + t, -0.18 - y * 0.46, front - 0.6 - y);
        g.quad("lamp #c4cfce", lens(-0.43, 0), lens(0.43, 0), lens(0.43, 0.63), lens(-0.43, 0.63));
      }
    }
    if (mode !== "far") return terraces(g, mode, id, point, slab, depth, width, front, back);
    // Schematic terraces under each roof. Keep the recent architecture simple.
    const tiers = 12, run = (depth - 5) / tiers;
    for (let j = 0; j < tiers; j++) {
      const h = 1.15 + j * (back - 6) / tiers;
      slab(j % 3 === 1 ? "paint #767a7c" : dark, 0, width - 0.25, j * run, (j + 1) * run, -1.5, h);
    }
  }
  stand("leonard", -1.5, -42, Math.PI, 125, 32, 22, 20.8);
  stand("bouin", -1, 42, 0, 116, 24, 16, 13.4);
  stand("coubertin", -64, -16.5, Math.PI / 2, 117, 33, 18.1, 17);
  stand("colombier", 61, -16.5, -Math.PI / 2, 117, 34, 19.1, 17.9);

  g.box("paint #588345", 0, 0, mode === "far" ? 122 : 128, mode === "far" ? 82 : 84, -0.7, field);
  // Paint on grass is a layer. Subdivision of the long, extremely thin sides
  // of boxes at close range can otherwise leave zero-area triangles.
  function paint(m, x, z, w, d, low, high) {
    if (mode === "far") g.box(m, x, z, w, d, low, high);
    else {
      const n = Math.ceil(Math.max(w, d) / 5.5);
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n - .5;
        if (w > d) g.quad(m, ...rect(x + w * t, z, w / n, d, high));
        else g.quad(m, ...rect(x, z + d * t, w, d / n, high));
      }
    }
  }
  for (let i = 0; i < 10; i++) paint("paint #628e4e", -49.875 + i * 10.5, 0, 5.25, 68, field, field + 0.02);
  function stripe(x, z, w, d) { paint(line, x, z, w, d, field + 0.025, field + 0.06); }
  stripe(0, 0, 0.17, 68);
  for (const k of [-1, 1]) {
    stripe(0, k * 34, 105, 0.17);
    stripe(k * 52.5, 0, 0.17, 68);
    for (const [d, w] of [[16.5, 40.32], [5.5, 18.32]]) {
      stripe(k * (52.5 - d), 0, 0.17, w);
      for (const j of [-1, 1]) stripe(k * (52.5 - d / 2), j * w / 2, d, 0.17);
    }
    for (const z of [-3.66, 3.66]) g.box(line, k * 52.5, z, 0.17, 0.17, field, field + 2.44);
    g.box(line, k * 52.5, 0, 0.17, 7.5, field + 2.3, field + 2.46);
    // Goal frames, nets, penalty spots and the visible part of each arc.
    const net = "paint #c9c7bc";
    for (const z of [-3.66, 3.66]) {
      g.bar(line, [52.5 * k, field + 2.38, z], [53.8 * k, field + 2.38, z], 0.079);
      g.bar(line, [53.8 * k, field + 2.38, z], [54.51 * k, field, z], 0.079);
    }
    for (let j = 0; j <= 24; j++) {
      const z = (j / 24 - 0.5) * 7.32;
      g.bar(net, [53.8 * k, field + 2.38, z], [54.51 * k, field, z], 0.022);
    }
    for (let j = 0; j <= 8; j++) {
      const x = k * (54.51 - 0.71 * j / 8), y = field + 2.38 * j / 8;
      g.bar(net, [x, y, -3.66], [x, y, 3.66], 0.023);
    }
    if (mode !== "far") {
      // Stretch a roof and sides over the net, then the corner arcs and flags.
      const spacing = mode === "full" ? 16 : 8;
      for (let j = 0; j <= spacing; j++) {
        const t = j / spacing, z = (t - .5) * 7.32;
        g.bar(net, [52.5 * k, field + 2.37, z], [53.8 * k, field + 2.37, z], .024);
        for (const z of [-3.66, 3.66]) {
          g.bar(net, [k * (52.5 + 1.3 * t), field + 2.37, z], [k * (52.5 + 2.01 * t), field, z], .024);
        }
      }
      for (const side of [-1, 1]) {
        const x = 52.5 * k, z = 34 * side;
        g.bar(line, [x, field, z], [x, field + 1.62, z], .045);
        g.tri("paint #1d2852", [x, field + 1.62, z], [x + .42, field + 1.38, z + .08], [x, field + 1.23, z]);
        const corner = (i, r) => [x - k * r * Math.cos(i * Math.PI / 20), field + .062, z - side * r * Math.sin(i * Math.PI / 20)];
        for (let j = 0; j < 10; j++) g.quad(line, corner(j, 1.07), corner(j + 1, 1.07), corner(j + 1, .93), corner(j, .93));
      }
    }
    stripe(k * 41.5, 0, 0.29, 0.29);
    const arc = (i, r) => {
      const a = (i / 18 - 0.5) * 2 * Math.acos(5.5 / 9.15);
      return [k * (41.5 - r * Math.cos(a)), field + 0.064, k * r * Math.sin(a)];
    };
    for (let j = 0; j < 18; j++) g.quad(line, arc(j, 9.22), arc(j + 1, 9.22), arc(j + 1, 9.08), arc(j, 9.08));
  }
  const circle = (a, r) => [Math.cos(a) * r, field + 0.065, -Math.sin(a) * r];
  for (let i = 0; i < 48; i++) {
    const a = i * Math.PI / 24, b = (i + 1) * Math.PI / 24;
    g.quad(line, circle(a, 9.25), circle(b, 9.25), circle(b, 9.05), circle(a, 9.05));
  }
  return glb(g.turn(-22.57165));
}

const detailOnly = process.argv[2] === "--near-only";
const folder = detailOnly ? process.argv[3] : "places/fr/angers";
const name = "stade-raymond-kopa", full = stadium("full");
async function pack(file) {
  const { soup, ...pictures } = await readGlb(file);
  return packNear(soup, pictures);
}
if (detailOnly) {
  const scene = JSON.parse(readFileSync(join(folder, "scene.json")));
  if (!scene.models.some(m => m.name === name && m.id === "w302691255")) throw Error("Stadium not in scene");
  const { full: bytes, faces } = await pack(full);
  writeFileSync(join(folder, "near", name + ".bin"), bytes);
  console.log("Desktop", faces, "triangles", bytes.length, "bytes");
} else {
  const file = ".cache/angers-stade.glb", plain = ".cache/angers-stade-plain.glb";
  writeFileSync(file, full);
  writeFileSync(plain, stadium("far"));
  await addLandmark(folder, file, {
    plain,
    name: "Stade Raymond-Kopa", building: "w302691255", by: "Alexandrevbr", at, terrainFit: true,
    replaces: ["w126928744", "w126965398", "w302691256", "w1087565578", "w1087579907", "w1087579908"],
    source: "https://www.data.gouv.fr/datasets/mns-lidar-hd", license: "CC-BY-4.0",
    notes: "The four main roof planes follow the IGN surface grid and the stands and field follow OpenStreetMap. The playing area is drawn at an estimated 105 × 68 m. The recent stands are plain volumes with schematic terraces and approximate colours. See SOURCES.md.",
  }, (message) => console.log(message.replace(/, or [\d,]+ KB on a phone\.$/, ".")));
}
// Provide simplified seating explicitly so automatic simplification does
// not remove the white lettering or turn chairs into floating fragments.
// This drawing has its own reduced geometry. Keep its 8 mm positions for
// the goal nets and the thin pitch markings even on a phone.
const { full: small, faces: smallFaces } = await pack(stadium("phone"));
if (smallFaces > 45000 || small.length > 600 * 1024) throw Error("Reduce the stadium for phones.");
writeFileSync(join(folder, "near", name + "-small.bin"), small);
console.log("Phone", smallFaces, "triangles", small.length, "bytes");
