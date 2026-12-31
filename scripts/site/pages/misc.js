"use strict";
const L = require("../lib");
const W = require("../rooms");
const { esc, attr, asset, money, onSite } = L;
const { joinSection } = require("./join");

function head(title, lede, crumbsList) {
  return `<header class="page-head">
  ${L.crumbs(crumbsList || [["/", "Home"], [null, title]])}
  <h1 class="page-title">${esc(title)}</h1>
  ${lede ? `<p class="page-lede">${lede}</p>` : ""}
</header>`;
}

function joinPage() {
  return L.page({ title: "Record Club", description: "Join the Club Copy Record Club: Free alerts, Club at $5 a year for 30% off music, Premium from $10 a year for 50% off plus Club Credit.", path: "/join", bodyClass: "join", styles: ["/css/join.css?v=j2"], main: head("Record Club", "Three levels. Nothing ships unless you pick it.", [["/", "Home"], [null, "Record Club"]]) + joinSection({ h1: false }), scripts: ["join.js"] });
}

function about() {
  const main = `
<section class="about-box">
  <div class="about-glyph" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="2" y="3" width="28" height="20" fill="#d9d9d9" stroke="#000" stroke-width="1.4"/><rect x="5" y="6" width="22" height="13" fill="#b7ddd4" stroke="#000" stroke-width="1"/><path d="M11 27h10M16 23v4" stroke="#000" stroke-width="1.6" fill="none"/></svg></div>
  <div class="about-words">
    <h1>Club Copy</h1>
    <p>This disk has music on it.</p>
    <p>Keep what you like.</p>
    <p class="about-fine">© Copy House Publishing</p>
  </div>
</section>`;
  return L.page({
    title: "About",
    winTitle: "About This Label",
    description: "Club Copy. This disk has music on it. Keep what you like.",
    path: "/about",
    bodyClass: "about",
    main,
    scripts: ["cc.js"],
  });
}

function contact() {
  const main = `
${head("Contact", 'Press, bookings, demos and general inquiries. <a href="mailto:charlie@clubcopy.ca">charlie@clubcopy.ca</a>')}
<section class="sec">
  <div class="join-grid">
    <form class="form panel" id="contactForm" action="https://formspree.io/f/mbggndvw" method="POST" aria-label="Contact form">
      <div class="field"><label for="name">Name</label><input id="name" name="name" type="text" autocomplete="name" required placeholder="Your name"/></div>
      <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required placeholder="you@email.com"/></div>
      <div class="field"><label for="subject">Subject</label><input id="subject" name="subject" type="text" required placeholder="Press / booking / demo"/></div>
      <div class="field"><label for="message">Message</label><textarea id="message" name="message" required placeholder="Tell us what's up" rows="6"></textarea></div>
      <input type="hidden" name="_subject" value="Club Copy contact"/>
      <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true" class="sr-only"/>
      <button class="btn btn-solid" type="submit">Send</button>
      <p class="join-status" id="contactStatus" role="status" aria-live="polite" hidden></p>
    </form>
    <dl class="specs">
      <div><dt class="mono">Email</dt><dd><a href="mailto:charlie@clubcopy.ca">charlie@clubcopy.ca</a></dd></div>
      <div><dt class="mono">Demos</dt><dd>Private SoundCloud or Bandcamp links. Two or three tracks. We listen to everything; we answer what we can.</dd></div>
      <div><dt class="mono">Orders</dt><dd><a href="/shipping">Shipping &amp; returns</a></dd></div>
      <div><dt class="mono">Instagram</dt><dd><a href="https://www.instagram.com/clubcopyrecords/" rel="noopener noreferrer">@clubcopyrecords</a> · <a href="https://www.instagram.com/ltdrifta/" rel="noopener noreferrer">@ltdrifta</a></dd></div>
      <div><dt class="mono">SoundCloud</dt><dd><a href="https://soundcloud.com/ltdrifta" rel="noopener noreferrer">soundcloud.com/ltdrifta</a></dd></div>
    </dl>
  </div>
</section>`;
  return L.page({ title: "Contact", description: "Contact Club Copy: press, bookings, demos.", path: "/contact", main, inline: contactScript() });
}

