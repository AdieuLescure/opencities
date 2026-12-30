// Takes the same pictures of a place from the same spots, and counts what each one costs, so two versions can be compared.
//   npm run dev                                        first, in another window
//   npm run views -- fr/marmande --out shots/new       pictures and counts.json
//   npm run views -- fr/marmande --out shots/new --before shots/old     also shows what changed. Fails past the budget in views/<place>.json
//   npm run views -- fr/marmande --out shots/mine --real                in a visible window with this computer's own graphics card, to measure how smooth it is
//   --part 1/2 takes every second view, to run two at a time. --only gare,centre takes views with those words
// The counts are the same on every computer. The frames per second only mean something with --real.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";

const { values, positionals: [place = "fr/marmande"] } = parseArgs({ allowPositionals: true, options: { out: { type: "string", default: "shots/views" }, before: { type: "string" }, part: { type: "string", default: "1/1" }, only: { type: "string" }, real: { type: "boolean" }, site: { type: "string", default: process.env.SITE ?? "http://localhost:3517" }, wait: { type: "string", default: "1200" } } });
const { views, budget } = JSON.parse(readFileSync(new URL(`views/${place.replace("/", "-")}.json`, import.meta.url), "utf8")), [part, parts] = values.part.split("/").map(Number), words = values.only?.split(",");
// Someone on foot needs the map to open again, so all views of one kind go together.
const jobs = views.filter((v, i) => i % parts === part - 1 && (!words || words.some((w) => v.name.includes(w))));
mkdirSync(values.out, { recursive: true });

