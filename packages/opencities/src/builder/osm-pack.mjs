// Saves the open map around a place in one dated file, read in small squares, because the free service often turns a large question down.
//   node packages/opencities/src/builder/osm-pack.mjs places/fr/<place> .cache/osm-<place>.json.gz
// Any builder command then takes it as `--extract`. Keep the file: it is the map exactly as it was on that day.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { matcher } from "./extract.mjs";
import { project } from "./geo.mjs";
import { answerFrom, getJson } from "./net.mjs";

/** Everything with a tag, but no relation that only passes through, such as a country or a long hiking trail. */
const ASKED = ['node[~"^."~"."]', "way", 'relation["type"~"^(multipolygon|building|public_transport|site|bridge|restriction)$"]', 'relation["route"~"^(train|railway|tracks)$"]'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Squares of about 1.4 km that cover a box of [south, west, north, east]. */
export function squaresOf([s, w, n, e], across) {
  return Array.from({ length: across * across }, (_, i) => { const x = i % across, y = Math.floor(i / across), at = (a, b, k) => +(a + ((b - a) * k) / across).toFixed(5); return [at(s, n, y), at(w, e, x), at(s, n, y + 1), at(w, e, x + 1)]; });
}
/** The box that builder commands ask about, with a little more around it. */
export function boxAround({ center, reach }) { const p = project(center), k = reach * 2.3, a = p.from([-k, -k]), b = p.from([k, k]); return [a.lat, a.lon, b.lat, b.lon]; }

export async function packMap(place, say = () => {}, { across = Math.max(1, Math.ceil(place.reach / 640)), servers = ["https://overpass.private.coffee/api/interpreter", "https://overpass-api.de/api/interpreter"], tries = 40 } = {}) {
  const all = new Map(), squares = squaresOf(boxAround(place), across);
  let oldest = "";
  for (const [i, box] of squares.entries()) {
    const data = `[out:json][timeout:60][maxsize:134217728];(${ASKED.map((q) => `${q}(${box.map((v) => v.toFixed(5)).join(",")});`).join("")});out meta geom;`;
    let answer = null;
    for (let t = 0; !answer; t++) {
      try { answer = await getJson(servers[0], { body: new URLSearchParams({ data }).toString(), tries: 1, timeout: 90_000 }); if (/runtime error/i.test(answer.remark ?? "")) answer = null; } catch (e) { if (t + 1 >= tries) throw e; }
      // The service itself asks for ten seconds between tries.
      if (!answer) await wait(12_000);
    }
    const at = answer.osm3s?.timestamp_osm_base ?? "";
    if (!oldest || at < oldest) oldest = at;
    for (const e of answer.elements) all.set(`${e.type}${e.id}`, e);
    say(`${i + 1} of ${squares.length} squares, ${all.size} things`);
  }
  // Whoever drew something doesn't matter here, and stays out.
  return { source: "OpenStreetMap contributors", license: "ODbL-1.0", asOf: oldest, elements: [...all.values()].map(({ user: _, uid: __, changeset: ___, version: ____, ...e }) => e) };
}

/** Answers the questions that builder commands ask, from a saved map. What it can't understand is an error, never an empty answer. */
export function answersFrom({ elements }) {
  const boxes = new Map(), ids = new Map(elements.map((e) => [`${e.type}${e.id}`, e]));
  const boxOf = (e) => {
    if (boxes.has(e)) return boxes.get(e);
    let b = [90, 180, -90, -180];
    const add = (q) => { if (q && Number.isFinite(q.lat)) b = [Math.min(b[0], q.lat), Math.min(b[1], q.lon), Math.max(b[2], q.lat), Math.max(b[3], q.lon)]; };
    if (e.type === "node") add(e);
    for (const q of e.geometry ?? []) add(q);
    for (const m of e.members ?? []) { add(m); for (const q of m.geometry ?? []) add(q); }
    boxes.set(e, b);
    return b;
  };
  const kinds = { nwr: ["node", "way", "relation"], wr: ["way", "relation"], rel: ["relation"] };
  return (query) => {
    const found = new Set(), asked = [...query.matchAll(/\b(node|way|relation|rel|nwr|wr)((?:\[[^\]]*\])*)\(([^)]*)\)/g)].filter((m) => !/^\s*$/.test(m[3])), body = query.replace(/"(?:[^"\\]|\\.)*"/g, '""');
    if (!asked.length || (body.match(/\b(node|way|relation|rel|nwr|wr)\b/g) ?? []).length !== asked.length) throw new Error(`A saved map can't answer this: ${query.slice(0, 200)}`);
    for (const [, kind, filters, where] of asked) {
      const types = kinds[kind] ?? [kind];
      if (where.startsWith("id:")) { for (const id of where.slice(3).split(",")) for (const t of types) if (ids.has(`${t}${id}`)) found.add(ids.get(`${t}${id}`)); continue; }
      if (!/^[-\d.]+(,[-\d.]+){3}$/.test(where)) throw new Error(`A saved map can't answer this: ${query.slice(0, 200)}`);
      const [s, w, n, e] = where.split(",").map(Number), { test } = matcher(`way${filters}`);
      for (const x of elements) if (types.includes(x.type) && x.tags && test(x.tags)) { const b = boxOf(x); if (b[0] <= n && b[2] >= s && b[1] <= e && b[3] >= w) found.add(x); }
    }
    // Every command gets a copy of its own, because some change what they are given.
    return [...found].map((x) => { const copy = structuredClone(x), b = boxOf(x); if (/\bcenter\b/.test(body) && x.type !== "node") copy.center = { lat: (b[0] + b[2]) / 2, lon: (b[1] + b[3]) / 2 }; return copy; });
  };
}
/** Turns a saved map on for every command that runs after it. */
export function usePack(file) {
  const pack = JSON.parse(gunzipSync(readFileSync(file)).toString("utf8"));
  answerFrom(answersFrom(pack));
  return pack.asOf;
}

if (process.argv[1] === import.meta.filename) {
  const [, , folder, to] = process.argv;
  if (!folder || !to || !existsSync(join(folder, "place.json"))) { console.error("Name the folder of a place, and the file to make"); process.exit(1); }
  const pack = await packMap(JSON.parse(readFileSync(join(folder, "place.json"), "utf8")), console.log);
  writeFileSync(to, gzipSync(JSON.stringify(pack)));
  console.log(`Saved ${pack.elements.length} things as they were on ${pack.asOf}.`);
}
