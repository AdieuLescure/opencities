// The two walls of Cheonggyecheon in Seoul, from OpenStreetMap. Run once before cutting the ground:
// node site/scripts/art/cheonggyecheon-line.mjs --read .cache/Seoul.osm.pbf
// s runs downstream, t to the left (north). Heights are meters above the sea.
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { readExtract } from "../../../packages/opencities/src/builder/extract.mjs";
import { addToScene } from "../../../packages/opencities/src/builder/landmark.mjs";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { along, mix } from "./tools.mjs";

const { abs, min, max, round, floor, hypot, sin, PI } = Math, STEP = 4;
export const folder = new URL("../../../places/kr/seoul/", import.meta.url).pathname;
export const json = (name) => JSON.parse(readFileSync(folder + name, "utf8"));
export const { center } = json("place.json");
const file = new URL("cheonggyecheon.json", import.meta.url), ky = 111320, kx = ky * Math.cos(center[0] * Math.PI / 180);
const cm = (v) => round(v * 100) / 100, flat = ({ lat, lon }) => [cm((lon - center[1]) * kx), cm((lat - center[0]) * ky)];
export const degrees = ([x, y]) => [center[0] + y / ky, center[1] + x / kx].map((v) => round(v * 1e8) / 1e8);
const mean = (list) => list.reduce((n, v) => n + v, 0) / list.length;
const smooth = (line, radius) => line.map((_, i) => mean(line.slice(max(0, i - radius), i + radius + 1)));

function survey(path) {
  const { reach } = json("scene.json"), [south, west] = degrees([-reach, -reach]), [north, east] = degrees([reach, reach]);
  const [found] = readExtract(path, [[`way["barrier"="retaining_wall"]`, `way["waterway"="river"]`, `relation["natural"="water"]`,
    `way["highway"="footway"]["layer"="-1"]`, `way["highway"="steps"]`, `way["ford"="stepping_stones"]`, `way["man_made"="bridge"]`]], [south, west, north, east]);
  const way = (id) => found.find((w) => w.id === id), points = (w) => w.geometry.map(flat);
  const banks = [769719698, 1389696659], [left, right] = banks.map((id) => points(way(id)));
  right.reverse();
  // Both walls run east. Start with their midpoint at each easting, soften the bends, then measure along the line.
  const a = max(left[0][0], right[0][0]), b = min(left.at(-1)[0], right.at(-1)[0]), middle = [];
  for (let x = a; x <= b; x++) middle.push((along(left, x) + along(right, x)) / 2);
  const northings = smooth(smooth(middle, 12), 8), distances = [0], axis = [];
  for (let i = 1; i < northings.length; i++) distances.push(distances[i - 1] + hypot(1, northings[i] - northings[i - 1]));
  for (let s = 0, i = 1; s <= distances.at(-1); s += STEP) {
    while (distances[i] < s) i++;
    const u = (s - distances[i - 1]) / (distances[i] - distances[i - 1]);
    axis.push([a + i - 1 + u, mix(northings[i - 1], northings[i], u)].map((v) => round(v * 1000) / 1000));
  }
  const river = way(10718843), outline = river.members.filter((m) => m.role === "outer").map((m) => ({ id: m.ref, line: points(m) }));
  const top = (x) => along(left, x), bottom = (x) => along(right, x);
  const beside = (line, margin) => line.some(([x, y]) => x >= a && x <= reach && y >= bottom(x) - margin && y <= top(x) + margin);
  const ways = (test, margin) => found.filter((w) => w.geometry && test(w.tags)).map((w) => ({ id: w.id, line: points(w) })).filter((w) => beside(w.line, margin));
  const centerline = ways((t) => t.waterway && t.name === river.tags.name, 5);
  for (const w of centerline) w.line = w.line.filter(([x], i) => !i || w.line[i - 1][0] < reach);
  return { banks, left, right, river: river.id, outline, centerline,
    footways: ways((t) => t.highway === "footway" && t.layer === "-1", 1), stairs: ways((t) => t.highway === "steps", 3),
    stones: ways((t) => t.ford === "stepping_stones", 0), bridges: ways((t) => t.man_made === "bridge", 8), axis };
}

