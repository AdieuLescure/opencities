// Spike: draws certificate cards with and without a postcard, without starting the site.
// Run from site/: npx tsx scripts/certificate-cards.tsx OUT_FOLDER
// It reads public/postcards/<number>.jpg when there is one, like the live route would.
import { mkdir, writeFile } from "node:fs/promises";
import { certificate } from "../src/lib/certificate.tsx";
import type { Certificate } from "../src/lib/contributors.ts";

const out = process.argv[2] ?? "cards";
const card = (name: string, user: string, n: number, did: string, made: string, picture: string | null): [string, Certificate] => [name, { user, path: `${user}/${n}`, name: user, title: `${user} ${did}`, made, told: made, link: "", place: null, picture }];

// "new" uses the words the trial model suggested, "today-words" those of tell() in src/lib/pull.ts. Today's real cards are at opencities.dev/certificates/USER/NUMBER.jpg.
const cards = [
  card("985-new", "andyszy", 985, "shaped the Bishop Museum in Honolulu", "The Bishop Museum in Honolulu now shows its halls with lava-rock walls and hipped roofs.", "us/honolulu"),
  card("987-today-words", "tbrecheisen", 987, "put Mesa on the map", "Mesa, Arizona", "us/mesa"),
  card("736-new", "andyszy", 736, "lettered the street signs of 29 cities", "Street signs in 29 cities match their districts, with Koreatown lettering on Bloor Street.", null),
  // No postcard and no place, as for an old or code-only pull request: the logo, as today.
  card("no-postcard", "andyszy", 1, "improved OpenCities", "A change to the site's code", null),
];

await mkdir(out, { recursive: true });
for (const [name, work] of cards) {
  const file = `${out}/${name}.jpg`;
  await writeFile(file, await certificate(work));
  console.log(file);
}
