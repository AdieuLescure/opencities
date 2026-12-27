"use client";
import { type FormEvent, useState } from "react";
import type { Listed } from "@/lib/brand";
import { newPlaces } from "@/lib/week";
import { useText } from "./text";

/** Whether this site offers OpenCities Weekly. Off in forks and local copies. */
const OFFERED = process.env.NEXT_PUBLIC_WEEKLY === "1";
/** Signing up for OpenCities Weekly: a small picture of the newest place, and one field for an email address. */
export function Weekly({ places }: { places: Listed[] }) {
  const { t, language } = useText(), [email, setEmail] = useState(""), [state, setState] = useState<"ask" | "busy" | "sent" | "wrong" | "failed">("ask");
  if (!OFFERED) return null;
  const pictured = places.filter((p) => p.picture), newest = newPlaces(pictured, Date.now())[0] ?? pictured[0];
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setState("busy");
    const r = await fetch("/api/wishes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, city: "weekly", language }) }).catch(() => null);
    setState(r?.ok ? "sent" : r?.status === 400 ? "wrong" : "failed");
  };
  const wrong = state === "wrong" || state === "failed";
  return (
    <form onSubmit={send} className="weekly ph-no-capture grid gap-3 rounded-lg bg-[#fdf0df] p-3.5 text-[#14202b]">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-snug font-semibold">OpenCities Weekly</h2>
          <p role="status" className="text-[15px] leading-snug">{t(state === "sent" ? "wish.sent" : wrong ? `wish.${state}` : "week.text")}</p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {newest && <img suppressHydrationWarning src={`/places/${newest.id}/preview-small.webp`} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-lg object-cover" />}
      </div>
      {state !== "sent" && (
        <div className="flex gap-2">
          <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); if (wrong) setState("ask"); }} placeholder={t("wish.email")} aria-label={t("wish.email")} className="min-h-11 w-full min-w-0 rounded-lg border border-[#dcc7a6] bg-white px-3 text-base placeholder:text-[#5b6672]" />
          <button disabled={state === "busy"} className="min-h-11 shrink-0 rounded-lg bg-[#0059d1] px-4 font-semibold text-white hover:brightness-110 disabled:opacity-60">{t("week.send")}</button>
        </div>
      )}
    </form>
  );
}
