import { englandGround, englandRoofs, englandTrees, flight } from "../england.mjs";

const SCAN = flight(2023);
/** The town between the river and the first rises differs by only a few meters. Drawn as one even level, its lawns, courts and paths are as sharp as on a flat map. Castle Hill, the ridge to the west and the chalk hills in the southeast keep their height above it. */
const TOWN = 11, FROM = 15, RISES = 22;
export const evened = (z) => (z === undefined || z >= RISES ? z : z <= FROM ? TOWN : TOWN + ((z - FROM) / (RISES - FROM)) * (RISES - TOWN));

/** The old town with its colleges, from the Fitzwilliam Museum to Castle Hill and from Queen's Road to Jesus College. Mappers drew every lawn and path of its courts. */
const COLLEGES = [[52.1985, 0.1140], [52.1985, 0.1240], [52.2010, 0.1290], [52.2050, 0.1290], [52.2075, 0.1225], [52.2085, 0.1255], [52.2105, 0.1255], [52.2105, 0.1200], [52.2125, 0.1170], [52.2120, 0.1125], [52.2065, 0.1110], [52.2010, 0.1105]];

/** Two lawns that the map lacks: the Front Court of King's College, and Nevile's Court of Trinity College. Their edges are the walls in the laser scan, less a path of about 6 m. */
const LAWNS = [
  [[52.204580, 0.116081], [52.203987, 0.116191], [52.204054, 0.117203], [52.204638, 0.117085]],
  [[52.207166, 0.115182], [52.206873, 0.115071], [52.206779, 0.115735], [52.207072, 0.115846]],
];

// Cambridge, by the River Cam. The laser scan of 2023 measures its roofs, bare ground and trees, and is new enough for Eddington and most of the Biomedical Campus.
export default {
  box: [52.14, 0.03, 52.262, 0.222], whole: true, level: true, joins: true,
  ground: async (box, say) => { const at = await englandGround(box, say, SCAN); return (lat, lon) => evened(at(lat, lon)); },
  roofs: (buildings, box, options) => englandRoofs(buildings, box, { ...options, scan: SCAN }),
  source: { ...SCAN.source, used: "Bare ground, and heights and shapes of roofs" },
  trees: { source: { ...SCAN.source, used: "Positions and heights of trees" }, read: (box) => englandTrees(box, { most: 85000, scan: SCAN }), every: true },
  // June 24, 2026, was almost without clouds. It shows the gardens behind the houses and the fields around the town, which few mappers draw.
  greenery: { day: "S2C_MSIL2A_20260624T110621_R137_T30UYC_20260624T144908", cover: "ESA_WorldCover_10m_2021_v200_N51E000", mapped: COLLEGES, lawns: LAWNS, source: { name: "ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021 and 2026) processed by ESA WorldCover consortium", license: "CC BY 4.0", url: "https://esa-worldcover.org/en/data-access", used: "Gardens and farmland that the map doesn't have" } },
};
