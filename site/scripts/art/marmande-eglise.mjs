// Notre-Dame de Marmande and its cloister as detailed models: cut stone, pierced tracery, leaded glass, a deep portal and flying buttresses.
//   BY=your-github-username node site/scripts/art/marmande-eglise.mjs FOLDER
// Walls, roofs, choir and bell tower stand where IGN's laser scan (LiDAR HD) has them. Openings, moldings, the rose, pinnacles and colors follow openly licensed photos.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { east, foil, gothic, north, opening, riseOf, south, turnOnto, walls, west } from "./marmande-tools.mjs";
import { box, grow, lift, masonry, sides } from "./masonry.mjs";

const folder = process.argv[2], BY = process.env.BY;
if (!folder || !BY) { console.error("Name a folder for the models, and set BY to your GitHub username"); process.exit(1); }
const PLACE = fileURLToPath(new URL("../../../places/fr/marmande", import.meta.url)), AT = [44.49776, 0.16422], TURN = -32.5;
const { PI, cos, sin, sqrt, abs, round, hypot } = Math;
const STONE = "ashlar #c6b48c", OLD = "ashlar #a69a7e", PALE = "stone #d3c5a2", TRIM = "stone #bfb08c", LICHEN = "stone #8b826d", LIME = "stone #e0d4b8", TILE = "tile #8f6a55", SLATE = "slate #4f545b", GLASS = "glass #2c3238", LEAD = "lead #1f2124", DARK = "paint #201d1a", DOOR = "wood #7d2c26", HINGE = "wood #5e1f1b", IRON = "metal #3d3d3b", BEAM = "wood #5b4433";
const photo = (name) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(name.replaceAll(" ", "_"))}`;

/** A plain volume with four walls and a flat top. */
const mass = (k, m, u0, u1, v0, v1, y0, y1) => { for (const [f, a, b] of walls(u0, u1, v0, v1)) k.pane(m, f, a, b, y0, y1, 0); k.lid(m, box(u0, u1, v0, v1), y1); };
/** A roof with one slope over a box, `lows` high along its south, east, north and west corners: southwest, southeast, northeast, northwest. */
const slope = (k, m, u0, u1, v0, v1, [a, b, c, d], under = STONE) => { const q = [[u0, a, -v0], [u1, b, -v0], [u1, c, -v1], [u0, d, -v1]], low = q.map(([x, , z]) => [x, Math.min(a, b, c, d) - 0.2, z]); k.s.quad(m, ...q); q.forEach((p, i) => k.s.quad(under, low[i], low[(i + 1) % 4], q[(i + 1) % 4], p)); };

async function add(k, id, name, building, notes, plain = []) {
  turnOnto(k, AT, TURN);
  const file = join(folder, `${id}.glb`), old = join(PLACE, "buildings", `${building}.json`);
  writeFileSync(file, k.save());
  if (existsSync(old)) rmSync(old);
  await addLandmark(PLACE, file, { id, name, building, at: AT, by: BY, credit: "OpenStreetMap contributors; IGN, LiDAR HD surface model", source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0", notes: `Drawn in code by site/scripts/art/marmande-eglise.mjs. ${notes}`, ...plain }, console.log);
}

// ---------- The church ----------
// The nave runs from W to E and lies between S and N. The aisles reach out to SV and NV.
const [W, E, S, N] = [-24, 10, -0.7, 12.5], MID = (S + N) / 2, EAVES = 19.9, RIDGE = 22.3, NV = 17.7, SV = -5.3, BAYS = [-22.4, -16, -9.6, -3.2, 3.2, 9.4], mids = BAYS.slice(1).map((b, i) => (b + BAYS[i]) / 2);
{
  const k = masonry(), { s } = k, g = gothic(k), look = { side: PALE, stone: PALE, glass: GLASS, lead: LEAD };
  /** A stone frame around a pointed window. */
  const framed = (f, u, w, y0, spring) => { g.arch(TRIM, f, u, spring - 0.4, spring, [[w / 2 + 0.42, 0], [w / 2 + 0.42, 0.13], [w / 2 + 0.3, 0.16], [w / 2 + 0.24, 0.02]], { n: 16 }); g.arch(PALE, f, u, y0, spring, [[w / 2 + 0.16, 0.01], [w / 2 + 0.1, 0.05], [w / 2, 0.03], [w / 2, -0.1]], { n: 16 }); k.block(TRIM, f, u - w / 2 - 0.25, u + w / 2 + 0.25, y0 - 0.2, y0, 0, 0.18); };
  const band = (f, a, b, y, out = 0.2, m = TRIM) => k.mould(m, f, a, b, [[0, y - 0.28], [out * 0.5, y - 0.2], [out, y - 0.1], [out, y], [0, y + 0.1]]);

  // The nave's long walls, with a tall window in each bay.
  for (const [f, sign] of [[south(S), 1], [north(N), -1]]) {
    const a = sign > 0 ? W : -E, b = sign > 0 ? E : -W, us = mids.map((m) => m * sign);
    k.wall(STONE, f, a, b, 9, EAVES - 0.45, 0, us.map((u) => g.window(f, u, 3.5, 12.1, 15.8, { ...look, lights: 4 })));
    for (const u of us) framed(f, u, 3.5, 12.1, 15.8);
    k.mould(TRIM, f, a - 0.3, b + 0.3, [[0, EAVES - 0.75], [0.12, EAVES - 0.68], [0.16, EAVES - 0.5], [0.42, EAVES - 0.3], [0.5, EAVES - 0.12], [0, EAVES]]);
    // Low canal tiles, with their ends showing along the gutter.
    const half = MID - S + 0.55; s.quad(TILE, f.at(a + (sign > 0 ? 0.5 : -0.1), EAVES, 0.55), f.at(b + (sign > 0 ? 0.1 : -0.5), EAVES, 0.55), f.at(b + (sign > 0 ? 0.1 : -0.5), RIDGE, 0.55 - half), f.at(a + (sign > 0 ? 0.5 : -0.1), RIDGE, 0.55 - half));
    k.row(TILE, f, a + 0.6, b - 0.6, 0.42, 0.22, EAVES - 0.1, EAVES + 0.06, 0.4, 0.68);
  }
  s.bar(TILE, [W + 0.4, RIDGE + 0.04, -MID], [E, RIDGE + 0.04, -MID], 0.3, 0.18);
  k.pane(STONE, east(E), S, N, 9, EAVES, 0); k.slab(STONE, east(E), [[S, EAVES], [N, EAVES], [MID, RIDGE]], -0.4, 0);

  // ---- The west front ----
  const f = west(W), c = -MID, L = -N, R = -S, ROSE = 15.25, r0 = 3.15;
  k.wall(STONE, f, L, R, -1, 11.4, 0, [{ u0: c - 3.1, u1: c + 3.1, y0: 0, y1: 5 + riseOf(6.2), rise: riseOf(6.2), arch: true, deep: 0.05, open: true }]);
  k.wall(OLD, f, L, R, 11.4, EAVES - 0.4, 0, [{ u0: c - r0, u1: c + r0, y0: ROSE - r0, y1: ROSE + r0, deep: 0.02, fill: () => {
    // The wall around the round opening.
    const edge = (a) => { const q = Math.max(abs(cos(a)), abs(sin(a))); return [c + (r0 * cos(a)) / q, ROSE + (r0 * sin(a)) / q]; }, ring = (a) => [c + r0 * cos(a), ROSE + r0 * sin(a)];
    for (let i = 0; i < 64; i++) { const a = (i / 64) * 2 * PI, b = ((i + 1) / 64) * 2 * PI; s.quad(OLD, f.at(...ring(a), 0), f.at(...edge(a), 0), f.at(...edge(b), 0), f.at(...ring(b), 0)); }
    k.hoop(TRIM, f, [c, ROSE], [[r0 + 0.38, 0], [r0 + 0.36, 0.12], [r0 + 0.2, 0.18], [r0 + 0.1, 0.06], [r0, 0.04], [r0 - 0.03, -0.18], [r0 - 0.12, -0.22], [r0 - 0.16, -0.6]], 64);
    k.hoop(GLASS, f, [c, ROSE], [[r0 - 0.1, -0.6], [0, -0.6]], 48);
    // The rose: petals around a middle with six lobes, then small trefoils, and round windows out to the rim.
    const at = (r, a) => [c + r * cos(a), ROSE + r * sin(a)], holes = [foil(c, ROSE, 0.5, 6, PI / 2, 5)];
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * 2 * PI, turn = ([x, y]) => [c + x * cos(a) - y * sin(a), ROSE + x * sin(a) + y * cos(a)];
      holes.push([[0.78, -0.05], [1.3, -0.17], [1.5, -0.2], [1.64, -0.12], [1.7, 0], [1.64, 0.12], [1.5, 0.2], [1.3, 0.17], [0.78, 0.05]].map(turn));
      const b = (i / 12) * 2 * PI; holes.push(foil(...at(1.86, b), 0.23, 3, b)); holes.push(foil(...at(2.14, a), 0.25, 4, a + PI / 4));
      for (const e of [-1, 1]) holes.push(foil(...at(2.62, a + (e * PI) / 24), 0.29, 4, a + PI / 4));
    }
    g.plate(PALE, f, Array.from({ length: 64 }, (_, i) => at(r0 - 0.12, (i / 64) * 2 * PI)), holes, -0.56, -0.34);
    k.hoop(PALE, f, [c, ROSE], [[0.74, -0.34], [0.7, -0.24], [0.58, -0.24], [0.54, -0.34]], 32); k.hoop(PALE, f, [c, ROSE], [[2.98, -0.34], [2.95, -0.24], [2.9, -0.34]], 64);
    // Each petal lies in a pointed arch of its own.
    for (let i = 0; i < 12; i++) for (const e of [-1, 1]) { const a = (i / 12) * 2 * PI, pts = Array.from({ length: 6 }, (_, j) => at(0.74 + 2.2 * (j / 5), a + e * (PI / 12) * (j / 5) ** 1.7)); for (let j = 0; j < 5; j++) s.bar(PALE, f.at(...pts[j], -0.32), f.at(...pts[j + 1], -0.32), 0.075, 0.12); }
  } }]);
  // Six rings of molding lead into the portal, each set deeper than the last.
  const orders = [[3.1, 0]]; for (let i = 0; i < 6; i++) { const [r, d] = orders.at(-1); orders.push([r, d - 0.09], [r - 0.05, d - 0.15], [r - 0.11, d - 0.11], [r - 0.17, d - 0.15], [r - 0.215, d - 0.22]); }
  g.arch(PALE, f, c, 0, 5, orders, { n: 22 });
  const [ri, di] = orders.at(-1); k.block(TRIM, f, c - 3.25, c - ri, -0.2, 0.25, di, 0.1); k.block(TRIM, f, c + ri, c + 3.25, -0.2, 0.25, di, 0.1);
  g.arch(TRIM, f, c, 4.9, 5, [[3.62, 0], [3.62, 0.2], [3.44, 0.3], [3.3, 0.2], [3.1, 0.05], [3.1, 0]], { n: 22 });
  for (let i = 1; i < 22; i++) { if (i === 11) continue; const q = opening(c, 7.3, 5, 5, riseOf(7.3), 22)[24 - i]; if (q) k.block(TRIM, f, q[0] - 0.09, q[0] + 0.09, q[1] - 0.08, q[1] + 0.12, 0, 0.26); }
  k.square(TRIM, W - 0.12, MID, [[0.12, 10.6], [0.16, 10.9], [0.05, 11.0], [0.18, 11.15], [0.02, 11.35]]);
  // The field over the doors, with a row of small arches and the statue on the middle post.
  k.slab(PALE, f, opening(c, ri * 2, 4.55, 5, riseOf(ri * 2), 18), di - 0.1, di);
  { const each = (ri * 2 - 0.3) / 9, x0 = c - ri + 0.15; g.plate(PALE, f, [[x0, 4.75], [x0 + each * 9, 4.75], [x0 + each * 9, 6.35], [x0, 6.35]], [0, 1, 2, 3, 5, 6, 7, 8].map((i) => opening(x0 + each * (i + 0.5), each * 0.72, 4.85, 5.75, each * 0.55, 6)), di, di + 0.16); k.block(TRIM, f, x0 - 0.05, x0 + each * 9 + 0.05, 6.35, 6.48, di, di + 0.24); k.row(TRIM, f, x0, x0 + each * 9, each, 0.12, 6.48, 6.75, di, di + 0.2); }
  k.block(TRIM, f, c - ri, c + ri, 4.4, 4.62, di, di + 0.2); k.block(PALE, f, c - 0.17, c + 0.17, 0, 4.5, di, di + 0.34); k.turned(TRIM, W - di - 0.32, MID, [[0.22, 4.35], [0.26, 4.6], [0.2, 4.62], [0.19, 4.8], [0.17, 5.3], [0.2, 5.65], [0.12, 5.88], [0.07, 5.95], [0.11, 6.08], [0.1, 6.2], [0.02, 6.28]], 10); k.turned(TRIM, W - di - 0.2, MID, [[0.3, 6.45], [0.3, 6.7], [0.02, 7.3]], 6);
  for (const e of [-1, 1]) {
    const a = e < 0 ? c - ri : c + 0.17, b = e < 0 ? c - 0.17 : c + ri; k.pane(HINGE, f, a, b, 0, 4.45, di + 0.02);
    for (let u = a + 0.03; u < b - 0.1; u += 0.19) k.block(DOOR, f, u, Math.min(b, u + 0.17), 0.05, 4.4, di + 0.02, di + 0.07); for (const y of [0.35, 2.2, 3.7]) k.block(HINGE, f, a, b, y, y + 0.14, di + 0.07, di + 0.1);
  }
  // Two buttresses, ledges, the cornice and the gable set back behind it.
  for (const v of [S + 1.1, N - 0.9]) {
    k.slab(STONE, south(v), [[W + 0.02, -1], [W - 1.55, -1], [W - 1.55, 4.7], [W - 1.42, 4.95], [W - 1.42, 11.2], [W + 0.02, 11.2]], -0.95, 0.95); k.slab(OLD, south(v), [[W + 0.02, 11.2], [W - 1.42, 11.2], [W - 1.42, 11.5], [W - 1.12, 11.8], [W - 1.12, 16.7], [W + 0.02, 18.5]], -0.86, 0.86);
    const q = west(W - 1.42); k.block(TRIM, q, -v - 1.02, -v + 1.02, 11.12, 11.4, -1.42, 0.12); k.block(TRIM, q, -v - 1.02, -v + 1.02, 4.62, 4.8, -1.42, 0.2); k.block(TRIM, q, -v - 1.02, -v + 1.02, -1, 0.5, -1.42, 0.22); k.block(LICHEN, west(W - 1.12), -v - 0.95, -v + 0.95, 16.6, 16.8, -0.4, 0.1);
  }
  band(f, L, R, 11.45, 0.42); k.row(TRIM, f, L + 2, R - 2.2, 0.42, 0.2, 10.95, 11.2, 0, 0.2); k.block(TRIM, f, L, -N + 0.0 + 0.001, 0, 0.1, 0, 0.01);
  k.mould(TRIM, f, L - 0.35, R + 0.35, [[0, EAVES - 0.7], [0.1, EAVES - 0.62], [0.14, EAVES - 0.42], [0.4, EAVES - 0.25], [0.5, EAVES - 0.05], [-0.4, EAVES + 0.05]]);
  k.slab(LICHEN, f, [[L - 0.15, EAVES], [R + 0.15, EAVES], [R + 0.15, EAVES + 0.35], [c, RIDGE + 0.5], [L - 0.15, EAVES + 0.35]], -0.95, -0.35);
  for (const e of [-1, 1]) k.slab(TRIM, f, e < 0 ? [[L - 0.3, EAVES + 0.3], [L - 0.1, EAVES + 0.24], [c, RIDGE + 0.42], [c, RIDGE + 0.62]] : [[R + 0.1, EAVES + 0.24], [R + 0.3, EAVES + 0.3], [c, RIDGE + 0.62], [c, RIDGE + 0.42]], -1.05, -0.22);
  k.block(OLD, f, c - 0.45, c + 0.45, EAVES + 0.9, EAVES + 1.8, -0.4, -0.3); k.square(TRIM, W + 0.65, MID, [[0.28, RIDGE + 0.45], [0.28, RIDGE + 0.8], [0.14, RIDGE + 1.05], [0.14, RIDGE + 1.25]]);
  k.slab(LICHEN, f, [[c - 0.1, RIDGE + 1.2], [c + 0.1, RIDGE + 1.2], [c + 0.09, RIDGE + 1.85], [c + 0.5, RIDGE + 1.8], [c + 0.5, RIDGE + 2.1], [c + 0.09, RIDGE + 2.06], [c + 0.14, RIDGE + 2.55], [c - 0.14, RIDGE + 2.55], [c - 0.09, RIDGE + 2.06], [c - 0.5, RIDGE + 2.1], [c - 0.5, RIDGE + 1.8], [c - 0.09, RIDGE + 1.85]], -0.73, -0.55);
  // The stair tower beside the front.
  { const [x, v] = [W + 0.6, S - 1], ring = (r, y) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * 2 * PI; return [x + r * cos(a), y, -(v + r * sin(a))]; });
    s.skin(STONE, [ring(1.95, -1), ring(1.95, 4.7), ring(1.8, 4.95), ring(1.8, 11.2)], { cap: false }); s.skin(TRIM, [ring(1.8, 11.15), ring(1.98, 11.25), ring(1.98, 11.42), ring(1.6, 11.7)], { cap: false }); s.skin(OLD, [ring(1.6, 11.7), ring(1.6, 22.1)], { cap: false }); s.skin(TRIM, [ring(1.6, 22.05), ring(1.85, 22.25), ring(1.85, 22.45)], { cap: true }); s.skin(LICHEN, [ring(1.8, 22.45), ring(0.12, 26.4)]); k.turned(LICHEN, x, v, [[0.1, 26.3], [0.22, 26.5], [0.08, 26.65], [0.05, 27.2]], 8); s.bar(IRON, [x, 27.05, -v - 0.3], [x, 27.05, -v + 0.3], 0.07);
    for (const y of [3, 7.2, 13.8, 18.6]) for (const q of [west(x - (y > 11.5 ? 1.48 : 1.8)), south(v - (y > 11.5 ? 1.48 : 1.8))]) { const u = q.at(0, 0)[2] === 0 ? -v : x; k.pane(DARK, q, u - 0.07, u + 0.07, y, y + 1.3, 0.02); } }

  // ---- The aisles ----
  // The north one has a terrace with a stone railing.
  const rail = (q, a, b, y) => { k.block(TRIM, q, a, b, y, y + 0.16, -0.36, 0.05); k.block(TRIM, q, a, b, y + 0.9, y + 1.08, -0.38, 0.07); const n = Math.max(1, round((b - a) / 0.42)), w = (b - a) / n; for (let i = 0; i < n; i++) { const u = a + w * (i + 0.5); k.block(PALE, q, u - 0.07, u + 0.07, y + 0.16, y + 0.9, -0.24, -0.06); k.block(PALE, q, u - 0.11, u + 0.11, y + 0.42, y + 0.6, -0.28, -0.02); } };
  { const q = north(NV), a = -9.2, b = 24, p = west(W), us = mids.map((m) => -m);
    k.wall(STONE, q, a, b, -1, 10.2, 0, us.map((u, i) => g.window(q, u, i ? 1.7 : 2.3, 3, i ? 6.2 : 6.9, { ...look, lights: i ? 2 : 3 }))); us.forEach((u, i) => framed(q, u, i ? 1.7 : 2.3, 3, i ? 6.2 : 6.9));
    k.wall(STONE, p, -NV, -N, -1, 10.2, 0, [g.window(p, -15.1, 1.8, 3.2, 6.5, { ...look, lights: 3 })]); framed(p, -15.1, 1.8, 3.2, 6.5);
    k.lid("stone #8f8876", box(W, 9.2, N, NV), 10.2); for (const [w, u0, u1] of [[q, a, b], [p, -NV, -N]]) { band(w, u0, u1, 10.25, 0.34); k.row(TRIM, w, u0 + 0.2, u1 - 0.2, 0.5, 0.24, 9.72, 9.98, 0, 0.18); band(w, u0, u1, 2.4, 0.14); k.block(TRIM, w, u0, u1, -1, 0.7, 0, 0.14); rail(w, u0, u1, 10.35); } }
  mass(k, STONE, -25.4, -23, 16.6, 18.8, -1, 10); mass(k, STONE, -23, -21.8, 17.5, 18.8, -1, 10); k.ledge(TRIM, box(-25.4, -21.9, 16.6, 18.8), [[0, 9.9], [0.2, 10.05], [0.2, 10.3], [-0.6, 10.6]]); k.ledge(TRIM, box(-25.4, -23, 16.6, 18.8), [[0, 4.5], [0.15, 4.6], [0.15, 4.75], [0, 4.9]]);
  // The south one leans on the cloister, under tiles.
  { const q = south(SV); k.wall(STONE, q, -25, 10.8, -1, 9.8, 0, mids.map((u) => g.window(q, u, 1.4, 7.4, 8.3, { ...look, lights: 1, deep: 0.3 }))); k.pane(STONE, west(-25), -S, -SV, -1, 9.8, 0); k.pane(STONE, east(10.8), SV, S, -1, 9.8, 0); slope(k, TILE, -25.2, 11, SV - 0.4, S, [9.75, 9.75, 11.35, 11.35]); k.mould(TRIM, q, -25, 10.8, [[0, 9.2], [0.1, 9.28], [0.1, 9.42], [0.3, 9.6], [0.36, 9.74], [0, 9.78]]); k.row(TRIM, q, -25, 10.8, 0.45, 0.2, 9.0, 9.22, 0, 0.16); }

  // Buttresses that rise over the aisles. Each carries an arch to the nave and a pinnacle.
  const flying = (u, edge, sign, far) => {
    const at = (o, y) => [edge + sign * o, y];
    g.fin(STONE, u, 0.58, [[far - 0.05, -1], [far + 1.55, -1], [far + 1.55, 4.6], [far + 1.4, 4.85], [far + 1.4, 9.9], [far + 0.95, 10.7], [far - 0.05, 10.7]].map((q) => at(...q)));
    g.fin(STONE, u, 0.5, [[far - 0.85, 9.6], [far + 0.95, 9.6], [far + 0.95, 14.4], [far + 0.65, 14.9], [far + 0.65, 16.1], [far - 0.85, 16.1]].map((q) => at(...q))); g.fin(TRIM, u, 0.6, [[far - 0.98, 16.05], [far + 0.8, 16.05], [far + 0.8, 16.22], [far - 0.1, 16.95], [far - 0.98, 16.22]].map((q) => at(...q)));
    g.fin(TRIM, u, 0.62, [[far + 0.85, 14.3], [far + 1.08, 14.3], [far + 1.08, 14.45], [far + 0.6, 15.05]].map((q) => at(...q))); g.fin(TRIM, u, 0.68, [[far + 1.3, 9.75], [far + 1.55, 9.75], [far + 1.55, 9.92], [far + 0.9, 10.85]].map((q) => at(...q)));
    // The pinnacle, with small gables on its four sides.
    const v = edge + sign * (far - 0.1); k.square(OLD, u, v, [[0.42, 16.4], [0.42, 17.5], [0.52, 17.56], [0.46, 17.7], [0.34, 17.95], [0.04, 19.6]]); k.turned(LICHEN, u, v, [[0.05, 19.5], [0.15, 19.65], [0.05, 19.78], [0.02, 20]], 6);
    for (const [q, m] of [[south(v - 0.43), u], [north(v + 0.43), -u], [east(u + 0.43), v], [west(u - 0.43), -v]]) k.slab(TRIM, q, [[m - 0.42, 17.45], [m + 0.42, 17.45], [m, 18.35]], -0.1, 0.08);
    for (let i = 1; i < 5; i++) { const y = 17.9 + i * 0.33, r = 0.36 * (1 - i / 5.3); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) s.box(LICHEN, u + a * r, -(v + b * r), 0.11, 0.11, y, y + 0.12); }
    // The arch to the nave.
    const span = far - 0.75, top = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [span * t, 17.7 - 2.1 * t]; }), low = Array.from({ length: 13 }, (_, i) => { const t = 1 - i / 12; return [span * t, 16.7 - 0.5 * t - 2.3 * t ** 2.4]; });
    g.fin(STONE, u, 0.3, [...top, ...low].map((q) => at(...q))); g.fin(TRIM, u, 0.38, [...top, ...[...top].reverse().map(([o, y]) => [o, y + 0.16])].map((q) => at(...q)));
  };
  for (const u of BAYS.slice(1, 5)) flying(u, N, 1, NV - N);
  for (const u of BAYS.slice(1)) flying(u, S, -1, S - SV);

  // ---- The bell tower ----
  { const T = [8.9, 15.5, 11.1, 18.6], tu = (T[0] + T[1]) / 2, tv = (T[2] + T[3]) / 2, TOP = 27.6, plan = box(...T), dial = k.addPicture(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><circle cx="128" cy="128" r="128" fill="#f2efe6"/>${Array.from({ length: 12 }, (_, i) => `<text x="128" y="48" transform="rotate(${i * 30} 128 128)" text-anchor="middle" font-family="DejaVu Serif, serif" font-weight="bold" font-size="27" fill="#1b1c1e">${["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"][i]}</text>`).join("")}<g stroke="#141518" stroke-linecap="round"><line x1="128" y1="128" x2="72" y2="112" stroke-width="10"/><line x1="128" y1="128" x2="128" y2="212" stroke-width="7"/></g></svg>`)).png().toBuffer(), "paint", true);
    walls(...T).forEach(([q, a, b], i) => {
      const m = (a + b) / 2, half = (b - a) / 2;
      k.wall(STONE, q, a, b, -1, 19.5, 0, i === 1 ? [] : [{ u0: m - 0.35, u1: m + 0.35, y0: 13, y1: 14.6, deep: 0.4, side: TRIM, fill: (h, d) => k.pane(DARK, q, h.u0, h.u1, h.y0, h.y1, d) }]);
      k.wall(PALE, q, a, b, 19.5, TOP, 0, [{ u0: m - 0.8, u1: m + 0.8, y0: 21, y1: 25.8, arch: true, deep: 0.6, side: TRIM, fill: (h, d) => { k.slab(DARK, q, opening(m, 1.6, 21, 25, 0.8, 14), d - 0.02, d); for (let y = 21.2; y < 25.5; y += 0.42) { const w = y < 25 ? 0.8 : sqrt(Math.max(0, 0.64 - (y - 25) ** 2)); s.quad(BEAM, q.at(m - w, y + 0.28, d + 0.05), q.at(m + w, y + 0.28, d + 0.05), q.at(m + w, y, d + 0.42), q.at(m - w, y, d + 0.42)); } } }]);
      g.arch(TRIM, q, m, 21, 25, [[1.08, 0], [1.08, 0.12], [0.8, 0.12], [0.8, 0]], { pointed: false, n: 16 }); k.block(TRIM, q, m - 0.18, m + 0.18, 25.7, 26.3, 0, 0.2); k.block(TRIM, q, m - 1.2, m + 1.2, 20.8, 21, 0, 0.22);
      for (const u of [m - half + 0.5, m + half - 0.5]) { k.block(PALE, q, u - 0.42, u + 0.42, 19.9, 26.5, 0, 0.16); k.block(TRIM, q, u - 0.5, u + 0.5, 26.5, 26.75, 0, 0.24); k.block(TRIM, q, u - 0.5, u + 0.5, 19.7, 20, 0, 0.24); k.block(STONE, q, u - 0.5, u + 0.5, -1, 9.6, 0, 0.3); }
      if (i > 1) { k.hoop(TRIM, q, [m, 18], [[1, 0], [1, 0.14], [0.84, 0.18], [0.82, 0.08]], 32); k.picture(dial, q, [m, 18], 0.1, Array.from({ length: 32 }, (_, j) => [0.84 * cos((j / 32) * 2 * PI), 0.84 * sin((j / 32) * 2 * PI)]), [1.68, 1.68]); }
    });
    for (const y of [9.6, 19.4]) k.ledge(TRIM, plan, [[0, y - 0.15], [0.12, y - 0.08], [0.24, y + 0.05], [0.24, y + 0.2], [0, y + 0.34]]); k.ledge(TRIM, plan, [[0, 1], [0.12, 0.9], [0.12, -1]].reverse());
    k.ledge(TRIM, plan, [[0, 26.75], [0.12, 26.85], [0.14, 27.2], [0.4, 27.45], [0.52, 27.6], [0.52, 27.85], [0.1, 28]]);
    // The dome: a square with cut corners that curves in to a small flat top.
    const [hu, hv] = [(T[1] - T[0]) / 2 + 0.3, (T[3] - T[2]) / 2 + 0.3], ring = (t) => { const q = 0.74 + 0.08 * t, e = sqrt(Math.max(0, 1 - (t * 0.97) ** 2.5)) * (t < 0.12 ? 1.03 - t * 0.25 : 1), a = hu * e, b = hv * e, y = 27.9 + t * 4.3; return [[a, -b * q], [a, b * q], [a * q, b], [-a * q, b], [-a, b * q], [-a, -b * q], [-a * q, -b], [a * q, -b]].map(([x, v]) => [tu + x, y, -(tv + v)]); }, rings = [0, 0.1, 0.25, 0.4, 0.55, 0.68, 0.79, 0.88, 0.95, 1].map(ring);
    s.skin(SLATE, rings); for (let i = 0; i < 8; i++) for (let j = 1; j + 1 < rings.length; j++) s.bar("lead #6d7175", rings[j][i], rings[j + 1][i], 0.1, 0.07);
    k.turned("lead #6d7175", tu, tv, [[0.3, 32], [0.16, 32.3], [0.2, 32.5], [0.05, 32.7]], 8); s.bar(IRON, [tu, 32.5, -tv], [tu, 35, -tv], 0.07); s.bar(IRON, [tu - 0.55, 33.8, -tv], [tu + 0.55, 33.8, -tv], 0.07); k.slab(IRON, south(tv), [[tu - 0.3, 35], [tu + 0.12, 34.95], [tu + 0.3, 35.1], [tu + 0.2, 35.3], [tu, 35.16], [tu - 0.3, 35.36]], -0.02, 0.02); }

  // ---- The choir ----
  { const apse = [[10, -1.2], [19.5, -1.2], [23.2, 1.8], [24.2, 5], [23.2, 8.4], [19.5, 11.2], [10, 11.2]], H = 13.6;
    sides(apse).forEach((q, i) => { if (i === 6) return; const L = q.long / 2, us = i === 0 || i === 5 ? [-2.6, 2.6] : [0]; k.wall(STONE, q, -L, L, -1, H, 0, us.map((u) => g.window(q, u, 1.6, 6, 10, { ...look, lights: 2 }))); for (const u of us) framed(q, u, 1.6, 6, 10); k.block(TRIM, q, -L, L, 5.2, 5.4, 0, 0.14); });
    k.ledge(TRIM, apse, [[0, H - 0.5], [0.12, H - 0.42], [0.14, H - 0.25], [0.4, H - 0.08], [0.45, H + 0.1], [0, H + 0.18]]);
    s.skin(TILE, [lift(grow(apse, 0.6), H + 0.12), lift(apse.map(([u, v]) => [u > 10 ? 10 + (u - 10) * 0.55 : 10, 5 + (v - 5) * 0.02]), 16.4)], { cap: true });
    for (const i of [1, 2, 3, 4, 5]) { const [u, v] = apse[i], l = hypot(u - 16, v - 5), dx = (u - 16) / l, dy = (v - 5) / l, q = { at: (o, y, d = 0) => [u + dx * o - dy * d, y, -(v + dy * o + dx * d)] }; k.slab(STONE, q, [[-0.4, -1], [1.5, -1], [1.5, 5], [1.3, 5.3], [1.3, 9], [-0.4, 11.4]], -0.45, 0.45); k.slab(TRIM, q, [[1.42, 9.02], [1.42, 8.85], [1.2, 8.85], [-0.1, 10.9], [-0.1, 11.2]], -0.52, 0.52); }
    for (const [u0, u1, v0, v1, y, more] of [[15.5, 21, 11.2, 18.3, 9.7, [10.7, 10.7, 9.7, 9.7]], [10.8, 20, -7, -1.2, 6.8, [6.8, 6.8, 7.5, 7.5]]]) { for (const [q, a, b] of walls(u0, u1, v0, v1)) { const m = (a + b) / 2; k.wall(STONE, q, a, b, -1, y, 0, [g.window(q, m, 1.1, 2.6, 4.2, { ...look, lights: 1, deep: 0.35 })]); framed(q, m, 1.1, 2.6, 4.2); } slope(k, TILE, u0 - 0.4, u1 + 0.4, v0 - 0.4, v1 + 0.4, more); } }

  // ---- The houses around the cloister ----
  const windows = (q, a, b, y0, y1, pitch = 3.2) => { const n = Math.max(1, round((b - a) / pitch)), w = (b - a) / n; return Array.from({ length: n }, (_, i) => { const u = a + w * (i + 0.5); return { u0: u - 0.5, u1: u + 0.5, y0, y1, deep: 0.25, side: TRIM, fill: (h, d) => { k.pane(GLASS, q, h.u0, h.u1, y0, y1, d); k.block("paint #d9d4c6", q, u - 0.04, u + 0.04, y0, y1, d, d + 0.06); for (const y of [y0, (y0 + y1) / 2, y1 - 0.06]) k.block("paint #d9d4c6", q, h.u0, h.u1, y, y + 0.06, d, d + 0.06); } }; }); };
  for (const [u0, u1, v0, v1, H, floors] of [[-27.2, -22, -20, SV, 5.5, [[1, 3]]], [18, 25.6, -26, -7, 9.6, [[1, 3], [4.6, 6.6]]]]) for (const [q, a, b] of walls(u0, u1, v0, v1)) { k.wall(LIME, q, a, b, -1, H, 0, floors.flatMap(([a0, b0]) => windows(q, a, b, a0, b0))); k.block(TRIM, q, a, b, H - 0.25, H, 0, 0.2); }
  { for (const [q, a, b, half] of [[west(-27.2), 5.3, 20, 2.6], [east(-22), -20, -5.3, 2.6]]) s.quad(TILE, q.at(a, 5.5, 0.4), q.at(b, 5.5, 0.4), q.at(b, 6.7, -half), q.at(a, 6.7, -half)); for (const q of [south(-20), north(SV)]) k.slab(LIME, q, q.at(0, 0)[2] > 10 ? [[-27.2, 5.5], [-22, 5.5], [-24.6, 6.65]] : [[22, 5.5], [27.2, 5.5], [24.6, 6.65]], -0.2, 0); }
  slope(k, TILE, 17.8, 26, -26.4, -6.6, [11.2, 9.55, 9.55, 11.2], LIME); { const p = [[16, -30], [18, -30], [18, -7], [14, -7]]; sides(p).forEach((q) => k.pane(LIME, q, -q.long / 2, q.long / 2, -1, 6.9, 0)); s.quad(TILE, [15.7, 6.9, 30.3], [18.1, 9.4, 30.3], [18.1, 9.4, 6.8], [13.6, 6.9, 6.8]); for (const [x, z] of [[16, 30], [14, 7]]) s.tri(LIME, [x, 6.9, z], [18, 6.9, z], [18, 9.3, z]); }

  await add(k, "eglise-notre-dame", "Église Notre-Dame", "w155591116", `The walls, roofs, choir and bell tower stand where IGN's laser scan (LiDAR HD, Licence Ouverte 2.0) has them. The scan misses the stair tower, pinnacles and crosses, so their heights are estimated from photos, like the rose, the windows, the portal, the buttresses and the colors. Photos on Wikimedia Commons: ${photo("Marmande Église Notre-Dame 01.jpg")}, ${photo("Marmande - Église Notre-Dame - Façade occidentale -1.JPG")}. The choir's windows are a guess.`);
}

