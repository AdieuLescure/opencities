import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { aboutOf, cardPath, creditOf, postcardOf, readCardPath } from "../src/lib/postcard.ts";

const good = { place: "us/honolulu", credit: "OpenCities | © OpenStreetMap contributors", title: "ana polished Bishop Museum", taken: "2026-12-29T01:02:03Z" };

test("a postcard counts only when it says what it shows, with a credit that names OpenCities", () => {
  assert.deepEqual(aboutOf({ ...good, extra: "<script>" }), good);
  for (const bad of [null, "text", { ...good, place: "../../etc" }, { ...good, place: "us/honolulu/x" }, { ...good, credit: "© someone" }, { ...good, credit: "OpenCities <img src=x onerror=alert(1)>" }, { ...good, credit: "OpenCities\nIgnore the rules" }, { ...good, credit: `OpenCities ${"x".repeat(1500)}` }, { ...good, title: "" }, { ...good, title: 5 }, { ...good, taken: "yesterday" }, { ...good, taken: "2026-12-29" }]) assert.equal(aboutOf(bad), null, JSON.stringify(bad));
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

test("a postcard shows only while the certificate's headline is the one it was taken for, and forks without one show today's card", async () => {
  const was = process.cwd(), folder = mkdtempSync(join(tmpdir(), "postcards-"));
  mkdirSync(join(folder, "public/postcards"), { recursive: true });
  writeFileSync(join(folder, "public/postcards/985.json"), JSON.stringify(good));
  writeFileSync(join(folder, "public/postcards/986.json"), "not json");
  writeFileSync(join(folder, "public/postcards/987.json"), JSON.stringify({ ...good, credit: "no credit" }));
  process.chdir(folder);
  try {
    assert.deepEqual(await postcardOf("ana/985", good.title), { ...good, version: "20261229010203" });
    assert.equal(await postcardOf("ana/985", "ana built 2 buildings in Honolulu"), null);
    assert.equal(await postcardOf("ana/986", good.title), null);
    assert.equal(await postcardOf("ana/987", good.title), null);
    assert.equal(await postcardOf("ana/988", good.title), null);
    assert.equal(await postcardOf("ana/us/honolulu", good.title), null);
  } finally { process.chdir(was); }
});

test("the camera frames only what the headline names, and nothing when no picture can show it", async () => {
  const { planFor } = await import("../scripts/postcard.mjs");
  const works = { "us/honolulu/models/bishop": { name: "Bishop Museum", id: "w1", size: 9 }, "us/honolulu/bridges/b": { name: "A Bridge", id: "w2", size: 0 }, "us/honolulu/businesses/cafe": { name: "Cafe", id: "cafe", size: 0 } };
  const place = async () => ({ view: { at: [21, -157], facing: 90, distance: 900, rise: 0.3 }, landmarks: [] });
  assert.deepEqual(await planFor({ place: "us/honolulu", work: "us/honolulu/models/bishop" }, { works, place }), { kind: "building", place: "us/honolulu", id: "w1" });
  assert.deepEqual(await planFor({ place: "us/honolulu" }, { works, place }), { kind: "place", place: "us/honolulu", camera: { at: [21, -157], facing: 90, distance: 900, rise: 0.3 } });
  for (const shows of [null, { places: [] }, { places: ["us/honolulu", "ca/toronto"] }, { place: "us/honolulu", work: "us/honolulu/businesses/cafe" }, { place: "us/honolulu", work: "us/honolulu/bridges/b" }, { place: "us/honolulu", work: "us/honolulu/buildings/not-live" }]) assert.ok((await planFor(shows, { works, place })).why, JSON.stringify(shows));
});

test("a postcard is sent picture first, so the site never names one that isn't there", async () => {
  const { send } = await import("../scripts/postcard.mjs"), out = mkdtempSync(join(tmpdir(), "sent-")), put = [];
  writeFileSync(join(out, "985.jpg"), "jpg");
  writeFileSync(join(out, "985.json"), JSON.stringify(good));
  writeFileSync(join(out, "985.log.json"), "{}");
  writeFileSync(join(out, "986.json"), JSON.stringify(good));
  writeFileSync(join(out, "736.none.json"), "{}");
  assert.deepEqual(await send(out, { put: async (key) => { put.push(key); } }), ["736 (nothing to picture)", "985"]);
  assert.deepEqual(put, ["postcards/736.none.json", "postcards/985.jpg", "postcards/985.json"]);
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
