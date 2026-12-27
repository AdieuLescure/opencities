// Run after cheonggyecheon-ground.mjs: node site/scripts/art/cheonggyecheon.mjs [model ids] [trees]
// The banks share a section in both drawings. Only the close view gets the bridge and planting.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { checkModel, outlinesOf } from "../../../packages/opencities/src/check.mjs";
import { packNear, soup } from "../../../packages/opencities/src/builder/detail.mjs";
import { surfaceOf } from "../../../packages/opencities/src/builder/glb.mjs";
import { inside } from "../../../packages/opencities/src/builder/geo.mjs";
import { saveModel } from "../../../packages/opencities/src/builder/landmark.mjs";
import { groundOf } from "../../../packages/opencities/src/engine/hills.ts";
import { roofsOf } from "../../../packages/opencities/src/engine/explore/roofs.ts";
import { along, cross, mix, shape, sub, unit } from "./tools.mjs";
import { section, stairAt, bed, bridges, cap, carries, center, channel, D, degrees, flights, folder, json, ledge, models, onStream, prepare, put, reaches, sections, spot, street, walkway, wall, water, waterNorth, waterSouth } from "./cheonggyecheon-line.mjs";

const { abs, min, max, floor, ceil, round, cos, sin, hypot, PI } = Math;
let scene = json("scene.json");
const { hills } = scene, drawn = groundOf(hills), ground = ([x, y]) => drawn(x, -y) + hills.low;
if (!hills.fine) throw new Error("Cut the channel first with cheonggyecheon-ground.mjs.");
const GRANITE = "stone blocks #c7c3b9", COPING = "stone #dad5c9", PAVING = "stone #c5bfb1", CONCRETE = "concrete #aaa9a3", RAIL = "metal #505959";
const WATER = "paint #708f89", SOIL = "plain #796b4b", GREEN = "plain #728249", ROCK = "stone #9c978b";
const greens = ["#456839", "#668149", "#879c57", "#61783b", "#77914c", "#8b984f", "#abb06a", "#596e41", "#939650", "#b4a56d"];
const stone = ["#a6a096", "#938e86", "#b3ab9c", "#88877e", "#aca595", "#989486"];
const point = (s, t, y) => { const [x, north] = spot(s, t); return [x, y, -north]; };
const parts = (a, b, n) => Array.from({ length: n }, (_, i) => [mix(a, b, i / n), mix(a, b, (i + 1) / n)]);
const run = (a, b, step) => parts(a, b, ceil((b - a) / step));
const opening = (s, side) => flights.some((f) => f.side === side && abs(s - f.top) < 1.1);
const underBridge = (s) => reaches.some((r) => r.open && s > r.from && s < r.to);
const planted = (s, side) => !underBridge(s) && !stairAt(s, side);

