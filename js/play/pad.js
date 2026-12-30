/* Thumbs. A stick that turns up wherever the left thumb lands, and round buttons for the right one. SKATE and SURF have their
   own two buttons (skate/src/touch.js) and borrow the stick; SNOW, BIKE and RALLY use Pad, which presses the same keys a
   keyboard would, so nothing in those games has to know. Nothing here shows until a finger has touched the screen. */

const web = typeof window !== "undefined" && typeof document !== "undefined";
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

/* A short buzz, on the phones that have one. iPhones do not let a web page do this. */
export function buzz(ms) { try { if (web && navigator.vibrate && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) navigator.vibrate(ms); } catch (e) { /* not allowed yet */ } }

export const held = () => web && !!window.matchMedia && matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches; // a phone or a tablet with nothing plugged in

/* move(x, y): each -1, 0 or 1, y up. Eight ways, and it follows a thumb that wanders off. */
export class Stick {
  constructor(root, move) {
    this.move = move; this.id = null; this.x = this.y = 0;
    const zone = (this.zone = el("div", "pz")), ring = (this.ring = el("div", "pr")), nub = (this.nub = el("i"));
    ring.append(nub); zone.append(ring); root.append(zone);
    zone.addEventListener("pointerdown", (e) => { if (this.id !== null) return; e.preventDefault(); this.id = e.pointerId; try { zone.setPointerCapture(e.pointerId); } catch (q) { /* already gone */ } this.ox = e.clientX; this.oy = e.clientY; const r = zone.getBoundingClientRect(); ring.style.left = e.clientX - r.left + "px"; ring.style.top = e.clientY - r.top + "px"; ring.style.bottom = "auto"; ring.classList.add("on"); });
    zone.addEventListener("pointermove", (e) => { if (e.pointerId === this.id) this.at(e.clientX, e.clientY); });
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) zone.addEventListener(n, (e) => { if (e.pointerId === this.id) this.drop(); });
    zone.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  at(px, py) {
    const R = 46; let dx = px - this.ox, dy = py - this.oy; const l = Math.hypot(dx, dy);
    if (l > R * 1.35) { const k = 1 - (R * 1.35) / l; this.ox += dx * k; this.oy += dy * k; dx = px - this.ox; dy = py - this.oy; } // drag the middle along, so turning back is always a short way
    const m = Math.min(1, R / (l || 1)); this.nub.style.transform = `translate(${dx * m}px,${dy * m}px)`;
    const on = l > 12, a = Math.atan2(-dy, dx), c = Math.cos(a), s = Math.sin(a); this.set(on && Math.abs(c) > 0.38 ? Math.sign(c) : 0, on && Math.abs(s) > 0.55 ? Math.sign(s) : 0);
  }
  set(x, y) { if (x === this.x && y === this.y) return; this.x = x; this.y = y; this.move(x, y); }
  drop() { this.id = null; this.nub.style.transform = ""; this.ring.classList.remove("on"); this.ring.style.left = this.ring.style.top = this.ring.style.bottom = ""; this.set(0, 0); }
}

