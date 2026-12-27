// Cut the stream before drawing it. Repeat with --from an older scene.json. --dry writes nothing.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { footing, groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { pairs } from "../../../packages/opencities/src/engine/facades.ts";
import { fingerprint } from "../../../packages/opencities/src/engine/road-facts.ts";
import { atX, bed, bridges, carries, folder, json, models, onStream, prepare, put, reaches, sections, spot, street, stretches, wall, water, walkway } from "./cheonggyecheon-line.mjs";

const { min, max, abs, floor, round, ceil, hypot } = Math;
let scene = json("scene.json");
const facts = json("road-facts.json"), from = process.argv.indexOf("--from");
const original = from >= 0 ? JSON.parse(readFileSync(process.argv[from + 1], "utf8")) : json("scene.json");
scene.hills = original.hills;
if (scene.hills.fine) throw new Error("Already cut. Use --from with the original scene.json.");
if (facts.fits !== fingerprint(scene)) throw new Error("Road facts do not match this scene.");
const { half, low, across } = scene.hills, n = 16, small = 2 * half / ((across - 1) * n);
const point = (i, j) => [i * small - half, half - j * small], key = (i, j) => j * across * n + i;
const dm = (v) => round((v - low) * 10), fade = (d) => { const u = min(1, max(0, (d - 12) / 48)); return 1 - u * u * (3 - 2 * u); };
const old = groundOf(scene.hills), lifted = new Set();
function height(i, j) {
  const [x, y] = point(i, j), v = old(x, -y) + low, here = onStream([x, y]);
  if (!here) return dm(v);
  const [s, t] = here, behind = max(t - wall(s, 1), wall(s, -1) - t);
  const beyond = min(...stretches.map(({ from, to }) => max(from - s, s - to)));
  return dm(v + (street(s) - v) * fade(behind) * fade(beyond));
}

// Two convex shapes overlap unless an edge of either separates them.
function separate(a, b) {
  return a.some(([x, y], i) => {
    const [u, v] = a[(i + 1) % a.length];
    return b.every(([e, f]) => (u - x) * (f - y) < (v - y) * (e - x));
  });
}
const dipped = new Set(), chosen = new Set();
function lower(triangle, strip) {
  const p = triangle.map(([i, j]) => point(i, j));
  if (separate(p, strip) || separate(strip, p)) return;
  for (const [i, j] of triangle) {
    dipped.add(key(i, j));
    // A lowered corner on an ordinary side would be straightened out by finerOf.
    for (const x of [i - 1, i]) for (const y of [j - 1, j]) chosen.add(floor(y / n) * across + floor(x / n));
  }
}
const edge = (s, side) => spot(s, wall(s, side));
for (const stretch of reaches) {
  for (const [a, b] of sections(stretch)) {
    const strip = [edge(a, -1), edge(b, -1), edge(b, 1), edge(a, 1)];
    const xs = strip.map(([x]) => (x + half) / small), ys = strip.map(([, y]) => (half - y) / small);
    for (let i = floor(min(...xs)); i <= max(...xs); i++) for (let j = floor(min(...ys)); j <= max(...ys); j++) {
      const nw = [i, j], ne = [i + 1, j], sw = [i, j + 1], se = [i + 1, j + 1];
      lower([nw, sw, ne], strip);
      lower([se, ne, sw], strip);
    }
  }
}
function up(i, j) {
  if (!dipped.has(key(i, j))) return height(i, j);
  const [s, t] = onStream(point(i, j));
  // streetsOf spans 3 m between samples. Its sidewalk triangles can cut the corner
  // of the ramp even where the terrain is hidden. Recess the footing under the wall.
  const behind = abs(t) - abs(wall(s, t));
  return dm(bed(s) - (behind > -2 ? 1 : 0));
}
const changes = (list) => list.map((v, i) => v - (i ? list[i - 1] : 0));
const squares = [...chosen].sort((a, b) => a - b), fine = [];
for (const k of squares) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) fine.push(up(k % across * n + i, floor(k / across) * n + j));
const coarse = scene.hills.steps.map((_, k) => up(k % across * n, floor(k / across) * n));
scene.hills = { ...scene.hills, steps: changes(coarse), fine: { across: n, squares: changes(squares), steps: changes(fine) } };
const drawn = groundOf(scene.hills), ground = ([x, y]) => drawn(x, -y) + low;
let looked = 0, worst = 0, clear = Infinity;
for (const { from, to } of stretches) {
  for (let i = 0; i <= ceil((to - from) * 2); i++) {
    const s = min(to, from + i / 2), a = wall(s, -1), b = wall(s, 1);
    for (let j = 0; j <= ceil((b - a) * 2); j++) {
      const t = min(b, a + j / 2), y = ground(spot(s, t)), bank = abs(t) > abs(wall(s, t)) - 4.5;
      if (!bank) worst = max(worst, abs(y - bed(s)));
      clear = min(clear, (bank ? walkway(s) : water(s)) - y);
      looked++;
    }
  }
}
console.log(`${squares.length} fine squares. ${looked} channel samples at 0.5 m: bed error at most ${worst.toFixed(3)} m, clearance at least ${clear.toFixed(3)} m.`);
if (worst > 0.06 || clear < 0.25) throw new Error("Ground breaks through the channel.");

