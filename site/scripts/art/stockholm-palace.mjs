// The Royal Palace in Stockholm, drawn in code and put on the map as a 3D model.
// The plan is from OpenStreetMap. Heights, windows and colors are estimated from openly licensed photos and Nicodemus Tessin the Younger's own plans, listed in SOURCES.md in Stockholm's folder.
// Run with: node site/scripts/art/stockholm-palace.mjs. Run it after npm run new.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { project } from "../../../packages/opencities/src/builder/geo.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { along, glb, shape } from "./tools.mjs";

const { PI, cos, sin, abs, max, round } = Math, folder = fileURLToPath(new URL("../../../places/se/stockholm/", import.meta.url));
const read = (f) => JSON.parse(readFileSync(folder + f, "utf8")), { from } = project(read("place.json").center), ground = groundFrom(read("scene.json").hills);
const SELF = "https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/stockholm-palace.mjs";

// The palace's own axes: u runs along its south front toward the water, v from the south front to the north one. Meters from the middle of the inner courtyard, with heights above its paving.
const O = [4.21, 68.51], U = [0.8545, 0.5195], V = [-0.5195, 0.8545];
const flat = (u, v) => [u * U[0] + v * V[0], u * U[1] + v * V[1]], P = (u, v, z) => { const [x, y] = flat(u, v); return [x, z, -y]; };
const half = (u, v) => flat(u, v).map((n, i) => (n + O[i]) * 2), street = ground(half(0, 0)), land = (u, v) => ground(half(u, v)) - street;
const latLon = (u, v) => { const p = from(half(u, v)); return [p.lat, p.lon].map((n) => round(n * 1e7) / 1e7); };

const PLASTER = "paint #b07d5e", TRIM = "stone #bda681", PALE = "stone #b9ab8a", BLOCKS = "ashlar #b49a7c", FOOT = "ashlar #bca48d", COPPER = "copper #6f897b", DARK = "copper #4f5c57";
const PANE = "glass #35424b", BARS = "paint #d9d3c4", HOLE = "paint #2b2623", BRONZE = "copper #55695c", RAMP = "stone #9d9284", GOLD = "gold #c79b45";
const s = shape(), DEEP = -14, CORNICE = 24.6, SOUTH = -62.2, NORTH = 59.5, SIDE = 57.6, YARD = [38.9, 44.4], AXIS = -1;

