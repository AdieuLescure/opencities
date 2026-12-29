// Compares the map of a place in a pull request with the same place on main, and lists what a person would otherwise have to find by looking:
// buildings that are gone, drawn twice, in the air, in the ground, in water or on a road, and models that never reached the map.
//
//   node site/scripts/scene-check.mjs 996                 a pull request, against main as it is now
//   node site/scripts/scene-check.mjs 996 --json out.json  the same, and everything it found as JSON. "-" prints only the JSON
//   node site/scripts/scene-check.mjs --head <commit> --main <commit> [--place in/kovalam]
//
// It reads files from git as data. It never runs or checks out anything from the pull request, and it changes nothing on GitHub or in this folder.
// An `error` is most likely a fault and a `warning` is worth a look. `info` is as common in places that were merged, so it says little by itself.
// What it finds is advice for a reviewer, so it ends well however much there is. It only fails when it couldn't look.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

import { area, boxOf, inside, project } from "../../packages/opencities/src/builder/geo.mjs";
import { cornersOf } from "../../packages/opencities/src/builder/models.mjs";
import { onRoads, within } from "../../packages/opencities/src/builder/standing.mjs";

/** In meters, square meters and shares of an outline. Each was set by measuring pull requests that were sent back and ones that were merged. */
export const LIMITS = {
  /** How much of a building may have nothing on it any more, and when all of it counts as gone. */
  lost: 0.5, gone: 0.9,
  /** How much of one building may lie inside another. */
  twice: 0.8,
  /** How much of a plain block may show through the model over it. */
  through: 0.2,
  /** How far off the ground a model or a section may start. */
  floating: 1,
  /** How far the ground may rise over the foot of a model. */
  buried: 1.5,
  /** How much of a building may be in water, and when all of it counts as in water. */
  wet: 0.5, drowned: 0.9,
  /** How much of a building may be on a road, and how much of a strip one meter wide along the road's middle it may cover. */
  road: 0.5, middle: 3,
  /** The same room as `checkBuilding` leaves between a height and a shape. */
  height: (said) => Math.max(3, said * 0.05),
};
/** Half meters from the center that anything on a map can be. The widest map reaches 15 km. */
const FAR = 100_000;

const pairs = (f) => { const r = []; for (let i = 0; i + 1 < f.length; i += 2) r.push([f[i], f[i + 1]]); return r; };
const round = (n, k = 1) => Math.round(n * 10 ** k) / 10 ** k;
const rings = (l) => (l ?? []).map(pairs).filter((r) => r.length > 2);
const areaOf = (ring) => Math.abs(area(ring));

/** Finds the shapes near a spot, or under a box, quickly. */
function index(boxes, cell = 64) {
  const cells = new Map(), key = (i, j) => i * 100003 + j;
  boxes.forEach(([a, b, c, d], n) => { for (let i = Math.floor(a / cell); i <= Math.floor(c / cell); i++) for (let j = Math.floor(b / cell); j <= Math.floor(d / cell); j++) { const k = key(i, j), l = cells.get(k); if (l) l.push(n); else cells.set(k, [n]); } });
  return ([x, y]) => (cells.get(key(Math.floor(x / cell), Math.floor(y / cell))) ?? []).filter((n) => { const [a, b, c, d] = boxes[n]; return x >= a && x <= c && y >= b && y <= d; });
}

/** Evenly spread spots inside an outline, a meter or more apart, in half meters. */
function spotsIn(ring, most = 100) {
  const [a, b, c, d] = boxOf(ring), step = Math.max(2, Math.sqrt(((c - a) * (d - b)) / most)), out = [];
  for (let x = a + step / 2; x < c; x += step) for (let y = b + step / 2; y < d; y += step) if (inside([x, y], ring)) out.push([x, y]);
  return out.length ? out : [[ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]];
}

