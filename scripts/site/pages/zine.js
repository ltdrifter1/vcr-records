"use strict";
const fs = require("fs");
const path = require("path");
const L = require("../lib");
const { esc, attr, asset, dateShort, dateLong, slugify } = L;
const { signGlyph, signChart } = require("../signs");
const { withScraps } = require("../scraps");

const ORDER = ["Feature", "Essay", "Interview", "Scene Report", "Review", "Release", "Mix", "Column", "Horoscope"];
const byDateDesc = (a, b) => (b.date || "").localeCompare(a.date || "");

/* Collage sheet is linked on Night Shift pages only, after the Mac window styles. */
const ZINE_STYLES = [
  "https://fonts.googleapis.com/css2?family=Anton&family=Permanent+Marker&family=Special+Elite&display=swap",
  "/css/zine-collage.css?v=zc12",
];
function zinePage(o) {
  o.styles = ZINE_STYLES.concat(o.styles || []);
  o.scriptVersion = "zs1";
  if (o.ink) o.bodyAttrs = `style="--vol-ink:${attr(o.ink)}"`;
  return L.page(o);
}


function fmt(a) {
  return a.format || a.typeLabel || a.kicker || "";
}
function volumeOf(issues, n) {
  return issues.volumes.find((v) => Number(v.number) === Number(n)) || null;
}
function volLabel(n) {
  const s = String(n == null ? "" : n);
  if (/^A\d+$/i.test(s)) return s.toUpperCase();
  return "Vol. " + s.padStart(2, "0");
}
function isBackIssue(vol) {
  return !!(vol && vol.series === "back");
}
function volKey(vol) {
  return isBackIssue(vol) ? vol.code : vol.number;
}
function volPath(vol) {
  if (isBackIssue(vol)) return "/news/back-" + String(vol.code).toLowerCase();
  return "/news/vol-" + String(vol.number).padStart(2, "0");
}
function volMark(vol) {
  return isBackIssue(vol) ? String(vol.code).toUpperCase() : volLabel(vol.number);
}
function inVolume(articles, n) {
  return articles.filter((a) => !a.archived && a.volume != null && a.volume !== "" && String(a.volume) === String(n));
}
function neighbourVolumes(vol, issues) {
  if (!isBackIssue(vol)) return { prev: volumeOf(issues, vol.number - 1), next: volumeOf(issues, vol.number + 1) };
  const list = issues.backIssues || [];
  const i = list.findIndex((v) => String(v.code) === String(vol.code));
  return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
}
function shelfOf(a, issues) {
  if (a.archived) return { href: "/news/archive", label: "Archive" };
  if (a.volume == null || a.volume === "") return { href: "/news#back-catalogue", label: "Back catalogue" };
  const back = (issues.backIssues || []).find((v) => String(v.code) === String(a.volume));
  if (back) return { href: volPath(back), label: back.title };
  return { href: "/news/vol-" + String(a.volume).padStart(2, "0"), label: volLabel(a.volume) };
}
function backCatalogue(articles) {
  return articles.filter((a) => !a.archived && (a.volume == null || a.volume === ""));
}
function archived(articles) {
  return articles.filter((a) => a.archived);
}

/* Fragments ------------------------------------------------------------- */

function tocItem(a) {
  return `<li>
  <a href="${attr(a.slug)}">${esc(a.headline)}</a>
  <span>${esc(a.dek || "")}</span>
  <time datetime="${attr(a.date)}">${esc(dateShort(a.date))}</time>
</li>`;
}

function contents(list, opts) {
  opts = opts || {};
  const groups = ORDER.map((f) => [f, list.filter((a) => fmt(a) === f && a.slug !== opts.excludeSlug).sort(byDateDesc)]).filter(([, l]) => l.length);
  if (!groups.length) return "";
  return `<section class="issue-contents" aria-labelledby="${opts.id || "contents-title"}">
  <h2 id="${opts.id || "contents-title"}">${esc(opts.title || "Contents")}</h2>
  ${groups
    .map(
      ([f, l]) => `<section>
    <h3 class="mono">${esc(f)}</h3>
    <ol class="issue-toc">
      ${l.map(tocItem).join("\n      ")}
    </ol>
  </section>`
    )
    .join("\n  ")}
</section>`;
}

function coverCreditText(article) {
  if (!article) return "";
  const structured = article.imageCredit && typeof article.imageCredit === "object" ? article.imageCredit : null;
  let name = "";
  if (typeof article.credit === "string") name = article.credit.replace(/^Photo:\s*/i, "");
  else if (typeof article.imageCredit === "string") name = article.imageCredit.replace(/^Photo:\s*/i, "");
  else if (structured) name = structured.author || "";
  if (structured && structured.licence && name && name.indexOf(structured.licence) === -1) return name + ", " + structured.licence;
  return name;
}

function isPlate(article) {
  if (!article) return false;
  if (typeof article.credit === "string" && /^plate:/i.test(article.credit)) return true;
  const licence = article.imageCredit && typeof article.imageCredit === "object" ? article.imageCredit.licence : "";
  return typeof licence === "string" && /original plate/i.test(licence);
}

function spreadCredit(article) {
  if (isPlate(article)) return "Plate · Night Shift";
  return coverCreditText(article);
}

function creditName(article) {
  if (isPlate(article)) return "Plate · Night Shift";
  const structured = article.imageCredit && typeof article.imageCredit === "object" ? article.imageCredit : null;
  if (structured && structured.author) return structured.author;
  const full = spreadCredit(article);
  return full ? full.split(",")[0] : "";
}

function spreadMeta(article) {
  const bits = [fmt(article)];
  if (article.location) bits.push(article.location);
  if (article.readMinutes) bits.push(article.readMinutes + " min");
  const credit = creditName(article);
  if (credit) bits.push(isPlate(article) ? credit : `Photo: ${credit}`);
  return bits.filter(Boolean).join(" · ");
}

function coverBlock(vol, article, zine) {
  if (!article) return "";
  const count = vol.count;
  const credit = coverCreditText(article);
  return `<article class="issue-cover row row--story row--cover">
  <div class="row-main">
    <p class="issue-cover-meta mono row-meta"><span>${esc(vol.mark || volLabel(vol.number))}</span><span>${esc(vol.dateLabel)}</span><span>${count} ${count === 1 ? "story" : "stories"}</span>${credit ? `<span>Cover: ${esc(credit)}</span>` : ""}</p>
    <p class="issue-cover-format mono">${esc(fmt(article))}</p>
    <h2 class="issue-cover-headline row-title"><a href="${attr(article.slug)}">${esc(article.headline)}</a></h2>
    <p class="issue-cover-dek row-dek">${esc(article.dek || "")}</p>
  </div>
  ${article.image ? `<figure class="issue-cover-figure row-art row-art--wide${isPlate(article) ? " is-plate" : ""}"><a href="${attr(article.slug)}"><img src="${asset(article.image)}" alt="${attr(article.imageAlt || "")}" width="1600" height="1066" loading="eager" fetchpriority="high"/></a></figure>` : ""}
</article>`;
}

