// Nottingham's Council House on the Old Market Square: the portico, the arches at its foot, the lead dome with its clocks, and the two stone lions.
// The outline comes from OpenStreetMap, the height of the roofs from the Environment Agency's laser scan, and the 61 m of the dome from the published height. Everything else is drawn after openly licensed photos.
// Run with: node site/scripts/art/nottingham-council-house.mjs places/gb/nottingham
import { grow, lift, sides } from "./masonry.mjs";
import { ngon } from "./gothic.mjs";
import { kit, put, ringOf } from "./nottingham-kit.mjs";

const { PI, cos, sin, round, floor, max, min } = Math, k = kit(), [folder] = process.argv.slice(2);
const W = "ashlar #c2bba9", S = "stone #cfc8b7", DARK = "stone #a39c8b", LEAD = "lead #7b8085", GLASS = "glass #333b42", BAR = "paint #2c3130", SHADE = "stone #6f6a60", BRONZE = "metal #4c4638";
const PLAN = [[-52.2, -22.5], [33.1, -20.9], [32.5, -6], [27.5, -6.1], [26.2, 20.4], [-20, 18.2], [-53.5, 15.7]], all = sides(PLAN), BASE = 5.6, EAVES = 17.8, TOP = 21.2;
const glazed = (f, u, w, y0, y1, o = {}) => k.hole(f, u, w, y0, y1, { glass: GLASS, bar: BAR, cross: 2, ...o });

