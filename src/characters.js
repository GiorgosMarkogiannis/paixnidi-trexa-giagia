import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, seeded, clamp } from './util.js';

// All characters face -z (the running direction). Their right side is +x.
const charMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const part = (b) => new THREE.Mesh(b.build(), charMat);
function pivot(x, y, z, parent) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
const DOWN = new THREE.Vector3(0, -1, 0);
const SKIN = '#f3c28f';
const SKIN_OLD = '#eec29c';

// Smoothly move a rotation towards a target.
function rot(obj, x, z, k) {
  obj.rotation.x += (x - obj.rotation.x) * k;
  obj.rotation.z += (z - obj.rotation.z) * k;
}

/* ===================================================================== */
/*  The kid                                                              */
/* ===================================================================== */
export const KID_STYLES = {
  boy: { shirt: '#e8392b', trim: '#ffffff', shorts: '#2456a6', hair: '#5a3418', shoe: '#f5f5f5', sole: '#e8392b', long: false },
  girl: { shirt: '#ff6fae', trim: '#ffffff', shorts: '#6a3fb5', hair: '#3b2213', shoe: '#f5f5f5', sole: '#6a3fb5', long: true },
};

export class Kid {
  constructor(style = 'boy') {
    this.root = new THREE.Group();
    this.t = 0;
    this.phase = 0;
    this.kickT = 0;
    this.stumbleT = 0;
    this.setStyle(style);
  }

  setStyle(style) {
    if (this.spin) {
      this.root.remove(this.spin);
      this.spin.traverse((o) => o.geometry && o.geometry.dispose());
    }
    const C = KID_STYLES[style] || KID_STYLES.boy;
    this.style = style;
    const spin = (this.spin = pivot(0, 0.6, 0, this.root)); // pivot at the hips
    const body = (this.body = pivot(0, 0, 0, spin));

    body.add(part(new GeoBuilder()
      .box(0.44, 0.2, 0.27, C.shorts, { y: 0.03 })
      .box(0.5, 0.44, 0.3, C.shirt, { y: 0.34 })
      .box(0.51, 0.06, 0.31, C.trim, { y: 0.14 })
      .box(0.2, 0.05, 0.02, C.trim, { y: 0.53, z: -0.152 })
      .box(0.16, 0.2, 0.012, C.trim, { y: 0.36, z: 0.152 }) // number on the back
      .box(0.14, 0.07, 0.14, SKIN, { y: 0.58 })));

    const head = (this.head = pivot(0, 0.6, 0, body));
    const hb = new GeoBuilder()
      .box(0.4, 0.38, 0.36, SKIN, { y: 0.19 })
      .box(0.05, 0.1, 0.08, SKIN, { x: -0.22, y: 0.17 })
      .box(0.05, 0.1, 0.08, SKIN, { x: 0.22, y: 0.17 })
      .box(0.05, 0.06, 0.05, SKIN, { y: 0.14, z: -0.195 })
      .box(0.06, 0.075, 0.02, '#1b1b1b', { x: -0.09, y: 0.2, z: -0.185 })
      .box(0.06, 0.075, 0.02, '#1b1b1b', { x: 0.09, y: 0.2, z: -0.185 })
      .box(0.02, 0.02, 0.01, '#ffffff', { x: -0.075, y: 0.22, z: -0.197 })
      .box(0.02, 0.02, 0.01, '#ffffff', { x: 0.105, y: 0.22, z: -0.197 })
      .box(0.08, 0.02, 0.02, C.hair, { x: -0.09, y: 0.27, z: -0.185 })
      .box(0.08, 0.02, 0.02, C.hair, { x: 0.09, y: 0.27, z: -0.185 })
      .box(0.1, 0.025, 0.02, '#b5493f', { y: 0.08, z: -0.185 })
      .box(0.06, 0.035, 0.012, '#f29a8a', { x: -0.15, y: 0.11, z: -0.182 })
      .box(0.06, 0.035, 0.012, '#f29a8a', { x: 0.15, y: 0.11, z: -0.182 })
      .box(0.43, 0.12, 0.39, C.hair, { y: 0.41 })
      .box(0.43, 0.26, 0.07, C.hair, { y: 0.29, z: 0.165 })
      .box(0.43, 0.07, 0.06, C.hair, { y: 0.345, z: -0.17 })
      .box(0.04, 0.16, 0.37, C.hair, { x: -0.2, y: 0.3 })
      .box(0.04, 0.16, 0.37, C.hair, { x: 0.2, y: 0.3 });
    if (C.long) {
      hb.box(0.38, 0.34, 0.06, C.hair, { y: 0.12, z: 0.19 })
        .box(0.15, 0.32, 0.13, C.hair, { y: 0.2, z: 0.29, rx: 0.5 })
        .box(0.12, 0.06, 0.12, '#ff3d8b', { y: 0.37, z: 0.22 })
        .box(0.05, 0.26, 0.09, C.hair, { x: -0.215, y: 0.13, z: 0.05 })
        .box(0.05, 0.26, 0.09, C.hair, { x: 0.215, y: 0.13, z: 0.05 });
    }
    head.add(part(hb));
    this.headTop = new THREE.Object3D();
    this.headTop.position.set(0, 0.55, 0);
    head.add(this.headTop);

    const mkArm = (side) => {
      const a = pivot(side * 0.31, 0.5, 0, body);
      a.add(part(new GeoBuilder()
        .box(0.15, 0.17, 0.16, C.shirt, { y: -0.06 })
        .box(0.12, 0.3, 0.12, SKIN, { y: -0.28 })
        .box(0.13, 0.1, 0.13, SKIN, { y: -0.46 })));
      return a;
    };
    this.armL = mkArm(-1);
    this.armR = mkArm(1);

    const mkLeg = (side) => {
      const l = pivot(side * 0.12, 0, 0, body);
      l.add(part(new GeoBuilder()
        .box(0.19, 0.17, 0.23, C.shorts, { y: -0.05 })
        .box(0.15, 0.34, 0.16, SKIN, { y: -0.29 })
        .box(0.155, 0.09, 0.165, '#ffffff', { y: -0.48 })
        .box(0.18, 0.1, 0.28, C.shoe, { y: -0.55, z: -0.05 })
        .box(0.185, 0.03, 0.285, C.sole, { y: -0.59, z: -0.05 })));
      return l;
    };
    this.legL = mkLeg(-1);
    this.legR = mkLeg(1);
  }

