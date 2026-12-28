/* The board and kit viewer: a second little scene drawn over the lot with the depth buffer wiped. */

import { Mesh, PerspectiveCamera, Scene, Vector3 } from "../vendor/three.min.js";
import { material, pixelTexture } from "./ps1.js";
import { buildBoard, Rig } from "./rig.js";
import { quadGeo } from "./world.js";
import { canvas } from "./textures.js";

const NONE = { col: { ray: () => null } };

export class Showroom {
  /* textures: atlasFor(kit) and deckFor(deck) return textures, the second a promise */
  constructor(atlasFor, deckFor) {
    this.atlasFor = atlasFor;
    this.deckFor = deckFor;
    this.scene = new Scene();
    this.cam = new PerspectiveCamera(30, 16 / 9, 0.1, 40);
    this.cam.position.set(0, 0, 6);
    const [c, x] = canvas(2, 2); x.fillStyle = "#121717"; x.fillRect(0, 0, 2, 2);
    const back = new Mesh(quadGeo(60, 40), material(pixelTexture(c), { nofog: true, blend: true, alpha: 0.72, warp: 0, depthWrite: false }));
    back.position.z = -12; back.renderOrder = -1;
    this.scene.add(back);
    this.sk = { state: 0, p: new Vector3(), v: new Vector3(), n: new Vector3(0, 1, 0), f: new Vector3(0, 0, 1), speed: 9, turn: 0, smooth: 0, revertT: 0, spinV: 0, airT: 1, pushT: 0 };
    this.t = 0;
    this.kind = "deck";
  }

  build(atlas, deck) {
    this.board = buildBoard(atlas, deck);
    this.scene.add(this.board);
    this.rig = new Rig(atlas, deck).addTo(this.scene);
  }

  show(kind, item, owned) {
    this.kind = kind;
    const lit = owned ? 1.12 : 0.13, token = (this.token = {});
    if (kind === "kit") {
      const tex = this.atlasFor(item);
      this.rig.mat.uniforms.map.value = this.rig.board.userData.mat.uniforms.map.value = tex;
      this.rig.fit(item);
      this.rig.setLight(lit);
      this.apply(kind);
    } else this.deckFor(item).then((tex) => {
      if (token !== this.token) return;
      this.board.userData.deck.uniforms.map.value = tex;
      this.board.userData.mat.uniforms.uLight.value = this.board.userData.deck.uniforms.uLight.value = lit;
      if (this.last !== item.id) { this.t = 0; this.last = item.id; }
      this.apply(kind);
    });
  }

  wear(deckTex) { this.rig.board.userData.deck.uniforms.map.value = deckTex; }
  apply(kind) { this.board.visible = kind === "deck"; this.rig.setVisible(kind === "kit"); }

  update(dt, aspect) {
    this.t += dt;
    this.cam.aspect = aspect;
    this.cam.setViewOffset(1000, 1000, -130, 0, 1000, 1000);
    this.cam.updateProjectionMatrix();
    /* Arrive with a flip, then turn slowly, graphic first. */
    const k = Math.min(1, this.t / 0.5), e = 1 - (1 - k) ** 3;
    const b = this.board;
    b.rotation.set(-Math.PI / 2, 0, 0, "YXZ");
    b.rotation.y = (1 - e) * -Math.PI * 2 + Math.sin(this.t * 0.7) * 0.75;
    b.scale.setScalar(2.35);
    b.position.set(0, Math.sin(this.t * 1.4) * 0.03 - 0.03, 0);
    if (this.kind === "kit") {
      const a = this.t * 0.8;
      this.sk.f.set(Math.sin(a), 0, Math.cos(a));
      this.sk.p.set(0, -1.05, 0);
      this.rig.landT = 0.5; // riding away from a good one: stood up tall
      this.rig.update(dt, this.sk, this.sk.p, NONE);
    }
  }
}
