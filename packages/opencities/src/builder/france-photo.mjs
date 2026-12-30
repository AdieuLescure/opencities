// Takes out of a French place's aerial photo what the viewer draws itself: shadows, and the crowns of trees that lie on the ground as dark spots.
//   node packages/opencities/src/builder/france-photo.mjs places/fr/marmande
// The laser scan says what stands where, so it also says where the sun of that day can't reach the ground. Only spots that lie in such a shadow and are dark in the photo too are changed.
// They take the color of the sunlit ground around them, of grass where the infrared photo sees grass and of bare ground elsewhere.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { lambert93 } from "./france.mjs";
import { METERS } from "./geo.mjs";
import { getBytes } from "./net.mjs";

const RAD = Math.PI / 180, SIZE = 2000, GRID = "ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", wms = (o) => getBytes(`https://data.geopf.fr/wms-r?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", STYLES: "", ...o })}`);
const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), pixels = (b) => sharp(b).removeAlpha().raw().toBuffer();

/** The laser's heights over the bare ground and that ground in meters, how green each spot is in infrared (-100 to 100), and the photo, on a grid of 1 m from the northwest corner. */
export async function scanOf(center, half, say = () => {}) {
  const n = half * 2, kx = METERS * Math.cos(center[0] * RAD), at = (x, z) => lambert93(center[0] - z / METERS, center[1] + x / kx);
  const edge = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]].map(([a, b]) => at(a * half, b * half)), xs = edge.map((q) => q[0]), ys = edge.map((q) => q[1]), x0 = Math.floor(Math.min(...xs)), y0 = Math.floor(Math.min(...ys)), across = Math.ceil((Math.max(...xs) - x0 + 1) / SIZE), down = Math.ceil((Math.max(...ys) - y0 + 1) / SIZE);
  const up = new Float32Array(n * n), base = new Float32Array(n * n), leaf = new Int8Array(n * n), photo = new Uint8Array(n * n * 3), parts = new Map(), jobs = [];
  say(`Reading ${across * down} squares of heights and photos...`);
  for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) jobs.push([i, j]);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = jobs.pop()); ) {
    const [x, y] = [x0 + t[0] * SIZE, y0 + t[1] * SIZE], layer = (LAYERS, FORMAT) => wms({ LAYERS, FORMAT, CRS: "EPSG:2154", BBOX: [x, y, x + SIZE, y + SIZE].join(","), WIDTH: SIZE, HEIGHT: SIZE });
    parts.set(t.join(), await Promise.all([layer(`IGNF_LIDAR-HD_MNS_${GRID}`, "image/x-bil;bits=32").then(floats), layer(`IGNF_LIDAR-HD_MNT_${GRID}`, "image/x-bil;bits=32").then(floats), layer("ORTHOIMAGERY.ORTHOPHOTOS.IRC", "image/jpeg").then(pixels)]));
  } }));
  // The two frames turn against each other by a few meters, on straight lines over 64 m.
  const STEP = 64, side = Math.ceil(n / STEP) + 1, spots = new Float64Array(side * side * 2);
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) spots.set(at(c * STEP - half, r * STEP - half), (r * side + c) * 2);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const u = (c + 0.5) / STEP, v = (r + 0.5) / STEP, i = u | 0, j = v | 0, a = u - i, b = v - j, o = (j * side + i) * 2, p = o + side * 2;
    const X = (spots[o] * (1 - a) + spots[o + 2] * a) * (1 - b) + (spots[p] * (1 - a) + spots[p + 2] * a) * b - x0, Y = (spots[o + 1] * (1 - a) + spots[o + 3] * a) * (1 - b) + (spots[p + 1] * (1 - a) + spots[p + 3] * a) * b - y0;
    const I = (X / SIZE) | 0, J = (Y / SIZE) | 0, q = parts.get(`${I},${J}`), k = r * n + c;
    if (!q) continue;
    const m = (SIZE - 1 - Math.floor(Y - J * SIZE)) * SIZE + Math.floor(X - I * SIZE), top = q[0][m], low = q[1][m];
    if (low > -100) { base[k] = low; up[k] = top > low && top < low + 90 ? top - low : 0; }
    leaf[k] = Math.round(((q[2][m * 3] - q[2][m * 3 + 1]) / (q[2][m * 3] + q[2][m * 3 + 1] + 1)) * 100);
  }
  parts.clear();
  const wide = 1995, tiles = [];
  for (let z = 0; z < n; z += wide) for (let x = 0; x < n; x += wide) tiles.push([x, z]);
  await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = tiles.pop()); ) {
    const [x, z] = t, w = Math.min(wide, n - x), h = Math.min(wide, n - z), lat = (v) => center[0] - (v - half) / METERS, lon = (v) => center[1] + (v - half) / kx;
    const p = await pixels(await wms({ LAYERS: "ORTHOIMAGERY.ORTHOPHOTOS", FORMAT: "image/jpeg", CRS: "EPSG:4326", BBOX: [lat(z + h), lon(x), lat(z), lon(x + w)].map((v) => v.toFixed(7)).join(","), WIDTH: w, HEIGHT: h }));
    for (let r = 0; r < h; r++) photo.set(p.subarray(r * w * 3, (r + 1) * w * 3), ((z + r) * n + x) * 3);
  } }));
  return { n, up, base, leaf, photo };
}

