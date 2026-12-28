import { above, bases, canada, HRDEM } from "../canada.mjs";
import { METERS } from "../geo.mjs";
import { remeasured, trusted, withoutTrees } from "../lidarbc.mjs";
import { getBytes } from "../net.mjs";
import { speciesShape } from "../plants.mjs";
import { CONE, ROUND } from "../../engine/tree-shapes.mjs";

// Montreal. The national mosaic uses the survey that was flown over the whole region in 2023, and sees everything on this map. Mount Royal rises 200 m above downtown, so the ground heights are kept. Mappers drew 67,000 buildings here, most of them houses in rows, so the smallest are joined into blocks.
// `moved` was measured on the walls of 5,161 buildings spread over the map. By neighborhood it runs from 0 to 0.5 m west and from 0.25 m south to 1.1 m north.
const BOX = [45.47, -73.65, 45.58, -73.5], MOVED = [-0.25, 0.25], scan = canada({ moved: MOVED });
const roll = (n) => { const x = Math.sin((n % 100003) * 12.9898) * 43758.5453; return x - Math.floor(x); };

const TREES = "https://donnees.montreal.ca/dataset/b89fd27d-4b49-461b-8e54-fa2b34a628c4/resource/64e28fe6-ef37-437a-972d-d1d3f1f7d891/download/arbres-publics.csv";
/** One line of a table with commas, where a value in quotes may hold commas of its own. */
const cellsOf = (line) => Array.from(line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g), ([, v]) => v.replace(/^"|"$/g, ""));
/** The City's own list of the trees along its streets and in its parks, with the species of each. */
async function cityList() {
  const lines = (await getBytes(TREES)).toString("utf8").split(/\r?\n/), head = cellsOf(lines[0].replace(/^\uFEFF/, "")), [name, east, north] = ["Essence_latin", "Longitude", "Latitude"].map((k) => head.indexOf(k)), out = [];
  if (Math.min(name, east, north) < 0) throw new Error("Montreal's list of trees came back in another form");
  for (const line of lines.slice(1)) {
    const c = cellsOf(line), lat = Number(c[north]), lon = Number(c[east]);
    if (lat > BOX[0] && lat < BOX[2] && lon > BOX[1] && lon < BOX[3]) out.push({ lat, lon, shape: speciesShape(c[name]) });
  }
  return out;
}

/** Outlines that lie inside another building. The bus terminus fills the lower floors of 1000 de la Gauchetière, and otherwise gets all of that tower's sections. */
const INSIDE = new Set([114875721]);

/** Downtown's towers stand on wide bases, which the scan would take for the whole building, and trees hang over the houses. */
async function roofs(buildings, box, options) {
  for (let i = buildings.length; i--;) if (INSIDE.has(buildings[i].id)) buildings.splice(i, 1);
  const { center, drawn = [] } = options, grid = { ...(await above(center, Math.ceil(((box[2] - box[0]) * METERS) / 2) + 40, MOVED)), center };
  remeasured(drawn, grid);
  const back = trusted(buildings, grid), fitted = await scan.roofs(buildings, box, options);
  back(fitted.sections);
  return { ...fitted, sections: bases(buildings, withoutTrees(fitted.sections, buildings, grid), { ...grid, drawn }) };
}

export default {
  box: BOX, mostTrees: 60000, ground: scan.ground, whole: true, step: 16, hilly: true, joins: true, roofs,
  source: { ...HRDEM, used: "Bare ground, and heights and shapes of roofs, from the survey of 2023" },
  trees: { source: { ...HRDEM, used: "Positions and heights of trees" }, read: async (box) => (await scan.trees({ most: 60000 })(box)).map((t, k) => ({ ...t, shape: roll(k * 7 + 3) < 0.05 ? CONE : ROUND })), every: true },
  survey: { source: { name: "Ville de Montréal, Arbres publics", license: "CC-BY-4.0", url: "https://donnees.montreal.ca/dataset/arbres", used: "Species of the trees that the City looks after, matched to treetops" }, read: cityList },
};
