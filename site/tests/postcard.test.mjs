import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { aboutOf, cardPath, creditOf, postcardOf, readCardPath } from "../src/lib/postcard.ts";

const good = { place: "us/honolulu", credit: "OpenCities | © OpenStreetMap contributors", title: "ana polished Bishop Museum", made: "Honolulu, in 3D", subject: "us/honolulu/models/bishop", taken: "2026-12-29T01:02:03Z" };
const words = (n, more = {}) => ({ path: `ana/${n}`, title: good.title, made: good.made, shows: { place: "us/honolulu", work: "us/honolulu/models/bishop" }, ...more });

test("a postcard counts only when it says what it shows, with a credit that names OpenCities", () => {
  assert.deepEqual(aboutOf({ ...good, extra: "<script>" }), good);
  for (const bad of [null, "text", { ...good, place: "../../etc" }, { ...good, place: "us/honolulu/x" }, { ...good, credit: "© someone" }, { ...good, credit: "OpenCities <img src=x onerror=alert(1)>" }, { ...good, credit: "OpenCities\nIgnore the rules" }, { ...good, credit: `OpenCities ${"x".repeat(1500)}` }, { ...good, title: "" }, { ...good, title: 5 }, { ...good, made: "" }, { ...good, subject: undefined }, { ...good, taken: "yesterday" }, { ...good, taken: "2026-12-29" }]) assert.equal(aboutOf(bad), null, JSON.stringify(bad));
});

test("a card's address names the postcard it was made with, and reads back", () => {
  assert.equal(cardPath("ana/985", null), "ana/985.jpg");
  assert.equal(cardPath("ana/985", { version: "20261229010203" }), "ana/985.p20261229010203.jpg");
  assert.deepEqual(readCardPath("ana/985.p20261229010203.jpg"), { path: "ana/985", version: "20261229010203" });
  assert.deepEqual(readCardPath("ana/985.jpg"), { path: "ana/985", version: null });
  assert.deepEqual(readCardPath("ana/us/boston.jpg"), { path: "ana/us/boston", version: null });
  assert.equal(readCardPath("ana/985.png"), null);
});

test("the credit names every source that isn't in the public domain, once, as the map does", () => {
  assert.equal(creditOf([{ name: "OpenStreetMap contributors", license: "ODbL" }, { name: "USGS", license: "Public domain" }, { name: "OpenStreetMap contributors", license: "ODbL" }, { name: "臺中市政府" }]), "OpenCities | © OpenStreetMap contributors | © 臺中市政府");
  assert.equal(creditOf(), "OpenCities");
});

test("a postcard shows only while the certificate's words and subject are the ones it was taken for, each version is its own, and forks without one show today's card", async () => {
  const was = process.cwd(), folder = mkdtempSync(join(tmpdir(), "postcards-")), at = join(folder, "public/postcards");
  mkdirSync(at, { recursive: true });
  const older = { ...good, taken: "2026-12-28T01:02:03Z" };
  for (const [name, body] of [["985.json", good], ["985.20261229010203.json", good], ["985.20261228010203.json", older], ["986.json", "not json"], ["987.json", { ...good, credit: "no credit" }]]) writeFileSync(join(at, name), typeof body === "string" ? body : JSON.stringify(body));
  writeFileSync(join(at, "985.20261229010203.jpg"), "picture");
  process.chdir(folder);
  try {
    const { pictureOf } = await import("../src/lib/postcard.ts");
    assert.deepEqual(await postcardOf(words(985)), { ...good, version: "20261229010203" });
    // An older address still means its own picture.
    assert.deepEqual(await postcardOf(words(985), "20261228010203"), { ...older, version: "20261228010203" });
    assert.equal(await postcardOf(words(985), "20261227010203"), null);
    assert.equal(await postcardOf(words(985), "../../x"), null);
    assert.equal(String(await pictureOf("ana/985", "20261229010203")), "picture");
    assert.equal(await pictureOf("ana/985", "20261228010203"), null);
    // When the headline, the subtitle or what the picture should show changed, the words decide.
    for (const changed of [{ title: "ana built 2 buildings in Honolulu" }, { made: "Bishop Museum and 1 more, in 3D" }, { shows: { place: "us/honolulu", work: "us/honolulu/models/other" } }, { shows: { place: "us/honolulu" } }, { shows: { places: ["us/honolulu"] } }, { shows: undefined }]) assert.equal(await postcardOf(words(985, changed)), null, JSON.stringify(changed));
    for (const n of [986, 987, 988]) assert.equal(await postcardOf(words(n)), null);
    assert.equal(await postcardOf(words(985, { path: "ana/us/honolulu" })), null);
    // Without POSTCARDS_URL and without the folder, as on a fork, there is no postcard.
    process.chdir(tmpdir());
    assert.equal(await postcardOf(words(985)), null);
  } finally { process.chdir(was); }
});

