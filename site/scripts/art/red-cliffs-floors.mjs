// Lets people walk on the terraces around the Red Cliffs Utah Temple. They lie up to a meter over the map's own ground, so without this people would sink under the paving.
// It writes `floors` in scene.json: strips from west to east, 2.4 m apart. Run it last, after `npm run landmark`, because `npm run new` leaves them out.
//   node site/scripts/art/red-cliffs-floors.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { grounds } from "./wasatch-grounds.mjs";

const { PI, cos, round, sin } = Math, file = new URL("../../../places/us/st-george/scene.json", import.meta.url), scene = JSON.parse(readFileSync(file, "utf8")), k = grounds("us/st-george", [37.08233, -113.51956]), [east, north] = k.center, zero = groundOf(scene.hills)(east, -north), floors = [];
/** The temple's middle from the model's spot, and its turn. */
const MX = -3.9, MY = -2.8, TURN = (1.33 * PI) / 180, at = (x, y) => [MX + x * cos(TURN) - y * sin(TURN), MY + x * sin(TURN) + y * cos(TURN)];
/** Each floor: half its width, from south to north, and its height over the land at both ends. */
for (const [half, y0, y1, z0, z1] of [[22.6, 23, 41, 1.06, 1.06], [22.6, 41, 45, 1, 0.5], [30, 45, 76, 0.46, 0.46], [5.5, -39.2, -36.3, 1.05, 1.05], [5.5, -42.9, -39.2, 0.6, 1], [19.5, -50, -42.9, 0.55, 0.55]]) {
  const n = Math.max(1, round((y1 - y0) / 2.2)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t; floors.push([2, ...[-half, half].flatMap((x) => { const [a, b] = at(x, y); return [round((east + a) * 2), round((north + b) * 2), round((zero + z) * 20) / 10]; })]); }
}
writeFileSync(file, JSON.stringify({ ...scene, floors })); console.log(`${floors.length} floors to walk on.`);
