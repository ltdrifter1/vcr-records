"use strict";
/* /decks and /crate. Both are filled in by their own scripts from
   data/catalog.json, data/dj.json and what is kept in the browser. */
const L = require("../lib");

function deck(i) {
  const n = i ? "B" : "A";
  const keys = i ? ["U", "I", "O", "P"] : ["Q", "W", "E", "R"];
  return `<section class="dk-deck" data-deck="${i}" aria-label="Deck ${n}">
      <header class="dk-tag"><b class="dk-letter">${n}</b><p class="dk-name"><a data-dk="title" href="/library">Empty</a><span data-dk="by">Pick a record below</span></p></header>
      <div class="dk-platter" data-dk="platter" title="Drag to scratch"><div class="dk-disc" data-dk="disc"><img data-dk="label" src="/apple-touch-icon.png" alt="" width="160" height="160" draggable="false" hidden/><i></i></div></div>
      <canvas class="dk-over" data-dk="over" height="30" title="Click to jump"></canvas>
      <p class="dk-facts"><span data-dk="bpm">--</span><span data-dk="key"></span><span data-dk="time">0:00</span></p>
      <div class="dk-keys">
        <button type="button" class="btn dk-play" data-do="play" aria-pressed="false">Play<kbd>${keys[0]}</kbd></button>
        <button type="button" class="btn" data-do="cue" title="Stopped: set the cue here. Playing: go back to it.">Cue<kbd>${keys[1]}</kbd></button>
        <button type="button" class="btn" data-do="sync" aria-pressed="false" title="Match the other deck's tempo and beat">Sync<kbd>${keys[2]}</kbd></button>
        <button type="button" class="btn" data-do="pull" title="Rewind and drop it again">Rewind<kbd>${keys[3]}</kbd></button>
      </div>
      <div class="dk-pitch"><button type="button" class="btn" data-bend="-1" aria-label="Slow deck ${n} down for a moment">−</button><label><span class="sr-only">Pitch, deck ${n}</span><input type="range" min="-1200" max="1200" step="5" value="0" data-dk="pitch"/></label><button type="button" class="btn" data-bend="1" aria-label="Speed deck ${n} up for a moment">+</button><output data-dk="pct">0.0%</output></div>
      <div class="dk-kills" role="group" aria-label="Kills, deck ${n}">
        <button type="button" class="btn" data-kill="0" aria-pressed="false">Low</button><button type="button" class="btn" data-kill="1" aria-pressed="false">Mid</button><button type="button" class="btn" data-kill="2" aria-pressed="false">High</button>
      </div>
    </section>`;
}

function decks() {
  const main = `
<h1 class="sr-only">The Decks</h1>
<div class="dk" data-decks data-v="${L.VERSION}">
  <section class="dk-mix" data-dk-mix hidden aria-label="A mix"></section>
  <div class="dk-waves" aria-hidden="true"><canvas data-wave="0"></canvas><canvas data-wave="1"></canvas><i></i></div>
  <div class="dk-rig">
    ${deck(0)}
    ${deck(1)}
  </div>
  <div class="dk-fade"><b>A</b><label><span class="sr-only">Crossfader</span><input type="range" min="0" max="1000" step="1" value="500" data-fader list="dkMid"/></label><b>B</b><datalist id="dkMid"><option value="500"></option></datalist></div>
  <div class="dk-tape"><button type="button" class="btn dk-rec" data-rec aria-pressed="false"><i aria-hidden="true"></i><span>Record a mix</span></button><p data-say role="status">Two records, one crossfader. Put one on each deck.</p><button type="button" class="btn dk-vis" data-open="visuals">Visuals</button></div>
</div>
<section class="sec dk-shelf" aria-labelledby="dk-shelf">
  <header class="sec-head"><h2 class="sec-title" id="dk-shelf">Record box</h2>
    <div class="dk-filter"><label class="sr-only" for="dkFind">Find a tune</label><input type="search" id="dkFind" placeholder="Find a tune" autocomplete="off"/><div role="group" aria-label="Show"><button type="button" class="btn" data-show="all" aria-pressed="true">All</button><button type="button" class="btn" data-show="fits" aria-pressed="false">Fits</button><button type="button" class="btn" data-show="crate" aria-pressed="false">Crate</button></div></div>
  </header>
  <ol class="dk-list" data-list></ol>
  <noscript><p>The decks need JavaScript.</p></noscript>
</section>
<section class="sec dk-mine" data-mine hidden aria-labelledby="dk-mine"><header class="sec-head"><h2 class="sec-title" id="dk-mine">Your mixes</h2></header><ol class="dk-list" data-mixes></ol></section>
<section class="sec dk-how" aria-labelledby="dk-how">
  <header class="sec-head"><h2 class="sec-title" id="dk-how">How it works</h2></header>
  <p><b>Sync</b> matches the tempo and brings the record in on the bar. It needs a beat we could measure; the loose ones are by ear, with the pitch and the − and + keys.</p>
  <p><b>Fits</b> means close in tempo and in key at the speed you would play it. <b>In time</b> means the tempo only.</p>
  <p><b>A recorded mix</b> is a list of your moves, not a recording. The link plays them back on these decks with these records.</p>
</section>`;
  return L.page({
    title: "The Decks",
    winTitle: "The Decks",
    description: "Two turntables, a crossfader and the whole Club Copy catalogue. Mix any two records in your browser, record it, and send the mix as a link.",
    path: "/decks",
    bodyClass: "decks",
    main,
    share: "decks",
    noFooter: true,
    styles: ["/css/decks.css?v=" + L.VERSION],
    scripts: ["keys.js", "decks/mix.js", "decks/engine.js", "decks/decks.js"],
  });
}

function crate() {
  const main = `
<header class="page-head">
  ${L.crumbs([["/", "Home"], [null, "Crate"]])}
  <h1 class="page-title" data-cr-title>Your crate</h1>
  <p class="page-lede" data-cr-lede>Tunes you have put by. Kept in this browser, no account needed.</p>
</header>
<section class="sec cr" aria-label="Crate">
  <div class="lead-keys cr-keys" data-cr-keys hidden>
    <button type="button" class="btn btn-solid" data-cr="play">Play</button>
    <button type="button" class="btn" data-cr="keep" hidden>Keep these</button>
    <button type="button" class="btn" data-cr="order" title="Slowest first, then whatever sits closest in tempo and key">Mix order</button>
    <a class="btn" href="/decks?box=crate" data-cr="decks">Take to the decks</a>
    <button type="button" class="btn" data-cr="share">Share</button>
    <button type="button" class="btn" data-cr="buy">Buy the files</button>
  </div>
  <p class="cr-sum" data-cr-sum role="status"></p>
  <ol class="cr-list" data-cr-list></ol>
  <div class="cr-empty" data-cr-empty hidden>
    <p>Nothing in here yet. Every tune on a record page has a <b class="crate-key" aria-hidden="true"></b> next to it. Press it and the tune lands here.</p>
    <p><a class="btn btn-solid" href="/library">Start digging</a></p>
  </div>
</section>`;
  return L.page({
    title: "Crate",
    winTitle: "Crate",
    description: "Put Club Copy tunes by, sort them into mix order by tempo and key, play them through, or send the crate as a link.",
    path: "/crate",
    bodyClass: "crate",
    main,
    share: "crate",
    scripts: ["keys.js", "crate-page.js"],
  });
}

module.exports = { decks, crate };
