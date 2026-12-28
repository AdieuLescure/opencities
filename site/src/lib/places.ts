import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Landmark } from "opencities/engine";
import type { Listed } from "./brand";
import type { Size } from "./leaders";

// Pages that read this after the build list the file in next.config.ts. Otherwise every city would be packed with them.
const read = async (f: string) => JSON.parse(await readFile(join(/*turbopackIgnore: true*/ process.cwd(), "public/places", f), "utf8"));
export const allPlaces = (): Promise<Listed[]> => read("index.json");
/** The stops of a place's tour. */
export const landmarksOf = async (id: string): Promise<Landmark[]> => ((await read(`${id}/place.json`)) as { landmarks?: Landmark[] }).landmarks ?? [];
/** How big every place is, for the leaderboard. */
export const allSizes = (): Promise<Record<string, Size>> => read("sizes.json");