function stretch({ from, to, open }) {
  const near = shape(), light = shape(), paving = shape();
  let seed = 1 + round(from * 100);
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (list) => list[floor(chance() * list.length)];
  const leaf = () => `plain ${pick(greens)}`, rock = () => `stone ${pick(stone)}`;
  const both = [near, light];
  // Profiles run from the street down to the stream. Reverse the north bank to face the water.
  function loft(k, side, a, b, materials, profile) {
    const left = profile(a).map(([t, y]) => point(a, t, y)), right = profile(b).map(([t, y]) => point(b, t, y));
    materials.forEach((name, i) => {
      const q = [left[i], right[i], right[i + 1], left[i + 1]];
      k.quad(name, ...(side > 0 ? q.reverse() : q));
    });
  }
  function parapet(a, b, side, at, first, last) {
    for (const k of both) {
      const ring = (s) => {
        // On the cap people count as climbing a roof, and can step up 1.6 m.
        const y = street(s), t = at(s), back = t + side * 0.4, high = y + (k === light ? 1.75 : 0.96);
        return [[back, y], [back, high], [t, high], [t, y], [back, y]];
      };
      loft(k, side, a, b, [GRANITE, COPING, GRANITE, GRANITE], ring);
      for (const [s, close, dir] of [[a, first, -1], [b, last, 1]]) if (close) {
        const q = ring(s).slice(0, 4).map(([t, y]) => point(s, t, y));
        k.quad(GRANITE, ...(side === dir ? q : q.reverse()));
      }
    }
    const rim = (s) => point(s, at(s) + side * 0.2, street(s) + 0.99);
    near.bar(COPING, rim(first ? a - 0.08 : a), rim(last ? b + 0.08 : b), 0.6, 0.12);
  }
  const bands = sections({ from, to });
  const rail = (s, side) => s > from && s < to && !open && !opening(s, side);
  for (const [a, b] of bands) {
    const mid = (a + b) / 2, under = open;
    for (const side of [-1, 1]) {
      const garden = planted(mid, side), face = (s) => wall(s, side);
      const drop = (s) => under || reaches.some((r) => r.open && (s === r.from || s === r.to));
      const top = (s) => street(s) + (drop(s) ? -0.06 : 0.035);
      const path = (s) => {
        const { w, lip, inner } = section(s, side);
        return [[garden ? lip : w, walkway(s)], [inner, walkway(s)]];
      };
      // Bury the entire cap under the road, not just its inner edge.
      for (const k of [near, light, paving]) loft(k, side, a, b, [PAVING], (s) => {
        const w = face(s), outer = w + side * cap;
        return [[outer, drop(s) ? top(s) : ground(spot(s, outer)) + 0.012], [w, top(s)]];
      });
      // The bearing ledge covers the rounded edge of the abutment without offsetting the walk below.
      if (under) loft(near, side, a, b, [CONCRETE, CONCRETE], (s) => {
        const t = face(s) - side * 0.14;
        return [[face(s), top(s)], [t, top(s)], [t, top(s) - 0.22]];
      });
      if (rail(mid, side)) parapet(a, b, side, face, !rail(a - 0.01, side), !rail(b + 0.01, side));
      for (const k of both) {
        if (garden) {
          loft(k, side, a, b, [GRANITE, k === near ? SOIL : GREEN, GRANITE], (s) => {
            const { w, lip } = section(s, side);
            return [[w, top(s)], [w, ledge(s)], [lip, ledge(s)], [lip, walkway(s)]];
          });
          for (const [s, dir] of [[a, -1], [b, 1]]) if (!planted(s + dir * 0.01, side)) {
            const { w, lip } = section(s, side);
            const q = [point(s, w, walkway(s)), point(s, lip, walkway(s)), point(s, lip, ledge(s)), point(s, w, ledge(s))];
            k.quad(GRANITE, ...(dir === side ? q.reverse() : q));
          }
        } else loft(k, side, a, b, [under ? CONCRETE : GRANITE], (s) => [[face(s), top(s)], [face(s), walkway(s)]]);
      }
      if (garden) loft(near, side, a, b, [COPING, COPING], (s) => {
        const { lip } = section(s, side);
        return [[lip + side * 0.18, ledge(s) + 0.055], [lip - side * 0.095, ledge(s) + 0.055], [lip - side * 0.095, ledge(s) - 0.1]];
      });
      loft(light, side, a, b, [PAVING], path);
      loft(light, side, a, b, [ROCK], (s) => {
        const { inner, shore } = section(s, side);
        return [[inner, walkway(s)], [shore, water(s)]];
      });
      // The irregular joints meet at the same section on both sides of each slab.
      const pa = path(a)[0][0], pb = path(b)[0][0], sa = section(a, side), sb = section(b, side);
      const stoneAt = (s) => {
        const u = (s - a) / (b - a), inner = mix(sa.inner, sb.inner, u), shore = mix(sa.shore, sb.shore, u);
        const out = [[mix(pa, pb, u), walkway(s)], [inner, walkway(s)]];
        for (let i = 1; i <= 3; i++) {
          const t = i === 3 ? shore : mix(inner, shore, i / 3 + 0.065) + sin(s * 1.6 + i) * 0.045;
          out.push([t, out.at(-1)[1]], [t, i === 3 ? water(s) - 0.15 : walkway(s) - i * 0.17]);
        }
        return out;
      };
      for (const [u, v] of run(a, b, 1.35)) {
        const slab = pick([PAVING, "stone #c8c3b8", "stone #bbb7ad", "stone #c1bbae"]);
        loft(near, side, u, v, [slab, rock(), ROCK, rock(), ROCK, rock(), ROCK], stoneAt);
      }
    }
    for (const k of both) loft(k, -1, a, b, [WATER], (s) => {
      const edge = (side) => [section(s, side).shore + (k === near ? side * 0.15 : 0), water(s)];
      return [edge(-1), edge(1)];
    });
  }

  // A temporary end wall goes away when the next stretch joins this one.
  for (const [s, dir] of [[from, -1], [to, 1]]) {
    if (reaches.some((r) => dir < 0 ? r.to === s : r.from === s)) continue;
    const south = wall(s, -1), north = wall(s, 1), y = street(s);
    for (const k of both) {
      const q = [point(s, south, water(s)), point(s, north, water(s)), point(s, north, y + 0.035), point(s, south, y + 0.035)];
      k.quad(GRANITE, ...(dir > 0 ? q.reverse() : q));
    }
    const back = s + dir * cap;
    // Match every rounded corner across the end. A single long edge leaves tiny gaps
    // where a diagonal approach can miss both the path and the solid top of the wall.
    const stops = [south - cap, north + cap];
    for (const side of [-1, 1]) {
      const { w, lip, inner, shore } = section(s, side);
      stops.push(w, lip, inner, shore);
    }
    stops.sort((a, b) => a - b);
    for (const k of [near, light, paving]) loft(k, -1, min(s, back), max(s, back), stops.slice(1).map(() => PAVING), (u) =>
      stops.map((t) => [t, u === s ? y + 0.035 : ground(spot(u, t)) + 0.012]));
  }

  for (const f of flights) if (f.top >= from && f.top < to) {
    const { top, foot, side, count } = f, high = street(top) + 0.035, low = walkway(foot), half = (high + low) / 2;
    const at = (s, d, y) => point(s, wall(s, side) - side * d, y);
    const tread = (k, a, b, y, z) => {
      const wide = k === light ? 2.24 : 2.35;
      k.quad(PAVING, at(a, 0, y), at(b, 0, z), at(b, wide, z), at(a, wide, y));
    };
    for (const k of both) tread(k, top - 1.1, top + 1.1, high, high);
    const start = top - 1.1, end = foot;
    for (const [a, b, y, z] of [[end, end + f.run, low, half], [end + f.run, start - f.run, half, half], [start - f.run, start, half, high]]) {
      tread(light, a, b, y, z);
      const n = y === z ? 1 : count / 2;
      for (let j = 0; j < n; j++) {
        const u = mix(a, b, j / n), v = mix(a, b, (j + 1) / n), h = mix(y, z, (j + 1) / n);
        tread(near, u, v, h, h);
        if (y !== z) near.quad(GRANITE, at(u, 0, h), at(u, 2.35, h), at(u, 2.35, h - (z - y) / n), at(u, 0, h - (z - y) / n));
      }
      for (const d of [0.12, 2.23]) {
        near.bar(GRANITE, at(a, d, y), at(b, d, z), 0.21, 0.44);
        near.bar(RAIL, at(a, d, y + 1), at(b, d, z + 1), 0.07);
        for (const [s] of run(a, b, 1.5)) {
          const h = mix(y, z, (s - a) / (b - a));
          near.bar(RAIL, at(s, d, h), at(s, d, h + 1), 0.055);
        }
      }
      near.quad(GRANITE, at(a, 2.35, y), at(b, 2.35, z), at(b, 2.35, low - 0.05), at(a, 2.35, low - 0.05));
    }
    for (const s of [start, top + 1.1]) for (const d of [0.12, 2.23]) near.bar(RAIL, at(s, d, high), at(s, d, high + 1), 0.06);
    const q = [at(start, 2.35, low), at(top + 1.1, 2.35, low), at(top + 1.1, 2.35, high), at(start, 2.35, high)];
    near.quad(GRANITE, ...q.reverse());
    near.bar(RAIL, at(start, 2.23, high + 1), at(top + 1.1, 2.23, high + 1), 0.07);
    near.bar(RAIL, at(top + 1.1, 0.12, high + 1), at(top + 1.1, 2.23, high + 1), 0.07);
    near.quad(GRANITE, at(top + 1.1, 0, low), at(top + 1.1, 2.35, low), at(top + 1.1, 2.35, high), at(top + 1.1, 0, high));
  }

  // The road decks draw their own edges. Fill in beneath the thinner foot decks and add the fascia.
  for (const bridge of bridges) if (carries({ from, to }, bridge)) {
    const y = street((bridge.from + bridge.to) / 2), high = y - 0.05, low = y - 1.43;
    const ends = [-1, 1].map((side) => [-1, 1].map((bank) => {
      const [s] = bridge.line.map(onStream).filter(([, t]) => t * bank > 0).sort(([a], [b]) => (b - a) * side)[0];
      return spot(s, wall(s, bank) + bank * 0.35);
    }));
    const at = ([x, n], h) => [x, h, -n], ring = [ends[0][0], ...ends[1], ends[0][1]];
    near.skin(CONCRETE, [low, high].map((h) => ring.map((p) => at(p, h))), { base: true });
    for (const [a, b] of ends) {
      near.bar(CONCRETE, at(a, y - 0.77), at(b, y - 0.77), 0.38, 1.33);
      for (const h of [0.52, 1.08]) near.bar(RAIL, at(a, y + h), at(b, y + h), 0.075);
      for (let j = 0; j <= 14; j++) {
        const p = a.map((v, i) => mix(v, b[i], j / 14));
        near.bar(RAIL, at(p, high), at(p, y + 1.1), 0.075);
      }
    }
  }

  /** Rough blocks with a flat, worn top. */
  function boulder(s, t, y, length, width, height, across = false) {
    const rim = Array.from({ length: 8 }, (_, i) => {
      const a = (i + 0.5) * PI / 4, radius = (across ? 1 / cos(PI / 8) : 0.77 + chance() * 0.32) / 2;
      return [cos(a) * length * radius, sin(a) * width * radius];
    });
    const rings = [0, 0.75, 1].map((u) => rim.map(([x, z]) => {
      const scale = u === 1 ? 0.87 : 1;
      return point(s + x * scale, t + z * scale, y - height * (1 - u));
    }));
    near.skin(rock(), rings);
    if (across) {
      const top = rim.map(([x, z]) => point(s + x * 0.7, t + z * 0.7, y));
      for (let i = 1; i < top.length - 1; i++) light.tri(ROCK, top[0], top[i], top[i + 1]);
    }
  }
  const fords = D.stones.map(({ line }) => line.map(onStream)).filter(([p]) => p && p[0] >= from && p[0] < to);
  for (const line of fords) {
    const route = line.map(([s, t]) => [t, s]).sort(([a], [b]) => a - b), s = route[1][1];
    const a = section(s, -1).shore, b = section(s, 1).shore, n = round((b - a) / 1.28);
    for (const [u, v] of parts(a, b, n)) {
      const t = (u + v) / 2, at = along(route, t);
      boulder(at, t, water(at) + 0.15, 1.05 + chance() * 0.4, (v - u - 0.35) / 0.87, 0.61, true);
    }
  }

  /** The blades arch outward, then the tips bend back down. */
  function tuft(s, t, y, height, n, spread, iris = false) {
    for (let j = 0; j < n; j++) {
      const a = chance() * PI * 2, dx = cos(a), dt = sin(a), h = height * (0.55 + chance() * 0.45);
      const w = 0.025 + chance() * 0.055, bend = spread * (0.35 + 0.65 * chance()), color = leaf();
      const p = (d, offset, up) => point(s + dx * d - dt * offset, t + dt * d + dx * offset, y + up);
      const left = p(bend * 0.56, w, h * 0.92), right = p(bend * 0.56, -w, h * 0.92);
      near.quad(color, p(0, w * 0.6, 0), p(0, -w * 0.6, 0), right, left);
      near.tri(color, left, right, p(bend, 0, h * (0.58 + chance() * 0.42)));
      if (iris && j === 0) near.tri("plain #9991b0", left, right, p(bend * 0.5, 0, h + 0.09));
    }
  }
  /** Boughs arch out from a leaning trunk, and thin strands hang from them in uneven curtains. */
  function willow(s, t, y, shore) {
    const h = (shore ? 6.6 : 5.4) + chance(), split = [s + 0.3, t + 0.15, y + h * 0.5];
    const crown = ["plain #6f8a45", "plain #7d9850", "plain #8ca45a", "plain #5f7b3d", "plain #98ab63"];
    near.bar("plain #635543", point(s, t, y - 0.15), point(...split), 0.27);
    const both = (color, p, q, r) => { near.tri(color, p, q, r); near.tri(color, p, r, q); };
    for (let j = 0; j < 10; j++) {
      const a = j * 2.4 + chance() * 0.7, reach = 1.3 + chance() * 1.35, peak = h * (0.84 + chance() * 0.16);
      const bough = (u) => [split[0] + cos(a) * reach * u, split[1] + sin(a) * reach * u, mix(split[2], y + peak, sin(min(1, u * 1.45) * PI / 2)) - max(0, u - 0.6) * 1.1];
      for (let k = 0; k < 4; k++) near.bar("plain #75664f", point(...bough(k / 4)), point(...bough((k + 1) / 4)), 0.13 - k * 0.025);
      for (let i = 0; i < 17; i++) {
        const [u, v, top] = bough(0.3 + chance() * 0.75), turn = a + (chance() - 0.5) * 2.6, out = 0.25 + chance() * 0.55;
        const from = [u + (chance() - 0.5) * 0.9, v + (chance() - 0.5) * 0.9, top + chance() * 0.35];
        const drop = min(from[2] - y - 1.1, 1.3 + chance() * 2.4), face = chance() * PI, wide = 0.07 + chance() * 0.09, color = pick(crown);
        // Out and over first, then almost straight down.
        const at = (n, w) => point(from[0] + cos(turn) * out * sin(n * PI / 2) + cos(face) * w, from[1] + sin(turn) * out * sin(n * PI / 2) + sin(face) * w,
          from[2] + 0.22 * sin(min(1, n * 4) * PI) - drop * n ** 1.35);
        const rows = [0, 0.16, 0.42, 0.72].map((n, e) => [at(n, -wide * [0.5, 1.5, 1.15, 0.8][e]), at(n, wide * [0.5, 1.5, 1.15, 0.8][e])]);
        for (let e = 1; e < rows.length; e++) {
          both(color, rows[e - 1][0], rows[e - 1][1], rows[e][1]);
          both(color, rows[e - 1][0], rows[e][1], rows[e][0]);
        }
        both(pick(crown), rows[3][0], rows[3][1], at(1, 0));
      }
    }
    // Loose leaves close the top of the crown.
    for (let i = 0; i < 90; i++) {
      const a = chance() * PI * 2, r = 1.9 * chance() ** 0.6, size = 0.22 + chance() * 0.3, face = chance() * PI * 2;
      const c = [split[0] + cos(a) * r, split[1] + sin(a) * r, y + h * 0.99 - r * r * 0.27 - chance() * 0.55];
      const p = (n, up) => point(c[0] + cos(face + n) * size, c[1] + sin(face + n) * size, c[2] + up);
      both(pick(crown), p(0, 0.08), p(2.1, -0.2), p(4.2, (chance() - 0.7) * 0.5));
    }
  }
  // Roots follow the chords of the paving, not the curve between their ends.
  function bank(s, side) {
    const [a, b] = bands.find(([a, b]) => a <= s && b >= s), u = (s - a) / (b - a);
    const left = section(a, side), right = section(b, side);
    const at = (key) => mix(left[key], right[key], u);
    return { w: at("w"), lip: at("lip"), shore: at("shore"), inner: at("inner") };
  }
  const trees = [];
  for (const side of open ? [] : [-1, 1]) {
    const sites = [], bends = [];
    for (let s = from + 0.55; s < to - 0.55; s += 0.135 + chance() * 0.085) {
      const { w, lip } = bank(s, side);
      if (planted(s, side) && planted(s - 0.65, side) && planted(s + 0.65, side)) {
        const t = mix(w, lip, 0.24 + chance() * 0.55), y = ledge(s);
        tuft(s, t, y, 0.3 + chance() * 1.2, 8, min(0.54, abs(lip - t) + 0.1));
        if (sin(s * 0.97 + side) + 0.5 * sin(s * 2.32) + chance() > 0.13) {
          const length = 0.7 + 0.42 * sin(s * 1.5) + chance() * 0.18;
          for (let i = 0; i < 6; i++) {
            const a = s + chance() * 0.21, d = max(0.5, length - chance() * 0.25), edge = bank(a, side).lip;
            const p = (x, out, up) => point(a + x, edge - side * out, y + up);
            const left = p(-0.07, 0.14, -d * 0.32), right = p(0.07, 0.14, -d * 0.32);
            near.quad(leaf(), p(-0.05, -0.12, 0.09), p(0.05, -0.12, 0.09), right, left);
            near.tri(leaf(), left, right, p(chance() * 0.14 - 0.07, 0.09, -d));
          }
        }
        if (chance() < 0.6) {
          const h = 0.32 + chance() * 1.06;
          near.skin(leaf(), [0, 0.57, 1].map((u) => Array.from({ length: 6 }, (_, i) => {
            const a = i * PI / 3, r = (u === 1 ? 0.23 : 0.46) * (0.78 + chance() * 0.34);
            return point(s + cos(a) * r * 1.35, mix(w, lip, 0.5) + sin(a) * r, y + u * h);
          })));
        }
        if (s > from + 3 && s < to - 3 && !stairAt(s - 3, side) && !stairAt(s + 3, side)) sites.push({ s, t: (w + lip) / 2, y, width: abs(w - lip) });
      }
    }
    // Leave runs of steps open, notably at the ford and at the foot of the stairs.
    const drift = (s) => sin(s * 0.46 + side * 1.9) + 0.36 * sin(s * 0.93 - side) > -0.52
      && !fords.some((line) => abs(line[1][0] - s) < 1.65) && !flights.some((f) => side === f.side && abs(s - f.foot) < 2);
    const pocket = (s) => {
      const { shore, inner } = bank(s, side), room = abs(inner - shore);
      const width = min(room - 0.24, 0.95 + 0.32 * sin(s * 0.86 + side) + 0.13 * sin(s * 1.6));
      return { shore, width, y: water(s) + 0.59 };
    };
    let length = 0;
    for (const [a, b] of run(from + 0.55, to - 0.55, 0.48)) {
      const s = (a + b) / 2;
      if (!drift(s)) continue;
      length += b - a;
      const soil = (u) => {
        const { shore, width, y } = pocket(u), t = shore + side * width;
        return [[t, water(u) + 0.1], [t, y], [shore, y - 0.22], [shore, water(u) - 0.06]];
      };
      loft(near, side, a, b, [SOIL, SOIL, ROCK], soil);
      for (const [u, dir] of [[a, -1], [b, 1]]) if (u <= from + 0.56 || u >= to - 0.56 || !drift(u + dir * (b - a) / 2)) {
        const q = soil(u).map(([t, y]) => point(u, t, y));
        near.quad(SOIL, ...(dir === side ? q : q.reverse()));
      }
      const { shore, width, y } = pocket(s);
      for (let j = 0; j < 3; j++) {
        const u = chance() * 0.8 + 0.1;
        tuft(s + chance() * 0.4 - 0.2, shore + side * width * u, y - 0.24 * (1 - u) - 0.05,
          0.5 + 1.1 * chance(), 7, min(0.46, width * 0.44), chance() < 0.18);
      }
      if (chance() < 0.71) {
        const h = 0.18 + chance() * 0.32;
        boulder(s, shore - side * 0.07, water(s) + h, h * 2.35, h * 1.75, h + 0.18);
      }
      if (s > from + 3 && s < to - 3 && width > 0.86) bends.push({ s, t: shore + side * width / 2, y: y - 0.11, width, shore: true });
    }
    console.log(`${side > 0 ? "North" : "South"} shore: ${round(100 * length / (to - from))}% planted.`);
    const widest = (a, b) => b.width - a.width;
    if (sites.length) trees.push(sites.sort(widest)[0]);
    if (bends.length) trees.push(...bends);
  }
  const ledges = trees.filter((p) => !p.shore), bend = trees.filter((p) => p.shore && ledges.every((q) => hypot(p.s - q.s, p.t - q.t) > 6)).sort((a, b) => b.width - a.width)[0];
  if (bend) ledges.push(bend);
  for (const { s, t, y, shore } of ledges) willow(s, t, y, shore);
  if (!open) console.log(`${ledges.length} willows.`);
  const ends = [from, ...bands.map(([, b]) => b)];
  const outline = [-1, 1].flatMap((side) => (side < 0 ? ends : [...ends].reverse()).map((s) => spot(s, wall(s, side))));
  return { near, light, paving, outline };
}

