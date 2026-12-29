/* Thumb controls for phones and tablets: a floating stick on the left, four buttons on the right. */

const BUTTONS = [["grind", "GRIND"], ["grab", "GRAB"], ["flip", "FLIP"], ["jump", "OLLIE"]];

/* The same four buttons, in the water. */
const WATER = { paddle: ["DIVE", "GRAB", "FLIP", "UP"], ride: ["TUBE", "GRAB", "NOSE", "POP"], air: ["TUBE", "GRAB", "FLIP", "POP"] };

export class Touch {
  constructor(root, input) {
    this.input = input;
    input.touched = false;
    if (!root) return;
    window.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch" || input.touched) return; input.touched = true; document.body.classList.add("touch"); }, { capture: true });

    const pad = document.createElement("div"), nub = document.createElement("i");
    pad.className = "stick"; pad.append(nub);
    let id = null, ox = 0, oy = 0;
    const move = (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - ox, dy = e.clientY - oy, l = Math.hypot(dx, dy), k = Math.min(1, 44 / (l || 1));
      nub.style.transform = `translate(${dx * k}px,${dy * k}px)`;
      const on = l > 13, a = Math.atan2(-dy, dx), x = Math.cos(a), y = Math.sin(a);
      input.stick.x = on && Math.abs(x) > 0.38 ? Math.sign(x) : 0;
      input.stick.y = on && Math.abs(y) > 0.5 ? Math.sign(y) : 0;
    };
    const drop = (e) => { if (e.pointerId !== id) return; id = null; input.stick.x = input.stick.y = 0; nub.style.transform = ""; };
    pad.addEventListener("pointerdown", (e) => { e.preventDefault(); id = e.pointerId; pad.setPointerCapture(id); const r = pad.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2; move(e); });
    pad.addEventListener("pointermove", move);
    pad.addEventListener("pointerup", drop); pad.addEventListener("pointercancel", drop);
    root.append(pad);

    const box = document.createElement("div"); box.className = "btns";
    for (const [a, label] of BUTTONS) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tb " + a; b.textContent = label;
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add("on"); input.set(a, true, "touch"); });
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

  water(mode) {
    if (!this.box || this.mode === mode) return;
    this.mode = mode;
    [...this.box.children].forEach((b, i) => { b.textContent = WATER[mode] ? WATER[mode][i] : BUTTONS[i][1]; });
  }
}