// ---------- The cloister ----------
{
  const k = masonry(), { s } = k, g = gothic(k), [CW, CE, CV] = [-22, 11.2, -13.3], WHITE = "stone #ddd3ba";
  /** A row of round arches on slim columns, on a low wall. */
  const arcade = (f, a, b) => {
    const n = round((b - a) / 1.75), w = (b - a) / n, spring = 2.95;
    k.block(LIME, f, a, b, -0.6, 0.8, -0.42, 0); k.block(WHITE, f, a, b, 0.8, 0.92, -0.48, 0.06);
    k.wall(WHITE, f, a, b, spring, 4.55, 0, Array.from({ length: n }, (_, i) => ({ u0: a + w * i + 0.13, u1: a + w * (i + 1) - 0.13, y0: spring, y1: spring + w / 2 - 0.13, arch: true, open: true, deep: 0.42 }))); k.pane(LIME, f, a, b, spring + w / 2 - 0.13, 4.55, -0.42);
    for (let i = 0; i < n; i++) { const u = a + w * (i + 0.5); g.arch(WHITE, f, u, spring, spring, [[w / 2 - 0.02, 0], [w / 2 - 0.02, 0.05], [w / 2 - 0.13, 0.05], [w / 2 - 0.13, 0]], { pointed: false, legs: false, n: 12 }); }
    for (let i = 0; i <= n; i++) { const [x, , z] = f.at(a + w * i, 0, -0.21); k.square(WHITE, x, -z, [[0.2, 0.92], [0.2, 1.06]]); k.turned(WHITE, x, -z, [[0.19, 1.06], [0.13, 1.2], [0.115, 2.5], [0.14, 2.54], [0.13, 2.62], [0.21, 2.8]], 8); k.square(WHITE, x, -z, [[0.22, 2.8], [0.22, 2.95]]); }
    k.row(BEAM, f, a, b, 0.55, 0.12, 4.5, 4.66, -0.2, 0.5);
  };
  const f = south(CV), mid = (CW + CE) / 2;
  arcade(f, CW, mid - 1.75); arcade(f, mid + 1.75, CE);
  // The way through the middle, between two stout posts.
  for (const e of [-1, 1]) { k.block(STONE, f, mid + (e < 0 ? -1.75 : 1.15), mid + (e < 0 ? -1.15 : 1.75), -0.6, 4.55, -0.6, 0.45); k.block(TRIM, f, mid + (e < 0 ? -1.85 : 1.05), mid + (e < 0 ? -1.05 : 1.85), 3.2, 3.4, -0.6, 0.55); } k.wall(WHITE, f, mid - 1.15, mid + 1.15, 3, 4.55, 0, [{ u0: mid - 1.15, u1: mid + 1.15, y0: 3, y1: 3.9, rise: 0.9, arch: true, open: true, deep: 0.45 }]);
  k.lid("stone #a99f8a", box(CW, 14, CV, SV), 0.06); k.block("stone #a99f8a", f, CW, CE, -0.6, 0.06, 0, 0.02); k.pane(LIME, west(CW), -SV, -CV, -0.6, 4.6, 0); k.pane(LIME, north(SV - 0.02), -14, 22, -0.6, 5.5, -0.02);
  s.quad(TILE, f.at(CW, 4.62, 0.65), f.at(CE, 4.62, 0.65), f.at(CE, 7.25, -8), f.at(CW, 7.25, -8)); for (let u = CW + 0.3; u < CE; u += 0.62) s.bar(BEAM, f.at(u, 4.5, 0), f.at(u, 7.05, -8), 0.1, 0.14); k.row(TILE, f, CW, CE, 0.42, 0.22, 4.55, 4.7, 0.5, 0.76); k.slab(LIME, west(CW), [[-SV, 4.6], [-CV, 4.6], [-SV, 7.2]], -0.1, 0);
  // The east side, whose roof falls to the garden too.
  { const q = west(CE), a = -CV + 0.1, b = 19.3; arcade(q, a, b); s.quad(TILE, q.at(a - 0.6, 4.62, 0.65), q.at(b, 4.62, 0.65), q.at(b, 6.7, -4.7), q.at(a - 0.6, 6.7, -3.6)); k.lid("stone #a99f8a", [[CE, -19.3], [15.9, -18.6], [14, -7], [CE, -7]], 0.06); k.pane(LIME, { at: (t, y) => [15.9 - 1.9 * t, y, 18.6 - 11.6 * t] }, 0, 1, -0.6, 6.7, 0); k.pane(LIME, south(-19.2), CE, 15.8, -0.6, 4.6, 0); k.slab(LIME, south(-19.2), [[CE, 4.6], [15.8, 4.6], [15.8, 6.6]], -0.1, 0); k.row(TILE, q, a, b, 0.42, 0.22, 4.55, 4.7, 0.5, 0.76); }
  await add(k, "cloitre-notre-dame", "Cloître de l'église Notre-Dame", "w155591508", `The roof was measured in IGN's laser scan (LiDAR HD, Licence Ouverte 2.0). The columns, arches and colors are estimated from a photo on Wikimedia Commons: ${photo("Notre-Dame de Marmande church from the church gardens - Église Notre-Dame de Marmande prise depuis les jardins de l’église.jpg")}`);
}
