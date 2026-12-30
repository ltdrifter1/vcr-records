/* SHRED OR DIE — the shelf at /play. Arrows or a click to pick a tape, down for THE COMP. */
import { Link, KEYS, GAMES, progress, fmt, whoField } from "./link.js";
import { daily } from "./daily.js";
import { SECRETS, clue, total } from "./secrets.js";
import { Comp, EVENTS, nth, place, points, raw, until, url } from "./comp.js";
import { Music } from "../whiteout/music.js";

const $ = (id) => document.getElementById(id);
const tapes = [...document.querySelectorAll(".tape")], comp = $("comp"), board = $("board"), book = new Comp();
let any = ""; // the hint for the evening
const TIPS = ["SURFING: S CATCHES THE WAVE BEHIND YOU. THE VAN GOES TO 17 BREAKS.", "THE WAVES FOLLOW THE REAL FORECAST. READ THE SURF REPORT FIRST.", "THE GAMES HAVE DOORS. SKATE TO CUMBERLAND AND GRAB A BIKE.", "IN THE CAR, SPACE IS THE HANDBRAKE. TURN IN, THEN PULL IT.", "STAY SIDEWAYS. EVERY SWITCH KEEPS THE CHAIN GOING.", "RIDE THE LOGGING ROADS TO MOUNT CAIN. THERE IS SNOW UP TOP.", "THE BOAT FROM NANAIMO GOES BACK TO THE CITY.", "MOUNT WASHINGTON HAS A VAN TO MOUNT CAIN.", "SKATE TO SEYLYNN AND THERE IS A BIKE UP TO FROMME."];
const phone = matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches;

const music = new Music();
const link = new Link("shelf", { song: () => music.song() || (link.carry && link.carry.id ? link.carry : null), vol: () => (link.carry && link.carry.v) || null });
if (link.carry) { if (link.carry.id) music.carry = link.carry; if (link.carry.v) music.setVolume(link.carry.v.m); }
music.on((m) => { $("now").textContent = m.cur && m.status !== "offline" ? (m.status === "playing" ? "" : m.status === "paused" ? "PAUSED  " : "") + (m.cur.title + " / " + m.cur.artist).toUpperCase() : ""; });
const wake = () => { if (!music.want || music.status === "blocked") { music.start(); return true; } };

function paint() {
  const p = progress(); $("tags").textContent = "";
  for (const g of GAMES) {
    const q = p[g.id], d = document.createElement("div"), b = document.createElement("b"), s = document.createElement("span"), row = ([n, of, w]) => { const e = document.createElement("u"); e.textContent = Math.min(n, of) + "/" + of + " " + w; return e; };
    const used = q.best || q.a[0] || q.b[0]; b.textContent = q.best ? fmt(q.best) : used ? "-" : "NEW"; s.append(...[q.a, q.b].map(row));
    const m = document.createElement("small"); m.textContent = !used ? "NEVER RENTED" : g.id === "rally" ? "BEST DRIFT" : "YOUR BEST"; s.prepend(m); d.append(b, s); $("tags").append(d);
  }
  /* one small job in each, new every morning */
  const D = daily(), box = $("day"), c = clue(), put = (t, k, x) => { const e = document.createElement(t); if (k) e.className = k; e.textContent = x; return e; };
  box.textContent = ""; const h = put("p", "", ""); h.append(put("b", "", "TODAY'S TAPE"), put("span", "", D.n === 5 ? "ALL DONE. NEW ONE AT MIDNIGHT" : D.n + " OF 5" + (D.row ? ", DAY " + D.row + " IN A ROW" : "")));
  const ul = put("ul", "", ""); for (const j of D.jobs) { const li = put("li", D.done[j.g] ? "ok" : "", ""), a = put("a", "", ""); a.href = GAMES.find((g) => g.id === j.g).url; a.append(put("b", "", GAMES.find((g) => g.id === j.g).n), put("span", "", D.done[j.g] ? "DONE" : j.t)); a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); link.to(a.href); }); li.append(a); ul.append(li); }
  const q = put("p", "clue", ""); q.append(put("b", "", "SECRETS " + total() + "/" + SECRETS.length), put("span", "", c ? c.clue : "YOU FOUND THE LOT. TELL NOBODY")); box.append(h, ul, q);
  $("tip").textContent = any = phone ? "TURN IT SIDEWAYS FOR THE BIG PICTURE. BOTH WAYS WORK." : TIPS[(Math.random() * TIPS.length) | 0];
}
$("keys").append(...KEYS.map(([k, t]) => { const li = document.createElement("li"); for (const c of k.split(" ")) { const b = document.createElement("kbd"); b.textContent = c; li.append(b); } li.append(t); return li; }));
if (phone) { document.body.classList.add("phone"); }

/* the tapes in order, then the comp */
const N = tapes.length;
let sel = 0, last = 0;
const pick = (i) => { sel = i; if (i < N) last = i; tapes.forEach((t, k) => t.classList.toggle("on", k === i)); comp.classList.toggle("on", i === N); if (!phone) $("tip").textContent = { surf: TIPS[0], rally: TIPS[3] }[(GAMES[i] || {}).id] || any; }; // the two tapes where a key means something else say so
const go = (i) => { if (i < N) link.to(GAMES[i].url); else show(true); };
tapes.forEach((t, i) => { t.addEventListener("pointerenter", () => pick(i)); t.addEventListener("focus", () => pick(i)); t.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); go(i); }); });
comp.addEventListener("pointerenter", () => pick(N)); comp.addEventListener("focus", () => pick(N)); comp.addEventListener("click", () => go(N));

