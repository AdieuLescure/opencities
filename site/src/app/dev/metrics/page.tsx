import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { Down, GroundView, Other, PulseView, Read } from "@/components/dev";
import { T } from "@/components/text";
import { ground, pulse } from "@/lib/dev";

// The project's metrics, for anyone curious. Nothing links here, and search engines are asked to leave it alone.
export const metadata: Metadata = { title: "Metrics", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Metrics() {
  const [map, p] = await Promise.all([ground(), pulse().catch((e: Error) => (console.warn(`/dev/metrics: ${e.message}`), null))]);
  return (
    <>
      <Header />
      <main className="mx-auto grid w-full max-w-5xl gap-8 px-5 py-10 text-lg">
        <div className="grid gap-4">
          <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-none"><T k="dev.metrics" /></h1>
          <p className="max-w-3xl"><T k="dev.metrics.about" /></p>
          <Other to="queue" />
        </div>
        {p ? <><Read at={p.at} /><PulseView pulse={p.pulse} at={p.at} /></> : <Down k="dev.down" />}
        <GroundView ground={map.ground} days={map.days} />
        <p className="text-base text-muted"><T k="dev.soon" /></p>
        <Footer />
      </main>
    </>
  );
}
