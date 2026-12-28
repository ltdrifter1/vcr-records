/* WHITEOUT — the rider. A handful of boxes, posed procedurally. */
import * as THREE from "../vendor/three.module.min.js";

const lerp = (a, b, t) => a + (b - a) * t;

export const GRABS = {
  indy: { name: "INDY", pts: 150 },
  method: { name: "METHOD", pts: 220 },
  stale: { name: "STALEFISH", pts: 190 },
  nose: { name: "NOSE GRAB", pts: 170 },
  tail: { name: "TAIL GRAB", pts: 170 },
};

/* arm targets per grab: [front.x, front.z, back.x, back.z, board.x, board.z] */
const GRAB_POSE = {
  indy: [-0.9, -0.5, 0.75, 1.0, 0.0, 0.22],
  method: [-0.7, -1.15, -1.3, 0.9, -0.3, -0.45],
  stale: [1.0, 0.6, 0.7, -1.1, 0.1, -0.3],
  nose: [1.45, 0.25, -1.1, -0.6, 0.42, 0.0],
  tail: [1.0, -0.7, -1.45, 0.25, -0.42, 0.0],
};

export class Rider {
  constructor(scene) {
    const mat = (hex) => new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
    const M = {
      jacket: mat(0xa5843a), pants: mat(0x2b3636), boot: mat(0x171b1b), skin: mat(0xc7a58a),
      beanie: mat(0x7d3326), board: mat(0xd6d1c2), stripe: mat(0x7d3326), goggle: mat(0x1b2224), base: mat(0x39484b),
    };
    const box = (w, h, d, m, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      return mesh;
    };
    this.root = new THREE.Group();
    this.yaw = new THREE.Group();
    this.tilt = new THREE.Group();
    this.pivot = new THREE.Group(); // tricks rotate about the hips, not the snow
    this.inner = new THREE.Group();
    this.root.add(this.yaw); this.yaw.add(this.tilt); this.tilt.add(this.pivot); this.pivot.add(this.inner);
    this.pivot.position.y = 0.7; this.inner.position.y = -0.7;
    this.root.scale.setScalar(1.3);

    // board
    this.board = new THREE.Group();
    this.board.add(box(0.3, 0.05, 1.2, M.board, 0, 0.03, 0));
    this.board.add(box(0.3, 0.02, 1.2, M.base, 0, 0.0, 0));
    const nose = box(0.3, 0.05, 0.26, M.board, 0, 0.065, -0.71); nose.rotation.x = 0.42;
    const tail = box(0.3, 0.05, 0.26, M.board, 0, 0.065, 0.71); tail.rotation.x = -0.42;
    this.board.add(nose, tail, box(0.31, 0.055, 0.14, M.stripe, 0, 0.032, -0.42), box(0.31, 0.055, 0.05, M.stripe, 0, 0.032, -0.28));
    this.inner.add(this.board);

    // legs (scaled for crouch) and boots, riding on the board group
    this.legF = box(0.17, 1, 0.19, M.pants, 0, 0, -0.27);
    this.legB = box(0.17, 1, 0.19, M.pants, 0, 0, 0.27);
    this.board.add(box(0.22, 0.2, 0.3, M.boot, 0.02, 0.15, -0.27), box(0.22, 0.2, 0.3, M.boot, 0.02, 0.15, 0.27));
    this.inner.add(this.legF, this.legB);

    // torso, head, arms
    this.torso = new THREE.Group();
    this.torso.add(box(0.27, 0.56, 0.44, M.jacket, 0, 0.3, 0));
    this.torso.add(box(0.28, 0.1, 0.45, M.pants, 0, 0.02, 0));
    this.head = new THREE.Group();
    this.head.position.set(0.02, 0.72, 0);
    this.head.add(box(0.21, 0.21, 0.21, M.skin), box(0.24, 0.12, 0.24, M.beanie, 0, 0.13, 0), box(0.04, 0.08, 0.19, M.goggle, 0.105, 0.02, 0));
    this.torso.add(this.head);
    const arm = (z) => {
      const g = new THREE.Group();
      g.position.set(0, 0.52, z);
      g.add(box(0.11, 0.46, 0.11, M.jacket, 0, -0.23, 0), box(0.12, 0.1, 0.12, M.boot, 0, -0.5, 0));
      this.torso.add(g);
      return g;
    };
    this.armF = arm(-0.27);
    this.armB = arm(0.27);
    this.inner.add(this.torso);

    // contact shadow
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 8),
      new THREE.MeshBasicMaterial({ color: 0x1b2a30, transparent: true, opacity: 0.4, depthWrite: false, fog: true })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.renderOrder = 2;
    scene.add(this.shadow);
    scene.add(this.root);

