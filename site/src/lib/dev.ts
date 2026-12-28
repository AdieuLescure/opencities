import { unstable_cache } from "next/cache";
import { github, graph } from "./github.ts";
import { readGround, readPulse } from "./metrics.ts";
import { allPlaces } from "./places.ts";
import { readQueue } from "./queue.ts";

// What /dev/queue and /dev/metrics show, read on the server and shared by every visitor for a while, so GitHub is asked once per while however many people look.
// A failed answer isn't kept, so the next visit asks again. Neither page starts a build of the site.

/** The queue, kept for 5 minutes. About 2 questions to GitHub's GraphQL, at most 4. Needs GITHUB_TOKEN, as GraphQL does. */
export const queue = unstable_cache(async () => {
  const ids = new Set((await allPlaces()).map((p) => p.id));
  return readQueue(graph, (id) => ids.has(id));
}, ["dev-queue"], { revalidate: 300 });

/** The pulse, kept for an hour. About 3 to 5 questions to GitHub's REST answers, at most 14, and it works without a token. */
export const pulse = unstable_cache(() => readPulse(<T,>(path: string) => github<T>(path, { cache: "no-store" })).then((p) => ({ at: new Date().toISOString(), pulse: p })), ["dev-pulse"], { revalidate: 3600 });

/** What is on the map, from the files of this build. No question to GitHub. */
export const ground = unstable_cache(() => readGround(), ["dev-ground"], { revalidate: 3600 });
