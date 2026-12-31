/** A match as somebody plays it: keys and mouse become orders, what happens becomes sound, cheers and words, and a fine goal is shown again. Before and after, the two teams stand in line and the stands are full. */
import * as THREE from "three";
import { COURT } from "../plan.ts";
import { beside, far, GOAL, hold, reach, X } from "./court.ts";
import type { View } from "./crew.ts";
import { FULL, type Game, type Happened, matchOf, type Order, type Player } from "./game.ts";
import { KITS } from "./kits.ts";
import { marksOf } from "./marks.ts";
import type { Level } from "./mind.ts";
import type { Noise } from "./noise.ts";
import { memoryOf } from "./replay.ts";
import type { Stage } from "./stage.ts";

/** What somebody can press. `act` is the shot, or arms up in defence. `give` is the pass, or taking hold of someone. `trick` is a feint, or a grab for the ball. */
export type Press = "up" | "down" | "left" | "right" | "fast" | "jump" | "act" | "give" | "swap" | "trick";
/** Something to read for a moment: `key` says what, and `team` whom it is good for. */
export type Word = { id: number; key: string; team: 0 | 1; shirt?: number; speed?: number };
export type Shown = {
  /** `none` before anybody can play, `free` while they walk around, `menu` while they choose how to play, `play`, `pause`, and `over` after the end. */ mode: "none" | "free" | "menu" | "play" | "pause" | "over";
  level: Level; score: [number, number]; clock: number; half: 1 | 2; phase: Game["phase"]; /** Who has the ball. */ ball: 0 | 1; /** Seconds left in passive play, or null. */ passive: number | null;
  shirt: number; keeper: boolean; /** What the keys do now. */ duty: "ball" | "start" | "away" | "defend"; word: Word | null; replay: boolean; dark: boolean; /** Whether the ends have changed, so left is right on the small map. */ side: 1 | -1;
  stats: { shots: number; saves: number; passes: number; time: number }[]; best: { team: 0 | 1; shirt: number; goals: number } | null;
};
const SHIRT = KITS.map((k) => k.top.number ?? 0);
/** The two teams beside each other, as before a match, with the middle of the court free. */
const lined = (): View => ({
  players: KITS.map((_, i) => { const team = (i < 6 ? 0 : 1) as 0 | 1, k = i % 6; return { id: i, team, keeper: !k, role: "pivot" as const, hand: 1 as const, x: (team ? 1 : -1) * (3 + k * 1.15), z: -1.7, y: 0, up: 0, vx: 0, vz: 0, turn: 0, act: null, save: null, arms: 0, beat: -1, press: false, daze: 0, tired: 0 }; }),
  ball: { x: 0, y: 0.095, z: 0, vx: 0, vy: 0, vz: 0, holder: null, to: null, kind: "loose" }, phase: "ready", since: 0, dir: [1, -1], attack: { team: 0 }, scorer: { team: -1, by: -1 },
});

