// Draws the platforms that `npm run trains` leaves out in Exeter, among them all six of St Davids. The map has most of them only as a line along the edge, and a strip on both sides of that line comes too close to the track.
// Here two edges make the island between them, and a single edge gets a platform behind it. Then each side moves back to where the trains have room, and the top follows the track beside it, as York's station does. Run it again after `npm run trains`:
//   node site/scripts/art/exeter-platforms.mjs places/gb/exeter
import { readFileSync, writeFileSync } from "node:fs";
import { METERS } from "../../../packages/opencities/src/builder/geo.mjs";

const { abs, ceil, cos, hypot, max, min, PI, round } = Math, mix = (a, b, t) => a + (b - a) * t;
/** How far an edge stays from the middle of a track, and how high a platform is above it, in meters. */
const ROOM = 1.8, TOP = 0.8;
/** How far a platform with only one edge on the map reaches behind it, in meters. A guess. */
const WIDE = 4;
const folder = process.argv[2], { center } = JSON.parse(readFileSync(`${folder}/place.json`, "utf8")), rails = JSON.parse(readFileSync(`${folder}/rails.json`, "utf8")), KX = METERS * cos((center[0] * PI) / 180);
const { edges, areas } = JSON.parse(readFileSync(new URL("exeter-platforms.json", import.meta.url), "utf8"));

const tracks = rails.tracks.flatMap(([, ...n]) => { const p = [0, 0, 0], line = []; for (let i = 0; i < n.length; i += 3) { for (const j of [0, 1, 2]) p[j] += n[i + j]; line.push(p.map((v) => v / 10)); } return line.slice(1).map((q, i) => [line[i], q]); });
/** The distance to the nearest track, and the spot on it. */
const beside = ([x, y]) => { let best = [Infinity]; for (const [a, b] of tracks) { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = max(0, min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l)), q = a.map((v, i) => mix(v, b[i], t)), d = hypot(x - q[0], y - q[1]); if (d < best[0]) best = [d, q]; } return best; };
const packed = (ring) => { let last = [0, 0, 0]; return ring.flatMap((p) => { const now = p.map((v) => round(v * 10)), step = now.map((v, i) => v - last[i]); last = now; return step; }); };

const plans = (list) => Object.fromEntries(Object.entries(list).map(([id, line]) => [id, line.map(([lat, lon]) => [(lon - center[1]) * KX, (lat - center[0]) * METERS])])), line = plans(edges);
/** An edge moved back from its track. */
const behind = (l) => {
  const side = (k) => l.map(([x, y], i) => { const a = l[max(0, i - 1)], b = l[min(l.length - 1, i + 1)], d = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x - ((b[1] - a[1]) / d) * k, y + ((b[0] - a[0]) / d) * k]; }), far = (r) => r.reduce((s, p) => s + beside(p)[0], 0);
  return [side(WIDE), side(-WIDE)].sort((a, b) => far(b) - far(a))[0];
};
const alone = (l) => [...l, ...behind(l).reverse()];
/** Two edges with a platform between them, whichever way each was drawn. */
const island = (a, b) => [...a, ...(hypot(a.at(-1)[0] - b[0][0], a.at(-1)[1] - b[0][1]) < hypot(a.at(-1)[0] - b.at(-1)[0], a.at(-1)[1] - b.at(-1)[1]) ? b : [...b].reverse())];
const { w33901823: one, w33901824: two, w33901825: three, w33901826: four, w33901827: five, w33901828: six, ...others } = line;
// Platform 1 of St Davids runs along the station building. North of it, platform 2 is the other side of the same island.
const south = Math.min(...two.map(([, y]) => y)), first = [...one, ...two, ...behind(one).filter(([, y]) => y < south).reverse()];

const added = [first, island(three, four), island(five, six), ...Object.values(others).map(alone), ...Object.values(plans(areas))].map((plan) => {
  const edge = plan.flatMap((p, i) => { const q = plan[(i + 1) % plan.length], n = max(1, ceil(hypot(q[0] - p[0], q[1] - p[1]) / 4)); return Array.from({ length: n }, (_, j) => [mix(p[0], q[0], j / n), mix(p[1], q[1], j / n)]); });
  const all = edge.map((p) => { for (let i = 0; i < 4; i++) { const [d, q] = beside(p); if (d >= ROOM) break; p = q.slice(0, 2).map((v, j) => v + ((p[j] - v) / (d || 1)) * (ROOM + 0.01)); } return [...p, beside(p)[1][2] + TOP]; });
  // Corners that hardly bend go out again, because the viewer paints its yellow line only along sides of 9 m or more.
  const few = [all[0]];
  for (let i = 0; i < all.length; ) { let j = i + 1; for (let n = j + 1; n <= all.length && n - i < 12; n++) { const a = all[i], b = all[n % all.length], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; if (all.slice(i + 1, n).every((p, m) => abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l < 0.12 && abs(mix(a[2], b[2], (m + 1) / (n - i)) - p[2]) < 0.12)) j = n; else break; } if (j < all.length) few.push(all[j]); i = j; }
  return packed(few);
});
const same = new Set(added.map(String)), kept = rails.platforms.filter((p) => !same.has(String(p)));
writeFileSync(`${folder}/rails.json`, JSON.stringify({ ...rails, platforms: [...kept, ...added] }) + "\n");
console.log(`${added.length} platforms drawn beside the ${kept.length} that were there.`);
