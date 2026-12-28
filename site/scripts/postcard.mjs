// A spike: takes a "postcard" of what a merged pull request added or changed, for its certificate.
//   node site/scripts/postcard.mjs OUT_FOLDER 985 987 736
//   SITE=http://localhost:3517 node site/scripts/postcard.mjs OUT_FOLDER 985
// It reads the pull request's files from GitHub, chooses a camera from them, opens the released place on the site,
// and keeps a picture only when the view stands still and shows the map. It writes <number>.jpg and <number>.json.
// It runs nothing from the pull request: it only reads which files changed, and the place's data from the site.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const site = process.env.SITE ?? "https://opencities.dev", [out, ...numbers] = process.argv.slice(2);
const REPO = "william-wei-zhu/opencities", W = 1200, H = 630;
let isStill, isBlank;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url) => { const r = await fetch(url, { headers: { accept: "application/json", ...(process.env.GITHUB_TOKEN && url.includes("api.github.com") && { authorization: `Bearer ${process.env.GITHUB_TOKEN}` }) } }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); };

/** The files a merged pull request changed, with "+" before an added one, as merged.json keeps them. */
async function filesOf(number) {
  const files = [];
  for (let p = 1; p < 40; p++) {
    const page = await get(`https://api.github.com/repos/${REPO}/pulls/${number}/files?per_page=100&page=${p}`);
    files.push(...page.map((f) => (f.status === "added" ? "+" : "") + f.filename));
    if (page.length < 100) break;
  }
  return files;
}

