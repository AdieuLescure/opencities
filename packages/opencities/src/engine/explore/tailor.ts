import type { Look } from "./looks.ts";

/** A figure as plain numbers. A color below 0 means that the picture says how that corner looks. */
export type Shape = { position: Float32Array; normal: Float32Array; bone: Uint8Array; weight: Float32Array; /** From 0 to 1, three for each corner. */ color: Float32Array; index: Uint32Array };
export type Picture = { width: number; height: number; data: Uint8ClampedArray };
type V = [number, number, number];
/** What a spot on the avatar shows: its hoodie, its jeans, its shoes, its hair, bare skin, or something of the face that stays as it is. */
const TOP = 1, LEGS = 2, SHOE = 3, HAIR = 4, SKIN = 5, FACE = 6;
/** How many points wide the picture of an outfit is. Two of them are about 3 mm apart on the figure. */
export const WIDE = 512;

const mix = (a: number, b: number, t: number) => a + (b - a) * t, hold = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (a: number, b: number, v: number) => { const t = hold((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Where a spot lies within its stripe, from 0 to 1. */
const stripe = (v: number, wide: number) => ((v / wide) % 1 + 1) % 1;
/** A line through [where, how much]. */
const along = (list: readonly (readonly [number, number])[], at: number) => { if (at <= list[0][0]) return list[0][1]; for (let i = 1; i < list.length; i++) if (at < list[i][0]) return mix(list[i - 1][1], list[i][1], ease(list[i - 1][0], list[i][0], at)); return list[list.length - 1][1]; };
const rgb = (hex: number): V => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const middleOf = (l: V[]): V => [0, 1, 2].map((k) => l.map((c) => c[k]).sort((a, b) => a - b)[l.length >> 1] ?? 0) as V;
const apart = (a: ArrayLike<number>, b: ArrayLike<number>) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Work that can stop at every `yield`, so that no picture waits for it. This does it all at once. */
export function whole<T>(work: Generator<void, T>): T { for (;;) { const step = work.next(); if (step.done) return step.value; } }

export type Body = ReturnType<typeof bodyWork> extends Generator<void, infer T> ? T : never;
/** Reads one avatar: which part of it is which, where its joints are, and which spot of the body each point of its picture lies on. `joints` are where the bones are while it stands at rest. */
export function* bodyWork(shape: Omit<Shape, "color">, uv: Float32Array, names: string[], joints: V[], colors: Picture) {
  const n = shape.position.length / 3, J = Object.fromEntries(names.map((b, i) => [b, joints[i]])) as Record<string, V>, B = Object.fromEntries(names.map((b, i) => [b, i])) as Record<string, number>;
  const at = (u: number, v: number): V => { const wrap = (q: number) => q - Math.floor(q), o = (Math.min(colors.height - 1, Math.floor(wrap(v) * colors.height)) * colors.width + Math.min(colors.width - 1, Math.floor(wrap(u) * colors.width))) * 4; return [colors.data[o] / 255, colors.data[o + 1] / 255, colors.data[o + 2] / 255]; };
  const seen = Array.from({ length: n }, (_, i) => at(uv[i * 2], uv[i * 2 + 1]));
  const group = (list: string[]) => new Set(list.map((b) => B[b]));
  const heads = group(["Head", "head_end", "headfront", "neck"]), hands = group(["LeftHand", "RightHand"]), arms = group(["LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"]), feet = group(["LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase", "LeftLeg", "RightLeg"]), legs = group(["LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase"]);
  const share = (i: number, set: Set<number>) => { let w = 0; for (let k = 0; k < 4; k++) if (set.has(shape.bone[i * 4 + k])) w += shape.weight[i * 4 + k]; return w; };
  const P = (i: number): V => [shape.position[i * 3], shape.position[i * 3 + 1], shape.position[i * 3 + 2]];
  const where = Array.from({ length: n }, (_, i) => ({ head: share(i, heads), hand: share(i, hands), arm: share(i, arms), foot: share(i, feet), leg: share(i, legs) }));
  const yellow: V = [1, 0.69, 0], navy: V = [0.12, 0.17, 0.27], white: V = [1, 1, 1];
  const skin = middleOf(seen.filter((c, i) => where[i].hand > 0.9 && apart(c, yellow) > 0.35 && apart(c, white) > 0.2)), hair = middleOf(seen.filter((_, i) => where[i].head > 0.9 && P(i)[1] > J.Head[1] + 0.22));
  const kind = (c: V, w: { head: number; arm: number; leg: number; hand: number }, y: number) => {
    const least = (list: [number, V][]) => list.reduce((a, b) => (apart(c, b[1]) < apart(c, a[1]) ? b : a))[0];
    if (w.leg > 0.5) return y < 0.2 ? least([[LEGS, navy], [SHOE, white], [SHOE, [0.8, 0.75, 0.78]]]) : LEGS;
    if (w.hand > 0.5) return least([[TOP, yellow], [SKIN, skin]]);
    if (w.head > 0.5 && y > J.Head[1] + 0.24) return HAIR;
    if (w.head > 0.5) return least([[TOP, yellow], [SKIN, skin], [HAIR, hair], [FACE, white], [FACE, [0.8, 0.25, 0.2]]]);
    return least([[TOP, yellow], [TOP, white], [SKIN, skin], [TOP, navy]]);
  };
  // Corners at one spot belong together, although the picture has a seam there.
  const spots = new Map<string, number>(), one = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const p = P(i), key = p.map((v) => Math.round(v * 5000)).join(); let s = spots.get(key); if (s === undefined) spots.set(key, (s = i)); one[i] = s; }
  // The picture is smudged along its seams, so the middles of the triangles say what is where, and a corner is what most of those around it are.
  const faces = shape.index.length / 3, face = new Uint8Array(faces), votes = new Float32Array(n * 7), IN = [[1 / 3, 1 / 3], [0.5, 0.25], [0.25, 0.5], [0.25, 0.25]];
  const shareOf = (t: number[]) => { const w = { head: 0, arm: 0, leg: 0, hand: 0 }; for (const v of t) for (const k of ["head", "arm", "leg", "hand"] as const) w[k] += where[v][k] / 3; return w; };
  for (let f = 0; f < faces; f++) {
    if (!(f & 1023)) yield;
    const t = [0, 1, 2].map((k) => shape.index[f * 3 + k]), w = shareOf(t), y = (P(t[0])[1] + P(t[1])[1] + P(t[2])[1]) / 3, count = new Uint8Array(7);
    IN.forEach(([a, b], i) => { const c = 1 - a - b; count[kind(at(uv[t[0] * 2] * a + uv[t[1] * 2] * b + uv[t[2] * 2] * c, uv[t[0] * 2 + 1] * a + uv[t[1] * 2 + 1] * b + uv[t[2] * 2 + 1] * c), w, y)] += i ? 2 : 3; });
    face[f] = count.indexOf(Math.max(...count));
    const [a, b, c] = t.map(P), big = Math.hypot((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    for (const v of t) votes[one[v] * 7 + face[f]] += big;
  }
  yield;
  const what = Uint8Array.from({ length: n }, (_, i) => { let k = 0; for (let q = 1; q < 7; q++) if (votes[one[i] * 7 + q] > votes[one[i] * 7 + k]) k = q; return k; });
  // The hair is the one large dark piece. Eyes and brows are as dark, but small.
  for (let f = 0; f < faces; f++) { const t = [0, 1, 2].map((k) => shape.index[f * 3 + k]); for (const v of t) if (face[f] === what[v]) seen[v] = at(t.reduce((q, k) => q + uv[k * 2] * (k === v ? 0.6 : 0.2), 0), t.reduce((q, k) => q + uv[k * 2 + 1] * (k === v ? 0.6 : 0.2), 0)); }
  const root = Uint32Array.from({ length: n }, (_, i) => i), top = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < shape.index.length; i += 3) { const t = [0, 1, 2].map((k) => one[shape.index[i + k]]); for (const [a, b] of [[t[0], t[1]], [t[1], t[2]]]) if (what[a] === HAIR && what[b] === HAIR) root[top(a)] = top(b); }
  const size = new Map<number, number>(); for (let i = 0; i < n; i++) if (one[i] === i && what[i] === HAIR) size.set(top(i), (size.get(top(i)) ?? 0) + 1);
  const mane = new Uint8Array(n); for (let i = 0; i < n; i++) if (what[one[i]] === HAIR && (size.get(top(one[i])) ?? 0) > 60) mane[i] = 1;
  for (let i = 0; i < n; i++) if (what[i] === HAIR && !mane[i]) what[i] = FACE;
  // The picture has no room between its pieces, so each piece is drawn a little smaller than its place.
  yield;
  const inner = uv.slice(), edges = new Map<number, number[]>(), pushes = new Float32Array(n * 2);
  for (let i = 0; i < shape.index.length; i += 3) for (let k = 0; k < 3; k++) { const a = shape.index[i + k], b_ = shape.index[i + ((k + 1) % 3)], key = Math.min(a, b_) * n + Math.max(a, b_); if (edges.has(key)) edges.set(key, []); else edges.set(key, [a, b_, shape.index[i + ((k + 2) % 3)]]); }
  for (const e of edges.values()) if (e.length) { const [a, b_, c] = e, x = uv[b_ * 2] - uv[a * 2], y = uv[b_ * 2 + 1] - uv[a * 2 + 1], l = Math.hypot(x, y) || 1, s = Math.sign(-y * (uv[c * 2] - uv[a * 2]) + x * (uv[c * 2 + 1] - uv[a * 2 + 1])) || 1; for (const v of [a, b_]) { pushes[v * 2] += (-y / l) * s; pushes[v * 2 + 1] += (x / l) * s; } }
  for (let i = 0; i < n; i++) { const l = Math.hypot(pushes[i * 2], pushes[i * 2 + 1]); if (l > 1e-6) for (let k = 0; k < 2; k++) inner[i * 2 + k] += ((pushes[i * 2 + k] / l) * 1.2) / WIDE; }
  // Which corner each point of the picture lies between.
  const N = WIDE * WIDE, from = new Uint32Array(N), /** How far outside its piece a point lies, in points of the picture. The nearest piece has it. */ off = new Float32Array(N).fill(Infinity), lies = new Float32Array(N * 2), part = new Uint8Array(N), arm = new Float32Array(N), own = new Uint8Array(N * 3);
  const reach = Float32Array.from({ length: n }, (_, i) => (where[i].arm > 0.5 ? armAt(P(i)) : -1));
  function armAt(p: V) { const s = p[0] > 0 ? "Left" : "Right"; return chain(p, [J[`${s}Arm`], J[`${s}ForeArm`], J[`${s}Hand`]]).u; }
  yield;
  for (let i = 0; i < shape.index.length; i += 3) {
    if (!(i % 384)) yield;
    const t = [0, 1, 2].map((k) => shape.index[i + k]), [a, b, c] = t.map((v) => [inner[v * 2] * WIDE - 0.5, inner[v * 2 + 1] * WIDE - 0.5]), area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-9) continue;
    const some = t.some((v) => mane[v]), w = shareOf(t), main = face[i / 3] === HAIR && !some ? FACE : face[i / 3], may = new Set([main, ...t.map((v) => what[v])]);
    // One point more on every side, so that no seam shows.
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 1)), x1 = Math.min(WIDE - 1, Math.ceil(Math.max(a[0], b[0], c[0]) + 1)), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 1)), y1 = Math.min(WIDE - 1, Math.ceil(Math.max(a[1], b[1], c[1]) + 1));
    const pull = Math.min(0.3, 0.75 * Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1])) / Math.abs(area)), slack = 1.2 * Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1])) / Math.abs(area);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const wb = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area, wc = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area, wa = 1 - wb - wc, inside = Math.min(wa, wb, wc), o = y * WIDE + x;
      const out = Math.max(0, (-inside * 1.2) / slack);
      if (inside < -slack * 1.25 || (part[o] && out >= off[o])) continue;
      off[o] = out;
      from[o] = i; lies[o * 2] = wb; lies[o * 2 + 1] = wc;
      const high = shape.position[t[0] * 3 + 1] * wa + shape.position[t[1] * 3 + 1] * wb + shape.position[t[2] * 3 + 1] * wc;
      // Its color comes from a little further in, away from the smudged seam.
      let [ka, kb, kc] = [Math.max(pull, wa), Math.max(pull, wb), Math.max(pull, wc)]; const all = ka + kb + kc; ka /= all; kb /= all; kc /= all;
      const color = at(uv[t[0] * 2] * ka + uv[t[1] * 2] * kb + uv[t[2] * 2] * kc, uv[t[0] * 2 + 1] * ka + uv[t[1] * 2 + 1] * kb + uv[t[2] * 2 + 1] * kc); let m = kind(color, w, high);
      if (m === HAIR && !some) m = FACE;
      if (w.head > 0.5 ? m === TOP && !may.has(TOP) : !may.has(m)) m = main;
      part[o] = m; arm[o] = Math.max(-1, reach[t[0]] * wa + reach[t[1]] * wb + reach[t[2]] * wc);
      for (let k = 0; k < 3; k++) own[o * 3 + k] = color[k] * 255;
    }
  }
  yield;
  // The rig puts the bones of the lower leg near its front. These are the middles of the legs themselves.
  const shins = (["Left", "Right"] as const).map((side) => { const sign = side === "Left" ? 1 : -1, middle = (y: number): V => { let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let i = 0; i < n; i++) { const p = P(i); if (what[i] !== LEGS || p[0] * sign < 0 || Math.abs(p[1] - y) > 0.025) continue; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); } return x0 > x1 ? [J[`${side}Leg`][0], y, J[`${side}Leg`][2]] : [(x0 + x1) / 2, y, (z0 + z1) / 2]; }; const hip = J[`${side}UpLeg`], a = middle(J[`${side}Leg`][1]), c = middle(J[`${side}Leg`][1] * 0.6 + J[`${side}Foot`][1] * 0.4), d = middle(J[`${side}Foot`][1] + 0.02); return [[hip[0], hip[1], (a[2] + hip[2]) / 2 + 0.004] as V, a, c, d]; });
  /** The front of the face beside the nose. */
  let brow = -9; for (let i = 0; i < n; i++) { const p = P(i), x = Math.abs(p[0] - J.Head[0]); if (where[i].head > 0.9 && what[i] !== HAIR && x > 0.03 && x < 0.07 && Math.abs(p[1] - J.Head[1] - 0.11) < 0.03) brow = Math.max(brow, p[2]); }
  return { shape, uv, inner, names, J, B, what, where, seen, reach, from, lies, part, arm, own, skin, hair, one, shins, brow };
}