  kick() { this.kickT = 0.3; }
  stumble() { this.stumbleT = 0.45; }

  // modes: idle, run, jump, roll, fall, caught, juggle
  update(dt, mode, o = {}) {
    this.t += dt;
    let legL = 0, legR = 0, armL = 0, armR = 0, armLz = -0.08, armRz = 0.08;
    let lean = 0, y = 0.6, headX = 0, headZ = 0, bodyZ = 0, scale = 1, spinX = null;

    if (mode === 'run') {
      this.phase += dt * (7 + (o.speed || 13) * 0.42);
      const s = Math.sin(this.phase);
      legL = s * 0.95; legR = -s * 0.95;
      armL = -s * 0.85; armR = s * 0.85;
      y = 0.6 + Math.abs(Math.cos(this.phase)) * 0.07;
      lean = -0.2;
    } else if (mode === 'jump') {
      legL = 1.0; legR = -0.45; armL = 2.3; armR = -0.7; armLz = -0.2; lean = -0.1;
    } else if (mode === 'roll') {
      const p = clamp(o.rollP || 0, 0, 1);
      spinX = -0.2 - Math.PI * 2 * p;
      legL = legR = 2.2; armL = armR = 1.9; headX = 0.4; y = 0.42; scale = 0.85;
    } else if (mode === 'fall') {
      spinX = 1.2; y = 0.3; legL = 0.7; legR = 0.3; armL = 2.6; armR = 2.2; headX = -0.3;
    } else if (mode === 'caught') {
      y = 0.66 + Math.sin(this.t * 20) * 0.015;
      headZ = -0.35; headX = 0.05; lean = 0.05;
      armL = -0.3 + Math.sin(this.t * 18) * 0.6; armR = -0.3 + Math.sin(this.t * 18 + 1.5) * 0.6;
      armLz = -0.5; armRz = 0.5;
      legL = Math.sin(this.t * 14) * 0.35; legR = -legL;
    } else if (mode === 'juggle') {
      legR = (o.juggle || 0) * 1.0; armLz = -0.45; armRz = 0.45; armL = 0.2; armR = 0.2;
      headX = 0.35; y = 0.6;
    } else {
      armL = Math.sin(this.t * 2) * 0.05; armR = -armL;
      y = 0.6 + Math.sin(this.t * 2.2) * 0.008;
    }

    if (this.kickT > 0) {
      this.kickT -= dt;
      const k = 1 - Math.max(0, this.kickT) / 0.3;
      legR = Math.sin(k * Math.PI) * 1.7;
      armL = Math.sin(k * Math.PI) * 0.9;
      lean += 0.08;
    }
    if (this.stumbleT > 0) {
      this.stumbleT -= dt;
      const w = Math.sin(this.t * 38) * this.stumbleT;
      armLz = -1.3; armRz = 1.3; armL = 0.8 + w; armR = 0.8 - w;
      bodyZ = w * 0.5;
    }

    const k = 1 - Math.exp(-dt * 30);
    rot(this.legL, legL, 0, k);
    rot(this.legR, legR, 0, k);
    rot(this.armL, armL, armLz, k);
    rot(this.armR, armR, armRz, k);
    rot(this.head, headX, headZ, k);
    this.spin.position.y += (y - this.spin.position.y) * (mode === 'roll' ? 1 : k);
    this.spin.rotation.x = spinX !== null ? spinX : this.spin.rotation.x + (lean - this.spin.rotation.x) * k;
    if (mode !== 'roll' && Math.abs(this.spin.rotation.x) > Math.PI) this.spin.rotation.x = lean;
    this.spin.rotation.z += (bodyZ - this.spin.rotation.z) * k;
    const sc = this.body.scale.x + (scale - this.body.scale.x) * k;
    this.body.scale.setScalar(sc);
  }
}

