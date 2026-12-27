import { AHN, BAG3D, dutchRoofs, dutchTrees } from "../netherlands.mjs";

// Haarlem. Inside the old moat each house is drawn in its measured levels, because most have a lower house behind the one in front.
const OLD_TOWN = [[52.3812, 4.6364], [52.3853, 4.6345], [52.3772, 4.6335], [52.3808, 4.6438], [52.3760, 4.6375]];
// The photo is a little green here, so most clay roofs came out gray. This makes the sunny slate of the Grote Kerk and the Grote Markt's paving neutral, as measured in it.
export const CAST = [1, 0.93, 0.97];
// Small buildings in the water without a register number, which 3DBAG doesn't have. The tops are read from AHN4 itself.
const LOW = { 1267129086: 3, 511867023: 2, 511867024: 2, 511867025: 2 };
/** Mappers drew the supports of the bridges over the Spaarne as buildings, which came out as brick houses standing in the river. The builder makes its own supports under a bridge. */
export function tidy(buildings) {
  for (let i = buildings.length - 1; i >= 0; i--) { const { id, tags } = buildings[i]; if (tags?.["bridge:support"]) buildings.splice(i, 1); else if (LOW[id] && tags) tags.height ??= String(LOW[id]); }
  return buildings;
}
export default {
  box: [52.33, 4.55, 52.44, 4.72], joins: true, square: true,
  roofs: (buildings, box, more) => dutchRoofs(tidy(buildings), box, { ...more, focus: OLD_TOWN, near: 500, water: -0.6, cast: CAST }),
  source: { ...BAG3D, used: "Heights, levels and shapes of roofs" },
  trees: { source: { ...AHN, used: "Positions and heights of trees" }, read: (box) => dutchTrees(box, { most: 40000 }), every: true },
};
