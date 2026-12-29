import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { NAME } from "./brand";
import type { Certificate } from "./contributors";
import { bandOf, creditOf, type Postcard } from "./postcard";
import { sizeOf } from "./pull";

/** The size that LinkedIn, X and others show in full. Drawn at twice this. */
export const SIZE = { width: 1200, height: 630 }, EDGE = 56, LOGO = 68;
const FACE = 80, CREDIT = 10.5;
/** Where the picture starts and where it is in full view. Between them it melts into the paper. */
const START = 600, FULL = 820, SKIP = 140;
/** One color for all the words. */
export const PAPER = "#faf7f0", INK = "#16140f";
export const u = (n: number) => n * 2;
/** Files listed for the certificates in next.config.ts. Without the comment inside, the build would pack the whole project with them. */
export const file = (...path: string[]) => readFile(join(/*turbopackIgnore: true*/ process.cwd(), ...path));
const url = (data: Buffer | string, type: string) => `data:image/${type};base64,${Buffer.from(data).toString("base64")}`;

/** The picture on the right, melting into the paper on its left. A place's opening view is twice as wide as the room for it, so it is cut. A postcard is taken to fit that room exactly, so nothing of it is cut. */
async function melt(from: Buffer, cut = true) {
  const width = u(SIZE.width - START), height = u(SIZE.height), end = u(FULL - START), paper = [0xfa, 0xf7, 0xf0];
  const sized = cut ? sharp(from, { limitInputPixels: 2e7 }).resize(u(SIZE.width), height, { kernel: "lanczos3" }).extract({ left: u(SKIP), top: 0, width, height }) : sharp(from, { limitInputPixels: 2e7 }).resize(width, height, { fit: "cover", kernel: "lanczos3" });
  const pixels = await sized.removeAlpha().raw().toBuffer();
  let grain = 7;
  for (let x = 0; x < end; x++) {
    const t = x / end, keep = t * t * t * (t * (t * 6 - 15) + 10);
    for (let y = 0; y < height; y++) {
      // A trace of grain, so the fade doesn't show as stripes.
      grain = (grain * 16807) % 2147483647;
      const at = (y * width + x) * 3;
      for (const k of [0, 1, 2]) pixels[at + k] = Math.floor(paper[k] + (pixels[at + k] - paper[k]) * keep + grain / 2147483647);
    }
  }
  return { input: pixels, raw: { width, height, channels: 3 as const }, left: u(START), top: 0 };
}

/** The place in 3D, on the right, for a badge. */
export async function picture({ picture: p }: Pick<Certificate, "picture">) {
  return p ? melt(await file("public/places", p, "preview.jpg")) : null;
}

/** The map on the card and its credit, which the data licence requires wherever the map is shown: the postcard with the credit that the map showed when it was taken, else the place's opening view with the place's credit.
 * Each source keeps its name as it wrote it. Without a readable place.json, the credit is OpenCities and OpenStreetMap alone, which every place uses. Null for the logo. */
async function mapOf(work: Certificate, card: Loaded | null) {
  // A picture that can't be read gets today's card, not a broken one.
  if (card) try { return { art: await melt(card.shot, false), band: bandOf(card.credit) }; } catch (e) { console.warn(`Postcard ${work.path}.${card.version} can't be read: ${(e as Error).message}`); }
  if (!work.picture) return null;
  const [view, credit] = await Promise.all([file("public/places", work.picture, "preview.jpg"), placeCredit(work.picture)]);
  return { art: await melt(view), band: bandOf(credit) };
}
/** The place's credit, or null when its place.json can't be read, isn't JSON or lists its sources wrongly. */
async function placeCredit(picture: string) {
  try {
    const sources = JSON.parse((await file("public/places", picture, "place.json")).toString("utf8"))?.sources ?? [];
    if (!Array.isArray(sources) || !sources.every((s) => typeof s?.name === "string" && (s.license === undefined || typeof s.license === "string"))) throw new Error("its sources aren't a list of names");
    return creditOf(sources);
  } catch (e) { console.warn(`No credit for ${picture}: ${(e as Error).message}`); return null; }
}

