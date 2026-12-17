import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { Grandma, Dog } from './characters.js';
import { GeoBuilder, damp, rand, pick, makeShadow, canvasTexture } from './util.js';

const GRANNY_LINES = ['Στάσου, ρε!', 'Το τζάμι μου!', 'Θα σε πιάσω!', 'Έλα δω, μπαγάσα!', 'Θα το πω στη μάνα σου!'];

function buildSlipper() {
  const b = new GeoBuilder();
  b.box(0.16, 0.05, 0.36, '#8a2335');
  b.box(0.17, 0.09, 0.09, '#e2b45a', { y: 0.05, z: -0.09 });
  return new THREE.Mesh(b.build(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

export class Chaser {
  constructor(game) {
    this.g = game;
    this.grandma = new Grandma();
    this.dog = new Dog();
    this.gShadow = makeShadow(0.5, 0.3);
    this.dShadow = makeShadow(0.38, 0.3);
    game.scene.add(this.grandma.root, this.dog.root, this.gShadow, this.dShadow);
    this.slipper = buildSlipper();
    this.slipper.visible = false;
    game.scene.add(this.slipper);
    const warnTex = canvasTexture(128, 128, (ctx, w, h) => {
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 10, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ff3b30';
      ctx.font = 'bold 80px system-ui, Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', w / 2, h / 2 + 4);
    });
    this.warn = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: warnTex, transparent: true, depthWrite: false }));
    this.warn.rotation.x = -Math.PI / 2;
    this.warn.visible = false;
    game.scene.add(this.warn);
    this._v = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.mode = 'hidden';
    this.dist = 16;
    this.x = 0;
    this.danger = 0;
    this.talkT = 3;
    this.sl = { state: 'idle', timer: rand(16, 22), t: 0, lane: 1, x: 0, y: 1.25, z: 0, vy: 0, checked: false };
    this.slipper.visible = false;
    this.warn.visible = false;
    this.g.ui.warn(false);
    this.grandma.root.rotation.set(0, 0, 0);
    this.dog.root.rotation.set(0, 0, 0);
    this.dog.body.rotation.set(0, 0, 0);
    this.setVisible(false);
  }

  setVisible(v) {
    this.grandma.root.visible = v;
    this.dog.root.visible = v;
    this.gShadow.visible = v;
    this.dShadow.visible = v;
  }

  headPos(which = 'grandma') {
    const c = which === 'dog' ? this.dog : this.grandma;
    return c.headTop.getWorldPosition(this._v);
  }

  // Intro: grandma and dog appear in the broken window.
  showWindow(winPos) {
    this.mode = 'window';
    this.winPos = winPos.clone();
    this.riseT = 0;
    this.setVisible(true);
    this.gShadow.visible = false;
    this.dShadow.visible = false;
  }

  updateWindow(dt, winPos) {
    this.riseT = Math.min(1, this.riseT + dt / 0.25);
    const up = -0.8 + this.riseT * 1.15;
    this.grandma.root.position.set(winPos.x - 0.32, up, winPos.z + 0.65);
    this.dog.root.position.set(winPos.x + 0.4, up + 0.45, winPos.z + 0.55);
    this.grandma.update(dt, 'window');
    this.dog.update(dt, 'window');
  }

  // Intro: they run out of the door.
  exitDoor(doorPos) {
    this.mode = 'chase';
    this.dist = doorPos.z;
    this.x = doorPos.x;
    this.danger = 4.5;
    this.setVisible(true);
    this.talkT = 2.5;
  }

  // Start of a run without the intro.
  startBehind() {
    this.mode = 'chase';
    this.dist = 6;
    this.x = 0;
    this.danger = 3;
    this.setVisible(true);
  }

  // true -> the kid is caught
  onStumble() {
    if (this.danger > 0) return true;
    this.danger = CONFIG.DANGER_TIME;
    return false;
  }

  update(dt) {
    if (this.mode !== 'chase') return;
    const g = this.g;
    const p = g.player;
    this.danger = Math.max(0, this.danger - dt);
    const target = this.danger > 0 ? 2.6 : 17;
    this.dist = damp(this.dist, target, this.danger > 0 ? 2.5 : 0.5, dt);
    this.x = damp(this.x, p.x, 3.5, dt);
    const vis = this.dist < 10;
    this.setVisible(vis);
    const gx = this.x + 0.35, gz = this.dist;
    const dx = this.x - 0.6, dz = this.dist - 0.7;
    this.grandma.root.position.set(gx, 0, gz);
    this.dog.root.position.set(dx, 0, dz);
    this.grandma.root.rotation.y = 0;
    this.dog.root.rotation.y = 0;
    const throwing = this.sl.state === 'warn';
    this.grandma.update(dt, throwing ? 'throw' : 'run', { speed: g.speed, p: this.sl.t / 1.0 });
    this.dog.update(dt, 'run', { speed: g.speed });
    this.gShadow.position.set(gx, 0.02, gz);
    this.dShadow.position.set(dx, 0.02, dz);

    if (vis) {
      this.talkT -= dt;
      if (this.talkT <= 0) {
        this.talkT = rand(3.5, 6);
        if (Math.random() < 0.65) g.ui.bubble(pick(GRANNY_LINES), () => this.headPos('grandma'), 1.6);
        else { g.ui.bubble('Γαβ! Γαβ!', () => this.headPos('dog'), 1.1, 'small'); this.dog.bark(); g.sound.play('bark'); }
      }
    }
    this.updateSlipper(dt);
  }

  updateSlipper(dt) {
    const g = this.g;
    const p = g.player;
    const s = this.sl;
    if (s.state === 'idle') {
      if (g.runTime < 14) return;
      s.timer -= dt;
      if (s.timer <= 0) {
        s.state = 'warn';
        s.t = 0;
        s.lane = p.lane;
        s.x = CONFIG.LANES[s.lane];
        g.ui.warn(true);
        g.sound.play('whistle');
        if (this.dist < 10) g.ui.bubble('Πάρ\' την!', () => this.headPos('grandma'), 1.2);
      }
    } else if (s.state === 'warn') {
      s.t += dt;
      this.warn.visible = true;
      this.warn.position.set(s.x, 0.04, -0.6);
      const k = 1 + Math.sin(s.t * 25) * 0.12;
      this.warn.scale.set(k, k, k);
      if (s.t >= 1.0) {
        s.state = 'fly';
        s.z = 9;
        s.y = 1.25;
        s.checked = false;
        this.warn.visible = false;
        g.ui.warn(false);
        this.slipper.visible = true;
        g.sound.play('whoosh');
      }
    } else if (s.state === 'fly') {
      s.z -= 24 * dt;
      this.slipper.position.set(s.x, s.y, s.z);
      this.slipper.rotation.x += dt * 20;
      if (!s.checked && s.z < 0.35) {
        s.checked = true;
        const hit = Math.abs(p.x - s.x) < 0.75 && s.y - 0.12 < p.y + p.height && s.y + 0.12 > p.y;
        if (hit) {
          g.onSlipperHit();
          s.state = 'drop';
          s.vy = 4;
        }
      }
      if (s.state === 'fly' && s.z < -12) { s.state = 'drop'; s.vy = 0; }
    } else if (s.state === 'drop') {
      s.vy -= 25 * dt;
      s.y += s.vy * dt;
      s.z += g.speed * dt * 0.3;
      this.slipper.rotation.x += dt * 10;
      if (s.y <= 0.05) { s.y = 0.05; s.state = 'ground'; this.slipper.rotation.set(0, Math.random() * 6, 0); }
      this.slipper.position.set(s.x, s.y, s.z);
    } else if (s.state === 'ground') {
      s.z += g.speed * dt;
      this.slipper.position.set(s.x, s.y, s.z);
      if (s.z > 12) {
        this.slipper.visible = false;
        s.state = 'idle';
        s.timer = Math.max(7, rand(13, 21) - g.spawner.difficulty * 6);
      }
    }
  }

  // Grandma grabs the kid by the ear, the dog barks.
  startCatch() {
    this.mode = 'catch';
    this.catchT = 0;
    this.setVisible(true);
    this.warn.visible = false;
    this.g.ui.warn(false);
    if (this.sl.state === 'warn') { this.sl.state = 'idle'; this.sl.timer = 99; }
  }

  updateCatch(dt, p, t) {
    const gy = p.y;
    const gx = p.x + 0.62, gz = 0.3 + 0.45;
    const dx = p.x - 0.75, dz = 0.2;
    this.dist = damp(this.dist, gz, 6, dt);
    const gp = this.grandma.root.position;
    gp.set(damp(gp.x, gx, 6, dt), gy, this.dist);
    const dp = this.dog.root.position;
    dp.set(damp(dp.x, dx, 6, dt), gy, damp(dp.z, dz, 6, dt));
    this.dog.root.rotation.y = damp(this.dog.root.rotation.y, -Math.PI / 2, 6, dt);
    const close = Math.abs(this.dist - gz) < 0.4;
    this.grandma.update(dt, close ? 'catch' : 'run', { speed: 10 });
    this.dog.update(dt, close ? 'idle' : 'run', { speed: 10 });
    this.gShadow.position.set(gp.x, gy + 0.02, gp.z);
    this.dShadow.position.set(dp.x, gy + 0.02, dp.z);
    this.catchT += dt;
    if (close && this.catchT > 0.6 && Math.floor(this.catchT / 0.9) !== Math.floor((this.catchT - dt) / 0.9)) {
      this.dog.bark();
      this.g.sound.play('bark1');
    }
    this.updateSlipperIdle(dt);
  }

  updateSlipperIdle(dt) {
    const s = this.sl;
    if (s.state === 'fly' || s.state === 'drop') {
      s.vy = (s.vy || 0) - 25 * dt;
      s.y = Math.max(0.05, s.y + s.vy * dt);
      this.slipper.position.set(s.x, s.y, s.z);
    }
  }
}
