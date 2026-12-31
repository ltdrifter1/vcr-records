/* Club Copy — the desk. The music never stops because the page never leaves.

   The first page you land on is the desk: it owns the player and the menu bar.
   Every page after that opens in a window on it, as a real page in a
   same-origin frame, so its own scripts and styles run untouched.

   This file runs in both places. On the desk it is the window manager
   (window.CCDesk). Inside a window (window.CC_FRAMED, set in the page head) it
   hands clicks, keys and links to the desk, and window.VCRPlayer there is the
   desk's own player. With no JavaScript every link is still a plain link. */
(function () {
  "use strict";

  /* These take the whole tab: the games, and anything that is not a page. */
  var LEAVE = /^\/(play|skate|whiteout|washout|rally|checkout)(\/|$)/;
  var FILE = /\.(?!html$)[a-z0-9]{2,5}$/i;
  var MAX = 6;

  function pathOf(url) {
    var u = new URL(url, window.location.origin);
    return u.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "").replace(/(.)\/$/, "$1");
  }
  function tidy(url) {
    var u = new URL(url, window.location.origin);
    ["play", "t", "at", "stage", "radio"].forEach(function (k) { u.searchParams.delete(k); });
    return pathOf(u.href) + u.search + u.hash;
  }

  /* What a click on a link means: "page" opens on the desk, "leave" takes the
     tab, "tab" opens a new one, "" is left to the browser. */
  function kind(a, doc) {
    if (!a || !a.href) return "";
    var u;
    try { u = new URL(a.href, doc.baseURI); } catch (e) { return ""; }
    if (!/^https?:$/.test(u.protocol)) return "";
    if (u.origin !== window.location.origin) return a.target ? "" : "tab";
    if (a.target && a.target !== "_self") return "";
    if (/^\/api\//.test(u.pathname) || FILE.test(u.pathname)) return "tab";   /* downloads and pictures */
    if (LEAVE.test(u.pathname)) return "leave";
    if (u.hash && pathOf(u.href) === pathOf(doc.defaultView.location.href) && u.search === doc.defaultView.location.search) return "jump";
    return "page";
  }

  function onLinks(win, go) {
    win.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
      var a = e.target && e.target.closest && e.target.closest("a[href]");
      var k = kind(a, win.document);
      if (!k) return;
      if (k === "tab") {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        return;
      }
      if (k === "jump") {
        if (!window.CC_FRAMED) return;
        e.preventDefault();
        var spot = win.document.getElementById(decodeURIComponent(new URL(a.href).hash.slice(1)));
        if (spot) spot.scrollIntoView({ block: "start" });
        return;
      }
      if (k === "leave") {
        if (!window.CC_FRAMED) return;
        e.preventDefault();
        window.top.location.href = a.href;
        return;
      }
      e.preventDefault();
      go(a.href, a, e);
    });
  }

  window.ClubCopy = window.ClubCopy || {};

  /* ---- Inside a window --------------------------------------------------- */
  if (window.CC_FRAMED) {
    var desk = window.parent.CCDesk;
    var top = window.parent;
    window.VCRPlayer = top.VCRPlayer;
    window.ClubCopy.go = function (url) { desk.go(url, { from: window }); };

    onLinks(window, function (url, a, e) { desk.go(url, { from: window, fresh: e.altKey, at: a.getBoundingClientRect() }); });

    document.addEventListener("click", function (e) {
      var ipod = e.target.closest && e.target.closest("[data-ipod-open]");
      if (ipod) { top.VCRPlayer.openIpod(); return; }
      var tune = e.target.closest && e.target.closest("[data-radio]");
      if (tune) { e.preventDefault(); top.VCRPlayer.radio(); return; }
      var el = e.target.closest && e.target.closest("[data-play-release]");
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      top.VCRPlayer.cue(el.getAttribute("data-play-release"), el.getAttribute("data-play-track"));
    });
    document.addEventListener("pointerdown", function () { desk.focusFrame(window); }, true);
    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") { desk.escape(); return; }
      if (e.code !== "Space" || !top.VCRPlayer.current()) return;
      if (e.target.closest && e.target.closest("input, textarea, select, button, a, summary, [role=button], [role=slider], [contenteditable]")) return;
      e.preventDefault();
      top.VCRPlayer.toggle();
    });
    /* Filters rewrite this page's own address; the address bar follows. */
    var swap = history.replaceState.bind(history);
    history.replaceState = function (s, t, u) {
      swap(s, t, u);
      desk.moved(window);
    };
    document.addEventListener("DOMContentLoaded", function () { desk.arrived(window); });
    return;
  }

  /* ---- On the desk ------------------------------------------------------- */
  var root = document.documentElement;
  var narrow = window.matchMedia("(max-width: 860px)");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var wins = [];   /* back to front */
  var seq = 0;
  var main = null;

  function byId(id) { return wins.filter(function (w) { return w.id === id; })[0] || null; }
  function byFrame(view) {
    return wins.filter(function (w) {
      return (w.frame && w.frame.contentWindow === view) || (w.coming && w.coming.contentWindow === view);
    })[0] || null;
  }
  function visible() { return wins.filter(function (w) { return !w.shut; }); }
  function front() { var v = visible(); return v[v.length - 1] || null; }
  function viewOf(w) {
    try { return w.frame ? w.frame.contentWindow : window; } catch (e) { return null; }
  }
  function scroller(w) {
    try { return viewOf(w).document.getElementById("winBody"); } catch (e) { return null; }
  }

  function setBar(w, title) {
    w.title = title || w.title || "Club Copy";
    var t = w.el.querySelector(".win-title span");
    if (t) t.textContent = w.title;
    w.el.setAttribute("aria-label", w.title);
  }

  /* Address bar, tab title, and the lit icon all belong to the front window. */
  function show(w) {
    var here = w ? pathOf(w.url) : "";
    document.title = w ? w.docTitle || document.title : "Club Copy";
    document.querySelectorAll("#deskIcons a, #navDrawer a, #nav .menu-list a").forEach(function (a) {
      var p = pathOf(a.href);
      var on = !!here && (p === here || (p !== "/" && here.indexOf(p + "/") === 0));
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    paintList();
  }
  function stack() {
    var f = front();
    wins.forEach(function (w, i) {
      w.el.style.zIndex = String(20 + i);
      w.el.classList.toggle("is-back", w !== f);
    });
    show(f);
    hush();
  }
  /* While the Decks are turning, the iPod is out of the way. */
  function hush() {
    var on = !!window.CC_DECKS_ON || views().some(function (v) { return v.CC_DECKS_ON; });
    root.classList.toggle("decks-on", on);
    views().forEach(function (v) { v.document.documentElement.classList.toggle("decks-on", on); });
  }
  function silence(w) {      /* a page that is put away stops its own records */
    var v = w && viewOf(w);
    if (v && v.CC_DECKS_ON && v.CCDecks) v.CCDecks.stop();
  }
  function focus(w, quiet) {
    if (!w) return;
    if (w.shut) { w.shut = false; root.classList.remove("mac-shut"); }
    if (front() === w && wins[wins.length - 1] === w) { if (!quiet) return; }
    wins.splice(wins.indexOf(w), 1);
    wins.push(w);
    stack();
    if (!quiet) history.replaceState({ cc: w.id, at: w.url }, "", w.url);
  }

  /* The open windows, at the foot of the View menu. */
  function paintList() {
    var box = document.querySelector("[data-windows]");
    if (!box) return;
    box.textContent = "";
    var f = front();
    visible().slice().sort(function (a, b) { return a.n - b.n; }).forEach(function (w) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "menu-item" + (w === f ? " is-checked" : "");
      b.setAttribute("role", "menuitem");
      b.textContent = w.title;
      b.addEventListener("click", function () { focus(w); });
      box.appendChild(b);
    });
  }

  /* ---- Making and placing windows ---- */
  function menuH() {
    var bar = document.getElementById("nav");
    return bar ? bar.getBoundingClientRect().height : 84;
  }
  function put(w, l, t, wd, h) {
    var top = menuH();
    l = Math.max(60 - wd, Math.min(window.innerWidth - 60, l));
    t = Math.max(top, Math.min(window.innerHeight - 30, t));
    w.box = { l: l, t: t, w: Math.max(340, wd), h: Math.max(200, h) };
    w.el.style.left = Math.round(w.box.l) + "px";
    w.el.style.top = Math.round(w.box.t) + "px";
    w.el.style.width = Math.round(w.box.w) + "px";
    w.el.style.height = Math.round(w.box.h) + "px";
  }
  function cascade(w, i) {
    var top = menuH() + 8;
    var room = window.innerWidth - 116;
    var wd = Math.min(1040, Math.round(room * 0.8));
    var step = 30;
    var l = Math.min(8 + (i + 1) * step + Math.max(0, (room - wd) / 3), Math.max(8, room - wd));
    var t = top + (i + 1) * step;
    put(w, l, t, wd, window.innerHeight - t - 8);
  }

  function build() {
    var el = document.createElement("section");
    el.className = "win win--x";
    el.innerHTML =
      '<div class="win-bar">' +
        '<div class="win-boxes">' +
          '<button type="button" class="win-box win-close" data-w="close" aria-label="Close"></button>' +
          '<button type="button" class="win-box win-shade" data-w="shade" aria-label="Collapse" aria-pressed="false"></button>' +
          '<button type="button" class="win-box win-zoom" data-w="zoom" aria-label="Zoom" aria-pressed="false"></button>' +
        "</div>" +
        '<div class="win-title"><span></span></div>' +
      "</div>" +
      '<div class="win-frame"></div>' +
      '<div class="win-grow" role="separator" aria-label="Resize"></div>';
    var w = { id: "w" + ++seq, n: seq, el: el, host: el.querySelector(".win-frame"), scroll: {}, url: "", title: "Opening…" };
    el.addEventListener("pointerdown", function () { focus(w); }, true);
    el.querySelector(".win-boxes").addEventListener("click", function (e) {
      var b = e.target.closest("[data-w]");
      if (b) act(w, b.getAttribute("data-w"));
    });
    el.querySelector(".win-bar").addEventListener("dblclick", function (e) {
      if (!e.target.closest("button")) act(w, "shade");
    });
    drag(w, el.querySelector(".win-bar"), function (from, dx, dy) { put(w, from.l + dx, from.t + dy, from.w, from.h); });
    drag(w, el.querySelector(".win-grow"), function (from, dx, dy) { put(w, from.l, from.t, from.w + dx, from.h + dy); });
    document.getElementById("win").insertAdjacentElement("afterend", el);
    wins.push(w);
    cascade(w, (wins.length - 2) % 4);
    setBar(w, w.title);
    return w;
  }

  /* Frames swallow the pointer, so they go deaf while something is dragged. */
  function drag(w, handle, move) {
    var from = null;
    handle.addEventListener("pointerdown", function (e) {
      if (e.button || (e.target.closest && e.target.closest("button")) || w.zoomed) return;
      from = { x: e.clientX, y: e.clientY, l: w.box.l, t: w.box.t, w: w.box.w, h: w.box.h };
      root.classList.add("mac-dragging");
      if (handle.setPointerCapture) handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener("pointermove", function (e) {
      if (from) move(from, e.clientX - from.x, e.clientY - from.y);
    });
    ["pointerup", "pointercancel"].forEach(function (n) {
      handle.addEventListener(n, function () { from = null; root.classList.remove("mac-dragging"); });
    });
  }

  function act(w, what) {
    if (what === "close") close(w);
    else {
      var key = what === "zoom" ? "zoomed" : "shaded";
      w[key] = !w[key];
      w.el.classList.toggle("is-" + key, w[key]);
      var b = w.el.querySelector('[data-w="' + what + '"]');
      if (b) b.setAttribute("aria-pressed", w[key] ? "true" : "false");
    }
  }
  function close(w) {
    silence(w);
    if (w === main) {
      w.shut = true;
      root.classList.add("mac-shut");
    } else {
      wins.splice(wins.indexOf(w), 1);
      w.el.remove();
    }
    stack();
    var f = front();
    if (f) history.replaceState({ cc: f.id, at: f.url }, "", f.url);
  }

  /* The outline that jumps from what you clicked to where the window opens. */
  function zoomRect(from, w) {
    if (!from || calm.matches || narrow.matches || !w.el.animate) return;
    var to = w.el.getBoundingClientRect();
    var o = document.createElement("i");
    o.className = "zoom-rect";
    document.body.appendChild(o);
    var box = function (r) { return { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }; };
    o.animate([box(from), box(to)], { duration: 200, easing: "steps(7, end)" }).onfinish = function () { o.remove(); };
  }

  /* ---- Loading a page into a window ---- */
  function load(w, url) {
    var pane = scroller(w);
    if (w.url && pane) w.scroll[w.url] = pane.scrollTop;
    if (w.coming) { w.coming.remove(); w.coming = null; }
    silence(w);
    w.url = url;
    if (w === main && pathOf(url) === w.home && new URL(url, window.location.origin).search === w.homeSearch) {
      if (w.frame) { w.frame.remove(); w.frame = null; }
      w.el.classList.remove("has-frame", "is-busy");
      setBar(w, w.homeTitle);
      w.docTitle = w.homeDocTitle;
      settle(w);
      return;
    }
    var f = document.createElement("iframe");
    f.className = "is-coming";
    f.title = "Opening";
    f.src = url;
    f.addEventListener("load", function () { arrive(w, f); });
    w.coming = f;
    w.el.classList.add("is-busy");
    w.host.appendChild(f);
  }
  function settle(w) {
    var pane = scroller(w);
    if (pane) pane.scrollTop = w.scroll[w.url] || 0;
    if (front() === w) show(w);
    paintFrames();
    hush();
  }
  function arrive(w, f) {
    var view;
    try { view = f.contentWindow; if (!view.document.getElementById("winBody")) view = null; } catch (e) { view = null; }
    if (w.coming === f) {
      w.coming = null;
      if (w.frame) w.frame.remove();
      w.frame = f;
      f.classList.remove("is-coming");
      w.el.classList.add("has-frame");
      w.el.classList.remove("is-busy");
      if (view) read(w, f, view);
      settle(w);
      if (front() === w && !narrow.matches) try { f.contentWindow.focus(); } catch (e) {}
    } else if (w.frame === f && view && tidy(view.location.href) !== w.url) {
      read(w, f, view);   /* a form in the page moved it on */
      w.url = tidy(view.location.href);
      if (front() === w) { history.replaceState({ cc: w.id, at: w.url }, "", w.url); show(w); }
    }
  }
  function read(w, f, view) {
    var t = view.document.querySelector("#winTitle span");
    setBar(w, t ? t.textContent : view.document.title);
    w.docTitle = view.document.title;
    f.title = w.title;
  }

  /* ---- Going places ---- */
  function go(href, o) {
    o = o || {};
    var u = new URL(href, window.location.origin);
    if (u.origin !== window.location.origin || LEAVE.test(u.pathname)) { window.location.href = u.href; return; }
    if (!main || !window.history.pushState) { window.location.href = u.href; return; }
    var url = tidy(u.href);
    var w = o.from ? (o.from === window ? main : byFrame(o.from)) : null;
    var from = o.at;
    if (from && w && w.frame) {
      var off = w.frame.getBoundingClientRect();
      from = { left: from.left + off.left, top: from.top + off.top, width: from.width, height: from.height };
    }
    if (narrow.matches) w = front() || main;
    else if (!w || o.fresh) {
      var open = wins.filter(function (x) { return !x.shut && pathOf(x.url) === pathOf(url); })[0];
      if (open && !o.fresh) {
        focus(open, true);
        if (open.shaded) act(open, "shade");
        if (open.url !== url) load(open, url);
        history.pushState({ cc: open.id, at: url }, "", url);
        return;
      }
      if (wins.length >= MAX) {
        var old = wins.filter(function (x) { return x !== main && x !== front(); })[0];
        if (old) { wins.splice(wins.indexOf(old), 1); old.el.remove(); }
      }
      w = build();
      zoomRect(from, w);
    }
    if (w.shut) w.shut = false, root.classList.remove("mac-shut");
    if (w.url === url && !w.coming) {
      var pane = scroller(w);
      if (pane) pane.scrollTop = 0;
      focus(w);
      return;
    }
    load(w, url);
    focus(w, true);
    history.pushState({ cc: w.id, at: url }, "", url);
  }

  window.addEventListener("popstate", function (e) {
    var s = e.state || {};
    var url = tidy(window.location.href);
    var w = byId(s.cc) || (narrow.matches ? front() : null) || main;
    if (w.shut) { w.shut = false; root.classList.remove("mac-shut"); }
    if (w.url !== url) load(w, url);
    focus(w, true);
  });

  /* ---- Keeping every window in step with the desk ---- */
  function views() {
    return wins.map(function (w) { return w.frame; }).filter(Boolean).map(function (f) {
      try { return f.contentWindow.document.body ? f.contentWindow : null; } catch (e) { return null; }
    }).filter(Boolean);
  }
  function paintFrames() {
    var on = document.body.classList.contains("has-vcr-player");
    var h = root.style.getPropertyValue("--dock-h");
    views().forEach(function (v) {
      var r = v.document.documentElement;
      v.document.body.classList.toggle("has-vcr-player", on);
      if (h) r.style.setProperty("--dock-h", h);
      ["data-theme", "data-theme-mode"].forEach(function (k) {
        var val = root.getAttribute(k);
        if (val && r.getAttribute(k) !== val) r.setAttribute(k, val);
      });
    });
  }
  window.addEventListener("vcr:player", function (e) {
    views().forEach(function (v) {
      try { v.dispatchEvent(new v.CustomEvent("vcr:player", { detail: e.detail })); } catch (err) {}
    });
  });

  /* A smaller browser must not leave a window out of reach. */
  window.addEventListener("resize", function () {
    wins.forEach(function (w) { if (w.box) put(w, w.box.l, w.box.t, Math.min(w.box.w, window.innerWidth - 16), Math.min(w.box.h, window.innerHeight - menuH() - 16)); });
  });

  window.CCDesk = {
    go: go,
    hush: hush,
    focusFrame: function (view) {
      if (window.ClubCopy.closeMenus) window.ClubCopy.closeMenus();
      var w = byFrame(view);
      if (w) focus(w);
    },
    escape: function () { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true })); },
    arrived: function (view) { var w = byFrame(view); if (w && w.coming) arrive(w, w.coming); },
    moved: function (view) {
      var w = byFrame(view);
      if (!w || !w.frame || w.coming) return;
      w.url = tidy(view.location.href);
      if (front() === w) history.replaceState({ cc: w.id, at: w.url }, "", w.url);
    },
    /* Window commands from the menu bar. True means the desk dealt with it;
       false leaves it to site.js, which still runs the first window. */
    menu: function (what, el) {
      var w = front();
      if (what === "cleanup") {
        wins.filter(function (x) { return x !== main; }).forEach(function (x, i) {
          if (x.zoomed) act(x, "zoom");
          if (x.shaded) act(x, "shade");
          cascade(x, i % 4);
        });
        return false;
      }
      if (!w) return false;
      if (what === "close") { close(w); return true; }
      if (what === "view") {
        views().forEach(function (v) {
          if (v.ClubCopy && v.ClubCopy.applyMacView) v.ClubCopy.applyMacView(el.getAttribute("data-view"), true);
        });
        return false;
      }
      if (what === "select-all" && w.frame) {
        try {
          var d = w.frame.contentWindow.document;
          d.getSelection().selectAllChildren(d.getElementById("winBody"));
          w.frame.contentWindow.focus();
        } catch (e) {}
        return true;
      }
      if (w !== main && (what === "zoom" || what === "shade")) { act(w, what); return true; }
      return false;
    },
    shut: function () { close(main); },
    reopen: function () { focus(main, true); history.replaceState({ cc: main.id, at: main.url }, "", main.url); },
    count: function () { return visible().length; }
  };
  window.ClubCopy.go = function (url) { go(url); };

  document.addEventListener("DOMContentLoaded", function () {
    var el = document.getElementById("win");
    if (!el) return;
    var host = document.createElement("div");
    host.className = "win-frame";
    el.insertBefore(host, document.getElementById("winGrow"));
    var bar = document.querySelector("#winTitle span");
    main = {
      id: "main", n: 0, el: el, host: host, scroll: {}, shut: false,
      url: tidy(window.location.href), home: pathOf(window.location.href),
      homeSearch: new URL(tidy(window.location.href), window.location.origin).search,
      title: bar ? bar.textContent : "Club Copy", docTitle: document.title
    };
    main.homeTitle = main.title;
    main.homeDocTitle = main.docTitle;
    wins = [main];
    el.addEventListener("pointerdown", function () { focus(main); }, true);

    /* Page scripts and the player rewrite the address with an empty state. Keep ours. */
    var swap = history.replaceState.bind(history);
    history.replaceState = function (s, t, u) {
      swap(Object.assign({}, history.state, s), t, u);
      if (front() === main && !main.frame && !main.coming) {
        main.url = tidy(window.location.href);
        main.homeSearch = new URL(main.url, window.location.origin).search;
      }
    };
    history.replaceState({ cc: "main", at: main.url }, "");
    stack();

    new MutationObserver(paintFrames).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-theme-mode", "style"] });
    new MutationObserver(paintFrames).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    onLinks(window, function (url, a, e) {
      go(url, { from: el.contains(a) ? window : null, fresh: e.altKey, at: a.getBoundingClientRect() });
    });
  });
})();