const light = (p, k) => 0.3 * p[k * 3] + 0.59 * p[k * 3 + 1] + 0.11 * p[k * 3 + 2];
/** Whether something between a spot and the sun is higher than the ray. `turn` is the sun's direction in degrees from the north, clockwise, and `rise` its height over the horizon. */
function shaded({ n, up, base }, c, r, dx, dz, slope) {
  const own = base[r * n + c];
  for (let d = 1.5; d < 45; d += d < 12 ? 1 : 1.6) {
    const x = (c + dx * d + 0.5) | 0, z = (r + dz * d + 0.5) | 0;
    if (x < 0 || z < 0 || x >= n || z >= n) return false;
    const k = z * n + x;
    if (up[k] > 1 && base[k] + up[k] > own + d * slope) return true;
  }
  return false;
}
const wayTo = (turn, rise) => [Math.sin(turn * RAD), -Math.cos(turn * RAD), Math.tan(rise * RAD)];

/** Where the sun stood when the plane passed: the direction whose shadows darken the photo most. */
export function sunOf(scan, [x0, z0, x1, z1], samples = 30000) {
  const { n, up, photo } = scan, spots = [];
  let seed = 7; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let tries = 0; spots.length < samples && tries < samples * 30; tries++) {
    const c = Math.floor(x0 + dice() * (x1 - x0)), r = Math.floor(z0 + dice() * (z1 - z0)), k = r * n + c; if (c < 50 || r < 50 || c >= n - 50 || r >= n - 50 || up[k] > 0.4) continue;
    // Only beside something tall, where it matters.
    let near = false; for (let a = 0; a < 8 && !near; a++) near = up[(r + Math.round(Math.sin(a * 0.785) * 7)) * n + c + Math.round(Math.cos(a * 0.785) * 7)] > 3;
    if (near) spots.push([c, r, light(photo, k)]);
  }
  let best = { score: -Infinity };
  const test = (turn, rise) => { const [dx, dz, slope] = wayTo(turn, rise); let a = 0, na = 0, b = 0, nb = 0; for (const [c, r, l] of spots) if (shaded(scan, c, r, dx, dz, slope)) { a += l; na++; } else { b += l; nb++; } const score = na && nb ? (b / nb - a / na) * Math.sqrt((na / spots.length) * (nb / spots.length)) : 0; if (score > best.score) best = { turn, rise, score, lit: b / nb, dark: a / na, share: na / spots.length }; };
  for (let turn = 60; turn <= 300; turn += 12) for (const rise of [28, 40, 52, 64]) test(turn, rise);
  for (const step of [4, 1.5]) { const { turn, rise } = best; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) test(turn + a * step, rise + b * step); }
  return best;
}

