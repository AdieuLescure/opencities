// node packages/opencities/src/builder/matter.mjs FOLDER OUT.webp   Packs slopes and brightness of eight CC0 materials from Poly Haven into one tall picture. FOLDER holds NAME_d.jpg (color), NAME_n.jpg (normals, OpenGL) and NAME_a.jpg (shade in the gaps) of each, at 1K.
// Red and green are the slopes, and blue is how bright a spot is beside its surroundings. The colors stay those of the real place.
import sharp from "sharp";
const [from, out, size = "1024"] = process.argv.slice(2), S = +size, L = ["plastered_wall", "asphalt_04", "concrete_floor_worn_001", "leafy_grass", "gravel_floor_02", "clay_roof_tiles_02", "farm_soil", "leaves_forest_ground"];
const whole = Buffer.alloc(S * S * 3 * L.length);
for (const [k, name] of L.entries()) {
  const read = (n, ch) => { let p = sharp(`${from}/${name}_${n}.jpg`).resize(S, S); if (ch === 1) p = p.greyscale(); return p.removeAlpha().raw().toBuffer(); };
  const [d, n, a] = await Promise.all([read("d", 1), read("n", 3), read("a", 1)]), light = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) light[i] = (d[i * (d.length / S / S)] / 255) * (0.5 + 0.5 * a[i * (a.length / S / S)] / 255);
  // How bright each spot is beside the ground around it, so one tile's own stains never show as a pattern.
  const W = 32, coarse = new Float32Array(W * W), c = S / W;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) coarse[Math.floor(y / c) * W + Math.floor(x / c)] += light[y * S + x] / c / c;
  const soft = new Float32Array(W * W); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) s += coarse[((y + j + W) % W) * W + ((x + i + W) % W)]; soft[y * W + x] = s / 25; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / c - 0.5, v = y / c - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (p, q) => soft[((q + W) % W) * W + ((p + W) % W)], near = (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
    const o = (k * S * S + y * S + x) * 3, q = (y * S + x) * 3;
    whole[o] = n[q]; whole[o + 1] = n[q + 1]; whole[o + 2] = Math.max(0, Math.min(255, Math.round((light[y * S + x] / near) * 127.5)));
  }
}
await sharp(whole, { raw: { width: S, height: S * L.length, channels: 3 } }).webp({ quality: 82, smartSubsample: true, effort: 5 }).toFile(out);
