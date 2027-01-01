/* Night Shift — magazine chrome.
   Tonight's record, the wire, letters, live date. Stay in the zine. */
(function () {
  "use strict";

  var DAYS = "sun mon tue wed thu fri sat".split(" ");
  var MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

  function inStory() {
    return /\/news\/[^/]+/.test(location.pathname);
  }

  function asset(src) {
    if (!src) return src;
    if (/^https?:\/\//.test(src) || src.charAt(0) === "/") return src;
    return inStory() ? "../" + src : src;
  }

  function zineDate(d) {
    d = d || new Date();
    var dd = d.getDate();
    var yy = String(d.getFullYear()).slice(2);
    return (
      DAYS[d.getDay()] +
      " " +
      (dd < 10 ? "0" : "") +
      dd +
      " " +
      MONTHS[d.getMonth()] +
      " " +
      yy
    );
  }

  /* Seven nights. The apartment, the rain, the afters, the floor. */
  var TONIGHT = [
    {
      slug: "/news/love-deluxe",
      kicker: "sunday recovery",
      title: "Love Deluxe",
      artist: "Sade",
      dek: "Sade's fourth album, Epic, 26 October 1992. Quiet, on this record, is a decision with a rhythm section under it.",
      image: "news-love-deluxe.webp",
      spec: ["1992", "epic", "lp"]
    },
    {
      slug: "/news/dummy",
      kicker: "monday rain",
      title: "Dummy",
      artist: "Portishead",
      dek: "Portishead's debut, Go! Beat, 22 August 1994: a Bristol album that made the sample feel like a voice.",
      image: "news-dummy.webp",
      spec: ["1994", "go! beat", "lp"]
    },
    {
      slug: "/news/the-after-is-the-point",
      kicker: "tuesday afters",
      title: "Nobody Asked What to Put On",
      artist: "Night Shift",
      dek: "The photograph is the brochure. The night that matters starts when someone plays a record and nobody votes on it.",
      image: "news-afters.webp",
      spec: ["afters", "no vote"]
    },
    {
      slug: "/news/donuts",
      kicker: "wednesday loops",
      title: "Donuts",
      artist: "J Dilla",
      dek: "J Dilla's Donuts, Stones Throw, 7 February 2006: thirty-one short instrumentals, released three days before he died.",
      image: "news-donuts.webp",
      spec: ["2006", "stones throw", "lp"]
    },
    {
      slug: "/news/last-emperor",
      kicker: "thursday cinema",
      title: "The Last Emperor",
      artist: "Ryuichi Sakamoto",
      dek: "Sakamoto, Byrne, and Cong Su scored The Last Emperor in 1987. The music holds up with the film turned off.",
      image: "news-last-emperor.webp",
      spec: ["1987", "virgin", "ost"]
    },
    {
      slug: "/news/headphones-on",
      kicker: "friday floor",
      title: "Headphones On",
      artist: "Addison Rae",
      dek: "Addison’s debut is twelve tracks and no features. Charli said trust the ideas, and I did on the walk home.",
      image: "news-headphones.webp",
      spec: ["2025", "columbia", "lp"]
    },
    {
      slug: "/news/she-showed-up",
      kicker: "saturday door",
      title: "She Showed Up",
      artist: "Lorde",
      dek: "On 25 May 2025 Lorde stood in the crowd at Mary's Underground in Sydney for a night of her own song.",
      image: "news-showed-up.webp",
      spec: ["live", "no green room"]
    }
  ];

  /* The desk plays the record that is out, not a rotating outside LP. */
  var HOUSE = {
    slug: "/you-are-love",
    kicker: "CC004 · out now",
    title: "You Are (Love)",
    artist: "Riscape",
    dek: "Four tracks. Digital is live. Cassette is sold out.",
    image: "you-are-love-cover.webp",
    spec: ["CC004", "EP", "2026"]
  };

  function tonightPick() {
    return HOUSE;
  }

  function stampDates() {
    var nodes = document.querySelectorAll("[data-zine-date]");
    var label = zineDate();
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = label;
  }

  function specMarkup(bits) {
    if (!bits || !bits.length) return "";
    return bits.map(function (bit) {
      return "<span>" + bit + "</span>";
    }).join("");
  }

  function fillTonight(root) {
    var pick = tonightPick();
    var nodes = (root || document).querySelectorAll("[data-tonight]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var link = el.tagName === "A" ? el : el.querySelector("[data-tonight-link]");
      var img = el.querySelector("[data-tonight-img]");
      var kicker = el.querySelector("[data-tonight-kicker]");
      var title = el.querySelector("[data-tonight-title]");
      var artist = el.querySelector("[data-tonight-artist]");
      var dek = el.querySelector("[data-tonight-dek]");
      var spec = el.querySelector("[data-tonight-spec]");
      if (link) link.setAttribute("href", pick.slug);
      if (el.tagName === "A") el.setAttribute("href", pick.slug);
      if (img) {
        img.setAttribute("src", asset(pick.image));
        img.setAttribute("alt", pick.title + ", " + pick.artist);
      }
      if (kicker) kicker.textContent = pick.kicker;
      if (title) title.textContent = pick.title;
      if (artist) artist.textContent = pick.artist;
      if (dek) dek.textContent = pick.dek;
      if (spec) {
        spec.innerHTML = specMarkup(pick.spec);
        spec.hidden = !pick.spec || !pick.spec.length;
      }
    }
  }

  function ensureStoryFolio() {
    if (!document.body.classList.contains("news-story")) return;
    if (document.querySelector(".story-meta, .zine-story-folio, [data-file-info]")) return;
    var crumbs = document.querySelector(".zine-story-crumbs");
    if (!crumbs) return;
    var kicker = document.querySelector(".news-kicker span");
    var desk = kicker ? kicker.textContent.trim() : "zine";
    var p = document.createElement("p");
    p.className = "zine-story-folio";
    p.innerHTML =
      "<span>night shift</span>" +
      "<span>" + desk + "</span>";
    crumbs.after(p);
  }

  function loadNews(cb) {
    var url = asset("data/news.json");
    fetch(url, { credentials: "same-origin" })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        cb(data && data.articles ? data.articles : []);
      })
      .catch(function () {
        cb([]);
      });
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function postedMeta(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T12:00:00");
    if (isNaN(d.getTime())) return "";
    var dd = d.getDate();
    var yy = String(d.getFullYear()).slice(2);
    return (
      "posted " +
      (dd < 10 ? "0" : "") +
      dd +
      " " +
      MONTHS[d.getMonth()] +
      " " +
      yy
    );
  }

  function homePostHtml(a) {
    var kicker = a.format || a.typeLabel || a.kicker || a.type || "";
    return (
      '<a class="zine-post rv in" href="' +
      esc(a.slug) +
      '" data-date="' +
      esc(a.date) +
      '" data-type="' +
      esc(a.type || "") +
      '">' +
      '<div class="zine-post-art"><img src="' +
      esc(asset(a.image)) +
      '" alt="' +
      esc(a.imageAlt || a.headline || "") +
      '" width="1400" height="1400" loading="lazy"/></div>' +
      "<div>" +
      '<p class="zine-post-kicker">' +
      esc(kicker) +
      "</p>" +
      '<h3 class="zine-post-title">' +
      esc(a.headline || "") +
      "</h3>" +
      '<p class="zine-post-dek">' +
      esc(a.dek || "") +
      "</p>" +
      '<p class="zine-post-meta">' +
      postedMeta(a.date) +
      "</p>" +
      "</div></a>"
    );
  }

  function coverSlug() {
    var link = document.querySelector(".zine--home .zine-cover-title a, .zine-lead .zine-headline a");
    if (!link) return "";
    var href = link.getAttribute("href") || "";
    if (href.charAt(href.length - 1) === "/") href = href.slice(0, -1);
    return href;
  }

  function currentVolume(articles) {
    var current = 0;
    (articles || []).forEach(function (a) {
      var n = Number(a.volume);
      if (!a.archived && a.volume != null && a.volume !== "" && isFinite(n) && n > current) current = n;
    });
    return current;
  }

  function fillHomePosts(articles) {
    var root = document.querySelector("[data-zine-posts]");
    if (!root || root.querySelector(".zine-post")) return;
    var lead = coverSlug();
    var list = (articles || [])
      .slice()
      .sort(function (a, b) {
        return (b.date || "").localeCompare(a.date || "");
      })
      .filter(function (a) {
        if (a.archived || Number(a.volume) !== currentVolume(articles)) return false;
        var slug = a.slug || "";
        if (slug.charAt(slug.length - 1) === "/") slug = slug.slice(0, -1);
        return !lead || slug !== lead;
      })
      .slice(0, 3);
    if (!list.length) return;
    root.innerHTML = list.map(homePostHtml).join("");
  }

  function bindLibrarySearch() {
    var form = document.querySelector("[data-library-search]");
    if (!form) return;
    var input = form.querySelector("input");
    var status = document.querySelector("[data-library-status]");
    if (!input) return;
    loadNews(function (articles) {
      var index = (articles || []).map(function (a) {
        return {
          slug: a.slug,
          text: [a.headline, a.dek, a.format, a.kicker, (a.artists || []).join(" "), (a.places || []).join(" ")]
            .join(" ")
            .toLowerCase()
        };
      });
      function rowFor(slug) {
        for (var i = 0; i < index.length; i++) if (index[i].slug === slug) return index[i];
        return null;
      }
      function slugOf(el) {
        var link = el.querySelector("a[href*='/news/']");
        if (!link) return "";
        var href = link.getAttribute("href") || "";
        if (href.charAt(href.length - 1) === "/") href = href.slice(0, -1);
        return href;
      }
      function apply() {
        var terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        var items = document.querySelectorAll(".issue-cover, .issue-toc li, .catalogue-list li, .start-here li, .library-files tbody tr");
        var seen = {};
        var shown = 0;
        for (var i = 0; i < items.length; i++) {
          var el = items[i];
          var slug = slugOf(el);
          if (!slug || slug === "/news" || slug.indexOf("/news/") !== 0) continue;
          if (slug.indexOf("/news/archive") === 0 || slug.indexOf("/news/artists") === 0 || slug.indexOf("/news/places") === 0 || slug.indexOf("/news/series") === 0 || slug.indexOf("/news/issue") === 0 || slug.indexOf("/news/vol-") === 0 || slug.indexOf("/news/back-") === 0) continue;
          var row = rowFor(slug);
          var ok = !terms.length;
          if (!ok && row) {
            ok = true;
            for (var t = 0; t < terms.length; t++) {
              if (row.text.indexOf(terms[t]) === -1) ok = false;
            }
          }
          el.classList.toggle("library-dim", !ok);
          if (libraryInactive(el)) continue;
          if (ok && !seen[slug]) {
            seen[slug] = true;
            shown++;
          }
        }
        var blocks = document.querySelectorAll(".issue-contents > section, .back-catalogue > section, .start-here");
        for (var b = 0; b < blocks.length; b++) {
          var live = blocks[b].querySelector("li:not(.library-dim)");
          blocks[b].classList.toggle("library-dim", terms.length > 0 && !live);
        }
        if (status) {
          status.hidden = !terms.length;
          status.textContent = !terms.length ? "" : shown ? shown + " in the library" : "Nothing under that name.";
        }
      }
      input.addEventListener("input", apply);
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        apply();
      });
    });
  }

  function libraryInactive(el) {
    var listMode = document.documentElement.classList.contains("library-list");
    if (el.closest(".library-files")) return !listMode;
    if (el.closest(".back-catalogue") && el.closest(".catalogue-list")) return listMode;
    return false;
  }

  function compareLibraryRows(a, b, key, dir) {
    var av = a.getAttribute("data-" + key) || "";
    var bv = b.getAttribute("data-" + key) || "";
    if (!av && !bv) return 0;
    if (!av) return 1;
    if (!bv) return -1;
    var n = 0;
    if (key === "date" || key === "read" || key === "issue" || key === "volume") n = Number(av) - Number(bv);
    else n = av.localeCompare(bv, undefined, { sensitivity: "base", numeric: true });
    if (n === 0) return 0;
    return dir === "asc" ? n : -n;
  }

  function bindLibrarySort(files) {
    var buttons = files.querySelectorAll("[data-sort]");
    var tbody = files.querySelector("tbody");
    if (!buttons.length || !tbody) return;
    var key = "date";
    var dir = "desc";
    try {
      var saved = localStorage.getItem("cc-nightshift-sort") || "";
      var parts = saved.split(":");
      if (parts[0]) key = parts[0];
      if (parts[1] === "asc" || parts[1] === "desc") dir = parts[1];
    } catch (err) {}
    function apply(nextKey, nextDir) {
      key = nextKey;
      dir = nextDir;
      var rows = Array.prototype.slice.call(tbody.querySelectorAll("tr"));
      rows.sort(function (a, b) { return compareLibraryRows(a, b, key, dir); });
      for (var i = 0; i < rows.length; i++) tbody.appendChild(rows[i]);
      for (var h = 0; h < buttons.length; h++) {
        var th = buttons[h].closest("th") || buttons[h];
        var buttonKey = buttons[h].getAttribute("data-sort");
        th.setAttribute("aria-sort", buttonKey === key ? (dir === "asc" ? "ascending" : "descending") : "none");
      }
      try { localStorage.setItem("cc-nightshift-sort", key + ":" + dir); } catch (err) {}
    }
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener("click", function (event) {
        var nextKey = event.currentTarget.getAttribute("data-sort");
        var nextDir;
        if (nextKey !== key) nextDir = (nextKey === "date" || nextKey === "read" || nextKey === "issue" || nextKey === "volume") ? "desc" : "asc";
        else nextDir = dir === "asc" ? "desc" : "asc";
        apply(nextKey, nextDir);
      });
    }
    apply(key, dir);
  }

  function bindLibraryView() {
    var root = document.querySelector("[data-library-view]");
    var files = document.querySelector("[data-library-files]");
    if (!root || !files) return;
    var buttons = root.querySelectorAll("[data-library-mode]");
    function syncPressed() {
      var list = document.documentElement.classList.contains("library-list");
      for (var i = 0; i < buttons.length; i++) {
        var on = buttons[i].getAttribute("data-library-mode") === (list ? "list" : "cards");
        buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
      }
    }
    function setMode(mode) {
      document.documentElement.classList.toggle("library-list", mode === "list");
      try { localStorage.setItem("cc-nightshift-view", mode); } catch (err) {}
      syncPressed();
      var input = document.querySelector("[data-library-search] input");
      if (input) input.dispatchEvent(new Event("input"));
    }
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener("click", function (event) {
        setMode(event.currentTarget.getAttribute("data-library-mode") || "cards");
      });
    }
    syncPressed();
    bindLibrarySort(files);
  }

  /* What has been read, kept on this device. A story counts once its last
     paragraph has been on screen. */
  var READ = "cc-nightshift-read";
  function readList() {
    try { return JSON.parse(localStorage.getItem(READ) || "[]"); } catch (e) { return []; }
  }
  function stamp(el, text) {
    var s = el.querySelector(":scope > .z-read, :scope > a > .z-read");
    if (!text) { if (s) s.remove(); return; }
    if (!s) {
      s = document.createElement("span");
      s.className = "z-read";
      (el.matches(".front-card") ? el : el.querySelector("a") || el).appendChild(s);
    }
    s.textContent = text;
  }
  function paintRead() {
    var read = readList(), cards = document.querySelectorAll("[data-story]");
    cards.forEach(function (c) { stamp(c, read.indexOf(c.getAttribute("data-story").split("/").pop()) >= 0 ? "Read" : ""); });
    document.querySelectorAll("[data-stories]").forEach(function (c) {
      var all = c.getAttribute("data-stories").split(" "), n = all.filter(function (id) { return read.indexOf(id) >= 0; }).length;
      stamp(c, !n ? "" : n === all.length ? "Read" : n + " of " + all.length);
    });
  }

  function bindRemote() {
    var bar = document.querySelector("[data-remote]"), body = document.querySelector(".news-body");
    if (!bar || !body) return;
    var article = bar.closest("[data-story-id]"), id = article.getAttribute("data-story-id");
    var line = bar.querySelector("[data-remote-line]"), left = bar.querySelector("[data-remote-left]"), meter = bar.querySelector("[data-remote-bar]");
    var title = line.textContent, mins = Number(bar.getAttribute("data-minutes")) || 1, done = false;
    var scroller = document.getElementById("winBody") || document.documentElement;
    var tracks = bar.querySelector(".z-tracks"), heads = tracks ? body.querySelectorAll("h2[id]") : [], now = -1, tune = "";
    function label() {
      var h = heads[now - 1];
      line.textContent = tune || (h ? h.textContent : title);
    }
    /* Where each chapter starts, marked on the meter. */
    function rule() {
      var b = body.getBoundingClientRect();
      meter.parentNode.querySelectorAll("b").forEach(function (m) { m.remove(); });
      Array.prototype.forEach.call(heads, function (h) {
        var m = document.createElement("b");
        m.style.left = (h.getBoundingClientRect().top - b.top) / b.height * 100 + "%";
        meter.parentNode.appendChild(m);
      });
    }
    if (tracks) {
      tracks.addEventListener("click", function (e) {
        var a = e.target.closest("a");
        if (!a) return;
        e.preventDefault();
        tracks.open = false;
        var h = document.getElementById(a.getAttribute("href").slice(1));
        h.setAttribute("tabindex", "-1");
        h.focus({ preventScroll: true });
        h.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      });
      document.addEventListener("click", function (e) { if (!tracks.contains(e.target)) tracks.open = false; });
      tracks.addEventListener("keydown", function (e) { if (e.key === "Escape" && tracks.open) { tracks.open = false; tracks.firstElementChild.focus(); } });
    }
    function measure() {
      var b = body.getBoundingClientRect(), v = scroller.getBoundingClientRect();
      var at = Math.max(0, Math.min(1, (Math.min(v.bottom, innerHeight) - b.top) / b.height));
      bar.hidden = b.top > v.bottom - 80;
      meter.style.width = at * 100 + "%";
      var m = Math.ceil(mins * (1 - at));
      left.innerHTML = at >= 0.995 ? "End" : Math.max(1, m) + " min<i> left</i>";
      bar.classList.toggle("is-end", at >= 0.995);
      var n = 0;
      Array.prototype.forEach.call(heads, function (h, i) { if (h.getBoundingClientRect().top < v.top + v.height * 0.5) n = i + 1; });
      if (tracks && n !== now) {
        now = n;
        bar.querySelector("[data-remote-track]").textContent = (n < 10 ? "0" : "") + n;
        tracks.querySelectorAll("a").forEach(function (a, i) { if (i === n - 1) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
        label();
      }
      if (at >= 0.995 && !done) {
        done = true;
        var read = readList();
        if (read.indexOf(id) < 0) {
          read.push(id);
          try { localStorage.setItem(READ, JSON.stringify(read)); } catch (e) {}
          paintRead();
        }
      }
    }
    var due = 0;
    function soon() { if (!due) due = requestAnimationFrame(function () { due = 0; measure(); }); }
    scroller.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    if (window.ResizeObserver) new ResizeObserver(function () { rule(); soon(); }).observe(body);
    function sound(d) {
      var on = !!(d && d.playing && d.track);
      bar.classList.toggle("is-on", on);
      tune = on ? d.track.title : "";
      label();
    }
    window.addEventListener("vcr:player", function (e) { sound(e.detail); });
    if (window.VCRPlayer && VCRPlayer.getState) sound(VCRPlayer.getState());
    measure();
  }

  /* One sign at a time. The sign is kept on this device. */
  function bindStars() {
    var root = document.querySelector("[data-stars]");
    var pick = root && root.querySelector("[data-stars-pick]");
    if (!pick) return;
    var KEY = "cc-nightshift-sign";
    var cards = root.querySelectorAll("[data-sign-card]");
    var title = root.querySelector(".zine-stars-title");
    function show(id) {
      var found = false;
      for (var i = 0; i < cards.length; i++) {
        var on = cards[i].getAttribute("data-sign-card") === id;
        cards[i].hidden = !on;
        if (on) found = true;
      }
      pick.querySelectorAll("[data-sign]").forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-sign") === id ? "true" : "false");
      });
      root.classList.toggle("has-sign", found);
      if (title) title.textContent = found ? "Stars for the Floor" : "What's your sign?";
    }
    pick.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sign]");
      if (!b) return;
      var id = b.getAttribute("data-sign");
      try { localStorage.setItem(KEY, id); } catch (err) {}
      show(id);
    });
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-sign-share]");
      if (!b || !window.CCShare) return;
      var text = b.parentNode.querySelector("p").textContent;
      window.CCShare.open({ title: b.getAttribute("data-sign-share") + ": " + text, url: location.origin + b.getAttribute("data-url") });
    });
    root.classList.add("is-picker");
    pick.hidden = false;
    root.querySelectorAll("[data-sign-share]").forEach(function (b) { b.hidden = false; });
    var saved = "";
    try { saved = localStorage.getItem(KEY) || ""; } catch (err) {}
    show(saved);
  }

  /* Play keys. Records go through [data-play-release], which player.js and
     desk.js own. A mix is handed to the same player here. A track that is in
     neither place opens its own embed under the key. */
  function bindPlay() {
    function mixOf(b) { return JSON.parse(b.getAttribute("data-play-mix")); }
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-play-mix], [data-play-embed]");
      if (!b) return;
      var P = window.VCRPlayer;
      if (b.hasAttribute("data-play-mix")) {
        if (!P || !P.playMix) return;
        var mix = mixOf(b);
        var cur = P.current && P.current();
        if (cur && cur.id === mix.id) P.toggle();
        else P.playMix(mix, [mix]);
        return;
      }
      var host = b.closest(".z-listen, .front-card-play");
      if (!host || host.nextElementSibling && host.nextElementSibling.classList.contains("z-embed")) return;
      try { if (P && P.getState && P.getState().playing) P.pause(); } catch (err) {}
      var frame = document.createElement("iframe");
      frame.className = "z-embed";
      frame.src = b.getAttribute("data-play-embed");
      frame.title = b.getAttribute("aria-label");
      frame.height = b.getAttribute("data-embed-height");
      frame.setAttribute("allow", "autoplay; encrypted-media");
      host.after(frame);
      frame.focus();
    });
    function paint(d) {
      var id = d && d.playing && d.track ? d.track.id : "";
      document.querySelectorAll("[data-play-mix]").forEach(function (b) {
        var on = !!id && mixOf(b).id === id;
        b.classList.toggle("is-playing", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    window.addEventListener("vcr:player", function (e) { paint(e.detail); });
    if (window.VCRPlayer && VCRPlayer.getState) paint(VCRPlayer.getState());
  }

  /* How long until the next volume. The page is built once; this is not. */
  function countdown() {
    var el = document.querySelector("[data-next-date]");
    if (!el) return;
    var d = el.getAttribute("data-next-date").split("-");
    var now = new Date();
    var n = Math.round((new Date(+d[0], d[1] - 1, +d[2]) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
    el.textContent = n > 1 ? n + " nights to go." : n === 1 ? "Tomorrow night." : n === 0 ? "Tonight." : "Any night now.";
  }

  ensureStoryFolio();
  stampDates();
  bindStars();
  bindPlay();
  countdown();
  fillTonight();
  bindLibrarySearch();
  bindLibraryView();
  paintRead();
  bindRemote();
  window.addEventListener("storage", function (e) { if (e.key === READ) paintRead(); });

  var homePosts = document.querySelector("[data-zine-posts]");
  if (homePosts) loadNews(fillHomePosts);
})();