function detail(k, [x, north], base) {
  const out = soup();
  for (const [name, list] of k.sets) {
    const [words, hex] = name.split(" #"), kind = surfaceOf({ name: words }), color = parseInt(hex, 16);
    for (let i = 0; i < list.length; i += 9) {
      const [a, b, c] = [0, 3, 6].map((j) => list.slice(i + j, i + j + 3)), normal = cross(sub(b, a), sub(c, a));
      if (hypot(...normal) < 1e-5) continue;
      const n = unit(normal);
      for (const q of [a, b, c]) {
        out.position.push(q[0] - x, q[1] - base, q[2] + north);
        out.normal.push(...n); out.uv.push(0, 0); out.color.push(color);
      }
      out.kind.push(kind); out.under.push(kind); out.picture.push(0); out.flat.push(0);
    }
  }
  return out;
}

/** Keep the exact edges, especially the narrow parapet and the gap at the stair. */
function distant(k, [x, north], base) {
  const corners = [], faces = [], seen = new Map();
  let previous = [0, 0, 0];
  for (const [name, list] of k.sets) {
    const face = [name.slice(-7), "plain"];
    for (let i = 0; i < list.length; i += 3) {
      const q = [list[i] - x, list[i + 1] - base, -list[i + 2] - north].map((v) => round(v * 10));
      const key = q.join();
      if (!seen.has(key)) {
        seen.set(key, seen.size);
        corners.push(...q.map((v, j) => v - previous[j]));
        previous = q;
      }
      face.push(seen.get(key));
    }
    faces.push(face);
  }
  return { corners, faces };
}

