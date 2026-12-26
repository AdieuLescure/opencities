// Which street is which, for the name plates on corners. The map keeps where streets run but not what they are called, so
// the names come from the city's own register, which draws the ground of every street. A piece of street gets the name of
// the ground it lies on. One that lies mostly on none, such as a path in a courtyard, stays without.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { boxOf, insideOf, project } from "./geo.mjs";
import { CITIES } from "./records.mjs";
import { withLandmarks } from "./tour.mjs";

const pairs = (f) => Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2], f[i * 2 + 1]]);
/** Points every 3 m along a line, away from its ends, where the ground of two streets meets. */
function along(line) {
  const long = line.slice(1).map(([x, y], i) => Math.hypot(x - line[i][0], y - line[i][1])), all = long.reduce((s, l) => s + l, 0), n = Math.max(1, Math.floor(all / 6)), out = [];
  for (let k = 0; k < n; k++) {
    let t = all * (0.15 + (0.7 * (k + 0.5)) / n), i = 0;
    while (i < long.length - 1 && t > long[i]) t -= long[i++];
    const [ax, ay] = line[i], [bx, by] = line[i + 1], f = long[i] ? t / long[i] : 0;
    out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
  }
  return out;
}

/** Names for the roads that `within` accepts, as [index of the road, name]. `streets` are { name, areas }, where an area is a list of rings in the scene's half meters: its outline, then its holes. */
export function namesOf(roads, streets, within = () => true) {
  const grounds = streets.flatMap(({ name, areas }) => areas.map(([outline, ...holes]) => { const [x0, y0, x1, y1] = boxOf(outline), on = insideOf(outline), off = holes.map((h) => insideOf(h)); return { name, has: (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 && on(p) && !off.some((h) => h(p)) }; }));
  const out = [];
  roads.forEach(([, ...l], i) => {
    const line = pairs(l);
    if (!within(line)) return;
    const points = along(line), votes = new Map();
    for (const p of points) for (const name of new Set(grounds.filter((g) => g.has(p)).map((g) => g.name))) votes.set(name, (votes.get(name) ?? 0) + 1);
    const [first, second] = [...votes].sort((a, b) => b[1] - a[1]);
    // Two names for the same ground, such as a passage under a square, can't be told apart.
    if (first && first[1] > points.length / 2 && first[1] !== second?.[1]) out.push([i, first[0]]);
  });
  return out;
}

const cityOf = ({ center: [lat, lon] }) => CITIES.find(({ plates, box: [s, w, n, e] }) => plates && lat > s && lat < n && lon > w && lon < e);
/** Whether a city has plates on its corners. */
export const platesIn = (place) => Boolean(cityOf(place));

/** Reads the names again and writes them to `street.json`, for a city whose file in `cities/` has `plates`. */
export async function addStreetNames(folder, say = () => {}) {
  const read = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = read("place.json"), plates = cityOf(place)?.plates;
  if (!plates) return say(`No street plates are set up for ${folder}. Add "plates" to its file in builder/cities/.`);
  const scene = read("scene.json"), street = read("street.json"), p = project(place.center), [s, w, n, e] = plates.area, [x0, y0] = p.to({ lat: s, lon: w }), [x1, y1] = p.to({ lat: n, lon: e });
  const streets = (await plates.read(plates.area)).map(({ name, areas }) => ({ name, areas: areas.map((rings) => rings.map((r) => r.map(([lon, lat]) => p.to({ lat, lon })))) }));
  const within = (line) => line.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1), names = namesOf(scene.roads, streets, within), list = [...new Set(names.map(([, n]) => n))].sort((a, b) => a.localeCompare(b, "en"));
  // A road is found again by its two ends, so the names still fit when the roads are read again in another order.
  street.names = { list, roads: names.map(([i, n]) => { const r = scene.roads[i]; return [list.indexOf(n), r[1], r[2], r.at(-2), r.at(-1)]; }) };
  writeStreet(folder, street);
  if (!place.sources.some((q) => q.url === plates.source.url)) { place.sources.push(plates.source); const text = `${JSON.stringify(place, null, 2)}\n`; writeFileSync(join(folder, "place.json"), place.landmarks ? withLandmarks(text, place.landmarks) : text); }
  say(`Street names of ${folder}: ${list.length} names on ${names.length} pieces of street. ${scene.roads.filter(([, ...l]) => within(pairs(l))).length - names.length} pieces lie on no street in the register.`);
  return names;
}

/** `street.json`, with one shop on each line. */
export function writeStreet(folder, { shops, ...about }) { writeFileSync(join(folder, "street.json"), `${JSON.stringify(about).slice(0, -1)},"shops":[\n${shops.map((s) => JSON.stringify(s)).join(",\n")}\n]}\n`); }
