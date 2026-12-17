import * as THREE from '../lib/three.module.min.js';
import { GeoBuilder, canvasTexture, pick, rand, shadeByHeight, nearGround } from './util.js';
import { sceneryMat } from './models_city.js';

// Every model: centred at x=0 and z=0 (along its length), standing on y=0, front facing +z.

const wheel = (b, x, y, z, r, w = 0.24) => {
  b.cyl(r, r, w, 12, '#1c1c1c', { x, y, z, rz: Math.PI / 2 });
  b.cyl(r * 0.5, r * 0.5, w + 0.02, 8, '#9aa3ad', { x, y, z, rz: Math.PI / 2 });
};

export function buildCar(color, taxi = false) {
  const b = new GeoBuilder();
  const L = 3.8;
  b.box(1.8, 0.62, L, color, { y: 0.56 });
  b.box(1.62, 0.56, 2.0, color, { y: 1.14, z: -0.2 });
  b.box(1.64, 0.4, 1.7, '#2c3e50', { y: 1.13, z: -0.2 });
  b.box(1.5, 0.44, 0.06, '#34495e', { y: 1.12, z: 0.81, rx: -0.35 });
  b.box(1.5, 0.4, 0.06, '#34495e', { y: 1.12, z: -1.21, rx: 0.35 });
  b.box(1.84, 0.2, 0.18, '#3a3a3a', { y: 0.33, z: L / 2 });
  b.box(1.84, 0.2, 0.18, '#3a3a3a', { y: 0.33, z: -L / 2 });
  b.box(0.38, 0.16, 0.06, '#fff4b8', { x: -0.62, y: 0.68, z: L / 2 + 0.01 });
  b.box(0.38, 0.16, 0.06, '#fff4b8', { x: 0.62, y: 0.68, z: L / 2 + 0.01 });
  b.box(0.34, 0.14, 0.06, '#e03030', { x: -0.64, y: 0.7, z: -L / 2 - 0.01 });
  b.box(0.34, 0.14, 0.06, '#e03030', { x: 0.64, y: 0.7, z: -L / 2 - 0.01 });
  b.box(0.52, 0.13, 0.04, '#eeeeee', { y: 0.45, z: L / 2 + 0.1 });
  for (const x of [-0.86, 0.86]) for (const z of [-1.25, 1.25]) wheel(b, x, 0.33, z, 0.33);
  if (taxi) {
    b.box(0.6, 0.2, 0.3, '#fdfdfd', { y: 1.52, z: -0.2 });
    b.box(0.62, 0.06, 0.32, '#1d1d1d', { y: 1.45, z: -0.2 });
  }
  return b.build();
}

export function buildVan(color = '#f2f2f2', stripe = '#2f80ed') {
  const b = new GeoBuilder();
  const L = 4.6;
  b.box(1.9, 1.9, L, color, { y: 1.2 });
  b.box(1.92, 0.25, L - 0.4, stripe, { y: 1.05 });
  b.box(1.7, 0.75, 0.06, '#34495e', { y: 1.65, z: L / 2 + 0.01 });
  b.box(1.94, 0.5, 0.9, '#34495e', { y: 1.65, z: L / 2 - 0.55 });
  b.box(1.94, 0.22, 0.2, '#3a3a3a', { y: 0.38, z: L / 2 });
  b.box(1.94, 0.22, 0.2, '#3a3a3a', { y: 0.38, z: -L / 2 });
  b.box(0.36, 0.18, 0.06, '#fff4b8', { x: -0.66, y: 0.8, z: L / 2 + 0.01 });
  b.box(0.36, 0.18, 0.06, '#fff4b8', { x: 0.66, y: 0.8, z: L / 2 + 0.01 });
  b.box(0.3, 0.3, 0.06, '#e03030', { x: -0.7, y: 0.9, z: -L / 2 - 0.01 });
  b.box(0.3, 0.3, 0.06, '#e03030', { x: 0.7, y: 0.9, z: -L / 2 - 0.01 });
  for (const x of [-0.9, 0.9]) for (const z of [-1.5, 1.5]) wheel(b, x, 0.36, z, 0.36);
  return b.build();
}

