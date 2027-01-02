/**
 * Facades of a small town in southwest France, for a place whose style is `french`: casement windows in stone surrounds, shutters that open against the wall, doors, a plinth, and render, cut stone, rubble or brick at their real size.
 * Each building's record is one number: floors + 8 * shutters + 32 * wall + 256 * age. A zero in any of them means that nobody recorded it, and a typical one is picked for the building instead.
 */
export const SHUTTERS = { unknown: 0, hinged: 1, rolling: 2, none: 3 } as const;
export const WALLS = { unknown: 0, render: 1, cut: 2, rubble: 3, brick: 4, concrete: 5, sheet: 6, wood: 7 } as const;
export const AGES = { unknown: 0, old: 1, modern: 2 } as const;
/** Bays from here on belong to a wall without windows, such as most gable ends. */
export const BLIND = 4096;

/** What a photo from above can't show close to the eye: grass, gravel and asphalt at their real size, in the photo's own colors. `far` is the distance in meters and `px` the meters per pixel. */
export const frenchGround = /* glsl */ `
  float gr(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 15731.743); }
  float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gr(i), gr(i + vec2(1.0, 0.0)), f.x), mix(gr(i + vec2(0.0, 1.0)), gr(i + vec2(1.0, 1.0)), f.x), f.y); }
  vec3 onFoot(vec3 real, vec2 at, float far, float px) {
    float close = 1.0 - smoothstep(35.0, 140.0, far), tight = 1.0 - smoothstep(0.006, 0.05, px), light = dot(real, vec3(0.3, 0.59, 0.11));
    // Shadows in the photo lie where its own sun put them, and the viewer casts its own. So the photo's are lifted, most of all beside the walker.
    float blue = smoothstep(0.98, 1.25, real.b / max(real.r, 0.01)), dim = (1.0 - smoothstep(0.16, 0.36, light)) * max(blue, 1.0 - smoothstep(0.05, 0.20, light));
    float leafy = smoothstep(1.05, 1.25, real.g / max(max(real.r, real.b), 0.01));
    vec3 lifted = mix(vec3(0.43, 0.41, 0.375), vec3(0.30, 0.34, 0.20), leafy) * (0.72 + 1.3 * min(light, 0.34));
    vec3 c = mix(real, lifted, dim * mix(0.30, 0.88, close));
    c = mix(c, calm(c), 1.0 - smoothstep(250.0, 900.0, far));
    if (close <= 0.0) return c;
    vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * mod(at, 64.0);
    float green = smoothstep(1.02, 1.16, c.g / max(max(c.r, c.b), 0.01)), pale = smoothstep(0.42, 0.62, dot(c, vec3(0.3, 0.59, 0.11))) * (1.0 - green);
    float blades = gn(p * vec2(46.0, 15.0)) * 0.5 + gn(p.yx * vec2(38.0, 13.0) + 5.0) * 0.5, tufts = gn(p * 2.3) * 0.6 + gn(p * 6.1) * 0.4;
    float stones = gr(floor(p * 62.0)) * 0.4 + gn(p * 41.0) * 0.6, clumps = gn(p * 1.1) * 0.5 + gn(p * 4.3) * 0.5;
    vec3 lawn = c * (0.72 + 0.42 * tufts + tight * 0.62 * (blades - 0.5)) * mix(vec3(1.0), vec3(1.10, 1.04, 0.74), 0.55 * smoothstep(0.45, 0.75, gn(p * 0.9 + 3.0)));
    vec3 bare = c * (0.88 + 0.20 * clumps + tight * mix(0.26, 0.44, pale) * (stones - 0.5));
    #ifdef MATTER
    float felt = 1.0 - smoothstep(0.035, 0.09, px);
    if (felt > 0.0) {
      vec3 g = green > 0.0 ? matterOn(3.0, at, 1.7) : vec3(0.0, 0.0, 1.0), s = green < 1.0 ? matterOn(4.0, at, 2.2) : vec3(0.0, 0.0, 1.0);
      lawn = mix(lawn, c * (0.74 + 0.40 * tufts) * mix(1.0, g.z, 0.95) * mix(vec3(1.0), vec3(1.10, 1.04, 0.74), 0.55 * smoothstep(0.45, 0.75, gn(p * 0.9 + 3.0))), felt);
      bare = mix(bare, c * (0.90 + 0.18 * clumps) * mix(1.0, s.z, 0.7), felt);
      mtSlope = mix(s.xy * 0.75, g.xy, green) * felt * close;
    }
    #endif
    return mix(c, mix(bare, lawn, green), close);
  }
`;

