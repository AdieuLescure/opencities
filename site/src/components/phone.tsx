"use client";
import { useEffect, useRef, useState } from "react";
import type { Table } from "opencities/engine";
import { useText } from "./text";

/** A web page on the screen of the phone that somebody holds at a table. The engine draws the phone and the hands, and says where the screen is. */
export function Phone({ table, page, onClose }: { table: Table; page: { name: string; url: string }; onClose: () => void }) {
  const { t } = useText(), [shown, setShown] = useState(() => table.shown()), [loaded, setLoaded] = useState(false), frame = useRef<HTMLIFrameElement>(null), leaving = useRef(false), done = useRef(onClose);
  done.current = onClose;
  const put = () => { leaving.current = true; table.sit(false); frame.current?.blur(); setShown((was) => ({ ...was, up: false })); }, putNow = useRef(put);
  putNow.current = put;
  useEffect(() => {
    const look = setInterval(() => {
      const next = table.shown();
      if (leaving.current && next.away) { clearInterval(look); done.current(); return; }
      setShown((was) => (was.up === next.up && (!next.up || (["x", "y", "width", "height"] as const).every((k) => Math.abs(was.rect[k] - next.rect[k]) < 0.25)) ? was : next));
    }, 60);
    // Keys only get here while the page on the phone doesn't have them.
    const down = (e: KeyboardEvent) => { if ((e.code === "Escape" || e.code === "KeyJ") && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); putNow.current(); } };
    addEventListener("keydown", down, true);
    return () => { clearInterval(look); removeEventListener("keydown", down, true); };
  }, [table]);
  // The keys belong to the page as soon as it is there, without a click.
  useEffect(() => { if (shown.up && loaded) frame.current?.focus({ preventScroll: true }); }, [shown.up, loaded]);
  const { x, y, width, height } = shown.rect, there = shown.up && loaded;
  return <div className="absolute inset-0 z-30" onPointerUp={() => { if (shown.up) frame.current?.focus({ preventScroll: true }); }}>
    {/* It starts to load while they sit down, at the size of a phone, and moves onto the screen when the phone is still. */}
    <iframe ref={frame} src={page.url} title={page.name} allow="autoplay; gamepad" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals" onLoad={() => setLoaded(true)} tabIndex={shown.up ? 0 : -1}
      className={`absolute block border-0 bg-[#10131a] transition-opacity duration-300 ${there ? "opacity-100" : "pointer-events-none opacity-0"}`} style={shown.up ? { left: x, top: y, width, height, borderRadius: width * 0.016 } : { left: "12%", top: "8%", width: "76vw", height: "42.75vw" }} />
    {shown.up && !loaded && <p role="status" className="pointer-events-none absolute grid place-items-center text-[15px] text-white/80" style={{ left: x, top: y, width, height }}>{t("foyer.wait", { name: page.name })}</p>}
    {!leaving.current && <button type="button" onClick={(e) => { e.stopPropagation(); put(); }} onPointerUp={(e) => e.stopPropagation()} className="absolute top-2 left-3 z-10 min-h-9 rounded-lg bg-black/75 px-4 text-[14px] font-medium text-white pointer-coarse:min-h-11">{t("foyer.put")}</button>}
  </div>;
}
