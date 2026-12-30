import assert from "node:assert/strict";
import { test } from "node:test";
import { cleaned, filled, sunOf, wayTo } from "../src/builder/france-photo.mjs";

/** Flat bare ground of 200 m with houses on it, and a photo with their shadows. The sun stands in the southeast. */
function town(turn = 150, rise = 45) {
  const n = 200, up = new Float32Array(n * n), base = new Float32Array(n * n).fill(20), leaf = new Int8Array(n * n), photo = new Uint8Array(n * n * 3).fill(150), [dx, dz, slope] = wayTo(turn, rise), dark = new Set();
  for (const [x, z] of [[60, 60], [120, 70], [70, 130], [130, 135]]) for (let r = z; r < z + 14; r++) for (let c = x; c < x + 10; c++) up[r * n + c] = 8;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { if (up[r * n + c]) continue; for (let d = 1.5; d < 45; d++) { const x = Math.round(c + dx * d), z = Math.round(r + dz * d); if (x >= 0 && z >= 0 && x < n && z < n && up[z * n + x] > d * slope) { photo.fill(55, (r * n + c) * 3, (r * n + c) * 3 + 3); dark.add(r * n + c); break; } } }
  return { n, up, base, leaf, photo, dark };
}

test("the sun of an aerial photo is found from its shadows", () => {
  const found = sunOf(town(150, 45), [0, 0, 200, 200], 8000);
  assert.ok(Math.abs(found.turn - 150) < 8, `${found.turn}`); assert.ok(Math.abs(found.rise - 45) < 8, `${found.rise}`);
});

test("shadows leave the photo, and roofs and sunlit ground stay as they were", () => {
  const scan = town(), out = new Uint8Array(scan.photo), way = wayTo(150, 45), { n } = scan;
  for (let k = 0; k < n * n; k++) if (scan.up[k]) out.fill(200, k * 3, k * 3 + 3);
  scan.photo.set(out);
  cleaned(scan, [0, 0, n, n], () => way, out);
  let left = 0, touched = 0;
  for (let k = 0; k < n * n; k++) if (scan.dark.has(k)) { if (out[k * 3] < 130) left++; } else if (out[k * 3] !== scan.photo[k * 3]) touched++;
  assert.ok(left < scan.dark.size * 0.03, `${left} of ${scan.dark.size} spots are still dark`); assert.equal(touched, 0);
});

test("holes are filled from what lies around them", () => {
  const w = 33, h = 20, color = new Float32Array(w * h * 3), known = new Float32Array(w * h).fill(1);
  for (let k = 0; k < w * h; k++) color.fill(k % w < 16 ? 100 : 200, k * 3, k * 3 + 3);
  for (let r = 6; r < 12; r++) for (let c = 3; c < 9; c++) { known[r * w + c] = 0; color[(r * w + c) * 3] = 0; }
  const out = filled(color, known, w, h);
  for (let r = 6; r < 12; r++) for (let c = 3; c < 9; c++) assert.ok(Math.abs(out[(r * w + c) * 3] - 100) < 12, `${out[(r * w + c) * 3]}`);
  assert.equal(out[0], 100);
});