    this.s = { crouch: 0.2, roll: 0, pitch: 0, grab: 0, fx: 0.6, fz: 0, bx: -0.6, bz: 0, kx: 0, kz: 0, tumble: 0, tx: 0, tz: 0, headY: 0.9 };
  }

  /* st: the game's rider state. groundY/normal pitch come from the world. */
  pose(st, dt, groundY, slopePitch) {
    const s = this.s;
    const k = (r) => Math.min(1, dt * r);
    const air = !st.grounded;
    const crashed = st.crash > 0;

    // targets
    let crouch = st.tuck ? 0.85 : 0.22 + Math.min(0.25, Math.abs(st.steer) * 0.25);
    if (air) crouch = 0.35 + 0.5 * s.grab;
    crouch = Math.max(crouch, st.squash);
    if (st.preload > 0) crouch = 0.95;
    const speedK = Math.min(1, st.v / 22);
    let roll = air ? -st.steer * 0.15 : -st.steer * (0.25 + 0.42 * speedK);
    let pitch = air ? Math.atan2(st.vy, Math.max(8, st.v)) * 0.45 : slopePitch;
    let fx = air ? 1.2 : 0.75, fz = air ? -0.5 : -0.25 - st.steer * 0.25;
    let bx = air ? -1.2 : -0.75, bz = air ? 0.5 : 0.25 - st.steer * 0.25;
    let kx = 0, kz = 0;
    if (st.tuck && !air) { fx = -0.5; fz = 0.9; bx = 0.5; bz = 0.9; }
    const gTarget = st.grab ? 1 : 0;
    s.grab = lerp(s.grab, gTarget, k(16));
    const gp = GRAB_POSE[st.grabType] || GRAB_POSE.indy;
    if (s.grab > 0.01) {
      fx = lerp(fx, gp[0], s.grab); fz = lerp(fz, gp[1], s.grab);
      bx = lerp(bx, gp[2], s.grab); bz = lerp(bz, gp[3], s.grab);
      kx = gp[4] * s.grab; kz = gp[5] * s.grab;
    }
    if (crashed) { crouch = 0.5; roll = 0; fx = 2.2; fz = -1.2; bx = -2.2; bz = 1.2; }

    s.crouch = lerp(s.crouch, crouch, k(crouch > s.crouch ? 22 : 9));
    s.roll = lerp(s.roll, roll, k(11));
    s.pitch = lerp(s.pitch, pitch, k(air ? 6 : 14));
    s.fx = lerp(s.fx, fx, k(14)); s.fz = lerp(s.fz, fz, k(14));
    s.bx = lerp(s.bx, bx, k(14)); s.bz = lerp(s.bz, bz, k(14));
    s.kx = lerp(s.kx, kx, k(14)); s.kz = lerp(s.kz, kz, k(14));

    // tumble
    if (crashed) { s.tx += dt * (9 + st.v * 0.25); s.tz += dt * 5.5; s.tumble = 1; }
    else if (s.tumble > 0) { s.tumble = Math.max(0, s.tumble - dt * 6); s.tx = lerp(s.tx, Math.round(s.tx / 6.2832) * 6.2832, k(14)); s.tz = lerp(s.tz, Math.round(s.tz / 6.2832) * 6.2832, k(14)); if (s.tumble === 0) { s.tx = 0; s.tz = 0; } }

    // apply
    this.root.position.set(st.x, st.y + 0.02, -st.d);
    this.yaw.rotation.y = -st.ph + (st.sw ? Math.PI : 0);
    this.tilt.rotation.set(st.sw ? -s.pitch : s.pitch, 0, st.sw ? -s.roll : s.roll);
    this.pivot.rotation.set(-st.flip * (st.sw ? -1 : 1) + s.tx, -st.spin, s.tz, "YXZ");

    const hip = 0.64 - 0.3 * s.crouch;
    const legH = hip - 0.2;
    this.legF.scale.y = legH; this.legF.position.y = 0.22 + legH / 2;
    this.legB.scale.y = legH; this.legB.position.y = 0.22 + legH / 2;
    this.torso.position.y = hip;
    this.torso.rotation.set(0, 0, -0.18 - 0.62 * s.crouch - s.grab * 0.2);
    this.head.rotation.set(0, 0.95, 0.12 + 0.5 * s.crouch);
    this.armF.rotation.set(s.fx, 0, s.fz);
    this.armB.rotation.set(s.bx, 0, s.bz);
    this.board.rotation.set(s.kx, 0, s.kz);
    s.headY = hip + 0.8;

    // shadow sticks to the snow and shrinks with height
    const alt = Math.max(0, st.y - groundY);
    const sc = Math.max(0.35, 1.25 - alt * 0.06);
    this.shadow.position.set(st.x, groundY + 0.06, -st.d);
    this.shadow.scale.set(sc * 0.8, sc * 1.25, 1);
    this.shadow.rotation.set(-Math.PI / 2 + slopePitch, 0, st.ph, "YXZ");
    this.shadow.material.opacity = Math.max(0.12, 0.42 - alt * 0.02);

    // flicker while invulnerable
    const blink = st.invuln > 0 && st.invuln < 5 && !crashed && Math.floor(st.invuln * 14) % 2 === 1;
    this.root.visible = !this.hidden && !blink;
  }

  show(v) { this.hidden = !v; this.root.visible = v; this.shadow.visible = v; }
}