const read = process.argv.indexOf("--read"), old = existsSync(file) && JSON.parse(readFileSync(file, "utf8"));
export const D = read < 0 ? old : survey(process.argv[read + 1]);
export const { axis } = D, LONG = (axis.length - 1) * STEP;
const direction = axis.map((_, i) => {
  const [x, y] = axis[max(0, i - 1)], [a, b] = axis[min(axis.length - 1, i + 1)], length = hypot(a - x, b - y);
  return [(a - x) / length, (b - y) / length];
});
const index = (s) => min(axis.length - 2, max(0, floor(s / STEP)));
const between = (list, s, i = index(s)) => mix(list[i], list[i + 1], max(0, min(1, s / STEP - i)));
export function spot(s, t = 0) {
  const i = index(s), u = max(0, min(1, s / STEP - i)), over = s - (i + u) * STEP;
  const [x, y] = axis[i], [a, b] = axis[i + 1], [c, d] = direction[i], [e, f] = direction[i + 1];
  const dx = mix(c, e, u), dy = mix(d, f, u), l = hypot(dx, dy);
  return [mix(x, a, u) + (over * dx - t * dy) / l, mix(y, b, u) + (over * dy + t * dx) / l];
}

// The line is nearly east-west. Start at the same easting, then correct along the tangent.
export function atX(x) {
  let a = 0, b = axis.length - 1;
  while (b - a > 1) { const i = (a + b) >> 1; if (axis[i][0] < x) a = i; else b = i; }
  return STEP * (a + (x - axis[a][0]) / (axis[b][0] - axis[a][0]));
}
export function onStream([x, y]) {
  let s = atX(x);
  if (s < -120 || s > LONG + 120 || abs(spot(s)[1] - y) > 120) return null;
  for (let j = 0; j < 8; j++) {
    const [a, b] = spot(s), [c, d] = spot(s, 1), dx = c - a, dy = d - b, error = (x - a) * dy - (y - b) * dx;
    if (abs(error) < 0.0001) return [s, (x - a) * dx + (y - b) * dy];
    s += error;
  }
  return null;
}

// Intersect the normal with the actual ways, not the river's schematic center line.
function offsets(i, line) {
  const [x, y] = axis[i], [dx, dy] = direction[i], out = [];
  let last;
  for (const [a, b] of line) {
    const u = (a - x) * dx + (b - y) * dy, v = (b - y) * dx - (a - x) * dy;
    if (last && last[0] * u <= 0 && last[0] !== u) out.push(mix(last[1], v, last[0] / (last[0] - u)));
    last = [u, v];
  }
  return out;
}
const north = axis.map(([x, y], i) => offsets(i, D.left)[0] ?? along(D.left, x) - y);
const south = axis.map(([x, y], i) => offsets(i, D.right)[0] ?? along(D.right, x) - y);
const shores = axis.map((_, i) => D.outline.flatMap(({ line }) => offsets(i, line)));
const high = shores.map((v, i) => v.length ? max(...v) : north[i] - 6), low = shores.map((v, i) => v.length ? min(...v) : south[i] + 6);
export const wallNorth = (s) => wall(s, 1), wallSouth = (s) => wall(s, -1);
export const waterNorth = (s) => between(high, s), waterSouth = (s) => between(low, s);

/** A low quantile avoids the roofs smeared into the old ground. Pool adjacent uphill runs until none remain. */
function profile(hills) {
  const ground = groundOf(hills), blocks = [], rows = axis.map((_, i) => {
    const samples = [];
    for (let d = 15; d <= 45; d += 3) for (const t of [north[i] + d, south[i] - d]) {
      const [x, y] = spot(i * STEP, t);
      samples.push(ground(x, -y) + hills.low);
    }
    return samples;
  });
  for (let i = 0; i < axis.length; i++) {
    const samples = rows.slice(max(0, i - 12), i + 13).flat().sort((a, b) => a - b);
    blocks.push({ n: 1, value: samples[floor(samples.length * 0.15)] });
    while (blocks.length > 1 && blocks.at(-2).value < blocks.at(-1).value) {
      const b = blocks.pop(), a = blocks.pop(), n = a.n + b.n;
      blocks.push({ n, value: (a.n * a.value + b.n * b.value) / n });
    }
  }
  const fit = blocks.flatMap(({ n, value }) => Array(n).fill(value));
  return smooth(smooth(fit, 12), 10).map((v) => round(v * 1000) / 1000);
}
export const street = (s) => between(D.street, s), water = (s) => street(s) - 5, bed = (s) => water(s) - 0.4;
export const walkway = (s) => water(s) + 0.55, ledge = (s) => walkway(s) + 1.9;
if (read >= 0) {
  const { hills } = json("scene.json");
  if (hills.fine && JSON.stringify(old.axis) !== JSON.stringify(axis)) throw new Error("Read the new line on the original ground first.");
  D.street = hills.fine ? old.street : profile(hills);
  writeFileSync(file, `{\n${Object.entries(D).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(",\n")}\n}\n`);
  console.log(`${LONG} m between mapped walls, ${D.bridges.length} bridges, ${D.stairs.length} stairs. Gwanggyo street ${street(atX(-372)).toFixed(2)} m.`);
}

