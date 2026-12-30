"use client";
import { useEffect, useRef } from "react";

/** How often the numbers change, in milliseconds. */
const EVERY = 500;

/** The pictures a second and the longest wait between two of them, small in a corner. It writes to the page by itself, so that counting costs next to nothing. */
export function Frames() {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let id = 0, from = 0, last = 0, count = 0, longest = 0;
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      if (!from || now - last > 2000) { from = last = now; count = longest = 0; return; }
      count++;
      longest = Math.max(longest, now - last);
      last = now;
      if (now - from < EVERY) return;
      if (box.current) box.current.textContent = `${Math.round((count * 1000) / (now - from))} fps · ${Math.round(longest)} ms`;
      from = now;
      count = longest = 0;
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return <span ref={box} aria-hidden className="pointer-events-none absolute top-0 right-0 z-40 rounded-bl bg-black/60 px-1.5 text-[11px] leading-[14px] tabular-nums text-white" />;
}