/** A model's corners in half meters and its heights in meters, and its triangles by corner number. */
function modelOf(m, ground) {
  const c = cornersOf(m).map(([x, up, y]) => [x / 5, y / 5, up / 10]), tris = [];
  for (const [, , ...f] of m.faces) for (let i = 0; i < f.length; i += 3) tris.push([f[i], f[i + 1], f[i + 2]]);
  const used = [...new Set(tris.flat())], top = Math.max(...used.map((i) => c[i][2])), foot = m.foot / 10;
  // Paving and railings don't stand for a building, as in `coverOf`. A model that is low all over does.
  const low = foot + Math.min(4, (top - foot) / 2), roofs = tris.map((t) => t.map((i) => c[i])).filter((t) => Math.max(...t.map((q) => q[2])) > low && areaOf(t) > 0.01), near = index(roofs.map(boxOf));
  return {
    corners: c, tris, used, top, foot, box: boxOf(used.map((i) => c[i])), clear: used.map((i) => c[i][2] - ground(c[i][0] / 2, -c[i][1] / 2)),
    /** The highest point of the model over a spot, or undefined beside it. */
    over: (q) => { let up; for (const n of near(q)) if (inside(q, roofs[n])) up = Math.max(up ?? -Infinity, ...roofs[n].map((p) => p[2])); return up; },
  };
}

/** Everything that stands on a map, as it is drawn: with contributed shapes in place, and with the real ground under it. */
async function standingOn({ place, scene, buildings }) {
  // The engine's own files are TypeScript, so they are loaded only when a map is checked.
  const [{ groundOf }, { applyEdits }, { solidsOf }] = await Promise.all(["hills", "data", "pick"].map((f) => import(`../../packages/opencities/src/engine/${f}.ts`)));
  const rows = new Map(scene.buildings.map((r, i) => [r, i])), drawn = applyEdits(scene, { buildings, businesses: [] }, place.center), ground = groundOf(scene.hills), solids = solidsOf({ ...drawn, models: [] }, ground, true);
  const blocks = drawn.buildings.filter((r) => r.length >= 8), parts = (drawn.parts ?? []).filter((p) => p.length >= 16), things = [];
  for (const [q, what] of [[blocks, 2], [parts, 10]].flatMap(([l, n]) => l.map((r) => [r.slice(n), r[0] || r[9]]))) if (!q.every((v) => Math.abs(v) < FAR)) throw new Error(`${what || "a block"} has a corner that isn't on the map`);
  // solidsOf lists the plain blocks first and then the parts, in the map's own order, and leaves out what has no outline.
  for (const [i, raw] of [...blocks, ...parts].entries()) {
    const part = i >= blocks.length, ring = pairs(raw.slice(part ? 10 : 2)), { low, high } = solids[i], id = raw[part ? 9 : 0] || null, key = JSON.stringify(raw);
    things.push({ kind: part ? "part" : "block", id, owner: id ?? (part ? `part ${raw[8]}` : key), row: part ? null : rows.get(raw), ring, box: boxOf(ring), low, high, base: part ? raw[1] / 2 : 0, tall: raw[part ? 0 : 1] / 2, key });
  }
  const models = (drawn.models ?? []).map((m) => ({ kind: "model", id: m.id || null, owner: `model ${m.name}`, name: m.name, raw: m, ...modelOf(m, ground), key: JSON.stringify([m.name, m.foot, m.corners]) }));
  const keys = new Map(), groups = new Map();
  for (const t of [...things, ...models]) keys.set(t.key, (keys.get(t.key) ?? 0) + 1);
  for (const t of things) { const g = groups.get(t.owner); if (g) g.push(t); else groups.set(t.owner, [t]); }
  return { ground, scene: drawn, things, models, groups, keys, near: index(things.map((t) => t.box)) };
}

