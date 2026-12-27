import { timingSafeEqual } from "node:crypto";
import { desk, round } from "@/lib/wish-desk";

export const maxDuration = 120;
/** Once a day, so that old addresses are deleted even when nobody visits. Most rounds start from the list of wanted cities instead. Vercel calls this with a secret that nobody else knows. */
export async function GET(request: Request) {
  const d = desk(), secret = process.env.CRON_SECRET, given = Buffer.from(request.headers.get("Authorization") ?? ""), right = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== right.length || !timingSafeEqual(given, right)) return new Response(null, { status: 401 });
  return d ? Response.json(await round(d)) : new Response(null, { status: 503 });
}