/** One upright front from a to b, with its outside on the right. Spots on it are meters along, meters up and meters out. */
function front(a, b) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], at = (t, z, out = 0) => P(a[0] + d[0] * t + d[1] * out, a[1] + d[1] * t - d[0] * out, z);
  const f = {
    long, at,
    panel(m, t0, t1, z0, z1, out = 0) { s.quad(m, at(t0, z0, out), at(t1, z0, out), at(t1, z1, out), at(t0, z1, out)); },
    /** The sides, top and bottom of something that stands out from the wall. */
    edges(m, t0, t1, z0, z1, o0, o1) {
      s.quad(m, at(t0, z0, o0), at(t0, z0, o1), at(t0, z1, o1), at(t0, z1, o0)); s.quad(m, at(t1, z0, o1), at(t1, z0, o0), at(t1, z1, o0), at(t1, z1, o1));
      s.quad(m, at(t0, z1, o1), at(t1, z1, o1), at(t1, z1, o0), at(t0, z1, o0)); s.quad(m, at(t0, z0, o0), at(t1, z0, o0), at(t1, z0, o1), at(t0, z0, o1));
    },
    slab(m, t0, t1, z0, z1, o0, o1) { f.panel(m, t0, t1, z0, z1, o1); f.edges(m, t0, t1, z0, z1, o0, o1); },
    box(m, t, w, z0, z1, o0, o1) { f.slab(m, t - w / 2, t + w / 2, z0, z1, o0, o1); s.quad(m, at(t + w / 2, z0, o0), at(t - w / 2, z0, o0), at(t - w / 2, z1, o0), at(t + w / 2, z1, o0)); },
    fan(m, line, out) { for (let k = 1; k + 1 < line.length; k++) s.tri(m, at(...line[0], out), at(...line[k], out), at(...line[k + 1], out)); },
    arch(m, t, w, z0, z1, out, n = 8) { f.fan(m, [[t - w / 2, z0], [t + w / 2, z0], ...bow(t, w, z1, n)], out); },
    /** A wall with an open arch in it. */
    pierced(m, t0, t1, z0, z1, out, { t, w, h }) {
      // Cut in the open, above the doorway and below the cornice, so that their shade doesn't run along the whole wall.
      const l = bow(t, w, h, 12), cuts = z1 > 10 ? [9, 20.4, z1] : [z1];
      cuts.forEach((top, i) => {
        const low = i ? cuts[i - 1] : z0; f.panel(m, t0, t - w / 2, low, top, out); f.panel(m, t + w / 2, t1, low, top, out);
        for (let k = 0; k + 1 < l.length; k++) { const [a, b] = [l[k + 1], l[k]]; s.quad(m, at(a[0], i ? low : a[1], out), at(b[0], i ? low : b[1], out), at(b[0], top, out), at(a[0], top, out)); }
      });
      if (z0 < 0) f.panel(m, t - w / 2, t + w / 2, z0, 0, out);
    },
    /** A window in its stone frame. `top` is "hood", "gable" or "bow". */
    window(t, z0, z1, { w = 1.55, out = 0, top = "hood", arch = false } = {}) {
      const o = out + 0.14, e = w / 2 + 0.32;
      if (arch) { f.arch(TRIM, t, w + 0.6, z0 - 0.2, z1 + 0.3, out + 0.06); f.arch(PANE, t, w, z0, z1, out + 0.1); }
      else { f.slab(TRIM, t - e, t + e, z0 - 0.2, z1 + 0.35, out, o); f.panel(PANE, t - w / 2, t + w / 2, z0, z1, o + 0.03); }
      const p = arch ? out + 0.13 : o + 0.06; f.panel(BARS, t - 0.05, t + 0.05, z0, z1 - (arch ? 0.05 : 0), p);
      for (let k = 1; k < 4; k++) { const z = z0 + ((arch ? z1 - w / 2 - z0 : z1 - z0) * k) / (arch ? 3 : 4); f.panel(BARS, t - w / 2, t + w / 2, z - 0.035, z + 0.035, p); }
      f.slab(TRIM, t - e - 0.12, t + e + 0.12, z0 - 0.42, z0 - 0.2, out, out + 0.3);
      if (top) f.slab(TRIM, t - e - 0.25, t + e + 0.25, z1 + 0.6, z1 + 0.85, out, out + 0.5);
      if (top === "gable" || top === "bow") { const g = top === "gable" ? [[t - e - 0.25, z1 + 0.85], [t + e + 0.25, z1 + 0.85], [t, z1 + 1.55]] : [[t - e - 0.25, z1 + 0.85], [t + e + 0.25, z1 + 0.85], [t + 0.7, z1 + 1.3], [t, z1 + 1.42], [t - 0.7, z1 + 1.3]]; f.fan(TRIM, g, out + 0.42); for (let k = 1; k < g.length; k++) { const p1 = g[k], p2 = g[(k + 1) % g.length]; s.quad(TRIM, at(...p1, out + 0.42), at(...p1, out), at(...p2, out), at(...p2, out + 0.42)); } }
    },
    small(t, z0, z1, w = 1.15, out = 0) { f.slab(TRIM, t - w / 2 - 0.2, t + w / 2 + 0.2, z0 - 0.18, z1 + 0.18, out, out + 0.1); f.panel(PANE, t - w / 2, t + w / 2, z0, z1, out + 0.13); },
    /** A round body beside the wall, from [height, radius] pairs. */
    lathe(m, t, out, list, n = 10) { const c = at(t, 0, out); s.skin(m, list.map(([z, r]) => Array.from({ length: n }, (_, i) => { const g = (i / n) * 2 * PI; return [c[0] + r * cos(g), z, c[2] - r * sin(g)]; }))); },
    /** A stone railing with its posts at `posts`. */
    railing(t0, t1, z, tall, posts, { out = -0.5, m = TRIM } = {}) {
      const o0 = out - 0.25, o1 = out + 0.25, mid = (t0 + t1) / 2;
      f.box(m, mid, t1 - t0, z, z + tall * 0.24, o0, o1); f.box(m, mid, t1 - t0, z + tall * 0.84, z + tall, o0 - 0.05, o1 + 0.05);
      const l = [t0 + 0.55, ...posts, t1 - 0.55]; for (const p of l) f.box(m, p, 1.1, z, z + tall * 1.05, o0 - 0.1, o1 + 0.1);
      for (let i = 0; i + 1 < l.length; i++) { const room = l[i + 1] - l[i] - 1.1, n = Math.floor(room / 0.62); for (let k = 0; k < n; k++) f.box(m, l[i] + 0.55 + (room * (k + 0.5)) / n, 0.24, z + tall * 0.24, z + tall * 0.84, out - 0.11, out + 0.11); }
    },
  };
  return f;
}
/** The curved top of an arch, from its right foot to its left. */
const bow = (t, w, top, n) => Array.from({ length: n + 1 }, (_, i) => [t + (w / 2) * cos((i / n) * PI), top - w / 2 + (w / 2) * sin((i / n) * PI)]);
const spread = (n, t0, t1) => Array.from({ length: n }, (_, i) => t0 + ((t1 - t0) * (i + 0.5)) / n);

