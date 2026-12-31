/** The people in the stands. Each of the 120 seats has someone, but only a few dozen skeletons move, and several seats far apart share one. So nobody claps in step with their neighbor. */
import * as THREE from "three";
import type { Moves, Puppet } from "../../explore/folk.ts";
import { type Look, LOOKS } from "../../explore/looks.ts";
import type { Foot } from "../../explore/steps.ts";
import { seats } from "../plan.ts";
import { type Arms, armsOf } from "./arms.ts";

/** Who has come: people of the town, without hats that hide faces, bags or coats that stick in the seats. */
export const FANS: Look[] = LOOKS.filter((l) => !l.pack && !l.bag && !l.case && !l.runs && !l.top.tails && l.legs.kind !== "skirt" && (!l.hat || ["cap", "band", "beanie"].includes(l.hat.kind))).slice(0, 15);
/** Each of them in how many moods at once. */
const MOODS = 3, SEATED = 0.43;
const hold = (v: number) => Math.max(0, Math.min(1, v)), ease = (now: number, to: number, dt: number, rate: number) => now + (to - now) * (1 - Math.exp(-dt * rate));

export function crowdOf(dressed: (look: Look, start: number) => Puppet | null, firstRow: number, /** Whether everybody who can be dressed is. */ complete: () => boolean) {
  type Fan = { look: Look; row: number; puppet: Puppet; arms: Arms; feet: [Foot, Foot]; /** 0 is for the team in blue, 1 for the one in red. */ side: number; keen: number; time: number; up: number; clap: number; high: number; sad: number; until: number; does: "sit" | "clap" | "rise"; wait: number };
  const fans: Fan[] = [], list = seats(); let turn = 0, thrill = 0;
  /** Which skeleton each seat has. The same person never sits close to themselves. */
  const sits: number[] = []; const random = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const add = () => {
    for (const look of FANS) { if (fans.some((f) => f.look === look)) continue; for (let m = 0; m < MOODS; m++) { const puppet = dressed(look, random()); if (!puppet) break; let top: THREE.Object3D = puppet.bones[0], s: THREE.Skeleton | null = null; while (top.parent) top = top.parent; top.traverse((o) => { if (o instanceof THREE.SkinnedMesh) s = o.skeleton; });
      const foot = (k: number): Foot => { const side = k ? -1 : 1; return { down: true, x: side * 0.1, y: 0, z: 0.36, turn: side * 0.16, slope: 0, pitch: 0, bend: 0, ax: side * 0.1, ay: puppet.shoes[k].high, az: 0.36 / puppet.size, way: 0, part: 0, from: { x: 0, y: 0, z: 0, pitch: 0, turn: 0, bend: 0 }, settling: false, goal: null, left: 0, ahead: 0, gone: 0, shift: 0, room: 0, clear: 0, over: 0, strain: 0, used: 0 }; };
      fans.push({ look, row: firstRow + fans.length, puppet, arms: armsOf(puppet.bones, (s as unknown as THREE.Skeleton).boneInverses), feet: [foot(0), foot(1)], side: random() < 0.76 ? 0 : 1, keen: random(), time: random() * 9, up: 0, clap: 0, high: 0, sad: 0, until: random() * 6, does: "sit", wait: 0 }); } }
  };
  const seat = () => { if (!fans.length) return; sits.length = 0; list.forEach((s, i) => { let best = 0, top = -1; for (let t = 0; t < 9; t++) { const f = Math.floor(random() * fans.length); let near = 99; for (let j = 0; j < i; j++) if (fans[sits[j]].look === fans[f].look) near = Math.min(near, Math.hypot(list[j].x - s.x, (list[j].z - s.z) * 1.4)); if (near > top) { top = near; best = f; } } sits.push(best); }); };
  return {
    rows: FANS.length * MOODS, fans,
    /** Something happened on the court: `side` is whose fans like it, or -1 for everybody, and `much` goes up to 1. */
    cheer(much: number, side: number) { thrill = Math.max(thrill, much); for (const f of fans) { const likes = side < 0 || f.side === side; f.wait = 0.08 + Math.random() * 0.5 + (1 - f.keen) * 0.4; if (likes) { if (much > 0.75 && f.keen > 0.15) { f.does = "rise"; f.until = 2.2 + Math.random() * 3; } else if (Math.random() < much + f.keen * 0.3) { f.does = "clap"; f.until = 1.2 + Math.random() * 2.6 * much + 0.6; } } else if (much > 0.75) { f.does = "sit"; f.sad = 1; f.until = 3; } } },
    /** A moment. `tense` is how close somebody is to a shot, and `where` where the ball is, for the eyes. */
    step(dt: number, tense: number, ball: { x: number; y: number; z: number }): { moved: { row: number; puppet: Puppet }[]; people: { look: Look; row: number; x: number; y: number; z: number; level: number }[] } {
      if (!sits.length) { const n = fans.length; add(); if (fans.length !== n && fans.length >= FANS.length * MOODS || complete()) seat(); }
      if (!sits.length) return { moved: [], people: [] };
      thrill = ease(thrill, 0, dt, 0.35); turn++; const moved: { row: number; puppet: Puppet }[] = [];
      // A third of them move in each picture, which nobody sees from the court.
      fans.forEach((f, i) => {
        if ((i + turn) % 3) return; const d = dt * 3; f.time += d;
        if (f.wait > 0) f.wait -= d; else f.until -= d;
        if (f.until < 0) { f.sad = 0; const r = Math.random(); f.does = r < 0.1 + 0.3 * tense * f.keen ? "clap" : "sit"; f.until = f.does === "clap" ? 1.5 + Math.random() * 2.5 : 2 + Math.random() * 6; }
        const go = f.wait <= 0, rise = go && f.does === "rise", clap = go && f.does === "clap", wild = rise && (f.keen > 0.45 || f.time % 5 < 2.5); f.up = ease(f.up, rise ? 1 : 0, d, rise ? 6 : 3); f.high = ease(f.high, wild ? 1 : 0, d, 7); f.clap = ease(f.clap, clap || (rise && !wild) ? 1 : 0, d, 7);
        const s = f.puppet.size, up = f.up, hop = wild ? Math.abs(Math.sin(f.time * 6.5)) * 0.05 * up : 0, beat = Math.sin(f.time * (17 + f.keen * 5)), open = 0.05 + 0.13 * (0.5 + 0.5 * beat) * f.clap, z = 0.3 * up, x = 0, look = { x: ball.x - (i - fans.length / 2) * 0.3, y: ball.y - 0.6, z: ball.z + 11 }, tall = 0.42 * up;
        const hands = [0, 1].map((k) => { const side = k ? -1 : 1, rest = [side * 0.13, 0.56, 0.32], clapAt = [side * open, 0.98 + tall, 0.33 + z], wave = [side * (0.27 + 0.06 * Math.sin(f.time * 7 + k)), 1.6 + tall + 0.08 * Math.sin(f.time * 8 + k * 2), 0.12 + z], sad = [side * 0.07, 1.16 + tall, 0.2 + z], p = rest.map((v, j) => { let q = v + (clapAt[j] - v) * f.clap; q += (wave[j] - q) * f.high; return q + (sad[j] - q) * (f.sad && go ? 0.9 : 0) * (1 - up); }); if (up > 0.5 && f.clap + f.high < 0.3) { p[1] = 0.95; p[2] = 0.1 + z; } return { x: (x + p[0]) / s, y: p[1] / s, z: p[2] / s, much: Math.max(0.2, 1 - (up > 0.5 && f.clap + f.high < 0.2 ? 0.7 : 0)) }; }) as [{ x: number; y: number; z: number; much: number }, { x: number; y: number; z: number; much: number }];
        const lean = 0.12 + 0.2 * tense * f.keen - 0.1 * up + (f.sad && go ? 0.25 : 0) + 0.03 * Math.sin(f.time * 0.7), moves: Moves = { lower: (SEATED * (1 - up) - hop) / s, back() { f.arms.bend(0, hold(0.5 + look.x / 40) * 0.5 - 0.25, lean, 0.04 * Math.sin(f.time * 0.4 + f.keen * 6)); }, arms() { f.arms.look(0, look.x, look.y, look.z, 0.75); f.arms.hold(0, hands, [f.high * 0.8, f.high * 0.8]); } };
        f.puppet.pose(d, { x: 0, y: 0, z: z / s, turn: 0 }, f.feet, 0, 0, moves);
        // The table wants them seen from the seat, and they were moved forward to stand up.
        for (let b = 0; b < f.puppet.rows.length / 12; b++) f.puppet.rows[b * 12 + 11] += z; moved.push({ row: f.row, puppet: f.puppet });
      });
      return { moved, people: sits.map((f, i) => ({ look: fans[f].look, row: fans[f].row, x: list[i].x, y: list[i].y, z: list[i].z, level: list[i].row ? 2 : 1 })) };
    },
    get thrill() { return thrill; },
  };
}
export type Crowd = ReturnType<typeof crowdOf>;
