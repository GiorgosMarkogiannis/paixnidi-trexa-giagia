import * as THREE from '../lib/three.module.min.js';

export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function weighted(entries) {
  // entries: [[value, weight], ...]
  let total = 0;
  for (const e of entries) total += Math.max(0, e[1]);
  let r = Math.random() * total;
  for (const e of entries) {
    r -= Math.max(0, e[1]);
    if (r <= 0) return e[0];
  }
  return entries[entries.length - 1][0];
}

// Small deterministic random generator (same "random" shape every time).
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _c2 = new THREE.Color();

// Builds ONE merged geometry with vertex colours out of many simple shapes,
// so a whole building / character part is a single draw call.
// o.top: a second colour for the top of the shape, fading from `color` at the
// bottom (e.g. window glass reflecting the sky). It costs nothing when drawing.
// indexed = true keeps the shapes' shared corners (an index): smooth round shapes
// then have about 5 times fewer points for the graphics card to work out.
export class GeoBuilder {
  constructor(indexed = false) {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = indexed ? [] : null;
  }
  add(geom, color, o = {}) {
    const g = geom.index && !this.idx ? geom.toNonIndexed() : geom;
    const base = this.pos.length / 3;
    let ys = null;
    if (o.top) {
      const P0 = g.attributes.position;
      ys = new Float32Array(P0.count);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < P0.count; i++) { const y = P0.getY(i); ys[i] = y; lo = Math.min(lo, y); hi = Math.max(hi, y); }
      for (let i = 0; i < ys.length; i++) ys[i] = hi > lo ? (ys[i] - lo) / (hi - lo) : 0;
      _c2.set(o.top);
    }
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
    _q.setFromEuler(_e);
    _p.set(o.x || 0, o.y || 0, o.z || 0);
    const s = o.s ?? 1;
    _s.set(o.sx ?? s, o.sy ?? s, o.sz ?? s);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    if (!g.attributes.normal) g.computeVertexNormals();
    _c.set(color);
    const P = g.attributes.position.array;
    const N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i++) {
      this.pos.push(P[i]);
      this.nor.push(N[i]);
    }
    for (let i = 0; i < P.length / 3; i++) {
      if (ys) {
        const t = ys[i];
        this.col.push(_c.r + (_c2.r - _c.r) * t, _c.g + (_c2.g - _c.g) * t, _c.b + (_c2.b - _c.b) * t);
      } else this.col.push(_c.r, _c.g, _c.b);
    }
    if (this.idx) {
      if (g.index) for (const i of g.index.array) this.idx.push(base + i);
      else for (let i = 0; i < P.length / 3; i++) this.idx.push(base + i);
    }
    if (g !== geom) g.dispose();
    geom.dispose();
    return this;
  }
  box(w, h, d, color, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, o); }
  cyl(rt, rb, h, seg, color, o) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
  cone(r, h, seg, color, o) { return this.add(new THREE.ConeGeometry(r, h, seg), color, o); }
  sphere(r, color, o, detail = 0) { return this.add(new THREE.IcosahedronGeometry(r, detail), color, o); }
  wedge(w, h, len, color, o) { return this.add(wedgeGeometry(w, h, len), color, o); }
  get empty() { return this.pos.length === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.idx) g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// Cheap "ambient occlusion" baked into the vertex colours (no cost when drawing):
// f(y) gives a brightness factor for each height, e.g. darker near the ground.
export function shadeByHeight(geom, f) {
  const P = geom.attributes.position, C = geom.attributes.color;
  for (let i = 0; i < P.count; i++) {
    const k = f(P.getY(i));
    C.setXYZ(i, C.getX(i) * k, C.getY(i) * k, C.getZ(i) * k);
  }
  C.needsUpdate = true;
  return geom;
}
// Things standing on the street: a little darker where they touch the ground.
export const nearGround = (min = 0.68, h = 0.8) => (y) => min + (1 - min) * smoothstep(0, h, y);
// Buildings: darker down at street level, full colour at the top.
export const streetCanyon = (H, min = 0.72) => (y) => min + (1 - min) * clamp(y / H, 0, 1);

// Ramp shape: height 0 at z=+len/2 (near end), height h at z=-len/2 (far end).
export function wedgeGeometry(w, h, len) {
  const hw = w / 2, hl = len / 2;
  const v = [[-hw, 0, hl], [hw, 0, hl], [hw, 0, -hl], [-hw, 0, -hl], [-hw, h, -hl], [hw, h, -hl]];
  const idx = [0, 2, 1, 0, 3, 2, 0, 1, 5, 0, 5, 4, 3, 4, 5, 3, 5, 2, 0, 4, 3, 1, 2, 5];
  const pos = [];
  for (const i of idx) pos.push(...v[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Soft round shadow under characters.
let shadowTex = null;
export function makeShadow(radius, opacity = 0.32) {
  if (!shadowTex) {
    shadowTex = canvasTexture(64, 64, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.6, 'rgba(0,0,0,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false, color: 0x000000 })
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}
