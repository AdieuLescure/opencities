// The Library of Birmingham (2013) and the Selfridges store at the Bullring (2003), as plain sections. Both are recent designs, so they are simple shapes here and not detailed 3D models. A few towers are corrected at the end.
// Heights and outlines are from the Environment Agency's laser scan (LIDAR Composite 2022, 1 m), because the map's own outlines leave out the parts that hang over the street.
// The library's rings and the store's 15,000 discs are drawn larger and fewer than they are, as upright blocks. Their colors and the openings are read from openly licensed photos.
// Run with: node site/scripts/art/birmingham-sections.mjs places/gb/birmingham
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const { cos, sin, hypot, round, PI, max, min } = Math, SCAN = "https://environment.data.gov.uk/survey", mix = (a, b, t) => a + (b - a) * t;
/** Turns meters around a spot into the map's own corners. `turn` is how many degrees the first number's direction points north of east. */
const mapper = ([lat, lon], turn) => { const c = cos((turn * PI) / 180), s = sin((turn * PI) / 180), k = 111320 * cos((lat * PI) / 180); return ([x, y]) => [+(lat + (x * s + y * c) / 111320).toFixed(7), +(lon + (x * c - y * s) / k).toFixed(7)]; };
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function library() {
  const at = mapper([52.47975, -1.90855], 24.4), out = [], add = (plan, base, top, wall, windows = "none", more = {}) => out.push({ outline: plan.map(at), ...(base ? { base } : {}), top, wall, windows, ...more });
  const GOLD = "#c4a044", GLASS = "#55687a", DARK = "#3a3c40", RING = "#1f2124";
  add(box(-26, -25.5, 22, 27), 0, 9, "#5b6f78", "glass"); // the glass ground floor, set back under the rest
  add(box(-28.4, -38.4, 33.2, 30), 9, 9.9, DARK, "none", { roofColor: "#77756c" });
  add(box(-28, -38, 32.8, 29.6), 9.9, 21.4, GLASS, "glass", { roofColor: "#8b8a7e" });
  add(box(-28.4, -38.4, 33.2, 30), 15, 15.9, "#6b6e72");
  add(box(-28.2, -22.4, 25.6, 29.8), 21.4, 25, GLASS, "glass"); add(box(-28.2, -22.4, 25.6, 29.8), 25, 42, GOLD, "none", { roofColor: "#6f7461" });
  add(box(-13, -22, 25.2, 17), 42, 52, GLASS, "glass", { roofColor: "#6d7073" });
  // The gold drum with the Shakespeare Memorial Room.
  add(Array.from({ length: 28 }, (_, i) => [12.2 + 8.4 * cos((i / 14) * PI), -11.8 + 8.4 * sin((i / 14) * PI)]), 52, 60, "#d0a93f", "none", { roofColor: "#b8963c" });
  /** Rings side by side on a wall from `a` to `b`. Each is made of upright blocks, and shares its sides with the next. */
  const rings = (a, b, z0, z1, rows, fine) => {
    const l = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [t[1], -t[0]], h = (z1 - z0) / rows, count = round(l / h), w = l / count, T = 0.17;
    const bar = (s0, s1, lo, hi) => { const p = (s, o) => [a[0] + t[0] * s + n[0] * o, a[1] + t[1] * s + n[1] * o]; add([p(s0, 0.15), p(s1, 0.15), p(s1, 0.5), p(s0, 0.5)], +max(lo, z0).toFixed(2), +min(hi, z1).toFixed(2), RING); };
    for (let r = 0; r < rows; r++) for (let i = 0; i < count; i++) {
      const x = i * w, y = z0 + r * h; // The lower left corner of this ring's square.
      if (i) bar(x - T, x + T, y + h * 0.31, y + h * 0.69); bar(x + w * 0.31, x + w * 0.69, y + h - T, y + h + T); if (!r) bar(x + w * 0.31, x + w * 0.69, y, y + T * 2);
      for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = (v) => (p ? x + w - v * w : x + v * w), Z = (v) => (q ? y + h - v * h : y + v * h), piece = (u0, u1, v0, v1) => bar(min(X(u0), X(u1)), max(X(u0), X(u1)), min(Z(v0), Z(v1)), max(Z(v0), Z(v1)));
        if (fine) { piece(0.035, 0.09, 0.14, 0.32); piece(0.085, 0.32, 0.05, 0.12); } else piece(0.04, 0.32, 0.07, 0.15); }
    }
  };
  const faces = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]];
  for (const [f, z0, z1, rows] of [[faces(-28.4, -38.4, 33.2, 30), 9, 22, 2], [faces(-28.4, -22.6, 25.8, 30), 22, 42.6, 3], [faces(-13.2, -22.2, 25.4, 17.2), 42.6, 53, 2]]) f.forEach(([a, b], i) => rings(a, b, z0, z1, rows, i < 2));
  return { id: "w195934961", name: "Library of Birmingham", by: "jasoncartwright", facts: { height: { value: 60, source: SCAN, checked: "2026-12-27" } }, shapeSources: [SCAN, "https://commons.wikimedia.org/wiki/Category:Library_of_Birmingham"], notes: "Heights and outline are from the Environment Agency's 1 m laser scan of 2022, which shows the boxes hanging over the map's outline. The rings are drawn larger and fewer than they are, from blocks. Colors are estimated from open photos.", sections: out };
}

