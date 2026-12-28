import { plain } from "./brand.ts";
import type { Claim } from "./claims.ts";
import type { Open } from "./columns";

/** Name, region, latitude, longitude, millions of people and part of the world (an index in `PARTS`). */
export type City = [string, string, number, number, number, number];
/** The parts of the world. Browsers can't name them all, so `part.africa` and the others hold their names. */
export const PARTS = ["africa", "asia", "europe", "north", "oceania", "south"] as const;
type Spot = { name: string; center: [number, number] };
export type Part = { code: (typeof PARTS)[number]; lit: number; all: number; /** Where to look for it. */ at: [number, number]; far: number };

const D = Math.PI / 180, SEEN: [number, number, number][] = [[2, 20, 3], [28, 92, 3.6], [50, 16, 3], [36, -98, 3], [-22, 145, 3], [-16, -60, 3]];
/** How close a place on the map has to be, in kilometers, to count as that city: closer than Delft is to The Hague, or a little farther when both have the same name. */
const NEAR = 9, NAMED = 40;
const isThere = ([name, , a, b]: City, { name: other, center: [c, d] }: Spot) => Math.hypot(a - c, (((b - d + 540) % 360) - 180) * Math.cos(a * D)) * 111.2 < (name === other ? NAMED : NEAR);

/** The large cities that aren't on the map yet, the largest first, and how far each part of the world has come. */
export function stillOpen(cities: City[], places: Spot[]): { open: (Open & { part: number })[]; parts: Part[] } {
  const lit = cities.map((c) => places.some((p) => isThere(c, p)));
  return {
    open: cities.flatMap(([name, region, lat, lon, people, part], i) => (lit[i] ? [] : [{ name, region, center: [lat, lon] as [number, number], people, part }])).sort((a, b) => b.people - a.people),
    parts: PARTS.map((code, k) => { const of = cities.flatMap((c, i) => (c[5] === k ? [lit[i]] : [])), [lat, lon, far] = SEEN[k]; return { code, lit: of.filter(Boolean).length, all: of.length, at: [lat, lon], far }; }),
  };
}

/** Who is building a city now. A claim says "Manchester, New Hampshire", so when both name a region, it has to be the same one. */
export const builderOf = ({ name, region }: { name: string; region: string }, claims: Claim[]) =>
  claims.find((c) => { const [city, ...where] = c.name.split(",").map((s) => plain(s.trim())); return city === plain(name) && (!region || !where.length || where.includes(plain(region))); });
