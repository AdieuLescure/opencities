// The three underpasses of Marmande that `tunnels` in its place.json open: Avenue Deluns-Montaud below the railway, and Chemin de Jean Bart and Chemin du Roc below the main road.
//   BY=your-github-username node site/scripts/art/marmande-passages.mjs FOLDER
// Run it after `france-relief.mjs`, which digs the ramps. Where the mouths are, how long and wide each way through is and how high the road lies come from IGN's laser scan (LiDAR HD). Nobody has an openly licensed photo of them, so their concrete, railings and lamps are plain ones.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { groundFrom } from "../../../packages/opencities/src/builder/bridges.mjs";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { masonry } from "./masonry.mjs";

const [folder] = process.argv.slice(2), BY = process.env.BY;
if (!folder || !BY) { console.error("Name a folder for the models, and set BY to your GitHub username"); process.exit(1); }
const PLACE = fileURLToPath(new URL("../../../places/fr/marmande", import.meta.url)), { atan2, ceil, cos, hypot, max, min, PI } = Math;
const place = JSON.parse(readFileSync(join(PLACE, "place.json"), "utf8")), { hills, decks, roads } = JSON.parse(readFileSync(join(PLACE, "scene.json"), "utf8")), drawn = groundFrom(hills, true);
const CONCRETE = "concrete #b3aea3", INSIDE = "concrete #a19c92", CEILING = "concrete #8b8780", CAP = "concrete #c6c1b5", WALK = "concrete #9d9a94", KERB = "concrete #bdb8ad", STAIN = "concrete #8f8a7f", IRON = "metal #5d6a66", LAMP = "lamp #ffe9c4", CASE = "metal #77797a";
const local = ([lat, lon]) => [(lon - place.center[1]) * 111320 * cos((place.center[0] * PI) / 180), (lat - place.center[0]) * 111320];