function bullring() {
  const at = mapper([52.4779, -1.8925], 0), out = [], add = (plan, base, top, wall, windows = "none", more = {}) => out.push({ outline: plan.map(at), ...(base ? { base: +base.toFixed(2) } : {}), top: +top.toFixed(2), wall, windows, ...more });
  const BLUE = "#26356e", SILVER = "#c3c7cb", RIM = "#b7bd3a", STONE = "#cdbfa6";
  // ---------- Selfridges: the widest line of the wall, from the north along Park Street to the church ----------
  const RAW = [[-31.2, 47.3, 34.8], [-21, 45.4, 35.6], [-11.4, 41.4, 36.2], [0, 37, 37], [10.4, 34.2, 37.6], [21.7, 31.8, 38], [29.8, 28.4, 38.2], [35.2, 23.8, 38.2], [38.3, 18.2, 38], [39.6, 11.2, 37.8], [39.3, 2.3, 37.6], [36.9, -4.1, 37.4], [31, -11.4, 37], [22.9, -20.3, 36.8], [14.1, -30.8, 36.6], [8.6, -40.4, 36.8], [4.5, -48.5, 37], [0.4, -55.6, 37], [-5, -60.6, 37], [-11.4, -62.2, 37], [-18.6, -61, 37], [-24.3, -57.8, 37], [-29.9, -52.2, 36.8], [-36.4, -48.7, 36.6], [-44.5, -45.9, 36], [-50, -44.3, 35.4]];
  // The same line in even steps, with a rounded corner instead of a bend at every spot.
  const smooth = (() => { let line = RAW; for (let k = 0; k < 2; k++) line = [line[0], ...line.slice(0, -1).flatMap((p, i) => { const q = line[i + 1]; return [p.map((v, j) => mix(v, q[j], 0.25)), p.map((v, j) => mix(v, q[j], 0.75))]; }), line.at(-1)]; return line; })();
  const total = smooth.slice(1).reduce((s, p, i) => s + hypot(p[0] - smooth[i][0], p[1] - smooth[i][1]), 0);
  /** The spot `s` meters along the wall, the way out from there, and the height of the rim. */
  const spot = (s) => { let left = min(max(s, 0), total - 1e-6); for (let i = 0; i + 1 < smooth.length; i++) { const a = smooth[i], b = smooth[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]); if (left <= l) { const f = left / l; return { p: [mix(a[0], b[0], f), mix(a[1], b[1], f)], n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], h: mix(a[2], b[2], f) }; } left -= l; } };
  /** How far the wall stands in from its widest line, by its height as a share of the rim: a foot, a waist and a round shoulder. */
  const inset = (f) => { const waist = 2.7 * Math.exp(-(((f - 0.42) / 0.2) ** 2)), shoulder = f > 0.8 ? 4.5 * (1 - Math.sqrt(max(0, 1 - ((f - 0.8) / 0.2) ** 2))) : 0; return waist + shoulder + 0.5; };
  const wall = (f, step = 5, extra = 0) => { const n = round(total / step); return Array.from({ length: n + 1 }, (_, i) => { const q = spot((i / n) * total), d = inset(f) + extra; return [q.p[0] - q.n[0] * d, q.p[1] - q.n[1] * d]; }); }, BACK = [[-46, -36], [-31.6, -18], [-31.6, 38]];
  const ROWS = 17, TOP = 36.9; // Rows of discs. The blue wall steps in and out with every second one.
  add([...wall(0.02, 6, 0.6), ...BACK], 0, 3.2, "#24272c", "none");
  for (let r = 1; r < 9; r++) { const f0 = (r * 2 - 1) / ROWS, f1 = min(1, (r * 2 + 1) / ROWS); add([...wall((f0 + f1) / 2, 6), ...BACK], f0 * TOP, r === 8 ? 35 : f1 * TOP, BLUE, "none", { roofColor: "#8f9398" }); }
  // The openings, each a rim of yellow-green around glass: where along the wall, its middle height, and half its width and height.
  const S = (x, y) => { let best = [1e9, 0]; for (let s = 0; s < total; s += 0.5) { const q = spot(s).p, d = hypot(q[0] - x, q[1] - y); if (d < best[0]) best = [d, s]; } return best[1]; };
  const HOLES = [[S(36.8, 21), 30.6, 2.4, 2.2], [S(39.5, 13), 21.4, 3.4, 3], [S(39, 6), 12, 6.6, 2.9], [S(39.4, 9), 2.6, 7, 3.4], [S(-36.4, -48.7), 14.6, 5.2, 3.6], [S(-47, -45.2), 14.2, 2.8, 3.2]];
  const inside = (s, z, grow) => HOLES.some(([c, m, a, b]) => ((s - c) / (a + grow)) ** 2 + ((z - m) / (b + grow)) ** 2 < 1);
  /** An upright plate on the wall. */
  const plate = (s, z0, z1, w, thick, color, windows = "none", from = -0.1) => { const f = min(1, max(0, (z0 + z1) / 2 / spot(s).h)), q = spot(s), d = inset(f), t = [-q.n[1], q.n[0]], p = (o, e) => [q.p[0] - q.n[0] * d + q.n[0] * e + t[0] * o, q.p[1] - q.n[1] * d + q.n[1] * e + t[1] * o]; add([p(-w / 2, from), p(w / 2, from), p(w / 2, from + thick), p(-w / 2, from + thick)], max(z0, 0.02), z1, color, windows); };
  for (const [c, m, a, b] of HOLES) { const n = max(4, round(a * 1.1)); for (let i = 0; i < n; i++) { const s = mix(-a, a, (i + 0.5) / n), h = b * Math.sqrt(1 - (s / a) ** 2), w = (2 * a) / n + 0.15; plate(c + s, m - h, m + h, w, 1, "#55666b", "glass", -0.4); for (const k of [-1, 1]) { const z = m + k * (h + 0.3); if (z > 0.6) plate(c + s, z - 0.35, z + 0.35, w, 1.3, RIM, "none", -0.5); } } }
  // The discs. Every second row is shifted by half a step.
  const each = 2.15, count = round(total / each);
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < count; i++) { const s = ((i + (r % 2 ? 0.75 : 0.25)) / count) * total, H = spot(s).h, z = 3.6 + ((r + 0.4) / ROWS) * (H - 3.6); if (inside(s, z, 0.9)) continue; plate(s, z - 0.78, z + 0.78, 1.62, 0.75, SILVER); }
  // The rounded rim on top, in silver.
  for (const [f, z0, z1] of [[0.93, 34.9, 35.9], [0.965, 35.9, 36.6]]) { const o = wall(f, 5), i = wall(f, 5, 7).reverse(); add([...o, ...i], z0, z1, "#b4b8bd", "none", { roofColor: "#b9bdc1" }); }
  // ---------- The rest of the Bullring's eastern half, in plain pale stone ----------
  const rest = [[-31, 48], [-59.7, 58], [-80.2, 64], [-90.6, 66.4], [-118, 55], [-125.4, 49], [-119.6, 37], [-107.8, 32.8], [-111.2, 23], [-127.6, 27.5], [-142.4, 31.4], [-141, 25], [-116.6, -6], [-104.6, -17], [-94.6, -30], [-79.6, -39.6], [-69.6, -41.8], [-50, -44], [-46, -36], [-31.6, -18]];
  add(rest, 0, 31, STONE, "bands", { roofColor: "#b9b5aa" });
  add([[-31.6, -14], [-31.6, 14], [-96, 14], [-98, -8]], 31, 32.4, "#8fa3ab", "glass", { roofColor: "#9fb0b6" }); add([[-141, 30.6], [-111.6, 22.6], [-108, 4], [-122, 4]], 31, 36, STONE, "none");
  // The raised walk past the shops, on the side of the church.
  add([[-152.2, 27.3], [-126.2, -1.2], [-116.7, -12.7], [-95.7, -35.2], [-89.7, -40.7], [-81.7, -45.2], [-76.7, -46.7], [-52, -46.7], [-50, -44], [-69.6, -41.8], [-79.6, -39.6], [-94.6, -30], [-104.6, -17], [-116.6, -6], [-141, 25]], 0, 11.9, "#7f8f94", "glass", { roofColor: "#a5988a" });
  add([[-52, -46.7], [-42.2, -50.2], [-30.7, -59.7], [-22.7, -63.2], [-22, -58.6], [-29, -52], [-36.4, -48], [-50, -43.6]], 11.2, 12, "#2f4aa0", "none", { roofColor: "#a5988a" });
  return { id: "w17273169", name: "Selfridges Birmingham", by: "jasoncartwright", facts: { height: { value: 37, source: SCAN, checked: "2026-12-27" } }, shapeSources: [SCAN, "https://commons.wikimedia.org/wiki/Category:Selfridges,_Birmingham"], notes: "The store is the eastern end of this half of the Bullring shopping center, which the map draws as one building. Height and outline are from the Environment Agency's 1 m laser scan of 2022. The waist of the wall, the openings and the colors are estimated from open photos, and the 15,000 discs are drawn larger and fewer than they are.", sections: out };
}

