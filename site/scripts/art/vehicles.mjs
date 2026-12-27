// Vehicles by Open Robotics (CC BY 3.0), prepared by Danno Mayer's Jetpack City (MIT). See DATA-LICENSE.md.
// Run with: node site/scripts/art/vehicles.mjs <path to Jetpack City>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import sharp from "sharp";

const from = join(process.argv[2], "src/assets/cars"), to = new URL("../../public/drive/", import.meta.url);
const file = gunzipSync(readFileSync(join(from, "cars.bin"))), start = 4 + file.readUInt32LE();
const { cars } = JSON.parse(file.toString("utf8", 4, start));
const bodies = ["saloon", "hatchback", "pickup", "offroad", "bus"], pieces = [];
let offset = 0;

/** Turn the nose from -z to +z. A hub holds only y and z. */
function put([at, length], Type, turn = 0) {
  const a = new Type(file.buffer, file.byteOffset + start + at, length);
  if (turn) for (let i = 0; i < length; i += turn) {
    if (turn === 3) a[i] = -a[i];
    a[i + turn - 1] = -a[i + turn - 1];
  }
  const bytes = Buffer.from(a.buffer, a.byteOffset, a.byteLength), here = offset;
  pieces.push(bytes);
  offset += bytes.length;
  if (offset % 2) { pieces.push(Buffer.alloc(1)); offset++; }
  return [here, length];
}
const fleet = bodies.map((id) => {
  const { long, lods } = cars.find((car) => car.id === id);
  return { id, long, lods: lods.map((l) => ({
    pos: put(l.pos, Int16Array, 3), nor: put(l.nor, Int8Array, 3), uv: put(l.uv, Uint16Array),
    part: put(l.part, Uint8Array), hub: put(l.hub, Int16Array, 2), index: put(l.index, Uint16Array),
  })) };
});
const head = Buffer.from(JSON.stringify({ cars: fleet })), size = Buffer.alloc(4);
size.writeUInt32LE(head.length + head.length % 2);
const bin = gzipSync(Buffer.concat([size, head, Buffer.alloc(head.length % 2, 32), ...pieces]), { level: 9 });
mkdirSync(to, { recursive: true });
writeFileSync(new URL("traffic.bin", to), bin);
/** Corners in points of the 1280 x 1024 sheet. `keep` is the alpha: 255 takes any paint, 128 keeps its color. */
function each(corners, act) {
  const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
  for (let y = Math.min(...ys); y < Math.max(...ys); y++) for (let x = Math.min(...xs); x < Math.max(...xs); x++) {
    let inside = false;
    corners.forEach(([ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % corners.length];
      if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ax + (y + 0.5 - ay) * (bx - ax) / (by - ay)) inside = !inside;
    });
    if (inside) act((y * 1280 + x) * 4);
  }
}
const fill = (data, corners, gray, keep) => each(corners, (i) => data.set([gray, gray, gray, keep], i));
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Cover a detail with the paint around it. */
function smooth(data, corners) {
  const gray = Float32Array.from({ length: data.length / 4 }, (_, i) => data[4 * i]), spots = [];
  each(corners, (i) => { spots.push(i / 4); gray[i / 4] = 215; });
  for (let n = 0; n < 2000; n++) for (const i of spots) gray[i] = (gray[i - 1] + gray[i + 1] + gray[i - 1280] + gray[i + 1280]) / 4;
  for (const i of spots) data.set([gray[i], gray[i], gray[i], 255], 4 * i);
}
/** Plain fronts that belong to no maker: simple lamps and one flat opening. */
const fronts = {
  saloon(data) {
    smooth(data, [[282, 812], [291, 812], [296, 838], [322, 874], [372, 916], [372, 926], [312, 914], [308, 934], [294, 934], [278, 920], [270, 850]]);
    smooth(data, [[328, 932], [441, 946], [441, 962], [360, 953], [328, 942]]);
    smooth(data, [[256, 971], [274, 936], [283, 950], [262, 974]]);
    fill(data, [[290, 882], [344, 896], [344, 916], [290, 902]], 30, 128);
    fill(data, [[293, 886], [341, 898], [341, 912], [293, 899]], 205, 128);
  },
  offroad(data) {
    fill(data, box(657, 645, 881, 712), 205, 255);
    fill(data, box(657, 662, 754, 690), 24, 128);
    fill(data, box(769, 652, 822, 697), 24, 128);
    fill(data, box(842, 662, 866, 686), 24, 128);
    each(box(845, 665, 863, 683), (i) => data.set([176, 84, 26, 128], i));
    fill(data, box(868, 478, 953, 568), 24, 128);
    fill(data, box(891, 482, 932, 562), 205, 128);
    fill(data, box(876, 30, 898, 200), 24, 128);
    fill(data, box(722, 342, 758, 380), 40, 128);
    fill(data, box(416, 4, 522, 128), 176, 255);
    fill(data, box(757, 244, 840, 258), 176, 255);
  },
};
let total = bin.length;
sharp.concurrency(1);
for (const id of bodies) {
  const { data, info: { width, height, channels } } = await sharp(join(from, `${id}.webp`)).raw().toBuffer({ resolveWithObject: true });
  if (width !== 1280 || height !== 1024 || channels !== 4) throw new Error(`Unexpected paint sheet for ${id}`);
  // Keep the rim, but take the lettering off the tire.
  if (id === "pickup") for (let y = 0; y < 256; y++) for (let x = 1024; x < width; x++) {
    const r = Math.hypot(x - 1151.5, y - 127.5), i = (y * width + x) * 4;
    if (r > 80) data.fill(32, i, i + 3);
  }
  fronts[id]?.(data);
  const pic = await sharp(data, { raw: { width, height, channels } }).webp({ quality: 70, alphaQuality: 100 }).toBuffer();
  writeFileSync(new URL(`traffic-${id}.webp`, to), pic);
  total += pic.length;
}
console.log(`Traffic: ${bin.length} bytes of shapes, ${total} bytes in all.`);
