/* The press. Pictures marked data-press are printed here in two inks: the
   volume's colour and black, each on its own halftone screen, a hair out of
   register. The photograph shows through under the pointer, and the dots swell
   with the kick of whatever the site is playing (data/pulse, by the clock).
   Without WebGL the plain duotone in the stylesheet stays. */
(function () {
  "use strict";
  var shots = [], list = document.querySelectorAll("img[data-press]");
  if (!list.length || !window.IntersectionObserver || !window.ResizeObserver) return;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var board = document.createElement("canvas"), gl = board.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return;

  var VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  var FRAG = [
    "precision highp float;",
    "uniform sampler2D art;uniform vec2 res,span,at,eye;uniform vec3 ink;uniform float cell,slip,lens,kick,roll,lo,hi;",
    "float tone(vec2 q){vec3 c=texture2D(art,at+q/res*span).rgb;return clamp((dot(c,vec3(.3,.59,.11))-lo)/(hi-lo),0.,1.);}",
    /* A dot screen: 0 at the middle of a dot, 1 in the gap between four. */
    "float dots(vec2 q,float a,float c){float s=sin(a),k=cos(a);q=vec2(k*q.x-s*q.y,s*q.x+k*q.y)*3.14159/c;return .5-.5*cos(q.x)*cos(q.y);}",
    "void main(){",
    "vec2 q=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);",
    "float soft=.9/cell+.04;",
    "vec2 off=vec2(slip,-slip*.6);",
    "float a=1.-tone(q+off),b=1.-tone(q);",
    "float one=clamp(a*1.55+.16+kick*.22,0.,1.),two=clamp((b-.38)*1.9,0.,1.);",
    "float d1=dots(q+off,.26,cell),d2=dots(q,.785,cell);",
    "float p1=one>.985?1.:smoothstep(d1-soft,d1+soft,one),p2=two>.985?1.:smoothstep(d2-soft,d2+soft,two);",
    "if(one<.02)p1=0.;if(two<.02)p2=0.;",
    "vec3 c=mix(vec3(1.),ink,p1);c=mix(c,vec3(.067),p2);",
    /* The loupe: the photograph, let in through the same dots. */
    "float r=1.-distance(q,eye)/max(lens,1.);",
    "float w=step(dots(q,.785,cell),clamp(r*2.4,0.,1.))*step(.001,r);",
    "c=mix(c,texture2D(art,at+q/res*span).rgb,w);",
    /* The lamp passes once, and the print is there behind it. */
    "float y=q.y/res.y,g=roll*1.25-.1;",
    "c=mix(c,ink,step(g,y));",
    "c=mix(c,vec3(1.),smoothstep(.1,0.,abs(y-g))*step(roll,.999));",
    "gl_FragColor=vec4(c,1.);}"
  ].join("\n");
  function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var prog = gl.createProgram(), U = {};
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, "p");
  gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
  ["art", "res", "span", "at", "eye", "ink", "cell", "slip", "lens", "kick", "roll", "lo", "hi"].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
  var dead = false;
  board.addEventListener("webglcontextlost", function () {
    dead = true;
    shots.forEach(function (s) { s.canvas.remove(); s.host.classList.remove("is-pressed"); });
  });

  function rgb(v) {
    var m = String(v).trim().match(/^#([0-9a-f]{6})$/i), n = m ? parseInt(m[1], 16) : 0xff3b2f;
    return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  /* Where this picture's darks and lights sit, so a night shot still prints. */
  function levels(img) {
    var c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = 64; c.height = 48;
    x.drawImage(img, 0, 0, 64, 48);
    var d = x.getImageData(0, 0, 64, 48).data, v = [];
    for (var i = 0; i < d.length; i += 4) v.push((d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255);
    v.sort(function (a, b) { return a - b; });
    var lo = v[Math.floor(v.length * 0.04)], hi = v[Math.floor(v.length * 0.93)];
    return hi - lo < 0.12 ? [Math.max(0, lo - 0.1), Math.min(1, hi + 0.1)] : [lo, hi];
  }

  function Shot(img) {
    var host = img.parentNode, canvas = document.createElement("canvas"), s = this;
    s.img = img; s.host = host; s.canvas = canvas; s.pen = canvas.getContext("2d");
    s.roll = still ? 1 : 0; s.eye = [0, 0]; s.lens = 0; s.want = 0; s.seen = false; s.dirty = true;
    canvas.className = "press"; canvas.setAttribute("aria-hidden", "true");
    s.ink = rgb(getComputedStyle(host).getPropertyValue(img.getAttribute("data-press")));
    var lv = levels(img);
    s.lo = lv[0]; s.hi = lv[1];
    s.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, s.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    /* Half the picture is plenty under a dot screen, and costs a quarter. */
    var w = Math.min(img.naturalWidth, 1000), h = Math.round(w * img.naturalHeight / img.naturalWidth), c = document.createElement("canvas");
    c.width = w; c.height = h;
    c.getContext("2d").drawImage(img, 0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
    img.after(canvas);
    s.fit();
    host.classList.add("is-pressed");
    new ResizeObserver(function () { s.fit(); wake(); }).observe(img);
    new IntersectionObserver(function (e) { s.seen = e[e.length - 1].isIntersecting; if (s.seen) { s.dirty = true; wake(); } }).observe(canvas);
    var zone = host.closest("a, figure") || host;
    function move(e) {
      var b = canvas.getBoundingClientRect(), t = e.touches ? e.touches[0] : e;
      s.eye = [(t.clientX - b.left) / b.width, (t.clientY - b.top) / b.height];
      s.want = 1; wake();
    }
    function leave() { s.want = 0; wake(); }
    zone.addEventListener("pointermove", move);
    zone.addEventListener("pointerleave", leave);
    zone.addEventListener("touchmove", move, { passive: true });
    zone.addEventListener("touchend", leave);
  }
  Shot.prototype.fit = function () {
    var i = this.img, c = this.canvas, d = Math.min(2, window.devicePixelRatio || 1);
    var w = i.clientWidth, h = i.clientHeight;
    if (!w || !h) return;
    c.style.left = i.offsetLeft + i.clientLeft + "px"; c.style.top = i.offsetTop + i.clientTop + "px";
    c.style.width = w + "px"; c.style.height = h + "px";
    c.width = Math.round(w * d); c.height = Math.round(h * d);
    this.d = d; this.dirty = true;
  };
  Shot.prototype.draw = function () {
    var c = this.canvas, w = c.width, h = c.height, i = this.img, css = w / this.d;
    if (!w || !h) return;
    if (board.width < w) board.width = w;
    if (board.height < h) board.height = h;
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    /* object-fit: cover, at the picture's own focus. */
    var k = Math.max(w / i.naturalWidth, h / i.naturalHeight), span = [w / (i.naturalWidth * k), h / (i.naturalHeight * k)];
    var f = getComputedStyle(i).objectPosition.split(" ").map(function (v) { return (parseFloat(v) || 0) / 100; });
    gl.uniform2f(U.res, w, h);
    gl.uniform2f(U.span, span[0], span[1]);
    gl.uniform2f(U.at, (1 - span[0]) * f[0], (1 - span[1]) * f[1]);
    gl.uniform2f(U.eye, this.eye[0] * w, this.eye[1] * h);
    gl.uniform3fv(U.ink, this.ink);
    var cell = Math.max(3.2, Math.min(5.5, css / 135)) * this.d;
    gl.uniform1f(U.cell, cell);
    gl.uniform1f(U.slip, (1.4 + kick * 5) * this.d * Math.min(1, css / 420));
    gl.uniform1f(U.lens, this.lens * Math.max(70, Math.min(230, css * 0.3)) * this.d);
    gl.uniform1f(U.kick, kick);
    gl.uniform1f(U.roll, this.roll);
    gl.uniform1f(U.lo, this.lo);
    gl.uniform1f(U.hi, this.hi);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.pen.drawImage(board, 0, board.height - h, w, h, 0, 0, w, h);
  };

  /* The music: the kick of the track that is on, read by its clock. */
  var kick = 0, pulse = null, asked = "";
  function beat() {
    var P = window.VCRPlayer, st = null;
    if (still || cost > 22) return 0;      /* too slow a machine to keep time */
    try { st = P && P.getState && P.getState(); } catch (e) {}
    if (!st || !st.playing || !st.track) return 0;
    var id = st.track.id;
    if (id !== asked) {
      asked = id; pulse = null;
      fetch("/data/pulse/" + encodeURIComponent(id) + ".bin").then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (b) { if (b && asked === id) pulse = new Uint8Array(b); }).catch(function () {});
    }
    /* A mix has no pulse file. It holds still rather than make one up. */
    if (!pulse) return 0;
    var i = Math.floor((st.currentTime || 0) * 30), low = (pulse[i] & 15) / 15, was = (pulse[Math.max(0, i - 2)] & 15) / 15;
    return Math.max(0, Math.min(1, (low - was) * 1.8 + low * 0.25));
  }

  var raf = 0, last = 0, cost = 0;
  function playing() { try { return !still && cost <= 22 && VCRPlayer.getState().playing; } catch (e) { return false; } }
  function wake() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
  function frame(ts) {
    raf = 0;
    if (dead) return;
    if (ts - last < 30) return wake();
    var dt = Math.min(0.1, (ts - last) / 1000 || 0.03), on = playing(), b = beat(), busy = false, was = kick;
    last = ts;
    var from = performance.now(), drew = false;
    kick = Math.max(b, kick * Math.pow(0.02, dt));
    if (kick < 0.01) kick = 0;
    var moved = kick !== was;
    shots.forEach(function (s) {
      if (!s.seen) return;
      var go = s.dirty || moved || s.want || s.lens > 0.01;
      if (s.roll < 1) { s.roll = Math.min(1, s.roll + dt / 1.1); go = true; }
      s.lens += (s.want - s.lens) * (still ? 1 : Math.min(1, dt * 9));
      if (!s.want && s.lens < 0.01) s.lens = 0;
      s.dirty = false;
      if (go) { drew = true; s.draw(); busy = busy || s.roll < 1 || s.lens > 0 && s.lens < 0.995 || s.want !== 0 && s.lens < 0.995; }
    });
    if (drew) cost += (performance.now() - from - cost) * 0.15;
    if (busy || kick || on && shots.some(function (s) { return s.seen; })) wake();
  }
  window.addEventListener("vcr:player", wake);
  document.addEventListener("visibilitychange", wake);

  Array.prototype.forEach.call(list, function (img) {
    function go() { try { shots.push(new Shot(img)); wake(); } catch (e) { /* the duotone stays */ } }
    if (img.complete && img.naturalWidth) go();
    else img.addEventListener("load", go, { once: true });
  });
})();
