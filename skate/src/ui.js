/* Interface kit. Everything is drawn on one 360-line canvas that goes through the same CRT as the game.
   Every clickable thing also gets a real, invisible <button> or <a> on top, so mouse, touch and screen readers work. */

import { rng, stamp } from "./textures.js";

export const C = {
  ink: "#161b1b", ink2: "#232a29", grey: "#6d7a76", mist: "#a8b5ae", paper: "#dcd7c6", white: "#efecdf",
  aqua: "#86b0a6", aquaD: "#4e7970", green: "#7d9475", rust: "#c9603f", rustD: "#8f3f2a", gold: "#d8b45c",
};

export const fmt = (n) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const clock = (s) => { const t = Math.max(0, Math.ceil(s - 1e-6)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };

const ARROWS = { "←": "l", "→": "r", "↑": "u", "↓": "d" };
const FACE = { big: (s) => `italic ${s}px Changa`, ui: (s) => `700 ${s}px Chakra`, pen: (s) => `${s}px Marker` };

export class UI {
  constructor(console_, layer, logos) {
    this.con = console_;
    this.x = console_.ui.getContext("2d");
    this.layer = layer;
    this.logos = logos;
    this.tints = {};
    this.hits = [];
    this.nodes = new Map();
    const c = document.createElement("canvas"); c.width = c.height = 96;
    const x = c.getContext("2d"), r = rng(88);
    for (let i = 0; i < 1500; i++) { x.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.07})` : `rgba(0,0,0,${r() * 0.16})`; x.fillRect((r() * 96) | 0, (r() * 96) | 0, 1 + ((r() * 2) | 0), 1); }
    this.grain = c;
  }

  get W() { return this.con.uiW; }
  get H() { return this.con.uiH; }

  begin() {
    this.x.setTransform(1, 0, 0, 1, 0, 0);
    this.x.globalAlpha = 1;
    this.x.clearRect(0, 0, this.W, this.H);
    this.x.textBaseline = "alphabetic";
    this.hits.length = 0;
  }

  end() { this.con.uiTex.needsUpdate = true; this.sync(); }

  /* o: face, size, col, align, shadow (px or false), out (outline colour), alpha, max */
  text(s, x, y, o = {}) {
    const c = this.x;
    c.font = FACE[o.face || "ui"](o.size || 10);
    c.textAlign = o.align || "left";
    if (o.alpha !== undefined) c.globalAlpha = o.alpha;
    if (o.max && c.measureText(s).width > o.max) { while (s.length > 1 && c.measureText(s + "…").width > o.max) s = s.slice(0, -1).trimEnd(); s += "…"; }
    const sh = o.shadow === undefined ? (o.face === "big" ? 2 : 1) : o.shadow;
    if (o.out) { c.strokeStyle = o.out; c.lineWidth = o.outW || 4; c.lineJoin = "round"; c.miterLimit = 2; c.strokeText(s, x, y); if (sh) c.strokeText(s, x + sh, y + sh); }
    if (sh) { c.fillStyle = o.shade || C.ink; c.fillText(s, x + sh, y + sh); }
    c.fillStyle = o.col || C.white;
    c.fillText(s, x, y);
    if (o.alpha !== undefined) c.globalAlpha = 1;
    return c.measureText(s).width;
  }

  width(s, face, size) { this.x.font = FACE[face](size); return this.x.measureText(s).width; }

  wrap(s, face, size, max) {
    const out = [];
    let line = "";
    for (const w of s.split(" ")) { const t = line ? line + " " + w : w; if (line && this.width(t, face, size) > max) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line);
    return out;
  }

  rect(x, y, w, h, col, a) { const c = this.x; if (a !== undefined) c.globalAlpha = a; c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); if (a !== undefined) c.globalAlpha = 1; }

  /* Dirty panel with a hard bevel. */
  panel(x, y, w, h, o = {}) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    this.rect(x, y, w, h, o.col || C.ink, o.a === undefined ? 0.86 : o.a);
    const c = this.x;
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    c.globalAlpha = o.grain === undefined ? 0.8 : o.grain;
    for (let j = y; j < y + h; j += 96) for (let i = x; i < x + w; i += 96) c.drawImage(this.grain, i, j);
    c.restore();
    if (o.edge !== false) { this.rect(x, y, w, 1, o.hi || "#7f8f89", 0.55); this.rect(x, y, 1, h, o.hi || "#7f8f89", 0.35); this.rect(x, y + h - 1, w, 1, "#000", 0.6); this.rect(x + w - 1, y, 1, h, "#000", 0.6); }
  }

  /* Dymo strip: small caps on a solid tab. Returns its width. */
  tab(s, x, y, o = {}) {
    const size = o.size || 9, w = Math.ceil(this.width(s, "ui", size)) + 8, h = size + 4;
    const left = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
    this.rect(left, y, w, h, o.bg || C.rust);
    this.text(s, Math.round(left) + 4, y + size + 1, { size, col: o.col || C.white, shadow: 0 });
    return w;
  }

  key(s, x, y) {
    const w = this.keyW(s);
    this.rect(x, y, w, 13, C.paper); this.rect(x, y + 11, w, 2, "#8d897a"); this.rect(x, y, w, 1, "#fff", 0.6);
    if (ARROWS[s]) this.arrow(x + w / 2, y + 5.5, ARROWS[s], 3.6, C.ink);
    else this.text(s, x + w / 2, y + 9.5, { size: 9, col: C.ink, align: "center", shadow: 0 });
    return w;
  }

  keyW(s) { return ARROWS[s] ? 13 : Math.max(13, Math.ceil(this.width(s, "ui", 9)) + 7); }

  /* Right-aligned trick input such as "↓ ← J", arrows drawn rather than typed. */
  how(s, x, y, col) {
    for (const t of s.split(" ").reverse()) {
      if (ARROWS[t]) { this.arrow(x - 4, y - 3.5, ARROWS[t], 3.4, col); x -= 11; }
      else { this.text(t, x, y, { size: 9, align: "right", col, shadow: 0 }); x -= this.width(t, "ui", 9) + 4; }
    }
  }

  /* A row of alternating keys (in brackets) and words: "[SPACE] ollie". */
  keys(s, x, y, o = {}) {
    let w = 0;
    const parts = s.split(/(\[[^\]]+\])/).filter(Boolean);
    const draw = (go, x0) => {
      let at = x0;
      for (const p of parts) {
        if (p[0] === "[") { const k = p.slice(1, -1); at += go ? this.key(k, at, y - 9.5) : this.keyW(k); at += 3; }
        else { const t = p.trim(); if (!t) { at += 2; continue; } if (go) this.text(t, at + 1, y, { size: o.size || 10, col: o.col || C.paper }); at += this.width(t, "ui", o.size || 10) + 8; }
      }
      return at - x0;
    };
    w = draw(false, 0);
    draw(true, o.align === "center" ? Math.round(x - w / 2) : o.align === "right" ? x - w : x);
    return w;
  }

  logo(name, x, y, w, col = C.white, a = 1) {
    const img = this.logos[name], h = Math.round((w * img.height) / img.width), k = name + w + col;
    if (!this.tints[k]) this.tints[k] = stamp(img, w, h, col);
    this.x.globalAlpha = a;
    this.x.drawImage(this.tints[k], Math.round(x), Math.round(y));
    this.x.globalAlpha = 1;
    return h;
  }

  /* Spinning 45 used as the menu cursor and in the score table. */
  disc(x, y, r, spin, label = C.rust) {
    const c = this.x;
    const ring = (q, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); };
    ring(r, "#0e1212"); ring(r * 0.78, "#2a3130"); ring(r * 0.72, "#0e1212"); ring(r * 0.46, label); ring(r * 0.14, "#0e1212");
    c.strokeStyle = "rgba(240,240,225,.55)"; c.lineWidth = Math.max(1, r * 0.14);
    c.beginPath(); c.arc(x, y, r * 0.62, spin, spin + 0.7); c.stroke();
    c.beginPath(); c.arc(x, y, r * 0.62, spin + Math.PI, spin + Math.PI + 0.7); c.stroke();
  }

  lock(x, y, col = C.grey) { const c = this.x; c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath(); c.arc(x + 4, y + 4, 2.6, Math.PI, 0); c.stroke(); this.rect(x, y + 4, 8, 6, col); }

  tick(x, y, col = C.aqua) { const c = this.x; c.strokeStyle = C.ink; c.lineWidth = 4; const p = () => { c.beginPath(); c.moveTo(x, y + 4); c.lineTo(x + 3, y + 7); c.lineTo(x + 9, y); c.stroke(); }; p(); c.strokeStyle = col; c.lineWidth = 2; p(); }

  arrow(x, y, dir, s = 5, col = C.white) {
    const c = this.x;
    c.fillStyle = col; c.beginPath();
    if (dir === "l") { c.moveTo(x - s, y); c.lineTo(x + s * 0.6, y - s); c.lineTo(x + s * 0.6, y + s); }
    else if (dir === "r") { c.moveTo(x + s, y); c.lineTo(x - s * 0.6, y - s); c.lineTo(x - s * 0.6, y + s); }
    else if (dir === "u") { c.moveTo(x, y - s); c.lineTo(x - s, y + s * 0.6); c.lineTo(x + s, y + s * 0.6); }
    else { c.moveTo(x, y + s); c.lineTo(x - s, y - s * 0.6); c.lineTo(x + s, y - s * 0.6); }
    c.fill();
  }

  /* id must be stable between frames. o: href, hover */
  hit(id, x, y, w, h, label, fn, o = {}) { this.hits.push({ id, x, y, w, h, label, fn, href: o.href, hover: o.hover, blank: o.blank, mute: o.mute, field: o.field }); }

  /* Somewhere to type: a real text box, invisible like the buttons, with what is in it drawn here. set(text) gives back what to keep. */
  field(id, x, y, w, h, label, value, set, o = {}) {
    const n = this.nodes.get(id), on = !!n && document.activeElement === n.el, size = o.size || 20;
    this.rect(x, y, w, h, on ? C.ink2 : C.ink, 0.95); this.rect(x, y + h - 2, w, 2, on ? C.gold : o.sel ? C.rust : C.grey);
    const tw = value ? this.text(value, x + 9, y + h - 8, { face: "big", size, col: C.white }) : 0;
    if (!value) this.text(on ? "" : o.empty || "", x + 9, y + h - 9, { size: 10, col: C.grey, shadow: 0 });
    if (on && Math.floor(performance.now() / 450) % 2) this.rect(x + 10 + tw, y + 6, 2, h - 13, C.gold);
    this.hit(id, x, y, w, h, label, set, { field: { value, max: o.max || 10 }, hover: o.hover });
  }

  focus(id) { const n = this.nodes.get(id); if (n) { n.el.focus(); if (n.el.select) n.el.select(); } }

  sync() {
    const k = this.con.scale, seen = new Set();
    for (const h of this.hits) {
      seen.add(h.id);
      let n = this.nodes.get(h.id);
      const tag = h.field ? "input" : h.href ? "a" : "button";
      if (!n || n.el.tagName !== tag.toUpperCase()) {
        if (n) n.el.remove();
        const el = document.createElement(tag);
        if (!h.href) el.type = h.field ? "text" : "button";
        if (h.field) {
          Object.assign(el, { maxLength: h.field.max, autocomplete: "off", spellcheck: false, enterKeyHint: "done" });
          el.setAttribute("autocapitalize", "characters"); el.setAttribute("autocorrect", "off"); el.setAttribute("data-1p-ignore", "");
          el.addEventListener("input", () => { const v = n.h.fn(el.value); if (v !== el.value) el.value = v; });
        }
        if (h.mute) { el.tabIndex = -1; el.setAttribute("aria-hidden", "true"); } // a pointer target only
        n = { el, h, box: "" };
        if (!h.field) el.addEventListener("click", (e) => { if (n.h.fn) n.h.fn(e); if (!n.h.href) el.blur(); });
        el.addEventListener("pointerenter", () => { if (n.h.hover) n.h.hover(); });
        this.layer.appendChild(el);
        this.nodes.set(h.id, n);
      }
      n.h = h;
      if (h.field && document.activeElement !== n.el && n.el.value !== h.field.value) n.el.value = h.field.value;
      const box = [h.x, h.y, h.w, h.h].map((v) => Math.round(v * k)).join();
      if (box !== n.box) { n.box = box; const [l, t, w, q] = box.split(","); n.el.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${q}px`; }
      if (n.label !== h.label) { n.label = h.label; n.el.setAttribute("aria-label", h.label); n.el.title = h.href ? h.label : ""; }
      if (h.href && n.href !== h.href) { n.href = h.href; n.el.href = h.href; if (h.blank) { n.el.target = "_blank"; n.el.rel = "noopener"; } else n.el.removeAttribute("target"); }
    }
    for (const [id, n] of this.nodes) if (!seen.has(id)) { n.el.remove(); this.nodes.delete(id); }
  }
}