/** Fills the holes of a picture from what lies around them: averages of ever larger squares, and from the largest back to the smallest. `known` is how much each spot counts, 0 to 1. Works on squares of any size and gives colors with the same three numbers. */
export function filled(color, known, w, h) {
  const levels = [{ c: color, k: known, w, h }];
  while (Math.min(levels.at(-1).w, levels.at(-1).h) > 2) {
    const a = levels.at(-1), W = (a.w + 1) >> 1, H = (a.h + 1) >> 1, c = new Float32Array(W * H * 3), k = new Float32Array(W * H);
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const o = y * a.w + x, q = (y >> 1) * W + (x >> 1), m = a.k[o]; if (m > 0) { k[q] += m; for (let e = 0; e < 3; e++) c[q * 3 + e] += a.c[o * 3 + e] * m; } }
    // A square with a few known spots counts almost fully, so a color comes from as near as possible.
    for (let q = 0; q < W * H; q++) if (k[q] > 0) { for (let e = 0; e < 3; e++) c[q * 3 + e] /= k[q]; k[q] = Math.min(1, k[q]); }
    levels.push({ c, k, w: W, h: H });
  }
  let up = levels.at(-1).c;
  for (let l = levels.length - 2; l >= 0; l--) {
    const { c, k, w: W, h: H } = levels[l], b = levels[l + 1], out = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = Math.max(0, Math.min(b.w - 1, x / 2 - 0.25)), fy = Math.max(0, Math.min(b.h - 1, y / 2 - 0.25)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, i2 = Math.min(b.w - 1, i + 1), j2 = Math.min(b.h - 1, j + 1), o = y * W + x, m = k[o];
      for (let e = 0; e < 3; e++) { const far = (up[(j * b.w + i) * 3 + e] * (1 - u) + up[(j * b.w + i2) * 3 + e] * u) * (1 - v) + (up[(j2 * b.w + i) * 3 + e] * (1 - u) + up[(j2 * b.w + i2) * 3 + e] * u) * v; out[o * 3 + e] = m > 0 ? c[o * 3 + e] * m + far * (1 - m) : far; }
    }
    up = out;
  }
  return up;
}
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Above this many percent more infrared than red, a spot is alive. */
const ALIVE = 9;

