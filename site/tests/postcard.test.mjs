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
