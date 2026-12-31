/* Club Copy — shared chrome (nav, drawer, reveals) */
(function () {
  var nav = document.getElementById('nav');
  var ham = document.getElementById('navHam');
  var drawer = document.getElementById('navDrawer');
  var scrim = document.getElementById('navScrim');

  function ensureScrim() {
    if (scrim) return scrim;
    scrim = document.createElement('div');
    scrim.id = 'navScrim';
    scrim.className = 'nav-scrim';
    scrim.setAttribute('aria-hidden', 'true');
    document.body.appendChild(scrim);
    scrim.addEventListener('click', closeDrawer);
    return scrim;
  }

  function openDrawer() {
    if (!drawer || !ham) return;
    ensureScrim();
    drawer.classList.add('on');
    ham.classList.add('on');
    if (scrim) scrim.classList.add('on');
    ham.setAttribute('aria-expanded', 'true');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.classList.add('nav-open');
  }

  function closeDrawer() {
    if (!drawer || !ham) return;
    drawer.classList.remove('on');
    ham.classList.remove('on');
    if (scrim) scrim.classList.remove('on');
    ham.setAttribute('aria-expanded', 'false');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('nav-open');
  }

  function toggleDrawer() {
    if (drawer && drawer.classList.contains('on')) closeDrawer();
    else openDrawer();
  }

  if (ham && drawer) {
    ensureScrim();
    ham.addEventListener('click', toggleDrawer);
    drawer.querySelectorAll('a, [data-ipod-open]').forEach(function (a) {
      a.addEventListener('click', closeDrawer);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDrawer();
    });
  }

  if (nav) {
    var ticking = false;
    function syncNav() {
      nav.classList.toggle('scrolled', window.scrollY > 24);
      ticking = false;
    }
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(syncNav);
    }, { passive: true });
    syncNav();
  }

  /* Homepage zine posts — newest first. */
  var newsTrack = document.querySelector('[data-zine-posts], .news-rail-track, .newsprint-grid');
  if (newsTrack) {
    var newsCards = Array.prototype.slice.call(newsTrack.querySelectorAll('.news-card, .zine-post'));
    newsCards.sort(function (a, b) {
      return (b.getAttribute('data-date') || '').localeCompare(a.getAttribute('data-date') || '');
    });
    newsCards.forEach(function (card) { newsTrack.appendChild(card); });
  }

  var zineDate = document.querySelector('[data-zine-date], [data-newsprint-date]');
  if (zineDate) {
    try {
      zineDate.textContent = new Date().toLocaleDateString('en-GB', {
        weekday: 'short', day: '2-digit', month: 'short', year: '2-digit'
      }).toLowerCase().replace(/,/g, '');
    } catch (e) {}
  }

    function injectMixesNav() {
    var href = '/tapes';
    var label = 'Mixtapes';
    function hasMix(container) {
      return !!(container && container.querySelector('a[href="/tapes"], a[href="/mixtapes"]'));
    }
    function makeLink() {
      var a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      var p = (location.pathname || '/').replace(/\/index\.html$/, '/');
      if (p === '/tapes' || p === '/mixtapes') a.setAttribute('aria-current', 'page');
      return a;
    }
    function insert(container) {
      if (!container || hasMix(container)) return;
      var a = makeLink();
      var fileList = container.querySelector(".menu--file .menu-list");
      if (fileList) {
        var news = fileList.querySelector('a[href="/news"]');
        if (news) fileList.insertBefore(a, news);
        else fileList.appendChild(a);
        return;
      }
      var artists = container.querySelector('a[href="/artists"]');
      var zine = container.querySelector('a[href="/news"]');
      var after = artists || container.querySelector('a[href="/library"]');
      if (after && after.nextSibling) container.insertBefore(a, after.nextSibling);
      else if (zine) container.insertBefore(a, zine);
      else container.appendChild(a);
    }
    document.querySelectorAll('.nav-links, .nav-drawer, .footer-links').forEach(insert);
  }
  injectMixesNav();

  function injectAccountNav() {
    var end = document.querySelector('.nav-end');
    if (end && !document.getElementById('navAccount')) {
      var a = document.createElement('a');
      a.id = 'navAccount';
      a.className = 'nav-account';
      a.href = '/account';
      a.setAttribute('aria-label', 'Account');
      a.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' +
          '<circle cx="12" cy="8" r="3.15"/>' +
          '<path d="M5.4 19.1c1-3.1 3.5-4.8 6.6-4.8s5.6 1.7 6.6 4.8"/>' +
        '</svg>';
      var cart = end.querySelector('.nav-cart');
      if (cart) end.insertBefore(a, cart);
      else end.appendChild(a);
    }
    var drawer = document.getElementById('navDrawer');
    if (drawer && !drawer.querySelector('a[href="/account"]')) {
      var da = document.createElement('a');
      da.href = '/account';
      da.textContent = 'Account';
      var contact = drawer.querySelector('a[href="/contact"]');
      if (contact) drawer.insertBefore(da, contact);
      else drawer.appendChild(da);
    }
  }
  injectAccountNav();

  function ensureDrawerNow() {
    var drawer = document.getElementById("navDrawer");
    if (!drawer || document.getElementById("drawerNow")) return;
    var line = document.createElement("p");
    line.id = "drawerNow";
    line.className = "drawer-now";
    line.hidden = true;
    drawer.insertBefore(line, drawer.firstChild);
  }
  ensureDrawerNow();

  /* Home Find… — keep Genre/Artist off the first screen until asked. */
  (function bindHomeFind() {
    var btn = document.getElementById("listenFind");
    var panel = document.getElementById("listenFilters");
    if (!btn || !panel) return;
    function setOpen(on) {
      panel.hidden = !on;
      panel.classList.toggle("is-open", on);
      btn.setAttribute("aria-expanded", on ? "true" : "false");
      btn.classList.toggle("is-open", on);
    }
    btn.addEventListener("click", function () {
      setOpen(panel.hidden);
    });
    var clear = document.getElementById("listenClear");
    if (clear) {
      clear.addEventListener("click", function () {
        /* lanes.js clears filters; keep the panel open so the change is visible */
        setOpen(true);
      });
    }
    try {
      var q = new URLSearchParams(window.location.search || "");
      if (q.get("genre") || q.get("artist") || q.get("artistId")) setOpen(true);
    } catch (e) {}
  })();

  window.addEventListener("vcr:player", function (e) {
    var line = document.getElementById("drawerNow");
    if (!line) return;
    var d = e.detail || {};
    var track = d.track;
    if (d.playing && track && (track.title || track.releaseTitle)) {
      var no = Number(track.trackNum) || 1;
      var idx = (no < 10 ? "0" : "") + no;
      var title = track.title || track.releaseTitle;
      line.textContent = idx + "  ·  " + (track.artist ? track.artist + " — " : "") + title;
      line.hidden = false;
    } else {
      line.textContent = "";
      line.hidden = true;
    }
  });

  if ('IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          obs.unobserve(e.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    document.querySelectorAll('.rv').forEach(function (el) { obs.observe(el); });
  } else {
    document.querySelectorAll('.rv').forEach(function (el) { el.classList.add('in'); });
  }

  /* The strip: Club Copy Radio (js/radio.js), Cumberland time and weather, day
     or night. Weather is Open-Meteo. The surf report lives in the Arcade
     (js/surf.js). */
  var SKY_TZ = "America/Vancouver";
  var SKY_WX = "https://api.open-meteo.com/v1/forecast?latitude=49.6186&longitude=-125.0285&current=temperature_2m,weather_code&timezone=America%2FVancouver&forecast_days=1";
  /* Theme. The stored choice is "day" or "night"; with nothing stored the mode is
     Auto, which is Night while the sun is down in Cumberland (window.ccSunDown,
     defined in the page head) and switches by itself at sunrise and sunset. */
  function sunTheme() {
    try { return window.ccSunDown && window.ccSunDown() ? "night" : "day"; } catch (e) { return "night"; }
  }

  function readMode() {
    var m = document.documentElement.getAttribute("data-theme-mode");
    return m === "day" || m === "night" ? m : "auto";
  }

  function readTheme() {
    var t = document.documentElement.getAttribute("data-theme");
    if (t === "day" || t === "night") return t;
    return sunTheme();
  }

  function paintTheme(theme) {
    var root = document.documentElement;
    if (root.getAttribute("data-theme") !== theme) root.setAttribute("data-theme", theme);
    var color = document.querySelector('meta[name="theme-color"]');
    if (color) color.setAttribute("content", theme === "day" ? "#c6c6c6" : "#000000");
    var scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute("content", theme === "day" ? "light" : "dark");
    var mode = readMode();
    document.querySelectorAll('[data-mac="theme"]').forEach(function (el) {
      var on = el.getAttribute("data-theme") === mode;
      el.classList.toggle("is-checked", on);
      if (el.classList.contains("drawer-theme-btn")) el.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var btn = document.getElementById("themeToggle");
    if (btn) {
      var night = theme === "night";
      btn.setAttribute("aria-pressed", night ? "true" : "false");
      btn.setAttribute("aria-label", night ? "Night. Switch to day" : "Day. Switch to night");
    }
  }

  /* applyTheme("day" | "night" | "auto", persist) */
  function applyTheme(mode, persist) {
    if (mode !== "day" && mode !== "night") mode = "auto";
    document.documentElement.setAttribute("data-theme-mode", mode);
    if (persist) {
      try {
        if (mode === "auto") localStorage.removeItem("cc.theme");
        else localStorage.setItem("cc.theme", mode);
      } catch (e) {}
    }
    paintTheme(mode === "auto" ? sunTheme() : mode);
  }

  function followSun() {
    if (readMode() === "auto" && readTheme() !== sunTheme()) paintTheme(sunTheme());
  }

  function skyMarkup() {
    return (
      '<p class="sky-live">' +
        '<a class="sky-home" href="/">clubcopy.ca</a>' +
        '<span>Cumberland</span>' +
        '<time data-sky-time>··:·· PT</time>' +
        '<span data-sky-wx hidden>··</span>' +
      '</p>' +
      '<button type="button" class="sky-theme" id="themeToggle" aria-pressed="true" aria-label="Switch colour mode">' +
        '<span class="sky-knob" aria-hidden="true"></span>' +
        '<span class="sky-theme-lab" aria-hidden="true"><span class="sky-lab-day">Day</span><span class="sky-lab-night">Night</span></span>' +
      '</button>'
    );
  }

  function ensureSky() {
    var bar = document.getElementById("sky");
    if (bar) return bar;
    var header = document.getElementById("nav");
    if (!header || !header.parentNode) return null;
    bar = document.createElement("div");
    bar.id = "sky";
    bar.className = "sky";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Club Copy Radio, Cumberland time and weather");
    bar.innerHTML = skyMarkup();
    header.parentNode.insertBefore(bar, header);
    return bar;
  }

  function tickClock(el) {
    if (!el || !window.Intl || !Intl.DateTimeFormat) return;
    var fmt;
    try {
      fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: SKY_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      });
    } catch (e) { return; }
    function paint() {
      var h = "";
      var m = "";
      try {
        fmt.formatToParts(new Date()).forEach(function (p) {
          if (p.type === "hour") h = p.value;
          if (p.type === "minute") m = p.value;
        });
      } catch (err) { return; }
      el.textContent = h + ":" + m + " PT";
      el.setAttribute("datetime", new Date().toISOString());
    }
    paint();
    labelSky();
    setInterval(paint, 15000);
  }

  function weatherWords(code) {
    var c = Number(code);
    if (c === 0) return "Clear";
    if (c === 1) return "Mainly clear";
    if (c === 2) return "Partly cloudy";
    if (c === 3) return "Overcast";
    if (c === 45 || c === 48) return "Fog";
    if (c >= 51 && c <= 57) return "Drizzle";
    if (c >= 61 && c <= 67) return "Rain";
    if (c >= 71 && c <= 77) return "Snow";
    if (c >= 80 && c <= 82) return "Showers";
    if (c === 85 || c === 86) return "Snow";
    if (c >= 95) return "Thunder";
    return "";
  }

  function labelSky() {
    var bar = document.getElementById("sky");
    if (!bar) return;
    var time = bar.querySelector("[data-sky-time]");
    var wx = bar.querySelector("[data-sky-wx]");
    var bits = ["Club Copy Radio", "Cumberland"];
    if (time && time.textContent && time.textContent.indexOf("·") < 0) bits.push(time.textContent.trim());
    if (wx && !wx.hidden && wx.textContent) bits.push(wx.textContent.replace(/\s+/g, " ").trim());
    bar.setAttribute("aria-label", bits.filter(Boolean).join(". "));
    var drawerWx = document.querySelector("[data-drawer-wx]");
    if (drawerWx) {
      var line = ["Cumberland"];
      if (time && time.textContent && time.textContent.indexOf("·") < 0) line.push(time.textContent.trim());
      if (wx && !wx.hidden && wx.textContent) line.push(wx.textContent.replace(/\s+/g, " ").trim());
      drawerWx.textContent = line.filter(Boolean).join(" · ");
    }
  }

  function paintWeather(el, data) {
    if (!el || !data || data.temp == null) {
      if (el) el.hidden = true;
      return;
    }
    var words = weatherWords(data.code);
    var temp = Math.round(Number(data.temp)) + "°";
    el.hidden = false;
    el.textContent = "";
    var t = document.createElement("span");
    t.className = "sky-temp";
    t.textContent = temp;
    el.appendChild(t);
    if (words) {
      var w = document.createElement("span");
      w.className = "sky-wx-words";
      w.textContent = words;
      el.appendChild(w);
    }
    el.title = temp + (words ? " " + words : "") + " in Cumberland, British Columbia";
    labelSky();
  }

  function loadWeather(el) {
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem("cc.wx") || "null"); } catch (e) {}
    if (cached && cached.at && Date.now() - cached.at < 20 * 60 * 1000) {
      paintWeather(el, cached);
      return;
    }
    fetch(SKY_WX)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var cur = data && data.current;
        if (!cur || cur.temperature_2m == null) { paintWeather(el, null); return; }
        var next = { temp: cur.temperature_2m, code: cur.weather_code, at: Date.now() };
        try { sessionStorage.setItem("cc.wx", JSON.stringify(next)); } catch (e) {}
        paintWeather(el, next);
      })
      .catch(function () { paintWeather(el, null); });
  }

  var sky = window.CC_FRAMED ? null : ensureSky();
  if (sky) {
    if (!sky.getAttribute("role")) sky.setAttribute("role", "region");
    sky.setAttribute("aria-label", "Club Copy Radio, Cumberland time and weather");
    applyTheme(readMode(), false);
    setInterval(followSun, 60000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) followSun(); });
    var toggle = document.getElementById("themeToggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        applyTheme(readTheme() === "night" ? "day" : "night", true);
      });
    }
    tickClock(sky.querySelector("[data-sky-time]"));
    loadWeather(sky.querySelector("[data-sky-wx]"));
  }

  /* Macintosh desktop: menus, window drag, shade, zoom, close. */
  var win = document.getElementById("win");
  var winBar = document.getElementById("winBar");
  var winBody = document.getElementById("winBody");
  var winGrow = document.getElementById("winGrow");
  var root = document.documentElement;
  var WIN_KEY = "cc.macWin2";

  function readWin() {
    try { return JSON.parse(sessionStorage.getItem(WIN_KEY) || "null") || {}; }
    catch (e) { return {}; }
  }
  function writeWin(patch) {
    var next = readWin();
    Object.keys(patch).forEach(function (k) { next[k] = patch[k]; });
    try { sessionStorage.setItem(WIN_KEY, JSON.stringify(next)); } catch (e) {}
  }
  function placeWin(l, t, w, h) {
    root.style.setProperty("--win-l", Math.round(l) + "px");
    root.style.setProperty("--win-t", Math.round(t) + "px");
    root.style.setProperty("--win-w", Math.round(w) + "px");
    root.style.setProperty("--win-h", Math.round(h) + "px");
    root.classList.add("mac-placed");
    writeWin({ left: Math.round(l), top: Math.round(t), width: Math.round(w), height: Math.round(h), zoomed: false });
  }
  function menuH() {
    var bar = document.getElementById("nav");
    return bar ? bar.getBoundingClientRect().height : 28;
  }
  function closeMenus() {
    document.querySelectorAll(".menu.is-open").forEach(function (m) {
      m.classList.remove("is-open");
      var b = m.querySelector(".menu-title");
      if (b) b.setAttribute("aria-expanded", "false");
    });
  }
  function openMenu(menu) {
    closeMenus();
    menu.classList.add("is-open");
    var b = menu.querySelector(".menu-title");
    if (b) b.setAttribute("aria-expanded", "true");
  }

  document.querySelectorAll(".menu-title").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var menu = btn.parentNode;
      if (menu.classList.contains("is-open")) closeMenus();
      else openMenu(menu);
    });
    btn.addEventListener("pointerenter", function () {
      if (document.querySelector(".menu.is-open")) openMenu(btn.parentNode);
    });
  });
  /* iPod and Arcade sit on the bar by themselves: nothing drops down, so an open menu shuts as you pass over them. */
  document.querySelectorAll(".menu-solo").forEach(function (el) {
    el.addEventListener("pointerenter", function () {
      var on = document.activeElement;
      if (on && on.closest && on.closest(".menu")) on.blur(); /* a list also stays down while its title has focus */
      closeMenus();
    });
  });
  document.addEventListener("pointerdown", function (e) {
    if (!e.target.closest || !e.target.closest(".menu")) closeMenus();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeMenus();
  });

  function syncViewChecks(mode) {
    document.querySelectorAll('[data-mac="view"]').forEach(function (el) {
      el.classList.toggle("is-checked", el.getAttribute("data-view") === mode);
    });
  }
  function savedView() {
    try { return localStorage.getItem("cc.macView"); } catch (e) { return null; }
  }
  function applyMacView(mode, persist) {
    if (mode !== "list" && mode !== "icon") mode = "icon";
    root.classList.toggle("mac-list", mode === "list");
    syncViewChecks(mode);
    if (persist) {
      try { localStorage.setItem("cc.macView", mode); } catch (e) {}
      var libBtn = document.getElementById(mode === "list" ? "libViewList" : "libViewCovers");
      if (libBtn) libBtn.click();
    }
  }
  /* Library reads ?view= before it paints. Set it here, while this file
     still runs ahead of library.js, so icon view does not wipe the list. */
  if (document.getElementById("catList") && savedView() === "icon") {
    try {
      var viewUrl = new URL(window.location.href);
      if (viewUrl.searchParams.get("view") !== "covers") {
        viewUrl.searchParams.set("view", "covers");
        history.replaceState({}, "", viewUrl.pathname + viewUrl.search + viewUrl.hash);
      }
    } catch (err) {}
  }

  function setShut(on) {
    if (on) window.CCDesk.shut();
    else window.CCDesk.reopen();
  }
  function setZoom(on) {
    root.classList.toggle("mac-zoomed", on);
    var z = document.getElementById("winZoom");
    if (z) z.setAttribute("aria-pressed", on ? "true" : "false");
    writeWin({ zoomed: on });
  }
  function setShade(on) {
    root.classList.toggle("mac-shaded", on);
    var s = document.getElementById("winShade");
    if (s) s.setAttribute("aria-pressed", on ? "true" : "false");
    writeWin({ shaded: on });
  }

  function macAction(act, el) {
    if (window.CCDesk && window.CCDesk.menu(act, el)) return;   /* another window is in front */
    if (act === "close") setShut(true);
    else if (act === "zoom") setZoom(!root.classList.contains("mac-zoomed"));
    else if (act === "shade") setShade(!root.classList.contains("mac-shaded"));
    else if (act === "cleanup") {
      root.classList.remove("mac-placed", "mac-zoomed", "mac-shaded");
      root.style.removeProperty("--win-l");
      root.style.removeProperty("--win-t");
      root.style.removeProperty("--win-w");
      root.style.removeProperty("--win-h");
      writeWin({ left: null, top: null, width: null, height: null, zoomed: false, shaded: false });
    } else if (act === "view") {
      applyMacView(el.getAttribute("data-view"), true);
    } else if (act === "theme") {
      applyTheme(el.getAttribute("data-theme"), true);
    } else if (act === "copy") {
      var text = String(window.getSelection && window.getSelection());
      if (text && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text);
    } else if (act === "crate") {
      var on = window.VCRPlayer && window.VCRPlayer.current();
      var say = function (t) { if (window.VCRPlayer) window.VCRPlayer.notify(t); };
      if (!on || on.releaseId === "mixes" || !window.CCCrate) say("Play a tune first, then add it.");
      else say(window.CCCrate.has(on.id) ? on.title + " is in your crate already." : (window.CCCrate.toggle(on.id), on.title + " is in your crate."));
    } else if (act === "saver") {
      if (window.CCLaunch) window.CCLaunch.saver();
    } else if (act === "copy-link") {
      var href = String(window.location && window.location.href || "");
      if (href && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(href);
    } else if (act === "select-all" && winBody) {
      var range = document.createRange();
      range.selectNodeContents(winBody);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }

  if (nav) {
    nav.addEventListener("click", function (e) {
      var item = e.target.closest && e.target.closest("[data-mac]");
      if (!item || item.disabled) return;
      e.preventDefault();
      macAction(item.getAttribute("data-mac"), item);
      closeMenus();
    });
  }
  /* The phone drawer sits outside #nav, so its Day / Night / Auto buttons need their own listener. */
  var macDrawer = document.getElementById("navDrawer");
  if (macDrawer && !(nav && nav.contains(macDrawer))) {
    macDrawer.addEventListener("click", function (e) {
      var item = e.target.closest && e.target.closest("[data-mac]");
      if (!item || item.disabled) return;
      e.preventDefault();
      macAction(item.getAttribute("data-mac"), item);
    });
  }
  var winClose = document.getElementById("winClose");
  var winShade = document.getElementById("winShade");
  var winZoom = document.getElementById("winZoom");
  if (winClose) winClose.addEventListener("click", function () { setShut(true); });
  if (winShade) winShade.addEventListener("click", function () { setShade(!root.classList.contains("mac-shaded")); });
  if (winZoom) winZoom.addEventListener("click", function () { setZoom(!root.classList.contains("mac-zoomed")); });
  var deskApp = document.getElementById("deskApp");
  if (deskApp) deskApp.addEventListener("click", function () { setShut(false); });

  if (win && winBar) {
    var drag = null;
    winBar.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || (e.target.closest && e.target.closest("button"))) return;
      if (root.classList.contains("mac-zoomed")) return;
      var rect = win.getBoundingClientRect();
      var h = rect.height;
      if (root.classList.contains("mac-shaded")) h = readWin().height || Math.round(window.innerHeight * 0.72);
      drag = { x: e.clientX, y: e.clientY, l: rect.left, t: rect.top, w: rect.width, h: h, moved: false };
      winBar.setPointerCapture && winBar.setPointerCapture(e.pointerId);
    });
    winBar.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      var top = Math.max(menuH(), drag.t + dy);
      placeWin(drag.l + dx, top, drag.w, drag.h);
    });
    function endDrag() { drag = null; }
    winBar.addEventListener("pointerup", endDrag);
    winBar.addEventListener("pointercancel", function () { drag = null; });
    winBar.addEventListener("dblclick", function (e) {
      if (e.target.closest && e.target.closest("button")) return;
      setShade(!root.classList.contains("mac-shaded"));
    });
  }
  if (win && winGrow) {
    var grow = null;
    winGrow.addEventListener("pointerdown", function (e) {
      if (e.button !== 0 || root.classList.contains("mac-zoomed")) return;
      e.preventDefault();
      var rect = win.getBoundingClientRect();
      grow = { x: e.clientX, y: e.clientY, l: rect.left, t: rect.top, w: rect.width, h: rect.height };
      winGrow.setPointerCapture && winGrow.setPointerCapture(e.pointerId);
    });
    winGrow.addEventListener("pointermove", function (e) {
      if (!grow) return;
      placeWin(grow.l, grow.t, Math.max(320, grow.w + (e.clientX - grow.x)), Math.max(180, grow.h + (e.clientY - grow.y)));
    });
    winGrow.addEventListener("pointerup", function () { grow = null; });
    winGrow.addEventListener("pointercancel", function () { grow = null; });
  }

  /* The newsletter form used to hand the tab to Formspree. */
  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!form.classList || !form.classList.contains("footer-form") || !window.fetch) return;
    e.preventDefault();
    var trap = form.querySelector('[name="_gotcha"]');
    var key = form.querySelector("button");
    var say = form.parentNode.querySelector(".footer-fact");
    var tell = function (t) { if (say) { say.setAttribute("role", "status"); say.textContent = t; } };
    if (trap && trap.value) return;
    if (key) key.disabled = true;
    tell("Sending…");
    fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } }).then(function (r) {
      if (!r.ok) throw new Error("form");
      form.reset();
      tell("You're on the list.");
    }).catch(function () {
      tell("That didn't send. Try again, or email charlie@clubcopy.ca.");
    }).then(function () { if (key) key.disabled = false; });
  });

  var initialView = savedView();
  if (!initialView) initialView = document.getElementById("libViewList") ? "list" : "icon";
  syncViewChecks(initialView);
  document.addEventListener("DOMContentLoaded", function () {
    var mode = savedView() || (document.getElementById("libViewList") ? "list" : "icon");
    root.classList.toggle("mac-list", mode === "list");
    syncViewChecks(mode);
  });

  window.ClubCopy = window.ClubCopy || {};
  window.ClubCopy.closeDrawer = closeDrawer;
  window.ClubCopy.openDrawer = openDrawer;
  window.ClubCopy.applyTheme = applyTheme;
  window.ClubCopy.applyMacView = applyMacView;
  window.ClubCopy.closeMenus = closeMenus;
})();
