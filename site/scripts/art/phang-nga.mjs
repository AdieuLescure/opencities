// Two landmarks of Phang Nga Bay: Ko Tapu, the rock beside James Bond Island, and the mosque of Ko Panyi.
// Drawn by eye from openly licensed photos on Wikimedia Commons, so the details, the colors and most sizes are estimates. In meters, y up.
//   node site/scripts/art/phang-nga.mjs tapu tapu.glb      (or mosque)
import { writeFileSync } from "node:fs";
import { abs, clamp, cos, egg, hypot, join, lighten, max, mesh, min, noise, PI, sin } from "./sculpt.mjs";
import { along, glb, rect, round, shape } from "./tools.mjs";

const s = shape(), smooth = new Map();
/** Adds a sculpted part. `paint` picks a material for each triangle from its middle and its direction. */
async function part(paint, f, bounds, cell, error) {
  const raw = mesh(f, bounds, cell), light = await lighten({ ...raw, name: "part", color: Array.from({ length: raw.position.length / 3 }, () => [1, 1, 1]) }, error);
  for (let i = 0; i < light.index.length; i += 3) {
    const t = [0, 1, 2].map((k) => light.index[i + k] * 3), p = t.map((a) => light.position.slice(a, a + 3)), n = t.map((a) => light.normal.slice(a, a + 3)), mid = (list) => [0, 1, 2].map((k) => (list[0][k] + list[1][k] + list[2][k]) / 3);
    const m = paint(mid(p), mid(n));
    s.tri(m, ...p);
    if (!smooth.has(m)) smooth.set(m, []);
    smooth.get(m).push(...n.flat());
  }
}

async function tapu() {
  // 20 m tall and widest near the top. The sea has worn its foot to about half that width.
  const wide = [[-3, 3.3], [0, 3.15], [1, 3.25], [2.2, 3.7], [3.4, 4.3], [5, 4.75], [8, 5.15], [12, 5.5], [15.5, 5.75], [17.5, 5.5], [19, 4.7], [20, 3.4], [21, 2]];
  const rock = (x, y, z) => {
    const a = Math.atan2(z, x), r = hypot(x, z), cx = cos(a) * 3, cz = sin(a) * 3;
    // Upright ribs and grooves, deeper toward the top, and spikes along the crest.
    const rib = abs(noise(cx * 2.1, y * 0.09, cz * 2.1)) * 0.95 + abs(noise(cx * 4.7 + 9, y * 0.16, cz * 4.7)) * 0.4, lump = noise(x * 0.35, y * 0.28, z * 0.35) * 0.55 + noise(x * 1.3, y * 0.8, z * 1.3) * 0.2;
    const crest = 18.6 + 1.5 * noise(x * 0.8 + 4, 0.5, z * 0.8) + 1.1 * noise(x * 2.1, 3.5, z * 2.1) - 0.03 * r * r;
    const side = r - along(wide, y) * (1 + 0.09 * cos(2 * a + 0.6)) + rib * (0.6 + 0.02 * y) - lump - 0.35;
    // Stone drips hang from the overhang on the side toward the open water.
    let drips = 99;
    for (const [t, d, low, w] of [[0.5, 4.75, 2.1, 0.5], [0.72, 4.85, 2.6, 0.4], [0.3, 4.9, 2.8, 0.42], [0.95, 4.7, 3.0, 0.36], [2.9, 4.6, 2.8, 0.4], [-1.4, 4.6, 3.0, 0.36]]) { const u = hypot(x - d * cos(t), z - d * sin(t)); drips = min(drips, max(u - w * clamp((y - low) / 1.6), low - y, y - 5.4)); }
    return max(join(side, drips, 0.35), y - crest) * 0.6;
  };
  const stain = ([x, y, z], [, up]) => { const n = noise(x * 0.9, y * 0.12, z * 0.9), k = noise(x * 0.5 + 7, y * 0.3, z * 0.5); return y < 0.9 ? "stone #4f4a40" : n > 0.28 && y < 12 ? "stone #9a6f4c" : k > 0.3 || up > 0.55 ? "stone #6d6a62" : n < -0.35 ? "stone #8a8478" : "stone #5f5a51"; };
  await part(stain, rock, [-7.4, -2.5, -7.4, 7.4, 20.6, 7.4], 0.16, 0.035);
  // Bushes hold on to the crest and to ledges on the sides.
  const bush = [[-4.4, 17.4, 0.9, 1.1], [-2.2, 18.7, -2.2, 1.0], [3.6, 18.4, 1.4, 1.5], [4.6, 17.0, -1.4, 1.3], [1.4, 18.9, -3.2, 1.2], [0.4, 14.9, 5.1, 1.5], [1.3, 15.6, 5.2, 1.1], [-1.7, 16.4, 4.7, 1.4], [-0.6, 17.6, 4.4, 1.1], [4.9, 18.9, 2.6, 1.3], [-5.3, 16.2, 0.2, 0.9], [4.9, 15.4, -2.6, 1.1], [-3.2, 15.6, -4.2, 1.2], [2.2, 13.6, 4.9, 0.8], [5.0, 13.4, 1.0, 0.9], [0.6, 10.2, 5.2, 0.75], [-5.0, 13.6, -1.8, 0.9], [-1.2, 14.2, -5.0, 1.1], [2.8, 16.0, -4.4, 1.2], [-4.2, 10.0, -3.0, 0.6]];
  const leaves = (x, y, z) => { let d = 99; for (const [a, b, c, r] of bush) d = min(d, egg(x - a, y - b, z - c, r, r * 0.72, r)); return (d + 0.55 * noise(x * 1.9, y * 1.9, z * 1.9) + 0.2 * noise(x * 4.5, y * 4.5, z * 4.5)) * 0.7; };
  await part(([x, y, z], [, up]) => (up > 0.25 && noise(x, y, z) > -0.2 ? "plain #7d9a3c" : "plain #4f7030"), leaves, [-7, 8.5, -7, 7, 21, 7], 0.17, 0.05);
}

