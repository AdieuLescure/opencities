/** What everybody who isn't played does: how a team attacks and defends, what the one with the ball chooses, and how a keeper reads a shot. The three levels differ in what they see and try, never in how fast they run. */
import { AREA, at, BALL, beside, far, fly, GOAL, hold, NINE, reach, type Spot, X, Z } from "./court.ts";
import type { Game, Order, Player, Role } from "./game.ts";

export type Level = "easy" | "normal" | "expert";
export type Wits = {
  /** Seconds between two choices, and how far off their judgment is. */ think: number; noise: number;
  /** How wide shots and passes go, against a good player's 1. */ shot: number; throws: number;
  /** How long until they react, how often they cut a pass that comes by, how often a feint fools them, and what they add to a grab for the ball. */ react: number; cut: number; fooled: number; steal: number;
  /** The keeper: seconds to react, how far off they read the ball, in meters, and how far they come out. */ keep: number; read: number; out: number;
  /** Defence: how long a marker runs behind, how far they step out from the goal, how much neighbors help, how often they take hold of someone or put their arms up. */ lag: number; steps: number; /** How far ahead they see where someone runs, in seconds. */ ahead: number; help: number; press: number; blocks: number;
  /** Attack: runs forward as soon as the ball is won, crosses and changes places, and how good a chance they wait for. */ counter: boolean; weave: number; waits: number; /** How long they build up an attack first. */ calm: number;
  /** Learns where whoever plays likes to shoot and pass. */ adapts: boolean;
};
export const LEVELS: Record<Level, Wits> = {
  easy: { think: 0.62, noise: 0.24, shot: 1.45, throws: 1.5, react: 0.34, cut: 0.16, fooled: 0.85, steal: -0.16, keep: 0.3, read: 0.32, out: 0.5, lag: 0.4, ahead: 0, steps: 7.6, help: 0.3, press: 0.2, blocks: 0.2, counter: false, weave: 0, waits: 0.24, calm: 0.35, adapts: false },
  normal: { think: 0.36, noise: 0.11, shot: 1.05, throws: 1, react: 0.24, cut: 0.34, fooled: 0.55, steal: 0, keep: 0.215, read: 0.185, out: 1, lag: 0.16, ahead: 0.16, steps: 8.8, help: 0.7, press: 0.5, blocks: 0.5, counter: true, weave: 0.4, waits: 0.4, calm: 0.9, adapts: false },
  expert: { think: 0.2, noise: 0.045, shot: 0.8, throws: 0.75, react: 0.17, cut: 0.5, fooled: 0.3, steal: 0.12, keep: 0.18, read: 0.135, out: 1.35, lag: 0.08, ahead: 0.24, steps: 9.6, help: 1, press: 0.65, blocks: 0.75, counter: true, weave: 0.8, waits: 0.47, calm: 1, adapts: true },
};
/** The team of whoever plays is the same at every level. */
export const MATES: Wits = { ...LEVELS.normal, throws: 0.85 };

export type Mind = { order(p: Player, dt: number): Order; /** Told as a shot leaves the hand. */ shot(p: Player): void; /** Asks a mate to run free. */ call(): void };

/** Where each role attacks from: how far from the goal line, and how far to the left as seen by the attackers. */
const SLOT: Record<Role, { d: number; l: number }> = { keeper: { d: 38.8, l: 0 }, "left wing": { d: 5, l: 8.7 }, "left back": { d: 10.8, l: 3.9 }, "right back": { d: 10.8, l: -3.9 }, "right wing": { d: 5, l: -8.7 }, pivot: { d: 6.35, l: 0 } };
/** The places a shot can go, with the height. */
const CORNERS = [-1.18, -0.7, 0, 0.7, 1.18].flatMap((z) => [0.25, 0.95, 1.72].map((y) => ({ z, y })));