function contactScript() {
  return `(function () {
  var form = document.getElementById("contactForm");
  if (!form) return;
  var status = document.getElementById("contactStatus");
  var button = form.querySelector('button[type="submit"]');
  function show(msg, isError) {
    if (!status) return;
    status.hidden = false;
    status.textContent = msg;
    status.classList.toggle("is-error", !!isError);
  }
  form.addEventListener("submit", function (event) {
    if (!window.fetch || !window.FormData) return;
    event.preventDefault();
    var gotcha = form.querySelector('[name="_gotcha"]');
    if (gotcha && gotcha.value) {
      form.reset();
      show("Sent. We'll write back.", false);
      return;
    }
    if (button) button.disabled = true;
    show("Sending…", false);
    fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" }
    }).then(function (response) {
      if (response.ok) {
        form.reset();
        show("Sent. We'll write back.", false);
        if (button) button.disabled = false;
        return;
      }
      return response.json().catch(function () { return {}; }).then(function (data) {
        var errors = data && data.errors;
        var msg = (errors && errors.length && errors.map(function (item) { return item.message; }).filter(Boolean).join(" ")) || (data && data.error) || "Couldn't send that. Email charlie@clubcopy.ca instead.";
        show(msg, true);
        if (button) button.disabled = false;
      });
    }).catch(function () {
      show("Couldn't send that. Email charlie@clubcopy.ca instead.", true);
      if (button) button.disabled = false;
    });
  });
})();`;
}

function shipping() {
  const main = `
${head("Shipping & returns", "Clear terms before you check out. If something is unclear, write us.")}
<section class="sec prose">
  <h2 class="sec-title">Shipping</h2>
  <p>Orders ship from British Columbia, Canada. Most merch, cassettes and CDs leave within 2–4 business days. You will receive tracking when the parcel is scanned.</p>
  <dl class="specs ship-rates">
    <div><dt class="mono">Cassette, CD, and vinyl, Canada</dt><dd>$6 CAD · tracked · 3–7 business days after dispatch</dd></div>
    <div><dt class="mono">Cassette, CD, and vinyl, United States</dt><dd>$9 CAD · tracked · 5–12 business days after dispatch</dd></div>
    <div><dt class="mono">Cassette, CD, and vinyl, rest of world</dt><dd>$15 CAD · tracked · 7–21 business days after dispatch</dd></div>
    <div><dt class="mono">Other merch, Canada</dt><dd>$8 CAD · tracked · 3–7 business days after dispatch</dd></div>
    <div><dt class="mono">Other merch, United States</dt><dd>$14 CAD · tracked · 5–12 business days after dispatch</dd></div>
    <div><dt class="mono">Digital</dt><dd>$0 · delivered by email</dd></div>
  </dl>
  <p>A bag with a cassette or CD collects a shipping address at Stripe Checkout and can ship outside Canada and the United States. Choose the rate that matches the address. Merch-only orders ship to Canada and the United States. Cassettes and CDs ship in protective mailers. Apparel is folded and bagged.</p>
  <h2 class="sec-title">Returns</h2>
  <p>Unopened merch, sealed cassettes and sealed CDs may be returned within 14 days of delivery for a refund of the item price. Return shipping is the buyer's responsibility unless the item arrived damaged or incorrect.</p>
  <p>Opened cassettes, opened CDs and worn apparel cannot be returned except for manufacturing defects. Digital downloads are non-refundable once delivered.</p>
  <p>To start a return, email <a href="mailto:charlie@clubcopy.ca">charlie@clubcopy.ca</a> with your order number and reason.</p>
  <h2 class="sec-title">Damaged or lost</h2>
  <p>If a parcel arrives damaged, photograph the outer packaging and the item and contact us within 7 days. We will replace or refund at our discretion. Lost packages with active tracking are investigated with the carrier before a replacement is issued.</p>
  <h2 class="sec-title">Authenticity</h2>
  <p>Everything sold in the Club Copy shop is produced or pressed for the label. Each title in the library is an edition you can hear and keep.</p>
</section>`;
  return L.page({ title: "Shipping & returns", description: "Club Copy shipping rates and returns. Cassette, CD, and vinyl: Canada $6, United States $9, rest of world $15. Other merch: Canada $8, United States $14. Digital is free.", path: "/shipping", main });
}

