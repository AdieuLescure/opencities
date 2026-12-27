import { EA, englandDecks, englandGround, englandRoofs, englandTrees } from "../england.mjs";

// Newcastle upon Tyne and Gateshead, which face each other across a gorge about 30 m deep, so the ground needs a height every 12 m. The laser scan measures the ground, the roofs, the trees, and how high the bridges and motorways stand.
export default {
  box: [54.86, -1.78, 55.06, -1.43], ground: englandGround, whole: true, hilly: true, step: 12, joins: true, rails: true, roofs: englandRoofs, decks: englandDecks,
  source: { ...EA, used: "Bare ground, heights and shapes of roofs, and heights of raised roads and railways" },
  trees: { source: { ...EA, used: "Positions and heights of trees" }, read: (box) => englandTrees(box, { most: 50000 }) },
};