/** Their GitHub picture, or nothing when GitHub doesn't answer. */
async function face(user: string) {
  try {
    const r = await fetch(`https://github.com/${user}.png?size=160`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return url(await sharp(Buffer.from(await r.arrayBuffer())).resize(u(FACE), u(FACE)).png().toBuffer(), "png");
  } catch (e) { console.warn(`No GitHub picture for ${user}: ${(e as Error).message}`); return null; }
}

const fonts = () => Promise.all([file("assets/GeistSerif-Regular.ttf"), ...["Regular", "SemiBold"].map((f) => file("..", `node_modules/geist/dist/fonts/geist-sans/Geist-${f}.ttf`))]).then(([serif, sans, bold]) => [{ name: "Serif", data: serif, weight: 400 as const }, { name: "Sans", data: sans, weight: 400 as const }, { name: "Sans", data: bold, weight: 600 as const }]);
/** Letters that Geist lacks, for credits that name a source in its own script. Each is read only when a credit needs it. */
const SCRIPTS: [RegExp, string][] = [[/[\u0370-\u052f]/, "noto-serif/400Regular/NotoSerif"], [/[\u3040-\u30ff]/, "noto-serif-jp/400Regular/NotoSerifJP"], [/[\uac00-\ud7af]/, "noto-serif-kr/400Regular/NotoSerifKR"], [/[\u4e00-\u9fff]/, "noto-serif-sc/400Regular/NotoSerifSC"], [/[\u0590-\u05ff]/, "noto-serif-hebrew/400Regular/NotoSerifHebrew"], [/[\u0600-\u06ff]/, "noto-naskh-arabic/400Regular/NotoNaskhArabic"], [/[\u0900-\u097f]/, "noto-serif-devanagari/400Regular/NotoSerifDevanagari"], [/[\u0e00-\u0e7f]/, "noto-serif-thai/400Regular/NotoSerifThai"]];
export const scriptsOf = (text: string) => SCRIPTS.filter(([letters]) => letters.test(text)).map(([, font]) => font);
const more = (text: string): Promise<{ name: string; data: Buffer; weight: 400 }[]> => Promise.all(scriptsOf(text).map((f) => file("..", `node_modules/@expo-google-fonts/${f}_400Regular.ttf`).then((data) => ({ name: f.split("/").at(-1)!, data, weight: 400 as const }))));


/** A postcard with its picture, as `loadPostcard` gives it. */
type Loaded = Postcard & { shot: Buffer };

/** The credit's band: as wide as the picture, and meant to cover at most a third of the card. Its letters shrink for a long credit, to no less than BAND.least,
 * and a word longer than a line breaks. The guess of its height errs high: wide letters, and a line that wraps early. A credit that is longer still, or wraps worse, makes the band taller,
 * over the picture, and is never cut: the notice and the longest credit a postcard may have, with every letter a square wide and every line half empty, stay under 550 of the card's 630 points. */
const BAND = { room: SIZE.width - START - 20, most: SIZE.height / 3, least: 7 };
export function bandSize(text: string) {
  const wide = [...text].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.62), 0);
  const tall = (size: number) => Math.ceil((wide * size) / (BAND.room * 0.8)) * size * 1.4 + 8;
  let size = CREDIT;
  while (size > BAND.least && tall(size) > BAND.most) size -= 0.5;
  return { size, tall: tall(size) };
}

/** The certificate as JPEG, which every site accepts and loads quickly. With a postcard, it shows that instead of the place's opening view.
 * When drawing fails, it draws again without the letters of other scripts, and at worst without the credit, rather than show no picture. */
