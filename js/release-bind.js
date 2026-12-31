/**
 * Bind a release page console to the shared VCRPlayer.
 * Removes the need for a second local Audio engine.
 *
 * Usage:
 *   VCRReleaseBind({ releaseId: 'j-adore', tracks: [{ id, title }, ...] });
 */
(function () {
  "use strict";

  function fmt(s) {
    s = Math.max(0, Math.floor(isFinite(s) ? s : 0));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  function $(id) {
    return document.getElementById(id);
  }

  window.VCRReleaseBind = function (opts) {
    if (!opts || !opts.releaseId || !window.VCRPlayer) return;

    var RELEASE_ID = opts.releaseId;
    var TRACKS = (opts.tracks || []).map(function (t) {
      return Object.assign({}, t);
    });
    var dragging = false;
    var activeIdx = 0;
    var loaded = false;

    var playBtn = $("ipPlay");
    var seekEl = $("ipSeek");
    var elapsedEl = $("ipElapsed");
    var remainEl = $("ipRemaining");
    var trackName = $("ipTrackName");
    var trackIndex = $("ipTrackIndex");
    var artistEl = $("ipArtist");
    var releaseEl = $("ipRelease");
    var pMsg = $("pMsg");
    var trackRows = Array.prototype.slice.call(document.querySelectorAll(".track-row"));
    var consolePlay = $("ipPlayConsole");
    var deck = document.querySelector(".release-console") || document.querySelector(".ra-deck");

    function pad2(n) {
      return String(n).padStart(2, "0");
    }

    function setMsg(t, err) {
      if (!pMsg) return;
      pMsg.textContent = t || "";
      pMsg.className = "p-msg" + (err ? " err" : "");
    }

    function hasPreview(tr) {
      return !!(tr && tr.locked !== true);
    }

    var previewTrackId = opts.previewTrackId || "";

    function firstPlayable() {
      var i;
      if (previewTrackId) {
        for (i = 0; i < TRACKS.length; i++) {
          if (TRACKS[i].id === previewTrackId && hasPreview(TRACKS[i])) return i;
        }
      }
      for (i = 0; i < TRACKS.length; i++) {
        if (hasPreview(TRACKS[i])) return i;
      }
      return TRACKS.length ? 0 : -1;
    }

    function ensurePauseIcon(btn) {
      if (!btn || btn.querySelector(".i-pause")) return;
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "i-pause");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("aria-hidden", "true");
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M7 5h3.4v14H7zm6.6 0H17v14h-3.4z");
      svg.appendChild(path);
      btn.appendChild(svg);
    }

    // The cued row is only lit once this release is in the player. Until then
    // activeIdx is just where Play will start.
    function setLoaded(on) {
      loaded = !!on;
      trackRows.forEach(function (r, i) {
        r.classList.toggle("is-active", loaded && i === activeIdx);
      });
    }

    function setPlaying(on) {
      if (playBtn) {
        playBtn.classList.toggle("on", on);
        playBtn.classList.toggle("is-playing", on);
      }
      if (consolePlay) {
        consolePlay.classList.toggle("on", on);
        consolePlay.setAttribute("aria-label", on ? "Pause" : "Play");
      }
      if (deck) deck.classList.toggle("is-live", on);
      var disc = $("releaseDisc");
      if (disc) disc.classList.toggle("is-spinning", on);
      var art = $("artworkWrap");
      if (art) art.classList.toggle("is-playing", on);
      var sleeve = document.querySelector(".ra-hero .listen-sleeve");
      if (sleeve) sleeve.classList.toggle("is-live", on);
      var heroListen = $("heroListen");
      if (heroListen) heroListen.classList.toggle("is-playing", on);
      var hero = document.querySelector(".ra-hero");
      if (hero) hero.classList.toggle("is-live", on);
      trackRows.forEach(function (r, i) {
        r.classList.toggle("is-playing", !!(on && i === activeIdx));
      });
    }

    function setActive(idx) {
      if (idx < 0 || idx >= TRACKS.length) return;
      activeIdx = idx;
      var title = TRACKS[idx].title || "";
      if (trackName) trackName.textContent = title;
      var stampTitle = document.getElementById("ipStampTitle");
      if (stampTitle) stampTitle.textContent = title;
      var stampSide = document.getElementById("ipStampSide");
      if (stampSide) {
        var side = TRACKS[idx].side;
        if (!side) {
          var half = Math.ceil(TRACKS.length / 2) || 1;
          side = idx < half ? "A" : "B";
        }
        stampSide.textContent = "Side " + side;
      }
      if (trackIndex) {
        trackIndex.textContent = pad2(idx + 1) + " / " + pad2(TRACKS.length);
      }
      trackRows.forEach(function (r, i) {
        r.classList.toggle("is-active", loaded && i === idx);
        r.classList.toggle("is-locked", !hasPreview(TRACKS[i]));
      });
    }

    function trackIdAt(idx) {
      return TRACKS[idx] && TRACKS[idx].id ? TRACKS[idx].id : null;
    }

    function playAt(idx) {
      if (idx < 0 || !TRACKS[idx]) return;
      if (!hasPreview(TRACKS[idx])) {
        setMsg("Preview isn’t up yet.", true);
        return;
      }
      setActive(idx);
      setMsg("Loading…");
      VCRPlayer.playRelease(RELEASE_ID, trackIdAt(idx), { autoplay: true }).then(function (queued) {
        if (queued) {
          setMsg(queued.fromBandcamp
            ? "Streaming on site · full file after checkout."
            : "90s preview · full file after checkout.");
        } else setMsg("Preview isn’t up yet.", true);
      }).catch(function () {
        setMsg("Preview isn’t up yet.", true);
      });
    }

    function toggleOrStart() {
      var cur = VCRPlayer.current && VCRPlayer.current();
      if (cur && cur.releaseId === RELEASE_ID) {
        VCRPlayer.toggle();
        return;
      }
      var idx = hasPreview(TRACKS[activeIdx]) ? activeIdx : firstPlayable();
      playAt(idx);
    }

    function mergeCatalog(data) {
      if (!data || !data.releases) return;
      var release = null;
      var i;
      for (i = 0; i < data.releases.length; i++) {
        if (data.releases[i].id === RELEASE_ID) {
          release = data.releases[i];
          break;
        }
      }
      if (!release || !release.tracks) return;
      if (release.previewTrackId) previewTrackId = release.previewTrackId;
      TRACKS.forEach(function (local) {
        var cat = release.tracks.find(function (t) {
          return t.id === local.id || t.title === local.title;
        });
        if (!cat) {
          local.locked = true;
          return;
        }
        if (cat.preview) local.preview = cat.preview;
        if (cat.bandcampTrackId) local.bandcampTrackId = cat.bandcampTrackId;
        if (cat.bandcamp) local.bandcamp = cat.bandcamp;
        if (release.bandcampUrl) local.bandcamp = local.bandcamp || release.bandcampUrl;
        if (release.bandcamp) local.bandcamp = local.bandcamp || release.bandcamp;
        local.locked = !(cat.preview || cat.bandcampTrackId || cat.bandcamp || release.bandcampUrl || release.bandcamp);
      });
      trackRows.forEach(function (r, idx) {
        r.classList.toggle("is-locked", !hasPreview(TRACKS[idx]));
      });
      var playable = TRACKS.filter(hasPreview).length;
      var note = document.querySelector(".ra-tracks-note");
      if (note && playable && playable < TRACKS.length) {
        if (note.textContent.indexOf("preview") < 0) {
          note.textContent = note.textContent.replace(/· files after checkout/, "· 90s preview on available cues · files after checkout");
        }
      }
      var featured = firstPlayable();
      if (featured >= 0 && !loaded) setActive(featured);
    }

    ensurePauseIcon(consolePlay);
    ensurePauseIcon(playBtn);

    if (playBtn) playBtn.addEventListener("click", toggleOrStart);
    if (consolePlay) consolePlay.addEventListener("click", toggleOrStart);
    var heroListen = $("heroListen");
    if (heroListen) {
      heroListen.addEventListener("click", function () {
        toggleOrStart();
        var tracks = document.querySelector(".ra-tracks");
        if (tracks && tracks.scrollIntoView) {
          tracks.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    }

    var prev = $("ipPrev");
    if (prev) {
      prev.addEventListener("click", function () {
        var cur = VCRPlayer.current && VCRPlayer.current();
        if (cur && cur.releaseId === RELEASE_ID) VCRPlayer.prev();
        else playAt(Math.max(0, activeIdx - 1));
      });
    }

    var next = $("ipNext");
    if (next) {
      next.addEventListener("click", function () {
        var cur = VCRPlayer.current && VCRPlayer.current();
        if (cur && cur.releaseId === RELEASE_ID) VCRPlayer.next(true);
        else if (activeIdx < TRACKS.length - 1) playAt(activeIdx + 1);
      });
    }

    if (seekEl) {
      seekEl.addEventListener("pointerdown", function () {
        dragging = true;
      });
      seekEl.addEventListener("pointerup", function () {
        dragging = false;
      });
      seekEl.addEventListener("input", function () {
        if (elapsedEl) elapsedEl.textContent = fmt(+seekEl.value || 0);
      });
      seekEl.addEventListener("change", function () {
        VCRPlayer.seek(+seekEl.value || 0);
      });
    }

    trackRows.forEach(function (row, idx) {
      row.setAttribute("role", "button");
      row.setAttribute("tabindex", "0");
      row.addEventListener("click", function (e) {
        if (e.target.closest("[data-crate]")) return;
        var wave = e.target.closest("[data-wave]");
        if (wave && VCRPlayer.playAt && hasPreview(TRACKS[idx])) {
          var box = wave.getBoundingClientRect();
          setActive(idx);
          VCRPlayer.playAt(RELEASE_ID, trackIdAt(idx), Math.max(0, Math.min(0.995, (e.clientX - box.left) / box.width)));
          return;
        }
        if (e.target.closest(".track-play-btn") || e.currentTarget === row) {
          var cur = VCRPlayer.current && VCRPlayer.current();
          if (idx === activeIdx && cur && cur.releaseId === RELEASE_ID && hasPreview(TRACKS[idx])) {
            VCRPlayer.toggle();
          } else {
            playAt(idx);
          }
        }
      });
      row.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          row.click();
        } else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && loaded && idx === activeIdx) {
          e.preventDefault();
          var st = VCRPlayer.getState();
          VCRPlayer.seek(Math.max(0, Math.min((st.duration || 0) - 1, st.currentTime + (e.key === "ArrowRight" ? 10 : -10))));
        }
      });
    });

    window.addEventListener("vcr:player", function (ev) {
      var d = ev.detail || {};
      if (d.error && d.track && d.track.releaseId === RELEASE_ID) {
        setPlaying(false);
        setMsg(d.errorMessage || "Preview isn’t up yet.", true);
        return;
      }
      var t = d.track;
      if (!t || t.releaseId !== RELEASE_ID) {
        setLoaded(false);
        setPlaying(false);
        return;
      }
      var idx = TRACKS.findIndex(function (tr) {
        return tr.id === t.id || tr.title === t.title;
      });
      loaded = true;
      if (idx >= 0) setActive(idx);
      setPlaying(!!d.playing);
      if (artistEl && t.artist) artistEl.textContent = t.artist;
      if (releaseEl && t.releaseTitle) releaseEl.textContent = t.releaseTitle;
      if (seekEl && d.duration) {
        seekEl.max = String(d.duration);
        if (!dragging) seekEl.value = String(d.currentTime || 0);
      }
      if (elapsedEl) elapsedEl.textContent = fmt(d.currentTime || 0);
      if (remainEl) remainEl.textContent = "-" + fmt((d.duration || 0) - (d.currentTime || 0));
      if (d.playing) {
        setMsg(t.fromBandcamp
          ? "Streaming on site · full file after checkout."
          : "90s preview · full file after checkout.");
      }
    });

    /* "Mixes in this style": the same player as everything else. */
    var mixData = $("nearMixes");
    if (mixData) {
      var near = JSON.parse(mixData.textContent);
      document.addEventListener("click", function (e) {
        var b = e.target.closest("[data-near-mix]");
        if (!b) return;
        var mix = near[Number(b.getAttribute("data-near-mix"))];
        var cur = VCRPlayer.current && VCRPlayer.current();
        if (cur && cur.id === mix.id) VCRPlayer.toggle();
        else VCRPlayer.playMix(mix, near);
      });
      window.addEventListener("vcr:player", function (ev) {
        var d = ev.detail || {};
        document.querySelectorAll("[data-near-mix]").forEach(function (b, i) {
          b.classList.toggle("is-playing", !!(d.playing && d.track && d.track.id === near[i].id));
        });
      });
    }

    /* Opened over a tune that is already going: light its row now. */
    var now = VCRPlayer.getState && VCRPlayer.getState();
    if (now && now.track && now.track.releaseId === RELEASE_ID) {
      setTimeout(function () { window.dispatchEvent(new CustomEvent("vcr:player", { detail: VCRPlayer.getState() })); }, 0);
    }

    if (TRACKS.length) setActive(firstPlayable() >= 0 ? firstPlayable() : 0);

    fetch("/data/catalog.json")
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(mergeCatalog)
      .catch(function () {});
  };
})();
