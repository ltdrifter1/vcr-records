"use strict";
const L = require("../lib");

const STICKER = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.2l1.9 4.3 4.6.4-3.5 3 1.1 4.6L8 11l-4.1 2.5 1.1-4.6-3.5-3 4.6-.4z" fill="#ff2bd6" stroke="#000" stroke-linejoin="round"/></svg>`;

function boardroom() {
  const main = `
<div class="brd" id="brd">
  <div class="brd-hud">
    <span class="brd-hud-score"><span class="brd-hud-lab">Score</span> <b id="brdScore">0</b></span>
    <span class="brd-hud-mult" id="brdMult" title="Rank multiplier">×1</span>
    <span class="brd-hud-flop" title="Stickers">${STICKER}<b id="brdFlop">0</b></span>
    <span class="brd-hud-dist"><b id="brdDist">0</b> m</span>
    <span class="brd-lives" id="brdLives" aria-label="Boards left"></span>
    <span class="brd-hud-goal" id="brdGoal" hidden></span>
    <span class="brd-hud-end">
      <button type="button" class="brd-tool" id="brdSound" aria-pressed="true" aria-label="Sound">
        <svg class="brd-sound-on" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.6 3.8a6 6 0 0 1 0 8.4" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>
        <svg class="brd-sound-off" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 5.5l4 5M15 5.5l-4 5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>
      </button>
      <button type="button" class="brd-tool" id="brdPause" aria-label="Pause">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z"/></svg>
      </button>
    </span>
  </div>
  <div class="brd-screen" id="brdScreen">
    <canvas id="brdWorld" width="960" height="540" aria-hidden="true"></canvas>
    <canvas id="brdCanvas" width="960" height="540">Boardroom. Skate, snow and surf. Third-person 3D.</canvas>
    <div class="brd-scan" aria-hidden="true"></div>
    <div class="brd-toasts" id="brdToasts" aria-live="polite"></div>
    <p class="brd-hint" id="brdHint" hidden></p>
    <section class="brd-dlg" id="brdDlg" role="dialog" aria-modal="true" aria-labelledby="brdDlgTitle">
      <div class="brd-dlg-bar"><h1 class="brd-dlg-title" id="brdDlgTitle">Boardroom</h1></div>
      <div class="brd-dlg-body" id="brdDlgBody"><p>Loading…</p></div>
    </section>
  </div>
</div>
<noscript><p class="page-lede">Boardroom needs JavaScript.</p></noscript>`;
  return L.page({
    title: "Boardroom",
    winTitle: "Boardroom",
    description: "Boardroom. Skate the street, ride the peak, surf the swell in third person. Time the landing. A Club Copy desk accessory.",
    path: "/boardroom",
    bodyClass: "boardroom",
    main,
    styles: ["/css/boardroom.css?v=8"],
    scripts: ["boardroom-core.js", "boardroom-3d.js", "boardroom.js"],
    scriptVersion: "brd8",
  });
}

module.exports = boardroom;
