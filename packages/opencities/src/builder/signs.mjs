import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { measure, styleFor } from "../engine/explore/signs/index.js";
import { METERS } from "./geo.mjs";
import { overpass, RECENT } from "./net.mjs";
import { ROADS } from "./roads.mjs";

const streets = [...Object.keys(ROADS).filter((k) => !k.startsWith("motorway") && k !== "access"), "service", "road"];
const raised = (v) => v && v !== "no";
const districts = { "us/honolulu": "Waikiki", "us/new-orleans": "French Quarter" };
export const twoLines = (style) => ["new-orleans", "hong-kong", "korea", "tokyo"].includes(style);

// A district with its own signs need not contain the center of the map.
export function signStyle({ center, id, name, kind }, at) {
  if (kind === "park") return;
  const country = id?.split("/")[0];
  if (!at && districts[id]) return styleFor({ city: districts[id], country });
  const [lat, lon] = at ?? center;
  return styleFor({ lat, lon, city: at ? undefined : name, country });
}

const latin = (s) => /\p{Script=Latin}/u.test(s) && /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{Zs}]+$/u.test(s);
const han = /\p{Script=Han}/u, hangul = /\p{Script=Hangul}/u;
/** The map sometimes puts both lines in `name`, with either one first. */
function lettering(style, t) {
  const name = t.name.trim().replace(/\s+/g, " "), tag = (k) => t[`name:${k}`]?.trim();
  if (!twoLines(style)) return [name];
  const roman = (...keys) => keys.map(tag).find((s) => s !== name && streetName(s) && latin(s));
  if (style === "new-orleans") return [name, roman("fr")];
  if (style === "tokyo") {
    if (!latin(name)) for (const [rank, key] of ["en", "ja_rm", "ja-Latn"].entries()) {
      const other = roman(key);
      if (other) return [name, other, rank];
    }
    return [name];
  }
  const hk = style === "hong-kong", local = hk ? han : hangul;
  const native = (s) => s && local.test(s) && !/\p{Script=Latin}/u.test(s);
  if (hk) {
    const pair = name.match(/^([\p{Script=Han}·]+)[\s/(-]*(\p{Script=Latin}.*?)[)]?$/u)
      ?? name.match(/^(\p{Script=Latin}.*?)[\s/(-]*([\p{Script=Han}·]+)[)]?$/u);
    if (pair && latin(pair[2])) return [pair[1], pair[2]];
    if (pair && latin(pair[1])) return [pair[2], pair[1]];
  }
  const own = native(name) ? name : (hk ? ["zh", "zh-Hant", "yue"] : ["ko"]).map(tag).find(native);
  const english = latin(name) ? name : hk ? roman("en") : roman("en", "ko-Latn", "ko_rm");
  return own ? [own, english] : [english];
}

function streetName(s, style) {
  if (!s || s.length > 60 || !/\p{L}/u.test(s) || /[()[\]{}（）【】;<>/!！\p{C}]/u.test(s)) return false;
  // Keep 42nd Street, Avenue 26 and dates. A pier, a building or a numbered service alley isn't a street.
  if (/^(?:pier|fort|building|lot|gate|alley)\b.*\d+\s*[a-z]?$/i.test(s)) return false;
  if (/^(?:unnamed road|private (?:road|drive)|parking lot)$|\b(?:private|driveway|parking garage|access road|service road|turnaround|entrance|exit|ramp)$/i.test(s)) return false;
  if (/\b(?:trail|footpath|building|house|estate|station arcade|roundabout|tunnel|bridge(?: approach)?)$|\b(?:expressway|freeway)(?: (?:north|south|east|west))?$/i.test(s)) return false;
  // Approaches can carry the name of a bridge, tunnel or interchange without its tags.
  if (style === "paris" && /^(?:Pont|Petit-Pont|Entrée|Sortie|Souterrain|Résidence|Rampe) /.test(s)) return false;
  if (/(?:橋|隧道|交匯處|迴旋處|地下行車道|通道|繞道)$/u.test(s)) return false;
  // Tokyo also names planning routes, turn lanes and junctions.
  return !/(?:線(?:支線\d+)?|[0-9]号|[0-9]番|交差点|レーン|降車場|地下道|散歩道|遊歩道路?|商栄会)$/u.test(s);
}

function publicStreet(t) {
  if (!t.name || !streets.includes(t.highway) || raised(t.bridge) || raised(t.tunnel) || t.area === "yes" || t.indoor === "yes" || t.building) return false;
  if (t["name:signed"] === "no" || t.noname === "yes" || ((t.highway === "service" || t.service) && t.service !== "alley")) return false;
  if (["private", "customers", "no"].includes(t.access) || t.motor_vehicle === "private" || t.vehicle === "private") return false;
  return t.highway !== "pedestrian" || !/\b(?:path|park walk|garden walk|walkway|stairs|park loop)$/i.test(t.name);
}

// A street runs both ways. Double the angle before averaging, so opposite arms agree.
function bearing(arms) {
  let east = 0, north = 0;
  for (const a of arms) { east += Math.sin(2 * a); north += Math.cos(2 * a); }
  return (Math.round(Math.atan2(east, north) * 900 / Math.PI) + 1800) % 1800 / 10;
}

/** Only a shared node counts. Lines that cross on the map can be on different levels. */
export function cornersFrom(ways, place) {
  const { center: [lat, lon], reach } = place, style = signStyle(place);
  if (!style) return { names: [], nodes: [], corners: [] };
  const wide = METERS * Math.cos(lat * Math.PI / 180), here = (a, b) => Math.abs(a - lat) * METERS <= reach && Math.abs(b - lon) * wide <= reach;
  const at = new Map(), second = new Map();
  for (const { nodes, geometry, tags: t = {} } of ways.slice().sort((a, b) => a.id - b.id)) {
    if (!publicStreet(t)) continue;
    const [full, other, rank = 0] = lettering(style, t);
    let name = full;
    if (!streetName(name, style)) continue;
    // A whole dedication can take four meters. Use a mapped short name or leave it out.
    if (measure(style, { name, name2: other }).width > 2.5) {
      name = t.short_name?.trim();
      if (twoLines(style) || !streetName(name, style) || measure(style, { name }).width > 2.5) continue;
    }
    if (streetName(other, style) && rank < (second.get(name)?.rank ?? Infinity)) second.set(name, { name: other, rank });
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
    // One piece may have both names and the next just the English one.
    for (const [name, arms] of p.roads) {
      const alias = second.get(name)?.name;
      if (p.roads.has(alias)) { arms.push(...p.roads.get(alias)); p.roads.delete(alias); }
    }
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
    if (!indexes.has(name)) { indexes.set(name, names.length); names.push(second.has(name) ? [name, second.get(name).name] : [name]); }
    return indexes.get(name);
  };
  const groups = [...pairs.values()].flat().map((g) => g.sort((a, b) => a.id - b.id));
  for (const g of groups.sort((a, b) => a[0].id - b[0].id)) {
    const middle = (key) => Number((g.reduce((sum, p) => sum + p[key], 0) / g.length).toFixed(6)), a = middle("lat"), b = middle("lon");
    if (!here(a, b) || signStyle(place, [a, b]) !== style) continue;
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
