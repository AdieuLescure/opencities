"use client";
import type { ReactNode } from "react";
import { T, useText } from "@/components/text";
import { REPO } from "@/lib/brand";
import { localeOf, type Key, type Language } from "@/lib/language";
import type { Ground, Pulse } from "@/lib/metrics";
import { type Queue, type QueuePull, type Result, STATES, type Why } from "@/lib/queue";

// The words and pictures of /dev/queue and /dev/metrics. The pages read GitHub on the server and hand over plain data, so nothing here asks GitHub.

const LINK = "font-medium text-link underline", CARD = "grid gap-3 rounded-xl border border-line bg-surface p-5";
const MARK: Record<Result, string> = { pass: "✓", fail: "✗", wait: "…", none: "–" };
const TONE: Record<Result, string> = { pass: "text-[#1d6b4c]", fail: "text-[#b42318]", wait: "text-muted", none: "text-muted" };
const CLAUDE: Record<QueuePull["claude"], string> = { pass: "text-[#1d6b4c]", fail: "text-[#b42318]", unsure: "text-[#9a6700]", reading: "", none: "" };
const number = (language: Language, n: number, digits = 0) => new Intl.NumberFormat(localeOf(language), { maximumFractionDigits: digits }).format(n);
/** How long before `at`, as "3 days ago" in the visitor's language. Counted from when GitHub was asked, so the server and the browser say the same. */
function ago(language: Language, from: string, at: string) {
  const s = (Date.parse(at) - Date.parse(from)) / 1000, say = new Intl.RelativeTimeFormat(localeOf(language), { numeric: "auto" });
  return s < 3600 ? say.format(-Math.round(s / 60), "minute") : s < 86400 ? say.format(-Math.round(s / 3600), "hour") : say.format(-Math.round(s / 86400), "day");
}
/** A moment in UTC, so it reads the same wherever the page is made. */
const when = (language: Language, at: string) => new Intl.DateTimeFormat(localeOf(language), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(at)) + " UTC";
const dayName = (language: Language, day: string) => new Intl.DateTimeFormat(localeOf(language), { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
const user = (login: string) => <a className={LINK} href={`https://github.com/${login}`} target="_blank" rel="noopener noreferrer">{login}</a>;

export function Down({ k }: { k: "dev.down" | "dev.token" }) { return <p className="rounded-xl border border-line bg-surface p-5"><T k={k} /></p>; }

function WhyIs({ why }: { why: Why }) {
  const { t } = useText();
  return "who" in why ? <T k={`dev.why.${why.k}`} values={{ who: why.who }} /> : <>{t(`dev.why.${why.k}` as Key, "name" in why ? { name: why.name } : {})}</>;
}
/** One pull request in two lines: its title, then everything else, so the page answers what needs a person at a glance. */
function Pull({ p, at }: { p: QueuePull; at: string }) {
  const { t, language } = useText();
  return (
    <li className="grid gap-0.5 border-b border-line py-2 last:border-0">
      <div className="flex items-baseline gap-x-2">
        <a className={LINK} href={`${REPO}/pull/${p.number}`} target="_blank" rel="noopener noreferrer" dir="ltr">#{p.number}</a>
        <span className="min-w-0 flex-1 truncate font-medium" dir="auto" title={p.title}>{p.title}</span>
      </div>
      <p className="flex flex-wrap items-baseline gap-x-3 text-sm text-muted">
        <span>{t(`dev.kind.${p.kind}`)} · {ago(language, p.created, at)}{p.author && <> · {user(p.author)}</>}</span>
        <span dir="ltr">{p.checks.map((c) => <span key={c.name} className="me-2" title={t(`dev.result.${c.result}`)}><span className={TONE[c.result]}>{MARK[c.result]}</span>{c.name}</span>)}</span>
        <span>Claude: <span className={CLAUDE[p.claude]}>{t(`dev.claude.${p.claude}`)}</span></span>
        {p.labels.filter((l) => l !== "hold").map((l) => <span key={l} className="rounded-full border border-line px-2" dir="ltr">{l}</span>)}
        {p.why.length > 0 && <span className="text-ink">{p.why.map((w, i) => <span key={i}>{i > 0 && " · "}<WhyIs why={w} /></span>)}</span>}
        {p.assigned.length > 0 && <span>{t("dev.assigned")} {p.assigned.map((a, i) => <span key={a}>{i > 0 && ", "}{user(a)}</span>)}</span>}
      </p>
    </li>
  );
}

/** A group that folds away. Those that wait for a maintainer start open, and a link to its name opens it. */
function Group({ id, title, n, open, children }: { id: string; title: string; n: number; open: boolean; children: ReactNode }) {
  const { language } = useText();
  return (
    <details id={id} open={open} className="group scroll-mt-20 rounded-xl border border-line px-4">
      <summary className="cursor-pointer py-3 text-xl font-semibold">{title} <span className="text-muted">{number(language, n)}</span></summary>
      {children}
    </details>
  );
}
/** The states a maintainer acts on. The others wait for the author, or for nobody. */
const MINE = new Set(["train", "ready", "reviewer"]);

export function QueueView({ q }: { q: Queue }) {
  const { t, count, language } = useText();
  return (
    <>
      <p className="text-base text-muted">{t("dev.read", { when: `\u2068${when(language, q.at)}\u2069` })}</p>
      <div className={CARD}>
        <p>{q.main ? <><span className={TONE[q.main.result]}>{MARK[q.main.result]}</span> {t(`dev.main.${q.main.result === "none" ? "wait" : q.main.result}`)} <a className={LINK} href={`${REPO}/commit/${q.main.sha}`} target="_blank" rel="noopener noreferrer" dir="ltr">{q.main.sha.slice(0, 7)}</a></> : t("dev.main.none")}{q.running && <> · {t("dev.main.running")}</>}</p>
        {q.behind !== null && <p>{count("dev.behind", q.behind)}</p>}
        <p className="flex flex-wrap gap-x-5 gap-y-1">
          {STATES.map((s) => <a key={s} className="text-ink no-underline hover:underline" href={`#${s}`}>{t(`dev.state.${s}`)}: <b className={MINE.has(s) ? "text-link" : ""}>{number(language, q.pulls.filter((p) => p.state === s).length)}</b></a>)}
          <a className="text-ink no-underline hover:underline" href="#merged">{t("dev.merged")}: <b>{number(language, q.mergedCount)}</b></a>
        </p>
      </div>
      {STATES.map((s) => {
        const some = q.pulls.filter((p) => p.state === s);
        return some.length > 0 && <Group key={s} id={s} title={t(`dev.state.${s}`)} n={some.length} open={MINE.has(s)}><ul>{some.map((p) => <Pull key={p.number} p={p} at={q.at} />)}</ul></Group>;
      })}
      <Group id="merged" title={t("dev.merged")} n={q.mergedCount} open={false}>
        {q.mergedCount > q.merged.length && <p className="text-sm text-muted">{t("dev.newest", { count: number(language, q.merged.length) })}</p>}
        <ul>{q.merged.map((m) => (
          <li key={m.number} className="flex items-baseline gap-x-2 border-b border-line py-1.5 text-sm last:border-0">
            <a className={LINK} href={`${REPO}/pull/${m.number}`} target="_blank" rel="noopener noreferrer" dir="ltr">#{m.number}</a>
            <span className="min-w-0 flex-1 truncate" dir="auto" title={m.title}>{m.title}</span>
            <span className="shrink-0 text-muted">{ago(language, m.at, q.at)}{m.author && <> · {user(m.author)}</>}</span>
          </li>
        ))}</ul>
      </Group>
      <p className="text-base text-muted"><T k="dev.queue.note" /></p>
    </>
  );
}

/** Bars for each day, drawn with plain boxes. Days run in the direction of reading. */
function Bars({ days, of, title }: { days: { day: string }[]; of: (i: number) => number; title: Key }) {
  const { t, language } = useText(), most = Math.max(1, ...days.map((_, i) => of(i)));
  return (
    <figure className="grid gap-2">
      <figcaption className="font-medium">{t(title)}</figcaption>
      <div className="flex h-32 items-end gap-1" role="list">
        {days.map((d, i) => (
          <div key={d.day} role="listitem" className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${dayName(language, d.day)}: ${number(language, of(i))}`}>
            <span className="text-center text-xs text-muted">{of(i) > 0 ? number(language, of(i)) : ""}</span>
            <div className="rounded-t bg-[#0b5cad]" style={{ height: `${(of(i) / most) * 100}%`, minHeight: of(i) ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted"><span>{dayName(language, days[0].day)}</span><span>{dayName(language, days.at(-1)!.day)}</span></div>
    </figure>
  );
}

function Stat({ children }: { children: ReactNode }) { return <li className="rounded-xl border border-line bg-surface p-4">{children}</li>; }

export function GroundView({ ground, days }: { ground: Ground; days: { day: string; places: number }[] }) {
  const { t, count, language } = useText();
  return (
    <section className="grid gap-3">
      <h2 className="text-2xl font-semibold">{t("dev.ground")}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat>{count("dev.cities", ground.cities)}</Stat>
        <Stat>{count("dev.parks", ground.parks)}</Stat>
        <Stat>{count("dev.buildings", ground.buildings)}</Stat>
        <Stat>{t("dev.km2", { km2: number(language, Math.round(ground.km2)) })}</Stat>
      </ul>
      <Bars days={days} of={(i) => days[i].places} title="dev.chart.places" />
    </section>
  );
}

export function PulseView({ pulse, at }: { pulse: Pulse; at: string }) {
  const { t, count, language } = useText(), labels: Key[] = ["dev.age.day", "dev.age.three", "dev.age.week", "dev.age.older"], most = Math.max(1, ...pulse.ages);
  return (
    <>
      <section className="grid gap-3">
        <h2 className="text-2xl font-semibold">{count("dev.pulse", pulse.days.length)}</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Stat>{count("dev.opened", pulse.opened)}</Stat>
          <Stat>{count("dev.mergedIn", pulse.merged)}{pulse.byItself > 0 && <span className="block text-base text-muted">{count("dev.byItself", pulse.byItself)}</span>}</Stat>
          <Stat>{count("dev.closed", pulse.closed)}</Stat>
          {pulse.hours !== null && <Stat>{count("dev.median", Number(pulse.hours.toFixed(pulse.hours < 10 ? 1 : 0)))}</Stat>}
          {pulse.people !== null && <Stat>{count("dev.people", pulse.people)}</Stat>}
        </ul>
        <div className="grid gap-6 md:grid-cols-2">
          <Bars days={pulse.days} of={(i) => pulse.days[i].opened} title="dev.chart.opened" />
          <Bars days={pulse.days} of={(i) => pulse.days[i].merged} title="dev.chart.merged" />
        </div>
        {pulse.people !== null && <Bars days={pulse.days} of={(i) => pulse.days[i].people} title="dev.chart.people" />}
      </section>
      <section className="grid gap-3">
        <h2 className="text-2xl font-semibold">{count("dev.open", pulse.open)}</h2>
        <ul className="grid gap-2">
          {pulse.ages.map((n, i) => (
            <li key={labels[i]} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3">
              <span className="text-base">{t(labels[i])}</span>
              <span className="h-4 rounded bg-surface"><span className="block h-full rounded bg-[#1d6b4c]" style={{ width: `${(n / most) * 100}%` }} /></span>
              <span className="text-end">{number(language, n)}</span>
            </li>
          ))}
        </ul>
        {pulse.oldest && <p className="text-base"><T k="dev.oldest" values={{ number: pulse.oldest.number, when: ago(language, pulse.oldest.created, at) }} links={{ a: `${REPO}/pull/${pulse.oldest.number}` }} /></p>}
      </section>
    </>
  );
}

/** The two pages lead to each other, and say when GitHub was asked. */
export function Other({ to }: { to: "queue" | "metrics" }) { return <p><T k={`dev.see.${to}`} links={{ a: `/dev/${to}` }} /></p>; }
export function Read({ at }: { at: string }) { const { t, language } = useText(); return <p className="text-base text-muted">{t("dev.read", { when: `\u2068${when(language, at)}\u2069` })}</p>; }