// ---------------------------------------------------------------- the main building
const S = front([-SIDE, SOUTH], [SIDE, SOUTH]), E = front([SIDE, SOUTH], [SIDE, NORTH]), N = front([SIDE, NORTH], [-SIDE, NORTH]), W = front([-SIDE, NORTH], [-SIDE, SOUTH]);
const door = { w: 3.4, h: 5.7 }, middle = { S: SIDE, E: AXIS - SOUTH, N: SIDE, W: NORTH - AXIS };
S.pierced(PLASTER, 0, S.long, 0, 24, 0, { t: middle.S, ...door }); N.pierced(PLASTER, 0, N.long, 0, 24, 0, { t: middle.N, ...door }); E.panel(PLASTER, 0, E.long, 0, 24); W.panel(PLASTER, 0, W.long, 8.5, 24); W.pierced(BLOCKS, 0, W.long, 0, 8.5, 0, { t: middle.W, ...door });
for (const f of [S, E, N, W]) {
  f.slab(FOOT, 0, f.long, DEEP, 0, 0, 0.18);
  for (const t of [0, f.long - 1.7]) f.slab(TRIM, t, t + 1.7, 0, 22.9, 0, 0.1);
  f.slab(TRIM, 0, f.long, 8.25, 8.65, 0, 0.2); f.slab(TRIM, 0, f.long, 14.3, 14.6, 0, 0.16);
  f.slab(TRIM, -0.35, f.long + 0.35, 22.7, 23.3, 0, 0.35); f.slab(TRIM, -1.1, f.long + 1.1, 23.8, 24.35, 0, 1.1); f.slab(COPPER, -1.2, f.long + 1.2, 24.35, CORNICE, 0, 1.2);
  const n = round(f.long / 1.15); for (const t of spread(n, 0, f.long)) f.slab(TRIM, t - 0.22, t + 0.22, 23.3, 23.8, 0, 0.8);
}
/** The ordinary rows of windows. `hidden` tells which spots a wing covers. */
function rows(f, list, { hidden = () => false, arched = false, niche = () => false } = {}) {
  list.forEach((t, i) => {
    f.window(t, 15.2, 18.6); f.small(t, 21.3, 21.9, 0.9);
    if (niche(i)) { f.slab(TRIM, t - 1.1, t + 1.1, 9.3, 13.3, 0, 0.14); f.arch(HOLE, t, 1.4, 9.7, 12.9, 0.17); f.slab(TRIM, t - 1.35, t + 1.35, 13.5, 13.75, 0, 0.5); figure(f, t, 0.35, 9.7, 2.5, BRONZE); } else f.window(t, 9.6, 12.8);
    if (hidden(t)) return;
    if (arched) { f.window(t, 0.7, 4.5, { arch: true, w: 1.6, top: null }); f.small(t, 5.8, 6.8); } else { f.window(t, 1, 4.2); f.small(t, 6, 7.1); }
  });
}
/** A standing figure, `tall` meters high. */
function figure(f, t, out, z, tall, m) { const k = tall / 2.5; f.lathe(m, t, out, [[z, 0.42 * k], [z + 0.25 * k, 0.4 * k], [z + 0.3 * k, 0.3 * k], [z + 1.2 * k, 0.26 * k], [z + 1.75 * k, 0.36 * k], [z + 2 * k, 0.3 * k], [z + 2.08 * k, 0.1 * k], [z + 2.2 * k, 0.17 * k], [z + 2.42 * k, 0.15 * k], [z + 2.5 * k, 0.04 * k]], 8); }
const fluted = (f, t, out, r, z0, z1, m = TRIM) => f.lathe(m, t, out, [[z0, r * 1.3], [z0 + 0.35, r * 1.3], [z0 + 0.4, r * 1.05], [z0 + (z1 - z0) * 0.4, r], [z1 - r * 1.8, r * 0.86], [z1 - r * 1.7, r * 1.05], [z1 - 0.25, r * 1.4], [z1, r * 1.45]], 14);
/** The way from one front to the other side of its wing, with its vault and paving. */
function passage(f, t, depth, out) {
  const l = [[t + door.w / 2, 0], ...bow(t, door.w, door.h, 12), [t - door.w / 2, 0]];
  for (let k = 0; k + 1 < l.length; k++) s.quad(BLOCKS, f.at(...l[k], -depth), f.at(...l[k], out), f.at(...l[k + 1], out), f.at(...l[k + 1], -depth));
  s.quad(RAMP, f.at(t - door.w / 2, 0.48, out), f.at(t + door.w / 2, 0.48, out), f.at(t + door.w / 2, 0.48, -depth), f.at(t - door.w / 2, 0.48, -depth));
}

// North: 21 equal bays, the oldest and plainest front, with a portal in the middle.
const bays = Array.from({ length: 21 }, (_, i) => 4 + i * 5.36);
rows(N, bays.filter((_, i) => i !== 10));
{
  const t = middle.N; N.window(t, 15.2, 18.6); N.small(t, 21.3, 21.9, 0.9); N.window(t, 9.9, 13, { w: 1.7, top: "bow" });
  N.lathe(BRONZE, t, 0.5, [[14.3, 1], [15, 1.1], [15.5, 0.6], [16.1, 0.5], [16.3, 0.1]], 8); for (const k of [-1, 1]) N.lathe(BRONZE, t + k * 1.5, 0.45, [[14.2, 0.5], [15.1, 0.65], [15.6, 0.1]], 8);
  N.pierced(TRIM, t - 3.9, t + 3.9, 0, 7.6, 0.7, { t, ...door }); N.edges(TRIM, t - 3.9, t + 3.9, 0, 7.6, 0, 0.7); N.slab(TRIM, t - 4.3, t + 4.3, 7.6, 8.3, 0, 2);
  for (const k of [-3.3, -2.35, 2.35, 3.3]) fluted(N, t + k, 1.25, 0.38, 0, 7.6);
  N.railing(t - 4.2, t + 4.2, 8.3, 1.1, [], { out: 1.6 }); passage(N, t, NORTH - YARD[1], 0.7);
}

