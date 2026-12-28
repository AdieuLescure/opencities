// Building heights from Google's Open Buildings 2.5D Temporal, an open model that estimates them from satellite pictures in Africa, South and Southeast Asia, Latin America and the Caribbean. Its detail is about 4 m, so it suits houses and blocks, not spires. Its files are large, so only the squares under buildings are read.
import { inflateSync } from "node:zlib";
import { boxOf, inside } from "./geo.mjs";
import { unpack } from "./gedtm.mjs";
import { getBytes, getJson } from "./net.mjs";

const ROOT = "https://storage.googleapis.com/open-buildings-temporal-data/v1";
/** The credit for it. */
export const OPEN_HEIGHTS = { name: "Google Research, Open Buildings 2.5D Temporal", license: "CC BY 4.0, also offered under ODbL-1.0", url: "https://sites.research.google/gr/open-buildings/temporal/", used: "Estimated heights of buildings that OpenStreetMap has no height or floors for" };
/** The middle of its newest year. */
export const YEAR = "2023_06_30";

/** Meters east and north in a UTM zone, such as 18 with `south`, from longitude and latitude in degrees. */
export function toUtm([lon, lat], zone, south) {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), ep = e2 / (1 - e2), k = 0.9996, la = (lat * Math.PI) / 180, s = Math.sin(la), c = Math.cos(la);
  const N = a / Math.sqrt(1 - e2 * s * s), T = (s / c) ** 2, C = ep * c * c, A = ((lon - (zone * 6 - 183)) * Math.PI / 180) * c;
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * la - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * la) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * la) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * la));
  return [
    500000 + k * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T * T + 72 * C - 58 * ep) * A ** 5) / 120),
    (south ? 1e7 : 0) + k * (M + N * (s / c) * ((A * A) / 2 + ((5 - T + 9 * C + 4 * C * C) * A ** 4) / 24 + ((61 - 58 * T + T * T + 600 * C - 330 * ep) * A ** 6) / 720)),
  ];
}

const WIDE = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }, READ = { 1: "readUInt8", 3: "readUInt16LE", 4: "readUInt32LE", 12: "readDoubleLE" };

/** One file's list of squares for the height band: how many across, and where each starts and how long it is. */
async function open(url) {
  const piece = (from, long) => getBytes(url, { range: [from, long], timeout: 60_000 }), head = await piece(0, 4096);
  if (head.toString("latin1", 0, 2) !== "II" || head.readUInt16LE(2) !== 42) throw new Error("The height file came in another form.");
  const start = head.readUInt32LE(4), tags = {};
  for (let i = 0, n = head.readUInt16LE(start); i < n; i++) { const p = start + 2 + i * 12, kind = head.readUInt16LE(p + 2), count = head.readUInt32LE(p + 4); tags[head.readUInt16LE(p)] = { kind, count, at: count * WIDE[kind] <= 4 ? p + 8 : head.readUInt32LE(p + 8) }; }
  const values = async (tag) => { const { kind, count, at } = tags[tag], w = WIDE[kind], b = at + count * w <= head.length ? head.subarray(at) : await piece(at, count * w); return Array.from({ length: count }, (_, i) => b[READ[kind]](i * w)); };
  const [[wide], [size], [packing], [predictor], [planar], from, long] = await Promise.all([256, 322, 259, 317, 284, 324, 325].map(values));
  if (size !== 512 || packing !== 8 || predictor !== 3 || planar !== 2) throw new Error("The height file is packed in another way.");
  const across = Math.ceil(wide / size), band = from.length / 3;
  return async (i, j) => { const k = band + j * across + i; return long[k] ? unpack(inflateSync(await piece(from[k], long[k])), size, { predictor, bytes: 4 }) : null; };
}

/**
 * Estimates one height for each outline of [longitude, latitude] corners, in meters, or null where the model sees no building.
 * `sheet` names the part of the world and its grid, such as "97_EPSG_32718", from the files in `v1/manifests/`.
 * The height is the middle one inside the outline. In Valdivia, that came within half a meter of 3.45 m a floor for the typical building of 1,011 with a known number of floors, and was off by about 2 m for low ones and 5.5 m for those of four floors or more.
 */
export async function openHeights(rings, sheet, say = () => {}) {
  const [, half, zone] = sheet.match(/EPSG_32([67])(\d\d)$/), south = half === "7";
  const { uriPrefix, tilesets } = await getJson(`${ROOT}/manifests/${sheet}_${YEAR}.json`), prefix = uriPrefix.replace(/^gs:\/\/[^/]+\/v1/, ROOT);
  const flat = rings.map((r) => r.map((p) => toUtm(p, Number(zone), south))), boxes = flat.map(boxOf), all = boxes.reduce(([a, b, c, d], [e, f, g, h]) => [Math.min(a, e), Math.min(b, f), Math.max(c, g), Math.max(d, h)], [Infinity, Infinity, -Infinity, -Infinity]);
  const sheets = tilesets[0].sources.map(({ uris, affineTransform: t, dimensions: d }) => ({ url: prefix + uris[0], x: t.translateX, y: t.translateY, step: t.scaleX, wide: d.width, high: d.height }))
    .filter((q) => q.x <= all[2] && q.x + q.wide * q.step >= all[0] && q.y >= all[1] && q.y - q.high * q.step <= all[3]);
  const side = 512, wanted = new Map(), found = rings.map(() => []);
  // Each square lists the spots it must answer for, so it can be read once and let go.
  flat.forEach((ring, n) => {
    const [x0, y0, x1, y1] = boxes[n], step = Math.max(1, Math.sqrt(((x1 - x0) * (y1 - y0)) / 400));
    for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) {
      if (!inside([x, y], ring)) continue;
      const q = sheets.find((s) => x >= s.x && x < s.x + s.wide * s.step && y <= s.y && y > s.y - s.high * s.step);
      if (!q) continue;
      const px = Math.floor((x - q.x) / q.step), py = Math.floor((q.y - y) / q.step), i = Math.floor(px / side), j = Math.floor(py / side), key = `${q.url} ${i} ${j}`;
      (wanted.get(key) ?? wanted.set(key, { q, i, j, spots: [] }).get(key)).spots.push(n, (py % side) * side + (px % side));
    }
  });
  say(`Reading ${wanted.size} squares of estimated heights from ${sheets.length} of Google's open files...`);
  const files = new Map(sheets.map((q) => [q, open(q.url)])), jobs = [...wanted.values()];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let t; (t = jobs.pop()); ) {
      const v = await (await files.get(t.q))(t.i, t.j);
      if (v) for (let k = 0; k < t.spots.length; k += 2) { const m = v[t.spots[k + 1]]; if (m >= 0) found[t.spots[k]].push(m); }
    }
  }));
  return found.map((l) => { if (!l.length) return null; const m = l.sort((a, b) => a - b)[Math.floor(l.length / 2)]; return m >= 2 ? Math.round(m * 10) / 10 : null; });
}