/** The nearest spot on a chain of joints: how many joints along it is, and how far from it. */
function chain(p: V, l: V[]) {
  let best = Infinity, u = 0, q: V = l[0];
  for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i], b = l[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], raw = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), t = hold(raw), c: V = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t], far = apart(p, c);
    if (far < best) { best = far; u = i + t; q = c; }
  }
  return { u, far: best, q };
}
const together = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - (h * h * k) / 4; };

/** How a garment sits: how much thicker than the body it is along the trunk, an arm (0 the shoulder, 1 the elbow, 2 the wrist) and a leg (0 the hip, 1 the knee, 2 the ankle). */
type Fit = { trunk: (h: number) => number; arm: (u: number) => number; leg: (u: number) => number };
/** The body without clothes: half its width and depth from the hips (0) to the neck (1), and how thick its arms and legs are, in meters. */
const HALF = [[-0.4, 0.13], [-0.1, 0.14], [0, 0.138], [0.32, 0.117], [0.66, 0.13], [0.85, 0.118], [0.97, 0.07], [1.05, 0.05]] as const, DEEP = [[-0.4, 0.105], [0, 0.108], [0.32, 0.096], [0.66, 0.108], [0.85, 0.088], [0.97, 0.062], [1.05, 0.05]] as const;
const ARM = [[0, 0.05], [0.9, 0.039], [1.15, 0.039], [2, 0.026]] as const, LEG = [[0, 0.07], [0.3, 0.078], [0.95, 0.054], [1.35, 0.055], [2, 0.036]] as const;

