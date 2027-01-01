// Gives every street of a place the height of a real one. The laser scan has the ground every meter, with every kerb, parked car and bank in it, and a street that follows it point by point bumps under a car.
// All streets and bridges are worked out together, as one net: each is a smooth line close to what was measured, and streets that meet share one height.

/** How long a wave in a street must be to stay, in meters. Shorter ones are noise of the scan, and nobody builds them. */
const WAVE = 46;
/** How far the scan may be off in one spot before it counts for less, in meters. */
const TRUST = 0.12;
/** Beyond the curb the ground is as level as the street for this many meters, which is the size of a square of the finest ground, so no corner of a bank reaches into the roadway. */
const APRON = 2.2, WALK = 1.4, FADE = 2;

/** Whether a spot lies in one of the tunnels, between its two ends and its walls, or closer to them than `room`. With less than no room it is the ground over it, also beside its walls. */
export const inTunnel = (tunnels, x, z, room = 0) => tunnels.some(({ from: a, to: b, width }) => { const dx = b[0] - a[0], dz = b[1] - a[1], long = Math.hypot(dx, dz), t = ((x - a[0]) * dx + (z - a[1]) * dz) / long, off = Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / long; return t > -room && t < long + room && off < (room < 0 ? 12 : width / 2 + room); });
const MOUTH = 4.5, meets = (tunnels, points) => tunnels.filter(({ from, to }) => [points[0], points.at(-1)].some(([x, z]) => [from, to].some((e) => Math.hypot(x - e[0], z - e[1]) < MOUTH)));

/**
 * The net of streets, with a point about every meter. `lines` are { half, points: [x, z][], up(x, z), trust } in meters, where `up` gives the measured height or NaN, and `trust` says how much it counts.
 * Answers with the same lines as { x, z, dx, dz, up }[], with their graded heights.
 */
