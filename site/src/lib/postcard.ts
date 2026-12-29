import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** What `site/scripts/postcard.mjs` writes for each postcard, as `<number>.<version>.json` beside `<number>.<version>.jpg`, and again as `<number>.json`, which names the newest. Versioned files never change, so a card's address always means one picture. */
export type About = { /** The place pictured. */ place: string; /** The credit line that the map showed, which the card prints in full. */ credit: string; /** The certificate's headline, subtitle and subject when it was taken. A postcard shows only while all three are the same. */ title: string; made: string; subject: string; /** When it was taken, such as 2026-12-29T01:02:03Z. It names the version. */ taken: string };
export type Postcard = About & { version: string };
/** The words that a postcard must match. */
export type Words = { path: string; title: string; made: string; shows?: { place: string; work?: string } | { places: string[] } };

const PLACE = /^[a-z]{2}\/[a-z0-9-]+$/, TAKEN = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/, VERSION = /^\d{14}$/;
const text = (s: unknown, most: number): s is string => typeof s === "string" && !!s && s.length <= most;

/** Only a postcard that says exactly what it shows, with a credit that names OpenCities, counts. */
export function aboutOf(said: unknown): About | null {
  const a = said as Partial<About> | null;
  if (!a || typeof a !== "object" || typeof a.place !== "string" || !PLACE.test(a.place)) return null;
  if (typeof a.credit !== "string" || !a.credit.startsWith("OpenCities") || a.credit.length > 1500 || /[<>\n\r]/.test(a.credit)) return null;
  if (!text(a.title, 200) || !text(a.made, 300) || !text(a.subject, 300) || typeof a.taken !== "string" || !TAKEN.test(a.taken)) return null;
  return { place: a.place, credit: a.credit, title: a.title, made: a.made, subject: a.subject, taken: a.taken };
}

/** What a certificate's picture is of: one work's file, or one place. Null when no one picture can show it. */
export const subjectOf = (shows: Words["shows"]) => (shows && "place" in shows ? (shows.work ?? shows.place) : null);
export const versionOf = (taken: string) => taken.replace(/\D/g, "").slice(0, 14);

/** Where postcards are: file storage when POSTCARDS_URL is set, else `public/postcards`, which is empty in the repository. So forks and local copies need no keys and show what they showed before.
 * Null when the file isn't there. When storage fails otherwise, `strict` throws, so that what is drawn instead isn't kept under a postcard's address. */
async function read(name: string, strict = false): Promise<Buffer | null> {
  const from = process.env.POSTCARDS_URL;
  try {
    if (!from) return await readFile(join(/*turbopackIgnore: true*/ process.cwd(), "public/postcards", name)).catch(() => null);
    const r = await fetch(`${from.replace(/\/$/, "")}/${name}`, { signal: AbortSignal.timeout(5000), next: { revalidate: 300 } });
    if (r.status === 404 || r.status === 403) return null;
    if (!r.ok) throw new Error(`storage answered ${r.status} for ${name}`);
    return Buffer.from(await r.arrayBuffer());
  } catch (e) { if (strict) throw e; return null; }
}

const numberOf = (path: string) => path.match(/^[^/]+\/(\d{1,7})$/)?.[1];

/** A postcard of these words, from one of its files: the newest when `version` is null. Null when there is none, or when the words changed since it was taken, because a picture of something the words don't name would say the wrong thing. */
export async function postcardOf(work: Words, version: string | null = null, strict = false): Promise<Postcard | null> {
  const number = numberOf(work.path), subject = subjectOf(work.shows);
  if (!number || !subject || (version !== null && !VERSION.test(version))) return null;
  const said = await read(version ? `${number}.${version}.json` : `${number}.json`, strict);
  let about: About | null = null;
  try { about = aboutOf(JSON.parse(said?.toString("utf8") ?? "null")); } catch { /* Not a postcard. */ }
  if (!about || about.title !== work.title || about.made !== work.made || about.subject !== subject) return null;
  const found = versionOf(about.taken);
  return version && found !== version ? null : { ...about, version: found };
}

/** A postcard's picture, which never changes. Null when it isn't there. */
export const pictureOf = (path: string, version: string, strict = false) => read(`${numberOf(path)}.${version}.jpg`, strict);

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