/** One way through, drawn along u from its first mouth, with v to the left and 0 on the road. */
function passage({ from, to, width, height }, far) {
  const k = masonry(), { s } = k, a = local(from), b = local(to), long = hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / long, (b[1] - a[1]) / long], spot = (u, v) => [a[0] + e[0] * u - e[1] * v, a[1] + e[1] * u + e[0] * v], floor = from[2] - hills.low, earth = (u, v) => { const [x, n] = spot(u, v); return drawn([x * 2, n * 2]) - floor; };
  const P = (u, v, y) => [u, y, -v], half = width / 2, quad = (m, ...q) => s.quad(m, ...q.map((c) => P(...c))), box = (m, u0, u1, v0, v1, y0, y1) => s.box(m, (u0 + u1) / 2, -(v0 + v1) / 2, u1 - u0, v1 - v0, y0, y1);
  // The road is one of the scene's decks. What is left beside it up to the walls is sidewalk.
  const road = decks.map(([w, ...d]) => ({ w, line: Array.from({ length: d.length / 3 }, (_, i) => [d[i * 3] / 2, d[i * 3 + 1] / 2]) })).find(({ line }) => [line[0], line.at(-1)].every((p) => min(hypot(p[0] - a[0], p[1] - a[1]), hypot(p[0] - b[0], p[1] - b[1])) < 6)), planOf = ([x, n]) => [(x - a[0]) * e[0] + (n - a[1]) * e[1], -(x - a[0]) * e[1] + (n - a[1]) * e[0]], ends = [road.line[0], road.line.at(-1)].map(planOf).sort((p, q) => p[0] - q[0]);
  const middle = (u) => ends[0][1] + ((ends[1][1] - ends[0][1]) * (u - ends[0][0])) / (ends[1][0] - ends[0][0]), edge = (u, way) => max(-half, min(half, middle(u) + way * (road.w / 2 + 0.25)));
  const n = ceil(long / 4);
  for (let i = 0; i < n; i++) {
    const u0 = (long * i) / n, u1 = (long * (i + 1)) / n;
    quad(INSIDE, [u1, -half, -0.3], [u0, -half, -0.3], [u0, -half, height], [u1, -half, height]);
    quad(INSIDE, [u0, half, -0.3], [u1, half, -0.3], [u1, half, height], [u0, half, height]);
    quad(CEILING, [u0, half, height], [u1, half, height], [u1, -half, height], [u0, -half, height]);
    for (const way of [-1, 1]) {
      const p = edge(u0, way), q = edge(u1, way), w = way * half; if (Math.abs(w - p) < 0.15) continue;
      const top = way > 0 ? [[u0, p], [u1, q], [u1, w], [u0, w]] : [[u0, w], [u1, w], [u1, q], [u0, p]];
      quad(WALK, ...top.map(([u, v]) => [u, v, 0.14]));
      const side = [[u0, p, -0.3], [u1, q, -0.3], [u1, q, 0.14], [u0, p, 0.14]]; quad(KERB, ...(way > 0 ? side.reverse() : side));
      // Damp from the street darkens the foot of the walls.
      if (!far) quad(STAIN, ...(way > 0 ? [[u0, w - 0.01, 0.14], [u1, w - 0.01, 0.14], [u1, w - 0.01, 0.75], [u0, w - 0.01, 0.75]] : [[u1, w + 0.01, 0.14], [u0, w + 0.01, 0.14], [u0, w + 0.01, 0.75], [u1, w + 0.01, 0.75]]));
      // The joints between the cast pieces.
      if (!far && i) box(STAIN, u0 - 0.02, u0 + 0.02, min(w, w - way * 0.02), max(w, w - way * 0.02), 0.14, height);
    }
  }
  const lamps = ceil(long / 9); for (let i = 0; i < lamps; i++) { const u = (long * (i + 0.5)) / lamps; for (const way of [-1, 1]) { const v = way * (half - 0.12); box(CASE, u - 0.72, u + 0.72, v - 0.12, v + 0.12, height - 0.34, height - 0.12); box(LAMP, u - 0.66, u + 0.66, v - way * 0.2 - 0.09, v - way * 0.2 + 0.09, height - 0.33, height - 0.2); } }
  // At each mouth a beam holds the ground back above the road, and walls stand on both sides until the ground is as low as the street.
  for (const [u, out] of [[0, -1], [long, 1]]) {
    const over = max(...[-half, -half / 2, 0, half / 2, half].map((v) => earth(u - out * 2.2, v))), top = max(height + 0.55, over + 0.15), wall = 0.45, [near, face] = [u - out * 0.5, u + out * 0.35];
    box(CONCRETE, min(near, face), max(near, face), -half - wall, half + wall, height, top); box(CAP, min(near, face) - 0.06, max(near, face) + 0.06, -half - wall - 0.06, half + wall + 0.06, top, top + 0.12);
    for (const way of [-1, 1]) {
      // Where the scan rises like a wall beside the ramp, a retaining wall stands. Elsewhere the sides are banks.
      // It stands at the foot of the slope, so the sidewalk before it is level and no earth looks out.
      // The ground is kept every 2 m, so a steep slope has teeth. The wall stands before them, as close to the curb as it has to.
      const beside = (q) => { let best = null; for (const [w, ...l] of roads) for (let i = 2; i + 1 < l.length; i += 2) { const [p, r] = [planOf([l[i - 2] / 2, l[i - 1] / 2]), planOf([l[i] / 2, l[i + 1] / 2])], t = (q - p[0]) / (r[0] - p[0]); if (!(t >= 0 && t <= 1)) continue; const v = p[1] + (r[1] - p[1]) * t; if (Math.abs(v) < 2.5 && (!best || Math.abs(v) < Math.abs(best.v))) best = { v, half: w / 2 }; } return best ? way * best.v + best.half + 0.45 : 2.2; };
      const scan = (q) => {
        const least = beside(q);
        const low = min(...[-2, -1, 0, 1, 2].map((v) => earth(q, v)));
        for (let v = Math.max(least, 0.8); v < 8; v += 0.1) if (earth(q, way * v) > low + 0.3) {
          const up = earth(q, way * (v + 1.5)); if (up - low <= 1.3) return null;
          let foot = v; while (foot > least && earth(q, way * foot) > low + 0.07) foot -= 0.1;
          return { low, up, foot, v };
        }
        return null;
      };
      const held = []; for (let j = 0; j <= 26; j++) {
        const q = face + out * j * 1.5, here = scan(q); if (!here) { held.push(null); continue; }
        // Between two spots the slope can come closer, so the nearest one within reach counts.
        const all = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((d) => scan(q + d)).filter((s) => s && Math.abs(s.v - here.v) < 1.2);
        held.push({ q, v: way * min(...all.map((s) => s.foot)), low: min(...all.map((s) => s.low)), top: max(...all.map((s) => s.up)) + 0.12, back: way * (max(...all.map((s) => s.v)) + 1.7) });
      }
      // A wall is at least 6 m long. A shorter one is a bump in the scan.
      for (let j = 0; j < held.length; ) { let n = j; while (held[n] && (n === j || Math.abs(held[n].v - held[n - 1].v) <= 1.2)) n++; if (n - j < 5) held.fill(null, j, Math.max(n, j + 1)); j = Math.max(n, j + 1); }
      // Its top and its face run on evenly.
      for (const key of ["top", "v"]) { const even = held.map((h, j) => h && [held[j - 1], h, h, held[j + 1]].filter(Boolean).reduce((s, x, _, l) => s + x[key] / l.length, 0)); held.forEach((h, j) => { if (h) h[key] = key === "v" ? way * min(even[j] * way, h.v * way) : max(even[j], h.top - 0.1); }); }
      for (let j = 0; j + 1 < held.length; j++) {
        const p = held[j], r = held[j + 1]; if (!p || !r || Math.abs(p.v - r.v) > 1.2) continue;
        const both = (out > 0) === (way > 0), put = (m, ...c) => quad(m, ...(both ? c : c.reverse())), cap = way * 0.3;
        put(CONCRETE, [p.q, p.v, p.low - 0.5], [r.q, r.v, r.low - 0.5], [r.q, r.v, r.top], [p.q, p.v, p.top]);
        put(CAP, [p.q, p.v, p.top], [r.q, r.v, r.top], [r.q, r.v + cap, r.top], [p.q, p.v + cap, p.top]);
        put(INSIDE, [p.q, p.v + cap, p.top], [r.q, r.v + cap, r.top], [r.q, r.back, r.top - 0.2], [p.q, p.back, p.top - 0.2]);
        // Where it begins and ends, it turns into the bank.
        for (const [c, other] of [[p, held[j - 1]], [r, held[j + 2]]]) if (!other || Math.abs(other.v - c.v) > 1.2) { const end = [[c.q, c.v, c.low - 0.5], [c.q, c.v, c.top], [c.q, c.back, c.top - 0.2], [c.q, c.back, c.low - 0.5]]; quad(CONCRETE, ...end); quad(CONCRETE, ...end.reverse()); }
        // The joints between its cast pieces, and damp at its foot.
        if (!far) {
          const v = p.v - way * 0.012, w = r.v - way * 0.012; put(STAIN, [p.q, v, p.low - 0.3], [r.q, w, r.low - 0.3], [r.q, w, r.low + 0.42], [p.q, v, p.low + 0.35]);
          if (j % 2 === 0) put(STAIN, [p.q - 0.02, v, p.low], [p.q + 0.02, v, p.low], [p.q + 0.02, v, p.top], [p.q - 0.02, v, p.top]);
        }
        for (const c of [p, held[j + 2] ? null : r]) if (c) s.bar(IRON, P(c.q, c.v + cap / 2, c.top), P(c.q, c.v + cap / 2, c.top + 1), 0.025);
        for (const y of far ? [1] : [0.5, 1]) s.bar(IRON, P(p.q, p.v + cap / 2, p.top + y), P(r.q, r.v + cap / 2, r.top + y), 0.022);
      }
      const walled = held.slice(0, 4).filter(Boolean).length > 2;
      const v0 = way * half, v1 = way * (half + wall); box(CONCRETE, min(near, face), max(near, face), min(v0, v1), max(v0, v1), -0.6, height);
      // Wing walls step down with the bank beside them.
      let on = face, last = top; if (!walled) for (let i = 0; i < 6; i++) { const next = on + out * 1.6, hold = max(...[0.4, 1.2, 2.2].map((d) => earth(next - out * 0.8, way * (half + d)))); last = min(last, hold + 0.25); if (last < 0.45) break; box(CONCRETE, min(on, next), max(on, next), min(v0, v1), max(v0, v1), -0.6, last); box(CAP, min(on, next), max(on, next), min(v0, v1) - 0.05, max(v0, v1) + 0.05, last, last + 0.1); on = next; }
    }
    // A railing along the edge, where someone could fall onto the road.
    const r = (near + face) / 2, posts = ceil((width + 2 * wall) / 1.5); for (let i = 0; i <= posts; i++) { const v = -half - wall + 0.1 + ((width + 2 * wall - 0.2) * i) / posts; s.bar(IRON, P(r, v, top + 0.1), P(r, v, top + 1.15), 0.03); }
    for (const y of far ? [1.15] : [0.42, 0.78, 1.15]) s.bar(IRON, P(r, -half - wall + 0.1, top + y), P(r, half + wall - 0.1, top + y), y > 1 ? 0.035 : 0.02);
  }
  // Up is the same, and the plan turns from its own direction to the map's.
  const middle0 = drawn([a[0] + b[0], a[1] + b[1]]); k.move(-long / 2, floor - Math.round(middle0 * 10) / 10, 0); k.turn((atan2(e[1], e[0]) * 180) / PI);
  return { k, at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] };
}

const ABOUT = "Drawn in code by site/scripts/art/marmande-passages.mjs. Measured in IGN's laser scan (LiDAR HD, Licence Ouverte 2.0): both mouths, the length, the width between the walls, the level of the road the ground above, and where retaining walls stand. Estimated, because no open photo shows it: the height of the ceiling, the concrete, the sidewalks, the lamps and the railings.";
const LIST = [{ id: "passage-deluns-montaud", name: "Passage Deluns-Montaud", building: "w30648854" }, { id: "passage-jean-bart", name: "Passage du chemin de Jean Bart", building: "w1497668310" }, { id: "passage-du-roc", name: "Passage du chemin du Roc", building: "w155682327" }];
for (const [i, m] of LIST.entries()) {
  const made = []; let at; for (const far of [false, true]) { const p = passage(place.tunnels[i], far), file = join(folder, `${m.id}${far ? "-light" : ""}.glb`); at = p.at; writeFileSync(file, p.k.save()); made.push(file); }
  await addLandmark(PLACE, made[0], { ...m, at, by: BY, plain: made[1], fine: 0.04, lit: 0.55, terrainFit: true, open: true, credit: "OpenStreetMap contributors; IGN, LiDAR HD bare ground", source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0", notes: ABOUT }, console.log);
}
