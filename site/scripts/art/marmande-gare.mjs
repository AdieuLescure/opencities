// The station of Marmande as a detailed model: brick, stone, slate, glass and iron, with real depth in every opening.
//   BY=your-github-username node site/scripts/art/marmande-gare.mjs FOLDER
// Walls, eaves and ridges stand where IGN's laser scan (LiDAR HD) has them. Arches, doors, brick panels, moldings, the clock and the colors follow an openly licensed photo of the front.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { addLandmark } from "../../../packages/opencities/src/builder/landmark.mjs";
import { lambert93 } from "../../../packages/opencities/src/builder/france.mjs";
import { box, grow, lift, masonry } from "./masonry.mjs";

const folder = process.argv[2], BY = process.env.BY;
if (!folder || !BY) { console.error("Name a folder for the model, and set BY to your GitHub username"); process.exit(1); }
const PLACE = fileURLToPath(new URL("../../../places/fr/marmande", import.meta.url)), ID = "w155712582", AT = [44.50304, 0.16811];
const { PI, cos, sin, sqrt, max, min, round } = Math;
const WHITE = "stone #e4ddcd", TRIM = "stone #efe9dc", FOOT = "ashlar #9c978c", BRICK = "brick #b2664a", SLATE = "slate #4d5259", ZINC = "metal #9aa2a6", IRON = "metal #43474a", WOOD = "wood #5d423b", GLASS = "glass #3d484f", BLIND = "paint #d9d3c2", PANES = "glass #8fa3a6";
const k = masonry(), { s } = k;

// ---------- The four ways a wall can face. `u` runs to the right for whoever stands in front of it. ----------
const south = (v) => ({ at: (u, y, d = 0) => [u, y, -(v - d)] }), north = (v) => ({ at: (u, y, d = 0) => [-u, y, -(v + d)] });
const east = (u) => ({ at: (v, y, d = 0) => [u + d, y, -v] }), west = (u) => ({ at: (v, y, d = 0) => [u - d, y, v] });
/** The walls of a box with the ends of each, counterclockwise from the south. */
const walls = (u0, u1, v0, v1) => [[south(v0), u0, u1], [east(u1), v0, v1], [north(v1), -u1, -u0], [west(u0), -v1, -v0]];

/** A thin frame around a rectangle on a wall. */
const frame = (m, f, u0, u1, y0, y1, w, out, d = 0) => { k.block(m, f, u0 - w, u1 + w, y1, y1 + w, d, d + out); k.block(m, f, u0 - w, u1 + w, y0 - w, y0, d, d + out); k.block(m, f, u0 - w, u0, y0, y1, d, d + out); k.block(m, f, u1, u1 + w, y0, y1, d, d + out); };
/** A brick field with a stone edge. */
const field = (f, u0, u1, y0, y1) => { k.pane(BRICK, f, u0, u1, y0, y1, 0.02); frame(TRIM, f, u0, u1, y0, y1, 0.07, 0.045); };

