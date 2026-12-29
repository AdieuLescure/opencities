import { groundOf } from "./metrics.ts";

// The three numbers at the top of /dev/metrics, coverage, speed and realism, and how each changed over a window of time.
// Everything here is worked out from files in this version of the site, so the page asks nobody for them.

export const WINDOWS = ["1d", "7d", "30d", "all"] as const;
export type Window = (typeof WINDOWS)[number];
/** The window in the address, or a day when there is none. */
export const windowOf = (w: unknown): Window => (WINDOWS as readonly unknown[]).includes(w) ? (w as Window) : "1d";
export const DAYS_IN: Record<Window, number> = { "1d": 1, "7d": 7, "30d": 30, all: Infinity };
/** The window after this one, to offer when this one has nothing in it. */
export const wider = (w: Window): Window | null => WINDOWS[WINDOWS.indexOf(w) + 1] ?? null;

/** A measurement: when, as a day or a moment in UTC, and its value. A day counts from its start. */
export type Point = { day: string; value: number };
/** How a number changed over a window. `none`: nothing was measured before the window began. `same`: nothing was measured since `since`. */
export type Change = { kind: "none" } | { kind: "same"; since: string } | { kind: "diff"; since: string; from: number; diff: number; pct: number | null; better: boolean | null };

const DAY = 86_400_000;
export const dayOf = (iso: string) => iso.slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day.slice(0, 10)}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** When a window began. */
export const startOf = (w: Window, now: Date) => w === "all" ? "" : new Date(now.getTime() - DAYS_IN[w] * DAY).toISOString();

/**
 * The change of a series over a window: from the latest measurement made before the window began to the latest one.
 * `higher` says which way is better, or null when neither is.
 * `count` is for a count that grows with every place added: it was 0 before its first point, and with no new point it simply didn't change.
 * Other series are measurements, so without one before the window there is no change to show, and without a newer one nothing new was measured.
 */
export function change(series: Point[], w: Window, now: Date, higher: boolean | null, count = false): Change {
  if (!series.length) return { kind: "none" };
  const last = series.at(-1)!, until = startOf(w, now);
  let base: Point | undefined = w === "all" ? (count ? undefined : series[0]) : series.findLast((p) => p.day <= until);
  if (!base && count) base = { day: series[0].day, value: 0 };
  if (!base) return { kind: "none" };
  if (base === last && !count) return series.length === 1 ? { kind: "none" } : { kind: "same", since: last.day };
  const diff = last.value - base.value;
  return { kind: "diff", since: base.day, from: base.value, diff, pct: base.value > 0 ? (diff / base.value) * 100 : null, better: higher === null || diff === 0 ? null : diff > 0 === higher };
}

// --- Coverage ---

/** A place as the list of places gives it, with only what is used here. */
export type Place = { id: string; name: string; region: string | null; country: string; kind: "city" | "park"; center: [number, number]; buildings: number | null; picture?: boolean; added?: string };
export type Region = { id: string; center: [number, number]; reach: number; link?: boolean };
/** A city of a million people or more: name, latitude, longitude and millions of people. */
export type Million = [string, number, number, number];
/** A merged pull request as merged.json keeps it. */
export type Merged = { number: number; merged_at: string; user: { login: string }; files: string[] };

const plainName = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Kilometers between two spots, near enough at these distances. */
const km = (a: number, b: number, c: number, d: number) => Math.hypot(a - c, ((((b - d + 540) % 360) - 180) * Math.cos((a * Math.PI) / 180))) * 111.2;
/** Whether a place on the map stands for a big city: the same name within 40 km, or any place within 9 km of its center. As the leaderboard in pull request #1059 decides. */
export const covers = (p: Pick<Place, "name" | "center">, [name, lat, lon]: Million) => { const d = km(p.center[0], p.center[1], lat, lon); return d < 9 || (d < 40 && plainName(p.name) === plainName(name)); };

/** When each place came: the merge of the pull request that added it, or noon on its `added` day, or the first day of all for the oldest places, which have neither. */
export function joinedAt(places: Place[], merged: Merged[]): (p: Place) => string {
  const by = new Map<string, string>(), first = places.map((p) => p.added).filter(Boolean).sort()[0] ?? "2026-01-01";
  for (const m of merged) for (const f of m.files) { const id = /^\+places\/([^/]+\/[^/]+)\/place\.json$/.exec(f)?.[1]; if (id && (!by.has(id) || m.merged_at < by.get(id)!)) by.set(id, m.merged_at); }
  return (p) => by.get(p.id) ?? `${p.added ?? first}T12:00:00Z`;
}

