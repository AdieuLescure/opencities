import { AHN, BAG3D, dutchRoofs, dutchTrees } from "../netherlands.mjs";

// Haarlem. Inside the old moat each house is drawn in its measured levels, because most have a lower house behind the one in front.
const OLD_TOWN = [[52.3812, 4.6364], [52.3853, 4.6345], [52.3772, 4.6335], [52.3808, 4.6438], [52.3760, 4.6375]];
export default {
  box: [52.33, 4.55, 52.44, 4.72], joins: true, square: true,
  roofs: (buildings, box, more) => dutchRoofs(buildings, box, { ...more, focus: OLD_TOWN, near: 500, water: -0.6 }),
  source: { ...BAG3D, used: "Heights, levels and shapes of roofs" },
  trees: { source: { ...AHN, used: "Positions and heights of trees" }, read: (box) => dutchTrees(box, { most: 40000 }), every: true },
};
