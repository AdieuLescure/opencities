import type { RideName } from "./kit.ts";
import type { VehicleSpot } from "../lanes.ts";

type Spot = { x: number; y: number; z: number; turn: number };
/** Half the length and half the width of a ride, and its height, in meters. */
export const sizeOf = (way: RideName) => (way === "bike" ? { long: 1.2, wide: 0.32, tall: 1.05 } : { long: 2.25, wide: 0.95, tall: 1.3 });

/** How far along a ray a ride that stands somewhere is, or Infinity. `room` makes it that much larger, in meters, so that nobody has to aim at a thin frame. */
export function hitOf(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, at: Spot, size: { long: number; wide: number; tall: number }, room = 0) {
  const sin = Math.sin(at.turn), cos = Math.cos(at.turn), ox = o.x - at.x, oz = o.z - at.z;
  let from = 0, to = Infinity;
  for (const [p, v, low, high] of [[ox * sin + oz * cos, d.x * sin + d.z * cos, -size.long - room, size.long + room], [ox * cos - oz * sin, d.x * cos - d.z * sin, -size.wide - room, size.wide + room], [o.y - at.y, d.y, -room, size.tall + room]]) {
    if (Math.abs(v) < 1e-9) { if (p < low || p > high) return Infinity; continue; }
    const a = (low - p) / v, b = (high - p) / v;
    from = Math.max(from, Math.min(a, b)); to = Math.min(to, Math.max(a, b));
  }
  return from <= to ? from : Infinity;
}

/** What someone left in the street, which way it points, and half its length and width. */
export type Left = { x: number; y: number; z: number; sin: number; cos: number; long: number; wide: number };
/** From how far ahead cars move over to pass something that stands in their way, how much room they leave, and how far they move at most, in meters. */
const EARLY = 11, ROOM = 0.45, MOST = 3.2;
/** Moves a car in traffic around what someone left in the street, so that nobody drives through it and no queue builds up behind it. */
export function passBy(s: Pick<VehicleSpot, "x" | "y" | "z" | "sin" | "cos" | "long" | "wide">, left: Left[]) {
  for (const b of left) {
    const dx = b.x - s.x, dz = b.z - s.z;
    if (Math.abs(dx) > 26 || Math.abs(dz) > 26 || Math.abs(b.y - s.y) > 2.5) continue;
    const { sin, cos } = s, along = dx * sin + dz * cos, side = dx * cos - dz * sin, c = Math.abs(b.sin * sin + b.cos * cos), t = Math.abs(b.sin * cos - b.cos * sin);
    const need = Math.min(MOST, s.wide + b.long * t + b.wide * c + ROOM - Math.abs(side)), full = s.long + b.long * c + b.wide * t;
    if (need <= 0 || Math.abs(along) > full + EARLY) continue;
    const much = (a: number) => { const k = Math.max(0, Math.min(1, 1 - (Math.abs(a) - full) / EARLY)); return k * k * (3 - 2 * k); };
    // Away from the side it stands on, and otherwise to the left, as when overtaking.
    const way = side > 0.3 ? -1 : 1, off = way * need * much(along), lean = Math.atan(way * need * (much(along - 0.25) - much(along + 0.25)) * 2);
    s.x += cos * off; s.z -= sin * off;
    s.sin = sin * Math.cos(lean) + cos * Math.sin(lean); s.cos = cos * Math.cos(lean) - sin * Math.sin(lean);
  }
}