/** A pair of glazed doors behind a deep opening, with a panel over them. */
const doors = (u, w, top, o = {}) => ({ u0: u - w / 2, u1: u + w / 2, y0: 0.05, y1: top, deep: 0.42, side: WHITE, fill: (h, d) => {
  const f = o.f, a = h.u0, b = h.u1, over = top - 0.62, low = 0.75;
  k.pane(GLASS, f, a, b, 0.05, over, d); k.block(WOOD, f, a, b, over, top, d, d + 0.08); k.block(WOOD, f, a, b, 0.05, low, d, d + 0.06);
  for (const x of [a, b - 0.11, u - 0.09]) k.block(WOOD, f, x, x + (x === u - 0.09 ? 0.18 : 0.11), 0.05, over, d, d + 0.1);
  for (const y of [1.45, 2.1]) k.block(WOOD, f, a, b, y, y + 0.045, d, d + 0.05);
  for (const x of [a + w * 0.26, b - w * 0.26]) k.block(WOOD, f, x - 0.022, x + 0.022, low, over, d, d + 0.05);
} });
/** A sash window with a stone surround, a sill, and sometimes a blind. */
const sash = (f, u, w, y0, y1, blind) => ({ u0: u - w / 2, u1: u + w / 2, y0, y1, deep: 0.24, side: TRIM, fill: (h, d) => {
  const mid = y0 + (y1 - y0) * 0.45; k.pane(GLASS, f, h.u0, h.u1, y0, y1, d); if (blind) k.pane(BLIND, f, h.u0 + 0.05, h.u1 - 0.05, mid, y1, d + 0.03);
  for (const x of [h.u0, u - 0.035, h.u1 - 0.07]) k.block(WOOD, f, x, x + 0.07, y0, y1, d, d + 0.07); for (const y of [y0, mid, y1 - 0.07]) k.block(WOOD, f, h.u0, h.u1, y, y + 0.07, d, d + 0.07);
} });
/** The half-round window over a door, with bars like a fan. */
const fan = (f, u, y, r) => ({ u0: u - r, u1: u + r, y0: y - 0.45, y1: y + r, deep: 0.38, arch: true, rise: r, side: TRIM, fill: (h, d) => {
  k.slab(GLASS, f, [[u - r, y - 0.45], [u + r, y - 0.45], ...Array.from({ length: 17 }, (_, i) => [u + r * cos((i / 16) * PI), y + r * sin((i / 16) * PI)])], d - 0.02, d);
  k.hoop(WOOD, f, [u, y], [[r, d + 0.08], [r - 0.09, d + 0.08], [r - 0.09, d]], 24, 0, 0.5); k.block(WOOD, f, u - r, u + r, y - 0.05, y + 0.05, d, d + 0.08);
  k.hoop(WOOD, f, [u, y], [[r * 0.5, d + 0.06], [r * 0.43, d + 0.06]], 16, 0, 0.5); for (let i = 1; i < 6; i++) { const a = (i / 6) * PI; s.bar(WOOD, f.at(u + 0.05 * cos(a), y + 0.05 * sin(a), d + 0.04), f.at(u + r * cos(a), y + r * sin(a), d + 0.04), 0.045); }
} });