function cart(data) {
  const fresh = data.catalog.releases.filter(L.onSite).sort(W.newestFirst).slice(0, 4);
  const main = `
${head("Cart", "Review your bag, apply Club Credit, and check out securely with Stripe.")}
<section class="sec cart-layout">
  <section aria-label="Cart items" class="cart-items">
    <div id="cartLines" class="cart-lines"></div>
    <div id="cartEmpty" class="cart-empty" hidden>
      <p class="cart-empty-title">Nothing in the bag yet.</p>
      <div class="lead-actions"><a class="btn btn-solid" href="/library">Library</a><a class="btn" href="/merch">Shop</a></div>
    </div>
    <div id="undoBar" class="undo-bar mono" hidden><span id="undoMsg">Item removed</span><button type="button" id="undoBtn">Undo</button></div>
  </section>
  <aside class="summary-panel panel" id="summaryPanel">
    <h2 class="sec-title">Summary</h2>
    <div class="sum-row"><span>Subtotal</span><span id="sumSubtotal">$0.00</span></div>
    <div class="sum-row credit" id="sumCreditRow" hidden><span>Club Credit</span><span id="sumCredit">−$0.00</span></div>
    <div class="sum-row"><span>Shipping</span><span id="sumShipping">CA $8 / US $14</span></div>
    <div class="sum-row total"><span>Total</span><span id="sumTotal">$0.00</span></div>
    <div class="credit-box">
      <label class="mono credit-email-label" for="creditEmail">Club Credit</label>
      <div class="credit-row"><input type="email" id="creditEmail" name="email" placeholder="Email used to join" autocomplete="email"/><button type="button" class="btn btn-small" id="creditCheckBtn">Check</button></div>
      <p class="credit-status mono" id="creditStatus" role="status" aria-live="polite"></p>
      <label class="credit-apply" id="creditApplyLabel" hidden><input type="checkbox" id="creditApply" checked/><span id="creditApplyText">Apply Club Credit at checkout</span></label>
    </div>
    <p class="summary-note" id="checkoutNote">Ships from British Columbia in 2–4 business days, tracked. Canada $8 CAD · United States $14 CAD, chosen at payment.</p>
    <button class="btn btn-solid btn-wide" id="checkoutBtn" type="button" disabled>Check out</button>
    <a class="btn btn-wide" href="/merch">Continue shopping</a>
    <p class="trust-line mono"><span>Secure checkout via Stripe</span><a href="/shipping">Shipping &amp; returns</a></p>
    <p class="summary-note summary-error" id="checkoutError" hidden role="alert"></p>
  </aside>
</section>
<section class="sec" aria-labelledby="fresh-title">${L.sectionHead("Newest records", { titleId: "fresh-title", link: ["/library", "The library"] })}<ul class="discs discs--four">${fresh.map((r) => W.disc(r)).join("\n")}</ul></section>`;
  return L.page({ title: "Cart", description: "Your Club Copy bag.", path: "/cart", bodyClass: "cart-page", main, noindex: true, styles: W.STYLES, scripts: ["cc.js", "cart-page.js"] });
}

