"use client";
import Link from "next/link";
import { REPO } from "@/lib/brand";
import { useText } from "./text";

type Props = { /** The certificate's address after /contributors/. */ path: string; /** The place whose picture the certificate shows. */ picture?: string | null; /** The pull request it is for. */ number?: number; /** Says more than "Certificate", such as the name of a place. */ label?: string };

/** A small certificate to open and share. Its stub is the pull request on GitHub, so one piece of work is one thing to press. */
export function Ticket({ path, picture, number, label }: Props) {
  const { t } = useText();
  return (
    <span className="group/ticket inline-flex max-w-full shrink-0 items-stretch overflow-hidden rounded-lg border border-[#d9b465] bg-[#faf7f0] text-base font-semibold text-[#16140f] transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-8px_rgb(0_0_0/.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <Link href={`/contributors/${path}`} aria-label={`${label ?? t("people.share")}${number ? ` #${number}` : ""}`} className="relative isolate flex min-h-11 min-w-0 items-center gap-2 ps-2.5 pe-16 hover:bg-[#f3c56b]/25">
        {/* The gold seal, and the place in 3D that melts into the paper, as on the certificate itself. */}
        <svg viewBox="0 0 24 24" className="size-6 shrink-0 transition-transform duration-500 group-hover/ticket:rotate-[30deg] motion-reduce:transition-none" aria-hidden><path fill="#e3a93c" d="M12 1l2.4 2.1 3.1-.6 1 3 3 1-.6 3.1L23 12l-2.1 2.4.6 3.1-3 1-1 3-3.1-.6L12 23l-2.4-2.1-3.1.6-1-3-3-1 .6-3.1L1 12l2.1-2.4-.6-3.1 3-1 1-3 3.1.6z" /><path d="M8 12.2l2.7 2.7L16 9.5" fill="none" stroke="#16140f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span className="truncate">{label ?? t("people.certificate")}</span>
        <span aria-hidden className="absolute inset-y-0 end-0 -z-10 w-20 bg-[#f3e3bd] [mask-image:linear-gradient(to_right,transparent,#000_75%)] rtl:[mask-image:linear-gradient(to_left,transparent,#000_75%)]">{picture && <img src={`/places/${picture}/preview-small.webp`} alt="" loading="lazy" className="size-full object-cover" />}</span>
      </Link>
      {number && <a href={`${REPO}/pull/${number}`} target="_blank" rel="noopener noreferrer" aria-label={`GitHub #${number}`} className="flex min-h-11 items-center gap-1.5 border-s-2 border-dashed border-[#d9b465] px-2.5 tabular-nums hover:bg-[#f3c56b]/25">
        <svg viewBox="0 0 16 16" className="size-4 shrink-0" fill="currentColor" aria-hidden><path d="M5 3.25a2.25 2.25 0 1 0-3 2.12v5.26a2.25 2.25 0 1 0 1.5 0V5.37A2.25 2.25 0 0 0 5 3.25Zm9 9.5a2.25 2.25 0 0 0-1.5-2.12V6.5A3.5 3.5 0 0 0 9 3h-.19l.97-.97L8.72.97 5.94 3.75l2.78 2.78 1.06-1.06L8.81 4.5H9a2 2 0 0 1 2 2v4.13a2.25 2.25 0 1 0 3 2.12Z" /></svg>{number}
      </a>}
    </span>
  );
}