export function gradeNet(lines, { wave = WAVE } = {}) {
  const xs = [], zs = [], seen = [], trust = [], at = new Map(), ways = [], bends = [], ends = new Map();
  const add = (x, z, line) => { xs.push(x); zs.push(z); seen.push(line.up(x, z, line)); trust.push(line.trust ?? (line.firm?.(x, z) ? 6 : 1)); return xs.length - 1; };
  for (const line of lines) {
    const way = [];
    line.points.forEach(([x, z], i) => {
      const key = `${x},${z}`; let n = at.get(key);
      if (n === undefined) at.set(key, (n = add(x, z, line)));
      // Where a bridge meets a street, the street knows better.
      else if (!Number.isFinite(seen[n]) || (line.trust ?? 1) > trust[n]) { const up = line.up(x, z, line); if (Number.isFinite(up)) { seen[n] = up; trust[n] = line.trust ?? 1; } }
      if (i) { const [px, pz] = line.points[i - 1], long = Math.hypot(x - px, z - pz), m = Math.max(1, Math.round(long)); for (let k = 1; k < m; k++) way.push(add(px + ((x - px) * k) / m, pz + ((z - pz) * k) / m, line)); }
      if (way.at(-1) !== n) way.push(n);
    });
    ways.push(way);
    for (let i = 1; i + 1 < way.length; i++) bends.push([way[i - 1], way[i], way[i + 1]]);
    if (way.length > 1) for (const [n, o] of [[way[0], way[1]], [way.at(-1), way.at(-2)]]) { if (!ends.has(n)) ends.set(n, []); ends.get(n).push(o); }
  }
  // A street that the map cut in two goes on as smoothly as before.
  for (const [n, list] of ends) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j], ux = xs[n] - xs[a], uz = zs[n] - zs[a], vx = xs[b] - xs[n], vz = zs[b] - zs[n], c = (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1); if (c > 0.85) bends.push([a, n, b]);
  }
  // Two streets that run into each other without a shared corner, as at the end of a lane, are level where they overlap.
  const own1 = new Int32Array(xs.length).fill(-1), halves = lines.map((l) => (l.trust ? -Infinity : l.half)), squares = new Map(), CELL = 8, side = (v) => Math.floor(v / CELL), links = []; ways.forEach((way, w) => { for (const i of way) own1[i] = w; });
  xs.forEach((x, i) => { const k = `${side(x)},${side(zs[i])}`, l = squares.get(k); if (l) l.push(i); else squares.set(k, [i]); });
  xs.forEach((x, i) => { const best = new Map(); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of squares.get(`${side(x) + a},${side(zs[i]) + b}`) ?? []) { if (own1[j] <= own1[i]) continue; const d = Math.hypot(xs[j] - x, zs[j] - zs[i]), room = halves[own1[i]] + halves[own1[j]] + 1; if (d < room && Math.abs(seen[i] - seen[j]) < 1.6 && d < (best.get(own1[j])?.[0] ?? Infinity)) best.set(own1[j], [d, j, 1 - d / room]); } for (const [, j, w] of best.values()) links.push([i, j, w]); });
  const n = xs.length, stiff = (wave / (2 * Math.PI)) ** 4, rows = new Int32Array((bends.length + links.length) * 3), parts = new Float64Array((bends.length + links.length) * 3);
  links.forEach(([a, b, w], i) => { const s = Math.sqrt(w * 6); rows.set([a, b, b], (bends.length + i) * 3); parts.set([s, -s, 0], (bends.length + i) * 3); });
  bends.forEach(([a, b, c], i) => { const p = Math.max(0.3, Math.hypot(xs[b] - xs[a], zs[b] - zs[a])), q = Math.max(0.3, Math.hypot(xs[c] - xs[b], zs[c] - zs[b])), w = Math.sqrt(stiff * ((p + q) / 2)) * (2 / (p + q)); rows.set([a, b, c], i * 3); parts.set([w / p, -w / p - w / q, w / q], i * 3); });
  const h = new Float64Array(n), own = Float64Array.from(seen, (v, i) => (Number.isFinite(v) ? trust[i] : 0)), goal = Float64Array.from(seen, (v) => (Number.isFinite(v) ? v : 0));
  // A spot without a height starts at the closest one on its street.
  for (const way of ways) for (const list of [way, [...way].reverse()]) { let last = NaN; for (const i of list) { if (own[i]) last = goal[i]; else if (Number.isFinite(last) && !h[i]) h[i] = last; } }
  for (let i = 0; i < n; i++) if (own[i]) h[i] = goal[i];
  const weight = own.slice(), times = (v, out) => { for (let i = 0; i < n; i++) out[i] = (weight[i] + 1e-7) * v[i]; for (let r = 0; r < rows.length; r += 3) { const a = rows[r], b = rows[r + 1], c = rows[r + 2], s = parts[r] * v[a] + parts[r + 1] * v[b] + parts[r + 2] * v[c]; out[a] += parts[r] * s; out[b] += parts[r + 1] * s; out[c] += parts[r + 2] * s; } };
  const diagonal = new Float64Array(n), g = new Float64Array(n), d = new Float64Array(n), q = new Float64Array(n), z = new Float64Array(n);
  for (let round = 0; round < 7; round++) {
    // What lies far from the line counts for less each time: a bank beside the road, a bridge over it, a gap above a stream.
    if (round) for (let i = 0; i < n; i++) weight[i] = own[i] && (own[i] > 5 ? own[i] : own[i] / (1 + ((h[i] - goal[i]) / TRUST) ** 2));
    for (let i = 0; i < n; i++) diagonal[i] = weight[i] + 1e-7; for (let r = 0; r < rows.length; r++) diagonal[rows[r]] += parts[r] ** 2;
    times(h, q); let rz = 0; for (let i = 0; i < n; i++) { g[i] = weight[i] * goal[i] + 1e-7 * h[i] - q[i]; z[i] = g[i] / diagonal[i]; d[i] = z[i]; rz += g[i] * z[i]; }
    const until = rz * 1e-9; for (let k = 0; k < 900 && rz > until && rz > 1e-12; k++) { times(d, q); let dq = 0; for (let i = 0; i < n; i++) dq += d[i] * q[i]; const a = rz / dq; let next = 0; for (let i = 0; i < n; i++) { h[i] += a * d[i]; g[i] -= a * q[i]; z[i] = g[i] / diagonal[i]; next += g[i] * z[i]; } const b = next / rz; rz = next; for (let i = 0; i < n; i++) d[i] = z[i] + b * d[i]; }
  }
  return ways.map((way) => way.map((i, k) => { const a = way[Math.max(0, k - 1)], b = way[Math.min(way.length - 1, k + 1)], long = Math.hypot(xs[b] - xs[a], zs[b] - zs[a]) || 1; return { x: xs[i], z: zs[i], dx: (xs[b] - xs[a]) / long, dz: (zs[b] - zs[a]) / long, up: h[i], seen: seen[i] }; }));
}

