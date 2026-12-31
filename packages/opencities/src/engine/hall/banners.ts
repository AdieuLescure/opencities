/** The cloths on the walls and the scoreboard, drawn when the hall opens. The real ones advertise shops and show people, so these are our own: plain colors, a ball, and friendly words. */
import * as THREE from "three";

/** A picture's place on the sheet: left, bottom, right, top, from 0 to 1. */
export type Spot = [number, number, number, number];
const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";

function ball(c: CanvasRenderingContext2D, x: number, y: number, r: number, skin: string, seam: string) {
  c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = skin; c.fill(); c.clip(); c.strokeStyle = seam; c.lineWidth = r * 0.09;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - 0.6; c.beginPath(); c.arc(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r * 1.15, r * 0.72, 0, 7); c.stroke(); }
  c.restore();
}
const words = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, most: number, weight = 800) => { c.font = `${weight} ${size}px ${FONT}`; const wide = c.measureText(text).width; if (wide > most) c.font = `${weight} ${(size * most) / wide}px ${FONT}`; c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, y); };

export function atlas() {
  const W = 2048, H = 1536, canvas = document.createElement("canvas"), c = canvas.getContext("2d")!; canvas.width = W; canvas.height = H;
  const spot = (x: number, y: number, w: number, h: number): Spot => [(x + 2) / W, 1 - (y + h - 2) / H, (x + w - 2) / W, 1 - (y + 2) / H];
  c.fillStyle = "#e8e8e4"; c.fillRect(0, 0, W, H);
  const looks = [["#e0a52b", "#24405f", "ALLEZ", "MARMANDE"], ["#1c2f52", "#f2f2ee", "TOUS", "ENSEMBLE"], ["#f1efe8", "#c8472f", "ÉCOLE DE", "HAND"], ["#2f8f7c", "#f6f1e2", "PLAISIR", "DE JOUER"], ["#c4552c", "#fff4e2", "ICI ON", "S'ENTRAIDE"], ["#f3e7c4", "#1f4f86", "RENDEZ-VOUS", "AU GYMNASE"]];
  const posters = looks.map(([back, ink, one, two], i) => {
    const w = 341, h = 490, x = i * w, y = 0; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = back; c.fillRect(x, y, w, h);
    c.globalAlpha = 0.16; c.fillStyle = ink; for (let k = -2; k < 8; k++) { c.beginPath(); c.moveTo(x + k * 90 + i * 17, y); c.lineTo(x + k * 90 + 40 + i * 17, y); c.lineTo(x + k * 90 - 120 + i * 17, y + h); c.lineTo(x + k * 90 - 160 + i * 17, y + h); c.fill(); } c.globalAlpha = 1;
    ball(c, x + w * (i % 2 ? 0.62 : 0.4), y + h * 0.34, w * 0.27, i % 2 ? "#e9b13c" : "#f4f1ea", i % 2 ? "#7a4a12" : ink); c.strokeStyle = ink; c.lineWidth = 9; c.globalAlpha = 0.75; for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + w * (i % 2 ? 0.62 : 0.4), y + h * 0.34, w * (0.34 + k * 0.06), i % 2 ? 2.4 : 0.2, i % 2 ? 3.6 : 1.4); c.stroke(); } c.globalAlpha = 1;
    words(c, one, x + w / 2, y + h * 0.7, 50, ink, w * 0.86); words(c, two, x + w / 2, y + h * 0.83, 58, ink, w * 0.88); c.restore(); return spot(x, y, w, h);
  });
  const long = ([["#f4f2ec", "#b23a2c", "Viens jouer avec nous"], ["#1b3f73", "#f3c53d", "Ici, on joue ensemble"], ["#f4f2ec", "#23507e", "Fair-play sur le terrain"]] as const).map(([back, ink, text], i) => { const w = 682, h = 202, x = i * w, y = 500; c.fillStyle = back; c.fillRect(x, y, w, h); c.fillStyle = ink; c.fillRect(x, y, w, 9); c.fillRect(x, y + h - 9, w, 9); ball(c, x + 78, y + h / 2, 50, "#e9b13c", "#6d4512"); c.save(); c.translate(x + w * 0.58, y + h / 2); c.rotate(-0.03); words(c, text, 0, 0, 62, ink, w * 0.7, 700); c.restore(); return spot(x, y, w, h); });
  const small = ([["#f7f7f4", "#1d4a86", "MARMANDE", "SALLE J. LADÉVÈZE"], ["#c6352b", "#ffffff", "JOUONS ENSEMBLE", ""], ["#17335c", "#f0b73c", "HANDBALL", "MARMANDE"]] as const).map(([back, ink, one, two], i) => { const w = 682, h = i === 1 ? 168 : 445, x = i * w, y = 720; c.fillStyle = back; c.fillRect(x, y, w, h); c.strokeStyle = ink; c.lineWidth = 10; c.strokeRect(x + 16, y + 16, w - 32, h - 32); if (two) { ball(c, x + w / 2, y + h * 0.3, 74, "#e9b13c", "#6d4512"); words(c, one, x + w / 2, y + h * 0.63, 84, ink, w * 0.84); words(c, two, x + w / 2, y + h * 0.82, 44, ink, w * 0.8, 600); } else words(c, one, x + w / 2, y + h / 2, 70, ink, w * 0.86); return spot(x, y, w, h); });
  const panes = ([["#f5f5f2", "#26508a", "ALLEZ LES BLEUS"], ["#2b7a55", "#ffffff", "ON NE LÂCHE RIEN"], ["#f0c13b", "#2a2a2a", "MARMANDE"], ["#1d2f4d", "#ffffff", "DÉFENSE !"], ["#e9e6dd", "#a83226", "MERCI AUX BÉNÉVOLES"]] as const).map(([back, ink, text], i) => { const w = 409, h = 157, x = i * w, y = 1190; c.fillStyle = back; c.fillRect(x, y, w, h); c.fillStyle = ink; c.globalAlpha = 0.2; c.fillRect(x, y + h - 26, w, 26); c.globalAlpha = 1; words(c, text, x + w / 2, y + h * 0.45, 48, ink, w * 0.88); return spot(x, y, w, h); });
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.NoColorSpace; texture.anisotropy = 8;
  return { texture, spots: { posters, long, small, panes }, board: scoreboard() };
}