export function buildBus(color = '#1f63c6') {
  const b = new GeoBuilder();
  const L = 10;
  b.box(2.3, 2.6, L, color, { y: 1.6 });
  b.box(2.32, 0.9, L - 1.6, '#2c3e50', { y: 2.0, z: -0.3 });
  b.box(2.32, 0.35, L, '#f4f4f4', { y: 0.65 });
  b.box(2.1, 1.1, 0.06, '#34495e', { y: 1.95, z: L / 2 + 0.01 });
  b.box(1.4, 0.28, 0.07, '#ff9f1a', { y: 2.68, z: L / 2 + 0.02 });
  b.box(2.2, 0.12, L - 0.4, '#e9e9e9', { y: 2.96 });
  b.box(0.04, 1.9, 1.1, '#2c3e50', { x: 1.16, y: 1.3, z: 3.6 });
  b.box(0.04, 1.9, 1.1, '#2c3e50', { x: 1.16, y: 1.3, z: -1.0 });
  b.box(2.34, 0.3, 0.2, '#3a3a3a', { y: 0.45, z: L / 2 });
  b.box(2.34, 0.3, 0.2, '#3a3a3a', { y: 0.45, z: -L / 2 });
  b.box(0.4, 0.2, 0.06, '#fff4b8', { x: -0.78, y: 0.85, z: L / 2 + 0.01 });
  b.box(0.4, 0.2, 0.06, '#fff4b8', { x: 0.78, y: 0.85, z: L / 2 + 0.01 });
  for (const x of [-1.05, 1.05]) for (const z of [-3.4, 3.4]) wheel(b, x, 0.45, z, 0.45, 0.3);
  return b.build();
}

export function buildMoto() {
  const b = new GeoBuilder();
  for (const z of [-0.6, 0.6]) wheel(b, 0, 0.3, z, 0.3, 0.14);
  b.box(0.36, 0.38, 1.1, '#d63031', { y: 0.6 });
  b.box(0.36, 0.7, 0.14, '#d63031', { y: 0.95, z: 0.48 });
  b.box(0.7, 0.05, 0.05, '#333333', { y: 1.3, z: 0.5 });
  b.box(0.18, 0.12, 0.06, '#fff4b8', { y: 1.15, z: 0.57 });
  b.box(0.42, 0.3, 0.55, '#2d3436', { y: 0.92, z: -0.15 });
  b.box(0.46, 0.6, 0.3, '#0984e3', { y: 1.35, z: -0.05, rx: 0.25 });
  b.box(0.12, 0.45, 0.12, '#0984e3', { x: -0.27, y: 1.35, z: 0.2, rx: 0.9 });
  b.box(0.12, 0.45, 0.12, '#0984e3', { x: 0.27, y: 1.35, z: 0.2, rx: 0.9 });
  b.sphere(0.21, '#ffd32a', { y: 1.82, z: 0.05 }, 1);
  b.box(0.3, 0.12, 0.05, '#2d3436', { y: 1.8, z: 0.24 });
  return b.build();
}

export function buildKiosk() {
  const b = new GeoBuilder();
  b.box(1.85, 2.3, 2.0, '#2e7d4f', { y: 1.15 });
  b.box(2.3, 0.18, 2.4, '#1f5c3a', { y: 2.39 });
  b.box(2.1, 0.32, 2.2, '#f4f4f4', { y: 2.62 });
  b.box(2.12, 0.1, 2.22, '#d63031', { y: 2.62 });
  const cols = ['#e74c3c', '#f1c40f', '#3498db', '#9b59b6', '#2ecc71', '#e67e22', '#ecf0f1'];
  for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) {
    b.box(0.24, 0.3, 0.04, pick(cols), { x: -0.7 + i * 0.28, y: 0.85 + r * 0.36, z: 1.02 });
  }
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
    b.box(0.04, 0.3, 0.26, pick(cols), { x: 0.94, y: 0.95 + r * 0.38, z: -0.6 + i * 0.3 });
    b.box(0.04, 0.3, 0.26, pick(cols), { x: -0.94, y: 0.95 + r * 0.38, z: -0.6 + i * 0.3 });
  }
  return b.build();
}

