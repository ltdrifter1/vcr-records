/* Club Copy site generator — shared helpers and the page shell. */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const ORIGIN = "https://www.clubcopy.ca";
const VERSION = "cc98";
const CSS_VERSION = "cc88";

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function attr(value) {
  return esc(value).replace(/'/g, "&#39;");
}
function money(n) {
  const cents = Math.round(Number(n) * 100);
  if (!isFinite(cents)) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
function clock(sec) {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const p = (v) => (v < 10 ? "0" : "") + v;
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}
function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function parseISO(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? { y: +m[1], mo: +m[2], d: +m[3] } : null;
}
function dateLong(iso) {
  const p = parseISO(iso);
  return p ? `${p.d} ${MONTHS[p.mo - 1]} ${p.y}` : "";
}
function dateShort(iso) {
  const p = parseISO(iso);
  return p ? `${p.d} ${MONTHS_SHORT[p.mo - 1]} ${p.y}` : "";
}
function dateMono(iso) {
  const p = parseISO(iso);
  return p ? `${String(p.d).padStart(2, "0")}.${String(p.mo).padStart(2, "0")}.${String(p.y).slice(2)}` : "";
}
function asset(src) {
  if (!src) return "";
  if (/^(https?:)?\/\//.test(src) || src.startsWith("/") || src.startsWith("data:")) return src;
  return "/" + src.replace(/^(\.\.\/)+/, "");
}
function releaseSeconds(rel) {
  return (rel.tracks || []).reduce((sum, t) => sum + (isFinite(Number(t && t.duration)) ? Number(t.duration) : 0), 0);
}
function specLine(rel) {
  const n = rel.tracksCount || (rel.tracks || []).length;
  const bits = [];
  if (rel.catalogue) bits.push(rel.catalogue);
  if (rel.kind) bits.push(rel.kind);
  if (n) bits.push(n + (n === 1 ? " track" : " tracks"));
  const total = releaseSeconds(rel);
  if (total) bits.push(clock(total));
  return bits.join(" · ");
}
function formatGlyphs(rel) {
  const f = rel.formats || {};
  return [f.digital ? "DL" : "", f.cassette ? "CS" : "", f.cd ? "CD" : "", f.vinyl ? "LP" : ""].filter(Boolean).join(" / ");
}
function freeDownload(rel) {
  const d = rel && rel.formats && rel.formats.digital;
  return !!(d && (d.free || Number(d.price) === 0));
}
function downloadHref(rel) {
  const track = (rel && rel.previewTrackId) || (((rel && rel.tracks) || [])[0] && rel.tracks[0].id) || "";
  return (
    "/api/bandcamp-stream?r=" +
    encodeURIComponent(rel && rel.id ? rel.id : "") +
    "&t=" +
    encodeURIComponent(track) +
    "&download=1"
  );
}
function priceLine(rel) {
  const f = rel.formats || {};
  const bits = [];
  if (f.digital && f.digital.price != null) bits.push(freeDownload(rel) ? "Free download" : "Digital $" + money(f.digital.price));
  if (f.cassette) {
    if (f.cassette.stock === 0 || f.cassette.soldOut) bits.push("Cassette sold out");
    else if (f.cassette.price != null) bits.push("Cassette $" + money(f.cassette.price));
  }
  if (f.cd) {
    if (f.cd.stock === 0 || f.cd.soldOut) bits.push("CD sold out");
    else if (f.cd.price != null) bits.push("CD $" + money(f.cd.price));
  }
  if (f.vinyl && f.vinyl.price != null) bits.push("Vinyl $" + money(f.vinyl.price));
  return bits.join(" · ");
}
function hasCue(rel) {
  return (rel.tracks || []).some((t) => t && (t.preview || t.bandcampTrackId || t.previewTrack || t.soundcloud));
}
function onSite(rel) {
  return !!(rel && rel.page && String(rel.page).charAt(0) === "/");
}
function readJSON(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}
function write(rel, html) {
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

/* ---------------------------------------------------------------------- */
/* Shell                                                                   */
/* ---------------------------------------------------------------------- */

/* Catalogue menu only — identity/ops live under Club Copy. */
const NAV = [
  ["/library", "Library"],
  ["/artists", "Artists"],
  ["/tapes", "Mixtapes"],
  ["/videos", "Videos"],
  ["/news", "Zine"],
  ["/merch", "Shop"],
];

/* Theme: Day, Night, or Auto (no stored choice). Auto is Night while the sun is
   below the horizon in Cumberland (49.6186 N, 125.0285 W). ccSunDown is the
   Astronomical Almanac's low-precision solar position; it agrees with published
   sunrise and sunset to within a minute. js/site.js reuses it to switch live. */
const THEME_BOOT = `<script>
    window.ccSunDown = function (ms) {
      var r = Math.PI / 180, n = (ms == null ? Date.now() : ms) / 864e5 - 10957.5;
      var g = (357.528 + 0.9856003 * n) * r, l = (280.46 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r;
      var e = 23.439 * r, d = Math.asin(Math.sin(e) * Math.sin(l)), a = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
      var h = (280.46061837 + 360.98564736629 * n - 125.0285) * r - a, p = 49.6186 * r;
      return Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h) < -0.01454;
    };
    /* js/desk.js opens pages in windows on the desk. In one of those, the page
       is only its contents: no menu bar, no icons, no second player. */
    try {
      if (window.parent !== window && window.parent.CCDesk) {
        window.CC_FRAMED = true;
        document.documentElement.classList.add("is-framed");
      }
    } catch (e) {}
    (function () {
      var mode = null;
      try { mode = localStorage.getItem("cc.theme"); } catch (e) {}
      if (mode !== "day" && mode !== "night") mode = "auto";
      var t = mode === "auto" ? (window.ccSunDown() ? "night" : "day") : mode;
      document.documentElement.setAttribute("data-theme", t);
      document.documentElement.setAttribute("data-theme-mode", mode);
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute("content", t === "day" ? "#c6c6c6" : "#000000");
      var s = document.querySelector('meta[name="color-scheme"]');
      if (s) s.setAttribute("content", t === "day" ? "light" : "dark");
      try {
        if (localStorage.getItem("cc.macView") === "list") document.documentElement.classList.add("mac-list");
        var w = window.CC_FRAMED ? null : JSON.parse(sessionStorage.getItem("cc.macWin2") || "null");
        if (w && typeof w === "object") {
          if (w.zoomed) document.documentElement.classList.add("mac-zoomed");
          if (w.shaded) document.documentElement.classList.add("mac-shaded");
          if (!w.zoomed && !w.shut && isFinite(w.left) && isFinite(w.top) && isFinite(w.width) && isFinite(w.height)) {
            var L = Math.max(-40, Math.min(1600, w.left));
            var T = Math.max(24, Math.min(1200, w.top));
            var W = Math.max(280, Math.min(1600, w.width));
            var H = Math.max(160, Math.min(1400, w.height));
            var root = document.documentElement;
            root.style.setProperty("--win-l", L + "px");
            root.style.setProperty("--win-t", T + "px");
            root.style.setProperty("--win-w", W + "px");
            root.style.setProperty("--win-h", H + "px");
            root.classList.add("mac-placed");
          }
        }
      } catch (e) {}
    })();
  </script>`;

const GLYPH = {
  app: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="26" height="20" fill="#e6e6e6" stroke="#000" stroke-width="1.4"/><rect x="6" y="6" width="20" height="13" fill="#b7ddd4"/><path d="M11 27h10M16 23v4" stroke="#000" stroke-width="1.5" fill="none"/></svg>`,
  folder: `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#f6d453" stroke="#000" stroke-width="1.4" d="M3 9h10l2 3h14v15H3z"/></svg>`,
  people: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="12" cy="11" r="4" fill="#f3d2b5" stroke="#000" stroke-width="1.2"/><path d="M5 25c1-5 4-7 7-7s6 2 7 7z" fill="#4a7ab5" stroke="#000" stroke-width="1.2"/><circle cx="21" cy="12" r="3" fill="#f3d2b5" stroke="#000" stroke-width="1.1"/><path d="M17 25c.5-3 2.4-5 4.6-5 1.8 0 3.4 1.2 4.4 4" fill="#3d6ea8" stroke="#000" stroke-width="1.1"/></svg>`,
  tape: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="8" width="26" height="16" fill="#222" stroke="#000" stroke-width="1.2"/><circle cx="11" cy="16" r="3.2" fill="#eee" stroke="#000" stroke-width="1"/><circle cx="21" cy="16" r="3.2" fill="#eee" stroke="#000" stroke-width="1"/><rect x="9" y="21" width="14" height="2" fill="#c0392b"/></svg>`,
  doc: `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#fff" stroke="#000" stroke-width="1.3" d="M8 3h11l6 6v19H8z"/><path fill="#eee" stroke="#000" stroke-width="1.1" d="M19 3v6h6"/><path stroke="#000" stroke-width="1" d="M11 15h10M11 18h10M11 21h7"/></svg>`,
  bag: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 12h16l-1.5 14H9.5z" fill="#eee" stroke="#000" stroke-width="1.3"/><path d="M12 12V9.5a4 4 0 0 1 8 0V12" fill="none" stroke="#000" stroke-width="1.3"/></svg>`,
  decks: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="6" width="26" height="20" fill="#e6e6e6" stroke="#000" stroke-width="1.3"/><circle cx="13" cy="16" r="7.4" fill="#222" stroke="#000" stroke-width="1"/><circle cx="13" cy="16" r="2.4" fill="#f6d453" stroke="#000" stroke-width=".8"/><path d="M25 9v8l-4.5 4.5" fill="none" stroke="#000" stroke-width="1.5"/></svg>`,
  crate: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 5h13v10H7z" fill="#fff" stroke="#000" stroke-width="1.2"/><path d="M11 3h13v12H11z" fill="#4a7ab5" stroke="#000" stroke-width="1.2"/><circle cx="17.5" cy="9" r="3" fill="#222"/><path d="M3 14h26v13H3z" fill="#d9a25f" stroke="#000" stroke-width="1.3"/><path d="M3 20.5h26" stroke="#000" stroke-width="1"/><path d="M12 17.3h8" stroke="#000" stroke-width="1.6"/></svg>`,
  mail: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="8" width="24" height="16" fill="#fff" stroke="#000" stroke-width="1.3"/><path d="M4 8l12 9L28 8" fill="none" stroke="#000" stroke-width="1.3"/></svg>`,
};

const DESK_ICONS = [
  ["/library", "Library", "folder"],
  ["/artists", "Artists", "people"],
  ["/tapes", "Mixtapes", "tape"],
  ["/decks", "Decks", "decks"],
  ["/crate", "Crate", "crate"],
  ["/news", "Zine", "doc"],
  ["/merch", "Shop", "bag"],
  ["/contact", "Contact", "mail"],
];

function onPath(current, href) {
  if (!current || !href) return false;
  return current === href || current.startsWith(href + "/");
}

/** Club Copy Radio: what is on, the key to listen, and the record to buy. js/radio.js fills it in. */
const RADIO = `<div class="air" data-radio-strip hidden>
    <button type="button" class="air-key" data-radio aria-pressed="false"><i class="air-lamp" aria-hidden="true"></i><span class="air-word">On Air</span> <span class="air-do" data-radio-key>Listen</span><span class="sr-only"> to Club Copy Radio</span></button>
    <a class="air-show" href="/radio" data-radio-show title="What's on Club Copy Radio">Radio</a>
    <span class="air-no" data-radio-no></span>
    <a class="air-title" href="/radio" data-radio-title></a>
    <button type="button" class="air-buy" data-radio-buy hidden>Buy</button>
  </div>`;

const SKY = `<div class="sky" id="sky" role="region" aria-label="Club Copy Radio, Cumberland time and weather">
  ${RADIO}
  <p class="sky-live">
    <a class="sky-home" href="/">clubcopy.ca</a>
    <span>Cumberland</span>
    <time data-sky-time>··:·· PT</time>
    <span data-sky-wx hidden>··</span>
  </p>
  <button type="button" class="sky-theme" id="themeToggle" aria-pressed="true" aria-label="Switch colour mode">
    <span class="sky-knob" aria-hidden="true"></span>
    <span class="sky-theme-lab" aria-hidden="true"><span class="sky-lab-day">Day</span><span class="sky-lab-night">Night</span></span>
  </button>
</div>`;

function menuItem(href, label, current) {
  const on = onPath(current, href);
  return `<a role="menuitem" href="${href}"${on ? ' aria-current="page"' : ""}>${label}</a>`;
}

function navHtml(current) {
  const catalogueLinks = NAV.map(([href, label]) => menuItem(href, label, current)).join("\n          ");
  return `<header class="nav" id="nav">
  <div class="nav-inner">
    <a href="/" class="nav-logo" aria-label="Club Copy home"><img src="/club-copy-nav-ink.webp" alt="Club Copy" width="901" height="418"/></a>
    <nav class="nav-links" aria-label="Menu bar">
      <div class="menu menu--app">
        <button type="button" class="menu-title menu-title--app" aria-haspopup="true" aria-expanded="false">Club Copy</button>
        <div class="menu-list" role="menu">
          <button type="button" class="menu-item" role="menuitem" data-open="find">Find… <kbd data-cmd-k>Ctrl K</kbd></button>
          <div class="menu-rule" role="separator"></div>
          <a role="menuitem" href="/about">About This Label</a>
          <a role="menuitem" href="/planet">Planet MP3</a>
          <div class="menu-rule" role="separator"></div>
          <a role="menuitem" href="/join">Record Club</a>
          <a role="menuitem" href="/account">Account</a>
          <a role="menuitem" href="/shipping">Shipping &amp; Returns</a>
          <div class="menu-rule" role="separator"></div>
          <a role="menuitem" href="/contact">Contact</a>
        </div>
      </div>
      <div class="menu menu--file">
        <button type="button" class="menu-title" aria-haspopup="true" aria-expanded="false">Catalogue</button>
        <div class="menu-list" role="menu">
          ${catalogueLinks}
          <div class="menu-rule" role="separator"></div>
          <button type="button" class="menu-item" role="menuitem" data-mac="close">Close Window</button>
        </div>
      </div>
      <div class="menu menu--edit">
        <button type="button" class="menu-title" aria-haspopup="true" aria-expanded="false">Edit</button>
        <div class="menu-list" role="menu">
          <button type="button" class="menu-item" role="menuitem" data-mac="crate">Add to Crate</button>
          <button type="button" class="menu-item" role="menuitem" data-mac="copy-link">Copy Link</button>
          <button type="button" class="menu-item" role="menuitem" data-mac="select-all">Select All</button>
        </div>
      </div>
      <div class="menu menu--view">
        <button type="button" class="menu-title" aria-haspopup="true" aria-expanded="false">View</button>
        <div class="menu-list" role="menu">
          <button type="button" class="menu-item" role="menuitem" data-mac="view" data-view="icon">by Icon</button>
          <button type="button" class="menu-item" role="menuitem" data-mac="view" data-view="list">by List</button>
          <button type="button" class="menu-item" role="menuitem" data-mac="cleanup">Clean Up Desk</button>
          <div class="menu-rule" role="separator"></div>
          <button type="button" class="menu-item" role="menuitem" data-open="visuals">Visuals</button>
          <button type="button" class="menu-item" role="menuitem" data-mac="saver" title="The Visuals come up after three minutes with a tune on">Screen Saver</button>
          <div class="menu-rule" role="separator"></div>
          <button type="button" class="menu-item" role="menuitem" data-mac="theme" data-theme="day">Day</button>
          <button type="button" class="menu-item" role="menuitem" data-mac="theme" data-theme="night">Night</button>
          <button type="button" class="menu-item is-checked" role="menuitem" data-mac="theme" data-theme="auto" title="Night after sunset in Cumberland">Auto</button>
          <div class="menu-rule menu-rule--windows" role="separator"></div>
          <div data-windows role="group" aria-label="Open windows"></div>
        </div>
      </div>
      <button type="button" class="menu-solo" data-ipod-open aria-haspopup="dialog">Player</button>
      <a class="menu-solo" href="/radio">Radio</a>
      <a class="menu-solo" href="/decks">Decks</a>
      <a class="menu-solo" href="/play">Arcade</a>
    </nav>
    <div class="nav-end">
      <div class="air nav-air" data-radio-strip hidden><button type="button" class="air-key" data-radio aria-pressed="false"><i class="air-lamp" aria-hidden="true"></i><span class="air-word">On Air</span><span class="sr-only">: listen to Club Copy Radio</span></button></div>
      <button type="button" class="nav-find" data-open="find" aria-label="Find"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12.8 12.8 18 18" stroke="currentColor" stroke-width="3"/></svg></button>
      <a href="/account" class="nav-account" id="navAccount">Account</a>
      <a href="/cart" class="nav-cart" data-cart-link aria-label="Cart"><span class="nav-cart-word">Cart</span><span class="nav-cart-count" data-cart-count hidden>0</span></a>
      <button class="nav-ham" id="navHam" aria-label="Club Copy menu" aria-expanded="false"><span></span><span></span></button>
      ${SKY}
    </div>
  </div>
</header>
${drawerHtml(current)}`;
}

function drawerHtml(current) {
  const icons = DESK_ICONS.map(([href, label, glyph]) => {
    const on = onPath(current, href);
    return `<a class="drawer-icon" href="${href}"${on ? ' aria-current="page"' : ""}><span class="drawer-glyph">${GLYPH[glyph]}</span><span class="drawer-name">${label}${href === "/crate" ? ' <i data-crate-count hidden></i>' : ""}</span></a>`;
  }).join("");
  return `<div class="nav-drawer" id="navDrawer" aria-hidden="true">
  <p class="drawer-now" id="drawerNow" hidden></p>
  ${RADIO}
  <div class="drawer-icons" aria-label="Shop">
    ${icons}
  </div>
  <div class="drawer-list" role="navigation" aria-label="More">
    <button type="button" data-open="find">Find</button>
    <button type="button" data-ipod-open>Player</button>
    <button type="button" data-open="visuals">Visuals</button>
    <a href="/radio"${onPath(current, "/radio") ? ' aria-current="page"' : ""}>Radio</a>
    <a href="/play">Arcade</a>
    <a href="/"${current === "/" ? ' aria-current="page"' : ""}>Home</a>
    <a href="/join"${onPath(current, "/join") ? ' aria-current="page"' : ""}>Record Club</a>
    <a href="/videos"${onPath(current, "/videos") ? ' aria-current="page"' : ""}>Videos</a>
    <a href="/account"${onPath(current, "/account") ? ' aria-current="page"' : ""}>Account</a>
    <a href="/about"${onPath(current, "/about") ? ' aria-current="page"' : ""}>About</a>
    <a href="/planet"${onPath(current, "/planet") ? ' aria-current="page"' : ""}>Planet MP3</a>
    <a href="/shipping"${onPath(current, "/shipping") ? ' aria-current="page"' : ""}>Shipping &amp; Returns</a>
    <a href="/contact"${onPath(current, "/contact") ? ' aria-current="page"' : ""}>Contact</a>
  </div>
  <div class="drawer-controls">
    <p class="drawer-controls-label">Appearance</p>
    <div class="drawer-theme" role="group" aria-label="Colour mode">
      <button type="button" class="drawer-theme-btn" data-mac="theme" data-theme="day">Day</button>
      <button type="button" class="drawer-theme-btn" data-mac="theme" data-theme="night">Night</button>
      <button type="button" class="drawer-theme-btn is-checked" data-mac="theme" data-theme="auto" title="Night after sunset in Cumberland">Auto</button>
    </div>
    <p class="drawer-wx mono" data-drawer-wx>Cumberland</p>
  </div>
</div>`;
}

function desktopHtml(current) {
  const icons = DESK_ICONS.map(([href, label, glyph]) => {
    const on = onPath(current, href);
    return `<a class="desk-icon" href="${href}"${on ? ' aria-current="page"' : ""}><span class="desk-glyph">${GLYPH[glyph]}</span><span class="desk-name">${label}${href === "/crate" ? ' <i data-crate-count hidden></i>' : ""}</span></a>`;
  }).join("");
  return `<nav class="desk-icons" id="deskIcons" aria-label="Desktop"><button type="button" class="desk-icon desk-icon--app" id="deskApp"><span class="desk-glyph">${GLYPH.app}</span><span class="desk-name">Club Copy</span></button>${icons}</nav>`;
}

function windowBar(title) {
  return `<div class="win-bar" id="winBar" role="region" aria-label="Window">
    <div class="win-boxes">
      <button type="button" class="win-box win-close" id="winClose" aria-label="Close"></button>
      <button type="button" class="win-box win-shade" id="winShade" aria-label="Collapse"></button>
      <button type="button" class="win-box win-zoom" id="winZoom" aria-label="Zoom"></button>
    </div>
    <div class="win-title" id="winTitle" aria-hidden="true"><span>${esc(title)}</span></div>
  </div>`;
}

function footerHtml() {
  const year = new Date().getFullYear();
  return `<footer class="footer">
  <div class="footer-row footer-row--mark">
    <a class="footer-wordmark" href="/" aria-label="Club Copy home"><img src="/club-copy-nav-ink.webp" alt="Club Copy" width="901" height="418"/></a>
    <p class="footer-fact mono"><span>Independent record label</span><span>British Columbia, Canada</span><span>© 2024 — ${year}</span></p>
  </div>
  <div class="footer-body">
    <div class="footer-row footer-row--info">
      <p class="footer-label">Label</p>
      <dl class="footer-meta">
        <div class="footer-meta-row">
          <dt>Mail</dt>
          <dd><a href="mailto:charlie@clubcopy.ca">charlie@clubcopy.ca</a></dd>
        </div>
        <div class="footer-meta-row">
          <dt>Press</dt>
          <dd>Bookings &amp; demos · <a href="/contact">Contact</a></dd>
        </div>
        <div class="footer-meta-row">
          <dt>Orders</dt>
          <dd>Canada &amp; US · <a href="/shipping">Shipping &amp; returns</a></dd>
        </div>
        <div class="footer-meta-row">
          <dt>Publisher</dt>
          <dd><a href="/about">Copy House Publishing</a></dd>
        </div>
      </dl>
    </div>
    <div class="footer-row footer-row--news">
      <p class="footer-label">Newsletter</p>
      <div class="footer-news">
        <form class="footer-form" action="https://formspree.io/f/xqpprzjk" method="POST">
          <label class="sr-only" for="footerEmail">Email</label>
          <input type="email" id="footerEmail" name="email" placeholder="Email address" required autocomplete="email"/>
          <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true" class="sr-only"/>
          <button type="submit">Subscribe</button>
        </form>
        <p class="footer-fact">Release alerts and first listens. No noise.</p>
      </div>
    </div>
  </div>
  <nav class="footer-links" aria-label="Footer">
    <a href="/library">Library</a>
    <a href="/artists">Artists</a>
    <a href="/tapes">Mixtapes</a>
    <a href="/videos">Videos</a>
    <a href="/news">Zine</a>
    <a href="/merch">Shop</a>
    <a href="/join">Record Club</a>
    <a href="/about">About</a>
    <a href="/planet">Planet MP3</a>
    <a href="/shipping">Shipping</a>
    <a href="/account">Account</a>
    <a href="/contact">Contact</a>
  </nav>
</footer>`;
}

/* desk.js first: it decides whether this page is the desk or a window on it. */
const BASE_SCRIPTS = ["desk.js", "site.js", "cart.js", "member.js", "crate.js", "share.js", "launch.js", "radio.js", "player.js"];

function scriptTags(list, version) {
  const v = version || VERSION;
  return list.map((s) => `<script src="/js/${s}?v=${v}"></script>`).join("\n");
}

/**
 * page({ title, description, path, canonical, bodyClass, main, scripts, styles, jsonld, image, noindex })
 */
/* The picture a link to this page carries: img/share/<id>.jpg, made by
   scripts/share-cards.js. A card made from an older sleeve or title is not
   used; the sleeve itself is, until the cards are made again. */
let cards = null;
const stale = [];
function cardKey(id, words, cover) {
  const h = require("crypto").createHash("sha1").update(JSON.stringify([id, words]));
  if (cover) h.update(fs.readFileSync(path.join(ROOT, String(cover).replace(/^\//, "").replace(/\?.*$/, ""))));
  return h.digest("hex").slice(0, 10);
}
function shareCard(s) {
  if (!s) return "";
  if (typeof s === "string") s = { id: s };
  if (!cards) { try { cards = readJSON("img/share/cards.json"); } catch (e) { cards = {}; } }
  if (s.key ? cards[s.id] === s.key : cards[s.id]) return `/img/share/${s.id}.jpg?v=${cards[s.id]}`;
  stale.push(s.id);
  return "";
}
function releaseCard(rel) {
  return { id: rel.id, key: cardKey(rel.id, [rel.catalogue, rel.artist, rel.title, rel.genre, rel.released], rel.cover) };
}

function page(o) {
  const title = o.title ? `${o.title} — Club Copy` : "Club Copy";
  const canonical = o.canonical || ORIGIN + (o.path === "/index" ? "/" : o.path || "/");
  const card = shareCard(o.share);
  const image = card || asset(o.image || "/pitch-black-cover.webp?v=2");
  const ogImage = /^https?:/.test(image) ? image : ORIGIN + image;
  const jsonld = (o.jsonld || [])
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join("\n  ");
  const scripts = scriptTags(BASE_SCRIPTS) + (o.scripts && o.scripts.length ? "\n" + scriptTags(o.scripts, o.scriptVersion) : "");
  const winTitle = o.winTitle || o.title || "Club Copy";
  return `<!DOCTYPE html>
<html lang="en" class="mac">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
  <title>${esc(title)}</title>
  <meta name="description" content="${attr(o.description || "Club Copy is an independent record label from the Pacific Northwest. House, jungle and instrumental hip-hop on digital, cassette and CD.")}"/>
  <meta name="theme-color" content="#c6c6c6"/>
  <meta name="color-scheme" content="light"/>
  <link rel="canonical" href="${canonical}"/>
  ${o.noindex ? '<meta name="robots" content="noindex"/>' : ""}
  <meta property="og:site_name" content="Club Copy"/>
  <meta property="og:type" content="${o.ogType || "website"}"/>
  <meta property="og:title" content="${attr(o.title || "Club Copy")}"/>
  <meta property="og:description" content="${attr(o.description || "Independent record label from the Pacific Northwest.")}"/>
  <meta property="og:url" content="${canonical}"/>
  <meta property="og:image" content="${ogImage}"/>${card ? '\n  <meta property="og:image:width" content="1200"/>\n  <meta property="og:image:height" content="630"/>' : ""}
  <meta name="twitter:card" content="summary_large_image"/>
  <link rel="manifest" href="/manifest.webmanifest"/>
  <meta name="apple-mobile-web-app-title" content="Club Copy"/>
  <link rel="icon" href="/apple-touch-icon.png"/>
  <link rel="apple-touch-icon" href="/apple-touch-icon.png"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link rel="preload" href="/fonts/ChicagoFLF.woff2" as="font" type="font/woff2" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet"/>
  ${THEME_BOOT}
  <link rel="stylesheet" href="/css/cc.css?v=${CSS_VERSION}"/>
  <link rel="stylesheet" href="/css/mac.css?v=${CSS_VERSION}"/>${(o.styles || []).map((href) => `\n  <link rel="stylesheet" href="${attr(href)}"/>`).join("")}
  ${o.preload ? `<link rel="preload" as="image" href="${asset(o.preload)}" fetchpriority="high"/>` : ""}
  ${jsonld}
</head>
<body class="${esc(["cc", o.bodyClass || ""].join(" ").trim())}"${o.bodyAttrs ? " " + o.bodyAttrs : ""}>
<a class="skip-link" href="#main">Skip to content</a>
${navHtml(o.nav || o.path)}
${desktopHtml(o.nav || o.path)}
<div class="win" id="win">
  ${windowBar(winTitle)}
  <div class="win-body" id="winBody">
    <main id="main"${o.mainClass ? ` class="${o.mainClass}"` : ""}${o.mainAttrs ? " " + o.mainAttrs : ""}>
${o.main}
    </main>
    ${o.noFooter ? "" : footerHtml()}
  </div>
  <div class="win-grow" id="winGrow" aria-hidden="true"></div>
</div>
${scripts}
${o.inline ? `<script>${o.inline}</script>` : ""}
</body>
</html>
`;
}

/* Shared fragments ------------------------------------------------------ */

/** Display size for a two-line artist/title lockup, from the longer string. */
function leadSize(title, artist) {
  const n = Math.max(String(title || "").length, String(artist || "").length);
  if (n <= 12) return ["clamp(44px, 7.6vw, 120px)", "clamp(40px, 12vw, 56px)"];
  if (n <= 20) return ["clamp(40px, 6vw, 92px)", "clamp(36px, 10.5vw, 48px)"];
  if (n <= 32) return ["clamp(36px, 4.6vw, 68px)", "clamp(30px, 8.6vw, 40px)"];
  return ["clamp(32px, 3.9vw, 58px)", "clamp(28px, 7.6vw, 36px)"];
}
/** Typographic title: a spaced hyphen becomes an en dash. */
function dashTitle(t) {
  return String(t || "").replace(/\s-\s/g, " – ");
}

function playKey(rel, opts) {
  opts = opts || {};
  if (!hasCue(rel)) return "";
  const track = rel.previewTrackId || (rel.tracks && rel.tracks[0] && rel.tracks[0].id) || "";
  return `<button type="button" class="key key--play${opts.className ? " " + opts.className : ""}" data-play-release="${attr(rel.id)}"${track ? ` data-play-track="${attr(track)}"` : ""} aria-label="Play ${attr(rel.title)}"><svg class="sc-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="sc-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/></svg></button>`;
}

function crumbs(items) {
  return `<nav class="crumbs" aria-label="Breadcrumb">${items
    .map(([href, label], i) => (href && i < items.length - 1 ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`))
    .join('<span class="crumbs-sep" aria-hidden="true">/</span>')}</nav>`;
}

/** Artist bios are plain text. A blank line starts a new paragraph. */
function bioParagraphs(bio) {
  return String(bio || "")
    .split(/\n\s*\n/)
    .map((s) => s.replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}
function bioText(bio) {
  return bioParagraphs(bio).join(" ");
}
function bioBlock(bio, className) {
  const parts = bioParagraphs(bio);
  if (!parts.length) return "";
  return `<div class="${className} bio">${parts.map((p) => `<p>${esc(p)}</p>`).join("")}</div>`;
}

function sectionHead(title, opts) {
  opts = opts || {};
  const H = opts.h || "h2";
  return `<header class="sec-head"${opts.id ? ` id="${opts.id}"` : ""}>
  <${H} class="sec-title"${opts.titleId ? ` id="${opts.titleId}"` : ""}>${opts.kicker ? `<span class="sec-kicker">${esc(opts.kicker)}</span>` : ""}${esc(title)}</${H}>
  ${opts.link ? `<a class="sec-link" href="${opts.link[0]}">${esc(opts.link[1])}</a>` : ""}
</header>`;
}

module.exports = {
  ROOT, ORIGIN, VERSION, NAV,
  esc, attr, money, clock, slugify, dateLong, dateShort, dateMono, asset,
  releaseSeconds, specLine, formatGlyphs, priceLine, freeDownload, downloadHref, hasCue, onSite,
  readJSON, write, page, cardKey, releaseCard, stale, navHtml, footerHtml, playKey, crumbs, sectionHead, leadSize, dashTitle, bioParagraphs, bioText, bioBlock, MONTHS, MONTHS_SHORT, parseISO,
};
