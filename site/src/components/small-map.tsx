"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { CityView } from "opencities/engine";
import { useText } from "./text";

/** Where you are, in the corner. Choosing a street goes there, and a larger map reaches the whole city. */
export function SmallMap({ next, onLeave, onPerson, city, big, onBig, low }: { /** In the bottom corner on every computer, also in a small window. */ low?: boolean; /** Goes to someone whose dot was chosen. */ onPerson: (id: string) => void; /** Cities someone can go on to. */ next: { id: string; name: string; center: [number, number] }[]; /** Goes to a spot on another map. */ onLeave: (at: [number, number], city?: string) => void; city: RefObject<CityView | null>; big: boolean; onBig: (to: boolean) => void }) {
  const { t } = useText(), canvas = useRef<HTMLCanvasElement>(null), map = useRef<Awaited<ReturnType<CityView["map"]>>>(null), change = useRef(onBig), cities = useRef(next), leave = useRef(onLeave), person = useRef(onPerson), size = useRef(big);
  change.current = onBig; leave.current = onLeave; person.current = onPerson;
  useEffect(() => {
    let gone = false;
    city.current?.map(canvas.current!, () => { if (size.current) change.current(false); }, cities.current, (at, to) => leave.current(at, to), (id) => person.current(id)).then((m) => { if (gone) return m?.remove(); map.current = m; if (size.current) m?.big(true); });
    return () => { gone = true; map.current?.remove(); map.current = null; };
  }, [city]);
  useEffect(() => { if (size.current === big) return; size.current = big; map.current?.big(big); }, [big]);
  const tool = "grid size-11 place-items-center", icon = (d: string) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
  return (
    <section aria-label={t("walk.map")} className={`absolute overflow-hidden rounded-lg border-2 border-white shadow-lg ${big ? /* Over the other buttons on phones, and beside them on larger screens. */ "inset-3 z-40 lg:top-30 lg:right-17 lg:bottom-10 lg:left-10 lg:z-20" : low ? "bottom-12 left-3 z-20 h-36 w-48 pointer-coarse:top-4 pointer-coarse:bottom-auto pointer-coarse:h-24 pointer-coarse:w-28" : "top-17 left-3 z-20 h-24 w-28 lg:top-auto lg:bottom-10 lg:h-36 lg:w-48"}`}>
      <canvas ref={canvas} className="block size-full cursor-pointer" />
      {big && <p className="pointer-events-none absolute top-2 left-2 glass rounded-lg px-3.5 py-2 text-[15px]">{t("walk.map")}</p>}
      <div className={`absolute grid ${big ? "top-2 right-2 glass rounded-lg" : "top-0 right-0"}`}>
        <button onClick={() => onBig(!big)} aria-label={t(big ? "walk.smaller" : "walk.bigger")} title={t(big ? "walk.smaller" : "walk.bigger")} className={big ? tool : "grid size-11 justify-items-end"}>{big ? icon("M6 6l12 12M18 6 6 18") : /* Drawn smaller than it can be tapped, to leave the map in sight. */ <span className="grid size-7 place-items-center self-start rounded-bl-lg bg-[#0a0a0a]/75 text-white [&>svg]:size-4">{icon("M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7")}</span>}</button>
        {big && <><button onClick={() => map.current?.zoom(0.6)} aria-label={t("tool.in")} className={tool}>{icon("M12 5v14M5 12h14")}</button><button onClick={() => map.current?.zoom(1.6)} aria-label={t("tool.out")} className={tool}>{icon("M5 12h14")}</button></>}
      </div>
    </section>
  );
}

/** A thumb stick for phones. Pushed all the way, it runs. In the car, up and down are the pedals. */
export function Stick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [at, setAt] = useState<[number, number]>([0, 0]), R = 44;
  const move = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, k = Math.min(1, R / (Math.hypot(x, y) || 1));
    setAt([x * k, y * k]); onMove((x * k) / R, (-y * k) / R);
  };
  const stop = () => { setAt([0, 0]); onMove(0, 0); };
  return (
    <div aria-hidden onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e); }} onPointerUp={stop} onPointerCancel={stop} className="absolute bottom-16 left-5 hidden size-32 touch-none place-items-center glass rounded-full pointer-coarse:grid">
      <span className="size-14 rounded-full bg-white/85" style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }} />
    </div>
  );
}