const sizeOf = (list) => list.reduce((s, t) => s + areaOf(t.ring), 0);
const middleOf = (list) => { const [a, b, c, d] = boxOf(list.flatMap(({ box }) => [[box[0], box[1]], [box[2], box[3]]])); return [(a + c) / 2, (b + d) / 2]; };
const nameOf = (t) => (t.kind === "model" ? { id: t.id, name: t.name } : { id: t.id, ...(t.row != null && !t.id && { row: t.row }) });
const called = (t) => t.name ?? t.id ?? (t.row != null ? `row ${t.row}` : t.owner);
const percent = (n) => `${Math.round(n * 100)}%`;

/** What stood on `was` and has nothing standing on it in `now`. Judged by the ground it covered, because a model of one wing can carry the map id of a whole building. */
function lostIn({ now, was, base, head }) {
  const covered = (q) => now.near(q).some((n) => inside(q, now.things[n].ring)) || now.models.some((m) => m.over(q) !== undefined), left = new Set((head.place.unfinished ?? []).map((u) => u.id)), ids = new Set([...now.things, ...now.models].map((t) => t.id)), out = [];
  for (const list of was.groups.values()) {
    if (list.every((t) => now.keys.has(t.key))) continue;
    let all = 0, bare = 0;
    for (const t of list) { const spots = spotsIn(t.ring), each = areaOf(t.ring) / spots.length; for (const q of spots) { all += each; if (!covered(q)) bare += each; } }
    const share = bare / all, [t] = list;
    if (!(share >= LIMITS.lost)) continue;
    const newer = base && !list.some((x) => base.keys.has(x.key)), meant = left.has(t.id), some = share < LIMITS.gone;
    const severity = !t.id || meant ? "info" : some && ids.has(t.id) ? "info" : some || newer ? "warning" : "error";
    out.push({ kind: "disappeared", severity, ...nameOf(t), ...(t.row != null && { row: undefined, rowOnMain: t.row }), spot: middleOf(list), numbers: { share: round(share, 2), area: round(bare, 0) },
      text: `is on main, and ${percent(share)} of its ${round(all, 0)} m² has nothing on it now${meant ? ". place.json lists it as unfinished" : newer ? ". Main got it after this branch began, so the branch may only need the newest main" : ids.has(t.id) && t.id ? ". Its map id is still on the map, on something else" : ""}` });
  }
  for (const m of was.models) {
    if (now.models.some((k) => k.name === m.name) || head.models.includes(m.name)) continue;
    const newer = base && !base.models.some((k) => k.name === m.name), other = m.id && ids.has(m.id);
    out.push({ kind: "disappeared", severity: newer || other ? "warning" : "error", ...nameOf(m), spot: middleOf([m]), numbers: { height: round(m.top - m.foot) }, text: `is a 3D model on main, and it is gone${other ? ", though something else has its map id" : ""}${newer ? ". Main got it after this branch began, so the branch may only need the newest main" : ""}` });
  }
  return out;
}

/** Models with a file that the map doesn't draw. The builder and `npm run landmark` put them into scene.json, and a second one with the same map id takes the place of the first. */
function missingIn({ now, head }) {
  const drawn = new Set((head.scene.models ?? []).map((m) => m.name));
  return head.models.filter((name) => !drawn.has(name)).map((name) => {
    const { building: id, at } = head.model(name) ?? {}, rival = id && now.models.find((m) => m.id === id);
    return { kind: "missing-model", severity: "error", id: id ?? null, name, at: Array.isArray(at) && at.every(Number.isFinite) ? at : null, numbers: { files: head.models.length, drawn: drawn.size }, text: `is in models/, and scene.json doesn't have it${rival ? `. ${rival.name} has the same map id, ${id}, and took its place` : ""}` };
  });
}