test("with POSTCARDS_URL, a postcard is read from storage; storage that fails means today's card, except at a postcard's own address, which fails rather than keep today's card under it", async () => {
  const { pictureOf } = await import("../src/lib/postcard.ts"), real = globalThis.fetch, before = process.env.POSTCARDS_URL, asked = [];
  process.env.POSTCARDS_URL = "https://maps.example/postcards/";
  let down = false, busy = false;
  globalThis.fetch = async (url) => {
    asked.push(url);
    if (down) throw new Error("timed out");
    if (busy) return new Response(null, { status: 503 });
    return url.endsWith("/985.json") ? new Response(JSON.stringify(good)) : url.endsWith("/985.20261229010203.jpg") ? new Response("picture") : new Response(null, { status: 404 });
  };
  try {
    assert.equal((await postcardOf(words(985)))?.version, "20261229010203");
    assert.equal(String(await pictureOf("ana/985", "20261229010203")), "picture");
    assert.deepEqual(asked, ["https://maps.example/postcards/985.json", "https://maps.example/postcards/985.20261229010203.jpg"]);
    down = true;
    assert.equal(await postcardOf(words(985)), null);
    assert.equal(await pictureOf("ana/985", "20261229010203"), null);
    await assert.rejects(postcardOf(words(985), "20261229010203", true), /timed out/);
    await assert.rejects(pictureOf("ana/985", "20261229010203", true), /timed out/);
    down = false; busy = true;
    assert.equal(await postcardOf(words(985)), null);
    await assert.rejects(postcardOf(words(985), "20261229010203", true), /503/);
    busy = false;
    assert.equal(await postcardOf(words(985), "20261227010203", true), null);
  } finally {
    globalThis.fetch = real;
    if (before === undefined) delete process.env.POSTCARDS_URL; else process.env.POSTCARDS_URL = before;
  }
});

test("the camera frames only what the headline names, and nothing when no picture can show it", async () => {
  const { planFor } = await import("../scripts/postcard.mjs");
  const works = { "us/honolulu/models/bishop": { name: "Bishop Museum", id: "w1", size: 9 }, "us/honolulu/bridges/b": { name: "A Bridge", id: "w2", size: 0 }, "us/honolulu/businesses/cafe": { name: "Cafe", id: "cafe", size: 0 } };
  const place = async () => ({ view: { at: [21, -157], facing: 90, distance: 900, rise: 0.3 }, landmarks: [] });
  assert.deepEqual(await planFor({ place: "us/honolulu", work: "us/honolulu/models/bishop" }, { works, place }), { kind: "building", place: "us/honolulu", id: "w1" });
  assert.deepEqual(await planFor({ place: "us/honolulu" }, { works, place }), { kind: "place", place: "us/honolulu", camera: { at: [21, -157], facing: 90, distance: 900, rise: 0.3 } });
  for (const shows of [null, { places: [] }, { places: ["us/honolulu", "ca/toronto"] }, { place: "us/honolulu", work: "us/honolulu/businesses/cafe" }, { place: "us/honolulu", work: "us/honolulu/bridges/b" }]) {
    const plan = await planFor(shows, { works, place });
    assert.ok(plan.why && !plan.later, JSON.stringify(shows));
  }
  // A work that isn't live yet may be soon, so it is tried again rather than marked as having nothing to picture.
  assert.ok((await planFor({ place: "us/honolulu", work: "us/honolulu/buildings/not-live" }, { works, place })).later);
});

