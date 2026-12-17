import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { rand, pick, chance, canvasTexture, damp } from './util.js';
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

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.items = [];
    this.makeSky();
    this.makeGround(renderer);
    this.variants = {
      buildings: Array.from({ length: 14 }, () => M.buildBuilding()),
      trees: [M.buildTree(), M.buildTree(), M.buildTree()],
      lamp: M.buildLamp(),
      scooters: ['#d63031', '#0984e3', '#f1c40f', '#ffffff'].map((c) => M.buildScooter(c)),
      bin: M.buildStreetBin(),
      bench: M.buildBench(),
      kiosk: buildKiosk(),
    };
    this.house = new StartHouse(scene);
    this.reset();
  }

  reset() {
    for (const it of this.items) this.scene.remove(it.mesh);
    this.items = [];
    this.next = { L: -40, R: -40, treeL: -4 + rand(0, 4), treeR: -2 + rand(0, 4), lampL: 2, lampR: 15, propL: 10, propR: 5 };
    this.house.reset();
    this.fill(0);
  }

  addItem(geom, x, z0, len, rotY = 0) {
    const mesh = new THREE.Mesh(geom, M.sceneryMat);
    mesh.rotation.y = rotY;
    mesh.position.x = x;
    this.scene.add(mesh);
    this.items.push({ mesh, z0, len });
    return mesh;
  }

  fill(dist) {
    const ahead = dist + CONFIG.DECOR_AHEAD;
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? -1 : 1;
      while (this.next[side] < ahead) {
        const v = pick(this.variants.buildings);
        this.addItem(v.geom, s * 12, this.next[side], v.W, s < 0 ? Math.PI / 2 : -Math.PI / 2);
        this.next[side] += v.W;
      }
      const tk = 'tree' + side;
      while (this.next[tk] < ahead) {
        this.addItem(pick(this.variants.trees), s * 5.9, this.next[tk], 0, rand(0, 6.28));
        this.next[tk] += rand(9, 15);
      }
      const lk = 'lamp' + side;
      while (this.next[lk] < ahead) {
        this.addItem(this.variants.lamp, s * 4.45, this.next[lk], 0, s < 0 ? 0 : Math.PI);
        this.next[lk] += 26;
      }
      const pk = 'prop' + side;
      while (this.next[pk] < ahead) {
        const z0 = this.next[pk];
        const r = Math.random();
        if (r < 0.4) this.addItem(pick(this.variants.scooters), s * 5.0, z0, 1, rand(-0.3, 0.3));
        else if (r < 0.65) this.addItem(this.variants.bin, s * 4.75, z0, 0.8, s < 0 ? Math.PI / 2 : -Math.PI / 2);
        else if (r < 0.88) this.addItem(this.variants.bench, s * 6.6, z0, 1.6, s < 0 ? Math.PI / 2 : -Math.PI / 2);
        else this.addItem(this.variants.kiosk, s * 5.6, z0, 2.0, s < 0 ? Math.PI / 2 : -Math.PI / 2);
        this.next[pk] += rand(12, 24);
      }
    }
  }

  update(dist, dt) {
    this.fill(dist);
    const keep = [];
    for (const it of this.items) {
      if (it.z0 + it.len < dist - CONFIG.DECOR_BEHIND) {
        this.scene.remove(it.mesh);
        continue;
      }
      it.mesh.position.z = dist - (it.z0 + it.len / 2);
      keep.push(it);
    }
    this.items = keep;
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
    for (let i = 0; i < 18; i++) {
      const a = rand(0, Math.PI * 2), r = rand(300, 380);
      const cl = new THREE.Mesh(M.buildCloud(), M.cloudMat);
      cl.position.set(Math.cos(a) * r, rand(45, 120), Math.sin(a) * r);
      cl.scale.setScalar(rand(6, 11));
      cl.lookAt(0, cl.position.y, 0);
      this.scene.add(cl);
    }
  }

  makeGround(renderer) {
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.roadTile = 6;
    this.roadTex = canvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#56595f';
      ctx.fillRect(0, 0, w, h);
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
    const walkMat = new THREE.MeshLambertMaterial({ map: this.walkTex });
    const curbMat = new THREE.MeshLambertMaterial({ color: '#e9e5db' });
    for (const s of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(3, GROUND_LEN), walkMat);
      walk.rotation.x = -Math.PI / 2;
      walk.position.set(s * 5.5, 0.15, 80 - GROUND_LEN / 2);
      this.scene.add(walk);
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, GROUND_LEN), curbMat);
      curb.position.set(s * 4.0, 0.085, 80 - GROUND_LEN / 2);
      this.scene.add(curb);
    }
    const base = new THREE.Mesh(new THREE.PlaneGeometry(200, GROUND_LEN), new THREE.MeshLambertMaterial({ color: '#cfc7b8' }));
    base.rotation.x = -Math.PI / 2;
    base.position.set(0, -0.03, 80 - GROUND_LEN / 2);
    this.scene.add(base);
  }
}
