// Every tree of a French town, one for each crown, from IGN's laser scan (LiDAR HD). The trunk stands under the middle of the crown, and IGN's infrared photo (BD ORTHO IRC) tells a living tree from a mast, an awning or a tree that is gone. No account is needed.
import sharp from "sharp";
import { lambert93 } from "./france.mjs";
import { boxOf, METERS } from "./geo.mjs";
import { getBytes } from "./net.mjs";

const SIZE = 2000, GRID = "ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93", N = 0.7256077650532670;
const layer = (name, format, [x, y]) => getBytes(`https://data.geopf.fr/wms-r?${new URLSearchParams({ SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: name, STYLES: "", CRS: "EPSG:2154", BBOX: [x, y, x + SIZE, y + SIZE].join(","), WIDTH: SIZE, HEIGHT: SIZE, FORMAT: format })}`, { timeout: 90_000 });

/**
 * Parts plants into crowns. `up` holds their heights in decimeters, row by row, and 0 where there are none. Crowns grow down from each top until they meet.
 * Two tops belong to one tree where the dip between them is shallow and they are closer than half its height. A crown is [east, north, height, square meters, cells], all in cells of 1 m.
 */
export function crownsOf(up, wide, tall, { least = 32, most = 420 } = {}) {
  // Every cell from the highest to the lowest, by counting.
  const starts = new Uint32Array(most + 2), high = (k) => Math.min(most, up[k]);
  for (let k = 0; k < up.length; k++) if (up[k] > 0) starts[most - high(k) + 1]++;
  for (let i = 1; i < starts.length; i++) starts[i] += starts[i - 1];
  const order = new Uint32Array(starts[most + 1]), next = starts.slice();
  for (let k = 0; k < up.length; k++) if (up[k] > 0) order[next[most - high(k)]++] = k;
  const own = new Int32Array(up.length).fill(-1), tops = [], over = [], rootOf = (i) => { while (over[i] !== i) i = over[i] = over[over[i]]; return i; };
  const around = [-1, 1, -wide, wide, -wide - 1, -wide + 1, wide - 1, wide + 1];
  for (const k of order) {
    const x = k % wide, h = up[k];
    if (x === 0 || x === wide - 1 || k < wide || k >= up.length - wide) continue;
    const near = [];
    for (const d of around) { const o = own[k + d]; if (o >= 0) { const r = rootOf(o); if (!near.includes(r)) near.push(r); } }
    if (!near.length) { own[k] = tops.length; over.push(tops.length); tops.push(k); continue; }
    near.sort((a, b) => up[tops[b]] - up[tops[a]]);
    // A cell joins the crown whose top is closest for its height, so a small tree beside a large one keeps its own edge.
    let best = near[0], close = Infinity;
    for (const r of near) { const t = tops[r], d = Math.hypot((t % wide) - x, Math.floor(t / wide) - Math.floor(k / wide)) / (up[t] + 20); if (d < close) [best, close] = [r, d]; }
    own[k] = best;
    for (const r of near.slice(1)) {
      const a = tops[near[0]], b = tops[r], low = up[b], apart = Math.hypot((a % wide) - (b % wide), Math.floor(a / wide) - Math.floor(b / wide));
      if (low - h < Math.max(8, low * 0.2) && apart < Math.max(3, up[a] * 0.05)) over[r] = near[0];
    }
  }
  const sums = new Map();
  for (const k of order) {
    if (own[k] < 0) continue;
    const r = rootOf(own[k]), top = up[tops[r]], h = up[k];
    // The skirt of low bushes around a tree isn't its crown.
    if (top < least || h < top * 0.4) continue;
    const s = sums.get(r) ?? sums.set(r, { x: 0, y: 0, n: 0, top, cells: [] }).get(r);
    s.x += k % wide; s.y += Math.floor(k / wide); s.n++; s.cells.push(k);
  }
  return [...sums.values()].filter((s) => s.n >= 4).map((s) => {
    const x = s.x / s.n, y = s.y / s.n;
    // The middle of a crown that bends around a house may be in the house. Its own nearest cell never is.
    let best = s.cells[0], near = Infinity;
    for (const k of s.cells) { const d = ((k % wide) - x) ** 2 + (Math.floor(k / wide) - y) ** 2; if (d < near) [best, near] = [k, d]; }
    return [near < 1 ? x : best % wide, near < 1 ? y : Math.floor(best / wide), s.top, s.n, s.cells];
  });
}