/* A small copy of a story picture, made by scripts/zine-thumbs.py. */
function thumb(src) {
  const small = "img/zine/" + path.basename(String(src).split("?")[0], ".webp") + "-640.webp";
  return fs.existsSync(path.join(L.ROOT, small)) ? "/" + small : asset(src);
}
function focus(a) {
  return a.imageFocus ? ` style="object-position:${attr(a.imageFocus)}"` : "";
}
function readTime(a) {
  const n = a.readMinutes || (a.words ? Math.max(1, Math.round(a.words / 230)) : 0);
  return n ? `${n} min read` : "";
}
/* The one line that sells a story: its hook, or the first line pulled from it. */
function hookOf(a, scraps) {
  if (a.hook) return a.hook;
  return ((scraps && scraps[a.id]) || []).find((x) => typeof x === "string") || "";
}

/* Listening ------------------------------------------------------------- */

const norm = (v) => String(v || "").replace(/\/+$/, "").toLowerCase();
const PLAY = `<svg class="z-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg><svg class="z-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg>`;

/* What a story plays. A record in the catalogue and a mix on the mixtapes page go
   through the site player, so they carry on while you read and when you leave.
   Anything else opens its own embed on the spot. */
function listenOf(a, data) {
  const l = a.listen;
  if (!l || !l.url) return null;
  const say = (title, artist) => `aria-label="Play ${attr(title)} by ${attr(artist)}" aria-pressed="false"`;
  if (l.kind === "mix") {
    const m = (data.mixtapes.tapes || []).find((t) => norm(t.permalink) === norm(l.url));
    if (m) {
      const mix = { id: m.id, title: m.title, dj: m.dj, cover: m.cover, permalink: m.permalink, year: m.year };
      return { title: m.title.replace(/\s{2,}/g, " "), artist: m.dj, cover: m.cover, note: m.runtime ? `Mix · ${m.runtime}` : "Mix", href: "/tapes", link: "All mixtapes", key: `data-play-mix="${attr(JSON.stringify(mix))}" ${say(m.title, m.dj)}` };
    }
  } else {
    const r = data.catalog.releases.find((x) => L.onSite(x) && norm(x.page) === norm(l.page));
    if (r && L.hasCue(r)) {
      const t = r.previewTrackId || r.tracks[0].id;
      return { title: r.title, artist: r.artist, cover: asset(r.coverThumb || r.cover), note: L.priceLine(r), href: r.page, link: "The record", key: `data-play-release="${attr(r.id)}" data-play-track="${attr(t)}" ${say(r.title, r.artist)}` };
    }
  }
  if (!l.embed) return null;
  return { title: l.title, artist: l.artist, cover: "", note: l.kind === "mix" ? "Mix" : "On Bandcamp", href: l.url, link: l.kind === "mix" ? "On SoundCloud" : "On Bandcamp", key: `data-play-embed="${attr(l.embed)}" data-embed-height="${Number(l.embedHeight) || 120}" aria-label="Play ${attr(l.title)} by ${attr(l.artist)}"` };
}

function listenStrip(a, data) {
  const t = listenOf(a, data);
  if (!t) return "";
  return `<aside class="z-listen" aria-label="Play this while you read">
  <button type="button" class="z-key" ${t.key}>${PLAY}</button>
  ${t.cover ? `<img class="z-listen-art" src="${attr(t.cover)}" alt="" width="96" height="96" referrerpolicy="no-referrer" onerror="this.remove()"/>` : ""}
  <div class="z-listen-main">
    <p class="z-listen-cue">Play this while you read</p>
    <p class="z-listen-title"><strong>${esc(t.title)}</strong> <span>${esc(t.artist)}</span></p>
    <p class="z-listen-foot">${t.note && t.note !== t.link ? `<span>${esc(t.note)}</span>` : ""}<a href="${attr(t.href)}"${/^http/.test(t.href) ? ' target="_blank" rel="noopener noreferrer"' : ""}>${esc(t.link)}</a></p>
  </div>
</aside>`;
}

/** Under the cover: what the story is, how long it takes, and what to play. */
function frontLead(vol, article, data) {
  if (!article) return "";
  return `<div class="front-lead">
  <div class="front-lead-copy">
    <p class="front-lead-dek">${esc(article.dek || "")}</p>
    <p class="front-lead-foot"><a class="front-cover-read" href="${attr(article.slug)}">Read the cover story</a><span>${esc([fmt(article), readTime(article)].filter(Boolean).join(" · "))}</span></p>
    ${listenStrip(article, data)}
  </div>
  ${issueNote(vol)}
</div>`;
}

/** The volume's stories as numbered rows with pictures where there are pictures.
    Order is the issue order. The cover is 01, so the list starts at 02. */
function frontContents(list, opts, data) {
  opts = opts || {};
  const items = list.filter((a) => a.slug !== opts.excludeSlug);
  if (!items.length) return "";
  const pictured = items.filter((a) => a.image);
  const text = items.filter((a) => !a.image);
  let no = opts.startAt ? opts.startAt - 1 : 0;
  const num = () => String(++no).padStart(2, "0");
  return `<section class="front-contents" aria-labelledby="contents-title">
  <h2 id="contents-title">${esc(opts.title || "In this volume")}</h2>
  ${pictured.length ? `<div class="front-grid">
    ${pictured
      .map((a) => {
        const play = listenOf(a, data);
        const line = hookOf(a, data.scraps);
        return `<article class="front-card${isPlate(a) ? " front-card--plate" : ""}">
  <span class="row-art row-art--wide"><img src="${asset(a.image)}" alt="${attr(a.imageAlt || "")}" width="1600" height="1066" loading="lazy"${focus(a)}/></span>
  <span class="mono row-meta"><span class="row-no">${num()}</span><span>${esc(fmt(a))}</span>${readTime(a) ? `<span>${esc(readTime(a))}</span>` : ""}</span>
  <h3 class="row-title"><a class="front-card-link" href="${attr(a.slug)}">${esc(a.headline)}</a></h3>
  ${line ? `<p class="front-card-hook">${esc(line)}</p>` : `<p class="row-dek">${esc(a.dek || "")}</p>`}
  ${play ? `<p class="front-card-play"><button type="button" class="z-key z-key--small" ${play.key}>${PLAY}</button><span><b>${esc(play.title)}</b> ${esc(play.artist)}</span></p>` : ""}
</article>`;
      })
      .join("\n    ")}
  </div>` : ""}
  ${text.length ? `<ol class="front-list">
    ${text
      .map(
        (a) => `<li><a href="${attr(a.slug)}"><span class="front-list-no">${num()}</span><span class="front-list-title">${esc(a.headline)}</span><span class="front-list-meta">${esc(fmt(a))} · ${esc(dateShort(a.date))}</span><span class="front-list-dek">${esc(a.dek || "")}</span></a></li>`
      )
      .join("\n    ")}
  </ol>` : ""}
</section>`;
}

