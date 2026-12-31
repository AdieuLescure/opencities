/** The twelve bodies of a match. It reads the players as numbers and works out the steps, the hands, the back and the head, so that every body does what the numbers say: no foot slides, and the ball is always where a hand is. */
import * as THREE from "three";
import type { Moves, Puppet } from "../../explore/folk.ts";
import { type Foot, stepsOf } from "../../explore/steps.ts";
import { type Arms, armsOf } from "./arms.ts";
import { BALL, hold, near, reach } from "./court.ts";
import { type Game, JUMP, type Player, SWING, THROW } from "./game.ts";
import { COURT } from "../plan.ts";

/** What has to be known of a match to draw it. A moment of the past will do too. */
export type View = { players: Pick<Player, "id" | "team" | "keeper" | "hand" | "x" | "z" | "y" | "up" | "vx" | "vz" | "turn" | "act" | "save" | "arms" | "beat" | "press" | "daze" | "tired" | "role">[]; ball: { x: number; y: number; z: number; vx: number; vy: number; vz: number; holder: number | null; to: number | null; kind: string }; phase: Game["phase"]; since: number; dir: [number, number]; attack: { team: number }; scorer: { team: number; by: number }; /** Where everybody looks, if not at the ball. */ look?: { x: number; y: number; z: number } };
type Three = [number, number, number];
const ease = (now: number, to: number, dt: number, rate: number) => now + (to - now) * (1 - Math.exp(-dt * rate)), mix = (a: number, b: number, t: number) => a + (b - a) * t, smooth = (t: number) => t * t * (3 - 2 * t);

