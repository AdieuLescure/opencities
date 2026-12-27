import { EA, englandDecks, englandGround, englandRoofs, englandTrees } from "../england.mjs";

// Durham, whose cathedral and castle stand on a wooded rock that the River Wear runs around on three sides. Its banks climb about 25 m in 60 m, so the ground needs a height every 10 m. The laser scan measures its roofs, bridges, bare ground and trees. `mountains` draws the hills past the map's edge, up to the North Pennines.
export default {
  box: [54.7, -1.7, 54.86, -1.44], ground: englandGround, whole: true, hilly: true, mountains: true, step: 10, roofs: englandRoofs, decks: englandDecks, joins: true,
  source: { ...EA, used: "Bare ground, and heights and shapes of roofs" },
  trees: { source: { ...EA, used: "Positions and heights of trees" }, read: (box) => englandTrees(box, { most: 60000 }) },
};
