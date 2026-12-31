import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import { clearFor } from "../src/builder/clear.mjs";
import { packLow, SECTOR, unpackLow } from "../src/engine/country-format.mjs";

/** A step of 10 by 4 meters and 1 m tall, with a roof 6 m up that reaches 5 m farther east. */
const step = { at: [44, 0], corners: [0, 10, 0, 100, 0, 0, 0, 0, 40, -100, 0, 0, 0, 50, -40, 150, 0, 0, 0, 0, 40], faces: [["#cccccc", "plain", 0, 1, 2, 0, 2, 3, 4, 5, 6]] };
function place() {
  const folder = mkdtempSync(join(tmpdir(), "clear-")), low = new Uint8Array(SECTOR * SECTOR), at = (x, z) => (z + 128) * SECTOR + x + 128;
  low[at(3, 0)] = 12; low[at(3, 3)] = 12; low[at(13, -2)] = 12; low[at(4, 0)] = 2;
  mkdirSync(join(folder, "low")); writeFileSync(join(folder, "low", "0_0.bin"), gzipSync(packLow(low)));
  writeFileSync(join(folder, "country.json"), JSON.stringify({ half: 128, poles: [50, -20, 0, 130, -20, 1, 50, 30, 4], sectors: ["0_0"] }));
  return { folder, read: () => ({ poles: JSON.parse(readFileSync(join(folder, "country.json"), "utf8")).poles, cell: ((l) => (x, z) => l[at(x, z)])(unpackLow(new Uint8Array(gunzipSync(readFileSync(join(folder, "low", "0_0.bin")))))) }) };
}

test("a landmark takes only the plants on its own walls away, and only the poles in it move", () => {
  const p = place();
  assert.deepEqual(clearFor(p.folder, step, [44, 0]), { plants: 1, poles: 1 });
  const { poles, cell } = p.read();
  assert.equal(cell(3, 0), 0); assert.equal(cell(3, 3), 12, "a hedge 3 m away stays"); assert.equal(cell(13, -2), 12, "a hedge under the roof's edge stays"); assert.equal(cell(4, 0), 2, "grass stays");
  assert.ok(poles[1] >= 3 || poles[1] <= -43, "the pole is beside the step"); assert.ok(Math.hypot(poles[0] - 50, poles[1] + 20) <= 27, "and close to where it was");
  assert.deepEqual(poles.slice(3), [130, -20, 1, 50, 30, 4]);
  assert.deepEqual(clearFor(p.folder, step, [44, 0]), { plants: 0, poles: 0 }, "a second time changes nothing");
});
test("a place without country.json stays as it is", () => assert.deepEqual(clearFor(mkdtempSync(join(tmpdir(), "clear-")), step, [44, 0]), { plants: 0, poles: 0 }));