export const TRIAL = { id: "cheonggyecheon-gwanggyo", name: "Cheonggyecheon, Gwanggyo", from: atX(-430), to: atX(-308) };
export const stretches = [TRIAL];
for (const { from, to } of stretches) if (from < 0 || to > LONG || to <= from || to - from > 250) throw new Error(`Invalid stretch ${from} to ${to}.`);
export const bridges = D.bridges.map(({ id, line }) => {
  const stations = line.map(onStream).filter(Boolean).map(([s]) => s);
  return { id, line, from: min(...stations), to: max(...stations) };
});
export const crossing = (s, margin = 0) => bridges.find(({ from, to }) => s >= from - margin && s <= to + margin);
export const carries = ({ from, to }, bridge) => {
  const mid = (bridge.from + bridge.to) / 2;
  return from <= mid && mid < to;
};
export const cap = 5.5;
export const channel = ([s, t]) => stretches.some(({ from, to }) => s >= from && s <= to) && t >= wallSouth(s) && t <= wallNorth(s);

// A solid's hull must finish before even the outer sidewalk. Otherwise its roof includes the deck.
const surveyed = (s, side) => between(side > 0 ? north : south, s);
export const reaches = [], abutments = [];
for (const stretch of stretches) {
  const { id, name, from, to } = stretch;
  const over = bridges.filter((b) => carries(stretch, b)).sort((a, b) => a.from - b.from);
  if (!over.length) { reaches.push(stretch); continue; }
  let start = from;
  for (const [i, bridge] of over.entries()) {
    const prefix = over.length > 1 ? `${id}-${bridge.id}` : id;
    const a = max(from, bridge.from - 1.8), b = min(to, bridge.to + 1.8);
    if (a > start) reaches.push({ id: `${prefix}-west`, name, from: start, to: a });
    reaches.push({ id: `${prefix}-bridge`, name, from: a, to: b, open: true });
    // Round the two ends of the solid first. The drawn wall follows that exact straight line,
    // four centimeters in front of it, so its convex hull never cuts across the walk.
    for (const side of [1, -1]) {
      const ends = [a, b].map((s) => spot(s, surveyed(s, side)).map((v) => round(v * 10) / 10));
      const [[x, y], [u, v]] = ends, length = hypot(u - x, v - y), dx = side * (y - v) / length, dy = side * (u - x) / length;
      abutments.push({ id: `${prefix}-wall-${side > 0 ? "north" : "south"}`, name, from: a, to: b, ends, side, dx, dy });
    }
    start = b;
  }
  if (start < to) reaches.push({ id: `${id}-east`, name, from: start, to });
}
export const models = [...reaches, ...abutments];
export function wall(s, side) {
  const slab = abutments.find((r) => r.side === Math.sign(side) && s >= r.from - 3 && s <= r.to + 3);
  const t = surveyed(s, side);
  if (!slab) return t;
  const { from, to, ends: [[x, y]], dx, dy } = slab, [a, b] = spot(s), [u, v] = spot(s, 1);
  const face = ((x - a) * dx + (y - b) * dy - 0.04) / ((u - a) * dx + (v - b) * dy);
  return mix(face, t, max(0, from - s, s - to) / 3);
}

// The floor's rounded ends reach just into the solid banks. Leave the water on the bed.
export function prepare(scene) {
  const active = new Set(models.map((m) => m.id)), detailed = new Set(reaches.map((m) => m.id));
  for (const dir of ["models", "near"]) for (const file of readdirSync(folder + dir)) {
    if (!file.startsWith("cheonggyecheon-") || !file.endsWith(dir === "models" ? ".json" : ".bin")) continue;
    const id = file.replace(/\.json$|(-small)?\.bin$/, "");
    if (dir === "models" ? !active.has(id) : !detailed.has(id)) unlinkSync(`${folder}${dir}/${file}`);
  }
  scene.models = scene.models.filter((m) => !m.name?.startsWith("cheonggyecheon-"));
  const floors = (scene.floors ?? []).filter(([width, x, y, height]) => {
    const q = onStream([x / 2, y / 2]);
    return ![3.5, 2].includes(width) || !q || abs(q[1]) > 24 || abs(height / 2 + scene.hills.low - walkway(q[0])) > 0.3;
  });
  for (const { from, to, open } of reaches) if (open) for (const side of [-1, 1]) {
    // One strip for the walk, and one for the steps below it. Each reaches 0.8 m past its half width.
    for (const width of [3.5, 2]) {
      const walk = width === 3.5, reach = width / 2 + 0.8, inset = reach - 0.65, n = Math.ceil((to - from) / (walk ? 5 : 3)), floor = [width];
      for (let i = 0; i <= n; i++) {
        const s = mix(from + inset, to - inset, i / n), [x, y] = spot(s, walk ? wall(s, side) - side * 2.45 : section(s, side).shore + side * (reach - 0.1));
        floor.push(round(x * 2), round(y * 2), round((walkway(s) - (walk ? 0 : 0.2) - scene.hills.low) * 20) / 10);
      }
      floors.push(floor);
    }
  }
  if (floors.length) scene.floors = floors;
  else delete scene.floors;
}

