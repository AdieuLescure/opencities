import { EA, englandGround, englandRoofs, englandTrees, flight } from "../england.mjs";

/** The flight of early 2023, which has the city center and everything east of it. West of the railway, the 2022 composite fills in. */
export const SCAN = flight(2023);

// Oxford, between the Thames and the Cherwell.
export default {
  box: [51.67, -1.36, 51.84, -1.14], ground: (box, say) => englandGround(box, say, SCAN), whole: true, joins: true, rails: true,
  roofs: (buildings, box, options) => englandRoofs(buildings, box, { ...options, scan: SCAN }),
  source: { ...EA, used: "Bare ground, and heights and shapes of roofs" },
  trees: { source: { ...EA, used: "Positions and heights of trees" }, read: (box) => englandTrees(box, { scan: SCAN }) },
};
