/* The crate: tunes you have put by, in this browser. window.CCCrate, and any
   button with data-crate="<trackId>". The list is only track ids, in order;
   everything about them is read from the catalogue. */
(function () {
  "use strict";
  var KEY = "cc.crate", MAX = 200;

  function list() {
    try {
      var a = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(a) ? a.filter(function (x) { return typeof x === "string"; }).slice(0, MAX) : [];
    } catch (e) { return []; }
  }
  function set(ids) {
    var seen = {};
    ids = ids.filter(function (x) { return x && !seen[x] && (seen[x] = 1); }).slice(0, MAX);
    try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch (e) {}
    tell();
  }
  function has(id) { return list().indexOf(id) >= 0; }
  function toggle(id) {
    var a = list(), i = a.indexOf(id);
    if (i < 0) a.push(id); else a.splice(i, 1);
    set(a);
    return i < 0;
  }

  function paint(el) {
    var ids = list();
    (el || document).querySelectorAll("[data-crate]").forEach(function (b) {
      var on = ids.indexOf(b.getAttribute("data-crate")) >= 0;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.title = on ? "In your crate. Click to take it out" : "Put it in your crate";
    });
    document.querySelectorAll("[data-crate-count]").forEach(function (n) {
      n.textContent = ids.length;
      n.hidden = !ids.length;
    });
  }
  function tell() {
    paint();
    window.dispatchEvent(new CustomEvent("cc:crate", { detail: { ids: list() } }));
  }

  /* Before the row underneath hears it and starts playing. */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-crate]");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    toggle(b.getAttribute("data-crate"));
  }, true);
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest("[data-crate]")) e.stopPropagation();
  }, true);
  /* Other windows on the desk, and other tabs. */
  window.addEventListener("storage", function (e) { if (e.key === KEY) tell(); });

  window.CCCrate = { list: list, set: set, has: has, toggle: toggle, paint: paint };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { paint(); });
  else paint();
})();
