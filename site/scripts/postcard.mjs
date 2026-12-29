// Takes a "postcard" of what a merged pull request changed, for its certificate, from the live site.
//   node site/scripts/postcard.mjs OUT_FOLDER 985 987
//   SITE=http://localhost:3517 node site/scripts/postcard.mjs OUT_FOLDER 985
// For each pull request it writes <number>.jpg, the picture, and <number>.json, which the site reads beside it: the place,
// the credit that the map showed, the headline it was taken for and when. It also writes <number>.log.json, which says why
// there is no picture when there is none. The site shows a postcard only while its headline is still the certificate's.
// It runs nothing from the pull request: it reads what the live certificate says the picture should show, and the place
// from the live site. A pull request that isn't live yet gets no postcard, so the picture never shows the map before it.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const site = process.env.SITE ?? "https://opencities.dev", root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const REPO = "william-wei-zhu/opencities", W = 600, H = 630;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => {
  const r = await fetch(url, { headers: { accept: "application/json", ...(process.env.GITHUB_TOKEN && url.startsWith("https://api.github.com/") && { authorization: `Bearer ${process.env.GITHUB_TOKEN}` }) }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};

/** Where the camera goes, from what the certificate says its picture should show. Null, with the reason, when nothing can show it. */
export async function planFor(shows, { works, place: placeOf }) {
  if (!shows) return { why: "the certificate names no picture" };
  // A change across many places, or one whose words name a place but not what changed in it, has nothing in particular to picture. The card stays as it is.
  if ("places" in shows) return { why: shows.places.length ? `its words name nothing that one picture can show (${shows.places.length} places)` : "it changed no place" };
  const place = await placeOf(shows.place);
  if (!shows.work) return { kind: "place", place: shows.place, camera: place.view ?? { at: place.center, facing: 0, distance: 900, rise: 0.35 } };
  const work = works[shows.work], kind = shows.work.split("/")[2];
  if (!work) return { why: `${shows.work} isn't on the live site yet` };
  if (kind === "buildings" || kind === "models") return { kind: "building", place: shows.place, id: work.id };
  // A bridge can be framed only when the map can open it, as a landmark with a shape.
  if (kind === "bridges" && place.landmarks?.some((l) => l.id === work.id && l.shape)) return { kind: "building", place: shows.place, id: work.id };
  return { why: `the map can't frame ${kind === "businesses" ? "a business" : `the bridge ${work.name}`} on its own` };
}

async function small(png) {
  const { default: sharp } = await import("sharp");
  return sharp(png).resize(60, 63, { fit: "fill" }).grayscale().raw().toBuffer();
}

/** Opens the place as the site does, frames the plan, and waits until the view stands still and shows the map. */
async function take(browser, plan, { isStill, isBlank }) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await context.newPage(), broke = [];
  page.on("pageerror", (e) => broke.push(e.message));
  try {
    await page.goto(`${site}/places/index.json`);
    await page.evaluate(async (place) => {
      document.body.innerHTML = '<div id="city" style="position:fixed;inset:0;background:#dfe6ea"></div>';
      const { mountCity } = await import("/opencities.js");
      window.city = await new Promise((done, fail) => mountCity("#city", { place, base: "/places", onReady: done, onError: fail }));
      await window.city.complete?.();
    }, plan.place);
    // The site's own framing, as when someone opens a building's page.
    if (plan.kind === "building") await page.evaluate((id) => window.city.select(id), plan.id);
    else await page.evaluate((c) => window.city.setCamera(c), plan.camera);
    // The same test as the review pictures: four looks in a row alike, and not an empty map.
    const looks = [], t0 = Date.now();
    while (Date.now() - t0 < 120_000) {
      await wait(1500);
      looks.push(await small(await page.screenshot({ type: "png" })));
      if (!isStill(looks) || isBlank(looks.at(-1), looks.at(-1), 60)) continue;
      // The card prints the credit itself, in full, so it is read from the map and then hidden from the picture.
      const credit = await page.evaluate(() => { const box = document.querySelector("#city a")?.parentElement; const said = box?.textContent?.replace(/\s+/g, " ").trim(); if (box) box.style.visibility = "hidden"; return said; });
      if (!credit?.startsWith("OpenCities")) return { why: "the map showed no credit" };
      return { png: await page.screenshot({ type: "png" }), credit, seconds: Math.round((Date.now() - t0) / 1000) };
    }
    return { why: `never stood still${broke.length ? `: ${broke[0]}` : ""}` };
  } finally { await context.close(); }
}

/** One pull request: whether it is live, what to picture, and the picture. */
async function postcard(number, out, browser, helpers) {
  const pull = await get(`https://api.github.com/repos/${REPO}/pulls/${number}`);
  if (!pull.merged_at) return { why: "it isn't merged" };
  const live = await helpers.isLive(pull.merge_commit_sha, root, { site });
  if (live !== "live") return { why: `it isn't on ${site} yet (${live})`, later: true };
  const told = await get(`${site}/certificates/${pull.user.login.toLowerCase()}/${number}.json`), placeOf = (id) => get(`${site}/places/${id}/place.json`);
  const plan = await planFor(told.shows, { works: await get(`${site}/places/works.json`), place: placeOf });
  if (plan.why) return { title: told.title, ...plan };
  const shot = await take(browser, plan, helpers);
  if (!shot.png) return { title: told.title, plan, ...shot, later: true };
  const { default: sharp } = await import("sharp"), taken = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  await sharp(shot.png).jpeg({ quality: 82, mozjpeg: true }).toFile(join(out, `${number}.jpg`));
  const about = { place: plan.place, credit: shot.credit, title: told.title, taken };
  writeFileSync(join(out, `${number}.json`), JSON.stringify(about));
  return { ...about, plan, merge: pull.merge_commit_sha, seconds: shot.seconds };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [out, ...numbers] = process.argv.slice(2);
  if (!out || !numbers.length || numbers.some((n) => !/^\d{1,7}$/.test(n))) { console.log("node site/scripts/postcard.mjs OUT_FOLDER NUMBER..."); process.exit(1); }
  mkdirSync(out, { recursive: true });
  const [{ chromium }, helpers] = await Promise.all([import("playwright-core"), import("./pull-request.mjs")]);
  const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  for (const n of numbers) {
    const started = Date.now(), said = await postcard(n, out, browser, helpers).catch((e) => ({ why: e.message.split("\n")[0], later: true }));
    const log = { number: Number(n), site, ...said, wall: Math.round((Date.now() - started) / 1000) };
    writeFileSync(join(out, `${n}.log.json`), JSON.stringify(log, null, 2));
    console.log(JSON.stringify(log));
  }
  await browser.close();
}