export type Measure = "cities" | "places" | "parks" | "buildings" | "km2";
export type Coverage = { now: Record<Measure, Point[]>; days: Record<Measure, Point[]>; of: number; since: string };
/**
 * Every coverage number as it grew. `now` has a point each time a place came, for the changes, and `days` one for the end of each day, for the charts.
 * The buildings a place has now count from when it came, so earlier values are close, not exact. Ground that two maps share counts once.
 */
export function coverageOf(places: Place[], regions: Region[], million: Million[], merged: Merged[], now: Date): Coverage {
  const on = joinedAt(places, merged), region = new Map(regions.filter((r) => !r.link).map((r) => [r.id, r])), time = now.toISOString();
  const came = places.map((p) => ({ p, at: on(p) })).filter((x) => x.at <= time).sort((a, b) => a.at.localeCompare(b.at) || a.p.id.localeCompare(b.p.id));
  const covered = million.map((c) => came.find((x) => x.p.kind !== "park" && covers(x.p, c))?.at ?? null);
  const valueAt = (t: string, km2: boolean): Record<Measure, number> => {
    const here = came.filter((x) => x.at <= t).map((x) => x.p);
    return { cities: covered.filter((at) => at !== null && at <= t).length, places: here.filter((p) => p.kind !== "park").length, parks: here.filter((p) => p.kind === "park").length, buildings: here.reduce((n, p) => n + (p.buildings ?? 0), 0), km2: km2 ? groundOf(here.flatMap((p) => region.get(p.id) ?? [])) : 0 };
  };
  const measures: Measure[] = ["cities", "places", "parks", "buildings", "km2"], out: Coverage = { now: { cities: [], places: [], parks: [], buildings: [], km2: [] }, days: { cities: [], places: [], parks: [], buildings: [], km2: [] }, of: million.length, since: dayOf(came[0]?.at ?? time) };
  const put = (into: Record<Measure, Point[]>, day: string, v: Record<Measure, number>) => { for (const m of measures) into[m].push({ day, value: v[m] }); };
  // The ground is slow to add up, so the changes have it only where a window can begin, and now.
  const starts = new Set(WINDOWS.filter((w) => w !== "all").map((w) => startOf(w, now)));
  for (let i = 0; i < came.length; i++) {
    const at = came[i].at, next = came[i + 1]?.at;
    if (next === at) continue;
    const before = [...starts].some((s) => at <= s && (!next || next > s));
    put(out.now, at, valueAt(at, before || !next));
  }
  out.now.km2 = out.now.km2.filter((p, i, all) => p.value > 0 || i === all.length - 1);
  for (let day = out.since; day <= dayOf(time); day = addDays(day, 1)) put(out.days, day, valueAt(day === dayOf(time) ? time : `${day}T23:59:59.999Z`, true));
  return out;
}

export type Highlight = { id: string; name: string; region: string | null; picture: string | null; at: string; by: string | null; pr: number | null; buildings: number; km2: number; big: [string, number] | null };
/**
 * The places that came in a window, the three that added most first: a city of a million or more that wasn't on the map yet, the biggest first;
 * then most buildings drawn; then most ground; then by id, so the same files always give the same three.
 */
export function placeHighlights(places: Place[], regions: Region[], million: Million[], merged: Merged[], w: Window, now: Date, n = 3): Highlight[] {
  const on = joinedAt(places, merged), from = startOf(w, now), time = now.toISOString(), region = new Map(regions.map((r) => [r.id, r])), pr = new Map<string, Merged>();
  for (const m of merged) for (const f of m.files) { const id = /^\+places\/([^/]+\/[^/]+)\/place\.json$/.exec(f)?.[1]; if (id && (!pr.has(id) || m.merged_at < pr.get(id)!.merged_at)) pr.set(id, m); }
  // A big city counts for the first place that covers it only.
  const firstFor = new Map<Million, string>();
  for (const p of [...places].sort((a, b) => on(a).localeCompare(on(b)) || a.id.localeCompare(b.id))) if (p.kind !== "park") for (const c of million) if (!firstFor.has(c) && covers(p, c)) firstFor.set(c, p.id);
  return places.flatMap((p): Highlight[] => {
    const at = on(p);
    if (at <= from || at > time) return [];
    const r = region.get(p.id), big = million.filter((c) => firstFor.get(c) === p.id).sort((a, b) => b[3] - a[3])[0], m = pr.get(p.id);
    return [{ id: p.id, name: p.name, region: p.region, picture: p.picture ? `/places/${p.id}/preview-small.webp` : null, at, by: m?.user.login ?? null, pr: m?.number ?? null, buildings: p.buildings ?? 0, km2: r ? groundOf([r]) : 0, big: big ? [big[0], big[3]] : null }];
  }).sort((a, b) => (b.big?.[1] ?? 0) - (a.big?.[1] ?? 0) || b.buildings - a.buildings || b.km2 - a.km2 || a.id.localeCompare(b.id)).slice(0, n);
}

