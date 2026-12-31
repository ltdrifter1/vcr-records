/* Find and the Visuals open over the whole desk, from any window in it. Both
   are fetched the first time somebody asks for them, so a page that never uses
   them pays only for this. [data-open="find"], [data-open="visuals"], Cmd-K. */
(function () {
  "use strict";
  var v = (document.currentScript && document.currentScript.src.split("?v=")[1]) || "";
  var top_ = window.CC_FRAMED ? window.parent : window, got = {};

  function script(src) {
    return got[src] || (got[src] = new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = src + "?v=" + v;
      s.onload = ok;
      s.onerror = function () { delete got[src]; s.remove(); no(new Error(src)); };
      document.head.append(s);
    }));
  }
  function sorry() { if (window.VCRPlayer) VCRPlayer.notify("That did not load. Check your connection and try again."); }
  function find(text) {
    /* keys.js first: find.js reads it as it starts. */
    return Promise.resolve(window.CCKeys || script("/js/keys.js")).then(function () { return window.CCFind || script("/js/find.js"); }).then(function () { window.CCFind.open(text); }).catch(sorry);
  }
  function visuals(o) {
    return (window.CCVisuals ? Promise.resolve() : script("/js/visuals.js")).then(function () { window.CCVisuals.open(o); }).catch(o && o.saver ? function () {} : sorry);
  }
  window.CCLaunch = window.CC_FRAMED ? top_.CCLaunch : { find: find, visuals: visuals };

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-open]");
    if (!b) return;
    e.preventDefault();
    if (window.ClubCopy && window.ClubCopy.closeMenus) window.ClubCopy.closeMenus();
    if (window.ClubCopy && window.ClubCopy.closeDrawer) window.ClubCopy.closeDrawer();
    window.CCLaunch[b.getAttribute("data-open")]();
  });
  document.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); window.CCLaunch.find(); }
  });

  /* The screen saver. Three minutes with nobody at the desk and a tune on, and
     the Visuals come up; any movement puts them away. View menu turns it off.
     Never on a phone, or for anybody who has asked for less motion. */
  var KEY = "cc.saver", WAIT = 180000;
  if (window.CC_FRAMED) {
    ["pointermove", "keydown", "wheel", "pointerdown"].forEach(function (n) { document.addEventListener(n, function () { if (top_.CCLaunch) top_.CCLaunch.stir(); }, { passive: true, capture: true }); });
    return;
  }
  if (/Mac|iPhone|iPad/.test(navigator.platform || "")) document.querySelectorAll("[data-cmd-k]").forEach(function (k) { k.textContent = "\u2318K"; });
  var stirred = Date.now();
  window.CCLaunch.stir = function () { stirred = Date.now(); };
  ["pointermove", "keydown", "wheel", "pointerdown"].forEach(function (n) { document.addEventListener(n, window.CCLaunch.stir, { passive: true, capture: true }); });
  function allowed() { try { return localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } }
  function paint() { document.querySelectorAll('[data-mac="saver"]').forEach(function (b) { b.classList.toggle("is-checked", allowed()); }); }
  window.CCLaunch.saver = function () { try { localStorage.setItem(KEY, allowed() ? "off" : "on"); } catch (e) {} paint(); };
  paint();
  if (window.matchMedia("(pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setInterval(function () {
      if (Date.now() - stirred < (window.CC_SAVER_WAIT || WAIT) || document.hidden || !allowed() || document.querySelector("dialog[open], .vis")) return;
      var st = window.VCRPlayer && VCRPlayer.getState();
      if (st && st.playing && !document.body.classList.contains("vcr-ipod-open")) visuals({ saver: true });
    }, 5000);
  }
})();
