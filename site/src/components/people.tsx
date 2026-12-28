"use client";
import Link from "next/link";
import { Footer, Header } from "./header";
import { T } from "./text";

export const TABS = [["leaders", "/contributors/leaderboard"], ["open.tab", "/contributors/open"], ["with.tab", "/contributors/build"]] as const;
export type Tab = (typeof TABS)[number][1];

/** The contributors page around its tabs. Each has an address of its own, so it can be shared. With `onTab`, they change in the page, so they share one globe. */
export function People({ tab, onTab, stage, children }: { tab?: Tab; onTab?: (tab: Tab) => void; /** Fills one half of a wide screen, or the top of a small one, and stays there while the page scrolls. */ stage?: React.ReactNode; children: React.ReactNode }) {
  const page = (
      <main className={`mx-auto grid grid-cols-[minmax(0,1fr)] w-full min-w-0 max-w-3xl content-start gap-6 px-5 text-lg ${stage ? "py-7 min-[900px]:py-9" : "py-10 sm:py-14"}`}>
        <h1 className="text-[clamp(2.75rem,6vw,4.25rem)] leading-none"><T k="contributors" /></h1>
        <p className="text-xl"><T k="people.thanks" links={{ a: "/contribute" }} /></p>
        <div>
          <nav className="flex gap-6 overflow-x-auto border-b border-line max-sm:gap-4">
            {TABS.map(([k, href]) => <Link key={href} href={href} scroll={false} onClick={onTab && ((e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onTab(href); })} aria-current={href === tab ? "page" : undefined} className={`flex min-h-12 shrink-0 items-center border-b-3 text-xl font-semibold max-sm:text-lg ${href === tab ? "border-[#f3c56b]" : "border-transparent text-muted hover:border-line"}`}><T k={k} /></Link>)}
          </nav>
          {children}
        </div>
        <Footer />
      </main>
  );
  return (
    <>
      {stage ? <div className="z-20 min-[900px]:sticky min-[900px]:top-0"><Header /></div> : <Header />}
      {stage ? <div className="min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"><div className="sticky top-0 z-10 h-[44svh] max-h-[25rem] overflow-hidden bg-[#03070c] text-white min-[900px]:top-16 min-[900px]:h-[calc(100svh-4rem)] min-[900px]:max-h-none">{stage}</div>{page}</div> : page}
    </>
  );
}
