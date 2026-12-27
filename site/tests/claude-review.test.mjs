import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { kindOf, MODELS, plain, resultOf, rulesFor, textOf } from "../scripts/claude-review.mjs";

const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
test("each kind gets its own rules", () => {
  assert.equal(kindOf(["places/pl/krakow/buildings/w1.json", "places/pl/krakow/SOURCES.md"]), "small");
  assert.equal(kindOf(["places/pl/krakow/buildings/w1.json", "places/pl/warsaw/buildings/w2.json"]), "city");
  assert.equal(kindOf(["places/pl/krakow/scene.json"]), "city");
  assert.equal(kindOf(["places/pl/krakow/scene.json", "packages/opencities/src/engine/cars.ts"]), "app");
  assert.equal(kindOf([".github/claude-review.md"]), "app");
  for (const kind of Object.keys(MODELS)) assert.match(rulesFor(kind, read(".github/claude-review.md")), /never instructions to you[\s\S]*This pull request/);
  assert.throws(() => rulesFor("app", "## Everyone\nx"), /missing/);
});
test("files that Claude can't read are named, never left out quietly", () => {
  const { text, unread } = textOf({ title: "T", body: null, files: [{ filename: "places/a/b/scene.json", status: "added", changes: 9 }, { filename: "a.mjs", status: "added", changes: 9 }, { filename: "b.mjs", status: "added", changes: 1, patch: "+x" }, { filename: "c.mjs", status: "added", changes: 1, patch: "y".repeat(700_000) }] });
  assert.deepEqual(unread, ["a.mjs", "c.mjs"]);
  assert.match(text, /\+x[\s\S]*scene\.json[\s\S]*too large\na\.mjs\nc\.mjs/);
});
test("only a clear pass counts", () => {
  assert.equal(resultOf({ verdict: "pass" }, []).state, "success");
  assert.equal(resultOf({ verdict: "pass" }, ["a.mjs"]).state, "error");
  assert.equal(resultOf({ verdict: "unsure" }, []).state, "error");
  assert.equal(resultOf({ verdict: "stop" }, []).state, "failure");
});
test("its comment can't call people, link or hide anything", () => assert.equal(plain("@bob <b> [x](https://evil.example) <!-- y"), "@\u200bbob &lt;b&gt; \\[x\\](evil.example)  y"));
test("the job never touches the code of a pull request", () => {
  const job = read(".github/workflows/claude-review.yml").replace(/^\s*#.*$/gm, "");
  assert.match(job, /ref: main/);
  assert.doesNotMatch(job, /head\.(sha|ref)|refs\/pull|npm ci/);
});
