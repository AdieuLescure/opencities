import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { styleFor } from "../engine/explore/signs/names.js";
import { METERS } from "./geo.mjs";
import { overpass, RECENT } from "./net.mjs";
import { ROADS } from "./roads.mjs";

const streets = [...Object.keys(ROADS).filter((k) => !k.startsWith("motorway") && k !== "access"), "service", "road"];
const raised = (v) => v && v !== "no";
const other = (tags, name) => ["name:en", "name:zh", "name:ja", "name:ko", ...Object.keys(tags).filter((k) => /^name:[a-z]{2,3}$/.test(k)).sort()]
  .map((k) => tags[k]?.trim()).find((s) => s && s !== name);

export function signStyle({ center: [lat, lon], id, name, kind }) {
  if (kind !== "park") return styleFor({ lat, lon, city: name, country: id?.split("/")[0] });
}

// A street runs both ways. Double the angle before averaging, so opposite arms agree.
function bearing(arms) {
  let east = 0, north = 0;
  for (const a of arms) { east += Math.sin(2 * a); north += Math.cos(2 * a); }
  return (Math.round(Math.atan2(east, north) * 900 / Math.PI) + 1800) % 1800 / 10;
}

/** Only a shared node counts. Lines that cross on the map can be on different levels. */
export function cornersFrom(ways, { center: [lat, lon], reach }) {
  const wide = METERS * Math.cos(lat * Math.PI / 180), here = (a, b) => Math.abs(a - lat) * METERS <= reach && Math.abs(b - lon) * wide <= reach;
  const at = new Map(), second = new Map();
  for (const { nodes, geometry, tags: t = {} } of ways.slice().sort((a, b) => a.id - b.id)) {
    const name = t.name?.trim();
    if (!name || !streets.includes(t.highway) || raised(t.bridge) || raised(t.tunnel) || t.area === "yes") continue;
    if (!second.get(name)) second.set(name, other(t, name));
    nodes.forEach((id, i) => {
      const p = geometry[i];
      if (!p || !here(p.lat, p.lon)) return;
      for (const q of [geometry[i - 1], geometry[i + 1]]) {
        if (!q || (q.lat === p.lat && q.lon === p.lon)) continue;
        if (!at.has(id)) at.set(id, { ...p, roads: new Map() });
        const { roads } = at.get(id);
        if (!roads.has(name)) roads.set(name, []);
        roads.get(name).push(Math.atan2((q.lon - p.lon) * wide, (q.lat - p.lat) * METERS));
      }
    });
  }

  const pairs = new Map();
  for (const [id, p] of at) {
    if (p.roads.size < 2) continue;
    // At a fork prefer the two streets that most nearly cross at right angles.
    const list = [...p.roads.keys()].sort();
    let best = -1, pair;
    for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) {
      const angle = Math.abs(Math.sin((bearing(p.roads.get(a)) - bearing(p.roads.get(b))) * Math.PI / 180));
      if (angle > best) { best = angle; pair = [a, b]; }
    }
    const key = JSON.stringify(pair), groups = pairs.get(key) ?? [], point = { ...p, id, pair };
    // A divided crossing can have four nodes. Join through any of them, not just the first.
    const group = [point];
    for (let i = groups.length - 1; i >= 0; i--) if (groups[i].some((q) => Math.hypot((q.lat - p.lat) * METERS, (q.lon - p.lon) * wide) <= 25)) group.push(...groups.splice(i, 1)[0]);
    groups.push(group);
    pairs.set(key, groups);
  }

  const names = [], indexes = new Map(), corners = [], nodes = [];
  const index = (name) => {
    if (!indexes.has(name)) { indexes.set(name, names.length); names.push(second.get(name) ? [name, second.get(name)] : [name]); }
    return indexes.get(name);
  };
  const groups = [...pairs.values()].flat().map((g) => g.sort((a, b) => a.id - b.id));
  for (const g of groups.sort((a, b) => a[0].id - b[0].id)) {
    const middle = (key) => Number((g.reduce((sum, p) => sum + p[key], 0) / g.length).toFixed(6)), a = middle("lat"), b = middle("lon");
    if (!here(a, b)) continue;
    // The lowest node id identifies a crossing even where two maps overlap.
    nodes.push(g[0].id);
    corners.push([a, b, ...g[0].pair.flatMap((name) => [index(name), bearing(g.flatMap((p) => p.roads.get(name)))])]);
  }
  return { names, nodes, corners };
}

export async function addSigns(folder, say, building = false) {
  const place = JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), style = signStyle(place);
  if (!style) return say(`No street sign style for ${place.name}.`);
  const [lat, lon] = place.center, up = place.reach / METERS, side = up / Math.cos(lat * Math.PI / 180);
  const box = [lat - up, lon - side, lat + up, lon + side].map((n) => n.toFixed(7)).join(",");
  const query = `[out:json][timeout:180];way["name"]["highway"~"^(${streets.join("|")})$"](${box});out body geom;`;
  let ways;
  try { ways = await overpass(query, { maxAge: RECENT, rounds: building ? 1 : 3 }); }
  catch (e) {
    if (!building) throw e;
    return say(`Street names couldn't be read (${e.message}). To try again: npm run signs -- ${folder}`);
  }
  const { names, nodes, corners } = cornersFrom(ways, place);
  const header = { source: "OpenStreetMap contributors", license: "ODbL", read: new Date().toISOString().slice(0, 10), style };
  const rows = corners.map(([a, b, ...rest]) => `[${a.toFixed(6)},${b.toFixed(6)},${rest.join(",")}]`);
  const data = `${JSON.stringify(header).slice(0, -1)},\n"names":[\n${names.map((n) => JSON.stringify(n)).join(",\n")}\n],\n"nodes":[\n${nodes.join(",\n")}\n],\n"corners":[\n${rows.join(",\n")}\n]}\n`;
  writeFileSync(join(folder, "signs.json"), data);
  say(`${place.name}: ${names.length} street names at ${corners.length} corners (${Buffer.byteLength(data)} bytes).`);
}
