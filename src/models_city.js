import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, rand, randInt, pick, chance, shadeByHeight, nearGround, streetCanyon } from './util.js';

export const sceneryMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const cloudMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });

const WALLS = ['#f4f1ea', '#f2e3c2', '#ecd09a', '#efc9b8', '#dfe5ea', '#f5e7a1', '#e8d8c8', '#f7efe1', '#e9e4d6'];
const SHUTTERS = ['#3c7d4a', '#2f5f8f', '#7a5230', '#4f8a8b', '#a23b2e', '#2f7f6f'];
const AWNINGS = [['#2f8f4e', '#f4f4f4'], ['#e07a1f', '#f4f4f4'], ['#2f5f8f', '#f4f4f4'], ['#c0392b', '#f4f4f4'], ['#e8b923', '#f4f4f4']];
const RAILS = ['#2b2b2b', '#f0f0f0', '#5a5a5a'];
const GREENS = ['#3e8e3a', '#4fa046', '#2f7a34'];

/* Greek apartment block (πολυκατοικία). Local: width W along x, front face at z=+D/2. */
export function buildBuilding() {
  const W = pick([7, 8, 9, 10, 11]);
  const D = 10;
  const floors = randInt(3, 6);
  const wall = pick(WALLS), shutter = pick(SHUTTERS), aw = pick(AWNINGS), rail = pick(RAILS);
  const trim = '#fbfbf7';
  const solidRail = chance(0.5);
  const GF = 3.2, FH = 3.0;
  const H = GF + floors * FH;
  const fz = D / 2;
  const b = new GeoBuilder();

  b.box(W, H, D, wall, { y: H / 2 });
  b.box(W + 0.04, 0.45, D + 0.04, '#bdb6aa', { y: 0.225 });

  // ground floor shop + entrance
  const shopW = W * 0.6, shopX = -W * 0.14;
  b.box(shopW, 2.1, 0.1, '#223241', { x: shopX, y: 1.55, z: fz + 0.03, top: '#5d7d97' }); // shop window reflecting the sky
  b.box(shopW + 0.24, 0.14, 0.16, trim, { x: shopX, y: 2.64, z: fz + 0.06 });
  b.box(0.08, 2.1, 0.12, trim, { x: shopX, y: 1.55, z: fz + 0.06 });
  const doorX = W / 2 - 1.05;
  b.box(1.1, 2.35, 0.1, '#6b4a2f', { x: doorX, y: 1.175, z: fz + 0.03 });
  b.box(1.3, 0.12, 0.14, trim, { x: doorX, y: 2.4, z: fz + 0.06 });
  const sw0 = shopW + 0.4;
  const stripes = Math.max(4, Math.round(sw0 / 0.45));
  const sw = sw0 / stripes;
  for (let i = 0; i < stripes; i++) {
    b.box(sw, 0.05, 1.45, i % 2 ? aw[1] : aw[0], { x: shopX - sw0 / 2 + sw * (i + 0.5), y: 2.82, z: fz + 0.68, rx: 0.36 });
  }
  b.box(sw0, 0.22, 0.04, aw[0], { x: shopX, y: 2.45, z: fz + 1.37 });

  // floors with balconies
  const nWin = Math.max(2, Math.round(W / 3.3));
  const sp = W / nWin;
  for (let f = 0; f < floors; f++) {
    const y0 = GF + f * FH;
    b.box(W - 0.3, 0.16, 1.25, trim, { y: y0 + 0.08, z: fz + 0.62 });
    if (solidRail) {
      b.box(W - 0.3, 0.85, 0.1, wall, { y: y0 + 0.58, z: fz + 1.2 });
      b.box(0.1, 0.85, 1.2, wall, { x: -(W / 2 - 0.2), y: y0 + 0.58, z: fz + 0.62 });
      b.box(0.1, 0.85, 1.2, wall, { x: W / 2 - 0.2, y: y0 + 0.58, z: fz + 0.62 });
      b.box(W - 0.26, 0.06, 0.16, trim, { y: y0 + 1.03, z: fz + 1.2 });
    } else {
      b.box(W - 0.3, 0.06, 0.07, rail, { y: y0 + 1.05, z: fz + 1.2 });
      b.box(0.06, 0.06, 1.2, rail, { x: -(W / 2 - 0.18), y: y0 + 1.05, z: fz + 0.62 });
      b.box(0.06, 0.06, 1.2, rail, { x: W / 2 - 0.18, y: y0 + 1.05, z: fz + 0.62 });
      for (let x = -W / 2 + 0.35; x < W / 2 - 0.3; x += 0.42) b.box(0.04, 0.9, 0.04, rail, { x, y: y0 + 0.6, z: fz + 1.2 });
    }
    for (let i = 0; i < nWin; i++) {
      const cx = -W / 2 + sp * (i + 0.5);
      b.box(1.16, 2.24, 0.06, trim, { x: cx, y: y0 + 1.3, z: fz + 0.01 });
      b.box(1.0, 2.1, 0.08, '#2c4760', { x: cx, y: y0 + 1.3, z: fz + 0.03, top: '#86a9c6' });
      b.box(0.5, 2.1, 0.06, shutter, { x: cx - 0.85, y: y0 + 1.3, z: fz + 0.04 });
      b.box(0.5, 2.1, 0.06, shutter, { x: cx + 0.85, y: y0 + 1.3, z: fz + 0.04 });
      const r = Math.random();
      if (r < 0.3) {
        const ax = cx + (chance(0.5) ? 0.9 : -0.9);
        b.box(0.75, 0.5, 0.34, '#f0f0f0', { x: ax, y: y0 + 0.41, z: fz + 0.4 });
        b.box(0.45, 0.34, 0.02, '#b8b8b8', { x: ax, y: y0 + 0.41, z: fz + 0.58 });
      } else if (r < 0.58) {
        for (const px of [cx - 0.9, cx + 0.9]) {
          b.box(0.3, 0.3, 0.3, '#c4622d', { x: px, y: y0 + 0.31, z: fz + 0.85 });
          b.sphere(0.24, pick(GREENS), { x: px, y: y0 + 0.62, z: fz + 0.85 }, 0);
          if (chance(0.5)) b.sphere(0.09, pick(['#e63946', '#ff6fae', '#f1c40f']), { x: px + 0.08, y: y0 + 0.82, z: fz + 0.95 }, 0);
        }
      }
    }
    if (chance(0.35)) {
      const n = Math.round((W - 0.4) / 0.5);
      const w = (W - 0.4) / n;
      for (let i = 0; i < n; i++) {
        b.box(w, 0.05, 1.35, i % 2 ? aw[1] : aw[0], { x: -(W - 0.4) / 2 + w * (i + 0.5), y: y0 + 2.62, z: fz + 0.62, rx: 0.42 });
      }
    }
  }

  // roof: parapet + solar water heater (very Greek)
  b.box(W, 0.5, 0.14, wall, { y: H + 0.25, z: fz - 0.07 });
  b.box(W, 0.5, 0.14, wall, { y: H + 0.25, z: -fz + 0.07 });
  b.box(0.14, 0.5, D, wall, { x: -W / 2 + 0.07, y: H + 0.25 });
  b.box(0.14, 0.5, D, wall, { x: W / 2 - 0.07, y: H + 0.25 });
  if (chance(0.8)) {
    const sx = rand(-W / 2 + 1.5, W / 2 - 1.5), sz = rand(-2, 2.5);
    b.box(1.7, 0.08, 1.2, '#1f3f6e', { x: sx, y: H + 0.75, z: sz, rx: 0.6 });
    b.cyl(0.3, 0.3, 1.6, 10, '#e9e9e9', { x: sx, y: H + 1.3, z: sz - 0.55, rz: Math.PI / 2 });
    b.box(0.06, 1.0, 0.06, '#888888', { x: sx - 0.7, y: H + 0.5, z: sz - 0.55 });
    b.box(0.06, 1.0, 0.06, '#888888', { x: sx + 0.7, y: H + 0.5, z: sz - 0.55 });
  }
  if (chance(0.5)) {
    const ax = rand(-W / 2 + 1, W / 2 - 1);
    b.box(0.05, 2.0, 0.05, '#777777', { x: ax, y: H + 1.0, z: -2 });
    for (let i = 0; i < 3; i++) b.box(0.9 - i * 0.2, 0.03, 0.03, '#777777', { x: ax, y: H + 1.4 + i * 0.25, z: -2 });
  }
  // darker down at street level, like a real narrow street
  return { geom: shadeByHeight(b.build(), streetCanyon(H)), W, H };
}

