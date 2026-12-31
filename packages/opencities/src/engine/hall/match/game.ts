/**
 * A handball match as numbers: twelve players, the ball, the rules and the clock, apart from three.js, sound and keys. So hundreds of matches can be played in a test.
 * Everybody, also whoever plays, does what an `Order` says. `mind.ts` gives the orders of the others.
 */
import { AREA, at, type Ball, BALL, beside, chance, type Chance, far, fly, G, GOAL, HIGH, type Hit, hold, near, NINE, reach, SEVEN, type Spot, toss, X, Z } from "./court.ts";
import { keepIn } from "../plan.ts";
import { COURT } from "../plan.ts";
import { type Level, LEVELS, MATES, type Mind, mindOf, type Wits } from "./mind.ts";

export type Role = "keeper" | "left wing" | "left back" | "right back" | "right wing" | "pivot";
export const ROLES: Role[] = ["keeper", "left wing", "left back", "right back", "right wing", "pivot"];
/** What somebody wants at this moment. */
export type Order = {
  /** Which way to go, and how much of their speed, from 0 to 1. */ x: number; z: number; run: boolean;
  /** A direction to look in while going slowly. */ face?: number;
  /** Held while the arm is back. The ball leaves when it is let go. */ shoot?: boolean; /** Where in the goal: across, seen in the hall, and how high. */ aim?: { z: number; y: number }; /** Over the keeper, softly. */ lob?: boolean;
  /** Whom to pass to. */ pass?: number; jump?: boolean; feint?: boolean;
  /** Without the ball: grab for it, stand in the way, or put both arms up. */ grab?: boolean; press?: boolean; block?: boolean;
};
export type Act = { kind: "wind" | "fire" | "pass" | "catch" | "feint" | "grab" | "block" | "pick"; t: number; side?: number; to?: number; power?: number; aim?: { z: number; y: number }; lob?: boolean; done?: boolean; apex?: boolean; low?: boolean };
/** A keeper who goes for the ball: where it will come, and where their hand or foot is now. `t` is below 0 until they react. */
export type Save = { t: number; z: number; y: number; hz: number; hy: number; foot: boolean; side: number; over: number };
export type Player = Spot & {
  id: number; team: 0 | 1; role: Role; keeper: boolean; /** 1 throws with the right hand, -1 with the left. */ hand: 1 | -1;
  y: number; up: number; vx: number; vz: number; /** The way the body faces: 0 is along z. */ turn: number;
  act: Act | null; save: Save | null; /** Arms up: from 0 to 1. */ arms: number;
  /** Since they have had the ball in their hands without a dribble, in seconds and in meters. */ held: number; walked: number; dribbled: boolean; /** When they got it. */ got: number; /** The round of the dribble, or -1 without one. */ beat: number;
  /** How much somebody has hold of them, how long they have pushed against a line, and how long they are off balance. */ caught: number; lean: number; daze: number; tired: number;
  /** Until when they can't try again. */ rest: number; /** Still in the area after a jump. */ inside: boolean; press: boolean;
};
export type Kind = "off" | "free" | "side" | "corner" | "keeper" | "seven";
export type Restart = { kind: Kind; team: 0 | 1; spot: Spot; by: number; fetch: number; stage: "fetch" | "bring" | "wait"; t: number; all: number; why: string };
export type Happened =
  | { kind: "whistle"; long?: boolean } | { kind: "goal"; team: 0 | 1; by: number; speed: number } | { kind: "save"; by: number; caught: boolean } | { kind: "post" | "net" | "bounce" | "wall"; hard: number }
  | { kind: "shot"; by: number; speed: number; apex: boolean; jump: boolean } | { kind: "pass" | "catch" | "steal" | "cut" | "block" | "feint" | "jump" | "land" | "miss"; by: number } | { kind: "call"; why: string; team: 0 | 1; restart: Kind } | { kind: "passive"; team: 0 | 1 } | { kind: "turn"; team: 0 | 1 } | { kind: "half" } | { kind: "end" };

/** How long somebody may hold the ball, how far three steps take them, and how fast the arm is. */
export const THREE = 3, STEPS = 3.1, SWING = 0.1, THROW = 0.12;
export const RUN = 6.6, JOG = 4.4, SIDE = 3.5, JUMP = 3.35, FULL = 0.5;
/** How long an attack may last before the arm goes up, and how long after that. */
export const PATIENCE = 26, LAST = 9;
const EASY: Order = { x: 0, z: 0, run: false };

