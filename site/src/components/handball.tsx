"use client";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { Level, Match, MatchShown, Press } from "opencities/engine";
import { mouseLook } from "@/lib/mouse";
import { Stick } from "./small-map";
import { useText } from "./text";

/** The keys by where they are, so they are the same fingers on every keyboard. */
const KEYS: Record<string, Press> = { KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", ShiftLeft: "fast", ShiftRight: "fast", Space: "jump", KeyQ: "swap", KeyE: "trick" };
const LEVELS: Level[] = ["easy", "normal", "expert"], BLUE = "#1c58b8", RED = "#c4151f", FADE = 260;
/** What each key does in each moment of the game, in the order of how much it helps. */
const HINTS: Record<MatchShown["duty"], [key: string, word: string][]> = { start: [["give", "pass"], ["act", "shoot"]], ball: [["act", "shoot"], ["give", "pass"], ["jump", "jump"], ["trick", "feint"], ["swap", "call"], ["fast", "run"]], away: [["move", "move"], ["fast", "run"]], defend: [["act", "block"], ["give", "press"], ["trick", "steal"], ["swap", "swap"], ["fast", "run"]] };

/** What is printed on the keys of this keyboard: a French one has A where others have Q. */
function useLetters() {
  const { language } = useText(), azerty = language === "fr", [letters, setLetters] = useState({ KeyW: azerty ? "Z" : "W", KeyA: azerty ? "Q" : "A", KeyS: "S", KeyD: "D", KeyQ: azerty ? "A" : "Q", KeyE: "E" });
  useEffect(() => { let gone = false; void (navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap?.().then((map) => { if (!gone) setLetters((was) => Object.fromEntries(Object.entries(was).map(([k, v]) => [k, map.get(k)?.toUpperCase() ?? v])) as typeof was); }).catch(() => {}); return () => { gone = true; }; }, []);
  return letters;
}

/** A handball match on top of the picture of the hall: the menu, the score, the keys, the pause and the end. The game itself runs in the engine. */
export function Handball({ match, home, onClose }: { match: Match; /** The name of the team in blue. */ home: string; onClose: () => void }) {
  const { t } = useText(), letters = useLetters(), area = useRef<HTMLDivElement>(null), mouse = useRef<ReturnType<typeof mouseLook> | null>(null), first = useRef<HTMLButtonElement>(null);
  const [shown, setShown] = useState<MatchShown>(() => match.shown()), [level, setLevel] = useState<Level>(last), [dark, setDark] = useState(false), [help, setHelp] = useState(false), busy = useRef(false), mode = shown.mode, touch = useRef(false);
  const see = () => setShown(match.shown());
  /** The picture goes dark for a moment while everybody takes their places. */
  const through = async (work: () => void) => { if (busy.current) return; busy.current = true; setDark(true); await new Promise((r) => setTimeout(r, FADE)); work(); see(); setDark(false); busy.current = false; };
  const begin = (how: Level) => { if (!touch.current) mouse.current?.hold(true); setLevel(how); try { localStorage.setItem("handball", how); } catch { /* it lasts until the page closes */ } void through(() => match.begin(how)); };
  const leave = () => { mouse.current?.free(); void through(() => { match.quit(); match.present(false); onClose(); }); };
  const pause = (on: boolean) => { match.pause(on); if (on) mouse.current?.free(); else if (!touch.current) mouse.current?.hold(true); see(); };
  const now = useRef({ mode, pause, leave }); now.current = { mode: match.shown().mode, pause, leave };

  useEffect(() => { const look = setInterval(() => setShown((was) => { const next = match.shown(); return JSON.stringify(was) === JSON.stringify(next) ? was : next; }), 100); return () => clearInterval(look); }, [match]);
  useEffect(() => {
    const made = mouseLook(area.current!, document, (dx, dy) => match.point(dx, dy), (held) => { if (!held && match.shown().mode === "play") { match.pause(true); setShown(match.shown()); } });
    mouse.current = made; touch.current = matchMedia("(pointer: coarse)").matches;
    const down = (e: KeyboardEvent) => {
      const at = match.shown().mode; if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (at === "play") now.current.pause(true); else if (at === "pause") now.current.pause(false); else now.current.leave(); return; }
      const k = KEYS[e.code]; if (at !== "play" || !k) return;
      e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) match.press(k, true);
    }, up = (e: KeyboardEvent) => { const k = KEYS[e.code]; if (k) match.press(k, false); }, away = () => { if (match.shown().mode === "play") now.current.pause(true); };
    addEventListener("keydown", down, true); addEventListener("keyup", up, true); addEventListener("blur", away);
    return () => { made.dispose(); mouse.current = null; removeEventListener("keydown", down, true); removeEventListener("keyup", up, true); removeEventListener("blur", away); };
  }, [match]);
  // Every page of buttons gives the mouse back. After the match the first button waits a moment for the keys, so somebody who still jumps doesn't start a new one.
  useEffect(() => { if (mode !== "menu" && mode !== "pause" && mode !== "over") return; mouse.current?.free(); const t = setTimeout(() => first.current?.focus({ preventScroll: true }), mode === "over" ? 900 : 0); return () => clearTimeout(t); }, [mode]);

  const click = (e: React.PointerEvent, on: boolean) => { if (e.pointerType !== "mouse" || mode !== "play") return; if (on && !mouse.current?.held()) mouse.current?.hold(true); if (e.button === 0) match.press("act", on); else if (e.button === 2) match.press("give", on); };
  const names: Record<string, string> = { act: t("handball.key.left"), give: t("handball.key.right"), jump: t("walk.space"), fast: t("walk.shift"), trick: letters.KeyE, swap: letters.KeyQ, move: `${letters.KeyW} ${letters.KeyA} ${letters.KeyS} ${letters.KeyD}`, aim: t("handball.key.mouse"), pause: t("handball.key.escape") };
  const key = (k: string) => <kbd className="rounded border border-white/45 px-1.5 text-[13px] leading-6 whitespace-nowrap">{names[k]}</kbd>, panel = "rounded-2xl border border-white/15 bg-[#0c0f14]/88 p-6 shadow-2xl backdrop-blur-md", big = "min-h-12 rounded-xl px-6 text-[16px] font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-white", pad = "grid size-17 touch-manipulation place-items-center rounded-full bg-black/60 px-1 text-center text-[13px] font-medium text-white select-none active:bg-white/30";
  const team = (n: 0 | 1) => (n ? t("handball.away") : home), clock = `${Math.floor(Math.ceil(shown.clock) / 60)}:${String(Math.ceil(shown.clock) % 60).padStart(2, "0")}`, word = shown.word;
  const all = <div className="grid gap-x-8 gap-y-1.5 text-[14px] text-white/85 sm:grid-cols-2">
    {([["move", "move"], ["aim", "aim"], ["fast", "run"], ["jump", "jump"]] as const).map(([k, w]) => <p key={w} className="flex items-baseline gap-2">{key(k)} {t(`handball.do.${w}`)}</p>)}
    {([["act", "shoot", "block"], ["give", "pass", "press"], ["trick", "feint", "steal"], ["swap", "call", "swap"]] as const).map(([k, a, d]) => <p key={k} className="flex items-baseline gap-2">{key(k)} <span>{t(`handball.do.${a}`)} <span className="text-white/50">/ {t(`handball.do.${d}`)}</span></span></p>)}
  </div>;
  const hold = (k: Press) => ({ onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); match.press(k, true); }, onPointerUp: () => match.press(k, false), onPointerCancel: () => match.press(k, false) });

  return <div className="absolute inset-0 z-30 text-white select-none">
    <div ref={area} role="application" aria-label={t("handball.title")} className={`absolute inset-0 touch-none ${mode === "play" ? "cursor-none" : ""}`} onPointerDown={(e) => click(e, true)} onPointerUp={(e) => click(e, false)} onContextMenu={(e) => e.preventDefault()} onPointerMove={(e) => { if (mode === "play" && !mouse.current?.held() && e.pointerType === "mouse") match.point(e.movementX, e.movementY); }} />
    {mode === "menu" && <div className="absolute inset-0 grid place-items-center overflow-y-auto p-4">
      <div className={`${panel} w-full max-w-[560px]`} role="dialog" aria-label={t("handball.title")}>
        <h2 className="text-center text-[26px] font-bold tracking-wide uppercase">{t("handball.title")}</h2>
        <div className="mt-3 flex items-center justify-center gap-4 text-[16px] font-semibold"><Shirt body={BLUE} arms="#f4f5f2" number={10} /><span>{team(0)}</span><span className="text-white/50">–</span><span>{team(1)}</span><Shirt body={RED} arms="#17171a" number={13} /></div>
        <div role="radiogroup" aria-label={t("handball.level")} className="mt-5 grid gap-2">
          {LEVELS.map((l) => <button key={l} type="button" role="radio" aria-checked={level === l} onClick={() => setLevel(l)} className={`rounded-xl border px-4 py-2.5 text-start transition-colors ${level === l ? "border-[#f3c56b] bg-[#f3c56b]/14" : "border-white/15 hover:bg-white/8"}`}><span className="block text-[15px] font-semibold uppercase">{t(`handball.${l}`)}</span><span className="block text-[14px] text-white/75">{t(`handball.${l}.about`)}</span></button>)}
        </div>
        <div className="mt-5 pointer-coarse:hidden">{all}</div>
        <div className="mt-6 flex flex-wrap justify-center gap-3"><button ref={first} type="button" onClick={() => begin(level)} className={`${big} bg-[#f3c56b] text-black`}>{t("handball.start")}</button><button type="button" onClick={leave} className={`${big} bg-white/12`}>{t("handball.back")}</button></div>
      </div>
    </div>}

    {(mode === "play" || mode === "pause" || mode === "over") && <>
      <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-1.5">
        <div className="flex items-stretch overflow-hidden rounded-xl bg-[#0c0f14]/85 text-[17px] font-semibold shadow-lg" role="group" aria-label={t("handball.score")}>
          <span className="flex items-center gap-2 px-3 py-1.5 max-sm:text-[14px]" style={{ borderInlineStart: `6px solid ${BLUE}` }}>{team(0)}<Dot on={shown.ball === 0} /></span>
          <span className="bg-white/10 px-3 py-1.5 text-[22px] leading-8 font-bold tabular-nums">{shown.score[0]} – {shown.score[1]}</span>
          <span className="flex items-center gap-2 px-3 py-1.5 max-sm:text-[14px]" style={{ borderInlineEnd: `6px solid ${RED}` }}><Dot on={shown.ball === 1} />{team(1)}</span>
        </div>
        <span className="rounded-lg bg-[#0c0f14]/85 px-3 py-0.5 text-[15px] tabular-nums">{t(`handball.half.${shown.half}`)} · {clock}</span>
        {shown.passive !== null && <span className="rounded-lg bg-[#b3261e]/90 px-3 py-0.5 text-[15px] font-medium tabular-nums">{t("handball.passive", { seconds: Math.ceil(shown.passive) })}</span>}
      </div>
      {word && mode === "play" && !shown.replay && <p key={word.id} role="status" className={`pointer-events-none absolute inset-x-4 top-24 mx-auto w-fit rounded-xl px-5 py-2 text-center font-bold shadow-lg motion-safe:animate-[handball_.25s_ease-out] ${word.key === "goal" || word.key === "won" ? "text-[30px]" : "text-[19px]"}`} style={{ background: word.team ? `${RED}e0` : `${BLUE}e0` } as CSSProperties}>{t(`handball.${word.key}` as "handball.goal")}{word.shirt !== undefined && <span className="ms-2 font-medium opacity-90">{t("handball.shirt", { number: word.shirt })}</span>}{word.speed !== undefined && <span className="font-medium opacity-90"> · {t("handball.speed", { speed: word.speed })}</span>}</p>}
      {shown.replay && <p className="pointer-events-none absolute inset-x-0 top-24 mx-auto w-fit rounded-lg bg-black/70 px-3 py-1.5 text-[15px] font-semibold">● {t("handball.replay")} <span className="ms-2 font-normal text-white/75 pointer-coarse:hidden">{key("jump")} {t("handball.skip")}</span></p>}
      {mode === "play" && !shown.replay && <>
        <div className="pointer-events-none absolute start-4 bottom-10 flex items-center gap-3 rounded-xl bg-[#0c0f14]/80 px-3 py-2 pointer-coarse:hidden"><Shirt body={shown.keeper ? "#f0781e" : BLUE} arms={shown.keeper ? "#f0781e" : "#f4f5f2"} number={shown.shirt} />{(shown.phase === "live" || shown.phase === "restart" || shown.phase === "ready") && <span className="text-[15px]">{t(`handball.duty.${shown.duty}`)}</span>}</div>
        <p className="pointer-events-none absolute inset-x-0 bottom-10 mx-auto flex w-fit max-w-[62%] flex-wrap justify-center gap-x-4 gap-y-1 rounded-xl bg-[#0c0f14]/70 px-4 py-1.5 text-[14px] pointer-coarse:hidden max-lg:hidden">{HINTS[shown.duty].slice(0, shown.level === "easy" ? 6 : 5).map(([k, w]) => <span key={w}>{key(k)} {t(`handball.do.${w}` as "handball.do.run")}</span>)}</p>
        <Court match={match} side={shown.side} />
        <button type="button" onClick={() => pause(true)} aria-label={t("handball.pause")} className="absolute end-3 top-3 hidden size-12 place-items-center rounded-lg bg-black/60 pointer-coarse:grid">❚❚</button>
        <Stick onMove={(x, y) => { match.push(x, y); match.press("fast", Math.hypot(x, y) > 0.9); }} />
        <div className="absolute end-4 bottom-14 hidden grid-cols-2 gap-2 pointer-coarse:grid">
          <button type="button" className={pad} {...hold("trick")}>{t(`handball.do.${shown.duty === "defend" ? "steal" : "feint"}`)}</button><button type="button" className={pad} {...hold("jump")}>{t("handball.do.jump")}</button>
          <button type="button" className={pad} {...hold("give")}>{t(`handball.do.${shown.duty === "defend" ? "press" : "pass"}`)}</button><button type="button" className={`${pad} bg-[#f3c56b]/80 text-black`} {...hold("act")}>{t(`handball.do.${shown.duty === "defend" ? "block" : "shoot"}`)}</button>
        </div>
      </>}
    </>}
    {mode === "pause" && <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-black/45 p-4"><div className={`${panel} w-full max-w-[520px]`} role="dialog" aria-label={t("handball.pause")}>
      <h2 className="text-center text-[24px] font-bold">{t("handball.pause")}</h2>
      <div className="mt-5 grid gap-2"><button ref={first} type="button" onClick={() => pause(false)} className={`${big} bg-[#f3c56b] text-black`}>{t("handball.resume")}</button><button type="button" onClick={() => begin(shown.level)} className={`${big} bg-white/12`}>{t("handball.restart")}</button><button type="button" aria-expanded={help} onClick={() => setHelp(!help)} className={`${big} bg-white/12 pointer-coarse:hidden`}>{t("handball.keys")}</button><button type="button" onClick={leave} className={`${big} bg-white/12`}>{t("handball.quit")}</button></div>
      {help && <div className="mt-5">{all}</div>}
    </div></div>}
    {mode === "over" && <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-black/45 p-4"><div className={`${panel} w-full max-w-[520px]`} role="dialog" aria-label={t("handball.over")}>
      <h2 className="text-center text-[26px] font-bold">{t(shown.score[0] > shown.score[1] ? "handball.won" : shown.score[0] < shown.score[1] ? "handball.lost" : "handball.even")}</h2>
      <p className="mt-2 flex items-center justify-center gap-4 text-[17px] font-semibold"><Shirt body={BLUE} arms="#f4f5f2" number={10} />{team(0)}<span className="text-[34px] tabular-nums">{shown.score[0]} – {shown.score[1]}</span>{team(1)}<Shirt body={RED} arms="#17171a" number={13} /></p>
      <table className="mx-auto mt-4 text-[15px] tabular-nums"><tbody>{(["shots", "saves", "passes", "time"] as const).map((k) => { const [a, b] = [0, 1].map((n) => shown.stats[n]?.[k] ?? 0), show = (v: number) => (k === "time" ? `${Math.round((100 * v) / Math.max(1, a + b))} %` : v); return <tr key={k}><td className="px-4 py-0.5 text-end font-semibold">{show(a)}</td><th scope="row" className="px-4 py-0.5 text-center font-normal text-white/75">{t(`handball.stats.${k}`)}</th><td className="px-4 py-0.5 font-semibold">{show(b)}</td></tr>; })}</tbody></table>
      {shown.best && <p className="mt-3 text-center text-[15px] text-white/85">{t("handball.best", { team: team(shown.best.team), number: shown.best.shirt, goals: shown.best.goals })}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3"><button ref={first} type="button" onClick={() => begin(shown.level)} className={`${big} bg-[#f3c56b] text-black`}>{t("handball.again")}</button><button type="button" onClick={() => void through(() => { match.quit(); match.present(true); })} className={`${big} bg-white/12`}>{t("handball.change")}</button><button type="button" onClick={leave} className={`${big} bg-white/12`}>{t("handball.quit")}</button></div>
    </div></div>}
    <div aria-hidden className={`pointer-events-none absolute inset-0 z-40 bg-black transition-opacity ${dark || shown.dark ? "opacity-100" : "opacity-0"}`} style={{ transitionDuration: `${FADE}ms` }} />
  </div>;
}
/** How they played last time on this device. */
const last = (): Level => { try { const kept = localStorage.getItem("handball"); return LEVELS.find((l) => l === kept) ?? "easy"; } catch { return "easy"; } };
/** The ball beside the name of the team that has it. */
const Dot = ({ on }: { on: boolean }) => <span aria-hidden className={`size-2.5 rounded-full ${on ? "bg-[#f6c426]" : "bg-transparent"}`} />;
const Shirt = ({ body, arms, number }: { body: string; arms: string; number: number }) => <svg viewBox="0 0 40 36" className="h-9 w-10 shrink-0" aria-hidden><path d="M11 3 1.5 9l4 9 6-3zM29 3l9.5 6-4 9-6-3z" fill={arms} stroke="#fff" strokeOpacity=".4" /><path d="M11 3q9 6 18 0l2 6-1.500 25h-19L9 9z" fill={body} stroke="#fff" strokeOpacity=".4" /><text x="20" y="25" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">{number}</text></svg>;

