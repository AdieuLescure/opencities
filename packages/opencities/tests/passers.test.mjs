import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { LOOKS } from "../src/engine/explore/looks.ts";
import { crowdOf, joined, MOST, passersOf, pathsAlong, SEEN } from "../src/engine/explore/passers.ts";

// A street along x, 6 m wide, with a sidewalk of 2 m and a curb on both sides. A tree stands on one of them.
const surface = (x, z) => { const o = Math.abs(z); return Math.abs(x) > 100 ? null : o < 3 ? "road" : o < 3.2 ? "curb" : o < 5.2 ? "walk" : null; };
const land = { surface, ground: (x, z) => (Math.abs(z) > 3 ? 0.14 : 0) + x * 0.02, free: (x, z) => !(z > 0 && Math.abs(x - 40) < 1) };
const piece = { road: 0, width: 6, rank: 6, walk: 0, ax: -100, az: 0, dx: 1, dz: 0, from: 0, long: 200 };
const seeded = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const people = (seed = 7) => passersOf(new THREE.Scene(), {}, { near: () => [piece] }, land, { random: seeded(seed), town: () => 1 });

test("paths keep to the sidewalk, and break off where something stands", () => {
  const right = pathsAlong(piece, 1, land), left = pathsAlong(piece, -1, land);
  assert.equal(right.length, 2);
  assert.equal(left.length, 1);
  for (const p of [...right, ...left]) for (const s of p.line) assert.equal(surface(s.x, s.z), "walk");
  assert.ok(joined({ x: 0, z: 4 }, { x: 5, z: 4 }, land));
  assert.ok(!joined({ x: 0, z: 4 }, { x: 0, z: -4 }, land), "not across the roadway");
});

test("fewer people are out at night, in the rain and in the country", () => {
  assert.ok(crowdOf(1, 0, 0) > 4 * crowdOf(1, 1, 0) && crowdOf(1, 0, 0) > crowdOf(1, 0, 1) && crowdOf(0.1, 0, 0) < crowdOf(0.9, 0, 0) / 4);
});

test("people walk without sliding, on the sidewalk, and with knees that reach", () => {
  const all = people(), me = [{ x: 0, z: 0, r: 0.3 }], day = { night: 0, rain: 0, snow: 0 }, held = new Map();
  let slid = 0, off = 0, steps = 0, moved = 0, loose = 0;
  all.follow(0, 0, 0, 0, me, day);
  for (let i = 0; i < 60 * 60; i++) {
    const was = new Map(all.people.map((p) => [p, { x: p.at.x, z: p.at.z }]));
    all.follow(0, 0, 0, 1 / 60, me, day);
    for (const p of all.people) {
      const w = was.get(p); if (w) moved += Math.hypot(p.at.x - w.x, p.at.z - w.z);
      if (surface(p.at.x, p.at.z) !== "walk") off++;
      steps++;
      p.feet.forEach((f, k) => {
        const h = held.get(f);
        if (f.down && h?.down) slid = Math.max(slid, Math.hypot(f.x - h.x, f.z - h.z));
        held.set(f, { down: f.down, x: f.x, z: f.z });
        // The knee is as far from the ankle as the shin is long, or the leg would stretch.
        const n = p.knees[k], long = Math.hypot(n.x - f.ax, n.y - f.ay, n.z - f.az) / p.looks.size;
        loose = Math.max(loose, Math.abs(long - 0.41));
      });
    }
  }
  assert.ok(all.people.length > 5 && all.people.length <= MOST, `${all.people.length} people`);
  assert.ok(moved > 500, `they went ${moved.toFixed(0)} m`);
  assert.ok(slid < 0.012, `a foot slid ${(slid * 1000).toFixed(1)} mm in one picture`);
  assert.ok(off / steps < 0.002, `${off} of ${steps} times off the sidewalk`);
  assert.ok(loose < 0.03, `a shin stretched by ${(loose * 100).toFixed(1)} cm`);
  assert.equal(all.mesh.geometry.instanceCount, all.people.length);
  for (const p of all.people) assert.ok(Math.hypot(p.at.x, p.at.z) <= SEEN + 16);
});

test("people keep apart and step out of the way of a car", () => {
  const all = people(11), day = { night: 0, rain: 0, snow: 0 };
  let close = 0, hit = 0, n = 0;
  all.follow(0, 0, 0, 0, [], day);
  for (let i = 0; i < 40 * 60; i++) {
    const car = { x: -60 + i * 0.05, z: 4.2, r: 0.9 };
    all.follow(0, 0, 0, 1 / 60, [car], day);
    all.people.forEach((p, a) => { n++; if (i > 60 && Math.hypot(p.at.x - car.x, p.at.z - car.z) < 1) hit++; for (const q of all.people.slice(a + 1)) if (Math.hypot(p.at.x - q.at.x, p.at.z - q.at.z) < 0.35) close++; });
  }
  assert.equal(hit, 0);
  assert.ok(close / n < 0.004, `${close} of ${n} times inside another`);
});