// Follow each carriageway out past both abutments, including the part hidden by the paving.
function end(a, b, behind) {
  const dx = a[0] - b[0], dy = a[1] - b[1], length = hypot(dx, dy);
  for (let d = 0; d <= 10; d += 0.25) {
    const p = [a[0] + d * dx / length, a[1] + d * dy / length].map((v) => round(2 * v) / 2);
    const [s, t] = onStream(p);
    if (abs(t) - abs(wall(s, t)) >= behind - 0.2 && abs(ground(p) - street(s)) < 0.05) return p;
  }
  throw new Error(`No level approach near ${a}`);
}
function raise(bridge) {
  const { line, from, to } = bridge, middle = (from + to) / 2;
  const crosses = (a, b) => {
    const p = onStream(a), q = onStream(b);
    return p && q && p[0] > from && p[0] < to && q[0] > from && q[0] < to && p[1] * q[1] < -50;
  };
  const rows = [];
  original.roads.forEach(([width, x, y, u, v, ...rest], index) => {
    const a = [x / 2, y / 2], b = [u / 2, v / 2];
    if (rest.length || !crosses(a, b)) return;
    lifted.add(index);
    const i = scene.roads.findIndex((r) => r.length === 5 && r[1] === x && r[2] === y && r[3] === u && r[4] === v);
    rows.push({ i, width, a, b });
  });
  const existing = scene.decks.flatMap(([, x, y, , u, v, , ...rest], i) => !rest.length && crosses([x / 2, y / 2], [u / 2, v / 2]) ? [i] : []);
  if (existing.length && !rows.length) return existing.map((i) => scene.decks[i]);
  if (rows.some((r) => r.i < 0) && existing.length !== rows.length + 2) throw new Error(`Missing roads at bridge ${bridge.id}.`);
  if (bridge.id === 1572334169 && rows.length !== 2) throw new Error("Check both roads over Gwanggyo.");
  const moved = rows.map(({ i }) => i).filter((i) => i >= 0), added = [];
  function deck(width, a, b, i) {
    const walk = i === undefined, index = existing[added.length] ?? scene.decks.length, behind = walk ? 5 : 6.5;
    const at = ([x, y]) => {
      const y0 = ground([x, y]), height = min(y0 + 0.045, max(y0 - 0.045, street(middle) + (walk ? 0.025 : 0)));
      return [round(x * 2), round(y * 2), round(200 * (height - low)) / 100];
    };
    const deck = [width, ...at(end(a, b, behind)), ...at(end(b, a, behind))];
    const replace = index < scene.decks.length;
    scene.decks[index] = deck;
    added.push(deck);
    if (replace) return;
    scene.deckColors.push(walk ? "#d2c8b7" : "");
    // deckColors paints the sides. "walk" paves the top too, and keeps cars off it.
    if (walk) (scene.deckPaths ??= {})[index] = "walk";
    else if (scene.oneWay.roads.includes(i)) scene.oneWay.decks.push(index);
    for (const k of ["name", "kind"]) facts.decks[k].push(walk ? 0 : facts.roads[k][i]);
  }
  // Some mapped areas farther downstream have no through street of their own.
  if (!rows.length) {
    deck(ceil(to - from), spot(middle, wall(middle, -1)), spot(middle, wall(middle, 1)));
    return added;
  }
  for (const { width, a, b, i } of rows) deck(width, a, b, i);
  const keep = (_, i) => !moved.includes(i);
  scene.roads = scene.roads.filter(keep);
  scene.oneWay.roads = scene.oneWay.roads.filter((i) => !moved.includes(i)).map((i) => i - moved.filter((j) => j < i).length);
  for (const k of ["name", "kind"]) facts.roads[k] = facts.roads[k].filter(keep);
  // Split the space from each outside lane to the mapped edge down the middle.
  for (const side of [-1, 1]) {
    const ordered = (list) => list.sort((a, b) => side * (onStream(b)[0] - onStream(a)[0]));
    const ends = [-1, 1].map((bank) => {
      const onSide = (p) => onStream(p)[1] * bank > 0;
      const outer = ordered(line.filter(onSide))[0], lane = ordered(rows.flatMap(({ a, b }) => [a, b]).filter(onSide))[0];
      const half = rows.find(({ a, b }) => a === lane || b === lane).width / 2 + 0.8;
      const distance = hypot(outer[0] - lane[0], outer[1] - lane[1]);
      return { width: distance - half, at: outer.map((v, j) => v + (lane[j] - v) * (distance - half) / (2 * distance)) };
    });
    deck(ceil(max(...ends.map((e) => e.width)) + 0.5), ends[0].at, ends[1].at);
  }
  return added;
}
// The old carriageway ends and the inside traffic lanes otherwise follow the cut down to the bed.
// Keep the junctions and road order. Stop the approaches on the decks, off the ramp.
function approaches() {
  const moves = [
    [[-368, -638], [-368, -644.5]], [[-380, -636.5], [-379.5, -643.5]],
    [[-378.5, -613.5], [-376, -606.5]], [[-366, -615], [-365.5, -606]],
    [[-448.5, -635], [-448.5, -639]], [[-394.5, -639.5], [-394.5, -644]],
    [[-354.5, -646], [-354.5, -646.5]], [[-312, -655], [-312, -656.5]],
    [[-330, -613], [-330, -609.5]],
  ];
  const positions = new Map(moves.map(([p, q]) => [p.join(), q]));
  for (const r of scene.roads) for (let i = 1; i < r.length; i += 2) {
    // One more bend keeps the north lane on solid ground at the east end.
    if (r[i] === -531 && r[i + 1] === -1257 && r[i + 2] === -660) r.splice(i + 2, 0, -603, -1230);
    const p = positions.get(`${r[i] / 2},${r[i + 1] / 2}`);
    if (p) [r[i], r[i + 1]] = p.map((v) => v * 2);
  }
}
for (const bridge of bridges) if (stretches.some((r) => carries(r, bridge))) {
  const decks = raise(bridge);
  if (bridge.id === 1572334169) approaches();
  const error = max(...decks.flatMap((d) => [1, d.length - 3].map((j) => abs(drawn(d[j] / 2, -d[j + 1] / 2) - d[j + 2] / 2))));
  console.log(`Bridge ${bridge.id}: ${decks.length} decks, ends within ${(error * 100).toFixed(1)} cm of ground.`);
  if (error > 0.05) throw new Error("A bridge end misses the street.");
}
facts.fits = fingerprint(scene);
for (const name of readdirSync(folder + "models").sort()) if (name.endsWith(".json") && !name.startsWith("cheonggyecheon-")) scene = put(scene, json(`models/${name}`));