/** One square of the photo without its shadows and lone crowns. `suns(c, r)` gives the way to the sun there. Changes nothing where a wood covers the ground, because its crowns are the picture people see from far away. Returns how many spots changed. */
export function cleaned(scan, [x0, z0, x1, z1], suns, out) {
  const { n, up, leaf, photo } = scan, PAD = 64, a = Math.max(0, x0 - PAD), b = Math.max(0, z0 - PAD), w = Math.min(n, x1 + PAD) - a, h = Math.min(n, z1 + PAD) - b, all = w * h;
  const dim = new Uint8Array(all), crown = new Uint8Array(all), green = new Uint8Array(all);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const k = (b + r) * n + a + c, o = r * w + c, [dx, dz, slope] = suns(a + c, b + r);
    green[o] = leaf[k] > ALIVE ? 1 : 0;
    if (up[k] > 1.2) crown[o] = leaf[k] > ALIVE ? 1 : 2;
    else if (shaded(scan, a + c, b + r, dx, dz, slope)) dim[o] = 1;
  }
  // The scan is older than the photo or misses a twig here and there, so what lies within 3 m of a crown or a shadow isn't believed to be sunlit ground either.
  const wide = new Uint8Array(all), REACH = 3;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { let on = 0; for (let j = Math.max(0, r - REACH); j <= Math.min(h - 1, r + REACH) && !on; j++) for (let i = Math.max(0, c - REACH); i <= Math.min(w - 1, c + REACH); i++) if (dim[j * w + i] || crown[j * w + i]) { on = 1; break; } wide[r * w + c] = on; }
  const sunny = [new Float32Array(all), new Float32Array(all)], color = new Float32Array(all * 3), share = new Float32Array(all * 3), one = new Float32Array(all).fill(1);
  for (let o = 0; o < all; o++) { const k = (b + ((o / w) | 0)) * n + a + (o % w); for (let e = 0; e < 3; e++) color[o * 3 + e] = photo[k * 3 + e]; if (!wide[o]) sunny[green[o]][o] = 1; }
  const fill = [filled(color, sunny[0], w, h), filled(color, sunny[1], w, h)];
  // How much of the ground within some 15 m is known, and how much of that is green.
  const B = 16, W = Math.ceil(w / B), H = Math.ceil(h / B), known = new Float32Array(W * H), living = new Float32Array(W * H);
  for (let o = 0; o < all; o++) { const q = (((o / w) | 0) >> 4) * W + ((o % w) >> 4); if (sunny[1][o]) { known[q]++; living[q]++; } else if (sunny[0][o]) known[q]++; }
  const near = (list) => { const l = new Float32Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let t = 0; for (let y = Math.max(0, j - 1); y <= Math.min(H - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(W - 1, i + 1); x++) t += list[y * W + x]; l[j * W + i] = t; } return l; }, seenBy = near(known), livingBy = near(living);
  const around = (l, c, r) => { const x = Math.max(0, Math.min(W - 1.001, c / B - 0.5)), y = Math.max(0, Math.min(H - 1.001, r / B - 0.5)), i = x | 0, j = y | 0, u = x - i, v = y - j; return (l[j * W + i] * (1 - u) + l[j * W + i + 1] * u) * (1 - v) + (l[(j + 1) * W + i] * (1 - u) + l[(j + 1) * W + i + 1] * u) * v; };
  let changed = 0;
  for (let r = z0 - b; r < z1 - b; r++) for (let c = x0 - a; c < x1 - a; c++) {
    const o = r * w + c, k = (b + r) * n + a + c; if (!wide[o] || crown[o] === 2) continue;
    const seen = around(seenBy, c, r), open = seen / 2304; if (open < 0.10) continue;
    const kind = crown[o] === 1 ? (around(livingBy, c, r) > seen * 0.5 ? 1 : 0) : green[o], f = fill[kind], was = light(photo, k), lit = 0.3 * f[o * 3] + 0.59 * f[o * 3 + 1] + 0.11 * f[o * 3 + 2]; if (!(lit > 1)) continue;
    const t = (crown[o] === 1 ? 1 : 1 - (dim[o] ? smooth(0.78, 0.96, was / lit) : smooth(0.88, 1.0, was / lit))) * smooth(0.10, 0.28, open); if (t < 0.02) continue;
    // A little of the photo's own light and dark stays, or the patch would look wiped.
    const own = crown[o] === 1 ? 1 : Math.max(0.93, Math.min(1.07, 0.93 + 0.14 * smooth(0.25, 0.75, was / lit)));
    for (let e = 0; e < 3; e++) out[k * 3 + e] = Math.max(0, Math.min(255, photo[k * 3 + e] * (1 - t) + f[o * 3 + e] * own * t));
    changed++;
  }
  return changed;
}
export { light, shaded, wayTo };

/** The way to the sun at each spot. The photo is pieced together from several flights, so each square of 500 m takes the sun that fits it best among those found. */
export function sunsOf(scan, say = () => {}) {
  const S = scan.n / 4, found = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const s = sunOf(scan, [i * S, j * S, (i + 1) * S, (j + 1) * S], 7000); if (s.score > 7 && !found.some((q) => Math.abs(q.turn - s.turn) < 5 && Math.abs(q.rise - s.rise) < 5)) found.push(s); }
  say(`The sun of the photo: ${found.map((s) => `${s.turn}° from the north and ${s.rise}° high`).join("; ")}.`);
  const N = 16, C = scan.n / N, ways = found.map((s) => wayTo(s.turn, s.rise)), best = new Uint8Array(N * N), { up, photo, n } = scan;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const sums = ways.map(() => [0, 0, 0, 0]);
    for (let q = 0; q < 6000; q++) { const c = Math.floor((i + ((q * 0.61803) % 1)) * C), r = Math.floor((j + ((q * 0.7548777) % 1)) * C), k = r * n + c; if (up[k] > 0.4) continue; const l = light(photo, k); ways.forEach((v, m) => { const s = shaded(scan, c, r, ...v) ? 0 : 2; sums[m][s] += l; sums[m][s + 1]++; }); }
    const score = sums.map(([d, nd, l, nl]) => (nd > 40 ? (l / nl - d / nd) * Math.sqrt((nd / (nd + nl)) * (nl / (nd + nl))) : 0)); best[j * N + i] = score.indexOf(Math.max(...score));
  }
  return (c, r) => ways[best[Math.min(N - 1, (r / C) | 0) * N + Math.min(N - 1, (c / C) | 0)]];
}

