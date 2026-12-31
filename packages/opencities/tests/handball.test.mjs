import assert from "node:assert/strict";
import test from "node:test";
import { AREA, BALL, far, fly, GOAL, HIGH, reach, toss, X, Z } from "../src/engine/hall/match/court.ts";
import { matchOf, STEPS, THREE } from "../src/engine/hall/match/game.ts";
import { KITS } from "../src/engine/hall/match/kits.ts";
import { memoryOf } from "../src/engine/hall/match/replay.ts";

const DT = 1 / 60;
/** Plays a whole match, and looks at every moment of it. */
function play(options, { each, order } = {}) {
  const g = matchOf(options), seen = {}; let still = 0;
  for (let i = 0; i < 60 * 2400 && g.phase !== "end"; i++) {
    g.step(DT, order?.(g, i)); still = g.phase === "restart" ? still + DT : 0; assert.ok(still < 25, `seed ${options.seed}: ${g.restart?.kind} doesn't go on`);
    for (const h of g.happened) { seen[h.kind] = (seen[h.kind] ?? 0) + 1; if (h.kind === "call") seen[h.why] = (seen[h.why] ?? 0) + 1; }
    each?.(g); g.happened.length = 0;
  }
  assert.equal(g.phase, "end", `seed ${options.seed}: the match never ends`);
  return { g, seen };
}
const sum = (list) => list.reduce((a, b) => a + b, 0);

test("two teams of six, each with one keeper, and nobody has the number or the clothes of somebody else", () => {
  const g = matchOf({}); assert.equal(g.players.length, 12); for (const t of [0, 1]) { assert.equal(g.players.filter((p) => p.team === t).length, 6); assert.equal(g.players.filter((p) => p.team === t && p.keeper).length, 1); assert.equal(new Set(KITS.slice(t * 6, t * 6 + 6).map((k) => k.top.number)).size, 6); }
  const [home, away] = [KITS.slice(1, 6), KITS.slice(7)]; for (const kits of [home, away]) assert.equal(new Set(kits.map((k) => JSON.stringify([k.top.color, k.top.arms, k.legs.color, k.socks.color, k.shoes.color]))).size, 1);
  const red = away[0].top.color; assert.ok(red >> 16 > 150 && (red & 255) < 60, "the visitors are red"); assert.ok(away[0].legs.color < 0x202020 && away[0].top.arms < 0x202020, "and black");
  assert.equal(new Set(KITS.map((k) => k.top.color)).size, 4, "both keepers differ from both teams");
});

test("everything stays a number, on the court, and by the rules, whoever plays", () => {
  for (const [seed, level] of [[1, "easy"], [2, "normal"], [3, "expert"]]) {
    const { g, seen } = play({ seed, level, human: false, seconds: 120 }, { each(g) {
      const b = g.ball; for (const v of [b.x, b.y, b.z, b.vx, b.vy, b.vz]) assert.ok(Number.isFinite(v), "the ball");
      assert.ok(b.y >= BALL - 1e-6 && Math.abs(b.x) < 22.2, "the ball stays in the hall");
      for (const p of g.players) { for (const v of [p.x, p.z, p.y, p.turn, p.vx, p.vz]) assert.ok(Number.isFinite(v), `player ${p.id}`); assert.ok(Math.hypot(p.vx, p.vz) < 7.6, "nobody runs faster than a person"); assert.ok(p.y < 0.75, "or jumps higher"); }
      if (g.phase === "live") {
        for (const p of g.players) if (!p.keeper && !p.inside && !p.y) for (const s of [-1, 1]) assert.ok(reach(p, s) > AREA - 0.35, `player ${p.id} stands in the area`);
        const h = g.holder(); if (h && !h.keeper && g.fresh?.by !== h.id && h.beat < 0) { assert.ok(h.held < THREE + 0.4, "three seconds"); assert.ok(h.walked < STEPS + 1.4, "three steps"); }
      }
    } });
    assert.ok(seen.shot > 8 && seen.pass > 60, JSON.stringify(seen)); assert.equal(g.half, 2); assert.equal(sum([...g.scorers.values()]), sum(g.score));
  }
});

