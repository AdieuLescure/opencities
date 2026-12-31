"use client";
import { useEffect, useRef, useState } from "react";
import { type CityView, mountCity, type Place, type Clock } from "opencities/engine";
import { type Listed, placeIn } from "@/lib/brand";
import { HERE } from "@/lib/early";
import { mouseLook } from "@/lib/mouse";
import { Frames } from "./frames";
import { Handball } from "./handball";
import { Phone } from "./phone";
import { SmallMap, Stick } from "./small-map";
import { useText } from "./text";
import { type Sky, TimeOfDay, Weather } from "./weather";

const KEYS: Record<string, string> = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", ShiftLeft: "fast", ShiftRight: "fast" };
const CAR = "/drive/car.bin";
/** How much the picture may cost, in the order the G key goes through. */
const GRAPHICS = ["balanced", "fine", "fast"] as const;
type Graphics = (typeof GRAPHICS)[number];
/** What was chosen last time on this device. */
const chosen = (): Graphics => { try { const kept = localStorage.getItem("graphics"); return GRAPHICS.find((g) => g === kept) ?? (localStorage.getItem("fast-shadows") === "1" ? "fast" : "balanced"); } catch { return "balanced"; } };
/** Whether the place is heard, as chosen last time on this device. */
const heard = () => { try { return localStorage.getItem("sound") !== "off"; } catch { return true; } };
const SKIES: Sky[] = [null, "rain", "snow"], TIMES: Clock[] = ["sunrise", "noon", "afternoon", "sunset", "night", "now", "day"];
type Walker = NonNullable<Awaited<ReturnType<CityView["explore"]>>>;
type Inside = NonNullable<Awaited<ReturnType<CityView["enter"]>>>;
/** How long the picture takes to go dark at a door, in milliseconds. */
const FADE = 240;
/** A place with `solo` opens as a game: someone stands at its starting spot, with a jetpack, one black car, one bike and the small map, and there are no menus. */
export function Solo({ place, walk }: { place: Listed; walk: NonNullable<Place["walk"]> }) {
  const { t, language } = useText(), box = useRef<HTMLDivElement>(null), city = useRef<CityView | null>(null), me = useRef<Walker | null>(null), said = useRef("");
  const [state, setState] = useState<"loading" | "ready" | "failed" | "no3d">("loading"), [attempt, setAttempt] = useState(0), [help, setHelp] = useState(true), [big, setBig] = useState(false), [tiles, setTiles] = useState(false);
  const [doing, setDoing] = useState({ driving: false, hovering: false, high: false, diving: false }), [car, setCar] = useState<"none" | "failed">("none"), wheels = useRef(false), drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [near, setNear] = useState(false), [level, setLevel] = useState<Graphics | null>(null), graphics = useRef<Graphics>("balanced"), [sky, setSky] = useState<Sky>(null), [time, setTime] = useState<Clock>("afternoon"), [quick, setQuick] = useState<boolean | null>(null), quickly = useRef(false), note = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** While someone takes a picture, everything on the screen is out of the way. */
  const [photo, setPhoto] = useState(false), posing = useRef(false), [saving, setSaving] = useState(false);
  /** `loud` is what they chose, and `told` says so for a moment. */
  const [loud, setLoud] = useState(true), [told, setTold] = useState(false), sound = useRef(true);
  /** The mouse turns the view by itself while it is held. A map or a picture needs the pointer back. */
  const area = useRef<HTMLDivElement>(null), mouse = useRef<ReturnType<typeof mouseLook> | null>(null), [held, setHeld] = useState(false), menu = useRef(false);
  /** The building they can go into, the one they are in, and whether the picture is dark in between. */
  const room = useRef<Inside | null>(null), passing = useRef(false), [door, setDoor] = useState<{ id: string; name: string } | null>(null), [indoors, setIndoors] = useState(false), [out, setOut] = useState(false), [dark, setDark] = useState(false);
  /** Whether they stand where something can be played, which is the middle of the court or the free table, and whether they play. */
  const [court, setCourt] = useState(false), [playing, setPlaying] = useState(false), game = useRef(false);
  game.current = playing;
  /** Whoever the keys move: the person in the city, or the same person inside a building. */
  const mover = () => room.current ?? me.current;
  menu.current = big || photo;
  said.current = t("map.label", { place: placeIn(place, language).name });

  useEffect(() => {
    let gone = false;
    const node = document.createElement("div");
    node.style.cssText = "position:absolute;inset:0";
    box.current!.append(node);
    setState("loading"); setNear(false); setDoor(null); setIndoors(false); setDark(false);
    document.documentElement.setAttribute(HERE, "");
    const remove = mountCity(node, {
      place: place.id, base: "/places", preloaded: true, trafficUrl: "/drive/traffic", label: said.current, steady: true,
      // The view opens over the starting spot, so what is near it loads first.
      camera: { at: walk.at, facing: walk.facing ?? 0, rise: 0.32, distance: 150 },
      onTileError: (failed) => { if (!gone) setTiles(failed); },
      onError: (e) => { if (!gone) setState(/3D/.test(e.message) ? "no3d" : "failed"); },
      onReady: (view) => void (async () => {
        if (gone) return;
        city.current = view;
        setNear(true);
        graphics.current = chosen();
        sound.current = heard(); setLoud(sound.current);
        if (graphics.current !== "balanced") view.graphics(graphics.current);
        const walker = await view.explore("/avatars", "a", walk.at, 0, undefined, { facing: (-(walk.facing ?? 0) * Math.PI) / 180 }).catch((e) => { console.error(e); return null; });
        if (gone) return;
        if (!walker) return setState("failed");
        me.current = walker;
        wheels.current = quickly.current = false;
        walker.watch(({ driving, hovering, high, diving }) => setDoing({ driving, hovering, high, diving }));
        setState("ready");
        // The one car waits near the start, and the bike where it is kept. Both stay wherever someone leaves them.
        const yours = { coupe: walk.car ?? { at: walk.at, facing: walk.facing ?? 0 }, bike: walk.bike };
        for (const way of ["coupe", "bike"] as const) { const spot = yours[way]; if (spot) await walker.own(way, "black", CAR, spotOf(place.center, spot)).catch((e) => { console.error(e); if (!gone) setCar("failed"); }); }
      })(),
    });
    return () => { gone = true; me.current = null; room.current = null; passing.current = false; city.current?.leave(); city.current = null; remove(); node.remove(); };
  }, [place.id, walk, attempt]);

  /** Where the cursor is on the screen, from -1 to 1 each way. A held mouse has none, so the dot in the middle counts. */
  const cursor = useRef<[number, number]>([0, 0]), [aimed, setAimed] = useState<"coupe" | "bike" | null>(null), [missed, setMissed] = useState(false);
  const under = () => { const who = me.current, touch = matchMedia("(pointer: coarse)").matches, [x, y] = mouse.current?.held() ? [0, 0] : cursor.current, way = who?.aimed(x, y, touch) ?? null; return way === "coupe" || way === "bike" ? way : null; };
  /** Onto the ride under the cursor, or off the one they are on. */
  const drive = async () => {
    const who = me.current, to = wheels.current ? null : under();
    if (!who) return;
    if (!wheels.current && !to) return setMissed(true);
    wheels.current = Boolean(to); setAimed(null); setMissed(false);
    try { await who.use(to ?? "walk", "black", CAR); } catch (e) { console.error(e); wheels.current = false; setCar("failed"); }
  }, driveNow = useRef(drive);
  driveNow.current = drive;

  /** The next of the three ways to draw the city, kept for the next visit. */
  const change = () => {
    const to = GRAPHICS[(GRAPHICS.indexOf(graphics.current) + 1) % GRAPHICS.length];
    graphics.current = to;
    city.current?.graphics(to);
    setLevel(to);
    try { localStorage.setItem("graphics", to); } catch { /* it lasts until the page closes */ }
  };
  /** Sounds on or off, kept for the next visit. */
  const listen = () => {
    sound.current = !sound.current;
    if (room.current) void room.current.hear?.(sound.current); else void me.current?.hear(sound.current);
    setLoud(sound.current); setTold(true);
    try { localStorage.setItem("sound", sound.current ? "on" : "off"); } catch { /* it lasts until the page closes */ }
  };
  const pose = (on = !posing.current) => {
    const who = mover();
    if (!who || on === posing.current) return;
    who.setView(on ? "orbit" : "behind");
    // On another ride or in a headset the view may stay as it is.
    posing.current = on && who.view() === "orbit"; setPhoto(posing.current); setBig(false);
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    const picture = await city.current?.snapshot().catch(() => null);
    setSaving(false);
    if (!picture) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(picture); link.download = `${place.id.split("/").pop()}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.jpg`; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };
  const weather = (to: Sky) => { setSky(to); city.current?.weather(to); }, hour = (to: Clock) => { setTime(to); city.current?.time(to); }, next = useRef({ weather: () => {}, hour: () => {}, save: () => {} });
  next.current = { save: () => void save(), weather: () => weather(SKIES[(SKIES.indexOf(sky) + 1) % SKIES.length]), hour: () => hour(TIMES[(TIMES.indexOf(time) + 1) % TIMES.length]) };
  /** Through the door they stand at, in or out. The picture goes dark for a moment, because the inside is a place of its own. */
  const cross = async () => {
    const view = city.current, to = room.current ? null : door;
    if (!view || passing.current || (room.current ? !out : !to || doing.driving)) return;
    passing.current = true; setDark(true); mover()?.held.clear();
    await new Promise((r) => setTimeout(r, FADE));
    if (to) {
      const made = await view.enter(to.id, "/avatars", "a").catch((e) => { console.error(e); setCar("failed"); return null; });
      if (view !== city.current) return;
      room.current = made;
      if (made) { void me.current?.hear(false); if (sound.current) void made.hear?.(true); setBig(false); setHelp(false); }
    } else { view.exit(); room.current = null; void me.current?.hear(sound.current); }
    setIndoors(Boolean(room.current)); setDoor(null); setOut(false); setCourt(false); setAimed(null);
    passing.current = false; setDark(false);
  }, crossNow = useRef(cross);
  crossNow.current = cross;
  /** The menu of a match, from the middle of the court, or a seat at the free table. */
  const play = () => { const { match, table } = room.current ?? {}; if (!room.current || passing.current || photo || playing) return; if (table?.near()) { mouse.current?.free(); if (table.sit(true)) setPlaying(true); return; } if (!match?.near()) return; mouse.current?.free(); room.current.held.clear(); if (match.present(true)) setPlaying(true); }, playNow = useRef(play);
  playNow.current = play;
  useEffect(() => {
    if (state !== "ready") return;
    const look = setInterval(() => { if (room.current) { setOut(room.current.wayOut?.() ?? true); setCourt(room.current.match?.near() ?? room.current.table?.near() ?? false); } else { const next = city.current?.door() ?? null; setDoor((was) => (was?.id === next?.id ? was : next)); } }, 200);
    return () => clearInterval(look);
  }, [state]);
  /** Between the real speeds and the quick way to get around. */
  const hurry = () => {
    if (!me.current) return;
    quickly.current = me.current.hurry(!quickly.current);
    setQuick(quickly.current);
    clearTimeout(note.current); note.current = setTimeout(() => setQuick(null), 2500);
  };
  useEffect(() => {
    if (state !== "ready") return;
    const look = setInterval(() => setAimed(menu.current || room.current ? null : under()), 120);
    return () => clearInterval(look);
  }, [state]);
  useEffect(() => { if (!missed) return; const wait = setTimeout(() => setMissed(false), 3500); return () => clearTimeout(wait); }, [missed]);
  // The first moments in the car say what the space bar does there.
  const [learn, setLearn] = useState(false);
  useEffect(() => { if (!doing.driving) return; setLearn(true); const wait = setTimeout(() => setLearn(false), 4000); return () => clearTimeout(wait); }, [doing.driving]);
  // It says what was chosen for a moment.
  useEffect(() => { if (!told) return; const wait = setTimeout(() => setTold(false), 2000); return () => clearTimeout(wait); }, [told, loud]);
  useEffect(() => { if (!level) return; const wait = setTimeout(() => setLevel(null), 2500); return () => clearTimeout(wait); }, [level]);

  useEffect(() => {
    if (state !== "ready") return;
    const down = (e: KeyboardEvent) => {
      const who = mover(), within = Boolean(room.current);
      if (!who || e.metaKey || e.ctrlKey || e.altKey) return;
      const once = { Space: () => { if (wheels.current && !quickly.current) who.held.add("brake"); else who.jump(); }, KeyF: hurry, KeyT: () => next.current.hour(), KeyY: () => next.current.weather(), KeyH: () => who.hover(), KeyV: () => void driveNow.current(), KeyE: () => void crossNow.current(), KeyJ: () => playNow.current(), KeyG: change, KeyN: listen, KeyP: () => pose(), Enter: () => { if (posing.current) next.current.save(); }, KeyM: () => setBig((b) => !b), Escape: () => { setBig(false); pose(false); } }[e.code];
      // Inside there is no car, no map and nothing to fly with.
      if (within && /^Key[FHVM]$/.test(e.code)) return;
      // A match has keys of its own, besides these two.
      if (game.current && !/^Key[GN]$/.test(e.code)) return;
      // Whoever poses stands still.
      if (posing.current && !/^Key[TYGNP]$|^Enter$|^Escape$/.test(e.code)) return;
      if (once && !(e.code === "Enter" && !posing.current)) { e.preventDefault(); if (!e.repeat) once(); }
      if (KEYS[e.code]) { e.preventDefault(); who.held.add(KEYS[e.code]); if (!e.repeat && !menu.current) mouse.current?.hold(false); if (KEYS[e.code] === "fast" && !e.repeat) who.dive(true); setHelp(false); }
    };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") me.current?.held.delete("brake"); if (KEYS[e.code]) { me.current?.held.delete(KEYS[e.code]); room.current?.held.delete(KEYS[e.code]); } if (KEYS[e.code] === "fast") me.current?.dive(false); }, stop = () => { room.current?.held.clear(); me.current?.held.clear(); me.current?.dive(false); };
    addEventListener("keydown", down); addEventListener("keyup", up); addEventListener("blur", stop);
    return () => { removeEventListener("keydown", down); removeEventListener("keyup", up); removeEventListener("blur", stop); };
  }, [state]);

  useEffect(() => {
    if (state !== "ready" || !area.current) return;
    const made = mouseLook(area.current, document, (dx, dy) => mover()?.look(dx, dy), (now) => { setHeld(now); if (now) drag.current = null; });
    mouse.current = made;
    return () => { mouse.current = null; made.dispose(); setHeld(false); };
  }, [state]);
  useEffect(() => { if (big || photo) mouse.current?.free(); }, [big, photo]);

  // A browser stays silent until the first key or click.
  useEffect(() => {
    if (state !== "ready") return;
    const first = () => { stop(); if (sound.current && !room.current) void me.current?.hear(true); }, stop = () => { removeEventListener("keydown", first); removeEventListener("pointerup", first); };
    addEventListener("keydown", first); addEventListener("pointerup", first);
    return stop;
  }, [state]);

  const key = "rounded border border-white/45 px-1.5 text-[13px] leading-6", touch = "grid min-h-15 min-w-19 touch-manipulation place-items-center rounded-lg bg-black/70 px-3 text-[15px] font-medium text-white select-none";
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0a0a0a] text-white">
      <div ref={box} className="absolute inset-0 isolate" />
      {state === "ready" ? <>
        <div ref={area} role="application" aria-label={`${t("walk.keys")}. ${t("walk.mouse")}`} className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => { if (e.pointerType === "mouse" && !menu.current) mouse.current?.hold(true); if (drag.current || mouse.current?.held()) return; drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the pointer is held already */ } }}
          onPointerMove={(e) => { cursor.current = [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2]; const d = drag.current; if (d?.id !== e.pointerId || mouse.current?.held()) return; mover()?.look(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; }}
          onPointerUp={(e) => { if (drag.current?.id === e.pointerId) drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onWheel={(e) => { if (posing.current) mover()?.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0035))); }} />
        {playing && room.current?.match && <Handball match={room.current.match} home={placeIn(place, language).name} onClose={() => setPlaying(false)} />}
        {playing && room.current?.table && room.current.phone && <Phone table={room.current.table} page={room.current.phone} onClose={() => setPlaying(false)} />}
        {photo && <div className="absolute inset-x-3 bottom-10 z-30 mx-auto flex w-fit flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-lg bg-black/70 px-4 py-2 text-[15px]">
          <span className="text-white/80">{t("walk.photo.keys")}</span>
          <button type="button" disabled={saving} onClick={(e) => { void save(); e.currentTarget.blur(); }} className="min-h-11 rounded-lg bg-white/15 px-4 font-medium">{t("walk.photo.save")}</button>
          <button type="button" aria-label={t("walk.view.photo")} aria-pressed onClick={() => pose(false)} className="grid size-11 place-items-center rounded-lg bg-white/15">✕</button>
        </div>}
        {!photo && !indoors && <SmallMap low next={NONE} onLeave={ignore} onPerson={ignore} city={city} big={big} onBig={setBig} />}
        {!photo && <Frames />}
        {!big && !photo && !playing && <>
          <div className="glass absolute top-[18px] right-3 z-30 flex rounded-lg"><TimeOfDay time={time} onChange={hour} below /><Weather sky={sky} onChange={weather} below />
            <button type="button" aria-label={t("walk.view.photo")} title={`${t("walk.view.photo")} (P)`} onClick={(e) => { pose(true); e.currentTarget.blur(); }} className="grid size-11 place-items-center rounded-lg">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z" /><circle cx="12" cy="13" r="3.4" /></svg>
            </button>
            <button type="button" aria-label={t("walk.sound")} title={`${t("walk.sound")} (N)`} aria-pressed={loud} onClick={(e) => { listen(); e.currentTarget.blur(); }} className="grid size-11 place-items-center rounded-lg">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />{loud ? <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}</svg>
            </button></div>
          <Stick onMove={(x, y) => mover()?.push(x, y)} />
          {/* A computer has keys for these. */}
          <div className="absolute right-4 bottom-14 z-30 hidden gap-2 pointer-coarse:flex">
            {doing.high && <button className={touch} onPointerDown={() => me.current?.dive(true)} onPointerUp={() => me.current?.dive(false)} onPointerCancel={() => me.current?.dive(false)}>{t("walk.down")}</button>}
            {court && <button className={`${touch} text-[#f3c56b]`} onClick={play}>{t("handball.play")}</button>}
            {(indoors ? out : door && !doing.driving) && <button className={`${touch} text-[#f3c56b]`} onClick={() => void cross()}>{indoors ? t("walk.exit") : t("walk.enter", { name: door!.name })}</button>}
            {!indoors && <><button className={`${touch} ${aimed ? "text-[#f3c56b]" : ""}`} onPointerDown={() => void drive()}>{t(doing.driving ? "walk.way.walk" : aimed === "bike" ? "walk.way.bike" : "walk.way.coupe")}</button>
            <button className={`${touch} ${doing.hovering ? "text-[#f3c56b]" : ""}`} aria-pressed={doing.hovering} onPointerDown={() => me.current?.hover()}>Jetpack</button></>}
            <button className={touch} onPointerDown={() => { if (wheels.current && !quickly.current) me.current?.held.add("brake"); else mover()?.jump(); }} onPointerUp={() => me.current?.held.delete("brake")} onPointerCancel={() => me.current?.held.delete("brake")}>{t(doing.driving && !quickly.current ? "walk.brake" : "walk.jump")}</button>
          </div>
        </>}
        {/* The door they stand at. */}
        {(indoors ? out : door && !doing.driving && !aimed) && !big && !photo && !playing && !dark && <p role="status" className="pointer-events-none absolute inset-x-6 top-[56%] z-20 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px] pointer-coarse:hidden"><kbd className={key}>E</kbd> {indoors ? t("walk.exit") : t("walk.enter", { name: door!.name })}</p>}
        {court && !playing && !photo && !dark && <p role="status" className="pointer-events-none absolute inset-x-6 top-[56%] z-20 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px] pointer-coarse:hidden">{room.current?.phone ? t("foyer.near", { key: "J", name: room.current.phone.name }) : t("handball.near", { key: "J" })}</p>}
        <div aria-hidden className={`pointer-events-none absolute inset-0 z-40 bg-black transition-opacity ${dark ? "opacity-100" : "opacity-0"}`} style={{ transitionDuration: `${FADE}ms` }} />
        {/* It goes away with the first step. */}
        {help && !big && !photo && <p role="note" className="pointer-events-none absolute start-3 end-3 top-4 mx-auto flex w-fit flex-wrap lg:end-56 lg:start-56 max-lg:top-20 justify-center gap-x-5 gap-y-1 rounded-lg bg-black/70 px-4 py-2 text-[15px] pointer-coarse:hidden">
          <span><kbd className={key}>↑ ← ↓ →</kbd></span><span><kbd className={key}>{t("walk.space")}</kbd> {t("walk.jump")}</span><span><kbd className={key}>H</kbd> Jetpack</span><span><kbd className={key}>V</kbd> {t("walk.way.coupe")} / {t("walk.way.bike")}</span><span><kbd className={key}>{t("walk.shift")}</kbd> {t("walk.run")}</span><span><kbd className={key}>F</kbd> {t("walk.quick")}</span><span><kbd className={key}>T</kbd> {t("time")}</span><span><kbd className={key}>Y</kbd> {t("weather")}</span><span><kbd className={key}>N</kbd> {t("walk.sound")}</span><span><kbd className={key}>P</kbd> {t("walk.view.photo")}</span><span><kbd className={key}>G</kbd> {t("graphics", { level: t(`graphics.${graphics.current}`) })}</span>
        </p>}
        {held && !doing.driving && !big && !photo && !playing && <span aria-hidden className={`pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-1/2 rounded-full border border-black/60 transition-[width,height] ${aimed ? "size-3 bg-[#f3c56b]" : "size-1.5 bg-white/90"}`} />}
        {aimed && !doing.driving && !big && !photo && <p role="status" className="pointer-events-none absolute inset-x-6 top-[56%] z-20 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px] pointer-coarse:hidden"><kbd className={key}>V</kbd> {t(`walk.way.${aimed}`)}</p>}
        {missed && !doing.driving && !big && !photo && <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-center text-[15px]">{t("walk.aim")}</p>}
        {!held && !big && !photo && !playing && <p role="note" className="pointer-events-none absolute inset-x-6 bottom-14 z-20 mx-auto w-fit rounded-lg bg-black/70 px-4 py-2 text-center text-[15px] pointer-coarse:hidden">{t("walk.mouse")}</p>}
        {told && !level && car === "none" && <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px]">{t(loud ? "walk.sound.on" : "walk.sound.off")}</p>}
        {level && car === "none" && <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px]">{t("graphics", { level: t(`graphics.${level}`) })}</p>}
        {quick !== null && !level && car === "none" && <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px]">{t(quick ? "walk.quick" : "walk.real")}</p>}
        {learn && doing.driving && !quickly.current && <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px] pointer-coarse:hidden"><kbd className={key}>{t("walk.space")}</kbd> {t("walk.brake")}</p>}
        {car !== "none" && <p role="status" className="pointer-events-none absolute inset-x-6 top-1/3 z-30 mx-auto w-fit rounded-lg bg-black/75 px-4 py-2 text-[15px]">{t("walk.failed")}</p>}
        {tiles && <button type="button" onClick={() => city.current?.retryTiles()} className="absolute inset-x-3 bottom-10 z-30 mx-auto min-h-11 w-fit rounded-lg bg-black/75 px-4 text-[15px]">{t("map.tilesFailed")} <u>{t("map.retry")}</u></button>}
      </> : <div className="absolute inset-0 z-40 grid place-content-center justify-items-center gap-3 bg-[#0a0a0a] p-6 text-center">
        <p role="status" className="text-lg">{state === "no3d" ? t("map.no3d") : state === "loading" && near ? t("map.near") : t(state === "loading" ? "map.loading" : "map.failed", { place: placeIn(place, language).name })}</p>
        {state === "failed" && <button type="button" onClick={() => setAttempt((n) => n + 1)} className="min-h-11 rounded-lg bg-white/15 px-4 font-medium">{t("map.retry")}</button>}
      </div>}
    </div>
  );
}
/** Where something of theirs waits at first, in the scene's meters. */
const spotOf = ([lat, lon]: [number, number], { at, facing }: { at: [number, number]; facing: number }) => ({ x: (at[1] - lon) * 111320 * Math.cos((lat * Math.PI) / 180), z: (lat - at[0]) * 111320, turn: Math.PI - (facing * Math.PI) / 180 });
/** One map on its own, with nobody else on it. */
const NONE: [] = [], ignore = () => {};
