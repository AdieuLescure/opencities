import type { Metadata } from "next";
import { Footer, Header } from "@/components/header";
import { Coverage, Heroes, Landing, Realism, Speed, Switch } from "@/components/dashboard";
import { Down, Other, Read } from "@/components/dev";
import { T } from "@/components/text";
import { windowOf } from "@/lib/dashboard";
import { dashboard, pulse } from "@/lib/dev";

// The project's key numbers, for anyone curious: how much of the world is built, how fast it opens and how real it looks.
// Nothing links here, and search engines are asked to leave it alone. The window is in the address (?w=7d), and every window comes from the same shared answer.
export const metadata: Metadata = { title: "Metrics", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Metrics({ searchParams }: { searchParams: Promise<{ w?: string | string[] }> }) {
  const w = windowOf((await searchParams).w);
  const [d, p] = await Promise.all([dashboard(), pulse().catch((e: Error) => (console.warn(`/dev/metrics: ${e.message}`), null))]);
  return (
    <>
      <Header />
      <main className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-10 text-lg">
        <div className="grid gap-4">
          <h1 className="text-[clamp(2.25rem,5vw,3.5rem)] leading-none"><T k="dev.metrics" /></h1>
          <p className="max-w-3xl"><T k="dev.metrics.about" /></p>
          <Other to="queue" />
          <Switch w={w} />
        </div>
        <Heroes d={d} w={w} />
        <Coverage d={d} w={w} />
        <Speed d={d} />
        <Realism d={d} w={w} />
        {p ? <div className="grid gap-2"><Landing p={p} w={w} since={d.coverage.since} /><Read at={p.at} /></div> : <Down k="dev.down" />}
        <Footer />
      </main>
    </>
  );
}
