import { certificate } from "@/lib/certificate";
import { findCertificate } from "@/lib/contributors";
import { cardPath, postcardOf, readCardPath } from "@/lib/postcard";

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
  if (json) return Response.json({ title: work.title, made: work.made, picture: work.picture, shows: work.shows ?? null });
  const postcard = await postcardOf(work.path, work.title), wanted = cardPath(work.path, postcard);
  // An address with an older postcard, or none, leads to the card as it is now.
  if (card!.version !== (postcard?.version ?? null)) return new Response(null, { status: 308, headers: { Location: `/certificates/${wanted}` } });
  return new Response(new Uint8Array(await certificate(work, postcard)), { headers: { "Content-Type": "image/jpeg" } });
}
