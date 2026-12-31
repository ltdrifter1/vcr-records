/* The surf report, on the wall of the Arcade (/play). Swell from Open-Meteo's
   marine API, wind from its forecast API, tide from the nearest gauge via
   OpenWaters. The break you pick stays in this browser. */
(function () {
  "use strict";
  var SKY_TZ = "America/Vancouver";
  var surfEl = null;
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

  function surfHostEl() {
    if (surfEl) return surfEl;
    var el = document.getElementById("surf");
    if (!el) return null;
    var head = document.createElement("p");
    var name = document.createElement("b");
    name.textContent = "Surf report";
    head.appendChild(name);
    head.appendChild(surfPicker("surf-pick"));
    var body = document.createElement("div");
    body.setAttribute("data-surf-body", "");
    el.appendChild(head);
    el.appendChild(body);
    el.hidden = false;
    surfEl = el;
    return el;
  }

  function surfCell(item) {
    var el = document.createElement("span");
    var now = item.label === "Now";
    el.className = "surf-cell" + (item.high ? " is-high" : "");
    var k = document.createElement("i");
    k.textContent = item.label;
    el.appendChild(k);
    /* A calm day is just the size. Now also carries the wave period. */
    var bits = [item.value];
    if (now && item.period) bits.push(item.period);
    if (item.note && (now || item.note !== "Calm wind")) bits.push(item.note);
    el.appendChild(document.createTextNode(" " + bits.join(" ")));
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

  function paintSurf(pack, state) {
    var host = surfHostEl();
    var body = host && host.querySelector("[data-surf-body]");
    if (!body) return;
    body.textContent = "";
    host.removeAttribute("title");
    if (!pack || !pack.now || !pack.now.value) {
      host.removeAttribute("aria-label");
      body.appendChild(surfBit("surf-msg", state === "loading" ? "Checking the swell…" : "Forecast unavailable right now"));
      return;
    }
    body.appendChild(surfCell(pack.now));
    (pack.days || []).forEach(function (day) { body.appendChild(surfCell(day)); });
    if (pack.tide) body.appendChild(surfBit("surf-tide", pack.tide));
    host.setAttribute("role", "group");
    if (pack.summary) host.setAttribute("aria-label", pack.summary);
    host.title = pack.summary || pack.now.value;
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

  try { surfSpot = spotById(localStorage.getItem(SURF_SPOT_KEY)) || spotById(SURF_DEFAULT); } catch (e) { surfSpot = spotById(SURF_DEFAULT); }
  if (surfHostEl()) loadSurf();
})();