/** Moves whatever is cloth onto a smooth body with this outfit on. `out` gets the new spots and directions. */
function* fit(b: Body, look: Look, sits: { top: Fit; legs: Fit }, moved: (i: number) => boolean, position: Float32Array, normal: Float32Array) {
  const { J } = b, low = J.Hips[1], high = J.neck[1] - low, back = (y: number) => along([[J.Hips[1], J.Hips[2]], [J.Spine01[1], J.Spine01[2]], [J.neck[1], J.neck[2]]], y) + along([[low, 0.016], [low + high * 0.7, 0.012], [low + high, 0]], y);
  const waist = look.woman ? 0.012 : 0, belly = look.belly ?? 0;
  for (const s of [1, -1] as const) {
    const side = s > 0 ? "Left" : "Right", arm = [J[`${side}Arm`], J[`${side}ForeArm`], J[`${side}Hand`]], leg = b.shins[s > 0 ? 0 : 1];
    const n = b.shape.position.length / 3;
    for (let i = 0; i < n; i++) {
      if (!(i & 255)) yield;
      const x = b.shape.position[i * 3];
      if ((x >= 0 ? 1 : -1) !== s || !moved(i)) continue;
      const w = b.where[i], sit = b.what[i] === LEGS ? sits.legs : sits.top, limb = w.arm > 0.75 && b.reach[i] > 0.45 ? 1 : w.leg > 0.5 && b.shape.position[i * 3 + 1] < leg[0][1] - 0.1 ? 2 : 0;
      const far = (p: V) => {
        const onArm = () => { const c = chain(p, arm); return c.far - along(ARM, c.u) - sit.arm(c.u); }, onLeg = () => { const c = chain(p, leg), u = c.u < 1 ? c.u : c.u < 2 ? 1 + (c.u - 1) * 0.4 : 1.4 + (c.u - 2) * 0.6; return c.far - along(LEG, u) - sit.leg(u); };
        if (limb === 1) return onArm();
        if (limb === 2) return onLeg();
        const h = (p[1] - low) / high, trunk = sit.trunk(h), z = p[2] - back(p[1]), wide = along(HALF, h) + trunk - waist * ease(0.75, 0.3, Math.abs(h - 0.32) * 2) + (look.woman ? 0.004 * ease(0.3, 0, Math.abs(h)) : 0), deep = along(DEEP, h) + trunk + (z > 0 ? belly * ease(0.5, 0, Math.abs(h - 0.22)) + (look.woman ? 0.014 * ease(0.2, 0, Math.abs(h - 0.68)) : 0) : 0);
        let d = (Math.hypot((p[0] - J.Hips[0]) / wide, z / deep) - 1) * Math.min(wide, deep);
        d = Math.max(d, p[1] - J.neck[1] - 0.03);
        const shoulders = chain(p, [J.RightArm, J.Spine, J.LeftArm]), neck = chain(p, [J.Spine, J.neck, J.Head]);
        d = together(d, shoulders.far - 0.046 - trunk * 0.7, 0.05);
        d = together(d, neck.far - 0.046 - (p[1] < J.neck[1] ? trunk * 0.4 : 0), 0.04);
        d = together(d, onArm(), 0.03);
        return p[1] < low - 0.02 ? together(d, onLeg(), 0.03) : d;
      };
      let p: V = [x, b.shape.position[i * 3 + 1], b.shape.position[i * 3 + 2]], g: V = [0, 1, 0];
      for (let t = 0; t < 7; t++) {
        const d = far(p), e = 0.002; g = [(far([p[0] + e, p[1], p[2]]) - d) / e, (far([p[0], p[1] + e, p[2]]) - d) / e, (far([p[0], p[1], p[2] + e]) - d) / e];
        const long = Math.max(0.2, g[0] ** 2 + g[1] ** 2 + g[2] ** 2), much = hold(d / long, -0.05, 0.05);
        p = [p[0] - g[0] * much, p[1] - g[1] * much, p[2] - g[2] * much];
        if (Math.abs(d) < 0.0004) break;
      }
      const l = Math.hypot(...g) || 1;
      position.set(p, i * 3); normal.set(g.map((v) => v / l), i * 3);
    }
  }
}

