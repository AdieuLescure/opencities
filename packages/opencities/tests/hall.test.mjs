import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkInterior } from "../src/check.mjs";
import { atWayOut, BAY, blocks, ceilingOver, CHORD, COURT, freeFar, HALF, keepIn, LOBBY, open, seats, START, WAYS } from "../src/engine/hall/plan.ts";
import { beside } from "../src/engine/pick.ts";

const hall = JSON.parse(readFileSync(new URL("../../../places/fr/marmande/interiors/w155661176.json", import.meta.url), "utf8"));

test("the hall is as large as it was measured, and a handball court fits with room around it", () => {
  assert.ok(Math.abs(2 * HALF.x - 16 * BAY) < 1e-9 && Math.abs(2 * HALF.x - 44) < 0.5 && Math.abs(2 * HALF.z - 25) < 0.5);
  assert.ok(CHORD >= 6 && ceilingOver(HALF.z) > 6);
  assert.deepEqual([COURT.x * 2, COURT.z * 2, COURT.goal * 2, COURT.high, COURT.area, COURT.free, COURT.seven], [40, 20, 3, 2, 6, 9, 7]);
  assert.ok(HALF.x - COURT.x >= 2 && HALF.z - Math.abs(COURT.middle) - COURT.z >= 1);
  // Nothing solid stands on the court but the posts on its goal lines.
  for (const b of blocks()) assert.ok(Math.abs(b.x0 + b.x1) / 2 >= COURT.x - 0.01 || b.z1 <= COURT.middle - COURT.z || b.z0 >= COURT.middle + COURT.z, JSON.stringify(b));
});

test("120 people can sit, each on a seat of their own", () => {
  const all = seats();
  assert.equal(all.length, 120);
  assert.equal(new Set(all.map((s) => `${s.x.toFixed(2)},${s.z.toFixed(2)}`)).size, 120);
  for (const s of all) assert.ok(s.z > -HALF.z && s.z < COURT.middle - COURT.z && s.y > 0);
});

test("nobody leaves the hall but through the lobby, and nobody ends up in something solid", () => {
  let state = 7; const random = () => (state = (state * 16807) % 2147483647) / 2147483647, solid = blocks();
  for (let run = 0; run < 400; run++) {
    const p = { x: START.x, z: START.z }; let way = random() * 7;
    for (let i = 0; i < 400; i++) {
      if (i % 25 === 0) way = random() * 7;
      p.x += Math.sin(way) * 0.21; p.z += Math.cos(way) * 0.21; keepIn(p, 0.32);
      assert.ok(Math.abs(p.z) <= HALF.z - 0.32 + 1e-6 && p.x >= -HALF.x + 0.32 - 1e-6 && p.x <= HALF.x + LOBBY, `${p.x} ${p.z}`);
      if (p.x > HALF.x) assert.ok(p.z > WAYS.lobby.from && p.z < WAYS.lobby.to);
      for (const b of solid) assert.ok(!(p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1), `in something at ${p.x} ${p.z}`);
    }
  }
});

test("the camera stays in the room, wherever someone stands and looks", () => {
  for (let x = -HALF.x + 0.4; x < HALF.x; x += 1.7) for (let z = -HALF.z + 0.4; z < HALF.z; z += 1.3) for (let a = 0; a < 6.3; a += 0.4) for (const up of [-0.4, 0, 0.5, 1.1]) {
    const p = { x, z }; keepIn(p, 0.32);
    const back = { x: Math.sin(a) * Math.cos(up), y: Math.sin(up), z: Math.cos(a) * Math.cos(up) }, aim = { x: p.x, y: 1.45, z: p.z }, far = freeFar(aim, back, 3.9);
    if (far > 0.31) assert.ok(open({ x: aim.x + back.x * far, y: aim.y + back.y * far, z: aim.z + back.z * far }));
  }
});

test("they arrive at the way out, and only there it leads out", () => {
  assert.ok(atWayOut(START));
  assert.ok(!atWayOut({ x: 0, z: 0 }) && !atWayOut({ x: HALF.x - 0.5, z: 5 }));
});

test("only its door leads in, not every wall, and its file is in order", () => {
  const known = new Set([hall.id]);
  assert.deepEqual(checkInterior(hall, `${hall.id}.json`, known), []);
  assert.match(checkInterior({ ...hall, built: "palace" }, `${hall.id}.json`, known).join(), /built/);
  const wall = () => [{ id: "h", ring: [{ x: 5, y: -5 }, { x: 15, y: -5 }, { x: 15, y: 5 }, { x: 5, y: 5 }] }], door = () => [40, 0];
  assert.equal(beside([{ id: "h", reach: 2.6, walls: 0 }], door, wall, 4, 0), null);
  assert.equal(beside([{ id: "h", reach: 2.6, walls: 0 }], door, wall, 39, 0)?.id, "h");
  assert.equal(beside([{ id: "h", reach: 2.6 }], door, wall, 4, 0)?.id, "h");
});
