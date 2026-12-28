/* WHITEOUT — the rider. A handful of boxes, posed procedurally. */
import * as THREE from "../vendor/three.module.min.js";

const UP = new THREE.Vector3(0, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;

export const GRABS = {
  indy: { name: "INDY", pts: 150 },
  method: { name: "METHOD", pts: 220 },
  stale: { name: "STALEFISH", pts: 190 },
  nose: { name: "NOSE GRAB", pts: 170 },
  tail: { name: "TAIL GRAB", pts: 170 },
};

/* per grab: arms [front.x, front.z, back.x, back.z], then how the board swings off the
   hips [pitch, twist, roll], then what boning it out adds [pitch, twist, roll, torso twist,
   front.x, front.z, back.x, back.z] */
const GRAB_POSE = {
  indy: [-0.9, -0.5, 0.75, 1.0, 0.0, 0.0, 0.22, 0.42, 0.55, 0.2, -0.45, -0.9, -0.5, 0.1, 0.1],
  method: [-0.7, -1.15, -1.3, 0.9, -0.3, 0.0, -0.45, -0.3, -0.7, -0.42, 0.5, -0.2, -0.25, -0.9, 0.5],
  stale: [1.0, 0.6, 0.7, -1.1, 0.1, 0.0, -0.3, 0.35, -0.55, -0.3, 0.4, 0.7, 0.5, 0.1, -0.2],
  nose: [1.45, 0.25, -1.1, -0.6, 0.42, 0.0, 0.0, 0.5, 0.3, 0.12, -0.25, 0.1, 0.1, -0.7, -0.5],
  tail: [1.0, -0.7, -1.45, 0.25, -0.42, 0.0, 0.0, -0.5, -0.3, -0.12, 0.25, 0.7, -0.5, -0.1, 0.1],
};

export class Rider {
  constructor(scene) {
    const mat = (hex) => new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
    const M = {
      jacket: mat(0xa5843a), pants: mat(0x2b3636), boot: mat(0x171b1b), skin: mat(0xc7a58a), tee: mat(0xd9d5c6),
      beanie: mat(0x7d3326), board: mat(0xd6d1c2), stripe: mat(0x7d3326), goggle: mat(0x1b2224), base: mat(0x39484b), mask: mat(0x232c2e),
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

    // everything below the belt swings off the hips as one piece: that is what a tweak is
    this.lower = new THREE.Group();
    this.lowerIn = new THREE.Group();
    this.lower.add(this.lowerIn);
    this.inner.add(this.lower);

    // board
    this.board = new THREE.Group();
    this.board.add(box(0.3, 0.05, 1.2, M.board, 0, 0.03, 0));
    this.board.add(box(0.3, 0.02, 1.2, M.base, 0, 0.0, 0));
    const nose = box(0.3, 0.05, 0.26, M.board, 0, 0.065, -0.71); nose.rotation.x = 0.42;
    const tail = box(0.3, 0.05, 0.26, M.board, 0, 0.065, 0.71); tail.rotation.x = -0.42;
    this.board.add(nose, tail, box(0.31, 0.055, 0.14, M.stripe, 0, 0.032, -0.42), box(0.31, 0.055, 0.05, M.stripe, 0, 0.032, -0.28));
    this.board.add(box(0.22, 0.2, 0.3, M.boot, 0.02, 0.15, -0.27), box(0.22, 0.2, 0.3, M.boot, 0.02, 0.15, 0.27));
    // baggy cuffs stacked over the boots
    this.board.add(box(0.27, 0.13, 0.3, M.pants, 0.0, 0.29, -0.27), box(0.27, 0.13, 0.3, M.pants, 0.0, 0.29, 0.27));
    this.lowerIn.add(this.board);

    // legs (scaled for crouch): wide, loose
    this.legF = box(0.23, 1, 0.26, M.pants, 0, 0, -0.26);
    this.legB = box(0.23, 1, 0.26, M.pants, 0, 0, 0.26);
    this.lowerIn.add(this.legF, this.legB);

    // torso: boxy jacket, tall tee hanging out underneath, hood on the back
    this.torso = new THREE.Group();
    this.torso.add(box(0.31, 0.5, 0.5, M.jacket, 0, 0.33, 0));
    this.torso.add(box(0.29, 0.2, 0.47, M.tee, 0, 0.02, 0));
    this.torso.add(box(0.12, 0.2, 0.3, M.jacket, -0.17, 0.52, 0));
    this.head = new THREE.Group();
    this.head.position.set(0.02, 0.72, 0);
    this.head.add(
      box(0.21, 0.21, 0.21, M.skin),
      box(0.225, 0.1, 0.225, M.mask, 0.005, -0.065, 0), // face mask
      box(0.25, 0.13, 0.25, M.beanie, 0, 0.12, 0),
      box(0.19, 0.08, 0.19, M.beanie, -0.03, 0.2, 0), // slouch
      box(0.05, 0.085, 0.2, M.goggle, 0.105, 0.03, 0),
      box(0.23, 0.04, 0.235, M.goggle, 0, 0.035, 0) // strap
    );
    this.torso.add(this.head);
    const arm = (z) => {
      const g = new THREE.Group();
      g.position.set(0, 0.52, z);
      g.add(box(0.14, 0.44, 0.14, M.jacket, 0, -0.22, 0), box(0.15, 0.13, 0.15, M.boot, 0, -0.5, 0));
      this.torso.add(g);
      return g;
    };
    this.armF = arm(-0.3);
    this.armB = arm(0.3);
    this.inner.add(this.torso);

    // touring kit: a pack, two halves of a board under skins, a pole in each hand
    this.pack = box(0.17, 0.42, 0.34, mat(0x2f5f66), -0.24, 0.34, 0);
    this.torso.add(this.pack);
    this.walk = new THREE.Group();
    const M2 = { skin: mat(0x8a4a2c) };
    this.skis = [-1, 1].map((sd) => {
      const g = new THREE.Group();
      const tip = box(0.15, 0.045, 0.24, M.board, 0, 0.065, -0.7); tip.rotation.x = 0.42;
      g.add(box(0.15, 0.05, 1.24, M.board, 0, 0.035, 0), box(0.15, 0.02, 1.24, M2.skin, 0, 0, 0), tip, box(0.155, 0.055, 0.12, M.stripe, 0, 0.037, -0.42), box(0.17, 0.2, 0.32, M.boot, 0, 0.16, 0));
      g.position.x = sd * 0.14;
      const leg = box(0.2, 1, 0.22, M.pants, 0, 0, 0);
      this.walk.add(g, leg);
      return { g, leg, sd };
    });
    this.poles = [this.armF, this.armB].map((a) => { const p = box(0.035, 1.05, 0.035, M.boot, 0.02, -0.92, 0); a.add(p); return p; });
    this.inner.add(this.walk);
    this.gear(false, "ride");

    // contact shadow
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 8),
      new THREE.MeshBasicMaterial({ color: 0x1b2a30, transparent: true, opacity: 0.4, depthWrite: false, fog: true })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.renderOrder = 2;
    scene.add(this.shadow);
    scene.add(this.root);

    this._n = new THREE.Vector3();
    this.t = 0;
    this.s = {
      crouch: 0.2, roll: 0, pitch: 0, grab: 0, bone: 0, fx: 0.4, fz: 0, bx: -0.4, bz: 0, kx: 0, ky: 0, kz: 0, tw: 0, lean: 0, press: 0,
      tumble: 0, tx: 0, tz: 0, headY: 0.9,
    };
  }

  gear(pack, kit) {
    this.pack.visible = pack;
    const w = (this.walking = kit === "skin");
    this.lower.visible = !w; this.walk.visible = w;
    for (const p of this.poles) p.visible = w;
  }
  /* st: the game's rider state. groundY/normal pitch come from the world. */
  pose(st, dt, groundY, slopePitch) {
    const s = this.s;
    const k = (r) => Math.min(1, dt * r);
    const air = !st.grounded;
    const crashed = st.crash > 0;
    this.t += dt;
    const speedK = Math.min(1, st.v / 22);
    const lay = st.lay || 0, bang = st.bang || 0;
    const sgn = st.steer < 0 ? -1 : 1;

    // targets: quiet upper body, hands low. Style is doing less.
    const bob = Math.sin(this.t * 7.3) * 0.025 * speedK;
    let crouch = st.tuck ? 0.85 : 0.26 + Math.min(0.3, Math.abs(st.steer) * 0.3) + lay * 0.3 + bob;
    let roll = -st.steer * (0.25 + 0.42 * speedK) - sgn * lay * (sgn > 0 ? 0.1 : 0.3);
    let pitch = slopePitch;
    let fx = 0.42 + bob * 2, fz = -0.1 - st.steer * 0.3;
    let bx = -0.5 - bob * 2, bz = 0.12 - st.steer * 0.3;
    let kx = 0, ky = 0, kz = 0, tw = 0, lean = 0, press = 0, up = 0;
    if (!air) {
      if (st.bank) roll += Math.atan(st.bank) * 0.55; // stand on a side slope, not through it
      // laid over: the inside hand goes down to the snow
      if (lay > 0.01) {
        if (sgn < 0) { fz -= lay * 1.5; fx += lay * 0.3; bz -= lay * 0.5; } // heelside: front hand drags behind
        else { bz += lay * 1.1; bx += lay * 0.35; fz += lay * 0.7; up = lay * 0.5; crouch -= lay * 0.12; } // toeside: chest up, reach for it
      }
      if (st.duck) { crouch = 1.15; lean = 0.25; }
      if (st.tuck) { fx = -0.5; fz = 0.9; bx = 0.5; bz = 0.9; }
      if (st.butter) {
        press = st.butter === "nose" ? 1 : -1;
        crouch = 0.42; lean = -press * 0.5;
        fx = 0.9; fz = 0.5 * press; bx = -0.9; bz = 0.5 * press;
      }
      // afterbang: stomp it, then act like nothing happened
      if (bang > 0.01) {
        crouch = Math.max(crouch, 0.3 + 0.35 * bang);
        lean += 0.32 * bang;
        fx = lerp(fx, 0.12, bang); fz = lerp(fz, -0.25, bang); bx = lerp(bx, -0.1, bang); bz = lerp(bz, -0.3, bang);
      }
    } else {
      crouch = 0.5 + 0.38 * s.grab;
      roll = -st.steer * 0.15;
      pitch = Math.atan2(st.vy, Math.max(8, st.v)) * 0.45;
      fx = 0.7; fz = -0.25; bx = -0.8; bz = 0.3;
      if (st.rot) { fx = 0.35; fz = 0.75; bx = -0.3; bz = 0.7; crouch = 0.62; } // wrapped up tight
      ky = (st.shifty || 0) * 0.85; tw = -(st.shifty || 0) * 0.6;
    }
    s.grab = lerp(s.grab, st.grab ? 1 : 0, k(16));
    s.bone = lerp(s.bone, st.grab ? st.bone || 0 : 0, k(st.grab ? 9 : 14));
    const gp = GRAB_POSE[st.grabType] || GRAB_POSE.indy;
    if (s.grab > 0.01) {
      const g = s.grab, b = s.bone;
      fx = lerp(fx, gp[0] + gp[11] * b, g); fz = lerp(fz, gp[1] + gp[12] * b, g);
      bx = lerp(bx, gp[2] + gp[13] * b, g); bz = lerp(bz, gp[3] + gp[14] * b, g);
      kx += (gp[4] + gp[7] * b) * g; ky += (gp[5] + gp[8] * b) * g; kz += (gp[6] + gp[9] * b) * g;
      tw += gp[10] * b * g;
    }
    if (crashed) { crouch = 0.5; roll = 0; fx = 2.2; fz = -1.2; bx = -2.2; bz = 1.2; kx = ky = kz = tw = lean = press = 0; }

    s.crouch = lerp(s.crouch, crouch, k(crouch > s.crouch ? 22 : 9));
    s.roll = lerp(s.roll, roll, k(11));
    s.pitch = lerp(s.pitch, pitch, k(air ? 6 : 14));
    s.fx = lerp(s.fx, fx, k(12)); s.fz = lerp(s.fz, fz, k(12));
    s.bx = lerp(s.bx, bx, k(12)); s.bz = lerp(s.bz, bz, k(12));
    s.kx = lerp(s.kx, kx, k(13)); s.ky = lerp(s.ky, ky, k(13)); s.kz = lerp(s.kz, kz, k(13));
    s.tw = lerp(s.tw, tw, k(11)); s.lean = lerp(s.lean, lean, k(9)); s.press = lerp(s.press, press, k(12)); s.up = lerp(s.up || 0, up, k(9));

    // tumble
    if (crashed) { s.tx += dt * (9 + st.v * 0.25); s.tz += dt * 5.5; s.tumble = 1; }
    else if (s.tumble > 0) { s.tumble = Math.max(0, s.tumble - dt * 6); s.tx = lerp(s.tx, Math.round(s.tx / 6.2832) * 6.2832, k(14)); s.tz = lerp(s.tz, Math.round(s.tz / 6.2832) * 6.2832, k(14)); if (s.tumble === 0) { s.tx = 0; s.tz = 0; } }

    // apply
    const lift = Math.abs(s.press) * 0.2;
    this.root.position.set(st.x, st.y + 0.02 + lift - (st.sink || 0), -st.d);
    this.yaw.rotation.y = -st.ph + (st.sw ? Math.PI : 0);
    this.tilt.rotation.set(st.sw ? -s.pitch : s.pitch, 0, st.sw ? -s.roll : s.roll);
    this.pivot.rotation.set(-st.flip * (st.sw ? -1 : 1) + s.tx, -st.spin - (st.bspin || 0), s.tz, "YXZ");

    const hip = 0.64 - 0.3 * s.crouch;
    const legH = hip - 0.2;
    this.legF.scale.y = legH; this.legF.position.y = 0.22 + legH / 2;
    this.legB.scale.y = legH; this.legB.position.y = 0.22 + legH / 2;
    this.lower.position.y = hip; this.lowerIn.position.y = -hip;
    this.lower.rotation.set(s.kx - s.press * 0.4, s.ky, s.kz, "YXZ");
    this.torso.position.set(0, hip, -s.press * 0.2);
    this.torso.rotation.set(s.lean, s.tw, -0.18 - 0.62 * s.crouch - s.grab * 0.2 + s.bone * 0.12 + s.up);
    this.head.rotation.set(0, 0.95 - s.tw * 0.7, 0.12 + 0.5 * s.crouch);
    this.armF.rotation.set(s.fx, 0, s.fz);
    this.armB.rotation.set(s.bx, 0, s.bz);
    s.headY = hip + 0.8;
    if (this.walking) {
      // face the way you are going and kick the heels through
      const a = Math.sin((st.stride || 0) * Math.PI), sw = Math.max(-1, Math.min(1, a)), go = Math.min(1, Math.abs(st.v) / 3);
      this.yaw.rotation.y = -st.ph;
      this.tilt.rotation.set(slopePitch * 0.9, 0, -st.steer * 0.06);
      this.pivot.rotation.set(0, 0, 0);
      for (const k of this.skis) {
        const z = -sw * k.sd * 0.34 * go;
        k.g.position.z = z;
        k.leg.scale.y = 0.5; k.leg.position.set(k.sd * 0.13, 0.46, z * 0.5); k.leg.rotation.x = -z * 1.1;
      }
      this.torso.position.set(0, 0.66, -0.05);
      this.torso.rotation.set(-0.3 - slopePitch * 0.5, Math.PI / 2, 0, "XYZ");
      this.head.rotation.set(0, 0, 0.05);
      this.armF.rotation.set(-0.12, 0, 0.45 + sw * 0.6 * go);
      this.armB.rotation.set(0.12, 0, 0.45 - sw * 0.6 * go);
    }

    // shadow sticks to the snow and shrinks with height
    const alt = Math.max(0, st.y - groundY);
    const sc = Math.max(0.35, 1.25 - alt * 0.06);
    this.shadow.position.set(st.x, groundY + 0.06, -st.d);
    this.shadow.scale.set(sc * 0.8, sc * 1.25, 1);
    this.shadow.rotation.set(-Math.PI / 2 + slopePitch, 0, st.ph, "YXZ");
    if (st.nE !== undefined) this.shadow.quaternion.setFromUnitVectors(UP, this._n.set(-st.nE, 1, st.nN).normalize());
    this.shadow.material.opacity = Math.max(0.12, 0.42 - alt * 0.02);

    // flicker while invulnerable
    const blink = st.invuln > 0 && st.invuln < 5 && !crashed && Math.floor(st.invuln * 14) % 2 === 1;
    this.root.visible = !this.hidden && !blink;
  }

  show(v) { this.hidden = !v; this.root.visible = v; this.shadow.visible = v; }
}
