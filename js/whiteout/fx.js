/* WHITEOUT — the tape. Low-resolution render target, a VHS pass, and the
   weather: sky, far peaks, snowfall, spray, the board's track, the slide. */
import * as THREE from "../vendor/three.module.min.js";
import { PAL, mulberry32 } from "./world.js";

const POST_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTime, uFish, uChroma, uWhite, uNoise, uAspect, uDim, uRush;
varying vec2 vUv;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

void main(){
  // fisheye: pin the left/right edge midpoints, let the corners fall off the lens
  vec2 c = vUv - 0.5; c.x *= uAspect;
  float r2 = dot(c, c);
  float edge = uAspect * uAspect * 0.25;
  c *= (1.0 + uFish * r2) / (1.0 + uFish * edge);
  c.x /= uAspect;
  vec2 uv = c + 0.5;

  // tape wobble, per scanline
  float line = floor(uv.y * uRes.y);
  float tick = floor(uTime * 30.0);
  uv.x += (hash(vec2(line, tick)) - 0.5) * 0.0022 * uNoise;
  uv.x += sin(uv.y * 5.0 + uTime * 1.1) * 0.0006;
  // head-switch tear along the bottom of the frame
  float tear = smoothstep(0.03, 0.0, vUv.y);
  uv.x += tear * (0.012 + 0.02 * hash(vec2(tick, 3.0)));

  vec2 px = (floor(uv * uRes) + 0.5) / uRes;
  float ca = uChroma * (0.5 + r2 * 2.6) / uRes.x;
  vec3 col;
  col.r = texture2D(tScene, px + vec2(ca, 0.0)).r;
  col.g = texture2D(tScene, px).g;
  col.b = texture2D(tScene, px - vec2(ca, 0.0)).b;
  // going fast: the edges of the frame stream away from where you are headed
  float rush = uRush * smoothstep(0.05, 0.42, r2);
  if (rush > 0.02) {
    vec2 dir = (uv - vec2(0.5, 0.56)) * rush;
    vec3 acc = col;
    for (int i = 1; i < 5; i++) acc += texture2D(tScene, (floor((uv - dir * float(i) * 0.034) * uRes) + 0.5) / uRes).rgb;
    col = mix(col, acc / 5.0, min(1.0, rush * 1.6));
  }
  // chroma is smeared along the line, luma stays sharp
  vec3 w = vec3(0.299, 0.587, 0.114);
  vec3 l1 = texture2D(tScene, px - vec2(1.0 / uRes.x, 0.0)).rgb;
  vec3 l2 = texture2D(tScene, px - vec2(2.0 / uRes.x, 0.0)).rgb;
  float luma = dot(col, w);
  vec3 chroma = (col - luma) * 0.5 + (l1 - dot(l1, w)) * 0.3 + (l2 - dot(l2, w)) * 0.2;
  col = luma + chroma;

  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  // washed-out grade: pull saturation, lift the blacks, cool the shadows
  float L = dot(col, w);
  col = mix(vec3(L), col, 0.8);
  col = col * 0.88 + 0.07;
  col += (1.0 - L) * vec3(-0.012, 0.004, 0.02);
  col = mix(col, vec3(0.94, 0.955, 0.96), uWhite);

  // 15-bit colour with an ordered dither, per rendered pixel
  vec2 pc = floor(uv * uRes);
  float b = mod(pc.x, 2.0) * 2.0 + mod(pc.y, 2.0) * 3.0 - mod(pc.x, 2.0) * mod(pc.y, 2.0) * 4.0;
  col = floor(col * 31.0 + (b + 0.5) / 4.0) / 31.0;

  // scanlines sit between rendered rows
  float sl = 0.5 - 0.5 * cos(6.2831853 * uv.y * uRes.y);
  col *= 0.9 + 0.1 * sl;
  col += (hash(pc + tick) - 0.5) * 0.055 * uNoise;
  col = mix(col, vec3(hash(vec2(pc.x * 0.37 + tick, line))), tear * 0.55);

  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float vig = 1.0 - 0.42 * pow(length((vUv - 0.5) * vec2(1.0, 0.86)) * 1.25, 2.6);
  gl_FragColor = vec4(col * inside * vig * uDim, 1.0);
}`;

export class Tape {
  constructor(renderer) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(320, 240, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, depthBuffer: true,
    });
    this.u = {
      tScene: { value: this.rt.texture }, uRes: { value: new THREE.Vector2(320, 240) }, uTime: { value: 0 },
      uFish: { value: 0.05 }, uChroma: { value: 0.6 }, uWhite: { value: 0 }, uNoise: { value: 1 }, uAspect: { value: 1.6 }, uDim: { value: 1 }, uRush: { value: 0 },
    };
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: POST_FRAG,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.px = 3;
  }
  /* Pick an integer pixel size so the picture is ~280 lines tall. */
  resize(w, h) {
    const px = Math.max(2, Math.round(h / 280));
    const rw = Math.max(64, Math.ceil(w / px)), rh = Math.max(64, Math.ceil(h / px));
    this.px = px;
    this.rt.setSize(rw, rh);
    this.u.uRes.value.set(rw, rh);
    this.u.uAspect.value = rw / rh;
    return px;
  }
  render(scene, camera, time) {
    this.u.uTime.value = time % 600;
    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}

/* --- sky and far peaks ------------------------------------------------------ */
export class Backdrop {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    // sky: a dome with a grey gradient baked into its vertices
    const sky = new THREE.SphereGeometry(1800, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const p = sky.attributes.position, c = new Float32Array(p.count * 3), tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = Math.max(0, Math.min(1, p.getY(i) / 1100));
      tmp.copy(PAL.fog).lerp(PAL.skyTop, Math.pow(t, 0.7));
      c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
    }
    sky.setAttribute("color", new THREE.BufferAttribute(c, 3));
    const skyMesh = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    skyMesh.renderOrder = -10;
    this.sky = skyMesh;
    this.group.add(skyMesh);
    this.rings = new THREE.Group();
    this.rings.add(this._ring(1600, 84, 200, 640, 0.8, 7), this._ring(1100, 72, 120, 400, 0.66, 23), this._ring(760, 64, 60, 220, 0.5, 51));
    this.group.add(this.rings);
  }
  /* A low-poly ridgeline, pre-faded toward the fog instead of fogged:
     snow up top, rock below, feet dissolving into the mist. */
  _ring(radius, n, hMin, hMax, haze, seed) {
    const R = mulberry32(seed);
    const ph = [R() * 6.28, R() * 6.28, R() * 6.28];
    const rock = new THREE.Color(0x56646a), snow = new THREE.Color(0xe4e9ea);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      let v = 0.42 * (0.5 + 0.5 * Math.sin(a * 3 + ph[0])) + 0.34 * Math.abs(Math.sin(a * 6.5 + ph[1])) + 0.24 * Math.abs(Math.sin(a * 15 + ph[2]));
      v = Math.max(0, Math.min(1, v + (R() - 0.5) * 0.22));
      pts.push([Math.sin(a) * radius, hMin + (hMax - hMin) * v, -Math.cos(a) * radius]);
    }
    const pos = [], colr = [];
    const push = (v, c) => { pos.push(v[0], v[1], v[2]); colr.push(c.r, c.g, c.b); };
    const shade = (base, k) => base.clone().multiplyScalar(k).lerp(PAL.fog, haze);
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const lit = (b[1] > a[1] ? 0.74 : 1.0) + (R() - 0.5) * 0.1; // one side of every peak sits in shade
      const top = shade(snow, lit), mid = shade(rock, lit), low = PAL.fog;
      const am = [a[0], a[1] * 0.56, a[2]], bm = [b[0], b[1] * 0.56, b[2]];
      const a0 = [a[0], -60, a[2]], b0 = [b[0], -60, b[2]];
      push(a, top); push(b, top); push(am, mid);
      push(b, top); push(bm, mid); push(am, mid);
      push(am, mid); push(bm, mid); push(a0, low);
      push(bm, mid); push(b0, low); push(a0, low);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colr), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    m.renderOrder = -5;
    m.frustumCulled = false;
    return m;
  }
  follow(cam, slopeY) {
    this.group.position.set(cam.position.x, slopeY, cam.position.z);
  }
}

/* --- particles ---------------------------------------------------------------- */
export class Snowfall {
  constructor(scene, count = 420) {
    this.n = count;
    this.box = 46;
    const R = mulberry32(77);
    this.off = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) this.off[i] = R() * this.box;
    this.pos = new Float32Array(count * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf2f5f5, size: 1.6, sizeAttenuation: false, fog: true, transparent: true, opacity: 0.85, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.t = 0;
  }
  update(dt, cam, wind) {
    this.t += dt;
    const B = this.box, o = this.off, p = this.pos, t = this.t;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    for (let i = 0; i < this.n; i++) {
      const j = i * 3;
      const fall = 2.2 + (i % 5) * 0.5;
      let x = o[j] + Math.sin(t * 0.7 + i) * 0.6 + wind * t * 0.4;
      let y = o[j + 1] - t * fall;
      let z = o[j + 2];
      p[j] = cx + (((x - cx) % B) + B) % B - B / 2;
      p[j + 1] = cy + (((y - cy) % B) + B) % B - B / 2;
      p[j + 2] = cz + (((z - cz) % B) + B) % B - B / 2 - 6;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

export class Spray {
  constructor(scene, count = 520, color = 0xeef2f3, cap = "5.0") {
    this.n = count;
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.i = 0;
    for (let i = 0; i < count; i++) this.pos[i * 3 + 1] = -99999;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.34, sizeAttenuation: true, fog: true, transparent: true, opacity: 0.9, depthWrite: false }));
    // powder reads as chunks, not billboards: cap how big one gets next to the lens
    this.points.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <logdepthbuf_vertex>", "gl_PointSize = min( gl_PointSize, " + cap + " );\n#include <logdepthbuf_vertex>"); };
    this.points.material.customProgramCacheKey = () => "spray" + cap;
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, n, spread, life) {
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % this.n;
      const j = i * 3;
      this.pos[j] = x + (Math.random() - 0.5) * 0.5; this.pos[j + 1] = y + Math.random() * 0.2; this.pos[j + 2] = z + (Math.random() - 0.5) * 0.5;
      this.vel[j] = vx + (Math.random() - 0.5) * spread; this.vel[j + 1] = vy + Math.random() * spread * 0.7; this.vel[j + 2] = vz + (Math.random() - 0.5) * spread;
      this.life[i] = life * (0.6 + Math.random() * 0.6);
    }
  }
  update(dt) {
    const p = this.pos, v = this.vel, L = this.life;
    for (let i = 0; i < this.n; i++) {
      if (L[i] <= 0) continue;
      const j = i * 3;
      L[i] -= dt;
      if (L[i] <= 0) { p[j + 1] = -99999; continue; }
      v[j + 1] -= 9 * dt;
      const drag = 1 - 1.6 * dt;
      v[j] *= drag; v[j + 2] *= drag;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
  clear() { this.life.fill(0); for (let i = 0; i < this.n; i++) this.pos[i * 3 + 1] = -99999; this.points.geometry.attributes.position.needsUpdate = true; }
}

/* The line the board leaves in the snow: a cut in shade with the snow it threw heaped either side. */
export class Trail {
  constructor(scene, len = 90) {
    this.len = len;
    this.k = 0.55;
    this.gap = 0.7; // metres between samples
    this.pts = []; // {x,y,z,nx,nz,a}
    this.pos = new Float32Array(len * 6 * 3);
    this.col = new Float32Array(len * 6 * 4);
    const idx = [];
    for (let i = 0; i < len - 1; i++) for (const k of [0, 2, 4]) { const a = i * 6 + k; idx.push(a, a + 1, a + 6, a + 1, a + 7, a + 6); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
    g.setIndex(idx);
    this.c = new THREE.Color(0x8ba4b3); this.b = new THREE.Color(0xffffff);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.acc = 0;
  }
  clear() { this.pts.length = 0; this._write(); }
  /* on=false leaves a gap (airborne). width grows with edge pressure. */
  add(x, y, z, dirx, dirz, on, width) {
    const last = this.pts[this.pts.length - 1];
    if (last) {
      const dx = x - last.x, dz = z - last.z;
      if (dx * dx + dz * dz < this.gap * this.gap) return;
    }
    this.pts.push({ x, y: y + 0.07, z, nx: -dirz, nz: dirx, a: on ? 1 : 0, w: width });
    if (this.pts.length > this.len) this.pts.shift();
    this._write();
  }
  _write() {
    const P = this.pts, n = P.length, pos = this.pos, col = this.col;
    for (let i = 0; i < this.len; i++) {
      const q = P[Math.min(i, n - 1)];
      const j = i * 18, k = i * 24;
      if (!q) { pos.fill(0, j, j + 18); col.fill(0, k, k + 24); continue; }
      const fade = i < n ? q.a * Math.min(1, i / 12) * this.k : 0;
      const prev = P[Math.min(Math.max(i - 1, 0), n - 1)];
      const a = prev && prev.a === 0 ? 0 : fade;
      const w = q.w, e = w + 0.16 + w * 0.5;
      for (let m = 0; m < 6; m++) {
        const o = [e, w * 0.92, w, -w, -w * 0.92, -e][m], c = m === 2 || m === 3 ? this.c : this.b, z = j + m * 3, y = k + m * 4;
        pos[z] = q.x + q.nx * o; pos[z + 1] = q.y + (m === 1 || m === 4 ? 0.07 : 0); pos[z + 2] = q.z + q.nz * o;
        col[y] = c.r; col[y + 1] = c.g; col[y + 2] = c.b; col[y + 3] = m === 0 || m === 5 ? 0 : m === 1 || m === 4 ? a * 1.5 : a;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

/* The slide: a rolling wall of powder that follows you down. */
export class Slide {
  constructor(scene) {
    this.n = 26;
    const g = new THREE.IcosahedronGeometry(1, 1);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xeef1f2, flatShading: true, fog: true }), this.n);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  update(time, world, d) {
    const bx = world.base(d);
    for (let i = 0; i < this.n; i++) {
      const row = i % 2, k = Math.floor(i / 2);
      const u = (k - 6) * 11 + Math.sin(i * 12.9) * 4;
      const dd = d - row * 9 - 3 + Math.sin(time * 1.3 + i) * 1.5;
      const y = world.heightAt(bx + u, dd);
      const sc = 9 + 4 * Math.sin(i * 7.1) + Math.sin(time * 2.2 + i * 1.7) * 1.4 + row * 4;
      this.p.set(bx + u, y + sc * 0.45, -dd);
      this.e.set(time * 0.9 + i, i, time * 0.5);
      this.q.setFromEuler(this.e);
      this.s.set(sc, sc * 0.85, sc);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /* The same wall on open ground, facing whichever way it is running. */
  at(time, world, x, d, th) {
    const sn = Math.sin(th), cs = Math.cos(th);
    for (let i = 0; i < this.n; i++) {
      const row = i % 2, k = Math.floor(i / 2), u = (k - 6) * 6 + Math.sin(i * 12.9) * 3, b = row * 7 + 3 + Math.abs(k - 6) * 1.6;
      const px = x + cs * u - sn * b, pd = d - sn * u - cs * b, sc = 5.5 + 2.4 * Math.sin(i * 7.1) + Math.sin(time * 2.2 + i * 1.7) + row * 2;
      this.p.set(px, world.heightAt(px, pd) + sc * 0.4, -pd);
      this.q.setFromEuler(this.e.set(time * 0.9 + i, i, time * 0.5));
      this.m.compose(this.p, this.q, this.s.set(sc, sc * 0.8, sc));
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