/** The six pictures that a place opens with. Each covers so many meters to every side of its own middle, and has the size that the usual ones have. */
async function save(folder, { center, photos, photoSpots = {} }, half, { n, photo }, out) {
  const kx = METERS * Math.cos(center[0] * RAD), middle = (q) => (q ? [(q[1] - center[1]) * kx, (center[0] - q[0]) * METERS] : [0, 0]);
  for (const [name, reach, side, small, at] of [["near", photos[0], 2048, 1024, photoSpots.near], ["mid", photos[1], 2048, 1024, photoSpots.mid], ["far", photos[2], 3584, 2048, null]]) {
    const [mx, mz] = middle(at), lat = (z) => center[0] - z / METERS, lon = (x) => center[1] + x / kx, half2 = side / 2, own = new Uint8Array(side * side * 3);
    await Promise.all([0, 1, 2, 3].map(async (q) => {
      const c0 = (q % 2) * half2, r0 = (q >> 1) * half2, m = (reach * 2) / side, x0 = mx - reach + c0 * m, z0 = mz - reach + r0 * m;
      const p = await pixels(await wms({ LAYERS: "ORTHOIMAGERY.ORTHOPHOTOS", FORMAT: "image/jpeg", CRS: "EPSG:4326", BBOX: [lat(z0 + reach), lon(x0), lat(z0), lon(x0 + reach)].map((v) => v.toFixed(7)).join(","), WIDTH: half2, HEIGHT: half2 }));
      for (let r = 0; r < half2; r++) for (let c = 0; c < half2; c++) {
        // What was changed on the grid of 1 m, as a share of what was there, for this sharper or coarser picture.
        const fx = Math.max(0, Math.min(n - 1.001, x0 + (c + 0.5) * m + half - 0.5)), fz = Math.max(0, Math.min(n - 1.001, z0 + (r + 0.5) * m + half - 0.5)), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = ((r0 + r) * side + c0 + c) * 3, k = (j * n + i) * 3, d = n * 3;
        for (let e = 0; e < 3; e++) { const mixed = (l) => (l[k + e] * (1 - u) + l[k + 3 + e] * u) * (1 - v) + (l[k + d + e] * (1 - u) + l[k + d + 3 + e] * u) * v, a = mixed(photo), b = mixed(out), s = p[(r * half2 + c) * 3 + e], t = Math.min(1, Math.abs(b - a) / 24); own[o + e] = Math.max(0, Math.min(255, s * (1 - t) + b * t)); }
      }
    }));
    const picture = sharp(own, { raw: { width: side, height: side, channels: 3 } });
    writeFileSync(join(folder, `${name}.webp`), await picture.clone().webp({ quality: 74, effort: 6 }).toBuffer());
    writeFileSync(join(folder, `${name}-small.webp`), await picture.clone().resize(small, small).webp({ quality: 74, effort: 6 }).toBuffer());
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = process.argv[2], place = JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), half = Math.round(place.reach * 1.05);
  const scan = await scanOf(place.center, half, console.log), { n } = scan, suns = sunsOf(scan, console.log), out = new Uint8Array(scan.photo), S = 665;
  let changed = 0; for (let z = 0; z < n; z += S) for (let x = 0; x < n; x += S) changed += cleaned(scan, [x, z, Math.min(n, x + S), Math.min(n, z + S)], suns, out);
  await save(folder, place, half, scan, out);
  console.log(`Changed ${((changed / n / n) * 100).toFixed(1)}% of the ground.`);
}
