/* SHRED OR DIE — the shelf at /play. Arrows or a click to pick a tape, down for THE TRIPLE. */
import { Link, KEYS, GAMES, progress, saved, tripStart, fmt } from "./link.js";
import { Music } from "../whiteout/music.js";

const $ = (id) => document.getElementById(id);
const tapes = [...document.querySelectorAll(".tape")], triple = $("triple");
const TIPS = ["SURFING: W PADDLES OUT, S CATCHES THE WAVE BEHIND YOU.", "THE WAVES FOLLOW THE REAL FORECAST. READ THE SURF REPORT FIRST.", "THE GAMES HAVE DOORS. SKATE TO CUMBERLAND AND GRAB A BIKE.", "RIDE THE LOGGING ROADS TO MOUNT CAIN. THERE IS SNOW UP TOP.", "THE BOAT FROM NANAIMO GOES BACK TO THE CITY.", "MOUNT WASHINGTON HAS A VAN TO MOUNT CAIN.", "SKATE TO SEYLYNN AND THERE IS A BIKE UP TO FROMME."];
const phone = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches, PHONE = new Set(["skate", "surf"]);

const music = new Music();
const link = new Link("shelf", { song: () => music.song() || (link.carry && link.carry.id ? link.carry : null), vol: () => (link.carry && link.carry.v) || null });
if (link.carry) { if (link.carry.id) music.carry = link.carry; if (link.carry.v) music.setVolume(link.carry.v.m); }
music.on((m) => { $("now").textContent = m.cur && m.status !== "offline" ? (m.status === "playing" ? "" : m.status === "paused" ? "PAUSED  " : "") + (m.cur.title + " / " + m.cur.artist).toUpperCase() : ""; });
const wake = () => { if (!music.want || music.status === "blocked") { music.start(); return true; } };

function paint() {
  const p = progress(), t = saved(); $("tags").textContent = "";
  for (const g of GAMES) {
    const q = p[g.id], d = document.createElement("div"), b = document.createElement("b"), s = document.createElement("span"), row = ([n, of, w]) => { const e = document.createElement("u"); e.textContent = Math.min(n, of) + "/" + of + " " + w; return e; };
    b.textContent = q.best ? fmt(q.best) : "NEW"; s.append(...[q.a, q.b].filter(Boolean).map(row));
    const m = document.createElement("small"); m.textContent = phone && !PHONE.has(g.id) ? "NEEDS A KEYBOARD" : q.best ? "YOUR BEST" : "NEVER RENTED"; s.prepend(m); d.append(b, s); $("tags").append(d);
  }
  $("tripleBest").textContent = t.best ? "BEST " + fmt(t.best) : "";
  $("tip").textContent = phone ? "SKATE AND SURF WORK ON A PHONE. SNOW AND BIKE WANT A KEYBOARD." : TIPS[(Math.random() * TIPS.length) | 0];
}
$("keys").append(...KEYS.map(([k, t]) => { const li = document.createElement("li"); for (const c of k.split(" ")) { const b = document.createElement("kbd"); b.textContent = c; li.append(b); } li.append(t); return li; }));
if (phone) { document.body.classList.add("phone"); triple.disabled = true; tapes.forEach((t) => t.classList.toggle("off", !PHONE.has(t.dataset.id))); }

/* the tapes in order, then the triple */
const N = tapes.length;
let sel = 0, last = 0;
const pick = (i) => { sel = i; if (i < N) last = i; tapes.forEach((t, k) => t.classList.toggle("on", k === i)); triple.classList.toggle("on", i === N); };
const go = (i) => { if (i < N) return link.to(GAMES[i].url); if (triple.disabled) return; const u = tripStart(); link.to(u || GAMES[0].url); };
tapes.forEach((t, i) => { t.addEventListener("pointerenter", () => pick(i)); t.addEventListener("focus", () => pick(i)); t.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(i); }); });
triple.addEventListener("pointerenter", () => pick(N)); triple.addEventListener("focus", () => pick(N)); triple.addEventListener("click", () => go(N));
window.addEventListener("pointerdown", wake);
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.code === "Tab") return; const woke = wake(), k = e.code;
  const d = k === "ArrowRight" || k === "KeyD" ? 1 : k === "ArrowLeft" || k === "KeyA" ? -1 : 0;
  if (d) { e.preventDefault(); pick(((sel === N ? last : sel) + d + N) % N); }
  else if (k === "ArrowDown" || k === "KeyS") { e.preventDefault(); if (!triple.disabled) pick(N); }
  else if (k === "ArrowUp" || k === "KeyW") { e.preventDefault(); if (sel === N) pick(last); }
  else if (/^Digit[1-9]$/.test(k) && +k[5] <= N) go(+k[5] - 1);
  else if (k === "Enter" || k === "Space" || k === "NumpadEnter") { const a = document.activeElement; if (a && a.classList.contains("brand") && k === "Enter") return; e.preventDefault(); if (!e.repeat) go(sel); }
  else if (k === "KeyM" && !woke) music.toggle(); else if (k === "KeyN" && !woke) music.skip();
  if (document.activeElement && document.activeElement !== document.body && d) document.activeElement.blur();
});

/* ---- the shop behind them: racks of spines, drawn small and blown up ---- */
const cv = $("shop"), c = cv.getContext("2d");
const INKS = ["#3d5a5c", "#5b4037", "#6b5a35", "#2f4346", "#70493a", "#48574b", "#34494f", "#7b6c4a", "#523a3d", "#3a4f42"];
function shop() {
  const H = 180, W = Math.max(120, Math.round((H * innerWidth) / Math.max(1, innerHeight))); cv.width = W; cv.height = H; let s = 7;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, box = (x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  box(0, 0, W, H, "#1b2b2f");
  for (let y = 4; y < 136; y += 33) { // each rack: a dark gap, the spines, the lip of the shelf
    box(0, y, W, 29, "#132023");
    for (let x = 1; x < W;) { const w = 4 + ((r() * 3) | 0), h = 22 + ((r() * 5) | 0); if (r() < 0.07) { x += w * 2; continue; } const lean = r() < 0.05 ? 1 : 0; box(x + lean, y + 29 - h, w - 1, h, INKS[(r() * INKS.length) | 0]); const l = 4 + ((r() * 9) | 0); c.globalAlpha = 0.55; box(x + lean + 1, y + 32 - h, w - 3, l, r() < 0.5 ? "#c9bfa2" : "#a8553a"); c.globalAlpha = 1; x += w; }
    box(0, y + 29, W, 3, "#4c3527"); box(0, y + 32, W, 1, "#0e1719");
  }
  c.globalAlpha = 0.5; box(0, 0, W, 136, "#142023"); c.globalAlpha = 1;
  box(0, 134, W, 46, "#573b2a"); box(0, 134, W, 2, "#7d5a3f"); for (let i = 0; i < W / 3; i++) { c.globalAlpha = 0.25; box(r() * W, 138 + r() * 42, 6 + r() * 26, 1, "#3f2a1e"); } c.globalAlpha = 1;
}
addEventListener("resize", shop); shop(); pick(0); paint();
addEventListener("pageshow", (e) => { if (e.persisted) paint(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) paint(); });
