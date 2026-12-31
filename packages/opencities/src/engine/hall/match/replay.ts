/** Remembers the last seconds of a match as numbers, to show a goal again. */
import { near } from "./court.ts";
import type { View } from "./crew.ts";
import type { Act, Game, Role } from "./game.ts";

const KINDS: Act["kind"][] = ["wind", "fire", "pass", "catch", "feint", "grab", "block", "pick"], EACH = 20, SIZE = 12 * EACH + 8;
/** What is never between two moments: these are taken as they were. */
const WHOLE = new Set([7, 9, 10, 14, 16, 17]);
export type Memory = ReturnType<typeof memoryOf>;

/** `long` is how many seconds it remembers. */
export function memoryOf(long = 7) {
  const most = Math.round(long * 90), frames = Array.from({ length: most }, () => ({ t: 0, n: new Float32Array(SIZE) })); let next = 0, many = 0;
  const now = new Float32Array(SIZE), players: View["players"] = [];
  return {
    clear() { next = many = 0; },
    keep(g: Game) {
      const f = frames[next], n = f.n; f.t = g.t; next = (next + 1) % most; many = Math.min(most, many + 1);
      g.players.forEach((p, i) => { const o = i * EACH, a = p.act, s = p.save; n[o] = p.x; n[o + 1] = p.z; n[o + 2] = p.y; n[o + 3] = p.up; n[o + 4] = p.vx; n[o + 5] = p.vz; n[o + 6] = p.turn; n[o + 7] = a ? KINDS.indexOf(a.kind) : -1; n[o + 8] = a?.t ?? 0; n[o + 9] = a?.side ?? 0; n[o + 10] = a?.done ? 1 : 0; n[o + 11] = s ? s.t : -1; n[o + 12] = s?.hz ?? 0; n[o + 13] = s?.hy ?? 0; n[o + 14] = s?.foot ? 1 : 0; n[o + 15] = p.arms; n[o + 16] = p.beat; n[o + 17] = p.press ? 1 : 0; n[o + 18] = p.daze; n[o + 19] = p.tired; });
      const b = g.ball; n.set([b.x, b.y, b.z, b.vx, b.vy, b.vz, b.holder ?? -1, b.to ?? -1], 12 * EACH);
    },
    /** How everything was at a time, between the two nearest moments. */
    at(t: number, g: Game): View | null {
      if (many < 2) return null; const first = (next - many + most) % most; let lo = 0, hi = many - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (frames[(first + m) % most].t <= t) lo = m; else hi = m; }
      const a = frames[(first + lo) % most], b = frames[(first + hi) % most], k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1e-6, b.t - a.t)));
      for (let i = 0; i < SIZE; i++) now[i] = a.n[i] + (b.n[i] - a.n[i]) * k;
      for (let i = 0; i < 12; i++) {
        const o = i * EACH; for (const j of WHOLE) now[o + j] = a.n[o + j]; now[o + 6] = a.n[o + 6] + near(b.n[o + 6] - a.n[o + 6]) * k;
        // Another gesture has begun in between, so its time didn't run on.
        if (b.n[o + 8] < a.n[o + 8] || a.n[o + 7] !== b.n[o + 7]) now[o + 8] = a.n[o + 8]; if (a.n[o + 11] < -0.99 || b.n[o + 11] < a.n[o + 11]) for (const j of [11, 12, 13]) now[o + j] = a.n[o + j];
        const p = g.players[i], kind = KINDS[now[o + 7]];
        players[i] = { id: p.id, team: p.team, keeper: p.keeper, hand: p.hand, role: p.role as Role, x: now[o], z: now[o + 1], y: now[o + 2], up: now[o + 3], vx: now[o + 4], vz: now[o + 5], turn: now[o + 6], act: kind ? { kind, t: now[o + 8], side: now[o + 9], done: now[o + 10] > 0 } : null, save: now[o + 11] > -0.99 ? { t: now[o + 11], z: 0, y: 0, hz: now[o + 12], hy: now[o + 13], foot: now[o + 14] > 0, side: 0, over: 1 } : null, arms: now[o + 15], beat: now[o + 16], press: now[o + 17] > 0, daze: now[o + 18], tired: now[o + 19] };
      }
      const q = 12 * EACH, holder = a.n[q + 6]; if (holder !== b.n[q + 6] && holder >= 0) for (let i = 0; i < 6; i++) now[q + i] = a.n[q + i] + (b.n[q + i] - a.n[q + i]) * k;
      return { players, ball: { x: now[q], y: now[q + 1], z: now[q + 2], vx: now[q + 3], vy: now[q + 4], vz: now[q + 5], holder: holder < 0 ? null : holder, to: a.n[q + 7] < 0 ? null : a.n[q + 7], kind: "shot" }, phase: "live", since: 0, dir: g.dir, attack: g.attack, scorer: { team: -1, by: -1 } };
    },
  };
}
