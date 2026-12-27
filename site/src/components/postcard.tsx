"use client";
import { type FormEvent, useState } from "react";
import type { Listed } from "@/lib/brand";
import { newPlaces } from "@/lib/week";
import { useText } from "./text";

/** Whether this site sends a weekly postcard. Off in forks and local copies. */
const POSTCARD = process.env.NEXT_PUBLIC_POSTCARD === "1";
/** A small postcard from the newest place, with one field: an email address. Its stamp gets a postmark when it is on its way. */
export function Postcard({ places }: { places: Listed[] }) {
  const { t, language } = useText(), [email, setEmail] = useState(""), [state, setState] = useState<"ask" | "busy" | "sent" | "wrong" | "failed">("ask");
  if (!POSTCARD) return null;
  const pictured = places.filter((p) => p.picture), newest = newPlaces(pictured, Date.now())[0] ?? pictured[0];
  if (!newest) return null;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setState("busy");
    const r = await fetch("/api/wishes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, city: "weekly", language }) }).catch(() => null);
    setState(r?.ok ? "sent" : r?.status === 400 ? "wrong" : "failed");
  };
  const wrong = state === "wrong" || state === "failed", day = new Intl.DateTimeFormat(language, { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <form onSubmit={send} className="postcard ph-no-capture relative grid gap-3 rounded-lg border border-[#e2d5b8] bg-[#fdf8ec] p-3.5 text-[#1c1a15] shadow-sm">
      <div className="flex items-start gap-3">
        <p role="status" className="min-w-0 flex-1 pt-1 text-lg leading-snug font-semibold">{t(state === "sent" ? "wish.sent" : wrong ? `wish.${state}` : "post.text")}</p>
        <span className="relative shrink-0" suppressHydrationWarning>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="stamp block"><img src={`/places/${newest.id}/preview-small.webp`} alt="" loading="lazy" className="h-14 w-18 object-cover" /></span>
          {state === "sent" && <svg viewBox="0 0 100 60" className="postmark absolute -start-3 -bottom-4 w-24 text-[#b3261e]" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden><circle cx="30" cy="30" r="25" /><circle cx="30" cy="30" r="18" strokeWidth="1.500" /><path d="M58 20q8-6 16 0t16 0M58 30q8-6 16 0t16 0M58 40q8-6 16 0t16 0" /><text x="30" y="33.500" textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor" stroke="none">{day.format(new Date())}</text></svg>}
        </span>
      </div>
      {state !== "sent" && (
        <div className="flex gap-2">
          <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); if (wrong) setState("ask"); }} placeholder={t("wish.email")} aria-label={t("wish.email")} className="min-h-11 w-full min-w-0 rounded-lg border border-[#cdbd97] bg-white px-3 text-base placeholder:text-[#6b6453]" />
          <button disabled={state === "busy"} className="min-h-11 shrink-0 rounded-lg bg-[#b3261e] px-4 font-semibold text-white hover:brightness-110 disabled:opacity-60">{t("post.send")}</button>
        </div>
      )}
    </form>
  );
}