/** Everything that is added to a body, piece by piece: a skirt, a hat, a bag. */
function sewing(b: Body, base: Shape) {
  const P: number[] = [], N: number[] = [], BONE: number[] = [], W: number[] = [], C: number[] = [], I: number[] = [], first = base.position.length / 3;
  type Hold = string | ((p: V) => [string, number][]);
  /** A sheet of corners, `rows` by `cols`. `paint` colors a corner. */
  const sheet = (rows: number, cols: number, at: (r: number, c: number) => V, bone: Hold, color: number | ((r: number, c: number, p: V) => number), { round = true, both = false }: { round?: boolean; both?: boolean } = {}) => {
    const from = first + P.length / 3, spots: V[][] = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => at(r / (rows - 1), c / (round ? cols : cols - 1))));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const p = spots[r][c], get = (y: number, x: number) => spots[hold(y, 0, rows - 1)][round ? (x + cols) % cols : hold(x, 0, cols - 1)], a = get(r + 1, c), d = get(r - 1, c), e = get(r, c + 1), f = get(r, c - 1);
      const u = [a[0] - d[0], a[1] - d[1], a[2] - d[2]], v = [e[0] - f[0], e[1] - f[1], e[2] - f[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(m[0], m[1], m[2]);
      P.push(...p); if (l < 1e-9) { const o = spots[r ? rows - 1 : 0].reduce((s, q) => [s[0] + q[0] / cols, s[1] + q[1] / cols, s[2] + q[2] / cols], [0, 0, 0]), i = spots[r ? r - 1 : 1].reduce((s, q) => [s[0] + q[0] / cols, s[1] + q[1] / cols, s[2] + q[2] / cols], [0, 0, 0]), k = Math.hypot(o[0] - i[0], o[1] - i[1], o[2] - i[2]) || 1; N.push((o[0] - i[0]) / k, (o[1] - i[1]) / k, (o[2] - i[2]) / k); } else N.push(m[0] / l, m[1] / l, m[2] / l);
      const held = typeof bone === "string" ? [[bone, 1] as [string, number]] : bone(p); for (let k = 0; k < 4; k++) { BONE.push(held[k] ? b.B[held[k][0]] : 0); W.push(held[k]?.[1] ?? 0); }
      C.push(...rgb(typeof color === "number" ? color : color(r / (rows - 1), c / cols, p)));
    }
    const wide = round ? cols : cols - 1;
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c < wide; c++) { const q = from + r * cols + c, w = from + r * cols + ((c + 1) % cols), e = q + cols, f = w + cols; I.push(q, e, w, w, e, f); if (both) I.push(q, w, e, w, f, e); }
  };
  /** Something round and closed, from the top down. */
  const ball = (o: V, r: V, bone: Hold, color: number | ((r: number, c: number, p: V) => number), { from = 0, to = 1, rows = 9, cols = 14, both = false } = {}) => sheet(rows, cols, (t, c) => { const a = mix(from, to, t) * Math.PI, w = c * 2 * Math.PI; return [o[0] + r[0] * Math.sin(a) * Math.sin(w), o[1] + r[1] * Math.cos(a), o[2] + r[2] * Math.sin(a) * Math.cos(w)]; }, bone, color, { both });
  /** A tube through some spots, with its thickness at each, closed at both ends. */
  const tube = (l: [V, number][], bone: Hold, color: number | ((r: number, c: number, p: V) => number), cols = 8, flat = 1) => {
    const list: [V, number][] = [[l[0][0], 0.0001], ...l, [l[l.length - 1][0], 0.0001]];
    sheet(list.length, cols, (t, c) => {
      const i = Math.round(t * (list.length - 1)), [o, r] = list[i], q = list[Math.min(list.length - 1, i + 1)][0], s = list[Math.max(0, i - 1)][0], d: V = [q[0] - s[0], q[1] - s[1], q[2] - s[2]], k = Math.hypot(...d) || 1, y = d.map((v) => v / k), side: V = Math.abs(y[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0];
      const e = [side[1] * y[2] - side[2] * y[1], side[2] * y[0] - side[0] * y[2], side[0] * y[1] - side[1] * y[0]], m = Math.hypot(...e) || 1, u = e.map((v) => v / m), v = [y[1] * u[2] - y[2] * u[1], y[2] * u[0] - y[0] * u[2], y[0] * u[1] - y[1] * u[0]], a = c * 2 * Math.PI;
      return [0, 1, 2].map((n) => o[n] + (u[n] * Math.cos(a) * flat + v[n] * Math.sin(a)) * r) as V;
    }, bone, color);
  };
  const box = (o: V, r: V, bone: Hold, color: number, turn = 0) => {
    const s = Math.sin(turn), c = Math.cos(turn);
    for (let k = 0; k < 3; k++) for (const e of [1, -1]) {
      const from = first + P.length / 3, u = (k + 1) % 3, v = (k + 2) % 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q: V = [0, 0, 0], m: V = [0, 0, 0]; q[k] = e * r[k]; q[u] = i * r[u]; q[v] = j * r[v]; m[k] = e; const z = (a: V): V => [a[0] * c - a[1] * s, a[0] * s + a[1] * c, a[2]], w = z(q); P.push(o[0] + w[0], o[1] + w[1], o[2] + w[2]); N.push(...z(m)); const p: V = [o[0] + w[0], o[1] + w[1], o[2] + w[2]], held = typeof bone === "string" ? [[bone, 1] as [string, number]] : bone(p); for (let n = 0; n < 4; n++) { BONE.push(held[n] ? b.B[held[n][0]] : 0); W.push(held[n]?.[1] ?? 0); } C.push(...rgb(color)); }
      I.push(...(e > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((n) => from + n));
    }
  };
  const done = (): Shape => { const add = <T extends Float32Array | Uint8Array | Uint32Array>(a: T, l: number[]) => { const o = new (a.constructor as new (n: number) => T)(a.length + l.length); o.set(a); o.set(l, a.length); return o; }; return { position: add(base.position, P), normal: add(base.normal, N), bone: add(base.bone, BONE), weight: add(base.weight, W), color: add(base.color, C), index: add(base.index, I) }; };
  return { sheet, ball, tube, box, done };
}

