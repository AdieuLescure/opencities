/** What a hall full of people sounds like. Everything is made from noise and tones, so there is nothing to download and nobody's recording in it. Make it after someone pressed a key, because a browser stays silent until then. */
type At = { /** From -1 on the left to 1. */ pan: number; /** From 0 far away to 1. */ near: number };
const HERE: At = { pan: 0, near: 1 }, LONG = 5;

export function noiseOf(ctx: AudioContext = new AudioContext(), /** How long the echo lasts, as a share of the hall's. */ echoes = 1) {
  const rate = ctx.sampleRate, random = Math.random, out = ctx.createGain(), last = ctx.createDynamicsCompressor(), dry = ctx.createGain(), wet = ctx.createGain(), echo = ctx.createConvolver();
  out.gain.value = 0; out.connect(last); last.connect(ctx.destination); dry.connect(out); echo.connect(wet); wet.connect(out); wet.gain.value = 0.5; dry.connect(echo);
  // A big hall with hard walls: the first echoes come from the walls beside the court, and the rest dies away in almost two seconds, the high tones first.
  const tail = ctx.createBuffer(2, Math.round(rate * 1.9 * echoes), rate);
  for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); let soft = 0; for (let i = 0; i < d.length; i++) { const t = i / rate, k = Math.min(0.92, 0.25 + t * 0.55); soft = soft * k + (random() * 2 - 1) * (1 - k); d[i] = t < 0.018 ? 0 : soft * Math.exp((-t * 3.4) / echoes) * 1.5; } for (const [t, m] of [[0.021, 0.5], [0.034, 0.42], [0.047, 0.32], [0.071, 0.25], [0.112, 0.18]]) d[Math.round((t + c * 0.0021) * rate)] += m; }
  echo.buffer = tail;
  // Voices have few high tones, so half as many points are enough and take half as long to make.
  const make = (work: (d: Float32Array, rate: number) => void, rate = ctx.sampleRate) => { const b = ctx.createBuffer(1, Math.round(rate * LONG), rate); work(b.getChannelData(0), rate); return b; }, seam = (d: Float32Array, rate: number) => { const n = rate >> 1; for (let i = 0; i < n; i++) { const t = i / n, k = d.length - n + i; d[k] = d[k] * Math.sqrt(1 - t) + d[i] * Math.sqrt(t); } };
  const white = make((d) => { for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1; });
  // Many voices at once: each says a short syllable now and then, as a rough tone. Loud ones hold their vowel.
  const voices = (many: number, long: [number, number], tone: [number, number]) => make((d, rate) => {
    for (let v = 0; v < many; v++) { const n = Math.round(rate * (long[0] + random() * long[1])), at = Math.floor(random() * (d.length - n)), f = tone[0] + random() ** 1.6 * tone[1], bend = (random() - 0.35) * 0.35, m = 0.35 + random() * 0.65; let ph = random(); for (let i = 0; i < n; i++) { const t = i / n; ph += (f * (1 + bend * t) * (1 + 0.012 * Math.sin(i * 0.002 + v))) / rate; const p = ph % 1; d[at + i] += (p < 0.32 ? Math.sin((p / 0.32) * Math.PI) - 0.42 : -0.42) * Math.sin(t * Math.PI) ** 0.7 * m; } }
    let top = 0; for (const s of d) top = Math.max(top, Math.abs(s)); for (let i = 0; i < d.length; i++) d[i] /= top; seam(d, rate);
  }, 22050);
  const claps = make((d, rate) => {
    for (let v = 0; v < 46; v++) { const beat = 0.19 + random() * 0.13, m = 0.25 + random() * 0.75; for (let t = random() * beat; t < LONG - 0.05; t += beat * (0.93 + random() * 0.14)) { const o = Math.floor(t * rate), n = Math.round(rate * 0.011); let low = 0; const k = 0.3 + (v % 7) * 0.08; for (let i = 0; i < n && o + i < d.length; i++) { low += (random() * 2 - 1 - low) * k; d[o + i] += low * Math.exp(-i / (n * 0.28)) * m; } } }
    let top = 0; for (const s of d) top = Math.max(top, Math.abs(s)); for (let i = 0; i < d.length; i++) d[i] /= top * 0.7; seam(d, rate);
  });
  const running: AudioScheduledSourceNode[] = [], to = (p: AudioParam, v: number, soft: number) => p.setTargetAtTime(v, ctx.currentTime, soft);
  const loop = (b: AudioBuffer, bands: [type: BiquadFilterType, tone: number, q: number, much: number][], pan: number) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = b; s.loop = true; s.loopEnd = b.duration - 0.5; g.gain.value = 0; p.pan.value = pan;
    for (const [type, tone, q, much] of bands) { const f = ctx.createBiquadFilter(), m = ctx.createGain(); f.type = type; f.frequency.value = tone; f.Q.value = q; m.gain.value = much; s.connect(f); f.connect(m); m.connect(g); }
    g.connect(p); p.connect(dry); s.start(0, random() * 3); running.push(s); return g.gain;
  };
  const talk = voices(200, [0.12, 0.35], [105, 190]), yell = voices(90, [0.7, 1.5], [190, 330]);
  // Vowels are two or three bands of the voice: "o" for talk, and "e" and "a" for cheers.
  const murmur = [loop(talk, [["bandpass", 480, 1.1, 1], ["bandpass", 1150, 1.6, 0.4]], -0.35), loop(talk, [["bandpass", 560, 1.1, 1], ["bandpass", 1400, 1.8, 0.35]], 0.35)];
  const roar = [loop(yell, [["bandpass", 760, 1.2, 1], ["bandpass", 1500, 2, 0.75], ["bandpass", 2700, 2, 0.3]], -0.4), loop(yell, [["bandpass", 690, 1.2, 1], ["bandpass", 1750, 2, 0.7], ["bandpass", 2500, 2, 0.35]], 0.4)], groan = loop(yell, [["bandpass", 380, 1.5, 1], ["bandpass", 820, 2, 0.4]], 0);
  const clap = [loop(claps, [["highpass", 700, 0.5, 0.8], ["bandpass", 1500, 0.8, 0.7]], -0.3), loop(claps, [["highpass", 900, 0.5, 0.8], ["bandpass", 1900, 0.8, 0.6]], 0.3)];
  let on = false, base = 0, joy = 0, sad = 0, hands = 0, rest = 0;

  /** One short noise. */
  const tap = (much: number, type: BiquadFilterType, tone: number, q: number, lasts: number, at: At = HERE, after = 0, end = tone) => {
    if (!on || much < 0.004) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + after; s.buffer = white; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(tone, t); if (end !== tone) f.frequency.exponentialRampToValueAtTime(end, t + lasts); p.pan.value = at.pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(much * at.near, t + 0.003); g.gain.exponentialRampToValueAtTime(1e-4, t + lasts); s.connect(f); f.connect(g); g.connect(p); p.connect(dry); s.start(t, random() * 4, lasts + 0.05); s.onended = () => p.disconnect();
  };
  /** One tone that dies away, and glides if it has an end. */
  const ring = (much: number, tone: number, lasts: number, at: At = HERE, type: OscillatorType = "sine", end = tone, after = 0) => {
    if (!on || much < 0.004) return; const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime + after; o.type = type; o.frequency.setValueAtTime(tone, t); if (end !== tone) o.frequency.exponentialRampToValueAtTime(end, t + lasts); p.pan.value = at.pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(much * at.near, t + 0.004); g.gain.exponentialRampToValueAtTime(1e-4, t + lasts); o.connect(g); g.connect(p); p.connect(dry); o.start(t); o.stop(t + lasts + 0.05); o.onended = () => p.disconnect();
  };
  return {
    get on() { return on; }, get state() { return ctx.state; },
    async set(next: boolean) { on = next; if (next) await ctx.resume().catch(() => {}); to(out.gain, next ? 0.85 : 0, 0.2); if (!next) setTimeout(() => { if (!on && ctx.state === "running") void ctx.suspend(); }, 1000); },
    /** How lively the stands are by themselves, from 0 to 1. Asked in every picture. */
    calm(much: number, dt = 0) {
      base += (much - base) * Math.min(1, dt * 1.5 + (dt ? 0 : 1)); joy *= Math.exp(-dt * 0.55); sad *= Math.exp(-dt * 0.9); hands *= Math.exp(-dt * 0.42); rest -= dt; if (rest > 0 || !on) return; rest = 0.08;
      const wave = 0.85 + 0.15 * Math.sin(ctx.currentTime * 0.7) * Math.sin(ctx.currentTime * 0.23);
      murmur.forEach((g) => to(g, (0.05 + 0.13 * base) * wave, 0.35)); roar.forEach((g) => to(g, joy * 0.5 + Math.max(0, base - 0.55) * 0.12, 0.1)); to(groan, sad * 0.34, 0.12); clap.forEach((g) => to(g, Math.min(0.5, hands * 0.5 + Math.max(0, base - 0.6) * 0.08), 0.18));
    },
    /** `side` is whose fans are glad, or -1 for all. Most people in the stands are for the team in blue. */
    cheer(much: number, side: number) { if (side === 1) { joy = Math.max(joy, much * 0.32); hands = Math.max(hands, much * 0.3); sad = Math.max(sad, much > 0.7 ? much : 0); } else { joy = Math.max(joy, much > 0.4 ? much : much * 0.4); hands = Math.max(hands, much); } rest = 0; },
    /** A whistle with a pea in it: two tones that beat against each other. */
    whistle(long: boolean) {
      if (!on) return; const t = ctx.currentTime, end = t + (long ? 0.95 : 0.3), g = ctx.createGain(), pea = ctx.createOscillator(), depth = ctx.createGain(); pea.frequency.value = 34; depth.gain.value = 0.055; pea.connect(depth); depth.connect(g.gain);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + 0.02); g.gain.setValueAtTime(0.11, end - 0.04); g.gain.linearRampToValueAtTime(0, end); g.connect(dry);
      for (const f of [2870, 3090]) { const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.setValueAtTime(f * 0.93, t); o.frequency.linearRampToValueAtTime(f, t + 0.03); o.connect(g); o.start(t); o.stop(end + 0.02); }
      pea.start(t); pea.stop(end); pea.onended = () => setTimeout(() => g.disconnect(), 100);
    },
    bounce(hard: number, at: At) { const m = Math.min(1, hard / 7); ring(0.5 * m, 128, 0.13, at, "sine", 82); tap(0.22 * m, "bandpass", 620, 1, 0.045, at); },
    post(hard: number, at: At) { const m = Math.min(1, 0.35 + hard / 20); for (const [f, k, l] of [[415, 0.3, 0.5], [1130, 0.22, 0.38], [2210, 0.12, 0.22], [3470, 0.06, 0.12]]) ring(k * m, f, l, at); tap(0.35 * m, "bandpass", 1500, 0.7, 0.03, at); },
    net(hard: number, at: At) { const m = Math.min(1, hard / 14); tap(0.3 * m, "bandpass", 3300, 0.7, 0.22, at, 0, 1300); tap(0.16 * m, "highpass", 4200, 0.5, 0.12, at, 0.03); },
    /** A hand on the ball. */
    slap(much: number, at: At) { tap(0.4 * much, "bandpass", 880, 0.9, 0.05, at); ring(0.25 * much, 190, 0.07, at, "sine", 130); },
    /** An arm that throws. */
    throw(much: number, at: At) { tap(0.17 * much, "bandpass", 700, 0.8, 0.16, at, 0, 1900); tap(0.2 * much, "bandpass", 950, 1, 0.035, at, 0.02); },
    /** A shoe on the varnish. It squeaks when it stops all at once. */
    shoe(much: number, squeaks: boolean, at: At) { tap(0.3 * much, "lowpass", 260, 0.8, 0.07, at); tap(0.1 * much, "bandpass", 1500, 1, 0.03, at); if (squeaks) { const f = 1900 + random() * 900; ring(0.035 * Math.max(0.5, much), f, 0.11, at, "sawtooth", f * 1.22); } },
    /** A player calls for the ball: "hé!" or "oui!". */
    shout(team: 0 | 1, at: At) {
      if (!on) return; const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime, f = (team ? 150 : 172) * (0.92 + random() * 0.2), oui = random() < 0.45, l = 0.2 + random() * 0.1; o.type = "sawtooth"; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + l * 0.4); o.frequency.linearRampToValueAtTime(f * 1.05, t + l);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16 * at.near, t + 0.025); g.gain.linearRampToValueAtTime(0, t + l); p.pan.value = at.pan;
      for (const [from, end, q, m] of oui ? [[330, 290, 6, 1], [800, 2250, 8, 0.7]] : [[480, 420, 6, 1], [1950, 2100, 8, 0.6]]) { const b = ctx.createBiquadFilter(), k = ctx.createGain(); b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(from, t); b.frequency.linearRampToValueAtTime(end, t + l * 0.7); k.gain.value = m; o.connect(b); b.connect(k); k.connect(g); }
      g.connect(p); p.connect(dry); o.start(t); o.stop(t + l + 0.02); o.onended = () => p.disconnect();
    },
    dispose() { on = false; for (const s of running) s.stop(); void ctx.close().catch(() => {}); },
  };
}
export type Noise = ReturnType<typeof noiseOf>;