/** Towers that the map or the builder gets wrong: finished after the laser scan, changed since, or drawn at the height of their podium. Outlines are in meters around `at`. */
function towers() {
  const LIST = "https://en.wikipedia.org/wiki/List_of_tallest_buildings_and_structures_in_the_Birmingham_metropolitan_area", OSM = "https://www.openstreetmap.org/way/", SCANNED = "Heights are from the Environment Agency's 1 m laser scan of 2022";
  const one = (id, name, at, [height, source], notes, list) => { const to = mapper(at, 0); return { id, name, by: "jasoncartwright", facts: { height: { value: height, source, checked: "2026-12-27" } }, shapeSources: [SCAN, OSM + id.slice(1)], notes, sections: list.map(([plan, base, top, wall, windows, more]) => ({ outline: plan.map(to), ...(base ? { base } : {}), top, wall, windows, ...more })) }; };
  const dish = (r, n = 20) => Array.from({ length: n }, (_, i) => [-0.8 + r * cos((i / n) * 2 * PI), -1.9 + r * sin((i / n) * 2 * PI)]), PALE = "#d9d6cd", DECK = "#8c8f92";
  return [
    one("w29997398", "BT Tower", [52.48357, -1.90426], [140, LIST], "The tower was 152 m tall until its old aerials came off in 2020. Its outline is from OpenStreetMap. The heights of its galleries are estimated from the same map, scaled to the new top.", [
      [[[7.2, 8.6], [9.2, 10.6], [-0.8, 19.6], [-20.8, -2.9], [1.2, -21.9], [18.2, -0.9]], 0, 5, "#a08f7c", "bands"],
      [[[-3.3, 5.1], [-8.3, -0.9], [-6.3, -2.4], [-7.8, -4.4], [-1.8, -9.4], [-0.3, -7.4], [1.7, -8.9], [6.2, -2.9], [4.7, -1.4], [6.2, 0.1], [0.2, 5.1], [-1.3, 3.6]], 0, 104, PALE, "separate"],
      [[[-7.8, -4.4], [-1.8, -9.4], [0.2, -10.9], [6.2, -2.9], [8.2, -1.4], [6.2, 0.1], [0.2, 5.1], [-1.8, 7.1], [-3.3, 5.1], [-8.3, -0.9], [-9.8, -2.9]], 104, 106, PALE, "none", { roofColor: DECK }],
      [dish(5.2), 106, 137, "#c9c7c0", "none", { roofColor: DECK }], ...[109, 113.5, 118, 122.5, 127, 131.5].map((z) => [dish(7), z, z + 0.7, PALE, "none", { roofColor: DECK }]), [dish(5.8), 136, 137.5, PALE, "none", { roofColor: DECK }], [dish(1.4, 8), 137.5, 140, DECK, "none"]]),
    one("w983897631", "The Mercian", [52.47556, -1.91311], [132, LIST], `${SCANNED}, which shows the tower beside its outline on the map. Colors are estimated.`, [
      [[[-27.7, 8.8], [12.8, -23.7], [24.8, -9.2], [-15.7, 23.3]], 0, 12, "#6f6a64", "glass"], [[[-19, 12.5], [19, -17.5], [29.5, -4], [-8.8, 28.6]], 12, 127, "#9a8d7e", "separate", { roofColor: DECK }], [[[-15, 14], [18, -12], [24, -4.5], [-9, 22]], 127, 132, "#7d746a", "none"]]),
    one("w1317573707", "Cortland Broad Street", [52.47435, -1.91661], [111, LIST], "Finished after the laser scan of 2022, so only the outline and the full height are known. Colors are estimated.", [[[[-14.9, -21.5], [24.6, 7.5], [14.6, 21], [-24.9, -8]], 0, 108, "#8b7f74", "separate"], [[[-9, -15], [18.5, 5], [12, 14], [-15.8, -6]], 108, 111, "#6d675f", "none"]]),
    one("w957857949", "Snow Hill Wharf", [52.48653, -1.89814], [68.5, SCAN], `${SCANNED}, which shows the tallest block beside its outline on the map. Colors are estimated.`, [
      [[[31.2, 20.1], [23.7, 15.1], [18.7, 19.6], [11.7, 29.1], [-10.3, 12.1], [-1.8, 1.6], [1.7, -5.4], [-14.8, -16.9], [-15.3, -23.4], [-39.8, 5.1], [-53.8, -4.4], [-49.3, -17.9], [-31.3, -42.4], [-12.3, -28.9], [2.7, -17.4], [17.2, -7.4], [38.7, 9.6]], 0, 7, "#7b5a49", "separate"],
      [[[-18.8, -18.9], [-35.8, 1.1], [-50.8, -11.9], [-33.8, -31.9]], 7, 28, "#9c5a43", "separate"], [[[36.2, 12.6], [30.7, 18.6], [-5.3, -12.4], [-0.3, -18.4]], 7, 31, "#9c5a43", "separate"], [[[20.2, 9.6], [13.7, 17.1], [0.2, 5.6], [6.7, -1.9]], 7, 31.5, "#9c5a43", "separate"], [[[-18.7, 23], [1.3, 39.4], [12, 22.5], [-5, 9]], 0, 65, "#8c5141", "separate"], [[[-16.2, 23], [1, 37], [9.8, 22.6], [-5, 11.2]], 65, 68.5, "#6a5a52", "none"]]),
    one("w1421203942", "Premier Inn Birmingham City Centre (Exchange Square)", [52.48188, -1.892], [75.8, SCAN], `${SCANNED}, which shows the tower beside its outline on the map. Colors are estimated.`, [
      [[[27.9, 13.8], [14.9, 23.3], [-6.1, 1.8], [-13.1, 8.3], [-28.1, -0.7], [-18.1, -12.2], [-0.6, -17.2]], 0, 5, "#7c7f82", "glass"], [[[4, -7], [26, 13], [15, 19.5], [-2, 2]], 5, 50, "#b9b4aa", "separate"], [[[-14.5, -7.5], [-4, 3.8], [17.3, -12.3], [9.5, -21.3]], 0, 73, "#a39c90", "separate"], [[[-9, -7], [-3, -0.5], [11, -11.5], [6.5, -16.5]], 73, 75.8, "#77736b", "none"]]),
    one("w48961220", "University College Birmingham", [52.48163, -1.90608], [47.9, SCAN], `${SCANNED}. Colors are estimated.`, [[[[37.6, 27.6], [18.1, 44.6], [-28.9, -11.4], [-31.4, -17.4], [-12.4, -33.4], [11.1, -4.9], [4.1, 0.6], [10.1, 7.6], [16.6, 2.1]], 0, 28, "#b9b2a4", "bands"], [[[31, 26], [15, 39], [-12, 7], [4, -6]], 28, 45.5, "#b9b2a4", "bands"], [[[18, 22], [9, 29], [-2, 15], [7, 8]], 45.5, 47.9, "#7a786f", "none"]]),
  ];
}

