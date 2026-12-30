// Fences, walls and gates of houses, on the limits of their plots.
// The limits are real and come from the land register. Nobody maps what stands on them, and at one height per meter the laser rarely tells a wall from a car, so almost all of these are guesses and say so.
import { FENCES } from "../engine/country-format.mjs";

const SOURCE = { name: "DGFiP and IGN, Parcellaire Express", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/parcellaire-express-pci", used: "Limits of the plots that fences and gates stand on" };
export { SOURCE as PLOTS };

/** The same number from 0 to 1 for the same spot, so a rebuild changes nothing. */
const dice = (a, b) => { const s = Math.sin(Math.round(a) * 12.9898 + Math.round(b) * 78.233) * 43758.5453; return s - Math.floor(s); };

/**
 * `plots` are outlines in meters, `fill` runs a function for each cell of an outline, and the grids have a cell for each meter: `up` plants, `solid` what else stands, `built` houses, `street` roads and paths. `paved` tells of a spot whether the network of streets covers it, where a place has one.
 * Returns `fences` as [kind, height, ...spots], and `gates` as [kind, x, z, turn, width].
 */
export function fencesOf({ plots, houses, half, fill, up, solid, built, street, paved = () => false }) {
  const n = half * 2, cell = (x, z) => Math.floor(z + half) * n + Math.floor(x + half), owner = new Int32Array(n * n), done = new Uint8Array(n * n), fences = [], gates = [];
  plots.forEach((p, i) => fill([p.ring], half, (c, r) => { owner[r * n + c] = i + 1; }));
  // A plot counts as a home's when a house stands on it and it's no larger than a big garden.
  const homes = new Map();
  for (const h of houses) { const x = h.reduce((s, q) => s + q[0], 0) / h.length, z = h.reduce((s, q) => s + q[1], 0) / h.length, o = owner[cell(x, z)]; if (o && plots[o - 1].area > 150 && plots[o - 1].area < 4000 && !homes.has(o)) homes.set(o, [x, z]); }
  const around = (grid, k) => grid[k] || grid[k - 1] || grid[k + 1] || grid[k - n] || grid[k + n];
  for (const [o, house] of homes) {
    const { ring } = plots[o - 1], spots = [];
    ring.forEach((b, i) => {
      const a = ring.at(i - 1), long = Math.hypot(b[0] - a[0], b[1] - a[1]), [dx, dz] = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)], count = Math.max(1, Math.round(long));
      const outside = [1, -1].map((s) => owner[cell(a[0] + (dx * long) / 2 - dz * 1.6 * s, a[1] + (dz * long) / 2 + dx * 1.6 * s)] === o).indexOf(false), sign = outside === 1 ? -1 : 1;
      for (let k = 0; k < count; k++) {
        const t = ((k + 0.5) / count) * long, x = a[0] + dx * t, z = a[1] + dz * t, c = cell(x, z), beyond = [1.6, 3].map((d) => cell(x - dz * d * sign, z + dx * d * sign)), beside = [3, -3].map((d) => cell(x - dz * d, z + dx * d));
        spots.push({ x, z, dx, dz, edge: i, c, front: beyond.every((q) => !owner[q]), plant: !!around(up, c), built: !!around(built, c), taken: !!around(done, c), solid: around(solid, c) && !beside.some((q) => solid[q]) ? around(solid, c) : 0, road: !!street[c] || [-0.5, 0, 0.5].some((t) => paved(x + dx * t, z + dz * t) || paved(x + dx * t + dz * 0.25 * sign, z + dz * t - dx * 0.25 * sign)) });
      }
    });
    if (spots.length < 12 || spots.length > 600) continue;
    for (const s of spots) done[s.c] = 1;
    // Stretches of the same kind, along one side of the plot at a time.
    const kindOf = (s) => (s.built || s.road ? "no" : s.plant ? "plant" : s.taken ? "no" : s.front ? "front" : "side"), runs = [];
    for (const s of spots) { const kind = kindOf(s), last = runs.at(-1); if (last && last.kind === kind && last.spots.at(-1).edge === s.edge) last.spots.push(s); else runs.push({ kind, spots: [s] }); }
    // The gate goes into a gap of the hedge as wide as a car if there is one, or else in front of the house.
    const wide = runs.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === "front" && r.spots.length >= 3), gap = wide.find(({ r, i }) => r.spots.length <= 6 && runs.at(i - 1)?.kind === "plant" && runs[(i + 1) % runs.length]?.kind === "plant");
    let gate = null;
    const from = gap ?? wide.filter(({ r }) => r.spots.length >= 6).sort((p, q) => Math.min(...p.r.spots.map((s) => Math.hypot(s.x - house[0], s.z - house[1]))) - Math.min(...q.r.spots.map((s) => Math.hypot(s.x - house[0], s.z - house[1]))))[0];
    const taste = dice(house[0], house[1]), open = !gap && taste < 0.22;
    if (from && !open) {
      const list = from.r.spots, mid = gap ? list[list.length >> 1] : list.slice(3, -3).sort((p, q) => Math.hypot(p.x - house[0], p.z - house[1]) - Math.hypot(q.x - house[0], q.z - house[1]))[0] ?? list[list.length >> 1];
      gate = { ...mid, width: gap ? Math.min(4.5, list.length) : 3.6 };
      gates.push([1 + Math.floor(dice(house[1], house[0]) * 3), mid.x, mid.z, (Math.atan2(mid.dz, mid.dx) * 180) / Math.PI, gate.width]);
    }
    for (const r of runs) {
      if (r.kind !== "front" && r.kind !== "side") continue;
      const seen = r.spots.filter((s) => s.solid).map((s) => s.solid).sort((a, b) => a - b), sure = r.spots.length >= 6 && seen.length > r.spots.length * 0.75;
      // Some gardens have no fence toward the street, and a few none toward their neighbors.
      if (!sure && (r.spots.length < 3 || (r.kind === "front" ? open : dice(r.spots[0].x, r.spots[0].z) < 0.15))) continue;
      const kind = sure ? FENCES.wall : r.kind === "front" ? [FENCES.wallGuess, FENCES.railGuess, FENCES.meshGuess][Math.floor(taste * 2.99)] : FENCES.meshGuess, high = sure ? Math.min(20, seen[seen.length >> 1]) : kind === FENCES.meshGuess ? 14 : 6 + Math.round(taste * 5);
      let piece = [];
      const close = () => { if (piece.length > 1) { const [a, b] = [piece[0], piece.at(-1)]; fences.push([kind, high, a.x - a.dx / 2, a.z - a.dz / 2, b.x + b.dx / 2, b.z + b.dz / 2]); } piece = []; };
      for (const s of r.spots) { if (gate && Math.hypot(s.x - gate.x, s.z - gate.z) < gate.width / 2 + 0.4) close(); else piece.push(s); }
      close();
    }
  }
  return { fences, gates };
}
