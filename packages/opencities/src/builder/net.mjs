// Polite requests to free public services: retried with a pause, and kept on disk so a second run asks for nothing.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

export const AGENT = "3d-city-builder/0.1";
export const cacheDir = process.env.OPENCITIES_CACHE ?? join(process.cwd(), ".cache");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** For commands that read something again: answers kept longer than this, in milliseconds, are asked for anew. */
export const RECENT = 12 * 3600 * 1000;

const noted = new Set();
/** With `OPENCITIES_SOURCES=<file>`, writes down each answer a command used, once: what was asked, when, and a checksum. `sources-list.mjs` makes a list of them. */
function note(file, bytes, { url, body, range }) {
  const to = process.env.OPENCITIES_SOURCES;
  if (!to || noted.has(file)) return;
  noted.add(file);
  appendFileSync(to, `${JSON.stringify({ url, ...(body && { body }), ...(range && { range }), read: (existsSync(file) ? statSync(file).mtime : new Date()).toISOString(), bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), kept: basename(file) })}\n`);
}

/** `range` is [first byte, how many], for a piece of a very large file. `whole` says whether an answer is complete, for a server that cuts files off: any other is asked for again and never kept. `headers` is called before each request, for a server that wants a pass.
 *  @param {string} url
 *  @param {{ body?: string, type?: string, tries?: number, timeout?: number, maxAge?: number, range?: number[], headers?: Function, whole?: Function }} [options] */
export async function getBytes(url, { body, type = "application/x-www-form-urlencoded", tries = 4, timeout = 200_000, maxAge = Infinity, range, headers, whole } = {}) {
  const file = join(cacheDir, createHash("sha256").update(url + (body ?? "") + (range ? ` ${range}` : "")).digest("hex").slice(0, 32));
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < maxAge) { const bytes = readFileSync(file); note(file, bytes, { url, body, range }); return bytes; }
  let last, asked = 0;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { method: body ? "POST" : "GET", body, headers: { "User-Agent": AGENT, ...(await headers?.()), ...(body && { "Content-Type": type }), ...(range && { Range: `bytes=${range[0]}-${range[0] + range[1] - 1}` }) }, signal: AbortSignal.timeout(timeout) });
      // Without this, a server that ignores the range would send the whole file.
      if (range && r.ok && r.status !== 206) { await r.body?.cancel(); throw new Error(`${new URL(url).host} can't send part of a file`); }
      if (r.ok) {
        const bytes = Buffer.from(await r.arrayBuffer());
        if (whole && !whole(bytes)) throw new Error(`${new URL(url).host} sent only part of a file`);
        // The query service reports some failures inside a normal answer, so those are never kept.
        if (!(body && /"remark": "runtime error/.test(bytes.subarray(-400).toString()))) { mkdirSync(cacheDir, { recursive: true }); writeFileSync(file, bytes); }
        note(file, bytes, { url, body, range });
        return bytes;
      }
      last = new Error(`${new URL(url).host} answered ${r.status}`);
      if (r.status !== 429 && r.status < 500) break;
      // Some services say how long to stay away. Asking sooner only starts the wait again.
      asked = Math.min(90, Number(r.headers.get("retry-after")) || 0) * 1000;
    } catch (e) { last = e; }
    if (i + 1 < tries) await wait(Math.max(4000 * (i + 1), asked && asked + 1000));
  }
  throw last;
}
export const getJson = async (url, options) => JSON.parse((await getBytes(url, options)).toString("utf8"));

const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const BOX = /\((-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\)/g;
/** The same question about each quarter of its box, or nothing where it has no box of its own. A busy server turns a large question down and still answers small ones. */
export function quartersOf(query) {
  const boxes = new Set([...query.matchAll(BOX)].map((m) => m[0]));
  if (boxes.size !== 1 || !/^\[out:json\]/.test(query)) return null;
  const [s, w, n, e] = [...query.matchAll(BOX)][0].slice(1).map(Number), y = +((s + n) / 2).toFixed(5), x = +((w + e) / 2).toFixed(5);
  return [[s, w, y, x], [s, x, y, e], [y, w, n, x], [y, x, n, e]].map((b) => query.replace(BOX, `(${b.map((v) => v.toFixed(5)).join(",")})`).replace(/\[timeout:\d+\]/, "[timeout:60]").replace(/\[maxsize:\d+\]/, "[maxsize:268435456]"));
}
/** Answers about parts of an area as one. What crosses two parts is in both. */
export const together = (answers) => [...new Map(answers.flat().map((e) => [`${e.type}${e.id}`, e])).values()];

/** Asks OpenStreetMap's query service, moving to a second server if the first is busy, and waiting longer each time both are.
 *  @param {string} query
 *  @param {{ rounds?: number, maxAge?: number }} [options] */
export async function overpass(query, options) { return aligned(saved ? saved(query) : await ask(query, options)); }

let saved = null, move = null;
/** The open map can lie beside what a laser scan saw. After `moveWith`, everything read from it moves onto the scan, as `aligned.mjs` worked out. */
export const moveWith = (how) => { move = how; };
export const aligned = (elements) => (move ? move(elements) : elements);
/** Answers every question from a file that `osm-pack.mjs` saved, instead of the free service. */
export const answerFrom = (answers) => { saved = answers; };

/** @param {string} query
 *  @param {{ rounds?: number, maxAge?: number, split?: number }} [options] */
async function ask(query, { rounds = 6, maxAge, split = 2 } = {}) {
  const body = new URLSearchParams({ data: query }).toString(), quarters = split > 0 ? quartersOf(query) : null;
  let last;
  for (let round = 0; round < rounds; round++) {
    if (round) {
      if (quarters) {
        const answers = [];
        // One after the other, as the free service asks.
        for (const q of quarters) answers.push(await ask(q, { rounds, maxAge, split: split - 1 }));
        return together(answers);
      }
      const pause = Math.min(240, (split < 2 ? 12 : 30) * 2 ** (round - 1));
      console.log(`The free map service is busy. Trying again in ${pause} seconds...`);
      await wait(pause * 1000);
    }
    for (const server of SERVERS) {
      try {
        const answer = await getJson(server, { body, tries: split < 2 ? 1 : 2, maxAge });
        if (/runtime error/i.test(answer.remark ?? "")) throw new Error(answer.remark);
        return answer.elements;
      } catch (e) { last = e; }
    }
  }
  throw new Error(`OpenStreetMap's query service is busy (${last.message}). Try again in a few minutes.`);
}