function latestStars(news) {
  const list = ((news && news.articles) || []).filter((a) => a.series === "Stars for the Floor").sort(byDateDesc);
  return list[0] || { slug: "/news/stars-for-the-floor", headline: "Stars for the Floor" };
}

/* One sign at a time. js/zine.js shows the picker, remembers the sign on this
   device and hides the other eleven. Without it, all twelve are on the page. */
function starsPin(zine, news) {
  const stars = zine.stars || [];
  if (!stars.length) return "";
  const chart = latestStars(news);
  return `<aside class="zine-stars-pin" aria-labelledby="stars-pin-title" data-stars>
  <div class="zine-stars-pin-head">
    <p class="zine-stars-kicker mono">Monthly horoscope</p>
    <div class="zine-stars-pin-bar">
      <h2 class="zine-stars-title" id="stars-pin-title">What's your sign?</h2>
      <a class="sec-link zine-stars-pin-chart" href="${attr(chart.slug)}">The chart</a>
    </div>
  </div>
  <div class="stars-pick" role="group" aria-label="Pick your sign" data-stars-pick hidden>
    ${stars.map((s) => `<button type="button" data-sign="${attr(s.id)}" aria-pressed="false">${signGlyph(s.id)}<span>${esc(s.sign)}</span></button>`).join("\n    ")}
  </div>
  <div class="zine-stars-pin-scroll" aria-live="polite">
    <ol>
      ${stars.map((s) => `<li data-sign-card="${attr(s.id)}"><a href="${attr(chart.slug)}#${attr(s.id)}">${signGlyph(s.id)}<span class="sign-name">${esc(s.sign)}</span><em class="mono">${esc(s.dates)}</em><p>${esc(s.text)}</p></a><button type="button" class="stars-share" data-sign-share="${attr(s.sign)}" data-url="${attr(chart.slug)}#${attr(s.id)}" hidden>Send this to ${/^[AEIOU]/.test(s.sign) ? "an" : "a"} ${esc(s.sign)}</button></li>`).join("\n      ")}
    </ol>
  </div>
</aside>`;
}

/* The next volume, before there is anything to read. issues.next names it. */
function nextIssue(issues) {
  const n = issues.next;
  if (!n || !n.date) return "";
  const t = n.teaser || {};
  const num = String(n.number).padStart(2, "0");
  return `<section class="next-issue" aria-labelledby="next-issue-title" style="--vol-ink:${attr(n.ink || "#ffe56a")}">
  <div class="next-issue-art" aria-hidden="true">${t.image ? `<img src="${asset(t.image)}" alt="" width="1600" height="1066" loading="lazy"/>` : ""}<span>${esc(num)}</span></div>
  <div class="next-issue-copy">
    <h2 id="next-issue-title"><span>Vol. ${esc(num)}</span> <span>${esc(n.day || n.dateLabel)}</span></h2>
    <p class="next-issue-line">${esc(t.line || "Not out yet.")} <span data-next-date="${attr(n.date)}"></span></p>
    <form class="footer-form" action="https://formspree.io/f/xqpprzjk" method="POST">
      <input type="hidden" name="_subject" value="Night Shift Vol. ${attr(num)}: tell me when it is out"/>
      <label class="sr-only" for="nextIssueEmail">Email</label>
      <input type="email" id="nextIssueEmail" name="email" placeholder="Email address" required autocomplete="email"/>
      <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true" class="sr-only"/>
      <button type="submit">Tell me first</button>
    </form>
    <p class="footer-fact">One email when it's out. This also puts you on the Club Copy newsletter.</p>
  </div>
</section>`;
}

/* From Vol. 11 on, a volume reads as one issue: the cover, then the pieces in the order the
   desk names them, then the credits. Other volumes keep the format list. */
function issueOrder(list, coverSlug) {
  const ordered = list.slice();
  const i = ordered.findIndex((a) => a.slug === coverSlug);
  if (i > 0) ordered.unshift(ordered.splice(i, 1)[0]);
  return ordered;
}

function spreadCover(vol, article) {
  if (!article) return "";
  const line = vol.coverLine ? `<p class="issue-spread-line">${esc(vol.coverLine)}</p>` : "";
  const credit = spreadCredit(article);
  const caption = credit ? `Photo: ${esc(credit)}` : "";
  return `<article class="issue-spread">
  ${article.image ? `<figure class="issue-spread-figure${isPlate(article) ? " is-plate" : ""}"><a href="${attr(article.slug)}"><img src="${asset(article.image)}" alt="${attr(article.imageAlt || "")}" width="1600" height="1200" loading="eager" fetchpriority="high"/></a>${caption ? `<figcaption class="mono">${caption}</figcaption>` : ""}</figure>` : ""}
  <div class="issue-spread-copy">
    <p class="issue-spread-kicker mono"><span>01</span><span>${esc(fmt(article))}</span>${article.location ? `<span>${esc(article.location)}</span>` : ""}${article.author ? `<span>${esc(article.author)}</span>` : ""}</p>
    <h2 class="issue-spread-title"><a href="${attr(article.slug)}">${esc(article.headline)}</a></h2>
    ${line}
    ${article.dek ? `<p class="issue-spread-dek">${esc(article.dek)}</p>` : ""}
  </div>
</article>`;
}

function spreadContents(list) {
  const rest = list.slice(1);
  if (!rest.length) return "";
  return `<section class="issue-spread-contents" aria-labelledby="contents-title">
  <h2 id="contents-title">Contents</h2>
  <ol class="issue-spread-list">
    ${rest
      .map((a, i) => {
        const no = String(i + 2).padStart(2, "0");
        const art = a.image
          ? `<span class="issue-spread-art${isPlate(a) ? " is-plate" : ""}"><img src="${asset(a.image)}" alt="" width="1600" height="1066" loading="lazy"/></span>`
          : `<span class="issue-spread-art issue-spread-art--folio" aria-hidden="true">${no}</span>`;
        return `<li><a href="${attr(a.slug)}">${art}<span class="issue-spread-main"><span class="issue-spread-meta mono">${esc(no)} · ${esc(spreadMeta(a))}</span><strong class="issue-spread-name">${esc(a.headline)}</strong>${a.hook ? `<span class="issue-spread-hook">${esc(a.hook)}</span>` : a.dek ? `<span class="issue-spread-dek">${esc(a.dek)}</span>` : ""}</span></a></li>`;
      })
      .join("\n    ")}
  </ol>
</section>`;
}