/** A pavilion with a row of arches at the front and the back, a cornice, a parapet and a slate roof with a flat top. */
function pavilion({ u0, u1, v0, v1, eave, top, many, inset }) {
  const plan = box(u0, u1, v0, v1), edge = 0.95, w = (u1 - u0 - 2 * edge) / many, head = eave - 0.95, spring = min(4.55, head - 1.5), R = min(w * 0.45, head - 0.16 - spring), r = R * 0.68;
  walls(u0, u1, v0, v1).forEach(([f, a, b], side) => {
    const long = side % 2 === 0, mids = long ? Array.from({ length: many }, (_, i) => a + edge + w * (i + 0.5)) : [];
    k.wall(WHITE, f, a, b, -1, eave, 0, mids.flatMap((u) => [doors(u, w * 0.6, 3.55, { f }), fan(f, u, spring, r)]));
    if (long) {
      // Brick between the arches, cut out around each of them.
      k.wall(BRICK, f, a + edge, b - edge, spring, head - 0.12, 0.02, mids.map((u) => ({ u0: u - R, u1: u + R, y0: spring, y1: spring + R, arch: true, rise: R, deep: 0.02, open: true, side: TRIM })));
      for (const u of mids) {
        k.hoop(TRIM, f, [u, spring], [[R, 0], [R, 0.09], [R - 0.12, 0.11], [R - 0.16, 0.17], [r + 0.2, 0.17], [r + 0.16, 0.1], [r, 0.07], [r, -0.05]], 36, 0, 0.5);
        k.slab(TRIM, f, [[u - 0.13, spring + r - 0.06], [u + 0.13, spring + r - 0.06], [u + 0.22, spring + R + 0.12], [u - 0.22, spring + R + 0.12]], 0, 0.26);
      }
      // Piers on gray stone feet, with a small capital where the arches begin.
      for (let i = 0; i <= many; i++) {
        const c = a + edge + w * i, x0 = i ? c - w * 0.2 + 0.03 : a, x1 = i < many ? c + w * 0.2 - 0.03 : b;
        k.block(FOOT, f, x0, x1, -1, 1.15, 0, 0.12); k.block(TRIM, f, x0, x1, 1.15, 1.24, 0, 0.09); k.block(WHITE, f, x0 + 0.08, x1 - 0.08, 1.24, 3.7, 0, 0.05); k.block(TRIM, f, x0, x1, 3.7, 3.85, 0, 0.12);
        k.block(TRIM, f, x0, x1, spring - 0.2, spring, 0, 0.13);
      }
    } else {
      // The short sides have a brick frame around a stone panel below, and two molded panels above.
      k.block(FOOT, f, a, b, -1, 1.05, 0, 0.1);
      const near = side === 1 ? a : b - 3.4, m = near + 1.7, wide = 0.95; k.wall(BRICK, f, m - wide, m + wide, 1.35, 4.05, 0.03, [{ u0: m - wide + 0.28, u1: m + wide - 0.28, y0: 1.7, y1: 3.7, deep: 0.03, side: TRIM }]); frame(TRIM, f, m - wide + 0.36, m + wide - 0.36, 1.78, 3.62, 0.06, 0.05);
      frame(TRIM, f, m - 1.05, m + 1.05, 4.75, head - 0.35, 0.07, 0.05); frame(TRIM, f, m - 0.85, m + 0.85, 4.95, head - 0.55, 0.035, 0.03);
    }
    // Small blocks under the cornice.
    k.row(TRIM, f, a - 0.25, b + 0.25, 0.4, 0.19, eave - 0.3, eave - 0.06, 0, 0.4);
  });
  k.ledge(TRIM, plan, [[0, 4.2], [0.1, 4.22], [0.1, 4.34], [0, 4.36]]);
  k.ledge(TRIM, plan, [[0, head - 0.1], [0.07, head - 0.08], [0.1, head], [0.16, head + 0.04], [0.16, head + 0.13], [0, head + 0.16]]);
  k.ledge(TRIM, plan, [[0, eave - 0.42], [0.1, eave - 0.38], [0.12, eave - 0.3], [0.12, eave - 0.06], [0.46, eave - 0.02], [0.52, eave + 0.08], [0.62, eave + 0.16], [0.62, eave + 0.24], [0, eave + 0.3]]);
  k.ledge(ZINC, plan, [[0.64, eave + 0.24], [0.64, eave + 0.28], [0, eave + 0.33]]);
  // The parapet: pedestals with sunk panels between them, under a coping.
  const P0 = eave + 0.3, P1 = eave + 1.05, up = grow(plan, -0.06); s.skin(WHITE, [lift(up, P0), lift(up, P1)], { cap: false });
  k.ledge(TRIM, up, [[0, P1 - 0.02], [0.09, P1], [0.09, P1 + 0.11], [-0.36, P1 + 0.14], [-0.36, P0]]);
  for (const [f, a, b] of walls(u0 + 0.06, u1 - 0.06, v0 + 0.06, v1 - 0.06)) { const n = max(2, round((b - a) / 3.7)), q = (b - a) / n; for (let i = 0; i <= n; i++) { const c = min(b - 0.3, max(a + 0.3, a + q * i)); k.block(TRIM, f, c - 0.3, c + 0.3, P0, P1, 0, 0.07); if (i < n) { const x0 = a + q * i + 0.75, x1 = a + q * (i + 1) - 0.75; frame(TRIM, f, x0, x1, P0 + 0.2, P1 - 0.17, 0.05, 0.05); k.row(TRIM, f, x0 + 0.08, x1 - 0.08, 0.26, 0.1, P0 + 0.28, P1 - 0.25, 0, 0.035); } } }
  // Slate, a little steeper at its foot, with zinc along every edge.
  const rings = [[0.42, P0 + 0.05], [inset * 0.36, P0 + (top - P0) * 0.52], [inset * 0.7, P0 + (top - P0) * 0.86], [inset, top]].map(([e, y]) => lift(grow(plan, -e), y));
  s.skin(SLATE, rings.slice(0, 3), { cap: false }); s.skin(SLATE, rings.slice(2), { cap: true });
  for (let i = 0; i < 4; i++) { for (let j = 0; j < 3; j++) s.bar(ZINC, rings[j][i], rings[j + 1][i], 0.17, 0.1); s.bar(ZINC, rings[2][i], rings[2][(i + 1) % 4], 0.2, 0.12); s.bar(ZINC, rings[3][i], rings[3][(i + 1) % 4], 0.14, 0.08); }
  return { f: south(v0), w, mids: Array.from({ length: many }, (_, i) => u0 + edge + w * (i + 0.5)), P0, P1 };
}

