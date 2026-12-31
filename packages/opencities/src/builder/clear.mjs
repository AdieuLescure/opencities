// Makes room for a landmark's 3D model in a place in France: `country.json` and `low` were read for the plain outline on the map, before its steps, landings and true walls were known.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { CANOPY, LAWN, SECTOR, packLow, unpackLow } from "../engine/country-format.mjs";

/** How close to a wall a planted square meter has to be to count as the wall itself. The height map that found it is as coarse as that. */
const CLOSE = 1;
/** What reaches lower than this is in the way of someone who walks, and a roof's edge isn't. In meters. */
const HEAD = 2.5;

/** The parts of a model near the ground, as triangles in meters east and south of the map's center. */
export function partsBelow(model, center) {
  const k = 111320, x0 = (model.at[1] - center[1]) * k * Math.cos((center[0] * Math.PI) / 180), z0 = -(model.at[0] - center[0]) * k, spots = [], last = [0, 0, 0], out = [];
  for (let i = 0; i < model.corners.length; i += 3) { for (let j = 0; j < 3; j++) last[j] += model.corners[i + j]; spots.push([x0 + last[0] / 10, last[1] / 10, z0 - last[2] / 10]); }
  for (const [, , ...f] of model.faces) for (let i = 0; i < f.length; i += 3) { const t = [spots[f[i]], spots[f[i + 1]], spots[f[i + 2]]]; if (Math.min(...t.map((p) => p[1])) < HEAD) out.push(t.map((p) => [p[0], p[2]])); }
  return out;
}

/** How far a spot is from a triangle, and 0 inside it. */
function away([x, z], t) {
  let in1 = true, in2 = true, least = Infinity;
  t.forEach(([bx, bz], i) => {
    const [ax, az] = t[(i + 2) % 3], dx = bx - ax, dz = bz - az, side = dx * (z - az) - dz * (x - ax), s = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (side < 0) in1 = false; if (side > 0) in2 = false;
    least = Math.min(least, Math.hypot(ax + dx * s - x, az + dz * s - z));
  });
  // A wall seen from above is a line, and nothing is inside that.
  const flat = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) < 1e-6;
  return !flat && (in1 || in2) ? 0 : least;
}

/** Takes the false plants off a model's walls and moves the poles that would stand in it, in the files of a place. Says how many of each. */
export function clearFor(folder, model, center) {
  const file = join(folder, "country.json"), done = { plants: 0, poles: 0 };
  if (!existsSync(file) || model.road) return done;
  const country = JSON.parse(readFileSync(file, "utf8")), { half, poles, sectors } = country, parts = partsBelow(model, center), cells = new Map(), files = new Map();
  for (const t of parts) {
    const xs = t.map((p) => p[0]), zs = t.map((p) => p[1]);
    for (let x = Math.floor(Math.min(...xs) - 1); x <= Math.max(...xs) + 1; x++) for (let z = Math.floor(Math.min(...zs) - 1); z <= Math.max(...zs) + 1; z++) if (!cells.has(`${x},${z}`) && away([x + 0.5, z + 0.5], t) < CLOSE) cells.set(`${x},${z}`, [x + half, z + half]);
  }
  for (const [c, r] of cells.values()) {
    const name = `${Math.floor(c / SECTOR)}_${Math.floor(r / SECTOR)}`;
    if (!sectors.includes(name)) continue;
    if (!files.has(name)) files.set(name, { low: unpackLow(new Uint8Array(gunzipSync(readFileSync(join(folder, "low", `${name}.bin`))))), new: false });
    const s = files.get(name), k = (r % SECTOR) * SECTOR + (c % SECTOR);
    if (s.low[k] > LAWN && s.low[k] <= CANOPY) { s.low[k] = 0; s.new = true; done.plants++; }
  }
  for (const [name, s] of files) if (s.new) writeFileSync(join(folder, "low", `${name}.bin`), gzipSync(packLow(s.low), { level: 9 }));
  // As thick as a pole, and a little room to pass.
  const free = (q) => parts.every((t) => away(q, t) > 0.35);
  for (let i = 0; i < poles.length; i += 3) {
    const at = [poles[i] / 10, poles[i + 1] / 10];
    if (free(at)) continue;
    search: for (let far = 1; far <= 40; far++) for (let a = 0; a < 24; a++) { const q = [poles[i] + Math.round(far * Math.cos((a * Math.PI) / 12)), poles[i + 1] + Math.round(far * Math.sin((a * Math.PI) / 12))]; if (free([q[0] / 10, q[1] / 10])) { [poles[i], poles[i + 1]] = q; done.poles++; break search; } }
  }
  if (done.poles) writeFileSync(file, `${JSON.stringify(country)}\n`);
  return done;
}