function colophon(vol, list) {
  const authors = [...new Set(list.map((a) => a.author).filter(Boolean))];
  const cover = list.find((a) => a.slug === vol.coverSlug) || list[0];
  const pictures = list.filter((a) => a.image && !isPlate(a) && (!cover || a.slug !== cover.slug));
  const plates = list.filter(isPlate);
  const pictureLine = pictures
    .map((a) => `<a href="${attr(a.slug)}">${esc(a.headline)}</a> · ${esc(spreadCredit(a))}`)
    .join(". ");
  const plateLine = plates.map((a) => `<a href="${attr(a.slug)}">${esc(a.headline)}</a>`).join(", ");
  return `<aside class="issue-colophon" aria-label="Colophon">
  <h2>Colophon</h2>
  <dl>
    <div><dt>Issue</dt><dd>${esc(volLabel(vol.number))} · ${esc(vol.dateLabel)} · ${list.length} ${list.length === 1 ? "piece" : "pieces"}</dd></div>
    ${authors.length ? `<div><dt>Words</dt><dd>${esc(authors.join(", "))}</dd></div>` : ""}
    ${cover ? `<div><dt>Cover</dt><dd><a href="${attr(cover.slug)}">${esc(cover.headline)}</a>${spreadCredit(cover) ? ` · ${esc(spreadCredit(cover))}` : ""}</dd></div>` : ""}
    ${pictureLine ? `<div><dt>Pictures</dt><dd>${pictureLine}.</dd></div>` : ""}
    ${plateLine ? `<div><dt>Plates</dt><dd>Drawn for this issue. ${plateLine}.</dd></div>` : ""}
    <div><dt>Publisher</dt><dd><a href="/about">Copy House Publishing</a></dd></div>
  </dl>
</aside>`;
}

function issueNote(vol) {
  if (!vol || !vol.note) return "";
  return `<aside class="issue-note">
  <p class="sec-kicker">From the desk</p>
  <p class="page-lede">${esc(vol.note)}</p>
</aside>`;
}

function lettersBlock() {
  return `<aside class="zine-letters sec" id="desk" aria-labelledby="desk-title">
  <div class="join-grid">
    <div>
      <p class="mono sec-kicker">Write the desk</p>
      <h2 class="sec-title" id="desk-title">If it happened after two.</h2>
      <p class="page-lede">Gossip, corrections, what you wore, what you played. We read it. The good ones get xeroxed.</p>
    </div>
    <form class="zine-letters-form" action="https://formspree.io/f/xdkwjzzr" method="POST">
      <input type="hidden" name="_subject" value="Night Shift desk letter"/>
      <div class="field"><label for="zine-letter-email">Email</label><input id="zine-letter-email" type="email" name="email" placeholder="your email" required autocomplete="email"/></div>
      <div class="field"><label for="zine-letter-body">Letter</label><textarea id="zine-letter-body" name="letter" rows="4" placeholder="what happened / what you wore / what you played" required></textarea></div>
      <input type="text" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true" class="sr-only zine-honeypot"/>
      <button type="submit" class="btn btn-solid">Send to the desk</button>
    </form>
  </div>
</aside>`;
}

function yearGroups(list) {
  const years = {};
  list.forEach((a) => {
    const y = String(a.date || "").slice(0, 4) || "Undated";
    (years[y] = years[y] || []).push(a);
  });
  return Object.keys(years)
    .sort((a, b) => b.localeCompare(a))
    .map((y) => [y, years[y].sort(byDateDesc)]);
}

function catalogueList(list) {
  return `<ol class="catalogue-list">${list.map((a) => `<li><a href="${attr(a.slug)}">${esc(a.headline)}</a><em class="mono">${esc(fmt(a))}</em><time class="mono" datetime="${attr(a.date)}">${esc(dateShort(a.date))}</time></li>`).join("\n")}</ol>`;
}

function tagBeats(zine) {
  return String((zine && zine.tagline) || "The floor · The fit · The afters")
    .split("·")
    .map((s) => s.trim())
    .filter(Boolean);
}

/* The issue as a printed nameplate: folio number, the name, the month,
   and the three beats of the night. No reversed banner, no "a zine". */
function nameplate(issues, zine, opts) {
  opts = opts || {};
  const vol = volumeOf(issues, issues.current);
  const num = String(issues.current).padStart(2, "0");
  const when = vol && vol.dateLabel ? esc(vol.dateLabel) : "";
  const beats = tagBeats(zine).map((b) => `<span>${esc(b)}</span>`).join("");
  const open = opts.link ? `<span class="zine-plate-open">Open the issue →</span>` : "";
  const titleTag = opts.h || "h1";
  const titleClass = opts.titleClass || "page-title zine-title";
  const titleId = opts.id || "news-title";
  const wordmark = opts.link
    ? `<span class="zine-logo-night">Night</span> <span class="zine-logo-shift">Shift</span>`
    : `<a class="zine-logo" href="/news"><span class="zine-logo-night">Night</span> <span class="zine-logo-shift">Shift</span></a>`;
  const inner = `<span class="zine-plate-num"><span class="zine-plate-vol" aria-hidden="true">Vol.</span><span class="sr-only">Volume </span><span class="zine-plate-digit">${esc(num)}</span></span><${titleTag} class="${titleClass}" id="${titleId}">${wordmark}</${titleTag}><span class="zine-plate-rule" aria-hidden="true"></span>${when ? `<p class="zine-plate-filed">${when}</p>` : ""}<span class="zine-plate-beats">${beats}${open}</span>`;
  if (opts.link) return `<a class="zine-plate" href="/news">${inner}</a>`;
  return `<div class="zine-plate">${inner}</div>`;
}

function zineNav(issues) {
  return `<nav class="zine-cols mono" aria-label="In the volume">
    <a href="/news">${esc(volLabel(issues.current))}</a>
    <a href="/news/series/stars-for-the-floor">Stars</a>
    <a href="/news/artists">Artists</a>
    <a href="/news/places">Places</a>
    <a href="/news/issues">Volumes</a>
    <a href="/news/archive">Archive</a>
    <a href="#desk">Write the desk</a>
  </nav>`;
}

function zineHead(issues, zine, title, opts) {
  opts = opts || {};
  const folio = opts.folio || volumeOf(issues, issues.current);
  const filed = folio && folio.dateLabel ? `<span>${esc(folio.dateLabel)}</span>` : "";
  const mark = opts.compact
    ? `<div class="zine-running"><${opts.h || "h1"} class="zine-running-name" id="news-title"><a class="zine-logo" href="/news"><span class="zine-logo-night">Night</span> <span class="zine-logo-shift">Shift</span></a></${opts.h || "h1"}><p class="zine-slug mono"><span>${esc(volLabel(folio ? folio.number : issues.current))}</span>${filed}</p></div>`
    : nameplate(issues, zine, { h: opts.h || "h1", id: "news-title" });
  return `<header class="page-head zine-masthead${opts.compact ? " zine-masthead--compact" : ""}">
  ${L.crumbs(opts.crumbs || [["/", "Home"], [null, "Night Shift"]])}
  ${mark}
  ${zineNav(issues)}
</header>`;
}

/* The front page masthead is the cover: the name as big as the window allows,
   and the issue's own photographs pasted up beside it. Each picture is a story
   in this volume, so the wall changes when the volume does. */