test("people cross at a painted crossing, only when the cars let them", () => {
  const zebra = { x: 0, z: 0, dx: 1, dz: 0, width: 6, busy: 0 }; let free = false, on = 0, over = 0, most = 0;
  const all = passersOf(new THREE.Scene(), {}, { near: () => [piece] }, land, { random: seeded(9), town: () => 1, crossings: { list: [zebra], clear: () => free } }), side = new Map(), me = [{ x: 0, z: 60, r: 0.3 }], day = { night: 0, rain: 0, snow: 0 };
  const run = (s) => { for (let i = 0; i < s * 30; i++) { all.follow(0, 0, 0, 1 / 30, me, day); most = Math.max(most, zebra.busy); for (const p of all.people) { const { x, z } = p.at; if (Math.abs(z) < 2.9) { on++; assert.ok(Math.abs(x) < 4, "only on the crossing"); } else { const s_ = Math.sign(z); if (side.has(p) && side.get(p) !== s_) over++; side.set(p, s_); } } } };
  run(240); assert.equal(on, 0, "nobody steps onto the roadway"); assert.ok(most > 0, "but some want to cross");
  free = true; run(1500); assert.ok(over > 2, `${over} crossed`); assert.ok(on > 100 && zebra.busy <= 1, "and nobody is left waiting");
});

test("nobody stays stuck where a sidewalk ends", () => {
  const all = people(9), day = { night: 0, rain: 0, snow: 0 }, still = new Map(); let worst = 0;
  for (let i = 0; i < 480 * 30; i++) { all.follow(0, 0, 0, 1 / 30, [{ x: 0, z: 60, r: 0.3 }], day); for (const p of all.people) { const was = still.get(p); if (!was || Math.hypot(was.x - p.at.x, was.z - p.at.z) > 1.5) still.set(p, { x: p.at.x, z: p.at.z, i }); else worst = Math.max(worst, i - was.i); } }
  assert.ok(worst < 40 * 30, `someone stands for ${worst / 30} s`);
});

/** Skeletons as `folk.ts` makes them, without the figures. */
const dressed = () => {
  const shoe = { high: 0.13, heel: -0.07, toe: 0.13, toeHigh: 0.04, tip: 0.2 }, many = new Map();
  return { here: true, complete: true, failed: false, draw() {}, dispose() {}, dress(child, others, random) {
    const list = LOOKS.filter((l) => Boolean(l.child) === child), count = (l) => [...others].filter((o) => o.puppet?.look === l).length, least = Math.min(...list.map(count)), look = list.filter((l) => count(l) === least)[Math.floor(random() * list.filter((l) => count(l) === least).length)];
    many.set(look, true); return { look, size: look.size, shoes: [{ ...shoe }, { ...shoe }], rest: [0, 1].map((k) => ({ wide: (k ? -1 : 1) * 0.105, ahead: 0, out: 0 })) };
  }, many };
};
test("everybody wears something else, children stay with a grown-up, runners run, and no shoe slides", () => {
  const folk = dressed(), all = passersOf(new THREE.Scene(), {}, { near: () => [piece] }, land, { random: seeded(5), town: () => 8, folk }), day = { night: 0, rain: 0, snow: 0 }, held = new Map();
  let slid = 0, off = 0, n = 0, away = 0, kids = 0, close = 0, most = 0;
  for (let i = 0; i < 90 * 60; i++) {
    all.follow(0, 0, 0, 1 / 60, [{ x: 0, z: 0, r: 0.3 }], day);
    if (i === 10) { const worn = all.people.map((p) => p.puppet.look), out = (child) => { const l = worn.filter((w) => Boolean(w.child) === child), many = LOOKS.filter((w) => Boolean(w.child) === child).map((w) => l.filter((v) => v === w).length); return Math.max(...many) - Math.min(...many); }; assert.ok(all.people.length > 25, `${all.people.length} people`); assert.ok(out(false) <= 1 && out(true) <= 1, "nobody twice before everybody was there once"); }
    for (const p of all.people) {
      n++; if (surface(p.at.x, p.at.z) !== "walk") off++;
      // Someone who turns round spins on the ball of the foot, so that is what has to stay.
      p.feet.forEach((f, k) => { const h = held.get(f), { toe } = p.puppet.shoes[k], x = f.x + Math.sin(f.turn) * toe, z = f.z + Math.cos(f.turn) * toe; if (f.down && h?.down) slid = Math.max(slid, Math.hypot(x - h.x, z - h.z) * p.puppet.size); held.set(f, { down: f.down, x, z }); });
      if (p.lead) { kids++; assert.ok(all.people.includes(p.lead), "no child is alone"); const d = Math.hypot(p.at.x - p.lead.at.x, p.at.z - p.lead.at.z); most = Math.max(most, d); if (d > 2) away++; if (d < 0.25) close++; }
    }
  }
  assert.ok(kids > 1000 && away / kids < 0.03, `${away} of ${kids} times over 2 m away, at most ${most.toFixed(1)} m`);
  assert.ok(close / kids < 0.004, `${close} of ${kids} times inside the grown-up`);
  assert.ok(slid < 0.001, `a foot slid ${(slid * 1000).toFixed(1)} mm in one picture`);
  assert.ok(off / n < 0.004, `${off} of ${n} times off the sidewalk`);
});

test("runners run, and go past whoever walks", () => {
  const all = passersOf(new THREE.Scene(), {}, { near: () => [piece] }, land, { random: seeded(8), town: () => 1.6, folk: dressed() }), day = { night: 0, rain: 0, snow: 0 }, pace = new Map();
  for (let i = 0; i < 90 * 60; i++) { all.follow(0, 0, 0, 1 / 60, [{ x: 0, z: 60, r: 0.3 }], day); for (const p of all.people) if (p.puppet.look.runs) { const s = pace.get(p) ?? []; s.push(p.speed); pace.set(p, s); } }
  const speeds = [...pace.values()].map((l) => l.sort((a, b) => a - b)[l.length >> 1]);
  assert.ok(speeds.length > 1 && speeds.every((s) => s > 2.4), `runners go ${speeds.map((s) => s.toFixed(1))} m/s`);
});
