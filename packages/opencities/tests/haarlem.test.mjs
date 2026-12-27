import assert from "node:assert/strict";
import { test } from "node:test";
import { roofColor } from "../src/builder/netherlands.mjs";
import haarlem, { CAST, tidy } from "../src/builder/cities/nl-haarlem.mjs";

test("Haarlem's greenish photo is evened out before clay and slate are told apart", () => {
  // Means in the photo of 2025: clay roofs in the old town, and the sunny slate of the Grote Kerk.
  const roof = (q) => Array.from({ length: 9 }, () => q), clay = roof([149, 138, 123]), slate = roof([137, 150, 141]);
  const red = (hex) => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(5, 7), 16);
  assert.ok(red(roofColor(clay)) < 15);
  assert.ok(red(roofColor(clay, CAST)) > 60);
  assert.ok(Math.abs(red(roofColor(slate, CAST))) < 15);
});

test("Haarlem reads no data from Amsterdam's box", () => {
  const [, , , east] = haarlem.box;
  assert.ok(east < 4.73);
});

test("the supports of Haarlem's bridges are no houses in the river", () => {
  const map = [{ type: "way", id: 1, tags: { building: "service", "bridge:support": "pier" } }, { type: "way", id: 2, tags: { building: "house" } }, { type: "way", id: 511867023, tags: { building: "yes" } }];
  assert.deepEqual(tidy(map), [{ type: "way", id: 2, tags: { building: "house" } }, { type: "way", id: 511867023, tags: { building: "yes", height: "2" } }]);
});
