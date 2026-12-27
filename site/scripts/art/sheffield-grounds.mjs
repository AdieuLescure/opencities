// What Sheffield's two football grounds share: roofs with one profile, tiers of seats with stairs, and trusses. They are drawn with the pieces in football-ground.mjs.
import { DOWN, UP } from "./football-ground.mjs";
import { mix } from "./tools.mjs";

/** `at` turns (along, across, height) into a spot, so the same stand can be drawn on any side of the pitch. */
export const long = (u, v, z) => [u, v, z], across = (v, u, z) => [u, v, z];

/** `colors` has the seats, the edges of the roofs, their undersides, the trusses, the stairs and the walls beside the seats. */
export function stands({ face, tube, seats }, { seat, edge, under, steel, stairs, side }) {
  /** The direction in which `a` steps along and `d` steps across point. */
  const toward = (at, a, d) => { const p = at(0, 0, 0), q = at(a, d, 0); return [q[0] - p[0], q[1] - p[1], 0]; };
  /** A roof with one profile, [across, height], from one end to the other. `at` turns (along, across, height) into a spot. */
  const roof = (m, line, a, b, at, { thick = 0.7, edge: rim = edge, ends = rim } = {}) => {
    for (let i = 0; i + 1 < line.length; i++) { const [p, q] = [line[i], line[i + 1]], k = Array.isArray(m) ? m[i] : m; face(k, [at(a, ...p), at(b, ...p), at(b, ...q), at(a, ...q)], UP); face(under, [at(a, p[0], p[1] - thick), at(b, p[0], p[1] - thick), at(b, q[0], q[1] - thick), at(a, q[0], q[1] - thick)], DOWN); for (const [e, o] of [[a, -1], [b, 1]]) face(ends, [at(e, ...p), at(e, ...q), at(e, q[0], q[1] - thick), at(e, p[0], p[1] - thick)], toward(at, o * Math.sign(b - a), 0)); }
    for (const [p, o] of [[line[0], -1], [line.at(-1), 1]]) face(rim, [at(a, ...p), at(b, ...p), at(b, p[0], p[1] - thick), at(a, p[0], p[1] - thick)], toward(at, 0, o * Math.sign(line.at(-1)[0] - line[0][0])));
  };
  /** A tier of seats in blocks, with stairs between them. */
  const tier = (at, a, b, [d0, z0], [d1, z1], rows, look) => {
    const n = Math.round(Math.abs(b - a) / 8.5), marks = []; for (let i = 0; i < n; i++) marks.push(mix(a, b, i / n) + (i ? 0.6 * Math.sign(b - a) : 0), mix(a, b, (i + 1) / n) - 0.6 * Math.sign(b - a) * (i < n - 1)); 
    seats(seat, marks.map((u) => at(u, d0, z0)), marks.map((u) => at(u, d1, z1)), rows, { mid: look, stairs, every: 2 });
    for (const [u, o] of [[a, -1], [b, 1]]) face(side, [at(u, d0, -0.5), at(u, d1, -0.5), at(u, d1, z1), at(u, d0, z0)], toward(at, o * Math.sign(b - a), 0));
    const f = at(a, d0, z0), e = at(b, d0, z0); face(steel, [[f[0], f[1], z0 - 1.1], [e[0], e[1], z0 - 1.1], e, f], toward(at, 0, -Math.sign(d1 - d0)));
  };
  /** A lattice of tubes between a lower and an upper line. */
  const truss = (low, high, r = 0.16) => { for (let i = 0; i < low.length; i++) { if (high[i][2] - low[i][2] > 0.3) tube(steel, low[i], high[i], r, r, 4); if (i) { tube(steel, low[i - 1], low[i], r, r, 4); tube(steel, high[i - 1], high[i], r * 1.2, r * 1.2, 4); tube(steel, i % 2 ? low[i - 1] : high[i - 1], i % 2 ? high[i] : low[i], r * 0.8, r * 0.8, 4); } } };

  return { roof, tier, truss };
}
