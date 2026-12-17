import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { GeoBuilder, canvasTexture } from './util.js';

const MAX_COINS = 420;
export const POWER_INFO = {
  magnet: { icon: '🧲', label: 'Μαγνήτης' },
  fire: { icon: '🔥', label: 'Φωτιά' },
  spring: { icon: '👟', label: 'Ελατήρια' },
  x2: { icon: 'x2', label: 'Διπλοί πόντοι' },
};

// Each kind of power-up is built once; the ones on the street are copies that share
// its shapes and materials, so a new one costs nothing to make or to draw the first time.
const powerModels = {};
function powerMesh(type) {
  if (!powerModels[type]) powerModels[type] = buildPower(type);
  return powerModels[type].clone();
}

function buildPower(type) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#3a3a3a' });
  const g = new THREE.Group();
  if (type === 'magnet') {
    const b = new GeoBuilder();
    b.add(new THREE.TorusGeometry(0.3, 0.1, 6, 14, Math.PI), '#e53935', { rz: Math.PI });
    b.box(0.2, 0.18, 0.2, '#dfe6e9', { x: -0.3, y: -0.05 });
    b.box(0.2, 0.18, 0.2, '#dfe6e9', { x: 0.3, y: -0.05 });
    g.add(new THREE.Mesh(b.build(), mat));
  } else if (type === 'fire') {
    const b = new GeoBuilder();
    b.sphere(0.24, '#ff7a1a', {}, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.cone(0.1, 0.32, 5, i % 2 ? '#ffd23f' : '#e53935', { x: Math.cos(a) * 0.18, y: 0.2, z: Math.sin(a) * 0.18, rx: Math.sin(a) * 0.5, rz: -Math.cos(a) * 0.5 });
    }
    b.cone(0.12, 0.45, 5, '#ffd23f', { y: 0.32 });
    g.add(new THREE.Mesh(b.build(), mat));
  } else if (type === 'spring') {
    const b = new GeoBuilder();
    b.box(0.3, 0.2, 0.55, '#2ecc71', { y: 0.22 });
    b.box(0.32, 0.06, 0.58, '#ffffff', { y: 0.1 });
    b.box(0.28, 0.14, 0.2, '#2ecc71', { y: 0.36, z: 0.15 });
    for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.12, 0.025, 4, 10), '#bdc3c7', { y: -0.05 - i * 0.08, rx: Math.PI / 2 });
    g.add(new THREE.Mesh(b.build(), mat));
  } else {
    const tex = canvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#8e44ad';
      ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 64px system-ui, Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('x2', w / 2, h / 2 + 4);
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 20), [
      new THREE.MeshLambertMaterial({ color: '#6c2a8a', emissive: '#2a0a3a' }),
      new THREE.MeshLambertMaterial({ map: tex, emissive: '#222222' }),
      new THREE.MeshLambertMaterial({ map: tex, emissive: '#222222' }),
    ]);
    disc.rotation.x = Math.PI / 2;
    g.add(disc);
  }
  // soft glow ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.58, 24),
    // one pass is enough for a flat ring (saves a second shader)
    new THREE.MeshBasicMaterial({ color: '#fff6b0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false })
  );
  g.add(ring);
  return g;
}

export class Pickups {
  constructor(scene) {
    this.scene = scene;
    const b = new GeoBuilder();
    b.cyl(0.33, 0.33, 0.08, 16, '#ffcc33', { rx: Math.PI / 2 });
    b.cyl(0.22, 0.22, 0.1, 16, '#f0a800', { rx: Math.PI / 2 });
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#5a3c00' });
    this.coinMesh = new THREE.InstancedMesh(b.build(), mat, MAX_COINS);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.count = 0;
    scene.add(this.coinMesh);
    this.coins = [];
    this.powers = [];
    this.t = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3(1, 1, 1);
    this._axis = new THREE.Vector3(0, 1, 0);
  }

  clear() {
    this.coins = [];
    for (const p of this.powers) this.scene.remove(p.mesh);
    this.powers = [];
    this.coinMesh.count = 0;
  }

  addCoin(z, lane, y = 0.9) {
    if (this.coins.length >= MAX_COINS) return;
    this.coins.push({ z, x: CONFIG.LANES[lane], y, taken: false, mag: false });
  }

  // One of each power-up, for the warm-up in the first frame (World.warm).
  warmupMeshes() {
    return Object.keys(POWER_INFO).map(powerMesh);
  }

  addPower(type, z, lane, y = 1.1) {
    const mesh = powerMesh(type);
    this.scene.add(mesh);
    this.powers.push({ type, z, x: CONFIG.LANES[lane], y, mesh, taken: false });
  }

  // collect = false while not playing (just draw them)
  update(dt, game, collect = true) {
    this.t += dt;
    const P = game.dist;
    const p = game.player;
    const magnet = collect && game.power.magnet > 0;
    const pcy = p.y + p.height * 0.5;
    let n = 0;
    let anyTaken = false;
    this._q.setFromAxisAngle(this._axis, this.t * 3.2);
    for (const c of this.coins) {
      if (c.taken) { anyTaken = true; continue; }
      const ahead = c.z - P;
      if (ahead < -CONFIG.DESPAWN_BEHIND) { c.taken = true; anyTaken = true; continue; }
      if (ahead > CONFIG.SPAWN_AHEAD + 10) continue;
      if (magnet && ahead < 16 && ahead > -1) c.mag = true;
      if (c.mag && collect) {
        const k = 1 - Math.exp(-dt * 14);
        c.z += (P - c.z) * k;
        c.x += (p.x - c.x) * k;
        c.y += (pcy - c.y) * k;
      }
      if (collect && Math.abs(c.z - P) < 0.75 && Math.abs(c.x - p.x) < 0.85 && Math.abs(c.y - pcy) < 1.05) {
        c.taken = true;
        anyTaken = true;
        game.collectCoin(c);
        continue;
      }
      this._p.set(c.x, c.y, P - c.z);
      this._m.compose(this._p, this._q, this._s);
      this.coinMesh.setMatrixAt(n++, this._m);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;
    if (anyTaken && this.coins.length > 120) this.coins = this.coins.filter((c) => !c.taken);

    for (const pw of this.powers) {
      if (pw.taken) continue;
      const ahead = pw.z - P;
      if (ahead < -CONFIG.DESPAWN_BEHIND) { pw.taken = true; this.scene.remove(pw.mesh); continue; }
      pw.mesh.position.set(pw.x, pw.y + Math.sin(this.t * 3 + pw.z) * 0.15, P - pw.z);
      pw.mesh.rotation.y = this.t * 2;
      if (collect && Math.abs(pw.z - P) < 0.9 && Math.abs(pw.x - p.x) < 1.0 && Math.abs(pw.y - pcy) < 1.3) {
        pw.taken = true;
        this.scene.remove(pw.mesh);
        game.collectPower(pw.type, pw);
      }
    }
    if (this.powers.length > 8) this.powers = this.powers.filter((pw) => !pw.taken);
  }
}