// The long sides: arches with shops below, three rows of windows, and flat pillars between them.
all.forEach((f, i) => {
  if (i === 6) return;
  const plain = i >= 1 && i <= 3, L = f.long / 2;
  if (plain) { k.wall(W, f, -L, L, -2, 20, 0); return; }
  const n = round((f.long - 3) / 4.4), part = (f.long - 3) / n, holes = [];
  for (let j = 0; j < n; j++) {
    const u = (j - (n - 1) / 2) * part;
    holes.push(glazed(f, u, 3, 0, 4.4, { arch: true, deep: 0.6, cross: 1 }), glazed(f, u, 1.7, 6.8, 9.6), glazed(f, u, 1.7, 10.6, 13), glazed(f, u, 1.5, 14.3, 16, { cross: 1 }));
    k.frame(S, f, u, 1.7, 6.8, 9.6, 0.25, 0.14); k.block(S, f, u - 1.2, u + 1.2, 9.9, 10.15, 0, 0.3);
  }
  for (let j = 0; j <= n; j++) { const u = (j - n / 2) * part; k.block(S, f, u - 0.45, u + 0.45, BASE + 0.3, 15.9, 0, 0.22); }
  k.wall(W, f, -L, L, -2, EAVES, 0, holes);
  k.block(S, f, -L, L, BASE - 0.35, BASE + 0.1, 0, 0.35);
});
// The front to the square.
{
  const f = all[6], L = f.long / 2, P = 13.7, IN = -2.8, STEP = 3.5, holes = [];
  for (const u of [-16.6, -10.5, -7, -3.5, 0, 3.5, 7, 10.5, 16.6]) { holes.push({ u0: u - 1.05, u1: u + 1.05, y0: 0, y1: 3.9, deep: 1.6, arch: true, side: DARK, fill: (h, e) => k.pane("paint #24211d", f, h.u0, h.u1, 0, 3.9, e) }); k.block(S, f, u - 0.25, u + 0.25, 3.85, 4.5, 0, 0.22); }
  k.wall(W, f, -L, L, -2, BASE, 0, holes);
  for (let y = 0.9; y < 5; y += 0.7) for (const [a, b] of [[-L, -18], [-15.2, -12], [12, 15.2], [18, L]]) k.block(DARK, f, a, b, y, y + 0.05, 0, 0.03);
  k.mould(S, f, -L, L, [[0, 5], [0.35, 5.2], [0.45, 5.55], [0, 5.6]]);
  for (const e of [-1, 1]) {
    const [a, b] = e < 0 ? [-L, -P] : [P, L], c = (a + b) / 2;
    k.wall(W, f, a, b, BASE, EAVES - 2.4, 0); k.frame(S, f, c, 2.6, 7.2, 13.8, 0.3, 0.16); k.block(DARK, f, c - 1.3, c + 1.3, 7.2, 13.8, 0, 0.04);
    for (const u of [a + 0.55, b - 0.55]) k.block(S, f, u - 0.5, u + 0.5, BASE, EAVES - 2.4, 0, 0.22);
    // The walls at both ends of the open porch.
    k.s.quad(W, ...(e < 0 ? [f.at(-P, BASE, 0), f.at(-P, BASE, IN), f.at(-P, 15.4, IN), f.at(-P, 15.4, 0)] : [f.at(P, BASE, IN), f.at(P, BASE, 0), f.at(P, 15.4, 0), f.at(P, 15.4, IN)]));
  }
  const back = [];
  for (let j = 0; j < 7; j++) { const u = (j - 3) * STEP; back.push(glazed(f, u, 1.7, 5.9, 8.2, { deep: 0.3, cross: 1 }), glazed(f, u, 1.7, 9.1, 11.3, { deep: 0.3, cross: 1 }), glazed(f, u, 1.7, 13, 14.9, { deep: 0.3, cross: 1 })); k.block(DARK, f, u - 1.1, u + 1.1, 11.7, 12.6, IN, IN + 0.12); }
  k.wall(W, f, -P, P, BASE, 15.4, IN, back);
  k.s.quad(S, f.at(-P, BASE, 0), f.at(P, BASE, 0), f.at(P, BASE, IN), f.at(-P, BASE, IN)); k.s.quad(SHADE, f.at(-P, 15.4, IN), f.at(P, 15.4, IN), f.at(P, 15.4, 0), f.at(-P, 15.4, 0));
  for (let j = 0; j < 8; j++) { const u = (j - 3.5) * STEP; k.column(S, f, u, BASE + 0.05, 15.4, 0.62, -0.75, 16); k.block(S, f, u - 0.95, u + 0.95, 14.75, 15.15, -1.35, -0.1); k.block(S, f, u - 0.85, u + 0.85, 15.12, 15.4, -1.5, 0.05); }
  k.block(S, f, -P, P, BASE + 0.05, BASE + 0.75, -0.25, 0.02);
  k.block(S, f, -L, L, 15.4, 17.2, -0.1, 0.12); k.mould(S, f, -L, L, [[0.12, 17.1], [0.7, 17.35], [0.8, EAVES], [-0.5, EAVES + 0.05]]);
  // The gable with its row of figures, which are only suggested.
  k.slab(DARK, f, [[-14.4, EAVES], [14.4, EAVES], [0, 20.9]], -3.2, 0.05);
  for (const e of [-1, 1]) k.slab(S, f, e < 0 ? [[-15.2, EAVES], [-13.9, EAVES], [0, 20.75], [0, 21.4]] : [[15.2, EAVES], [0, 21.4], [0, 20.75], [13.9, EAVES]], -3.2, 0.75);
  for (let j = 0; j < 21; j++) { const u = (j - 10) * 1.05, tall = (1 - Math.abs(u) / 14.4) * 2.5; if (tall > 0.7) { const [x, , z] = f.at(u, 0, 0.28); k.turned(S, x, -z, [[0.34, EAVES + 0.05], [0.3, EAVES + tall * 0.55], [0.36, EAVES + tall * 0.7], [0.14, EAVES + tall * 0.76], [0.2, EAVES + tall * 0.85], [0.1, EAVES + tall * 0.95]], 7); } }
  // Two lions lie on blocks in front of the building.
  for (const u of [-14.2, 14.2]) {
    const at = (a, y, d) => f.at(u + a, y, 3.6 + d), ring = (y, d, w, h) => [[-w, y - h], [w, y - h], [w * 1.05, y + h * 0.3], [w * 0.6, y + h], [-w * 0.6, y + h], [-w * 1.05, y + h * 0.3]].map(([a, b]) => at(a, b, d));
    k.block(DARK, f, u - 1, u + 1, -0.5, 1.5, 1.6, 6.2); k.block(S, f, u - 1.1, u + 1.1, 1.4, 1.62, 1.5, 6.3);
    k.s.skin(S, [ring(2.15, -1.8, 0.45, 0.4), ring(2.35, -1.1, 0.68, 0.7), ring(2.35, 0, 0.6, 0.65), ring(2.7, 0.9, 0.72, 0.95), ring(3.2, 1.25, 0.72, 0.85), ring(3.3, 1.75, 0.45, 0.5), ring(3.15, 2.05, 0.28, 0.3)], { base: true });
    for (const e of [-1, 1]) k.block(S, f, u + e * 0.5 - 0.2, u + e * 0.5 + 0.2, 1.62, 2.05, 4.4, 6);
  }
}
// The roof behind a low wall, with the glass roof of the arcade in it.
k.ledge(S, PLAN, [[0, EAVES - 0.8], [0.3, EAVES - 0.7], [0.75, EAVES - 0.2], [0.75, EAVES], [0, EAVES + 0.05]]);
{
  const inner = grow(PLAN, -1.6); inner[5] = [-20, 16.6]; inner[6] = [-49, 14.4]; inner[0] = [-48.4, -20.8];
  k.s.skin(W, [lift(inner, EAVES), lift(inner, TOP)], { cap: false }); k.ledge(S, inner, [[0, TOP - 0.5], [0.25, TOP - 0.4], [0.25, TOP], [-0.4, TOP]]); k.lid(LEAD, grow(PLAN, -0.2), EAVES + 0.02); k.lid(LEAD, inner, TOP - 0.3);
  const q = (x, y, h) => [x, h, -y], G = "slate #7e929c";
  for (const [x0, x1, y0, y1] of [[1, 26, -3.5, 6.5], [-33, -20, -8.5, 8.5]]) { const c = (y0 + y1) / 2, h0 = TOP - 0.1, h1 = TOP + 1.3; k.s.quad(G, q(x0, y0, h0), q(x1, y0, h0), q(x1, c, h1), q(x0, c, h1)); k.s.quad(G, q(x1, y1, h0), q(x0, y1, h0), q(x0, c, h1), q(x1, c, h1)); k.s.tri(S, q(x0, y1, h0), q(x0, y0, h0), q(x0, c, h1)); k.s.tri(S, q(x1, y0, h0), q(x1, y1, h0), q(x1, c, h1)); }
}
// The tower: a square with cut corners and great arched windows, a ring of columns, and the dome.
{
  const C = [-9.5, -0.6], at = (list) => list.map(([x, y]) => [x + C[0], y + C[1]]), H = 8.6, cut = 3, square = at([[-H + cut, -H], [H - cut, -H], [H, -H + cut], [H, H - cut], [H - cut, H], [-H + cut, H], [-H, H - cut], [-H, -H + cut]]);
  sides(square).forEach((f, i) => {
    const L = f.long / 2, wide = i % 2 === 0;
    k.wall(W, f, -L, L, TOP - 0.5, 33, 0, wide ? [glazed(f, 0, 7, 24, 31.3, { arch: true, deep: 0.7, lights: 3, cross: 4 })] : []);
    if (wide) k.hoop(S, f, [0, 27.8], [[4.1, 0], [4.1, 0.2], [3.5, 0.2], [3.5, 0]], 24, 0, 0.5);
    else { const [x, , z] = f.at(0, 0, -1.1); k.block(S, f, -1.4, 1.4, 34.2, 35.2, -2.4, 0.2); k.turned(S, x, -z, [[1, 35.2], [0.95, 36.3], [0.6, 36.9], [0.62, 37.9], [0.25, 38.2], [0.32, 38.6], [0.1, 38.95]], 9); for (const e of [-1, 1]) { const [a, , b] = f.at(e * 1.1, 0, -1); k.turned(S, a, -b, [[0.5, 35], [0.45, 36.1], [0.2, 36.5], [0.24, 36.9], [0.1, 37.1]], 7); } }
  });
  k.ledge(S, square, [[0, 32.4], [0.2, 32.5], [0.55, 33], [0.55, 33.4], [0, 33.5], [0, 34.3], [-0.5, 34.35]]); k.lid(LEAD, grow(square, -0.4), 34.3);
  const ring = (r, y, n = 40) => ringOf(r, n).map(([a, b]) => [C[0] + a, y, -(C[1] + b)]), N = 20;
  k.s.skin(S, [ring(8.5, 34.2), ring(8.5, 35.1)]); k.s.skin(W, [ring(6.5, 35), ring(6.5, 42.6)], { cap: false });
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * 2 * PI; k.turned(S, C[0] + 7.9 * cos(a), C[1] + 7.9 * sin(a), [[0.58, 35.1], [0.58, 35.35], [0.44, 35.55], [0.38, 41.9], [0.6, 42.15], [0.6, 42.5]], 9);
    const b = (i / N) * 2 * PI, p = (r, w, y) => { const c = b + w / r; return [C[0] + r * cos(c), y, -(C[1] + r * sin(c))]; }; k.s.quad(GLASS, p(6.56, -0.6, 36.2), p(6.56, 0.6, 36.2), p(6.56, 0.6, 41.2), p(6.56, -0.6, 41.2));
  }
  k.s.skin(S, [ring(8.5, 42.5), ring(8.5, 43.4), ring(9, 43.7), ring(9, 44.1), ring(7.9, 44.25), ring(7.9, 46.4), ring(8.2, 46.6), ring(8.2, 46.9), ring(7.4, 47)]);
  const dome = Array.from({ length: 10 }, (_, i) => { const a = (i / 9) * 0.45 * PI; return [7.4 * cos(a), 47 + 6.4 * sin(a)]; });
  k.s.skin(LEAD, dome.map(([r, y]) => ring(r, y)));
  // Rolls of lead run up the dome.
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * PI; for (let j = 0; j + 1 < dome.length; j++) { const p = ([r, y]) => [C[0] + (r + 0.04) * cos(a), y + 0.04, -(C[1] + (r + 0.04) * sin(a))]; k.s.bar("lead #64696e", p(dome[j]), p(dome[j + 1]), 0.13); } }
  // A clock looks each way from the foot of the dome.
  sides(at([[-7.6, -7.6], [7.6, -7.6], [7.6, 7.6], [-7.6, 7.6]])).forEach((f) => {
    k.block(S, f, -1.8, 1.8, 45.2, 46.9, -2.4, 0.15); k.slab(S, f, Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 2 * PI; return [1.65 * cos(a), 47.4 + 1.65 * sin(a)]; }).slice(0, 24), -2.6, 0.2);
    k.slab("lamp #efe6cd", f, ringOf(1.3).map(([a, b]) => [a, 47.4 + b]), 0.1, 0.24);
    k.hoop(BRONZE, f, [0, 47.4], [[1.42, 0.2], [1.42, 0.34], [1.28, 0.34], [1.28, 0.2]], 24);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * PI, c = cos(a), e = sin(a); k.s.bar("paint #26241f", f.at(c * 0.98, 47.4 + e * 0.98, 0.27), f.at(c * 1.2, 47.4 + e * 1.2, 0.27), 0.09, 0.03); }
    for (const [turn, long] of [[0.33, 0.75], [-0.42, 1.08]]) k.s.bar("paint #26241f", f.at(0, 47.4, 0.29), f.at(cos(PI / 2 - turn * 2 * PI) * long, 47.4 + sin(PI / 2 - turn * 2 * PI) * long, 0.29), 0.1, 0.03);
  });
  const spun = (m, list, n = 16) => k.turned(m, ...C, list, n);
  spun(LEAD, [[2.6, 52.9], [2.2, 53.6], [1.9, 53.7]]);
  for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 2 * PI; k.turned(S, C[0] + 1.5 * cos(a), C[1] + 1.5 * sin(a), [[0.24, 53.6], [0.18, 53.9], [0.17, 56], [0.26, 56.2]], 7); }
  spun(SHADE, [[1.15, 53.6], [1.15, 56.2]]); spun(LEAD, [[1.9, 56.1], [1.95, 56.4], [1.3, 56.7], [1, 57.5], [0.45, 58.2], [0.4, 58.7], [0.62, 59], [0.4, 59.35], [0.2, 59.8], [0.34, 60.15], [0.12, 60.5], [0.02, 61]]);
}
console.log(round(k.count()), "triangles");
await put(folder, k.save(), {
  id: "council-house", name: "Council House", building: "w67187268", at: [52.95344, -1.14842], source: "https://www.openstreetmap.org/way/67187268", credit: "OpenStreetMap contributors, with heights from the Environment Agency's LIDAR Composite",
  notes: "Drawn in code by site/scripts/art/nottingham-council-house.mjs. The outline is OpenStreetMap's, and the height of the roof is the laser scan's. The front, the dome, the lions and the colors are drawn after openly licensed photos on Geograph, so their sizes are estimates.",
});