/** Buildings that lie inside another one, or under a model. */
function doubledIn({ now, fresh }) {
  const out = [], told = new Set();
  const share = (list, others) => { const spots = list.flatMap((t) => spotsIn(t.ring, 36)); return spots.filter((q) => others.some((o) => inside(q, o.ring))).length / spots.length; };
  for (const [owner, all] of now.groups) {
    const list = all.filter((t) => t.base < LIMITS.floating), [t] = list;
    if (!list.length) continue;
    if (!t.id && t.kind === "block" && list.length > 1 && list.length > (fresh.before.get(t.key) ?? 0)) out.push({ kind: "twice", severity: "warning", ...nameOf(t), spot: middleOf(list), numbers: { share: 1, back: 1, area: round(areaOf(t.ring), 0), times: list.length }, text: `is on the map ${list.length} times, with the same outline and height` });
    const spots = list.flatMap((x) => spotsIn(x.ring, 36).map((q) => [q, x])), tall = Math.max(...list.map((x) => x.tall)), seen = new Map(), under = new Map();
    for (const [q, x] of spots) {
      for (const o of new Set(now.near(q).flatMap((n) => { const y = now.things[n]; return y.owner !== owner && y.base < tall && inside(q, y.ring) ? [y.owner] : []; }))) seen.set(o, (seen.get(o) ?? 0) + 1);
      for (const m of now.models) { const up = m.over(q); if (up === undefined) continue; const u = under.get(m) ?? { count: 0, through: 0, most: 0 }; u.count++; if (x.high > up + 0.3) { u.through++; u.most = Math.max(u.most, x.high - up); } under.set(m, u); }
    }
    for (const [other, count] of seen) {
      const others = now.groups.get(other), one = others[0], pair = [owner, other].sort().join("\n");
      if (count / spots.length < LIMITS.twice || told.has(pair) || !(list.some(fresh) || others.some(fresh))) continue;
      told.add(pair);
      const back = share(others, list), same = back >= LIMITS.twice, mapped = Boolean(t.id && one.id);
      out.push({ kind: "twice", severity: same && !mapped ? "warning" : "info", ...nameOf(t), with: nameOf(one), spot: middleOf(list), numbers: { share: round(count / spots.length, 2), back: round(back, 2), area: round(sizeOf(list), 0), height: tall, otherHeight: Math.max(...others.map((x) => x.tall)) },
        text: same ? `and ${called(one)} are the same building, drawn twice${mapped ? ". OpenStreetMap has both, often as a building and its parts" : ""}` : `is ${percent(count / spots.length)} inside ${called(one)}` });
    }
    for (const [m, { count, through, most }] of under) if (count / spots.length >= LIMITS.lost && (list.some(fresh) || fresh(m))) {
      const shows = through / spots.length;
      out.push({ kind: "under-model", severity: shows > LIMITS.through ? "warning" : "info", ...nameOf(t), with: nameOf(m), spot: middleOf(list), numbers: { share: round(count / spots.length, 2), through: round(shows, 2), above: round(most), area: round(sizeOf(list), 0) }, text: `is still on the map under the model ${m.name}${shows > LIMITS.through ? `, and shows through it by up to ${round(most)} m` : ", and hidden by it"}` });
    }
  }
  return out;
}

/** Blocks that stand in water or on a road. The road's middle has to run under one, because the map's roads are drawn a little wider than they are. */
function misplacedIn({ now, fresh }) {
  const { scene } = now, islands = within(rings(scene.islands)), water = within(rings(scene.water)), land = within(rings(scene.land)), piers = within(rings(scene.piers)), sea = scene.land?.length > 0;
  const wet = (q) => !islands(q) && !piers(q) && (water(q) || (sea && !land(q))), lines = (scene.roads ?? []).map(([w, ...l]) => [w, pairs(l)]), road = onRoads(lines), middle = onRoads(lines.map(([, l]) => [0, l]));
  return now.things.filter((t) => t.base < LIMITS.floating && fresh(t)).flatMap((t) => {
    const spots = spotsIn(t.ring, 60), size = areaOf(t.ring), share = (f) => spots.filter(f).length / spots.length, inWater = share(wet), onRoad = share(road), strip = onRoad >= LIMITS.road ? share(middle) * size : 0, out = [];
    // A building with a map id was drawn there by someone, often a boathouse or a gate. The others come from a computer's reading of photos.
    if (inWater >= LIMITS.wet) out.push({ kind: "in-water", severity: inWater >= LIMITS.drowned && !t.id ? "warning" : "info", ...nameOf(t), spot: middleOf([t]), numbers: { share: round(inWater, 2), area: round(size, 0) }, text: `has ${percent(inWater)} of its ${round(size, 0)} m² in water` });
    if (strip >= LIMITS.middle) out.push({ kind: "on-road", severity: "info", ...nameOf(t), spot: middleOf([t]), numbers: { share: round(onRoad, 2), middle: round(strip), area: round(size, 0) }, text: `has ${percent(onRoad)} of its ${round(size, 0)} m² on a road, over its middle` });
    return out;
  });
}