const WALL_MAX = 4;
function wallTag(a) {
  return `<span class="mast-tag">${esc(a.headline)}</span>`;
}
/* The cover story is the big print, in the volume's ink, with its headline and hook on it. */
function wallCover(a, scraps) {
  const line = hookOf(a, scraps);
  return `<span class="mast-head"><strong><span>${esc(a.headline)}</span></strong>${line ? ` <em>${esc(line)}</em>` : ""}</span>`;
}
function mastWall(list, coverSlug, scraps) {
  const cover = list.find((a) => a.slug === coverSlug && a.image);
  const pics = (cover ? [cover] : []).concat(list.filter((a) => a.image && !isPlate(a) && a !== cover)).slice(0, WALL_MAX);
  if (!pics.length) return "";
  return `<ul class="mast-wall" aria-label="In this volume">
      ${pics
        .map(
          (a) => `<li class="mast-pic${a === cover ? " mast-pic--cover" : ""}${isPlate(a) ? " is-plate" : ""}"><a href="${attr(a.slug)}"><span class="mast-print"><img src="${a === cover ? asset(a.image) : thumb(a.image)}" alt="${attr(a.imageAlt || "")}" width="1600" height="1066" loading="eager"${a === cover ? ' fetchpriority="high"' : ""}${focus(a)}/></span>${a === cover ? wallCover(a, scraps) : wallTag(a)}</a></li>`
        )
        .join("\n      ")}
    </ul>`;
}

function frontMast(issues, zine, list, vol, scraps) {
  const num = String(issues.current).padStart(2, "0");
  const beats = tagBeats(zine).map((b) => `<span>${esc(b)}</span>`).join(" ");
  const wall = mastWall(list, vol.coverSlug, scraps);
  return `<header class="page-head zine-masthead zine-masthead--front">
  ${L.crumbs([["/", "Home"], [null, "Night Shift"]])}
  <div class="mast${wall ? "" : " mast--bare"}"><div class="mast-sheet">
    <h1 class="mast-name" id="news-title"><span class="mast-night">Night</span> <span class="mast-shift">Shift</span></h1>
    ${wall}
    <p class="mast-vol"><span aria-hidden="true">Vol.</span><span class="sr-only">Volume </span><strong>${esc(num)}</strong></p>
    <p class="mast-strap"><span class="mast-date">${esc(vol.dateLabel || "")}</span><span class="mast-beats">${beats}</span></p>
  </div></div>
  ${zineNav(issues)}
</header>`;
}

/* Pages ----------------------------------------------------------------- */

function zineIndex(data) {
  const { news, issues, zine } = data;
  const articles = news.articles;
  const cur = issues.current;
  const vol = Object.assign({ count: inVolume(articles, cur).length }, volumeOf(issues, cur));
  const cover = articles.find((a) => a.slug === vol.coverSlug) || inVolume(articles, cur).sort(byDateDesc)[0];
  const start = (zine.startHere && zine.startHere.slugs ? zine.startHere.slugs : []).map((s) => articles.find((a) => a.slug === s)).filter(Boolean);
  const back = backCatalogue(articles).sort(byDateDesc);
  const main = `
${frontMast(issues, zine, issueOrder(inVolume(articles, cur), vol.coverSlug), vol, data.scraps)}
<div class="news-index-front">
  ${frontLead(vol, cover, data)}
  ${frontContents(inVolume(articles, cur), { excludeSlug: cover && cover.slug, title: "In this volume", startAt: 2 }, data)}
  ${starsPin(zine, news)}
  ${back.length ? `<section class="back-catalogue" id="back-catalogue" aria-labelledby="back-title">
    <h2 id="back-title">Before the volumes</h2>
    ${catalogueList(back.slice(0, 10))}
    ${back.length > 10 ? `<p class="front-more mono"><span>${back.length} pieces before the volumes</span><a href="/news/issues#before">All of them →</a></p>` : ""}
  </section>` : ""}
  ${nextIssue(issues)}
  ${coverWall(issues, articles)}
  <p class="issue-jump mono"><a href="/news/issues">All volumes</a><a href="/news/issues#back">Back issues</a><a href="/news/archive">From the archive</a><a href="/news/artists">Artists</a><a href="/news/places">Places</a><a href="/news/series/stars-for-the-floor">Stars</a></p>
  ${lettersBlock()}
</div>`;
  return zinePage({
    title: "Night Shift",
    description: `Night Shift is the Club Copy zine: the floor, the fit, the afters. ${volLabel(cur)}, ${vol.dateLabel}.`,
    path: "/news",
    bodyClass: "news-listing zine-front",
    mainClass: "news-index",
    main,
    ink: vol.ink,
    image: cover && cover.image,
    scripts: ["cc.js", "zine.js"],
    jsonld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Night Shift", url: L.ORIGIN + "/news", isPartOf: { "@type": "WebSite", name: "Club Copy", url: L.ORIGIN + "/" }, hasPart: inVolume(articles, cur).map((a) => ({ "@type": "Article", headline: a.headline, url: L.ORIGIN + a.slug, datePublished: a.date })) }],
  });
}

function volumePage(vol, data) {
  const { news, issues, zine } = data;
  const list = inVolume(news.articles, volKey(vol));
  const cover = news.articles.find((a) => a.slug === vol.coverSlug) || list.slice().sort(byDateDesc)[0];
  const back = isBackIssue(vol);
  const mark = volMark(vol);
  const crumb = back ? vol.title : mark;
  const v = Object.assign({ count: list.length, mark }, vol);
  const { prev, next } = neighbourVolumes(vol, issues);
  const folio = back ? Object.assign({}, vol, { number: vol.code }) : vol;
  const spread = !back && Number(vol.number) >= 11;
  const ordered = issueOrder(list, vol.coverSlug);
  const jump = `<p class="issue-jump mono">${prev ? `<a href="${attr(volPath(prev))}">← ${esc(volMark(prev))}</a>` : ""}<a href="/news/issues">All volumes</a>${next ? `<a href="${attr(volPath(next))}">${esc(volMark(next))} →</a>` : ""}</p>`;
  const body = spread
    ? `<div class="issue-lead">${spreadCover(v, cover)}
${issueNote(v)}</div>
${spreadContents(ordered)}
${colophon(v, ordered)}
${jump}
${Number(vol.number) === Number(issues.current) ? lettersBlock() : ""}`
    : `${coverBlock(v, cover, zine)}
${issueNote(v)}
${contents(list, { excludeSlug: cover && cover.slug })}
${jump}`;
  const main = `
${zineHead(issues, zine, crumb, { compact: true, folio, crumbs: [["/", "Home"], ["/news", "Night Shift"], ["/news/issues", "Volumes"], [null, crumb]] })}
${body}`;
  return zinePage({
    title: back ? `Night Shift ${vol.title}` : `Night Shift ${volLabel(vol.number)} — ${vol.dateLabel}`,
    description: vol.note || `Night Shift ${volLabel(vol.number)}, ${vol.dateLabel}: ${list.length} stories. Cover: ${cover ? cover.headline : ""}.`,
    path: volPath(vol),
    nav: "/news",
    bodyClass: spread ? "news-listing zine-issue" : "news-listing",
    mainClass: "news-index",
    main,
    ink: vol.ink,
    image: cover && cover.image,
    scripts: ["cc.js", "zine.js"],
  });
}