/* ===================================================================== */
/*  The grandma                                                          */
/* ===================================================================== */
export class Grandma {
  constructor() {
    this.root = new THREE.Group();
    this.t = 0;
    this.phase = 0;
    const dress = '#34384a', apron = '#161616', hair = '#d9d9d9', stock = '#c99f7a', slip = '#8a2335', frame = '#2b2118';

    const spin = (this.spin = pivot(0, 0.55, 0, this.root));
    const body = (this.body = pivot(0, 0, 0, spin));
    body.add(part(new GeoBuilder()
      .cyl(0.27, 0.41, 0.64, 10, dress, { y: -0.1 })
      .box(0.36, 0.6, 0.03, apron, { y: -0.1, z: -0.345, rx: 0.2 })
      .box(0.52, 0.44, 0.36, dress, { y: 0.42 })
      .box(0.3, 0.3, 0.02, apron, { y: 0.36, z: -0.185 })
      .box(0.53, 0.05, 0.37, apron, { y: 0.21 })
      .box(0.14, 0.07, 0.14, SKIN_OLD, { y: 0.66 })));

    const head = (this.head = pivot(0, 0.68, 0, body));
    head.add(part(new GeoBuilder()
      .box(0.38, 0.36, 0.35, SKIN_OLD, { y: 0.18 })
      .box(0.05, 0.1, 0.08, SKIN_OLD, { x: -0.21, y: 0.16 })
      .box(0.05, 0.1, 0.08, SKIN_OLD, { x: 0.21, y: 0.16 })
      .box(0.06, 0.08, 0.06, SKIN_OLD, { y: 0.13, z: -0.195 })
      .box(0.13, 0.1, 0.02, frame, { x: -0.085, y: 0.21, z: -0.18 })
      .box(0.13, 0.1, 0.02, frame, { x: 0.085, y: 0.21, z: -0.18 })
      .box(0.1, 0.07, 0.01, '#dfefff', { x: -0.085, y: 0.21, z: -0.192 })
      .box(0.1, 0.07, 0.01, '#dfefff', { x: 0.085, y: 0.21, z: -0.192 })
      .box(0.035, 0.035, 0.01, '#1b1b1b', { x: -0.085, y: 0.205, z: -0.198 })
      .box(0.035, 0.035, 0.01, '#1b1b1b', { x: 0.085, y: 0.205, z: -0.198 })
      .box(0.02, 0.02, 0.3, frame, { x: -0.19, y: 0.22, z: -0.03 })
      .box(0.02, 0.02, 0.3, frame, { x: 0.19, y: 0.22, z: -0.03 })
      .box(0.1, 0.025, 0.02, '#9a9a9a', { x: -0.085, y: 0.285, z: -0.182, rz: -0.35 })
      .box(0.1, 0.025, 0.02, '#9a9a9a', { x: 0.085, y: 0.285, z: -0.182, rz: 0.35 })
      .box(0.12, 0.025, 0.02, '#8a3b34', { y: 0.06, z: -0.18 })
      .box(0.03, 0.02, 0.02, '#8a3b34', { x: -0.065, y: 0.05, z: -0.18 })
      .box(0.03, 0.02, 0.02, '#8a3b34', { x: 0.065, y: 0.05, z: -0.18 })
      .box(0.06, 0.035, 0.012, '#ee9a8a', { x: -0.14, y: 0.1, z: -0.178 })
      .box(0.06, 0.035, 0.012, '#ee9a8a', { x: 0.14, y: 0.1, z: -0.178 })
      .box(0.41, 0.12, 0.38, hair, { y: 0.39 })
      .box(0.41, 0.24, 0.07, hair, { y: 0.27, z: 0.16 })
      .box(0.04, 0.18, 0.36, hair, { x: -0.195, y: 0.3 })
      .box(0.04, 0.18, 0.36, hair, { x: 0.195, y: 0.3 })
      .sphere(0.13, hair, { y: 0.47, z: 0.12 }, 1)));
    this.headTop = new THREE.Object3D();
    this.headTop.position.set(0, 0.62, 0);
    head.add(this.headTop);

    const mkArm = (side, slipper) => {
      const a = pivot(side * 0.32, 0.58, 0, body);
      const g = new GeoBuilder()
        .box(0.15, 0.3, 0.15, dress, { y: -0.13 })
        .box(0.12, 0.2, 0.12, SKIN_OLD, { y: -0.37 })
        .box(0.13, 0.1, 0.13, SKIN_OLD, { y: -0.5 });
      if (slipper) {
        g.box(0.13, 0.32, 0.045, slip, { y: -0.7, z: -0.03 })
          .box(0.145, 0.08, 0.07, '#e2b45a', { y: -0.79, z: -0.05 });
      }
      a.add(part(g));
      return a;
    };
    this.armL = mkArm(-1, false);
    this.armR = mkArm(1, true);

    const mkLeg = (side) => {
      const l = pivot(side * 0.12, -0.2, 0, body);
      l.add(part(new GeoBuilder()
        .box(0.13, 0.3, 0.13, stock, { y: -0.17 })
        .box(0.16, 0.07, 0.26, '#1c1c1c', { y: -0.32, z: -0.04 })));
      return l;
    };
    this.legL = mkLeg(-1);
    this.legR = mkLeg(1);
    this._dir = new THREE.Vector3();
  }