/** The parts of a shape that nothing holds up: neither the ground, nor another part that reaches them. */
function hangingIn(list) {
  const held = new Set(list.filter((t) => t.base <= LIMITS.floating)), touch = (a, b) => a.box[0] <= b.box[2] + 1 && b.box[0] <= a.box[2] + 1 && a.box[1] <= b.box[3] + 1 && b.box[1] <= a.box[3] + 1 && a.base <= b.tall + 0.5 && b.base <= a.tall + 0.5;
  for (const h of held) for (const t of list) if (!held.has(t) && touch(h, t)) held.add(t);
  return list.filter((t) => !held.has(t));
}

/** How models and raised parts meet the ground. A plain block always stands on it. */
function footingsIn({ now, head, fresh }) {
  const out = [];
  for (const m of now.models.filter((x) => fresh(x) && !x.raw.site)) {
    const clear = Math.min(...m.clear), over = m.used.filter((i) => m.corners[i][2] <= m.foot + 0.3).map((i) => m.corners[i]).reduce((most, [x, y]) => Math.max(most, now.ground(x / 2, -y / 2) - m.foot), 0), at = { ...nameOf(m), spot: middleOf([m]) };
    if (clear > LIMITS.floating) out.push({ kind: "floating", severity: "error", ...at, numbers: { clear: round(clear), height: round(m.top - m.foot) }, text: `hangs in the air. Its lowest corner is ${round(clear)} m above the ground` });
    if (Math.max(...m.clear) <= 0) out.push({ kind: "buried", severity: "error", ...at, numbers: { under: round(-Math.max(...m.clear)) }, text: `is wholly under the ground` });
    else if (over >= LIMITS.buried) out.push({ kind: "buried", severity: "info", ...at, numbers: { under: round(over), height: round(m.top - m.foot) }, text: `stands on a slope. The map's ground rises up to ${round(over)} m over its foot` });
  }
  for (const list of now.groups.values()) {
    if (!list.some(fresh)) continue;
    const [t] = list, made = Boolean(head.buildings[t.id]?.sections?.length), hanging = list.every((x) => x.kind === "part") ? hangingIn(list) : [];
    if (hanging.length) {
      const base = Math.min(...hanging.map((x) => x.base)), spots = hanging.flatMap((x) => spotsIn(x.ring, 36)), held = spots.filter((q) => now.near(q).some((n) => { const o = now.things[n]; return !list.includes(o) && o.tall >= base - LIMITS.floating && inside(q, o.ring); }) || now.models.some((m) => m.over(q) !== undefined)).length / spots.length;
      const gap = round(Math.min(...hanging.map((x) => x.base - Math.max(0, ...spotsIn(x.ring, 36).flatMap((q) => now.near(q).map((n) => now.things[n]).filter((o) => o !== x && o.tall <= x.base && inside(q, o.ring)).map((o) => o.tall)))).filter((g) => g > 0)));
      if (held < LIMITS.lost) out.push({ kind: "floating", severity: made ? "warning" : "info", ...nameOf(t), spot: middleOf(hanging), numbers: { gap, base: round(base), parts: hanging.length, of: list.length, area: round(sizeOf(hanging), 0) }, text: `has ${hanging.length} of its ${list.length} parts in the air, with ${gap} m of nothing under them${made ? "" : ". OpenStreetMap maps many roofs that way"}` });
    }
    const under = list.map((x) => { const spots = spotsIn(x.ring, 36); return spots.filter(([a, b]) => now.ground(a / 2, -b / 2) > x.high).length / spots.length; });
    if (under.every((u) => u > 0.5)) { const tall = Math.max(...list.map((x) => x.tall)); out.push({ kind: "buried", severity: tall >= 1 ? "warning" : "info", ...nameOf(t), spot: middleOf(list), numbers: { share: round(Math.min(...under), 2), height: tall }, text: `is ${tall} m tall, and the ground is over the top of most of it` }); }
  }
  return out;
}

