"use strict";
const L = require("../lib");

function ccrom() {
  const main = `
<div class="crom" id="crom">
  <div class="crom-hud" aria-label="Score">
    <span class="crom-hud-score"><span class="crom-hud-lab">Score</span> <b id="cromScore">0</b></span>
    <span class="crom-hud-wave" id="cromWave">Wave 1</span>
    <span class="crom-lives" id="cromLives" aria-label="3 lives"><span class="crom-hud-lab">Lives</span><i></i><i></i><i></i><i></i><i></i></span>
    <span class="crom-hud-best" id="cromBest">Best 0</span>
    <span class="crom-hud-era">1996 / 2026</span>
  </div>
  <div class="crom-screen">
    <canvas id="cromCanvas" width="960" height="540">CC-ROM. Catch the records. Avoid bombs, sad Macs, and out-of-memory windows.</canvas>
    <div class="crom-scan" aria-hidden="true"></div>
    <div class="crom-alert" id="cromAlert" role="dialog" aria-modal="true" aria-labelledby="cromAlertTitle">
      <div class="crom-alert-row">
        <div class="crom-alert-icon" id="cromAlertIcon" aria-hidden="true">
          <svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="#111"/><circle cx="24" cy="24" r="5" fill="#ddd"/><path d="M16 14a16 16 0 0 1 18 6" fill="none" stroke="#fff" stroke-width="2" opacity=".7"/></svg>
        </div>
        <div class="crom-alert-copy">
          <p class="crom-alert-kicker" id="cromAlertKicker">Desk accessory</p>
          <h1 id="cromAlertTitle">CC-ROM</h1>
          <p id="cromAlertBody">You are the disc. Catch the records before the desktop gives out. Bombs, sad Macs, and out-of-memory windows cost a life.</p>
          <p class="crom-alert-note" id="cromAlertNote">The catalogue plays underneath, shuffled into a new order every time. Pointer or arrow keys. Space pauses the game. The record keeps going.</p>
          <p class="crom-alert-score" id="cromAlertScore" hidden></p>
        </div>
      </div>
      <div class="crom-alert-actions">
        <a class="crom-btn" id="cromAlertAlt" href="/library" hidden>Library</a>
        <button type="button" class="crom-btn crom-btn-default" id="cromAlertGo">Play</button>
      </div>
    </div>
  </div>
  <section class="crom-cd" aria-label="CD Audio Player">
    <div class="crom-sleeve" aria-hidden="true">
      <img id="cromArt" alt="" width="72" height="72"/>
      <span class="crom-hole"></span>
    </div>
    <div class="crom-lcd">
      <p class="crom-lcd-top">
        <span id="cromLcdCat">SHUF</span>
        <span id="cromLcdTime">–:––</span>
        <span class="crom-led is-on" id="cromLed">RANDOM</span>
      </p>
      <a class="crom-lcd-title" id="cromLcdTitle" href="/library">Press play</a>
      <p class="crom-lcd-by" id="cromLcdBy">Club Copy · the catalogue, shuffled</p>
    </div>
    <div class="crom-transport">
      <button type="button" id="cromPrev" aria-label="Previous track"><span aria-hidden="true">|◀</span></button>
      <button type="button" class="crom-play" id="cromMusic" aria-label="Play music" aria-pressed="false"><span aria-hidden="true">▶</span></button>
      <button type="button" id="cromNext" aria-label="Next track"><span aria-hidden="true">▶|</span></button>
      <button type="button" class="is-on" id="cromShuffle" aria-pressed="true" aria-label="Shuffle the catalogue again">SHUF</button>
      <label class="crom-vol">VOL <input id="cromVol" type="range" min="0" max="100" value="80" aria-label="Volume"/></label>
    </div>
  </section>
</div>
<noscript><p class="page-lede">CC-ROM needs JavaScript. The records are in the <a href="/library">library</a>.</p></noscript>`;
  return L.page({
    title: "CC-ROM",
    winTitle: "CC-ROM",
    description: "CC-ROM is a Club Copy desk accessory. A 1996 Macintosh game, with the catalogue shuffled underneath.",
    path: "/cc-rom",
    bodyClass: "cc-rom",
    main,
    styles: ["/css/cc-rom.css?v=1"],
    scripts: ["cc-rom.js"],
  });
}

module.exports = ccrom;