function account() {
  const main = `
${head("Your account", "Your record club card, Club Credit balance and membership details.")}
<section class="sec account-grid">
  <section class="panel" id="acctLookup" aria-label="Find your membership" hidden>
    <div class="member-card acct-plate" aria-hidden="true">
      <img class="member-card-mark" src="/club-copy-nav-ink.webp" alt="" width="901" height="418"/>
      <span class="mono member-card-no acct-plate-no">No. ————</span>
      <span class="mono member-card-tier acct-plate-tier">Record club</span>
    </div>
    <h2 class="sec-title">Find your membership</h2>
    <p class="page-lede">Enter the email you joined with and we'll pull up your card.</p>
    <div class="field"><label for="acctLookupEmail">Email</label><input type="email" id="acctLookupEmail" placeholder="you@email.com" autocomplete="email"/></div>
    <div class="lead-actions acct-actions"><button type="button" class="btn btn-solid" id="acctLookupBtn">Find my card</button><a class="btn" href="/join">Not a member yet? Join</a></div>
    <p class="acct-status mono" id="acctLookupStatus" role="status" hidden></p>
    <p class="acct-lookup-note">This site doesn't use passwords. Your card is looked up by email, so don't share this page publicly.</p>
  </section>
  <div id="acctSignedIn" hidden>
    <section class="panel" aria-label="Membership card">
      <h2 class="sec-title">Membership card</h2>
      <p class="page-lede" id="acctLead">Loading your card…</p>
      <div class="member-card acct-card">
        <div class="acct-card-top mono"><span>Club Copy</span><strong id="acctLevel">FREE</strong></div>
        <p class="acct-card-name member-card-name" id="acctName">Member</p>
        <p class="acct-card-meta mono">MEMBER <b id="acctNumber">0000</b><br/><span id="acctLayer">CATALOG</span> · PACIFIC NORTHWEST <span id="acctSince"></span></p>
      </div>
      <div class="lead-actions acct-actions"><a class="btn btn-solid" href="/library">Browse the library</a><a class="btn" href="/join" id="acctChangePlan">Change plan</a><button type="button" class="btn btn-text" id="acctSignOut">Sign out on this device</button></div>
    </section>
    <section class="panel" aria-label="Club Credit">
      <h2 class="sec-title">Club Credit</h2>
      <p class="page-lede">Credit toward cassettes and vinyl, applied automatically at checkout on this email.</p>
      <div class="acct-credit"><span class="mono acct-credit-label">Available balance</span><span class="acct-credit-amount" id="acctBalance">$0.00</span></div>
      <ul class="acct-entries" id="acctEntries"></ul>
      <p class="acct-empty-note mono" id="acctEntriesEmpty" hidden>No Club Credit activity yet.</p>
    </section>
    <section class="panel" aria-label="Update your details">
      <h2 class="sec-title">Update your details</h2>
      <p class="page-lede">Changes save to your card immediately.</p>
      <div class="field"><label for="acctDisplayName">Name on card</label><input type="text" id="acctDisplayName" maxlength="40" placeholder="Your name"/></div>
      <div class="lead-actions acct-actions"><button type="button" class="btn btn-solid" id="acctSaveName">Save</button></div>
      <p class="acct-status mono" id="acctSaveStatus" role="status" hidden></p>
    </section>
  </div>
</section>`;
  return L.page({ title: "Account", description: "Your Club Copy record club card and Club Credit.", path: "/account", main, noindex: true, scripts: ["account-page.js"] });
}

