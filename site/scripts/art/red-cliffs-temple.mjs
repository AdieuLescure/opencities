// The Red Cliffs Utah Temple in St. George, Utah, as plain blocks: four lower corners, the four arms of a cross between them, the roof over it, a stepped tower and a slender spire.
// The design is from after 1990, so windows, carving, porches, words and the figure on top are left out, and the spire ends in a plain cap.
// The place, the turn and the widths of the blocks follow OpenStreetMap's outline and the public domain aerial photo of June 2024 (USDA NAIP). The corners are 18.9 m and the spire 66.1 m high, as published.
// The heights and widths of the steps between them were measured in two openly licensed photos by Robert Boyd on Wikimedia Commons, by working out where each camera stood:
//   https://commons.wikimedia.org/wiki/File:Red_Cliffs_DXY0316_1280px.jpg and https://commons.wikimedia.org/wiki/File:Red_Cliffs_DSC6409_1280px.jpg (CC BY-SA 4.0)
//   node site/scripts/art/red-cliffs-temple.mjs OUT.glb
import { AT, F, TURN } from "./red-cliffs.mjs";
import { kit, rect } from "./temple-kit.mjs";

const [out] = process.argv.slice(2), { cos, hypot, max, PI, round, sin } = Math;
if (!out) throw new Error("Say where to save it: node site/scripts/art/red-cliffs-temple.mjs OUT.glb");
const k = kit(), LOW = -4 - F, WALL = ["paint #e9c9b1", "paint #e9c9b0"], ROOF = "stone #dfc7b1", SPIRE = "metal #8b8068";

/** A plain block on an outline. Soft shade is kept only at corners, so its walls are laid in squares of two colors that nobody can tell apart, and the shade stays smooth. */
function block(ring, low, high) {
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], n = max(1, round(hypot(b[0] - a[0], b[1] - a[1]) / 1.15)), t = max(1, round((high - low) / 1.15)), p = (u, v) => [a[0] + ((b[0] - a[0]) * u) / n, a[1] + ((b[1] - a[1]) * u) / n, low + ((high - low) * v) / t];
    for (let u = 0; u < n; u++) for (let v = 0; v < t; v++) k.quad(WALL[(u + v) % 2], p(u, v), p(u + 1, v), p(u + 1, v + 1), p(u, v + 1));
  });
}
const square = (half) => rect(0, 0, 2 * half, 2 * half), roof = (ring, z) => k.quad(ROOF, ...ring.map((p) => [...p, z]));
/** The outline of a cross: arms `a` wide to north and south that reach `b`, and arms `c` wide to east and west that reach `d`, all from the middle. */
const cross = (a, b, c, d) => [[-a, -b], [a, -b], [a, -c], [d, -c], [d, c], [a, c], [a, b], [-a, b], [-a, c], [-d, c], [-d, -c], [-a, -c]];

// The four corners, the arms of the cross between them, and the roof over the cross.
block(rect(0, 0, 44.2, 38.4), LOW, 18.9); roof(rect(0, 0, 44.2, 38.4), 18.9);
for (const [a, b, c, d, low, high] of [[12.9, 22.4, 11.5, 24.9, LOW, 21], [9.2, 20.9, 8.6, 23.2, 21, 22.5]]) { block(cross(a, b, c, d), low, high); roof(rect(0, 0, 2 * a, 2 * b), high); for (const s of [-1, 1]) roof(rect((s * (a + d)) / 2, 0, d - a, 2 * c), high); }
// The tower, step by step.
let low = 22.5; for (const [half, high] of [[9.5, 25.8], [6.4, 28.4], [4.8, 39.3], [3.6, 42.4], [3, 43.8], [1.95, 50.7], [1.44, 52.7], [0.97, 54.9]]) { block(square(half), low, high); roof(square(half), high); low = high; }
// The spire and its cap.
k.skin(SPIRE, [[square(0.62), low], [square(0.2), 65.5]]); k.skin(SPIRE, [[square(0.27), 65.5], [square(0.27), 65.95], [square(0.12), 66.1]]);
// The low service wing to the east.
block(rect(26.9, -13.3, 10, 4.8), LOW, 2.8); roof(rect(26.9, -13.3, 10, 4.8), 2.8);

// Turn it onto its place.
{ const a = (TURN * PI) / 180, c = cos(a), s = sin(a); for (const p of k.s.sets.values()) for (let i = 0; i < p.length; i += 3) { const x = p[i], y = -p[i + 2]; p[i] = x * c - y * s + AT[0]; p[i + 2] = -(x * s + y * c + AT[1]); p[i + 1] += F; } }
k.save(out);
