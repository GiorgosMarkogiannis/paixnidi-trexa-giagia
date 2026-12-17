import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { rand, pick, chance, canvasTexture, damp, shadeByHeight, nearGround } from './util.js';
import * as M from './models_city.js';
import { buildKiosk } from './models_obstacles.js';

const GROUND_LEN = 340; // ground planes go from z=+80 to z=-260

/* The house at the start of the street, with the window that gets broken. */
class StartHouse {
  constructor(scene) {
    const H = M.buildHouse();
    this.group = new THREE.Group();
    this.glassMat = new THREE.MeshLambertMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.55 });
    this.body = new THREE.Mesh(H.body, M.sceneryMat);
    this.glass = new THREE.Mesh(H.glass, this.glassMat);
    this.shards = new THREE.Mesh(H.shards, this.glassMat);
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(H.DX - 0.6, 0, 0.15);
    this.doorPivot.add(new THREE.Mesh(H.door, M.sceneryMat));
    this.group.add(this.body, this.glass, this.shards, this.doorPivot);
    scene.add(this.group);
    this.WX = H.WX; this.WY = H.WY; this.DX = H.DX;
    this.trackZ = -9;
    this.reset();
  }
  reset() {
    this.glass.visible = true;
    this.shards.visible = false;
    this.doorOpen = false;
    this.doorPivot.rotation.y = 0;
  }
  shatter() { this.glass.visible = false; this.shards.visible = true; }
  openDoor() { this.doorOpen = true; }
  frontZ(dist) { return dist - this.trackZ; }
  windowPos(dist, out = new THREE.Vector3()) { return out.set(this.WX, this.WY, this.frontZ(dist) + 0.1); }
  doorPos(dist, out = new THREE.Vector3()) { return out.set(this.DX, 0, this.frontZ(dist) - 0.3); }
  update(dist, dt) {
    const z = this.frontZ(dist);
    this.group.position.z = z;
    this.group.visible = z < 150;
    if (this.doorOpen) this.doorPivot.rotation.y = damp(this.doorPivot.rotation.y, -1.7, 8, dt);
  }
}

