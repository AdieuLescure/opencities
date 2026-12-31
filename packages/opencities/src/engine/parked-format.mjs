// Cars that stand still, as `scene.json` keeps them under `parked`: four whole numbers for each.
// East and north of the center in decimeters, the way its front points in degrees clockwise from the north, and its paint.

/** The colors of cars, as numbered in the file. */
export const PAINTS = ["#efefeb", "#f7f7f4", "#e2e4e6", "#28292d", "#323439", "#595b60", "#74787e", "#989ca1", "#b9bcc1", "#ced0cf", "#364e70", "#96332e", "#35584a"];
export const PARTS = 4;

export const isParked = (list, reach) => Array.isArray(list) && list.length % PARTS === 0 && list.every((v, i) => Number.isInteger(v) && (i % PARTS < 2 ? Math.abs(v) <= reach * 10 : v >= 0 && v < (i % PARTS === 2 ? 360 : PAINTS.length)));
/** Each car in the scene's meters, east and south. */
export const parkedOf = (list) => Array.from({ length: list.length / PARTS }, (_, i) => ({ x: list[i * PARTS] / 10, z: -list[i * PARTS + 1] / 10, turn: Math.PI - (list[i * PARTS + 2] * Math.PI) / 180, paint: list[i * PARTS + 3] }));

const rgb = (c) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
/** The paint closest to a color of the photo. Gray counts by its light, and only a clear color is one. */
export function paintNear([r, g, b]) {
  const most = Math.max(r, g, b), least = Math.min(r, g, b), clear = most - least > 38 && (most - least) / most > 0.3;
  if (clear) return b === most ? 10 : r === most ? 11 : 12;
  const light = (r + g + b) / 3;
  let best = 0, far = Infinity;
  PAINTS.forEach((c, i) => { if (i > 9) return; const d = Math.abs(rgb(c).reduce((a, v) => a + v, 0) / 3 - light); if (d < far) { far = d; best = i; } });
  return best;
}
