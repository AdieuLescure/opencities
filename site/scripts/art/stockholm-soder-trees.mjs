// The trees of Södermalm, Långholmen and Reimersholme, one for each treetop in an open map of tree heights. The map had filled only its few mapped woods, so parks, cliffs, yards and quays stood bare.
// Run with: node site/scripts/art/stockholm-soder-trees.mjs. It changes only trees.bin and the number of trees in place.json. Trees whose kind is on OpenStreetMap stay.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { freeCrowns, STOCKHOLM_CROWNS } from "../../../packages/opencities/src/builder/crowns.mjs";
import { boxOf, inside, project } from "../../../packages/opencities/src/builder/geo.mjs";
import { SHAPES, shapeIn, tallOf, withShape } from "../../../packages/opencities/src/engine/tree-shapes.mjs";
import { pairs, shore } from "./stockholm-shore.mjs";

const folder = fileURLToPath(new URL("../../../places/se/stockholm/", import.meta.url)), json = (f) => JSON.parse(readFileSync(folder + f, "utf8"));
const scene = json("scene.json"), place = json("place.json"), { to, from } = project(place.center);
/** Where the trees are changed, in meters from the map's center: the three islands, without the shores across the water. */
const AREA = [[-3300, -180], [-1700, -180], [-1500, -400], [-200, -490], [-60, -565], [170, -625], [330, -640], [1700, -960], [1900, -1500], [1700, -1900], [1500, -2080], [1000, -2250], [0, -2250], [-900, -2130], [-1700, -2000], [-2150, -1560], [-2400, -1330], [-2850, -1160], [-3200, -1080], [-3300, -800]].map((p) => p.map((v) => v * 2));
const wetAt = shore(scene);

const file = readFileSync(`${folder}trees.bin`), old = Array.from({ length: file.length / 6 }, (_, i) => [0, 2, 4].map((k) => file.readInt16LE(i * 6 + k))), here = (t) => inside(t, AREA);
const kept = old.filter((t) => !here(t)), known = old.filter((t) => here(t) && shapeIn(t[2])).map(([x, y, t]) => Object.assign([x, y, tallOf(t) / 10], { shape: shapeIn(t) }));
const [w, s, e, n] = boxOf(AREA), [a, b] = [from([w, s]), from([e, n])];
const crowns = (await STOCKHOLM_CROWNS.read([a.lat, a.lon, b.lat, b.lon])).filter((t) => inside(to(t), AREA));
const buildings = [...scene.buildings.map((b) => b.slice(2)), ...scene.parts.map((p) => p.slice(10))].map((r) => ({ ring: pairs(r) })).filter(({ ring }) => here(ring[0]));
// New Slussen and its quay are younger than the pictures behind the survey, and the streets there are drawn by a script.
const NEW = [[-130, -540], [-100, -640], [-20, -660], [60, -740], [120, -740], [130, -660], [520, -830], [1340, -1060], [1340, -1030], [700, -870], [330, -680], [180, -520], [20, -470]].map((p) => p.map((v) => v * 2));
// Woods are filled between their treetops wherever the survey shows them, since the cliffs and yards aren't drawn as green on OpenStreetMap.
const { spots, groves, standing } = freeCrowns(crowns, { to, h: place.reach * 2, wetAt: (q) => wetAt(q) || inside(q, NEW), buildings, roads: scene.roads, decks: scene.decks, trees: known, green: [AREA] });
/** The survey has only heights. Tall narrow kinds and broad ones are mixed in evenly, so a wood isn't one shape: birch, lime and oak are the usual ones here. */
const kind = (x, y) => { const r = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1; return SHAPES.indexOf(r < 0.16 ? "slender" : r < 0.4 ? "oval" : r < 0.55 ? "spreading" : "round"); };
const fresh = [...spots.values(), ...groves.values()].map(([x, y, tall]) => [Math.round(x), Math.round(y), withShape(Math.round(Math.max(4, tall) * 10), kind(x, y))]);
const all = [...kept, ...standing.map((t) => [t[0], t[1], withShape(Math.round(t[2] * 10), t.shape)]), ...fresh], out = Buffer.alloc(all.length * 6);
all.forEach((t, i) => t.forEach((v, k) => out.writeInt16LE(v, i * 6 + k * 2)));
writeFileSync(`${folder}trees.bin`, out);
const text = readFileSync(`${folder}place.json`, "utf8"); writeFileSync(`${folder}place.json`, text.replace(/("trees": )\d+/, `$1${all.length}`));
console.log(`${old.length - kept.length} trees became ${all.length - kept.length}: ${spots.size} treetops, ${groves.size} between them in woods, and ${standing.length} from the map. Now ${all.length} in all.`);