  // modes: idle, run, window, throw, catch, scold
  update(dt, mode, o = {}) {
    this.t += dt;
    let legL = 0, legR = 0, armL = 0.1, armR = 0.1, armLz = -0.12, armRz = 0.12;
    let y = 0.55, lean = -0.05, wob = 0, headX = 0, headY = 0;
    let reach = false;

    if (mode === 'run') {
      this.phase += dt * (9 + (o.speed || 13) * 0.4);
      const s = Math.sin(this.phase);
      legL = s * 0.7; legR = -s * 0.7; armL = -s * 0.9;
      armR = 2.75 + Math.sin(this.t * 16) * 0.28; armRz = 0.15;
      y = 0.55 + Math.abs(Math.cos(this.phase)) * 0.06;
      lean = -0.15; wob = Math.sin(this.phase) * 0.07;
    } else if (mode === 'window') {
      armR = 2.6 + Math.sin(this.t * 18) * 0.3; armRz = 0.2;
      armL = 0.5; armLz = -0.7; wob = Math.sin(this.t * 9) * 0.05;
      headY = Math.sin(this.t * 7) * 0.2;
    } else if (mode === 'throw') {
      const p = clamp(o.p || 0, 0, 1);
      armR = p < 0.5 ? 2.2 + p * 2 : 3.2 - (p - 0.5) * 6; armRz = 0.1;
      this.phase += dt * 14;
      legL = Math.sin(this.phase) * 0.6; legR = -legL; lean = -0.12;
    } else if (mode === 'catch') {
      armR = 2.5 + Math.sin(this.t * 14) * 0.3; armRz = 0.25;
      reach = true; headX = 0.15;
      wob = Math.sin(this.t * 10) * 0.04;
    } else if (mode === 'scold') {
      // caught Sugar: the slipper up, the other hand on the hip, shaking her head
      armR = 2.55 + Math.sin(this.t * 15) * 0.35; armRz = 0.2;
      armL = -0.3; armLz = -0.75; headX = -0.3;
      headY = Math.sin(this.t * 6) * 0.18;
      wob = Math.sin(this.t * 10) * 0.04;
    } else {
      armL = Math.sin(this.t * 2) * 0.05;
    }

    const k = 1 - Math.exp(-dt * 25);
    rot(this.legL, legL, 0, k);
    rot(this.legR, legR, 0, k);
    rot(this.armR, armR, armRz, k);
    if (reach) {
      // left hand on the kid's ear
      this._dir.set(-0.14, 0.5, -0.86).normalize();
      this.armL.quaternion.setFromUnitVectors(DOWN, this._dir);
    } else {
      rot(this.armL, armL, armLz, k);
      this.armL.rotation.y += (0 - this.armL.rotation.y) * k;
    }
    this.head.rotation.x += (headX - this.head.rotation.x) * k;
    this.head.rotation.y += (headY - this.head.rotation.y) * k;
    this.spin.position.y += (y - this.spin.position.y) * k;
    this.spin.rotation.x += (lean - this.spin.rotation.x) * k;
    this.spin.rotation.z += (wob - this.spin.rotation.z) * k;
  }
}

