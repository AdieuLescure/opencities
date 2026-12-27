// Tools shared by the scripts that draw Stockholm's old town: a building's own axes, and upright fronts with windows, arches, railings and figures.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { project } from "../../../packages/opencities/src/builder/geo.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { glb, shape } from "./tools.mjs";

const { PI, cos, sin, round } = Math, folder = fileURLToPath(new URL("../../../places/se/stockholm/", import.meta.url));
export const read = (f) => JSON.parse(readFileSync(folder + f, "utf8"));
const { from } = project(read("place.json").center), ground = groundFrom(read("scene.json").hills);

/** The curved top of an arch, from its right foot to its left. */
export const bow = (t, w, top, n) => Array.from({ length: n + 1 }, (_, i) => [t + (w / 2) * cos((i / n) * PI), top - w / 2 + (w / 2) * sin((i / n) * PI)]);
export const spread = (n, t0, t1) => Array.from({ length: n }, (_, i) => t0 + ((t1 - t0) * (i + 0.5)) / n);
/** A standing figure, `tall` meters high. */
export function figure(f, t, out, z, tall, m) { const k = tall / 2.5; f.lathe(m, t, out, [[z, 0.42 * k], [z + 0.25 * k, 0.4 * k], [z + 0.3 * k, 0.3 * k], [z + 1.2 * k, 0.26 * k], [z + 1.75 * k, 0.36 * k], [z + 2 * k, 0.3 * k], [z + 2.08 * k, 0.1 * k], [z + 2.2 * k, 0.17 * k], [z + 2.42 * k, 0.15 * k], [z + 2.5 * k, 0.04 * k]], 8); }
export const fluted = (f, t, out, r, z0, z1, m) => f.lathe(m, t, out, [[z0, r * 1.3], [z0 + 0.35, r * 1.3], [z0 + 0.4, r * 1.05], [z0 + (z1 - z0) * 0.4, r], [z1 - r * 1.8, r * 0.86], [z1 - r * 1.7, r * 1.05], [z1 - 0.25, r * 1.4], [z1, r * 1.45]], 14);

/** A building with its own axes: `o` is its middle in meters east and north of the map's center, and `u` points along its front. v points left of u, and heights count from the street at `o`. */
export function kit({ o: O, u: U, trim: TRIM, pane: PANE, bars: BARS, into }) {
  // With `into`, everything goes into that kit's shape, so several houses become one model. Each open model takes the same room on the graphics chip, however small it is.
  const V = [-U[1], U[0]], s = into?.s ?? shape(), by = into ? [O[0] - into.o[0], O[1] - into.o[1], ground([O[0] * 2, O[1] * 2]) - ground([into.o[0] * 2, into.o[1] * 2])] : [0, 0, 0];
  const flat = (u, v) => [u * U[0] + v * V[0], u * U[1] + v * V[1]], P = (u, v, z) => { const [x, y] = flat(u, v); return [x + by[0], z + by[2], -y - by[1]]; };
  const half = (u, v) => flat(u, v).map((n, i) => (n + O[i]) * 2), street = ground(half(0, 0)), land = (u, v) => ground(half(u, v)) - street;
  const latLon = (u, v) => { const p = from(half(u, v)); return [p.lat, p.lon].map((n) => round(n * 1e7) / 1e7); };
  /** A spot on the map, in meters from its center, on the building's own axes. */
  const local = ([x, y]) => [(x - O[0]) * U[0] + (y - O[1]) * U[1], (x - O[0]) * V[0] + (y - O[1]) * V[1]];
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
      /** A smooth band along a line of spots, such as the edge of a curved gable. It is `thick` to each side. */
      band(m, line, thick, o0, o1) {
        const l = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.02), side = l.map((p, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(-(b[1] - a[1]) / d) * thick, ((b[0] - a[0]) / d) * thick]; return [[p[0] + n[0], p[1] + n[1]], [p[0] - n[0], p[1] - n[1]]]; });
        for (let i = 0; i + 1 < l.length; i++) { const [a, b] = side[i], [c, d] = side[i + 1], both = (p, q, r, v) => { s.quad(m, p, q, r, v); s.quad(m, v, r, q, p); }; both(at(...a, o1), at(...b, o1), at(...d, o1), at(...c, o1)); both(at(...a, o0), at(...c, o0), at(...d, o0), at(...b, o0)); both(at(...a, o0), at(...a, o1), at(...c, o1), at(...c, o0)); both(at(...b, o0), at(...d, o0), at(...d, o1), at(...b, o1)); }
      },
      /** A round body beside the wall, from [height, radius] pairs. */
      lathe(m, t, out, list, n = 10) { const c = at(t, 0, out); s.skin(m, list.map(([z, r]) => Array.from({ length: n }, (_, i) => { const g = (i / n) * 2 * PI; return [c[0] + r * cos(g), c[1] + z, c[2] - r * sin(g)]; }))); },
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
  /** Saves the shape as a model and puts it on the map. */
  const save = async (o) => {
    const out = mkdtempSync(join(tmpdir(), "stockholm-")), file = join(out, "model.glb");
    try { writeFileSync(file, glb(s)); await addLandmark(folder, file, { at: latLon(0, 0), by: "jgerell", license: "ODbL-1.0", ...o }, console.log); } finally { rmSync(out, { recursive: true }); }
  };
  return { s, o: O, P, land, latLon, local, front, save };
}
