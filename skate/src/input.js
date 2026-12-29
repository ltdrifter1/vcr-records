/* Keyboard, gamepad and touch, merged into one set of actions.
   Physics runs at a fixed step, so presses are queued: a tap shorter than a frame still counts. */

const KEYS = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  Space: "jump",
  KeyX: "trick", KeyJ: "trick", // one button for the lot: see simple.js
  KeyZ: "flip", KeyK: "grab",
  ShiftLeft: "grind", ShiftRight: "grind", KeyL: "grind", KeyC: "grind",
};
const COMMANDS = { KeyR: "restart", Tab: "map", KeyG: "map", Escape: "pause", KeyP: "pause", KeyE: "use", KeyM: "music", KeyN: "next", KeyB: "sfx", Enter: "ok", NumpadEnter: "ok", Backspace: "back" };
const PAD = [[0, "jump"], [2, "trick"], [1, "grab"], [3, "grind"], [7, "grind"], [12, "up"], [13, "down"], [14, "left"], [15, "right"]];
const PAD_CMD = [[9, "pause"], [8, "restart"], [5, "next"], [4, "map"]];

const ACTIONS = ["left", "right", "up", "down", "jump", "trick", "flip", "grab", "grind"];

export class Input {
  /* command(name): one-shot things. menu(action): directions and confirm while playing is false. */
  constructor(target, command, menu) {
    this.command = command;
    this.menu = menu;
    this.playing = false;
    this.device = "keys";
    this.held = {}; // action -> set of sources holding it
    this.now = {};
    this.queue = {};
    for (const a of ACTIONS) { this.held[a] = new Set(); this.now[a] = false; this.queue[a] = []; }
    this.out = { x: 0, y: 0, jump: false, flip: false, grab: false, grind: false, jumpP: false, jumpR: false, flipP: false, grabP: false, grindP: false, trick: false, trickP: false };
    this.padWas = {};
    this.stick = { x: 0, y: 0 };

    target.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      /* Typing a name is typing, not skating. */
      const box = document.activeElement;
      if (box && box.tagName === "INPUT") { if (e.code !== "Escape" && e.code !== "Enter" && e.code !== "NumpadEnter") return; box.blur(); e.preventDefault(); if (e.code !== "Escape") this.command("typed"); return; }
      /* Leave real links and buttons their Enter key; the game never needs focus to work. */
      const onControl = document.activeElement && document.activeElement.matches && document.activeElement.matches("a, button");
      if (onControl && !this.playing && (e.code === "Enter" || e.code === "Space")) return;
      const a = KEYS[e.code], c = COMMANDS[e.code];
      if (!a && !c) return;
      /* While you skate Tab flicks the map open and shut. In a menu it belongs to the browser, for walking the buttons. */
      if (e.code === "Tab" && !this.playing && (!this.peek || onControl)) return;
      if (c && !e.repeat) this.peek = e.code === "Tab" && this.playing;
      e.preventDefault();
      if (e.repeat) { if (a && !this.playing && a !== "jump") this.menu(a); return; }
      this.device = "keys";
      if (a) this.set(a, true, e.code);
      if (c) this.command(c);
    });
    target.addEventListener("keyup", (e) => { const a = KEYS[e.code]; if (a) this.set(a, false, e.code); });
    target.addEventListener("blur", () => this.release());
  }

  set(a, down, src) {
    const h = this.held[a], was = h.size > 0;
    if (down) h.add(src); else h.delete(src);
    const is = h.size > 0;
    if (was === is) return;
    if (this.playing) this.queue[a].push(is);
    else { this.now[a] = is; if (is) this.menu(a); }
  }

  release() {
    for (const a of ACTIONS) { if (this.held[a].size) { this.held[a].clear(); this.queue[a].push(false); } }
    this.stick.x = this.stick.y = 0;
  }

  /* Forget edges, keep what is physically held. Used when a run starts. */
  begin() {
    this.playing = true;
    for (const a of ACTIONS) { this.queue[a].length = 0; this.now[a] = a === "jump" || a === "flip" || a === "grab" || a === "trick" ? false : this.held[a].size > 0; }
  }

  end() { this.playing = false; for (const a of ACTIONS) { this.queue[a].length = 0; this.now[a] = false; } }

  /* One physics step's worth. */
  sample() {
    const o = this.out, n = this.now, q = this.queue;
    o.jumpP = o.jumpR = o.flipP = o.grabP = o.grindP = o.trickP = false;
    for (const a of ACTIONS) {
      if (!q[a].length) continue;
      const v = q[a].shift();
      if (v === n[a]) continue;
      n[a] = v;
      if (v) { if (a === "jump") o.jumpP = true; else if (a === "trick") o.trickP = true; else if (a === "flip") o.flipP = true; else if (a === "grab") o.grabP = true; else if (a === "grind") o.grindP = true; }
      else if (a === "jump") o.jumpR = true;
    }
    o.x = (n.right ? 1 : 0) - (n.left ? 1 : 0) || this.stick.x;
    o.y = (n.up ? 1 : 0) - (n.down ? 1 : 0) || this.stick.y;
    o.jump = n.jump; o.flip = n.flip; o.grab = n.grab; o.grind = n.grind; o.trick = n.trick;
    return o;
  }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) if (p && p.connected && p.mapping === "standard") { pad = p; break; }
    if (!pad) return;
    const w = this.padWas;
    const press = (i, on, off) => {
      const v = !!(pad.buttons[i] && pad.buttons[i].pressed);
      if (v === !!w[i]) return;
      w[i] = v;
      if (v) { this.device = "pad"; on(); } else if (off) off();
    };
    for (const [i, a] of PAD) press(i, () => { this.set(a, true, "pad" + i); if (!this.playing && a === "jump") this.command("ok"); if (!this.playing && a === "grab") this.command("back"); }, () => this.set(a, false, "pad" + i));
    for (const [i, c] of PAD_CMD) press(i, () => this.command(c));
    const dead = (v) => (Math.abs(v) < 0.42 ? 0 : Math.sign(v));
    const ax = [["left", dead(pad.axes[0]) < 0], ["right", dead(pad.axes[0]) > 0], ["up", dead(pad.axes[1]) < 0], ["down", dead(pad.axes[1]) > 0]];
    for (const [a, v] of ax) if (v !== !!w[a]) { w[a] = v; this.device = "pad"; this.set(a, v, "axis"); }
  }
}