/* ===================================================================== */
/*  The dog: a grey Cairn terrier with darker ears, muzzle and back       */
/* ===================================================================== */
export class Dog {
  constructor() {
    this.root = new THREE.Group();
    this.t = 0;
    this.phase = 0;
    this.barkT = 0;
    const R = seeded(7);
    // Grey brindle Cairn: mid-grey coat, dark saddle, charcoal ears, muzzle and tail tip.
    const C = { light: '#a8a29a', base: '#7c7771', mid: '#625d58', dark: '#45413d', ink: '#2a2725' };
    const coat = () => { const r = R(); return r < 0.45 ? C.base : r < 0.8 ? C.mid : C.dark; };
    const PI = Math.PI;

    /* ---- body: compact and level, shaggy outline ---- */
    const body = (this.body = pivot(0, 0.36, 0, this.root));
    const bb = new GeoBuilder()
      .box(0.3, 0.24, 0.52, C.base, { y: 0.04 })
      .box(0.28, 0.05, 0.46, C.dark, { y: 0.17, z: 0.02 })              // dark saddle
      .box(0.24, 0.2, 0.1, C.base, { y: 0.02, z: -0.29 })               // chest
      .box(0.19, 0.19, 0.17, C.base, { y: 0.14, z: -0.31, rx: -0.55 }); // neck
    // harsh coat along the spine, from the neck to the tail
    [[0.27, -0.33], [0.235, -0.27], [0.2, -0.2], [0.2, -0.13], [0.2, -0.06], [0.2, 0.01], [0.2, 0.08], [0.2, 0.15], [0.195, 0.22]]
      .forEach(([y, z], i) => {
        bb.cone(0.042, 0.075 + R() * 0.03, 4, i % 3 === 1 ? C.ink : C.dark, { x: (R() - 0.5) * 0.05, y, z, rx: 0.75, rz: (R() - 0.5) * 0.3 });
      });
    for (const s of [-1, 1]) {
      // fur sticking out along the top edges of the back
      for (let i = 0; i < 5; i++) {
        bb.cone(0.04, 0.08, 4, coat(), { x: s * 0.14, y: 0.15, z: -0.2 + i * 0.1, rz: -s * 0.9, rx: 0.4 });
      }
      // coat lying down on the flanks, like roof tiles (brindle colours)
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 4; i++) {
          bb.box(0.03, 0.11, 0.12, coat(), { x: s * (0.155 + row * 0.005), y: 0.09 - row * 0.1, z: -0.19 + i * 0.12 + row * 0.05, rz: s * 0.18 });
        }
      }
      // shaggy "trousers" at the back
      bb.cone(0.045, 0.11, 4, C.mid, { x: s * 0.08, y: -0.03, z: 0.27, rz: PI, rx: -0.4 });
    }
    // the coat hangs under the belly like a skirt
    for (let i = 0; i < 7; i++) {
      const z = -0.23 + i * 0.075;
      for (const x of [-0.13, -0.045, 0.045, 0.13]) {
        const h = 0.08 + R() * 0.05;
        const s = Math.sign(x), outer = Math.abs(x) > 0.1;
        bb.cone(0.045, h, 4, outer ? coat() : C.dark, { x: x + (outer ? s * 0.015 : 0), y: -0.07 - h / 2, z: z + (R() - 0.5) * 0.02, rz: PI + s * (outer ? 0.35 : 0.1) });
      }
    }
    // fluffy chest
    for (let i = 0; i < 4; i++) {
      const h = 0.11 + R() * 0.04;
      bb.cone(0.042, h, 4, i === 1 || i === 2 ? C.light : C.base, { x: -0.075 + i * 0.05, y: -0.03 - h / 2, z: -0.33, rz: PI, rx: 0.3 });
    }
    body.add(part(bb));

    /* ---- head: broad and furry, short dark muzzle, small pointed ears ---- */
    const head = (this.head = pivot(0, 0.25, -0.38, body));
    const hb = new GeoBuilder()
      .box(0.24, 0.2, 0.2, C.base, { y: 0.03, z: -0.02 })                                  // skull
      .box(0.085, 0.15, 0.13, C.base, { x: -0.135, y: -0.015, z: -0.07, rz: 0.15 })        // cheek fur
      .box(0.085, 0.15, 0.13, C.base, { x: 0.135, y: -0.015, z: -0.07, rz: -0.15 })
      .box(0.13, 0.095, 0.1, C.dark, { y: -0.035, z: -0.16 })                              // muzzle
      .box(0.1, 0.035, 0.07, C.mid, { y: 0.02, z: -0.15 })                                 // bridge of the nose
      .box(0.065, 0.05, 0.045, '#111111', { y: -0.005, z: -0.215 })                        // nose
      .box(0.046, 0.046, 0.02, '#16100d', { x: -0.065, y: 0.06, z: -0.125 })               // eyes
      .box(0.046, 0.046, 0.02, '#16100d', { x: 0.065, y: 0.06, z: -0.125 })
      .box(0.015, 0.015, 0.01, '#ffffff', { x: -0.055, y: 0.072, z: -0.137 })
      .box(0.015, 0.015, 0.01, '#ffffff', { x: 0.075, y: 0.072, z: -0.137 })
      .box(0.09, 0.03, 0.06, C.light, { x: -0.07, y: 0.105, z: -0.12, rz: -0.28 })         // shaggy brows
      .box(0.09, 0.03, 0.06, C.light, { x: 0.07, y: 0.105, z: -0.12, rz: 0.28 })
      .cone(0.035, 0.08, 4, C.dark, { x: -0.06, y: -0.07, z: -0.17, rz: PI - 0.35 })        // moustache
      .cone(0.035, 0.08, 4, C.dark, { x: 0.06, y: -0.07, z: -0.17, rz: PI + 0.35 })
      .cone(0.056, 0.145, 4, C.ink, { x: -0.088, y: 0.19, rz: 0.25, sz: 0.55 })            // ears
      .cone(0.056, 0.145, 4, C.ink, { x: 0.088, y: 0.19, rz: -0.25, sz: 0.55 });
    // a tuft on the crown between the ears
    for (let i = 0; i < 5; i++) {
      hb.cone(0.035, 0.07 + R() * 0.03, 4, i % 2 ? C.mid : C.base, { x: -0.06 + i * 0.03, y: 0.15, z: -0.03 + R() * 0.06, rx: 0.35, rz: (R() - 0.5) * 0.5 });
    }
    // fur fanning out around the face
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        hb.cone(0.035, 0.08, 4, i === 1 ? C.mid : C.base, { x: s * 0.17, y: 0.03 - i * 0.05, z: -0.07 + i * 0.01, rz: -s * (PI / 2 + 0.2 + i * 0.25) });
      }
    }
    head.add(part(hb));
    const jaw = (this.jaw = pivot(0, -0.085, -0.13, head));
    jaw.add(part(new GeoBuilder()
      .box(0.11, 0.035, 0.1, C.ink, { z: -0.05 })
      .box(0.06, 0.012, 0.07, '#e0707e', { y: 0.022, z: -0.05 })
      .cone(0.04, 0.08, 4, C.dark, { y: -0.05, z: -0.06, rz: PI })));                     // beard
    this.headTop = new THREE.Object3D();
    this.headTop.position.set(0, 0.32, 0);
    head.add(this.headTop);

    /* ---- short sturdy legs ---- */
    const mkLeg = (x, z) => {
      const l = pivot(x, -0.08, z, body);
      l.add(part(new GeoBuilder()
        .box(0.11, 0.13, 0.12, C.base, { y: -0.03 })
        .box(0.085, 0.17, 0.09, C.mid, { y: -0.16 })
        .box(0.1, 0.05, 0.12, C.dark, { y: -0.255, z: -0.015 })
        .cone(0.04, 0.09, 4, C.base, { y: -0.1, z: 0.04, rz: PI })));
      return l;
    };
    this.legs = [mkLeg(-0.1, -0.2), mkLeg(0.1, -0.2), mkLeg(-0.1, 0.2), mkLeg(0.1, 0.2)];

    /* ---- the typical "carrot" tail, carried up, with a dark tip ---- */
    const tail = (this.tail = pivot(0, 0.14, 0.25, body));
    tail.add(part(new GeoBuilder()
      .cone(0.075, 0.3, 6, C.base, { y: 0.15 })
      .cone(0.04, 0.11, 6, C.dark, { y: 0.255 })
      .box(0.11, 0.09, 0.1, C.mid, { y: 0.03 })
      .cone(0.035, 0.08, 4, C.mid, { x: -0.045, y: 0.09, z: 0.02, rz: 0.75, rx: 0.3 })
      .cone(0.035, 0.08, 4, C.mid, { x: 0.045, y: 0.12, z: 0.02, rz: -0.75, rx: 0.3 })
      .cone(0.03, 0.07, 4, C.dark, { y: 0.1, z: 0.05, rx: 1.0 })));
    tail.rotation.x = 0.22;
  }

  bark() { this.barkT = 0.5; }

  // modes: idle, run, window (the chasing dog); jump, duck, fall, sit, play (Sugar)
  update(dt, mode, o = {}) {
    this.t += dt;
    const t = this.t;
    let front = 0, back = 0, pitch = 0, y = 0.36, roll = 0, jaw = 0, rate = 25;
    let headX = 0, headY = 0.25, headZ = -0.38, tilt = 0;
    let tailX = 0.22, tailZ = Math.sin(t * 16) * 0.45;
    let pair = 0.8; // the second leg of each pair moves a little less
    if (mode === 'run') {
      this.phase += dt * (13 + (o.speed || 13) * 0.35);
      const s = Math.sin(this.phase);
      front = s * 0.85;
      back = Math.sin(this.phase + 2.6) * 0.85;
      pitch = s * 0.1;
      y = 0.36 + Math.abs(s) * 0.07;
      tailZ = Math.sin(this.phase * 0.5) * 0.3;
      headX = -pitch * 0.8;
    } else if (mode === 'window') {
      pitch = 0.55; front = 1.1; headX = -0.35;
    } else if (mode === 'jump') {
      // stretched out like a leaping dog: nose up on the way up, down on the way down
      pitch = clamp((o.vy || 0) * 0.025, -0.3, 0.3);
      front = 1.15; back = -1.05; pair = 0.92; headX = -pitch * 0.6;
      tailX = 0.9; tailZ = Math.sin(t * 20) * 0.2;
    } else if (mode === 'duck') {
      // flat on the belly with the legs stretched out and the head low, to get under things
      y = 0.2; pitch = -0.04; front = 1.3; back = -1.3; pair = 1;
      headY = 0.09; headZ = -0.45; headX = 0.12;
      tailX = 1.25; tailZ = 0; rate = 45;
    } else if (mode === 'fall') {
      // knocked over onto its side
      y = 0.24; roll = 1.35; front = 0.7; back = -0.5; headX = 0.25; tailZ = 0;
    } else if (mode === 'sit') {
      // caught: sits down with the head low and the tail down
      y = 0.28; pitch = 0.55; front = -0.55; back = 0.95; pair = 1; headX = -0.85;
      tailX = 1.05; tailZ = Math.sin(t * 3) * 0.12;
    } else if (mode === 'play') {
      // menu: a play bow, then a few happy hops with the head tilted
      const c = t % 3;
      if (c < 1.3) {
        y = 0.3; pitch = -0.32; front = 1.2; back = 0.32; pair = 1; headX = 0.5;
        tailX = -0.15; tailZ = Math.sin(t * 24) * 0.6;
      } else {
        const h = Math.max(0, Math.sin((c - 1.3) * 7.4));
        y = 0.36 + h * 0.08; front = h * 0.5; back = -h * 0.4; pair = 1;
        tilt = Math.sin((c - 1.3) * 2.2) * 0.35;
        tailX = -0.05; tailZ = Math.sin(t * 22) * 0.55;
      }
    }
    if (this.barkT > 0) {
      this.barkT -= dt;
      jaw = -0.55 * Math.abs(Math.sin(this.barkT * 18));
      headX -= 0.2 * Math.abs(Math.sin(this.barkT * 18));
      if (mode === 'idle') y += Math.abs(Math.sin(this.barkT * 9)) * 0.06;
    }
    const k = 1 - Math.exp(-dt * rate);
    this.legs[0].rotation.x += (front - this.legs[0].rotation.x) * k;
    this.legs[1].rotation.x += (front * pair - this.legs[1].rotation.x) * k;
    this.legs[2].rotation.x += (back - this.legs[2].rotation.x) * k;
    this.legs[3].rotation.x += (back * pair - this.legs[3].rotation.x) * k;
    this.body.rotation.x += (pitch - this.body.rotation.x) * k;
    this.body.rotation.z += (roll - this.body.rotation.z) * k;
    this.body.position.y += (y - this.body.position.y) * k;
    this.head.rotation.x += (headX - this.head.rotation.x) * k;
    this.head.rotation.z += (tilt - this.head.rotation.z) * k;
    this.head.position.y += (headY - this.head.position.y) * k;
    this.head.position.z += (headZ - this.head.position.z) * k;
    this.tail.rotation.x += (tailX - this.tail.rotation.x) * k;
    this.tail.rotation.z += (tailZ - this.tail.rotation.z) * k;
    this.jaw.rotation.x += (jaw - this.jaw.rotation.x) * 0.6;
  }
}

