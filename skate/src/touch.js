import { Stick, buzz, held } from "../../js/play/pad.js";

/* Thumb controls for phones and tablets: a floating stick on the left, two buttons on the right. */

const BUTTONS = [["trick", "TRICK"], ["jump", "JUMP"]];

/* The same two, in the water and on foot. */
const WATER = { paddle: ["DIVE", "UP"], ride: ["TRICK", "POP"], air: ["TRICK", "POP"], foot: ["HOP ON", "JUMP"] };

export class Touch {
  constructor(root, input) {
    this.input = input;
    input.touched = false;
    if (!root) return;
    window.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch" || input.touched) return; input.touched = true; document.body.classList.add("touch"); }, { capture: true });

    this.stick = new Stick(root, (x, y) => { input.stick.x = x; input.stick.y = y; });
    const wake = () => { input.touched = true; document.body.classList.add("touch"); };
    if (held()) wake();

    /* A way into another game, or the ferry: only there when there is one. */
    const door = (this.door = document.createElement("button"));
    door.type = "button"; door.className = "door"; door.hidden = true;
    door.addEventListener("click", () => input.command("use"));
    root.append(door);

    const box = document.createElement("div"); box.className = "btns";
    for (const [a, label] of BUTTONS) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tb " + a; b.textContent = label;
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add("on"); buzz(6); input.set(a, true, "touch"); });
      const up = () => { b.classList.remove("on"); input.set(a, false, "touch"); };
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
      b.addEventListener("contextmenu", (e) => e.preventDefault());
      box.append(b);
    }
    root.append(box);
    this.box = box;
    for (const [c, label] of [["pause", "II"], ["restart", "R"]]) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tc " + c; b.textContent = label; b.setAttribute("aria-label", c === "pause" ? "Pause" : "Start over");
      b.addEventListener("click", () => input.command(c));
      root.append(b);
    }
  }

  /* text: where it goes, or null. */
  way(text) { if (!this.door) return; const t = text || ""; if (this.door.textContent !== t) this.door.textContent = t; this.door.hidden = !t; }

  /* The thumb is let go of when a screen comes up over the game. */
  drop() { if (this.stick && this.stick.id !== null) this.stick.drop(); }

  water(mode) {
    if (!this.box || this.mode === mode) return;
    this.mode = mode;
    [...this.box.children].forEach((b, i) => { b.textContent = WATER[mode] ? WATER[mode][i] : BUTTONS[i][1]; });
  }
}