/** Where the camera goes, from the files alone. The order is the order of the certificate's own story in `tell()`. */
export async function planFor(files) {
  const placeOf = (f) => f.match(/^\+?places\/([a-z]{2}\/[a-z0-9-]+)\//)?.[1];
  const added = files.find((f) => /^\+places\/[a-z]{2}\/[a-z0-9-]+\/place\.json$/.test(f));
  if (added) {
    const place = placeOf(added), p = await get(`${site}/places/${place}/place.json`);
    return { kind: "place", place, camera: p.view ?? { at: p.center, facing: 0, distance: 900, rise: 0.35 } };
  }
  const building = files.map((f) => f.match(/^\+?places\/([a-z]{2}\/[a-z0-9-]+)\/(buildings|models)\/([wrn]\d+)\.json$/)).find(Boolean);
  if (building) {
    // The site serves a building only inside its map, so its own file comes from the repository.
    const [, place, , id] = building;
    const b = await fetch(`https://raw.githubusercontent.com/${REPO}/main/places/${place}/${building[2]}/${id}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    return { kind: "building", place, id, around: b?.sections?.flatMap((s) => s.outline) ?? null, top: Math.max(0, ...(b?.sections ?? []).map((s) => s.top ?? 0)) };
  }
  const signs = files.filter((f) => /\/signs\.json$/.test(f)).map(placeOf);
  if (signs.length) {
    // A corner whose plates say more than one name, in the place that has the most of them.
    let best = null;
    for (const place of signs) {
      const s = await fetch(`${site}/places/${place}/signs.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (!s?.corners?.length) continue;
      const two = s.names.filter((n) => Array.isArray(n) && n.length > 1).length;
      if (!best || two > best.two) best = { place, two, corner: s.corners.find((c) => Array.isArray(s.names[c[2]]) && s.names[c[2]].length > 1) ?? s.corners[0] };
    }
    if (best) return { kind: "street", place: best.place, corner: best.corner };
  }
  const place = [...new Set(files.map(placeOf).filter(Boolean))];
  if (place.length === 1) {
    const p = await get(`${site}/places/${place[0]}/place.json`);
    return { kind: "place", place: place[0], camera: p.view };
  }
  return { kind: "none" };
}

/** Steps a spot `m` meters toward a compass direction. */
const step = ([lat, lon], deg, m) => { const r = (deg * Math.PI) / 180; return [lat + (Math.cos(r) * m) / 111320, lon + (Math.sin(r) * m) / (111320 * Math.cos((lat * Math.PI) / 180))]; };

async function small(png) {
  const { default: sharp } = await import("sharp");
  return sharp(png).resize(120, 63, { fit: "fill" }).grayscale().raw().toBuffer();
}

async function take(browser, plan, to) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await context.newPage(), broke = [];
  page.on("pageerror", (e) => broke.push(e.message));
  await page.goto(`${site}/places/index.json`);
  await page.evaluate(async (place) => {
    document.body.innerHTML = '<div id="city" style="position:fixed;inset:0;background:#dfe6ea"></div>';
    const { mountCity } = await import("/opencities.js");
    window.city = await new Promise((done, fail) => mountCity("#city", { place, base: "/places", onReady: done, onError: fail }));
    await window.city.complete?.();
  }, plan.place);
  let camera = null;
  if (plan.kind === "place") camera = plan.camera;
  if (plan.kind === "building") {
    // The site's own framing, as when someone opens its page, shows it best. NUMBER:around tries a camera from its outline instead,
    // which missed the Bishop Museum: the map's camera stays 25 m over the ground, so on a slope it looks past a low building.
    if (plan.around?.length && plan.frame === "around") {
      const lat = plan.around.reduce((s, p) => s + p[0], 0) / plan.around.length, lon = plan.around.reduce((s, p) => s + p[1], 0) / plan.around.length;
      const wide = Math.max(...plan.around.map((p) => Math.hypot((p[0] - lat) * 111320, (p[1] - lon) * 111320 * Math.cos((lat * Math.PI) / 180))));
      camera = { at: [lat, lon], facing: 325, distance: Math.max(110, wide * 3, plan.top * 3), rise: 0.45 };
    } else await page.evaluate((id) => window.city.select(id), plan.id);
  }
  if (camera) await page.evaluate((c) => window.city.setCamera(c), camera);
  if (plan.kind === "street") {
    // Stands down the first street of the corner and looks back at its plates through the walker's own eyes, so the walker can't hide them.
    const [lat, lon, , way] = plan.corner, from = step([lat, lon], way, 24);
    await page.evaluate(async ({ from, facing }) => {
      window.walker = await window.city.explore("/avatars", "a", from, facing);
      window.walker?.setView?.("first");
    }, { from, facing: (way + 180) % 360 });
    camera = { street: from, facing: (way + 180) % 360 };
  }
  // The same test as the review pictures: four looks in a row alike, and not an empty map.
  const looks = [], t0 = Date.now();
  let png = null;
  while (Date.now() - t0 < 120_000) {
    await wait(1500);
    png = await page.screenshot({ type: "png" });
    looks.push(await small(png));
    if (isStill(looks) && !isBlank(looks.at(-1), looks.at(-1), 120)) break;
    png = null;
  }
  await context.close();
  if (!png) return { ok: false, why: `never stood still${broke.length ? `: ${broke[0]}` : ""}`, camera };
  const { default: sharp } = await import("sharp");
  await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toFile(to);
  return { ok: true, seconds: Math.round((Date.now() - t0) / 1000), camera };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (!out || !numbers.length) { console.log("node site/scripts/postcard.mjs OUT_FOLDER NUMBER..."); process.exit(1); }
  mkdirSync(out, { recursive: true });
  const [{ chromium }, still] = await Promise.all([import("playwright-core"), import("./pull-request.mjs")]);
  ({ isStill, isBlank } = still);
  const browser = await chromium.launch({ channel: process.env.CHANNEL, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  // NUMBER:around frames a building from its outline instead of as its page does, for comparison.
  for (const arg of numbers) {
    const [n, frame] = arg.split(":"), name = frame ? `${n}-${frame}` : n;
    const files = await filesOf(n), plan = { ...(await planFor(files)), frame }, started = Date.now();
    const said = plan.kind === "none" ? { ok: false, why: "no place to show" } : await take(browser, plan, join(out, `${name}.jpg`)).catch((e) => ({ ok: false, why: e.message.split("\n")[0] }));
    const result = { number: Number(n), site, plan: { ...plan, around: plan.around ? `${plan.around.length} corners` : undefined }, ...said, wall: Math.round((Date.now() - started) / 1000) };
    writeFileSync(join(out, `${name}.json`), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
  await browser.close();
}
