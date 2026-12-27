// The Provo City Center Temple: a red brick Gothic Revival body with a steep slate roof, four corner towers with pointed caps, and a white steeple with a gold angel.
// Footprint from OpenStreetMap way 423053845. Height is the published 150 feet (45.7 m) from churchofjesuschristtemples.org. The body, towers and steeple are simplified from openly licensed 2021 photos on Wikimedia Commons.
//   node site/scripts/art/provo-city-center-temple.mjs OUT.glb
import { kit, rect } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Say where to save it: node site/scripts/art/provo-city-center-temple.mjs OUT.glb");
const k = kit(), BRICK = "brick #9b5a45", TRIM = "stone #d8cfbf", SLATE = "slate #4b5156", GLASS = "glass #cdb97a", WHITE = "paint #efefea", GOLD = "gold #c79a45";
const W = 46, D = 26, EAVE = 12, RIDGE = 17, TOP = 45.7;

// Main body, with a hip roof over it.
const body = rect(0, 0, W, D);
k.prism(BRICK, body, 0, EAVE);
k.skin(SLATE, [[body, EAVE], [k.inset(body, 6), RIDGE]], { cap: true });
k.molding(TRIM, body, [[0.4, EAVE - 0.6], [0.4, EAVE]]);

// Windows: glass set just outside each long wall, in rows of three stories.
for (const side of [1, -1]) for (let x = -W / 2 + 3; x <= W / 2 - 3; x += 4) for (const z of [3, 7]) k.box(GLASS, x, side * (D / 2 + 0.12), 1.4, 0.2, z, z + 2.6);

// Four corner towers with pointed caps.
for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  const x = sx * (W / 2 - 1), y = sy * (D / 2 - 1);
  k.lathe(BRICK, x, y, [[3.2, 0], [3.2, 18], [3.4, 18.4], [3.0, 19], [0.01, 19]], 16);
  k.lathe(SLATE, x, y, [[3.5, 18.3], [2.2, 23], [1.4, 26.5], [0.01, 28]], 16);
}

// The central steeple: a square tower over the roof, a spire, and the gold angel on top.
k.box(WHITE, 0, 0, 8, 8, RIDGE - 1, 30);
k.lathe(WHITE, 0, 0, [[4.6, 30], [3.8, 33], [2.4, 37], [1.2, 41.5], [0.4, 44.8], [0.01, 45.5]], 12);
k.lathe(GOLD, 0, 0, [[0.4, TOP - 0.6], [0.35, TOP], [0.15, TOP + 0.8], [0.01, TOP + 1.0]], 8);

k.save(out);
