// Small pictures for a house and its garden, drawn in code: rubble and split stone, wood, tiles, gravel, leaves and a cut-out curtain. No photo is in any of them.
import sharp from "sharp";

const { PI, abs, cos, floor, hypot, max, min, sin } = Math;
/** The same random numbers every time. */
export function dice(seed = 1) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), clamp = (v) => max(0, min(255, v)), ease = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Smooth noise that repeats after `n` squares each way. */
function noise(n, seed) {
  const r = dice(seed), g = Array.from({ length: n * n }, r), at = (i, j) => g[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
  return (x, y) => { const i = floor(x * n), j = floor(y * n), u = ease(0, 1, x * n - i), v = ease(0, 1, y * n - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
}
/** A picture from a function of each pixel that answers with red, green, blue and, if it likes, how solid it is. */
function paint(w, h, of) {
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = of(x, y), k = (y * w + x) * 4; for (let j = 0; j < 3; j++) data[k + j] = clamp(c[j]); data[k + 3] = c[3] ?? 255; }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}
const svg = (w, h, body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)).png().toBuffer();

/** Rounded stones of many sizes in mortar, on a picture that repeats. `long` and `high` are its size in meters. */
export function rubble(w, h, long, high, { colors, mortar, sizes, gap, seed, bricks = [] }) {
  const r = dice(seed), stones = [];
  // Big stones first, then smaller ones wherever there is room.
  for (const [size, tries] of sizes) for (let n = 0; n < tries; n++) {
    const s = { x: r() * long, y: r() * high, r: size * (0.85 + 0.3 * r()), wide: 1 + 0.42 * r(), c: rgb(colors[floor(r() * colors.length)]), t: 0.92 + 0.13 * r() };
    if (stones.every((o) => { const dx = abs(o.x - s.x), dy = abs(o.y - s.y), x = min(dx, long - dx), y = min(dy, high - dy); return hypot(x / 1.2, y) > (o.r + s.r) * 0.86; })) stones.push(s);
  }
  const grain = noise(64, seed + 1), broad = noise(9, seed + 2), m = rgb(mortar);
  return paint(w, h, (px, py) => {
    const x = (px / w) * long, y = (py / h) * high, a = x + 0.05 * (broad(px / w, py / h) - 0.5), b = y + 0.05 * (broad(py / h, px / w) - 0.5); let d1 = 9, d2 = 9, one = stones[0];
    for (const s of stones) { const dx = abs(s.x - a), dy = abs(s.y - b), p = min(dx, long - dx) / s.wide, q = min(dy, high - dy), d = hypot(p, q) - s.r; if (d < d1) { d2 = d1; d1 = d; one = s; } else if (d < d2) d2 = d; }
    const g = grain(px / w, py / h) - 0.5, edge = (d2 - d1) / 2;
    for (const [bx, by, bw, n] of bricks) if (x > bx && x < bx + bw && y > by && y < by + n * 0.05) { const f = ((y - by) % 0.05) / 0.05; return f > 0.72 ? m.map((v) => v * (0.9 + 0.2 * g)) : [186, 118, 74].map((v) => v * (0.9 + 0.35 * g)); }
    const inStone = ease(gap * 0.7, gap, edge), round = ease(gap, gap + 0.02, edge), up = (one.y - b) / (one.r + 0.02);
    return [0, 1, 2].map((j) => m[j] * (0.94 + 0.22 * g) * (1 - inStone) + one.c[j] * one.t * (0.74 + 0.26 * round + 0.07 * max(-1, min(1, up)) * (1 - round) + 0.2 * g) * inStone);
  });
}
/** Split stone in thin, uneven courses. */
export function split(w, h, colors, seed) {
  const r = dice(seed), rows = []; let y = 0;
  while (y < h) { const t = min(h - y, floor(h * (0.07 + 0.09 * r()))), tall = h - y - t < h * 0.07 ? h - y : t, row = []; let x = 0; while (x < w) { const q = floor(w * (0.07 + 0.16 * r())), long = w - x - q < w * 0.07 ? w - x : q; row.push([x, long, rgb(colors[floor(r() * colors.length)]), 0.86 + 0.22 * r()]); x += long; } rows.push([y, tall, row]); y += tall; }
  const grain = noise(48, seed + 1), fine = noise(90, seed + 3);
  return paint(w, h, (x, py) => { const [ry, tall, row] = rows.find(([a, b]) => py < a + b), [rx, long, c, t] = row.find(([a, b]) => x < a + b), e = min(x - rx, rx + long - 1 - x, py - ry, ry + tall - 1 - py), g = grain(x / w, py / h) - 0.5 + 0.7 * (fine(x / w, py / h) - 0.5); return c.map((v) => v * t * (0.7 + 0.3 * ease(0, 3, e + 2 * g)) * (1 + 0.24 * g)); });
}
/** Boards side by side. `across` counts them over the height of the picture, and `turn` stands them upright. */
export function boards(w, h, across, colors, seed, { gap = 0.05, streak = 0.3, turn = false } = {}) {
  const r = dice(seed), c = Array.from({ length: across }, () => [rgb(colors[floor(r() * colors.length)]), 0.86 + 0.26 * r(), r()]), a = noise(40, seed + 1), b = noise(13, seed + 2);
  return paint(w, h, (x, y) => { const [along, over] = turn ? [y / h, x / w] : [x / w, y / h], i = min(across - 1, floor(over * across)), f = over * across - i, [base, t, s] = c[i], g = a(along * 0.25 + s, over * 3.1) - 0.5 + 0.6 * (b(along + s, over * 2) - 0.5), edge = ease(0, gap, min(f, 1 - f)); return base.map((v) => v * t * (1 + streak * 2 * g) * (0.38 + 0.62 * edge)); });
}
/** Four deck tiles of five slats each, turned a quarter against their neighbors. */
export function decking(size, colors, seed) {
  const r = dice(seed), t = size / 2, c = Array.from({ length: 20 }, () => 0.84 + 0.3 * r()), base = rgb(colors), a = noise(50, seed + 1);
  return paint(size, size, (x, y) => { const i = floor(x / t), j = floor(y / t), q = (i + j) % 2, p = (q ? x - i * t : y - j * t) / t, l = (q ? y - j * t : x - i * t) / t, n = min(4, floor(p * 5)), f = p * 5 - n, g = a(q ? x / size : (x / size) * 0.2, q ? (y / size) * 0.2 : y / size) - 0.5, e = ease(0, 0.09, min(f, 1 - f)) * ease(0, 0.02, min(l, 1 - l)), rib = 1 - 0.1 * (sin(f * 6 * PI) > 0.2 ? 1 : 0); return base.map((v) => v * c[(i * 2 + j) * 5 + n] * (1 + 0.45 * g) * rib * (0.35 + 0.65 * e)); });
}
/** Square floor tiles laid corner to corner, with pale joints. */
export function diagonal(size, colors, joint, seed) {
  const cs = colors.slice(0, 2).map(rgb), j = rgb(joint), a = noise(18, seed + 1), b = noise(60, seed + 2);
  return paint(size, size, (x, y) => { const p = (x + y) / size, q = (x - y) / size + 2, i = floor(p), k = floor(q), f = min(p - i, 1 - p + i, q - k, 1 - q + k), g = a(x / size, y / size) - 0.5 + 0.4 * (b(x / size, y / size) - 0.5), c = cs[abs(i - k) % 2], e = ease(0.016, 0.03, f); return [0, 1, 2].map((n) => j[n] * (1 - e) + c[n] * (1 + 0.14 * g) * e); });
}
/** Loose stones that lie close together. */
export function gravel(size, n, colors, seed) {
  const r = dice(seed), at = Array.from({ length: n * n }, (_, k) => [(k % n) + 0.1 + 0.8 * r(), floor(k / n) + 0.1 + 0.8 * r(), rgb(colors[floor(r() * colors.length)]), 0.78 + 0.4 * r()]);
  return paint(size, size, (px, py) => { const x = (px / size) * n, y = (py / size) * n, i = floor(x), j = floor(y); let d1 = 9, d2 = 9, one; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const c = (i + a + n) % n, d = (j + b + n) % n, s = at[d * n + c], e = hypot(s[0] - c + i + a - x, s[1] - d + j + b - y); if (e < d1) { d2 = d1; d1 = e; one = s; } else if (e < d2) d2 = e; } const e = ease(0.02, 0.3, d2 - d1); return one[2].map((v) => v * one[3] * (0.42 + 0.58 * e) * (1.06 - 0.25 * d1)); });
}
/** A spray of leaves on nothing, to hang on a flat card. `kinds` are colors, `long` and `wide` one leaf in parts of the card. */
export function leaves(size, count, kinds, { long = 0.13, wide = 0.05, seed = 1, twigs = "#5b5138", flowers = [], tips = 0.47 } = {}) {
  const r = dice(seed), s = size, out = [];
  for (let i = 0; i < 9; i++) { const a = r() * 2 * PI, l = s * (0.25 + 0.2 * r()); out.push(`<line x1="${s / 2}" y1="${s / 2}" x2="${s / 2 + l * cos(a)}" y2="${s / 2 + l * sin(a)}" stroke="${twigs}" stroke-width="${s * 0.008}"/>`); }
  for (let i = 0; i < count; i++) { const a = r() * 2 * PI, d = s * (tips - long / 2) * Math.sqrt(r()), x = s / 2 + d * cos(a), y = s / 2 + d * sin(a), L = s * long * (0.7 + 0.6 * r()), W = s * wide * (0.7 + 0.6 * r()), t = ((a + (r() - 0.5) * 2.4) * 180) / PI, c = kinds[floor((i / count) * kinds.length * 0.6 + r() * kinds.length * 0.4)]; out.push(`<g transform="translate(${x} ${y}) rotate(${t})"><path d="M${-L / 2} 0Q0 ${-W} ${L / 2} 0Q0 ${W} ${-L / 2} 0Z" fill="${c}"/><line x1="${-L / 2}" y1="0" x2="${L / 2}" y2="0" stroke="#fff" stroke-opacity="0.16" stroke-width="${s * 0.004}"/></g>`); }
  for (const [color, n, size2, heart] of flowers) for (let i = 0; i < n; i++) { const a = r() * 2 * PI, d = s * 0.42 * Math.sqrt(r()), x = s / 2 + d * cos(a), y = s / 2 + d * sin(a), q = s * size2; out.push(Array.from({ length: 5 }, (_, k) => `<circle cx="${x + q * 0.6 * cos(k * 1.257)}" cy="${y + q * 0.6 * sin(k * 1.257)}" r="${q * 0.55}" fill="${color}"/>`).join(""), `<circle cx="${x}" cy="${y}" r="${q * 0.3}" fill="${heart}"/>`); }
  return svg(s, s, out.join(""));
}
/** One stiff frond, from its stalk on the left to its tip. */
export function frond(w, h, color, light) {
  const out = []; for (let i = 0; i < 58; i++) { const t = i / 57, x = w * (0.06 + 0.9 * t), l = h * 0.47 * (0.35 + 0.65 * sin(PI * min(1, 0.18 + 0.86 * t))); for (const e of [-1, 1]) out.push(`<path d="M${x - 2.4} ${h / 2}L${x + l * 0.55} ${h / 2 + e * l}L${x + 2.4} ${h / 2}Z" fill="${i % 3 ? color : light}"/>`); }
  return svg(w, h, `${out.join("")}<rect x="0" y="${h * 0.47}" width="${w * 0.97}" height="${h * 0.06}" fill="#8a8a4a"/>`);
}
/** White cloth cut in rows of zigzags that let the light through. */
export function zigzag(w, h) {
  const cols = 12, rows = 40, r = dice(12), out = [`<rect width="${w}" height="${h}" fill="#fbf8f0"/>`];
  for (let i = 0; i < cols; i++) out.push(`<rect x="${(i * w) / cols}" y="0" width="${w / cols / 3}" height="${h}" fill="#ece8de"/>`);
  const holes = []; for (let i = 0; i < cols; i++) for (let j = 1; j < rows; j++) { const x = ((i + 0.55) * w) / cols, y = (j * h) / rows, a = (w / cols / 4) * (0.4 + 0.7 * r()), b = (h / rows / 2.3) * (0.5 + 0.7 * r()); if (r() < 0.35) continue; holes.push(`M${x - a} ${y - b}L${x + a * 0.5} ${y}L${x - a} ${y + b}L${x + a * 0.2} ${y + b}L${x + a * 1.5} ${y}L${x + a * 0.2} ${y - b}Z`); }
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><mask id="m"><rect width="${w}" height="${h}" fill="#fff"/><path d="${holes.join("")}" fill="#000"/></mask><g mask="url(#m)">${out.join("")}</g></svg>`)).png().toBuffer();
}
/** A jointed green stem, from its foot at the bottom of the picture. */
export const stem = (w, h, greens, dark) => { const r = dice(5), n = 9; return svg(w, h, Array.from({ length: n }, (_, i) => `<rect x="0" y="${(i * h) / n}" width="${w}" height="${h / n + 1}" fill="${greens[floor(r() * greens.length)]}"/><rect x="0" y="${(i * h) / n}" width="${w}" height="${h * 0.014}" fill="${dark}"/>`).join("") + `<rect x="${w * 0.6}" width="${w * 0.4}" height="${h}" fill="#000" fill-opacity="0.18"/>`); };
/** A woven seat or mat. */
export const weave = (size, a, b) => svg(size, size, Array.from({ length: 64 }, (_, k) => { const i = k % 8, j = floor(k / 8), s = size / 8; return `<rect x="${i * s}" y="${j * s}" width="${s}" height="${s}" fill="${(i + j) % 2 ? a : b}"/><rect x="${i * s}" y="${(j + 0.85) * s}" width="${s}" height="${s * 0.15}" fill="#000" fill-opacity="0.4"/>`; }).join(""));
/** A dark doormat with pale palm leaves. */
export function mat(w, h) {
  const r = dice(4), out = [`<rect width="${w}" height="${h}" fill="#2f2723"/>`];
  for (let i = 0; i < 9; i++) { const x = ((i % 5) + 0.3 + 0.4 * r()) * (w / 5), y = h * (i < 5 ? 0.28 : 0.74), a = -1.2 + 2.4 * r(), l = h * 0.62; for (let k = 0; k < 9; k++) for (const e of [-1, 1]) { const t = k / 8 - 0.5, p = x + cos(a) * l * t, q = y + sin(a) * l * t, b = a + e * 0.95, m = l * 0.34 * (1 - abs(t) * 0.8); out.push(`<line x1="${p}" y1="${q}" x2="${p + m * cos(b)}" y2="${q + m * sin(b)}" stroke="#c9bba8" stroke-width="${h * 0.026}" stroke-linecap="round"/>`); } }
  return svg(w, h, out.join(""));
}