// South: the triumphal arch of the nation, with six columns, between niches with statues.
const wide = 20.1, columns = [-14.25, -8.55, -2.85, 2.85, 8.55, 14.25];
rows(S, spread(7, 1.2, middle.S - wide), { niche: (i) => i % 2 === 0 }); rows(S, spread(7, middle.S + wide, S.long - 1.2), { niche: (i) => i % 2 === 0 });
{
  const t = middle.S, o = 0.5; S.pierced(PALE, t - wide, t + wide, 0, 22.7, o, { t, ...door }); S.edges(PALE, t - wide, t + wide, 0, 22.7, 0, o); S.slab(FOOT, t - wide, t + wide, DEEP, 0, 0, 2.2);
  for (const k of [-1, 1]) { S.window(t + k * 17.2, 15.2, 18.6, { out: o }); S.window(t + k * 17.2, 9.6, 12.8, { out: o }); S.window(t + k * 17.2, 1, 4.2, { out: o }); S.small(t + k * 17.2, 6, 7.1, 1.15, o); for (const j of [5.7, 11.4]) { S.arch(TRIM, t + k * j, 3.1, 0.5, 6.7, o + 0.05); S.arch(HOLE, t + k * j, 2.5, 0.8, 6.3, o + 0.09); figure(S, t + k * j, o + 0.45, 0.8, 3.4, BRONZE); S.window(t + k * j, 9.2, 12.2, { out: o, top: null }); S.window(t + k * j, 15.6, 18.8, { out: o }); } }
  S.window(t, 9.2, 12.2, { out: o, w: 1.8, top: "bow" }); S.slab(TRIM, t - 2.2, t + 2.2, 15.4, 19.4, o, o + 0.2); S.panel(GOLD, t - 1.8, t + 1.8, 15.8, 19, o + 0.23);
  S.slab(TRIM, t - 15.4, t + 15.4, 13.2, 14.9, o, o + 0.5);
  for (const k of columns) { S.box(TRIM, t + k, 2, 0, 1.5, o, o + 1.9); fluted(S, t + k, o + 0.95, 0.72, 1.5, 13.2); S.box(TRIM, t + k, 2, 13.2, 14.9, o, o + 1.9); S.box(BRONZE, t + k, 1.3, 14.9, 15.5, o + 0.3, o + 1.5); figure(S, t + k, o + 0.9, 15.5, 4.2, BRONZE); for (const j of [-0.6, 0.6]) figure(S, t + k + j, o + 1.1, 15.5, 2.3, BRONZE); }
  passage(S, t, -YARD[1] - SOUTH, o);
}

// West: the king's front, with ten caryatids and nine kings and queens in medallions.
const reach = 25.3;
{
  const t = middle.W, o = 0.5, covered = (at) => at < 23 || at > 97; rows(W, spread(7, 0.6, t - reach), { arched: true, hidden: covered }); rows(W, spread(7, t + reach, W.long - 0.6), { arched: true, hidden: covered });
  W.pierced(PALE, t - reach, t + reach, 0, 22.7, o, { t, ...door }); W.edges(PALE, t - reach, t + reach, 0, 22.7, 0, o);
  W.slab(TRIM, t - reach - 0.3, t + reach + 0.3, 6.5, 8, o, o + 0.5); W.slab(TRIM, t - reach - 0.5, t + reach + 0.5, 8, 8.6, o, o + 1.2); W.slab(TRIM, t - reach - 0.2, t + reach + 0.2, 14.3, 14.8, o, o + 0.7);
  W.slab(TRIM, t - 4.1, t + 4.1, 6.5, 8.9, o, o + 1.7);
  for (let i = 0; i <= 9; i++) {
    const p = t - reach + 0.75 + (i * (reach * 2 - 1.5)) / 9; fluted(W, p, o + (i === 4 || i === 5 ? 1 : 0.35), 0.55, 0, 6.5, "ashlar #b9a98c");
    W.slab(PALE, p - 0.8, p + 0.8, 8.6, 14.3, o, o + 0.3); W.slab(TRIM, p - 0.55, p + 0.55, 8.6, 9.6, o, o + 0.8); figure(W, p, o + 0.65, 9.6, 4.3, TRIM);
    W.slab(TRIM, p - 0.8, p + 0.8, 14.8, 16.2, o, o + 0.5); W.slab(PALE, p - 0.6, p + 0.6, 16.2, 21.6, o, o + 0.35); W.slab(TRIM, p - 0.85, p + 0.85, 21.6, 22.7, o, o + 0.55);
    if (i === 9) continue;
    const m = p + (reach * 2 - 1.5) / 18, big = i === 3 || i === 5;
    if (i !== 4) { W.arch(TRIM, m, big ? 4 : 2.5, 0, big ? 5.9 : 5, o + 0.05); W.window(m, big ? 0.2 : 0.8, big ? 5.6 : 4.6, { arch: true, w: big ? 3.4 : 1.65, out: o + 0.04, top: null }); }
    W.window(m, 9.5, 12.6, { out: o }); W.arch(TRIM, m, 4.1, 15, 22, o + 0.06, 12); W.arch(PALE, m, 3.5, 15, 21.7, o + 0.1, 12); W.window(m, 15.2, 18.3, { out: o + 0.1 });
    for (const [r, c, up] of [[0.95, TRIM, 0.2], [0.68, "copper #8b5f3c", 0.26]]) W.fan(c, Array.from({ length: 14 }, (_, k) => [m + r * cos((k / 14) * 2 * PI), 20.3 + r * sin((k / 14) * 2 * PI)]), o + up);
  }
  passage(W, t, SIDE - YARD[0], o);
}