/* Bitter-orange tree (νεραντζιά) */
export function buildTree() {
  const b = new GeoBuilder();
  b.cyl(0.13, 0.17, 1.9, 6, '#7a5532', { y: 0.95 });
  b.box(0.9, 0.12, 0.9, '#8f7f6a', { y: 0.06 });
  const c = pick(GREENS);
  b.sphere(1.05, c, { y: 2.55 }, 1);
  b.sphere(0.75, c, { x: 0.55, y: 2.25, z: 0.2 }, 0);
  b.sphere(0.7, c, { x: -0.5, y: 2.35, z: -0.25 }, 0);
  for (let i = 0; i < 10; i++) {
    const a = rand(0, Math.PI * 2), h = rand(1.9, 3.2), r = rand(0.8, 1.05);
    b.sphere(0.11, '#ff9a1f', { x: Math.cos(a) * r, y: h, z: Math.sin(a) * r }, 0);
  }
  return shadeByHeight(b.build(), nearGround(0.62, 1.7));
}

/* Street lamp, arm pointing to +x */
export function buildLamp() {
  const b = new GeoBuilder();
  b.cyl(0.07, 0.1, 4.6, 6, '#3d4a4f', { y: 2.3 });
  b.box(1.1, 0.07, 0.07, '#3d4a4f', { x: 0.5, y: 4.5 });
  b.box(0.48, 0.16, 0.3, '#3d4a4f', { x: 1.05, y: 4.42 });
  b.box(0.36, 0.05, 0.22, '#fff6c9', { x: 1.05, y: 4.33 });
  return shadeByHeight(b.build(), nearGround(0.6, 1.2));
}

