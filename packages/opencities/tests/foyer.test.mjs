import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkInterior } from "../src/check.mjs";
import { fieldOf, HAND, handSkin, PHONE } from "../src/engine/foyer/hand.ts";
import { atTable, atWayOut, CHAIR, CHAIRS, CUTS, FREE, freeFar, GLASS, MINE, onRing, open, OUTLINE, POSTS, ROUND, STANDING, START, TABLE, TABLES, within } from "../src/engine/foyer/plan.ts";
import { keepIn } from "../src/engine/room.ts";

const file = JSON.parse(readFileSync(new URL("../../../places/fr/marmande/interiors/w155656930.json", import.meta.url), "utf8")), room = { outline: OUTLINE, columns: ROUND };
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test("the common room is a crescent along the glass, and its file says the same as its plan", () => {
  let area = 0; OUTLINE.forEach(([x, y], i) => { const [u, v] = OUTLINE[(i + 1) % OUTLINE.length]; area += (x * v - u * y) / 2; });
  assert.ok(Math.abs(area) > 130 && Math.abs(area) < 175, `${area}`);
  // Nowhere deeper than about 8 m from the glass to the wall.
  for (let a = CUTS[0]; a < CUTS.at(-1); a += 0.02) { let deep = 0; while (within(onRing(GLASS.r - 0.01 - deep, a))) deep += 0.05; assert.ok(deep < 9, `${a} ${deep}`); }
  assert.deepEqual(file.outline, OUTLINE); assert.deepEqual(file.columns, ROUND);
  assert.deepEqual(file.start.at, [START.x, -START.z].map((v) => +v.toFixed(2)));
  assert.equal(CUTS.length, 18); assert.equal(POSTS.length, 5);
});

test("the tables are full of pupils, but for the one that is free", () => {
  assert.equal(TABLES.at(-1), FREE);
  for (let i = 0; i < TABLES.length - 1; i++) assert.ok(CHAIRS.filter((c) => c.table === i && c.taken).length >= 3, `table ${i}`);
  assert.equal(CHAIRS.filter((c) => c.table === -1).length, 4); assert.ok(CHAIRS.every((c) => c.table >= 0 || !c.taken));
  for (const t of TABLES) { assert.ok(within(t, TABLE.r + 0.5)); for (const o of TABLES) assert.ok(o === t || between(t, o) > 2.8); }
  for (const c of CHAIRS) { assert.ok(within(c, 0.25), JSON.stringify(c)); for (const o of CHAIRS) assert.ok(o === c || between(c, o) > 0.55, JSON.stringify([c, o])); for (const p of POSTS) assert.ok(between(c, p) > p.r + 0.25); }
  for (const p of STANDING) { assert.ok(within(p, 0.3)); for (const c of CHAIRS) assert.ok(between(c, p) > 0.6, JSON.stringify([c, p])); }
  assert.ok(Math.abs(between(MINE, FREE) - CHAIR.from) < 1e-9 && CHAIRS.some((c) => c.table === -1 && between(c, MINE) < 0.01));
});

test("someone can walk to every table, and nobody walks through a wall or a table", () => {
  const step = 0.15, seen = new Set(), next = [[Math.round(START.x / step), Math.round(START.z / step)]], near = new Set();
  while (next.length) {
    const [i, j] = next.pop(), key = `${i},${j}`, p = { x: i * step, z: j * step }; if (seen.has(key)) continue; seen.add(key);
    keepIn(room, p, 0.3); if (Math.hypot(p.x - i * step, p.z - j * step) > 0.02) continue;
    TABLES.forEach((t, n) => { if (between(t, p) < 1.6) near.add(n); }); if (atTable(p)) near.add("free");
    next.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  assert.equal(near.size, TABLES.length + 1);
  let state = 7; const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 200; run++) { const p = { x: START.x, z: START.z }; let way = 0; for (let i = 0; i < 300; i++) { if (i % 25 === 0) way = random() * 7; p.x += Math.sin(way) * 0.09; p.z += Math.cos(way) * 0.09; keepIn(room, p, 0.3); assert.ok(within(p, 0.1), `${p.x} ${p.z}`); assert.ok(TABLES.every((t) => between(t, p) > TABLE.r)); } }
});

test("the camera stays in the room, wherever someone stands and looks", () => {
  for (let a = CUTS[0]; a < CUTS.at(-1); a += 0.09) for (let r = 9; r < GLASS.r; r += 0.7) {
    const p = onRing(r, a); if (!within(p, 0.3)) continue; keepIn(room, p, 0.3);
    for (let w = 0; w < 6.3; w += 0.5) for (const up of [-0.3, 0.1, 0.5, 1.1]) { const aim = { x: p.x, y: 1.55, z: p.z }, back = { x: Math.sin(w) * Math.cos(up), y: Math.sin(up), z: Math.cos(w) * Math.cos(up) }, far = freeFar(aim, back, 3.2); if (far > 0.31) assert.ok(open({ x: aim.x + back.x * far, y: aim.y + back.y * far, z: aim.z + back.z * far })); }
  }
});

test("they arrive at the doors, and the free table is not beside them", () => { assert.ok(atWayOut(START) && !atTable(START) && !atWayOut(FREE) && atTable(MINE)); });

test("the hands hold the phone without covering its screen", () => {
  const field = fieldOf(HAND, 0.0065), { position, normal, index } = handSkin(0.0024);
  for (let x = 0; x <= PHONE.screen.x; x += 0.004) for (let y = -PHONE.screen.y; y <= PHONE.screen.y; y += 0.004) for (let z = PHONE.z; z < 0.03; z += 0.004) assert.ok(field(x, y, z) > 0, `${x} ${y} ${z}`);
  assert.ok(index.length / 3 > 3000 && index.every((i) => i < position.length / 3) && normal.every(Number.isFinite) && position.every(Number.isFinite));
  // Every side of a triangle belongs to just one other one, but where the arm ends inside the sleeve.
  const sides = new Map(); for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) { const a = index[i + k], b = index[i + ((k + 1) % 3)], key = a < b ? `${a},${b}` : `${b},${a}`; sides.set(key, (sides.get(key) ?? 0) + 1); }
  for (const [key, n] of sides) if (n !== 2) assert.ok(key.split(",").every((v) => position[v * 3 + 1] < -0.15), `${key} ${n}`);
});

test("the room's file is in order, and the phone shows only a page with a secure address", () => {
  const known = new Set([file.id]), of = (more) => checkInterior({ ...file, ...more }, `${file.id}.json`, known).join();
  assert.equal(of({}), ""); assert.match(of({ phone: { name: "Game", url: "http://example.org" } }), /https/); assert.match(of({ phone: { url: "https://example.org" } }), /phone/); assert.match(of({ lookout: [1] }), /lookout/);
});