/** The two big blocks beside Selfridges: the station of 2015 under its skin of polished steel, and the western half of the Bullring. Plain shapes on their outlines from the map, in meters around `at`. */
function centre() {
  const make = (id, name, at, height, photos, notes, list) => { const to = mapper(at, 0); return { id, name, by: "jasoncartwright", facts: { height: { value: height, source: SCAN, checked: "2026-12-27" } }, shapeSources: [SCAN, photos], notes, sections: list.map(([plan, base, top, wall, windows, more]) => ({ outline: plan.map(to), ...(base ? { base } : {}), top, wall, windows, ...more })) }; };
  const smaller = (plan, by) => plan.map(([x, y]) => { const l = Math.hypot(x, y); return [x * (1 - by / l), y * (1 - by / l)]; }), oval = ([x, y], a, b, turn, n = 24) => Array.from({ length: n }, (_, i) => { const p = a * cos((i / n) * 2 * PI), q = b * sin((i / n) * 2 * PI), t = (turn * PI) / 180; return [x + p * cos(t) - q * sin(t), y + p * sin(t) + q * cos(t)]; });
  const STEEL = "#bcc2c7", ROOF = "#a3a8ab", station = [[-33.3, -72.7], [-14.8, -76.7], [2.7, -78.2], [15.2, -75.7], [26.7, -72.2], [53.2, -67.2], [63.7, -62.7], [70.7, -56.7], [72.2, -53.7], [73.7, -48.7], [76.7, -36.7], [75.7, -31.2], [72.7, -26.7], [69.7, -25.2], [66.7, -25.7], [68.7, -13.7], [75.2, 14.8], [75.7, 24.8], [78.2, 39.3], [79.7, 52.8], [79.8, 54.6], [79, 55.3], [67.8, 61.5], [38.7, 73.3], [31.7, 72.8], [28.7, 73.3], [29.2, 75.3], [-67.8, 89.3], [-71.3, 89.3], [-74.3, 87.8], [-75.8, 86.3], [-76.3, 80.8], [-85.3, 32.3], [-74.3, 30.3], [-77.8, 8.8], [-88.8, 11.3], [-96.8, -29.7], [-55.3, -31.2], [-50.3, -36.2], [-44.3, -39.7], [-29.3, -44.2]];
  const eye = ([x, y], turn, w, z0, z1) => [0, 1, 2, 3, 4, 5, 6].map((i) => { const a = -1 + (2 * i + 1) / 7, h = ((z1 - z0) / 2) * Math.sqrt(1 - a * a), t = (turn * PI) / 180, q = (s, o) => [x + s * cos(t) - o * sin(t), y + s * sin(t) + o * cos(t)], m = (a * w) / 2; return [[q(m - w / 14, -0.6), q(m + w / 14, -0.6), q(m + w / 14, 0.6), q(m - w / 14, 0.6)], (z0 + z1) / 2 - h, (z0 + z1) / 2 + h, "#6f7fb4", "lit"]; });
  const PALE = "#cfc8b8", west = [[-64.8, -71.5], [48.7, -57], [100.2, -49.5], [98.2, -38.5], [92.2, -29], [72.7, -30], [66.7, -27], [61.7, -23.5], [58.7, -17], [57.7, -10.5], [57.7, -4.5], [61.7, 5], [70.2, 12.5], [79.2, 19], [81.7, 24.5], [80.7, 33.5], [76.7, 44], [67.7, 60.5], [55.7, 77], [34.7, 108], [28.7, 104], [20.2, 92], [11.7, 92], [5.7, 93], [11.2, 113], [-23.8, 100.5], [-29.3, 71.5], [-41.8, 67.5], [-49.8, 59], [-49.8, 54.5], [-56.3, 34], [-56.8, 26], [-60.3, 10.5], [-74.3, -63.5], [-76.3, -64], [-79.3, -66], [-81.3, -69.5], [-81.3, -72.5], [-80.3, -75.5], [-78.3, -77.5], [-75.8, -79], [-71.8, -79], [-69.3, -78], [-66.3, -74.5]];
  return [
    make("w371625591", "Birmingham New Street", [52.477792, -1.8986406], 22, "https://commons.wikimedia.org/wiki/Category:Birmingham_New_Street_railway_station", "Heights are from the Environment Agency's 1 m laser scan of 2022, and the outline is that of the station and its shops on the map. The waves in the steel are left out, and the colors, the big screens and the bulge of the walls are estimated from open photos.", [
      [smaller(station, 1.5), 0, 6, "#56636a", "glass", { roofColor: ROOF }], [station, 6, 15, STEEL, "none", { roofColor: STEEL }], [smaller(station, 1.2), 15, 19, "#c6cbcf", "none", { roofColor: "#c6cbcf" }], [smaller(station, 3.2), 19, 22, "#d0d4d7", "none", { roofColor: ROOF }],
      ...eye([76.4, -42], 76, 17, 8, 15.5), ...eye([-55, 87.6], -8, 15, 8, 15), ...eye([-91.5, -8], 79, 15, 8, 15)]),
    make("r5536524", "Grand Central", [52.477792, -1.8986406], 32, "https://commons.wikimedia.org/wiki/Category:Birmingham_New_Street_railway_station", "The shops above the station. Only the glazed roof over the middle is drawn here, because the map has the walls in the building of the station. Its height is from the Environment Agency's 1 m laser scan of 2022, and its shape is estimated.", [
      ...[[-15, 18], [-18, -7], [-22, -32]].map((c) => [oval(c, 22, 14.5, -9), 21, 32, "#dfe5e8", "none", { roof: "dome", roofHeight: 10, roofColor: "#e6ebee" }])]),
    make("w142149393", "Bull Ring", [52.4771349, -1.8953736], 28, "https://commons.wikimedia.org/wiki/Category:Selfridges,_Birmingham", "The western half of the Bullring shopping center. Outline from OpenStreetMap, and heights from the Environment Agency's 1 m laser scan of 2022. The fronts and colors are estimated.", [
      [smaller(west, 0.8), 0, 5.5, "#6d7a80", "glass", { roofColor: "#b9b5aa" }], [west, 5.5, 25, PALE, "bands", { roofColor: "#b9b5aa" }],
      [[[-1.4, 84.6], [12.6, 84.6], [4.6, 26.6], [-10.4, 26.6]], 25, 28, "#8fa3ab", "glass", { roofColor: "#9fb0b6" }], [[[-10.4, 21.6], [4.6, 9.6], [70.6, 40.6], [64.6, 53.6]], 25, 28, "#8fa3ab", "glass", { roofColor: "#9fb0b6" }]]),
  ];
}

const place = process.argv[2];
mkdirSync(join(place, "buildings"), { recursive: true });
for (const b of [library(), bullring(), ...towers(), ...centre()]) { writeFileSync(join(place, "buildings", `${b.id}.json`), `${JSON.stringify({ ...b, sections: undefined }, null, 2).replace(/\n}$/, "")},\n  "sections": [\n${b.sections.map((s) => `    ${JSON.stringify(s)}`).join(",\n")}\n  ]\n}\n`); console.log(b.name, b.sections.length, "sections"); }