test("the same seed plays the same match again", () => {
  const [a, b] = [0, 1].map(() => play({ seed: 11, human: false, seconds: 60 }).g); assert.deepEqual(a.score, b.score); assert.equal(a.ball.x, b.ball.x);
  assert.notEqual(play({ seed: 12, human: false, seconds: 60 }).g.ball.x, a.ball.x);
});

test("the three levels are really harder, one after the other", () => {
  const lead = (level) => sum([21, 22, 23, 24, 25, 26].map((seed) => { const [a, b] = play({ seed, level, human: false }).g.score; return a - b; })) / 6, [easy, normal, expert] = ["easy", "normal", "expert"].map(lead);
  assert.ok(easy > normal + 4 && normal > expert + 2, `${easy} ${normal} ${expert}`); assert.ok(easy > 5 && Math.abs(normal) < 5 && expert < -1.5, `${easy} ${normal} ${expert}`);
});

test("a match goes on for somebody who does nothing, or presses everything at once", () => {
  for (const seed of [31, 32]) play({ seed, seconds: 60 }, { order: () => ({ x: 0, z: 0, run: false }) });
  let s = 5; const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const seed of [41, 42, 43]) play({ seed, seconds: 90, level: "expert" }, { order: (g, i) => { if (i % 17 === 0 && random() < 0.4) g.swap(); const on = (p) => random() < p; return { x: Math.sin(i / 40), z: Math.cos(i / 23), run: on(0.5), shoot: i % 60 < 25, aim: { z: Math.sin(i), y: 1 }, lob: on(0.1), pass: on(0.01) ? Math.floor(random() * 6) : undefined, jump: on(0.02), feint: on(0.02), grab: on(0.03), press: on(0.3), block: on(0.1) }; } });
});

/** Puts whoever is played alone in front of the goal, with the ball. */
function alone(options, spot = { x: 10.5, z: 0 }) { const g = matchOf(options); while (g.phase !== "live") g.step(DT); const p = g.players[g.me]; for (const q of g.players) if (q !== p) { q.x = -15 + q.id * 0.7; q.z = q.id < 6 ? -8 : 8; } Object.assign(p, spot, { turn: Math.PI / 2, held: 0, walked: 0, beat: -1, dribbled: false }); g.fresh = null; g.ball.ease = 1; g.happened.length = 0; return { g, p }; }
const run = (g, seconds, order) => { const out = []; for (let i = 0; i < seconds * 60; i++) { g.step(DT, order(i * DT)); out.push(...g.happened.map((h) => ({ ...h, t: i * DT }))); g.happened.length = 0; } return out; };

