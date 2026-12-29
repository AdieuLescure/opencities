// Marmande's town hall as a detailed model: render between corners of cut stone, a middle with three arches under a pediment, and louvered shutters.
//   BY=your-github-username node site/scripts/art/marmande-mairie.mjs FOLDER
// Walls and roofs stand where IGN's laser scan (LiDAR HD) and aerial photo have them. Openings, moldings and colors follow an openly licensed photo.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { gothic, north, opening, turnOnto, walls } from "./marmande-tools.mjs";
import { box, masonry } from "./masonry.mjs";

const folder = process.argv[2], BY = process.env.BY;
if (!folder || !BY) { console.error("Name a folder for the model, and set BY to your GitHub username"); process.exit(1); }
const PLACE = fileURLToPath(new URL("../../../places/fr/marmande", import.meta.url)), AT = [44.49905, 0.16619];
const RENDER = "stone #ddd0b6", CUT = "ashlar #d0bd96", TRIM = "stone #d3c3a0", TILE = "tile #9a7460", GLASS = "glass #2f353a", WHITE = "paint #e6e3da", GRAY = "paint #d3d2ca", DOOR = "wood #5f2a20", DARK = "paint #232120", IRON = "metal #b9b8b0";
const k = masonry(), { s } = k, g = gothic(k);
// The front with the garden looks north here. The middle stands out half a meter.
const [U0, U1, V0, V1, C0, C1, OUT, EAVES, RIDGE] = [-21.05, 15.4, -3.93, 7.97, -8.1, 2.3, 8.45, 8.8, 11.1], MID = (V0 + V1) / 2;