/** Heights in buildings/ that differ from what the map draws. Without a shape of its own, a building keeps the map's height, and only its page shows the contributed one. */
function heightsIn({ now, was, head, main }) {
  const drawn = new Map(), add = (id, tall) => { if (id) drawn.set(id, Math.max(drawn.get(id) ?? 0, tall)); }, same = (id) => main && JSON.stringify(main.buildings[id]) === JSON.stringify(head.buildings[id]);
  const measure = (map, to) => { for (const t of map.things) to(t.id, t.tall, t); for (const m of map.models) { if (m.raw.houses) for (const [id, high] of m.raw.houses) to(id, high / 10 - m.foot, m); else to(m.id, m.top - m.foot, m); } };
  const spot = new Map(), before = new Map(), bridges = new Set((head.place.landmarks ?? []).filter((l) => l?.shape).map((l) => l.id));
  measure(now, (id, tall, t) => { add(id, tall); if (id && !spot.has(id)) spot.set(id, middleOf([t])); });
  if (was) measure(was, (id, tall) => { if (id) before.set(id, Math.max(before.get(id) ?? 0, tall)); });
  return Object.values(head.buildings).flatMap((b) => {
    const said = b.facts?.height?.value, tall = drawn.get(b.id);
    if (typeof said !== "number" || bridges.has(b.id) || (same(b.id) && before.get(b.id) === tall) || (tall !== undefined && Math.abs(tall - said) <= LIMITS.height(said))) return [];
    return [{ kind: "height", severity: "warning", id: b.id, spot: spot.get(b.id) ?? null, numbers: { said, drawn: tall === undefined ? null : round(tall), sections: b.sections?.length ?? 0 }, text: tall === undefined ? `says ${said} m, and the map doesn't draw this building` : `says ${said} m, and the map draws ${round(tall)} m` }];
  });
}

const ORDER = ["error", "warning", "info"], KINDS = ["missing-model", "disappeared", "floating", "buried", "under-model", "twice", "height", "in-water", "on-road"];

/**
 * Everything worth a look in a place. `head` and `main` are the place as `versionAt` reads it, and `main` is null for a new one.
 * `base` is the place where the branch left main, when main has changed it since.
 */
export async function findingsIn({ head, main = null, base = null }) {
  const now = await standingOn(head), was = main && (await standingOn(main)), old = base && (await standingOn(base)), before = new Map([...(old?.keys ?? []), ...(was?.keys ?? [])]);
  const fresh = Object.assign((t) => !before.has(t.key), { before }), all = { now, was, base: old, head, main, fresh }, { from } = project(head.place.center);
  const out = [...missingIn(all), ...(was ? lostIn(all) : []), ...footingsIn(all), ...doubledIn(all), ...heightsIn(all), ...misplacedIn(all)];
  const weight = (f) => f.numbers.area ?? 0;
  return out.map(({ spot, at, ...f }) => { const p = spot ? from(spot) : at && { lat: at[0], lon: at[1] }; return { ...f, at: p ? [round(p.lat, 6), round(p.lon, 6)] : null }; })
    .sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || Boolean(a.id) - Boolean(b.id) || weight(b) - weight(a));
}

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const git = (args, options = {}) => execFileSync("git", args, { cwd: ROOT, maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "pipe"], ...options });
const say = (...args) => git(args).toString().trim();
const quiet = (f) => { try { return f(); } catch { return null; } };
const PLACE = /^places\/[a-z0-9-]+\/[a-z0-9-]+$/;

