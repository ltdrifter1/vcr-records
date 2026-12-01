/* Boardroom 3D — real third-person chase view (camera behind the rider).
   Loads Three.js once, then syncs the live run onto a WebGL canvas. */
(function (root) {
  "use strict";

  var THREE_SRC = "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js";
  var S = 0.04; /* world units per game pixel */
  var ROAD_W = 7.2;
  var SEG = 18;
  var LOOK = 90;
  var BACK = 9.5;
  var CAM_H = 4.4;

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

  function World3D(canvas) {
    this.canvas = canvas;
    this.ok = false;
    this.world = "skate";
    this.pool = { obstacles: [], rails: [], ramps: [], pickups: [], birds: [] };
    this.chunks = [];
    this.chunkStart = 0;
    this._init();
  }

  World3D.prototype._init = function () {
    var self = this;
    loadThree().then(function (THREE) {
      self.THREE = THREE;
      try {
        self.renderer = new THREE.WebGLRenderer({
          canvas: self.canvas,
          antialias: false,
          alpha: false,
          powerPreference: "high-performance",
          failIfMajorPerformanceCaveat: false,
        });
      } catch (err) {
        self.ok = false;
        return;
      }
      if (!self.renderer || !self.renderer.getContext()) {
        self.ok = false;
        return;
      }
      self.renderer.setClearColor(0x4a5fd6, 1);
      self.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      self.scene = new THREE.Scene();
      self.scene.fog = new THREE.Fog(0x4a5fd6, 28, 120);
      self.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.2, 220);
      self.camera.position.set(0, CAM_H, -BACK);

      var hemi = new THREE.HemisphereLight(0xfff0d8, 0x2a3048, 0.95);
      self.scene.add(hemi);
      var sun = new THREE.DirectionalLight(0xffffff, 0.75);
      sun.position.set(-8, 18, -4);
      self.scene.add(sun);

      self.root = new THREE.Group();
      self.scene.add(self.root);
      self.track = new THREE.Group();
      self.root.add(self.track);
      self.props = new THREE.Group();
      self.root.add(self.props);
      self.riderG = self._makeRider();
      self.root.add(self.riderG);
      self.boardG = self.riderG.getObjectByName("board");

      self.skyMats = {
        skate: 0x4a5fd6,
        snow: 0x1f45b0,
        surf: 0xe2556b,
        menu: 0x3a2a7a,
      };
      self.roadMats = {
        skate: new THREE.MeshLambertMaterial({ color: 0x5a5a66 }),
        snow: new THREE.MeshLambertMaterial({ color: 0xe8eef8 }),
        surf: new THREE.MeshLambertMaterial({ color: 0x3d8f9a }),
      };
      self.lineMat = new THREE.MeshBasicMaterial({ color: 0xffe14a });
      self.railMat = new THREE.MeshLambertMaterial({ color: 0xb8c0cc });
      self.rampMat = new THREE.MeshLambertMaterial({ color: 0x8b6b3d });
      self.obsMat = {
        cone: new THREE.MeshLambertMaterial({ color: 0xff7a1a }),
        hydrant: new THREE.MeshLambertMaterial({ color: 0xe03a3e }),
        trash: new THREE.MeshLambertMaterial({ color: 0x4a5560 }),
        barrier: new THREE.MeshLambertMaterial({ color: 0xffd23f }),
        rock: new THREE.MeshLambertMaterial({ color: 0x6b6b6b }),
        stump: new THREE.MeshLambertMaterial({ color: 0x6b4f2a }),
        snowman: new THREE.MeshLambertMaterial({ color: 0xf4f8ff }),
        flag: new THREE.MeshLambertMaterial({ color: 0xff2bd6 }),
        buoy: new THREE.MeshLambertMaterial({ color: 0xff5252 }),
        fin: new THREE.MeshLambertMaterial({ color: 0x3a3a48 }),
        jelly: new THREE.MeshLambertMaterial({ color: 0xff9ae8 }),
      };
      self.pickMat = new THREE.MeshLambertMaterial({ color: 0x3dfff2, emissive: 0x114444 });
      self.stickerRim = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222222 });
      self.stickerMats = [0xff2bd6, 0x3dfff2, 0xffe14a, 0x7cff6b].map(function (c) {
        return new THREE.MeshLambertMaterial({ color: c, emissive: c & 0x555555 });
      });
      self.birdMat = new THREE.MeshLambertMaterial({ color: 0x222222 });

      self.ok = true;
      self.resize();
      self.setWorld("skate");
    }).catch(function () {
      self.ok = false;
    });
  };

  World3D.prototype._makeRider = function () {
    var THREE = this.THREE;
    var g = new THREE.Group();
    g.name = "rider";

    var board = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.08, 1.35),
      new THREE.MeshLambertMaterial({ color: 0xd9b77e })
    );
    board.name = "board";
    board.position.y = 0.06;
    g.add(board);

    var pants = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.55, 0.32),
      new THREE.MeshLambertMaterial({ color: 0x2f5fa8 })
    );
    pants.position.y = 0.45;
    g.add(pants);

    var shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.55, 0.36),
      new THREE.MeshLambertMaterial({ color: 0xffd23f })
    );
    shirt.name = "shirt";
    shirt.position.y = 0.95;
    g.add(shirt);

    var head = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.38, 0.38),
      new THREE.MeshLambertMaterial({ color: 0xb8774a })
    );
    head.name = "head";
    head.position.y = 1.35;
    g.add(head);

    var hat = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.14, 0.42),
      new THREE.MeshLambertMaterial({ color: 0xe03a3e })
    );
    hat.name = "hat";
    hat.position.set(0, 1.52, -0.02);
    g.add(hat);

    var bill = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.06, 0.28),
      new THREE.MeshLambertMaterial({ color: 0xe03a3e })
    );
    bill.position.set(0, 1.48, -0.28);
    g.add(bill);

    return g;
  };

  World3D.prototype.setWorld = function (world) {
    if (!this.ok) return;
    this.world = world || "skate";
    var col = this.skyMats[this.world] || this.skyMats.skate;
    this.renderer.setClearColor(col, 1);
    this.scene.fog.color.setHex(col);
    this._rebuildTrack(0, true);
  };

  World3D.prototype.resize = function () {
    if (!this.ok || !this.canvas) return;
    var rect = this.canvas.getBoundingClientRect();
    var w = Math.max(2, Math.floor(rect.width * Math.min(2, window.devicePixelRatio || 1)));
    var h = Math.max(2, Math.floor(rect.height * Math.min(2, window.devicePixelRatio || 1)));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  };

  World3D.prototype._clearGroup = function (group) {
    while (group.children.length) {
      var c = group.children[0];
      group.remove(c);
      if (c.geometry) c.geometry.dispose();
    }
  };

  World3D.prototype._roadSegment = function (z0, z1, y0, y1) {
    var THREE = this.THREE;
    var len = Math.max(0.2, z1 - z0);
    var midZ = (z0 + z1) / 2;
    var midY = (y0 + y1) / 2;
    var slope = Math.atan2(y1 - y0, z1 - z0);
    var mesh = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_W, 0.35, len + 0.05),
      this.roadMats[this.world] || this.roadMats.skate
    );
    mesh.position.set(0, midY - 0.12, midZ);
    mesh.rotation.x = -slope;
    this.track.add(mesh);

    if (this.world === "skate") {
      var line = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, len * 0.45), this.lineMat);
      line.position.set(0, midY + 0.08, midZ);
      line.rotation.x = -slope;
      this.track.add(line);
    }
  };

  World3D.prototype._rebuildTrack = function (riderZ, force) {
    if (!this.ok || !this._course) return;
    var start = Math.floor((riderZ - 20) / SEG) * SEG;
    if (!force && start === this.chunkStart && this.chunks.length) return;
    this.chunkStart = start;
    this._clearGroup(this.track);
    this.chunks = [];
    var course = this._course;
    var z;
    for (z = start; z < riderZ + LOOK + SEG; z += SEG) {
      var y0 = course.ground(z / S) * S;
      var y1 = course.ground((z + SEG) / S) * S;
      this._roadSegment(z, z + SEG, y0, y1);
      this.chunks.push(z);
    }
    /* Shoulders + chunky roadside props so the chase cam has depth to read. */
    var THREE = this.THREE;
    var cy = course.ground(riderZ / S) * S;
    var shoulderMat = new THREE.MeshLambertMaterial({ color: this.world === "snow" ? 0xdde6f5 : this.world === "surf" ? 0x2c6b74 : 0x3a3048 });
    var shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, LOOK + 40), shoulderMat);
    shoulder.position.set(-ROAD_W / 2 - 0.7, cy - 0.4, riderZ + LOOK / 2);
    this.track.add(shoulder);
    var shoulder2 = shoulder.clone();
    shoulder2.position.x = ROAD_W / 2 + 0.7;
    this.track.add(shoulder2);

    var buildMat = new THREE.MeshLambertMaterial({
      color: this.world === "snow" ? 0x6c7fbf : this.world === "surf" ? 0xff8a5c : 0x4b4f7e,
    });
    var i;
    for (i = 0; i < 14; i++) {
      var bz = start + i * (SEG * 1.6) + 4;
      if (bz < riderZ - 10 || bz > riderZ + LOOK) continue;
      var bh = 3 + ((i * 17) % 7);
      var by = course.ground(bz / S) * S;
      var left = new THREE.Mesh(new THREE.BoxGeometry(2.4, bh, 2.2), buildMat);
      left.position.set(-ROAD_W / 2 - 2.8, by + bh / 2 - 0.2, bz);
      this.track.add(left);
      var right = new THREE.Mesh(new THREE.BoxGeometry(2.2, bh * 0.85, 2.4), buildMat);
      right.position.set(ROAD_W / 2 + 2.6, by + (bh * 0.85) / 2 - 0.2, bz + 3);
      this.track.add(right);
    }
  };

  World3D.prototype._tintRider = function (look) {
    if (!look || !this.riderG) return;
    var shirt = this.riderG.getObjectByName("shirt");
    var head = this.riderG.getObjectByName("head");
    var hat = this.riderG.getObjectByName("hat");
    if (shirt && look.shirt) shirt.material.color.set(look.shirt);
    if (head && look.skin) head.material.color.set(look.skin);
    if (hat && look.hat) hat.material.color.set(look.hat);
  };

  World3D.prototype._syncProps = function (course, riderZ) {
    var THREE = this.THREE;
    var self = this;
    this._clearGroup(this.props);

    function addBox(x, y, z, w, h, d, mat) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y + h / 2, z);
      self.props.add(m);
      return m;
    }

    var i, o, z, gy;
    for (i = 0; i < course.obstacles.length; i++) {
      o = course.obstacles[i];
      z = o.x * S;
      if (z < riderZ - 8 || z > riderZ + LOOK) continue;
      gy = course.ground(o.x) * S;
      addBox((Math.sin(o.x * 0.07) * 1.6), gy, z, Math.max(0.4, o.w * S * 0.35), Math.max(0.5, o.h * S), Math.max(0.4, o.w * S * 0.5), this.obsMat[o.kind] || this.obsMat.cone);
    }
    for (i = 0; i < course.rails.length; i++) {
      o = course.rails[i];
      z = (o.x + o.w / 2) * S;
      if (z < riderZ - 8 || z > riderZ + LOOK) continue;
      gy = course.ground(o.x + o.w / 2) * S;
      addBox(0, gy + o.h * S * 0.5, z, 0.35, 0.18, Math.max(1, o.w * S), this.railMat);
    }
    for (i = 0; i < course.ramps.length; i++) {
      o = course.ramps[i];
      z = (o.x + o.w / 2) * S;
      if (z < riderZ - 8 || z > riderZ + LOOK) continue;
      gy = course.base(o.x) * S;
      var ramp = addBox(0, gy, z, ROAD_W * 0.72, Math.max(0.2, o.h * S), Math.max(1, o.w * S), this.rampMat);
      ramp.rotation.x = -Math.atan2(o.h * S, o.w * S);
    }
    for (i = 0; i < course.stickers.length; i++) {
      o = course.stickers[i];
      if (o.got) continue;
      z = o.x * S;
      if (z < riderZ - 4 || z > riderZ + LOOK) continue;
      gy = (o.ay != null ? o.ay : course.ground(o.x) + o.dy) * S;
      var sx = Math.sin(o.x * 0.11) * 1.4;
      addBox(sx, gy, z, 0.5, 0.5, 0.05, this.stickerRim);
      addBox(sx, gy, z, 0.38, 0.38, 0.09, this.stickerMats[Math.floor(Math.abs(o.x)) % this.stickerMats.length]);
    }
    for (i = 0; i < course.powers.length; i++) {
      o = course.powers[i];
      if (o.got) continue;
      z = o.x * S;
      if (z < riderZ - 4 || z > riderZ + LOOK) continue;
      gy = course.ground(o.x) * S + 1.2;
      addBox(0, gy, z, 0.45, 0.45, 0.45, this.pickMat);
    }
    for (i = 0; i < course.birds.length; i++) {
      o = course.birds[i];
      if (o.hit) continue;
      z = o.x * S;
      if (z < riderZ - 4 || z > riderZ + LOOK) continue;
      gy = course.ground(o.x) * S + o.dy * S;
      addBox(Math.sin(o.x) * 0.8, gy, z, 0.5, 0.25, 0.5, this.birdMat);
    }
  };

  /**
   * Sync one frame from the live Boardroom run.
   * opts: { course, rider, world, look, shake, punch, menu }
   */
  World3D.prototype.sync = function (opts) {
    if (!this.ok) return false;
    opts = opts || {};
    var course = opts.course;
    var rider = opts.rider;
    if (!course || !rider) return false;
    this._course = course;
    if (opts.world && opts.world !== this.world) this.setWorld(opts.world);

    var z = rider.x * S;
    var y = rider.y * S;
    var lat = (rider.lat || 0) + (rider.bal || 0) * 0.55;
    var air = Math.max(0, rider.y - course.ground(rider.x)) * S;

    this._rebuildTrack(z, false);
    this._syncProps(course, z);
    this._tintRider(opts.look);

    this.riderG.position.set(lat, y, z);
    var pitch = rider.grounded || rider.grind ? -Math.atan(course.slope(rider.x)) : -Math.atan2(rider.vy * S, Math.max(0.2, rider.v * S)) * 0.45;
    this.riderG.rotation.set(pitch, 0, -lat * 0.08 - (rider.bal || 0) * 0.25);
    if (this.boardG) {
      this.boardG.rotation.z = rider.trick && rider.trick.def && rider.trick.def.kind === "flip" ? (rider.trick.p || 0) * Math.PI * 2 : 0;
      this.boardG.rotation.y = rider.trick && rider.trick.def && rider.trick.def.kind === "shove" ? (rider.trick.p || 0) * Math.PI * 2 : 0;
    }
    if (rider.stun > 0) this.riderG.rotation.z += rider.bailSpin || 0;

    var camBack = BACK + Math.min(3.5, Math.max(0, (rider.v - 210) / 180));
    var camH = CAM_H + Math.min(2.2, air * 0.35) + (opts.punch || 0) * 2;
    var lookZ = z + 22 + Math.min(10, rider.v * S * 0.4);
    var lookY = y + 1.6 + Math.min(2, air * 0.25);
    var tx = lat * 0.35;
    var cx = lat * 0.15;
    var cy = y + camH;
    var cz = z - camBack;
    if (opts.shake) {
      cx += (Math.random() - 0.5) * opts.shake * 0.35;
      cy += (Math.random() - 0.5) * opts.shake * 0.25;
    }
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(tx, lookY, lookZ);
    this.camera.fov = 52 - Math.min(4, (opts.punch || 0) * 18);
    this.camera.updateProjectionMatrix();
    return true;
  };

  World3D.prototype.render = function () {
    if (!this.ok) return false;
    this.resize();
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