/** A window with two casements in a stone frame. Its shutters are `closed`, `open` or left out. */
function casement(f, u, w, y0, y1, shutters) {
  k.block(TRIM, f, u - w / 2 - 0.2, u - w / 2, y0, y1, 0, 0.07); k.block(TRIM, f, u + w / 2, u + w / 2 + 0.2, y0, y1, 0, 0.07); k.block(TRIM, f, u - w / 2 - 0.2, u + w / 2 + 0.2, y1, y1 + 0.24, 0, 0.07); k.block(TRIM, f, u - w / 2 - 0.3, u + w / 2 + 0.3, y1 + 0.24, y1 + 0.36, 0, 0.18); k.block(TRIM, f, u - w / 2 - 0.26, u + w / 2 + 0.26, y0 - 0.16, y0, 0, 0.16);
  const leaf = (a, b, d) => { k.block(GRAY, f, a, b, y0 + 0.03, y1 - 0.03, d, d + 0.035); for (const y of [y0 + 0.03, (y0 + y1) / 2 - 0.05, y1 - 0.13]) k.block(WHITE, f, a, b, y, y + 0.1, d + 0.035, d + 0.055); for (const q of [a, b - 0.08]) k.block(WHITE, f, q, q + 0.08, y0 + 0.03, y1 - 0.03, d + 0.035, d + 0.055); for (let y = y0 + 0.2; y < y1 - 0.2; y += 0.11) if (Math.abs(y - (y0 + y1) / 2) > 0.09) s.quad(WHITE, f.at(a + 0.08, y, d + 0.05), f.at(b - 0.08, y, d + 0.05), f.at(b - 0.08, y + 0.08, d + 0.036), f.at(a + 0.08, y + 0.08, d + 0.036)); };
  if (shutters === "open") for (const e of [-1, 1]) leaf(...(e < 0 ? [u - w - 0.12, u - w / 2 - 0.12] : [u + w / 2 + 0.12, u + w + 0.12]), 0.08);
  return { u0: u - w / 2, u1: u + w / 2, y0, y1, deep: 0.24, side: TRIM, fill: (_, d) => {
    if (shutters === "closed") { leaf(u - w / 2, u - 0.01, d + 0.1); leaf(u + 0.01, u + w / 2, d + 0.1); return; }
    k.pane(GLASS, f, u - w / 2, u + w / 2, y0, y1, d); for (const [a, b] of [[u - w / 2, u - w / 2 + 0.07], [u - 0.06, u + 0.06], [u + w / 2 - 0.07, u + w / 2]]) k.block(WHITE, f, a, b, y0, y1, d, d + 0.06); for (let i = 0; i < 4; i++) { const y = y0 + ((y1 - y0 - 0.06) * i) / 3; k.block(WHITE, f, u - w / 2, u + w / 2, y, y + 0.055, d, d + 0.05); }
  } };
}
/** A door with a glass pane behind bars and a small window over it. */
function door(f, u) {
  const [w, y0, y1] = [1.15, 0.25, 3.7]; for (const e of [-1, 1]) k.block(TRIM, f, u + e * (w / 2 + 0.12) - 0.12, u + e * (w / 2 + 0.12) + 0.12, y0, y1, 0, 0.09); k.block(TRIM, f, u - w / 2 - 0.24, u + w / 2 + 0.24, y1, y1 + 0.26, 0, 0.09); k.block(TRIM, f, u - w / 2 - 0.36, u + w / 2 + 0.36, y1 + 0.26, y1 + 0.4, 0, 0.24); k.block(TRIM, f, u - w / 2 - 0.3, u + w / 2 + 0.3, -0.6, 0.25, 0, 0.35);
  return { u0: u - w / 2, u1: u + w / 2, y0, y1, deep: 0.3, side: TRIM, fill: (h, d) => { k.pane(DOOR, f, h.u0, h.u1, y0, y1, d); k.pane(GLASS, f, u - 0.42, u + 0.42, 2.95, 3.55, d + 0.02); k.pane(GLASS, f, u - 0.34, u + 0.34, 1.35, 2.5, d + 0.02); for (let i = -2; i < 3; i++) k.block(WHITE, f, u + i * 0.13 - 0.012, u + i * 0.13 + 0.012, 1.35, 2.5, d + 0.03, d + 0.055); for (const y of [1.65, 1.95, 2.25]) k.block(WHITE, f, u - 0.34, u + 0.34, y - 0.012, y + 0.012, d + 0.03, d + 0.055); k.block(DOOR, f, u - 0.36, u + 0.36, 0.45, 1.1, d, d + 0.05); k.block(DOOR, f, h.u0, h.u1, 2.68, 2.85, d, d + 0.09); } };
}
/** One of the three arches: a door in the middle, windows with an iron fan beside it. */
function arch(f, u, way) {
  const w = 1.6, y0 = way ? 0.25 : 1, spring = 2.95; g.arch(TRIM, f, u, y0, spring, [[w / 2 + 0.3, 0], [w / 2 + 0.3, 0.08], [w / 2 + 0.06, 0.1], [w / 2, 0.06], [w / 2, 0]], { pointed: false, n: 18 }); k.block(TRIM, f, u - 0.15, u + 0.15, spring + w / 2 - 0.02, spring + w / 2 + 0.42, 0, 0.16); if (!way) k.block(TRIM, f, u - w / 2 - 0.3, u + w / 2 + 0.3, 0.84, 1, 0, 0.16); else k.block(TRIM, f, u - 1.1, u + 1.1, -0.6, 0.25, 0, 0.45);
  return { u0: u - w / 2, u1: u + w / 2, y0, y1: spring + w / 2, arch: true, deep: 0.36, side: TRIM, fill: (_, d) => {
    k.slab(GLASS, f, opening(u, w, y0, spring, w / 2, 16), d - 0.02, d); const m = way ? DOOR : WHITE; k.block(m, f, u - w / 2, u + w / 2, spring - 0.06, spring + 0.08, d, d + 0.09);
    if (way) for (const e of [-1, 1]) { const a = e < 0 ? u - w / 2 : u + 0.01, b = e < 0 ? u - 0.01 : u + w / 2; k.block(DOOR, f, a, b, y0, spring - 0.06, d, d + 0.05); k.block(GLASS, f, a + 0.17, b - 0.17, 1.5, 2.65, d + 0.05, d + 0.055); k.block(DOOR, f, a + 0.14, b - 0.14, 0.45, 1.25, d + 0.05, d + 0.085); }
    else { for (const a of [u - w / 2, u - 0.045, u + w / 2 - 0.09]) k.block(WHITE, f, a, a + 0.09, y0, spring, d, d + 0.06); for (let x = u - w / 2 + 0.16; x < u + w / 2; x += 0.16) k.block(IRON, f, x - 0.012, x + 0.012, y0, spring, d + 0.18, d + 0.205); for (const y of [1.3, 1.95, 2.6]) k.block(IRON, f, u - w / 2, u + w / 2, y, y + 0.03, d + 0.175, d + 0.21); }
    for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI; s.bar(IRON, f.at(u + 0.2 * Math.cos(a), spring + 0.08 + 0.2 * Math.sin(a), d + 0.12), f.at(u + (w / 2 - 0.03) * Math.cos(a), spring + (w / 2 - 0.03) * Math.sin(a), d + 0.12), 0.025, 0.025); } for (const r of [0.2, 0.5]) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI, b = ((i + 1) / 12) * Math.PI; s.bar(IRON, f.at(u + r * Math.cos(a), spring + 0.06 + r * Math.sin(a), d + 0.12), f.at(u + r * Math.cos(b), spring + 0.06 + r * Math.sin(b), d + 0.12), 0.025, 0.025); }
  } };
}
/** Corner stones, long and short in turn. `e` is the side of the wall they start from. */
const corner = (f, u, e, y1 = 8.1) => { for (let i = 0, y = 0.9; y < y1 - 0.1; i++, y += 0.36) { const w = i % 2 ? 0.42 : 0.62, h = Math.min(y + 0.335, y1); k.block(CUT, f, e > 0 ? u : u - w, e > 0 ? u + w : u, y, h, 0, 0.05); } };
/** What runs along a whole wall: the base of cut stone, the bands between the floors and the cornice. */
const bands = (f, a, b) => {
  k.block(CUT, f, a, b, -0.8, 0.8, 0, 0.08); k.block(TRIM, f, a, b, 0.8, 0.92, 0, 0.13); k.block(TRIM, f, a, b, 4.4, 4.62, 0, 0.1); k.block(TRIM, f, a, b, 5.08, 5.24, 0, 0.12);
  k.mould(TRIM, f, a, b, [[0, 8], [0.06, 8.04], [0.06, 8.3], [0.12, 8.36], [0.16, 8.48], [0.38, 8.58], [0.42, 8.72], [0.42, EAVES], [0, EAVES]]);
};

