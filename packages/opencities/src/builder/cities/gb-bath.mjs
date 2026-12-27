import { EA, englandFine, englandStreetRoofs, englandStreets, englandTrees } from "../england.mjs";

// Bath, which climbs from the river Avon up hills of 200 m on every side. The laser scan measures its roofs, bare ground and trees.
export default {
  box: [51.33, -2.45, 51.44, -2.27], ground: englandStreets, whole: true, mountains: true, step: 16, roofs: englandStreetRoofs, joins: true, rails: true,
  // Churches and halls are of the same honey-colored limestone as the houses.
  stones: { "#cdc6b8": "#cfb787", "#cfc3ac": "#d2bb8c", "#c2a37f": "#c8aa76", "#cfc5b0": "#d3bd90" },
  // The Avon runs 9 m below the streets, between the wall of Grand Parade and the gardens, and drops over the steps of Pulteney Weir.
  finer: { spots: [[51.3832, -2.3578, 190], [51.3812, -2.3569, 190]], read: englandFine },
  source: { ...EA, used: "Bare ground, heights and shapes of roofs, and towers that the map has no sections for" },
  trees: { source: { ...EA, used: "Positions and heights of trees" }, read: (box) => englandTrees(box, { most: 60000 }), every: true },
  // Its fields, gardens and lawns, most of which nobody has mapped. May 25, 2026 had no clouds over any of it, and the grass wasn't cut yet.
  greenery: { day: "S2C_MSIL2A_20260525T110621_R137_T30UWB_20260525T144513", cover: "ESA_WorldCover_10m_2021_v200_N51W003",
    source: { name: "ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium", license: "CC BY 4.0", url: "https://esa-worldcover.org/en/data-access", used: "Which ground is grass and farmland" } },
};
