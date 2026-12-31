import { type Around, backgroundOf, engineOf, heardFrom, strikesBetween, type Under } from "./hearing.ts";

/** Something that hums along while it moves: a car or a train. */
export type Passing = { id: string | number; x: number; z: number; speed: number; train?: boolean };
export type Ears = {
  x: number; z: number; yaw: number; around: Around; passing: Passing[];
  /** The car someone sits in, and what it does. */ engine: { speed: number; gas: number; slide: number } | null;
  /** From 0 to 1, how hard a jetpack burns. */ jet: number; under: Under;
  /** Where bells hang. It is asked only when they strike. */ bells: () => { x: number; z: number }[];
};
export type Sounds = ReturnType<typeof soundsOf>;

/** Seconds of each noise. Long enough that nobody hears it come back. */
const LONG = 6;
/** How many cars and trains are heard at once. */
const VOICES = 4;
const LOUD = 0.9;

/**
 * Makes every sound from noise and tones, so there is nothing to download and nobody else's recording in it.
 * Browsers only allow it after someone pressed a key or clicked, so make it then.
 */
export function soundsOf(ctx: AudioContext = new AudioContext()) {
  const out = ctx.createGain(), floor = ctx.createBiquadFilter(), last = ctx.createDynamicsCompressor(), rate = ctx.sampleRate, random = Math.random;
  // Nobody hears what is lower than this, and it would only push the rest down.
  floor.type = "highpass"; floor.frequency.value = 38;
  out.gain.value = 0; out.connect(floor); floor.connect(last); last.connect(ctx.destination);
  const noise = (color: "white" | "pink" | "brown") => {
    const b = ctx.createBuffer(1, rate * LONG, rate), d = b.getChannelData(0), fade = rate >> 1;
    let p = [0, 0, 0], brown = 0;
    for (let i = 0; i < d.length; i++) {
      const w = random() * 2 - 1;
      if (color === "white") d[i] = w;
      else if (color === "pink") { p = [0.99765 * p[0] + w * 0.099, 0.963 * p[1] + w * 0.2965, 0.57 * p[2] + w * 1.0527]; d[i] = (p[0] + p[1] + p[2] + w * 0.1848) * 0.16; }
      else { brown = (brown + 0.02 * w) / 1.02; d[i] = brown * 3.2; }
    }
    // Its end runs into its start.
    for (let i = 0; i < fade; i++) { const t = i / fade, k = d.length - fade + i; d[k] = d[k] * Math.sqrt(1 - t) + d[i] * Math.sqrt(t); }
    return b;
  };
  const white = noise("white"), pink = noise("pink"), brown = noise("brown");
  // Walls send sound back. Between houses more of it returns than in the open.
  const echo = ctx.createConvolver(), room = ctx.createGain(), hall = ctx.createBuffer(2, Math.round(rate * 0.9), rate);
  for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (random() * 2 - 1) * Math.exp((-i / rate) * 7) * Number(i > rate * 0.012); }
  echo.buffer = hall; room.gain.value = 0; echo.connect(room); room.connect(out);
  const dry = ctx.createGain(); dry.connect(out); dry.connect(echo);
  const to = (p: AudioParam, v: number, soft = 0.12) => p.setTargetAtTime(v, ctx.currentTime, soft);
  const running: AudioScheduledSourceNode[] = [];

  /** A noise that never stops, behind a filter. */
  const loop = (buffer: AudioBuffer, type: BiquadFilterType, tone: number, q = 0.7, into: AudioNode = out) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buffer; s.loop = true; s.loopEnd = LONG - 0.5; f.type = type; f.frequency.value = tone; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(into); s.start(0, random() * 4); running.push(s);
    return { tone: f.frequency, much: g.gain };
  };
  const wind = loop(pink, "lowpass", 420), leaves = loop(white, "bandpass", 3400, 0.6), town = loop(brown, "lowpass", 420), river = loop(pink, "bandpass", 620, 0.5), rain = loop(white, "highpass", 1900, 0.4), pour = loop(pink, "lowpass", 900);
  const jet = loop(pink, "bandpass", 520, 0.4), tires = loop(pink, "bandpass", 700, 0.6), rush = loop(pink, "lowpass", 900), skid = loop(white, "bandpass", 1150, 6);

  /** Insects are one tone that opens and shuts quickly. */
  const insect = (tone: number, beat: number, second: number) => {
    const o = ctx.createOscillator(), b = ctx.createOscillator(), s = ctx.createOscillator(), gate = ctx.createGain(), slow = ctx.createGain(), g = ctx.createGain(), depth = ctx.createGain(), deep = ctx.createGain();
    o.type = "triangle"; o.frequency.value = tone; b.type = "square"; b.frequency.value = beat; s.frequency.value = second; gate.gain.value = slow.gain.value = 0.5; depth.gain.value = deep.gain.value = 0.5; g.gain.value = 0;
    b.connect(depth); depth.connect(gate.gain); s.connect(deep); deep.connect(slow.gain); o.connect(gate); gate.connect(slow); slow.connect(g); g.connect(out);
    for (const n of [o, b, s]) { n.start(); running.push(n); }
    return g.gain;
  };
  const crickets = [insect(4300, 31, 1.7), insect(4720, 27, 1.23)], cicadas = [insect(5200, 88, 0.21), insect(6100, 104, 0.13)];

  // The motor: two rough tones an octave apart, muffled by the hood.
  const motor = ctx.createGain(), hood = ctx.createBiquadFilter(), low = ctx.createOscillator(), high = ctx.createOscillator(), part = ctx.createGain();
  motor.gain.value = 0; hood.type = "lowpass"; hood.frequency.value = 300; hood.Q.value = 1.1; low.type = "sawtooth"; high.type = "square"; part.gain.value = 0.35; low.frequency.value = 28; high.frequency.value = 56;
  low.connect(hood); high.connect(part); part.connect(hood); hood.connect(motor); motor.connect(dry);
  for (const o of [low, high]) { o.start(); running.push(o); }

  const voices = Array.from({ length: VOICES }, () => { const side = ctx.createStereoPanner(); side.connect(out); return { id: null as string | number | null, side, hiss: loop(pink, "bandpass", 600, 0.5, side), hum: loop(brown, "lowpass", 150, 0.8, side) }; });

  /** One short noise, such as a shoe on gravel. */
  const tap = (much: number, tone: number, q: number, lasts: number, type: BiquadFilterType = "bandpass", after = 0) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + after;
    s.buffer = white; f.type = type; f.frequency.value = tone; f.Q.value = q;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(much, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + lasts);
    s.connect(f); f.connect(g); g.connect(dry); s.start(t, random() * 5, lasts + 0.05);
    s.onended = () => g.disconnect();
  };
  /** One tone that glides from note to note. `notes` are seconds, hertz and loudness. */
  const sing = (notes: [at: number, tone: number, much: number][], pan: number, much: number, type: OscillatorType = "sine", after = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + after + 0.01;
    o.type = type; p.pan.value = pan; g.gain.setValueAtTime(0, t);
    o.frequency.setValueAtTime(notes[0][1], t);
    for (const [at, tone, m] of notes) { o.frequency.linearRampToValueAtTime(tone, t + at); g.gain.linearRampToValueAtTime(m * much, t + at); }
    const end = t + notes[notes.length - 1][0] + 0.03;
    g.gain.linearRampToValueAtTime(0, end); o.connect(g); g.connect(p); p.connect(dry); o.start(t); o.stop(end + 0.02);
    o.onended = () => p.disconnect();
  };
  const birds = [
    // A great tit: two notes, again and again.
    (pan: number, m: number) => { const n = 3 + Math.floor(random() * 3), top = 4200 + random() * 700; for (let i = 0; i < n; i++) { sing([[0.02, top, 1], [0.10, top * 0.98, 0.9], [0.12, top, 0]], pan, m, "sine", i * 0.34); sing([[0.02, top * 0.76, 1], [0.13, top * 0.75, 0.8], [0.15, top * 0.75, 0]], pan, m, "sine", i * 0.34 + 0.16); } },
    // Sparrows chirp.
    (pan: number, m: number) => { const n = 2 + Math.floor(random() * 5); for (let i = 0; i < n; i++) { const top = 3200 + random() * 900; sing([[0.012, top, 1], [0.035, top * 1.28, 0.8], [0.075, top * 0.82, 0]], pan, m * 0.8, "triangle", i * (0.17 + random() * 0.12)); } },
    // A blackbird: a slow, round tune.
    (pan: number, m: number) => { const notes: [number, number, number][] = [], n = 4 + Math.floor(random() * 4); let t = 0; for (let i = 0; i < n; i++) { const f = 1700 + random() * 1300; notes.push([t + 0.03, f, 0.9], [t + 0.13 + random() * 0.1, f * (0.88 + random() * 0.26), 0.8], [t + 0.24, f, 0.05]); t += 0.27; } sing(notes, pan, m * 1.1); },
    // A collared dove, on every roof of the town.
    (pan: number, m: number) => { for (let i = 0; i < 3; i++) sing([[0.05, 480, 0.7], [0.22, 500, 0.6], [0.27, 490, 0], [0.33, 530, 1], [0.72, 555, 0.9], [0.78, 540, 0], [0.90, 480, 0.6], [1.08, 470, 0.5], [1.14, 470, 0]], pan, m * 1.3, "sine", i * 1.55); },
  ];
  const croak = (pan: number, m: number) => { const n = 3 + Math.floor(random() * 5), f = 900 + random() * 500; for (let i = 0; i < n; i++) sing([[0.01, f, 1], [0.05, f * 1.15, 0.7], [0.09, f * 0.9, 0]], pan, m, "sawtooth", i * 0.15); };
  /** A bell has five partials, and the lower ones last longest. */
  const bell = (pan: number, much: number, after: number) => { for (const [k, m, lasts] of [[0.5, 0.6, 6], [1, 1, 4.5], [1.2, 0.7, 3.2], [1.5, 0.45, 2.6], [2, 0.6, 2], [2.76, 0.25, 1.1]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + after; o.frequency.value = 392 * k; p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(m * much * 0.3, t + 0.006); g.gain.exponentialRampToValueAtTime(1e-4, t + lasts); o.connect(g); g.connect(p); p.connect(out); o.start(t); o.stop(t + lasts + 0.05); o.onended = () => p.disconnect(); } };

  let gear = 0, clock = new Date(), song = 1, frog = 2, on = false, rest = 0;
  return {
    get on() { return on; },
    get state() { return ctx.state; },
    /** Lets it be heard, or not. A page in the background keeps quiet too. */
    async set(next: boolean) {
      on = next;
      if (next) await ctx.resume().catch(() => {});
      to(out.gain, next ? LOUD : 0, 0.25);
      if (!next) setTimeout(() => { if (!on && ctx.state === "running") void ctx.suspend(); }, 1200);
    },
    /** A shoe comes down. `hard` grows with the speed. */
    foot(under: Under, hard: number) {
      if (!on) return;
      const v = 0.8 + random() * 0.4, m = (0.14 + 0.32 * hard) * v;
      if (under === "grass") { tap(m * 0.7, 1500 * v, 0.6, 0.13); tap(m * 0.5, 260, 0.8, 0.08, "lowpass"); }
      else if (under === "gravel") { tap(m, 2600 * v, 0.7, 0.09); tap(m * 0.8, 3900 * v, 0.9, 0.07, "bandpass", 0.03 + random() * 0.03); tap(m * 0.6, 1800 * v, 0.8, 0.08, "bandpass", 0.06); }
      else { const hall = under === "stone" ? 1.25 : 1; tap(m * 1.5, 190 * v, 0.9, 0.07, "lowpass"); tap(m * 0.75 * hall, 1250 * v * hall, 1.4, 0.045); tap(m * 0.35, 2600 * v, 1, 0.05, "bandpass", 0.05); }
    },
    /** Someone lands after a jump, or a car after a leap. */
    land(hard: number) { if (on) { tap(0.5 * hard, 130, 0.8, 0.16, "lowpass"); tap(0.12 * hard, 900, 0.8, 0.07); } },
    /** Moves every sound along, some ten times a second. */
    follow(e: Ears, dt: number, now = new Date()) {
      const strikes = strikesBetween(clock, now); clock = now;
      if (!on || ctx.state !== "running") return;
      rest -= dt; song -= dt; frog -= dt;
      if (rest <= 0) {
        rest = 0.1;
        const b = backgroundOf(e.around), gust = 0.75 + 0.25 * Math.sin(ctx.currentTime * 0.37) * Math.sin(ctx.currentTime * 0.13 + 1), inside = e.engine ? 0.45 : 1;
        to(wind.much, b.wind * 0.55 * gust, 0.4); to(wind.tone, 260 + 900 * b.wind); to(leaves.much, b.leaves * 0.11 * gust * inside, 0.6); to(town.much, b.town * 0.5 * inside, 0.8);
        to(river.much, b.river * 0.28 * inside, 0.6); to(rain.much, b.rain * 0.12, 0.6); to(pour.much, b.rain * 0.16, 0.6); to(room.gain, 0.05 + 0.5 * e.around.town * (1 - Math.min(1, e.around.high / 25)), 0.6);
        crickets.forEach((g, i) => to(g, b.crickets * [0.045, 0.03][i] * inside, 0.8)); cicadas.forEach((g, i) => to(g, b.cicadas * [0.03, 0.02][i] * inside, 1));
        to(jet.much, e.jet * 0.42); to(jet.tone, 320 + 380 * e.jet);
        const v = Math.abs(e.engine?.speed ?? 0), rough = e.under === "asphalt" || e.under === "stone" ? 1 : 1.9;
        to(tires.much, e.engine ? Math.min(1, v / 32) * 0.3 * rough : 0); to(tires.tone, rough > 1 ? 380 : 500 + v * 16); to(rush.much, e.engine ? Math.min(1, v / 45) ** 2 * 0.45 : 0);
        to(skid.much, e.engine && rough === 1 ? Math.max(0, e.engine.slide - 0.93) * 11 * Math.min(1, v / 6) : 0, 0.05);
        // Whoever was heard already keeps its voice, so nothing jumps from one car to another.
        const close = e.passing.map((p) => ({ p, h: heardFrom(p.x - e.x, p.z - e.z, e.yaw, p.train ? 14 : 5, p.train ? 420 : 110) })).filter((q) => q.h.much > 0.03).sort((a, b) => b.h.much - a.h.much).slice(0, VOICES);
        for (const w of voices) if (w.id !== null && !close.some((q) => q.p.id === w.id)) { w.id = null; to(w.hiss.much, 0); to(w.hum.much, 0); }
        for (const { p, h } of close) {
          const w = voices.find((x) => x.id === p.id) ?? voices.find((x) => x.id === null);
          if (!w) continue;
          w.id = p.id; to(w.side.pan, h.side);
          const fast = Math.min(1, p.speed / 22), m = h.much * inside;
          to(w.hiss.much, m * (p.train ? 0.5 * fast : 0.36 * fast)); to(w.hiss.tone, p.train ? 480 : 520 + 620 * fast);
          to(w.hum.much, m * (p.train ? 0.9 * (0.25 + fast) : 0.42 * (0.35 + 0.65 * fast)));
        }
        if (song <= 0 && b.birds > 0.03) {
          song = (0.5 + random() * 2.6) / (0.25 + b.birds);
          const dove = e.around.town > 0.25 && random() < 0.22; birds[dove ? 3 : Math.floor(random() * (e.around.sun < 0.45 ? 3 : 2))](random() * 1.7 - 0.85, (0.010 + 0.035 * random() ** 2) * (0.5 + b.birds) * inside);
        }
        if (frog <= 0 && b.frogs > 0.05) { frog = 0.3 + random() * 1.6; croak(random() * 1.6 - 0.8, 0.03 * b.frogs * (0.3 + random())); }
      }
      if (e.engine) {
        const s = engineOf(e.engine.speed, e.engine.gas, gear), f = s.turns / 60; gear = s.gear;
        to(low.frequency, f, 0.05); to(high.frequency, f * 2.01, 0.05); to(hood.frequency, 160 + s.turns * (0.05 + 0.11 * Math.max(0, e.engine.gas)), 0.08); to(motor.gain, 0.085 + 0.085 * Math.max(0, e.engine.gas), 0.08);
      } else { gear = 0; to(motor.gain, 0, 0.15); }
      if (strikes) {
        const next = e.bells().map((p) => heardFrom(p.x - e.x, p.z - e.z, e.yaw, 60, 1600)).sort((a, b) => b.much - a.much)[0];
        if (next?.much > 0.01) for (let i = 0; i < strikes; i++) bell(next.side, Math.min(0.5, next.much), i * 2.1);
      }
    },
    dispose() { on = false; for (const s of running) s.stop(); void ctx.close().catch(() => {}); },
  };
}