// East: the queen's front above the garden, with tall pilasters on a floor of heavy blocks.
{
  const t = middle.E, o = 0.5, covered = (at) => at < 17.6 || at > 105; rows(E, spread(7, 0.6, t - reach), { hidden: covered }); rows(E, spread(7, t + reach, E.long - 0.6), { hidden: covered });
  E.slab("ashlar #b8aa8b", t - reach, t + reach, DEEP, 8, 0, o); E.slab(TRIM, t - reach - 0.2, t + reach + 0.2, 8, 8.6, 0, o + 0.5); E.slab(PALE, t - reach, t + reach, 8.6, 22.7, 0, o);
  for (let i = 0; i <= 9; i++) {
    const p = t - reach + 0.75 + (i * (reach * 2 - 1.5)) / 9; E.slab(TRIM, p - 0.75, p + 0.75, 8.6, 9.5, o, o + 0.5); E.slab(PALE, p - 0.62, p + 0.62, 9.5, 21, o, o + 0.38); E.slab(TRIM, p - 0.85, p + 0.85, 21, 22.7, o, o + 0.6);
    if (i === 9) continue;
    const m = p + (reach * 2 - 1.5) / 18, big = abs(i - 4) < 2;
    E.arch(TRIM, m, big ? 4.2 : 3, -1, big ? 5.8 : 5.2, o + 0.05); E.window(m, big ? -0.9 : 0.3, big ? 5.4 : 4.6, { arch: true, w: big ? 3.4 : 1.7, out: o + 0.04, top: null });
    E.window(m, 9.4, 12.6, { out: o, top: "bow" }); E.window(m, 15.1, 18.5, { out: o, top: "gable" });
  }
  // Two flights of stairs down to the garden.
  E.slab(FOOT, t - 3, t + 3, DEEP, -0.9, o, 5);
  for (const k of [-1, 1]) for (let i = 0; i < 10; i++) E.slab(FOOT, t + (k > 0 ? 3 + i * 0.7 : -3.7 - i * 0.7), t + (k > 0 ? 3.7 + i * 0.7 : -3 - i * 0.7), DEEP, -1.25 - i * 0.36, o, 4.4);
  E.railing(t - 3, t + 3, -0.9, 1, [], { out: 4.7 });
}
// The stone railing around the roof, with a post at every pier.
for (const [f, posts] of [[S, [...spread(6, 5, middle.S - wide), ...columns.map((k) => middle.S + k), ...spread(6, middle.S + wide, S.long - 5)]], [N, bays.slice(1, -1).map((t) => t + 2.68).slice(0, -1)], ...[["E", E], ["W", W]].map(([k, f]) => [f, [...spread(6, 4, middle[k] - reach), ...Array.from({ length: 10 }, (_, i) => middle[k] - reach + 0.75 + (i * (reach * 2 - 1.5)) / 9), ...spread(6, middle[k] + reach, f.long - 4)]])]) f.railing(0, f.long, CORNICE, 2.3, posts);

// The copper roof falls inward to the courtyard, with low walls across it.
const EAVE = 21.9, [yu, yv] = YARD, rim = [[-SIDE, SOUTH], [SIDE, SOUTH], [SIDE, NORTH], [-SIDE, NORTH]], eaves = [[-yu + 0.7, -yv + 0.7], [yu - 0.7, -yv + 0.7], [yu - 0.7, yv - 0.7], [-yu + 0.7, yv - 0.7]];
rim.forEach((p, i) => { const q = rim[(i + 1) % 4], a = eaves[i], b = eaves[(i + 1) % 4]; s.quad(COPPER, P(...p, CORNICE), P(...q, CORNICE), P(...b, EAVE), P(...a, EAVE)); s.bar(DARK, P(...a, EAVE - 0.12), P(...b, EAVE - 0.12), 0.24, 0.3); });
const across = (a, b) => s.bar("copper #9ab3a2", P(...a, CORNICE + 0.15), P(...b, EAVE + 0.2), 0.5, 0.5), stack = (u, v, z) => { s.skin("paint #a08468", [z - 1.5, z + 1.6].map((h) => [[-0.6, -1.1], [0.6, -1.1], [0.6, 1.1], [-0.6, 1.1]].map(([a, b]) => P(u + a, v + b, h)))); };
for (const v of [-38, -26.5, -13, 0, 13, 24.5, 38]) for (const k of [-1, 1]) across([k * (SIDE - 1), v], [k * yu, v]);
for (const u of [-34, -20, 0, 20, 34]) { across([u, SOUTH + 1], [u, -yv]); if (u) across([u, NORTH - 1], [u, yv]); }
for (const [u, v] of [[47, -31], [47, -6], [47, 18], [-47, -20], [-47, 6], [-47, 31]]) stack(u, v, 23.2);