const own = process.env.CHROME ?? (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
const browser = await chromium.launch({ headless: !values.real, ...(own ? { executablePath: own } : { channel: "chrome" }), args: values.real ? ["--enable-precise-memory-info", "--disable-frame-rate-limit", "--disable-gpu-vsync"] : ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage", "--ignore-gpu-blocklist", "--enable-precise-memory-info"], ...(process.env.HTTPS_PROXY && { proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } }) });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), faults = [];
page.on("pageerror", (e) => faults.push(e.message.slice(0, 300)));
await page.addInitScript(() => {
  window.busy = 0;
  const ask = window.fetch;
  window.fetch = (...a) => { window.busy++; return ask(...a).finally(() => window.busy--); };
  const m = (window.made = { shapes: 0, triangles: 0, draws: 0 }), GL = WebGL2RenderingContext.prototype, sizes = new WeakMap(), bound = {}, over = (n, f) => { const was = GL[n]; GL[n] = function (...a) { f(...a); return was.apply(this, a); }; };
  over("bindBuffer", (t, b) => { bound[t] = b; });
  over("bufferData", (t, d) => { const b = bound[t], n = d?.byteLength ?? d ?? 0; if (b) { m.shapes += n - (sizes.get(b) ?? 0); sizes.set(b, n); } });
  over("deleteBuffer", (b) => { if (b) { m.shapes -= sizes.get(b) ?? 0; sizes.delete(b); } });
  for (const [n, at, k] of [["drawElements", 1], ["drawArrays", 2], ["drawElementsInstanced", 1, 4], ["drawArraysInstanced", 2, 3]]) over(n, (...a) => { m.draws++; m.triangles += (a[at] * (k ? a[k] : 1)) / 3; });
});
await page.goto(`${values.site}/places/index.json`);
await page.evaluate(async (place) => {
  document.body.innerHTML = '<div id="city" style="position:fixed;inset:0"></div>';
  const { mountCity } = await import("/opencities.js"), { center } = await (await fetch(`/places/${place}/place.json`)).json();
  window.center = center;
  await new Promise((ok, no) => mountCity("#city", { place, base: "/places", trafficUrl: "/drive/traffic", onReady: (c) => { window.city = c; ok(); }, onError: no }));
}, place);
const chip = await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"), e = g?.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "unknown"; });
console.log(`Graphics: ${chip}`);

const rows = [];
for (const v of jobs) {
  try {
    await Promise.race([page.evaluate(async ({ v, rest, most }) => {
      const c = window.city, rad = Math.PI / 180;
      if (v.time) c.time(v.time);
      c.weather(v.weather ?? null);
      if (v.map) { if (window.walker) { c.leave(); window.walker = null; } c.setCamera(v.map); }
      if (v.walk && !window.walker) window.walker = await c.explore("/avatars", "a", v.walk, 0, undefined, { facing: -v.facing * rad });
      else if (v.walk) {
        const w = window.walker, k = 111320, x = (v.walk[1] - window.center[1]) * k * Math.cos(window.center[0] * rad), z = -(v.walk[0] - window.center[0]) * k;
        await w.go(x, z);
        w.face(x + Math.sin(v.facing * rad) * 50, z - Math.cos(v.facing * rad) * 50);
      }
      // Buildings and photos arrive bit by bit. A picture is taken once nothing has been added for a while.
      const from = performance.now(), m = window.made, idle = 1;
      for (let same = 0, was = ""; same < 4 && performance.now() - from < most; ) {
        await new Promise((r) => setTimeout(r, rest));
        const [t, d] = [m.triangles, m.draws], files = performance.getEntriesByType("resource").length;
        c.nudge?.();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const now = `${Math.round(m.shapes / 3e6)} ${files}`;
        same = now === was && m.draws > d && m.triangles > t && window.busy <= idle ? same + 1 : 0;
        was = now;
      }
    }, { v, rest: Number(values.wait), most: 60_000 }), new Promise((_, no) => setTimeout(() => no(new Error("took too long")), 600_000))]);
    await page.screenshot({ path: join(values.out, `${v.name}.png`), timeout: 90_000 });
    const now = await page.evaluate(async (long) => {
      const m = window.made, times = [], from = performance.now();
      m.triangles = m.draws = 0;
      let last = from;
      while (performance.now() - from < long || times.length < 2) { window.city.nudge?.(); await new Promise(requestAnimationFrame); const t = performance.now(); times.push(t - last); last = t; }
      const slow = times.toSorted((a, b) => b - a).slice(0, Math.max(1, Math.round(times.length / 100)));
      return { "million triangles": +(m.triangles / times.length / 1e6).toFixed(2), "draw calls": Math.round(m.draws / times.length), "shapes MB": Math.round(m.shapes / 1e6), "page MB": Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), "frames a second": +((times.length * 1000) / (last - from)).toFixed(1), "slowest 1%, frames a second": +(1000 / (slow.reduce((a, b) => a + b) / slow.length)).toFixed(1) };
    }, values.real ? 5000 : 1500);
    if (!values.real) for (const k of Object.keys(now)) if (/second/.test(k)) delete now[k];
    rows.push({ name: v.name, ...now });
    console.log(v.name.padEnd(28), Object.entries(now).map(([k, n]) => `${k} ${n}`).join(", "));
  } catch (e) { faults.push(`${v.name}: ${e.message.slice(0, 200)}`); console.log(v.name.padEnd(28), "FAILED", e.message.slice(0, 200)); }
}
await browser.close();
const file = join(values.out, parts > 1 ? `counts-${part}.json` : "counts.json");
writeFileSync(file, `${JSON.stringify({ place, made: new Date().toISOString().slice(0, 10), chip, rows }, null, 1)}\n`);
let failed = faults.length;
for (const r of rows) for (const [k, most] of Object.entries(budget)) if (r[k] > most) { failed++; console.log(`OVER BUDGET ${r.name}: ${k} ${r[k]}, at most ${most}`); }
if (values.before) {
  const old = new Map([1, 2, 3, 4, ""].map((n) => join(values.before, n ? `counts-${n}.json` : "counts.json")).filter(existsSync).flatMap((f) => JSON.parse(readFileSync(f, "utf8")).rows).map((r) => [r.name, r]));
  for (const r of rows) if (old.has(r.name)) console.log(`${r.name.padEnd(28)} ${Object.keys(budget).map((k) => `${k} ${old.get(r.name)[k]} -> ${r[k]}`).join(", ")}`);
}
for (const f of faults) console.log(`FAULT ${f}`);
process.exit(failed ? 1 : 0);