test("a shot goes where somebody aims, harder if the arm was held back longer", () => {
  const speeds = [0.17, 0.35, 0.55].map((hold) => { let goals = 0, speed = 0; for (let seed = 0; seed < 12; seed++) { const { g } = alone({ seed }), seen = run(g, 1.6, (t) => ({ x: 0, z: 0, run: false, shoot: t < hold, aim: { z: 1.1, y: 1.6 } })); goals += seen.filter((h) => h.kind === "goal").length; speed += seen.find((h) => h.kind === "shot").speed / 12; } assert.ok(goals >= 9, `${goals} of 12 in an empty goal`); return speed; });
  assert.ok(speeds[0] < speeds[1] - 1 && speeds[1] < speeds[2] - 1, speeds.join(" ")); assert.ok(speeds[2] < 29);
});
test("letting go at the top of a jump is the most precise", () => {
  const spread = (jump) => { const out = []; for (let seed = 0; seed < 60; seed++) { const { g } = alone({ seed }); let at = null; const o = (t) => ({ x: 0, z: 0, run: false, jump: jump && t < 0.02, shoot: jump ? t < 0.31 : t < 0.35, aim: { z: 0, y: 1 } }); for (let i = 0; i < 90 && !at; i++) { g.step(DT, o(i * DT)); if (g.ball.kind === "shot" && g.ball.x > X - 0.6) at = g.ball.z; if (g.phase === "goal") at ??= g.ball.z; } if (at !== null) out.push(at); } return Math.sqrt(sum(out.map((v) => v * v)) / out.length); };
  const [top, floor] = [spread(true), spread(false)]; assert.ok(top < floor * 0.85, `${top} against ${floor}`);
});
test("holding the ball too long, or walking with it after a dribble, gives it away", () => {
  { const { g, p } = alone({ seed: 3 }, { x: 0, z: 0 }); p.dribbled = true; const seen = run(g, 4, () => ({ x: 0, z: 0, run: false })); assert.equal(seen.find((h) => h.kind === "call")?.why, "time"); assert.equal(g.restart?.team ?? g.attack.team, 1); }
  { const { g, p } = alone({ seed: 3 }, { x: 0, z: 0 }); p.dribbled = true; const seen = run(g, 2.5, () => ({ x: 1, z: 0, run: true })); assert.equal(seen.find((h) => h.kind === "call")?.why, "walk"); }
  { const { g } = alone({ seed: 3 }, { x: 0, z: 0 }), seen = run(g, 2.2, () => ({ x: 1, z: 0, run: false })); assert.ok(seen.some((h) => h.kind === "bounce"), "they dribble by themselves"); assert.ok(!seen.some((h) => h.kind === "call")); }
});
test("a pass reaches a mate, who is then played", () => {
  let got = 0; for (let seed = 0; seed < 20; seed++) { const { g, p } = alone({ seed }, { x: 0, z: 0 }), q = g.players[3]; q.x = 2; q.z = 6; run(g, 1.3, (t) => ({ x: 0, z: 0, run: false, pass: t < 0.05 ? 3 : undefined })); if (g.ball.holder === 3 && g.me === 3 && p.id !== 3) got++; } assert.ok(got >= 18, `${got} of 20`);
});

test("the ball bounces, stays out of the posts, and only counts once it is all over the line", () => {
  const shot = (to, v = 22) => { const b = { x: 10, y: 1.6, z: 0, vx: 0, vy: 0, vz: 0 }, met = []; Object.assign(b, toss(b, to, v)); for (let i = 0; i < 120; i++) fly(b, DT, (hit) => met.push(hit)); return { b, met }; };
  assert.ok(shot({ x: X, y: 1, z: 1 }).met.includes("goal")); assert.ok(!shot({ x: X, y: 1, z: 1.9 }).met.includes("goal")); assert.ok(shot({ x: X, y: 1, z: 1.9 }).met.includes("out")); assert.ok(!shot({ x: X, y: 2.5, z: 0 }).met.includes("goal")); assert.ok(shot({ x: X, y: 1, z: GOAL + 0.04 }).met.includes("post")); assert.ok(shot({ x: X, y: HIGH + 0.04, z: 0 }).met.includes("post"));
  const { b, met } = shot({ x: X, y: 1.5, z: 0.6 }, 28); assert.ok(met.includes("net") && b.x < X + 1 && b.x > X, `it stays in the net: ${b.x}`); assert.equal(met.filter((m) => m === "goal").length, 1);
  const d = { x: 0, y: 1.8, z: 0, vx: 0, vy: 0, vz: 0 }; let top = 0, hit = false; for (let i = 0; i < 90; i++) { fly(d, DT, () => { hit = true; }); if (hit) top = Math.max(top, d.y); } assert.ok(top > 0.7 && top < 1.2, `${top}`);
});

test("a goal can be seen again exactly as it was", () => {
  const g = matchOf({ seed: 8, human: false }), memory = memoryOf(3), kept = []; for (let i = 0; i < 600; i++) { g.step(DT); memory.keep(g); kept.push([g.t, g.ball.x, g.players[4].x, g.players[4].act?.kind]); }
  for (const [t, x, px, kind] of kept.slice(-150, -1)) { const v = memory.at(t + 1e-7, g); assert.ok(Math.abs(v.ball.x - x) < 1e-3 && Math.abs(v.players[4].x - px) < 1e-3, `${t}`); assert.equal(v.players[4].act?.kind, kind); }
  assert.ok(far({ x: 0, z: 0 }, { x: 3, z: 4 }) === 5 && Z === 10);
});