/** Each tree of a box as `{ lat, lon, tall, wide, green }`: its height and the width of its crown in meters, and how much more infrared than red its leaves send back, from -1 to 1. */
export async function franceCrowns([s, w, n, e]) {
  const [x0, y0, x1, y1] = boxOf([[s, w], [s, e], [n, w], [n, e]].map((q) => lambert93(...q))).map(Math.floor), wide = x1 - x0, tall = y1 - y0, up = new Uint16Array(wide * tall), leaf = new Int8Array(wide * tall), wanted = [];
  for (let i = 0; i < wide; i += SIZE) for (let j = 0; j < tall; j += SIZE) wanted.push([i, j]);
  const pixels = (b) => sharp(b).removeAlpha().raw().toBuffer();
  await Promise.all([0, 1, 2].map(async () => {
    for (let t; (t = wanted.pop()); ) {
      const [i, j] = t, at = [x0 + i, y0 + j], [top, ground, kinds, sky] = await Promise.all([layer(`IGNF_LIDAR-HD_MNS_${GRID}`, "image/x-bil;bits=32", at), layer(`IGNF_LIDAR-HD_MNT_${GRID}`, "image/x-bil;bits=32", at), layer("IGNF_LIDAR-HD_CLASS", "image/png", at).then(pixels), layer("ORTHOIMAGERY.ORTHOPHOTOS.IRC", "image/jpeg", at).then(pixels)]);
      if (top.length !== SIZE * SIZE * 4 || ground.length !== top.length || sky.length !== SIZE * SIZE * 3) throw new Error("France's heights came back in another form.");
      const [a, b] = [top, ground].map((q) => new DataView(q.buffer, q.byteOffset, q.length));
      for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
        const x = i + c, y = j + SIZE - 1 - r, k = r * SIZE + c;
        if (x >= wide || y >= tall) continue;
        const h = a.getFloat32(k * 4, true) - b.getFloat32(k * 4, true), [red, green, blue] = [kinds[k * 3], kinds[k * 3 + 1], kinds[k * 3 + 2]], to = y * wide + x;
        // The class map draws plants over 50 cm in one bright green. The infrared photo shows infrared as red, and red as green.
        if (h > 1 && h < 45 && green > red + 50 && green > blue + 50) up[to] = Math.round(h * 10);
        leaf[to] = Math.round(((sky[k * 3] - sky[k * 3 + 1]) / (sky[k * 3] + sky[k * 3 + 1] + 1)) * 100);
      }
    }
  }));
  const back = (x, y) => { let lat = (s + n) / 2, lon = (w + e) / 2; for (let i = 0; i < 4; i++) { const [a, b] = lambert93(lat, lon), turn = (N * (lon - 3) * Math.PI) / 180, dx = x - a, dy = y - b; lat += (dy * Math.cos(turn) - dx * Math.sin(turn)) / METERS; lon += (dx * Math.cos(turn) + dy * Math.sin(turn)) / (METERS * Math.cos((lat * Math.PI) / 180)); } return [lat, lon]; };
  return crownsOf(up, wide, tall).map(([x, y, h, size, cells]) => { const [lat, lon] = back(x0 + x + 0.5, y0 + y + 0.5); return { lat, lon, tall: h / 10, wide: 2 * Math.sqrt(size / Math.PI), green: cells.reduce((t, k) => t + leaf[k], 0) / cells.length / 100 }; }).filter((q) => q.lat > s && q.lat < n && q.lon > w && q.lon < e);
}