const CSS = `.pad{display:none;position:fixed;inset:0;z-index:60;pointer-events:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.pad.on{display:block}
.pz{position:absolute;left:0;bottom:0;width:46%;height:62%;pointer-events:auto;touch-action:none}
.pr{position:absolute;left:calc(84px + env(safe-area-inset-left));top:auto;bottom:-36px;width:112px;height:112px;margin:-56px 0 0 -56px;transform:translateY(-100%);border:3px solid rgba(240,236,223,.34);border-radius:50%;background:rgba(18,26,28,.24)}
.pr.on{transform:none;border-color:rgba(240,236,223,.6)}.pr i{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px;border-radius:50%;background:rgba(240,236,223,.72);border:3px solid #14181a;box-sizing:border-box}
.pb{position:absolute;right:calc(14px + env(safe-area-inset-right));bottom:calc(14px + env(safe-area-inset-bottom));width:190px;height:190px}
.pb button,.pu,.ps button{position:absolute;pointer-events:auto;touch-action:none;border:3px solid #14181a;color:#14181a;font:400 22px/1 "TF Big","Jersey 10",monospace;letter-spacing:.02em;padding:0;margin:0;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.pb button{border-radius:50%;width:92px;height:92px}.pb .b0{left:0;bottom:2px;background:rgba(216,101,47,.88);color:#fff3e4}.pb .b1{right:0;bottom:78px;background:rgba(159,201,190,.88)}
.pb button.dn,.pu.dn,.ps button.dn{transform:scale(.93);filter:brightness(1.25)}
.pu{right:calc(18px + env(safe-area-inset-right));bottom:calc(214px + env(safe-area-inset-bottom));max-width:min(300px,64vw);min-height:46px;padding:10px 16px;background:rgba(230,195,92,.95);display:none}.pu.on{display:block}
.ps{position:absolute;display:flex;gap:8px;left:30%;top:calc(8px + env(safe-area-inset-top))}.ps button{position:static;min-width:44px;height:40px;padding:0 10px;font-size:18px;color:#f0ecdf;background:rgba(24,38,42,.78)}
@media (orientation:portrait){.ps{left:auto;right:12px;top:calc(138px + env(safe-area-inset-top))}.pz{height:50%}.pb{bottom:calc(74px + env(safe-area-inset-bottom))}.pu{bottom:calc(276px + env(safe-area-inset-bottom))}.pr{bottom:24px}}
@media (orientation:landscape) and (max-height:420px){.pu{bottom:auto;top:calc(56px + env(safe-area-inset-top));right:auto;left:50%;transform:translateX(-50%)}}
html.thumbs,html.thumbs body{overscroll-behavior:none;touch-action:manipulation}html.thumbs #view{touch-action:none}
.thumbs #ui[data-screen] .h-speed{left:50%;transform:translateX(-50%);bottom:calc(var(--u)*6);text-align:center}.thumbs #ui[data-screen] .h-map{display:none}
.thumbs #ui[data-screen] .h-dare{bottom:auto;top:calc(var(--u)*76)}.thumbs #ui[data-screen] .h-goal{top:calc(var(--u)*40)}.thumbs #ui[data-screen] .zone{top:calc(var(--u)*54)}
.thumbs #ui[data-screen="hud"] .deck{left:50%;transform:translateX(-50%);bottom:auto;top:calc(var(--u)*34)}
.thumbs .rl #ui[data-screen="hud"] .h-map{display:block;right:auto;left:calc(var(--u)*10);bottom:auto;top:calc(var(--u)*70);width:calc(var(--u)*60);height:calc(var(--u)*54)}.thumbs .rl #ui[data-screen] .h-speed{left:36%}@media (orientation:portrait){.thumbs .rl #ui[data-screen] .h-speed{left:50%}.thumbs .rl #ui[data-screen] .h-ang{bottom:calc(var(--u)*62)}}
.thumbs .screen kbd{display:none}.thumbs .screen li[data-hop] kbd{display:none}.thumbs .screen li.nokey{display:none!important}.thumbs .screen li.tapkey{pointer-events:auto;cursor:pointer;padding:6px 4px;color:var(--straw,#e6c35c)}.thumbs .screen .lnk{min-height:40px}
@media (orientation:portrait){.thumbs #title .modes{grid-template-columns:1fr;gap:calc(var(--u)*2)}.thumbs #title .mode{font-size:calc(var(--u)*25);padding:calc(var(--u)*4) 0 calc(var(--u)*3)}.thumbs.thumbs #title.screen{padding-bottom:calc(var(--u)*50)}.thumbs .rl #title .modes{grid-template-columns:auto auto}.thumbs .btn{min-height:52px}.thumbs.thumbs .screen{padding-left:0;padding-right:0}.thumbs .screen .menu{margin-left:0}.thumbs .screen .lnk{font-size:calc(var(--u)*17);min-height:48px;padding:0 18px}.thumbs #pause .keys{gap:calc(var(--u)*4) calc(var(--u)*14)}.thumbs #pause .keys li{font-size:calc(var(--u)*15)}.thumbs #ui[data-screen="over"] .deck,.thumbs #ui[data-screen="pause"] .deck{bottom:calc(var(--u)*8)}}.thumbs #ui[data-screen="pause"] .h-speed{display:none}.thumbs #pause .hint:not(.cr){display:none}@media (max-height:420px){.thumbs #pause .hint.cr{display:none}}.thumbs .h-step.on{pointer-events:auto}.thumbs .h-step.on>div{padding:6px 10px;background:rgba(24,38,42,.8)}.thumbs .h-hint{pointer-events:none}`;

/* What the keyboard's words are on glass. */
const WORDS = [[/\bSPACE\b/g, "JUMP"], [/\bHOLD W\b/g, "PUSH UP"], [/\bHOLD S\b/g, "HOLD DOWN"], [/\bTAP {2}A {2}D {2}A {2}D\b/g, "TAP LEFT, RIGHT"], [/\bA {2}D {2}A {2}D\b/g, "LEFT, RIGHT"], [/(^| )Z {2}/g, "$1TRICK  "], [/(^| )S {2}/g, "$1DOWN  "], [/(^| )W {2}/g, "$1UP  "], [/\bHOLD X\b/g, "HOLD TRICK"], [/(^| )X( |$)/g, "$1TRICK$2"]];
export const onGlass = (t) => WORDS.reduce((s, [a, b]) => s.replace(a, b), t);
/* "E  INTO THE LODGE      T  BACK" is a button that says one and a button that says the other. */
export const offers = (t) => { const out = []; for (const m of String(t || "").matchAll(/(?:^| {2,})([ETGV]) {2}(\S.*?)(?= {3,}|$)/g)) out.push([m[1], m[2]]); return out; };