function issueCard(v, articles, issues) {
  const list = inVolume(articles, volKey(v));
  const cover = articles.find((a) => a.slug === v.coverSlug);
  const back = isBackIssue(v);
  const spine = volMark(v);
  const plate = back ? spine : String(v.number).padStart(2, "0");
  const current = !back && v.number === issues.current;
  return `<a class="issue-card row row--story${current ? " is-current" : ""}" href="${attr(volPath(v))}">
  <div class="row-main">
    <p class="mono row-meta"><span class="issue-spine">${esc(spine)}</span>${back ? `<span>${esc(v.dateLabel)}</span>` : ""}<span class="issue-count">${list.length} ${list.length === 1 ? "story" : "stories"}</span></p>
    <strong class="row-title"><span class="issue-month">${esc(back ? v.title : v.dateLabel)}</span></strong>
    <span class="row-dek">${esc(cover ? cover.headline : v.coverHeadline || "")}</span>
  </div>
  <div class="issue-face row-art">${cover && cover.image ? `<img src="${asset(cover.image)}" alt="${attr(cover.imageAlt || "")}" width="1600" height="1066" loading="lazy"/>` : `<div class="cover-plate"><span class="cover-plate-num">${esc(plate)}</span></div>`}</div>
</a>`;
}

function byBackDate(a, b) {
  return String(b.date || "").localeCompare(String(a.date || "")) || String(b.code).localeCompare(String(a.code), undefined, { numeric: true });
}
/* Every issue before this one, newest first, as the covers themselves. */
function pastIssues(issues) {
  return issues.volumes
    .filter((v) => v.number < issues.current)
    .sort((a, b) => b.number - a.number)
    .concat((issues.backIssues || []).slice().sort(byBackDate));
}
function coverWall(issues, articles) {
  const list = pastIssues(issues);
  if (!list.length) return "";
  return `<section class="back-catalogue" id="back-issues" aria-labelledby="back-issues-title">
  <h2 id="back-issues-title">Back issues</h2>
  <p class="page-lede">${list.length} covers, newest first.</p>
  <ol class="cover-wall">
    ${list
      .map((v) => {
        const a = articles.find((x) => x.slug === v.coverSlug) || {};
        const mark = isBackIssue(v) ? String(v.code).toUpperCase() : String(v.number).padStart(2, "0");
        return `<li${v.ink ? ` style="--vol-ink:${attr(v.ink)}"` : ""}><a href="${attr(volPath(v))}"><span class="cover-print${isPlate(a) ? " is-plate" : ""}">${a.image ? `<img src="${thumb(a.image)}" alt="" width="640" height="427" loading="lazy"${focus(a)}/>` : ""}<b>${esc(mark)}</b></span><strong>${esc(a.headline || v.coverHeadline || "")}</strong><span class="cover-when">${esc(v.dateLabel)}</span></a></li>`;
      })
      .join("\n    ")}
  </ol>
</section>`;
}

/* The story after this one. A volume runs cover first; its last story leads to
   the cover of the issue before it, and the oldest leads back to the new cover,
   so there is always a next one. */
function nextStory(a, articles, issues) {
  const run = (v) => issueOrder(inVolume(articles, volKey(v)), v.coverSlug);
  const now = volumeOf(issues, issues.current);
  const newest = run(now)[0];
  if (a.archived) {
    const l = archived(articles).sort(byDateDesc);
    return l[l.indexOf(a) + 1] || newest;
  }
  const shelf = [now].concat(pastIssues(issues)).map(run).filter((l) => l.length);
  const i = shelf.findIndex((l) => l.includes(a));
  if (i < 0) return newest;
  return shelf[i][shelf[i].indexOf(a) + 1] || (shelf[i + 1] || shelf[0])[0];
}

/* A word too long to sit on a phone at poster size. */
function oneWord(a) {
  return a.headline.split(/\s+/).some((w) => w.length > 15);
}

function nextCard(n, scraps) {
  const line = hookOf(n, scraps);
  return `<a class="z-next${isPlate(n) ? " z-next--plate" : ""}" href="${attr(n.slug)}">
  ${n.image ? `<span class="z-next-art"><img src="${asset(n.image)}" alt="" width="1600" height="1066" loading="lazy"${focus(n)}/></span>` : ""}
  <span class="z-next-copy"><em>Next</em><strong${oneWord(n) ? ' class="is-word"' : ""}><span>${esc(n.headline)}</span></strong>${line ? `<span class="z-next-line">${esc(line)}</span>` : ""}<span class="z-next-meta">${esc([fmt(n), readTime(n)].filter(Boolean).join(" · "))}</span></span>
</a>`;
}

function issuesPage(data) {
  const { news, issues, zine } = data;
  const vols = issues.volumes.slice().sort((a, b) => b.number - a.number);
  const start = (zine.startHere && zine.startHere.slugs ? zine.startHere.slugs : []).map((s) => news.articles.find((a) => a.slug === s)).filter(Boolean);
  const cards = vols.map((v) => issueCard(v, news.articles, issues)).join("\n");
  const backs = (issues.backIssues || []).slice().sort(byBackDate);
  const before = backCatalogue(news.articles);
  const main = `
${zineHead(issues, zine, "Volumes", { compact: true, crumbs: [["/", "Home"], ["/news", "Night Shift"], [null, "Volumes"]] })}
<header class="issues-head sec-head"><h2 class="sec-title"><span class="sec-kicker">Monthly</span>Volumes</h2></header>
<div class="issue-index rows" data-issue-index>
${cards}
</div>
${issues.next ? `<p class="issue-jump mono"><span>Next: ${esc(volLabel(issues.next.number))} · ${esc(issues.next.dateLabel)}</span></p>` : ""}
${backs.length ? `<header class="issues-head sec-head" id="back"><h2 class="sec-title"><span class="sec-kicker">Before 2026</span>Back issues</h2></header>
<p class="page-lede">Seasons from before the monthly volumes. A month with four or more pieces is its own issue. October 2024 is that month. Winter 2025–26 holds December; January and February 2026 are Vol. 01 and Vol. 02.</p>
<div class="issue-index rows" data-back-index>
${backs.map((v) => issueCard(v, news.articles, issues)).join("\n")}
</div>` : ""}
${start.length ? `<section class="start-here" aria-labelledby="start-here-title"><h2 id="start-here-title">Start here</h2><p class="page-lede">${esc(zine.startHere.lead || "")}</p><ol class="issue-toc">${start.map(tocItem).join("\n")}</ol></section>` : ""}
${before.length ? `<section class="back-catalogue" id="before" aria-labelledby="before-title">
  <h2 id="before-title">Before the volumes</h2>
  <p class="page-lede">Earlier pieces from the desk, grouped by year.</p>
  ${yearGroups(before).map(([y, l]) => `<section><h3 class="mono">${esc(y)}</h3>${catalogueList(l)}</section>`).join("\n")}
</section>` : ""}`;
  return zinePage({ title: "Night Shift volumes", description: "Every monthly volume of Night Shift, and the back issues from before 2026.", path: "/news/issues", nav: "/news", bodyClass: "news-listing", mainClass: "news-index", main, scripts: ["cc.js", "zine.js"] });
}

