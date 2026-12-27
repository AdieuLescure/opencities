// node --experimental-strip-types site/scripts/art/seoul-palace.mjs after building Seoul. Sources checked 2026-12-27.
import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { roof } from "./seoul.mjs";
import { glb, round, shape } from "./tools.mjs";

const folder = process.argv[2] ?? "places/kr/seoul";
const stone = "stone #d3cbbd", red = "paint #944337", jade = "paint #356458", brown = "paint #704934";
const both = [-1, 1];

// The city-wide height estimates mistake low galleries for office towers. These
// OSM ways and relations have no height or level count. Keep their mapped rings.
// https://royal.khs.go.kr/ROYAL/contents/R701000000.do?schGroupCode=gbg&schGroupCodeNm=%EA%B2%BD%EB%B3%B5%EA%B6%81
const galleries = new Set([
  "w170199399", "w170199470", "w170199483", "w279961015", "w279961706", "w810681794",
  "r2264938", "r2264940", "r6638445", "r6647164", "r6647165", "r6647166",
]);
const halls = new Set(["w170199400", "w170199423", "w170199467", "w170199477", "w279961009", "w279961704", "w810681793"]);
const lowBuildings = new Set([
  "w224707447", "w279961004", "w279961005", "w279961007", "w279961013", "w279963618", "w279970702",
  "w301276771", "w446778285", "w447794156", "w1279065116", "w1279065117", "w1279065118", "r6638372", "r6638373",
]);

// Give each run its own ridge rather than throwing a single roof across the
// throne court. Indices follow the simplified map rings, starting at zero.
const runs = {
  w279961015: [[7, 8, 9, 10], [10, 11, 12, 13, 14, 32, 0, 1, 2, 3, 6, 7], [3, 4, 5, 6],
    [14, 15, 16, 17, 18, 28, 29, 30, 31, 32], [18, 19, 22, 23, 24, 27, 28], [24, 25, 26, 27], [19, 20, 21, 22]],
  w170199470: [[0, 1, 2, 19, 20, 21, 22], [2, 3, 4, 5, 6, 7, 12, 13, 14, 15, 16, 17, 18, 19], [7, 8, 9, 10, 11, 12]],
};

function courts() {
  const file = join(folder, "scene.json"), scene = JSON.parse(readFileSync(file));
  for (const b of scene.buildings) if (lowBuildings.has(b[0]) && b[1] >= 60) b[1] = 16;
  scene.parts = scene.parts.flatMap((p) => {
    const id = p[9];
    if (p[0] < 60 || (!galleries.has(id) && !halls.has(id))) return [p];
    // Estimated 6 m galleries and 10 m halls, in the scene's half meters.
    const gallery = galleries.has(id);
    p[0] = gallery ? 12 : 20;
    p[2] = 3;
    p[3] = gallery ? 4 : 7;
    p[5] = 3;
    p[6] ||= "#aa6250";
    if (!runs[id]) return [p];
    if (p.length !== (id === "w279961015" ? 76 : 56)) throw new Error(`Recheck the gallery corners of ${id}.`);
    return runs[id].map((indices) => [...p.slice(0, 10), ...indices.flatMap((i) => p.slice(10 + i * 2, 12 + i * 2))]);
  });
  writeFileSync(file, JSON.stringify(scene));
}

function pavilion() {
  const s = shape(), w = 34.4, d = 28.5;
  s.box(stone, 0, 0, w + 2, d + 2, -2, 0.45);
  // Twenty-four square outer supports, twenty-four round ones inside.
  for (let i = 0; i <= 7; i++) for (let j = 0; j <= 5; j++) {
    const x = w * (i / 7 - 0.5), z = d * (j / 5 - 0.5);
    if (!i || i === 7 || !j || j === 5) s.box(stone, x, z, 0.95, 0.95, 0.45, 5.2);
    else s.skin(stone, [0.45, 5.2].map((y) => round(0.49, y, 12, x, z)));
    s.skin(red, [5.6, 11.55].map((y) => round(0.32, y, 12, x, z)));
    s.box(jade, x, z, 1.3, 1.3, 10.7, 11.6);
  }
  for (let i = 0; i < 3; i++) s.box(brown, 0, 0, w + 1.4 - i * w * 2 / 7, d + 1.4 - i * d * 2 / 5, 5.2 + i * 0.22, 5.85 + i * 0.22);
  for (const side of both) for (const front of [true, false]) {
    const length = (front ? w : d) + 1.2, edge = side * ((front ? d : w) / 2 + 0.6);
    const at = (x, y) => front ? [x, y, edge] : [edge, y, x];
    for (const y of [6.1, 6.85, 10.7, 11.3]) s.bar(y < 7 ? brown : jade, at(-length / 2, y), at(length / 2, y), y < 7 ? 0.16 : 0.5);
    const count = front ? 56 : 40;
    for (let i = 0; i < count; i++) {
      const x = length * (i / count - 0.5);
      s.bar(red, at(x, 5.85), at(x, 6.85), i % 4 ? 0.09 : 0.2);
    }
  }
  s.box(jade, 0, 0, w + 2.5, d + 2.5, 11.5, 12);
  roof(s, 41, 35, 12, 21);
  return s.turn(-1.96);
}