/** Which bars of a digit shine: top, both upper sides, the middle, both lower sides, the bottom. */
const BARS = ["1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011"];
/** The scoreboard, with lights in seven bars for each digit. `show` draws it again only when something changed. */
export function scoreboard() {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!; canvas.width = 768; canvas.height = 384;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.NoColorSpace; texture.anisotropy = 4;
  let last = "";
  const digit = (x: number, y: number, h: number, n: number | null, on: string) => {
    const w = h * 0.52, t = h * 0.13, bars = n === null ? "0000000" : BARS[n], sets: [number, number, number, number][] = [[t * 0.6, 0, w - t * 1.2, t], [0, t * 0.6, t, h / 2 - t * 0.8], [w - t, t * 0.6, t, h / 2 - t * 0.8], [t * 0.6, h / 2 - t / 2, w - t * 1.2, t], [0, h / 2 + t * 0.2, t, h / 2 - t * 0.8], [w - t, h / 2 + t * 0.2, t, h / 2 - t * 0.8], [t * 0.6, h - t, w - t * 1.2, t]];
    // In the order of BARS: top, upper left, upper right, middle, lower left, lower right, bottom.
    sets.forEach(([a, b, p, q], i) => { c.fillStyle = bars[i] === "1" ? on : "#1d1f22"; c.fillRect(x + a, y + b, p, q); });
  };
  const show = (home: number, away: number, seconds: number, half: number) => {
    const key = [home, away, Math.ceil(seconds), half].join(); if (key === last) return; last = key;
    c.fillStyle = "#101215"; c.fillRect(0, 0, 768, 384); c.strokeStyle = "#3b4046"; c.lineWidth = 10; c.strokeRect(5, 5, 758, 374);
    words(c, "LOCAUX", 150, 52, 44, "#e9ebee", 240, 700); words(c, "VISITEURS", 618, 52, 44, "#e9ebee", 250, 700);
    for (const [n, x] of [[home, 60], [away, 528]]) { digit(x, 98, 170, n > 9 ? Math.floor(n / 10) % 10 : null, "#ff4a30"); digit(x + 108, 98, 170, n % 10, "#ff4a30"); }
    const s = Math.max(0, Math.ceil(seconds)), m = Math.floor(s / 60); digit(268, 236, 104, m > 9 ? Math.floor(m / 10) : null, "#ffc53a"); digit(332, 236, 104, m % 10, "#ffc53a"); digit(414, 236, 104, Math.floor((s % 60) / 10), "#ffc53a"); digit(478, 236, 104, s % 10, "#ffc53a");
    c.fillStyle = "#ffc53a"; c.fillRect(396, 264, 9, 9); c.fillRect(396, 302, 9, 9); words(c, "PÉRIODE", 384, 118, 30, "#aeb4ba", 160, 600); digit(362, 142, 66, half, "#5fe07a");
    texture.needsUpdate = true;
  };
  show(0, 0, 240, 1);
  return { texture, show };
}
