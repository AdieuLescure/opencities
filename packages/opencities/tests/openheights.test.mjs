import assert from "node:assert/strict";
import { test } from "node:test";
import { fromMercator } from "../src/builder/geo.mjs";
import { toUtm } from "../src/builder/openheights.mjs";

test("a spot lands where the UTM grid says", () => {
  // The central meridian on the equator is the origin of every zone.
  assert.deepEqual(toUtm([-75, 0], 18, false).map(Math.round), [500000, 0]);
  assert.deepEqual(toUtm([-75, 0], 18, true).map(Math.round), [500000, 10000000]);
});

test("going to the grid and back ends at the same spot", () => {
  for (const [lon, lat, zone] of [[-73.2459, -39.8142, 18], [36.8219, 1.2921, 37], [106.8272, -6.1754, 48]]) {
    const [e, n] = toUtm([lon, lat], zone, lat < 0), back = fromMercator(e - 500000, lat < 0 ? n - 1e7 : n, zone * 6 - 183, 0.9996);
    assert.ok(Math.abs(back[0] - lon) < 1e-6 && Math.abs(back[1] - lat) < 1e-6, `${back} is not ${lon},${lat}`);
  }
});