// The inner courtyard.
// It is level, while the map's coarse ground already falls toward the water here, so it has its own paving.
for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const [a, b, c, d] = [yu * (i / 4 - 1), yu * ((i + 1) / 4 - 1), yv * (j / 4 - 1), yv * ((j + 1) / 4 - 1)]; s.quad(RAMP, P(a, c, 0.55), P(b, c, 0.55), P(b, d, 0.55), P(a, d, 0.55)); }
const court = { S: front([yu, -yv], [-yu, -yv]), W: front([-yu, -yv], [-yu, yv]), N: front([-yu, yv], [yu, yv]), E: front([yu, yv], [yu, -yv]) };
for (const [k, f] of Object.entries(court)) {
  const t = { S: yu, N: yu, W: AXIS + yv, E: yv - AXIS }[k], o = 0.3, long = k === "E" || k === "W", w = long ? 24 : 9;
  if (k === "E") f.panel(PLASTER, 0, f.long, 0, EAVE - 0.3); else f.pierced(PLASTER, 0, f.long, 0, EAVE - 0.3, 0, { t, ...door });
  const gap = k === "E" ? 0 : door.w / 2 + 0.1; f.slab(FOOT, 0, t - gap, -1, 1, 0, 0.12); f.slab(FOOT, t + gap, f.long, -1, 1, 0, 0.12);
  f.slab(TRIM, 0, f.long, 14.1, 14.4, 0, 0.16); f.slab(TRIM, 0, f.long, 20.8, EAVE - 0.3, 0, 0.6);
  if (k === "E") f.slab(PALE, t - w, t + w, 0, 20.8, 0, o); else { f.pierced(PALE, t - w, t + w, 0, 20.8, o, { t, ...door }); f.edges(PALE, t - w, t + w, 0, 20.8, 0, o); }
  f.slab(TRIM, 0, f.long, 7.6, 8.3, 0, o + 0.35);
  const n = long ? 9 : 3, inner = spread(n, t - w, t + w), side = [...spread(long ? 4 : 5, 0.8, t - w), ...spread(long ? 4 : 5, t + w, f.long - 0.8)];
  inner.forEach((m, i) => { if (i !== (n - 1) / 2 || k === "E") { f.arch(TRIM, m, 3.4, 0, 5.9, o + 0.05); f.arch(PANE, m, 2.7, 0.1, 5.5, o + 0.09); f.panel(BARS, m - 0.06, m + 0.06, 0.1, 5.4, o + 0.12); f.panel(BARS, m - 1.35, m + 1.35, 4, 4.12, o + 0.12); } f.window(m, 9.5, 12.7, { out: o, top: "bow" }); f.window(m, 15.2, 18.4, { out: o }); });
  for (let i = 0; i <= n; i++) { const p = t - w + 0.6 + (i * (w * 2 - 1.2)) / n; f.slab(TRIM, p - 0.55, p + 0.55, 8.3, 20.8, o, o + 0.3); }
  for (const m of side) { f.window(m, 1.2, 4.3); f.small(m, 5.7, 6.7); f.window(m, 9.5, 12.7); f.window(m, 15.2, 18.4); }
}

// The three-tailed flag, always flying over the north side.
{ const u = 0, v = 52, z = 33.7, w = 5.6, h = 3.4; s.bar("metal #e6e4dc", P(u, v, 22.5), P(u, v, 37.1), 0.22); s.skin(GOLD, [[37, 0.12], [37.2, 0.26], [37.5, 0.05]].map(([y, r]) => Array.from({ length: 6 }, (_, i) => { const [x, , q] = P(u, v, 0), g = (i / 6) * 2 * PI; return [x + r * cos(g), y, q - r * sin(g)]; })));
  const cloth = (m, x0, x1, z0, z1, x2 = x1, z2) => { const a = P(u + x0, v, z + z0), b = P(u + x1, v, z + z0), c = P(u + x2, v, z + (z2 ?? z1)), d = P(u + x0, v, z + z1); s.quad(m, a, b, c, d); s.quad(m, d, c, b, a); }, BLUE = "paint #2a62a5", YELLOW = "paint #f1c52f", bar = h * 0.2, low = (h - bar) / 2;
  cloth(BLUE, 0.1, 1.7, 0, low); cloth(BLUE, 0.1, 1.7, low + bar, h); cloth(YELLOW, 1.7, 2.4, 0, h); cloth(YELLOW, 0.1, 1.7, low, low + bar); cloth(BLUE, 2.4, w, 0, low, w - 1.5); cloth(BLUE, 2.4, w - 1.5, low + bar, h, w); cloth(YELLOW, 2.4, w - 0.4, low, low + bar); }