export function buildFence() {
  const b = new GeoBuilder();
  b.box(0.12, 0.95, 0.12, '#3f7f46', { x: -0.92, y: 0.475 });
  b.box(0.12, 0.95, 0.12, '#3f7f46', { x: 0.92, y: 0.475 });
  b.box(1.84, 0.09, 0.06, '#f4f1e8', { y: 0.3, z: 0.04 });
  b.box(1.84, 0.09, 0.06, '#f4f1e8', { y: 0.68, z: 0.04 });
  for (let i = 0; i < 7; i++) {
    const x = -0.72 + i * 0.24;
    b.box(0.13, 0.8, 0.05, '#f4f1e8', { x, y: 0.42, z: 0.09 });
    b.cone(0.095, 0.14, 4, '#f4f1e8', { x, y: 0.89, z: 0.09, sz: 0.4 });
  }
  return b.build();
}

export function buildCrates() {
  const b = new GeoBuilder();
  const crate = (x, y, z) => {
    b.box(0.58, 0.42, 0.55, '#c78d4a', { x, y: y + 0.21, z });
    b.box(0.6, 0.06, 0.57, '#9a6533', { x, y: y + 0.12, z });
    b.box(0.6, 0.06, 0.57, '#9a6533', { x, y: y + 0.32, z });
  };
  crate(-0.62, 0, 0); crate(0, 0, 0); crate(0.62, 0, 0);
  crate(-0.31, 0.42, 0.02); crate(0.31, 0.42, -0.02);
  for (let i = 0; i < 10; i++) {
    b.sphere(0.1, i % 3 ? '#ff9a1f' : '#ffb347', { x: -0.55 + (i % 5) * 0.27, y: 0.9, z: -0.12 + Math.floor(i / 5) * 0.24 }, 0);
  }
  return b.build();
}

export function buildPots() {
  const b = new GeoBuilder();
  for (const x of [-0.6, 0, 0.6]) {
    b.cyl(0.24, 0.17, 0.4, 8, '#c4622d', { x, y: 0.2 });
    b.cyl(0.26, 0.26, 0.06, 8, '#a9501f', { x, y: 0.39 });
    b.sphere(0.25, '#3e8e3a', { x, y: 0.62 }, 1);
    b.sphere(0.12, '#4fa046', { x: x + 0.12, y: 0.75, z: 0.05 }, 0);
  }
  return b.build();
}

export function buildFallenBin() {
  const b = new GeoBuilder();
  b.cyl(0.4, 0.4, 1.2, 10, '#2f7d32', { y: 0.4, rz: Math.PI / 2 });
  b.box(0.1, 0.85, 0.85, '#1d5a20', { x: 0.72, y: 0.42, rz: 0.2 });
  b.sphere(0.3, '#222222', { x: -0.72, y: 0.28, z: 0.2 }, 0);
  b.sphere(0.24, '#2b2b2b', { x: -0.5, y: 0.22, z: -0.3 }, 0);
  b.box(0.18, 0.05, 0.12, '#e74c3c', { x: 0.3, y: 0.03, z: 0.45, ry: 0.5 });
  b.box(0.14, 0.05, 0.2, '#f1c40f', { x: -0.2, y: 0.03, z: 0.5, ry: -0.3 });
  b.cyl(0.05, 0.05, 0.15, 6, '#3498db', { x: 0.05, y: 0.05, z: -0.5, rz: Math.PI / 2 });
  return b.build();
}

export function buildLaundry() {
  const b = new GeoBuilder();
  b.box(0.08, 2.75, 0.08, '#8a8f94', { x: -1.08, y: 1.375 });
  b.box(0.08, 2.75, 0.08, '#8a8f94', { x: 1.08, y: 1.375 });
  b.box(2.2, 0.03, 0.03, '#e6e6e6', { y: 2.52 });
  const items = [
    { x: -0.62, w: 0.78, top: 2.5, bot: 1.15, c: '#ffffff', s: '#4a90d9' },
    { x: 0.08, w: 0.5, top: 2.5, bot: 1.2, c: '#ff8c42' },
    { x: 0.66, w: 0.62, top: 2.5, bot: 1.15, c: '#e84a5f', s: '#ffffff' },
  ];
  for (const it of items) {
    const h = it.top - it.bot;
    b.box(it.w, h, 0.03, it.c, { x: it.x, y: it.bot + h / 2 });
    if (it.s) for (let k = 0; k < 3; k++) b.box(it.w + 0.002, 0.06, 0.032, it.s, { x: it.x, y: it.bot + 0.2 + k * 0.32 });
    b.box(0.05, 0.08, 0.05, '#f1c40f', { x: it.x - it.w / 3, y: 2.5 });
    b.box(0.05, 0.08, 0.05, '#f1c40f', { x: it.x + it.w / 3, y: 2.5 });
  }
  return b.build();
}

