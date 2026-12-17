import * as THREE from '../lib/three.module.min.js';
import { rand, pick } from './util.js';

const MAX = 320;

// Flying debris / sparkles drawn with one instanced mesh.
export class Effects {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color('#ffffff'));
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.parts = [];
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._p = new THREE.Vector3();
    this._s = new THREE.Vector3();
  }

  clear() {
    this.parts = [];
    this.mesh.count = 0;
  }

  burst(x, y, z, colors, n = 16, power = 1, size = 0.18, opts = {}) {
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= MAX) this.parts.shift();
      this.parts.push({
        x: x + rand(-0.3, 0.3), y: y + rand(-0.3, 0.3), z: z + rand(-0.2, 0.2),
        vx: rand(-3.5, 3.5) * power, vy: rand(2, 7) * power, vz: (opts.vz ?? rand(-5, 2)) * power,
        life: rand(0.6, 1.1), t: 0, s: size * rand(0.6, 1.4), flat: opts.flat || 1,
        c: new THREE.Color(pick(colors)), rx: rand(0, 6), ry: rand(0, 6), vr: rand(-12, 12),
        g: opts.gravity ?? 22,
      });
    }
  }

  update(dt, worldSpeed) {
    let n = 0;
    for (const p of this.parts) {
      p.t += dt;
      if (p.t > p.life) continue;
      p.vy -= p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += (p.vz + worldSpeed) * dt;
      if (p.y < p.s * 0.5) {
        p.y = p.s * 0.5;
        p.vy *= -0.35;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      p.rx += p.vr * dt;
      p.ry += p.vr * 0.7 * dt;
      const fade = Math.min(1, Math.max(0, (p.life - p.t) / (p.life * 0.35)));
      const s = p.s * fade;
      this._e.set(p.rx, p.ry, 0);
      this._q.setFromEuler(this._e);
      this._p.set(p.x, p.y, p.z);
      this._s.set(s, s * p.flat, s);
      this._m.compose(this._p, this._q, this._s);
      this.mesh.setMatrixAt(n, this._m);
      this.mesh.setColorAt(n, p.c);
      n++;
    }
    if (this.parts.length && this.parts[0].t > 2) this.parts = this.parts.filter((p) => p.t <= p.life);
    else if (n === 0) this.parts = [];
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