/** A lower wing between two pavilions: windows over doors, with tall brick fields between them. */
function wing(u0, u1, v0, v1, eave, ridge, open) {
  const n = round((u1 - u0) / 3.2), w = (u1 - u0) / n, mid = (v0 + v1) / 2;
  for (const [f, a, b] of [[south(v0), u0, u1], [north(v1), -u1, -u0]]) {
    const mids = Array.from({ length: n }, (_, i) => a + w * (i + 0.5));
    k.wall(WHITE, f, a, b, -1, eave, 0, mids.flatMap((u, i) => [doors(u, 1.35, 3.1, { f }), sash(f, u, 1.12, 4.15, 5.8, (i * 7 + round(u0)) % 3 !== 0)]));
    for (const u of mids) { frame(TRIM, f, u - 0.56, u + 0.56, 4.15, 5.8, 0.13, 0.06); k.block(TRIM, f, u - 0.78, u + 0.78, 3.9, 4.04, 0, 0.17); k.block(TRIM, f, u - 0.85, u + 0.85, 3.1, 3.26, 0, 0.07); }
    for (let i = 1; i < n; i++) field(f, a + w * i - 0.52, a + w * i + 0.52, 0.95, 5.75);
    let from = a; for (const u of [...mids, Infinity]) { const to = min(b, u - 0.675); k.block(FOOT, f, from, to, -1, 0.62, 0, 0.06); from = u + 0.675; }
    k.block(TRIM, f, a, b, 6.02, 6.14, 0, 0.07);
    // Wooden brackets under the eaves, the gutter, and pipes that come down from it.
    k.row(WOOD, f, a, b, 0.52, 0.13, eave - 0.24, eave - 0.05, 0, 0.55); k.block(ZINC, f, a, b, eave - 0.05, eave + 0.1, 0.55, 0.72); k.block(TRIM, f, a, b, eave - 0.05, eave, 0, 0.55);
    for (const u of [a + 0.16, b - 0.16]) s.bar(ZINC, f.at(u, 0, 0.1), f.at(u, eave - 0.05, 0.1), 0.1);
    const back = mid - v0; s.quad(SLATE, f.at(a, eave + 0.1, 0.62), f.at(b, eave + 0.1, 0.62), f.at(b, ridge, -back), f.at(a, ridge, -back));
  }
  s.bar(ZINC, [u0, ridge + 0.03, -mid], [u1, ridge + 0.03, -mid], 0.22, 0.12);
  if (open) { const f = east(u1); k.wall(WHITE, f, v0, v1, -1, eave, 0, []); k.slab(WHITE, f, [[v0 - 0.6, eave], [v1 + 0.6, eave], [mid, ridge]], -0.2, 0.02); k.block(FOOT, f, v0, v1, -1, 0.62, 0, 0.06); for (const v of [mid - 2.3, mid + 2.3]) field(f, v - 0.52, v + 0.52, 0.95, 5.75); }
}

/** An iron and glass canopy hung from rods. */
function canopy(f, u0, u1, y, deep, mids) {
  const n = round((u1 - u0) / 0.95), at = (u, d, e = 0) => f.at(u, y + 0.07 * d + e, d);
  s.quad(PANES, at(u0, 0), at(u1, 0), at(u1, deep), at(u0, deep)); s.quad(PANES, at(u0, deep, 0.02), at(u1, deep, 0.02), at(u1, 0, 0.02), at(u0, 0, 0.02));
  for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; s.bar(IRON, at(u, 0, -0.06), at(u, deep, -0.06), 0.05, 0.12); }
  for (const d of [0.05, deep * 0.35, deep * 0.68]) s.bar(IRON, at(u0, d, -0.02), at(u1, d, -0.02), 0.06, 0.09);
  k.block(IRON, f, u0, u1, y + 0.07 * deep - 0.2, y + 0.07 * deep + 0.1, deep - 0.03, deep + 0.04); for (const u of [u0, u1]) s.bar(IRON, at(u, 0), at(u, deep), 0.06, 0.26);
  for (const u of mids) { s.bar(IRON, f.at(u, 6, 0.05), at(u, deep * 0.82), 0.045); s.bar(IRON, f.at(u, y - 0.85, 0.05), at(u, 1, -0.05), 0.08); k.block("lamp #ffe2b0", f, u + 0.9, u + 1.15, y - 0.12, y + 0.02, 1.4, 1.65); }
}