function innerGate(at, turn, w, d) {
  const s = shape(), a = turn * Math.PI / 180;
  const bay = (w - 5) / 3, depth = d - 5;
  for (let i = 0; i <= 3; i++) {
    const x = (i - 1.5) * bay;
    for (const z of [0, depth / 2, -depth / 2]) {
      s.skin(stone, [-1, 0.55].map((y) => round(0.54, y, 12, x, z)));
      s.skin(red, [0.55, 6.5].map((y) => round(0.36, y, 12, x, z)));
    }
    for (const side of both) s.box(red, x * 0.91, side * (depth / 2 - 0.7), 0.52, 0.52, 7.8, 11.3);
  }
  for (const side of both) {
    for (let i = -6; i <= 6; i++) {
      const x = i * bay / 4;
      s.box(jade, x, side * depth / 2, 0.63, 2.3, 5.2, 6.55);
      s.box(red, x, side * depth / 2, 0.35, 2.65, 5.7, 6.05);
      s.box(jade, x * 0.91, side * (depth / 2 - 0.7), 0.55, 2.1, 10.35, 11.5);
    }
    s.box(red, side * bay * 1.5, 0, 0.3, depth, -1, 6);
  }
  s.box(jade, 0, 0, w - 3, d - 3, 5.9, 6.7);
  roof(s, w, d, 6.7, 9);
  s.box("paint #48372f", 0, 0, bay * 2.73, depth - 1.4, 7.25, 11.45);
  s.box("paint #272322", 0, depth / 2 - 0.39, 3.6, 0.16, 9.1, 10.4);
  roof(s, w - 1.4, d - 1.4, 11.5, 14.5);
  const gates = [-bay, 0, bay].map((x) => ({
    width: bay - 1.25, height: 4.5,
    ends: both.map((side) => {
      const z = side * (d / 2 + 1);
      return [at[0] + (x * Math.sin(a) - z * Math.cos(a)) / 111320, at[1] + (x * Math.cos(a) + z * Math.sin(a)) / 88230];
    }),
  }));
  return { drawing: s.turn(turn), at, gates };
}

async function install(building, name, { drawing, at, gates }, notes) {
  const file = `.cache/${building}.glb`;
  writeFileSync(file, glb(drawing), { flag: "wx" });
  try {
    await addLandmark(folder, file, {
      building, name, at, gates, by: "andyszy", credit: "OpenStreetMap contributors",
      source: `https://www.openstreetmap.org/way/${building.slice(1)}`, license: "ODbL-1.0",
      notes: `Original geometry in site/scripts/art/seoul-palace.mjs. Roof curves, details and colors estimated. ${notes}`,
    }, console.log);
  } finally {
    unlinkSync(file);
  }
}

courts();
await install("w170199469", "Gyeonghoeru Pavilion", { drawing: pavilion(), at: [37.579750, 126.975967] },
  "Seven by five bays, square and round stone pillars and three floor levels: https://www.heritage.go.kr/DATA1/heritage/hub_img/html/cul_1111102240000.html. The mapped two levels yield a low automatic estimate; approximate dimensions from https://pynce43.tistory.com/566775.");
await install("w279958876", "Geunjeongmun Gate", innerGate([37.577728, 126.976946], -2.86, 20.85, 12.85),
  "Three by two bays and double roof: https://encykorea.aks.ac.kr/Article/E0002441. Height estimated from the matching Heungnyemun Gate.");
await install("w1583598361", "Heungnyemun Gate", innerGate([37.576953, 126.976904], -2.32, 21.7, 14.2),
  "Mapped 15 m roof. Three by two bays matching Geunjeongmun: https://dh.aks.ac.kr/sillokwiki/index.php/흥례문(興禮門).");