function issueShell(data) {
  const { issues, zine } = data;
  const main = `
${zineHead(issues, zine, "Volume", { compact: true, crumbs: [["/", "Home"], ["/news", "Night Shift"], ["/news/issues", "Volumes"], [null, "Volume"]] })}
<div data-issue-page></div>`;
  return zinePage({ title: "Night Shift volume", description: "A Night Shift volume.", path: "/news/issue", nav: "/news", bodyClass: "news-listing", mainClass: "news-index", main, noindex: true, scripts: ["cc.js", "zine.js", "issue.js"] });
}

function archivePage(data) {
  const { news, issues, zine } = data;
  const list = archived(news.articles).sort(byDateDesc);
  if (!list.length) {
    const main = `
${zineHead(issues, zine, "Archive", { compact: true, crumbs: [["/", "Home"], ["/news", "Night Shift"], [null, "From the archive"]] })}
<header class="issues-head sec-head"><h2 class="sec-title"><span class="sec-kicker">Filed</span>From the archive</h2></header>
<p class="page-lede">What could be kept is in the volumes. The rest has been taken off the desk.</p>
<p class="issue-jump mono"><a href="/news/issues">All volumes</a></p>`;
    return zinePage({ title: "Night Shift archive", description: "Night Shift pieces that remain are filed in the volumes.", path: "/news/archive", nav: "/news", bodyClass: "news-listing", mainClass: "news-index", main, scripts: ["cc.js", "zine.js"] });
  }
  const rows = list
    .map(
      (a) => `<tr data-title="${attr(a.headline)}" data-artist="${attr((a.artists || []).join(", "))}" data-format="${attr(fmt(a))}" data-volume="${attr(a.volume || "")}" data-date="${attr(a.date)}" data-read="${attr(a.readMinutes || "")}"><td><a href="${attr(a.slug)}">${esc(a.headline)}</a></td><td>${esc((a.artists || []).join(", "))}</td><td>${esc(fmt(a))}</td><td>${esc(a.volume ? volLabel(a.volume) : "")}</td><td><time datetime="${attr(a.date)}">${esc(dateShort(a.date))}</time></td><td>${esc(a.readMinutes ? a.readMinutes + " min" : "")}</td></tr>`
    )
    .join("\n");
  const main = `
${zineHead(issues, zine, "Archive", { compact: true, crumbs: [["/", "Home"], ["/news", "Night Shift"], [null, "From the archive"]] })}
<header class="issues-head sec-head"><h2 class="sec-title"><span class="sec-kicker">${list.length} pieces</span>From the archive</h2></header>
<p class="page-lede">These pieces have left the volume and the back catalogue. Each one is still at its own address. The back issues are on the <a href="/news/issues#back">volumes index</a>.</p>
<form class="library-search filters" role="search" data-library-search action="/news/archive">
  <div class="filter"><label class="mono" for="library-q">Search the archive</label><input id="library-q" type="search" name="q" placeholder="Headline, artist, city, format" autocomplete="off" enterkeyhint="search"/></div>
  <p class="mono filter-count library-search-status" data-library-status hidden></p>
</form>
<section class="back-catalogue" id="archive">
  <div class="library-files" data-library-files>
    <table>
      <caption class="sr-only">From the archive</caption>
      <thead><tr>
        <th scope="col" aria-sort="none"><button type="button" data-sort="title">Title</button></th>
        <th scope="col" aria-sort="none"><button type="button" data-sort="artist">Artist</button></th>
        <th scope="col" aria-sort="none"><button type="button" data-sort="format">Format</button></th>
        <th scope="col" aria-sort="none"><button type="button" data-sort="volume">Volume</button></th>
        <th scope="col" aria-sort="descending"><button type="button" data-sort="date">Date</button></th>
        <th scope="col" aria-sort="none"><button type="button" data-sort="read" aria-label="Read time">Read</button></th>
      </tr></thead>
      <tbody>
${rows}
      </tbody>
    </table>
  </div>
</section>`;
  return zinePage({ title: "Night Shift archive", description: `${list.length} archived Night Shift pieces.`, path: "/news/archive", nav: "/news", bodyClass: "news-listing", mainClass: "news-index", main, scripts: ["cc.js", "zine.js"] });
}

function tagIndex(data, key, title, lede) {
  const { news, issues, zine } = data;
  const map = {};
  news.articles.forEach((a) => (a[key] || []).forEach((t) => ((map[t] = map[t] || []).push(a))));
  const names = Object.keys(map).sort((a, b) => a.localeCompare(b));
  const main = `
${zineHead(issues, zine, title, { compact: true, crumbs: [["/", "Home"], ["/news", "Night Shift"], [null, title]] })}
<header class="issues-head sec-head"><h2 class="sec-title"><span class="sec-kicker">${names.length} ${title.toLowerCase()}</span>${esc(title)}</h2></header>
<p class="page-lede">${esc(lede)}</p>
<div class="library-index">
${names.map((n) => `<section id="${attr(slugify(n))}"><h3>${esc(n)}</h3>${catalogueList(map[n].sort(byDateDesc))}</section>`).join("\n")}
</div>`;
  return zinePage({ title: `Night Shift ${title.toLowerCase()}`, description: lede, path: "/news/" + title.toLowerCase(), nav: "/news", bodyClass: "news-listing", mainClass: "news-index", main, scripts: ["cc.js", "zine.js"] });
}

function seriesPage(data) {
  const { news, issues, zine } = data;
  const list = news.articles.filter((a) => a.series === "Stars for the Floor").sort(byDateDesc);
  const main = `
${zineHead(issues, zine, "Stars", { compact: true, crumbs: [["/", "Home"], ["/news", "Night Shift"], [null, "Stars for the Floor"]] })}
${starsPin(zine, data.news)}
<section class="back-catalogue" aria-labelledby="series-title"><h2 id="series-title">The column</h2>${catalogueList(list)}</section>`;
  return zinePage({ title: "Stars for the Floor", description: "Night Shift's monthly horoscope for the dancefloor.", path: "/news/series/stars-for-the-floor", nav: "/news", bodyClass: "news-listing", mainClass: "news-index", main, scripts: ["cc.js", "zine.js"] });
}