export const french = /* glsl */ `
  // Smooth noise in one number, and how much of a pixel falls inside a rectangle.
  float fr(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 15731.743); }
  float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fr(i), fr(i + vec2(1.0, 0.0)), f.x), mix(fr(i + vec2(0.0, 1.0)), fr(i + vec2(1.0, 1.0)), f.x), f.y); }
  float inBox(vec2 p, vec2 middle, vec2 half2, vec2 w) { vec2 d = half2 - abs(p - middle); vec2 c = clamp(d / w + 0.5, 0.0, 1.0); return c.x * c.y; }
  struct Front { vec3 paint; float pane; vec3 glass; float shade; float relief; float gloss; };

  /** Cut stone, rubble, brick or render, at a spot in meters along the wall and up it. Gives the color, with x: how much the surface leans toward the light. */
  vec3 masonry(int kind, vec2 p, float px, vec3 base, float seed, out float lean) {
    lean = 0.0;
    float close = 1.0 - smoothstep(0.015, 0.09, px), mid = 1.0 - smoothstep(0.10, 0.5, px), near2 = 1.0 - smoothstep(0.004, 0.014, px);
    // Broad patches: old repairs, damp and the sun's bleaching.
    float broad = fn(p * 0.35 + seed) * 0.6 + fn(p * 1.1 + seed * 3.0) * 0.4;
    vec3 c = base * (0.93 + 0.14 * broad);
    if (kind == 2) {
      // Courses of 32 cm with blocks 50 to 80 cm long.
      float row = floor(p.y / 0.32), long2 = 0.52 + 0.28 * fr(vec2(row, seed)), at = p.x / long2 + 0.5 * mod(row, 2.0), one = fr(vec2(floor(at), row) + seed);
      vec2 f = vec2(fract(at) * long2, fract(p.y / 0.32) * 0.32), gap = min(f, vec2(long2, 0.32) - f);
      float edge = min(gap.x, gap.y), joint = 1.0 - smoothstep(0.004, 0.012 + px, edge);
      c *= 1.0 + (one - 0.5) * 0.13 * mid;
      c = mix(c, c * vec3(1.03, 0.995, 0.94), mid * step(0.7, fr(vec2(floor(at) + 9.0, row) + seed)));
      c *= 1.0 - 0.30 * joint * mid * min(1.0, 0.02 / max(px, 0.02));
      lean = near2 * ((fn(p * 34.0) - fn(p * 34.0 + vec2(0.35, 0.35))) * 0.4 + joint * 0.2 * (f.y < 0.16 ? -1.0 : 1.0));
    } else if (kind == 3) {
      // Rubble: rounded stones of any size in wide lime joints.
      vec2 q = p * vec2(4.4, 7.6) + 0.55 * vec2(fn(p * 2.3), fn(p * 2.3 + 7.0)) + 0.16 * vec2(fn(p * 13.0), fn(p * 13.0 + 7.0)), i = floor(q), f = fract(q); float a = 9.0, b = 9.0; vec2 own = vec2(0.0);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = g + 0.18 + 0.64 * vec2(fr(i + g + seed), fr(i + g + seed + 31.0)) - f; float d = dot(o, o); if (d < a) { b = a; a = d; own = i + g; } else if (d < b) b = d; }
      float joint = 1.0 - smoothstep(0.06, 0.30 + px * 3.0, sqrt(b) - sqrt(a)), one = fr(own + seed * 2.0);
      vec3 stone2 = c * (0.85 + 0.22 * one) * mix(vec3(1.0), mix(vec3(1.05, 0.99, 0.90), vec3(0.94, 0.97, 1.0), fr(own + 5.0)), 0.5) * (0.92 + 0.16 * fn(p * 17.0));
      c = mix(c * 0.96, mix(stone2, c * 1.05, joint * 0.85), mid);
      lean = close * (joint * -0.15 + near2 * (fn(p * 26.0) - fn(p * 26.0 + 0.4)) * 0.4);
    } else if (kind == 4) {
      // The flat brick of the Garonne valley, 28 by 5 cm.
      float row = floor(p.y / 0.066), at = p.x / 0.29 + 0.5 * mod(row, 2.0), one = fr(vec2(floor(at), row) + seed);
      vec2 f = vec2(fract(at) * 0.29, fract(p.y / 0.066) * 0.066), gap = min(f, vec2(0.29, 0.066) - f);
      float joint = 1.0 - smoothstep(0.004, 0.009 + px, min(gap.x, gap.y)), sharp = 1.0 - smoothstep(0.012, 0.05, px);
      c *= 1.0 + (one - 0.5) * 0.42 * sharp;
      c = mix(c, vec3(0.74, 0.68, 0.58), joint * 0.62 * sharp);
      c = mix(c, mix(c, vec3(0.74, 0.68, 0.58), 0.12), 1.0 - sharp);
      lean = close * joint * 0.12 * (f.y < 0.033 ? -1.0 : 1.0);
    } else if (kind == 6) {
      // Ribbed steel sheet.
      float rib = fract(p.x / 0.33), sharp = 1.0 - smoothstep(0.05, 0.2, px);
      c = base * (0.97 + 0.06 * broad) * (1.0 - 0.20 * sharp * smoothstep(0.60, 0.66, rib) * (1.0 - smoothstep(0.94, 1.0, rib)));
      c *= 1.0 - 0.10 * (1.0 - smoothstep(0.01, 0.02 + px, abs(fract(p.y / 6.0) * 6.0 - 0.02)));
    } else if (kind == 7) {
      float board = floor(p.x / 0.15), edge = fract(p.x / 0.15) * 0.15; c *= 0.86 + 0.28 * fr(vec2(board, seed)); c *= 1.0 - 0.4 * mid * (1.0 - smoothstep(0.004, 0.01 + px, min(edge, 0.15 - edge)));
      c *= 1.0 + 0.2 * (fn(p * vec2(40.0, 2.0)) - 0.5) * close;
    } else {
      // Lime render or roughcast. The grain is a few millimeters, with trowel marks half a meter wide.
      float grain = fn(p * 55.0) * 0.6 + fn(p * 120.0) * 0.4;
      c *= 1.0 + (grain - 0.5) * 0.14 * near2 + (fn(p * 7.0 + seed) - 0.5) * 0.05 * mid;
      lean = near2 * (fn(p * 55.0) - fn(p * 55.0 + vec2(0.45, 0.45))) * 0.42;
      #ifdef MATTER
      // The real thing, lit from where the sun is.
      float felt = 1.0 - smoothstep(0.02, 0.06, px);
      if (felt > 0.0) { vec3 t = matterOn(0.0, vec2(p.x, -p.y), 2.0); c = mix(c, base * (0.93 + 0.14 * broad) * mix(1.0, t.z, 0.85), felt); lean = felt * clamp((t.x * mtSun.x - t.y * mtSun.y) / max(mtSun.z, 0.22), -1.0, 1.0) * 0.55; }
      #endif
    }
    #ifdef MATTER
    if (kind == 2 || kind == 3 || kind == 5) { float felt = 1.0 - smoothstep(0.015, 0.045, px); if (felt > 0.0) { vec3 t = matterOn(kind == 5 ? 2.0 : 0.0, vec2(p.x, -p.y), 1.7); c *= mix(1.0, t.z, 0.7 * felt); lean += felt * clamp((t.x * mtSun.x - t.y * mtSun.y) / max(mtSun.z, 0.22), -1.0, 1.0) * 0.4; } }
    #endif
    return c;
  }

  /**
   * The rest of a wall of steel sheet, as on workshops, stores and farm sheds: a concrete base, a trim along the top, sectional doors with panels, small doors and a band of windows. Never shutters.
   * Which bay has a door is made up, because no record says so.
   */
  Front shedFront(Front o, vec2 p, float bay, float wide, float tall, float seed, vec3 light, vec2 w, bool blind, float detail) {
    float r1 = fract(seed * 7.13), r2 = fract(seed * 3.71 + 0.31), r3 = fract(seed * 11.9 + 0.17), column = floor(bay), one = fr(vec2(column, 5.0) + seed * 1.7), x = (bay - column - 0.5) * wide, px = max(w.x, w.y);
    vec3 trim = r3 < 0.30 ? vec3(0.27, 0.29, 0.31) : r3 < 0.48 ? vec3(0.24, 0.34, 0.46) : r3 < 0.60 ? vec3(0.30, 0.40, 0.33) : r3 < 0.70 ? vec3(0.47, 0.20, 0.16) : o.paint * 0.86;
    // Tall sheds have a wall of concrete panels below the sheet, others only a low curb.
    float foot = r1 < 0.35 && tall > 4.5 ? 1.15 : 0.22, low = 1.0 - smoothstep(foot - w.y, foot + w.y, p.y), damp = fn(vec2(p.x * 0.8, seed)) * 0.5 + fn(p * 3.0) * 0.5;
    vec3 concrete = vec3(0.62, 0.61, 0.57) * (0.86 + 0.2 * damp) * (1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.5, p.y)));
    o.paint = mix(o.paint, concrete, low); o.relief *= 1.0 - low;
    o.paint *= 1.0 - 0.30 * detail * (1.0 - smoothstep(0.0, 0.04 + w.y, abs(p.y - foot)));
    // Flashing at the top, and rust and dirt that rain draws down from it.
    float cap = smoothstep(tall - 0.34 - w.y, tall - 0.34 + w.y, p.y);
    o.paint = mix(o.paint, trim, cap); o.relief *= 1.0 - cap;
    if (blind || tall < 2.4) return o;
    // One bay in seven has a large door, one in nine a small one.
    bool gate = one < 0.15 && tall > 3.3 && wide > 2.6, door = !gate && one > 0.89;
    if (gate) {
      float half1 = min(1.9, wide * 0.44), high = min(tall - 0.7, 3.3 + 0.9 * r2), inside2 = inBox(vec2(x, p.y), vec2(0.0, high * 0.5), vec2(half1, high * 0.5), w), rim = inBox(vec2(x, p.y), vec2(0.0, high * 0.5), vec2(half1 + 0.12, high * 0.5 + 0.12), w) - inside2;
      float slat = fract(p.y / 0.55), groove = 1.0 - smoothstep(0.0, 0.02 + px / 0.55, min(slat, 1.0 - slat)), rib = fract(p.y / 0.11);
      vec3 face = (r2 < 0.55 ? vec3(0.80, 0.81, 0.80) : r2 < 0.8 ? vec3(0.62, 0.64, 0.65) : trim * 1.1) * (1.0 - 0.30 * detail * groove) * (1.0 - 0.05 * detail * step(0.5, rib)) * (1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.6, p.y)));
      // A row of small panes at eye height in some of them.
      float panes = r1 > 0.5 ? inBox(vec2(abs(fract((x + half1) / (half1 * 0.5)) - 0.5) * half1 * 0.5, p.y), vec2(0.0, 1.93), vec2(half1 * 0.17, 0.13), w) * step(abs(x), half1) : 0.0;
      o.shade *= 1.0 - 0.45 * detail * inside2 * smoothstep(high - 0.22 * clamp(light.y / max(light.z, 0.2), 0.0, 2.0) - 0.02, high, p.y);
      o.paint = mix(mix(o.paint, trim * 0.9, max(rim, 0.0)), face, inside2); o.relief *= 1.0 - max(inside2, rim);
      o.pane = panes * inside2; o.glass = vec3(0.10, 0.12, 0.13); o.gloss = 0.3;
    } else if (door) {
      float inside2 = inBox(vec2(x, p.y), vec2(0.0, 1.05), vec2(0.48, 1.05), w), rim = inBox(vec2(x, p.y), vec2(0.0, 1.05), vec2(0.55, 1.12), w) - inside2;
      vec3 face = mix(trim, vec3(0.70, 0.71, 0.71), 0.5) * (1.0 - 0.1 * step(p.y, 0.3)); face = mix(face, vec3(0.15), inBox(vec2(x, p.y), vec2(0.38, 1.05), vec2(0.05, 0.02), w));
      o.paint = mix(mix(o.paint, trim * 0.8, max(rim, 0.0)), face, inside2); o.relief *= 1.0 - max(inside2, rim);
    } else if (r2 > 0.62 && tall > 4.2) {
      // A band of windows or clear sheet high up, for daylight.
      float at = min(tall - 1.25, 4.2), high = 0.42, inside2 = inBox(vec2(x, p.y), vec2(0.0, at), vec2(wide * 0.47, high), w), bar = 1.0 - smoothstep(0.02, 0.03 + w.x, abs(abs(x) - wide * 0.157));
      o.paint = mix(o.paint, vec3(0.70, 0.71, 0.70), inside2 * bar); o.pane = inside2 * (1.0 - bar) * 0.95; o.glass = vec3(0.12, 0.15, 0.17); o.gloss = 0.35; o.relief *= 1.0 - inside2;
    }
    return o;
  }

  /**
   * One wall. p: meters along the wall and up it, bay: bays along the wall, wide: meters per bay, tall: up to the gutter, view: toward the eye and light: toward the sun, both as (along, up, out).
   * record: see french.ts. px: meters per pixel. lit: whether the sun reaches this wall at all.
   */
  Front frenchFront(vec2 p, float bay, float wide, float tall, float seed, float record, vec3 wallPaint, vec3 view, vec3 light, vec2 w, bool blind) {
    Front o; o.pane = 0.0; o.glass = vec3(0.0); o.shade = 1.0; o.gloss = 0.0; o.relief = 0.0;
    float px = max(w.x, w.y), r1 = fract(seed * 7.13), r2 = fract(seed * 3.71 + 0.31), r3 = fract(seed * 11.9 + 0.17), r4 = fract(seed * 5.27 + 0.63);
    float floorsKnown = mod(record, 8.0), shut = mod(floor(record / 8.0), 4.0), age = mod(floor(record / 256.0), 4.0); int wall = int(mod(floor(record / 32.0), 8.0) + 0.5);
    bool old = age > 0.5 ? age < 1.5 : r1 < 0.45, stone = wall == 2 || wall == 3, shed = wall == 6;
    if (wall == 0) wall = 1;
    // A smooth stone trim is a little paler than its wall, and render gets one in its own tone or white.
    vec3 trim = stone ? mix(wallPaint, vec3(0.86, 0.79, 0.65), 0.6) : wall == 4 ? vec3(0.80, 0.73, 0.61) : old ? mix(wallPaint, vec3(0.88, 0.82, 0.70), 0.65) : mix(wallPaint, vec3(0.95, 0.93, 0.89), 0.55);
    float lean; vec3 c = masonry(wall, p, px, wallPaint, seed, lean);
    // Rain washes the wall below the gutter and splashes its foot, and lichen follows.
    float streak = fn(vec2(p.x * 2.6 + seed, p.y * 0.16)) * fn(vec2(p.x * 9.0, p.y * 0.4 + seed));
    float worn = old ? 1.0 : 0.45;
    c *= 1.0 - worn * 0.30 * streak * smoothstep(tall - 2.8, tall, p.y);
    c = mix(c, c * vec3(0.80, 0.80, 0.74), worn * 0.8 * (1.0 - smoothstep(0.0, 0.9, p.y - 0.45 * fn(vec2(p.x * 1.7, seed)))));
    float detail = 1.0 - smoothstep(0.10, 0.32, px);
    if (!shed && tall > 2.3) {
      // A plinth, 45 cm high on old houses.
      float foot = old ? 0.48 : 0.22, plinth = 1.0 - smoothstep(foot - w.y, foot + w.y, p.y);
      c = mix(c, stone ? c * 0.9 : mix(trim, vec3(0.60, 0.58, 0.54), old ? 0.45 : 0.62) * (0.94 + 0.12 * fn(p * 3.0)), plinth * 0.75);
      c *= 1.0 - 0.18 * detail * (1.0 - smoothstep(0.0, 0.05 + w.y, abs(p.y - foot + 0.03)));
      // A band of stone or a molding under the eaves.
      float cap = smoothstep(tall - 0.30 - w.y, tall - 0.30 + w.y, p.y);
      if (old) c = mix(c, trim, cap * 0.85);
      c *= 1.0 - 0.26 * smoothstep(tall - 0.75, tall - 0.05, p.y);
    }
    o.paint = c; o.relief = lean;
    if (shed) return shedFront(o, p, bay, wide, tall, seed, light, w, blind, detail);
    // Rain runs from the gutter down a zinc pipe, between two bays every now and then. Only its place is made up.
    float pipeAt = floor(bay + 0.5), pipeX = (bay - pipeAt) * wide;
    if (tall > 2.3 && tall < 16.0 && mod(pipeAt + floor(r3 * 5.0), 5.0) < 0.5 && detail > 0.0) {
      float thrown = -light.x / max(light.z, 0.25) * 0.09, pipe = clamp((0.045 - abs(pipeX)) / w.x + 0.5, 0.0, 1.0), thrown2 = clamp((0.05 - abs(pipeX - thrown)) / (w.x + 0.02) + 0.5, 0.0, 1.0), collar = 1.0 - smoothstep(0.02, 0.03 + w.y, abs(mod(p.y, 1.9) - 0.95));
      o.shade *= 1.0 - 0.5 * detail * thrown2 * (1.0 - pipe) * clamp(light.z * 4.0, 0.0, 1.0);
      vec3 zinc = (old ? vec3(0.50, 0.51, 0.51) : vec3(0.66, 0.65, 0.62)) * (1.0 + 0.35 * clamp(pipeX / 0.045, -1.0, 1.0) * sign(light.x)) * (1.0 - 0.25 * collar);
      if (old && p.y < 1.3) zinc = vec3(0.20, 0.21, 0.21) * (1.0 + 0.3 * clamp(pipeX / 0.045, -1.0, 1.0) * sign(light.x));
      o.paint = mix(o.paint, zinc, pipe * detail); o.relief *= 1.0 - pipe * detail;
    }
    float floors = floorsKnown > 0.5 ? floorsKnown : max(1.0, floor(tall / (old ? 3.15 : 2.8) + 0.35));
    float storey = tall / floors;
    if (storey < 2.05) { floors = max(1.0, floor(tall / 2.4)); storey = tall / floors; }
    if (storey > 4.6) { floors = max(1.0, floor(tall / 3.4 + 0.3)); storey = tall / floors; }
    if (blind || tall < 2.2 || p.y > tall) return o;
    float level = clamp(floor(p.y / storey), 0.0, floors - 1.0), column = floor(bay);
    vec2 cell = vec2((bay - column - 0.5) * wide, p.y - level * storey);
    float room = fr(vec2(column, level) + seed * 1.3), stack = fr(vec2(column, 3.0) + seed * 2.1);
    bool ground2 = level < 0.5, last = level > floors - 1.5 && floors > 1.5;
    // The same opening on every floor above another, as builders do it.
    float half1 = old ? 0.48 + 0.07 * r3 : (r3 < 0.5 ? 0.60 : 0.72), sill = ground2 ? 0.95 : old ? 0.62 : 0.92, head = min(storey - 0.38, sill + (old ? 1.62 + 0.2 * r4 : 1.28));
    bool attic = last && storey < 2.6 && old;
    if (attic) { sill = storey * 0.34; head = min(storey - 0.3, sill + 0.72); half1 *= 0.86; }
    half1 = min(half1, wide * 0.36);
    // One bay on the ground floor is the door. A newer house often has a garage, and a glazed door to its garden.
    bool door = ground2 && fr(vec2(column, 11.0) + seed) < (old ? 0.30 : 0.18), garage = ground2 && !door && !old && fr(vec2(column, 17.0) + seed) < 0.16 && wide > 2.9 && storey > 2.35, garden = ground2 && !door && !garage && !old && fr(vec2(column, 23.0) + seed) < 0.34;
    if (door) { half1 = old ? 0.52 : 0.47; sill = 0.0; head = min(storey - 0.3, old ? 2.45 : 2.18); }
    if (garage) { half1 = min(1.22, wide * 0.42); sill = 0.0; head = min(storey - 0.25, 2.1); }
    if (garden) { half1 = min(0.95, wide * 0.36); sill = 0.05; head = min(storey - 0.3, 2.18); }
    // A bay without any opening now and then.
    if (!door && !garage && stack < 0.10) return o;
    vec2 middle = vec2(0.0, (sill + head) * 0.5), half2 = vec2(half1, (head - sill) * 0.5);
    // Far away, only the average of the glass and the wall is left.
    float inside2 = inBox(cell, middle, half2, w), sharp = 1.0 - smoothstep(0.22, 0.6, px);
    bool hinged = shut > 0.5 ? shut < 1.5 : (old ? r2 < 0.9 : r2 < 0.55), rolling = shut > 1.5 ? shut < 2.5 : !hinged && !old;
    if (attic || door || garage) hinged = false;
    vec3 wood = r4 < 0.24 ? vec3(0.86, 0.85, 0.81) : r4 < 0.40 ? vec3(0.62, 0.66, 0.66) : r4 < 0.55 ? vec3(0.45, 0.27, 0.17) : r4 < 0.68 ? vec3(0.52, 0.60, 0.66) : r4 < 0.78 ? vec3(0.47, 0.15, 0.12) : r4 < 0.88 ? vec3(0.28, 0.38, 0.31) : vec3(0.74, 0.70, 0.60);
    wood *= 0.92 + 0.1 * room;
    // The surround: stone jambs and a lintel, or a painted band.
    float band2 = old ? 0.17 : 0.10, ring = max(0.0, inBox(cell, middle + vec2(0.0, sill > 0.1 ? 0.0 : band2 * 0.5), half2 + vec2(band2, sill > 0.1 ? band2 : band2 * 0.5), w) - inside2);
    if (old || r3 < 0.6) {
      float block = old && stone ? 0.9 + 0.2 * fr(vec2(floor(p.y / 0.33), column + seed)) : 1.0;
      o.paint = mix(o.paint, trim * block, ring * (old ? 0.9 : 0.7) * sharp);
      o.relief *= 1.0 - ring * 0.7;
      if (old) o.paint *= 1.0 - 0.10 * detail * (1.0 - smoothstep(0.0, 0.012 + px, abs(max(abs(cell.x) - half2.x, abs(cell.y - middle.y) - half2.y) - band2)));
    }
    // A sill that sticks out 5 cm, with its shadow.
    if (sill > 0.1) {
      float ledge = inBox(cell, vec2(0.0, sill - 0.045), vec2(half1 + 0.12, 0.045), w);
      o.paint = mix(o.paint, trim * 1.07, ledge * sharp);
      o.shade *= 1.0 - 0.42 * detail * inBox(cell - vec2(0.0, 0.0), vec2(0.0, sill - 0.13), vec2(half1 + 0.12, 0.045), w + 0.03) * clamp(light.z * 3.0, 0.0, 1.0);
      // Dirt runs down from both ends of the sill.
      o.paint *= 1.0 - worn * 0.22 * detail * (1.0 - smoothstep(0.03, 0.14, abs(abs(cell.x) - half1 - 0.07))) * smoothstep(sill - 1.0, sill - 0.1, cell.y) * step(cell.y, sill - 0.05);
    }
    // Shutters folded back on the wall, 4 cm thick. A few are closed.
    float shutLeaf = 0.0; bool closed = hinged && room > 0.90;
    if (hinged && !closed && wide > half1 * 4.0 + 0.1 && cell.y > sill - 0.3) {
      float leaf = half1 * 0.94, x = abs(cell.x) - half1 - 0.03 - leaf * 0.5, high = (head - sill) * 0.5;
      vec2 q = vec2(x, cell.y - middle.y);
      vec2 thrown = -light.xy / max(light.z, 0.25) * 0.05;
      float side = sign(cell.x), shadow = inBox(vec2(x - side * thrown.x, q.y - thrown.y), vec2(0.0), vec2(leaf * 0.5, high), w + 0.012);
      shutLeaf = inBox(q, vec2(0.0), vec2(leaf * 0.5, high), w);
      o.shade *= 1.0 - 0.55 * detail * (shadow * (1.0 - shutLeaf)) * clamp(light.z * 4.0, 0.0, 1.0);
      vec3 face = wood; bool slats = r2 < 0.42;
      if (slats) { float s = fract(cell.y / 0.055), fine = 1.0 - smoothstep(0.010, 0.032, px), field = inBox(q, vec2(0.0), vec2(leaf * 0.5 - 0.06, high - 0.09), w) * (1.0 - inBox(q, vec2(0.0), vec2(leaf * 0.5, 0.05), w)); face *= mix(1.0, mix(0.86, 0.62 + 0.55 * s, fine), field); }
      else {
        float plank = fract((x + leaf) / 0.095), fine = 1.0 - smoothstep(0.012, 0.04, px); face *= 1.0 - 0.30 * fine * (1.0 - smoothstep(0.02, 0.10, min(plank, 1.0 - plank)));
        // Two crossbars and their iron hinges.
        float bar = min(abs(q.y - high * 0.62), abs(q.y + high * 0.62)); face *= 1.0 + 0.10 * detail * (1.0 - smoothstep(0.045, 0.05 + px, bar)) - 0.26 * detail * (1.0 - smoothstep(0.0, 0.012 + px, abs(bar - 0.055)));
      }
      face *= 0.94 + 0.12 * fn(p * vec2(9.0, 2.0));
      o.paint = mix(o.paint, face, shutLeaf); o.relief *= 1.0 - shutLeaf;
    }
    if (inside2 <= 0.0) return o;
    // What lies in the opening, 18 cm behind the wall (4 cm for a garage door). The jamb, lintel and sill show at a slant.
    float deep = garage ? 0.10 : old ? 0.20 : 0.14; vec2 shift = -view.xy / max(view.z, 0.22) * deep * sharp;
    vec2 q = cell + shift, edge = half2 - abs(q - middle);
    float seenJamb = 1.0 - clamp(min(edge.x / w.x, edge.y / w.y) + 0.5, 0.0, 1.0);
    // The sun comes in past the edge of the opening.
    vec2 sunAt = q + light.xy / max(light.z, 0.08) * deep, sunEdge = half2 - abs(sunAt - middle); float sunIn = light.z > 0.0 ? clamp(min(sunEdge.x, sunEdge.y) / (w.x + 0.02) + 0.5, 0.0, 1.0) : 1.0;
    vec3 leafPaint = old ? (r4 > 0.5 ? vec3(0.88, 0.87, 0.83) : wood) : vec3(0.93, 0.94, 0.94); float glassy = 1.0, panel = 0.0; vec3 face = leafPaint;
    vec2 g = q - vec2(0.0, sill);
    float tallHole = head - sill;
    if (garage) {
      glassy = 0.0; float slat = fract(q.y / 0.42); face = r3 < 0.7 ? vec3(0.90, 0.90, 0.88) : vec3(0.44, 0.31, 0.21); face *= 1.0 - 0.22 * detail * (1.0 - smoothstep(0.0, 0.03 + px / 0.42, min(slat, 1.0 - slat)));
    } else if (door) {
      vec3 tone = r2 < 0.2 ? vec3(0.42, 0.13, 0.11) : r2 < 0.42 ? vec3(0.24, 0.33, 0.29) : r2 < 0.6 ? vec3(0.27, 0.35, 0.43) : r2 < 0.82 ? vec3(0.41, 0.26, 0.17) : vec3(0.88, 0.87, 0.84);
      face = tone; vec2 k = vec2(abs(q.x), g.y);
      float light2 = old ? inBox(vec2(q.x, g.y), vec2(0.0, tallHole - 0.20), vec2(half1 - 0.09, 0.13), w) : 0.0, vision = old && r3 < 0.55 ? inBox(k, vec2(half1 * 0.48, 1.42), vec2(half1 * 0.27, 0.42), w) : !old && r3 < 0.6 ? inBox(vec2(q.x, g.y), vec2(0.0, 1.45), vec2(0.17, 0.42), w) : 0.0;
      glassy = max(light2, vision);
      float low = old ? inBox(k, vec2(half1 * 0.48, 0.52), vec2(half1 * 0.29, 0.32), w) : 0.0; face *= 1.0 - 0.15 * low * detail; if (old) face *= 1.0 - 0.4 * detail * (1.0 - smoothstep(0.0, 0.008 + px, abs(q.x)));
      face *= 1.0 - 0.25 * detail * (1.0 - smoothstep(0.0, 0.012 + px, abs(g.y - tallHole + 0.38))) * float(old);
      face = mix(face, vec3(0.72, 0.62, 0.36), inBox(q, vec2(half1 * (old ? 0.12 : 0.74), sill + 1.04), vec2(0.022, 0.06), w));
    } else {
      // Two casements. An old one has three panes in each, a new one a single pane in white plastic.
      float frame = old ? 0.055 : 0.062, bars = 1.0 - clamp((min(edge.x, edge.y) - frame) / w.x + 0.5, 0.0, 1.0);
      bars = max(bars, 1.0 - clamp((abs(q.x) - frame * 0.95) / w.x + 0.5, 0.0, 1.0));
      if (old && !attic) { float each = tallHole / 3.0, bar = abs(fract(g.y / each + 0.5) - 0.5) * each; bars = max(bars, (1.0 - clamp((bar - 0.014) / w.y + 0.5, 0.0, 1.0)) * step(0.1, g.y) * step(g.y, tallHole - 0.1)); }
      glassy = 1.0 - bars;
      // Net curtains behind some windows, drawn to the sides.
      float veil = room < 0.34 ? 0.85 : room < 0.62 ? smoothstep(half1 * 0.42, half1 * 0.62, abs(q.x)) * 0.8 : 0.0;
      o.glass = mix(vec3(0.085, 0.10, 0.115) * (0.8 + 0.5 * room), vec3(0.62, 0.61, 0.57) * (0.86 + 0.14 * sin(q.x * 34.0 + room * 9.0)), veil * 0.62);
      // A rolling shutter let down part of the way, and its box.
      if (rolling || closed) {
        float down = closed ? 1.0 : room > 0.86 ? 1.0 : room > 0.66 ? 0.42 : 0.10, cover = smoothstep(-w.y, w.y, g.y - tallHole * (1.0 - down));
        float slat = fract(q.y / (closed ? 0.095 : 0.052)); vec3 blind2 = (closed ? wood : r4 < 0.7 ? vec3(0.90, 0.90, 0.88) : vec3(0.70, 0.66, 0.58)) * (1.0 - 0.20 * (1.0 - smoothstep(0.012, 0.045, px)) * (1.0 - smoothstep(0.0, 0.16, slat)));
        face = mix(face, blind2, cover); glassy *= 1.0 - cover;
      }
    }
    if (door || garage) o.glass = vec3(0.10, 0.11, 0.12);
    vec3 jamb = trim * (0.62 + 0.25 * max(0.0, -sign(view.x * light.x)) * float(abs(edge.x) < abs(edge.y)));
    float shadeIn = mix(0.52, 1.0, sunIn) * mix(0.80, 1.0, smoothstep(0.0, 0.16, min(edge.y, edge.x)));
    face *= mix(1.0, shadeIn, detail); o.glass *= mix(1.0, 0.75 + 0.25 * sunIn, detail);
    glassy *= 1.0 - seenJamb; face = mix(face, jamb * mix(0.8, 1.0, sunIn), seenJamb);
    o.paint = mix(o.paint, face, inside2); o.relief *= 1.0 - inside2;
    o.pane = inside2 * glassy; o.gloss = 0.42;
    return o;
  }
`;