const png = (svg) => sharp(Buffer.from(svg)).png().toBuffer();
// ---------- The building ----------
const hall = pavilion({ u0: -13, u1: 7.8, v0: -5.1, v1: 7.2, eave: 7.35, top: 11.3, many: 5, inset: 3.6 });
const left = pavilion({ u0: -41.9, u1: -32.6, v0: -3.9, v1: 7.3, eave: 6.75, top: 10.4, many: 2, inset: 2.6 });
pavilion({ u0: 26.9, u1: 36.1, v0: -4.1, v1: 7.1, eave: 6.75, top: 10.5, many: 2, inset: 2.6 });
wing(-32.6, -13, -1.5, 7.1, 6.55, 8.25); wing(7.8, 26.9, -1.5, 7.1, 6.55, 8.25); wing(36.1, 44, -1.5, 7.1, 6.55, 8.25, true);
canopy(hall.f, -14.4, 9.2, 3.92, 3, Array.from({ length: 6 }, (_, i) => -12.05 + hall.w * i)); canopy(left.f, -42.6, -31.9, 3.92, 2.4, [-40.95, -37.25, -33.55]);
// The station's name on the edge of the canopy.
{ const f = hall.f, W = 5.6, H = 0.62, name = k.addPicture(await png(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="112"><rect width="1024" height="112" fill="#24272a"/><text x="512" y="82" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="78" textLength="960" lengthAdjust="spacingAndGlyphs" fill="#f3f1ea">GARE DE MARMANDE</text></svg>`), "paint", true);
  k.block("paint #24272a", f, -8.6 - W / 2, -8.6 + W / 2, 4.05, 4.05 + H, 3.04, 3.14); k.picture(name, f, [-8.6, 4.05 + H / 2], 3.15, [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]], [W, H]); }
// The clock, in a stone frame with a small pediment that stands on the parapet.
{ const f = hall.f, c = -2.6, Y = 9.62, base = 7.65, r = 0.74;
  k.block(WHITE, f, c - 1.12, c + 1.12, base, 10.42, -1.9, 0.16); k.block(TRIM, f, c - 1.45, c + 1.45, base, 8.42, -0.5, 0.24); k.block(TRIM, f, c - 1.52, c + 1.52, 8.42, 8.56, -0.5, 0.32);
  for (const e of [-1, 1]) {
    k.block(TRIM, f, c + e * 1.0 - 0.15, c + e * 1.0 + 0.15, 8.56, 10.2, 0.16, 0.28); k.block(TRIM, f, c + e * 1.0 - 0.2, c + e * 1.0 + 0.2, 10.08, 10.24, 0.16, 0.34);
    // A scroll on each side.
    k.hoop(TRIM, f, [c + e * 1.36, 8.86], [[0.27, -0.25], [0.27, 0.14], [0.12, 0.17], [0, 0.17]], 20); k.slab(TRIM, f, e > 0 ? [[c + 1.12, 8.6], [c + 1.5, 8.95], [c + 1.24, 9.5], [c + 1.12, 9.85]] : [[c - 1.5, 8.95], [c - 1.12, 8.6], [c - 1.12, 9.85], [c - 1.24, 9.5]], -0.25, 0.08);
  }
  k.hoop(TRIM, f, [c, Y], [[r + 0.2, 0.16], [r + 0.2, 0.26], [r + 0.08, 0.32], [r, 0.26], [r, 0.18]], 40);
  const hours = Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * 2 * PI, l = i % 5 ? 112 : 98; return `<line x1="${128 + 118 * sin(a)}" y1="${128 - 118 * cos(a)}" x2="${128 + l * sin(a)}" y2="${128 - l * cos(a)}" stroke="#1d1f22" stroke-width="${i % 5 ? 2 : 6}"/>`; }).join("");
  const numerals = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"].map((t, i) => { const a = i * 30; return `<text x="128" y="55" transform="rotate(${a} 128 128)" text-anchor="middle" font-family="DejaVu Serif, serif" font-weight="bold" font-size="23" fill="#1d1f22">${t}</text>`; }).join("");
  const dial = k.addPicture(await png(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><circle cx="128" cy="128" r="128" fill="#f4f1e8"/>${hours}${numerals}<g stroke="#15171a" stroke-linecap="round"><line x1="128" y1="128" x2="164" y2="163" stroke-width="10"/><line x1="128" y1="128" x2="128" y2="42" stroke-width="7"/></g><circle cx="128" cy="128" r="9" fill="#15171a"/></svg>`), "paint", true);
  k.picture(dial, f, [c, Y], 0.2, Array.from({ length: 32 }, (_, i) => [r * cos((i / 32) * 2 * PI), r * sin((i / 32) * 2 * PI)]), [2 * r, 2 * r]);
  // The pediment, with its raking ledges, and the small roof behind it.
  k.block(TRIM, f, c - 1.42, c + 1.42, 10.24, 10.42, -1.9, 0.44); k.slab(WHITE, f, [[c - 1.3, 10.42], [c + 1.3, 10.42], [c, 11.08]], -1.9, 0.2);
  for (const e of [-1, 1]) k.slab(TRIM, f, e < 0 ? [[c - 1.5, 10.42], [c - 1.2, 10.42], [c, 11.04], [c, 11.24]] : [[c + 1.2, 10.42], [c + 1.5, 10.42], [c, 11.24], [c, 11.04]], 0.1, 0.46);
  s.quad(ZINC, f.at(c - 1.52, 10.44, 0.46), f.at(c, 11.27, 0.46), f.at(c, 11.27, -2.6), f.at(c - 1.52, 10.44, -2.6)); s.quad(ZINC, f.at(c, 11.27, 0.46), f.at(c + 1.52, 10.44, 0.46), f.at(c + 1.52, 10.44, -2.6), f.at(c, 11.27, -2.6)); }
