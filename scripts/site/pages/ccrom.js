"use strict";
const L = require("../lib");

function ccrom() {
  const main = `
<div class="crom" id="crom">
  <div class="crom-hud">
    <span class="crom-hud-score">Score <b id="cromScore">0</b></span>
    <span class="crom-combo" id="cromCombo" aria-live="polite"></span>
    <span class="crom-hud-best">Best <b id="cromBest">0</b></span>
    <button type="button" class="crom-sound" id="cromSound" aria-pressed="true" aria-label="Sound">
      <svg class="crom-sound-on" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.6 3.8a6 6 0 0 1 0 8.4" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>
      <svg class="crom-sound-off" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 5.5l4 5M15 5.5l-4 5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>
    </button>
  </div>
  <div class="crom-screen">
    <canvas id="cromCanvas" width="960" height="540">CC-ROM. Dodge the bombs. Catch the happy Macs.</canvas>
    <div class="crom-scan" aria-hidden="true"></div>
    <div class="crom-alert" id="cromAlert" role="dialog" aria-modal="true" aria-labelledby="cromAlertTitle">
      <div class="crom-alert-row">
        <div class="crom-alert-icon" id="cromAlertIcon" aria-hidden="true"></div>
        <div class="crom-alert-copy">
          <h1 id="cromAlertTitle">CC-ROM</h1>
          <p id="cromAlertBody">Dodge the bombs. Catch the happy Macs.</p>
          <p class="crom-alert-score" id="cromAlertScore" hidden></p>
          <p class="crom-alert-keys" id="cromAlertKeys">Pointer or ← → to move</p>
        </div>
      </div>
      <div class="crom-alert-actions">
        <button type="button" class="crom-btn crom-btn-default" id="cromAlertGo">Start</button>
      </div>
    </div>
  </div>
</div>
<noscript><p class="page-lede">CC-ROM needs JavaScript.</p></noscript>`;
  return L.page({
    title: "CC-ROM",
    winTitle: "CC-ROM",
    description: "CC-ROM. Dodge the bombs, catch the happy Macs. A Club Copy desk accessory.",
    path: "/cc-rom",
    bodyClass: "cc-rom",
    main,
    styles: ["/css/cc-rom.css?v=2"],
    scripts: ["cc-rom.js"],
  });
}

module.exports = ccrom;
