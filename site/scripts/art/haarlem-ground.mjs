// The bank that carries the tracks through Haarlem's station, 3.7 m over the streets on both sides. The map's ground has a height every 32 m, which made one long slope of it, and the laser scan sees no ground under the sheds, so the tracks sank there.
// Run with: node site/scripts/art/haarlem-ground.mjs, after `npm run new` and before `node site/scripts/art/haarlem.mjs` and `npm run trains -- places/nl/haarlem`. It changes only `hills` in scene.json, and gives the same result when it runs again. Heights are AHN4's bare ground (CC0).
import { readFileSync, writeFileSync } from "node:fs";
import { drawn } from "../../../packages/opencities/src/builder/cities/nl-haarlem.mjs";
import { heights } from "../../../packages/opencities/src/builder/netherlands.mjs";

const { cos, sin, floor, round, max, min, PI } = Math, file = new URL("../../../places/nl/haarlem/scene.json", import.meta.url).pathname, scene = JSON.parse(readFileSync(file, "utf8"));
const CENTER = [52.3812, 4.6364], KY = 111320, KX = KY * cos((CENTER[0] * PI) / 180), HALF = 4219, WIDE = HALF * 2, up = await heights("dtm", CENTER, HALF);
const { half, across, low, steps } = scene.hills, cell = (2 * half) / (across - 1), N = 8, small = cell / N;
/** The station's own axes, in meters along the tracks and across them, as in `haarlem.mjs`. */
const X = (4.6383 - CENTER[1]) * KX, Y = (52.38798 - CENTER[0]) * KY, A = (-9 * PI) / 180, own = (x, y) => [(x - X) * cos(A) + (y - Y) * sin(A), (y - Y) * cos(A) - (x - X) * sin(A)];
/** The scan's ground in decimeters near a spot, the middle of what lies up to `r` meters away, or null. */
function near(x, y, r) {
  const seen = [], c = round(x + HALF), q = round(HALF - y);
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const v = up[(q + j) * WIDE + c + i]; if (v > -300) seen.push(v); }
  return seen.length > r ? seen.sort((a, b) => a - b)[seen.length >> 1] : null;
}
/** The ground at a spot in meters above the sea, as the map draws it. Under the sheds it is as high as the bank just outside them, 4.8 m, and under other buildings as high as beside them. */
function truth(x, y) {
  const [u, v] = own(x, y);
  if (u > -110 && u < 130 && v > -20 && v < 34) return 4.8;
  for (let r = 2; r <= 40; r = r * 2) { const z = near(x, y, r); if (z !== null) return drawn(z / 10); }
  return drawn(0);
}
let sum = 0;
const grid = steps.map((s) => (sum += s)), spot = (k) => [(k % across) * cell - half, half - floor(k / across) * cell], chosen = [];
for (let k = 0; k < grid.length; k++) { if (k % across === across - 1 || k >= across * (across - 1)) continue; const [x, y] = spot(k), [u, v] = own(x + cell / 2, y - cell / 2); if (u > -330 && u < 330 && v > -80 && v < 75) chosen.push(k); }
const high = (x, y) => round((truth(x, y) - low) * 10);
for (const k of new Set(chosen.flatMap((k) => [k, k + 1, k + across, k + across + 1]))) grid[k] = high(...spot(k));
const packed = (list) => { let before = 0; return list.map((v) => { const s = v - before; before = v; return s; }); };
const inner = chosen.flatMap((k) => { const [x, y] = spot(k); return Array.from({ length: N * N }, (_, q) => (q ? high(x + (q % N) * small, y - floor(q / N) * small) : grid[k])); });
scene.hills = { ...scene.hills, steps: packed(grid), fine: { across: N, squares: packed(chosen), steps: packed(inner) } };
writeFileSync(file, JSON.stringify(scene));
console.log(`${chosen.length} finer squares at the station, from ${(low + min(...inner) / 10).toFixed(1)} to ${(low + inner.reduce((a, b) => max(a, b)) / 10).toFixed(1)} m above the sea.`);
