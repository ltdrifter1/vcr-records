/* Boardroom 3D — third-person chase view in the Tony Hawk's Pro Skater 2 vein.
   Low-poly, vertex-lit, hand-painted textures. No PBR. The skater stays big in
   frame, kickers read as wood, rails throw sparks, and the light follows the run
   so the street doesn't go flat once you leave the start. */
(function (root) {
  "use strict";

  var THREE_SRC = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js";
  var S = 0.04; /* world units per game pixel */
  var ROAD_W = 7.4;
  var SEG = 14;
  var LOOK = 72;
  var BACK = 3.65;
  var CAM_H = 1.58;
  var FOV = 64;

  var loading = null;
  var ready = false;

  function loadThree() {
    if (root.THREE) {
      ready = true;
      return Promise.resolve(root.THREE);
    }
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = THREE_SRC;
      s.async = true;
      s.onload = function () {
        ready = !!root.THREE;
        if (ready) resolve(root.THREE);
        else reject(new Error("THREE missing"));
      };
      s.onerror = function () { reject(new Error("THREE failed to load")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  function hex(n) {
    return typeof n === "number" ? n : parseInt(String(n).replace("#", ""), 16);
  }

  function paint(w, h, draw) {
    var c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h);
    return c;
  }

  function noise(g, w, h, n, a, b) {
    var i, x, y, t;
    for (i = 0; i < n; i++) {
      x = (Math.random() * w) | 0;
      y = (Math.random() * h) | 0;
      t = Math.random();
      g.fillStyle = t > 0.5 ? a : b;
      g.fillRect(x, y, t > 0.82 ? 2 : 1, 1);
    }
  }

  function tileBox(THREE, w, h, d, tile) {
    var geo = new THREE.BoxGeometry(w, h, d);
    var pos = geo.attributes.position;
    var nrm = geo.attributes.normal;
    var uv = geo.attributes.uv;
    var i, nx, ny, u, v;
    for (i = 0; i < pos.count; i++) {
      nx = Math.abs(nrm.getX(i));
      ny = Math.abs(nrm.getY(i));
      if (nx > 0.5) {
        u = pos.getZ(i) / tile;
        v = pos.getY(i) / tile;
      } else if (ny > 0.5) {
        u = pos.getX(i) / tile;
        v = pos.getZ(i) / tile;
      } else {
        u = pos.getX(i) / tile;
        v = pos.getY(i) / tile;
      }
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
    return geo;
  }

  /* Unit kicker: width 1, length 1, lip height 1, quadratic like the collision. */
  function kickerGeo(THREE) {
    var n = 6;
    var positions = [];
    var uvs = [];
    function push(x, y, z, u, v) {
      positions.push(x, y, z);
      uvs.push(u, v);
    }
    function tri(a, b, c) {
      push(a[0], a[1], a[2], a[3], a[4]);
      push(b[0], b[1], b[2], b[3], b[4]);
      push(c[0], c[1], c[2], c[3], c[4]);
    }
    function yAt(t) { return t * t; }
    var i, t0, t1, y0, y1, z0, z1;
    for (i = 0; i < n; i++) {
      t0 = i / n;
      t1 = (i + 1) / n;
      y0 = yAt(t0);
      y1 = yAt(t1);
      z0 = t0;
      z1 = t1;
      tri([-0.5, y0, z0, 0, t0 * 4], [0.5, y0, z0, 1, t0 * 4], [0.5, y1, z1, 1, t1 * 4]);
      tri([-0.5, y0, z0, 0, t0 * 4], [0.5, y1, z1, 1, t1 * 4], [-0.5, y1, z1, 0, t1 * 4]);
      tri([-0.5, 0, z0, 0, 0], [-0.5, y1, z1, 1, y1], [-0.5, y0, z0, 0, y0]);
      tri([-0.5, 0, z0, 0, 0], [-0.5, 0, z1, 1, 0], [-0.5, y1, z1, 1, y1]);
      tri([0.5, 0, z0, 0, 0], [0.5, y0, z0, 0, y0], [0.5, y1, z1, 1, y1]);
      tri([0.5, 0, z0, 0, 0], [0.5, y1, z1, 1, y1], [0.5, 0, z1, 1, 0]);
    }
    tri([-0.5, 0, 1, 0, 0], [0.5, 0, 1, 1, 0], [0.5, 1, 1, 1, 1]);
    tri([-0.5, 0, 1, 0, 0], [0.5, 1, 1, 1, 1], [-0.5, 1, 1, 0, 1]);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  function World3D(canvas) {
    this.canvas = canvas;
    this.ok = false;
    this.world = "skate";
    this.time = 0;
    this._now = 0;
    this._pools = {};
    this._geos = {};
    this._free = [];
    this._letters = {};
    this._deckKey = "";
    this.chunkStart = -1;
    this._init();
  }

  World3D.prototype._init = function () {
    var self = this;
    loadThree().then(function (THREE) {
      self.THREE = THREE;
      try {
        self.renderer = new THREE.WebGLRenderer({
          canvas: self.canvas,
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
          failIfMajorPerformanceCaveat: false,
        });
      } catch (err) {
        try {
          self.renderer = new THREE.WebGLRenderer({ canvas: self.canvas, antialias: false, alpha: false });
        } catch (err2) {
          self.ok = false;
          return;
        }
      }
      if (!self.renderer || !self.renderer.getContext()) {
        self.ok = false;
        return;
      }
      self.renderer.setClearColor(0xc5d6f2, 1);
      self.renderer.toneMapping = THREE.NoToneMapping;
      if (THREE.SRGBColorSpace) self.renderer.outputColorSpace = THREE.SRGBColorSpace;
      self.scene = new THREE.Scene();
      self.scene.fog = new THREE.Fog(0xc5d6f2, 42, 108);
      self.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.12, 190);
      self.camera.position.set(0, CAM_H, -BACK);

      self._makeTextures();
      var skyMat = new THREE.MeshBasicMaterial({
        map: self.tex.skySkate,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      });
      self.skyDome = new THREE.Mesh(new THREE.SphereGeometry(150, 28, 16), skyMat);
      self.skyDome.frustumCulled = false;
      self.skyDome.renderOrder = -1;
      self.scene.add(self.skyDome);

      self.hemi = new THREE.HemisphereLight(0x9ec2ff, 0x6a5344, 0.62);
      self.scene.add(self.hemi);
      self.sun = new THREE.DirectionalLight(0xfff3d4, 0.92);
      self.sun.position.set(-10, 18, -12);
      self.scene.add(self.sun);
      self.scene.add(self.sun.target);
      self.fill = new THREE.DirectionalLight(0x8eadd4, 0.28);
      self.fill.position.set(12, 8, -8);
      self.scene.add(self.fill);
      self.scene.add(self.fill.target);

      self.root = new THREE.Group();
      self.scene.add(self.root);
      self.track = new THREE.Group();
      self.root.add(self.track);
      self.props = new THREE.Group();
      self.root.add(self.props);

      self._makeGeos();
      self._makeMaterials();
      self.riderG = self._makeRider();
      self.root.add(self.riderG);

      var shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 18), self.m.shadow);
      shadow.rotation.x = -Math.PI / 2;
      shadow.renderOrder = 2;
      self.shadow = shadow;
      self.root.add(shadow);

      self.sparks = [];
      var si;
      for (si = 0; si < 16; si++) {
        var spark = new THREE.Mesh(self.g.spark, self.m.spark);
        spark.visible = false;
        spark.frustumCulled = false;
        self.sparks.push(spark);
        self.root.add(spark);
      }

      self.ok = true;
      self.resize();
      self.setWorld("skate");
    }).catch(function () {
      self.ok = false;
    });
  };

  World3D.prototype._tex = function (canvas, repeat) {
    var THREE = this.THREE;
    var t = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };

  World3D.prototype._makeTextures = function () {
    var self = this;
    function T(w, h, draw, repeat) { return self._tex(paint(w, h, draw), repeat); }

    var asphalt = T(128, 128, function (g, w, h) {
      g.fillStyle = "#4a5058";
      g.fillRect(0, 0, w, h);
      noise(g, w, h, 900, "#6a717a", "#2e333a");
      g.strokeStyle = "rgba(20,20,24,0.55)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(8, 20);
      g.lineTo(40, 48);
      g.lineTo(36, 90);
      g.stroke();
      g.fillStyle = "rgba(0,0,0,0.18)";
      g.fillRect(0, 52, w, 22);
    }, true);

    var concrete = T(128, 128, function (g, w, h) {
      g.fillStyle = "#c8c2b2";
      g.fillRect(0, 0, w, h);
      noise(g, w, h, 500, "#ddd6c6", "#9e9788");
      g.strokeStyle = "#8d8778";
      g.lineWidth = 2;
      g.strokeRect(2, 2, w - 4, h - 4);
      g.beginPath();
      g.moveTo(w / 2, 2);
      g.lineTo(w / 2, h - 2);
      g.moveTo(2, h / 2);
      g.lineTo(w - 2, h / 2);
      g.stroke();
    }, true);

    var wood = T(128, 64, function (g, w, h) {
      var y, shade;
      g.fillStyle = "#6b3e1c";
      g.fillRect(0, 0, w, h);
      for (y = 0; y < h; y += 8) {
        shade = 180 + ((y * 17) % 40);
        g.fillStyle = "rgb(" + (shade + 20) + "," + (shade - 30) + "," + (shade - 90) + ")";
        g.fillRect(0, y, w, 7);
        g.fillStyle = "rgba(70,40,16,0.35)";
        g.fillRect(0, y + 6, w, 2);
        if ((y / 8) % 3 === 0) {
          g.fillStyle = "rgba(90,50,20,0.45)";
          g.beginPath();
          g.ellipse(30 + (y % 50), y + 3, 4, 2.2, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    }, true);

    var brick = T(128, 128, function (g, w, h) {
      g.fillStyle = "#d9c2a4";
      g.fillRect(0, 0, w, h);
      var y, x, off, lit;
      for (y = 0; y < h; y += 12) {
        off = (y / 12) % 2 ? 16 : 0;
        for (x = -32; x < w; x += 32) {
          lit = 150 + ((x * 3 + y * 5) % 50);
          g.fillStyle = "rgb(" + (lit + 30) + "," + (lit - 40) + "," + (lit - 70) + ")";
          g.fillRect(x + off, y, 30, 10);
        }
      }
      g.fillStyle = "#1c2c4e";
      for (y = 22; y < h - 8; y += 40) {
        for (x = 14; x < w - 8; x += 36) {
          g.fillStyle = ((x + y) % 5 === 0) ? "#f3e2a2" : "#24365e";
          g.fillRect(x, y, 14, 18);
          g.fillStyle = "rgba(255,255,255,0.35)";
          g.fillRect(x, y, 5, 7);
        }
      }
    }, true);

    var warehouse = T(128, 128, function (g, w, h) {
      g.fillStyle = "#b7b2a6";
      g.fillRect(0, 0, w, h);
      noise(g, w, h, 350, "#d5d0c4", "#8d887c");
      g.strokeStyle = "#8a8478";
      g.lineWidth = 3;
      var y;
      for (y = 16; y < h; y += 28) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      g.fillStyle = "#5c584e";
      g.fillRect(36, 28, 56, 78);
      g.fillStyle = "#3e3c36";
      for (y = 32; y < 100; y += 8) g.fillRect(40, y, 48, 3);
      g.fillStyle = "#f0c14e";
      g.fillRect(88, 18, 22, 14);
    }, true);

    var graff = T(128, 128, function (g, w, h) {
      g.fillStyle = "#d9c2a4";
      g.fillRect(0, 0, w, h);
      var y, x, off;
      for (y = 0; y < h; y += 12) {
        off = (y / 12) % 2 ? 16 : 0;
        for (x = -32; x < w; x += 32) {
          g.fillStyle = ((x + y) % 2) ? "#a84838" : "#8e3b32";
          g.fillRect(x + off, y, 30, 10);
        }
      }
      g.fillStyle = "#16141c";
      g.fillRect(6, 22, 116, 90);
      g.textAlign = "left";
      g.lineJoin = "round";
      function tag(text, x, y, size, fill) {
        g.font = "700 " + size + "px Arial Black, Arial, sans-serif";
        g.lineWidth = 7;
        g.strokeStyle = "#0c0a10";
        g.strokeText(text, x, y);
        g.lineWidth = 3;
        g.strokeStyle = "#fff6d0";
        g.strokeText(text, x, y);
        g.fillStyle = fill;
        g.fillText(text, x, y);
      }
      tag("VCR", 12, 68, 36, "#ffe14a");
      tag("SK8", 18, 100, 22, "#ff2f8b");
    }, true);

    var metal = T(64, 64, function (g, w, h) {
      var grd = g.createLinearGradient(0, 0, w, 0);
      grd.addColorStop(0, "#8e949e");
      grd.addColorStop(0.35, "#f2f4f8");
      grd.addColorStop(0.5, "#b4bac4");
      grd.addColorStop(1, "#6e747e");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(10, 0, 4, h);
    }, true);

    var snow = T(128, 128, function (g, w, h) {
      g.fillStyle = "#f4f7fb";
      g.fillRect(0, 0, w, h);
      noise(g, w, h, 400, "#ffffff", "#d5deea");
      g.fillStyle = "rgba(190,210,230,0.35)";
      g.fillRect(0, 40, w, 8);
      g.fillRect(0, 90, w, 6);
    }, true);

    var water = T(128, 64, function (g, w, h) {
      var grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, "#1f7f92");
      grd.addColorStop(0.5, "#39b4c4");
      grd.addColorStop(1, "#0e5c6c");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "rgba(255,255,255,0.55)";
      var y;
      for (y = 6; y < h; y += 14) g.fillRect(0, y, w, 2);
      g.fillStyle = "rgba(255,255,255,0.8)";
      g.fillRect(0, 28, 40, 3);
      g.fillRect(70, 44, 50, 3);
    }, true);

    var grass = T(64, 64, function (g, w, h) {
      g.fillStyle = "#3e7a3a";
      g.fillRect(0, 0, w, h);
      noise(g, w, h, 280, "#5ea054", "#2c5a2a");
    }, true);

    var hazard = T(64, 16, function (g, w, h) {
      var x;
      g.fillStyle = "#f2f2f2";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#e23b2f";
      for (x = -8; x < w; x += 16) g.fillRect(x, 0, 8, h);
    }, true);

    var chain = T(64, 64, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = "#1c2030";
      g.lineWidth = 2;
      var s = 8;
      var x, y;
      for (y = 0; y <= h; y += s) {
        for (x = 0; x <= w; x += s) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + s, y + s);
          g.moveTo(x + s, y);
          g.lineTo(x, y + s);
          g.stroke();
        }
      }
    }, true);

    var grip = T(32, 64, function (g, w, h) {
      g.fillStyle = "#1a1c20";
      g.fillRect(0, 0, w, h);
      noise(g, w, h, 180, "#2a2e34", "#0e0f12");
    }, true);

    var shadow = T(64, 64, function (g, w, h) {
      var grd = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
      grd.addColorStop(0, "rgba(0,0,0,0.55)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    }, false);

    var glow = T(64, 64, function (g, w, h) {
      var grd = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      grd.addColorStop(0, "rgba(255,225,74,0.95)");
      grd.addColorStop(0.45, "rgba(255,160,40,0.35)");
      grd.addColorStop(1, "rgba(255,160,40,0)");
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
    }, false);

    function sky(top, mid, horizon, drawExtra) {
      return T(512, 256, function (g, w, h) {
        var grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, top);
        grd.addColorStop(0.55, mid);
        grd.addColorStop(1, horizon);
        g.fillStyle = grd;
        g.fillRect(0, 0, w, h);
        if (drawExtra) drawExtra(g, w, h);
      }, false);
    }

    var skySkate = sky("#2a62d6", "#7eb6ff", "#c5d6f2", function (g, w, h) {
      g.fillStyle = "rgba(255,255,255,0.92)";
      function cloud(x, y, r) {
        g.beginPath();
        g.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2);
        g.ellipse(x + r, y + 4, r * 1.1, r * 0.7, 0, 0, Math.PI * 2);
        g.ellipse(x - r, y + 6, r, r * 0.65, 0, 0, Math.PI * 2);
        g.fill();
      }
      cloud(80, 70, 26);
      cloud(240, 48, 34);
      cloud(400, 86, 22);
      cloud(320, 110, 16);
    });

    var skySnow = sky("#7eafdf", "#d5e8f8", "#e7f1fa", function (g, w, h) {
      g.fillStyle = "#b7c9dc";
      g.beginPath();
      g.moveTo(0, h);
      g.lineTo(40, h * 0.62);
      g.lineTo(110, h * 0.78);
      g.lineTo(180, h * 0.5);
      g.lineTo(250, h * 0.74);
      g.lineTo(330, h * 0.46);
      g.lineTo(410, h * 0.7);
      g.lineTo(470, h * 0.55);
      g.lineTo(w, h * 0.72);
      g.lineTo(w, h);
      g.fill();
      g.fillStyle = "#f7fbff";
      g.beginPath();
      g.moveTo(150, h * 0.5);
      g.lineTo(180, h * 0.5);
      g.lineTo(165, h * 0.42);
      g.fill();
      g.beginPath();
      g.moveTo(300, h * 0.46);
      g.lineTo(340, h * 0.46);
      g.lineTo(320, h * 0.36);
      g.fill();
    });

    var skySurf = sky("#3a2a78", "#e25d78", "#f2b089", function (g, w, h) {
      g.fillStyle = "#ffe7a8";
      g.beginPath();
      g.arc(w * 0.72, h * 0.62, 28, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(255,231,168,0.35)";
      g.beginPath();
      g.arc(w * 0.72, h * 0.62, 48, 0, Math.PI * 2);
      g.fill();
    });

    this.tex = {
      asphalt: asphalt,
      concrete: concrete,
      wood: wood,
      brick: brick,
      warehouse: warehouse,
      graff: graff,
      metal: metal,
      snow: snow,
      water: water,
      grass: grass,
      hazard: hazard,
      chain: chain,
      grip: grip,
      shadow: shadow,
      glow: glow,
      skySkate: skySkate,
      skySnow: skySnow,
      skySurf: skySurf,
    };
  };

  World3D.prototype._lambert = function (color, map, extra) {
    var o = { color: color };
    if (map) o.map = map;
    if (extra) {
      var k;
      for (k in extra) if (extra.hasOwnProperty(k)) o[k] = extra[k];
    }
    return new this.THREE.MeshLambertMaterial(o);
  };

  World3D.prototype._makeMaterials = function () {
    var T = this.THREE;
    var lambert = this._lambert.bind(this);
    this.m = {
      asphalt: lambert(0xffffff, this.tex.asphalt),
      concrete: lambert(0xffffff, this.tex.concrete),
      wood: lambert(0xffffff, this.tex.wood),
      brick: lambert(0xffffff, this.tex.brick),
      warehouse: lambert(0xffffff, this.tex.warehouse),
      graff: lambert(0xffffff, this.tex.graff),
      metal: lambert(0xffffff, this.tex.metal),
      metalDark: lambert(0x3a3e46, null),
      coping: lambert(0xd5dbe4, this.tex.metal),
      snow: lambert(0xffffff, this.tex.snow),
      snowBank: lambert(0xe7eef6, this.tex.snow),
      packed: lambert(0xd5deea, this.tex.snow),
      water: lambert(0xffffff, this.tex.water),
      grass: lambert(0xffffff, this.tex.grass),
      hazard: lambert(0xffffff, this.tex.hazard),
      chain: new T.MeshBasicMaterial({
        map: this.tex.chain,
        transparent: true,
        alphaTest: 0.4,
        side: T.DoubleSide,
        color: 0xa8b0bc,
      }),
      yellow: lambert(0xffe14a, null),
      white: lambert(0xf4f1ea, null),
      grip: lambert(0xffffff, this.tex.grip),
      orange: lambert(0xff7a1a, null),
      red: lambert(0xd4282e, null),
      trash: lambert(0x8d97a6, null),
      rock: lambert(0x6a6e78, null),
      stump: lambert(0x7a4e28, null),
      pine: lambert(0x1f6b45, null),
      lamp: new T.MeshLambertMaterial({ color: 0xffe2a0, emissive: 0xffb84a, emissiveIntensity: 0.6 }),
      shadow: new T.MeshBasicMaterial({
        map: this.tex.shadow,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      spark: new T.MeshBasicMaterial({ color: 0xffe36a }),
      glow: new T.SpriteMaterial({ map: this.tex.glow, transparent: true, depthWrite: false }),
      buoy: lambert(0xfff4ea, this.tex.hazard),
      jelly: new T.MeshLambertMaterial({ color: 0xff8ad4, transparent: true, opacity: 0.88 }),
      fin: lambert(0x3a4554, null),
      gold: new T.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x8a5a10, emissiveIntensity: 0.35 }),
      pink: lambert(0xff2bd6, null),
    };
    this.m.woodRamp = this.m.wood.clone();
    this.m.woodRamp.side = T.DoubleSide;
    this.m.snowRamp = this.m.snow.clone();
    this.m.snowRamp.side = T.DoubleSide;
    this.m.waterRamp = this.m.water.clone();
    this.m.waterRamp.side = T.DoubleSide;
    this.deckMat = lambert(0xffffff, null);
    this.m.shirt = lambert(0xffd23f, null);
    this.m.pants = lambert(0x2f5fa8, null);
    this.m.skin = lambert(0xb8774a, null);
    this.m.hat = lambert(0xe03a3e, null);
    this.m.shoe = lambert(0xf7f4ee, null);
    this.m.wheel = lambert(0xf4f1ea, null);
    this.m.hair = lambert(0x1a1a1a, null);
  };

  World3D.prototype._makeGeos = function () {
    var T = this.THREE;
    var cyl = new T.CylinderGeometry(1, 1, 1, 7);
    var rail = new T.CylinderGeometry(0.055, 0.055, 1, 6);
    rail.rotateX(Math.PI / 2);
    var log = new T.CylinderGeometry(0.22, 0.22, 1, 7);
    log.rotateX(Math.PI / 2);
    var wheel = new T.CylinderGeometry(0.048, 0.048, 0.04, 8);
    wheel.rotateZ(Math.PI / 2);
    var spark = new T.ConeGeometry(0.035, 0.18, 4);
    spark.rotateX(Math.PI / 2);
    this.g = {
      unit: new T.BoxGeometry(1, 1, 1),
      cone: new T.ConeGeometry(0.34, 1, 8),
      cyl: cyl,
      rail: rail,
      log: log,
      sphere: new T.SphereGeometry(0.5, 8, 6),
      wheel: wheel,
      spark: spark,
      kicker: kickerGeo(T),
      plane: new T.PlaneGeometry(1, 1),
    };
  };

  World3D.prototype._box = function (w, h, d, tile) {
    var key = w.toFixed(2) + "x" + h.toFixed(2) + "x" + d.toFixed(2) + "@" + tile;
    if (!this._geos[key]) this._geos[key] = tileBox(this.THREE, w, h, d, tile);
    return this._geos[key];
  };

  World3D.prototype._makeRider = function () {
    var T = this.THREE;
    var g = new T.Group();
    g.name = "rider";
    var deck = new T.Mesh(new T.BoxGeometry(0.46, 0.05, 1.05), [
      this.deckMat, this.deckMat,
      this.m.grip,
      this.deckMat, this.deckMat, this.deckMat,
    ]);
    deck.position.set(0, 0.13, 0.02);
    var nose = new T.Mesh(new T.BoxGeometry(0.42, 0.04, 0.2), this.deckMat);
    nose.position.set(0, 0.16, 0.58);
    nose.rotation.x = -0.52;
    var tail = new T.Mesh(new T.BoxGeometry(0.42, 0.04, 0.22), this.deckMat);
    tail.position.set(0, 0.175, -0.56);
    tail.rotation.x = 0.7;
    var board = new T.Group();
    board.name = "board";
    var rails = new T.Mesh(new T.BoxGeometry(0.5, 0.016, 0.92), this.deckMat);
    rails.position.set(0, 0.102, 0.04);
    board.add(rails);
    board.add(deck);
    board.add(nose);
    board.add(tail);
    function truck(z) {
      var t = new T.Mesh(new T.BoxGeometry(0.4, 0.04, 0.08), this.m.metalDark);
      t.position.set(0, 0.09, z);
      return t;
    }
    board.add(truck.call(this, 0.32));
    board.add(truck.call(this, -0.3));
    this.wheels = [];
    var wi, wz, wx;
    for (wi = 0; wi < 4; wi++) {
      wz = wi < 2 ? 0.32 : -0.3;
      wx = wi % 2 ? 0.18 : -0.18;
      var wheel = new T.Mesh(this.g.wheel, this.m.wheel);
      wheel.position.set(wx, 0.048, wz);
      board.add(wheel);
      this.wheels.push(wheel);
    }
    g.add(board);

    var body = new T.Group();
    body.name = "body";
    function limb(mat, w, h, d, x, y, z) {
      var pivot = new T.Group();
      pivot.position.set(x, y, z);
      var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      mesh.position.y = -h / 2;
      pivot.add(mesh);
      return pivot;
    }
    var thighL = limb(this.m.pants, 0.2, 0.3, 0.18, -0.1, 0.52, 0.1);
    var thighR = limb(this.m.pants, 0.2, 0.3, 0.18, 0.1, 0.52, -0.08);
    var shinL = limb(this.m.pants, 0.16, 0.28, 0.16, 0, -0.3, 0);
    var shinR = limb(this.m.pants, 0.16, 0.28, 0.16, 0, -0.3, 0);
    var shoeL = limb(this.m.shoe, 0.16, 0.07, 0.3, 0, -0.28, 0.04);
    var shoeR = limb(this.m.shoe, 0.16, 0.07, 0.3, 0, -0.28, 0.04);
    thighL.add(shinL);
    thighR.add(shinR);
    shinL.add(shoeL);
    shinR.add(shoeR);
    body.add(thighL);
    body.add(thighR);

    var torso = new T.Group();
    torso.position.set(0, 0.5, 0);
    var shirt = new T.Mesh(new T.BoxGeometry(0.54, 0.42, 0.3), this.m.shirt);
    shirt.name = "shirt";
    shirt.position.y = 0.16;
    torso.add(shirt);
    var armL = limb(this.m.shirt, 0.12, 0.34, 0.12, -0.32, 0.28, 0);
    var armR = limb(this.m.shirt, 0.12, 0.34, 0.12, 0.32, 0.28, 0);
    torso.add(armL);
    torso.add(armR);
    var head = new T.Mesh(new T.BoxGeometry(0.24, 0.24, 0.24), this.m.skin);
    head.name = "head";
    head.position.set(0, 0.5, 0);
    torso.add(head);
    var hair = new T.Mesh(new T.BoxGeometry(0.26, 0.12, 0.2), this.m.hair);
    hair.name = "hair";
    hair.position.set(0, 0.1, -0.04);
    head.add(hair);
    var hat = new T.Mesh(new T.BoxGeometry(0.28, 0.09, 0.28), this.m.hat);
    hat.name = "hat";
    hat.position.set(0, 0.14, -0.02);
    head.add(hat);
    var bill = new T.Mesh(new T.BoxGeometry(0.16, 0.035, 0.16), this.m.hat);
    bill.name = "bill";
    bill.position.set(0, 0.1, -0.18);
    head.add(bill);
    torso.add(head);
    body.add(torso);
    g.add(body);

    this.rig = {
      board: board, body: body,
      thighL: thighL, thighR: thighR, shinL: shinL, shinR: shinR,
      shoeL: shoeL, shoeR: shoeR, torso: torso, armL: armL, armR: armR,
      head: head, hat: hat, bill: bill, hair: hair,
    };
    return g;
  };

  World3D.prototype._mesh = function (geo, mat, x, y, z) {
    var m = new this.THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  };

  /* Group.add returns the group, so scale has to land on the mesh itself. */
  World3D.prototype._part = function (group, geo, mat, x, y, z, sx, sy, sz) {
    var m = this._mesh(geo, mat, x, y, z);
    if (sx != null) m.scale.set(sx, sy, sz);
    group.add(m);
    return m;
  };

  World3D.prototype._glow = function (group, s) {
    var sp = new this.THREE.Sprite(this.m.glow);
    sp.scale.set(s, s, 1);
    group.add(sp);
    return sp;
  };

  World3D.prototype._makeProp = function (kind) {
    var T = this.THREE;
    var g = new T.Group();
    if (kind.indexOf("L:") === 0) {
      var spr = new T.Sprite(this._letterMat(kind.slice(2)));
      spr.scale.set(0.95, 0.95, 1);
      g.add(spr);
      return g;
    }
    switch (kind) {
      case "cone":
        this._part(g, this.g.cone, this.m.orange, 0, 0.5, 0);
        this._part(g, this.g.unit, this.m.white, 0, 0.62, 0, 0.5, 0.08, 0.5);
        this._part(g, this.g.unit, this.m.metalDark, 0, 0.04, 0, 0.55, 0.08, 0.55);
        break;
      case "hydrant":
        this._part(g, this.g.cyl, this.m.red, 0, 0.38, 0, 0.16, 0.7, 0.16);
        this._part(g, this.g.sphere, this.m.red, 0, 0.78, 0, 0.28, 0.22, 0.28);
        this._part(g, this.g.cyl, this.m.metal, 0.2, 0.48, 0, 0.06, 0.1, 0.06);
        this._part(g, this.g.unit, this.m.red, 0, 0.08, 0, 0.36, 0.1, 0.36);
        break;
      case "trash":
        this._part(g, this.g.unit, this.m.trash, 0, 0.42, 0, 0.46, 0.7, 0.46);
        this._part(g, this.g.unit, this.m.metalDark, 0, 0.8, 0, 0.52, 0.08, 0.52);
        break;
      case "barrier":
        this._part(g, this.g.unit, this.m.hazard, 0, 0.72, 0, 1, 0.28, 0.12);
        this._part(g, this.g.unit, this.m.metalDark, -0.38, 0.36, 0, 0.06, 0.7, 0.06);
        this._part(g, this.g.unit, this.m.metalDark, 0.38, 0.36, 0, 0.06, 0.7, 0.06);
        break;
      case "rock":
        this._part(g, this.g.sphere, this.m.rock, 0, 0.28, 0, 0.7, 0.48, 0.55);
        break;
      case "stump":
        this._part(g, this.g.cyl, this.m.stump, 0, 0.28, 0, 0.28, 0.5, 0.28);
        this._part(g, this.g.cyl, this.m.snow, 0, 0.56, 0, 0.32, 0.08, 0.32);
        break;
      case "snowman":
        this._part(g, this.g.sphere, this.m.snow, 0, 0.28, 0, 0.5, 0.5, 0.5);
        this._part(g, this.g.sphere, this.m.snow, 0, 0.62, 0, 0.36, 0.36, 0.36);
        this._part(g, this.g.sphere, this.m.snow, 0, 0.9, 0, 0.24, 0.24, 0.24);
        this._part(g, this.g.unit, this.m.metalDark, 0, 1.08, 0, 0.28, 0.06, 0.28);
        this._part(g, this.g.unit, this.m.red, 0, 0.7, 0.02, 0.38, 0.06, 0.06);
        break;
      case "flag":
        this._part(g, this.g.unit, this.m.metalDark, 0, 0.55, 0, 0.05, 1.1, 0.05);
        var flag = this._mesh(this.g.plane, this.m.red, 0.22, 0.95, 0);
        flag.scale.set(0.42, 0.26, 1);
        g.add(flag);
        break;
      case "buoy":
        this._part(g, this.g.cyl, this.m.buoy, 0, 0.4, 0, 0.2, 0.75, 0.2);
        this._part(g, this.g.sphere, this.m.red, 0, 0.82, 0, 0.22, 0.18, 0.22);
        break;
      case "fin":
        this._part(g, this.g.cone, this.m.fin, 0, 0.45, 0, 0.15, 0.9, 0.45);
        break;
      case "jelly":
        this._part(g, this.g.sphere, this.m.jelly, 0, 0.32, 0, 0.42, 0.28, 0.42);
        break;
      case "rail":
        var bar = this._mesh(this.g.rail, this.m.metal, 0, 0, 0);
        bar.name = "bar";
        g.add(bar);
        for (var i = 0; i < 8; i++) {
          var post = this._mesh(this.g.cyl, this.m.metalDark, 0, 0, 0);
          post.name = "post" + i;
          post.scale.set(0.045, 1, 0.045);
          g.add(post);
        }
        break;
      case "ledge":
        var body = this._mesh(this.g.unit, this.m.concrete, 0, 0, 0);
        body.name = "body";
        var cap = this._mesh(this.g.unit, this.m.coping, 0, 0, 0);
        cap.name = "cap";
        g.add(body);
        g.add(cap);
        break;
      case "box":
        var fun = this._mesh(this.g.unit, this.m.wood, 0, 0, 0);
        fun.name = "body";
        var edge = this._mesh(this.g.unit, this.m.coping, 0, 0, 0);
        edge.name = "cap";
        g.add(fun);
        g.add(edge);
        break;
      case "log":
        var logm = this._mesh(this.g.log, this.m.stump, 0, 0, 0);
        logm.name = "bar";
        g.add(logm);
        break;
      case "kicker":
        var slope = this._mesh(this.g.kicker, this.m.woodRamp, 0, 0, 0);
        slope.name = "slope";
        g.add(slope);
        break;
      case "floppy":
        this._part(g, this.g.unit, this.m.metalDark, 0, 0, 0, 0.34, 0.34, 0.06);
        this._part(g, this.g.unit, this.m.white, 0, 0.06, 0.02, 0.2, 0.1, 0.02);
        this._part(g, this.g.unit, this.m.pink, 0, -0.08, 0.03, 0.28, 0.05, 0.02);
        this._glow(g, 0.7);
        break;
      case "shield":
        this._part(g, this.g.unit, this.m.concrete, 0, 0, 0, 0.28, 0.36, 0.08);
        this._part(g, this.g.unit, this.m.metalDark, 0, 0.04, 0.05, 0.16, 0.12, 0.02);
        this._glow(g, 0.8);
        break;
      case "magnet":
        this._part(g, this.g.unit, this.m.red, -0.1, -0.02, 0, 0.08, 0.28, 0.08);
        this._part(g, this.g.unit, this.m.red, 0.1, -0.02, 0, 0.08, 0.28, 0.08);
        this._part(g, this.g.unit, this.m.metal, 0, 0.14, 0, 0.28, 0.08, 0.08);
        this._glow(g, 0.8);
        break;
      case "doubler":
        this._part(g, this.g.unit, this.m.pine, 0, 0, 0, 0.32, 0.32, 0.08);
        this._glow(g, 0.8);
        break;
      case "disk":
        this._part(g, this.g.cyl, this.m.gold, 0, 0, 0, 0.22, 0.06, 0.22);
        this._glow(g, 1.1);
        break;
      case "tape":
        this._part(g, this.g.unit, this.m.metalDark, 0, 0, 0, 0.46, 0.28, 0.08);
        this._part(g, this.g.cyl, this.m.white, -0.1, 0.02, 0.04, 0.08, 0.04, 0.08);
        this._part(g, this.g.cyl, this.m.white, 0.1, 0.02, 0.04, 0.08, 0.04, 0.08);
        this._part(g, this.g.unit, this.m.pink, 0, 0.08, 0.045, 0.28, 0.06, 0.02);
        this._glow(g, 1.3);
        break;
      case "bird":
        this._part(g, this.g.sphere, this.m.metalDark, 0, 0, 0, 0.28, 0.16, 0.4);
        var wingL = this._mesh(this.g.unit, this.m.metalDark, -0.22, 0.02, 0);
        wingL.name = "wingL";
        wingL.scale.set(0.36, 0.05, 0.16);
        var wingR = this._mesh(this.g.unit, this.m.metalDark, 0.22, 0.02, 0);
        wingR.name = "wingR";
        wingR.scale.set(0.36, 0.05, 0.16);
        g.add(wingL);
        g.add(wingR);
        this._part(g, this.g.cone, this.m.gold, 0, 0, 0.24, 0.08, 0.16, 0.08);
        break;
      default:
        this._part(g, this.g.unit, this.m.orange, 0, 0.3, 0, 0.4, 0.6, 0.4);
    }
    return g;
  };

  World3D.prototype._letterMat = function (ch) {
    if (this._letters[ch]) return this._letters[ch];
    var canvas = paint(128, 128, function (g) {
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.beginPath();
      g.arc(64, 64, 58, 0, Math.PI * 2);
      g.fill();
      g.font = "700 78px Arial Black, Arial, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineWidth = 10;
      g.strokeStyle = "#14110a";
      g.strokeText(ch, 64, 70);
      g.fillStyle = "#ffe14a";
      g.fillText(ch, 64, 70);
    });
    var tex = this._tex(canvas, false);
    var mat = new this.THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    this._letters[ch] = mat;
    return mat;
  };

  World3D.prototype._acquire = function (kind) {
    var pool = this._pools[kind];
    if (!pool) pool = this._pools[kind] = [];
    var i, m = null;
    for (i = 0; i < pool.length; i++) {
      if (!pool[i].visible) { m = pool[i]; break; }
    }
    if (!m) {
      m = this._makeProp(kind);
      this.props.add(m);
      pool.push(m);
    }
    m.visible = true;
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    return m;
  };

  World3D.prototype._hideProps = function () {
    var k, pool, i;
    for (k in this._pools) {
      if (!this._pools.hasOwnProperty(k)) continue;
      pool = this._pools[k];
      for (i = 0; i < pool.length; i++) pool[i].visible = false;
    }
  };

  World3D.prototype._drop = function (geo, mat, x, y, z, rx, sx, sy, sz) {
    var m = this._free.pop();
    if (!m) m = new this.THREE.Mesh();
    m.geometry = geo;
    m.material = mat;
    m.position.set(x, y, z);
    m.rotation.set(rx || 0, 0, 0);
    m.scale.set(sx || 1, sy || 1, sz || 1);
    m.visible = true;
    this.track.add(m);
    return m;
  };

  World3D.prototype._recycleTrack = function () {
    var i, m;
    for (i = this.track.children.length - 1; i >= 0; i--) {
      m = this.track.children[i];
      this.track.remove(m);
      m.visible = false;
      this._free.push(m);
    }
  };

  World3D.prototype.setWorld = function (world) {
    if (!this.ok) return;
    this.world = world || "skate";
    var sky = this.world === "snow" ? this.tex.skySnow : this.world === "surf" ? this.tex.skySurf : this.tex.skySkate;
    var fog = this.world === "snow" ? 0xe7f1fa : this.world === "surf" ? 0xf2b089 : 0xc5d6f2;
    var hemiSky = this.world === "snow" ? 0xe7f2ff : this.world === "surf" ? 0xffc2a8 : 0x9ec2ff;
    var hemiGnd = this.world === "snow" ? 0xb7c6d6 : this.world === "surf" ? 0x1a6070 : 0x6a5344;
    var sunCol = this.world === "snow" ? 0xf4f8ff : this.world === "surf" ? 0xffc48a : 0xfff3d4;
    this.skyDome.material.map = sky;
    this.skyDome.material.needsUpdate = true;
    this.scene.fog.color.setHex(fog);
    this.renderer.setClearColor(fog, 1);
    this.hemi.color.setHex(hemiSky);
    this.hemi.groundColor.setHex(hemiGnd);
    this.sun.color.setHex(sunCol);
    this.sun.intensity = this.world === "surf" ? 1.05 : 0.92;
    this.chunkStart = -1;
    if (this._course) this._rebuildTrack(0, true);
  };

  World3D.prototype.resize = function () {
    if (!this.ok || !this.canvas) return;
    var rect = this.canvas.getBoundingClientRect();
    var pr = Math.min(1.5, root.devicePixelRatio || 1);
    var w = Math.max(2, Math.floor(rect.width));
    var h = Math.max(2, Math.floor(rect.height));
    this.renderer.setPixelRatio(pr);
    if (this.canvas.width !== Math.floor(w * pr) || this.canvas.height !== Math.floor(h * pr)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    }
  };

  World3D.prototype._rebuildTrack = function (riderZ, force) {
    if (!this.ok || !this._course) return;
    var start = Math.floor((riderZ - 22) / SEG) * SEG;
    if (!force && start === this.chunkStart && this.track.children.length) return;
    this.chunkStart = start;
    this._recycleTrack();
    var z;
    for (z = start; z < riderZ + LOOK; z += SEG) this._fillChunk(z, z + SEG, riderZ);
  };

  World3D.prototype._fillChunk = function (z0, z1, riderZ) {
    var course = this._course;
    var y0 = course.ground(z0 / S) * S;
    var y1 = course.ground(z1 / S) * S;
    var midY = (y0 + y1) / 2;
    var midZ = (z0 + z1) / 2;
    var dy = y1 - y0;
    var slope = Math.atan2(dy, SEG);
    var span = Math.hypot(SEG, dy) / SEG;
    var idx = Math.round(z0 / SEG);
    var world = this.world;
    var roadMat = world === "snow" ? this.m.packed : world === "surf" ? this.m.water : this.m.asphalt;
    var wideMat = world === "snow" ? this.m.snow : world === "surf" ? this.m.water : this.m.grass;
    var wide = world === "surf" ? this._box(40, 0.2, SEG, 2) : this._box(36, 0.2, SEG, 2);
    this._drop(wide, wideMat, 0, midY - 0.16, midZ, -slope, 1, 1, span);

    var road = this._box(ROAD_W, 0.24, SEG, 2);
    this._drop(road, roadMat, 0, midY - 0.08, midZ, -slope, 1, 1, span);

    if (world === "skate") {
      var walk = this._box(2.35, 0.18, SEG, 2);
      this._drop(walk, this.m.concrete, -(ROAD_W / 2 + 1.25), midY + 0.02, midZ, -slope, 1, 1, span);
      this._drop(walk, this.m.concrete, ROAD_W / 2 + 1.25, midY + 0.02, midZ, -slope, 1, 1, span);
      this._drop(this.g.unit, this.m.yellow, -0.12, midY + 0.06, midZ, -slope, 0.07, 0.03, SEG * 0.42);
      this._drop(this.g.unit, this.m.yellow, 0.12, midY + 0.06, midZ, -slope, 0.07, 0.03, SEG * 0.42);
      this._drop(this.g.unit, this.m.white, -ROAD_W / 2 + 0.16, midY + 0.055, midZ, -slope, 0.07, 0.025, SEG * 0.96);
      this._drop(this.g.unit, this.m.white, ROAD_W / 2 - 0.16, midY + 0.055, midZ, -slope, 0.07, 0.025, SEG * 0.96);
      var fenceL = this._drop(this.g.plane, this.m.chain, -(ROAD_W / 2 + 2.7), midY + 0.7, midZ, -slope, SEG, 1.15, 1);
      fenceL.rotation.y = Math.PI / 2;
      var fenceR = this._drop(this.g.plane, this.m.chain, ROAD_W / 2 + 2.7, midY + 0.7, midZ, -slope, SEG, 1.15, 1);
      fenceR.rotation.y = -Math.PI / 2;
    } else if (world === "snow") {
      this._drop(this._box(1.8, 0.55, SEG, 2), this.m.snowBank, -(ROAD_W / 2 + 1.3), midY + 0.1, midZ, -slope, 1, 1, span);
      this._drop(this._box(1.8, 0.55, SEG, 2), this.m.snowBank, ROAD_W / 2 + 1.3, midY + 0.1, midZ, -slope, 1, 1, span);
    } else {
      this._drop(this.g.unit, this.m.white, -ROAD_W / 2 + 0.2, midY + 0.06, midZ, -slope, 0.12, 0.03, SEG * 0.5);
      this._drop(this.g.unit, this.m.white, ROAD_W / 2 - 0.2, midY + 0.06, midZ, -slope, 0.12, 0.03, SEG * 0.55);
    }

    this._dress(idx, midY, midZ, z0, slope);
  };

  World3D.prototype._dress = function (idx, midY, midZ, z0, slope) {
    var course = this._course;
    var side = idx % 2 ? 1 : -1;
    var bz = z0 + 5 + (idx % 3);
    var by = course.ground(bz / S) * S;
    var setback = this.world === "skate" ? 8.4 : 9.2;
    if (this.world === "skate") {
      var mats = [this.m.brick, this.m.warehouse, this.m.graff, this.m.brick];
      var hs = [3.4, 5.2, 4.2, 6.4, 3.8];
      var bh = hs[Math.abs(idx) % hs.length];
      var bw = 2.4 + (Math.abs(idx) % 3) * 0.45;
      var bd = 2.2 + (Math.abs(idx + 1) % 3) * 0.4;
      var mat = mats[Math.abs(idx) % mats.length];
      var bx = side * (setback + (Math.abs(idx) % 2) * 0.6);
      this._drop(this._box(bw, bh, bd, 1.3), mat, bx, by + bh / 2, bz, 0, 1, 1, 1);
      var ox = -side * (setback + 0.4);
      var oh = hs[Math.abs(idx + 2) % hs.length] * 0.85;
      this._drop(this._box(bw * 0.9, oh, bd, 1.3), mats[Math.abs(idx + 1) % mats.length], ox, by + oh / 2, bz + 3, 0, 1, 1, 1);
      if (idx % 2 === 0) {
        var fx = side * 5.05;
        this._drop(this._box(1.35, 0.5, 2.1, 0.45), this.m.wood, fx, midY + 0.36, midZ, -slope, 1, 1, 1);
        this._drop(this.g.unit, this.m.coping, fx, midY + 0.64, midZ + 0.95, -slope, 1.45, 0.06, 0.16);
      }
      var lx = side * (ROAD_W / 2 + 2.15);
      this._drop(this.g.cyl, this.m.metalDark, lx, midY + 1.7, midZ, 0, 0.06, 3.2, 0.06);
      this._drop(this.g.unit, this.m.lamp, lx, midY + 3.35, midZ, 0, 0.55, 0.12, 0.28);
      if (idx % 3 === 0) {
        this._drop(this._box(1.05, 0.85, 0.7, 0.4), this.m.trash, side * (ROAD_W / 2 + 1.7), by + 0.5, bz - 2, 0, 1, 1, 1);
      }
    } else if (this.world === "snow") {
      var tx = side * (6.2 + (Math.abs(idx) % 3));
      var tz = z0 + 3;
      var ty = course.ground(tz / S) * S;
      this._drop(this.g.cyl, this.m.stump, tx, ty + 0.45, tz, 0, 0.12, 0.9, 0.12);
      this._drop(this.g.cone, this.m.pine, tx, ty + 1.55, tz, 0, 0.9, 1.7, 0.9);
      this._drop(this.g.cone, this.m.pine, -tx, ty + 1.7, tz + 4, 0, 1.05, 2, 1.05);
      this._drop(this.g.cyl, this.m.stump, -tx, ty + 0.4, tz + 4, 0, 0.1, 0.8, 0.1);
    } else {
      var px = side * 6.4;
      var pz = z0 + 2;
      var py = course.ground(pz / S) * S;
      this._drop(this.g.cyl, this.m.stump, px, py + 1.1, pz, 0, 0.12, 2.2, 0.12);
      this._drop(this.g.cyl, this.m.stump, -px, py + 0.9, pz + 5, 0, 0.1, 1.8, 0.1);
      this._drop(this.g.unit, this.m.wood, px, py + 2.15, pz, 0, 1.4, 0.1, 0.5);
    }
  };

  World3D.prototype._layoutRail = function (group, kind, len, h) {
    var bar = group.getObjectByName("bar");
    var body = group.getObjectByName("body");
    var cap = group.getObjectByName("cap");
    if (kind === "rail" && bar) {
      bar.scale.set(1, 1, Math.max(0.4, len));
      bar.position.set(0, h, len / 2);
      var n = Math.max(2, Math.min(8, Math.round(len / 1.55)));
      var i;
      for (i = 0; i < 8; i++) {
        var post = group.getObjectByName("post" + i);
        if (!post) continue;
        if (i < n) {
          post.visible = true;
          post.scale.set(0.045, Math.max(0.15, h), 0.045);
          post.position.set(0, h / 2, n === 1 ? len / 2 : (len * i) / (n - 1));
        } else post.visible = false;
      }
    } else if ((kind === "ledge" || kind === "box") && body && cap) {
      var width = kind === "box" ? 1.7 : 1.15;
      body.material = kind === "box" && this.world === "snow" ? this.m.snow : kind === "box" ? this.m.wood : this.m.concrete;
      body.scale.set(width, h, len);
      body.position.set(0, h / 2, len / 2);
      cap.scale.set(width + 0.12, 0.07, len);
      cap.position.set(0, h + 0.02, len / 2);
    } else if (kind === "log" && bar) {
      bar.scale.set(1, 1, Math.max(0.4, len));
      bar.position.set(0, Math.max(0.2, h * 0.45), len / 2);
    }
  };

  World3D.prototype._syncProps = function (course, riderZ) {
    var self = this;
    this._hideProps();
    function near(z) { return z > riderZ - 10 && z < riderZ + LOOK; }
    function spread(kind, n, span, y, z, s) {
      var i, m, x;
      for (i = 0; i < n; i++) {
        m = self._acquire(kind);
        x = n === 1 ? 0 : (i / (n - 1) - 0.5) * span;
        m.position.set(x, y, z);
        m.scale.set(s, s, s);
      }
    }

    var i, o, z, gy, h, len;
    for (i = 0; i < course.obstacles.length; i++) {
      o = course.obstacles[i];
      z = (o.x + o.w / 2) * S;
      if (!near(z)) continue;
      gy = course.ground(o.x + o.w / 2) * S;
      h = Math.max(0.35, o.h * S);
      if (o.kind === "barrier") {
        var bar = this._acquire("barrier");
        bar.position.set(0, gy, z);
        bar.scale.set(5.4, h / 0.72, 1);
      } else if (o.kind === "cone") spread("cone", 5, 4.8, gy, z, h);
      else if (o.kind === "hydrant") spread("hydrant", 3, 3.6, gy, z, h / 0.85);
      else if (o.kind === "trash") spread("trash", 3, 3.4, gy, z, h / 0.85);
      else if (o.kind === "rock") spread("rock", 4, 4.2, gy, z, h / 0.45);
      else if (o.kind === "stump") spread("stump", 4, 4.4, gy, z, h / 0.55);
      else if (o.kind === "snowman") spread("snowman", 3, 3.8, gy, z, h / 1.05);
      else if (o.kind === "flag") spread("flag", 2, 3.2, gy, z, h / 1.1);
      else if (o.kind === "buoy") spread("buoy", 4, 4.6, gy, z, h / 0.9);
      else if (o.kind === "fin") spread("fin", 2, 2.4, gy, z, h / 0.9);
      else if (o.kind === "jelly") spread("jelly", 4, 4.2, gy, z, h / 0.5);
      else spread("cone", 3, 3, gy, z, h);
    }

    for (i = 0; i < course.rails.length; i++) {
      o = course.rails[i];
      z = o.x * S;
      len = Math.max(0.6, o.w * S);
      if (z + len < riderZ - 10 || z > riderZ + LOOK) continue;
      gy = course.ground(o.x + o.w / 2) * S;
      h = Math.max(0.25, o.h * S);
      var rail = this._acquire(o.kind === "ledge" || o.kind === "box" || o.kind === "log" ? o.kind : "rail");
      rail.position.set(0, gy, z);
      this._layoutRail(rail, o.kind, len, h);
    }

    for (i = 0; i < course.ramps.length; i++) {
      o = course.ramps[i];
      z = o.x * S;
      len = Math.max(0.8, o.w * S);
      if (z + len < riderZ - 10 || z > riderZ + LOOK) continue;
      gy = course.base(o.x) * S;
      h = Math.max(0.2, o.h * S);
      var ramp = this._acquire("kicker");
      ramp.position.set(0, gy, z);
      ramp.scale.set(ROAD_W * 0.64, h, len);
      var slope = ramp.getObjectByName("slope");
      if (slope) {
        slope.material = this.world === "surf" ? this.m.waterRamp : this.world === "snow" ? this.m.snowRamp : this.m.woodRamp;
      }
    }

    for (i = 0; i < course.floppies.length; i++) {
      o = course.floppies[i];
      if (o.got) continue;
      z = o.x * S;
      if (!near(z)) continue;
      gy = (o.ay != null ? o.ay : course.ground(o.x) + o.dy) * S;
      var flop = this._acquire("floppy");
      flop.position.set(Math.sin(o.x * 0.11) * 1.2, gy + Math.sin(this.time * 3 + o.x) * 0.08, z);
      flop.rotation.y = this.time * 1.6 + o.x;
    }

    for (i = 0; i < course.powers.length; i++) {
      o = course.powers[i];
      if (o.got) continue;
      z = o.x * S;
      if (!near(z)) continue;
      gy = course.ground(o.x) * S + (o.dy ? o.dy * S : 1.2);
      var pk = o.kind === "shield" || o.kind === "magnet" || o.kind === "doubler" || o.kind === "disk" ? o.kind : "disk";
      var pow = this._acquire(pk);
      pow.position.set(0, gy + Math.sin(this.time * 2.4 + o.x) * 0.1, z);
      pow.rotation.y = this.time;
    }

    if (course.letters) {
      for (i = 0; i < course.letters.length; i++) {
        o = course.letters[i];
        if (o.got) continue;
        z = o.x * S;
        if (!near(z)) continue;
        gy = course.ground(o.x) * S + (o.dy || 0) * S;
        var letter = this._acquire("L:" + (o.ch || "?"));
        letter.position.set(0, gy + Math.sin(this.time * 2 + i) * 0.1, z);
      }
    }

    if (course.tape && !course.tape.got) {
      o = course.tape;
      z = o.x * S;
      if (near(z)) {
        gy = course.ground(o.x) * S + (o.dy || 0) * S;
        var tape = this._acquire("tape");
        tape.position.set(0, gy + Math.sin(this.time * 2) * 0.12, z);
        tape.rotation.y = this.time * 0.8;
      }
    }

    for (i = 0; i < course.birds.length; i++) {
      o = course.birds[i];
      if (o.hit) continue;
      z = o.x * S;
      if (!near(z)) continue;
      gy = course.ground(o.x) * S + o.dy * S;
      var bird = this._acquire("bird");
      bird.position.set(Math.sin(o.x) * 0.6, gy, z);
      var flap = Math.sin(this.time * 14 + (o.phase || 0));
      var wingL = bird.getObjectByName("wingL");
      var wingR = bird.getObjectByName("wingR");
      if (wingL) wingL.rotation.z = 0.4 + flap * 0.55;
      if (wingR) wingR.rotation.z = -0.4 - flap * 0.55;
    }
  };

  World3D.prototype._applyDeck = function (colors) {
    if (!colors || !colors.length) colors = ["#d9b77e", "#c49a5c"];
    var key = colors.join("|");
    if (key === this._deckKey) return;
    this._deckKey = key;
    var canvas = paint(128, 64, function (g) {
      var n = colors.length;
      var i;
      g.fillStyle = colors[0];
      g.fillRect(0, 0, 128, 64);
      for (i = 0; i < n; i++) {
        g.fillStyle = colors[i];
        g.beginPath();
        g.moveTo((i - 0.15) * 128 / n, 64);
        g.lineTo((i + 0.45) * 128 / n, 0);
        g.lineTo((i + 1.15) * 128 / n, 0);
        g.lineTo((i + 0.55) * 128 / n, 64);
        g.closePath();
        g.fill();
      }
      g.fillStyle = "rgba(0,0,0,0.85)";
      g.fillRect(0, 0, 128, 5);
      g.fillRect(0, 59, 128, 5);
      g.fillRect(0, 0, 5, 64);
      g.fillRect(123, 0, 5, 64);
    });
    var THREE = this.THREE;
    if (!this.deckMat.map) {
      this.deckMat.map = this._tex(canvas, false);
    } else {
      this.deckMat.map.image = canvas;
      this.deckMat.map.needsUpdate = true;
    }
    this.deckMat.needsUpdate = true;
  };

  World3D.prototype._tintRider = function (look) {
    if (!look || !this.rig) return;
    if (look.shirt) this.m.shirt.color.set(look.shirt);
    if (look.skin) this.m.skin.color.set(look.skin);
    if (look.pants) this.m.pants.color.set(look.pants);
    if (look.shoe) this.m.shoe.color.set(look.shoe);
    if (look.hair) this.m.hair.color.set(look.hair);
    if (look.hat) this.m.hat.color.set(look.hat);
    var hatOn = !!look.hat;
    this.rig.hat.visible = hatOn;
    this.rig.bill.visible = hatOn;
  };

  World3D.prototype._pose = function (rider) {
    var rig = this.rig;
    if (!rig) return;
    var crouch = 0.15;
    var arms = 1;
    var grounded = !!(rider.grounded || rider.grind);
    if (rider.grind) { crouch = 0.62; arms = 1.15; }
    else if (rider.manual > 0) { crouch = 0.5; arms = 1.25; }
    else if (!rider.grounded) { crouch = 0.28; arms = 0.7; }
    else crouch = 0.34 + Math.abs(Math.sin(this.time * 9)) * 0.03;

    var kind = rider.trick && rider.trick.def ? rider.trick.def.kind : "";
    var p = rider.trick ? Math.min(1, rider.trick.p || 0) : 0;
    if (kind === "grab" || kind === "method") crouch = 0.7;
    if (kind === "christ") crouch = 0.1;

    rig.thighL.rotation.set(-0.28 - crouch * 0.35, 0, 0.06);
    rig.thighR.rotation.set(-0.72 - crouch * 0.4, 0, -0.05);
    rig.shinL.rotation.set(0.55 + crouch * 0.45, 0, 0);
    rig.shinR.rotation.set(1.05 + crouch * 0.4, 0, 0);
    rig.shoeL.rotation.x = -(rig.thighL.rotation.x + rig.shinL.rotation.x);
    rig.shoeR.rotation.x = -(rig.thighR.rotation.x + rig.shinR.rotation.x);
    rig.body.position.y = 0.02 - crouch * 0.06 + (grounded && !rider.grind ? Math.sin(this.time * 10) * 0.012 : 0);

    rig.armL.rotation.set(-0.7, 0.1, -0.18 - arms * 0.12);
    rig.armR.rotation.set(-0.35, -0.05, 0.28 + arms * 0.16);
    if (kind === "grab") rig.armR.rotation.set(0.85, 0, 0.25);
    else if (kind === "method") rig.armR.rotation.set(0.4, 0.4, 1.1);
    else if (kind === "christ") {
      rig.armL.rotation.set(-2.3, 0, -0.35);
      rig.armR.rotation.set(-2.3, 0, 0.35);
    } else if (kind === "superman") {
      rig.armL.rotation.set(-1.4, 0, -0.2);
      rig.armR.rotation.set(-1.4, 0, 0.2);
      rig.thighL.rotation.x = -1.1;
      rig.thighR.rotation.x = -1.1;
    }
    rig.torso.rotation.set(rider.grind ? -0.12 : -0.42, 0, -((rider.bal || 0) * 0.2));

    var flip = 0;
    var shove = 0;
    if (kind === "flip") flip = p * Math.PI * 2;
    else if (kind === "flipR") flip = -p * Math.PI * 2;
    else if (kind === "flip2") { flip = p * Math.PI * 4; shove = p * Math.PI * 2; }
    else if (kind === "shove") shove = p * Math.PI * 2;
    rig.board.rotation.set(0, shove, flip);

    var spin = 0;
    var back = 0;
    if (kind === "spin") spin = p * Math.PI * 2;
    else if (kind === "spin3") spin = p * Math.PI * 5;
    else if (kind === "backflip") back = p * Math.PI * 2;
    else if (kind === "doubleback") back = p * Math.PI * 4;
    return { spin: spin, back: back };
  };

  World3D.prototype._syncSparks = function (on, x, y, z) {
    var i, s, t;
    for (i = 0; i < this.sparks.length; i++) {
      s = this.sparks[i];
      s.visible = !!on;
      if (!on) continue;
      t = this.time * 22 + i * 1.7;
      s.position.set(x + Math.sin(t) * 0.18, y + 0.05 + (i % 4) * 0.035, z - 0.15 - (i % 6) * 0.07);
      s.rotation.z = t;
      s.scale.setScalar(0.7 + (i % 3) * 0.25);
    }
  };

  /**
   * Sync one frame from the live Boardroom run.
   * opts: { course, rider, world, look, deck, shake, punch }
   */
  World3D.prototype.sync = function (opts) {
    if (!this.ok) return false;
    opts = opts || {};
    var course = opts.course;
    var rider = opts.rider;
    if (!course || !rider || !course.ground) return false;
    this._course = course;
    if (opts.world && opts.world !== this.world) this.setWorld(opts.world);

    var now = (root.performance && root.performance.now) ? root.performance.now() / 1000 : this.time + 0.016;
    var dt = Math.min(0.05, Math.max(0, now - (this._now || now)));
    this._now = now;
    this.time += dt || 0.016;

    if (course.ensure) course.ensure(rider.x + (LOOK / S) + 280);

    var z = rider.x * S;
    var y = rider.y * S;
    var lat = rider.lat || 0;
    if (rider.grind) lat = lat * 0.15 + (rider.bal || 0) * 0.32;
    else lat += (rider.bal || 0) * 0.18;
    var groundY = course.ground(rider.x) * S;
    var air = Math.max(0, y - groundY);

    this._rebuildTrack(z, false);
    this._syncProps(course, z);
    this._tintRider(opts.look);
    this._applyDeck(opts.deck);

    var trick = this._pose(rider);
    var slope = course.slope ? course.slope(rider.x) : 0;
    var pitch = (rider.grounded || rider.grind) ? -Math.atan(slope) : -Math.atan2(rider.vy || 0, Math.max(80, rider.v || 200)) * 0.5;
    this.riderG.position.set(lat, y, z);
    this.riderG.rotation.set(pitch - (trick.back || 0), trick.spin || 0, -lat * 0.05 - (rider.bal || 0) * 0.22);
    if (rider.stun > 0) this.riderG.rotation.z += rider.bailSpin || 0;
    var blinking = rider.invuln > 0 && ((this.time * 14) | 0) % 2 === 0;
    this.riderG.visible = !blinking;

    var wi;
    for (wi = 0; wi < this.wheels.length; wi++) {
      this.wheels[wi].rotation.x = this.time * Math.max(4, (rider.v || 200) * 0.03);
    }

    this.shadow.position.set(lat, groundY + 0.07, z);
    this.shadow.rotation.x = -Math.PI / 2 - Math.atan(slope);
    var ss = Math.max(0.45, 1.05 - air * 0.1);
    this.shadow.scale.set(ss, ss, ss);
    this.shadow.material.opacity = Math.max(0.1, 0.85 - air * 0.12);

    this._syncSparks(!!rider.grind && !blinking, lat, y, z);

    var camBack = BACK + Math.min(1.1, Math.max(0, ((rider.v || 200) - 240) / 280)) + Math.min(1.5, air * 0.32);
    var camH = CAM_H + Math.min(0.85, air * 0.16) + (opts.punch || 0) * 0.45;
    var lookZ = z + 3.6 + Math.min(3.2, (rider.v || 200) * 0.006);
    var lookY = y + 0.38 + Math.min(0.7, air * 0.1);
    var cx = lat * 0.25;
    var cy = y + camH;
    var cz = z - camBack;
    if (cy < groundY + 0.7) cy = groundY + 0.7;
    if (opts.shake) {
      cx += (Math.random() - 0.5) * opts.shake * 0.28;
      cy += (Math.random() - 0.5) * opts.shake * 0.18;
    }
    if (!this._cam || Math.abs(this._cam.z - cz) > 40) this._cam = { x: cx, y: cy, z: cz };
    var k = 1 - Math.exp(-14 * (dt || 0.016));
    this._cam.x += (cx - this._cam.x) * k;
    this._cam.y += (cy - this._cam.y) * k;
    this._cam.z += (cz - this._cam.z) * k;
    this.camera.position.set(this._cam.x, this._cam.y, this._cam.z);
    this.camera.lookAt(lat * 0.45, lookY, lookZ);
    this.camera.fov = FOV + Math.min(4, Math.max(0, ((rider.v || 200) - 220) / 140)) - Math.min(5, (opts.punch || 0) * 16);
    this.camera.updateProjectionMatrix();

    this.sun.position.set(lat - 10, y + 18, z - 14);
    this.sun.target.position.set(lat, y, z + 16);
    this.fill.position.set(lat + 8, y + 6, z - 6);
    this.fill.target.position.set(lat, y + 1, z + 8);
    this.skyDome.position.copy(this.camera.position);
    return true;
  };

  World3D.prototype.render = function () {
    if (!this.ok) return false;
    this.resize();
    if (this.world === "surf" && this.tex.water) {
      this.tex.water.offset.y = (this.time * 0.08) % 1;
    }
    this.renderer.render(this.scene, this.camera);
    return true;
  };

  World3D.prototype.active = function () {
    return this.ok;
  };

  function create(canvas) {
    if (!canvas) return null;
    return new World3D(canvas);
  }

  root.Boardroom3D = {
    create: create,
    loadThree: loadThree,
    ready: function () { return ready && !!root.THREE; },
  };
})(typeof self !== "undefined" ? self : this);
