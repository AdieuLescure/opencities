import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { builderOf, PARTS, stillOpen } from "../src/lib/cities.ts";

const cities = [["Small", "", 10, 10, 1.2, 0], ["Delhi", "", 28.67, 77.23, 15.9, 1], ["Tokyo", "", 35.69, 139.75, 35.7, 1], ["Suva", "", -18, 179.98, 1, 4]];

test("a city is open until a place on the map is close to it, also across the date line", () => {
  const { open, parts } = stillOpen(cities, [{ name: "Chiyoda", center: [35.68, 139.69] }, { name: "Suva", center: [-18.1, -179.99] }, { name: "Gurugram", center: [28.46, 77.03] }]);
  assert.deepEqual(open.map((c) => c.name), ["Delhi", "Small"]);
  assert.deepEqual(parts.map((p) => [p.lit, p.all]), [[0, 1], [1, 2], [0, 0], [0, 0], [1, 1], [0, 0]]);
});

test("the list has only cities of a million people or more, each in a part of the world", () => {
  const list = JSON.parse(readFileSync(new URL("../src/lib/cities.json", import.meta.url), "utf8"));
  assert.ok(list.length > 400 && list.every(([name, region, lat, lon, people, part]) => name && typeof region === "string" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && people >= 1 && PARTS[part]));
  // Roughly where each part of the world lies: south, north, west, east.
  const around = { africa: [-36, 38, -20, 52], asia: [-12, 60, 26, 180], europe: [34, 70, -25, 60], north: [7, 72, -170, -52], oceania: [-50, 0, 110, 180], south: [-56, 13, -82, -34] };
  assert.deepEqual(list.filter(([, , lat, lon, , part]) => { const [s, n, w, e] = around[PARTS[part]]; return lat < s || lat > n || lon < w || lon > e; }), []);
});

test("a claim belongs to the city with its name, and not to its namesake in another region", () => {
  const claims = [["Brasilia", "ana"], ["Manchester, New Hampshire", "bo"], ["Columbus", "cy"], ["Kobe, Hyogo", "di"]].map(([name, user]) => ({ name, user, url: "", full: name }));
  const who = (name, region = "") => builderOf({ name, region }, claims)?.user;
  assert.deepEqual([who("Brasília"), who("Manchester", "Greater Manchester"), who("Columbus", "Ohio"), who("Kōbe"), who("Delhi")], ["ana", undefined, "cy", "di", undefined]);
});
