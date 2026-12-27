import test from "node:test";
import assert from "node:assert/strict";
import { signedBay } from "../src/engine/explore/frontage.ts";

test("a sign spanning two bays reserves both, leaving the next bay clear", () => {
  const wall = { x: 10, z: -5, dx: 1, dz: 0 };
  const plate = { x: 15, z: -5, wide: 1.5 };
  assert.equal(signedBay(wall, 0, 5, [plate]), true);
  assert.equal(signedBay(wall, 5, 10, [plate]), true);
  assert.equal(signedBay(wall, 10, 15, [plate]), false);
  assert.equal(signedBay(wall, 0, 5, [{ ...plate, z: 2 }]), false);
});
