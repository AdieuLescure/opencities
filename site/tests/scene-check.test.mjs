import assert from "node:assert/strict";
import test from "node:test";

import { findingsIn, reportOf } from "../scripts/scene-check.mjs";

// Small maps on flat ground, in meters from the center. The map itself counts in half meters, and in decimeters for models.
const CENTER = [50, 10], M = 1 / 111320;
const square = (x, y, w, h = w) => [x, y, x + w, y, x + w, y + h, x, y + h];
const ring = (...a) => square(...a).map((v) => v * 2);
const block = (id, tall, ...at) => [id, tall * 2, ...ring(...at)];
const part = (id, base, top, ...at) => [top * 2, base * 2, 0, 0, 0, 0, 0, 0, 7, id, ...ring(...at)];
const outline = (...at) => { const s = square(...at); return [0, 2, 4, 6].map((i) => [CENTER[0] + s[i + 1] * M, CENTER[1] + (s[i] * M) / Math.cos((CENTER[0] * Math.PI) / 180)]); };
/** A box from `low` to `high` meters, as scene.json keeps a model. */
function model(name, id, low, high, ...at) {
  const s = square(...at), all = [low, high].flatMap((up) => [0, 2, 4, 6].map((i) => [s[i] * 10, up * 10, s[i + 1] * 10])), last = [0, 0, 0];
  return { name, id, foot: 0, corners: all.flatMap((c) => c.map((v, j) => { const d = v - last[j]; last[j] = v; return d; })), faces: [["#cccccc", "plain", 4, 5, 6, 4, 6, 7, 0, 1, 2, 0, 2, 3, 0, 1, 5, 0, 5, 4]] };
}
const map = ({ scene, place, buildings = {}, files = {} } = {}) => ({ place: { center: CENTER, ...place }, scene: { buildings: [], parts: [], models: [], roads: [], ...scene }, buildings, models: Object.keys(files), model: (name) => files[name] });
const found = async (head, main, base) => (await findingsIn({ head: map(head), main: main && map(main), base: base && map(base) })).map(({ kind, severity, id, name, row, numbers }) => ({ kind, severity, what: name ?? id ?? row, numbers }));
const brief = (list) => list.map((f) => `${f.severity} ${f.kind} ${f.what}`);

test("a building on main with nothing left in its place is an error, and one that was only drawn again is not", async () => {
  const main = { scene: { buildings: [block("w1", 8, 0, 0, 20), block("w2", 8, 40, 0, 20)] } };
  assert.deepEqual(brief(await found({ scene: { buildings: [block("w2", 12, 41, 0, 20)] } }, main)), ["error disappeared w1"]);
  assert.deepEqual(await found(main, main), []);
});

test("a model of one wing doesn't hide that the rest of the building is gone", async () => {
  const main = { scene: { buildings: [block("w1", 8, 0, 0, 100, 20)] } }, wing = (wide) => found({ scene: { models: [model("wing", "w1", 0, 9, 0, 0, wide, 20)] }, files: { wing: { building: "w1" } } }, main);
  assert.deepEqual(brief(await wing(5)), ["error disappeared w1"]);
  assert.deepEqual(brief(await wing(40)), ["info disappeared w1"]);
  assert.deepEqual(await wing(60), []);
});

test("a building that only newer main has is a reason to update the branch, not an error", async () => {
  const main = { scene: { buildings: [block("w1", 8, 0, 0, 20)] } };
  assert.deepEqual(brief(await found({}, main, {})), ["warning disappeared w1"]);
});

test("a building that place.json lists as unfinished was left out on purpose", async () => {
  const main = { scene: { buildings: [block("w1", 8, 0, 0, 20)] } };
  assert.deepEqual(brief(await found({ place: { unfinished: [{ id: "w1" }] } }, main)), ["info disappeared w1"]);
});

test("a model file that the map lacks names the model that took its place", async () => {
  const yard = { building: "w9", at: [50.001, 10] }, [f, ...rest] = await findingsIn({ head: map({ scene: { models: [model("yard-south", "w9", 0, 9, 0, 0, 20)] }, files: { "yard-south": { building: "w9" }, "yard-north": yard } }) });
  assert.equal(rest.length, 0);
  assert.deepEqual([f.kind, f.severity, f.name, f.at], ["missing-model", "error", "yard-north", [50.001, 10]]);
  assert.match(f.text, /yard-south has the same map id/);
});

