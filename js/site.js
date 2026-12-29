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

  /* Conditions bar: Cumberland time and weather, a surf report for the west
     coast breaks, day or night. Cumberland weather stays on Open-Meteo. Each
     break gets swell from the marine API, wind from the forecast API and tide
     from the nearest gauge via OpenWaters. The bar shows now, then the next
     few daytime outlooks. Day or night and the chosen break stay in this browser. */
  var SKY_TZ = "America/Vancouver";
  var SKY_WX = "https://api.open-meteo.com/v1/forecast?latitude=49.6186&longitude=-125.0285&current=temperature_2m,weather_code&timezone=America%2FVancouver&forecast_days=1";
  /* West-coast breaks with a swell forecast, south to north. `face` is the compass
     bearing the beach looks out toward, so wind from there is onshore. */
  var SURF_SPOTS = [
    { id: "jordan-river", name: "Jordan River", lat: 48.425, lon: -124.05, face: 190 },
    { id: "sombrio", name: "Sombrio", lat: 48.495, lon: -124.30, face: 205 },
    { id: "port-renfrew", name: "Port Renfrew", lat: 48.53, lon: -124.43, face: 225 },
    { id: "wickaninnish", name: "Wickaninnish", lat: 49.035, lon: -125.80, face: 255 },
    { id: "florencia", name: "Florencia Bay", lat: 49.03, lon: -125.69, face: 245 },
    { id: "long-beach", name: "Long Beach", lat: 49.059, lon: -125.768, face: 260 },
    { id: "cox-bay", name: "Cox Bay", lat: 49.10, lon: -125.89, face: 250 },
    { id: "san-josef", name: "San Josef", lat: 50.65, lon: -128.36, face: 300 },
    { id: "winter-harbour", name: "Winter Harbour", lat: 50.50, lon: -128.05, face: 290 }
  ];
  var SURF_DEFAULT = "long-beach";
  var SURF_SPOT_KEY = "cc.surf.spot";
  var surfSpot = SURF_SPOTS[5];

  function surfMarineURL(s) {
    return "https://marine-api.open-meteo.com/v1/marine?latitude=" + s.lat + "&longitude=" + s.lon +
      "&current=wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction" +
      "&hourly=swell_wave_height,swell_wave_period,swell_wave_direction,wave_height,wave_period,wave_direction" +
      "&timezone=America%2FVancouver&forecast_days=4&length_unit=imperial";
  }
  function surfWindURL(s) {
    return "https://api.open-meteo.com/v1/forecast?latitude=" + s.lat + "&longitude=" + s.lon +
      "&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m" +
      "&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m" +
      "&wind_speed_unit=kn&timezone=America%2FVancouver&forecast_days=4";
  }
  /* Nearest tide gauge to the break, via OpenWaters. Not the CHS host — that certificate does not load in Chrome. */
  var TIDE_BASE = "https://api.openwaters.io/tides/";
  var COMPASS_WORD = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  var WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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
      btn.setAttribute("aria-label", night ? "Switch to day" : "Switch to night");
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
        '<span class="sky-surf" data-sky-surf hidden><span data-sky-surf-now></span><span class="sky-surf-cast" data-sky-surf-cast></span></span>' +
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
    bar.setAttribute("aria-label", "Cumberland weather and surf report");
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
    var surf = bar.querySelector("[data-sky-surf]");
    var bits = ["Cumberland"];
    if (time && time.textContent && time.textContent.indexOf("·") < 0) bits.push(time.textContent.trim());
    if (wx && !wx.hidden && wx.textContent) bits.push(wx.textContent.replace(/\s+/g, " ").trim());
    if (surf && !surf.hidden) bits.push((surf.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim());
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

  function compassWord(deg) {
    var i = compassIndex(deg);
    return i < 0 ? "" : COMPASS_WORD[i];
  }

  function feetNumber(ft) {
    var n = Number(ft);
    if (!isFinite(n) || n < 0) return "";
    if (n < 4) return oneDecimal(n);
    return String(Math.round(n));
  }

  function feetSpan(min, max) {
    var a = Math.round(Number(min));
    var b = Math.round(Number(max));
    if (!isFinite(a) || !isFinite(b)) return "";
    if (a < 0) a = 0;
    if (b < a) b = a;
    if (a === b) return a + " ft";
    return a + "–" + b + " ft";
  }

  function feetWords(min, max) {
    var a = Math.round(Number(min));
    var b = Math.round(Number(max));
    if (!isFinite(a) || !isFinite(b)) return "";
    if (a < 0) a = 0;
    if (b < a) b = a;
    if (a === b) return a + (a === 1 ? " foot" : " feet");
    return a + " to " + b + " feet";
  }

  function ymdShift(ymd, days) {
    var p = String(ymd || "").split("-");
    if (p.length < 3) return "";
    var dt = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]) + days));
    if (!isFinite(dt.getTime())) return "";
    var m = String(dt.getUTCMonth() + 1);
    var d = String(dt.getUTCDate());
    if (m.length < 2) m = "0" + m;
    if (d.length < 2) d = "0" + d;
    return dt.getUTCFullYear() + "-" + m + "-" + d;
  }

  function weekdayOf(ymd) {
    var p = String(ymd || "").split("-");
    if (p.length < 3) return "";
    var dt = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
    return WEEKDAY[dt.getUTCDay()] || "";
  }

  function oneDecimal(n) {
    var v = Math.round(Number(n) * 10) / 10;
    if (!isFinite(v)) return "";
    return Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);
  }

  /* Wind blowing from the way the beach faces pushes onto it. From the island side, it grooms the face. */
  function windSide(deg) {
    var d = Number(deg);
    if (!isFinite(d)) return "";
    var off = Math.abs((((d - surfSpot.face) % 360) + 540) % 360 - 180);
    if (off <= 60) return "onshore";
    if (off >= 120) return "offshore";
    return "cross-shore";
  }

  function windWord(deg, kn, gust) {
    var speed = Number(kn);
    if (!isFinite(speed)) return "";
    if (speed < 8) return "Calm";
    var side = windSide(deg) || "cross-shore";
    var g = Number(gust);
    var gusty = isFinite(g) && g >= speed + 8;
    var lead = "";
    if (speed >= 22) lead = "Strong ";
    else if (gusty) lead = "Gusty ";
    else if (speed < 14) lead = "Light ";
    var phrase = lead + side;
    return phrase.charAt(0).toUpperCase() + phrase.slice(1);
  }

  /* "Calm" under a wave height reads as a small surf. Say which thing is calm. */
  function windFace(word) {
    if (word === "Calm") return "Calm wind";
    return word || "";
  }

  function compassIndex(deg) {
    var d = ((Number(deg) % 360) + 360) % 360;
    if (!isFinite(d)) return -1;
    return Math.round(d / 45) % 8;
  }

  function clockPT(date) {
    try {
      var h = "";
      var m = "";
      new Intl.DateTimeFormat("en-GB", {
        timeZone: SKY_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }).formatToParts(date).forEach(function (p) {
        if (p.type === "hour") h = p.value;
        if (p.type === "minute") m = p.value;
      });
      return h && m ? h + ":" + m : "";
    } catch (e) { return ""; }
  }

  function primarySea(swellFt, swellPeriod, waveFt, wavePeriod, waveDir, swellDir) {
    var swell = Number(swellFt);
    var wave = Number(waveFt);
    var useSwell = isFinite(swell) && (!isFinite(wave) || swell >= wave * 0.55);
    var ft = useSwell ? swell : wave;
    if (!isFinite(ft)) return null;
    return {
      ft: ft,
      period: Number(useSwell ? swellPeriod : wavePeriod),
      dir: Number(useSwell ? swellDir : waveDir),
      kind: useSwell ? "swell" : "seas"
    };
  }

  /* Daytime window at the break, 7am–5pm PT. Today stays in the row until late afternoon. */
  function dayOutlook(marineHourly, windHourly, now) {
    if (!marineHourly || !marineHourly.time) return [];
    var parts = {};
    try {
      new Intl.DateTimeFormat("en-CA", {
        timeZone: SKY_TZ, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", hourCycle: "h23"
      }).formatToParts(now).forEach(function (p) { parts[p.type] = p.value; });
    } catch (e) { return []; }
    if (!parts.year) return [];
    var today = parts.year + "-" + parts.month + "-" + parts.day;
    var hourNow = Number(parts.hour);
    var first = hourNow < 16 ? today : ymdShift(today, 1);
    if (!first) return [];
    var want = [first, ymdShift(first, 1), ymdShift(first, 2)];
    var windAt = {};
    if (windHourly && windHourly.time) {
      var w;
      for (w = 0; w < windHourly.time.length; w++) {
        windAt[windHourly.time[w]] = {
          kn: windHourly.wind_speed_10m && windHourly.wind_speed_10m[w],
          deg: windHourly.wind_direction_10m && windHourly.wind_direction_10m[w],
          gust: windHourly.wind_gusts_10m && windHourly.wind_gusts_10m[w]
        };
      }
    }
    var buckets = {};
    want.forEach(function (ymd) { if (ymd) buckets[ymd] = []; });
    var times = marineHourly.time;
    var i;
    for (i = 0; i < times.length; i++) {
      var stamp = times[i];
      var ymd = stamp.slice(0, 10);
      if (!buckets[ymd]) continue;
      var hh = Number(stamp.slice(11, 13));
      if (hh < 7 || hh > 17) continue;
      if (ymd === today && hh <= hourNow) continue;
      var sea = primarySea(
        marineHourly.swell_wave_height && marineHourly.swell_wave_height[i],
        marineHourly.swell_wave_period && marineHourly.swell_wave_period[i],
        marineHourly.wave_height && marineHourly.wave_height[i],
        marineHourly.wave_period && marineHourly.wave_period[i],
        marineHourly.wave_direction && marineHourly.wave_direction[i],
        marineHourly.swell_wave_direction && marineHourly.swell_wave_direction[i]
      );
      if (!sea) continue;
      buckets[ymd].push({
        hh: hh,
        ft: sea.ft,
        period: sea.period,
        dir: sea.dir,
        wind: windAt[stamp] || null
      });
    }
    var days = [];
    want.forEach(function (ymd) {
      var samples = buckets[ymd];
      if (!samples || samples.length < 2) return;
      var min = samples[0].ft;
      var max = samples[0].ft;
      var peak = samples[0];
      var mid = samples[0];
      var midDist = 99;
      samples.forEach(function (s) {
        if (s.ft < min) min = s.ft;
        if (s.ft >= max) { max = s.ft; peak = s; }
        var dist = Math.abs(s.hh - 13);
        if (dist < midDist) { midDist = dist; mid = s; }
      });
      var wind = (mid && mid.wind) || (peak && peak.wind) || {};
      var label = ymd === today ? "Today" : weekdayOf(ymd);
      var from = compassWord(peak.dir);
      var sentence = label + " at " + surfSpot.name + ", " + feetWords(min, max);
      if (from) sentence += " from the " + from;
      if (isFinite(Number(peak.period)) && Number(peak.period) > 0) {
        sentence += ", about " + Math.round(Number(peak.period)) + " seconds between waves";
      }
      sentence += ".";
      var note = windWord(wind.deg, wind.kn, wind.gust);
      if (note) {
        sentence += note === "Calm" ? " Midday wind is calm" : " Midday wind " + note.toLowerCase();
        if (isFinite(Number(wind.kn))) sentence += ", " + Math.round(Number(wind.kn)) + " kn";
        var windFrom = compassWord(wind.deg);
        if (windFrom && Number(wind.kn) >= 8) sentence += " from the " + windFrom;
        sentence += ".";
      }
      days.push({
        label: label,
        value: feetSpan(min, max),
        words: feetWords(min, max),
        min: min,
        max: max,
        high: false,
        note: windFace(note),
        title: sentence
      });
    });
    return days;
  }

  function markStandout(days, nowFt) {
    if (!days || days.length < 2) return;
    var top = days[0];
    var low = days[0].max;
    days.forEach(function (d) {
      if (d.max > top.max) top = d;
      if (d.max < low) low = d.max;
    });
    if (top.max >= low + 1 && top.max >= Number(nowFt) + 0.5) top.high = true;
  }

  function tideQuery(start, end) {
    return "latitude=" + surfSpot.lat + "&longitude=" + surfSpot.lon +
      "&start=" + encodeURIComponent(start.toISOString()) +
      "&end=" + encodeURIComponent(end.toISOString());
  }

  function readTide(timeline, extremes, now) {
    var points = timeline && timeline.timeline;
    if (!points || !points.length) return null;
    if (timeline.distance != null && Number(timeline.distance) > 30) return null;
    var nowMs = now.getTime();
    var best = points[0];
    var bestDt = Infinity;
    var i;
    for (i = 0; i < points.length; i++) {
      var dt = Math.abs(Date.parse(points[i].time) - nowMs);
      if (dt < bestDt) { bestDt = dt; best = points[i]; }
    }
    var level = Number(best.level);
    if (!isFinite(level)) return null;
    var list = (extremes && extremes.extremes) || [];
    var next = null;
    for (i = 0; i < list.length; i++) {
      if (Date.parse(list[i].time) > nowMs + 60 * 1000) { next = list[i]; break; }
    }
    var trend = "";
    var kind = "";
    var when = "";
    if (next && isFinite(Number(next.level))) {
      var nv = Number(next.level);
      if (nv + 0.05 < level) trend = "falling";
      else if (nv > level + 0.05) trend = "rising";
      kind = next.high ? "high" : (next.low ? "low" : "");
      when = clockPT(new Date(next.time));
    }
    var name = (timeline.station && timeline.station.name) || "Tofino";
    return { m: level, trend: trend, kind: kind, when: when, station: name };
  }

  var surfBar = null;
  var surfDrawer = null;
  var surfPickers = [];
  var surfRun = 0;

  function spotById(id) {
    var i;
    for (i = 0; i < SURF_SPOTS.length; i++) if (SURF_SPOTS[i].id === id) return SURF_SPOTS[i];
    return null;
  }

  function surfPicker(cls) {
    var sel = document.createElement("select");
    sel.className = cls;
    sel.setAttribute("aria-label", "Surf break");
    SURF_SPOTS.forEach(function (spot) {
      var opt = document.createElement("option");
      opt.value = spot.id;
      opt.textContent = spot.name;
      sel.appendChild(opt);
    });
    sel.value = surfSpot.id;
    sel.addEventListener("change", function () { chooseSpot(sel.value); });
    surfPickers.push(sel);
    return sel;
  }

  function chooseSpot(id) {
    var spot = spotById(id);
    if (!spot) return;
    surfSpot = spot;
    try { localStorage.setItem(SURF_SPOT_KEY, spot.id); } catch (e) {}
    surfPickers.forEach(function (sel) { sel.value = spot.id; });
    loadSurf();
  }

  function surfBadge() {
    var b = document.createElement("span");
    b.className = "sky-surf-badge";
    b.innerHTML =
      '<svg viewBox="0 0 20 10" aria-hidden="true" focusable="false"><path class="sky-surf-wave" d="M0 6c2.5 0 2.5-4 5-4s2.5 4 5 4 2.5-4 5-4 2.5 4 5 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
      '<span>Surf</span>';
    return b;
  }

  function surfBody(cls) {
    var el = document.createElement("span");
    el.className = cls;
    el.setAttribute("data-surf-body", "");
    return el;
  }

  function surfHost(sky) {
    if (surfBar) return surfBar;
    var el = sky.querySelector("[data-sky-surf]");
    if (!el) {
      el = document.createElement("span");
      el.setAttribute("data-sky-surf", "");
      var moon = sky.querySelector("[data-sky-moon]");
      if (moon && moon.parentNode) moon.replaceWith(el);
      else {
        var live = sky.querySelector(".sky-live");
        if (live) live.appendChild(el);
      }
    }
    el.className = "sky-surf";
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(surfBadge());
    el.appendChild(surfPicker("sky-surf-pick"));
    el.appendChild(surfBody("sky-surf-cast"));
    el.hidden = false;
    surfBar = el;
    return el;
  }

  function drawerSurfHost() {
    if (surfDrawer) return surfDrawer;
    var drawer = document.getElementById("navDrawer");
    if (!drawer) return null;
    var el = drawer.querySelector("[data-drawer-surf]");
    if (!el) {
      el = document.createElement("div");
      el.setAttribute("data-drawer-surf", "");
      var icons = drawer.querySelector(".drawer-icons");
      if (icons) drawer.insertBefore(el, icons);
      else drawer.insertBefore(el, drawer.firstChild);
    }
    el.className = "drawer-surf";
    while (el.firstChild) el.removeChild(el.firstChild);
    var head = document.createElement("div");
    head.className = "drawer-surf-head";
    var title = document.createElement("p");
    title.className = "drawer-surf-place";
    title.appendChild(surfBadge());
    head.appendChild(title);
    head.appendChild(surfPicker("drawer-surf-pick"));
    el.appendChild(head);
    var body = document.createElement("div");
    body.className = "drawer-surf-body";
    body.setAttribute("data-surf-body", "");
    el.appendChild(body);
    el.hidden = false;
    surfDrawer = el;
    return el;
  }

  function surfCell(item, drawer) {
    var el = document.createElement("span");
    var now = item.label === "Now";
    el.className = "sky-surf-cell" + (now ? " sky-surf-cell--now" : "") + (item.high ? " is-high" : "");
    var k = document.createElement("span");
    k.className = "sky-surf-k";
    k.textContent = item.label;
    var v = document.createElement("span");
    v.className = "sky-surf-v";
    v.textContent = item.value;
    el.appendChild(k);
    el.appendChild(v);
    /* In the menu a calm day is just the size. Now also carries the wave period. */
    var bits = [];
    if (now && item.period) bits.push(item.period);
    if (item.note && (now || item.note !== "Calm wind")) bits.push(item.note);
    if (bits.length) {
      var n = document.createElement("span");
      n.className = "sky-surf-note";
      n.textContent = bits.join(" · ");
      el.appendChild(n);
    }
    if (item.title) el.title = item.title;
    return el;
  }

  function surfBit(cls, text, title) {
    var bit = document.createElement("span");
    bit.className = cls;
    bit.textContent = text;
    if (title) bit.title = title;
    return bit;
  }

  function fillSurf(host, pack, state, drawer) {
    if (!host) return;
    var body = host.querySelector("[data-surf-body]");
    if (!body) return;
    while (body.firstChild) body.removeChild(body.firstChild);
    host.removeAttribute("title");
    if (!pack || !pack.now || !pack.now.value) {
      host.removeAttribute("aria-label");
      body.appendChild(surfBit("sky-surf-msg", state === "loading" ? "Checking the swell…" : "Forecast unavailable right now"));
      return;
    }
    if (drawer) {
      var row = document.createElement("div");
      row.className = "drawer-surf-row";
      row.appendChild(surfCell(pack.now, true));
      (pack.days || []).forEach(function (day) { row.appendChild(surfCell(day, true)); });
      body.appendChild(row);
      if (pack.tide) body.appendChild(surfBit("drawer-surf-foot", pack.tide));
    } else {
      /* One status line: size and direction, wave period, wind, then the days. */
      var nowBit = surfBit("sky-surf-now", pack.now.value, pack.now.title);
      nowBit.setAttribute("data-sky-surf-now", "");
      body.appendChild(nowBit);
      if (pack.now.period) body.appendChild(surfBit("sky-surf-period", pack.now.period));
      if (pack.now.note) body.appendChild(surfBit("sky-surf-wind", pack.now.note.toLowerCase()));
      (pack.days || []).forEach(function (day) {
        body.appendChild(surfBit("sky-surf-day" + (day.high ? " is-high" : ""), day.label + " " + day.value, day.title));
      });
    }
    if (pack.summary) host.setAttribute("aria-label", pack.summary);
    host.setAttribute("role", "group");
    host.title = pack.summary || pack.now.value;
  }

  function paintSurf(pack, state) {
    fillSurf(surfBar, pack, state, false);
    fillSurf(drawerSurfHost(), pack, state, true);
    labelSky();
  }

  function grabJSON(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function loadSurf() {
    if (!window.fetch) return;
    var spot = surfSpot;
    var run = ++surfRun;
    var key = "cc.surf.v4." + spot.id;
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem(key) || "null"); } catch (e) {}
    if (cached && cached.at && Date.now() - cached.at < (cached.ttl || 20 * 60 * 1000) && cached.now && cached.now.value && cached.summary) {
      paintSurf(cached);
      return;
    }
    paintSurf(null, "loading");
    var now = new Date();
    var soon = new Date(now.getTime() + 20 * 60 * 1000);
    var later = new Date(now.getTime() + 30 * 60 * 60 * 1000);
    Promise.all([
      grabJSON(surfMarineURL(spot)),
      grabJSON(surfWindURL(spot)),
      grabJSON(TIDE_BASE + "timeline?" + tideQuery(now, soon)),
      grabJSON(TIDE_BASE + "extremes?" + tideQuery(now, later))
    ]).then(function (all) {
      if (run !== surfRun) return;
      var marine = all[0];
      var wind = all[1];
      var cur = marine && marine.current;
      var sea = cur && primarySea(cur.swell_wave_height, cur.swell_wave_period, cur.wave_height, cur.wave_period, cur.wave_direction, cur.swell_wave_direction);
      if (!sea) { paintSurf(null, "error"); return; }
      var fromNow = compassWord(sea.dir);
      var height = feetNumber(sea.ft);
      var windName = "";
      var windCur = wind && wind.current;
      if (windCur && windCur.wind_speed_10m != null) {
        windName = windWord(windCur.wind_direction_10m, windCur.wind_speed_10m, windCur.wind_gusts_10m);
      }
      var days = dayOutlook(marine.hourly, wind && wind.hourly, now);
      markStandout(days, sea.ft);
      var tide = readTide(all[2], all[3], now);
      var period = isFinite(sea.period) && sea.period > 0 ? Math.round(sea.period) : 0;
      var nowTitle = "Right now at " + spot.name + ": " + oneDecimal(sea.ft) + " " + (Math.round(Number(sea.ft)) === 1 ? "foot" : "feet");
      if (fromNow) nowTitle += " from the " + fromNow;
      if (period) nowTitle += ", about " + period + " seconds between waves";
      nowTitle += ".";
      if (windName) {
        nowTitle += windName === "Calm" ? " Wind is calm" : " Wind " + windName.toLowerCase();
        if (windCur && isFinite(Number(windCur.wind_speed_10m))) {
          nowTitle += ", " + Math.round(Number(windCur.wind_speed_10m)) + " kn";
          var windFrom = compassWord(windCur.wind_direction_10m);
          if (windFrom && Number(windCur.wind_speed_10m) >= 8) nowTitle += " from the " + windFrom;
          var gust = Number(windCur.wind_gusts_10m);
          if (isFinite(gust) && gust >= Number(windCur.wind_speed_10m) + 8) nowTitle += ", gusting " + Math.round(gust);
        }
        nowTitle += ".";
      }
      var tideLine = "";
      if (tide) {
        tideLine = "Tide " + (tide.trend || oneDecimal(tide.m) + " m");
        if (tide.kind && tide.when) tideLine += ", next " + tide.kind + " at " + tide.when;
        nowTitle += " Tide " + oneDecimal(tide.m) + " m at " + tide.station;
        if (tide.trend) nowTitle += ", " + tide.trend;
        if (tide.kind && tide.when) nowTitle += ", " + tide.kind + " at " + tide.when + " PT";
        nowTitle += ". Tide from the " + tide.station + " gauge, TICON-4 via Slackwater and OpenWaters, CC BY 4.0.";
      }
      var summary = spot.name + " now, " + (height || oneDecimal(sea.ft)) + " " + (height === "1" ? "foot" : "feet");
      if (fromNow) summary += " from the " + fromNow;
      if (windName) summary += ", " + windFace(windName).toLowerCase();
      summary += ".";
      if (days.length) summary += " " + days.map(function (d) { return d.label + " " + d.words; }).join(", ") + ".";
      if (tide && tide.trend) summary += " Tide " + tide.trend + ".";
      var pack = {
        at: Date.now(),
        ttl: tide ? 20 * 60 * 1000 : 5 * 60 * 1000,
        summary: summary,
        tide: tideLine,
        now: {
          label: "Now",
          value: (height || oneDecimal(sea.ft)) + " ft" + (fromNow ? " " + fromNow : ""),
          period: period ? period + " s" : "",
          note: windFace(windName),
          title: nowTitle
        },
        days: days
      };
      try { sessionStorage.setItem(key, JSON.stringify(pack)); } catch (e) {}
      paintSurf(pack);
    }).catch(function () { if (run === surfRun) paintSurf(null, "error"); });
  }

  var sky = ensureSky();
  if (sky) {
    if (!sky.getAttribute("role")) sky.setAttribute("role", "region");
    sky.setAttribute("aria-label", "Cumberland weather and surf report");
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
    try { surfSpot = spotById(localStorage.getItem(SURF_SPOT_KEY)) || spotById(SURF_DEFAULT); } catch (e) { surfSpot = spotById(SURF_DEFAULT); }
    surfHost(sky);
    drawerSurfHost();
    loadSurf();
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
    root.classList.toggle("mac-shut", on);
    writeWin({ shut: on });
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
})();
