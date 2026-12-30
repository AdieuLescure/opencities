// Lists every file that a map was made from, with its date and checksum, so a later build can be compared with this one.
//   OPENCITIES_SOURCES=/tmp/used.jsonl npm run new -- "Marmande"        any builder command writes down what it used
//   node packages/opencities/src/builder/sources-list.mjs /tmp/used.jsonl sources.json [--map osm.json.gz] [--copy folder]
// `--map` adds a map that `osm-pack.mjs` saved, with the day it shows. `--copy` also keeps the answers that a service can't give again: the open map as it was on that day, and IGN's vector maps. The laser scan and the photos only get a checksum.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";
import { cacheDir } from "./net.mjs";

/** Pictures and scans stay the same for years and are most of the download, so they are only listed. */
const STAYS = /LIDAR|ORTHO|elevation-tiles/;
/** What a request was for, in a few words. */
export function nameOf({ url, body }) {
  const u = new URL(url), q = new URLSearchParams(u.search), layer = q.get("TYPENAMES") ?? q.get("typeNames") ?? q.get("LAYERS") ?? q.get("layers") ?? q.get("resource");
  if (body) return `${u.host}: ${new URLSearchParams(body).get("data")?.replace(/\([-\d.,]+\)/g, "").slice(0, 160) ?? "question"}`;
  return `${u.host}: ${layer ?? u.pathname}`;
}
export function listed(lines) {
  const once = new Map(lines.map((l) => [l.kept, l])), groups = new Map();
  for (const l of once.values()) { const name = nameOf(l), g = groups.get(name) ?? groups.set(name, { name, files: 0, bytes: 0, from: l.read, to: l.read, sha256: [] }).get(name); g.files++; g.bytes += l.bytes; if (l.read < g.from) g.from = l.read; if (l.read > g.to) g.to = l.read; g.sha256.push(`${l.kept} ${l.sha256}`); }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name)).map((g) => ({ ...g, sha256: g.sha256.sort() }));
}

if (process.argv[1] === import.meta.filename) {
  const { values, positionals: [from, to] } = parseArgs({ allowPositionals: true, options: { copy: { type: "string" }, map: { type: "string" } } });
  if (!from || !to || !existsSync(from)) { console.error("Name the list a command wrote, and the file to make"); process.exit(1); }
  const lines = readFileSync(from, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)), groups = listed(lines);
  if (values.map) { const bytes = readFileSync(values.map), { asOf } = JSON.parse(gunzipSync(bytes)); groups.push({ name: "OpenStreetMap, saved by osm-pack.mjs", files: 1, bytes: bytes.length, from: asOf, to: asOf, sha256: [`${basename(values.map)} ${createHash("sha256").update(bytes).digest("hex")}`] }); }
  writeFileSync(to, `${JSON.stringify(groups, null, 1)}\n`);
  let kept = 0;
  if (values.copy && values.map) { mkdirSync(values.copy, { recursive: true }); copyFileSync(values.map, join(values.copy, basename(values.map))); kept++; }
  if (values.copy) { mkdirSync(values.copy, { recursive: true }); for (const l of new Map(lines.map((l) => [l.kept, l])).values()) if (!STAYS.test(nameOf(l)) && existsSync(join(cacheDir, l.kept))) { copyFileSync(join(cacheDir, l.kept), join(values.copy, l.kept)); kept++; } }
  console.log(`${groups.length} sources, ${groups.reduce((n, g) => n + g.files, 0)} files, ${Math.round(groups.reduce((n, g) => n + g.bytes, 0) / 1e6)} MB${kept ? `, ${kept} files copied` : ""}`);
}
