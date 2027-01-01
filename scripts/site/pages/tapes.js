"use strict";
const L = require("../lib");
const { tapeFilterBar } = require("../lanes");
const W = require("../rooms");
const { esc, attr } = L;

module.exports = function tapes(data) {
  const skel = '<span class="mix-skel" aria-hidden="true"></span>'.repeat(10);
  const t = data.mixtapes.tapes[0];
  const main = `
<header class="page-head">
  ${L.crumbs([["/", "Home"], [null, "Mixtapes"]])}
  <h1 class="page-title">Mixtapes</h1>
  <p class="page-lede">Long sets from LT Drifta, streamed from SoundCloud. Tap a cover to play. <a href="https://soundcloud.com/ltdrifta" rel="noopener noreferrer">@ltdrifta ↗</a></p>
</header>
${t ? `<button type="button" class="mix-lead" data-mix-lead><img src="${attr(t.cover)}" alt="" width="500" height="500" referrerpolicy="no-referrer"/><span><span class="mix-lead-line">Newest mix</span><b>${esc(t.title)}</b><span class="mix-lead-line" data-mix-lead-line>${esc([t.dj, t.runtime, t.year].filter(Boolean).join(", "))}</span><span class="btn btn-solid" data-mix-lead-key>Play</span></span></button>` : ""}
${tapeFilterBar()}
<p class="tapes-now mono" data-tapes-now role="status" hidden></p>
<section class="sec sec--tight" aria-label="All mixtapes">
  <div class="tapes-grid" data-tapes-grid aria-busy="true">${skel}</div>
</section>
<noscript><p class="page-lede">Mixtapes need JavaScript. Listen at <a href="https://soundcloud.com/ltdrifta" rel="noopener noreferrer">soundcloud.com/ltdrifta</a>.</p></noscript>
`;
  return L.page({
    title: "Mixtapes",
    description: "Long DJ sets from LT Drifta, streamed from SoundCloud through the Club Copy player.",
    path: "/tapes",
    bodyClass: "mixtapes-page",
    main,
    styles: W.STYLES,
    scripts: ["cc.js", "lanes.js", "tapes.js"],
  });
};
