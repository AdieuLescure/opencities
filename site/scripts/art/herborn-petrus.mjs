// St. Peter's, the Catholic church of Herborn: a tall hall of rubble stone with a round end toward the street, low wings and a slim bell tower.
// Its outline and heights are from Hesse's survey office (LoD2). The windows, the bell openings and the cross are drawn by eye from a photo on the parish's website, which SOURCES.md names. The sides that it doesn't show are plain or estimated.
// The church is from 1959, so this is a simple shape: the relief on the round wall and the design of the round window are works of art and are left out.
// Run with: node site/scripts/art/herborn-petrus.mjs herborn-petrus.glb
import { readFileSync, writeFileSync } from "node:fs";
import { survey } from "./herborn-survey.mjs";
import { glb } from "./tools.mjs";

const { parts } = JSON.parse(readFileSync(new URL("herborn.json", import.meta.url), "utf8")).petrus, t = survey(Number(process.argv[3]));
const STONE = "stone #9a8d76", EDGE = "metal #45474a", CONCRETE = "paint #dedbd2", DARK = "paint #2b2d30", { PI, cos, sin } = Math;
const [HALL, EAST, PORCH, LINK, ROUND, WEST, ROOM, SOUTH, TOWER] = parts, top = (p) => p.roofs[0][0][2];
const ROOF = new Map([[HALL, "metal #b4b7ad"], [EAST, "paint #dcdad3"], [PORCH, "metal #8f9391"], [LINK, "metal #8f9391"], [ROUND, "slate #65686a"], [WEST, "metal #87909a"], [ROOM, "metal #a5a79f"], [SOUTH, "paint #dcdad3"], [TOWER, "stone #b9b4a2"]]);
const row = { every: 3, wide: 1.3, levels: [[1, 2.3], [3.9, 5]], style: { frame: CONCRETE, bars: [1, 1] } };
/** White slabs in front of the bells, on all four sides. */
const BELLS = [[-14.95, 28.4, 3.4], [-19.95, 28.8, 3.4], [-17.8, 24.7, 2.4], [-17.3, 32.5, 2.4]].map(([e, n, w]) => [e, n, w, 23.6, 28.2, { glass: DARK, frame: CONCRETE, bars: [w > 3 ? 5 : 4, 10], deep: 0.3 }]);
const SMALL = [[21, 26.6], [17.6, 26.4], [17.6, 28.2]].map(([up, n]) => [-15.2, n, 0.5, up, up + 0.55, { frame: CONCRETE, bars: [1, 1] }]);
for (const p of parts) {
  t.walls(p, [[-99, STONE], [top(p) - 0.22, EDGE]], p === TOWER ? [...BELLS, ...SMALL] : [], 6, p === EAST || p === SOUTH ? row : null);
  t.roofs(p, ROOF.get(p));
}
// The wall beside the round end, from south to north, with its round window.
{
  const f = t.wall([14.95, 4.75], [15.7, 15.75]), circle = (r) => Array.from({ length: 32 }, (_, i) => [4.4 + r * cos((i / 32) * 2 * PI), 9.2 + r * sin((i / 32) * 2 * PI)]);
  t.flat(CONCRETE, (x, y) => f.at(x, y, 0.1), circle(1.42)); t.flat("glass #39434c", (x, y) => f.at(x, y, 0.13), circle(1.26));
  for (const [x, w, a, b] of [[8.2, 1.1, 4.1, 5.2], [8.9, 1.5, 1, 2.1]]) { t.block(CONCRETE, f.at, x - w / 2 - 0.1, x + w / 2 + 0.1, a - 0.1, b + 0.1, -0.1, 0.05); t.window((q, y, d = 0) => f.at(q, y, d + 0.23), x, w, a, b, { frame: CONCRETE, side: CONCRETE, bars: [1, 1] }); }
}
// The round end: a joint from top to bottom, and small windows near the ground.
{
  const mid = [17.5, -2], r = 4.6, g = (-3.5 * PI) / 180, out = [cos(g), sin(g)], at = (x, y, d = 0) => [mid[0] + out[0] * (r + d) - out[1] * x, mid[1] + out[1] * (r + d) + out[0] * x, y];
  t.block(EDGE, at, -0.09, 0.09, 0, top(ROUND), -0.2, 0.06);
  for (const a of [-52, -27, 20, 45]) t.port(mid, r, a, 0.85, 3.2, 5.1, { trim: CONCRETE, frame: CONCRETE, bars: [1, 1] });
}
// The top of the tower is open inside its edge, and carries a slim cross.
{
  const up = top(TOWER), at = (x, y, d = 0) => [-15.7 + d, 26.4 + x, y];
  t.flat("stone #7c776a", (x, y) => [x, y, up + 0.16], [[-19.3, 25.7], [-15.9, 25.5], [-15.6, 31.6], [-19, 31.8]]);
  t.block(CONCRETE, at, -0.07, 0.07, up, up + 2.9, -0.07, 0.07, true); t.block(CONCRETE, at, -1.15, 1.15, up + 2.1, up + 2.24, -0.07, 0.07, true);
}
writeFileSync(process.argv[2] ?? "herborn-petrus.glb", glb(t.s));
