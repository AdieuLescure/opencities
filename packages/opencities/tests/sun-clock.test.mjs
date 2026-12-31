import assert from "node:assert/strict";
import { test } from "node:test";
import { dawnOf, momentOf, sunAt } from "../src/engine/sun-clock.ts";

const HERE = [44.505, 0.177], at = (t) => Date.parse(t), near = (a, b, by, what) => assert.ok(Math.abs(a - b) < by, `${what}: ${a}, not ${b}`);
test("the sun stands where geometry says at noon and on the longest and shortest day", () => {
  // At true noon the sun is 90° minus the latitude, plus or minus the tilt of the earth.
  for (const [day, tilt] of [["2026-06-21", 23.44], ["2026-12-21", -23.44], ["2026-03-20", 0]]) {
    let best = { high: -90 }; for (let m = 0; m < 1440; m++) { const s = sunAt(at(`${day}T00:00:00Z`) + m * 6e4, ...HERE); if (s.high > best.high) best = { ...s, m }; }
    near(best.high, 90 - HERE[0] + tilt, 0.4, day); near(best.turn, 180, 1.5, `${day} south`); near(best.m, 720, 18, `${day} noon`);
  }
});
test("the sun rises in the east and sets in the west", () => {
  const dawn = sunAt(at("2026-03-20T06:07:00Z"), ...HERE), dusk = sunAt(at("2026-03-20T18:05:00Z"), ...HERE);
  near(dawn.high, 0, 1.2, "rise"); near(dawn.turn, 90, 2, "east"); assert.ok(dawn.morning); near(dusk.high, 0, 1.2, "set"); near(dusk.turn, 270, 2, "west"); assert.ok(!dusk.morning);
});
test("light flows through a whole day without a jump, and never shines from too low", () => {
  let was;
  for (let m = 0; m <= 1440; m += 2) {
    const h = momentOf(at("2026-07-01T00:00:00Z") + m * 6e4, ...HERE), size = Math.hypot(...h.sun); assert.ok(h.sun[1] / size > 0.35);
    if (was) { for (const k of ["beam", "shade", "ground", "glare"]) h[k].forEach((v, i) => near(v, was[k][i], 0.1, `${k} at minute ${m}`)); near(h.night, was.night, 0.05, `night at ${m}`); near(h.dark, was.dark, 0.05, `dark at ${m}`); near(h.mist, was.mist, 0.05, `mist at ${m}`);
      // It only changes places while nothing shines.
      const turned = Math.acos(Math.min(1, h.sun.reduce((s, v, i) => s + v * was.sun[i], 0) / size / Math.hypot(...was.sun))); if (turned > 0.05) assert.ok(Math.max(...h.beam, ...was.beam) < 0.02, `jump at ${m}`); }
    was = h;
  }
});
test("a day starts just before sunrise", () => { const d = sunAt(dawnOf(at("2026-07-01T15:00:00Z"), ...HERE), ...HERE); assert.ok(d.high <= -5 && d.high > -7 && d.morning); });
