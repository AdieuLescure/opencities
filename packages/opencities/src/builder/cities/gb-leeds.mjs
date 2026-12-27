import { EA, englandGround, englandRoofs, englandTrees } from "../england.mjs";

// Leeds. The scan is from late December 2019, so towers finished since keep the map's heights. Mappers drew 130,000 buildings here, most of them single houses in terraces.
export default {
  box: [53.72, -1.72, 53.9, -1.36], ground: englandGround, whole: true, joins: true, rails: true, roofs: englandRoofs,
  source: { ...EA, used: "Bare ground, and heights and shapes of roofs" },
  trees: { source: { ...EA, used: "Positions and heights of trees" }, read: englandTrees },
};
