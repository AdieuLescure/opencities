import { EA, englandDecks, englandGround, englandRoofs, englandTrees } from "../england.mjs";
import { METERS } from "../geo.mjs";

/** Footbridges that are only 2 or 3 m wide, so the reader for raised roads sees the ground beside them. By map id, their decks as [lat, lon, meters above the sea], read from the same scan by hand. Each line goes on past the bridge until the map's own ground is as high, so people can walk onto it. */
const FOOTBRIDGES = {
  // Kingsgate Bridge
  13784785: [[54.772996, -1.571962, 47.9], [54.773006, -1.572005, 48.1], [54.773257, -1.573111, 48.1], [54.77338, -1.573391, 48.1], [54.773424, -1.57349, 48.1]],
  // Kingfisher Bridge
  12873263: [[54.772756, -1.557019, 34.8], [54.772695, -1.557084, 36.4], [54.772583, -1.557203, 36.9], [54.772527, -1.557262, 37.2], [54.772389, -1.557408, 36.8], [54.772283, -1.55752, 36.2], [54.772245, -1.557561, 35.2]],
  // Highgate Bridge
  23998950: [[54.778439, -1.580517, 51.6], [54.778367, -1.580522, 52.9], [54.778261, -1.580518, 53.5], [54.778209, -1.580516, 53.5], [54.778088, -1.580543, 52.5], [54.778017, -1.580559, 51.5]],
  // Silver Link Bridge
  33362994: [[54.777037, -1.557417, 71.4], [54.776974, -1.557407, 71.4], [54.776718, -1.557369, 72.1], [54.776463, -1.557331, 72.6], [54.776436, -1.557327, 73.1]],
  // Aldin Grange Bridge
  25510974: [[54.780634, -1.613384, 74.1], [54.780643, -1.61346, 74.4], [54.780673, -1.613722, 74.4], [54.780682, -1.613798, 72.6]],
};

/** The heights of raised roads, and of the footbridges within 2 m of their lines. */
async function decks(box, options) {
  const { center: [lat, lon], low } = options, wide = await englandDecks(box, options), kx = METERS * Math.cos((lat * Math.PI) / 180);
  const lines = Object.values(FOOTBRIDGES).map((l) => l.map(([a, b, up]) => [(b - lon) * kx, (a - lat) * METERS, up - low]));
  return (east, north, expected) => {
    for (const l of lines) for (let i = 1; i < l.length; i++) {
      const [ax, ay, a] = l[i - 1], [bx, by, b] = l[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((east - ax) * dx + (north - ay) * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(ax + dx * t - east, ay + dy * t - north) < 2) return a + (b - a) * t;
    }
    return wide(east, north, expected);
  };
}

// Durham, whose cathedral and castle stand on a wooded rock that the River Wear runs around on three sides. Its banks climb about 25 m in 60 m, so the ground needs a height every 10 m. The laser scan measures its roofs, bridges, bare ground and trees. `mountains` draws the hills past the map's edge, up to the North Pennines.
export default {
  box: [54.7, -1.7, 54.86, -1.44], ground: englandGround, whole: true, hilly: true, mountains: true, step: 10, roofs: englandRoofs, decks, footbridges: FOOTBRIDGES, joins: true,
  source: { ...EA, used: "Bare ground, and heights and shapes of roofs" },
  trees: { source: { ...EA, used: "Positions and heights of trees" }, read: (box) => englandTrees(box, { most: 60000 }) },
};
