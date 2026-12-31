/** Who plays: six in blue with white sleeves and an orange keeper, and six in red and black with a green keeper. Everybody is made up. */
import type { Look } from "../../explore/looks.ts";

const BLUE = 0x1c58b8, WHITE = 0xf4f5f2, RED = 0xc4151f, BLACK = 0x17171a, ORANGE = 0xf0781e, GREEN = 0x2f9a48;
type Face = Pick<Look, "who" | "size" | "skin" | "hair" | "hat">;
const home = (name: string, number: number, face: Face): Look => ({ name, ...face, top: { kind: "tee", color: BLUE, second: WHITE, number, sleeve: 0.72, arms: WHITE, cuff: BLUE, collar: WHITE, neck: 0.066 }, legs: { kind: "shorts", color: BLUE, second: WHITE, hem: 0.72, stripe: WHITE }, socks: { color: WHITE, high: 0.62 }, shoes: { color: 0x2c7be0, sole: 0xffffff } });
const away = (name: string, number: number, face: Face): Look => ({ name, ...face, top: { kind: "tee", color: RED, second: WHITE, number, sleeve: 0.72, arms: BLACK, cuff: RED, collar: BLACK, neck: 0.066 }, legs: { kind: "shorts", color: BLACK, second: RED, hem: 0.72, stripe: RED }, socks: { color: BLACK, high: 0.62 }, shoes: { color: 0xd8252e, sole: 0xf2f2f2 } });
const keeper = (name: string, number: number, color: number, dark: number, face: Face): Look => ({ name, ...face, top: { kind: "sweat", color, second: dark, number, arms: color, cuff: dark, collar: dark }, legs: { kind: "joggers", color: dark, stripe: color }, shoes: { color, sole: 0xffffff } });

/** In the order of `players` in a match: keeper, left wing, left back, right back, right wing, pivot, for both teams. */
export const KITS: Look[] = [
  keeper("home keeper", 1, ORANGE, 0x2a2622, { who: "e", size: 1.06, hair: { color: 0x3a2618, cut: 0.7 } }),
  home("home left wing", 7, { who: "a", size: 1.0, hair: { color: 0x2a1c14, cut: 0.5 } }),
  home("home left back", 10, { who: "f", size: 1.05, skin: 0.62, hair: { color: 0x120e0c, cut: 1, left: 0.03 } }),
  home("home right back", 9, { who: "h", size: 1.06, hair: { color: 0xb98a4a, cut: 0.45 } }),
  home("home right wing", 11, { who: "i", size: 0.99, skin: 0.8, hair: { color: 0x1a1411, cut: 0.8, left: 0.06 } }),
  home("home pivot", 5, { who: "e", size: 1.05, hair: { color: 0x6b4a2c, cut: 1, left: 0.02 }, hat: { kind: "band", color: WHITE } }),
  keeper("away keeper", 16, GREEN, 0x15251a, { who: "h", size: 1.07, skin: 0.7, hair: { color: 0x14100e, cut: 1, left: 0.04 } }),
  away("away left wing", 4, { who: "i", size: 0.99, hair: { color: 0x7a5230, cut: 0.4 } }),
  away("away left back", 13, { who: "a", size: 1.05, hair: { color: 0xc9a05a, cut: 0.6 } }),
  away("away right back", 8, { who: "f", size: 1.04, hair: { color: 0x2b1b12, cut: 0.85, left: 0.05 } }),
  away("away right wing", 3, { who: "e", size: 0.98, skin: 0.58, hair: { color: 0x0f0c0b, cut: 1, left: 0.05 } }),
  away("away pivot", 6, { who: "h", size: 1.06, skin: 0.86, hair: { color: 0x1b1512, cut: 1, left: 0.02 }, hat: { kind: "band", color: RED } }),
];