export class Pad {
  /* o.kind: snow | bike | rally */
  constructor(game, o) {
    this.g = game; this.kind = o.kind; this.live = false; this.down = {}; this.auto = false;
    if (!web) return;
    const st = el("style"); st.textContent = CSS; document.head.append(st);
    const root = (this.root = el("div", "pad"));
    this.stick = new Stick(root, (x, y) => { this.key("KeyA", x < 0, "s"); this.key("KeyD", x > 0, "s"); if (this.kind !== "rally") { this.key("KeyW", y > 0, "s"); this.key("KeyS", y < 0, "s"); } });
    const box = el("div", "pb"); this.b = [0, 1].map((i) => { const b = el("button", "b" + i); b.type = "button"; this._hold(b, () => this.map[i][0]); box.append(b); return b; }); root.append(box);
    this.use = [0, 1].map((i) => { const b = el("button", "pu"); b.type = "button"; if (i) b.style.marginBottom = b.style.marginTop = "56px"; this._hold(b, () => (this.offer[i] ? "Key" + this.offer[i][0] : null)); root.append(b); return b; });
    const small = el("div", "ps"); for (const [k, t, l] of { snow: [["KeyP", "II", "Pause"]], bike: [["KeyP", "II", "Pause"], ["KeyG", "MAP", "Map"], ["KeyT", "UNSTICK", "Put me back on the trail"]], rally: [["KeyP", "II", "Pause"], ["KeyT", "UNSTICK", "Put me back on the road"], ["KeyC", "CAM", "Camera"]] }[o.kind]) { const b = el("button", "", t); b.type = "button"; b.setAttribute("aria-label", l); this._hold(b, () => k); small.append(b); } root.append(small);
    document.body.append(root); this.map = [["Space", "JUMP"], ["KeyX", "TRICK"]]; this.offer = [];
    window.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") this.wake(); }, { capture: true, passive: true });
    window.addEventListener("keydown", (e) => { if (e.isTrusted && this.live) this.sleep(); }, true);
    /* A finger going down is not enough for a phone to allow sound. Coming up is. */
    window.addEventListener("pointerup", (e) => { if (e.pointerType === "touch" && game._gesture) game._gesture(); }, { passive: true });
    document.addEventListener("click", (e) => this._tap(e));
    window.addEventListener("blur", () => this.release()); document.addEventListener("visibilitychange", () => { if (document.hidden) this.release(); });
    if (held()) this.wake();
    const spin = () => { requestAnimationFrame(spin); try { this.tick(); } catch (e) { if (!this.said) { this.said = 1; console.warn(e); } } }; requestAnimationFrame(spin);
  }
  wake() {
    if (this.live) return; this.live = true; document.documentElement.classList.add("thumbs");
    const ui = this.g.ui; if (ui && ui._txt && !this.txt) { this.txt = ui._txt; ui._txt = (id, v) => this.txt.call(ui, id, this.live && typeof v === "string" && /^h(Hint|Dare|Warn)/.test(id) ? (offers(v).length ? "" : onGlass(v)) : v); }
  }
  sleep() { this.live = false; this.release(); document.documentElement.classList.remove("thumbs"); this.root.classList.remove("on"); }