export function mindOf(g: Game): Mind {
  const { players, random, wits } = g;
  type Brain = { next: number; /** How long the arm stays back. */ hold: number; aim: { z: number; y: number } | null; lob: boolean; to: number; run: Spot | null; spot: Spot; press: boolean; drift: number; saw: number };
  const brains = players.map((): Brain => ({ next: 0, hold: 0, aim: null, lob: false, to: -1, run: null, spot: { x: 0, z: 0 }, press: false, drift: random() * 6, saw: 0 }));
  const marks: [number[], number[]] = [[], []]; let sorted = -1;
  const still = (face?: number): Order => ({ x: 0, z: 0, run: false, face });
  const look = (p: Spot, to: Spot) => Math.atan2(to.x - p.x, to.z - p.z);
  /** Goes to a spot, slows down before it, and looks somewhere meanwhile. */
  const toward = (p: Player, to: Spot, run: boolean, face?: number, close = 0.12): Order => { const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz); if (d < close) return still(face); const much = Math.min(1, d / (run ? 1.6 : 1)); return { x: (dx / d) * much, z: (dz / d) * much, run: run && d > 1.2, face }; };
  const rivals = (p: Player) => players.filter((q) => q.team !== p.team), mates = (p: Player) => players.filter((q) => q.team === p.team && q !== p);
  const slot = (p: Player): Spot => { const s = g.dir[p.team], o = SLOT[p.role]; return { x: s * (X - o.d), z: -s * o.l }; };

  /** How likely a shot from a spot goes in, as a rough guess: near, in front of the goal, and with nobody in the way. */
  function hope(p: Player, from: Spot = p) {
    const s = g.dir[p.team], r = reach(from, s); if (r > 15) return 0.01;
    const dx = Math.abs(s * X - from.x), angle = Math.atan2(dx, Math.max(0, Math.abs(from.z) - GOAL)) / (Math.PI / 2), base = r < 6 ? 0.8 : r < 7.5 ? 0.8 - (r - 6) * 0.16 : r < 12 ? 0.56 - (r - 7.5) * 0.1 : Math.max(0.01, 0.11 - (r - 12) * 0.04);
    let clear = 1; for (const q of players) if (q !== p && !q.keeper) { const { d, t } = beside(q, from, { x: s * X, z: from.z * 0.12 }); if (t > 0.03 && d < 0.75 && far(q, from) < 4.5) clear *= q.team === p.team ? 0.5 : 0.36 + 0.5 * hold(d / 0.75); }
    return base * (0.35 + 0.65 * angle ** 0.8) * clear;
  }
  /** How safe a pass is, from 0 to 1. */
  function safe(p: Player, q: Player) {
    const d = far(p, q), v = hold(11 + d * 0.62, 12, 21), t = d / v, to = { x: q.x + q.vx * t * 0.9, z: q.z + q.vz * t * 0.9 }; let worst = 1;
    if (Math.abs(to.z) > Z - 0.1 || Math.abs(to.x) > X - 0.1) return 0.1;
    for (const o of rivals(p)) if (!o.keeper) { const b = beside(o, p, to), room = b.d - 0.5 - b.t * t * 2.6; if (b.t > 0.02) worst = Math.min(worst, hold(0.45 + room * 0.75)); }
    return worst * (d < 2 ? 0.4 : d > 24 ? 0.55 : 1);
  }
  const open = (q: Player) => Math.min(3, ...rivals(q).filter((o) => !o.keeper).map((o) => far(o, q)));
  /** How much good the ball would do with a mate. */
  const worth = (q: Player) => hope(q) * (0.55 + 0.15 * open(q)) + (reach(q, g.dir[q.team]) < 9 ? 0.03 : 0);

  /** Where to shoot: away from the keeper, and the worse they judge, the more it is a guess. */
  function choose(p: Player, w: Wits) {
    const s = g.dir[p.team], k = players[(1 - p.team) * 6], r = reach(p, s); let best = CORNERS[0], top = -9;
    for (const c of CORNERS) { const from = p.z + (c.z - p.z) * hold((k.x - p.x) / (s * X - p.x || 1)), score = Math.abs(from - k.z) * 0.8 + (c.y !== 0.95 ? 0.22 : 0) - (Math.abs(c.z) > 1 ? 0.03 * r * w.shot : 0) + random.bell() * (0.18 + w.noise * 1.6); if (score > top) { top = score; best = c; } }
    return best;
  }
  const passTo = (p: Player, q: Player, o: Order): Order => ({ ...o, pass: q.id });

  // ---------- With the ball ----------
  function carrying(p: Player, b: Brain, w: Wits): Order {
    const s = g.dir[p.team], goal = { x: s * X, z: p.z * 0.15 }, face = look(p, goal), r = reach(p, s), fresh = g.fresh?.by === p.id;
    if (p.act?.kind === "wind") return { ...still(face), x: p.y > 0 ? 0 : s * 0.7, z: p.y > 0 ? 0 : (goal.z - p.z) * 0.05, shoot: p.act.t < b.hold, aim: b.aim ?? undefined, lob: b.lob };
    if (p.act?.kind === "pass" || p.act?.kind === "fire") return { ...still(face), x: s * 0.4 };
    if (p.keeper) {
      if (p.held < (w.counter ? 0.55 : 1.1)) return toward(p, { x: -s * 16.8, z: p.z * 0.7 }, false, look(p, { x: 0, z: 0 }));
      const list = mates(p).map((q) => ({ q, v: safe(p, q) * (w.counter ? 0.5 + hold((q.x * s + 8) / 20) * 1.1 + open(q) * 0.12 : q.role.endsWith("back") ? 1 : 0.4) })).sort((a, c) => c.v - a.v); return passTo(p, list[0].q, still(face));
    }
    if (fresh && g.fresh!.kind === "seven") { b.aim = choose(p, w); b.lob = false; b.hold = 0.3 + random() * 0.35; return { ...still(face), shoot: g.fresh!.t > 0.5, aim: b.aim }; }
    if (b.next > 0 && b.run) return toward(p, b.run, r > 7.4, face, 0.3);
    b.next = w.think * (0.8 + random() * 0.4); b.run = null; b.press = false;
    const late = hold((g.attack.t - 14) / 16), back = rivals(p).filter((q) => !q.keeper && reach(q, s) < r + 0.6).length, set = back > 2 ? hold(1.25 - g.attack.t / 11) * w.calm : 0, near_ = open(p), early = 0.34 * set, had = g.t - p.got, hurry = g.clock < 4 ? 0.3 : 0, doubt = () => random.bell() * w.noise, chanceNow = hope(p) + doubt() * 0.6 + (p.role.endsWith("back") && r > 7.4 && r < 10.2 && near_ > 1.1 ? 0.16 : 0);
    // A shot: jumping if they have a run-up, and over a keeper who has come out.
    if (r < 12.5 && !fresh && chanceNow > w.waits + early - 0.2 * late - hurry - (g.attack.warned ? 0.12 : 0)) return shootNow(p, b, w, r);
    // A pass.
    let to: Player | null = null, top = -1; for (const q of mates(p)) { if (q.keeper && !(p.dribbled && p.held > 1.2)) continue; const sure = safe(p, q), v = sure * (worth(q) + 0.07 + (q.id === b.to ? -0.05 : 0) + (q.role.endsWith("back") && reach(q, s) < 13 ? 0.05 : 0)) + doubt() * 0.4; if (sure > 0.42 - (p.held > 1.8 ? 0.4 : 0) && v > top) { top = v; to = q; } }
    // Or on toward the goal, through the widest gap.
    let gap: Spot | null = null, best = -1; for (let i = -3; i <= 3; i++) { const a = face + i * 0.36, d = r > 12 ? 5 : 2.6, q = { x: p.x + Math.sin(a) * d, z: hold(p.z + Math.cos(a) * d, -Z + 0.6, Z - 0.6) }; const clear = Math.min(2.2, ...rivals(p).filter((o) => !o.keeper).map((o) => beside(o, p, q).d)), v = (clear < 0.65 ? 0.1 : 0.45 + clear * 0.28) * (hope(p, q) + 0.06) - Math.abs(i) * 0.012; if (v > best) { best = v; gap = q; } }
    const stuck = p.dribbled || p.held > 1.4, keepOn = best * (r > 13 ? 1 : 1 - 0.7 * set) + (r > 13 ? 0.12 : 0) + doubt() * 0.3 - (near_ < 1.2 ? 0.05 : 0);
    if (to && (fresh ? g.fresh!.t > 0.35 : stuck || (had > 0.35 + 0.75 * set && (top > keepOn || random() < 0.4 * set)))) { b.to = p.id; brains[to.id].to = p.id; return passTo(p, to, still(face)); }
    if (gap && !fresh && !stuck && (r > 11.5 || random() > 0.8 * set)) { b.run = gap; return { ...toward(p, gap, true, face), feint: near_ < 1.7 && r < 11 && random() < 0.09 * (0.4 + w.weave) }; }
    return still(face);
  }
  function shootNow(p: Player, b: Brain, w: Wits, r: number): Order {
    const s = g.dir[p.team], k = players[(1 - p.team) * 6], v = p.vx * s; b.aim = choose(p, w); b.lob = reach(k, s) > 1.9 && r < 9 && random() < 0.35 * w.weave; b.hold = b.lob ? 0.2 : 0.26 + random() * 0.14;
    if (b.lob) b.aim = { z: b.aim.z * 0.5, y: 1.6 };
    return { x: s, z: (b.aim.z - p.z) * 0.12, run: true, shoot: true, aim: b.aim, lob: b.lob, jump: r < 10.5 && (v > 1.2 || r < 7.2) };
  }

  // ---------- Attacking without it ----------
  function supporting(p: Player, b: Brain, w: Wits, dt: number): Order {
    const s = g.dir[p.team], ball = g.ball, o = slot(p), face = look(p, ball), h = g.holder(), wing = p.role.endsWith("wing");
    if (p.keeper) return guard(p, w);
    b.drift += dt;
    // The mate who was called runs into the free space nearest to the goal.
    if (g.call.id === p.id && g.call.t > 0) { if (!b.run) { let top = -1; for (let i = -4; i <= 4; i++) { const q = at({ x: s * (X - 6), z: i * 1.9 }, s, 6.9), v = hope(p, q) + 0.12 * Math.min(2.5, ...rivals(p).filter((r) => !r.keeper).map((r) => far(r, q))) - far(p, q) * 0.02; if (v > top) { top = v; b.run = q; } } } return toward(p, b.run!, true, face); }
    b.run = null;
    if (p.role === "pivot") {
      // Between two defenders, on the side of the ball.
      if ((b.next -= dt) < 0) { b.next = 0.9 + random() * 0.6; let top = -9; for (let i = -5; i <= 5; i++) { const q = at({ x: s * (X - 5), z: i * 0.75 }, s, AREA + 0.3), v = Math.min(1.6, ...rivals(p).filter((r) => !r.keeper).map((r) => far(r, q))) - Math.abs(q.z - ball.z * 0.45) * 0.18 - far(p, q) * 0.05 + random() * w.noise; if (v > top) { top = v; b.spot = q; } } }
      return toward(p, reach(p, s) > 12 ? o : b.spot, reach(p, s) > 8, face, 0.2);
    }
    const early = w.counter && g.attack.t < 6 && ball.x * s < 4, near_ = h && Math.sign(h.z || 1) === Math.sign(o.z) && Math.abs(ball.z - o.z) < 9;
    if (wing) { const d = near_ ? 4.2 : 5.6; return toward(p, { x: s * (X - d), z: o.z + (near_ ? 0 : -Math.sign(o.z) * 0.5) }, reach(p, s) > 11 || early, face, 0.3); }
    // The backs breathe: away from the goal, and then forward to meet the ball at a run. Sometimes they cross.
    const comes = ball.to === p.id, wave = Math.sin(b.drift * 1.5 + p.id) * 0.9, cross = w.weave && Math.sin(g.attack.t * 0.55 + p.team) > 1.15 - w.weave * 0.45 ? 0.35 : 1;
    const spot = { x: s * (X - (comes ? 8.4 : SLOT[p.role].d + wave + (h && h.role.endsWith("back") ? 0.7 : 0))), z: o.z * cross + ball.z * 0.1 };
    return toward(p, spot, reach(p, s) > 15 || early || comes, face, 0.25);
  }

  // ---------- Defending ----------
  function sort(team: 0 | 1) {
    const a = players.filter((q) => q.team !== team && !q.keeper), d = players.filter((q) => q.team === team && !q.keeper), byZ = (l: Player[]) => [...l].sort((q, r) => q.z - r.z), one = byZ(a), two = byZ(d); marks[team].length = 0; two.forEach((q, i) => { marks[team][q.id % 6] = one[i].id; });
  }
  function defending(p: Player, b: Brain, w: Wits, dt: number): Order {
    if (p.keeper) return guard(p, w);
    if (g.t - sorted > 0.3) { sorted = g.t; sort(0); sort(1); }
    const own = -g.dir[p.team], ball = g.ball, h = g.holder(), a = players[marks[p.team][p.id % 6]] ?? players[(1 - p.team) * 6 + 2], face = look(p, ball), has = h === a || ball.to === a.id, ra = reach(a, own), mine = far(p, a);
    // They follow what they saw a moment ago.
    const seen = 1 - Math.exp(-dt / w.lag); b.spot.x += (a.x - b.spot.x) * (b.spot.x ? seen : 1); b.spot.z += (a.z - b.spot.z) * (b.spot.z ? seen : 1);
    const out = has ? hold(ra - 0.85, AREA + 0.3, w.steps) : hold(ra - 1, AREA + 0.3, 6.9), q = at({ x: b.spot.x + a.vx * w.ahead, z: b.spot.z + a.vz * w.ahead }, own, out);
    // Everybody moves over a little toward the ball, and more so next to whoever has it.
    const side = ball.z - q.z; q.z += side * 0.12 * w.help * (has ? 0 : 1); if (a.role === "pivot" && !has) { const l = { x: ball.x - a.x, z: ball.z - a.z }, d = Math.hypot(l.x, l.z) || 1; q.x = a.x + (l.x / d) * 0.6 * w.help; q.z = a.z + (l.z / d) * 0.6 * w.help; }
    if (w.adapts && g.human && !p.team === false && g.habits.total > 3) { const share = g.habits.passes[a.id % 6] / (g.habits.passes.reduce((n, v) => n + v, 0) || 1); if (!has && share > 0.3) { q.x += (ball.x - q.x) * 0.1; q.z += (ball.z - q.z) * 0.1; } }
    // Someone who has got past their own marker is met by the nearest.
    if (h && h !== a && w.help > 0.5 && reach(h, own) < 8.6 && far(p, h) < 2.4) { const m = players.find((r) => r.team === p.team && marks[p.team][r.id % 6] === h.id); if (m && reach(m, own) > reach(h, own) - 0.1) { const c = at(h, own, Math.max(AREA + 0.2, reach(h, own) - 0.8)); q.x = c.x; q.z = c.z; } }
    const back = reach(p, own) > ra + 0.4, order = toward(p, q, far(p, q) > 1.6 || back, face, 0.1), d = h ? far(p, h) : 99;
    if ((b.next -= dt) < 0) { b.next = w.think; b.press = random() < w.press; if (h && d < 1.05 && h.beat >= 0 && !g.fresh && random() < w.press * 0.45) order.grab = true; }
    order.press = (b.press || (h !== null && h.vx * own > 2 && random() < w.press * 0.2)) && d < 1.1 && reach(p, own) < 10.5;
    // Arms up in front of a shot, once they have seen it coming.
    if (h && d < 2.3 && h.act?.kind === "wind" && beside(p, h, { x: own * X, z: 0 }).d < 1) { b.saw += dt; if (b.saw > w.react * 0.6 && !p.act) { b.saw = -1; if (random() < w.blocks) { order.block = true; order.jump = h.y > 0 && random() < 0.8; } } } else b.saw = 0;
    return order;
  }

  /** The keeper stands between the ball and the middle of the goal, and comes out when someone is close. */
  function guard(p: Player, w: Wits): Order {
    const own = -g.dir[p.team], b = g.ball, r = reach(b, own), gx = own * X, face = look(p, b); if (g.attack.team === p.team && r > 18) return toward(p, { x: own * 15.6, z: 0 }, false, face, 0.5);
    const seven = g.fresh?.kind === "seven" || g.restart?.kind === "seven", out = 0.55 + w.out * (seven ? 1.3 : hold((9 - r) / 5) * 0.75 + 0.15), dx = b.x - gx, dz = b.z, d = Math.hypot(dx, dz) || 1, wide = Math.abs(dz) / d; let z = (dz / d) * out * (1 + wide * 0.35);
    // One who has watched for a while leans toward the favorite corner.
    if (w.adapts && g.human && p.team === 1 && g.habits.total > 4 && r < 11) { const h = g.habits.shots, left = h[0] + h[3], right = h[2] + h[5], n = g.habits.total; z += hold((right - left) / n, -0.6, 0.6) * 0.3 * g.dir[0]; }
    return { ...toward(p, { x: gx + (dx / d) * out * (1 - wide * 0.35), z: hold(z, -1.32, 1.32) }, r < 12, face, 0.05), face };
  }

  // ---------- When the game stands still ----------
  function waiting(p: Player, b: Brain, w: Wits, dt: number): Order {
    const r = g.restart, ball = g.ball, face = look(p, ball), s = g.dir[p.team];
    if (g.phase === "ready") return still(look(p, { x: 0, z: 0 }));
    if (g.phase === "half" || g.phase === "end") return g.since < 1.6 ? still(face) : toward(p, { x: p.x * 0.4 + (p.team ? 2 : -2), z: 3 + (p.id % 6) * 0.9 - 2.5 }, false, undefined, 0.8);
    if (!r || (g.phase === "goal" && g.since < 0.9)) return still(face);
    if (p.id === r.fetch && r.stage === "fetch" && ball.holder !== p.id) {
      // Around the goal, and not through its net.
      const line = Math.abs(ball.x) > X + 0.1 && Math.abs(ball.z) > GOAL - 0.05, side = Math.sign(ball.z) || 1; let to: Spot = ball; if (line && Math.abs(p.x) < X - 0.3 && Math.abs(p.z) < GOAL + 0.7) to = { x: Math.sign(ball.x) * (X - 0.5), z: side * (GOAL + 0.95) };
      return toward(p, to, true, face, 0.05);
    }
    if (p.id === r.fetch && r.by !== r.fetch && ball.holder === p.id) { const q = players[r.by], away = { x: Math.sign(p.x) * 17.5, z: p.z * 0.6 }; return Math.abs(p.x) < X - 0.4 && far(q, r.spot) < 3 && p.held === 0 && g.ball.ease >= 1 ? passTo(p, q, still(look(p, q))) : toward(p, Math.abs(p.x) > X - 0.4 ? { x: Math.sign(p.x) * (X - 1), z: Math.abs(p.z) > GOAL ? p.z : p.z * 0.8 } : away, false, look(p, q)); }
    if (p.id === r.by) return toward(p, r.spot, far(p, r.spot) > 3, r.kind === "off" ? look(p, { x: s * X, z: 0 }) : look(p, { x: s * X * 0.8, z: 0 }), 0.1);
    if (r.kind === "off") { const o = SLOT[p.role]; if (p.keeper) return toward(p, { x: -s * 18.6, z: 0 }, false, face); const first = p.team === r.team; return toward(p, first ? { x: -s * 0.8, z: -s * o.l * 0.94 } : p.role === "pivot" ? { x: -s * 3.2, z: 0 } : { x: -s * (Math.abs(o.l) > 5 ? 5.5 : 4.2), z: -s * o.l * 0.8 }, Math.abs(p.x) > 9 && p.x * s > 0, face, 0.3); }
    const by = players[r.by], o = p.team === r.team ? supporting(p, b, w, dt) : defending(p, b, w, dt); delete o.jump; delete o.grab; delete o.press; delete o.block;
    // Rivals keep three meters away, and for a throw from 7 m everybody waits behind the broken line.
    const to = { x: p.x + o.x, z: p.z + o.z };
    if (r.kind === "seven" && !p.keeper) { const side = g.dir[r.team]; if (reach(to, side) < NINE + 0.35) { const q = at(reach(p, side) < 1 ? { x: side * 12, z: p.z } : p, side, NINE + 0.6); return toward(p, { x: q.x, z: q.z + (p.id % 2 ? 0.4 : -0.4) }, false, look(p, { x: side * X, z: 0 }), 0.25); } }
    else if (p.team !== r.team && !p.keeper && far(p, r.spot) < 3.1) { const own = { x: -s * X, z: 0 }, a = Math.atan2(p.x - r.spot.x || own.x - r.spot.x, p.z - r.spot.z), q = { x: r.spot.x + Math.sin(a) * 3.3, z: r.spot.z + Math.cos(a) * 3.3 }; if (reach(q, -s) < AREA + 0.2) { const c = at(q, -s, AREA + 0.25); q.x = c.x; q.z = c.z + (p.z > r.spot.z ? 1 : -1); } return toward(p, q, false, face, 0.1); }
    void by; return o;
  }

  return {
    order(p, dt) {
      const b = brains[p.id], w = wits[p.team], ball = g.ball, h = g.holder();
      if (g.phase !== "live") return waiting(p, b, w, dt);
      if (h === p) { b.next -= dt; return carrying(p, b, w); }
      if (p.save) return { ...still(look(p, ball)) };
      // A pass that is meant for them: to the first spot on its way that they reach in time.
      if (ball.to === p.id && !h) { const v = Math.hypot(ball.vx, ball.vz) || 1; let best: Spot = ball, least = 9; for (let t = 0.02; t < 1.4; t += 0.06) { const q = { x: ball.x + ball.vx * t, z: ball.z + ball.vz * t }, y = ball.y + ball.vy * t - 4.9 * t * t, late = Math.max(0, far(p, q) - 0.35) / 5.5 - t + (y > 2.1 || y < 0.3 ? 0.5 : 0); if (late < least - 0.02) { least = late; best = q; if (late < 0) break; } } void v; const o = toward(p, best, true, look(p, ball), 0.25); return o; }
      // A loose ball is for whoever is nearest, of both teams.
      if (!h && ball.kind === "loose") {
        const side = Math.sign(ball.x) || 1, area = reach(ball, side) < AREA - 0.05, soon = { x: ball.x + ball.vx * 0.3, z: ball.z + ball.vz * 0.3 };
        if (area ? p.keeper && -g.dir[p.team] === side : !p.keeper && !players.some((q) => q.team === p.team && !q.keeper && q !== p && q.daze <= 0 && !(g.human && q.id === g.me) && far(q, soon) < far(p, soon) - 0.2)) return toward(p, far(p, ball) < 1 ? ball : soon, true, look(p, ball), 0.02);
      }
      const o = g.attack.team === p.team ? supporting(p, b, w, dt) : defending(p, b, w, dt);
      if (g.fresh && p.team !== players[g.fresh.by].team && !p.keeper && far(p, players[g.fresh.by]) < 2.9) { const q = players[g.fresh.by], d = far(p, q) || 1; o.x = (p.x - q.x) / d; o.z = (p.z - q.z) / d; o.run = false; delete o.press; delete o.grab; }
      return o;
    },
    shot(p) {
      const k = players[(1 - p.team) * 6], w = wits[k.team], b = { ...g.ball }, s = g.dir[p.team]; let t = 0; if (g.ball.holder !== null) return;
      const plane = k.x - s * 0.12; let wide = false; while (t < 1.6 && s * (plane - b.x) > 0) { fly(b, 0.01, (h) => { if (h === "out") wide = true; }); t += 0.01; if (s * b.vx < 0.5) return; } void wide;
      if (Math.abs(b.z) > 2.3 || b.y > 2.7) return;
      let slow = 1, off = 1; if (w.adapts && g.human && !p.team && g.habits.total > 4) { const col = b.z * s < -0.45 ? 0 : b.z * s > 0.45 ? 2 : 1, share = g.habits.shots[(b.y > 1 ? 0 : 1) * 3 + col] / g.habits.total; slow = hold(1.12 - share * 0.75, 0.62, 1.12); off = hold(1.15 - share, 0.55, 1.15); }
      // A shot from the very top of a jump comes at a moment that is hard to read, a reward for the timing of whoever plays.
      if (g.human && !p.team && g.lastShot.apex) slow *= 1.3;
      const z = b.z + random.bell() * w.read * off, y = hold(b.y + random.bell() * w.read * off * 0.9, 0.08, 2.35), side = Math.sign(z - k.z) || 1, foot = y < 0.62;
      k.save = { t: -w.keep * slow * (1 + random.bell() * 0.12), z, y, hz: side * (foot ? 0.2 : 0.42), hy: foot ? 0.1 : 1.45, foot, side, over: 0.95 };
    },
    call() {
      const h = g.holder(); if (!h) return; const list = players.filter((q) => q.team === h.team && q !== h && !q.keeper).sort((q, r) => worth(r) + 0.02 * open(r) - worth(q) - 0.02 * open(q)); if (g.call.t > 0 && list[0].id === g.call.id) list.shift(); brains[list[0].id].run = null; g.call = { id: list[0].id, t: 2.6 };
    },
  };
}
void BALL;
