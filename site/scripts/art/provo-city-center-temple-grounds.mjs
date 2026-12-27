// The grounds of the Provo City Center Temple: a lawn on all sides, a round fountain garden in front with beds of flowers, clipped hedges along the walks, a plaza, benches, lamps, shrubs, and an iron fence with a gate.
// Simplified from the openly licensed 2021 photos on Wikimedia Commons. The lawn is flat, so it follows the ground only roughly. No trees: the map draws those.
//   node site/scripts/art/provo-city-center-temple-grounds.mjs OUT.glb
import { kit, rect, gon } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Say where to save it: node site/scripts/art/provo-city-center-temple-grounds.mjs OUT.glb");
const k = kit(), LAWN = "dull #6f8f4e", LAWN2 = "dull #5e7f43", WALK = "stone #d3cbbb", PLAZA = "stone #cdc5b4";
const FY = -22; // the front of the building, and the center of the fountain garden is further out

// Lawns: a large one over all the grounds, and a darker band of mowed turf.
k.flat(LAWN, rect(0, 0, 150, 110), 0.02);
k.flat(LAWN2, rect(0, 0, 124, 84), 0.03);

// Plaza in front of the portico, with the walks that lead to the road.
k.flat(PLAZA, rect(0, -38, 34, 14), 0.06);
k.path(WALK, [[0, -45], [0, -60], [0, -78]], 4, 0.1, { curb: WALK });
k.path(WALK, [[-30, -40], [-60, -40]], 3, 0.1, { curb: WALK });
k.path(WALK, [[30, -40], [60, -40]], 3, 0.1, { curb: WALK });
k.path(WALK, [[-36, 0], [-60, 0]], 2.5, 0.1);
k.path(WALK, [[36, 0], [60, 0]], 2.5, 0.1);

// Round fountain garden in front, with a basin, a jet and beds of flowers in rings.
k.disc(PLAZA, 0, -58, 0, 12, 0.12, 64);
k.fountain(0, -58, 6, { jets: 10, high: 3.2, tiers: 2 });
k.bed(gon(0, -58, 10, 32), { step: 0.7 });
k.bed(gon(0, -58, 14.5, 40), { step: 0.7 });

// Beds of flowers along the front and the sides of the walks.
k.bed(rect(-42, -34, 14, 8), { step: 0.62 });
k.bed(rect(42, -34, 14, 8), { step: 0.62 });
k.bed(rect(-54, -10, 8, 18), { step: 0.62 });
k.bed(rect(54, -10, 8, 18), { step: 0.62 });

// Clipped hedges around the lawns on each side of the front walk.
k.hedge([[-44, -26], [-62, -26], [-62, -44], [-42, -44]], { closed: false, high: 1.0 });
k.hedge([[44, -26], [62, -26], [62, -44], [42, -44]], { closed: false, high: 1.0 });

// Shrubs at the building's corners, and benches and lamps along the walks.
for (const [x, y] of [[-34, -17], [34, -17], [-34, 17], [34, 17], [-26, -32], [26, -32]]) k.shrub(x, y, 1.1, 1.6, { cone: true });
for (const [x, y, t] of [[-20, -40, 0], [20, -40, 0], [-58, 0, 90], [58, 0, 90]]) k.bench(x, y, t);
for (const [x, y] of [[-22, -36], [22, -36], [-40, -40], [40, -40], [-62, -20], [62, -20], [-62, 20], [62, 20], [-6, -70], [6, -70]]) k.lamp(x, y, { tall: 3.4 });

// The iron fence around the grounds, with a gate in the middle of the front.
k.fence([[-72, -52], [-9, -52]], { high: 1.8, wall: 0 });
k.fence([[9, -52], [72, -52], [72, 52], [-72, 52], [-72, -52]], { high: 1.8, wall: 0 });
k.box("gold #d4a24a", -9, -52, 0.5, 0.5, 0, 2.6);
k.box("gold #d4a24a", 9, -52, 0.5, 0.5, 0, 2.6);

// The sign at the front: a stone block with a plate.
k.box("stone #e2d9c8", -10, -80, 12, 1.2, 0, 1.6);
k.box("stone #e2d9c8", 10, -80, 12, 1.2, 0, 1.6);

k.save(out);
