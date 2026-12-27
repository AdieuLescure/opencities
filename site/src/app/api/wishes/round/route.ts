import { timingSafeEqual } from "node:crypto";
import { pathOf } from "@/lib/language";
import { arrived, desk } from "@/lib/wish-desk";
import { clean, tell } from "@/lib/wishes";

export const maxDuration = 120;
/** Every hour: writes to everybody whose city went live, and deletes what is too old. Vercel calls it with a secret that nobody else knows. */
export async function GET(request: Request) {
  const d = desk(), secret = process.env.CRON_SECRET, given = Buffer.from(request.headers.get("Authorization") ?? ""), right = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== right.length || !timingSafeEqual(given, right)) return new Response(null, { status: 401 });
  if (!d) return new Response(null, { status: 503 });
  const here = await arrived(), up = async (path: string) => { try { return (await fetch(d.site + path, { cache: "no-store", signal: AbortSignal.timeout(10_000) })).ok; } catch { return false; } };
  const sent = await tell(d, async (city) => {
    const place = here[city];
    // Only when its page and its map answer, so nobody lands on a broken one. The link starts them on its streets.
    if (!place || !(await up(pathOf(place.id))) || !(await up(`/places/${place.id}/place.json`))) return null;
    return `${d.site}${pathOf(place.id)}?at=${place.at.map((n) => n.toFixed(6)).join(",")},0,0`;
  });
  return Response.json({ sent, deleted: await clean(d) });
}