/** A place at a commit, or null if it isn't there. Only its data is read. */
export function versionAt(commit, place) {
  const files = git(["ls-tree", "-r", "-z", "--name-only", commit, "--", `${place}/`]).toString().split("\0"), folder = (name) => files.filter((f) => f.startsWith(`${place}/${name}/`) && /^[^/]+\.json$/.test(f.slice(place.length + name.length + 2)));
  if (!files.includes(`${place}/scene.json`)) return null;
  const wanted = [`${place}/place.json`, `${place}/scene.json`, ...folder("buildings")], said = git(["cat-file", "--batch"], { input: wanted.map((f) => `${commit}:${f}\n`).join("") }), read = [];
  for (let at = 0; read.length < wanted.length; ) { const end = said.indexOf(10, at), size = Number(said.subarray(at, end).toString().split(" ").at(-1)); if (!Number.isInteger(size)) throw new Error(`${wanted[read.length]} can't be read at ${commit}`); read.push(JSON.parse(said.subarray(end + 1, end + 1 + size))); at = end + size + 2; }
  const [about, scene, ...shapes] = read;
  return { place: about, scene, buildings: Object.assign(Object.create(null), Object.fromEntries(shapes.filter((b) => /^[wr]\d+$/.test(b?.id)).map((b) => [b.id, b]))), models: folder("models").map((f) => f.split("/").at(-1).slice(0, -5)), model: (name) => quiet(() => JSON.parse(git(["show", `${commit}:${place}/models/${name}.json`]))) };
}

/** What git keeps for the files of a place that a map is drawn from, to see whether two commits draw the same one. */
const drawnFrom = (commit, place) => git(["ls-tree", "-r", commit, "--", `${place}/scene.json`, `${place}/buildings/`]).toString();

/** Gets commits that aren't here yet, without moving a branch. A shallow copy stays shallow. */
function bring(remote, commits) {
  const lacking = commits.filter((c) => quiet(() => git(["cat-file", "-e", `${c}^{commit}`], { env: { ...process.env, GIT_NO_LAZY_FETCH: "1" } })) === null);
  if (lacking.length) git(["fetch", "-q", "--no-tags", "--no-write-fetch-head", ...(say("rev-parse", "--is-shallow-repository") === "true" ? ["--depth=1"] : []), remote, ...lacking]);
}

const gh = (path, pick) => execFileSync("gh", ["api", path, "--jq", pick], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }).toString().trim();

/** Where a branch left main. A shallow copy can't tell, so GitHub is asked then. */
function leftAt(repo, remote, main, head) {
  const here = say("rev-parse", "--is-shallow-repository") === "false" && quiet(() => say("merge-base", main, head));
  if (here) return here;
  const base = gh(`repos/${repo}/compare/${main}...${head}`, ".merge_base_commit.sha");
  bring(remote, [base]);
  return base;
}

