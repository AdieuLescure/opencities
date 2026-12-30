import assert from "node:assert/strict";
import { test } from "node:test";
import { quartersOf, together } from "../src/builder/net.mjs";

test("a large question is asked again about each quarter of its box", () => {
  const all = quartersOf('[out:json][timeout:180][maxsize:1000000000];(way["building"](44.40000,0.10000,44.60000,0.30000);relation["building"](44.40000,0.10000,44.60000,0.30000););out body geom;');
  assert.equal(all.length, 4);
  assert.equal(all[0], '[out:json][timeout:60][maxsize:268435456];(way["building"](44.40000,0.10000,44.50000,0.20000);relation["building"](44.40000,0.10000,44.50000,0.20000););out body geom;');
  assert.match(all[3], /\(44\.50000,0\.20000,44\.60000,0\.30000\)/);
});
test("a question without one box stays whole", () => {
  assert.equal(quartersOf("[out:json][timeout:60];node(id:1,2);out;"), null);
  assert.equal(quartersOf('[out:json];(way["a"](1,2,3,4);way["b"](1,2,3,5););out;'), null);
});
test("what lies in two quarters counts once", () => assert.deepEqual(together([[{ type: "way", id: 1 }, { type: "node", id: 1 }], [{ type: "way", id: 1 }]]).length, 2));
