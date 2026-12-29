import { certificate } from "@/lib/certificate";
import { findCertificate } from "@/lib/contributors";
import { postcardOf, readCardPath, subjectOf } from "@/lib/postcard";

// Drawn the first time someone asks for it, then kept.
export const dynamic = "force-static";
export const revalidate = 3600;
export const generateStaticParams = () => [];

export async function GET(_: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const file = (await params).file.join("/"), json = file.endsWith(".json"), card = json ? null : readCardPath(file), work = json ? await findCertificate(file.slice(0, -5)) : card ? await findCertificate(card.path) : undefined;
  // Failing isn't kept, so the picture is there as soon as the certificate is.
  if (work === "soon") throw new Error(`${file} has to wait until GitHub answers`);
  if (!work) return new Response("There is no certificate here.", { status: 404 });
  // What site/scripts/postcard.mjs needs to take a postcard that matches the words: the headline, and what it should show.
  if (json) return Response.json({ title: work.title, made: work.made, picture: work.picture, shows: work.shows ?? null, subject: subjectOf(work.shows) });
  // An address without a version is today's card, as before. One with a version shows that postcard, whose files never change,
  // or today's card when it is gone or the words changed since. Nothing redirects, so no address can lead in a circle.
  // When storage fails, it asks once more, and then draws today's card rather than show no picture. That may be kept for up to an hour.
  const drawn = async () => { const postcard = card!.version ? await postcardOf(work, card!.version, true) : null; return certificate(work, postcard, true); };
  const jpg = await drawn().catch(drawn).catch((e) => { console.warn(`Postcard ${file}: ${(e as Error).message}`); return certificate(work); });
  return new Response(new Uint8Array(jpg), { headers: { "Content-Type": "image/jpeg" } });
}
