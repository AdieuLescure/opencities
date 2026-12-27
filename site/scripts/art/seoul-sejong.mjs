// node --experimental-strip-types site/scripts/art/seoul-sejong.mjs after building Seoul.
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { glb, rect, round, shape } from "./tools.mjs";

const s = shape(), stone = "ashlar #c6b7a6", rim = "stone #ddcdb8";
const gold = "gold #d6a74c", bronze = "metal #997039";

// The underground gallery outline surrounds the smaller 5.76 m square monument way.
s.box(stone, 0, 0, 11.5, 11.5, -0.6, 0.4);
s.box(rim, 0, 0, 10.8, 10.8, 0.4, 0.7);
s.skin(stone, [rect(0, 0, 8.4, 8.4, 0.7), rect(0, 0, 7.6, 7.6, 3.7)]);
s.box(rim, 0, 0, 7.9, 7.9, 3.7, 4);
s.box(stone, 0, 0, 5.76, 5.76, 4, 4.2);

// A seated pictogram facing +Z (south): a chair, a folded gold ribbon and a crowned sphere.
s.box(bronze, 0, -0.7, 4.3, 2.1, 4.2, 6.1);
s.box(bronze, 0, -1.5, 4.3, 0.5, 6.1, 8.1);
s.skin(gold, [rect(0, 1.2, 2.8, 1.4, 4.2), rect(0, 1.2, 2.3, 1.4, 6.1)]);
s.box(gold, 0, 0.5, 2.3, 2.8, 6.1, 6.8);
s.skin(gold, [rect(0, -0.5, 2.3, 1.5, 6.8), rect(0, -0.5, 3.4, 1.5, 8.2), rect(0, -0.5, 1.2, 1.2, 8.5)]);
s.skin(gold, [[0.4, 8.5], [0.75, 8.9], [0.75, 9.4], [0.5, 9.8]].map(([r, y]) => round(r, y, 12, 0, -0.5)));
s.skin(bronze, [round(0.7, 9.8, 12, 0, -0.5), round(0.7, 10, 12, 0, -0.5)], { base: true });
s.skin(gold, [round(0.7, 10, 12, 0, -0.5), round(0.9, 10.4, 12, 0, -0.5)]);

const file = ".cache/seoul-sejong.glb";
mkdirSync(".cache", { recursive: true });
writeFileSync(file, glb(s), { flag: "wx" });
try {
  await addLandmark("places/kr/seoul", file, {
    building: "w380883710", name: "Statue of King Sejong", by: "andyszy",
    at: [37.5728853, 126.9769129], replaces: ["w380883714"],
    credit: "OpenStreetMap contributors", source: "https://www.openstreetmap.org/way/380883710", license: "ODbL-1.0",
    notes: "Original symbolic marker in site/scripts/art/seoul-sejong.mjs, not a replica. Seoul Future Heritage (checked 2026-12-27): south-facing, 6.2 m tall and 4.3 m wide above a 4.2 m pedestal. https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=393. Base follows https://www.openstreetmap.org/way/380883714 in place of the underground gallery's above-ground block. Steps, taper and colors estimated.",
  }, console.log);
} finally {
  unlinkSync(file);
}
