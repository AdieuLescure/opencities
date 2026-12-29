// What covers the ground of a French place, from IGN's land cover (OCS GE): paved yards, gravel, bare earth, and land that nobody uses.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FLOORS } from "../engine/country-format.mjs";
import { lambert93 } from "./france.mjs";
import { METERS } from "./geo.mjs";
import { cacheDir, getBytes } from "./net.mjs";

export const COVER = { name: "IGN, OCS GE", license: "Licence Ouverte 2.0", url: "https://geoservices.ign.fr/ocsge", used: "Paved and gravel yards, and land without a use" };
const SHOP = "https://data.geopf.fr/telechargement";

/** How a piece is drawn, from its codes for what covers it and what it is used for. Roads, rails and roofs have their own data. */
export function floorOf(cover, use) {
  if (use === "US4.1.1" || use === "US4.1.2") return 0;
  if (cover === "CS1.1.1.2") return FLOORS.paved;
  if (cover === "CS1.1.2.1") return FLOORS.gravel;
  if (cover === "CS1.1.2.2" || cover === "CS1.2.1") return FLOORS.earth;
  // Nobody mows land without a use. The register says so, and not its plants.
  if ((cover === "CS2.2.1" || cover === "CS2.1.2") && (use === "US6.2" || use === "US6.3")) return FLOORS.wild;
  return 0;
}

/** The outlines in a GeoPackage's binary shape. */
export function shapeOf(bytes) {
  const b = Buffer.from(bytes); let o = 8 + [0, 32, 48, 48, 64][(b[3] >> 1) & 7];
  const read = () => {
    const little = b[o++] === 1, whole = () => { const v = little ? b.readUInt32LE(o) : b.readUInt32BE(o); o += 4; return v; }, real = () => { const v = little ? b.readDoubleLE(o) : b.readDoubleBE(o); o += 8; return v; }, type = whole(), kind = type % 1000, more = type >= 3000 ? 2 : type >= 1000 ? 1 : 0;
    if (kind === 6) return Array.from({ length: whole() }, read).flat();
    if (kind !== 3) throw new Error(`a shape of kind ${kind}`);
    return [Array.from({ length: whole() }, () => Array.from({ length: whole() }, () => { const p = [real(), real()]; for (let i = 0; i < more; i++) real(); return p; }))];
  };
  return read();
}

/** Unpacks with 7-Zip, or with the `tar` of Windows and macOS, which also reads these files. */
function unpack(file, into) {
  for (const [tool, args] of [["7z", ["x", "-y", `-o${into}`, file]], ["7zz", ["x", "-y", `-o${into}`, file]], ["bsdtar", ["-xf", file, "-C", into]], ["tar", ["-xf", file, "-C", into]]]) try { execFileSync(tool, args, { stdio: "ignore" }); return true; } catch { /* the next one */ }
  return false;
}

/** Pieces of ground as { floor, rings }, in meters east and south of the center. Null when the files can't be unpacked here. `department` is its number, such as 47. */
export async function coverOf([lat, lon], half, department, say = () => {}) {
  const kept = join(cacheDir, `cover-${createHash("sha256").update(JSON.stringify([lat, lon, half, department])).digest("hex").slice(0, 16)}.json`);
  if (existsSync(kept)) return JSON.parse(readFileSync(kept, "utf8"));
  const list = (await getBytes(`${SHOP}/resource/OCSGE?zone=D${String(department).padStart(3, "0")}`, { maxAge: 30 * 86400e3 })).toString("utf8"), name = [...new Set(list.match(/OCS-GE_2-0__GPKG_LAMB93_D\w{3}_\d{4}-\d\d-\d\d/g) ?? [])].sort().at(-1);
  if (!name) { say("IGN has no land cover for this department yet."); return null; }
  say(`Reading ${name.slice(-10, -6)}'s land cover...`);
  const folder = join(cacheDir, `unpacked-${name}`), packed = `${folder}.7z`;
  try {
    mkdirSync(folder, { recursive: true }); writeFileSync(packed, await getBytes(`${SHOP}/download/OCSGE/${name}/${name}.7z`));
    if (!unpack(packed, folder)) { say("The land cover needs 7-Zip to be unpacked. Without it, yards keep the look of their photo."); return null; }
    const file = readdirSync(folder, { recursive: true }).map(String).find((f) => f.endsWith("OCCUPATION_SOL.gpkg")); if (!file) throw new Error("the land cover has no OCCUPATION_SOL.gpkg");
    const { DatabaseSync } = await import("node:sqlite"), db = new DatabaseSync(join(folder, file), { readOnly: true }), kx = METERS * Math.cos((lat * Math.PI) / 180);
    // Both frames are flat over a few kilometers, so three corners say how one lies in the other.
    const at = (x, z) => lambert93(lat - z / METERS, lon + x / kx), o = at(0, 0), e = at(half, 0).map((v, i) => (v - o[i]) / half), s = at(0, half).map((v, i) => (v - o[i]) / half), turn = e[0] * s[1] - e[1] * s[0], to = ([X, Y]) => { const a = X - o[0], b = Y - o[1]; return [(a * s[1] - b * s[0]) / turn, (b * e[0] - a * e[1]) / turn].map((v) => Math.round(v * 10) / 10); };
    const reach = half * 1.05, rows = db.prepare("select o.the_geom g, o.code_cs c, o.code_us u from OCCUPATION_SOL o join rtree_OCCUPATION_SOL_the_geom t on o.fid = t.id where t.maxx > ? and t.minx < ? and t.maxy > ? and t.miny < ?").all(o[0] - reach, o[0] + reach, o[1] - reach, o[1] + reach);
    const out = rows.flatMap(({ g, c, u }) => { const floor = floorOf(c, u); return floor ? shapeOf(g).map((rings) => ({ floor, rings: rings.map((r) => r.map(to)) })) : []; });
    db.close(); writeFileSync(kept, JSON.stringify(out));
    return out;
  } finally { rmSync(folder, { recursive: true, force: true }); rmSync(packed, { force: true }); }
}
