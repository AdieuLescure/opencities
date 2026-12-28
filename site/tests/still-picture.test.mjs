import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { isBlank, isStill, missing, pictures, within } from "../scripts/pull-request.mjs";

test("a picture is taken only once the view stands still", () => {
  const look = (v) => new Uint8Array(100).fill(v), one = (v) => look(90).with(0, v);
  assert.equal(isStill([]), false);
  assert.equal(isStill([look(90), look(90), look(90)]), false);
  assert.equal(isStill([look(20), look(90), look(90), look(90), look(90)]), true);
  assert.equal(isStill([look(90), look(90), look(90), look(20)]), false);
  // A slow flight changes little from one look to the next, and a lot over all of them.
  assert.equal(isStill([look(89), look(90), look(90), look(91)]), false);
  // One dot may flicker.
  assert.equal(isStill([look(90), one(120), look(90), one(130)]), true);
});

test("an empty map is no picture", () => {
  const look = (dot) => Uint8Array.from({ length: 120 * 75 }, (_, i) => dot(i % 120, Math.floor(i / 120)));
  assert.equal(isBlank(look(() => 0)), true);
  assert.equal(isBlank(look(() => 200)), true);
  // Only sky, and a black map with one line left on it.
  assert.equal(isBlank(look((x, y) => 100 + y)), true);
  assert.equal(isBlank(look((x) => (x === 60 ? 255 : 0))), true);
  // Fog and sea everywhere, and a small town in one corner.
  assert.equal(isBlank(look((x, y) => (x < 40 && y < 25 && (x + y) % 2 ? 90 : 140))), false);
});

test("a step that never ends is given up", async () => {
  await assert.rejects(within(20, new Promise(() => {}), "too late"), /too late/);
  assert.equal(await within(1000, Promise.resolve(7), "too late"), 7);
  await assert.rejects(within(1000, Promise.reject(new Error("its own")), "too late"), /its own/);
});

test("a picture that was never taken is missing", () => {
  const stops = [{ name: "Tower" }, { name: "Bridge" }], all = [{ name: "Opening view", file: "0.jpg" }, { name: "Tower", file: "1.jpg" }, { name: "Bridge", file: "2.jpg" }];
  assert.deepEqual(missing(all, stops), []);
  assert.deepEqual(missing(all.slice(1), stops, false), []);
  // The browser never started.
  for (const none of [[], undefined]) assert.deepEqual(missing(none, stops).map((s) => s.name), ["Opening view", "Tower", "Bridge"]);
  assert.deepEqual(missing(all.with(1, { name: "Tower", problem: "The map is blank" }), stops), [{ name: "Tower", problem: "The map is blank" }]);
  assert.deepEqual(missing([...all, all[2]], stops).map((s) => s.name), ["Bridge"]);
});

test("a failed, blank or hanging map says so, and the next picture starts afresh", async (t) => {
  const out = mkdtempSync(join(import.meta.dirname, ".pictures-"));
  t.after(() => rmSync(out, { recursive: true }));
  const png = (data) => sharp(data, { raw: { width: 120, height: 75, channels: 1 } }).png().toBuffer(), town = await png(Uint8Array.from({ length: 9000 }, (_, i) => (i * 37) % 200)), black = await png(new Uint8Array(9000)), never = new Promise(() => {});
  let started = 0;
  /** A stand-in for the browser. Each landmark's name says what goes wrong there. */
  const launch = async () => {
    started++;
    let wrong = "", says = [];
    const label = { waitFor: async () => {}, boundingBox: async () => (wrong === "gone" ? never : { x: 0, y: 0, width: 120, height: 75 }), evaluate: async () => wrong === "lost" };
    const status = { filter: () => status, first: () => status, getByRole: () => status, waitFor: async () => {}, allInnerTexts: async () => says };
    const page = {
      goto: async (url) => { wrong = new URL(url).searchParams.get("building") ?? ""; says = []; },
      getByLabel: () => label, getByRole: () => status, evaluate: async () => (wrong === "hangs" ? never : undefined),
      screenshot: async ({ style, type }) => { if (type && wrong === "late") says = ["Some map details could not be loaded."]; return style && wrong === "blank" ? black : town; },
    };
    return { newContext: async () => ({ newPage: async () => page }), close: async () => {} };
  };
  const stops = ["fine", "blank", "lost", "late", "hangs", "gone", "last"].map((id) => ({ id, name: id }));
  const shots = await pictures("http://site", "us/portland", stops, out, { launch, seconds: 3 });
  assert.deepEqual(shots.map((s) => s.problem), [undefined, undefined, "The map is blank", "The map lost the graphics card", "The page says: Some map details could not be loaded.", "The view still changed after 3 seconds, or the browser hangs", "The view still changed after 3 seconds, or the browser hangs", undefined]);
  assert.deepEqual(shots.map((_, i) => existsSync(join(out, `${i}.jpg`))), [true, true, false, false, false, false, false, true]);
  assert.equal(started, 6);
  assert.equal(missing(shots, stops).length, 5);

  // Time runs out in the middle of one, and the rest are named.
  const few = await pictures("http://site", "us/portland", stops.slice(4), out, { launch, opening: false, minutes: 0.02, seconds: 3 });
  assert.deepEqual(few.map((s) => s.problem), ["The time for pictures ran out", "Skipped. The time for pictures ran out", "Skipped. The time for pictures ran out"]);
  const none = await pictures("http://site", "us/portland", stops, out, { launch: () => assert.fail("no time to start"), until: Date.now() });
  assert.equal(missing(none, stops).length, 8);
  await assert.rejects(pictures("http://site", "us/portland", stops, out, { launch: async () => { throw new Error("no browser here"); } }), /no browser here/);
});
