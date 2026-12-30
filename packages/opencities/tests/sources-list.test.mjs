import assert from "node:assert/strict";
import { test } from "node:test";
import { listed, nameOf } from "../src/builder/sources-list.mjs";

const wfs = (from) => `https://data.geopf.fr/wfs?SERVICE=WFS&TYPENAMES=BDTOPO_V3:batiment&STARTINDEX=${from}`;
test("answers are grouped by what they were for, and one that was used twice counts once", () => {
  const all = listed([{ url: wfs(0), kept: "a", bytes: 10, read: "2026-12-29", sha256: "2" }, { url: wfs(1000), kept: "b", bytes: 5, read: "2026-12-30", sha256: "1" }, { url: wfs(0), kept: "a", bytes: 10, read: "2026-12-29", sha256: "2" }]);
  assert.deepEqual(all, [{ name: "data.geopf.fr: BDTOPO_V3:batiment", files: 2, bytes: 15, from: "2026-12-29", to: "2026-12-30", sha256: ["a 2", "b 1"] }]);
});
test("a question to the open map is named by what it asks, without its box", () => {
  assert.equal(nameOf({ url: "https://overpass-api.de/api/interpreter", body: new URLSearchParams({ data: 'way["building"](44.1,0.1,44.2,0.2);out;' }).toString() }), 'overpass-api.de: way["building"];out;');
});
