/* Sharing: one small dialog for a record, a crate or a mix.
   CCShare.open({ title, url, moment: { at, label, url }, embed }) */
(function () {
  "use strict";
  var box = null;

  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function copy(text, field) {
    var done = function () { return true; };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(done, function () { return old(field); });
    return Promise.resolve(old(field));
  }
  function old(field) {
    field.focus();
    field.select();
    try { return document.execCommand("copy"); } catch (e) { return false; }
  }

  function row(label, text, rows) {
    var p = make("div", "share-row"), id = "share-" + label.replace(/\W/g, "");
    var l = make("label", "", label), f = make(rows ? "textarea" : "input"), b = make("button", "btn", "Copy");
    l.htmlFor = f.id = id;
    if (rows) f.rows = rows;
    f.readOnly = true;
    f.value = text;
    b.type = "button";
    b.addEventListener("click", function () {
      copy(f.value, f).then(function (ok) {
        b.textContent = ok ? "Copied" : "Press Ctrl+C";
        setTimeout(function () { b.textContent = "Copy"; }, 1800);
      });
    });
    f.addEventListener("focus", function () { f.select(); });
    p.append(l, f, b);
    p.field = f;
    return p;
  }

  function open(o) {
    if (box) box.remove();
    box = make("dialog", "share");
    box.setAttribute("aria-label", "Share " + o.title);
    var bar = make("div", "share-bar"), x = make("button", "win-box win-close");
    x.type = "button";
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", function () { box.close(); });
    bar.append(x, make("span", "", "Share"));
    var body = make("div", "share-body");
    body.append(make("p", "share-title", o.title));
    var link = row("Link", o.url);
    body.append(link);
    if (o.name) {
      var nm = make("p", "share-row share-row--name"), nl = make("label", "", "Name it"), ni = make("input");
      nl.htmlFor = ni.id = "share-name";
      ni.maxLength = 40;
      ni.placeholder = "Optional";
      ni.addEventListener("input", function () { link.field.value = o.name(ni.value.trim()); });
      nm.append(nl, ni);
      body.insertBefore(nm, link);
    }
    if (o.moment) {
      var l = make("label", "share-tick"), c = make("input");
      c.type = "checkbox";
      c.addEventListener("change", function () { link.field.value = c.checked ? o.moment.url : o.url; });
      l.append(c, document.createTextNode(" " + o.moment.label));
      body.append(l);
    }
    if (o.embed) body.append(row("For your site", o.embed, 3));
    if (o.text) body.append(row("Tracklist", o.text, 4));
    if (o.note) body.append(make("p", "share-note", o.note));
    if (navigator.share) {
      var s = make("button", "btn btn-solid", "Send it…");
      s.type = "button";
      s.addEventListener("click", function () { navigator.share({ title: o.title, url: link.field.value }).catch(function () {}); });
      body.append(s);
    }
    box.append(bar, body);
    box.addEventListener("click", function (e) { if (e.target === box) box.close(); });
    box.addEventListener("close", function () { box.remove(); box = null; });
    /* Inside the window, so the page's own styles reach it. */
    (document.getElementById("win") || document.body).append(box);
    box.showModal();
  }

  /* On a record page: [data-share-release], with the record's own details. */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-share-release]");
    if (!b) return;
    var id = b.getAttribute("data-share-release"), url = b.getAttribute("data-share-url"), title = b.getAttribute("data-share-title");
    var st = window.VCRPlayer && VCRPlayer.getState ? VCRPlayer.getState() : {}, t = st.track, moment = null;
    if (t && t.releaseId === id && st.currentTime > 3) {
      var at = Math.floor(st.currentTime), clock = Math.floor(at / 60) + ":" + String(at % 60).padStart(2, "0");
      moment = { label: "Start “" + t.title + "” at " + clock, url: url + "?t=" + encodeURIComponent(t.id) + "&at=" + at };
    }
    open({
      title: title, url: url, moment: moment,
      embed: '<iframe src="' + new URL("/embed?r=" + encodeURIComponent(id), url).href + '" width="100%" height="190" style="border:0;max-width:520px" allow="autoplay" loading="lazy" title="' + title.replace(/&/g, "&amp;").replace(/"/g, "&quot;") + '"></iframe>'
    });
  });

  window.CCShare = { open: open };
})();