// ---------------------------------------------------------------- the lower wings
/** A wing between u0-u1 and v0-v1. `free` names its open fronts with their number of bays. */
function wing(u0, u1, v0, v1, free) {
  const all = { S: front([u0, v0], [u1, v0]), E: front([u1, v0], [u1, v1]), N: front([u1, v1], [u0, v1]), W: front([u0, v1], [u0, v0]) };
  for (const [k, [n, look]] of Object.entries(free)) {
    const f = all[k], L = f.long, list = spread(n, 0.8, L - 0.8); f.panel(PLASTER, 0, L, -0.6, 7.6); f.slab(FOOT, 0, L, DEEP, -1, 0, 0.18); f.slab(TRIM, 0, L, -1, -0.6, 0, 0.4);
    for (const t of [0, L - 1.2]) f.slab(TRIM, t, t + 1.2, -0.6, 7.4, 0, 0.1);
    f.slab(TRIM, 0, L, 7.3, 7.8, 0, 0.3); f.slab(TRIM, -0.7, L + 0.7, 7.8, 8.3, 0, 0.7); f.slab(COPPER, -0.75, L + 0.75, 8.3, 8.45, 0, 0.75);
    for (const t of list) { f.window(t, 0.7, 4.2); f.small(t, 5.7, 6.7); if (look === "garden") { f.arch(TRIM, t, 2.4, DEEP, -1.7, 0.21); f.arch(HOLE, t, 1.8, DEEP, -2, 0.25); } }
    f.railing(0, L, 8.45, 1.45, list.slice(1).map((t, i) => (t + list[i]) / 2));
    if (look !== "fountain") continue;
    // The end toward the quay: flat pilasters, King Oscar's and King Karl's tablets, and a fountain under rough boulders.
    for (const t of list.slice(1).map((x, i) => (x + list[i]) / 2)) f.slab(TRIM, t - 0.5, t + 0.5, -0.6, 7.3, 0, 0.2);
    const mid = L / 2, foot = land(u1 + 1, (v0 + v1) / 2) - 0.2; f.slab(TRIM, 0, L, foot + 4.9, foot + 5.3, 0.18, 0.5); f.slab("stone #a8604f", mid - 2.4, mid + 2.4, foot + 5.9, foot + 7.7, 0.18, 0.3);
    for (const k2 of [-1, 1]) f.lathe(BRONZE, mid + k2 * 4.2, 0.3, [[foot + 6.2, 0.5], [foot + 6.8, 0.45], [foot + 7, 0.2], [foot + 7.5, 0.22], [foot + 7.6, 0.05]], 8);
    f.arch(HOLE, mid, 3.8, foot, foot + 3.7, 0.24); f.slab("glass #9fb6bd", mid - 0.5, mid + 0.5, foot + 0.9, foot + 3, 0.24, 0.4); f.box("stone #a98a7a", mid, 4.2, foot, foot + 1, 0.2, 1.7);
    for (let i = 0; i <= 8; i++) { const g = (i / 8) * PI, r = 0.62 + 0.16 * ((i * 7) % 3), c = [mid + 2.7 * cos(g), foot + 0.9 + 3.1 * sin(g)]; f.lathe(["stone #9a8577", "stone #8c8a78", "stone #a37f72"][i % 3], c[0], 0.5, [[c[1] - r, r * 0.5], [c[1] - r * 0.5, r * 0.95], [c[1] + r * 0.4, r], [c[1] + r, r * 0.45]], 6); }
  }
  // A low hipped roof behind the railing.
  const z0 = 8.45, z1 = 10.3, wide2 = u1 - u0 > v1 - v0, r = Math.min(u1 - u0, v1 - v0) / 2, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, a = wide2 ? [u0 + (free.W ? r : 0), cv] : [cu, v0 + r], b = wide2 ? [u1 - (free.E ? r : 0), cv] : [cu, v1 - r], [p, q, m, n] = wide2 ? [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] : [[u1, v0], [u1, v1], [u0, v1], [u0, v0]];
  s.quad(DARK, P(...p, z0), P(...q, z0), P(...b, z1), P(...a, z1)); s.quad(DARK, P(...m, z0), P(...n, z0), P(...a, z1), P(...b, z1)); s.tri(DARK, P(...q, z0), P(...m, z0), P(...b, z1)); s.tri(DARK, P(...n, z0), P(...p, z0), P(...a, z1));
}
wing(SIDE, 105.6, 42.8, 59.1, { S: [8, "garden"], E: [3, "fountain"], N: [8] });
wing(SIDE, 105.7, SOUTH, -44.9, { S: [8], E: [3, "fountain"], N: [8, "garden"] });
wing(-105.7, -SIDE, 42.6, 58, { S: [8], N: [8], W: [3] });
wing(-68.9, -SIDE, SOUTH, -38.5, { S: [2], N: [2], W: [4] });