/* Parked scooter (μηχανάκι) along z */
export function buildScooter(color) {
  const b = new GeoBuilder();
  for (const z of [-0.55, 0.55]) {
    b.cyl(0.25, 0.25, 0.12, 10, '#1e1e1e', { y: 0.25, z, rz: Math.PI / 2 });
    b.cyl(0.11, 0.11, 0.14, 6, '#9aa3ad', { y: 0.25, z, rz: Math.PI / 2 });
  }
  b.box(0.34, 0.3, 0.95, color, { y: 0.5 });
  b.box(0.3, 0.13, 0.5, '#222222', { y: 0.72, z: 0.15 });
  b.box(0.34, 0.62, 0.12, color, { y: 0.78, z: -0.42 });
  b.box(0.62, 0.05, 0.05, '#333333', { y: 1.12, z: -0.45 });
  b.box(0.16, 0.1, 0.06, '#fff4b8', { y: 1.0, z: -0.5 });
  return shadeByHeight(b.build(), nearGround(0.62, 0.6));
}

export function buildStreetBin() {
  const b = new GeoBuilder();
  b.box(0.9, 1.05, 0.8, '#2f7d32', { y: 0.6 });
  b.box(0.95, 0.1, 0.85, '#1d5a20', { y: 1.17 });
  for (const x of [-0.35, 0.35]) b.cyl(0.08, 0.08, 0.08, 8, '#111111', { x, y: 0.08, z: 0.3, rz: Math.PI / 2 });
  return shadeByHeight(b.build(), nearGround(0.65, 0.8));
}

export function buildBench() {
  const b = new GeoBuilder();
  b.box(1.6, 0.08, 0.45, '#8a5a2b', { y: 0.45 });
  b.box(1.6, 0.35, 0.06, '#8a5a2b', { y: 0.75, z: -0.2 });
  for (const x of [-0.7, 0.7]) b.box(0.08, 0.45, 0.4, '#2b2b2b', { x, y: 0.22 });
  return shadeByHeight(b.build(), nearGround(0.65, 0.6));
}

export function buildCloud() {
  const b = new GeoBuilder();
  const n = randInt(4, 6);
  for (let i = 0; i < n; i++) {
    const r = rand(0.7, 1.3);
    // white on top, a little blue-grey underneath
    b.sphere(r, i % 2 ? '#d5e2ee' : '#dfe9f2', { x: (i - n / 2) * 0.9, y: rand(-0.2, 0.4), z: rand(-0.3, 0.3), sy: 0.8, top: '#ffffff' }, 1);
  }
  return b.build();
}