/** Dresses a body. Gives the figure, with corners added at its end, and the picture for the corners that it had before. */
export function* dressWork(b: Body, look: Look, /** Leaves out the picture, for someone who is only seen from some way off. */ plain = false): Generator<void, { shape: Shape; uv: Float32Array; picture: Uint8Array | null }> {
  const { J } = b, n = b.shape.position.length / 3, position = b.shape.position.slice(), normal = b.shape.normal.slice(), top = look.top, legs = look.legs, low = J.Hips[1], high = J.neck[1] - low, H = J.Head;
  const hooded = top.kind === "hoodie", jeans = legs.kind === "jeans", sleeve = top.sleeve ?? (hooded ? 2.2 : top.kind === "tee" ? 0.62 : top.kind === "tank" ? -1 : 2.1), hem = legs.kind === "shorts" ? legs.hem ?? 0.85 : legs.kind === "skirt" ? 0.25 : 2.2, thick = { hoodie: 0.02, tee: 0.011, tank: 0.005, sweat: 0.019, shirt: 0.014, jacket: 0.024, puffer: 0.036 }[top.kind];
  const loose = { jeans: 0.014, chinos: 0.012, shorts: 0.016, leggings: 0.002, joggers: 0.016, wide: 0.02, skirt: -0.004 }[legs.kind];
  const tucked = legs.waist !== undefined && !top.over;
  const topFit: Fit = { trunk: (h) => thick + (tucked ? 0 : 0.013 * ease(0.45, -0.1, h)), arm: (u) => (u < sleeve ? thick * 0.62 + (sleeve < 1.5 ? 0.007 * hold(u / sleeve) : 0) - (top.kind === "sweat" || top.kind === "puffer" ? 0.008 * ease(1.82, 1.95, u) : 0) : 0), leg: () => thick * 0.6 };
  // Legs under a skirt or a long coat are a little thinner, so that no knee comes through.
  const under = Math.max(legs.kind === "skirt" ? (legs.length ?? 0.85) - 0.12 : 0, top.tails ? top.tails - 0.12 : 0);
  const legFit: Fit = { trunk: () => 0.006, arm: () => 0, leg: (u) => (u < under ? -0.026 : u < hem ? loose + (legs.kind === "wide" ? 0.032 * ease(0.6, 1.9, u) : legs.kind === "chinos" ? 0.008 * ease(1.2, 1.9, u) : legs.kind === "joggers" ? 0.012 * ease(1, 1.6, u) - 0.018 * ease(1.8, 1.95, u) : legs.kind === "shorts" ? 0.008 * hold(u / hem) : 0) : 0) };
  yield* fit(b, look, { top: topFit, legs: legFit }, (i) => { const w = b.what[i]; return w === TOP ? !hooded : w === LEGS ? !jeans : w === SKIN && !hooded && b.where[i].hand < 0.5 && b.shape.position[i * 3 + 1] < H[1] - 0.045; }, position, normal);

  let round: V = [0.127, 0.152, 0.142];
  yield;
  // The head: hair that is cut, grows or hides under a hat.
  const hair = look.hair ?? {}, skull: V = [H[0], H[1] + 0.128, H[2] + 0.026], hat = look.hat, brim = H[1] + (hat?.kind === "band" ? 9 : 0.19);
  const line = (z: number) => brim - (z - skull[2]) * -0.12, cut = hold(hair.cut ?? 0);
  for (let i = 0; i < n; i++) if (b.what[i] === HAIR || (hat && b.where[i].head > 0.9 && b.shape.position[i * 3 + 1] > line(b.shape.position[i * 3 + 2]) - 0.004)) {
    let p: V = [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]];
    const q = p.map((v, k) => (v - skull[k]) / round[k]) as V, far = Math.hypot(...q), under = hat && p[1] > line(p[2]) - 0.02, much = Math.max(b.what[i] === HAIR ? cut : 0, under ? 1 : 0), thin = under ? 0.99 : 1 + (hair.left ?? 0.05);
    if (far > thin && much) { const s = mix(1, thin / far, much), d = q.map((v, k) => v / round[k]) as V, l = Math.hypot(...d) || 1; p = p.map((v, k) => skull[k] + (v - skull[k]) * s) as V; for (let k = 0; k < 3; k++) normal[i * 3 + k] = mix(normal[i * 3 + k], d[k] / l, much); }
    if (hair.long && p[1] < H[1] + 0.1 && p[2] < skull[2] + 0.06) { const down = H[1] + 0.1 - p[1]; p[1] -= down * hair.long; if (p[1] < J.Spine[1] + 0.06) p[2] = Math.min(p[2], mix(p[2], J.Spine[2] - 0.115 - thick, ease(J.Spine[1] + 0.1, J.Spine[1], p[1]))); p[0] = H[0] + (p[0] - H[0]) * (1 - 0.12 * hold(down * 6)); }
    position.set(p, i * 3);
  }
  // A hat is as large as the head under it.
  let grow = 1; if (hat) for (let i = 0; i < n; i++) if (b.where[i].head > 0.9 && b.what[i] !== HAIR && position[i * 3 + 1] > line(position[i * 3 + 2])) grow = Math.max(grow, Math.hypot(...[0, 1, 2].map((k) => (position[i * 3 + k] - skull[k]) / round[k])));
  round = round.map((v) => v * Math.min(1.14, grow)) as V;
  const base: Shape = { position, normal, bone: b.shape.bone, weight: b.shape.weight, color: new Float32Array(n * 3).fill(-1), index: b.shape.index }, s = sewing(b, base);

  const mane = hair.color ?? null, dark = mane === null ? b.hair : rgb(mane), asHex = (c: V) => (Math.round(hold(c[0]) * 255) << 16) | (Math.round(hold(c[1]) * 255) << 8) | Math.round(hold(c[2]) * 255), locks = asHex(dark), tone = look.skin ?? 1, bare = b.skin.map((v, k) => hold(v * tone * [1, 0.98, 0.96][tone < 1 ? k : 0])) as V;
  if (hair.bun) s.ball([H[0], H[1] + (hair.bun === "high" ? 0.29 : 0.17), H[2] - (hair.bun === "high" ? 0.045 : 0.15)], [0.058, 0.055, 0.055], "Head", locks);
  if (hair.tails) for (const e of [1, -1]) { s.tube([[[H[0] + e * 0.115, H[1] + 0.2, H[2] - 0.05], 0.022], [[H[0] + e * 0.165, H[1] + 0.19, H[2] - 0.06], 0.04], [[H[0] + e * 0.19, H[1] + 0.11, H[2] - 0.055], 0.043], [[H[0] + e * 0.185, H[1] + 0.03, H[2] - 0.045], 0.03], [[H[0] + e * 0.178, H[1] - 0.02, H[2] - 0.04], 0.009]], "Head", locks, 9); s.ball([H[0] + e * 0.13, H[1] + 0.198, H[2] - 0.055], [0.02, 0.028, 0.028], "Head", hair.tails, { rows: 6, cols: 9 }); }
  if (hair.braid) { const y = H[1] + 0.1, z = H[2] - 0.14; for (let i = 0; i < 7; i++) s.ball([H[0] + (i % 2 ? 0.008 : -0.008), y - i * 0.036, z - 0.012 - Math.min(i, 3) * 0.006 - thick], [0.03 - i * 0.0014, 0.026, 0.026], (p) => { const t = ease(H[1], J.Spine01[1], p[1]); return [["Head", 1 - t], ["Spine", t]]; }, locks, { rows: 6, cols: 8 }); s.ball([H[0], y - 7 * 0.036, z - 0.03 - thick], [0.017, 0.012, 0.017], "Spine", hair.braid, { rows: 5, cols: 8 }); }
  if (hat) {
    const c = hat.color, o: V = [skull[0], brim - 0.012, skull[2] - 0.004], [w, d] = [round[0] + 0.012, round[2] + 0.012], tip = skull[1] + round[1] - o[1];
    if (hat.kind === "cap") {
      s.ball(o, [w, tip + 0.018, d], "Head", (_, q) => (hat.trim && Math.abs(q - 0.5) > 0.36 ? hat.trim : c), { to: 0.5, rows: 8, cols: 20 });
      const e = hat.back ? -1 : 1; for (const y of [0, -0.007]) s.sheet(4, 11, (r, q) => { const a = (q - 0.5) * 2.1, far = 1 + r * 0.62 * Math.cos(a * 1.25); return [o[0] + e * Math.sin(a) * w * mix(1, far, 0.35), o[1] + y + 0.004 - r * r * 0.02 + Math.abs(q - 0.5) * -0.012, o[2] + e * Math.cos(a) * d * far]; }, "Head", hat.trim ?? c, { round: false, both: true });
    } else if (hat.kind === "beanie") { s.ball([o[0], o[1] + 0.004, o[2]], [w + 0.004, tip + 0.035, d + 0.004], "Head", c, { to: 0.5, rows: 8, cols: 18 }); s.sheet(5, 18, (r, q) => { const a = q * 2 * Math.PI, bulge = 0.012 * Math.sin(r * Math.PI) + 0.004; return [o[0] + Math.sin(a) * (w + bulge), o[1] + 0.024 - r * 0.05, o[2] + Math.cos(a) * (d + bulge)]; }, "Head", hat.trim ?? c); if (hat.pompom) s.ball([o[0], o[1] + tip + 0.055, o[2]], [0.034, 0.034, 0.034], "Head", hat.pompom, { rows: 7, cols: 10 }); }
    else if (hat.kind === "straw") { s.sheet(8, 20, (r, q) => { const a = q * 2 * Math.PI, k = r < 0.25 ? r / 0.25 : 1, up = r < 0.25 ? 1 : 1 - (r - 0.25) / 0.75; return [o[0] + Math.sin(a) * w * mix(0.001, mix(0.86, 1.02, 1 - up), k), o[1] + (tip + 0.035) * up, o[2] + Math.cos(a) * d * mix(0.001, mix(0.86, 1.02, 1 - up), k)]; }, "Head", (r) => (r > 0.7 ? hat.trim ?? c : c)); s.sheet(4, 24, (r, q) => { const a = q * 2 * Math.PI, far = 1 + r * 0.62; return [o[0] + Math.sin(a) * w * far, o[1] + 0.003 - r * 0.028 + 0.012 * r * Math.cos(2 * a), o[2] + Math.cos(a) * d * far]; }, "Head", c, { both: true }); }
    else if (hat.kind === "helmet") { s.ball(o, [w + 0.012, tip + 0.035, d + 0.012], "Head", (_, q) => (Math.min(q, 1 - q, Math.abs(q - 0.5)) < 0.03 ? hat.trim ?? c : c), { to: 0.5, rows: 8, cols: 24 }); s.sheet(3, 24, (r, q) => { const a = q * 2 * Math.PI, far = 1.08 + r * (Math.cos(a) > 0 ? 0.12 + 0.2 * Math.cos(a) : 0.12); return [o[0] + Math.sin(a) * w * far, o[1] + 0.002 - r * 0.012, o[2] + Math.cos(a) * d * far]; }, "Head", c, { both: true }); }
    else if (hat.kind === "beret") { s.ball([o[0] + 0.018, o[1] + 0.052, o[2] - 0.012], [w + 0.034, 0.048, d + 0.022], "Head", c, { rows: 8, cols: 20 }); s.sheet(3, 18, (r, q) => { const a = q * 2 * Math.PI; return [o[0] + Math.sin(a) * (w + 0.002), o[1] + 0.045 - r * 0.045, o[2] + Math.cos(a) * (d + 0.002)]; }, "Head", c); s.tube([[[o[0] + 0.018, o[1] + 0.095, o[2] - 0.012], 0.005], [[o[0] + 0.02, o[1] + 0.115, o[2] - 0.012], 0.004]], "Head", c, 6); }
    else s.sheet(4, 20, (r, q) => { const a = q * 2 * Math.PI, bulge = 0.007 + 0.004 * Math.sin(r * Math.PI); return [skull[0] + Math.sin(a) * (round[0] + bulge), H[1] + 0.222 - r * 0.036 - 0.02 * (1 - Math.cos(a)) * 0.5, skull[2] + Math.cos(a) * (round[2] + bulge)]; }, "Head", c);
  }
  if (look.shades) { const y = H[1] + 0.112, z = b.brow + 0.006; for (const e of [1, -1]) { s.ball([H[0] + e * 0.047, y, z - 0.006], [0.04, 0.03, 0.013], "Head", look.shades, { rows: 7, cols: 12 }); s.box([H[0] + e * 0.108, y + 0.008, z - 0.062], [0.003, 0.004, 0.062], "Head", look.shades); } s.box([H[0], y + 0.006, z], [0.014, 0.004, 0.004], "Head", look.shades); }

  // Skirts, dresses and the tails of a coat, which follow the hips and both thighs.
  const swing = (p: V): [string, number][] => { const t = 0.94 * ease(low - 0.02, low - 0.26, p[1]), knee = t * 0.45 * ease(J.LeftLeg[1] + 0.06, J.LeftLeg[1] - 0.18, p[1]), left = ease(-0.075, 0.075, p[0] - J.Hips[0]), out: [string, number][] = [["Hips", 1 - t], ["LeftUpLeg", (t - knee) * left], ["RightUpLeg", (t - knee) * (1 - left)], [left > 0.5 ? "LeftLeg" : "RightLeg", knee]]; return out; };
  const flow = (from: number, to: number, start: number, flare: number, color: number | ((r: number, c: number, p: V) => number), folds: number, open = 0) => s.sheet(typeof color === "number" ? 9 : 30, open ? 29 : typeof color === "number" ? 32 : 84, (r, q) => { const a = open ? open + q * (2 * Math.PI - 2 * open) : q * 2 * Math.PI, y = mix(from, to, r), h = (from - low) / high, w = along(HALF, h) + start + flare * r ** 0.8, d = along(DEEP, h) + start + flare * r ** 0.8 * 0.92, wave = 1 + folds * r * Math.cos(a * 9), z = along([[J.LeftLeg[1], J.LeftLeg[2]], [low, J.Hips[2]]], y) + 0.016; return [J.Hips[0] + Math.sin(a) * w * wave, y, z + Math.cos(a) * d * wave]; }, swing, color, { round: !open, both: true });
  const at = (h: number) => low + high * h, knee = J.LeftLeg[1], pattern = (g: { color: number; second?: number; pattern?: string }) => !g.pattern ? g.color : (_r: number, _c: number, p: V) => asHex(printed(g, p, Math.atan2(p[0] - J.Hips[0], p[2] - J.Hips[2])));
  if (legs.kind === "skirt") flow(at(0.14), mix(low, knee, legs.length ?? 0.85), top.kind === "tank" || top.kind === "tee" ? 0.012 : 0.02, legs.flare ?? 0.07, pattern(legs), legs.folds ?? 0.03);
  if (top.tails) flow(at(0.06), mix(low, knee, top.tails), thick + 0.014, 0.03, pattern(top), 0, top.open ? 0.16 : 0.03);
  if (top.collar) { const y = J.neck[1] - 0.004, z = J.neck[2] + 0.004; s.sheet(3, 15, (r, q) => { const a = 0.35 + q * (2 * Math.PI - 0.7), w = 0.052 + thick * 0.3 + r * 0.022; return [J.neck[0] + Math.sin(a) * w * 1.06, y + 0.012 - r * 0.026 - 0.014 * Math.cos(a), z + Math.cos(a) * w * 1.1]; }, "Spine", top.collar, { round: false, both: true }); }
  if (look.scarf) for (const [y, r] of [[0, 0.072], [-0.026, 0.08]]) s.sheet(6, 16, (t, q) => { const a = q * 2 * Math.PI, v = t * 2 * Math.PI, w = r + thick * 0.3 + 0.017 * Math.cos(v); return [J.neck[0] + Math.sin(a) * w, J.neck[1] + 0.012 + y - 0.02 * Math.cos(a) + 0.02 * Math.sin(v), J.neck[2] + 0.004 + Math.cos(a) * w]; }, "Spine", look.scarf);
  const back = J.Spine01[2] - 0.098 - thick, front = J.Spine01[2] + 0.142 + thick;
  if (look.pack) {
    const c = look.pack, t = J.Spine01[1] + 0.02; s.ball([J.Spine01[0], t, back - 0.045], [0.115, 0.155, 0.075], "Spine01", c, { rows: 10, cols: 16 }); s.ball([J.Spine01[0], t - 0.055, back - 0.095], [0.078, 0.068, 0.04], "Spine01", c, { rows: 8, cols: 12 });
    for (const e of [1, -1]) { const x = e * 0.075; s.tube([[[x, t + 0.1, back - 0.01], 0.016], [[x, J.LeftArm[1] + 0.062 + thick * 0.7, J.Spine[2] - 0.02], 0.016], [[x, J.LeftArm[1] + 0.042 + thick * 0.7, J.Spine[2] + 0.066], 0.016], [[x * 1.05, t + 0.03, front - 0.006], 0.015], [[x * 1.5, t - 0.07, front - 0.055], 0.013], [[x * 1.6, t - 0.09, back + 0.05], 0.012]], "Spine01", c, 6, 0.6); }
  }
  if (look.bag) { const h = J.RightHand, f = J.RightForeArm, d = [h[0] - f[0], h[1] - f[1], h[2] - f[2]].map((v, _, l) => v / Math.hypot(...l)) as V, p = (t: number, x = 0, z = 0): V => [h[0] + d[0] * t + x * -d[1], h[1] + d[1] * t + x * d[0], h[2] + d[2] * t + z], a = Math.atan2(d[1], d[0]) + Math.PI / 2; for (const e of [1, -1]) s.tube([[p(0.075, 0, e * 0.012), 0.005], [p(0.12, 0, e * 0.05), 0.005], [p(0.19, 0, e * 0.075), 0.005]], "RightHand", look.bag, 5); s.box(p(0.31), [0.045, 0.125, 0.115], "RightHand", look.bag, a); }
  if (look.case) { const h = J.RightHand, f = J.RightForeArm, d = [h[0] - f[0], h[1] - f[1], h[2] - f[2]].map((v, _, l) => v / Math.hypot(...l)) as V, a = Math.atan2(d[1], d[0]) + Math.PI / 2, p = (t: number): V => [h[0] + d[0] * t, h[1] + d[1] * t, h[2] + d[2] * t]; s.box(p(0.1), [0.008, 0.012, 0.045], "RightHand", 0x1a1a1a, a); s.box(p(0.22), [0.035, 0.105, 0.16], "RightHand", look.case, a); }

  yield;
  // A child has a larger head for its size.
  const shape = s.done(), uv = new Float32Array((shape.position.length / 3) * 2); uv.set(b.inner);
  if (look.child) { const grow = look.child.head, set = new Set(["Head", "head_end", "headfront"].map((k) => b.B[k])), o: V = [H[0], H[1] - 0.05, H[2]]; for (let i = 0; i < shape.position.length / 3; i++) { let w = 0; for (let k = 0; k < 4; k++) if (set.has(shape.bone[i * 4 + k])) w += shape.weight[i * 4 + k]; if (w) for (let k = 0; k < 3; k++) shape.position[i * 3 + k] = o[k] + (shape.position[i * 3 + k] - o[k]) * mix(1, grow, w); } }

  /** The color at a spot of the body. */
  function printed(g: { color: number; second?: number; pattern?: string }, p: V, turn: number): V {
    const a = rgb(g.color), c = rgb(g.second ?? g.color), y = p[1] - low, x = p[0] - J.Hips[0];
    switch (g.pattern) {
      case "stripes": return stripe(y, 0.045) < 0.36 ? c : a;
      case "bands": return stripe(y, 0.12) < 0.5 ? c : a;
      case "check": { const u = stripe(turn * 0.13 + (Math.abs(x) > 0.15 ? x : 0), 0.05) < 0.42 ? 1 : 0, v = stripe(y, 0.05) < 0.42 ? 1 : 0; return a.map((q, k) => mix(q, c[k], (u + v) * 0.5)) as V; }
      case "dots": { const u = turn * 0.13 + (Math.abs(x) > 0.15 ? x : 0), row = Math.floor(y / 0.07), fx = stripe(u + (row % 2) * 0.035, 0.07) - 0.5, fy = stripe(y, 0.07) - 0.5; return Math.hypot(fx, fy) < 0.27 ? c : a; }
      case "chest": return y > high * 0.52 && y < high * 0.68 ? c : a;
      case "yoke": return y > high * 0.62 ? c : a;
      default: return a;
    }
  }
  const paint = (part: number, p: V, u: number, own: ArrayLike<number>): ArrayLike<number> => {
    const y = p[1], x = p[0] - J.Hips[0], h = (y - low) / high, z = p[2] - mix(J.Hips[2], J.neck[2], hold(h)), turn = Math.atan2(x, z);
    if (part === HAIR) return mane === null ? own : dark.map((v, k) => v + (own[k] - b.hair[k]) * 0.8);
    if (part === SKIN && (hooded || y > H[1] - 0.045 || Math.abs(x) > 0.36)) return tone === 1 ? own : [own[0] * tone, own[1] * tone, own[2] * tone];
    if (part === FACE) return own;
    if (part === SHOE) return y < 0.026 ? rgb(look.shoes.sole ?? 0xe9e7e2) : (own[0] + own[1] + own[2] < 1.7 ? rgb(look.shoes.color).map((v) => v * 0.62) : rgb(look.shoes.color));
    if (part === LEGS && y < low - 0.04) {
      if (y > J.LeftUpLeg[1] + 0.02 && top.over) return rgb(top.color);
      const t = y > knee ? (J.LeftUpLeg[1] - y) / (J.LeftUpLeg[1] - knee) : 1 + (knee - y) / (knee - J.LeftFoot[1]);
      if (t > hem) return t > 2 - (look.socks?.high ?? 0.12) ? rgb(look.socks?.color ?? 0xf2f2ee) : bare;
      if (legs.stripe) { const l = b.shins[p[0] > 0 ? 0 : 1], c = chain(p, l).q; if (Math.abs(p[0]) > Math.abs(c[0]) && Math.abs(p[2] - c[2]) < 0.012) return rgb(legs.stripe); }
      if (legs.kind === "shorts" && legs.second && t > hem - 0.07) return rgb(legs.second);
      if (legs.patches && Math.abs(t - 1) < 0.16 && z > 0) return rgb(legs.patches);
      if (jeans) { const c = rgb(legs.color); return t > 1.86 ? c.map((v) => v * 1.25 + 0.03) : c.map((v) => v * (0.92 + 0.16 * ease(0.5, 0, Math.abs(t - 0.55)) * (z > 0 ? 1 : 0))); }
      return rgb(legs.color);
    }
    // From here on it is the trunk or an arm.
    const arm = u > 0.05;
    if (arm && u > sleeve) return bare;
    const ring = Math.hypot(x, (p[2] - J.neck[2]) * 0.9);
    if (!hooded) {
      if (!arm && top.kind === "tank" && ((h > 0.5 && Math.abs(x) > 0.084 + 0.05 * ease(0.8, 0.52, h)) || (Math.abs(x) < 0.044 + 0.012 * ease(0.8, 1, h) && h > (z > 0 ? 0.76 : 0.86)))) return bare;
      if (arm && top.kind === "tank") return bare;
      if (h > 0.8 && ring < (top.neck ?? 0.062) + (z > 0 ? 0.008 : -0.004)) return y > J.neck[1] - 0.012 || !top.inner ? bare : rgb(top.inner);
      if (top.vee && z > 0 && Math.abs(x) < (h - (1 - top.vee)) * 0.24) { if (top.tie && Math.abs(x) < 0.013 + 0.012 * hold((0.8 - h) * 1.6)) return rgb(top.tie); return top.inner ? rgb(top.inner) : bare; }
      if (top.open && z > 0 && Math.abs(x) < 0.034 + (h > 0.6 ? (h - 0.6) * 0.1 : 0) && !arm) return rgb(top.inner ?? 0xffffff);
      if (top.lapel && z > 0 && !arm && top.vee && Math.abs(x) < (h - (1 - top.vee)) * 0.24 + 0.022 && h > 1 - top.vee) return rgb(top.lapel);
    } else if (own[0] + own[1] + own[2] > 2.7) return rgb(top.second ?? 0xffffff);
    if (!arm && h < (legs.waist ?? -0.2) && !top.over) return h > (legs.waist ?? -0.2) - 0.05 && look.belt ? rgb(look.belt) : legs.kind === "skirt" ? rgb(legs.color) : rgb(legs.color);
    if (top.bib && !arm && z > 0 && Math.abs(x) < 0.082 && h < 0.66) return Math.abs(x) < 0.04 && h > 0.42 && h < 0.56 ? top.bibPocket ? rgb(top.bibPocket) : rgb(top.bib) : rgb(top.bib);
    if (top.bib && !arm && (h < 0.2 || (Math.abs(Math.abs(x) - 0.066) < 0.017 && h > 0.3))) return rgb(top.bib);
    if (top.vest && !arm) { const bright = Math.abs(h - 0.3) < 0.055 || Math.abs(h - 0.02) < 0.055 || (h > 0.35 && Math.abs(Math.abs(x) - 0.07) < 0.016); return Math.abs(x) < 0.006 && z > 0 ? [0.3, 0.3, 0.3] : rgb(bright ? 0xdfe3e2 : top.vest); }
    if (top.kind === "puffer" && stripe(arm ? u * 0.2 : y, 0.052) < 0.1) return rgb(top.color).map((v) => v * 0.68);
    if (top.zip && !arm && z > 0 && Math.abs(x) < 0.005) return rgb(top.zip);
    if (top.buttons && !arm && z > 0 && Math.abs(x) < 0.013) return Math.abs(x) < 0.0055 && Math.abs(stripe(h, 0.17) - 0.5) < 0.04 ? rgb(top.buttons) : rgb(top.color).map((v) => v * 0.93);
    if (arm && top.arms !== undefined) return rgb(top.arms);
    if (arm && top.cuff && u > Math.min(sleeve, 2) - 0.13) return rgb(top.cuff);
    if (arm && top.line && Math.abs(p[2] - (J.LeftArm[2] + 0.008)) < 0.011 && y > mix(J.LeftArm[1], J.LeftHand[1], hold(u / 2))) return rgb(top.line);
    if (top.number !== undefined && !arm && digit(top.number, x * (z > 0 ? 1 : -1), h, z > 0 ? 0.042 : 0.068)) return rgb(top.second ?? 0xffffff);
    if (top.cuff && !arm && h < -0.1) return rgb(top.cuff);
    return printed(top, p, turn);
  };
  // The simpler figures show the same outfit without a picture.
  const spot: V = [0, 0, 0], tint = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) spot[k] = position[i * 3 + k]; tint.set(Array.from(paint(b.what[i], spot, b.reach[i], b.seen[i]), (v) => hold(v)), i * 3); }
  shape.color.set(tint);
  if (plain) return { shape, uv, picture: null };
  const picture = new Uint8Array(WIDE * WIDE * 4), own: V = [0, 0, 0], N = WIDE * WIDE;
  for (let o = 0; o < N; o++) { if (!(o & 8191)) yield; const q = o * 4; picture[q + 3] = 255; if (!b.part[o]) { picture[q] = picture[q + 1] = picture[q + 2] = 128; continue; } const f = b.from[o], [u, v, w] = [b.shape.index[f] * 3, b.shape.index[f + 1] * 3, b.shape.index[f + 2] * 3], wv = b.lies[o * 2], ww = b.lies[o * 2 + 1], wu = 1 - wv - ww;
    for (let k = 0; k < 3; k++) { spot[k] = position[u + k] * wu + position[v + k] * wv + position[w + k] * ww; own[k] = b.own[o * 3 + k] / 255; } const c = paint(b.part[o], spot, b.arm[o], own); for (let k = 0; k < 3; k++) picture[q + k] = hold(c[k]) * 255; }
  return { shape, uv, picture };
}

