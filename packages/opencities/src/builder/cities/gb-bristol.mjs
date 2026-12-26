import { EA, englandGround, englandRoofs, englandTrees } from "../england.mjs";

// Bristol, whose Avon Gorge falls about 80 m in 100 m, so the ground needs a height every 10 m, and bare rock on its cliffs. The laser scan measures its roofs, bare ground and trees.
export default {
  box: [51.35, -2.75, 51.56, -2.45], ground: englandGround, whole: true, mountains: true, step: 10, roofs: englandRoofs, joins: true,
  source: { ...EA, used: "Bare ground, heights and shapes of roofs, and towers that the map has no sections for" },
  trees: { source: { ...EA, used: "Positions and heights of trees" }, read: englandTrees },
};
