import assert from "node:assert/strict";
import test from "node:test";
import { isStill } from "../scripts/pull-request.mjs";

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