/** Digits of 3 by 5 squares. */
const DIGITS = [0b111101101101111, 0b010110010010111, 0b111001111100111, 0b111001111001111, 0b101101111001001, 0b111100111001111, 0b111100111101111, 0b111001001010010, 0b111101111101111, 0b111101111001111];
function digit(number: number, x: number, h: number, size: number) {
  const list = String(number), wide = size * (list.length * 4 - 1) / 3, left = wide / 2 - -x, col = Math.floor((left / size) * 3), row = Math.floor(((0.62 - h) * 0.36) / (size / 3));
  if (col < 0 || row < 0 || row > 4) return false;
  const n = Math.floor(col / 4), c = col % 4;
  return n < list.length && c < 3 && Boolean((DIGITS[+list[n]] >> (14 - row * 3 - c)) & 1);
}

/** A figure with fewer shapes: all corners in one small cube become one, with the mean of their places, directions and colors. It needs no picture, so nothing smears where the picture has a seam. `size` is in the units of `position`. */
export function coarser(s: Shape, size: number): Shape {
  const at = new Map<string, number>(), to = new Uint32Array(s.position.length / 3), sums: number[][] = [];
  for (let i = 0; i < to.length; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => s.position[i * 3 + k]), key = `${Math.floor(x / size)},${Math.floor(y / size)},${Math.floor(z / size)}`;
    let n = at.get(key);
    if (n === undefined) { n = sums.length; at.set(key, n); sums.push([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, i]); }
    to[i] = n;
    const o = sums[n];
    for (let k = 0; k < 3; k++) { o[k] += s.position[i * 3 + k]; o[3 + k] += s.normal[i * 3 + k]; o[6 + k] += s.color[i * 3 + k]; }
    o[9]++;
  }
  const n = sums.length, out: Shape = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), bone: new Uint8Array(n * 4), weight: new Float32Array(n * 4), color: new Float32Array(n * 3), index: new Uint32Array(0) };
  sums.forEach((o, i) => {
    const long = Math.hypot(o[3], o[4], o[5]) || 1;
    for (let k = 0; k < 3; k++) { out.position[i * 3 + k] = o[k] / o[9]; out.normal[i * 3 + k] = o[3 + k] / long; out.color[i * 3 + k] = o[6 + k] / o[9]; }
    // The bones of one of the corners, because a mean of bones has no meaning.
    for (let k = 0; k < 4; k++) { out.bone[i * 4 + k] = s.bone[o[10] * 4 + k]; out.weight[i * 4 + k] = s.weight[o[10] * 4 + k]; }
  });
  const list: number[] = [], seen = new Set<string>();
  for (let i = 0; i < s.index.length; i += 3) {
    const [a, b, c] = [to[s.index[i]], to[s.index[i + 1]], to[s.index[i + 2]]];
    if (a === b || b === c || a === c) continue;
    const low = Math.min(a, b, c), turned = low === a ? `${a},${b},${c}` : low === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (!seen.has(turned)) { seen.add(turned); list.push(a, b, c); }
  }
  out.index = Uint32Array.from(list);
  return out;
}
