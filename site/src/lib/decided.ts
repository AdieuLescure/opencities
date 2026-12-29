import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { unstable_cache } from "next/cache";
import { graph } from "./github.ts";
import { queue } from "./dev.ts";
import { boardOf, readBoard, trustedOf, type Board } from "./decisions.ts";

// What /dev/decisions shows, read on the server and shared by every visitor for 5 minutes, like /dev/queue, whose reading it shares.
// A failed answer isn't kept, so the next visit asks again.

/** "Who can merge" as docs/reviewing.md says it in this version of the site. next.config.ts sends the file along with /dev. */
export async function trusted(): Promise<string[]> {
  try { return trustedOf(await readFile(join(/*turbopackIgnore: true*/ process.cwd(), "..", "docs/reviewing.md"), "utf8")); } catch { return []; }
}

let running: Promise<Board> | null = null;
/** The board, kept for 5 minutes. On top of the queue's GraphQL questions, which /dev/queue shares, 1 more for each 100 open pull requests, at most 3. Needs GITHUB_TOKEN. */
export const board = unstable_cache(() => (running ??= (async () => {
  const [q, people] = await Promise.all([queue(), trusted()]);
  return readBoard(graph, q.pulls, people);
})().finally(() => { running = null; })), ["dev-decisions"], { revalidate: 300 });

/**
 * Recorded answers instead of GitHub, for pictures and trials of the page without a token: the path of a file with
 * `{ "queue": [...], "raw": [...], "trusted": [...] }`. Only someone who runs the server can set it.
 */
export async function recorded(): Promise<Board | null> {
  const file = process.env.DECISIONS_FIXTURE;
  if (!file) return null;
  const { queue: q, raw, trusted: people, at } = JSON.parse(await readFile(file, "utf8"));
  return boardOf(raw, q, people ?? await trusted(), at ?? new Date().toISOString());
}