function thankYou(data) {
  const rel = data.catalog.releases.find((r) => r.id === "champion-sound") || data.catalog.releases[0];
  const main = `
<section class="sec confirm">
  <p class="mono sec-kicker">Order confirmed</p>
  <h1 class="page-title" id="tyTitle">Thank you.</h1>
  <p class="page-lede" id="msg">Your order is confirmed. A receipt is on its way from Stripe.</p>
  <div class="member-card ty-card" id="tyCard" hidden>
    <div class="ty-card-top mono"><span>Club Copy</span><strong id="tyLevel">CLUB</strong></div>
    <p class="ty-card-name member-card-name" id="tyName">Member</p>
    <p class="ty-card-meta mono">MEMBER <b id="tyNumber">0000</b><br/><span id="tyLayer">DIGITAL</span> · PACIFIC NORTHWEST</p>
  </div>
  <p class="page-lede" id="fulfillNote">Physical orders leave British Columbia in 2–4 business days with tracking. Cassettes include a download code in the parcel.</p>
  <a class="ty-plate row row--release" id="tyPlate" href="${attr(rel.page)}"><span class="row-main"><span class="mono row-meta"><span class="row-genre">${esc(rel.genre || "")}</span><span>${esc(rel.kind)}</span></span><span class="row-artist">${esc(rel.artist)}</span><span class="row-title">${esc(rel.title)}</span></span><span class="row-art"><img src="${asset(rel.coverThumb || rel.cover)}" alt="${attr(rel.title)}" width="480" height="480"/></span></a>
  <div class="lead-actions"><a class="btn btn-solid" id="tyPrimary" href="${attr(rel.page)}">Play ${esc(rel.title)}</a><a class="btn" href="/shipping">Shipping &amp; returns</a><a class="btn btn-text" href="/library">Library</a></div>
</section>`;
  return L.page({ title: "Thank you", description: "Order confirmed.", path: "/thank-you", main, noindex: true, scripts: ["thank-you.js"] });
}

function planet() {
  const main = `
${head("Planet MP3", "Music that follows the day. Planet MP3 shapes what you hear around the time of day, then lets you take the wheel.")}
<section class="sec">
  <dl class="specs specs--wide planet-points">
    <div><dt class="mono">Time of day</dt><dd>Morning clarity, afternoon drive, late-night depth. The music shifts as the hours do.</dd></div>
    <div><dt class="mono">Pace</dt><dd>Speed it up or slow it down without leaving the session.</dd></div>
    <div><dt class="mono">Length</dt><dd>Twenty minutes, an hour, an evening. A mix shaped to fit. No endless scroll.</dd></div>
  </dl>
  <div class="lead-actions"><a class="btn btn-solid planet-cta" href="https://planetmp3.net" target="_blank" rel="noopener">Open Planet MP3 ↗</a></div>
</section>`;
  return L.page({ title: "Planet MP3", description: "Planet MP3: music that follows the day. A Club Copy listening project.", path: "/planet", main, image: "/planetmp3-logo.webp" });
}

function notFound(data) {
  const rel = data.catalog.releases.find((r) => r.id === "champion-sound") || data.catalog.releases[0];
  const main = `
<section class="sec miss">
  <p class="mono sec-kicker">404</p>
  <h1 class="page-title">This file isn't in the catalogue.</h1>
  <p class="page-lede">The link is old, or the page moved.</p>
  <a class="miss-plate row row--release" href="${attr(rel.page)}"><span class="row-main"><span class="mono row-meta"><span class="row-genre">${esc(rel.genre || "")}</span><span>${esc(rel.kind)}</span><span>Digital $${money(rel.formats.digital.price)}</span></span><span class="row-artist">${esc(rel.artist)}</span><span class="row-title">${esc(rel.title)}</span></span><span class="row-art"><img src="${asset(rel.coverThumb || rel.cover)}" alt="${attr(rel.title)}" width="480" height="480"/></span></a>
  <div class="lead-actions"><a class="btn btn-solid" href="/">Home</a><a class="btn" href="/library">Library</a><a class="btn" href="/merch">Shop</a></div>
</section>`;
  return L.page({ title: "Not found", description: "This page is not in the catalogue.", path: "/404", main, noindex: true });
}