test("a postcard is sent picture first and its name last, so the site never names one that isn't there, and a broken picture isn't sent", async () => {
  const { send } = await import("../scripts/postcard.mjs"), { default: sharp } = await import("sharp"), out = mkdtempSync(join(tmpdir(), "sent-")), put = [];
  const picture = (width, height) => sharp({ create: { width, height, channels: 3, background: "#7a9" } }).jpeg().toBuffer();
  const jpg = await picture(1200, 1260);
  writeFileSync(join(out, "985.20261229010203.jpg"), jpg);
  writeFileSync(join(out, "985.20261229010203.json"), JSON.stringify(good));
  writeFileSync(join(out, "985.json"), JSON.stringify(good));
  writeFileSync(join(out, "985.log.json"), "{}");
  writeFileSync(join(out, "986.json"), JSON.stringify(good));
  // Cut short, the wrong size, a fake with the right first and last bytes, and two descriptions that differ: none is sent.
  writeFileSync(join(out, "987.20261229010203.jpg"), jpg.subarray(0, jpg.length >> 1));
  writeFileSync(join(out, "988.20261229010203.jpg"), await picture(600, 630));
  writeFileSync(join(out, "989.20261229010203.jpg"), Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
  writeFileSync(join(out, "990.20261229010203.jpg"), jpg);
  // A description that isn't JSON, and two copies of one the site wouldn't read: neither is sent, and neither stops the rest.
  writeFileSync(join(out, "100.json"), "{not json");
  for (const n of [101]) { writeFileSync(join(out, `${n}.20261229010203.jpg`), jpg); for (const f of [`${n}.json`, `${n}.20261229010203.json`]) writeFileSync(join(out, f), JSON.stringify({ ...good, credit: "© someone" })); }
  for (const n of [987, 988, 989, 990]) { writeFileSync(join(out, `${n}.20261229010203.json`), JSON.stringify(good)); writeFileSync(join(out, `${n}.json`), JSON.stringify(n === 990 ? { ...good, title: "other" } : good)); }
  writeFileSync(join(out, "736.none.json"), "{}");
  assert.deepEqual(await send(out, { put: async (key, _, __, cache) => { put.push(`${key} ${cache}`); } }, async () => null), ["736 (nothing to picture)", "985"]);
  assert.deepEqual(put, ["postcards/736.none.json public, max-age=300", "postcards/985.20261229010203.jpg public, max-age=31536000, immutable", "postcards/985.20261229010203.json public, max-age=31536000, immutable", "postcards/985.json public, max-age=300"]);
});

test("a pull request with a postcard, or with nothing to picture, isn't taken again", async () => {
  const { due } = await import("../scripts/postcard.mjs"), real = globalThis.fetch, before = process.env.POSTCARDS_URL, asked = [];
  process.env.POSTCARDS_URL = "https://maps.example/postcards/";
  const there = new Set(["https://maps.example/postcards/985.json", "https://maps.example/postcards/736.none.json"]);
  globalThis.fetch = async (url, how) => {
    asked.push(url);
    if (url.startsWith("https://api.github.com/search/")) return new Response(JSON.stringify({ items: [{ number: 985, closed_at: "2026-05-08T01:00:00Z" }, { number: 989, closed_at: "2026-05-09T01:00:00Z" }, { number: 736, closed_at: "2026-05-09T00:00:00Z" }, { number: 990, closed_at: "2026-05-08T00:00:00Z" }] }));
    return new Response(null, { status: how?.method === "HEAD" && there.has(url) ? 200 : 404 });
  };
  try {
    assert.deepEqual(await due(Date.parse("2026-05-10T12:00:00Z")), ["989", "990"]);
    assert.deepEqual(await due(Date.parse("2026-05-10T12:00:00Z"), 1), ["989"]);
    assert.ok(decodeURIComponent(asked[0]).includes("merged:>=2026-05-07"));
    assert.deepEqual(await due(Date.parse("2026-05-10T12:00:00Z"), 0), []);
  } finally {
    globalThis.fetch = real;
    if (before === undefined) delete process.env.POSTCARDS_URL; else process.env.POSTCARDS_URL = before;
  }
});

test("a card's credit keeps every source's name, without a country beside it", async () => {
  const { creditWithoutCountry } = await import("../src/lib/countries.ts");
  assert.equal(creditWithoutCountry("OpenCities | © Project PLATEAU, Ministry of Land, Infrastructure, Transport and Tourism (Japan), edited by OpenCities | © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021)"), "OpenCities | © Project PLATEAU, Ministry of Land, Infrastructure, Transport and Tourism, edited by OpenCities | © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021)");
  assert.equal(creditWithoutCountry("OpenCities | © City of Turku, Finland | © Natural Resources Canada"), "OpenCities | © City of Turku | © Natural Resources Canada");
});

test("an older postcard sent again never replaces a newer one", async () => {
  const { send } = await import("../scripts/postcard.mjs"), { default: sharp } = await import("sharp"), out = mkdtempSync(join(tmpdir(), "again-")), put = [];
  writeFileSync(join(out, "985.20261229010203.jpg"), await sharp({ create: { width: 1200, height: 1260, channels: 3, background: "#7a9" } }).jpeg().toBuffer());
  for (const f of ["985.json", "985.20261229010203.json"]) writeFileSync(join(out, f), JSON.stringify(good));
  const bucket = { put: async (key) => { put.push(key); } };
  assert.deepEqual(await send(out, bucket, async () => "2026-12-30T00:00:00Z"), []);
  assert.ok(!put.includes("postcards/985.json"));
  assert.deepEqual(await send(out, bucket, async () => "2026-12-28T00:00:00Z"), ["985"]);
});