/* The grandma's house at the start of the street.
   Local: front face at z=0 facing -z, house goes towards +z. */
export function buildHouse() {
  const WX = -2.6, WY = 1.65, DX = 2.0;
  const white = '#f7f4ee', blue = '#2a6fb0', dark = '#2c241e';
  const b = new GeoBuilder();
  const wallPiece = (x0, x1, y0, y1) => b.box(x1 - x0, y1 - y0, 0.4, white, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: 0.2 });
  wallPiece(-7, -3.35, 0, 3.2);
  wallPiece(-3.35, -1.85, 0, 1.0);
  wallPiece(-3.35, -1.85, 2.3, 3.2);
  wallPiece(-1.85, 1.4, 0, 3.2);
  wallPiece(1.4, 2.6, 2.35, 3.2);
  wallPiece(2.6, 7, 0, 3.2);
  wallPiece(-7, 7, 3.2, 6.4);
  b.box(0.4, 6.4, 0.9, white, { x: -6.8, y: 3.2, z: 0.85 });
  b.box(0.4, 6.4, 0.9, white, { x: 6.8, y: 3.2, z: 0.85 });
  b.box(14, 6.4, 7, white, { y: 3.2, z: 4.75 });
  // the room behind the window (lit, so grandma and the dog show up) and the dark hall behind the door
  b.box(2.8, 3.2, 0.1, '#8a735c', { x: WX, y: 1.6, z: 1.1 });
  b.box(0.62, 0.48, 0.04, '#c9a44c', { x: WX + 0.45, y: 1.95, z: 1.04 });
  b.box(0.5, 0.36, 0.04, '#8fc1e3', { x: WX + 0.45, y: 1.95, z: 1.02 });
  b.box(0.5, 0.14, 0.04, '#5f9e4f', { x: WX + 0.45, y: 1.84, z: 1.01 });
  b.box(1.8, 2.6, 0.1, dark, { x: DX, y: 1.3, z: 1.1 });
  b.box(8.4, 0.4, 0.06, '#c8bfae', { x: -2.8, y: 0.2, z: -0.03 });
  b.box(4.4, 0.4, 0.06, '#c8bfae', { x: 4.8, y: 0.2, z: -0.03 });
  // window frame, sill, muntins, open shutters
  b.box(1.7, 0.12, 0.1, blue, { x: WX, y: 2.36, z: -0.03 });
  b.box(1.85, 0.1, 0.32, white, { x: WX, y: 0.95, z: -0.1 });
  b.box(0.12, 1.42, 0.1, blue, { x: WX - 0.81, y: 1.65, z: -0.03 });
  b.box(0.12, 1.42, 0.1, blue, { x: WX + 0.81, y: 1.65, z: -0.03 });
  b.box(0.06, 1.3, 0.05, blue, { x: WX, y: 1.65, z: 0.12 });
  b.box(1.5, 0.06, 0.05, blue, { x: WX, y: 2.02, z: 0.12 });
  b.box(0.75, 1.42, 0.06, blue, { x: WX - 1.25, y: 1.65, z: -0.04 });
  b.box(0.75, 1.42, 0.06, blue, { x: WX + 1.25, y: 1.65, z: -0.04 });
  // door frame + step
  b.box(1.45, 0.12, 0.1, blue, { x: DX, y: 2.42, z: -0.03 });
  b.box(0.1, 2.45, 0.1, blue, { x: DX - 0.66, y: 1.2, z: -0.03 });
  b.box(0.1, 2.45, 0.1, blue, { x: DX + 0.66, y: 1.2, z: -0.03 });
  b.box(1.7, 0.12, 0.55, '#d9d2c3', { x: DX, y: 0.06, z: -0.27 });
  // upper floor: closed blue shutters with flower boxes
  for (const x of [-3.6, 3.2]) {
    b.box(1.3, 1.6, 0.08, blue, { x, y: 4.8, z: -0.04 });
    for (let i = 0; i < 6; i++) b.box(1.3, 0.03, 0.1, '#215a91', { x, y: 4.15 + i * 0.26, z: -0.05 });
    b.box(1.45, 0.24, 0.34, '#c4622d', { x, y: 3.9, z: -0.17 });
    for (let i = 0; i < 6; i++) {
      b.sphere(0.13, i % 2 ? '#3e8e3a' : '#e63946', { x: x - 0.55 + i * 0.22, y: 4.12, z: -0.2 }, 0);
    }
  }
  // bougainvillea: a trunk from the right-hand pot, arching over the door
  const wood = '#6b4a2e';
  b.cyl(0.045, 0.065, 2.3, 6, wood, { x: DX + 0.98, y: 1.75, z: -0.22, rz: 0.06 });
  b.cyl(0.035, 0.035, 2.1, 6, wood, { x: DX + 0.05, y: 2.78, z: -0.2, rz: Math.PI / 2 + 0.06 });
  for (let i = 0; i < 26; i++) {
    const a = (i / 25) * Math.PI;
    b.sphere(rand(0.2, 0.3), pick(GREENS), { x: DX + Math.cos(a) * 1.2 + rand(-0.12, 0.12), y: 2.6 + Math.sin(a) * 0.55 + rand(-0.12, 0.2), z: -0.16, sz: 0.55 }, 0);
  }
  for (let i = 0; i < 34; i++) {
    const a = rand(0, Math.PI);
    b.sphere(rand(0.1, 0.17), pick(['#d02c84', '#e8479f', '#b81f6e', '#f06bb0']), { x: DX + Math.cos(a) * rand(0.9, 1.35), y: 2.65 + Math.sin(a) * rand(0.45, 0.75), z: -0.3, sz: 0.7 }, 0);
  }
  // a few sprays hanging down beside the door
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      b.sphere(0.15 - i * 0.02, i % 2 ? '#3f8f3a' : '#e0459a', { x: DX + s * (1.0 + i * 0.03), y: 2.35 - i * 0.28, z: -0.22, sz: 0.6 }, 0);
    }
  }
  // geraniums by the door
  for (const x of [DX - 1.05, DX + 1.05]) {
    b.cyl(0.24, 0.18, 0.42, 8, '#c4622d', { x, y: 0.21, z: -0.4 });
    b.sphere(0.27, '#3e8e3a', { x, y: 0.6, z: -0.4 }, 0);
    for (let i = 0; i < 4; i++) b.sphere(0.08, '#e63946', { x: x + rand(-0.2, 0.2), y: rand(0.7, 0.82), z: -0.4 + rand(-0.2, 0.1) }, 0);
  }
  // cornice + terracotta roof
  b.box(14.8, 0.18, 0.34, '#e8e2d6', { y: 6.45, z: -0.1 });
  b.box(14.8, 0.25, 4.8, '#c4552d', { y: 7.0, z: 2.0, rx: -0.4 });
  for (let i = 0; i < 9; i++) b.box(14.82, 0.06, 0.08, '#a8431f', { y: 6.25 + i * 0.2, z: -0.1 + i * 0.5, rx: -0.4 });

  const glass = new THREE.BoxGeometry(1.5, 1.3, 0.04);
  glass.translate(WX, WY, 0.2);

  const sh = new GeoBuilder();
  const shardSpots = [[-0.62, 0.5], [-0.45, 0.55], [0.6, 0.48], [0.66, 0.2], [-0.66, -0.4], [0.5, -0.55], [-0.2, -0.58], [0.15, 0.58]];
  for (const [dx, dy] of shardSpots) {
    sh.box(rand(0.16, 0.32), rand(0.1, 0.22), 0.02, '#ffffff', { x: WX + dx, y: WY + dy, z: 0.2, rz: rand(-1, 1) });
  }

  const d = new GeoBuilder();
  d.box(1.2, 2.35, 0.08, blue, { x: 0.6, y: 1.175 });
  d.box(0.42, 0.85, 0.1, '#3a82c4', { x: 0.33, y: 1.65 });
  d.box(0.42, 0.85, 0.1, '#3a82c4', { x: 0.87, y: 1.65 });
  d.box(0.42, 0.75, 0.1, '#3a82c4', { x: 0.33, y: 0.6 });
  d.box(0.42, 0.75, 0.1, '#3a82c4', { x: 0.87, y: 0.6 });
  d.box(0.08, 0.08, 0.12, '#d4af37', { x: 1.05, y: 1.1, z: -0.06 });

  const shade = streetCanyon(6.4, 0.78);
  return { body: shadeByHeight(b.build(), shade), glass, shards: sh.build(), door: shadeByHeight(d.build(), shade), WX, WY, DX };
}