/** The whole court, small: who stands where, always with the goal they attack at the top. */
function Court({ match, side }: { match: Match; side: 1 | -1 }) {
  const canvas = useRef<HTMLCanvasElement>(null), { t } = useText();
  useEffect(() => {
    const c = canvas.current, pen = c?.getContext("2d"); if (!c || !pen) return; const S = 2, W = 104, H = 196, at = new Float32Array(27); c.width = W * S; c.height = H * S;
    const spot = (x: number, z: number): [number, number] => [W / 2 + side * z * 4.6, H / 2 - side * x * 4.6];
    const draw = () => {
      if (!match.spots(at)) return; pen.setTransform(S, 0, 0, S, 0, 0); pen.clearRect(0, 0, W, H); pen.fillStyle = "rgba(12,15,20,.78)"; pen.fillRect(0, 0, W, H); pen.strokeStyle = "rgba(255,255,255,.55)"; pen.lineWidth = 1; pen.strokeRect(W / 2 - 46, H / 2 - 92, 92, 184); pen.beginPath(); pen.moveTo(W / 2 - 46, H / 2); pen.lineTo(W / 2 + 46, H / 2);
      for (const e of [-1, 1]) { const y = H / 2 + e * 92, r = 27.6; pen.moveTo(W / 2 - 7 - r, y); pen.arc(W / 2 - 7, y, r, Math.PI, e > 0 ? 1.5 * Math.PI : 0.5 * Math.PI, e < 0); pen.lineTo(W / 2 + 7, y - e * r); pen.arc(W / 2 + 7, y, r, e > 0 ? 1.5 * Math.PI : 0.5 * Math.PI, 0, e < 0); } pen.stroke();
      const dot = (x: number, y: number, r: number, color: string, edge?: string) => { pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fillStyle = color; pen.fill(); if (edge) { pen.strokeStyle = edge; pen.lineWidth = 1.6; pen.stroke(); } };
      for (let i = 0; i < 12; i++) dot(...spot(at[i * 2], at[i * 2 + 1]), i === at[26] ? 4.6 : 3.4, i === 0 ? "#f0781e" : i < 6 ? "#4d8df0" : i === 6 ? "#3fbf62" : "#ee3a42", i === at[26] ? "#ffd84a" : undefined); dot(...spot(at[24], at[25]), 2.4, "#ffe27a", "#000");
    }; draw(); const beat = setInterval(draw, 60); return () => clearInterval(beat);
  }, [match, side]);
  return <canvas ref={canvas} aria-label={t("handball.map")} role="img" className="pointer-events-none absolute end-4 bottom-10 h-[196px] w-[104px] rounded-lg pointer-coarse:hidden" />;
}
