// node --experimental-strip-types site/scripts/art/seoul-g1.mjs
import { unlinkSync, writeFileSync } from "node:fs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { glb, shape } from "./tools.mjs";

const s = shape(), glass = "glass #455d65", silver = "metal #bcc3c5", stone = "stone #c8c6bf";
const dark = "metal #37464d", trim = "metal #829198";

// Stagger the silver panels on alternating courses, leaving the projecting
// glass bays uninterrupted. The recessed lobby sits behind stone piers.
function block(x, z, w, d, rows, base = 8) {
  const top = base + rows * 4;
  s.box(glass, x, z, w, d, base, top);
  if (base === 8) {
    s.box(glass, x, z, w - 5, d - 5, -2, base);
    s.box(stone, x, z, w + 0.5, d + 0.5, base - 1, base);
  }
  for (const sign of [-1, 1]) for (const side of [false, true]) {
    const width = side ? d : w, bays = Math.round(width / 3.2);
    const band = (offset, length, depth, low, high, material) => {
      const edge = sign * (side ? w : d) / 2;
      if (side) s.box(material, x + edge, z + offset, depth, length, low, high);
      else s.box(material, x + offset, z + edge, length, depth, low, high);
    };
    for (let i = 0; i < bays; i++) {
      const offset = ((i + 0.5) / bays - 0.5) * width;
      if (base === 8 && i % 3 === 0) band(offset, 1.2, 1.2, -2, 7, stone);
      for (let j = i % 2; j < rows; j += 2) {
        const y = base + j * 4;
        band(offset, width / bays * 0.62, 0.55, y, y + 4, silver);
      }
    }
    for (let j = 1; j <= rows; j++) band(0, width, 0.7, base + j * 4 - 0.35, base + j * 4, trim);
  }
}

function bay(x, z, w, d, low, high) {
  s.box("glass #344e58", x, z, w, d, low, high);
  for (let y = low; y < high; y += 4) s.box(dark, x, z, w + 0.4, d + 0.4, y, y + 0.8);
  for (let i = 1; i < w / 2; i++) s.box(trim, x - w / 2 + i * 2, z, 0.12, d + 0.25, low, high);
}

// Tower B follows the diagonal park frontage, east of Insa-dong 1-gil.
block(0, 0, 26, 50, 6);
block(-3, 0, 20, 46, 2, 32);
bay(-6, 0, 14.5, 41, 24, 48);
for (const [x, y] of [[10, 32], [4, 40]]) {
  s.box(stone, x, 0, 4, 44, y, y + 0.6);
  s.box("paint #63704e", x, 0, 3, 43, y + 0.6, y + 1.2);
}
s.box(stone, -6, 2, 9, 19, 48, 51);
s.turn(-26);
for (const p of s.sets.values()) for (let i = 0; i < p.length; i += 3) {
  p[i] += 51;
  p[i + 2] -= 7;
}

// Tower A: north-facing inset, broad southern glass face and open crown.
block(-29, 15, 64, 44, 23);
bay(-25, -7, 41, 5, 8, 76);
bay(-30, 37, 42, 3, 8, 80);
bay(3, 16, 3, 23, 8, 100);
s.box(dark, -29, 15, 50, 33, 100, 103);
for (const sign of [-1, 1]) {
  for (let x = -61; x <= 3; x += 4) s.box(silver, x, 15 + sign * 22, 0.35, 0.35, 100, 104);
  for (let z = -3; z < 37; z += 4) s.box(silver, -29 + sign * 32, z, 0.35, 0.35, 100, 104);
  s.box("lamp #ebd3a5", -29, 15 + sign * 22, 64, 0.4, 103.6, 104);
  s.box("lamp #ebd3a5", -29 + sign * 32, 15, 0.4, 44, 103.6, 104);
}

const file = ".cache/g1-seoul.glb";
writeFileSync(file, glb(s), { flag: "wx" });
try {
  await addLandmark("places/kr/seoul", file, {
    building: "w1136100460", name: "G1 Seoul", at: [37.571, 126.9865], by: "andyszy",
    source: "https://www.openstreetmap.org/way/1136100460", credit: "OpenStreetMap contributors", license: "ODbL-1.0",
    notes: "Original drawing in site/scripts/art/seoul-g1.mjs. The way bounds the site, not the towers. Tower A uses the 104 m planning limit, not a survey. Tower B height, footprints, setbacks and facade details estimated from photographs. See SOURCES.md (checked 2026-12-27).",
  }, console.log);
} finally {
  unlinkSync(file);
}
