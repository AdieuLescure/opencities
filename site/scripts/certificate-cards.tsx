// Draws certificate cards with the site's own code, without starting the site, to look at them before they go live.
// Run from site/: SITE=https://opencities.dev npx tsx scripts/certificate-cards.tsx OUT_FOLDER andyszy/985 tbrecheisen/987
// The words come from the live certificate, at /certificates/USER/NUMBER.json. The postcard comes from POSTCARDS_URL, or else
// from public/postcards/, as on the site. Each card is written twice, with the postcard and as it is today, at full size and at the
// half size that most sites show.
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { certificate } from "../src/lib/certificate.tsx";
import type { Certificate } from "../src/lib/contributors.ts";
import { postcardOf } from "../src/lib/postcard.ts";

const site = process.env.SITE ?? "https://opencities.dev", [out = "cards", ...paths] = process.argv.slice(2);
const save = async (name: string, jpg: Buffer) => {
  await writeFile(`${out}/${name}.jpg`, jpg);
  await sharp(jpg).resize(1200).jpeg({ quality: 85 }).toFile(`${out}/${name}-half.jpg`);
  console.log(`${out}/${name}.jpg`);
};

await mkdir(out, { recursive: true });
for (const path of paths) {
  const r = await fetch(`${site}/certificates/${path}.json`);
  if (!r.ok) { console.log(`${path}: ${r.status}`); continue; }
  const said = await r.json(), [user, n] = path.split("/");
  const work: Certificate = { user, path, name: user, title: said.title, made: said.made, told: said.made, link: "", place: null, picture: said.picture };
  const postcard = await postcardOf(path, work.title);
  console.log(`${path}: ${work.title} | ${work.made} | ${postcard ? `postcard of ${postcard.place}` : "no postcard"}`);
  if (postcard) await save(`card-${n}`, await certificate(work, postcard));
  await save(`today-${n}`, await certificate(work, null));
}