const m = -(C0 + C1) / 2, sides = [7.3, 11.3, 15.4], F = north(V1), M = north(OUT);
walls(U0, U1, V0, V1).forEach(([f, a, b], i) => {
  if (i === 2) for (const [x0, x1, e] of [[a, -C1, -1], [-C0, b, 1]]) k.wall(RENDER, f, x0, x1, -0.8, 8.1, 0, sides.flatMap((o, j) => { const u = m + e * o; return [j === 1 ? door(f, u) : casement(f, u, 1.25, 1.15, 3.75, "closed"), casement(f, u, 1.1, 5.24, 7.45, "open")]; }));
  else { const n = i === 0 ? 9 : 3, w = (b - a) / n, wing = i === 1; k.wall(RENDER, f, a, b, -0.8, 8.1, 0, Array.from({ length: n }, (_, j) => a + w * (j + 0.5)).flatMap((u) => [...(wing && u < 1.8 ? [] : [casement(f, u, 1.2, 1.15, 3.75, i === 0 ? "" : "closed")]), casement(f, u, 1.1, 5.24, 7.45, "open")])); }
  bands(f, a, b); corner(f, a, 1); corner(f, b, -1); k.pane(RENDER, f, a, b, 8.1, EAVES, -0.01);
  if (i === 2) for (const o of [sides[0], sides[2]]) for (const e of [-1, 1]) { const u = m + e * o; k.block(WHITE, f, u - 0.62, u + 0.62, 0.05, 0.68, 0.08, 0.11); for (const q of [-0.35, 0, 0.35]) k.slab(DARK, f, [[u + q - 0.06, 0.36], [u + q, 0.2], [u + q + 0.06, 0.36], [u + q, 0.52]], 0.11, 0.115); }
});
// The middle, all in cut stone, under its pediment.
k.wall(CUT, M, -C1, -C0, -0.8, 8.1, 0, [-3.1, 0, 3.1].flatMap((o) => [arch(M, m + o, !o), casement(M, m + o, 1.1, 5.24, 7.45, "open")])); bands(M, -C1, -C0); corner(M, -C1, 1); corner(M, -C0, -1); k.pane(CUT, M, -C1, -C0, 8.1, EAVES, -0.01);
for (const [f, a, b] of [walls(C0, C1, V1, OUT)[1], walls(C0, C1, V1, OUT)[3]]) { k.pane(CUT, f, a, b, -0.8, EAVES, 0); k.block(TRIM, f, a, b, 8.3, EAVES, 0, 0.35); }
{ const half = (C1 - C0) / 2, top = 10.75; k.slab(CUT, M, [[m - half, EAVES], [m + half, EAVES], [m, top]], -0.3, 0); for (const e of [-1, 1]) { const q = [[m + e * (half + 0.45), EAVES], [m + e * (half + 0.45), EAVES + 0.22], [m, top + 0.32], [m, top + 0.06]]; k.slab(TRIM, M, e > 0 ? q : [...q].reverse(), -0.3, 0.42); }
  k.hoop(TRIM, M, [m, 9.55], [[0.42, 0], [0.42, 0.08], [0.32, 0.1], [0.3, 0.02], [0, 0.02]], 24); const c = -m; for (const e of [-1, 1]) s.quad(TILE, ...(e > 0 ? [[c, top + 0.3, -OUT - 0.35], [c, top + 0.3, -MID - 0.5], [c + half + 0.45, EAVES + 0.2, -MID - 0.5], [c + half + 0.45, EAVES + 0.2, -OUT - 0.35]].reverse() : [[c, top + 0.3, -OUT - 0.35], [c, top + 0.3, -MID - 0.5], [c - half - 0.45, EAVES + 0.2, -MID - 0.5], [c - half - 0.45, EAVES + 0.2, -OUT - 0.35]])); }