function checkCap({ from, to }, paving, outline) {
  const roof = roofsOf([...paving.sets.values()]), solid = { low: -Infinity, high: Infinity };
  const start = reaches.some((r) => r.to === from) ? from : from - cap - 1, end = reaches.some((r) => r.from === to) ? to : to + cap + 1;
  let missing = 0, looked = 0;
  for (let s = start; s <= end; s += 0.25) for (let t = wall(s, -1) - cap - 1; t <= wall(s, 1) + cap + 1; t += 0.25) {
    const p = spot(s, t);
    if (ground(p) >= street(s) - 0.15 || inside(p, outline) || ((s === from || s === to) && channel([s, t]))) continue;
    looked++;
    if (roof(solid, p[0], -p[1]) < street(s) - 0.1) missing++;
  }
  console.log(`Cap: ${missing} of ${looked} ramp samples uncovered.`);
  if (missing) throw new Error("A ground ramp shows outside the paving.");
}

const source = "https://www.openstreetmap.org/copyright";
const notes = "Walls, water, paths, stairs, stepping stones and bridge outline from OpenStreetMap. Heights are estimated from the old ground, with water 5 m below the street. The wall split, curves of the shore, steps, planting, colors and bridge thickness are estimates. Temporary walls close the ends of this trial. Drawing: https://github.com/william-wei-zhu/opencities/blob/main/site/scripts/art/cheonggyecheon.mjs";
function abutment({ ends, dx, dy, side, from, to }) {
  const k = shape(), at = (i, depth, y) => [ends[i][0] + depth * dx, y, -ends[i][1] - depth * dy];
  const ring = (height) => {
    const a = height(from), b = height(to), points = [at(0, 0, a), at(1, 0, b), at(1, 1.2, b), at(0, 1.2, a)];
    return side > 0 ? points : points.reverse();
  };
  k.skin(CONCRETE, [ring(bed), ring((s) => street(s) - 0.1)], { base: true });
  return k;
}
const chosen = process.argv.slice(2), wanted = (id) => !chosen.length || chosen.includes(id);
for (const id of chosen) if (id !== "trees" && !models.some((r) => r.id === id)) throw new Error(`Unknown stretch: ${id}`);
prepare(scene);
for (const r of models) {
  const { id, name, from, to } = r, here = spot((from + to) / 2).map((v) => round(v * 10) / 10);
  if (!wanted(id)) {
    if (existsSync(`${folder}models/${id}.json`)) scene = put(scene, json(`models/${id}.json`));
    continue;
  }
  const base = hills.low + round(10 * (bed(to) - hills.low)) / 10 - (r.ends ? 0.4 : 0);
  const { light, near, paving, outline } = r.ends ? { light: abutment(r) } : stretch(r);
  if (near) checkCap(r, paving, outline);
  const model = { id, name, building: `r${D.river}`, by: "andyszy", at: degrees(here), source, license: "ODbL-1.0", ...(near && { near: true }), ...(r.open && { open: true }), partly: true, replaces: [], notes, ...distant(light, here, base) };
  scene = put(scene, model);
  const bad = checkModel(model, `${id}.json`, { center, reach: scene.reach, outlines: outlinesOf(scene) });
  if (bad.length) throw new Error(bad.join("\n"));
  const count = model.faces.reduce((n, f) => n + (f.length - 2) / 3, 0);
  if (near) {
    const foot = scene.models.find((m) => m.name === id).foot / 10;
    const { full, small, faces, smallFaces } = await packNear(detail(near, here, hills.low + foot), { spots: [] });
    console.log(`${id}: ${count} light triangles; ${faces} full, ${round(full.length / 1024)} KB; ${smallFaces} phone, ${round(small.length / 1024)} KB.`);
    writeFileSync(`${folder}near/${id}.bin`, full);
    writeFileSync(`${folder}near/${id}-small.bin`, small);
  } else console.log(`${id}: ${count} light triangles.`);
  saveModel(folder, model);
}
writeFileSync(folder + "scene.json", JSON.stringify(scene));
if (models.some((m) => wanted(m.id))) {
  const facts = json("facts.json");
  const id = `r${D.river}`;
  facts[id] = { ...facts[id], name: "Cheonggyecheon" };
  writeFileSync(folder + "facts.json", `{\n${Object.entries(facts).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}\n}\n`);
}
if (wanted("trees")) {
  const file = folder + "trees.bin", data = readFileSync(file), kept = [];
  for (let i = 0; i < data.length; i += 6) {
    const q = onStream([data.readInt16LE(i) / 2, data.readInt16LE(i + 2) / 2]);
    if (!q || !channel(q)) kept.push(data.subarray(i, i + 6));
  }
  const gone = data.length / 6 - kept.length;
  if (gone) writeFileSync(file, Buffer.concat(kept));
  console.log(`${gone} trees removed from the channel.`);
}