/** Checks every place that a pull request changes, and returns what the JSON holds. */
export async function sceneCheck({ pr = null, head, main, place }) {
  const { REPO, mainRemote } = await import("./pull-request.mjs"), full = (c) => say("rev-parse", "--verify", "--end-of-options", `${c}^{commit}`);
  let remote = null;
  if (pr) {
    remote = await mainRemote(ROOT);
    const tips = Object.fromEntries(say("ls-remote", remote, "refs/heads/main", `refs/pull/${pr}/head`).split("\n").filter(Boolean).map((l) => l.split("\t").reverse()));
    head ??= tips[`refs/pull/${pr}/head`];
    if (!head) throw new Error(`There is no pull request ${pr}.`);
    main ??= tips["refs/heads/main"];
    bring(remote, [head, main]);
  }
  [head, main] = [full(head), full(main)];
  const base = leftAt(REPO, remote ?? (await mainRemote(ROOT)), main, head);
  const changed = place ? [place] : [...new Set(say("diff", "--name-only", "--no-renames", "-z", base, head).split("\0").flatMap((f) => /^places\/[^/]+\/[^/]+(?=\/(place|scene)\.json$|\/(buildings|models)\/)/.exec(f)?.[0] ?? []))].sort();
  const places = [];
  for (const p of changed) {
    const about = { place: p, new: false, findings: [], problem: null };
    places.push(about);
    try {
      if (!PLACE.test(p)) throw new Error("its folder has a name that no place can have");
      const now = versionAt(head, p), was = versionAt(main, p), moved = was && drawnFrom(base, p) !== drawnFrom(main, p);
      about.new = !was;
      if (!now) throw new Error("it has no scene.json at the head of this pull request");
      about.findings = await findingsIn({ head: now, main: was, base: moved ? versionAt(base, p) : null });
    } catch (e) { about.problem = String(e?.message ?? e).split("\n")[0].slice(0, 300); }
  }
  return { version: 1, pr, head, main, base, places };
}

/** Names come from the pull request, so nothing in one may steer the terminal. */
const plain = (s) => String(s).replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, "?").slice(0, 160);

/** The findings in words. Every error and warning has a line, and the rest is counted, with the largest few of each kind. */
export function reportOf({ pr, head, main, places }, few = 3) {
  const lines = [`Scene check${pr ? ` of #${pr}` : ""}, ${head} against main at ${main}`], line = (f) => `  ${f.kind}  ${plain(called(f))}${f.id && f.name ? ` (${plain(f.id)})` : ""}  ${f.at ? f.at.join(", ") : "no spot"}  ${plain(f.text)}`;
  if (!places.length) lines.push("", "It changes no place's map.");
  for (const { place, findings, problem, ...p } of places) {
    const of = (s) => findings.filter((f) => f.severity === s);
    lines.push("", `${plain(place)}${p.new ? ", a new place" : ""}`);
    if (problem) { lines.push(`  This place couldn't be checked: ${plain(problem)}`); continue; }
    for (const [s, title] of [["error", "Most likely a fault"], ["warning", "Look at these"]]) if (of(s).length) lines.push(`${title} (${of(s).length}):`, ...of(s).map(line));
    if (!of("error").length && !of("warning").length) lines.push("Nothing to look at.");
    if (of("info").length) lines.push(`Only for information (${of("info").length}), as merged places have many of these too:`);
    for (const k of KINDS) { const l = of("info").filter((f) => f.kind === k); if (l.length) lines.push(`  ${l.length} × ${k}${l.length > few ? `, the largest ${few}` : ""}`, ...l.slice(0, few).map((f) => `  ${line(f)}`)); }
  }
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), take = (name) => { const i = args.indexOf(`--${name}`); if (i < 0) return undefined; const [, v] = args.splice(i, 2); if (!v) throw new Error(`--${name} needs a value`); return v; };
  try {
    const [head, main, json, where] = ["head", "main", "json", "place"].map(take), pr = args.shift()?.replace(/^#/, ""), place = where && `places/${where.replace(/^places\/|\/$/g, "")}`;
    if (args.length || (pr && !/^\d+$/.test(pr)) || (!pr && !(head && main)) || (place && !PLACE.test(place))) throw new Error("Use it like this: node site/scripts/scene-check.mjs 996 [--json out.json] [--place in/kovalam] [--main <commit>], or with --head and --main instead of a number");
    const found = await sceneCheck({ pr: pr ? Number(pr) : null, head, main, place });
    if (json !== "-") console.log(reportOf(found));
    if (json) (json === "-" ? process.stdout.write.bind(process.stdout) : (s) => writeFileSync(json, s))(`${JSON.stringify(found, null, 2)}\n`);
    if (found.places.some((p) => p.problem)) process.exitCode = 1;
  } catch (e) { console.error(String(e?.stderr || e?.message || e).trim()); process.exitCode = 1; }
}
