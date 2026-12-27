// Open Robotics on Gazebo Fuel (CC0), prepared by Danno Mayer's Jetpack City (MIT). See DATA-LICENSE.md.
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
  const pic = await sharp(data, { raw: { width, height, channels } }).webp({ quality: 70, alphaQuality: 100 }).toBuffer();
  writeFileSync(new URL(`traffic-${id}.webp`, to), pic);
  total += pic.length;
}
console.log(`Traffic: ${bin.length} bytes of shapes, ${total} bytes in all.`);