export function playOf(scene: THREE.Scene, camera: THREE.PerspectiveCamera, stage: Stage, board: { show(home: number, away: number, seconds: number, half: 1 | 2): void }, noise: () => Noise | null) {
  let lastSecond = -1, g: Game | null = null, mode: Shown["mode"] = "none", level: Level = "normal", word: Word | null = null, said = 0, words = 0, seed = Math.floor(Math.random() * 1e9), over = 0, lastDir = 1;
  const line = lined(), marks = marksOf(scene), memory = memoryOf(), held = new Set<Press>(), scorer = { team: -1, by: -1 }, point = new THREE.Vector3();
  /** Where the mouse aims: across, as seen on the screen, and how high. */
  const aim = { side: 0.95, y: 1.6, moved: -9 };
  /** Keys that count once, and until when they still do if the player is busy. */
  const soon = { jump: 0, give: 0, trick: 0, act: 0 }; let lob = false, time = 0, shotAt = 0, next: Player | null = null;
  let again: { from: number; to: number; t: number; z: number; side: number } | null = null, wants: { at: number; from: number } | null = null, lastShown = -99, fan = 0;
  const view = (): View => ({ players: g!.players, ball: g!.ball, phase: g!.phase, since: g!.since, dir: g!.dir, attack: g!.attack, scorer });
  const tell = (key: string, team: 0 | 1, more: Partial<Word> = {}, long = 2.4) => { word = { id: ++words, key, team, ...more }; said = time + long; };

  /** Whom a pass would go to: the one in the direction of the keys, or without one the one who can do most with it. */
  function target(): Player | null {
    const m = g!, p = m.players[m.me], s = m.dir[0], [dx, dz] = ways(), aimed = Math.hypot(dx, dz) > 0.1, rivals = m.players.filter((q) => q.team === 1 && !q.keeper); let best: Player | null = null, top = -99;
    for (const q of m.players) {
      if (q.team || q === p || (q.keeper && !(aimed && dx * s < -0.5))) continue; const d = far(p, q), cos = d ? ((q.x - p.x) * dx + (q.z - p.z) * dz) / d : 0, room = Math.min(2, ...rivals.map((r) => { const b = beside(r, p, q); return b.t > 0.05 ? b.d : 2; }));
      const v = aimed ? cos * 2.6 - d * 0.035 + room * 0.25 - (cos < 0.3 ? 3 : 0) : room * 0.9 + Math.min(3, ...rivals.map((r) => far(r, q))) * 0.35 - reach(q, s) * 0.035 - d * 0.03; if (v > top) { top = v; best = q; }
    }
    return best;
  }
  /** Where the keys point on the court. The camera always looks toward the other goal. */
  const ways = (): [number, number] => { const s = g!.dir[0], a = Number(held.has("up")) - Number(held.has("down")) + stick.y, b = Number(held.has("right")) - Number(held.has("left")) + stick.x, l = Math.max(1, Math.hypot(a, b)); return [(s * a) / l, (s * b) / l]; }, stick = { x: 0, y: 0 };
  /** Where a shot would go. Whoever doesn't use the mouse aims with the keys. */
  const spot = () => { const s = g!.dir[0]; if (time - aim.moved < 12) return { z: s * aim.side, y: aim.y }; const side = Number(held.has("right")) - Number(held.has("left")), k = g!.players[6]; return { z: side ? s * side * 1.12 : k.z > 0 ? -1.05 : 1.05, y: held.has("down") ? 0.25 : 1.62 }; };

  function order(): Order {
    const m = g!, p = m.players[m.me], b = m.ball, has = b.holder === p.id, s = m.dir[0], [x, z] = ways(), o: Order = { x, z, run: held.has("fast") }, on = (k: keyof typeof soon) => soon[k] > time;
    if (has) {
      o.face = Math.atan2(s * X - p.x, -p.z * 0.85); next = target();
      if (p.act?.kind === "wind" && on("trick")) { lob = !lob; soon.trick = 0; } if (!p.act) lob = false;
      if (on("give") && next) { o.pass = next.id; if (p.act?.kind === "pass") soon.give = 0; } else if (held.has("act") || on("act")) { o.shoot = true; o.aim = spot(); o.lob = lob; } if (p.act?.kind === "wind") { o.aim = spot(); o.lob = lob; }
      if (on("trick") && !p.act) { o.feint = true; soon.trick = 0; }
      // Nobody loses the ball because they were still finding the keys.
      if (m.fresh?.by === p.id && m.fresh.t > 3.6 && level !== "expert" && p.act?.kind !== "wind" && next) o.pass = next.id;
    } else {
      next = null; o.face = Math.atan2(b.x - p.x, b.z - p.z);
      if (m.attack.team === 1) {
        o.block = held.has("act"); o.press = held.has("give"); if (on("trick")) { o.grab = true; if (p.act?.kind === "grab") soon.trick = 0; }
        const h = m.holder();
        // Taking hold of someone goes toward them by itself, on the side of the own goal.
        if (o.press && h && far(p, h) < 4 && !x && !z) { const tx = h.x - s * 0.55 - p.x, tz = h.z - p.z, d = Math.hypot(tx, tz) || 1; o.x = (tx / d) * Math.min(1, d * 2); o.z = (tz / d) * Math.min(1, d * 2); o.run = d > 1.2; }
      }
    }
    if (on("jump") && p.y <= 0) { o.jump = true; if (p.up > 0) soon.jump = 0; }
    return o;
  }

  function heard(h: Happened) {
    const m = g!, n = noise(), b = m.ball, at = (x: number, z: number) => { point.set(x, 1, z + COURT.middle).project(camera); return { pan: Math.max(-0.8, Math.min(0.8, point.x * 0.7)), near: Math.max(0.35, Math.min(1, 9 / Math.max(6, Math.hypot(x - camera.position.x, z + COURT.middle - camera.position.z)))) }; }, crowd = (much: number, side: number) => { stage.crowd.cheer(much, side); n?.cheer(much, side); };
    if (h.kind === "whistle") n?.whistle(Boolean(h.long));
    else if (h.kind === "bounce") n?.bounce(h.hard, at(b.x, b.z)); else if (h.kind === "post") { n?.post(h.hard, at(b.x, b.z)); if (m.phase === "live") { crowd(0.55, -1); tell("post", m.players[b.last].team, {}, 1.2); } } else if (h.kind === "net") n?.net(h.hard, at(b.x, b.z)); else if (h.kind === "wall") n?.bounce(h.hard * 0.8, at(b.x, b.z));
    else if (h.kind === "goal") {
      scorer.team = h.team; scorer.by = h.by; crowd(1, h.team); tell("goal", h.team, h.by >= 0 ? { shirt: SHIRT[h.by], speed: Math.round(h.speed * 3.6) } : {}, 3); board.show(m.score[0], m.score[1], m.clock, m.half);
      if (!h.team && h.by >= 0 && (h.speed > 22 || fan > 0) && time - lastShown > 35) wants = { at: m.t + 1.1, from: Math.max(shotAt - 1.3, m.t - 4) };
    }
    else if (h.kind === "save") { n?.slap(1, at(b.x, b.z)); crowd(0.8, m.players[h.by].team); tell(h.caught ? "caught" : "save", m.players[h.by].team, { shirt: SHIRT[h.by] }, 1.6); }
    else if (h.kind === "shot") { shotAt = m.t; fan = h.jump && h.apex ? 1 : 0; const p = m.players[h.by]; n?.throw(h.speed / 26, at(p.x, p.z)); if (!p.team && h.apex) tell("apex", 0, {}, 1); }
    else if (h.kind === "pass" || h.kind === "catch") { const p = m.players[h.by]; n?.[h.kind === "pass" ? "throw" : "slap"](0.4, at(p.x, p.z)); if (h.kind === "pass" && Math.random() < 0.2) n?.shout(p.team, at(p.x, p.z)); }
    else if (h.kind === "block" || h.kind === "steal" || h.kind === "cut") { const p = m.players[h.by]; n?.slap(0.8, at(p.x, p.z)); crowd(0.45, p.team); tell(h.kind, p.team, { shirt: SHIRT[h.by] }, 1.5); }
    else if (h.kind === "jump" || h.kind === "land" || h.kind === "feint") { const p = m.players[h.by]; n?.shoe(h.kind === "land" ? 1 : 0.7, h.kind === "feint", at(p.x, p.z)); }
    else if (h.kind === "call") tell(`call.${h.why}`, h.team, {}, 2.6); else if (h.kind === "passive") tell("slow", (1 - h.team) as 0 | 1, {}, 2.6);
    else if (h.kind === "half") { tell("half", 0, {}, 5); crowd(0.6, -1); } else if (h.kind === "end") { const d = m.score[0] - m.score[1]; scorer.team = d > 0 ? 0 : d < 0 ? 1 : -1; tell(d > 0 ? "won" : d < 0 ? "lost" : "even", d < 0 ? 1 : 0, {}, 5); crowd(1, d ? scorer.team : -1); }
    else if (h.kind === "miss" && m.players[h.by]) { crowd(0.3, 1 - m.players[h.by].team); tell("miss", (1 - m.players[h.by].team) as 0 | 1, {}, 1.2); }
  }
  const clear = () => { held.clear(); stick.x = stick.y = 0; for (const k of Object.keys(soon) as (keyof typeof soon)[]) soon[k] = 0; }, shoe: number[] = Array(12).fill(0);
  void stage.ready.then((ok) => { if (ok && mode === "none") { mode = "free"; stage.show(true); } });

  return {
    get mode() { return mode; }, get playing() { return mode === "menu" || mode === "play" || mode === "pause" || mode === "over"; }, get game() { return g; },
    /** Whether they stand close enough to the middle to begin. */
    near: (at: { x: number; z: number }) => mode === "free" && Math.hypot(at.x, at.z - COURT.middle) < 3.2,
    /** The people who stand in the way of whoever walks around. */
    get people() { return mode === "free" ? line.players : null; },
    /** Starts a match. The people in the stands greet the teams. */
    begin(how: Level, seconds = 240) { if (mode === "none") return false; level = how; g = matchOf({ level, seed: ++seed, seconds }); mode = "play"; over = 0; word = null; again = wants = null; scorer.team = scorer.by = -1; clear(); memory.clear(); marks.show(true); stage.show(true); lastDir = g.dir[0]; board.show(0, 0, g.clock, 1); stage.crowd.cheer(0.7, -1); noise()?.cheer(0.7, -1); tell("begin", 0, {}, 2.4); return true; },
    /** Shows the two teams while somebody chooses how to play. */
    present(on: boolean) { if (on ? mode !== "free" : mode !== "menu") return false; mode = on ? "menu" : "free"; stage.cut(); return true; },
    pause(on: boolean) { if (on && mode === "play") { mode = "pause"; clear(); } else if (!on && mode === "pause") mode = "play"; },
    /** Back to walking around the hall. */
    quit() { if (!g) return; g = null; mode = "free"; clear(); marks.show(false); stage.show(true); noise()?.calm(0); },
    press(k: Press, on: boolean) {
      if (mode !== "play") { if (!on) held.delete(k); return; }
      if (again && on && (k === "jump" || k === "act" || k === "give")) { again = null; stage.cut(); return; }
      if (!on) { held.delete(k); return; }
      held.add(k); if (k === "swap") g!.swap(); else if (k in soon) soon[k as keyof typeof soon] = time + (k === "act" ? 0.05 : 0.3);
    },
    release: clear,
    /** The mouse moves the aim across the goal, in pixels. */
    point(dx: number, dy: number) { if (time - aim.moved > 12) { const s = g?.dir[0] ?? 1, now = g ? spot() : null; if (now) { aim.side = s * now.z; aim.y = now.y; } } aim.side = hold(aim.side + dx * 0.0062, -GOAL + 0.14, GOAL - 0.14); aim.y = hold(aim.y - dy * 0.0062, 0.16, 1.84); aim.moved = time; },
    push(x: number, y: number) { stick.x = x; stick.y = y; },
    shown(): Shown {
      const m = g, p = m?.players[m.me], top = m && [...m.scorers].sort((a, b) => b[1] - a[1])[0];
      return { mode, level, score: m ? [...m.score] : [0, 0], clock: m?.clock ?? 0, half: m?.half ?? 1, phase: m?.phase ?? "ready", ball: m?.attack.team ?? 0, passive: m?.attack.warned && m.phase === "live" ? Math.max(0, 35 - m.attack.t) : null, shirt: p ? SHIRT[p.id] : 0, keeper: Boolean(p?.keeper), duty: !m || !p ? "ball" : m.fresh?.by === p.id ? "start" : m.ball.holder === p.id ? "ball" : m.attack.team ? "defend" : "away", word: word && said > time ? word : null, replay: Boolean(again), dark: Boolean(m && ((m.phase === "half" && m.since > 5.6) || (m.phase === "ready" && m.half === 2 && m.since < 0.25))), side: m && m.dir[0] < 0 ? -1 : 1, stats: m ? m.stats.map((q) => ({ shots: q.shots, saves: q.saves, passes: q.passes, time: q.time })) : [], best: top ? { team: top[0] < 6 ? 0 : 1, shirt: SHIRT[top[0]], goals: top[1] } : null };
    },
    /** The spots for the small map: x and z of the twelve players, and then of the ball. */
    spots(to: Float32Array) { if (!g) return false; g.players.forEach((p, i) => { to[i * 2] = p.x; to[i * 2 + 1] = p.z; }); to[24] = g.ball.x; to[25] = g.ball.z; to[26] = g.me; return true; },
    /** Moves everything along. It says whether it holds the camera. */
    step(dt: number, visitor: { x: number; y: number; z: number }): boolean {
      time += dt; if (mode === "none") return false;
      if (!g) { const menu = mode === "menu"; line.look = menu ? { x: camera.position.x, y: camera.position.y, z: camera.position.z - COURT.middle } : { x: visitor.x, y: visitor.y + 1.5, z: visitor.z - COURT.middle }; if (menu) stage.present(dt); stage.draw(line, dt); noise()?.calm(menu ? 0.4 : 0.25, dt); return menu; }
      const m = g; if (mode === "pause") return true;
      if (again) {
        again.t += dt * (again.t > shotAt - 0.25 && again.t < shotAt + 0.55 ? 0.34 : 0.75); const then = memory.at(again.t, m);
        if (!then || again.t >= again.to) { again = null; stage.cut(); } else { marks.show(false); stage.draw(then, dt * 0.45); stage.beside(then, again.side, again.z, dt); noise()?.calm(0.6, dt); return true; }
      }
      const n = Math.max(1, Math.ceil(dt / (1 / 60) - 0.05));
      for (let i = 0; i < n; i++) { m.step(dt / n, m.phase === "live" ? order() : undefined); for (const h of m.happened) heard(h); m.happened.length = 0; }
      memory.keep(m);
      if (wants && m.t > wants.at) { const by = m.players[m.lastShot.by]; again = { from: wants.from, to: m.t, t: wants.from, z: by ? by.z : 1, side: m.dir[0] }; const then = memory.at(shotAt, m); if (then && by) again.z = then.players[by.id].z; wants = null; lastShown = time; stage.cut(); }
      const p = m.players[m.me], s = m.dir[0]; if (s !== lastDir) { lastDir = s; stage.cut(); }
      stage.draw(view(), dt); stage.follow(view(), s, dt, m.players[m.me]);
      // A shoe on the varnish, whenever somebody quick sets a foot down.
      m.players.forEach((q, i) => { const v = Math.hypot(q.vx, q.vz); if (q.y > 0 || v < 1.6) return; shoe[i] += (v * dt) / 1.25; if (shoe[i] > 1) { shoe[i] -= 1; const d = Math.hypot(q.x - camera.position.x, q.z + COURT.middle - camera.position.z); if (d < 16) noise()?.shoe(0.28 * Math.min(1, v / 6) * Math.min(1, 9 / d), Math.random() < 0.05, { pan: hold(((q.z - p.z) * s) / 12, -0.7, 0.7), near: Math.min(1, 9 / d) }); } });
      const has = m.ball.holder === p.id, wind = p.act?.kind === "wind", close = has && !m.fresh && reach(p, s) < 14, active = m.phase !== "end" && m.phase !== "half"; marks.show(active);
      if (active) marks.place(p, m.phase === "live" && has && !wind ? next : null, m.phase === "live" && (close || wind) ? { x: s * X, ...spot() } : null, wind ? hold(p.act!.t / FULL) : 0, p.y > 0 && Math.abs(p.up) < 0.75, camera);
      const danger = m.phase === "live" ? Math.max(0, 1 - reach(m.ball, m.dir[m.attack.team]) / 16) : 0; noise()?.calm(0.35 + 0.5 * danger, dt);
      if (Math.ceil(m.clock) !== lastSecond) { lastSecond = Math.ceil(m.clock); board.show(m.score[0], m.score[1], m.clock, m.half); }
      if (m.phase === "end" && m.since > 4.5 && !over) { over = 1; mode = "over"; clear(); }
      return true;
    },
    dispose() { marks.dispose(); stage.dispose(); },
  };
}

export type Play = ReturnType<typeof playOf>;

