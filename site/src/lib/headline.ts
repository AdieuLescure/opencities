import { namesCountry } from "./countries.ts";

// A headline that Claude's review suggests for a contributor's certificate, such as "tbrecheisen added Mesa". Claude reads text that
// anybody can write, so its suggestion is used only when it passes every rule here, and otherwise the certificate keeps the headline
// that the site makes itself. Each rule turns a doubt into no headline, never into a changed one.

export const LONGEST = 60;
/** Words that sell, or ask a reader to do something. */
const SELLING = /\b(buy|buying|sale|sales|discount|cheap|cheapest|deal|deals|offer|offers|coupon|promo|order|orders|ordering|shop|shopping|book|booking|reserve|visit|subscribe|follow|click|win|free|best|top|sponsor|sponsored|ad|ads|advert|advertisement|call|contact|now|today|www|com|net|org)\b/i;
/** Outside the names: letters, spaces and the marks in words such as "St. Mary's" or "lava-rock". No digits, links, mentions, tags or emoji. A name may have digits, as "Hangar 107" does. */
const ALLOWED = /^[\p{L}\p{M} '’\-.,&()]+$/u;

/**
 * The suggested headline when it passes every rule, or null.
 * - It begins with the contributor's username, and is at most 60 letters long.
 * - It names no country, anywhere in it.
 * - Every word that begins with a capital letter is part of a name in `names`: the places and buildings that the pull request changed.
 *   So it can't name a person, a business, or anything else from the description.
 * - It has no words that sell, and no digits, links, mentions, tags or emoji.
 * - When `must` is given, it names that: the place or building that the certificate's picture shows.
 */
export function headlineOf(said: unknown, { user, names, must }: { user: string; names: string[]; must?: string | null }): string | null {
  if (typeof said !== "string" || !user) return null;
  const headline = said.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!headline.startsWith(`${user} `) || [...headline].length > LONGEST) return null;
  const rest = headline.slice(user.length + 1);
  if (!/^\p{Ll}/u.test(rest) || /[\p{Cc}\p{Cf}<>@#]|https?:|www\./iu.test(rest)) return null;
  // The longest names first, so "Bishop Museum" goes before "Bishop".
  const known = [...new Set(["OpenCities", ...names].map((n) => n.trim()).filter((n) => n.length > 1))].sort((a, b) => b.length - a.length);
  let left = ` ${rest} `;
  for (const name of known) left = left.split(name).join(" ");
  // What is left after the names: a name such as "Mexico City" or "Book Tower" may hold a country or a word that sells.
  if (!ALLOWED.test(left) || /\p{Lu}/u.test(left) || namesCountry(left) || SELLING.test(left) || /\p{L}\.\p{L}/u.test(left)) return null;
  if (must && !rest.includes(must)) return null;
  return headline;
}

/** Where the review keeps its suggestion, in its own comment: hidden, and written so it can't end the comment's hidden part. */
export const headlineMark = (headline: string) => `<!-- headline ${encodeURIComponent(headline)} -->`;
export function headlineIn(comment: string | null | undefined): string | null {
  const found = /^<!-- headline ([A-Za-z0-9%\-_.!~*'()]{1,600}) -->$/m.exec(comment ?? "");
  try { return found ? decodeURIComponent(found[1]) : null; } catch { return null; }
}