test("a model that starts well above the ground, or lies under it, is an error", async () => {
  const list = await found({ scene: { models: [model("crane", 0, 4.5, 60, 0, 0, 20), model("fine", 0, 0.4, 60, 40, 0, 20), model("lost", 0, -9, -2, 80, 0, 20)] } });
  assert.deepEqual(brief(list), ["error floating crane", "error buried lost"]);
  assert.equal(list[0].numbers.clear, 4.5);
});

test("sections in the air need something under them", async () => {
  const tower = (more = []) => ({ buildings: { w1: { id: "w1", sections: [{ outline: outline(0, 0, 20), base: 8, top: 60 }, ...more] } } });
  const [f, ...rest] = await found(tower());
  assert.deepEqual([rest.length, f.kind, f.severity, f.what, f.numbers.gap], [0, "floating", "warning", "w1", 8]);
  assert.equal((await found(tower([{ outline: outline(0, 0, 20), top: 5.5 }])))[0].numbers.gap, 2.5);
  assert.deepEqual(await found(tower([{ outline: outline(0, 0, 20), top: 8 }])), []);
  assert.deepEqual(brief(await found({ scene: { parts: [part("w1", 8, 60, 0, 0, 20)] } })), ["info floating w1"]);
});

test("one building drawn twice is a warning, and a building and its own mapped part are information", async () => {
  assert.deepEqual(brief(await found({ scene: { buildings: [block("w1", 8, 0, 0, 20), block(0, 9, 0.5, 0, 20)] } })), ["warning twice w1"]);
  assert.deepEqual(brief(await found({ scene: { buildings: [block(0, 9, 0, 0, 20), block(0, 9, 0, 0, 20)] } })), ["warning twice 0"]);
  assert.deepEqual(brief(await found({ scene: { buildings: [block("w1", 8, 0, 0, 20), block("w2", 9, 0, 0, 20)] } })), ["info twice w1"]);
  assert.deepEqual(await found({ scene: { buildings: [block("w1", 8, 0, 0, 20), block(0, 9, 20, 0, 20)] } }), []);
});

test("a plain block under a model is a warning only where it shows", async () => {
  const under = async (tall) => brief(await found({ scene: { buildings: [block("w1", tall, 2, 2, 16)], models: [model("hall", "w1", 0, 9, 0, 0, 20)] }, files: { hall: { building: "w1" } } }));
  assert.deepEqual(await under(14), ["warning under-model w1"]);
  assert.deepEqual(await under(5), ["info under-model w1"]);
});

test("a contributed height has to be the one that is drawn", async () => {
  const said = (value) => ({ scene: { buildings: [block("w1", 20, 0, 0, 20)] }, buildings: { w1: { id: "w1", facts: { height: { value } } } } });
  assert.deepEqual((await found(said(30))).map((f) => [f.kind, f.severity, f.numbers.said, f.numbers.drawn]), [["height", "warning", 30, 20]]);
  assert.deepEqual(await found(said(22)), []);
  assert.deepEqual((await found({ buildings: said(30).buildings })).map((f) => f.numbers.drawn), [null]);
});

test("blocks in water and on roads are found, and those that main has already are left out", async () => {
  const water = [ring(0, 0, 100)], roads = [[8, 400, -200, 400, 200]], sea = [block(0, 5, 10, 10, 20)], way = [block(0, 5, 196.5, 0, 6)], both = { scene: { water, roads, buildings: [...sea, ...way] } };
  assert.deepEqual(brief(await found(both)), ["warning in-water 0", "info on-road 1"]);
  assert.deepEqual(brief(await found({ scene: { water, buildings: [block("w1", 5, 10, 10, 20)] } })), ["info in-water w1"]);
  assert.deepEqual(await found({ scene: { water, islands: water, buildings: sea } }), []);
  assert.deepEqual(await found(both, both), []);
});

test("a corner far off the map stops the check instead of filling the memory", async () => {
  await assert.rejects(found({ scene: { buildings: [["w1", 10, 0, 0, 1e9, 0, 1e9, 1e9]] } }), /w1 has a corner that isn't on the map/);
});

test("the report keeps control characters in a name away from the terminal", () => {
  const f = { kind: "floating", severity: "error", id: "w1", name: "a\u001b[2Jb\nc", numbers: {}, text: "hangs", at: [1, 2] };
  const said = reportOf({ pr: 5, head: "a", main: "b", places: [{ place: "places/fi/turku", new: true, findings: [f], problem: null }] });
  assert.match(said, /floating {2}a\?\[2Jb\?c \(w1\) {2}1, 2 {2}hangs/);
});
