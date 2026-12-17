import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { pick } from './util.js';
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
*/
export const TYPES = {
  fence:    { kind: 'low', len: 0.4, y0: 0, y1: 0.95, breakable: true, ball: [0, 0.95], debris: ['#f4f1e8', '#3f7f46'] },
  crates:   { kind: 'low', len: 0.6, y0: 0, y1: 0.95, breakable: true, ball: [0, 0.95], debris: ['#c78d4a', '#9a6533', '#ff9a1f'] },
  pots:     { kind: 'low', len: 0.5, y0: 0, y1: 0.9, breakable: true, ball: [0, 0.9], debris: ['#c4622d', '#3e8e3a', '#6b3b1f'] },
  bin:      { kind: 'low', len: 0.8, y0: 0, y1: 0.9, breakable: true, ball: [0, 0.9], debris: ['#2f7d32', '#1d5a20', '#222222'] },
  worksign: { kind: 'mid', len: 0.4, y0: 0.95, y1: 1.65, breakable: true, ball: [0, 1.65], debris: ['#e53935', '#ffffff', '#555555'] },
  laundry:  { kind: 'high', len: 0.3, y0: 1.05, y1: 2.7, breakable: false, ball: null },
  scaffold: { kind: 'high', len: 0.7, y0: 1.05, y1: 3.25, breakable: false, ball: null },
  moto:     { kind: 'low', len: 1.8, y0: 0, y1: 1.75, breakable: false, ball: [0, 1.75], debris: ['#d63031', '#0984e3', '#1c1c1c'] },
  car:      { kind: 'vehicle', len: 3.8, top: 1.45, breakable: false, ball: [0, 1.45], debris: ['#9aa3ad', '#2c3e50', '#1c1c1c'] },
  taxi:     { kind: 'vehicle', len: 3.8, top: 1.45, breakable: false, ball: [0, 1.45], debris: ['#f5c518', '#2c3e50', '#1c1c1c'] },
  van:      { kind: 'vehicle', len: 4.6, top: 2.2, breakable: false, ball: [0, 2.2], debris: ['#f2f2f2', '#2f80ed', '#1c1c1c'] },
  kiosk:    { kind: 'vehicle', len: 2.0, top: 2.78, breakable: false, ball: [0, 2.78], debris: ['#2e7d4f', '#f1c40f', '#e74c3c'] },
  bus:      { kind: 'vehicle', len: 10, top: 3.02, hw: 1.15, breakable: false, ball: [0, 3.02], debris: ['#1f63c6', '#f4f4f4', '#2c3e50'] },
  ramp:     { kind: 'ramp', len: 6, top: 3.02, hw: 1.05, breakable: false, ball: [0, 3.02], solid: true },
};

export class Obstacles {
  constructor(scene) {
    this.scene = scene;
    this.active = [];
    this.make = {
      fence: (() => { const g = MO.buildFence(); return () => new THREE.Mesh(g, sceneryMat); })(),
      crates: (() => { const g = MO.buildCrates(); return () => new THREE.Mesh(g, sceneryMat); })(),
      pots: (() => { const g = MO.buildPots(); return () => new THREE.Mesh(g, sceneryMat); })(),
      bin: (() => { const g = MO.buildFallenBin(); return () => new THREE.Mesh(g, sceneryMat); })(),
      worksign: () => MO.buildWorksign(),
      laundry: (() => { const g = MO.buildLaundry(); return () => new THREE.Mesh(g, sceneryMat); })(),
      scaffold: (() => { const g = MO.buildScaffold(); return () => new THREE.Mesh(g, sceneryMat); })(),
      moto: (() => { const g = MO.buildMoto(); return () => new THREE.Mesh(g, sceneryMat); })(),
      car: (() => { const gs = MO.CAR_COLORS.map((c) => MO.buildCar(c)); return () => new THREE.Mesh(pick(gs), sceneryMat); })(),
      taxi: (() => { const g = MO.buildCar('#f5c518', true); return () => new THREE.Mesh(g, sceneryMat); })(),
      van: (() => { const gs = [MO.buildVan('#f2f2f2', '#2f80ed'), MO.buildVan('#f2f2f2', '#e67e22'), MO.buildVan('#dfe6e9', '#27ae60')]; return () => new THREE.Mesh(pick(gs), sceneryMat); })(),
      kiosk: (() => { const g = MO.buildKiosk(); return () => new THREE.Mesh(g, sceneryMat); })(),
      bus: (() => { const gs = MO.BUS_COLORS.map((c) => MO.buildBus(c)); return () => new THREE.Mesh(pick(gs), sceneryMat); })(),
      ramp: (() => { const g = MO.buildRamp(6, 3.02); return () => new THREE.Mesh(g, sceneryMat); })(),
    };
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
  }

  update(dt, dist) {
    let removed = false;
    for (const o of this.active) {
      if (o.vel) o.z0 -= o.vel * dt;
      o.mesh.position.z = dist - (o.z0 + o.len / 2);
      if (!o.broken && o.z0 + o.len < dist - CONFIG.DESPAWN_BEHIND) {
        this.scene.remove(o.mesh);
        o.broken = true;
      }
      if (o.broken) removed = true;
    }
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