/* ===================================================================== */
/*  Sugar: the same grey Cairn terrier as a playable character (no ball)  */
/* ===================================================================== */
// Bigger than the chasing dog, so it reads well on a phone: standing, the head
// is above the low edge of the laundry lines and work signs, and when it ducks
// everything stays below them. It uses the same jumps and collision box as the kids.
const SUGAR_SCALE = 1.6;
const SUGAR_MODES = { run: 'run', jump: 'jump', roll: 'duck', fall: 'fall', caught: 'sit', juggle: 'play' };

export class Sugar {
  constructor() {
    this.root = new THREE.Group();
    this.dog = new Dog();
    this.dog.root.scale.setScalar(SUGAR_SCALE);
    this.dog.root.position.z = 0.3; // the head at the front of the collision box, the body behind
    this.root.add(this.dog.root);
    this.style = 'sugar';
    this.stumbleT = 0;
  }

  get phase() { return this.dog.phase; }
  setStyle() {}
  kick() { this.dog.bark(); }
  bark() { this.dog.bark(); }
  stumble() { this.stumbleT = 0.45; }

  // Same modes as the kid: idle, run, jump, roll, fall, caught, juggle (menu).
  update(dt, mode, o = {}) {
    this.dog.update(dt, SUGAR_MODES[mode] || 'idle', o);
    let wob = 0;
    if (this.stumbleT > 0) {
      this.stumbleT -= dt;
      wob = Math.sin(this.dog.t * 38) * Math.max(0, this.stumbleT) * 0.7;
    }
    this.dog.root.rotation.z = wob;
  }
}

/* ===================================================================== */
/*  Football                                                             */
/* ===================================================================== */
export function createBall(r = 0.2) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const pos = g.attributes.position;
  const t = (1 + Math.sqrt(5)) / 2;
  const dirs = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map((v) => new THREE.Vector3(...v).normalize());
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const white = new THREE.Color('#f7f7f7'), black = new THREE.Color('#1d1d1d');
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const cen = a.add(b).add(c).normalize();
    let best = -1;
    for (const d of dirs) best = Math.max(best, cen.dot(d));
    const col = best > 0.95 ? black : white;
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = col.r;
      colors[(i + k) * 3 + 1] = col.g;
      colors[(i + k) * 3 + 2] = col.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return new THREE.Mesh(g, mat);
}