export async function certificate(work: Certificate, card: Loaded | null = null): Promise<Buffer> {
  const [map, avatar, logo, own] = await Promise.all([mapOf(work, card), face(work.user), file("public/brand/logo-large.webp").then((b) => sharp(b).resize(860, 860).png().toBuffer()).then((b) => url(b, "png")), fonts()]);
  const extra = map ? await more(map.band).catch((e) => { console.warn(`No letters for ${work.path}'s credit: ${(e as Error).message}`); return []; }) : [];
  const tries = [{ band: true, extra }, ...(extra.length ? [{ band: true, extra: [] }] : []), ...(map ? [{ band: false, extra: [] }] : [])];
  for (const [i, how] of tries.entries()) {
    try { return await draw(work, map, avatar, logo, [...own, ...how.extra], how.band); } catch (e) { if (i === tries.length - 1) throw e; console.warn(`Drawing ${work.path} again${how.extra.length ? " without other scripts" : " without its credit"}: ${(e as Error).message}`); }
  }
  throw new Error("nothing to draw");
}

async function draw(work: Certificate, map: Awaited<ReturnType<typeof mapOf>>, avatar: string | null, logo: string, type: { name: string; data: Buffer; weight: 400 | 600 }[], band: boolean) {
  const art = map?.art, size = sizeOf(work.user, work.title.slice(work.user.length + 1)), letters = map && bandSize(map.band);
  const scripts = type.filter((t) => t.name !== "Serif" && t.name !== "Sans").map((t) => t.name);
  const drawn = new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative", width: "100%", height: "100%", padding: u(EDGE), color: INK, fontFamily: "Sans", fontSize: u(24) }}>
      {/* eslint-disable @next/next/no-img-element */}
      <div style={{ display: "flex", alignItems: "center", fontSize: u(36), fontWeight: 600, letterSpacing: "-0.02em" }}><img src={logo} alt="" width={u(LOGO)} height={u(LOGO)} style={{ marginRight: u(14) }} />{NAME}</div>
      <div style={{ display: "flex", flexDirection: "column", width: u(640) }}>
        {/* The name is a little larger than the rest, on a line of its own. */}
        <div style={{ display: "flex", flexDirection: "column", fontFamily: "Serif", fontSize: u(size), lineHeight: 1, letterSpacing: "-0.025em" }}>
          <div style={{ display: "flex", fontSize: u(Math.min(size * 1.22, 1320 / work.user.length)), whiteSpace: "nowrap" }}>{work.user}</div>
          <div style={{ display: "flex" }}>{work.title.slice(work.user.length + 1)}</div>
        </div>
        <div style={{ display: "flex", lineHeight: 1.35, marginTop: u(24), maxWidth: u(550), textWrap: "balance" }}>{work.made}</div>
      </div>
      <div style={{ display: "flex", fontSize: u(20) }}>opencities.dev</div>
      {!art && <img src={logo} alt="" width={u(360)} height={u(360)} style={{ position: "absolute", left: u(675), top: u(135) }} />}
      {/* The credit in full, as the map shows it in its corner, readable when the card is shown at half its size. */}
      {map && letters && band && <div style={{ display: "flex", position: "absolute", right: 0, bottom: 0, maxWidth: u(SIZE.width - START), padding: `${u(4)}px ${u(10)}px`, background: "rgba(10,10,10,.62)", color: "#fff", fontFamily: ["Sans", ...scripts].join(", "), fontSize: u(letters.size), lineHeight: 1.4, fontWeight: 400, wordBreak: "break-word", borderTopLeftRadius: u(6) }}>{map.band}</div>}
      <div style={{ display: "flex", position: "absolute", right: u(EDGE), top: u(EDGE) }}>
        {avatar ? <img src={avatar} alt="" width={u(FACE)} height={u(FACE)} style={{ borderRadius: u(FACE / 2), boxShadow: `0 0 0 ${u(4)}px ${PAPER}` }} /> : <div style={{ display: "flex", width: u(FACE), height: u(FACE), borderRadius: u(FACE / 2), background: PAPER, alignItems: "center", justifyContent: "center", fontSize: u(28) }}>{work.user[0].toUpperCase()}</div>}
      </div>
    </div>,
    { width: u(SIZE.width), height: u(SIZE.height), fonts: type },
  );
  return sharp({ create: { width: u(SIZE.width), height: u(SIZE.height), channels: 3, background: PAPER } }).composite([...(art ? [art] : []), { input: Buffer.from(await drawn.arrayBuffer()) }]).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" }).toBuffer();
}