// Small chimneys, where the photo shows them.
for (const [u, v, h] of [[13.6, 1.4, 9.1], [21.4, 4.2, 9], [-22.5, 4, 9]]) { s.box(ZINC, u, -v, 0.42, 0.42, 7.4, h); s.box(ZINC, u, -v, 0.62, 0.62, h, h + 0.12); }

// From the building's own directions to the map's.
const D = 1e-4, [X, Y] = lambert93(...AT), [ax, ay] = lambert93(AT[0] + D, AT[1]), [bx, by] = lambert93(AT[0], AT[1] + D), n = [(ax - X) / D, (ay - Y) / D], e = [(bx - X) / D, (by - Y) / D], det = e[0] * n[1] - e[1] * n[0], t = (-42.5 * PI) / 180;
const lat = (e[0] * sin(t) - e[1] * cos(t)) / det, lon = (cos(t) * n[1] - sin(t) * n[0]) / det;
k.turn((Math.atan2(lat * 111320, lon * 111320 * cos((AT[0] * PI) / 180)) * 180) / PI);

const file = join(folder, "gare-de-marmande.glb"), plain = join(PLACE, "buildings", `${ID}.json`);
writeFileSync(file, k.save());
if (existsSync(plain)) rmSync(plain);
await addLandmark(PLACE, file, { id: "gare-de-marmande", name: "Gare de Marmande", building: ID, at: AT, by: BY, credit: "OpenStreetMap contributors; IGN, LiDAR HD surface model", source: "https://www.openstreetmap.org/copyright", license: "ODbL-1.0",
  notes: "Drawn in code by site/scripts/art/marmande-gare.mjs. Walls, eaves and ridges stand where IGN's laser scan (LiDAR HD, Licence Ouverte 2.0) has them. The arches, doors, brick panels, moldings, canopy, clock and colors are estimated from an openly licensed photo (https://commons.wikimedia.org/wiki/File:Marmande_Gare_01.jpg). The side toward the tracks is a guess." }, console.log);
