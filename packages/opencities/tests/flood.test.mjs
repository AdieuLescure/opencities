import assert from "node:assert/strict";
import { test } from "node:test";
import { checkModel } from "../src/check.mjs";
import { SURFACES } from "../src/builder/detail.mjs";
import { modelGeometry } from "../src/engine/models.ts";

test("floodlit stone keeps its own surface, up close and from far away", () => {
  assert.equal(SURFACES[13], "floodlit stone");
  const model = { foot: 0, corners: [0, 0, 0, 100, 0, 0, 0, 100, 0], faces: [["#dddddd", "flood", 0, 1, 2]] };
  assert.ok(modelGeometry([model], () => 0).attributes.position.count >= 3);
  const said = checkModel({ ...model, id: "x", name: "X", by: "someone", at: [40, -111], source: "https://example.org", license: "MIT", notes: "n", replaces: [] }, "models/x.json", { center: [40, -111], reach: 1000, outlines: new Map() });
  assert.ok(!said.some((m) => /flood/.test(m)), said.join("; "));
});