  /* Two things can hold the same key: it comes up when both have let go. */
  key(code, on, who = "b") {
    if (!code) return; const d = this.down[code] || (this.down[code] = new Set()), was = d.size > 0; if (on) d.add(who); else d.delete(who);
    if (d.size > 0 !== was) window.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
  }
  release() { for (const c in this.down) if (this.down[c].size) { this.down[c].clear(); window.dispatchEvent(new KeyboardEvent("keyup", { code: c, bubbles: true })); } if (this.stick) this.stick.id = null, this.stick.x = this.stick.y = 0, this.stick.drop(); }
  _hold(b, code) {
    let k = null; const up = () => { if (k) this.key(k, false, b); k = null; b.classList.remove("dn"); };
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); up(); k = code(); try { b.setPointerCapture(e.pointerId); } catch (q) { /* gone */ } b.classList.add("dn"); this.key(k, true, b); if (e.pointerType === "touch") { this.wake(); buzz(8); } });
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(n, up);
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  /* Lists of keys on the menus, and the choices that come up in a run, do what they say when you touch them. */
  _tap(e) {
    if (!this.live || !e.target.closest) return; const q = e.target.closest("li.tapkey, .h-step.on > div"); if (!q || q.hasAttribute("data-hop")) return;
    const k = q.dataset.k || (q.querySelector("kbd") || {}).textContent; if (!k) return; const code = /^[A-Z]$/.test(k) ? "Key" + k : k === "SPACE" ? "Space" : null; if (!code) return;
    window.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true })); window.dispatchEvent(new KeyboardEvent("keyup", { code, bubbles: true }));
  }

  tick() {
    if (!this.live) return; const g = this.g, st = g.st, scr = g.ui && g.ui.screenName, on = !g.paused && (g.state === "run" || g.state === "count") && scr === "hud" && !(g.link && (g.link.open || g.link.gone || g.link.over));
    if (on !== this.shown) { this.shown = on; this.root.classList.toggle("on", on); if (!on) this.release(); }
    const cam = g.camera; if (cam) { const z = cam.aspect < 1 ? 0.74 : 1; if (cam.zoom !== z) { cam.zoom = z; cam.updateProjectionMatrix(); } } // tall and narrow: stand back a bit
    if ((this.n = (this.n || 0) + 1) % 15 === 0) this._lists();
    if (!on) return;
    /* What the buttons are for just now. */
    const beat = document.querySelector('.h-stride.on, .h-game.on[data-m="dance"]'), step = document.querySelector(".h-step.on"), air = st && st.grounded === false;
    this.face(this.kind === "rally" ? [["Space", "SLIDE"], ["KeyS", "BRAKE"]] : beat ? [["KeyA", "LEFT"], ["KeyD", "RIGHT"]] : [["Space", "JUMP"], ["KeyX", "TRICK"]]);
    /* The motor is held on for you. Pull down, or brake, and it lets go. */
    const go = this.kind === "rally" ? !(this.down.KeyS && this.down.KeyS.size) : this.kind === "bike" ? !air && !step && !beat && this.stick.y >= 0 && !(st && st.crash > 0) : false;
    if (go !== this.auto) { this.auto = go; this.key("KeyW", go, "auto"); }
    const of = offers(g.run && g.run.hint); this.offer = of; this.use.forEach((b, i) => { const t = of[i] ? of[i][1] : ""; if (b.textContent !== t) b.textContent = t; b.classList.toggle("on", !!t); });
    /* Feel it: a thump for a crash, a tick for a landing from any height. */
    if (st) { const c = st.crash > 0; if (c && !this.wasC) buzz([40, 30, 60]); this.wasC = c; if (air) this.airT = (this.airT || 0) + 1; else { if (this.airT > 30 && !c) buzz(Math.min(35, this.airT / 3)); this.airT = 0; } }
  }
  how() {
    return this.kind === "rally" ? ["THE GAS IS ON. STEER LEFT AND RIGHT.", "BRAKE BEFORE A CORNER, SLIDE AROUND IT."] : this.kind === "bike" ? ["IT PEDALS ITSELF. PULL DOWN TO BRAKE.", "HOLD JUMP, LET GO ON THE LIP: BIG POP.", "IN THE AIR: TRICK, PLUS A WAY TO PUSH."] : ["LEFT AND RIGHT CARVE. PUSH UP TO TUCK.", "HOLD JUMP, LET GO ON THE LIP: BIG POP.", "IN THE AIR: TRICK, PLUS A WAY TO PUSH."];
  }
  face(m) { if (this.map[0][1] === m[0][1] && this.b[0].textContent) return; this.b.forEach((b, i) => { this.key(this.map[i][0], false, b); b.textContent = m[i][1]; }); this.map = m; }
  _lists() {
    const how = document.querySelector("#pause .hint.how") || (() => { const at = document.querySelector("#pause .hint"); if (!at) return null; const p = el("p", "hint cr how"); p.style.display = "block"; p.append(...this.how().flatMap((t, i) => (i ? [el("br"), t] : [t]))); at.before(p); return p; })(); if (how) how.hidden = false;
    const d = document.querySelector("#dkTitle span"); if (d && d.textContent === "PRESS ANY KEY") d.textContent = "TAP ANYWHERE";
    for (const c of (document.getElementById("hDare") || { children: [] }).children) { const t = onGlass(c.textContent); if (!c.children.length && t !== c.textContent) c.textContent = t; }
    const run = this.g.state === "run", ok = run ? "RLGTVCMN" : "LV";
    for (const li of document.querySelectorAll(".screen li")) { const ks = li.querySelectorAll("kbd"); if (!ks.length || li.hasAttribute("data-hop")) continue; const k = ks[0].textContent, y = k.length === 1 && ks.length === 1 && ok.includes(k) && !(this.kind === "rally" && !run); li.classList.toggle("tapkey", y); li.classList.toggle("nokey", !y); }
  }
}
