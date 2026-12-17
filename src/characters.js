import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, seeded, clamp } from './util.js';

// All characters face -z (the running direction). Their right side is +x.
// They are made of rounded shapes (spheres, capsules, turned profiles) with
// soft shading, so they look smooth rather than blocky.
export const charMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const part = (b) => new THREE.Mesh(b.build(), charMat);

// Ellipsoid with radii r = [x, y, z] (or one number for a ball).
function ell(b, r, color, o = {}, seg = 16) {
  const [x, y, z] = typeof r === 'number' ? [r, r, r] : r;
  return b.add(new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7))), color, { ...o, sx: x, sy: y, sz: z });
}
// Capsule along y: radius r, straight middle part len.
function capsule(b, r, len, color, o = {}, seg = 12) {
  return b.add(new THREE.CapsuleGeometry(r, len, 3, seg), color, o);
}
// Shape turned around the y axis. prof = [[radius, y], ...] from the bottom up.
// phi0/phiLen give only a part of the way round (phi 0 = the back, PI = the front).
function lathe(b, prof, color, o = {}, seg = 20, phi0 = 0, phiLen = Math.PI * 2) {
  return b.add(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, phi0, phiLen), color, o);
}
// A lock of fur: a drop shape hanging down (round at the top, pointed at the bottom),
// flat against the body (thin along x).
function lock(b, len, w, color, o = {}) {
  const prof = [[0, -len], [w * 0.45, -len * 0.55], [w, -len * 0.15], [w * 0.8, len * 0.12], [0, len * 0.22]];
  return lathe(b, prof, color, { sx: 0.45, ...o }, 7);
}
// Ring in the x-y plane (arc < 2*PI gives a part of it, starting at +x).
function ring(b, R, tube, color, o = {}, arc = Math.PI * 2) {
  return b.add(new THREE.TorusGeometry(R, tube, 6, 20, arc), color, o);
}
// Place a face feature at (x, y) on the front of a head H = { y, z, r: [rx, ry, rz] }
// (an ellipsoid centred at (0, H.y, H.z)), turned to lie on it; out = distance off the skin.
// Things that face -z (eyes, rings) then follow the curve of the face.
const _n = new THREE.Vector3();
function onFace(H, x, y, out = 0, extra = {}) {
  const [a, b, c] = H.r;
  const u = x / a, v = (y - H.y) / b;
  const dz = -c * Math.sqrt(Math.max(0.0001, 1 - u * u - v * v));
  _n.set(x / (a * a), (y - H.y) / (b * b), dz / (c * c)).normalize();
  return { x: x + _n.x * out, y: y + _n.y * out, z: (H.z || 0) + dz + _n.z * out, rx: Math.asin(_n.y), ry: Math.atan2(-_n.x, -_n.z), order: 'YXZ', ...extra };
}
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

    // Body: shorts and shirt turned around the spine, a little flatter front to back.
    const D = 0.62;
    const tb = new GeoBuilder(true);
    lathe(tb, [[0, -0.1], [0.19, -0.085], [0.222, -0.03], [0.232, 0.06], [0.232, 0.14]], C.shorts, { sz: D });
    lathe(tb, [[0.226, 0.13], [0.236, 0.22], [0.248, 0.36], [0.248, 0.45], [0.228, 0.52], [0.17, 0.57], [0.1, 0.6], [0, 0.61]], C.shirt, { sz: D }, 22);
    ring(tb, 0.232, 0.02, C.trim, { y: 0.135, rx: Math.PI / 2, sy: D });       // hem
    ring(tb, 0.072, 0.02, C.trim, { y: 0.588, rx: Math.PI / 2 });             // collar
    // the number patch on the back follows the curve of the shirt
    lathe(tb, [[0.244, 0.27], [0.2525, 0.36], [0.2525, 0.45]], C.trim, { sz: D }, 6, -0.34, 0.68);
    capsule(tb, 0.064, 0.05, SKIN, { y: 0.62 }, 10);                           // neck
    body.add(part(tb));

    // Head: a ball with the hair as a slightly bigger ball set back over it,
    // so the hairline follows the head on its own.
    const head = (this.head = pivot(0, 0.6, 0, body));
    const hb = new GeoBuilder(true);
    const H = { y: 0.2, r: [0.215, 0.205, 0.2] };
    ell(hb, H.r, SKIN, { y: H.y }, 24);
    ell(hb, [0.028, 0.026, 0.024], SKIN, onFace(H, 0, 0.155, 0.006), 10);                          // nose
    ring(hb, 0.03, 0.0105, '#b5493f', onFace(H, 0, 0.112, 0.002, { rz: Math.PI }), Math.PI);       // smile
    for (const s of [-1, 1]) {
      ell(hb, [0.03, 0.055, 0.045], SKIN, { x: s * 0.212, y: 0.175 }, 10);                          // ears
      ell(hb, [0.03, 0.042, 0.018], '#1b1b1b', onFace(H, s * 0.085, 0.215), 12);                    // eyes
      ell(hb, [0.011, 0.011, 0.006], '#ffffff', onFace(H, s * 0.085 + 0.011, 0.232, 0.014), 8);
      capsule(hb, 0.0115, 0.045, C.hair, onFace(H, s * 0.088, 0.278, 0.006, { rz: Math.PI / 2 + s * 0.12 }), 6); // brows
      ell(hb, [0.036, 0.02, 0.01], '#f29a8a', onFace(H, s * 0.138, 0.13), 10);                      // cheeks
    }
    ell(hb, [0.229, 0.216, 0.216], C.hair, { y: 0.28, z: 0.035 }, 24);
    // a fringe over the forehead and a tuft on top
    ell(hb, [0.175, 0.048, 0.06], C.hair, { y: 0.328, z: -0.128, rx: 0.65, rz: C.long ? 0.12 : -0.06 }, 18);
    ell(hb, [0.045, 0.075, 0.04], C.hair, { x: 0.03, y: 0.465, z: 0.03, rz: -0.5 }, 10);
    if (C.long) {
      ell(hb, [0.205, 0.21, 0.085], C.hair, { y: 0.12, z: 0.15 }, 18);                       // long hair at the back
      for (const s of [-1, 1]) ell(hb, [0.05, 0.17, 0.065], C.hair, { x: s * 0.2, y: 0.1, z: 0.03, rz: s * 0.08 }, 12); // side locks
      ell(hb, [0.075, 0.17, 0.07], C.hair, { y: 0.23, z: 0.3, rx: 0.55 }, 14);                // ponytail
      ring(hb, 0.05, 0.022, '#ff3d8b', { y: 0.36, z: 0.24, rx: 0.95 });                       // scrunchie
      ell(hb, [0.04, 0.025, 0.03], '#ff3d8b', { x: -0.14, y: 0.36, z: -0.12, rz: 0.5 }, 10);  // hair clip
    }
    head.add(part(hb));
    this.headTop = new THREE.Object3D();
    this.headTop.position.set(0, 0.55, 0);
    head.add(this.headTop);

    const mkArm = (side) => {
      const a = pivot(side * 0.31, 0.5, 0, body);
      const b = new GeoBuilder(true);
      capsule(b, 0.072, 0.05, C.shirt, { y: -0.055 }, 12);                  // short sleeve
      ring(b, 0.066, 0.013, C.trim, { y: -0.12, rx: Math.PI / 2 });         // its white edge
      capsule(b, 0.054, 0.26, SKIN, { y: -0.27 }, 10);                       // arm
      ell(b, [0.062, 0.068, 0.062], SKIN, { y: -0.45 }, 12);                 // hand
      a.add(part(b));
      return a;
    };
    this.armL = mkArm(-1);
    this.armR = mkArm(1);

    const mkLeg = (side) => {
      const l = pivot(side * 0.12, 0, 0, body);
      const b = new GeoBuilder(true);
      capsule(b, 0.098, 0.07, C.shorts, { y: -0.06 }, 12);                   // shorts leg
      capsule(b, 0.058, 0.3, SKIN, { y: -0.29 }, 10);                         // leg
      b.cyl(0.066, 0.064, 0.09, 12, '#ffffff', { y: -0.48 });                 // sock
      ell(b, [0.088, 0.06, 0.15], C.shoe, { y: -0.548, z: -0.045 }, 14);      // shoe
      ell(b, [0.09, 0.024, 0.155], C.sole, { y: -0.586, z: -0.045 }, 14);     // sole
      l.add(part(b));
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
    const D = 0.78;
    const skirt = [[0, -0.43], [0.39, -0.42], [0.41, -0.38], [0.37, -0.2], [0.31, 0], [0.275, 0.15], [0.268, 0.23]];
    const top = [[0.262, 0.2], [0.278, 0.3], [0.284, 0.4], [0.27, 0.5], [0.235, 0.57], [0.17, 0.635], [0.09, 0.675], [0, 0.69]];
    const bb = new GeoBuilder(true);
    lathe(bb, skirt, dress, { sz: D }, 24);
    lathe(bb, top, dress, { sz: 0.72 }, 22);
    // the apron follows the skirt and the chest at the front
    lathe(bb, skirt.slice(1, 6).map(([r, y]) => [r + 0.012, y]), apron, { sz: D }, 8, Math.PI - 0.62, 1.24);
    lathe(bb, [[0.274, 0.22], [0.29, 0.32], [0.294, 0.42], [0.282, 0.48]], apron, { sz: 0.72 }, 6, Math.PI - 0.5, 1.0);
    ring(bb, 0.27, 0.022, apron, { y: 0.215, rx: Math.PI / 2, sy: 0.72 });                   // waist band
    capsule(bb, 0.066, 0.05, SKIN_OLD, { y: 0.69 }, 10);                                       // neck
    body.add(part(bb));

    const head = (this.head = pivot(0, 0.68, 0, body));
    const hb = new GeoBuilder(true);
    const H = { y: 0.19, r: [0.2, 0.195, 0.19] };
    ell(hb, H.r, SKIN_OLD, { y: H.y }, 24);
    ell(hb, [0.034, 0.036, 0.032], SKIN_OLD, onFace(H, 0, 0.145, 0.01), 10);                      // nose
    ring(hb, 0.032, 0.011, '#8a3b34', onFace(H, 0, 0.075, 0.002), Math.PI);                       // frown
    capsule(hb, 0.009, 0.035, frame, onFace(H, 0, 0.222, 0.02, { rz: Math.PI / 2 }), 6);          // bridge of the glasses
    for (const s of [-1, 1]) {
      ell(hb, [0.028, 0.052, 0.042], SKIN_OLD, { x: s * 0.197, y: 0.17 }, 10);                     // ears
      ring(hb, 0.052, 0.011, frame, onFace(H, s * 0.082, 0.212, 0.018));                          // glasses
      // the arm of the glasses, from the rim back to the ear
      const a = onFace(H, s * 0.135, 0.215, 0.012), ex = s * 0.198, ez = 0.0;
      capsule(hb, 0.008, Math.hypot(ex - a.x, ez - a.z), frame,
        { x: (a.x + ex) / 2, y: 0.212, z: (a.z + ez) / 2, rx: Math.PI / 2, ry: Math.atan2(ex - a.x, ez - a.z), order: 'YXZ' }, 6);
      ell(hb, [0.022, 0.024, 0.012], '#1b1b1b', onFace(H, s * 0.082, 0.206), 10);                  // eyes
      ell(hb, [0.007, 0.007, 0.004], '#ffffff', onFace(H, s * 0.082 + 0.008, 0.217, 0.009), 6);
      capsule(hb, 0.011, 0.055, '#9a9a9a', onFace(H, s * 0.085, 0.275, 0.006, { rz: Math.PI / 2 + s * 0.35 }), 6); // cross brows
      ell(hb, [0.034, 0.019, 0.01], '#ee9a8a', onFace(H, s * 0.13, 0.11), 10);                     // cheeks
    }
    // grey hair: a cap over the head, a few soft curls at the front and a bun
    ell(hb, [0.212, 0.205, 0.205], hair, { y: 0.3, z: 0.03 }, 24);
    for (const x of [-0.12, 0, 0.12]) ell(hb, [0.075, 0.05, 0.06], hair, { x, y: 0.345, z: -0.12, rx: 0.4 }, 10);
    ell(hb, [0.12, 0.11, 0.11], hair, { y: 0.47, z: 0.11 }, 16);
    head.add(part(hb));
    this.headTop = new THREE.Object3D();
    this.headTop.position.set(0, 0.62, 0);
    head.add(this.headTop);

    const mkArm = (side, slipper) => {
      const a = pivot(side * 0.32, 0.58, 0, body);
      const g = new GeoBuilder(true);
      capsule(g, 0.066, 0.21, dress, { y: -0.15 }, 12);                       // sleeve
      capsule(g, 0.054, 0.13, SKIN_OLD, { y: -0.36 }, 10);                     // forearm
      ell(g, [0.06, 0.066, 0.06], SKIN_OLD, { y: -0.5 }, 12);                  // hand
      if (slipper) {
        ell(g, [0.068, 0.17, 0.026], slip, { y: -0.7, z: -0.03 }, 14);
        ell(g, [0.074, 0.045, 0.045], '#e2b45a', { y: -0.78, z: -0.05 }, 12);
      }
      a.add(part(g));
      return a;
    };
    this.armL = mkArm(-1, false);
    this.armR = mkArm(1, true);

    const mkLeg = (side) => {
      const l = pivot(side * 0.12, -0.2, 0, body);
      const g = new GeoBuilder(true);
      capsule(g, 0.058, 0.2, stock, { y: -0.16 }, 10);                          // stocking
      ell(g, [0.075, 0.048, 0.13], '#1c1c1c', { y: -0.31, z: -0.035 }, 14);    // shoe
      l.add(part(g));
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
    const BR = [0.165, 0.135, 0.29], BY = 0.04; // the barrel of the body
    // where its surface is: at the side (for a height and a place along it) and underneath
    const side = (y, z) => BR[0] * Math.sqrt(Math.max(0, 1 - ((y - BY) / BR[1]) ** 2 - (z / BR[2]) ** 2));
    const under = (x, z) => BY - BR[1] * Math.sqrt(Math.max(0, 1 - (x / BR[0]) ** 2 - (z / BR[2]) ** 2));
    const saddle = (z) => 0.145 + 0.05 * Math.sqrt(Math.max(0, 1 - ((z - 0.02) / 0.245) ** 2));
    const bb = new GeoBuilder(true);
    ell(bb, BR, C.base, { y: BY }, 18);
    ell(bb, [0.135, 0.05, 0.245], C.dark, { y: 0.145, z: 0.02 }, 14);           // dark saddle
    ell(bb, [0.13, 0.12, 0.11], C.base, { y: 0.01, z: -0.27 }, 14);             // chest
    ell(bb, [0.1, 0.11, 0.1], C.base, { y: 0.14, z: -0.31, rx: -0.55 }, 12);    // neck
    // harsh coat along the spine, from the neck to the tail
    [[0.27, -0.33], [0.235, -0.27], [0, -0.2], [0, -0.13], [0, -0.06], [0, 0.01], [0, 0.08], [0, 0.15], [0, 0.22]]
      .forEach(([y, z], i) => {
        bb.cone(0.042, 0.075 + R() * 0.03, 6, i % 3 === 1 ? C.ink : C.dark, { x: (R() - 0.5) * 0.05, y: y || saddle(z) + 0.012, z, rx: 0.75, rz: (R() - 0.5) * 0.3 });
      });
    for (const s of [-1, 1]) {
      // fur sticking out along the top of the flanks
      for (let i = 0; i < 5; i++) {
        const z = -0.2 + i * 0.1;
        bb.cone(0.04, 0.08, 6, coat(), { x: s * (side(0.15, z) + 0.012), y: 0.15, z, rz: -s * 0.9, rx: 0.4 });
      }
      // rough coat hanging down the flanks in locks (brindle colours)
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 5; i++) {
          const y = 0.11 - row * 0.09, z = -0.2 + i * 0.1 + row * 0.05;
          lock(bb, 0.085, 0.042, coat(), { x: s * (side(y, z) + 0.006), y, z, rz: s * 0.2, rx: 0.3 });
        }
      }
      // shaggy "trousers" at the back
      bb.cone(0.045, 0.11, 6, C.mid, { x: s * 0.08, y: -0.03, z: 0.27, rz: PI, rx: -0.4 });
    }
    // the coat hangs under the belly like a skirt
    for (let i = 0; i < 7; i++) {
      const z = -0.23 + i * 0.075;
      for (const x of [-0.13, -0.045, 0.045, 0.13]) {
        const h = 0.08 + R() * 0.05;
        const s = Math.sign(x), outer = Math.abs(x) > 0.1;
        const zz = z + (R() - 0.5) * 0.02;
        const xx = s * Math.min(Math.abs(x) + (outer ? 0.015 : 0), side(BY, zz) * 0.9);
        bb.cone(0.045, h, 6, outer ? coat() : C.dark, { x: xx, y: under(xx, zz) + 0.015 - h / 2, z: zz, rz: PI + s * (outer ? 0.35 : 0.1) });
      }
    }
    // fluffy chest
    for (let i = 0; i < 4; i++) {
      const h = 0.11 + R() * 0.04;
      bb.cone(0.042, h, 6, i === 1 || i === 2 ? C.light : C.base, { x: -0.075 + i * 0.05, y: -0.05 - h / 2, z: -0.33, rz: PI, rx: 0.3 });
    }
    body.add(part(bb));

    /* ---- head: broad and furry, short dark muzzle, small pointed ears ---- */
    const head = (this.head = pivot(0, 0.25, -0.38, body));
    const hb = new GeoBuilder(true);
    const H = { y: 0.03, z: -0.02, r: [0.13, 0.11, 0.115] };                        // the skull
    ell(hb, H.r, C.base, { y: H.y, z: H.z }, 18);
    for (const s of [-1, 1]) {
      ell(hb, [0.05, 0.08, 0.07], C.base, { x: s * 0.125, y: -0.015, z: -0.07, rz: -s * 0.15 }, 12); // cheek fur
      ell(hb, [0.025, 0.026, 0.014], '#16100d', onFace(H, s * 0.064, 0.06), 10);                   // eyes
      ell(hb, [0.008, 0.008, 0.005], '#ffffff', onFace(H, s * 0.064 + 0.009, 0.071, 0.012), 6);
      ell(hb, [0.046, 0.016, 0.03], C.light, { x: s * 0.07, y: 0.103, z: -0.112, rz: s * 0.28 }, 10); // shaggy brows
      hb.cone(0.035, 0.08, 6, C.dark, { x: s * 0.06, y: -0.07, z: -0.17, rz: PI + s * 0.35 });       // moustache
      hb.cone(0.056, 0.145, 8, C.ink, { x: s * 0.088, y: 0.19, rz: -s * 0.25, sz: 0.55 });            // ears
    }
    ell(hb, [0.068, 0.052, 0.072], C.dark, { y: -0.035, z: -0.16 }, 14);                // muzzle
    ell(hb, [0.05, 0.026, 0.05], C.mid, { y: 0.018, z: -0.145 }, 10);                   // bridge of the nose
    ell(hb, [0.036, 0.028, 0.026], '#111111', { y: -0.003, z: -0.222 }, 10);            // nose
    // a tuft on the crown between the ears
    for (let i = 0; i < 5; i++) {
      hb.cone(0.035, 0.07 + R() * 0.03, 6, i % 2 ? C.mid : C.base, { x: -0.06 + i * 0.03, y: 0.15, z: -0.03 + R() * 0.06, rx: 0.35, rz: (R() - 0.5) * 0.5 });
    }
    // fur fanning out around the face
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        hb.cone(0.035, 0.08, 6, i === 1 ? C.mid : C.base, { x: s * 0.17, y: 0.03 - i * 0.05, z: -0.07 + i * 0.01, rz: -s * (PI / 2 + 0.2 + i * 0.25) });
      }
    }
    head.add(part(hb));
    const jaw = (this.jaw = pivot(0, -0.085, -0.13, head));
    const jb = new GeoBuilder(true);
    ell(jb, [0.055, 0.02, 0.052], C.ink, { z: -0.05 }, 12);
    ell(jb, [0.03, 0.008, 0.036], '#e0707e', { y: 0.018, z: -0.05 }, 10);               // tongue
    jb.cone(0.04, 0.08, 6, C.dark, { y: -0.05, z: -0.06, rz: PI });                     // beard
    jaw.add(part(jb));
    this.headTop = new THREE.Object3D();
    this.headTop.position.set(0, 0.32, 0);
    head.add(this.headTop);

    /* ---- short sturdy legs ---- */
    const mkLeg = (x, z) => {
      const l = pivot(x, -0.08, z, body);
      const g = new GeoBuilder(true);
      ell(g, [0.058, 0.075, 0.062], C.base, { y: -0.03 }, 12);
      capsule(g, 0.042, 0.1, C.mid, { y: -0.16 }, 10);
      ell(g, [0.05, 0.03, 0.062], C.dark, { y: -0.255, z: -0.015 }, 12);                // paw
      g.cone(0.04, 0.09, 6, C.base, { y: -0.1, z: 0.04, rz: PI });                      // feathering at the back
      l.add(part(g));
      return l;
    };
    this.legs = [mkLeg(-0.1, -0.2), mkLeg(0.1, -0.2), mkLeg(-0.1, 0.2), mkLeg(0.1, 0.2)];

    /* ---- the typical "carrot" tail, carried up, with a dark tip ---- */
    const tail = (this.tail = pivot(0, 0.14, 0.25, body));
    const tl = new GeoBuilder(true);
    tl.cone(0.075, 0.3, 10, C.base, { y: 0.15 });
    tl.cone(0.042, 0.11, 10, C.dark, { y: 0.255 });
    ell(tl, [0.058, 0.048, 0.052], C.mid, { y: 0.03 }, 10);
    tl.cone(0.035, 0.08, 6, C.mid, { x: -0.045, y: 0.09, z: 0.02, rz: 0.75, rx: 0.3 });
    tl.cone(0.035, 0.08, 6, C.mid, { x: 0.045, y: 0.12, z: 0.02, rz: -0.75, rx: 0.3 });
    tl.cone(0.03, 0.07, 6, C.dark, { y: 0.1, z: 0.05, rx: 1.0 });
    tail.add(part(tl));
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
  const g = new THREE.IcosahedronGeometry(r, 4); // round, with smooth shading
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
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); // its own: it glows when on fire
  return new THREE.Mesh(g, mat);
}
