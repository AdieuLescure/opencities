import { getJson } from "../net.mjs";
import { shapeOf } from "../plants.mjs";

const LIST = "https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Urban_Tree_Canopy/MapServer/23";

/** The city's laser scan gives most crowns a height, in feet: it agrees with the trees we measured ourselves. The others get one from their trunk's width in inches, as in New York. */
const tall = ({ MAX_CROWN_HEIGHT: feet, DBH: trunk }) => Math.round(10 * Math.min(36, Math.max(3, feet > 6 && feet < 130 ? feet * 0.3048 : 3 + 3.2 * Math.sqrt(Math.min(40, Math.max(0, trunk || 4)))))) / 10;

/** Whether a tree stands there. The list also has dead trees, spots whose tree is gone, and spots that are empty or only planned. */
const stands = ({ TBOX_STAT: spot, CONDITION: health }) => health !== "Dead" && !["Retired", "Proposed", "Open", "Delete"].includes(spot);

export default {
  // The city's trees along its streets. The National Park Service looks after the Mall and the Tidal Basin, so their trees aren't on this list.
  box: [38.79, -77.12, 39.0, -76.9], mostTrees: 140000,
  trees: {
    source: { name: "DC Urban Forestry, Street Trees", license: "CC BY 4.0", url: LIST, used: "Positions, heights and species of street trees" },
    async read([s, w, n, e]) {
      const out = [], PAGE = 2000;
      for (let after = 0; ;) {
        const { features, error } = await getJson(`${LIST}/query?${new URLSearchParams({ where: `OBJECTID>${after} AND SCI_NM IS NOT NULL AND SCI_NM<>'No Tree'`, geometry: [w, s, e, n].join(","), geometryType: "esriGeometryEnvelope", inSR: "4326", outSR: "4326", outFields: "OBJECTID,SCI_NM,DBH,MAX_CROWN_HEIGHT,TBOX_STAT,CONDITION", orderByFields: "OBJECTID", resultRecordCount: PAGE, f: "json" })}`);
        if (!features) throw new Error(error?.message ?? "no trees came back");
        for (const { attributes: a, geometry: g } of features) if (g && stands(a)) out.push({ lon: g.x, lat: g.y, tall: tall(a), shape: shapeOf(a.SCI_NM) });
        if (!features.length) return out;
        after = features.at(-1).attributes.OBJECTID;
      }
    },
  },
};
