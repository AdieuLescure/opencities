// The twigs beside someone who walks. Leave one texel between each edge and the next twig even at the 32-pixel mip.
// Folded leaf faces inspired by Jetpack Trees, Copyright (c) 2026 dannomayernotabot, MIT (see DATA-LICENSE.md).
import sharp from "sharp";

let seed = 61, ink = "", layer = 1;
const pick = (a, b) => a + (b - a) * ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
const line = (a, b, w, color = "#715932") => { ink += `<path d="M${a}L${b}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`; };
const between = ([x, y], [u, v], t) => [x + (u - x) * t, y + (v - y) * t];
const tint = (light, warm) => `rgb(${Math.round(110 * light * warm)},${Math.round(146 * light)},${Math.round(73 * light / warm)})`;

/** Two curved halves, with the cut along the vein a little off center. */
function leaf(base, tip, width, bend, kind) {
  const [dx, dy] = [tip[0] - base[0], tip[1] - base[1]], length = Math.hypot(dx, dy), light = layer * pick(0.84, 1.14), warm = pick(0.91, 1.1);
  const at = (t, w = 0) => [base[0] + t * dx - dy * (w / length + bend * t * (1 - t)), base[1] + t * dy + dx * (w / length + bend * t * (1 - t))];
  const round = kind === 2 || kind === 5 || kind === 0, gloss = kind === 4;
  for (const side of [-1, 1]) {
    const w = width * side * pick(0.8, 1.12);
    ink += `<path d="M${base} C${at(0.14, w)} ${at(round ? 1.1 : 0.55, w * 1.41)} ${tip} Q${at(0.5, bend * length * 0.25)} ${base}" fill="${tint(light * (1 + 0.135 * side), warm)}"/>`;
    if (width > 10) for (let j = 1; j < 4; j++) line(at(j * 0.17), at(j * 0.17 + 0.18, w * 0.58), 0.6, "#ced58b65");
  }
  if (width > 5) ink += `<path d="M${base} Q${at(0.5, bend * length * 0.25)} ${tip}" stroke="#d4d694ab" stroke-width="${width * 0.085}" fill="none"/>`;
  if (gloss) line(at(0.3, width * 0.4), at(0.61, width * 0.43), 1.8, "#effad675");
}

const along = ([x, y], a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d];

function shoot(p, a, kind) {
  if (kind === 2) {
    const q = along(p, a, 33);
    line(p, q, 1.2);
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
      const base = between(p, q, 0.12 + 0.2 * i);
      leaf(base, along(base, a + side * (1.4 - i * 0.15), pick(12, 19)), pick(2.7, 4.1), side * 0.28, kind);
    }
  } else if (kind === 3) {
    for (let j = -8; j <= 8; j++) leaf(p, along(p, a + j * 0.115 + pick(-0.04, 0.04), pick(21, 38)), pick(1.6, 2.6), pick(-0.34, 0.34), kind);
  } else if (kind === 1) {
    for (const s of [-1, 0, 1]) leaf(p, along(p, a + s * 0.54, pick(31, 44)), pick(4.7, 7.4), pick(-0.68, 0.68), kind);
  } else {
    const width = kind === 4 ? 18.5 : kind === 0 || kind === 5 ? 16 : 18;
    leaf(p, along(p, a, pick(30, 38)), width * pick(0.8, 1.13), pick(-0.42, 0.42), kind);
  }
}

function twig(kind, other) {
  layer = 1;
  if (kind === 6) {
    line([128, 256], [128, 0], 4);
    for (let i = 0; i < 15; i++) for (const s of [-1, 1]) {
      const p = [128, 255 - i * 15.5 + pick(-2, 2)];
      leaf(p, [128 + s * pick(96, 121), p[1] - pick(22, 38)], pick(8.1, 11.9), s * pick(0.35, 0.61), kind);
    }
    return;
  }
  const lean = other ? 12 : -12, stem = (y) => [128 + lean * Math.sin(y / 55), y];
  for (let i = 0; i < 22; i++) line(stem(255 - i * 10), stem(245 - i * 10), 4.4 - i * 0.14);
  // The shaded branches behind reach between the sunlit ones in front.
  for (const front of [0, 1]) {
    layer = front ? 1.09 : 0.77;
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const y = 234 - (2 * i + front) * 34 + pick(-6, 6), p = stem(y), q = [128 + s * pick(79, 98), y - pick(17, 43)];
      let last = p;
      for (let j = 0; j < 5; j++) {
        const base = between(p, q, (j + 0.52) / 4.7);
        base[1] += pick(-7, 7);
        line(last, base, 2.9 - j * 0.42);
        last = base;
        const angle = (j === 4 ? 0 : (j + front) % 2 ? 1.02 : -1.37) + pick(-0.44, 0.32);
        shoot(base, s === 1 ? angle : Math.PI - angle, kind);
      }
    }
  }
}

// Broad leaves, gums, divided leaves, pine tufts, figs, oaks, palms and plums. Two of each.
for (let i = 0; i < 16; i++) {
  ink += `<g transform="translate(${(i % 4) * 256 + 32} ${Math.floor(i / 4) * 256 + 32}) scale(0.75)">`;
  twig(Math.floor(i / 2), i % 2);
  ink += "</g>";
}
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${ink}</svg>`;
const pixels = await sharp(Buffer.from(sheet)).raw().toBuffer();
// The shader takes the hue from the tree and only the light and dark from the picture. Give every spray the same mean.
for (let tile = 0; tile < 16; tile++) {
  const first = ((tile % 4) + Math.floor(tile / 4) * 1024) * 256 * 4;
  let sum = 0, count = 0;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = first + (1024 * y + x) * 4;
    pixels[i + 3] = Math.round(pixels[i + 3] / 85) * 85;
    if (pixels[i + 3] >= 128) { sum += pixels[i + 1]; count++; }
  }
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = first + (1024 * y + x) * 4;
    for (let k = 0; k < 3; k++) pixels[i + k] = Math.min(255, Math.round(pixels[i + k] * 144 * count / sum));
  }
}
await sharp(pixels, { raw: { width: 1024, height: 1024, channels: 4 } }).webp({ quality: 74, effort: 6 }).toFile(new URL("../../public/drive/leaves.webp", import.meta.url).pathname);