function person(data) {
  const { catalog } = data;
  const produced = catalog.releases.filter((r) => onSite(r) && /CJ Archer/i.test(JSON.stringify(r.credits || "")));
  const main = `
${head("CJ Archer", "Producer. Vancouver, BC. Founder of Club Copy and Copy House Publishing.", [["/", "Home"], ["/artists", "Artists"], [null, "CJ Archer"]])}
<section class="sec">
  <dl class="specs specs--wide">
    <div><dt class="mono">Role</dt><dd>Producer · label founder · Night Shift desk</dd></div>
    <div><dt class="mono">Based</dt><dd>Vancouver, British Columbia</dd></div>
    <div><dt class="mono">Writes</dt><dd><a href="/news">Night Shift</a> · <a href="/news/cj-archer-interview">The interview</a></dd></div>
    <div><dt class="mono">Records</dt><dd><a href="/artists/art-nouveaux">art nouveaux</a></dd></div>
    <div><dt class="mono">Contact</dt><dd><a href="mailto:charlie@clubcopy.ca">charlie@clubcopy.ca</a></dd></div>
  </dl>
</section>
${produced.length ? `<section class="sec" aria-labelledby="prod-title">${L.sectionHead("Produced", { titleId: "prod-title", kicker: "Club Copy releases with production by CJ Archer" })}<div class="rows">${produced.map((r) => require("./fragments").releaseRow(r)).join("\n")}</div></section>` : ""}`;
  return L.page({ title: "CJ Archer", description: "CJ Archer: producer, founder of Club Copy and Copy House Publishing, Vancouver BC.", path: "/artists/cj-archer", nav: "/artists", main, scripts: ["cc.js"], jsonld: [{ "@context": "https://schema.org", "@type": "Person", name: "CJ Archer", url: L.ORIGIN + "/artists/cj-archer", jobTitle: "Producer", worksFor: { "@type": "Organization", name: "Club Copy" } }] });
}

/** Club Copy Radio. The week is printed here; js/radio-page.js fills in what is on. */
function radio() {
  const { week } = require("../../../js/radio.js");
  const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const hour = (h) => String(h % 24).padStart(2, "0") + ":00";
  const days = week()
    .map(
      ({ day, shows }) => `<section class="air-day" data-air-day="${day}">
      <h3>${DAY[day]}</h3>
      <ol>${shows.map((s) => `<li data-from="${s.from}" data-to="${s.to}"><span class="air-when">${hour(s.from)}</span><span class="air-what"><b>${esc(s.show.name)}</b> ${esc(s.show.what)}</span></li>`).join("")}</ol>
    </section>`
    )
    .join("\n    ");
  const main = `
${head("Club Copy Radio", "One station, always on. Everybody who tunes in hears the same record at the same moment.")}
<section class="sec air-page" aria-labelledby="air-now">
  <div class="air-now" data-air-now>
    <img data-air-cover src="/club-copy-nav-ink.webp" alt="" width="480" height="480"/>
    <div class="air-now-copy">
      <h2 id="air-now" data-air-show>On air</h2>
      <p class="air-now-title"><a data-air-title href="/library">Finding the station…</a></p>
      <p class="air-now-by" data-air-by></p>
      <div class="air-bar" aria-hidden="true"><i data-air-bar></i></div>
      <div class="lead-keys">
        <button type="button" class="btn btn-solid" data-radio data-air-listen aria-pressed="false">Listen</button>
        <button type="button" class="btn" data-open="visuals">Visuals</button>
        <a class="btn" data-air-record href="/library">See the record</a>
      </div>
    </div>
  </div>
</section>
<section class="sec" aria-labelledby="air-next">
  ${L.sectionHead("Coming up", { titleId: "air-next" })}
  <ol class="air-list" data-air-next></ol>
</section>
<section class="sec" aria-labelledby="air-week">
  ${L.sectionHead("The week", { titleId: "air-week" })}
  <p class="air-zone">Cumberland time (Pacific).</p>
  <div class="air-week">
    ${days}
  </div>
</section>`;
  return L.page({
    title: "Radio",
    winTitle: "Club Copy Radio",
    description: "Club Copy Radio: the whole catalogue, on air around the clock. Jungle after midnight, house in the morning, garage in the evening, downtempo on Sunday.",
    path: "/radio",
    share: "radio",
    bodyClass: "radio",
    main,
    scripts: ["cc.js", "radio-page.js"],
  });
}

module.exports = { person, joinPage, about, radio, contact, shipping, cart, account, thankYou, planet, notFound };
