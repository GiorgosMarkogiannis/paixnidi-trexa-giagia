import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { pick, shadeByHeight, nearGround, canvasTexture } from './util.js';
import { sceneryMat } from './models_city.js';
import * as MO from './models_obstacles.js';

/*
  kind:
    low     -> jump over (or kick it)
    mid     -> jump over or roll under (or kick it)
    high    -> roll under
    vehicle -> change lane, or stand on top (top = roof height)
    ramp    -> walk up onto the buses
  y0/y1: vertical body collider. ball: vertical range the ball can hit (null = ball passes under).
  sh: size of the soft shadow on the road under it [width, length].
*/
export const TYPES = {
  fence:    { kind: 'low', len: 0.4, y0: 0, y1: 0.95, breakable: true, ball: [0, 0.95], debris: ['#f4f1e8', '#3f7f46'], sh: [2.1, 0.8] },
  crates:   { kind: 'low', len: 0.6, y0: 0, y1: 0.95, breakable: true, ball: [0, 0.95], debris: ['#c78d4a', '#9a6533', '#ff9a1f'], sh: [2.1, 1.0] },
  pots:     { kind: 'low', len: 0.5, y0: 0, y1: 0.9, breakable: true, ball: [0, 0.9], debris: ['#c4622d', '#3e8e3a', '#6b3b1f'], sh: [2.1, 0.9] },
  bin:      { kind: 'low', len: 0.8, y0: 0, y1: 0.9, breakable: true, ball: [0, 0.9], debris: ['#2f7d32', '#1d5a20', '#222222'], sh: [2.0, 1.3] },
  worksign: { kind: 'mid', len: 0.4, y0: 0.95, y1: 1.65, breakable: true, ball: [0, 1.65], debris: ['#e53935', '#ffffff', '#555555'], sh: [2.1, 0.8] },
  laundry:  { kind: 'high', len: 0.3, y0: 1.05, y1: 2.7, breakable: false, ball: null },
  scaffold: { kind: 'high', len: 0.7, y0: 1.05, y1: 3.25, breakable: false, ball: null },
  moto:     { kind: 'low', len: 1.8, y0: 0, y1: 1.75, breakable: false, ball: [0, 1.75], debris: ['#d63031', '#0984e3', '#1c1c1c'], sh: [1.1, 2.3] },
  car:      { kind: 'vehicle', len: 3.8, top: 1.45, breakable: false, ball: [0, 1.45], debris: ['#9aa3ad', '#2c3e50', '#1c1c1c'], sh: [2.35, 4.4] },
  taxi:     { kind: 'vehicle', len: 3.8, top: 1.45, breakable: false, ball: [0, 1.45], debris: ['#f5c518', '#2c3e50', '#1c1c1c'], sh: [2.35, 4.4] },
  van:      { kind: 'vehicle', len: 4.6, top: 2.2, breakable: false, ball: [0, 2.2], debris: ['#f2f2f2', '#2f80ed', '#1c1c1c'], sh: [2.45, 5.2] },
  kiosk:    { kind: 'vehicle', len: 2.0, top: 2.78, breakable: false, ball: [0, 2.78], debris: ['#2e7d4f', '#f1c40f', '#e74c3c'], sh: [2.3, 2.5] },
  bus:      { kind: 'vehicle', len: 10, top: 3.02, hw: 1.15, breakable: false, ball: [0, 3.02], debris: ['#1f63c6', '#f4f4f4', '#2c3e50'], sh: [2.85, 10.6] },
  ramp:     { kind: 'ramp', len: 6, top: 3.02, hw: 1.05, breakable: false, ball: [0, 3.02], solid: true },
};

// Soft-edged rectangle for the shadows under obstacles (black, alpha fades at the edges).
function softRectTexture() {
  return canvasTexture(64, 64, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const dx = Math.max(0, Math.abs(((i + 0.5) / w) * 2 - 1) - 0.5);
        const dy = Math.max(0, Math.abs(((j + 0.5) / h) * 2 - 1) - 0.5);
        const a = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 0.5);
        img.data[(j * w + i) * 4 + 3] = Math.round(255 * a * a * (3 - 2 * a));
      }
    }
    ctx.putImageData(img, 0, 0);
  });
}

const MAX_SHADOWS = 48;
const _sm = new THREE.Matrix4();

