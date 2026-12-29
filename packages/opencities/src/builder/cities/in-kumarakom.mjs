import { readFileSync } from "node:fs";
import { crownsIn, SAO_PAULO_CROWNS } from "../crowns.mjs";
import { GEDTM, townGround } from "../gedtm.mjs";
import { METERS } from "../geo.mjs";
import { overturePieces } from "../overture.mjs";
import { unmapped } from "../rio.mjs";

/** Canals and streams that OpenStreetMap has only as a line without a width, so the builder would leave them out. 8 m for a canal and 6 m for a stream are estimates. */
const canals = JSON.parse(readFileSync(new URL("./data/in-kumarakom-canals.json", import.meta.url)));

/** Where people look from: the bird sanctuary, Pathiramanal, the boat jetty, the village, the resorts on the shore and the bund. Trees are fullest there and thin out from there. */
const EYES = [[9.6275, 76.427], [9.6185, 76.3845], [9.5964, 76.4305], [9.606, 76.432], [9.584, 76.427], [9.6745, 76.4]];
const MOST = 100000;

/** The two ends of the Thanneermukkom Bund. Crowns over its road come from the few trees on its islets, and would stand in the way of the traffic. */
const BUND = [[9.6764605, 76.3938916], [9.6720085, 76.4060803]];

/** Whether a spot lies on the bund, or within `near` meters of its road. */
const onBund = ([lat, lon], near = 14) => {
  const [[a0, b0], [a1, b1]] = BUND, kx = METERS * Math.cos((a0 * Math.PI) / 180), run = [(b1 - b0) * kx, (a1 - a0) * METERS], long = Math.hypot(...run), e = (lon - b0) * kx, n = (lat - a0) * METERS, along = (e * run[0] + n * run[1]) / long;
  return along > 0 && along < long && Math.abs(e * run[1] - n * run[0]) / long < near;
};
/** The open yards of St. John's Jacobite Syrian Church and Vadakkumkara Devi Temple, as [south, west, north, east]. Photos of 2023 and 2024 show no house there. */
const YARDS = [[9.5916, 76.4403, 9.592, 76.44053], [9.59303, 76.4386, 9.59313, 76.4387]], inYard = ([lat, lon]) => YARDS.some(([s, w, n, e]) => lat > s && lon > w && lat < n && lon < e);
/** The middle of an outline, whose corners are longitude first, as [latitude, longitude]. */
const middle = (ring) => [1, 0].map((k) => ring.reduce((sum, q) => sum + q[k], 0) / ring.length);

/** Treetops from the open canopy height map. The whole map has far more than can be drawn, so each square of 9 m keeps its tallest one, and squares far from where people look are left out by chance. */
async function trees([south, west, north, east]) {
  const kx = METERS * Math.cos((((south + north) / 2) * Math.PI) / 180), APART = 9, STRIPS = 8, across = Math.ceil(((east - west) * kx) / APART), tallest = new Map();
  for (let i = 0; i < STRIPS; i++) {
    const strip = (k) => south + ((north - south) * k) / STRIPS;
    for (const { lat, lon, tall } of await crownsIn([strip(i), west, strip(i + 1), east], ["1233211201"])) {
      const k = Math.floor(((lat - south) * METERS) / APART) * across + Math.floor(((lon - west) * kx) / APART);
      if (tall > (tallest.get(k)?.tall ?? 0)) tallest.set(k, { lat, lon, tall });
    }
  }
  const roll = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
  return [...tallest].filter(([, t]) => !onBund([t.lat, t.lon])).map(([k, t]) => {
    const far = Math.min(...EYES.map(([a, b]) => Math.hypot((t.lat - a) * METERS, (t.lon - b) * kx)));
    return [-Math.log(1 - roll(k + 0.53)) * (1 + (far / 900) ** 2), t];
  }).sort((a, b) => a[0] - b[0]).slice(0, MOST).map(([, t]) => t);
}

// Kumarakom, a village of canals and coconut palms on the east shore of Vembanad Lake, with rice fields that lie below the lake behind mud banks.
// OpenStreetMap lacks many of the homes along the canals, so Overture Maps fills them in.
export default {
  box: [9.55, 76.34, 9.695, 76.485],
  ground: townGround,
  groundSource: { ...GEDTM, used: "Bare ground" },
  flat: true,
  calm: true,
  rivers: {
    lines: canals,
    source: {
      name: "OpenStreetMap contributors",
      license: "ODbL-1.0",
      url: "https://www.openstreetmap.org/copyright",
      used: "Lines of the canals and streams. Their widths are estimates",
    },
  },
  outlines: overturePieces,
  // Satellites also saw the bund's gates and the lock wall as houses, and three in the yards of a church and a temple.
  houses: (pieces, taken) => unmapped(pieces.filter((q) => !onBund(middle(q.ring), 50) && !inYard(middle(q.ring))), taken),
  joins: true,
  square: true,
  // Coconut palms line nearly every canal and garden. The share of the typical trees is a guess, because no open survey counts them here.
  palms: () => 0.7,
  mostTrees: MOST,
  trees: {
    read: trees, every: true, measured: true,
    source: { ...SAO_PAULO_CROWNS.source, used: "Where trees stand and how tall they are, estimated from canopy peaks" },
  },
  source: {
    name: "Overture Maps Foundation, from Microsoft Global ML Building Footprints and Google Open Buildings",
    license: "ODbL-1.0 (Microsoft); CC BY 4.0, also offered under ODbL-1.0 (Google)",
    url: "https://docs.overturemaps.org/attribution/",
    used: "Houses that OpenStreetMap doesn't have",
  },
  // December 23, 2026 had hardly a cloud (0.3%) over tile 43PFL, which covers the whole map, with most of the winter rice standing green.
  greenery: {
    day: "S2C_MSIL2A_20261223T051231_R019_T43PFL_20261223T081340",
    cover: "ESA_WorldCover_10m_2021_v200_N09E075",
    source: {
      name: "Contains modified Copernicus Sentinel data 2026; ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium",
      license: "CC BY 4.0",
      url: "https://esa-worldcover.org/en/data-access",
      used: "Where the ground is green and trees stand, and where there is farmland",
    },
  },
};
