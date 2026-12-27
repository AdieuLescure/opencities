import assert from "node:assert/strict";
import test from "node:test";
import { canopyFor } from "../src/builder/canopy.mjs";
import { COLOGNE_PHOTO, cologneRoof, readTree, slate } from "../src/builder/cologne.mjs";
import { photoKey, PHOTOS } from "../src/builder/ground.mjs";

const tree = (properties, at = [356560, 5645300]) => readTree({ properties, geometry: at && { type: "Point", coordinates: at } });

test("a tree on Cologne's list stands beside the cathedral, with its own height and shape", () => {
  const t = tree({ "Höhe_-_m": "14", "Botanischer_Name": "Platanus x acerifolia" });
  assert.ok(Math.abs(t.lat - 50.9414) < 0.001 && Math.abs(t.lon - 6.958) < 0.001, `${t.lat}, ${t.lon}`);
  assert.equal(t.tall, 14);
});
test("a tree that nobody measured gets a usual height, and one without a spot is left out", () => {
  for (const h of ["0", undefined, "940"]) { const { tall } = tree({ "Höhe_-_m": h }); assert.ok(tall >= 7 && tall <= 11, `${h}: ${tall}`); }
  assert.equal(tree({ "Höhe_-_m": "9" }, null), null);
});
test("only Cologne reads the city's photos, and the rest of the state keeps its own", () => {
  assert.equal(photoKey("de", [50.9413, 6.9583]), "cologne");
  assert.equal(PHOTOS.cologne, COLOGNE_PHOTO);
  assert.equal(photoKey("de", [51.2254, 6.7763]), "nrw");
  assert.equal(photoKey("de", [51.826, 8.146]), "nrw");
});
test("treetops around Cologne come from its infrared photo, and those of other German places don't", async () => {
  const before = globalThis.fetch, asked = [];
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response("", { status: 404 }); };
  try {
    await canopyFor([50.9413, 6.9583], 100, [[-50, -50, 50, 50]], { country: "de" }).catch(() => null);
    const first = asked.splice(0);
    await canopyFor([54.58, 9.7], 100, [[-50, -50, 50, 50]], { country: "de" }).catch(() => null);
    assert.ok(first.length && first.every((u) => u.includes("luftbild_ir_2020")), first.join("\n"));
    assert.ok(asked.length && asked.every((u) => !u.includes("stadt-koeln")), asked.join("\n"));
  } finally { globalThis.fetch = before; }
});
/** A house of `wide` by `deep` meters, as [longitude, latitude] corners. */
const house = (lat, lon, wide, deep) => [[0, 0], [wide, 0], [wide, deep], [0, deep], [0, 0]].map(([x, y]) => [lon + x / 70160, lat + y / 111320]);
test("a narrow house in the old town keeps its outline and gets a slate gable on its measured walls", () => {
  const line = house(50.938, 6.961, 7, 14), roof = cologneRoof({ building: "yes" }, line, 12);
  assert.equal(slate({ building: "yes" }, line).keep, true);
  assert.deepEqual([roof.eaves, roof.shape, Math.round(roof.rise * 10) / 10], [12, 3, 3.5]);
  assert.match(roof.color, /^#[0-9a-f]{6}$/);
});
test("no roof is made up for a church, a large building, a recorded roof or a house elsewhere", () => {
  const home = house(50.938, 6.961, 7, 14);
  assert.equal(slate({ building: "church" }, home), null);
  assert.equal(slate({ building: "yes" }, house(50.938, 6.961, 40, 60)), null);
  assert.equal(slate({ building: "yes" }, house(50.95, 6.93, 7, 14)), null);
  assert.equal(cologneRoof({ building: "yes", "roof:shape": "flat" }, home, 12).rise, undefined);
  assert.equal(cologneRoof({ building: "yes" }, house(50.95, 6.93, 7, 14), 12).rise, undefined);
});