export class Obstacles {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
    // darker where they touch the ground (baked into the colours, free to draw)
    const ao = (g) => shadeByHeight(g, nearGround(0.66, 0.9));
    // Every shape is built once; each obstacle on the street shares one of them.
    this.shapes = [];
    const one = (g) => this.some([g]);
    const sign = MO.buildWorksign();
    this.make = {
      fence: one(ao(MO.buildFence())),
      crates: one(ao(MO.buildCrates())),
      pots: one(ao(MO.buildPots())),
      bin: one(ao(MO.buildFallenBin())),
      worksign: () => sign.clone(),
      laundry: one(ao(MO.buildLaundry())),
      scaffold: one(ao(MO.buildScaffold())),
      moto: one(ao(MO.buildMoto())),
      car: this.some(MO.CAR_COLORS.map((c) => ao(MO.buildCar(c)))),
      taxi: one(ao(MO.buildCar('#f5c518', true))),
      van: this.some([MO.buildVan('#f2f2f2', '#2f80ed'), MO.buildVan('#f2f2f2', '#e67e22'), MO.buildVan('#dfe6e9', '#27ae60')].map(ao)),
      kiosk: one(ao(MO.buildKiosk())),
      bus: this.some(MO.BUS_COLORS.map((c) => ao(MO.buildBus(c)))),
      ramp: one(MO.buildRamp(6, 3.02)),
    };
    // Soft shadows on the road under the obstacles: all of them in ONE draw call.
    const sg = new THREE.PlaneGeometry(1, 1);
    sg.rotateX(-Math.PI / 2);
    this.shadows = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({
      map: softRectTexture(), color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false,
    }), MAX_SHADOWS);
    this.shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 1;
    this.shadows.count = 0;
    scene.add(this.shadows);
  }

  // A maker that picks one of these shapes at random.
  some(gs) {
    this.shapes.push(...gs);
    return () => new THREE.Mesh(pick(gs), sceneryMat);
  }

  // One of every shape, for the warm-up in the first frame (World.warm).
  warmupMeshes() {
    return [...this.shapes.map((g) => new THREE.Mesh(g, sceneryMat)), this.make.worksign()];
  }

  add(type, lane, z0, opts = {}) {
    const def = TYPES[type];
    const mesh = this.make[type]();
    if (opts.flip) mesh.rotation.y = Math.PI;
    const o = {
      type, def, lane, x: CONFIG.LANES[lane], z0, len: def.len, hw: def.hw ?? 0.95,
      vel: opts.vel || 0, mesh, broken: false, prevZ: false, prevX: false,
    };
    mesh.position.x = o.x;
    this.scene.add(mesh);
    this.active.push(o);
    return o;
  }

  remove(o) {
    o.broken = true;
    this.scene.remove(o.mesh);
  }

  clear() {
    for (const o of this.active) this.scene.remove(o.mesh);
    this.active = [];
    this.shadows.count = 0;
  }

  update(dt, dist) {
    let removed = false;
    let n = 0;
    for (const o of this.active) {
      if (o.vel) o.z0 -= o.vel * dt;
      o.mesh.position.z = dist - (o.z0 + o.len / 2);
      if (!o.broken && o.z0 + o.len < dist - CONFIG.DESPAWN_BEHIND) {
        this.scene.remove(o.mesh);
        o.broken = true;
      }
      if (o.broken) removed = true;
      else if (o.def.sh && o.mesh.visible && n < MAX_SHADOWS) {
        _sm.makeScale(o.def.sh[0], 1, o.def.sh[1]).setPosition(o.x, 0.02, o.mesh.position.z);
        this.shadows.setMatrixAt(n++, _sm);
      }
    }
    this.shadows.count = n;
    if (n) this.shadows.instanceMatrix.needsUpdate = true;
    if (removed) this.active = this.active.filter((o) => !o.broken);
  }

  // Height of the surface the player can stand on at (x, P).
  groundAt(x, P, y) {
    let g = 0;
    for (const o of this.active) {
      const k = o.def.kind;
      if (o.broken || (k !== 'vehicle' && k !== 'ramp')) continue;
      if (P < o.z0 - 0.1 || P > o.z0 + o.len + 0.1) continue;
      if (Math.abs(x - o.x) > o.hw + 0.1) continue;
      let h;
      if (k === 'ramp') h = o.def.top * Math.min(1, Math.max(0, (P - o.z0) / o.len));
      else h = o.def.top;
      if (k === 'ramp' || h <= y + CONFIG.STEP_UP) g = Math.max(g, h);
    }
    return g;
  }

  // Returns { type: 'crash' | 'stumble', o } or null.
  collide(p, P) {
    const ph = p.height, py = p.y;
    let result = null;
    for (const o of this.active) {
      if (o.broken) continue;
      if (o.z0 > P + 6 || o.z0 + o.len < P - 6) { o.prevZ = false; o.prevX = false; continue; }
      const zNow = P + CONFIG.PLAYER_HD > o.z0 && P - CONFIG.PLAYER_HD < o.z0 + o.len;
      const xNow = Math.abs(p.x - o.x) < o.hw + CONFIG.PLAYER_HW;
      const k = o.def.kind;
      let vNow;
      if (k === 'vehicle') vNow = py < o.def.top - CONFIG.STEP_UP;
      else if (k === 'ramp') vNow = false;
      else vNow = py < o.def.y1 && py + ph > o.def.y0;
      if (zNow && xNow && vNow && !result) {
        if (!o.prevZ && o.prevX) result = { type: 'crash', o };
        else if (!o.prevX) result = { type: 'stumble', o };
      }
      o.prevZ = zNow;
      o.prevX = xNow;
    }
    return result;
  }

  // First obstacle the ball touches in a lane between track positions zA..zB at height by.
  ballHit(lane, zA, zB, by, fire) {
    const lx = CONFIG.LANES[lane];
    let best = null;
    for (const o of this.active) {
      if (o.broken || !o.def.ball) continue;
      if (Math.abs(o.x - lx) > 0.5) continue;
      if (o.z0 > zB || o.z0 + o.len < zA) continue;
      if (by < o.def.ball[0] || by > o.def.ball[1] + 0.2) continue;
      if (fire && o.def.solid) { /* ramps stop even the fire ball */ }
      if (!best || o.z0 < best.z0) best = o;
    }
    return best;
  }

  // Center of an obstacle in rendered coordinates.
  centerOf(o, dist, out = new THREE.Vector3()) {
    const top = o.def.top ?? o.def.y1 ?? 1;
    return out.set(o.x, Math.max(0.5, top * 0.55), dist - (o.z0 + o.len / 2));
  }
}