/* A horoscope opens on the sign chart, so its photograph follows as a plate
   with the credit the licence asks for. */
function creditedPhoto(a) {
  const c = a.imageCredit;
  if (!a.image || !c || typeof c !== "object") return "";
  const licence = c.licenceUrl ? `<a href="${attr(c.licenceUrl)}">${esc(c.licence)}</a>` : esc(c.licence || "");
  const source = c.sourceUrl ? `<a href="${attr(c.sourceUrl)}">${esc(c.source)}</a>` : esc(c.source || "");
  const note = a.imageCaption ? ` ${esc(a.imageCaption)}` : "";
  return `<figure class="story-hero"><img src="${asset(a.image)}" alt="${attr(a.imageAlt || "")}" width="1280" height="853" loading="lazy"/><figcaption>${esc(c.author)}, ${licence}, via ${source}.${note}</figcaption></figure>\n`;
}

function storyPage(a, data) {
  const { news, issues } = data;
  const articles = news.articles;
  const file = path.join(L.ROOT, "content", "news", a.id + ".html");
  let content = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "<p>This piece is being refiled.</p>";
  const flagsMatch = content.match(/^<!-- story-flags: ([^>]*) -->\n/);
  const flags = flagsMatch ? flagsMatch[1].trim().split(/\s+/) : [];
  if (flagsMatch) content = content.slice(flagsMatch[0].length);
  let hero = "";
  const heroMatch = content.match(/^<figure class="story-hero[^"]*">[\s\S]*?<\/figure>\n?/);
  if (heroMatch) {
    hero = heroMatch[0].replace(/src="(\.\.\/)+/g, 'src="/');
    if (isPlate(a)) hero = hero.replace('class="story-hero', 'class="story-hero story-hero--plate');
    content = content.slice(heroMatch[0].length);
  }
  content = content.replace(/(src|href)="(\.\.\/)+/g, '$1="/');
  if (a.series === "Stars for the Floor") {
    const stars = (data.zine && data.zine.stars) || [];
    let n = 0;
    content = content.replace(/<span class="zine-star-glyph" aria-hidden="true"><\/span>/g, () => {
      const s = stars[n++];
      return `<span class="zine-star-glyph" aria-hidden="true">${s ? signGlyph(s.id) : ""}</span>`;
    });
    hero = `<figure class="story-hero story-hero--signs">${signChart(stars, (s) => "#" + s.id)}<figcaption>Monthly horoscope · twelve signs</figcaption></figure>\n${creditedPhoto(a)}`;
  }

  content = withScraps(content, (data.scraps && data.scraps[a.id]) || [], a, { esc, attr, asset, credit: creditName(a) });
  const next = nextStory(a, articles, issues);
  const shelf = shelfOf(a, issues);
  const vol = a.volume ? issues.volumes.concat(issues.backIssues || []).find((v) => String(volKey(v)) === String(a.volume)) : null;
  const onCover = !!(vol && vol.ink && vol.coverSlug === a.slug && !isPlate(a));
  if (onCover) hero = hero.replace('class="story-hero', 'class="story-hero story-hero--ink');
  const rest = a.archived || !vol ? [] : issueOrder(inVolume(articles, a.volume), vol.coverSlug).filter((x) => x !== a && x !== next);
  const size = oneWord(a) ? " is-word" : a.headline.length > 38 ? " is-long" : a.headline.length > 20 ? " is-mid" : "";
  const info = [
    ["format", fmt(a)],
    ["volume", a.volume ? String(a.volume) : ""],
    ["date", a.dateLabel || dateShort(a.date)],
    ["author", a.author || ""],
    ["places", (a.places || []).join(", ")],
    ["artists", (a.artists || []).join(", ")],
    ["words", a.words ? `${a.words.toLocaleString("en-CA")} words · ${a.readMinutes || Math.max(1, Math.round(a.words / 230))} min` : ""],
    ["photo", a.credit || a.imageCredit || ""],
  ].filter(([, v]) => v);

  const main = `
<div class="zine-sheet zine-sheet--story">
  ${L.crumbs([["/", "Home"], ["/news", "Night Shift"], [null, a.headline]]).replace('class="crumbs"', 'class="crumbs zine-story-crumbs"')}
  <article class="news-article news-article--essay" data-zine-story>
    <header class="story-top">
      <p class="news-kicker mono"><span>${esc((a.kicker || fmt(a)).toUpperCase())}</span></p>
      <h1 class="zine-headline${size}"><span>${esc(a.headline)}</span></h1>
    </header>
    ${hero}
    <div class="story-deck">
      ${a.hook ? `<p class="story-hook">${esc(a.hook)}</p>` : ""}
      ${a.dek ? `<p class="zine-dek">${esc(a.dek)}</p>` : ""}
      <p class="story-by">${esc([a.author, readTime(a)].filter(Boolean).join(" · "))}</p>
      ${listenStrip(a, data)}
    </div>
    <dl class="file-info mono" data-file-info>
      ${info.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("\n      ")}
    </dl>
    <div class="news-body news-body--essay${flags.map((f) => " news-body--" + f).join("")}">
${content.trim()}
    </div>
    ${nextCard(next, data.scraps)}
    <nav class="z-rest" aria-label="More from this issue">
      ${rest.length ? `<h2>Also in this issue</h2>
      <ul>
        ${rest.map((x) => `<li><a href="${attr(x.slug)}"><strong>${esc(x.headline)}</strong><span>${esc(hookOf(x, data.scraps) || fmt(x))}</span></a></li>`).join("\n        ")}
      </ul>` : ""}
      <p class="issue-jump mono"><a href="${attr(shelf.href)}">${esc(shelf.label)}</a><a href="/news/issues">All volumes</a></p>
    </nav>
    ${lettersBlock()}
  </article>
</div>`;
  return zinePage({
    title: a.headline,
    description: a.dek || a.headline,
    path: a.slug,
    nav: "/news",
    bodyClass: "news-listing news-story",
    mainClass: "news-page",
    main,
    ink: vol && vol.ink,
    image: a.image,
    ogType: "article",
    scripts: ["cc.js", "zine.js"],
    jsonld: [{ "@context": "https://schema.org", "@type": "Article", headline: a.headline, description: a.dek, datePublished: a.date, author: { "@type": "Person", name: a.author || "CJ Archer" }, publisher: { "@type": "Organization", name: "Club Copy", logo: { "@type": "ImageObject", url: L.ORIGIN + "/apple-touch-icon.png" } }, image: a.image ? L.ORIGIN + asset(a.image) : undefined, mainEntityOfPage: L.ORIGIN + a.slug, isPartOf: { "@type": "Periodical", name: "Night Shift" }, articleSection: fmt(a), wordCount: a.words }],
  });
}

module.exports = { zineIndex, volumePage, issuesPage, issueShell, archivePage, tagIndex, seriesPage, storyPage, inVolume, nameplate, nextStory, listenOf };
