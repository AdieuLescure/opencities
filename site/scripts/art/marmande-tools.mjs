// What Marmande's detailed models share: walls that face four ways in a building's own directions, Gothic openings, and the turn onto the map.
import { ShapeUtils, Vector2 } from "three";
import { lambert93 } from "../../../packages/opencities/src/builder/france.mjs";
import { bow } from "./masonry.mjs";

const { PI, cos, sin, min } = Math;

// The four ways a wall can face. In `at(right, up, out)`, right is to the right for whoever stands in front of it. East is along the building and north across it.
export const south = (v) => ({ at: (u, y, d = 0) => [u, y, -(v - d)] }), north = (v) => ({ at: (u, y, d = 0) => [-u, y, -(v + d)] });
export const east = (u) => ({ at: (v, y, d = 0) => [u + d, y, -v] }), west = (u) => ({ at: (v, y, d = 0) => [u - d, y, v] });
/** The walls of a box with the ends of each, counterclockwise from the south. */
export const walls = (u0, u1, v0, v1) => [[south(v0), u0, u1], [east(u1), v0, v1], [north(v1), -u1, -u0], [west(u0), -v1, -v0]];

/** Turns a model from the building's own directions to the map's. `degrees` turns its length away from east, counterclockwise, on France's own grid. */
export function turnOnto(k, at, degrees) {
  const D = 1e-4, [X, Y] = lambert93(...at), [ax, ay] = lambert93(at[0] + D, at[1]), [bx, by] = lambert93(at[0], at[1] + D), n = [(ax - X) / D, (ay - Y) / D], e = [(bx - X) / D, (by - Y) / D], det = e[0] * n[1] - e[1] * n[0], t = (degrees * PI) / 180;
  const lat = (e[0] * sin(t) - e[1] * cos(t)) / det, lon = (cos(t) * n[1] - sin(t) * n[0]) / det;
  k.turn((Math.atan2(lat * 111320, lon * 111320 * cos((at[0] * PI) / 180)) * 180) / PI);
}

/** How high a pointed arch rises over its foot when it is `w` wide. */
export const riseOf = (w) => w * 0.781;
/** The outline of a round or pointed opening, counterclockwise. `rise` is half the width for a round one. */
export const opening = (u, w, y0, spring, rise = riseOf(w), n = 16) => [[u - w / 2, y0], [u + w / 2, y0], ...Array.from({ length: n + 1 }, (_, i) => { const [x, y] = bow(w / 2, rise, 1 - i / n); return [u + x, spring + y]; })];
/** An outline of round lobes around a spot, such as a quatrefoil. */
export const foil = (u, y, r, lobes = 4, turn = PI / 4, n = 5) => Array.from({ length: lobes * n }, (_, i) => { const a = turn + (Math.floor(i / n) / lobes) * 2 * PI, b = a + (((i % n) / (n - 1) - 0.5) * PI * 1.3), q = r * (lobes > 4 ? 0.32 : 0.48), c = r - q; return [u + c * cos(a) + q * cos(b), y + c * sin(a) + q * sin(b)]; });

/** More ways to draw on a masonry kit `k`. */
export function gothic(k) {
  const { s } = k;
  const g = {
    /** A stone plate cut through by holes, all of them lists of [right, up]. */
    plate(m, f, outline, holes, d0, d1) {
      const flat = [outline, ...holes].map((r) => r.map((p) => new Vector2(...p))), all = [outline, ...holes].flat();
      for (const t of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) s.tri(m, ...t.map((i) => f.at(...all[i], d1)));
      for (const h of holes) h.forEach((a, i) => { const b = h[(i + 1) % h.length]; s.quad(m, f.at(...a, d0), f.at(...b, d0), f.at(...b, d1), f.at(...a, d1)); });
    },
    /** Moldings that follow an opening from its foot over its arch, from [half width, meters out] steps. */
    arch(m, f, u, y0, spring, steps, { n = 20, pointed = true, legs = true } = {}) {
      const path = ([r, d]) => [...(legs ? [[u - r, y0]] : []), ...Array.from({ length: n + 1 }, (_, i) => { const [x, y] = bow(r, pointed ? riseOf(r * 2) : r, i / n); return [u + x, spring + y]; }), ...(legs ? [[u + r, y0]] : [])].map(([x, y]) => f.at(x, y, d));
      const lines = steps.map(path);
      for (let j = 0; j + 1 < lines.length; j++) for (let i = 0; i + 1 < lines[j].length; i++) s.quad(m, lines[j][i], lines[j][i + 1], lines[j + 1][i + 1], lines[j + 1][i]);
    },
    /** A hole for `k.wall`: a pointed window with stone tracery in front of leaded glass. */
    window(f, u, w, y0, spring, { lights = 2, deep = 0.5, side, stone, glass, lead }) {
      const rise = riseOf(w);
      return { u0: u - w / 2, u1: u + w / 2, y0, y1: spring + rise, rise, arch: true, deep, side, fill: (_, d) => {
        k.slab(glass, f, opening(u, w, y0, spring), d - 0.02, d);
        for (let y = y0 + 0.75; y < spring + rise * 0.3; y += 0.75) k.pane(lead, f, u - w / 2, u + w / 2, y, y + 0.035, d + 0.02);
        const each = w / lights, bar = min(0.13, each * 0.16), holes = Array.from({ length: lights }, (_, i) => opening(u - w / 2 + each * (i + 0.5), each - bar, y0 + 0.08, spring - each * 0.6, each * 0.56, 8));
        if (lights > 3) for (const e of [-1, 1]) holes.push(foil(u + e * w * 0.235, spring + rise * 0.19, w * 0.125));
        if (lights === 3) for (const e of [-1, 1]) holes.push(foil(u + e * w * 0.19, spring + rise * 0.2, w * 0.13));
        holes.push(lights > 2 ? foil(u, spring + rise * 0.56, w * 0.16) : foil(u, spring + rise * 0.36, w * 0.21));
        g.plate(stone, f, opening(u, w, y0, spring), holes, d + 0.03, d + 0.2);
      } };
    },
    /** A shape standing across a wall, `half` meters to each side of `u`, from its outline of [across, up] corners. */
    fin(m, u, half, points) { k.slab(m, east(u), points, -half, half); },
  };
  return g;
}