// ---------------------------------------------------------------- Lejonbacken, the ramps up to the north portal
{
  const slope = [[0, 0], [10, 0], [48, -5.2], [67.4, -5.4]], lines = [NORTH, 64, 68.5, 73, 77.5], stops = Array.from({ length: 35 }, (_, i) => -66.4 + (i * (67.4 + 66.4)) / 34);
  const top = (u, v) => max(along(slope, abs(u)) + 0.06, land(u, v) + 0.3);
  for (let i = 0; i + 1 < stops.length; i++) {
    const [a, b] = [stops[i], stops[i + 1]];
    for (let j = 0; j + 1 < lines.length; j++) { const [c, d] = [lines[j], lines[j + 1]]; s.quad(RAMP, P(a, c, top(a, c)), P(b, c, top(b, c)), P(b, d, top(b, d)), P(a, d, top(a, d))); }
    const e = 77.5, g = 78, za = top(a, e), zb = top(b, e), w = "ashlar #a99b8b", flatTop = abs(a + b) / 2 < 9.5, up = flatTop ? 0.1 : 1;
    s.quad(w, P(b, g, DEEP), P(a, g, DEEP), P(a, g, za + up), P(b, g, zb + up)); s.quad(w, P(a, e, za), P(b, e, zb), P(b, e, zb + up), P(a, e, za + up)); s.quad(TRIM, P(a, e, za + up), P(b, e, zb + up), P(b, g, zb + up), P(a, g, za + up));
  }
  front([9.8, 77.9], [-9.8, 77.9]).railing(0, 19.6, 0.1, 1.05, [4.9, 9.8, 14.7], { out: -0.15 });
  // The two bronze lions.
  for (const k of [-1, 1]) {
    const u = k * 52, v = 74.5, z = top(u, v), at = (a, h, c = 0) => P(u + k * a, v + c, z + h), bar = (a, b, w, h) => s.bar(BRONZE, a, b, w, h), ball = (a, h, r) => { const c = at(a, h); s.skin(BRONZE, [-0.9, -0.5, 0, 0.5, 0.9].map((t) => Array.from({ length: 10 }, (_, i) => { const g = (i / 10) * 2 * PI, q = r * Math.sqrt(1 - t * t); return [c[0] + q * cos(g), c[1] + r * t, c[2] - q * sin(g)]; })), { base: true }); };
    s.skin("stone #a79a90", [[-0.2, 1.1, 1.7], [0.25, 1.1, 1.7], [0.3, 0.95, 1.5], [1.6, 0.95, 1.5], [1.65, 1.1, 1.7], [1.85, 1.1, 1.7]].map(([h, d, l]) => [[-l, -d], [l, -d], [l, d], [-l, d]].map(([a, b]) => P(u + a, v + b, z + h))));
    bar(at(-0.95, 2.85), at(0.7, 2.95), 0.62, 0.7); ball(0.75, 3.1, 0.52); ball(1.1, 3.55, 0.42); bar(at(1.3, 3.45), at(1.62, 3.4), 0.3, 0.3); ball(-0.95, 2.85, 0.4);
    for (const [a, c] of [[0.85, 0.22], [0.6, -0.22], [-0.8, 0.22], [-1.05, -0.22]]) bar(at(a, 2.75, c), at(a + 0.08, 1.85, c), 0.2);
    bar(at(-1.3, 2.9), at(-1.6, 2.3), 0.1); bar(at(-1.6, 2.3), at(-1.75, 2.1), 0.18); ball(1.25, 2.08, 0.24);
  }
}

// ---------------------------------------------------------------- on the map
const gate = (...ends) => ({ width: 3.2, height: 5, ends: ends.map((p) => latLon(...p)) });
const out = mkdtempSync(join(tmpdir(), "palace-")), file = join(out, "model.glb");
try {
  writeFileSync(file, glb(s));
  await addLandmark(folder, file, {
    id: "royal-palace", name: "Royal Palace", building: "r34394", at: latLon(0, 0), by: "jgerell", source: SELF, license: "ODbL-1.0", credit: "OpenCities, the Royal Palace in Stockholm drawn in code",
    gates: [gate([-60, AXIS], [-37.4, AXIS]), gate([0, -64.6], [0, -43]), gate([0, 62.6], [0, 43])],
    notes: "Drawn in code. The plan is from OpenStreetMap. Heights count from the paving of the inner courtyard, which lies about 11 m above the quays, so the model is lower than the 47 m to the top of the flagpole that the Royal Palaces give for the north front. The heights of the floors, wings and roofs, the windows, statues and colors are estimated from openly licensed photos and from the architect's own plans on Wikimedia Commons, listed in SOURCES.md. The statues are simple figures. Architects: Nicodemus Tessin the Younger and Carl Hårleman.",
  }, console.log);
} finally { rmSync(out, { recursive: true }); }