// Merges placed shapes (GeoBuilder geometries: position, normal, colour) into ONE
// geometry. Phones are slow at drawing many separate objects, so each stretch of
// street (and the whole sky of clouds) is drawn as a single object.
function mergePlaced(parts) {
  let n = 0;
  for (const p of parts) n += p.geom.attributes.position.count;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  let o = 0;
  for (const p of parts) {
    nm.getNormalMatrix(p.matrix);
    const P = p.geom.attributes.position, N = p.geom.attributes.normal, C = p.geom.attributes.color;
    for (let i = 0; i < P.count; i++, o += 3) {
      v.fromBufferAttribute(P, i).applyMatrix4(p.matrix);
      pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z;
      col[o] = C.getX(i); col[o + 1] = C.getY(i); col[o + 2] = C.getZ(i);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

// One stretch of street for one side (s = -1 left, +1 right): a row of 5-6
// apartment blocks, with trees, lamps and street things in front of them.
function buildPiece(parts, s) {
  const items = [];
  const face = s < 0 ? Math.PI / 2 : -Math.PI / 2;
  let len = 0;
  const count = chance(0.5) ? 6 : 5;
  for (let i = 0; i < count; i++) {
    const b = pick(parts.buildings);
    items.push([b.geom, s * 12, len + b.W / 2, face]);
    len += b.W;
  }
  for (let t = rand(1, 7); t < len - 1; t += rand(9, 15)) items.push([pick(parts.trees), s * 5.9, t, rand(0, 6.28)]);
  for (let t = rand(2, 14); t < len - 1; t += 26) items.push([parts.lamp, s * 4.45, t, s < 0 ? 0 : Math.PI]);
  for (let t = rand(3, 12); t < len - 2.5; t += rand(12, 24)) {
    const r = Math.random();
    if (r < 0.4) items.push([pick(parts.scooters), s * 5.0, t + 0.5, rand(-0.3, 0.3)]);
    else if (r < 0.65) items.push([parts.bin, s * 4.75, t + 0.4, face]);
    else if (r < 0.88) items.push([parts.bench, s * 6.6, t + 0.8, face]);
    else items.push([parts.kiosk, s * 5.6, t + 1.0, face]);
  }
  // The mesh sits at the middle of the stretch: a point t along it is at local z = len/2 - t.
  const list = items.map(([geom, x, t, ry]) => ({ geom, matrix: new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, len / 2 - t) }));
  return { geom: mergePlaced(list), len };
}

const PIECES_PER_SIDE = 5;

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.pieces = [];
    this.makeSky();
    this.makeGround(renderer);
    const parts = {
      buildings: Array.from({ length: 14 }, () => M.buildBuilding()),
      trees: [M.buildTree(), M.buildTree(), M.buildTree()],
      lamp: M.buildLamp(),
      scooters: ['#d63031', '#0984e3', '#f1c40f', '#ffffff'].map((c) => M.buildScooter(c)),
      bin: M.buildStreetBin(),
      bench: M.buildBench(),
      kiosk: shadeByHeight(buildKiosk(), nearGround(0.66, 0.9)),
    };
    // Ready-made stretches of street for each side; the street is a random row of them.
    this.kinds = { L: [], R: [] };
    for (let i = 0; i < PIECES_PER_SIDE; i++) {
      this.kinds.L.push(buildPiece(parts, -1));
      this.kinds.R.push(buildPiece(parts, 1));
    }
    // Send every stretch to the graphics card during the first frame (drawn once,
    // out of sight), so none of them causes a hiccup when it first comes into view.
    this.warmup = [];
    this.warm([...this.kinds.L, ...this.kinds.R].map((k) => new THREE.Mesh(k.geom, M.sceneryMat)));
    this.house = new StartHouse(scene);
    this.reset();
  }

  reset() {
    for (const p of this.pieces) this.scene.remove(p.mesh);
    this.pieces = [];
    this.next = { L: -40, R: -40 };
    this.house.reset();
    this.fill(0);
  }

  fill(dist) {
    const ahead = dist + CONFIG.DECOR_AHEAD;
    for (const side of ['L', 'R']) {
      while (this.next[side] < ahead) {
        const k = pick(this.kinds[side]);
        const mesh = new THREE.Mesh(k.geom, M.sceneryMat);
        this.scene.add(mesh);
        this.pieces.push({ mesh, z0: this.next[side], len: k.len });
        this.next[side] += k.len;
      }
    }
  }

  // Draw these in the next frame, out of sight, so their shapes, pictures and
  // shaders are on the graphics card before they are needed (see endWarmup).
  warm(objs) {
    for (const o of objs) {
      o.position.set(0, -60, 900);
      o.traverse((m) => { m.frustumCulled = false; m.visible = true; });
      this.scene.add(o);
      this.warmup.push(o);
    }
  }

  // Called right after a frame is drawn: the warm-up copies are needed only once.
  endWarmup() {
    if (!this.warmup.length) return;
    for (const m of this.warmup) this.scene.remove(m);
    this.warmup = [];
  }

  update(dist, dt) {
    this.fill(dist);
    let gone = false;
    for (const p of this.pieces) {
      if (p.z0 + p.len < dist - CONFIG.DECOR_BEHIND) { this.scene.remove(p.mesh); p.gone = true; gone = true; }
      else p.mesh.position.z = dist - (p.z0 + p.len / 2);
    }
    if (gone) this.pieces = this.pieces.filter((p) => !p.gone);
    this.roadTex.offset.y = (dist / this.roadTile) % 1;
    this.walkTex.offset.y = (dist / this.walkTile) % 1;
    this.house.update(dist, dt);
  }

  makeSky() {
    const R = 450;
    const g = new THREE.SphereGeometry(R, 32, 16);
    const pos = g.attributes.position;
    const top = new THREE.Color('#3d9be0'), hor = new THREE.Color('#cfe9f7');
    const cols = [];
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / R);
      c.copy(hor).lerp(top, Math.pow(t, 0.55));
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    const o = new THREE.Object3D();
    const clouds = [];
    for (let i = 0; i < 18; i++) {
      const a = rand(0, Math.PI * 2), r = rand(300, 380);
      o.position.set(Math.cos(a) * r, rand(45, 120), Math.sin(a) * r);
      o.scale.setScalar(rand(6, 11));
      o.lookAt(0, o.position.y, 0);
      o.updateMatrix();
      clouds.push({ geom: M.buildCloud(), matrix: o.matrix.clone() });
    }
    this.scene.add(new THREE.Mesh(mergePlaced(clouds), M.cloudMat));
  }

  makeGround(renderer) {
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.roadTile = 6;
    this.roadTex = canvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#56595f';
      ctx.fillRect(0, 0, w, h);
      // darker tyre tracks along each lane, and darker gutters by the kerbs
      const band = (u, half, alpha) => {
        const g = ctx.createLinearGradient((u - half) * w, 0, (u + half) * w, 0);
        g.addColorStop(0, 'rgba(24,26,30,0)');
        g.addColorStop(0.5, `rgba(24,26,30,${alpha})`);
        g.addColorStop(1, 'rgba(24,26,30,0)');
        ctx.fillStyle = g;
        ctx.fillRect((u - half) * w, 0, half * 2 * w, h);
      };
      for (const lane of [0.2, 0.5, 0.8]) for (const d of [-0.085, 0.085]) band(lane + d, 0.04, 0.2);
      band(0, 0.07, 0.35);
      band(1, 0.07, 0.35);
      for (let i = 0; i < 1500; i++) {
        const v = (70 + Math.random() * 40) | 0;
        ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.fillStyle = '#f2f2f2';
      for (const u of [0.35, 0.65]) ctx.fillRect(u * w - 3, 0, 6, h * 0.5);
      for (const u of [0.05, 0.95]) ctx.fillRect(u * w - 3, 0, 6, h);
    });
    this.roadTex.wrapS = this.roadTex.wrapT = THREE.RepeatWrapping;
    this.roadTex.anisotropy = aniso;
    this.roadTex.repeat.set(1, GROUND_LEN / this.roadTile);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(8, GROUND_LEN), new THREE.MeshLambertMaterial({ map: this.roadTex }));
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, 80 - GROUND_LEN / 2);
    this.scene.add(road);

    this.walkTile = 1.2;
    this.walkTex = canvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#ddd7cb';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 300; i++) {
        const v = (195 + Math.random() * 30) | 0;
        ctx.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.fillStyle = '#bdb5a7';
      ctx.fillRect(0, 0, w, 3);
      ctx.fillRect(0, h / 2, w, 3);
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(w / 2, 0, 3, h);
    });
    this.walkTex.wrapS = this.walkTex.wrapT = THREE.RepeatWrapping;
    this.walkTex.anisotropy = aniso;
    this.walkTex.repeat.set(3 / this.walkTile, GROUND_LEN / this.walkTile);
    // The sun comes from the left: the buildings on the left throw their shade
    // on the left pavement, so it is a little darker and cooler.
    const walkMat = new THREE.MeshLambertMaterial({ map: this.walkTex });
    const walkShade = new THREE.MeshLambertMaterial({ map: this.walkTex, color: '#c9cfd9' });
    const curbMat = new THREE.MeshLambertMaterial({ color: '#e9e5db' });
    const curbShade = new THREE.MeshLambertMaterial({ color: '#bfc3c9' });
    for (const s of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(3, GROUND_LEN), s < 0 ? walkShade : walkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(s * 5.5, 0.15, 80 - GROUND_LEN / 2);
      this.scene.add(walk);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, GROUND_LEN), s < 0 ? curbShade : curbMat);
      curb.position.set(s * 4.0, 0.085, 80 - GROUND_LEN / 2);
      this.scene.add(curb);
    }
    const base = new THREE.Mesh(new THREE.PlaneGeometry(200, GROUND_LEN), new THREE.MeshLambertMaterial({ color: '#cfc7b8' }));
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -0.03, 80 - GROUND_LEN / 2);
    this.scene.add(base);
  }
}
