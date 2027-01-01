/* Scraps: the cuttings pasted beside a story. data/scraps.json holds them by
   story id. A plain string is a line from the story, word for word. An object is
     { line, near }        a line whose quotation marks need closing
     { big, note, near }   a figure or a phrase, and what it means
     { disc: [..], near }  a record label: label, number, title, time
     { photo, zoom, near } a detail of the story's own picture, at "x% y%"
   Each goes beside the paragraph it comes from: the one holding the line, or
   the one holding `near`. The build stops if that text is not in the story. */
"use strict";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: "–", mdash: "—", hellip: "…" };
function plain(html) {
  return String(html)
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n] || m)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ");
}

const curl = (t) => t.replace(/"([^"]*)"/g, "“$1”").replace(/'/g, "’");

function markup(x, n, a, h) {
  const tilt = ["a", "b", "c"][n % 3];
  const wrap = (kind, inner) => `<aside class="scrap scrap--${kind} scrap--${tilt}" aria-hidden="true">${inner}</aside>`;
  if (typeof x === "string" || x.line) return wrap("line", `<span>${h.esc(curl(x.line || x))}</span>`);
  if (x.disc) return wrap("disc", x.disc.map((t) => `<span>${h.esc(t)}</span>`).join(""));
  if (x.photo) {
    return wrap("photo", `<span class="scrap-crop"><img src="${h.asset(a.image)}" alt="" width="1600" height="1066" loading="lazy" style="object-position:${h.attr(x.photo)};transform-origin:${h.attr(x.photo)};transform:scale(${Number(x.zoom) || 2})"/></span><span class="scrap-credit">Detail${h.credit ? ". Photo: " + h.esc(h.credit) : ""}</span>`);
  }
  return wrap("big", `<strong>${h.esc(x.big)}</strong><span>${h.esc(x.note)}</span>`);
}

function withScraps(content, scraps, a, h) {
  if (!scraps.length) return content;
  const paras = [];
  const re = /<p(?:\s[^>]*)?>[\s\S]*?<\/p>/g;
  for (let m; (m = re.exec(content)); ) {
    const before = content.slice(0, m.index);
    if (before.lastIndexOf("<blockquote") > before.lastIndexOf("</blockquote>")) continue;
    paras.push({ at: m.index, end: m.index + m[0].length, text: plain(m[0]) });
  }
  const taken = new Set();
  const put = scraps.map((x) => {
    const want = plain(typeof x === "string" ? x : x.near);
    const line = typeof x === "string" || x.line;
    let i = paras.findIndex((p) => p.text.includes(want));
    if (i < 0) throw new Error(`scraps.json: "${want}" is not in ${a.id}`);
    /* A line from the opening waits two paragraphs, so it is not read twice in
       a row, and no two cuttings share a spot. */
    if (i === 0) i = Math.min(2, paras.length - 1);
    while (taken.has(i) && i < paras.length - 1) i++;
    while (taken.has(i) && i > 1) i--;
    taken.add(i);
    if (i === 0) return null;
    /* A line that opens its paragraph goes after it, not straight above itself.
       So does one that would sit under a chapter heading and read as another. */
    const head = /<\/h2>\s*$/.test(content.slice(0, paras[i].at));
    if (line && i < paras.length - 1 && !taken.has(i + 1) && (head || paras[i].text.trim().startsWith(want))) {
      taken.add(i + 1);
      return { at: paras[i].end, x };
    }
    return { at: paras[i].at, x };
  }).filter(Boolean).sort((x, y) => x.at - y.at);
  /* Down the page, no two neighbours are cut the same way. */
  put.forEach((p, n) => { p.html = markup(p.x, n, a, h); });
  /* From the end, so the earlier places stay where they were. */
  put.map((p, n) => ({ p, n })).sort((x, y) => y.p.at - x.p.at || y.n - x.n).forEach(({ p }) => {
    content = content.slice(0, p.at) + "\n" + p.html + "\n" + content.slice(p.at);
  });
  return content;
}

module.exports = { withScraps, plain };
