/* Visuals: the whole screen, in one-bit dither, moving to whatever is on.
   Fetched the first time it is asked for (js/launch.js). window.CCVisuals.

   It never listens to the sound. Each track's kick and hats were measured
   ahead of time (scripts/pulse.mjs) and are read here by the clock, so it
   works on an iPhone and costs the player nothing.

   Nothing in here may flash. The two colours never swap across the screen,
   and the kick moves shapes, not brightness: at jungle tempo a full-screen
   flash on the beat could hurt somebody. scripts/test-visuals.js counts the
   flashes in every scene; run it after any change in here. */
(function () {
  "use strict";
  var FPS = 30, W = 512;                       /* the pulse texture, W frames to a row */
  var INKS = [["#000000", "#ffffff"], ["#070d1c", "#9ec8ff"], ["#c9d3bd", "#20291b"], ["#0d0202", "#ff4a36"], ["#f4f1e6", "#1a1a1a"]];
  var SCENES = ["Record", "Tunnel", "Range", "Print", "Type", "Rings"];
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  var VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var FS = [
    "precision highp float;",
    "uniform vec2 res;uniform float pos,t,turn,kick,low,high,mixv,seed,len,bar_;uniform vec2 scene;",
    "uniform vec3 paper,ink;uniform sampler2D art,pulse,type;uniform vec2 texel;uniform float hasArt,rows;",
    "const float PI=3.14159265;",
    "vec2 at(float f){f=clamp(f,0.,len);float r=floor(f/512.);return texture2D(pulse,vec2((f-r*512.+.5)*texel.x,(r+.5)*texel.y)).ra;}",
    "vec2 beat(float s){float f=s*30.;float i=floor(f);return mix(at(i),at(i+1.),f-i);}",
    "float lum(vec2 u){vec3 c=texture2D(art,u).rgb;return dot(c,vec3(.3,.59,.11));}",
    "float hash(float n){return fract(sin(n*12.9898+seed)*43758.5453);}",
    "mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}",
    /* The record, from above, with the last few seconds cut round its edge. */
    "float sRecord(vec2 u){float r=length(u),a=atan(u.y,u.x);float R=.86+.05*kick;",
    " float w=beat(pos-fract((a+PI)/(2.*PI))*6.).x;",
    " float edge=R+w*.16;",
    " if(r>edge){float g=.5+.5*sin(r*30.-turn*2.);return .10*g*smoothstep(1.9,.9,r);}",
    " if(r>R)return .95;",
    " if(r<.34+.02*kick){vec2 v=rot(turn*3.4907)*u/(.68+.04*kick)+.5;return r<.018?0.:mix(.8,lum(vec2(v.x,1.-v.y)),hasArt);}",
    " float gr=.5+.5*sin(r*190.);float sh=pow(abs(cos(a*1.-.7)),14.)*.55;",
    " return .07+gr*.10+sh*(.5+.5*gr)+step(abs(r-.62),.004)*.3;}",
    /* Down the sleeve, forever. */
    "float sTunnel(vec2 u){u*=rot(.25*sin(t*.11));float r=length(u)+.0001,a=atan(u.y,u.x)/PI;",
    " float z=.42/r+turn*.18;vec2 v=vec2(abs(fract(a*1.5+z*.07)*2.-1.),abs(fract(z*.5)*2.-1.));",
    " float ring=smoothstep(.93,1.,sin(z*PI*2.)*.5+.5);",
    " float w=beat(pos-.42/r*.35).x;",
    " return (.06+.72*mix(.5+.5*sin(v.x*20.),lum(v),hasArt))*(.92+.14*w)*smoothstep(.04,.5,r)+ring*.22*w*smoothstep(.1,.6,r);}",
    /* A range of hills. Each ridge is one bar of this tune, the newest in front. */
    "float sRange(vec2 u){float v=.0;float y=u.y+.1;",
    " vec2 s=u-vec2(.55*res.x/res.y*.5,.52);float sun=length(s);v=sun<.24+.02*kick?.75-.6*step(.5,fract(s.y*14.))*step(s.y,.0):.10*smoothstep(-.4,1.,u.y);",
    " for(int i=0;i<18;i++){float k=17.-float(i);float d=k/17.;float base=mix(-1.05,.28,pow(d,.75));",
    "  float x=u.x*mix(.55,1.15,d);",
    "  float sec=pos-k*bar_-(.5-x*.42)*bar_;",
    "  vec2 b=beat(sec);float env=exp(-x*x*1.4);",
    "  float h=base+(b.x*.36+b.y*.07)*env*mix(.85,.5,d)+.05*sin(x*3.+k*1.7);",
    "  if(u.y<h){float e=h-u.y;v=e<.014+.008*(1.-d)?1.:.03+.22*d*smoothstep(.0,.35,e);}",
    " }return v;}",
    /* The sleeve itself, pulled about by the drums. */
    "float sPrint(vec2 u){float row=floor((u.y+1.)*14.);float g=step(.72,hash(row+floor(turn*2.)))*high;",
    " u.x+=(hash(row*3.1+floor(turn*2.))-.5)*g*.35;",
    " u*=(.98-.035*kick)/max(1.,res.x/res.y*.62);u*=rot(.05*sin(turn*.4));",
    " vec2 v=1.-abs(mod(u*.5+.5,2.)-1.);",
    " float a=lum(vec2(v.x,1.-v.y));float s=.5+.5*sin((u.x+u.y)*60.);",
    " return mix(s,smoothstep(.02,.92,a),hasArt);}",
    /* Its name, in rows, passing. */
    "float sType(vec2 u){float n=rows;float y=(u.y+1.)*.5*n;float r=floor(y);float dir=mod(r,2.)*2.-1.;",
    " float w=beat(pos-r*.06).x;",
    " float x=u.x*.27+dir*turn*.04+hash(r)*3.;",
    " float fy=(fract(y)-.5)/(.88+.05*w)+.5;",
    " float on=fy<0.||fy>1.?0.:texture2D(type,vec2(fract(x),1.-fy)).r;",
        " vec2 c=u*.5/max(1.,res.x/res.y*.62)+.5;float a=mix(.3,lum(vec2(c.x,1.-c.y)),hasArt);",
    " return max(on,a*.34*(1.-on));}",
    /* Two sets of rings, crossing. */
    "float sRings(vec2 u){vec2 a=vec2(.55*sin(t*.13+turn*.05),.35*cos(t*.17)),b=-a;",
    " float ra=length(u-a),rb=length(u-b);float wa=beat(pos-ra*.5).x,wb=beat(pos-rb*.5).x;",
    " float f=sin(ra*26.-turn*1.2+wa*2.2),g=sin(rb*26.+turn*1.2-wb*2.2);",
    " return .5+.5*f*g*(.55+.45*max(wa,wb));}",
    "float draw(float s,vec2 u){if(s<.5)return sRecord(u);if(s<1.5)return sTunnel(u);if(s<2.5)return sRange(u);if(s<3.5)return sPrint(u);if(s<4.5)return sType(u);return sRings(u);}",
    "float b2(vec2 a){a=floor(a);return fract(a.x*.5+a.y*a.y*.75);}",
    "float b8(vec2 a){return (b2(.25*a)*.25+b2(.5*a))*.25+b2(a);}",      /* the eight by eight dither */
    "void main(){vec2 c=floor(gl_FragCoord.xy);vec2 u=((c+.5)*2.-res)/min(res.x,res.y);",
    " float v=draw(scene.x,u);if(mixv>0.)v=mix(v,draw(scene.y,u),smoothstep(b8(c+3.)*.7,b8(c+3.)*.7+.3,mixv));",
    " gl_FragColor=vec4(mix(paper,ink,step(b8(c)+.008,v)),1.);}",
  ].join("\n");

  var box = null, canvas, gl, prog, U = {}, tex = {}, raf = 0, wake = null, back = null;
  var now = null, pulse = null, shown = "", grid = {}, clock = 0, last = 0, turn = 0, kick = 0, avg = 0, hat = 0;
  var scene = 0, next = 0, mix = 0, since = 0, ink = 0, hold = false, seed = 1, idle = 0, saver = false, titled = "";

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16) / 255; }); }

  /* ---- What is on ---- */
  function decks() {
    var all = [window];
    document.querySelectorAll("iframe").forEach(function (f) { try { all.push(f.contentWindow); } catch (e) {} });
    for (var i = 0; i < all.length; i++) try { if (all[i].CC_DECKS_ON && all[i].CCDecks) return all[i].CCDecks; } catch (e) {}
    return null;
  }
  function source() {
    var d = decks(), n = d && d.now();
    if (n) return n;
    var st = window.VCRPlayer && VCRPlayer.getState(), t = st && st.track;
    if (!t) return null;
    return { id: t.id, title: t.title, artist: t.artist || "", art: t.cover || t.artwork || t.image || "", release: t.releaseId, page: t.page, pos: st.currentTime || 0, rate: 1, on: st.playing, len: st.duration || t.durationSec || 0 };
  }
  function meet(s) {                             /* a new record: its pulse, its sleeve, its name */
    var id = s.id;
    shown = id;
    pulse = null;
    data(new Uint8Array(W), W);
    fetch("/data/pulse/" + encodeURIComponent(id) + ".bin").then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) {
      if (!b || shown !== id) return;
      var a = new Uint8Array(b);
      if (s.len && Math.abs(a.length / FPS - s.len) > 4) return;      /* measured from an older master */
      pulse = a;
      data(a, a.length);
    }).catch(function () {});
    sleeve(s);
    words(s);
    caption(s);
    wakeUp(5000);
  }
  function data(a, n) {
    var h = Math.ceil(n / W), px = new Uint8Array(W * h * 2);
    for (var i = 0; i < n; i++) { px[i * 2] = (a[i] & 15) * 17; px[i * 2 + 1] = (a[i] >> 4) * 17; }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex.pulse);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, W, h, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, px);
    U.v.texel = [1 / W, 1 / h];
    U.v.len = n - 1;
  }
  function picture(unit, t, src) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
  }
  function sleeve(s) {
    U.v.hasArt = 0;
    if (!s.art) return;
    var im = new Image(), c = el("canvas");
    if (/^https?:/.test(s.art) && s.art.indexOf(location.origin) !== 0) im.crossOrigin = "anonymous";
    im.onload = function () {
      if (shown !== s.id || !gl) return;
      c.width = c.height = 512;
      var k = Math.max(512 / im.width, 512 / im.height);
      c.getContext("2d").drawImage(im, (512 - im.width * k) / 2, (512 - im.height * k) / 2, im.width * k, im.height * k);
      try { picture(0, tex.art, c); U.v.hasArt = 1; } catch (e) {}      /* somebody else's picture, and they said no */
    };
    im.src = /^(https?:|\/)/.test(s.art) ? s.art : "/" + s.art;
  }
  function words(s) {
    var draw = function () {
      if (shown !== s.id || !gl) return;
      var c = el("canvas"), g = c.getContext("2d"), t = s.title + " \u2022 " + (s.artist || "Club Copy") + " \u2022 ";
      c.width = 2048; c.height = 128;
      g.fillStyle = "#000"; g.fillRect(0, 0, 2048, 128);
      g.fillStyle = "#fff"; g.font = "120px ChicagoFLF, sans-serif"; g.textBaseline = "middle";
      var w = g.measureText(t).width, n = Math.max(1, Math.round(2048 / w));
      g.setTransform(2048 / (w * n), 0, 0, 1, 0, 0);
      for (var i = 0; i < n; i++) g.fillText(t, i * w, 68);
      picture(2, tex.type, c);
    };
    if (document.fonts && document.fonts.load) document.fonts.load("120px ChicagoFLF").then(draw, draw); else draw();
  }

  /* ---- The screen ---- */
  function setup() {
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return false;
    var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var p = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    U = { v: { texel: [1, 1], len: 1, hasArt: 0 }, at: {} };
    ["res", "pos", "t", "turn", "kick", "low", "high", "mixv", "seed", "len", "scene", "paper", "ink", "art", "pulse", "type", "texel", "hasArt", "rows", "bar_"].forEach(function (n) { U.at[n] = gl.getUniformLocation(prog, n); });
    ["art", "pulse", "type"].forEach(function (n, i) {
      tex[n] = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex[n]);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, n === "pulse" ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, n === "pulse" ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 1, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array([0]));
      gl.uniform1i(U.at[n], i);
    });
    return true;
  }
  function paint(w, h) {
    var v = U.v, a = U.at, c = INKS[ink].map(rgb), land = w / h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(a.res, w, h);
    gl.uniform1f(a.pos, clock);
    gl.uniform1f(a.t, last / 1000 % 3600);
    gl.uniform1f(a.turn, turn);
    gl.uniform1f(a.kick, kick);
    gl.uniform1f(a.low, avg);
    gl.uniform1f(a.high, hat);
    gl.uniform1f(a.mixv, mix);
    gl.uniform1f(a.seed, seed);
    gl.uniform1f(a.len, v.len);
    gl.uniform2f(a.scene, scene, next);
    gl.uniform3fv(a.paper, c[0]);
    gl.uniform3fv(a.ink, c[1]);
    gl.uniform2fv(a.texel, v.texel);
    gl.uniform1f(a.hasArt, v.hasArt);
    gl.uniform1f(a.rows, land > 1 ? 7 : 11);
    gl.uniform1f(a.bar_, bar());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /* Seconds in a bar, fast tunes in half time. */
  function bar() { var g = now && grid[now.id], t = g && g.beat && g.beat[0]; return t ? 240 / (t > 130 ? t / 2 : t) : 2.4; }
  function look(sec) {                            /* the kick is what jumps up out of the bass */
    if (!pulse) return [0.35, 0.2];
    var i = Math.max(0, Math.min(pulse.length - 1, Math.floor(sec * FPS)));
    return [(pulse[i] & 15) / 15, (pulse[i] >> 4) / 15];
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    var dt = Math.min(0.1, (ts - last) / 1000 || 0);
    last = ts;
    now = source();
    if (now) {
      if (now.id !== shown) { meet(now); clock = now.pos; }
      /* The player's clock comes in steps. Run our own and lean it over. */
      if (now.on) clock += dt * now.rate;
      var off = now.pos - clock;
      clock = Math.abs(off) > 0.12 ? now.pos : clock + off * 0.08;
    }
    var on = now && now.on, a = on ? look(clock) : [0, 0], g = now && grid[now.id];
    avg += (a[0] - avg) * Math.min(1, dt * 2.5);
    var hit = Math.max(0, Math.min(1, (a[0] - avg) * 2.6));
    kick = calm.matches ? 0 : Math.max(hit, kick - dt * 5);
    hat = calm.matches ? 0 : Math.max(a[1], hat - dt * 7);
    /* Turn is counted in beats where there is a grid, so moves land with it.
       Fast tunes count in half time, which is how you would dance to them. */
    turn += dt * (on ? (g && g.beat ? g.beat[0] / (g.beat[0] > 130 ? 120 : 60) * now.rate : 1.5) : 0.25) * (calm.matches ? 0.25 : 1);
    since += dt;
    if (mix > 0) { mix += dt / 1.6; if (mix >= 1) { scene = next; mix = 0; since = 0; } }
    else if (!hold && since > 10 * bar()) go(1, true);
    var r = Math.min(2, window.devicePixelRatio || 1), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r);
    /* One dot of the dither is one pixel here, and the browser blows it up. */
    var dot = Math.max(2, Math.round(Math.min(w, h) / 300)), cw = Math.ceil(w / dot), ch = Math.ceil(h / dot);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw; canvas.height = ch;
      canvas.style.width = cw * dot / r + "px";
      canvas.style.height = ch * dot / r + "px";
    }
    paint(cw, ch);
    if (now) say(now);
  }
  function go(by, own) {
    if (mix > 0) { scene = next; mix = 0; }
    next = (scene + by + SCENES.length) % SCENES.length;
    mix = 0.001;
    if (!own) { hold = true; tools.scene.textContent = "Scene: " + SCENES[next]; } else tools.scene.textContent = "Scene: " + SCENES[next];
  }

  /* ---- The bit you can press ---- */
  var tools = {};
  function key(name, label, fn) { var b = el("button", "vis-key", label); b.type = "button"; b.addEventListener("click", function (e) { e.stopPropagation(); fn(); }); tools[name] = b; return b; }
  function caption(s) {
    tools.title.textContent = s.title;
    tools.by.textContent = s.artist || "";
    titled = s.id;
    var rel = s.release && s.release !== "mixes" && grid.releases && grid.releases[s.release];
    tools.buy.hidden = !rel;
    if (rel) tools.buy.href = rel;
  }
  function say(s) { var w = s.on ? "Pause" : "Play"; if (tools.play.textContent !== w) tools.play.textContent = w; var d = !!s.decks; if (tools.play.hidden !== d) tools.play.hidden = tools.skip.hidden = d; }
  function wakeUp(ms) {
    if (!box) return;
    box.classList.add("is-awake");
    clearTimeout(idle);
    idle = setTimeout(function () { if (box && !box.querySelector(".vis-bar:focus-within, .vis-bar:hover")) box.classList.remove("is-awake"); }, ms || 2600);
  }
  /* A poster of this moment, the shape a phone story wants. */
  function photo() {
    var w = 1080, h = 1920, foot = 250, s = now || { title: "Club Copy", artist: "" }, c = el("canvas"), g = c.getContext("2d");
    canvas.width = w / 5; canvas.height = (h - foot) / 5;
    paint(canvas.width, canvas.height);
    c.width = w; c.height = h;
    g.fillStyle = INKS[ink][0]; g.fillRect(0, 0, w, h);
    g.imageSmoothingEnabled = false;
    g.drawImage(canvas, 0, 0, w, h - foot);
    g.fillStyle = INKS[ink][1]; g.fillRect(0, h - foot, w, 5);
    var line = function (t, size, y) { g.font = size + "px ChicagoFLF, sans-serif"; while (g.measureText(t).width > w - 120 && size > 24) { size -= 2; g.font = size + "px ChicagoFLF, sans-serif"; } g.fillText(t, 60, y); };
    line(s.title, 74, h - foot + 105);
    line((s.artist ? s.artist + ", " : "") + "clubcopy.ca", 38, h - foot + 180);
    c.toBlob(function (b) {
      if (!b) return;
      var name = "club-copy-" + s.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".png";
      var f = null;
      try { f = new File([b], name, { type: "image/png" }); } catch (e) {}
      if (f && window.matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(function () {}); return; }
      var a = el("a"); a.href = URL.createObjectURL(b); a.download = name; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }, "image/png");
  }
  function full() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen().catch(function () {});
  }

  function open(o) {
    if (box) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    o = o || {};
    saver = !!o.saver;
    back = document.activeElement;
    box = el("div", "vis");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Visuals");
    box.tabIndex = -1;
    canvas = el("canvas");
    canvas.setAttribute("aria-hidden", "true");
    var b = el("div", "vis-bar"), w = el("div", "vis-words"), k = el("div", "vis-keys");
    tools.title = el("b"); tools.by = el("span");
    w.append(tools.title, tools.by);
    tools.buy = el("a", "vis-key", "Buy it"); tools.buy.hidden = true;
    tools.buy.addEventListener("click", function (e) { e.preventDefault(); var u = tools.buy.getAttribute("href"); close(); window.ClubCopy.go(u); });
    k.append(key("play", "Play", function () { VCRPlayer.toggle(); }), key("skip", "Next", function () { VCRPlayer.next(); }), tools.buy,
      key("scene", "Scene: " + SCENES[scene], function () { go(1); }), key("ink", "Colour", function () { ink = (ink + 1) % INKS.length; }), key("photo", "Poster", photo));
    if (box.requestFullscreen) k.append(key("full", "Full screen", full));
    k.append(key("close", "Close", close));
    b.append(w, k);
    box.append(canvas, b);
    document.body.append(box);
    document.documentElement.classList.add("vis-on");
    try { if (!setup()) throw new Error("no webgl"); } catch (e) {
      close();
      if (window.console) console.warn("Visuals:", e.message);
      if (!o.saver && window.VCRPlayer) VCRPlayer.notify("This browser cannot draw the Visuals.");
      return;
    }
    seed = Math.random() * 90;
    if (o.scene != null) { scene = o.scene; hold = true; } else { scene = Math.floor(Math.random() * SCENES.length); hold = false; }
    if (o.ink != null) ink = o.ink; else ink = document.documentElement.getAttribute("data-theme") === "night" ? 1 : 0;
    tools.scene.textContent = "Scene: " + SCENES[scene];
    shown = ""; mix = since = turn = kick = avg = hat = 0;
    if (!source()) { tools.title.textContent = "Nothing is on"; tools.by.textContent = "Press Play, or close this and pick a record"; tools.skip.hidden = true; }
    box.addEventListener("pointermove", function (e) { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) { if (saver) close(); else wakeUp(); } });
    box.addEventListener("pointerdown", function () { if (saver) close(); else wakeUp(); });
    canvas.addEventListener("dblclick", function () { if (box && box.requestFullscreen) full(); });
    canvas.addEventListener("webglcontextlost", close);
    if (!saver) { box.focus({ preventScroll: true }); wakeUp(4000); }
    last = performance.now();
    raf = requestAnimationFrame(frame);
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (l) { if (box) wake = l; else l.release(); }, function () {});
  }
  function close() {
    if (!box) return;
    cancelAnimationFrame(raf);
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    if (wake) { wake.release().catch(function () {}); wake = null; }
    var x = gl && gl.getExtension("WEBGL_lose_context");
    canvas.removeEventListener("webglcontextlost", close);
    if (x) x.loseContext();
    gl = null;
    box.remove();
    box = null;
    document.documentElement.classList.remove("vis-on");
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  document.addEventListener("keydown", function (e) {
    if (!box) return;
    if (saver) { close(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    wakeUp();
    var hit = true;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") go(e.key === "ArrowRight" ? 1 : -1);
    else if (e.key === " " && !e.target.closest(".vis-key")) { if (now && !now.decks) VCRPlayer.toggle(); }
    else if (e.key === "Tab") {                    /* stay inside */
      var f = Array.prototype.filter.call(box.querySelectorAll(".vis-key"), function (x) { return !x.hidden; }), i = f.indexOf(document.activeElement);
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    } else hit = false;
    if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  fetch("/data/dj.json").then(function (r) { return r.json(); }).then(function (d) { var r = grid.releases; grid = d; grid.releases = r; }).catch(function () {});
  if (window.VCRPlayer) VCRPlayer.catalog().then(function (c) { grid.releases = {}; c.releases.forEach(function (r) { if (r.page) grid.releases[r.id] = r.page; }); if (now && box) caption(now); }).catch(function () {});
  window.CCVisuals = { open: open, close: close, isOpen: function () { return !!box; }, _look: function () { return { clock: clock, kick: kick, pulse: !!pulse, scene: scene, art: U.v && U.v.hasArt }; } };
})();
