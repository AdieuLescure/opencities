// Streams and ditches of a French place, from the lines that IGN keeps (BD TOPO), moved onto the lowest ground that its laser scan saw beside them.
import { STREAMS } from "../engine/country-format.mjs";
import { inside, METERS } from "./geo.mjs";

export const WATERS = { name: "IGN, BD TOPO", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/bdtopo", used: "Streams, ditches and small bridges" };
const STEP = 3, /** How far a line may lie from its stream, in meters. */ OFF = 6, /** The same where the ground falls all the way to it. */ FAR = 20;
/** The open water of a stream every meter, so nothing slips between two spots. */
export const openWater = ({ spots }) => spots.flatMap((s, i) => { const n = spots[i + 1]; return s.shut ? [] : !n || n.shut ? [s] : [0, 1 / 3, 2 / 3].map((t) => ({ x: s.x + (n.x - s.x) * t, z: s.z + (n.z - s.z) * t, y: s.y + (n.y - s.y) * t, wide: s.wide + (n.wide - s.wide) * t })); });
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/**
 * Each stream as { kind, spots: [{ x, z, y, wide, shut }] } with the height of its water. `shut` is where it runs under a road or a field.
 * `lines` are BD TOPO's records, `real` the bare ground on `side` by `side` spots, and `ponds` the outlines of water that the map draws as areas.
 */
export function streamsOf(lines, real, side, half, [lat, lon], ponds = []) {
  const kx = METERS * Math.cos((lat * Math.PI) / 180), gap = (2 * half) / (side - 1), out = [];
  const up = (x, z) => { const u = (x + half) / gap, v = (z + half) / gap, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * side + i; return i < 0 || j < 0 || i + 1 >= side || j + 1 >= side ? NaN : (real[k] * (1 - a) + real[k + 1] * a) * (1 - b) + (real[k + side] * (1 - a) + real[k + side + 1] * a) * b; };
  for (const { geometry, properties: p } of lines) {
    // A pipe is out of sight, the wide river is drawn as an area, and a line through a pond only joins its two ends.
    if (p.nature === "Conduit buse" || p.position_par_rapport_au_sol !== "0" || p.fictif === true || p.classe_de_largeur === "Plus de 50 m") continue;
    const big = p.classe_de_largeur === "Entre 5 et 15 m", kind = p.persistance === "Permanent" ? STREAMS.water : STREAMS.damp;
    for (const line of geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates) {
      const at = line.map(([e, n]) => [(e - lon) * kx, (lat - n) * METERS]); if (p.sens_de_l_ecoulement === "Sens inverse") at.reverse();
      const spots = [];
      for (let i = 1, left = 0; i < at.length; i++) { const [a, b] = [at[i - 1], at[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = left; for (; t < long; t += STEP) spots.push({ x: a[0] + ((b[0] - a[0]) * t) / long, z: a[1] + ((b[1] - a[1]) * t) / long }); left = t - long; }
      if (spots.length < 4) continue;
      // The lowest ground across the line, evened out along it, so one low spot doesn't bend the stream.
      const across = spots.map((_, i) => { const a = spots[Math.max(0, i - 2)], b = spots[Math.min(spots.length - 1, i + 2)], long = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [-(b.z - a.z) / long, (b.x - a.x) / long]; });
      const slid = spots.map((s, i) => { let best = 0, low = Infinity; for (let d = -OFF; d <= OFF; d += 0.5) { const h = up(s.x + across[i][0] * d, s.z + across[i][1] * d) + Math.abs(d) * 0.03; if (h < low) { low = h; best = d; } }
        // Where the ground still falls at the end of that search, the line lies on the bank. The bed is at the foot of the slope, where the ground rises again.
        if (OFF - Math.abs(best) < 1) { const way = Math.sign(best); let foot = best, least = low; for (let d = Math.abs(best); d <= FAR + 4; d += 0.5) { const h = up(s.x + across[i][0] * d * way, s.z + across[i][1] * d * way); if (d <= FAR && h < least) { least = h; foot = d * way; } else if (h > least + 0.35) return foot; } }
        return best; });
      const even = slid.map((_, i) => median(slid.slice(Math.max(0, i - 3), i + 4))), calm = even.map((_, i) => { const l = even.slice(Math.max(0, i - 2), i + 3); return l.reduce((a, b) => a + b, 0) / l.length; });
      for (const [i, s] of spots.entries()) { s.x += across[i][0] * calm[i]; s.z += across[i][1] * calm[i]; s.bed = Math.min(...[-0.8, 0, 0.8].map((d) => up(s.x + across[i][0] * d, s.z + across[i][1] * d))); }
      // The laser saw the road above a culvert. The water passes below it at the height it has on both sides.
      const within = (i, n) => spots.slice(Math.max(0, i - n), i + n + 1).map((s) => s.bed).filter(Number.isFinite), low = spots.map((_, i) => Math.min(...within(i, 5))), high = low.map((_, i) => Math.max(...low.slice(Math.max(0, i - 5), i + 6))), bed = high.map((_, i) => { const l = high.slice(Math.max(0, i - 3), i + 4); return l.reduce((a, b) => a + b, 0) / l.length; });
      // Where the laser saw no bed at all, the stream runs in a pipe or no longer exists. The line alone isn't enough to draw water across a lawn or a sidewalk.
      const far = big ? 9 : 4, bank = (s, i, sign) => { let most = -Infinity; for (let d = 1; d <= far; d += 0.5) most = Math.max(most, up(s.x + across[i][0] * d * sign, s.z + across[i][1] * d * sign)); return most; }, rim = spots.map((s, i) => Math.min(bank(s, i, 1), bank(s, i, -1)) - bed[i]), deep = rim.map((_, i) => median(rim.slice(Math.max(0, i - 4), i + 5)));
      for (const [i, s] of spots.entries()) {
        // A shallow ditch holds a narrow, shallow line of water.
        const side = Math.max(0.08, Math.min(0.35, deep[i] * 0.45)); let wide = 0; for (let d = -(big ? 8 : 3); d <= (big ? 8 : 3); d += 0.5) if (up(s.x + across[i][0] * d, s.z + across[i][1] * d) < bed[i] + side) wide += 0.5;
        s.shut = !(s.bed < bed[i] + 0.7); s.y = bed[i] + (kind === STREAMS.water ? Math.max(0.03, Math.min(0.12, deep[i] * 0.15)) : 0.02); s.wide = Math.max(kind === STREAMS.water ? 0.8 : 0.6, Math.min(big ? 14 : 5, wide * 0.8));
        if (!s.shut && !(deep[i] >= 0.3)) s.shut = s.flat = true;
      }
      // Water that flows all year doesn't stop for a few meters where its bed is too flat to see.
      if (kind === STREAMS.water) for (let i = 1, from; i < spots.length; i++) { if (spots[i].flat && !spots[i - 1].shut) from = i; if (!spots[i].shut && spots[i - 1].flat && from && i - from <= 12 && spots.slice(from, i).every((s) => s.flat)) for (const s of spots.slice(from, i)) s.shut = s.flat = false; if (!spots[i].flat) from = 0; }
      const open = spots.filter((s) => !s.shut).map((s) => s.wide), usual = open.length ? median(open) : 1;
      for (const s of spots) s.wide = Math.round(Math.min(usual * 1.5, Math.max(usual * 0.65, s.wide)) * 10) / 10;
      // Pieces outside the map or inside a drawn pond are left out.
      let piece = [];
      const put = () => { if (piece.length > 3 && piece.some((s) => !s.shut)) out.push({ kind, spots: piece }); piece = []; };
      for (const s of spots) if (!Number.isFinite(s.y) || Math.max(Math.abs(s.x), Math.abs(s.z)) > half - 8 || ponds.some((r) => inside([s.x, s.z], r))) put(); else piece.push(s);
      put();
    }
  }
  return out;
}

/** Digs the beds into the measured ground, whose spots lie 2 m apart and can miss a narrow one. Answers with the squares of the height grid that need finer ground. */
export function digBeds(streams, real, side, half, cells) {
  const gap = (2 * half) / (side - 1), squares = new Set(), small = (side - 1) / cells;
  for (const stream of streams) for (const s of openWater(stream)) {
    const r = Math.max(1.15, s.wide / 2), u = (s.x + half) / gap, v = (s.z + half) / gap, n = Math.ceil(r / gap);
    for (let j = Math.floor(v) - n; j <= Math.ceil(v) + n; j++) for (let i = Math.floor(u) - n; i <= Math.ceil(u) + n; i++) {
      if (i < 0 || j < 0 || i >= side || j >= side) continue;
      const c = Math.min(cells - 1, Math.floor(i / small)), q = Math.min(cells - 1, Math.floor(j / small)); squares.add(q * (cells + 1) + c);
      if (Math.hypot((i - u) * gap, (j - v) * gap) <= r) real[j * side + i] = Math.min(real[j * side + i], s.y - 0.25);
    }
  }
  return squares;
}

/** Where a stream goes under a road: { x, z, along, y, top, wide, wall }, with the way it runs in, the water, the road, and whether IGN knows a bridge there, which gets a wall to lean on. The walls themselves are a guess. */
export function mouthsOf(streams, real, side, half, roads, bridges) {
  const gap = (2 * half) / (side - 1), up = (x, z) => real[Math.min(side - 1, Math.max(0, Math.round((z + half) / gap))) * side + Math.min(side - 1, Math.max(0, Math.round((x + half) / gap)))], out = [];
  const near = (x, z) => { let best = null; for (const [w, ...l] of roads) for (let i = 2; i + 1 < l.length; i += 2) { const [ax, az, bx, bz] = [l[i - 2] / 2, -l[i - 1] / 2, l[i] / 2, -l[i + 1] / 2]; if (Math.min(ax, bx) > x + 12 || Math.max(ax, bx) < x - 12 || Math.min(az, bz) > z + 12 || Math.max(az, bz) < z - 12) continue; const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(ax + dx * t - x, az + dz * t - z) - w / 4; if (d < 5 && (!best || d < best.d)) best = { d, way: Math.atan2(dz, dx), x: ax + dx * t, z: az + dz * t }; } return best; };
  for (const { spots } of streams) for (let i = 1; i < spots.length; i++) if (spots[i].shut !== spots[i - 1].shut && !spots[i].flat && !spots[i - 1].flat) {
    const s = spots[i].shut ? spots[i - 1] : spots[i], road = near(s.x, s.z); if (!road) continue;
    const top = up(road.x, road.z); if (!(top > s.y + 0.4 && top < s.y + 6)) continue;
    if (out.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 2)) continue;
    out.push({ x: s.x, z: s.z, along: road.way, y: s.y, top, wide: s.wide, wall: bridges.some((b) => b.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 14)) });
  }
  return out;
}

/** Moves the trunks that stand in the water onto the nearest bank, in the bytes of a `trees.bin`. The laser saw their crowns, which hang over it, and nobody measured the trunks. Answers with how many moved. */
export function clearBeds(trees, streams, room = 0.9) {
  const near = new Map(); let moved = 0;
  for (const stream of streams) for (const s of openWater(stream)) { const k = `${Math.floor(s.x / 8)},${Math.floor(s.z / 8)}`; if (!near.has(k)) near.set(k, []); near.get(k).push(s); }
  for (let i = 0; i + 6 <= trees.length; i += 6) {
    const x = trees.readInt16LE(i) / 2, z = -trees.readInt16LE(i + 2) / 2, all = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => near.get(`${Math.floor(x / 8) + a},${Math.floor(z / 8) + b}`) ?? [])), off = (px, pz) => Math.min(...all.map((s) => Math.hypot(s.x - px, s.z - pz) - s.wide / 2));
    if (!all.length || off(x, z) >= room - 0.3) continue;
    let best = null; for (let r = 0.5; r <= 9 && !best; r += 0.5) for (let a = 0; a < 16; a++) { const px = Math.round((x + r * Math.cos((a * Math.PI) / 8)) * 2) / 2, pz = Math.round((z + r * Math.sin((a * Math.PI) / 8)) * 2) / 2; if (off(px, pz) >= room) { best = [px, pz]; break; } }
    if (best) { trees.writeInt16LE(best[0] * 2, i); trees.writeInt16LE(-best[1] * 2, i + 2); moved++; }
  }
  return moved;
}