/** The corners of a scene's line, in meters east and south. */
const corners = (l, step) => Array.from({ length: Math.floor(l.length / step) }, (_, i) => [l[i * step] / 2, -l[i * step + 1] / 2]);

/**
 * Grades the ground below streets, as whoever built them did, and the decks of bridges with it. Beyond its curbs a ditch stays a ditch and a bank stays a bank. `roads` and `decks` are those of a scene.
 * `above(x, z, deck)` gives the top of a bridge where it was measured. `fixed` are the decks whose own heights are right, such as those of a 3D model. `walk(x, z)` says where a sidewalk is paved: it lies level with its street, also below a wall. `firm(x, z)` says where the scan is right even if it bumps, as on a railway that the street crosses. Streets that end at one of the `tunnels` leave the ground over it alone. Answers with how many spots changed, which of them lie on a street, and the lines of the decks.
 */
export function gradeStreets(roads, real, side, half, { decks = [], above = null, fixed = new Set(), tunnels = [], firm = () => false, walk = null } = {}) {
  const gap = (2 * half) / (side - 1), up = (x, z) => { const u = (x + half) / gap, v = (z + half) / gap, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * side + i, list = real; return i < 0 || j < 0 || i + 1 >= side || j + 1 >= side ? NaN : (list[k] * (1 - a) + list[k + 1] * a) * (1 - b) + (list[k + side] * (1 - a) + list[k + side + 1] * a) * b; };
  const middle = (read, h) => (x, z, { dir }) => { const [dx, dz] = dir(x, z), v = [-0.7, -0.35, 0, 0.35, 0.7].map((t) => read(x - dz * h * t, z + dx * h * t)).sort((a, b) => a - b); return v.some((q) => !Number.isFinite(q)) ? NaN : v[2]; };
  /** Which way a line runs at a spot on it. */
  const dirOf = (points) => (x, z) => { let best = Infinity, out = [1, 0]; for (let i = 1; i < points.length; i++) { const [a, b] = points[i - 1], dx = points[i][0] - a, dz = points[i][1] - b, l = dx * dx + dz * dz; if (!l) continue; const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / l)), d = Math.hypot(a + dx * t - x, b + dz * t - z); if (d < best - 1e-9) { best = d; out = [dx / Math.sqrt(l), dz / Math.sqrt(l)]; } } return out; };
  const lines = roads.map(([w, ...l]) => { const points = corners(l, 2), read = middle(up, w / 2), through = meets(tunnels, points); return { half: w / 2, points, through, firm, dir: dirOf(points), up: (x, z, line) => (inTunnel(through, x, z, 3) ? NaN : read(x, z, line)) }; });
  const over = decks.map(([w, ...l], i) => { const points = corners(l, 3), h = points.map((_, k) => l[k * 3 + 2] / 2), read = above && middle((x, z) => above(x, z, i), w / 2); return { half: w / 2, points, dir: dirOf(points), trust: fixed.has(i) ? 50 : 0.6, up: fixed.has(i) || !read ? (x, z) => { const k = points.findIndex(([a, b]) => a === x && b === z); return k < 0 ? NaN : h[k]; } : read }; });
  const ways = gradeNet([...lines, ...over]), street = ways.slice(0, lines.length);
  const most = new Float32Array(side * side), sum = new Float32Array(side * side), sums = new Float32Array(side * side), by = new Float32Array(side * side), byAll = new Float32Array(side * side), EVEN = 7;
  street.forEach((way, r) => {
    const { half: h, through } = lines[r], tilts = way.map(({ x, z, dx, dz }) => { let s = 0, d2 = 0, n = 0; const mid = up(x, z); for (const t of [-0.8, -0.4, 0.4, 0.8]) { const v = up(x - dz * h * t, z + dx * h * t); if (Math.abs(v - mid) < 0.25) { s += (v - mid) * h * t; d2 += (h * t) ** 2; n++; } } return n > 2 ? s / d2 : 0; });
    way.forEach(({ x, z, dx, dz, up: level }, i) => {
      let tilt = 0, n = 0; for (let k = Math.max(0, i - EVEN); k <= Math.min(way.length - 1, i + EVEN); k++) { tilt += tilts[k]; n++; } tilt = Math.max(-0.06, Math.min(0.06, tilt / n)) * Math.min(1, i / 5, (way.length - 1 - i) / 5);
      const R = h + WALK + FADE + (walk ? 1.2 : 0), u = (x + half) / gap, v = (z + half) / gap, m = Math.ceil(R / gap);
      for (let q = Math.max(0, Math.floor(v) - m); q <= Math.min(side - 1, Math.ceil(v) + m); q++) for (let c = Math.max(0, Math.floor(u) - m); c <= Math.min(side - 1, Math.ceil(u) + m); c++) {
        const ex = (c - u) * gap, ez = (q - v) * gap, along = ex * dx + ez * dz, off = -ex * dz + ez * dx, away = Math.hypot(ex, ez); if (away > R || (Math.abs(along) > 1.2 && i && i < way.length - 1)) continue;
        // Over the mouth of an underpass the ground stays as high as it is.
        if (through.length && inTunnel(through, x + ex, z + ez, -0.3)) continue;
        const k = q * side + c, out = Math.max(Math.abs(off), away) - h, t = level + tilt * Math.max(-h, Math.min(h, off)), jump = Math.abs(real[k] - t); if (!Number.isFinite(jump)) continue;
        // On the street itself and right beside it. A street wins over the edge of another one.
        if (out < 0.3) { const w = 1 / (0.05 + (away / h) ** 2); sum[k] += w; sums[k] += w * t; continue; }
        const trod = walk && out > WALK && jump > 0.12 && walk(x + ex, z + ez); if (out > APRON && jump > 0.35 && !trod) continue;
        const fade = trod || (out <= APRON && jump > 0.35) ? 1 : Math.min(1, Math.max(0, 1 - (out - WALK) / FADE)), w = fade / (0.2 + out) ** 5; if (!w) continue;
        by[k] += w; byAll[k] += w * t; if (fade > most[k]) most[k] = fade;
      }
    });
  });
  let changed = 0; const paved = new Uint8Array(side * side);
  for (let k = 0; k < real.length; k++) { if (sum[k]) { real[k] = sums[k] / sum[k]; paved[k] = 1; changed++; } else if (by[k]) { real[k] = real[k] * (1 - most[k]) + (byAll[k] / by[k]) * most[k]; if (most[k] === 1) paved[k] = 1; changed++; } }
  return { changed, paved, street, decks: ways.slice(lines.length) };
}

/** A deck with its graded heights, and a corner wherever a straight line would leave them by more than a few centimeters. */
export function deckOf([w, ...l], way) {
  const keep = new Set([0, way.length - 1]), old = corners(l, 3); way.forEach((p, i) => { if (old.some(([x, z]) => x === p.x && z === p.z)) keep.add(i); });
  const cut = (a, b) => { let worst = 0.03, at = -1; for (let i = a + 1; i < b; i++) { const v = way[a].up + ((way[b].up - way[a].up) * (i - a)) / (b - a), d = Math.abs(way[i].up - v); if (d > worst) { worst = d; at = i; } } if (at > 0) { keep.add(at); cut(a, at); cut(at, b); } };
  const first = [...keep].sort((a, b) => a - b); first.forEach((b, i) => { if (i) cut(first[i - 1], b); });
  return [w, ...[...keep].sort((a, b) => a - b).flatMap((i) => [Math.round(way[i].x * 20) / 10, Math.round(-way[i].z * 20) / 10, Math.round(way[i].up * 200) / 100])];
}