export const flights = D.stairs.filter(({ id }) => id === 238533393).map(({ line }) => {
  // From the south sidewalk, west along the wall, with a landing after thirteen risers.
  const [top] = onStream(line[0]), count = round((street(top) - walkway(top)) / 0.17), run = count * 0.32 / 2;
  const foot = top - 1.1 - 2 * run - 1.5, below = reaches.find((r) => r.open && abs(r.to - foot) < 4);
  return { top, count, foot, run, side: -1, clear: below?.to ?? foot - 1.5 };
});

// Exactly the same straight wall faces for the excavation and both drawings.
export function sections({ from, to }) {
  const cuts = new Set([from, to]);
  // The paving dips under the road right beside the bridge.
  for (const b of reaches) for (const s of [b.from, b.to]) for (const d of [-0.4, 0, 0.4]) cuts.add(s + d);
  for (const f of flights) { cuts.add(f.clear); cuts.add(f.top - 1.1); cuts.add(f.top + 1.1); }
  const stops = [...cuts].filter((s) => s >= from && s <= to).sort((a, b) => a - b);
  return stops.slice(1).flatMap((b, j) => {
    const a = stops[j], n = Math.ceil((b - a) / 2.5);
    return Array.from({ length: n }, (_, i) => [mix(a, b, i / n), mix(a, b, (i + 1) / n)]);
  });
}

// Use the downstream bed as the datum, so even the lowest water clears standing's 30 cm skirt.
// The placed corners are absolute. Use the waterline as the foot of the solid and the
// origin of the close-up file: roofsOf skips that lowest face, so people wade on the bed.
export function put(scene, model) {
  const next = addToScene(scene, model, center), stretch = models.find((q) => q.id === model.id);
  if (stretch) {
    const placed = next.models.find((m) => m.name === model.id), foot = round(10 * (water(stretch.to) - scene.hills.low));
    placed.corners[1] += foot - (stretch.ends ? 8 : 4) - placed.foot;
    placed.foot = stretch.ends ? foot - 4 : foot;
  }
  return next;
}

const path = (line) => line.map(onStream).filter(Boolean).sort((a, b) => a[0] - b[0]);
const paths = D.footways.map(({ line }) => path(line));
export const stairAt = (s, side) => flights.find((f) => f.side === side && s > f.clear && s < f.top + 1.1);
const bankWidth = (s, side) => 1.25 + 0.22 * sin(s / 6 + side) + 0.13 * sin(s / 3.5 - side);

/** Keep a clear path between the planting and the uneven stone shore. The two banks bend independently. */
export function section(s, side) {
  const w = wall(s, side), edge = side > 0 ? waterNorth(s) : waterSouth(s), width = bankWidth(s, side);
  const path = paths.find((p) => p.length && p[0][0] <= s && p.at(-1)[0] >= s && p[0][1] * side > 0);
  const middle = path ? along(path, s) : w - side * 3;
  const walk = min(3.65, max(2.85, 2 * (side * (w - middle) - width)));
  const inset = stairAt(s, side) ? max(5.1, width + walk) : width + walk;
  const inner = w - side * inset;
  const wave = 0.95 * sin(2 * PI * s / (32 + 5 * side) + side) + 0.38 * sin(s / 2.1 + side) + 0.19 * sin(s / 1.24 - side);
  const center = (waterNorth(s) + waterSouth(s)) * 0.5;
  const offset = min(4.96, max(3.04, 4.05 + 0.18 * (side * (edge - center) - 5) + wave));
  const shore = side * offset + min(1.12, max(-1.12, center * 0.55));
  return { w, inner, shore, lip: w - side * width };
}