export function buildScaffold() {
  const b = new GeoBuilder();
  const pipe = '#7f8c8d';
  for (const x of [-1.08, 1.08]) for (const z of [-0.3, 0.3]) b.box(0.08, 3.25, 0.08, pipe, { x, y: 1.625, z });
  for (const z of [-0.3, 0.3]) {
    b.box(2.24, 0.08, 0.08, pipe, { y: 1.12, z });
    b.box(2.24, 0.08, 0.08, pipe, { y: 3.1, z });
  }
  b.box(2.3, 0.1, 0.8, '#b8864b', { y: 3.22 });
  b.box(2.18, 1.75, 0.02, '#f39c12', { y: 2.2, z: 0.33 });
  b.box(2.1, 0.32, 0.04, '#ffffff', { y: 1.36, z: 0.36 });
  for (let i = 0; i < 7; i++) b.box(0.12, 0.26, 0.045, '#e53935', { x: -0.9 + i * 0.3, y: 1.36, z: 0.37, rz: 0.6 });
  return b.build();
}

let worksignMat = null;
function getWorksignMat() {
  if (worksignMat) return worksignMat;
  const tex = canvasTexture(512, 188, (ctx, w, h) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 100, h);
    ctx.rect(w - 100, 0, 100, h);
    ctx.clip();
    ctx.fillStyle = '#e53935';
    for (let x = -h; x < w + h; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, h); ctx.lineTo(x + 22, h); ctx.lineTo(x + 22 + h, 0); ctx.lineTo(x + h, 0);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#e53935';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#1f2430';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 52px system-ui, Arial, sans-serif';
    ctx.fillText('ΠΡΟΣΟΧΗ', w / 2, h * 0.36);
    ctx.font = 'bold 44px system-ui, Arial, sans-serif';
    ctx.fillText('ΕΡΓΑ', w / 2, h * 0.72);
  });
  tex.anisotropy = 4;
  worksignMat = new THREE.MeshLambertMaterial({ map: tex });
  return worksignMat;
}

export function buildWorksign() {
  const g = new THREE.Group();
  const b = new GeoBuilder();
  for (const x of [-0.78, 0.78]) {
    b.box(0.08, 1.7, 0.08, '#555555', { x, y: 0.85, z: 0.12, rx: -0.12 });
    b.box(0.08, 1.7, 0.08, '#555555', { x, y: 0.85, z: -0.12, rx: 0.12 });
  }
  b.box(1.9, 0.72, 0.06, '#ffffff', { y: 1.28, z: 0.17 });
  g.add(new THREE.Mesh(shadeByHeight(b.build(), nearGround(0.66, 0.9)), sceneryMat));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 0.68), getWorksignMat());
  face.position.set(0, 1.28, 0.205);
  g.add(face);
  return g;
}

export function buildRamp(len = 6, top = 3.0) {
  const b = new GeoBuilder();
  b.wedge(2.1, top, len, '#6d7a82');
  const ang = Math.atan2(top, len);
  const sl = Math.hypot(top, len);
  for (const x of [-1.0, 1.0]) b.box(0.12, 0.12, sl, '#f1c40f', { x, y: top / 2 + 0.06, rx: ang });
  for (let i = 1; i < 8; i++) {
    const f = i / 8;
    b.box(2.0, 0.05, 0.12, '#4b555c', { y: top * f + 0.03, z: len / 2 - len * f, rx: ang });
  }
  return b.build();
}

export const CAR_COLORS = ['#d93636', '#2f6fd6', '#f2f2f2', '#2a2a2a', '#3aa655', '#f0a030', '#8e44ad'];
export const BUS_COLORS = ['#1f63c6', '#1f63c6', '#e67e22'];
export const randomCarColor = () => pick(CAR_COLORS);
export const jitter = () => rand(-0.05, 0.05);