export function crewOf(puppets: Puppet[]) {
  const bodies = puppets.map((puppet, id) => {
    const inverses = (() => { let s: THREE.Skeleton | null = null; let top: THREE.Object3D = puppet.bones[0]; while (top.parent) top = top.parent; top.traverse((o) => { if (o instanceof THREE.SkinnedMesh) s = o.skeleton; }); return (s as unknown as THREE.Skeleton).boneInverses; })();
    const plant = (): Foot => ({ down: false, x: 0, y: 0, z: 0, turn: 0, slope: 0, pitch: 0, bend: 0, ax: 0, ay: 0, az: 0, way: 0, part: 0, from: { x: 0, y: 0, z: 0, pitch: 0, turn: 0, bend: 0 }, settling: false, goal: null, left: 0, ahead: 0, gone: 0, shift: 0, room: 0, clear: 0, over: 0, strain: 0, used: 0 });
    return { id, puppet, size: puppet.size, steps: stepsOf(puppet.shoes, puppet.rest), arms: armsOf(puppet.bones, inverses) as Arms, begun: false, x: 0, z: 0, turn: 0, speed: 0, pull: 0, turning: 0, way: 0, ax: 0, az: 0, twist: 0, lean: 0, tilt: 0, lower: 0, look: 0, air: 0, /** Where the ankles were as they left the ground, seen by the body. */ off: [[0, 0, 0], [0, 0, 0]] as [Three, Three], flying: false, feet: [plant(), plant()] as [Foot, Foot], much: [0, 0] as [number, number], hands: [[0.2, 1, 0.2], [-0.2, 1, 0.2]] as [Three, Three], time: id * 1.7, kick: 0 };
  });
  type One = (typeof bodies)[number];

  function one(o: One, p: View["players"][number], v: View, dt: number) {
    const size = o.size, s = Math.sin(p.turn), c = Math.cos(p.turn), b = v.ball, has = b.holder === p.id, a = p.act, h = p.hand, air = p.y > 0 || p.up > 0;
    o.time += dt;
    const at = { x: p.x / size, y: 0, z: (p.z + COURT.middle) / size, turn: p.turn }, ground = () => 0;
    if (!o.begun || Math.hypot(p.x - o.x, p.z - o.z) > 0.6) { o.begun = true; o.flying = false; o.x = p.x; o.z = p.z; o.turn = p.turn; o.steps.start(o.puppet.rest.map((r) => ({ x: at.x + c * r.wide + s * r.ahead, y: o.puppet.shoes[0].high, z: at.z - s * r.wide + c * r.ahead })), at, ground, false); o.ax = o.az = 0; }
    // How they really got ahead since the last picture, so a push from someone else moves the feet too.
    const vx = dt ? (p.x - o.x) / dt : 0, vz = dt ? (p.z - o.z) / dt : 0, speed = Math.hypot(vx, vz) / size, was = o.speed;
    o.speed = ease(o.speed, speed, dt, 30); o.pull = ease(o.pull, dt ? (o.speed - was) / dt : 0, dt, 12); o.turning = ease(o.turning, dt ? near(p.turn - o.turn) / dt : 0, dt, 18); if (speed > 0.15) o.way += near(Math.atan2(vx, vz) - p.turn - o.way) * (1 - Math.exp(-dt * 22)); o.way = near(o.way);
    const wantX = (p.vx - o.ax) / Math.max(dt, 1e-3), wantZ = (p.vz - o.az) / Math.max(dt, 1e-3); o.ax = p.vx; o.az = p.vz; o.x = p.x; o.z = p.z; o.turn = p.turn;
    const slow = o.speed < 0.12 ? 0 : o.speed;

    // ---------- Feet ----------
    let feet: Foot[];
    if (air) {
      if (!o.flying) { o.flying = true; o.steps.feet.forEach((f, k) => { const dx = f.ax - at.x, dz = f.az - at.z; o.off[k] = [dx * c - dz * s, f.ay, dx * s + dz * c]; }); o.air = 0; }
      o.air += dt;
      // They push off with the leg opposite to the arm that throws. The other knee comes up, and both come down to land.
      const t = smooth(hold(o.air / 0.16)), down = smooth(hold((-p.up / JUMP - 0.15) / 0.75)), push = h > 0 ? 0 : 1, defends = !has && a?.kind !== "fire" && a?.kind !== "pass";
      feet = o.feet; feet.forEach((f, k) => {
        const side = k ? -1 : 1, up: Three = defends ? [side * 0.1, 0.13, -0.12] : k === push ? [side * 0.08, 0.2, -0.42] : [side * 0.15, 0.46, 0.02], land: Three = [side * 0.12, o.puppet.shoes[k].high, k === push ? 0.16 : -0.12], q = up.map((n, i) => mix(mix(o.off[k][i], n, t), land[i], down)) as Three;
        f.ax = at.x + c * q[0] + s * q[2]; f.az = at.z - s * q[0] + c * q[2]; f.ay = q[1] + p.y / size; f.turn = p.turn + side * 0.08; f.pitch = mix(mix(f.pitch, defends ? -0.5 : k === push ? -1 : -0.35, t), -0.12, down); f.bend = mix(0.25 * t, 0, down); f.slope = 0; f.down = false;
      });
    } else {
      if (o.flying) { o.flying = false; o.steps.start(o.feet.map((f) => ({ x: f.ax, y: f.ay, z: f.az })), at, ground, o.speed > 0.8); }
      o.steps.step(dt, at, { speed: slow, aim: Math.max(0, slow + o.pull * 0.12), pull: Math.max(2, Math.abs(o.pull)), turning: o.turning, off: 0, way: Math.abs(o.way) < 0.12 ? 0 : o.way }, 0, ground);
      feet = o.steps.feet;
    }

    // ---------- What the arms, the back and the knees should do ----------
    // Spots are seen from the body: to the left, up and ahead, in meters. The hand that throws is `n`.
    const n = h > 0 ? 1 : 0, m = 1 - n, bx = b.x - p.x, bz = b.z - p.z, ball: Three = [bx * c - bz * s, b.y, bx * s + bz * c], far = Math.hypot(bx, bz), out = (k: number) => (k ? -1 : 1), y = p.y;
    const to: [Three, Three] = [[0, 0, 0], [0, 0, 0]], much: [number, number] = [0, 0], high: [number, number] = [0, 0], put = (k: number, l: number, u: number, f: number, w = 1, e = 0) => { to[k] = [l, u, f]; much[k] = w; high[k] = e; };
    let twist = 0, lean = 0, tilt = 0, lower = 0, rate = 13, exact = false, kick: { k: number; l: number; y: number } | null = null, looks = 1;
    const mine = v.attack.team === p.team, play = v.phase === "live" || v.phase === "restart", still = o.speed < 0.5;
    if (p.save && p.save.t >= 0) {
      const q = p.save, l = (q.hz) * -s, sideOf = l >= 0 ? 0 : 1, t = hold(q.t / 0.12) * (1 - hold((q.t - 0.55) / 0.3)); rate = 60; exact = true;
      if (q.foot) { kick = { k: sideOf, l, y: q.hy }; put(sideOf, l * 0.72, 0.55, 0.3); put(1 - sideOf, -out(sideOf) * -0.1 - l * 0.35, 1.35, 0.2); lower = 0.3 * t; tilt = l * 0.35 * t; }
      else { put(sideOf, l, q.hy + y, 0.3, 1, q.hy > 1.6 ? 1 : 0.3); put(1 - sideOf, Math.abs(l) < 0.45 ? l - out(sideOf) * 0.16 : l * 0.25 - out(sideOf) * 0.25, Math.abs(l) < 0.45 ? q.hy + y : 1.5, 0.3, 1, 0.4); tilt = l * 0.42 * t; lower = q.hy < 1.1 ? 0.2 * t : 0; }
    } else if (has) {
      exact = true; rate = 40; const top = (k: number, over = BALL) => put(k, ball[0], ball[1] + over, ball[2]);
      if (a?.kind === "wind" || (a?.kind === "fire" && !a.done)) {
        const t = a.kind === "wind" ? hold(a.t / 0.22) : 1, f = a.kind === "fire" ? hold(a.t / SWING) : 0; put(n, ball[0] - out(n) * -0.02, ball[1] - 0.03, ball[2] - BALL * 0.9, 1, 0.9); put(m, out(m) * mix(0.1, 0.3, t), y + mix(mix(1.2, 1.62, t), 1.05, f), mix(mix(0.34, 0.52, t), 0.18, f), 1, 0.3);
        twist = -h * mix(0.72 * t, -0.42, f); lean = mix(-0.1 * t, 0.3, f); tilt = h * -0.1 * t; lower = y ? 0 : 0.05;
      } else if (a?.kind === "pass") { const t = hold(a.t / THROW), back = Math.sin(Math.min(1, t * 1.6) * Math.PI); put(n, ball[0], ball[1], ball[2] - BALL * 0.9, 1, 0.6); put(m, out(m) * 0.2, y + 1.22, 0.42 - 0.16 * t); twist = -h * (0.4 * back - 0.25 * t); lean = 0.08; }
      else if (p.beat >= 0) { put(n, ball[0], Math.max(0.74, ball[1] + BALL + 0.01), ball[2] - 0.01); put(m, out(m) * 0.32, 1.02, 0.3, 0.85); lower = 0.07; lean = 0.1; tilt = h * -0.05; rate = 30; exact = b.y > 0.66; looks = 0.55; }
      else { const w = BALL * 0.95; put(0, ball[0] + w, ball[1] - 0.015, ball[2] - 0.015); put(1, ball[0] - w, ball[1] - 0.015, ball[2] - 0.015); if (a?.kind === "feint") { const side = a.side ?? 0, k = Math.sin(hold(a.t / 0.38) * Math.PI); tilt = side * 0.32 * k; twist = side * 0.35 * k; lower = 0.12 * k; } if (b.y < 0.6) { lower = 0.38; lean = 0.7; } looks = a ? 1 : 0.3; }
      void top;
    } else if (a?.kind === "fire" && a.done) { const t = hold((a.t - SWING) / 0.3), k = smooth(t); put(n, out(n) * mix(0.2, -0.22, k), y + mix(2.08, 0.95, k), mix(0.6, 0.42, k), 1 - t ** 3); put(m, out(m) * 0.32, y + 1, -0.05, 1 - t); twist = h * mix(0.42, 0.5, k) * (1 - t ** 4); lean = mix(0.3, 0.42, Math.sin(t * Math.PI)) * (1 - t ** 4); rate = 34; }
    else if (a?.kind === "pass" && a.done) { const t = hold((a.t - THROW) / 0.27); put(n, out(n) * mix(0.18, 0.06, t), y + 1.36, 0.64, 1 - t ** 2); put(m, out(m) * 0.24, 1.1, 0.24, 1 - t); twist = h * 0.25 * (1 - t); lean = 0.12 * (1 - t); rate = 34; }
    else if (a?.kind === "grab") { const t = Math.sin(hold(a.t / 0.42) * Math.PI), k = ball[0] > 0 ? 0 : 1; put(k, hold(ball[0], -0.6, 0.6), Math.max(0.6, Math.min(1.2, ball[1])), Math.max(0.35, Math.min(0.75, ball[2])), t); lean = 0.32 * t; lower = 0.14 * t; twist = -out(k) * 0.4 * t; rate = 26; }
    else if (b.to === p.id && b.holder === null && far < 4.2) {
      // The hands go out to meet the ball, which then takes them along to the chest.
      const w = hold((4.2 - far) / 2), d = far || 1, l = hold((ball[0] / d) * 0.5, -0.5, 0.5), f = Math.max(0.2, (ball[2] / d) * 0.5), u = hold(b.y + (b.vy * far) / Math.max(4, Math.hypot(b.vx, b.vz)), 0.7, 2.1); put(0, l + 0.1, u, f, w); put(1, l - 0.1, u, f, w); twist = l * 0.5; rate = 18; lower = 0.05;
    } else if (b.holder === null && far < 0.9 && b.y < 0.6 && play) { put(0, ball[0] + 0.1, Math.max(0.3, ball[1]), ball[2]); put(1, ball[0] - 0.1, Math.max(0.3, ball[1]), ball[2]); lower = 0.38; lean = 0.7; }
    else if (p.arms > 0.05 && !p.press) { const w = hold(p.arms * 1.4); for (const k of [0, 1]) put(k, out(k) * 0.17, y + 2.12, 0.24, w, 0.8); rate = 22; }
    else if (p.press && far < 2.4) { for (const k of [0, 1]) put(k, out(k) * 0.3 + hold(ball[0], -0.3, 0.3) * 0.5, 1.28, 0.46, 0.95); lower = 0.08; lean = 0.12; }
    else if (v.phase === "goal" || v.phase === "end" || v.phase === "half") {
      const won = v.phase === "goal" ? v.scorer.team === p.team : v.scorer.team === p.team, main = v.scorer.by === p.id, w = hold(v.since * 3) * (v.phase === "goal" ? 1 - hold((v.since - (main ? 2.6 : 2)) / 0.5) : v.phase === "end" ? 1 : 0), beat = Math.sin(o.time * 9 + p.id);
      if (won) { if (main || p.id % 3 === 0) for (const k of [0, 1]) put(k, out(k) * 0.34, 1.98 + 0.1 * beat, 0.12, w, 0.7); else if (p.id % 3 === 1) put(p.id % 2, out(p.id % 2) * 0.28, 1.85 + 0.12 * beat, 0.24, w, 0.5); else for (const k of [0, 1]) put(k, out(k) * (0.05 + 0.08 * (1 + beat)), 1.3, 0.38, w); lean = -0.08 * w; }
      else { if (p.id % 3 === 0) for (const k of [0, 1]) put(k, out(k) * 0.2, 0.99, 0.06, w * 0.95); else if (p.id % 3 === 1) for (const k of [0, 1]) put(k, out(k) * 0.09, 1.72, 0.08, w * hold(2.4 - v.since), 0.9); lean = 0.16 * w; looks = 0.1; }
    } else if (p.keeper && play && reach(b, -v.dir[p.team as 0 | 1]) < 15) { for (const k of [0, 1]) put(k, out(k) * 0.44, 1.42, 0.2, 0.95, 0.35); lower = 0.11; lean = 0.12; }
    else if (!mine && play && far < 10 && o.speed < 4.3) { const w = hold((10 - far) / 3) * 0.9; for (const k of [0, 1]) put(k, out(k) * 0.46, far < 3 ? 1.3 : 1.08, 0.27, w); lower = 0.1 * w; lean = 0.12 * w; }
    else if (mine && play && !p.keeper && far < 11 && still) { for (const k of [0, 1]) put(k, out(k) * 0.24, 1.08, 0.3, 0.6); lower = 0.04; }
    if (p.daze > 0.2) { tilt += Math.sin(o.time * 14) * 0.06; lower += 0.06; }
    // The body leans into where it is pushed: forward to speed up, back to brake, and into a turn.
    const ahead = hold(wantX * s + wantZ * c, -14, 14), left = hold(wantX * c - wantZ * s, -14, 14); if (!air) { lean += ahead * 0.012; tilt += left * 0.011; }
    lower += p.tired * 0.02 * (still ? 1 : 0);

    // ---------- Toward it, softly ----------
    const quick = a?.kind === "fire" ? 38 : a?.kind === "wind" || p.save ? 20 : 11; o.twist = ease(o.twist, twist, dt, quick); o.lean = ease(o.lean, lean, dt, quick); o.tilt = ease(o.tilt, tilt, dt, quick); o.lower = ease(o.lower, lower, dt, p.save ? 24 : 11); o.look = ease(o.look, looks, dt, 7);
    for (const k of [0, 1]) {
      const w = o.much[k], now = o.hands[k]; o.much[k] = ease(w, much[k], dt, exact ? 30 : 15); if (!much[k]) continue;
      // A hand that did nothing starts where it is wanted, and the weight brings it there.
      const q = w < 0.03 ? 1 : 1 - Math.exp(-dt * rate); for (let i = 0; i < 3; i++) now[i] += (to[k][i] - now[i]) * q;
    }
    if (kick) {
      const f = feet[kick.k], g = feet === o.steps.feet ? (o.feet[kick.k] = { ...f }) : f, t = smooth(hold((p.save!.t) / 0.1) * (1 - hold((p.save!.t - 0.5) / 0.3))), l = kick.l / size, ax = at.x + c * l + s * 0.28, az = at.z - s * l + c * 0.28; g.ax = mix(f.ax, ax, t); g.az = mix(f.az, az, t); g.ay = mix(f.ay, Math.max(o.puppet.shoes[0].high, kick.y / size), t); g.turn = p.turn + out(kick.k) * 0.9 * t; g.pitch = 0.5 * t; g.down = false;
      feet = kick.k ? [feet[0], g] : [g, feet[1]];
    }
    const palm = (k: number) => ({ x: at.x + (c * o.hands[k][0] + s * o.hands[k][2]) / size, y: o.hands[k][1] / size, z: at.z + (-s * o.hands[k][0] + c * o.hands[k][2]) / size, much: o.much[k] });
    const moves: Moves = { lower: o.lower / size, back() { o.arms.bend(p.turn, o.twist, o.lean, o.tilt); }, arms() { const e = v.look ?? b; o.arms.look(p.turn, e.x / size, e.y / size, (e.z + COURT.middle) / size, o.look * 0.9); o.arms.hold(p.turn, [palm(0), palm(1)], high); } };
    // Someone who goes sideways or backward doesn't swing the arms like a runner.
    const gait = o.speed * (0.45 + 0.55 * Math.max(0, Math.cos(o.way)));
    o.puppet.pose(dt, { ...at, y: p.y / size }, feet, o.steps.phase, air ? Math.min(gait, 2) : gait, moves);
  }
  return {
    bodies,
    step(v: View, dt: number) { v.players.forEach((p, i) => one(bodies[i], p, v, dt)); },
  };
}
export type Crew = ReturnType<typeof crewOf>;