// --- Speed ---

export type Timing = { place: string; metric: "open" | "freeze"; value: number; machine: string; date: string; commit: string; runs: number };
/** The limits in "Speed" in BUILDING.md that a timing is held to, in milliseconds. */
export const OPENS_WITHIN = 2000, FREEZES_UNDER = 200;
export type Speed = { slowest: Point[]; latest: { place: string; open: number; freeze: number | null }[]; timed: number; within: number; machine: string | null; date: string | null; runs: number | null };
/** The slowest opening among the places timed on each day, and the latest timing of each place. Lower is better. */
export function speedOf(timings: Timing[]): Speed {
  const days = [...new Set(timings.map((t) => t.date))].sort(), latest = new Map<string, { place: string; open: number; freeze: number | null; date: string }>();
  for (const t of [...timings].sort((a, b) => a.date.localeCompare(b.date))) {
    const was = latest.get(t.place) ?? { place: t.place, open: NaN, freeze: null, date: t.date };
    latest.set(t.place, { ...was, date: t.date, ...(t.metric === "open" ? { open: t.value } : { freeze: t.value }) });
  }
  const now = [...latest.values()].filter((t) => Number.isFinite(t.open)).sort((a, b) => b.open - a.open), last = timings.filter((t) => t.date === days.at(-1));
  return {
    slowest: days.map((day) => ({ day, value: Math.max(...timings.filter((t) => t.date === day && t.metric === "open").map((t) => t.value)) })).filter((p) => Number.isFinite(p.value)),
    latest: now.map(({ place, open, freeze }) => ({ place, open, freeze })), timed: now.length,
    within: now.filter((t) => t.open <= OPENS_WITHIN && (t.freeze ?? 0) < FREEZES_UNDER).length,
    machine: last[0]?.machine ?? null, date: days.at(-1) ?? null, runs: last[0]?.runs ?? null,
  };
}

// --- Realism ---

export type Scored = { place: string; id: string; name: string; score: number; commit: string };
export type Snapshot = { date: string; judge: string; method: string; note: string; landmarks: Scored[] };
export type Gain = { pr: number; place: string; id: string; name: string; before: number; after: number; date: string; merged: string | null; by: string | null };
/** How far apart two readings of the same landmark can be from the judge alone. A smaller gain may be noise. */
export const NOISE = 15;
export type Realism = { median: Point[]; snapshot: Snapshot | null; places: number; low: number; high: number; lowest: { place: string; score: number; n: number }[]; highest: { place: string; score: number; n: number }[]; worst: Scored[] };
/** The median score of each snapshot, and the latest one's places and landmarks from worst to best. Higher is better. */
export function realismOf(snapshots: Snapshot[], n = 3): Realism {
  const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date)), last = sorted.at(-1) ?? null, marks = last?.landmarks ?? [];
  const byPlace = [...Map.groupBy(marks, (m) => m.place)].map(([place, ms]) => ({ place, score: median(ms.map((m) => m.score)), n: ms.length })).sort((a, b) => a.score - b.score || a.place.localeCompare(b.place));
  const scores = marks.map((m) => m.score);
  return {
    median: sorted.filter((s) => s.landmarks.length).map((s) => ({ day: s.date, value: median(s.landmarks.map((m) => m.score)) })), snapshot: last, places: byPlace.length,
    low: scores.length ? Math.min(...scores) : 0, high: scores.length ? Math.max(...scores) : 0,
    lowest: byPlace.slice(0, n), highest: byPlace.slice(-n).reverse(), worst: [...marks].sort((a, b) => a.score - b.score || a.id.localeCompare(b.id)).slice(0, n),
  };
}
/** The landmarks whose likeness rose most in a window, by when their pull request merged. Open pull requests aren't shown. */
export const gainHighlights = (gains: Gain[], w: Window, now: Date, n = 3) => {
  const from = startOf(w, now), time = now.toISOString();
  return gains.filter((g) => g.merged && g.merged > from && g.merged <= time).sort((a, b) => b.after - b.before - (a.after - a.before) || a.id.localeCompare(b.id)).slice(0, n).map((g) => ({ ...g, noise: g.after - g.before < NOISE }));
};