// The hipped roof of canal tiles.
{ const o = 0.45, [a, b, c, d] = [U0 - o, U1 + o, V0 - o, V1 + o], y = EAVES + 0.02, h = (d - c) / 2 - 0.4, r0 = [a + h, RIDGE, -MID], r1 = [b - h, RIDGE, -MID];
  s.quad(TILE, [a, y, -c], [b, y, -c], r1, r0); s.quad(TILE, [b, y, -d], [a, y, -d], r0, r1); s.tri(TILE, [b, y, -c], [b, y, -d], r1); s.tri(TILE, [a, y, -d], [a, y, -c], r0); s.bar(TILE, r0, r1, 0.3, 0.16);
  for (const [p, q] of [[[a, y, -c], r0], [[a, y, -d], r0], [[b, y, -c], r1], [[b, y, -d], r1]]) s.bar(TILE, p, q, 0.28, 0.14); for (const [f, x0, x1] of walls(U0, U1, V0, V1)) k.row(TILE, f, x0 - 0.3, x1 + 0.3, 0.42, 0.22, EAVES - 0.06, EAVES + 0.09, 0.36, 0.56);
  for (const [u, v] of [[-14, 0.6], [8.5, 0.8]]) { for (const [f, x0, x1] of walls(u - 0.6, u + 0.6, v - 0.3, v + 0.3)) k.pane(CUT, f, x0, x1, 9, 12, 0); k.lid(DARK, box(u - 0.6, u + 0.6, v - 0.3, v + 0.3), 12); k.ledge(TRIM, box(u - 0.6, u + 0.6, v - 0.3, v + 0.3), [[0, 11.7], [0.1, 11.76], [0.1, 11.9], [0, 11.96]]); } }
// The low wing at the end toward the street.
{ const [a, b, c, d] = [U1, 23, V0, 1.7]; walls(a, b, c, d).forEach(([f, x0, x1], i) => { if (i === 3) return; const n = i === 1 ? 1 : 2, w = (x1 - x0) / n; k.wall(RENDER, f, x0, x1, -0.8, 4.3, 0, Array.from({ length: n }, (_, j) => casement(f, x0 + w * (j + 0.5), 1.1, 1.15, 3.2, "closed"))); k.block(CUT, f, x0, x1, -0.8, 0.8, 0, 0.08); k.block(TRIM, f, x0, x1, 4.1, 4.4, 0, 0.2); }); s.quad(TILE, [a, 5.1, -c + 0.3], [b + 0.35, 4.35, -c + 0.3], [b + 0.35, 4.35, -d - 0.3], [a, 5.1, -d - 0.3]); }

turnOnto(k, AT, -58.8);
const file = join(folder, "mairie-de-marmande.glb"), old = join(PLACE, "buildings/w155712575.json");
writeFileSync(file, k.save());
if (existsSync(old)) rmSync(old);
await addLandmark(PLACE, file, { id: "mairie-de-marmande", name: "Mairie de Marmande", building: "w155712575", at: AT, by: BY, credit: "OpenStreetMap contributors; IGN, LiDAR HD surface model", source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0", notes: "Drawn in code by site/scripts/art/marmande-mairie.mjs. The walls and roofs stand where IGN's laser scan (LiDAR HD, Licence Ouverte 2.0) and aerial photo have them. The openings, moldings, shutters and colors of the garden front are estimated from a photo on Wikimedia Commons: https://commons.wikimedia.org/wiki/File:Marmande_H%C3%B4tel_de_ville.jpg. The other sides and the chimneys are a guess." }, console.log);
