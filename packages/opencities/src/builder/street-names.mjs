// Which street is which, for the name plates on corners. The map keeps where streets run but not what they are called, so
// the names come from the addresses already in the place: OpenStreetMap's shops and buildings. A street gets a name only
// when its addresses agree. One without enough of them stays without, because a wrong plate is worse than none.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { middle, project } from "./geo.mjs";
import { CITIES } from "./records.mjs";

const KIND = /^(rue|boulevard|avenue|place|passage|impasse|quai|square|cour|villa|allée|cité|galerie|pont|ruelle|sentier|chemin)\s/i;
/** The street in an address such as "12 bis Rue des Rosiers", or null. */
export const streetIn = (address) => { const s = address?.replace(/[’`]/g, "'").replace(/^[\d\s,;/–-]+(?:(?:bis|ter|quater|[a-d])\s+)?/i, "").trim(); return s && KIND.test(s) && !/[,;\d]/.test(s) ? s : null; };
/** The same street is written in several ways, with or without accents, hyphens and capitals. */
export const sameStreet = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/[^a-z]+/g, " ").trim();

const pairs = (f) => Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2], f[i * 2 + 1]]);
const awayFrom = ([x, y], line) => {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], dx = line[i][0] - ax, dy = line[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return best;
};

/** Names for the roads that `within` accepts, as [index of the road, name]. `addresses` are { at: [x, y], street } in the scene's half meters. */
export function namesOf(roads, addresses, within = () => true) {
  const written = new Map(), lines = roads.map(([w, ...l]) => ({ w, line: pairs(l) })), votes = new Map();
  for (const { street } of addresses) { const k = sameStreet(street), m = written.get(k) ?? new Map(); m.set(street, (m.get(street) ?? 0) + 1); written.set(k, m); }
  const boxes = lines.map(({ line }) => [Math.min(...line.map((q) => q[0])), Math.min(...line.map((q) => q[1])), Math.max(...line.map((q) => q[0])), Math.max(...line.map((q) => q[1]))]);
  for (const { at, street } of addresses) {
    // A shop on a corner is as close to the other street, so it has a say only where one street is clearly nearest.
    const near = lines.map((r, i) => { const b = boxes[i]; return at[0] < b[0] - 80 || at[0] > b[2] + 80 || at[1] < b[1] - 80 || at[1] > b[3] + 80 ? null : { i, far: awayFrom(at, r.line) / 2 - r.w / 2 }; }).filter((r) => r && r.far < 18).sort((a, b) => a.far - b.far);
    if (!near.length) continue;
    const k = sameStreet(street);
    for (const { i, far } of near) {
      if (far > near[0].far + 0.5) break;
      const v = votes.get(i) ?? new Map(), weight = near.some((o) => o.i !== i && o.far < far + 4) ? 0.5 : 1;
      v.set(k, (v.get(k) ?? 0) + weight); votes.set(i, v);
    }
  }
  const spelled = (k) => [...written.get(k)].sort((a, b) => b[1] - a[1] || /^[A-ZÀ-Þ]/.test(b[0]) - /^[A-ZÀ-Þ]/.test(a[0]) || a[0].localeCompare(b[0]))[0][0];
  const named = new Map();
  for (const [i, v] of votes) {
    const all = [...v.values()].reduce((s, n) => s + n, 0), [k, n] = [...v].sort((a, b) => b[1] - a[1])[0];
    if (n >= 2 && n / all >= 0.75) named.set(i, k);
  }
  // The map cuts a street at every crossing. A piece between two of the same name, straight on from both, has it too.
  const ends = new Map(), key = (q) => q.join(), way = (line, last) => { const [a, b] = last ? [line.at(-1), line.at(-2)] : line; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  lines.forEach(({ line }, i) => { for (const last of [false, true]) { const k = key(last ? line.at(-1) : line[0]); ends.set(k, [...(ends.get(k) ?? []), { i, way: way(line, last) }]); } });
  const onward = (i, last) => { const { line } = lines[i], d = way(line, last); return (ends.get(key(last ? line.at(-1) : line[0])) ?? []).filter((o) => o.i !== i && o.way[0] * d[0] + o.way[1] * d[1] < -0.9).map((o) => o.i); };
  for (let more = true; more; ) {
    more = false;
    for (let i = 0; i < lines.length; i++) {
      if (named.has(i)) continue;
      const [a, b] = [false, true].map((last) => new Set(onward(i, last).map((o) => named.get(o)).filter(Boolean))), k = [...a].find((n) => b.has(n));
      const against = [...(votes.get(i) ?? [])].some(([n, v]) => n !== k && v >= 2);
      if (k && !against) { named.set(i, k); more = true; }
    }
  }
  return [...named].filter(([i]) => within(lines[i].line)).sort((a, b) => a[0] - b[0]).map(([i, k]) => [i, spelled(k)]);
}

/** The part of a city that has plates on its corners, or undefined. */
export const platesIn = ({ center: [lat, lon] }) => CITIES.find(({ plates, box: [s, w, n, e] }) => plates && lat > s && lat < n && lon > w && lon < e)?.plates.area;

/** Reads the names again and writes them to `street.json`, for a city whose file in `cities/` has `plates`. */
export function addStreetNames(folder, say = () => {}) {
  const read = (f) => JSON.parse(readFileSync(join(folder, f), "utf8")), place = read("place.json"), area = platesIn(place);
  if (!area) return say(`No street plates are set up for ${folder}. Add "plates" to its file in builder/cities/.`);
  const scene = read("scene.json"), street = read("street.json"), about = existsSync(join(folder, "about.json")) ? read("about.json") : { buildings: {} }, p = project(place.center), [x0, y0] = p.to({ lat: area[0], lon: area[1] }), [x1, y1] = p.to({ lat: area[2], lon: area[3] });
  const outlines = new Map(scene.buildings.map(([id, , ...l]) => [id, pairs(l)]));
  const addresses = [
    ...street.shops.map((s) => ({ at: p.to({ lat: s.at[0], lon: s.at[1] }), street: streetIn(s.address) })),
    ...Object.entries(about.buildings).filter(([id]) => outlines.has(id)).map(([id, b]) => ({ at: middle(outlines.get(id)), street: streetIn(b.address) })),
  ].filter((a) => a.street && a.at[0] > x0 - 200 && a.at[0] < x1 + 200 && a.at[1] > y0 - 200 && a.at[1] < y1 + 200);
  const within = (line) => line.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1), names = namesOf(scene.roads, addresses, within), list = [...new Set(names.map(([, n]) => n))].sort((a, b) => a.localeCompare(b));
  // A road is found again by its two ends, so the names still fit when the roads are read again in another order.
  street.names = { list, roads: names.map(([i, n]) => { const r = scene.roads[i]; return [list.indexOf(n), r[1], r[2], r.at(-2), r.at(-1)]; }) };
  writeStreet(folder, street);
  say(`Street names of ${folder}: ${list.length} names on ${names.length} pieces of street, from ${addresses.length} addresses. ${scene.roads.filter(([, ...l]) => within(pairs(l))).length - names.length} pieces have too few to be sure.`);
  return names;
}

/** `street.json`, with one shop on each line. */
export function writeStreet(folder, { shops, ...about }) { writeFileSync(join(folder, "street.json"), `${JSON.stringify(about).slice(0, -1)},"shops":[\n${shops.map((s) => JSON.stringify(s)).join(",\n")}\n]}\n`); }