// Compare the feet, not the roofs. The viewer starts the walls at the lowest corner of each ring.
const changesAt = [];
function compare(kind, id, x, y, before = old(x, -y) + low, after = ground([x, y])) {
  if (abs(before - after) <= 0.15) return;
  // Shortening a road at the bridge also shifts its later lamps, beyond the survey strip.
  const q = onStream([x, y]), level = street(q ? q[0] : atX(x));
  changesAt.push([kind, id, round(x), round(y), (before - level).toFixed(2), (after - level).toFixed(2), q ? (abs(q[1]) - abs(wall(...q))).toFixed(1) : "off-stream"]);
}
for (const [kind, list, start] of [["building", scene.buildings, 2], ["part", scene.parts, 10], ["pier", scene.piers, 0]]) {
  list.forEach((row, i) => {
    const ring = pairs(row.slice(start)), before = footing(old, ring).foot, after = footing(drawn, ring).foot;
    if (abs(before - after) <= 0.15) return;
    const p = ring.find((p) => drawn(p.x, -p.y) === after);
    compare(kind, (start === 2 ? row[0] : row[9]) || i, p.x, p.y, before + low, after + low);
  });
}
for (const m of original.models) if (!m.name?.startsWith("cheonggyecheon-")) {
  const next = scene.models.find((q) => q.name === m.name && q.id === m.id);
  if (next) compare("model", m.name ?? m.id, m.corners[0] / 10, m.corners[2] / 10, low + m.foot / 10, low + next.foot / 10);
}
const trees = readFileSync(folder + "trees.bin");
for (let i = 0; i < trees.length; i += 6) compare("tree", i / 6, trees.readInt16LE(i) / 2, trees.readInt16LE(i + 2) / 2);
scene.posts.forEach(([x, y], i) => compare("post", i, x / 2, y / 2));
// build.ts alternates lamps along a street. posts.ts puts each base 1.5 m past its bulb.
function lamps([width, ...line]) {
  const points = [];
  let next = 20, side = 1;
  for (let j = 0; j + 3 < line.length; j += 2) {
    const [x, y, a, b] = line.slice(j, j + 4).map((v) => v / 2), length = hypot(a - x, b - y);
    for (; next < length; next += width >= 11 ? 26 : 38) {
      const off = side * (width / 2 + 1.5);
      points.push([x + ((a - x) * next - (b - y) * off) / length, y + ((b - y) * next + (a - x) * off) / length]);
      side = -side;
    }
    next -= length;
  }
  return points;
}
const previous = original.roads.filter((_, i) => !lifted.has(i));
scene.roads.forEach((r, i) => {
  const was = lamps(previous[i]);
  lamps(r).forEach(([x, y], j) => {
    if (was[j]) compare("lamp", `${i}:${j}`, x, y, old(was[j][0], -was[j][1]) + low);
  });
});
console.log("Footing changes > 0.15 m; old and new above street, setback behind wall (m). Lamp sites include those hidden by solids.");
console.log(["kind id east north old new setback", ...changesAt.map((r) => r.join(" "))].join("\n"));
if (!process.argv.includes("--dry")) {
  prepare(scene);
  for (const { id } of models) if (existsSync(`${folder}models/${id}.json`)) scene = put(scene, json(`models/${id}.json`));
  writeFileSync(folder + "scene.json", JSON.stringify(scene));
  writeFileSync(folder + "road-facts.json", `${JSON.stringify(facts)}\n`);
}
