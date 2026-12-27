// More parts for the scripts named london-*.mjs: plain later buildings, railings, whole rows of matching floors, and church windows.
import { M, around, bays, grow, landmark, mix, moved, side } from "./london-kit.mjs";

/** The same plan with its corners counterclockwise, whichever way they were listed. */
export const ccw = (plan) => (plan.reduce((t, [x, y], i) => { const [a, b] = plan[(i + 1) % plan.length]; return t + x * b - a * y; }, 0) < 0 ? [...plan].reverse() : plan);

/** A plain block with rows of simple windows, for wings and extensions that nobody comes to see. `rows` lists the foot of each floor's windows, `tall` how high they are. */
export function plain(d, plan, y0, top, { rows = [], tall = 1.9, gap = 4, w = 0.5, m = M.stone, trim = M.trim, roof = M.lead, cols = 2, parts = 2, skip = [], ledge = 0.4, out = 0.15, frame = 0 } = {}) {
  const { k } = d; plan = ccw(plan);
  for (const [i, f] of around(plan).entries()) {
    const n = Math.max(1, Math.round(f.long / gap)), at = f.long < gap * 0.9 || skip.includes(i) ? [] : bays(0, f.long, n);
    d.front(f, 0, f.long, y0, top, rows.map((y) => ({ y: [y, y + tall], w: gap * w, at, cols, rows: parts, frame, sill: false, m: trim })), { m });
    if (ledge) d.band(f, 0, f.long, top - ledge, top, out, trim, [1, 1]);
  }
  k.lid(roof, plan, top);
}

/** An iron railing: thin bars between two rails. */
export function railing(d, f, a, b, y0, y1, { d0 = 0, every = 0.4, m = M.iron, thick = 0.05 } = {}) {
  const { k } = d;
  for (const y of [y0 + 0.08, y1 - 0.06]) d.curb(m, f, a, b, y, y + 0.06, d0 - 0.04, d0 + 0.04);
  const n = Math.max(1, Math.round((b - a) / every)); for (let i = 0; i <= n; i++) { const u = mix(a, b, i / n); k.block(m, f, u - thick / 2, u + thick / 2, y0, y1, d0 - thick / 2, d0 + thick / 2); }
}

/** A steep roof between two plans of the same length, with a flat top and bars along its corners. */
export function steep(d, m, top, plan, y0, y1, inset, { hip = null, wide = 0.3, eave = 0 } = {}) {
  plan = ccw(plan); const low = eave ? grow(plan, eave) : plan, high = grow(plan, -inset);
  d.slopes(m, low, y0, high, y1); d.k.lid(top, high, y1);
  if (hip) low.forEach((p, i) => { d.bar(hip, [...p, y0], [...high[i], y1], wide); d.bar(hip, [...high[i], y1], [...high[(i + 1) % high.length], y1], wide); });
}

