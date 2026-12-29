import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** What `site/scripts/postcard.mjs` writes beside each `<number>.jpg`, as `<number>.json`. */
export type About = { /** The place pictured. */ place: string; /** The credit line that the map showed, which the card prints in full. */ credit: string; /** The certificate's headline when it was taken. A postcard only shows while the headline is the same. */ title: string; /** When it was taken, such as 2026-12-29T01:02:03Z. It also names the card's address, so a new postcard gets a new one. */ taken: string };
export type Postcard = About & { version: string };

const PLACE = /^[a-z]{2}\/[a-z0-9-]+$/, TAKEN = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;

/** Only a postcard that says exactly what it shows, with a credit that names OpenCities, counts. */
export function aboutOf(said: unknown): About | null {
  const a = said as Partial<About> | null;
  if (!a || typeof a !== "object" || typeof a.place !== "string" || !PLACE.test(a.place)) return null;
  if (typeof a.credit !== "string" || !a.credit.startsWith("OpenCities") || a.credit.length > 1500 || /[<>\n\r]/.test(a.credit)) return null;
  if (typeof a.title !== "string" || !a.title || a.title.length > 200 || typeof a.taken !== "string" || !TAKEN.test(a.taken)) return null;
  return { place: a.place, credit: a.credit, title: a.title, taken: a.taken };
}

/** Where postcards are: file storage when POSTCARDS_URL is set, else `public/postcards`, which is empty in the repository. So forks and local copies need no keys and show what they showed before. */
async function read(name: string): Promise<Buffer | null> {
  const from = process.env.POSTCARDS_URL;
  try {
    if (!from) return await readFile(join(/*turbopackIgnore: true*/ process.cwd(), "public/postcards", name));
    const r = await fetch(`${from.replace(/\/$/, "")}/${name}`, { signal: AbortSignal.timeout(5000), next: { revalidate: 300 } });
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  } catch { return null; }
}

/** The postcard of a merged pull request, without its picture, or null when there is none for this headline. The page asks this to name the card's address. */
export async function postcardOf(path: string, title: string): Promise<Postcard | null> {
  const number = path.match(/^[^/]+\/(\d{1,7})$/)?.[1];
  if (!number) return null;
  let about: About | null = null;
  try { about = aboutOf(JSON.parse((await read(`${number}.json`))?.toString("utf8") ?? "null")); } catch { /* Not a postcard. */ }
  // A picture of something the words don't name would say the wrong thing, so the words decide.
  if (!about || about.title !== title) return null;
  return { ...about, version: about.taken.replace(/\D/g, "").slice(0, 14) };
}

/** The postcard's picture, or null. */
export const pictureOf = (path: string) => read(`${path.split("/")[1]}.jpg`);

/** The card's address after `/certificates/`. With a postcard it names its version, so that sites which keep a shared card for weeks fetch the new one. */
export const cardPath = (path: string, postcard: Pick<Postcard, "version"> | null) => `${path}${postcard ? `.p${postcard.version}` : ""}.jpg`;

/** Reads a card's address: its certificate's path and the version of the postcard it was made with, if any. */
export function readCardPath(file: string): { path: string; version: string | null } | null {
  const m = file.match(/^(.+?)(?:\.p(\d{14}))?\.jpg$/);
  return m ? { path: m[1], version: m[2] ?? null } : null;
}

/** The credit for a place's own pictures, as the map shows it in its corner: OpenCities, then every source that isn't in the public domain. */
export function creditOf(sources: { name: string; license?: string }[] = []) {
  const parts = ["OpenCities"];
  for (const s of sources) if (!/public domain/i.test(s.license ?? "") && !parts.includes(`© ${s.name}`)) parts.push(`© ${s.name}`);
  return parts.join(" | ");
}
