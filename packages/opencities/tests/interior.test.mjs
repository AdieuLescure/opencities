import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkInterior } from "../src/check.mjs";

const pantheon = JSON.parse(readFileSync(new URL("../../../places/it/rome/interiors/r3374342.json", import.meta.url), "utf8"));
const check = (change, building) => checkInterior({ ...pantheon, ...change }, "r3374342.json", new Set(["r3374342"]), building);

test("only public places get an inside", () => {
  assert.deepEqual(check({}, { use: "temple" }), []);
  assert.match(check({ public: undefined })[0], /"public"/);
  assert.match(check({ public: { source: "https://example.org/visit" } })[0], /"public"/);
  assert.match(check({}, { homes: ["r3374342"] })[0], /private home/);
  for (const use of ["house", "apartments", "residential"]) assert.match(check({}, { use })[0], /people live/);
});