/** A stack that is long and thin, with a curved cap, seen from its narrow end. */
export function stack(d, u, v, w, l, z0, z1, { m = M.stone, trim = M.trim, turn = 0 } = {}) {
  const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180), at = (x, y) => [u + x * c - y * s, v + x * s + y * c], q = (a, b) => [at(-a, -b), at(a, -b), at(a, b), at(-a, b)];
  d.prism(m, null, q(w / 2, l / 2), z0, z1 - 0.6); d.prism(trim, trim, q(w / 2 + 0.15, l / 2 + 0.15), z1 - 0.9, z1 - 0.6);
  const f = side(at(-w / 2 - 0.15, -l / 2 - 0.15), at(w / 2 + 0.15, -l / 2 - 0.15)); d.k.slab(trim, f, Array.from({ length: 9 }, (_, i) => { const a = (Math.PI * i) / 8; return [f.long / 2 + (f.long / 2) * Math.cos(a), z1 - 0.6 + 0.6 * Math.sin(a)]; }), -l - 0.3, 0);
}
/** A person made of rounded limbs, who stands or sits on a wall at `u`, `e` meters out. `raise` lifts an arm, from 0 to 1, and `turn` turns them, in degrees. */
export function person(d, f, u, e, z, h, m = M.dark, { sit = false, raise = 0, turn = 0, robe = false, wings = false } = {}) {
  const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180), p = (x, o, y) => [...f.plan(u + (x * c + o * s) * h, e + (o * c - x * s) * h), z + y * h], drop = sit ? 0.26 : 0, l = (a, b, r, q) => d.limb(m, a, b, r * h, q * h, 6);
  for (const g of [-1, 1]) {
    const hip = p(g * 0.06, 0, 0.5 - drop), foot = p(g * (sit ? 0.09 : 0.07), sit ? 0.27 : 0.02, 0.02), knee = sit ? p(g * 0.09, 0.24, 0.52 - drop) : p(g * 0.075, 0.04, 0.27); l(hip, knee, 0.07, 0.055); l(knee, foot, 0.055, 0.04);
    const up = g > 0 ? raise : 0, arm = p(g * 0.13, 0, 0.8 - drop), elbow = p(g * 0.2, 0.05, 0.65 - drop + up * 0.2), hand = p(g * (0.16 + up * 0.06), 0.14 - up * 0.1, 0.55 - drop + up * 0.55); l(arm, elbow, 0.042, 0.036); l(elbow, hand, 0.036, 0.028);
    if (wings) d.k.s.tri(m, ...[p(g * 0.05, -0.08, 0.6 - drop), p(g * 0.5, -0.2, 1.05 - drop), p(g * 0.05, -0.08, 0.85 - drop)].map(([x, y, w]) => [x, w, -y])), d.k.s.tri(m, ...[p(g * 0.05, -0.08, 0.85 - drop), p(g * 0.5, -0.2, 1.05 - drop), p(g * 0.05, -0.08, 0.6 - drop)].map(([x, y, w]) => [x, w, -y]));
  }
  if (robe) l(p(0, sit ? 0.14 : 0, 0), p(0, 0, 0.56 - drop), sit ? 0.17 : 0.14, 0.1);
  l(p(0, 0, 0.47 - drop), p(0, 0, 0.82 - drop), 0.095, 0.12); l(p(0, 0, 0.82 - drop), p(0, 0, 0.88 - drop), 0.05, 0.04); l(p(0, 0.01, 0.865 - drop), p(0, 0.015, 0.93 - drop), 0.042, 0.062); l(p(0, 0.015, 0.93 - drop), p(0, 0.01, 1 - drop), 0.062, 0.03);
}
/** A sculpture group: a tall figure in the middle, others seated and leaning around it on a mound. `wide` stretches it sideways. */
export function group(d, f, u, e, z, h, m = M.dark, wide = 1) {
  const r = h * 0.2; d.limb(m, [...f.plan(u - r * 1.6 * wide, e), z + r * 0.4], [...f.plan(u + r * 1.6 * wide, e), z + r * 0.5], r * 0.9, r); 
  person(d, f, u, e, z + h * 0.24, h * 0.72, m, { sit: true, raise: 1, robe: true });
  for (const [x, o, y, k, opt] of [[-0.27, 0.05, 0.1, 0.6, { sit: true, turn: -35, robe: true }], [0.28, 0.06, 0.08, 0.62, { sit: true, turn: 40, robe: true }], [-0.44, -0.02, 0, 0.55, { sit: true, turn: -70, robe: true }], [0.45, 0, 0, 0.52, { sit: true, turn: 65, robe: true }], [-0.14, -0.08, 0.1, 0.66, { turn: -15, robe: true }], [0.15, -0.08, 0.1, 0.64, { turn: 20, raise: 0.6, robe: true }], [0.04, 0.2, 0, 0.42, { sit: true, turn: 10 }]]) person(d, f, u + x * h * wide, e + o * h, z + y * h, h * k, m, opt);
}
export { M, around, bays, grow, landmark, mix, moved, side };