function mosque() {
  // A white hall about 22 m square, with an arcade and two towers on the side toward the village, and a round bay on each flank.
  const WHITE = "plain #eeebe2", GOLD = "gold #c99a34", PLUM = "stone #4a3440", RED = "stone #6e3330", GLASS = "glass #5b7480", SHADE = "plain #c9a468", MIRROR = "metal #9aa3a4", BASE = "stone #b9ab8f", W = 11, D = 10.8, P = 1.2, T = 8.6;
  s.box(BASE, 0, 0, 2 * W + 1, 2 * D + 1, -3, P);
  s.box(WHITE, 0, -1.4, 2 * W, 2 * D - 2.8, P, T);
  s.box(WHITE, 0, 0, 2 * W + 0.8, 2 * D + 0.8, T, T + 0.75); s.box(GOLD, 0, 0, 2 * W + 1, 2 * D + 1, T + 0.32, T + 0.52); s.box("concrete #cfc8b6", 0, 0, 2 * W, 2 * D, T + 0.75, T + 0.8);
  // A pointed or round-headed opening in a wall, as [across, up] points. `put` places them.
  const head = (w, y0, y1, tip = 0) => { const pts = [[-w, y0], [w, y0]]; for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI; pts.push([w * cos(a), y1 - w + w * sin(a) + tip * (1 - abs(cos(a)))]); } return pts; };
  const fill = (m, pts, put, o) => { const c = put(0, (pts[0][1] + pts.at(-1)[1]) / 2, o); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; s.tri(m, c, put(p[0], p[1], o), put(q[0], q[1], o)); }); };
  const window = (w, y0, y1, put, tip) => { fill(GOLD, head(w + 0.17, y0 - 0.17, y1 + 0.17, tip), put, 0.05); fill(GLASS, head(w, y0, y1, tip), put, 0.09); };
  const rail = (a, b, y) => { const n = Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 0.55); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; s.box(WHITE, x, z, 0.2, 0.2, y, y + 0.7); } s.bar(WHITE, [a[0], y + 0.8, a[1]], [b[0], y + 0.8, b[1]], 0.34, 0.2); };
  const C = [[-W, D], [W, D], [W, -D], [-W, -D]]; C.forEach((c, i) => rail(c, C[(i + 1) % 4], T + 0.75));
  // The arcade: columns covered in small mirrors, white arches edged in gold, and pointed doors behind.
  const n = 7, step = (2 * W) / n, front = (cx) => (u, y, o) => [cx + u, y, D + o];
  for (let i = 0; i <= n; i++) { const x = -W + i * step, k = clamp(x, -W + 0.35, W - 0.35); s.skin(MIRROR, [[P, 0.26], [6, 0.26]].map(([y, r]) => round(r, y, 10, k, D - 0.35))); s.skin(GOLD, [[6, 0.27], [6.15, 0.42], [6.35, 0.36]].map(([y, r]) => round(r, y, 10, k, D - 0.35))); }
  for (let i = 0; i < n; i++) {
    const put = front(-W + (i + 0.5) * step), r = step / 2 - 0.2, arc = Array.from({ length: 11 }, (_, k) => { const a = PI - (k / 10) * PI; return [r * cos(a), 6.3 + r * 0.85 * sin(a)]; });
    for (const o of [0, -0.6]) for (let k = 1; k < arc.length; k++) { const [a, b] = [arc[k - 1], arc[k]], q = [put(a[0], a[1], o), put(b[0], b[1], o), put(b[0], T, o), put(a[0], T, o)]; s.quad(WHITE, ...(o ? q.reverse() : q)); }
    for (let k = 1; k < arc.length; k++) { const [a, b] = [arc[k - 1], arc[k]]; s.quad(SHADE, put(b[0], b[1], 0), put(a[0], a[1], 0), put(a[0], a[1], -0.6), put(b[0], b[1], -0.6)); s.bar(GOLD, put(a[0], a[1], 0.03), put(b[0], b[1], 0.03), 0.16); }
    for (const k of [-1, 1]) s.quad(WHITE, ...[[k * r, 6.3], [k * step / 2, 6.3], [k * step / 2, T], [k * r, T]].map(([u, y]) => put(u, y, 0))[k > 0 ? "slice" : "reverse"]());
    window(1.05, P + 0.1, 4.6, (u, y, o) => [-W + (i + 0.5) * step + u, y, D - 2.8 + o], 0.55);
  }
  rail([-W, D - 0.3], [-step / 2, D - 0.3], P); rail([step / 2, D - 0.3], [W, D - 0.3], P);
  s.box(SHADE, 0, D - 1.4, 2 * W, 2.8, T - 0.15, T);
  for (let i = 0; i < 5; i++) s.box(BASE, 0, D + 0.7 + i * 0.32, step, 0.34, -3, P - (i + 1) * 0.22);
  // Tall gold-edged windows on the other sides, with a round bay in the middle of each flank.
  for (const k of [-1, 1]) {
    const put = (z) => (u, y, o) => [k * (W + o), y, z - k * u];
    for (const z of [-9.2, -7.7, -6.2, 4.4, 5.7, 7]) window(0.42, 2.4, 6.6, put(z));
    for (const z of [-10.5, -5.1, 3.4]) s.skin(MIRROR, [P, T].map((y) => round(0.24, y, 8, k * W, z)));
    const bay = (r, y) => Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 2 * PI; return [k * W * 0.9 + r * cos(a), y, -0.9 - r * sin(a)]; });
    s.skin(WHITE, [[P, 3.4], [T, 3.4]].map(([y, r]) => bay(r, y))); s.skin(GOLD, [[T + 0.3, 3.75], [T + 0.52, 3.75]].map(([y, r]) => bay(r, y))); s.skin(WHITE, [[T, 3.65], [T + 0.32, 3.65]].map(([y, r]) => bay(r, y)));
    for (let i = -2; i <= 2; i++) { const a = i * 0.42, c = cos(a), d = sin(a); window(0.45, 2.4, 6.6, (u, y, o) => [k * (W * 0.9 + (3.4 + o) * c - u * d), y, -0.9 - k * ((3.4 + o) * d + u * c)]); }
  }
  for (const x of [-9, -7.5, -6, 6, 7.5, 9, -2.2, -0.8, 0.8, 2.2]) window(0.42, 2.4, 6.6, (u, y, o) => [x - u, y, -D - o]);
  const dome = (x, z, y, r, squash = 1) => { s.skin(GOLD, [[0, 0.86], [0.12, 0.97], [0.3, 1.04], [0.5, 1], [0.7, 0.84], [0.86, 0.6], [0.97, 0.32], [1.06, 0.12], [1.22, 0.05], [1.4, 0.02]].map(([t, k]) => round(r * k, y + t * r * 1.15 * squash, 32, x, z))); const top = y + 1.4 * r * 1.15 * squash; for (let i = 0; i < 9; i++) { const a = 0.9 + (i / 9) * 4.5 + 0.45, b = a + 0.5; s.bar(GOLD, [x + 0.32 * sin(a), top + 0.3 - 0.32 * cos(a) * -1, z], [x + 0.32 * sin(b), top + 0.3 + 0.32 * cos(b), z], 0.08); } };
  // Two towers: a white square foot, a dark red cornice, two eight-sided storeys in dark tiles and a gold dome.
  for (const x of [-8.1, 8.1]) {
    const z = 7.9, oct = (r, y) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * 2 * PI; return [x + r * cos(a), y, z - r * sin(a)]; }), sq = (h, y) => rect(x, z, 2 * h, 2 * h, y);
    s.skin(WHITE, [sq(2.1, T + 0.7), sq(2.1, 12.4)]); s.skin(RED, [sq(2.1, 12.4), sq(2.75, 13.4)]); s.skin(WHITE, [sq(2.85, 13.4), sq(2.85, 13.75)], { base: true });
    for (let i = 0; i < 4; i++) { const a = (i * PI) / 2, put = (c) => (u, y, o) => { const p = c + u, q = 2.1 + o; return [x + p * cos(a) + q * sin(a), y, z + q * cos(a) - p * sin(a)]; }; for (const c of [-0.8, 0.8]) { const g = (w, y0, y1, m, o) => s.quad(m, ...[[-w, y0], [w, y0], [w, y1], [-w, y1]].map(([u, y]) => put(c)(u, y, o))); g(0.5, 9.9, 11.8, WHITE, 0.04); g(0.42, 10, 11.7, GLASS, 0.07); } }
    const R = [[-2.6, -2.6], [2.6, -2.6], [2.6, 2.6], [-2.6, 2.6]].map(([a, b]) => [x + a, z + b]); R.forEach((c, i) => rail(c, R[(i + 1) % 4], 13.75));
    for (const [r, y0, y1] of [[2.15, 13.75, 16.6], [1.95, 16.95, 19.5]]) {
      s.skin(PLUM, [oct(r, y0), oct(r, y1)]); s.skin(WHITE, [oct(r + 0.28, y1), oct(r + 0.34, y1 + 0.35)], { base: true });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI, q = r * cos(PI / 8), put = (u, y, o) => [x + (q + o) * sin(a) + u * cos(a), y, z + (q + o) * cos(a) - u * sin(a)]; fill(WHITE, head(0.5, y0 + 0.35, y1 - 0.4), put, 0.04); fill(GLASS, head(0.35, y0 + 0.5, y1 - 0.58), put, 0.08); }
    }
    dome(x, z, 19.85, 1.95, 0.85);
  }
  // The large dome in the middle, and two smaller ones at the back.
  s.skin(WHITE, [round(3.9, T + 0.75, 32, 0, -1.5), round(3.9, T + 2.1, 32, 0, -1.5)]); dome(0, -1.5, T + 2.1, 3.6, 0.85);
  for (const x of [-8, 8]) { s.box(WHITE, x, -7.8, 4.2, 4.2, T + 0.75, T + 1.5); dome(x, -7.8, T + 1.5, 1.75); }
  // The front faces the village, a little north of east.
  s.turn(180 - 82);
}

const [, , which = "tapu", file = `${which}.glb`] = process.argv;
await { tapu, mosque }[which]();
writeFileSync(file, glb({ sets: s.sets, normals: which === "tapu" ? smooth : undefined }));
let n = 0, h = -99; for (const p of s.sets.values()) { n += p.length / 9; for (let i = 1; i < p.length; i += 3) h = max(h, p[i]); }
console.log(`${file}: ${n} triangles, ${h.toFixed(2)} m tall`);
