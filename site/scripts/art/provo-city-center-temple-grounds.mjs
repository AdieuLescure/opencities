// The grounds of the Provo City Center Temple: a lawn around the building, with walks crossing it.
// Simplified from the openly licensed 2021 photos on Wikimedia Commons. The lawn is flat, so it follows the ground only roughly.
//   node site/scripts/art/provo-city-center-temple-grounds.mjs OUT.glb
import { kit, rect } from "./temple-kit.mjs";

const [out] = process.argv.slice(2);
if (!out) throw new Error("Say where to save it: node site/scripts/art/provo-city-center-temple-grounds.mjs OUT.glb");
const k = kit(), LAWN = "dull #6f8f4e", WALK = "stone #cfc7b8";
k.flat(LAWN, rect(0, 0, 110, 80).map(([x, y]) => [x, y, 0]).map(([x, y]) => [x, y]), 0.02);
k.box(WALK, 0, 0, 110, 3, 0.02, 0.06);
k.box(WALK, 0, 0, 3, 80, 0.02, 0.06);
k.save(out);
