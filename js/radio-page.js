/* /radio: what is on now, what is next, and where we are in the week. */
(function () {
  "use strict";
  var R = window.CCRadio, P = window.VCRPlayer;
  if (!R || !P || !P.catalog) return;
  var q = function (s) { return document.querySelector(s); };
  var hm = new Intl.DateTimeFormat("en-GB", { timeZone: R.ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  var catalog = null, shown = "";

  function paint() {
    if (!catalog) return;
    var st = R.on(catalog, null, 8);
    if (!st) return;
    var s = st.slot, r = s.release;
    var len = (s.end - s.at) / 1000;
    q("[data-air-bar]").style.width = Math.min(100, (st.offset / len) * 100).toFixed(1) + "%";
    var live = !!P.onAir();
    var key = q("[data-air-listen]");
    key.textContent = live ? "Stop" : "Listen";
    key.setAttribute("aria-pressed", live ? "true" : "false");
    if (shown === s.track.id + s.at) return;
    shown = s.track.id + s.at;
    q("[data-air-show]").textContent = "On air: " + s.show.name;
    var a = q("[data-air-title]");
    a.textContent = s.track.title;
    a.href = r.page;
    q("[data-air-record]").href = r.page;
    q("[data-air-by]").textContent = r.artist + ", " + r.catalogue + " " + r.title;
    var img = q("[data-air-cover]");
    img.src = "/" + String(r.coverThumb || r.cover).replace(/^\//, "");
    img.alt = r.title + " cover";
    q("[data-air-now]").setAttribute("data-release", r.id);
    var list = q("[data-air-next]");
    list.textContent = "";
    st.next.forEach(function (n) {
      var li = document.createElement("li");
      var t = document.createElement("time");
      t.textContent = hm.format(new Date(n.at));
      var b = document.createElement("a");
      b.href = n.release.page;
      b.textContent = n.track.title;
      var by = document.createElement("span");
      by.textContent = n.release.artist;
      var no = document.createElement("span");
      no.className = "air-no";
      no.textContent = n.release.catalogue;
      li.append(t, b, by, no);
      list.appendChild(li);
    });
    var now = new Date(st.now);
    var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-US", { timeZone: R.ZONE, weekday: "short" }).format(now));
    var hour = Number(hm.format(now).slice(0, 2));
    document.querySelectorAll("[data-air-day]").forEach(function (d) {
      var today = Number(d.getAttribute("data-air-day")) === day;
      d.classList.toggle("is-today", today);
      d.querySelectorAll("li").forEach(function (li) {
        li.classList.toggle("is-on", today && hour >= Number(li.getAttribute("data-from")) && hour < Number(li.getAttribute("data-to")));
      });
    });
  }
  P.catalog().then(function (c) { catalog = c; paint(); setInterval(paint, 1000); });
  window.addEventListener("vcr:player", paint);
})();