export function matchOf({ level = "normal", seed = 1, human = true, seconds = 240, mates = MATES, both }: { level?: Level; seed?: number; /** Whether somebody plays team 0. */ human?: boolean; /** The length of a half. */ seconds?: number; mates?: Wits; /** Gives both teams these wits, for tests. */ both?: Wits } = {}) {
  const random = chance(seed), wits: [Wits, Wits] = [both ?? mates, both ?? LEVELS[level]];
  const players = [0, 1].flatMap((team) => ROLES.map((role, i): Player => ({ id: team * 6 + i, team: team as 0 | 1, role, keeper: !i, hand: role === "right wing" || role === "right back" ? -1 : 1, x: 0, z: 0, y: 0, up: 0, vx: 0, vz: 0, turn: 0, act: null, save: null, arms: 0, held: 0, walked: 0, dribbled: false, got: 0, beat: -1, caught: 0, lean: 0, daze: 0, tired: 0, rest: 0, inside: false, press: false })));
  const g = {
    level, random, wits, players, human, seconds,
    /** Seconds since the start, whole seconds left in the half, and which half. */ t: 0, clock: seconds, half: 1 as 1 | 2,
    score: [0, 0] as [number, number], /** Which goal each team attacks: 1 is toward the entrance. */ dir: [1, -1] as [number, number],
    phase: "ready" as "ready" | "live" | "restart" | "goal" | "half" | "end", since: 0,
    ball: { x: 0, y: BALL, z: 0, vx: 0, vy: 0, vz: 0, holder: null as number | null, /** Who touched it last, whom it is meant for, and what it is. */ last: 0, from: -1, to: null as number | null, kind: "loose" as "loose" | "pass" | "shot", age: 0, tried: new Set<number>(), /** From where it was caught to where it is carried, from 0 to 1, and that difference as the body sees it. */ off: { r: 0, a: 0, y: 0 }, ease: 1 },
    restart: null as Restart | null, /** After a whistle, until the ball has left the hand. */ fresh: null as { by: number; kind: Kind; t: number } | null,
    attack: { team: 0 as 0 | 1, t: 0, warned: false }, /** Who is played. */ me: 2, /** Until when a mate runs free. */ call: { id: -1, t: 0 },
    /** What whoever plays likes to do: where shots go (three columns, two rows), and to whom passes go. */ habits: { shots: [0, 0, 0, 0, 0, 0], passes: [0, 0, 0, 0, 0, 0], total: 0 },
    stats: [0, 1].map(() => ({ shots: 0, saves: 0, lost: 0, passes: 0, time: 0 })), scorers: new Map<number, number>(),
    happened: [] as Happened[], next: 0 as 0 | 1, lastShot: { by: -1, speed: 0, /** Let go at the top of a jump. */ apex: false },
    side: (team: number) => g.dir[team], own: (team: number) => -g.dir[team],
    holder: () => (g.ball.holder === null ? null : players[g.ball.holder]),
    step, swap, carry, best,
  };
  const mind: Mind = mindOf(g), say = (h: Happened) => { g.happened.push(h); };

  /** Where everybody stands for a throw-off: attackers near the middle line, all in their own half. */
  function start(team: number, role: Role): Spot { const s = g.dir[team]; return { keeper: { x: -s * 18.9, z: 0 }, "left wing": { x: -s * 1, z: -s * 8.2 }, "left back": { x: -s * 0.15, z: 0 }, "right back": { x: -s * 1.6, z: s * 3.6 }, "right wing": { x: -s * 1, z: s * 8.2 }, pivot: { x: -s * 1.4, z: -s * 3.2 } }[role]; }
  function lineUp(first: 0 | 1) {
    for (const p of players) { const s = start(p.team, p.role), back = p.team === first ? 0 : -g.dir[p.team] * (p.keeper ? 0 : 2.6); Object.assign(p, { x: s.x + back, z: s.z, y: 0, up: 0, vx: 0, vz: 0, turn: Math.atan2(g.dir[p.team], 0), act: null, save: null, arms: 0, caught: 0, lean: 0, daze: 0, inside: false, held: 0, walked: 0, dribbled: false, beat: -1 }); }
    const by = first * 6 + 2; take(players[by], true); g.ball.ease = 1; place(players[by]);
    g.restart = { kind: "off", team: first, spot: { x: 0, z: 0 }, by, fetch: by, stage: "wait", t: 0, all: 0, why: "" };
    g.attack = { team: first, t: 0, warned: false }; g.fresh = null; if (human) g.me = first === 0 ? 2 : 3;
  }

  // ---------- The ball in the hands ----------
  /** Where the ball is on somebody, as their body sees it: to the right, ahead, and up. */
  function carry(p: Player) {
    const a = p.act, h = p.hand, tall = p.y;
    if (a?.kind === "wind") { const t = hold(a.t / 0.22); return { r: h * (0.28 + 0.14 * t), a: 0.34 - 0.62 * t, y: tall + 1.2 + 0.72 * Math.sin((t * Math.PI) / 2) }; }
    if (a?.kind === "fire" && !a.done) { const t = hold(a.t / SWING); return { r: h * (0.42 - 0.2 * t), a: -0.28 + 0.8 * t * t, y: tall + 1.92 + 0.22 * Math.sin(t * Math.PI * 0.8) - (a.low ? 0.5 * t : 0) }; }
    if (a?.kind === "pass" && !a.done) { const t = hold(a.t / THROW), back = Math.sin(Math.min(1, t * 1.6) * Math.PI); return { r: h * (0.26 + 0.08 * back), a: 0.3 - 0.36 * back + 0.3 * t * t, y: tall + 1.3 + 0.34 * back + 0.12 * t }; }
    if (a?.kind === "feint") { const s = Math.sin(hold(a.t / 0.38) * Math.PI); return { r: h * 0.24 - (a.side ?? 0) * 0.3 * s, a: 0.34, y: tall + 1.12 }; }
    if (p.beat >= 0) {
      // The hand lies on the ball for the upper third of the way.
      const q = Math.abs(2 * p.beat - 1), top = 0.86, y = BALL + (top - BALL) * (1 - (1 - q) ** 2.1), v = Math.hypot(p.vx, p.vz);
      return { r: h * 0.36, a: 0.34 + v * 0.045 + (p.beat < 0.5 ? 0 : 0.03), y: tall + y };
    }
    return { r: h * 0.1, a: 0.33, y: tall + 1.14 };
  }
  const outward = (p: Player, o: { r: number; a: number; y: number }) => { const s = Math.sin(p.turn), c = Math.cos(p.turn); return { x: p.x + s * o.a - c * o.r, y: o.y, z: p.z + c * o.a + s * o.r }; };
  function place(p: Player) {
    const b = g.ball, c = carry(p), e = 1 - b.ease, w = outward(p, { r: c.r + b.off.r * e, a: c.a + b.off.a * e, y: c.y + b.off.y * e });
    b.x = w.x; b.z = w.z; b.y = Math.max(BALL, w.y);
  }
  /** Somebody has the ball now. It glides from where it was into their hands. */
  function take(p: Player, quiet = false) {
    const b = g.ball, was = b.last >= 0 ? players[b.last]?.team : null;
    b.holder = p.id; b.to = null; b.kind = "loose"; b.last = p.id; b.vx = b.vy = b.vz = 0; p.held = p.walked = 0; p.dribbled = false; p.got = g.t; p.beat = -1;
    const low = b.y < 0.6; p.act = { kind: low ? "pick" : "catch", t: 0 };
    const c = carry(p), s = Math.sin(p.turn), k = Math.cos(p.turn), dx = b.x - p.x, dz = b.z - p.z; b.off = { a: dx * s + dz * k - c.a, r: -dx * k + dz * s - c.r, y: b.y - c.y }; b.ease = 0;
    if (g.attack.team !== p.team) { g.attack = { team: p.team, t: 0, warned: false }; say({ kind: "turn", team: p.team }); if (g.phase === "live" && was !== null) g.stats[1 - p.team].lost++; }
    if (human && !p.team) g.me = p.id;
    if (!quiet) say({ kind: "catch", by: p.id });
  }
  /** The ball leaves the hands with a speed. */
  function loose(p: Player, v: { vx: number; vy: number; vz: number }, kind: "pass" | "shot" | "loose", to: number | null = null) {
    place(p); Object.assign(g.ball, v, { holder: null, kind, to, from: p.id, last: p.id, age: 0 }); g.ball.tried.clear(); p.beat = -1; p.held = p.walked = 0; p.dribbled = false; g.fresh = null;
  }

  // ---------- The rules ----------
  /** The game stops and goes on somewhere else. */
  function call(kind: Kind, team: 0 | 1, spot: Spot, why: string) {
    if (g.phase !== "live") return;
    // The spot stays where it is, also if it was where somebody stood who runs on.
    spot = kind === "side" ? { x: hold(spot.x, -X + 0.2, X - 0.2), z: (Math.sign(spot.z) || 1) * Z } : { x: spot.x, z: spot.z };
    const b = g.ball, s = g.dir[team]; let by = team * 6 + 2;
    if (kind === "keeper") { by = team * 6; spot = { x: -s * 17.6, z: hold(b.z, -2, 2) }; }
    else if (kind === "seven") { spot = { x: s * (X - SEVEN), z: 0 }; by = [...players].filter((p) => p.team === team && !p.keeper).sort((p, q) => (g.scorers.get(q.id) ?? 0) - (g.scorers.get(p.id) ?? 0) || (p.role === "left back" ? -1 : 1))[0].id; }
    else {
      if (kind === "free") { spot = { x: hold(spot.x, -X + 0.3, X - 0.3), z: hold(spot.z, -Z + 0.3, Z - 0.3) }; if (reach(spot, s) < NINE + 0.15) spot = at(spot, s, NINE + 0.15); if (reach(spot, -s) < AREA + 0.2) spot = at(spot, -s, AREA + 0.2); spot.z = hold(spot.z, -Z + 0.3, Z - 0.3); }
      by = nearest(players.filter((p) => p.team === team && !p.keeper), b).id;
    }
    // Whoever has the ball and may not go on with it puts it on the floor.
    const h = g.holder(); if (h && h.id !== by) { loose(h, { vx: Math.sin(h.turn) * 0.7, vy: 0, vz: Math.cos(h.turn) * 0.7 }, "loose"); h.act = null; }
    if (h && h.id === by) { h.act = null; h.beat = -1; h.dribbled = false; }
    g.restart = { kind, team, spot, by, fetch: by, stage: h?.id === by ? "bring" : "fetch", t: 0, all: 0, why }; if (g.attack.team !== team) g.attack = { team, t: 0, warned: false };
    g.phase = "restart"; g.since = 0; g.fresh = null; say({ kind: "whistle" }); say({ kind: "call", why, team, restart: kind }); if (human && !team) g.me = by;
  }
  const nearest = (list: Player[], to: Spot) => list.reduce((m, p) => (far(p, to) < far(m, to) ? p : m));
  const other = (t: 0 | 1) => (1 - t) as 0 | 1;
  function goal(side: number) {
    const team = g.dir[0] === side ? 0 : 1, b = g.ball, by = players[b.from]?.team === team ? b.from : g.lastShot.by >= 0 && players[g.lastShot.by].team === team ? g.lastShot.by : -1;
    g.score[team]++; if (by >= 0) g.scorers.set(by, (g.scorers.get(by) ?? 0) + 1);
    g.phase = "goal"; g.since = 0; g.fresh = null; b.to = null; b.kind = "loose"; say({ kind: "whistle" }); say({ kind: "goal", team, by, speed: g.lastShot.speed });
    const to = other(team); g.restart = { kind: "off", team: to, spot: { x: 0, z: 0 }, by: to * 6 + 2, fetch: to * 6, stage: "fetch", t: 0, all: 0, why: "" }; g.attack = { team: to, t: 0, warned: false };
  }
  function out(side: number) {
    const b = g.ball, last = players[b.last], team = last.team;
    if (b.kind === "shot") say({ kind: "miss", by: b.from });
    if (!side) return call("side", other(team), { x: hold(b.x, -X + 0.2, X - 0.2), z: Math.sign(b.z) * Z }, "side");
    const defends = g.own(0) === side ? 0 : 1;
    if (team !== defends || last.keeper) call("keeper", defends as 0 | 1, b, "out"); else call("corner", other(team), { x: side * X, z: Math.sign(b.z || 1) * Z }, "corner");
  }

  // ---------- One moment ----------
  function step(dt: number, wants?: Order) {
    g.t += dt; g.since += dt; g.call.t -= dt;
    if (g.phase === "ready") { if (g.since > 2.4) { g.phase = "live"; g.fresh = { by: g.restart!.by, kind: "off", t: 0 }; g.restart = null; say({ kind: "whistle", long: true }); } }
    else if (g.phase === "half") { if (g.since > 6) { g.half = 2; g.clock = seconds; g.dir = [-g.dir[0], -g.dir[1]]; g.next = other(g.next); lineUp(g.next); g.phase = "ready"; g.since = 0; } }
    else if (g.phase === "end") { /* Everybody goes on as they are. */ }
    else if (g.phase === "goal" && g.since > 2.6) { g.phase = "restart"; g.since = 0; }
    if (g.phase === "live") {
      g.clock = Math.max(0, g.clock - dt); g.attack.t += dt; g.stats[g.attack.team].time += dt; if (g.fresh) g.fresh.t += dt;
      if (!g.attack.warned && g.attack.t > PATIENCE) { g.attack.warned = true; say({ kind: "passive", team: g.attack.team }); }
      if (g.attack.warned && g.attack.t > PATIENCE + LAST && g.ball.kind !== "shot") call("free", other(g.attack.team), g.ball, "passive");
      // A shot that is on its way still counts.
      else if (!g.clock && !(g.ball.kind === "shot" && g.ball.age < 1.4) && !players.some((p) => p.act?.kind === "fire")) { say({ kind: "whistle", long: true }); g.phase = g.half === 1 ? "half" : "end"; g.since = 0; g.restart = null; g.fresh = null; say({ kind: g.phase }); if (g.half === 2 || g.phase === "half") { const h = g.holder(); if (h) loose(h, { vx: 0, vy: 0, vz: 0 }, "loose"); } }
    }
    if (g.phase === "restart" || (g.phase === "goal" && g.since > 0.9)) again(dt);
    // The keeper is only played with the ball in their hands. Else they guard the goal by themselves.
    if (human && players[g.me].keeper && g.ball.holder !== g.me && g.ball.to !== g.me) g.me = best().id;
    const orders = players.map((p) => (human && g.phase === "live" && wants && p.id === g.me ? steer(p, wants) : mind.order(p, dt)));
    players.forEach((p, i) => act(p, orders[i], dt));
    players.forEach((p, i) => move(p, orders[i], dt));
    apart(); touch(dt);
    const b = g.ball, h = g.holder();
    if (h) { b.ease = Math.min(1, b.ease + dt / 0.2); place(h); hands(h, dt); } else flight(dt);
    if (human && g.phase === "live" && g.attack.team === 1 && !wants?.pass) watch(dt);
  }
  /** Whoever plays without pressing anything still catches a pass that comes to them. */
  function steer(p: Player, o: Order): Order { const m = g.ball.to === p.id && !o.x && !o.z ? mind.order(p, 0) : null; return m ? { ...o, x: m.x, z: m.z, run: m.run, face: m.face } : o; }

  /** What somebody does with their arms and legs besides running. */
  function act(p: Player, o: Order, dt: number) {
    const b = g.ball, has = b.holder === p.id, live = g.phase === "live", a = p.act;
    p.rest -= dt; p.daze = Math.max(0, p.daze - dt); p.press = Boolean(o.press) && !has;
    p.arms += ((o.block || a?.kind === "block" || o.press ? 1 : 0) - p.arms) * (1 - Math.exp(-dt * 14));
    if (a) {
      a.t += dt;
      if (a.kind === "wind") { if (o.aim) a.aim = o.aim; a.lob = o.lob; if (!has) p.act = null; else if (!o.shoot && a.t >= 0.16) p.act = { kind: "fire", t: 0, power: hold(a.t / FULL, 0.2, 1), aim: a.aim, lob: a.lob, apex: p.y > 0 && Math.abs(p.up) < 0.75, low: (a.aim?.y ?? 1) < 0.4 }; }
      else if (a.kind === "fire" && !a.done && a.t >= SWING) { a.done = true; if (has) shoot(p, a); }
      else if (a.kind === "pass" && !a.done && a.t >= THROW) { a.done = true; if (has && a.to !== undefined) pass(p, players[a.to]); }
      else if (a.kind === "grab" && !a.done && a.t >= 0.13) { a.done = true; steal(p); }
      const long = { wind: 9, fire: 0.42, pass: 0.4, catch: 0.22, feint: 0.38, grab: 0.45, block: 0.62, pick: 0.35 }[a.kind];
      if (p.act === a && a.t > long) p.act = null;
    }
    const free = !p.act || p.act.kind === "catch" || p.act.kind === "pick", ground = p.y <= 0 && p.up <= 0;
    if (has && (live || g.restart?.kind === "off")) {
      if (o.pass !== undefined && (free || p.act?.kind === "wind") && b.ease > 0.4 && o.pass !== p.id) { p.act = { kind: "pass", t: 0, to: o.pass }; pickUp(p); }
      else if (o.shoot && free && live && b.ease > 0.4 && !p.keeper) { p.act = { kind: "wind", t: 0, aim: o.aim, lob: o.lob }; pickUp(p); }
      else if (o.feint && free && ground && p.rest <= 0 && live) { const s = Math.sin(p.turn), c = Math.cos(p.turn), side = Math.sign(-(o.x * c - o.z * s)) || (random() < 0.5 ? 1 : -1); p.act = { kind: "feint", t: 0, side }; p.rest = 1.1; p.vx += -c * side * 2.6 + s * 0.8; p.vz += s * side * 2.6 + c * 0.8; say({ kind: "feint", by: p.id }); for (const d of players) if (d.team !== p.team && !d.keeper && far(d, p) < 2.2 && random() < (human && d.id === g.me ? 0 : wits[d.team].fooled)) d.daze = 0.55; }
    }
    if (o.jump && ground && live && p.daze <= 0 && p.rest <= 0.6) { p.up = JUMP; p.y = 1e-4; say({ kind: "jump", by: p.id }); if (has) { pickUp(p); const v = Math.hypot(p.vx, p.vz); if (v > 0.5) { const m = Math.min(1.12, 5.2 / v); p.vx *= m; p.vz *= m; } } else p.rest = 0.9; }
    if (!has && free && live && ground) {
      if (o.grab && p.rest <= 0) { p.act = { kind: "grab", t: 0 }; p.rest = 0.9; }
      else if (o.block && p.rest <= 0) { p.act = { kind: "block", t: 0 }; p.rest = 0.8; }
    }
  }
  function pickUp(p: Player) { if (p.beat < 0) return; const b = g.ball, was = carry(p); p.beat = -1; p.dribbled = true; p.held = 0; p.walked = 0; const c = carry(p); b.off = { r: was.r - c.r, a: was.a - c.a, y: was.y - c.y }; b.ease = 0.15; }

  function shoot(p: Player, a: Act) {
    const s = g.dir[p.team], b = g.ball, w = p.team === 0 && human ? { shot: 0.62 } : wits[p.team], aim = a.aim ?? { z: 0, y: 1.2 }, r = reach(p, s), rival = Math.min(...players.filter((d) => d.team !== p.team && !d.keeper).map((d) => far(d, p)));
    place(p);
    const apex = Boolean(a.apex), power = a.power ?? 0.7, v = a.lob ? 0 : (15 + 11.5 * power) * (1 - 0.1 * p.tired) * (p.y > 0 ? 1.03 : 1), wide = (0.1 + 0.026 * r + 0.16 * Math.max(0, power - 0.85) * 3 + (rival < 1.1 ? 0.13 : 0) + 0.05 * p.tired) * (apex ? 0.55 : 1) * w.shot * 1.5;
    const to = { x: s * X, y: Math.max(0.12, aim.y + random.bell() * wide * 0.62), z: aim.z + random.bell() * wide }, d = Math.hypot(to.x - b.x, to.z - b.z);
    let go;
    if (a.lob) { const t = 0.62 + d * 0.028; go = { vx: (to.x - b.x) / t, vz: (to.z - b.z) / t, vy: (Math.max(1.45, to.y) - b.y) / t + (G * t) / 2 }; }
    else if (to.y < 0.42) { const f = 0.74, q = { x: b.x + (to.x - b.x) * f, z: b.z + (to.z - b.z) * f, y: BALL }; go = toss(b, q, v); }
    else go = toss(b, to, v);
    loose(p, { vx: go.vx, vy: go.vy, vz: go.vz }, "shot");
    const speed = Math.hypot(b.vx, b.vy, b.vz); g.lastShot = { by: p.id, speed, apex }; g.stats[p.team].shots++; say({ kind: "shot", by: p.id, speed, apex, jump: p.y > 0 });
    if (human && !p.team) { const col = to.z * s < -0.5 ? 0 : to.z * s > 0.5 ? 2 : 1, row = to.y > 1 ? 0 : 1; g.habits.shots[row * 3 + col]++; g.habits.total++; }
    mind.shot(p);
  }
  function pass(p: Player, to: Player) {
    const b = g.ball, d = far(p, to), v = hold(11 + d * 0.62, 12, 21), w = p.team === 0 && human ? 0.5 : wits[p.team].throws, t = d / v, lead = to.keeper ? 0 : 0.92;
    place(p);
    const wide = (0.05 + d * 0.014) * w * 1.6, aim = { x: to.x + to.vx * t * lead + random.bell() * wide, z: to.z + to.vz * t * lead + random.bell() * wide, y: 1.35 + random.bell() * wide * 0.4 }, go = toss(b, aim, v);
    aim.z = hold(aim.z, -Z + 0.2, Z - 0.2);
    loose(p, { vx: go.vx, vy: go.vy, vz: go.vz }, "pass", to.id); g.stats[p.team].passes++; say({ kind: "pass", by: p.id });
    if (human && !p.team) { g.habits.passes[to.id % 6]++; if (g.phase === "live") g.me = to.id; }
    for (const q of players) q.rest = Math.min(q.rest, 0.3);
  }
  function steal(p: Player) {
    const h = g.holder(); if (!h || h.team === p.team || h.keeper || g.fresh || far(p, h) > 1.15) { p.daze = Math.max(p.daze, 0.25); return; }
    // The ball is easier to reach on the side where it bounces.
    const b = g.ball, open = far(p, b) < far(p, h) + 0.1, odds = (h.beat >= 0 ? 0.4 : 0.1) + (open ? 0.16 : -0.14) - (h.act?.kind === "feint" ? 0.3 : 0) + (h.team === 0 && human ? wits[1].steal : 0);
    if (random() < odds) { const a = Math.atan2(p.x - h.x, p.z - h.z) + (random() - 0.5) * 1.2; loose(h, { vx: Math.sin(a) * 2.6, vy: 0.6, vz: Math.cos(a) * 2.6 }, "loose"); b.last = p.id; h.daze = 0.4; p.rest = 0; say({ kind: "steal", by: p.id }); }
    else if (random() < 0.34) foul(p, h); else p.daze = 0.5;
  }
  function foul(d: Player, h: Player) {
    const s = g.dir[h.team], between = players.filter((q) => q.team === d.team && !q.keeper && q !== d && reach(q, s) < reach(h, s) && beside(q, h, { x: s * X, z: 0 }).d < 1.1).length;
    const clear = reach(h, s) < 8.4 && !between && (h.y > 0 || h.act?.kind === "wind");
    call(clear ? "seven" : "free", h.team, h, clear ? "seven" : "foul");
  }

  function move(p: Player, o: Order, dt: number) {
    const has = g.ball.holder === p.id, a = p.act;
    if (p.up || p.y > 0) {
      p.up -= G * dt; p.y += p.up * dt; p.x += p.vx * dt; p.z += p.vz * dt;
      if (p.y <= 0) { p.y = 0; p.up = 0; say({ kind: "land", by: p.id }); p.inside = [-1, 1].some((s) => reach(p, s) < AREA); if (has && p.act?.kind !== "fire") { p.walked += 0.9; if (p.inside && !p.keeper && g.phase === "live") call("free", other(p.team), p, "area"); } p.daze = Math.max(p.daze, 0.12); }
    } else {
      let top = p.keeper ? (o.run ? 5.6 : 3.4) : o.run ? RUN : JOG; const l = Math.hypot(o.x, o.z), much = Math.min(1, l), ux = l ? o.x / l : 0, uz = l ? o.z / l : 0, s = Math.sin(p.turn), c = Math.cos(p.turn), ahead = ux * s + uz * c;
      top *= (1 - 0.13 * p.tired) * (has ? 0.94 : 1) * (a?.kind === "wind" ? 0.62 : 1) * (p.daze > 0 ? 0.35 : 1) * (1 - 0.6 * hold(p.caught * 2)); if (g.fresh?.by === p.id) top = 0;
      if (ahead < 0.55) top = Math.min(top, g.attack.team === p.team ? SIDE : SIDE + 0.9);
      const ex = ux * much * top - p.vx, ez = uz * much * top - p.vz, e = Math.hypot(ex, ez), most = (ex * p.vx + ez * p.vz < 0 ? 12 : 8.5) * dt * (p.daze > 0 ? 0.6 : 1), k = e > most ? most / e : 1;
      if (a?.kind !== "feint") { p.vx += ex * k; p.vz += ez * k; }
      p.x += p.vx * dt; p.z += p.vz * dt;
      const v = Math.hypot(p.vx, p.vz); p.tired = hold(p.tired + (v > 5 ? 0.012 : v > 3 ? 0.002 : -0.012) * dt * (g.phase === "live" ? 1 : 2));
      lines(p, o, has, dt);
    }
    // The body turns toward where they go once they are quick, and else to where they look.
    const v = Math.hypot(p.vx, p.vz), aim = a?.aim, goalward = (z: number) => Math.atan2(g.dir[p.team] * X - p.x, z - p.z), to = a?.kind === "wind" || (a?.kind === "fire" && !a.done) ? goalward(aim?.z ?? 0) : a?.kind === "pass" && a.to !== undefined ? Math.atan2(players[a.to].x - p.x, players[a.to].z - p.z) : p.save ? null : v > SIDE + 0.25 ? Math.atan2(p.vx, p.vz) : o.face ?? (v > 0.6 ? Math.atan2(p.vx, p.vz) : null);
    if (to !== null) { const d = near(to - p.turn), most = (a?.kind === "wind" || a?.kind === "pass" ? 15 : p.y > 0 ? 3 : 9.5) * dt; p.turn = near(p.turn + hold(d, -most, most)); }
    const q = { x: p.x, z: p.z + COURT.middle }; if (keepIn(q, 0.3)) { p.x = q.x; p.z = q.z - COURT.middle; }
    if (p.keeper) dive(p, dt);
  }
  /** Nobody but the keeper stands in the goal area, and nobody carries the ball over a line. Whoever keeps pushing is whistled. */
  function lines(p: Player, o: Order, has: boolean, dt: number) {
    let pushed = false, why = "";
    if (!p.keeper && (g.phase === "live" || p.id !== g.restart?.fetch && p.id !== g.restart?.by)) for (const s of [-1, 1]) {
      const r = reach(p, s); if (r > AREA + 0.12) continue;
      const edge = at(p, s, AREA + 0.12);
      if (p.inside && r < AREA) { const d = far(p, edge) || 1, k = Math.min(1, (2.4 * dt) / d); p.x += (edge.x - p.x) * k; p.z += (edge.z - p.z) * k; continue; }
      const nx = edge.x - s * X, nz = edge.z - hold(edge.z, -GOAL, GOAL), l = Math.hypot(nx, nz) || 1, into = (p.vx * nx + p.vz * nz) / l; p.x = edge.x; p.z = edge.z; p.inside = false;
      if (into < 0) { p.vx -= (into * nx) / l; p.vz -= (into * nz) / l; } if (o.x * nx + o.z * nz < -0.5 * l) { pushed = true; why = "area"; }
    }
    if (p.inside && [-1, 1].every((s) => reach(p, s) > AREA)) p.inside = false;
    if (has && !p.keeper && g.phase === "live") {
      if (Math.abs(p.z) > Z - 0.12) { if (o.z * p.z > 0.4 * Z) { pushed = true; why = "side"; } p.z = Math.sign(p.z) * (Z - 0.12); p.vz = 0; }
      if (Math.abs(p.x) > X - 0.12) { p.x = Math.sign(p.x) * (X - 0.12); p.vx = 0; }
    }
    p.lean = pushed && has ? p.lean + dt : 0;
    if (p.lean > 0.75 && g.phase === "live") { p.lean = 0; call(why === "side" ? "side" : "free", other(p.team), p, why); }
  }
  /** Between two whistles everybody makes room for whoever fetches the ball, or they could be stuck between two others. */
  const first = (p: Player) => g.phase === "restart" && g.restart !== null && (p.id === g.restart.fetch || p.id === g.restart.by);
  /** Bodies don't go through each other. */
  function apart() {
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) { const a = players[i], b = players[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), r = 0.62; if (d >= r || Math.abs(a.y - b.y) > 0.9) continue; const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0, m = (r - d) / 2, sa = first(a) ? 0 : first(b) ? 2 : a.keeper && !b.keeper ? 0.3 : 1; a.x -= nx * m * sa; a.z -= nz * m * sa; b.x += nx * m * (2 - sa); b.z += nz * m * (2 - sa); const into = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (into > 0) { a.vx -= nx * into * 0.5; a.vz -= nz * into * 0.5; b.vx += nx * into * 0.5; b.vz += nz * into * 0.5; } if (a.team !== b.team) crash(a, b, into); }
  }
  function crash(a: Player, b: Player, hard: number) {
    const h = g.holder(); if (!h || g.phase !== "live" || (h !== a && h !== b)) return;
    const d = h === a ? b : a; if (d.keeper || h.keeper) return;
    if ((h.y > 0 || h.act?.kind === "wind") && hard > 2.6 && Math.hypot(d.vx, d.vz) > 1.9) return foul(d, h);
    // Someone who runs down a defender who already stands there loses the ball.
    if (hard > 4.6 && Math.hypot(d.vx, d.vz) < 0.6 && random() < 0.5) call("free", d.team, d, "charge");
  }
  /** A defender who has hold of the one with the ball slows them down, and soon stops the game. */
  function touch(dt: number) {
    const h = g.holder(); for (const p of players) if (p !== h) p.caught = 0; if (!h || h.keeper || g.phase !== "live" || g.fresh) return;
    const by = players.find((d) => d.team !== h.team && !d.keeper && d.press && d.daze <= 0 && far(d, h) < 0.86);
    h.caught = by ? h.caught + dt : Math.max(0, h.caught - dt * 2); if (by && h.caught > 0.7) { h.caught = 0; foul(by, h); }
  }
  /** Three steps and three seconds. The dribble starts by itself while it is allowed. */
  function hands(p: Player, dt: number) {
    const v = Math.hypot(p.vx, p.vz), was = p.beat; if (g.phase !== "live") { p.held = p.walked = 0; return; }
    if (g.fresh?.by === p.id) { p.held = g.fresh.t; if (g.fresh.t > THREE + 1.2) call("free", other(p.team), p, "time"); return; }
    if (p.beat >= 0) { p.beat += dt / (0.62 - 0.02 * v); if (was < 0.5 && p.beat >= 0.5) say({ kind: "bounce", hard: 4 }); if (p.beat >= 1) p.beat -= 1; return; }
    p.held += dt; if (p.y <= 0) p.walked += v * dt;
    if (!p.act && !p.dribbled && p.y <= 0 && (p.walked > 1.5 || p.held > 1.6)) { const c = carry(p); p.beat = 0; const n = carry(p); g.ball.off = { r: c.r - n.r, a: c.a - n.a, y: c.y - n.y }; g.ball.ease = 0; return; }
    if (p.keeper && [-1, 1].some((s) => reach(p, s) < AREA)) return;
    if (p.held > THREE + 0.25) call("free", other(p.team), p, "time"); else if (p.walked > STEPS + 0.25) call("free", other(p.team), p, "walk");
  }

  // ---------- The ball in the air ----------
  function flight(dt: number) {
    const b = g.ball; b.age += dt;
    // Out of play it soon lies still, as if someone stopped it.
    if (g.phase === "restart") { const k = Math.exp(-dt * 1.4); b.vx *= k; b.vz *= k; }
    let ended = false;
    fly(b, dt, (hit: Hit, side, hard) => {
      if (hit === "goal") { if (g.phase === "live" && (b.kind === "shot" || players[b.last].team !== undefined)) goal(side); }
      else if (hit === "out") { if (g.phase === "live") { out(side); ended = true; } }
      else say({ kind: hit === "floor" ? "bounce" : hit, hard });
    }, () => { if (ended) return true; for (const p of players) if (reachFor(p)) return true; return false; });
    if (b.kind !== "loose" && b.age > 1.6 && b.y < 0.4) { b.kind = "loose"; b.to = null; }
    if (!b.holder && b.kind === "shot" && g.dir.every((s) => s * b.vx < 1)) b.kind = "loose";
  }
  /** Whether somebody gets the ball, which is on its way. */
  function reachFor(p: Player): boolean {
    const b = g.ball; if (b.holder !== null || (p.id === b.from && b.age < 0.35)) return false;
    const dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz); if (d > 1.7) return false;
    const live = g.phase === "live", v = Math.hypot(b.vx, b.vy, b.vz), tall = b.y - p.y;
    if (p.keeper && live && b.kind === "shot" && players[b.from].team !== p.team) return saves(p, d, tall);
    if (!live && g.restart && p.id !== g.restart.fetch && p.id !== g.restart.by) return false;
    if (!live && !g.restart) return false;
    if (b.kind === "shot" && !p.keeper) {
      // A shot that meets a body or arms. Friends count too.
      const armsUp = p.arms > 0.5, body = d < 0.2 + BALL && tall < 1.7, arms = armsUp && d < 0.34 + BALL && tall > 1.2 && tall < 2.42; if (!body && !arms) return false;
      const nx = dx / (d || 1), nz = dz / (d || 1), into = b.vx * nx + b.vz * nz; if (into >= 0) return false;
      b.vx = (b.vx - 1.5 * into * nx) * 0.36 + random.bell() * 1.2; b.vz = (b.vz - 1.5 * into * nz) * 0.36 + random.bell() * 1.2; b.vy = Math.abs(b.vy) * 0.3 + 1.2 + random() * 1.6; b.kind = "loose"; b.last = p.id; b.from = p.id; b.age = 0; b.to = null; if (p.team !== g.attack.team) say({ kind: "block", by: p.id }); return false;
    }
    if (p.act && p.act.kind !== "catch" && p.act.kind !== "block" && p.act.kind !== "pick") return false;
    const friend = b.to !== null && players[b.to].team === p.team, area = !p.keeper && g.dir.some((s) => reach(b, s) < AREA - 0.1) && b.y < 0.5;
    if (area && live) return false;
    // A loose ball, or one meant for them or a friend.
    if (b.kind === "loose" || friend || !live) {
      const wide = p.id === b.to || !live ? 0.72 : 0.6; if (d > wide || tall > 2.3 || (friend && p.id !== b.to && d > 0.35)) return false;
      if (b.kind === "loose" && v > 13) return false;
      if (live) { if (b.tried.has(p.id)) return false; b.tried.add(p.id); }
      const rival = players.some((q) => q.team !== p.team && far(q, p) < 0.9), odds = live ? 0.992 - Math.max(0, v - 17) * 0.02 - (rival ? 0.05 : 0) - (tall > 2.05 || tall < 0.35 ? 0.08 : 0) : 1;
      if (random() < odds) { take(p); return true; }
      b.vx *= 0.25; b.vz *= 0.25; b.vy = 1.2; b.kind = "loose"; b.last = p.id; b.to = null; b.tried.clear(); b.tried.add(p.id); b.from = p.id; b.age = 0.1; return false;
    }
    // A pass between two others.
    if (b.kind === "pass" && !p.keeper && d < 0.7 && tall < 2.25 && !b.tried.has(p.id)) {
      b.tried.add(p.id); const w = wits[p.team], mine = human && p.id === g.me; if (b.age < (mine ? 0.12 : w.react * 0.8) || p.daze > 0) return false;
      if (random() < (mine ? 0.62 : w.cut)) { say({ kind: "cut", by: p.id }); if (random() < 0.6) { take(p, true); return true; } b.vx = b.vx * -0.15 + p.vx; b.vz = b.vz * -0.15 + p.vz; b.vy = 1.4; b.kind = "loose"; b.last = p.id; b.to = null; return false; }
    }
    return false;
  }

  // ---------- The keeper ----------
  /** The body goes to one side, and a hand or a foot to where the ball will come. */
  function dive(p: Player, dt: number) {
    const v = p.save; if (!v) return;
    v.t += dt; if (v.t < 0) return;
    if (v.t > v.over) { p.save = null; return; }
    const dz = v.z - p.z, body = Math.sign(dz) * Math.max(0, Math.abs(dz) - 0.55), go = 3.4 * Math.min(1, v.t / 0.12), back = v.t > 0.45;
    if (!back) { p.vz += hold(body / 0.12 - p.vz, -go * dt * 26, go * dt * 26); p.vz = hold(p.vz, -3.6, 3.6); }
    const tz = back ? v.side * 0.36 : hold(dz, -1.05, 1.05), ty = back ? 1.2 : v.y, ex = tz - v.hz, ey = ty - v.hy, e = Math.hypot(ex, ey), most = (back ? 2.2 : 8.4 * Math.min(1, 0.35 + v.t / 0.09)) * dt, k = e > most ? most / e : 1;
    v.hz += ex * k; v.hy += ey * k;
  }
  function saves(p: Player, d: number, tall: number): boolean {
    const b = g.ball, v = p.save, dz = b.z - p.z, dx = Math.abs(b.x - p.x); if (dx > 0.5 || d > 1.7) return false;
    // The trunk and the head, both arms as they are held, and the hand or the foot that goes for it.
    const body = dx < 0.24 && Math.abs(dz) < 0.21 + BALL * 0.7 && tall < 1.8, ready = !v || v.t < 0 ? dx < 0.36 && Math.abs(Math.abs(dz) - 0.42) < 0.15 && Math.abs(tall - 1.45) < 0.3 : false, tip = v && v.t >= 0 ? reaches(v, dz, tall) && dx < 0.42 : false;
    if (!body && !ready && !tip) return false;
    const fast = Math.hypot(b.vx, b.vy, b.vz), kept = random() < (body ? 0.3 : 0.12) + Math.max(0, 16 - fast) * 0.06; say({ kind: "save", by: p.id, caught: kept }); g.stats[p.team].saves++;
    if (kept) { take(p); return true; }
    const s = Math.sign(b.vx), aside = Math.sign(dz) || (random() < 0.5 ? 1 : -1), over = random() < 0.42;
    b.vx = over ? s * (1.5 + random() * 2.5) : -s * (2 + random() * 4.5); b.vz = aside * (3 + random() * 4.5); b.vy = over && tall > 1.2 ? 3 + random() * 2.5 : 0.6 + random() * 2;
    // What goes past the post beside the goal doesn't roll in.
    if (over) b.vz = aside * Math.max(Math.abs(b.vz), 5.5);
    b.x = p.x - s * (0.3 + BALL); b.kind = "loose"; b.last = p.id; b.from = p.id; b.age = 0; b.to = null; b.tried.clear(); return true;
  }
  /** Whether the arm or the leg that is stretched out is in the way: from the shoulder or the hip to its tip. */
  function reaches(v: Save, dz: number, tall: number) {
    const fz = Math.sign(v.hz) * 0.16, fy = v.foot ? 0.85 : 1.42, ex = v.hz - fz, ey = v.hy - fy, l = ex * ex + ey * ey || 1e-6, t = hold(((dz - fz) * ex + (tall - fy) * ey) / l, 0.25, 1);
    return Math.hypot(dz - fz - ex * t, tall - fy - ey * t) < BALL + (t > 0.85 ? 0.11 : 0.06);
  }

  // ---------- Starting again ----------
  function again(dt: number) {
    const r = g.restart; if (!r) return; r.t += dt; r.all += dt;
    const b = g.ball, by = players[r.by], h = g.holder();
    // Under the table or a bench nobody reaches the ball, so it is pushed back out from there.
    if (r.stage === "fetch" && !h && r.t > 4.5 && Math.hypot(b.vx, b.vz) < 0.3 && far(b, players[r.fetch]) > 0.6) { const q = players[r.fetch], d = far(b, q); b.vx = ((q.x - b.x) / d) * 3.2; b.vz = ((q.z - b.z) / d) * 3.2; }
    if (r.stage === "fetch") { if (h && h.id === r.by) { r.stage = "bring"; r.t = 0; } else if (h && h.id !== r.fetch) loose(h, { vx: 0, vy: 0, vz: 0 }, "loose"); if (!h && r.by !== r.fetch && b.kind !== "pass" && b.age > 2.2) r.fetch = r.by; return; }
    if (h?.id !== r.by) { r.stage = "fetch"; r.t = 0; return; }
    if (r.stage === "bring") { if (far(by, r.spot) < 0.35) { r.stage = "wait"; r.t = 0; } return; }
    const s = g.dir[r.team], ready = r.kind === "off" ? players.every((p) => p.keeper || p.x * g.dir[p.team] < 0.6) : r.kind === "seven" ? players.every((p) => p.keeper || p === by || reach(p, s) > NINE - 0.2) : players.every((p) => p.team === r.team || p.keeper || far(p, by) > 2.7);
    if (r.t > (r.kind === "seven" ? 1.6 : 0.45) && (ready || r.t > 5)) { g.phase = "live"; g.since = 0; g.fresh = { by: r.by, kind: r.kind, t: 0 }; g.restart = null; by.held = by.walked = 0; say({ kind: "whistle" }); if (human && !r.team) g.me = r.by; }
  }

  // ---------- Who is played ----------
  let calm = 0;
  /** In defence whoever plays gets the player who can do most: the one nearest to the ball and to its way to the goal. */
  function watch(dt: number) { calm -= dt; const me = players[g.me]; if (calm > 0 || me.act || me.y > 0) return; const p = best(); if (p.id !== g.me && score(p) < score(me) - 1.6) { g.me = p.id; calm = 1.1; } }
  const score = (p: Player) => { const b = g.ball, own = { x: g.own(0) * X, z: 0 }; return far(p, b) + 1.2 * beside(p, b, own).d + (far(p, own) > far(b, own) + 0.5 ? 3 : 0); };
  function best() { return players.filter((p) => !p.team && !p.keeper).sort((p, q) => score(p) - score(q))[0]; }
  /** The next player: with the ball a mate runs free instead. */
  function swap() {
    if (!human || g.phase !== "live") return;
    const h = g.holder();
    if (h && h.id === g.me) { mind.call(); return; }
    const list = players.filter((p) => !p.team && !p.keeper).sort((p, q) => score(p) - score(q)); g.me = (list[0].id === g.me ? list[1] : list[0]).id; calm = 2.5;
  }

  lineUp(0);
  return g;
}
export type Game = ReturnType<typeof matchOf>;
export { EASY };
