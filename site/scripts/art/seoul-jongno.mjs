// node --experimental-strip-types site/scripts/art/seoul-jongno.mjs
import { install } from "./seoul.mjs";
import { round, shape } from "./tools.mjs";

const s = shape(), steel = "metal #bdc9cb", frame = "metal #788b93", glass = "glass #56838a";
const dark = "glass #364f5a", light = "lamp #efdaa6";

// Rounded OSM part coordinates along the line between the two front cores.
const front = [[31, 9], [21, 14], [15, 16], [8, 18], [1, 19], [-6, 19], [-14, 18], [-21, 16], [-26, 13], [-32, 9]];
const base = [...front, [-30, -9], [-22, -16], [-9, -22], [1, -22], [13, -19], [25, -13], [29, -8]].reverse();
const level = (y, scale = 1) => base.map(([x, z]) => [x * scale, y, z * scale]);
s.skin(dark, [level(-1, 0.94), level(7, 0.94)]);
s.skin(glass, [level(7), level(50)], { base: true });
for (let y = 7; y <= 47; y += 4) s.skin(frame, [level(y, 1.012), level(y + 0.6, 1.012)], { cap: false });
for (const [x, z] of front) s.bar(steel, [x, -1, z], [x, 50, z], 0.4);
for (let i = 1; i < front.length; i++) {
  const [x, z] = front[i], [u, v] = front[i - 1];
  const a = [x, 50, z + 10], b = [u, 50, v + 10];
  s.bar(steel, a, b, 0.55);
  s.bar(steel, [x, 45, z], a, 0.45);
  s.bar(frame, [x, 50, z], b, 0.35);
}
s.box(frame, 0, -1, 50, 14, 50, 57);
s.box("glass #668b9e", 0, -1, 54, 15, 57, 90);
for (let y = 57; y <= 89; y += 4) s.box(frame, 0, -1, 54.4, 15.4, y, y + 0.45);
for (let x = -26; x <= 26; x += 2) s.box(steel, x, -1, 0.11, 15.25, 57, 90);

for (const [x, z, top] of [[-32, -0.5, 133], [31.5, -0.5, 133], [-1, -18, 120]]) {
  const core = (y) => round(5.1, y, 20, x, z);
  s.skin(dark, [core(-1), core(top)]);
  const foot = round(5.5, 4, 8, x, z);
  foot.forEach(([u, y, v], i) => {
    const [a, , b] = foot[(i + 1) % foot.length];
    s.bar(steel, [u, y, v], [u, top, v], 0.48);
    for (let j = 0; j < 13; j++) {
      const low = y + (top - y) * j / 13, high = y + (top - y) * (j + 1) / 13;
      s.bar(steel, [u, low, v], [a, high, b], 0.26);
      s.bar(steel, [a, low, b], [u, high, v], 0.26);
    }
  });
}

// Join outer and inner rims explicitly: neither roof nor soffit spans the hole.
const rim = (y, inner = false) => round(1, y, 24).map(([x, h, z]) =>
  inner ? [17.5 * x, h, 6 * z - 1] : [33 * x, h, 20 * z - 5]);
const bottom = rim(120), top = rim(130), inside = rim(120, true), lip = rim(130, true);
const mid = rim(125), ends = [bottom, mid, top, mid];
bottom.forEach((p, i) => {
  const j = (i + 1) % bottom.length;
  s.quad(glass, p, bottom[j], top[j], top[i]);
  s.quad(dark, inside[j], inside[i], lip[i], lip[j]);
  s.quad(steel, top[i], top[j], lip[j], lip[i]);
  s.quad(frame, bottom[j], p, inside[i], inside[j]);
  s.bar(steel, p, bottom[j], 0.85);
  s.bar(steel, top[i], top[j], 0.85);
  s.bar(steel, p, top[i], 0.55);
  s.bar(steel, p, inside[i], 0.5);
  s.bar(light, inside[i], inside[j], 0.32);
  s.bar(steel, ends[i % 4][i], ends[j % 4][j], 0.85);
});
await install(s.turn(-48), "w1206228046", "종로타워", [37.57073, 126.98361],
  "Mapped 133 m cores and 90–120 m opening. Oval rims, bracing, colors and glazing estimated from https://vinoly.com/works/jongno-tower/ (checked 2026-12-27).",
  { id: "jongno-tower", script: "seoul-jongno.mjs" });