/* ---- the comp ---- */
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
let ev = 0;
const open = () => !board.hidden;
const pickEv = (i) => { ev = i; [...$("evs").children].forEach((l, k) => l.firstChild.classList.toggle("on", k === i)); };
function tally() {
  const me = book.me, L = book.board, wk = book.wk, done = EVENTS.filter((e) => book.d.e[e.id] > 0).length, left = until(book.left) + " LEFT";
  $("compT").textContent = done ? done + " OF 6 EVENTS DONE. " + left : "SIX EVENTS. ONE BOARD. " + left; $("compMe").textContent = me ? (L.length > 1 && book.state === "live" ? nth(me.at) + " OF " + L.length + ", " : "") + fmt(me.p) + " PTS" : L.length ? L[0].n + " LEADS WITH " + fmt(L[0].p) : "";
  if (!open()) return; $("bdT").textContent = left; $("evs").textContent = "";
  EVENTS.forEach((e, i) => { const li = mk("li"), b = mk("button"), v = book.d.e[e.id]; b.type = "button"; b.append(mk("b", "", e.n), mk("span", "", place(e.id, wk)), mk("i", "", v ? raw(e.id, v) : "GO"), mk("u", "", v ? fmt(points(e.id, v, wk)) + " PTS" : "")); b.classList.toggle("done", !!v); b.addEventListener("click", () => link.to(url(e.id, wk))); b.addEventListener("pointerenter", () => pickEv(i)); b.addEventListener("focus", () => pickEv(i)); li.append(b); $("evs").append(li); }); pickEv(ev);
  $("bdS").textContent = book.state === "asking" ? "ASKING..." : book.state === "off" ? "NOT ANSWERING. YOURS ARE SAVED HERE" : L.length === 1 ? "1 PLAYER" : L.length ? L.length + " PLAYERS" : ""; $("rows").textContent = "";
  const top = L.slice(0, me && me.at > 8 ? 7 : 8); if (me && !top.some((r) => r.me)) top.push(me); for (const r of top) { const li = mk("li", r.me ? "me" : ""); li.append(mk("span", "", nth(r.at)), mk("b", "", r.n), mk("i", "", r.c + "/6"), mk("u", "", fmt(r.p))); $("rows").append(li); }
  if (!top.length) $("rows").append(mk("li", "none", book.state === "live" ? "NOBODY YET. FIRST ONE IN LEADS." : ""));
}
function show(on) {
  board.hidden = !on; if (!on) { pick(N); return; } const nx = EVENTS.findIndex((e) => !book.d.e[e.id]); ev = nx < 0 ? 0 : nx; $("who").textContent = ""; $("who").append(whoField(book, () => book.sync().then(tally))); tally(); book.sync().then(tally);
}
$("bdX").addEventListener("click", () => show(false)); board.addEventListener("click", (e) => { if (e.target === board) show(false); });
book.sync().then(tally); setInterval(() => { if (!document.hidden && !link.gone) (open() ? book.sync() : Promise.resolve()).then(() => { if (!(document.activeElement && document.activeElement.className === "who")) tally(); }); }, 30000);

window.addEventListener("pointerdown", wake);
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const typing = document.activeElement && document.activeElement.className === "who", k = e.code;
  if (typing) { if (k === "Enter" || k === "NumpadEnter" || k === "Escape") { e.preventDefault(); document.activeElement.blur(); } return; } if (e.code === "Tab") return;
  const woke = wake(), d = k === "ArrowRight" || k === "KeyD" ? 1 : k === "ArrowLeft" || k === "KeyA" ? -1 : 0, v = k === "ArrowDown" || k === "KeyS" ? 1 : k === "ArrowUp" || k === "KeyW" ? -1 : 0, a = document.activeElement, enter = k === "Enter" || k === "Space" || k === "NumpadEnter";
  if (open()) {
    if (d || v) { e.preventDefault(); if (a && a !== document.body) a.blur(); let i = ev; i = (i + (d || v) + 6) % 6; pickEv(i); }
    else if (enter) { if (a && a.id === "bdX") return; e.preventDefault(); if (!e.repeat) $("evs").children[ev].firstChild.click(); }
    else if (k === "Escape" || k === "KeyQ") { e.preventDefault(); show(false); } else if (/^Digit[1-6]$/.test(k)) { const q = $("evs").children[+k[5] - 1].firstChild; if (!q.disabled) q.click(); } return;
  }
  if (d) { e.preventDefault(); pick(((sel === N ? last : sel) + d + N) % N); }
  else if (v > 0) { e.preventDefault(); pick(N); }
  else if (v < 0) { e.preventDefault(); if (sel === N) pick(last); }
  else if (/^Digit[1-9]$/.test(k) && +k[5] <= N) go(+k[5] - 1);
  else if (enter) { if (a && a.classList.contains("brand") && k === "Enter") return; e.preventDefault(); if (!e.repeat) go(sel); }
  else if (k === "KeyM" && !woke) music.toggle(); else if (k === "KeyN" && !woke) music.skip();
  if (a && a !== document.body && d) a.blur();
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
addEventListener("resize", shop); shop(); pick(0); paint(); tally(); if (new URLSearchParams(location.search).has("comp")) { pick(N); show(true); }
const back = () => { paint(); book.load(); tally(); };
addEventListener("pageshow", (e) => { if (e.persisted) back(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) back(); });
