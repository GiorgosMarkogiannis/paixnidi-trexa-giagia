import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { damp, lerp, clamp, easeInOut, seeded } from './util.js';
import { World } from './world.js';
import { Obstacles } from './obstacles.js';
import { Pickups, POWER_INFO } from './pickups.js';
import { Spawner } from './spawner.js';
import { Effects } from './effects.js';
import { Player } from './player.js';
import { Chaser } from './chaser.js';
import { Kid } from './characters.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import * as LB from './leaderboard.js';

const params = new URLSearchParams(location.search);
const TEST = params.get('test');
const GOD = params.has('god');
// Test pages: &seed=N makes the street and obstacles the same every time (for screenshots).
if (TEST && params.has('seed')) Math.random = seeded(Number(params.get('seed')) || 1);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
// Intro timeline (seconds). `cam` is where "skip" jumps to.
const T = { kick: 0.85, shatter: 1.4, granny: 1.75, dog: 2.05, zoomIn: 1.5, zoomOut: 2.4, turn: 2.85, cam: 3.2, door: 3.25, run: 3.3, play: 4.3 };

// True when the browser draws without a graphics card (software rendering, e.g.
// "graphics acceleration" turned off). Then the game starts in a light mode.
function softwareGL() {
  if (params.has('soft')) return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch (e) {
    return false;
  }
}
// Copies text to the clipboard; true if it worked.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove();
    return ok;
  }
}

const SOFT = softwareGL();
// Phones and tablets (a touch screen is the main input).
const MOBILE = params.has('mobile') || (!!window.matchMedia && matchMedia('(pointer: coarse)').matches);
if (SOFT) Object.assign(CONFIG, { FOG_NEAR: 35, FOG_FAR: 100, DECOR_AHEAD: 105 });
else if (MOBILE) Object.assign(CONFIG, { FOG_NEAR: 60, FOG_FAR: 150, DECOR_AHEAD: 160 });

class Game {
  constructor() {
    // Phones: at most 1.5 pixels per screen point, with smoothed edges (cheap on
    // phone graphics chips). Computers: up to 2.
    const dpr = Math.min(window.devicePixelRatio || 1, MOBILE ? 1.5 : 2);
    // Resolution scale; watchPerf() lowers it while frames are slow.
    this.q = { ratio: SOFT ? 0.5 : dpr, min: SOFT ? 0.35 : 0.5, t: 0, n: 0, warm: 0, slow: 0, trial: null,
      locked: !!TEST && !params.has('autoq') };
    this.errors = 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: !SOFT && (MOBILE || dpr < 1.5), powerPreference: 'high-performance', preserveDrawingBuffer: !!TEST });
    this.renderer.setPixelRatio(this.q.ratio);
    this.renderer.setSize(innerWidth, innerHeight);
    document.getElementById('game').appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcfe9f7, CONFIG.FOG_NEAR, CONFIG.FOG_FAR);
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 700);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a68a, 2.1));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
    sun.position.set(-5, 10, 6);
    this.scene.add(sun);

    this.power = { magnet: 0, fire: 0, spring: 0, x2: 0 };
    this.dist = 0; this.speed = 0; this.runTime = 0; this.score = 0; this.coins = 0;
    this.shake = 0; this.introSeen = false; this.ev = {}; this.camGround = 0;
    this.camPos = new THREE.Vector3(1.8, 1.6, -4.4);
    this.camLook = new THREE.Vector3(0, 1.1, 1);

    this.sound = new Sound();
    this.ui = new UI(this);
    this.input = new Input(this.renderer.domElement);
    this.effects = new Effects(this.scene);
    this.world = new World(this.scene, this.renderer);
    this.obstacles = new Obstacles(this.scene);
    this.pickups = new Pickups(this.scene);
    this.spawner = new Spawner(this);
    this.player = new Player(this, LB.profile.char);
    this.chaser = new Chaser(this);
    // Things that only show up later in a run are drawn once in the first frame, so
    // their first appearance doesn't freeze the game while the GPU gets them ready.
    const warn = this.chaser.warn.clone();
    this.world.warm([...this.obstacles.warmupMeshes(), ...this.pickups.warmupMeshes(), warn]);

    this.bindUI();
    addEventListener('resize', () => this.resize());
    this.resize();
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });
    const unlock = () => this.sound.unlock();
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlock);
    this.input.onAction((a) => this.onAction(a));

    this.clock = new THREE.Clock();
    window.__started = true;
    document.getElementById('loading').classList.add('hidden');
    if (TEST) this.runTest(TEST);
    else if (!LB.profile.name) this.toName();
    else this.toMenu();
    this.renderer.setAnimationLoop(() => this.frame());
    if (LB.isOnline() && LB.profile.best > 0 && LB.profile.name) LB.pushBest().catch(() => {});
    // while a menu is open, look for new records of the other players now and then
    setInterval(() => {
      if (!document.hidden && (this.state === 'menu' || this.state === 'over' || this.state === 'scores')) this.checkNews();
    }, 45000);
  }

  /* ---------------- setup ---------------- */
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const minH = (64 * Math.PI) / 180;
    this.camera.fov = clamp((2 * Math.atan(Math.tan(minH / 2) / aspect) * 180) / Math.PI, 58, 84);
    this.camera.updateProjectionMatrix();
  }

  bindUI() {
    const $ = this.ui.$;
    const click = (id, fn) => $(id).addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this.sound.play('click');
      fn();
    });
    click('name-ok', () => this.submitName());
    $('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.submitName(); });
    click('btn-play', () => this.startRun(!this.introSeen));
    click('btn-scores', () => this.showScores());
    click('btn-rename', () => this.toName());
    click('scores-back', () => this.toMenu());
    click('btn-again', () => this.startRun(false));
    click('btn-menu', () => this.toMenu());
    click('btn-pause', () => this.pause());
    click('btn-resume', () => this.resume());
    click('btn-quit', () => this.toMenu());
    click('btn-skip', () => this.skipIntro());
    click('btn-mute', () => { this.sound.setMuted(!this.sound.muted); this.updateMuteBtn(); });
    click('btn-share', () => this.shareRecord());
    $('toast').addEventListener('click', () => $('toast').classList.add('hidden'));
    document.querySelectorAll('.char-btn').forEach((b) => b.addEventListener('click', () => {
      LB.profile.char = b.dataset.char;
      this.player.setCharacter(b.dataset.char);
      this.updateCharBtns();
      this.sound.play('click');
    }));
    this.updateMuteBtn();
    this.updateCharBtns();
  }
  updateMuteBtn() { this.ui.$('btn-mute').classList.toggle('muted', this.sound.muted); }
  updateCharBtns() {
    document.querySelectorAll('.char-btn').forEach((b) => b.classList.toggle('active', b.dataset.char === LB.profile.char));
    // Sugar: no ball icon, and the hints say "bark" / "duck" instead of "kick" / "roll"
    document.body.classList.toggle('sugar', this.player.isSugar);
  }

  onAction(a) {
    const go = a === 'enter' || a === 'kick';
    if (this.state === 'menu' && go) this.startRun(!this.introSeen);
    else if (this.state === 'over' && go) this.startRun(false);
    else if (this.state === 'paused' && (a === 'pause' || a === 'enter')) this.resume();
    else if (this.state === 'intro' && go && this.introT < T.cam) this.skipIntro();
  }

  /* ---------------- states ---------------- */
  resetRun() {
    this.dist = 0; this.speed = 0; this.runTime = 0; this.score = 0; this.coins = 0; this.shake = 0; this.camGround = 0;
    for (const k in this.power) this.power[k] = 0;
    this.obstacles.clear();
    this.pickups.clear();
    this.effects.clear();
    this.ui.clearFloating();
    this.ui.warn(false);
    this.spawner.reset();
    this.world.reset();
    this.player.reset();
    this.chaser.reset();
    this.scene.fog.near = CONFIG.FOG_NEAR;
    this.scene.fog.far = CONFIG.FOG_FAR;
    this.ev = {};
    this.quick = false;
    this.world.update(0, 0);
  }

  toName() {
    this.state = 'name';
    this.ui.show('screen-name');
    this.ui.hud(false);
    this.ui.$('btn-skip').classList.add('hidden');
    const inp = this.ui.$('name-input');
    inp.value = LB.profile.name;
    setTimeout(() => inp.focus(), 60);
    this.setupMenuScene();
  }

  submitName() {
    const n = LB.cleanName(this.ui.$('name-input').value);
    if (!n) { this.ui.$('name-error').textContent = 'Γράψε ένα όνομα.'; return; }
    LB.profile.name = n;
    this.ui.$('name-error').textContent = '';
    this.ui.$('name-input').blur();
    if (LB.isOnline() && LB.profile.best > 0) LB.pushBest().catch(() => {});
    this.toMenu();
  }

  toMenu() {
    this.state = 'menu';
    this.ui.show('screen-menu');
    this.ui.hud(false);
    this.ui.$('btn-skip').classList.add('hidden');
    this.ui.$('menu-name').textContent = LB.profile.name;
    this.ui.$('menu-best').textContent = String(LB.profile.best);
    this.setupMenuScene();
    this.checkNews();
  }

  /* ---------------- other players' records ---------------- */
  // Looks at the shared list: shows who is first, and a note when another
  // player has made a new record since this device last looked.
  async checkNews() {
    if (!LB.isOnline() || !LB.profile.name || this.newsBusy) return;
    this.newsBusy = true;
    try {
      const res = await LB.fetchTop();
      if (res.online) this.afterScores(res.list);
    } catch (e) { /* offline: next time */ }
    this.newsBusy = false;
  }

  afterScores(list) {
    this.showTop(list);
    const news = LB.takeNews(list);
    if (!news.length) return;
    const r = news[0];
    const lines = [['🏆 Νέο ρεκόρ!'], ['', r.name, ` έκανε ${r.score} πόντους`]];
    if (r.score > LB.profile.best) lines.push([`Σε πέρασε! Το δικό σου ρεκόρ: ${LB.profile.best}`]);
    this.ui.toast(lines);
    this.sound.play('powerup');
  }

  showTop(list) {
    const el = this.ui.$('menu-top');
    const top = list[0];
    if (!top) el.replaceChildren();
    else if (top.id === LB.profile.id) el.replaceChildren('Είσαι στην πρώτη θέση! 🏆');
    else {
      const b = document.createElement('b');
      b.textContent = top.name;
      el.replaceChildren('Πρώτη θέση: ', b, ` με ${top.score}`);
    }
  }

  // "Send your record": opens the phone's share menu (Instagram, WhatsApp, ...).
  // Where there is no share menu (computers, Instagram's own browser on Android)
  // the message is copied, ready to paste into a chat.
  async shareRecord() {
    const url = location.origin + location.pathname;
    const text = `Έκανα ${this.lastScore} πόντους στο «Τρέχα, έρχεται η γιαγιά!» 🏃⚽👵🐶 Μπορείς να με περάσεις;`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Τρέχα, έρχεται η γιαγιά!', text, url }); return; } catch (e) {
        if (e && e.name === 'AbortError') return; // closed the share menu
      }
    }
    const ok = await copyText(`${text} ${url}`);
    this.ui.toast(ok ? [['Το μήνυμα αντιγράφηκε! 📋'], ['Κάνε επικόλληση στη συνομιλία (π.χ. στο Instagram).']]
      : [['Δεν έγινε αντιγραφή'], [`${text} ${url}`]], ok ? 4500 : 12000);
  }

  setupMenuScene() {
    this.resetRun();
    this.player.ballState = 'intro';
    this.menuT = 0;
  }

  showScores() {
    this.state = 'scores';
    this.ui.show('screen-scores');
    this.loadScores('scores-list', 'scores-status', false);
  }

  async loadScores(listId, statusId, push) {
    const myId = LB.profile.id;
    this.ui.$(listId).innerHTML = '';
    this.ui.$(statusId).textContent = 'Φόρτωση…';
    try {
      if (push) await LB.pushBest().catch(() => {});
      const res = await LB.fetchTop();
      this.ui.renderScores(listId, statusId, res, myId,
        res.online ? '' : 'Οι κοινές βαθμολογίες δεν έχουν ενεργοποιηθεί ακόμα. Βλέπεις μόνο το δικό σου ρεκόρ.');
      if (res.online) this.afterScores(res.list);
    } catch (e) {
      this.ui.renderScores(listId, statusId, { list: LB.localList() }, myId, 'Δεν φόρτωσαν οι βαθμολογίες (έλεγξε τη σύνδεση).');
    }
  }

  startRun(withIntro) {
    this.resetRun();
    this.ui.show(null);
    this.ui.hud(false);
    this.state = 'intro';
    this.introT = 0;
    const p = this.player;
    p.kid.root.rotation.y = Math.PI;
    p.ballState = 'intro';
    p.ball.position.set(0.05, 0.2, 0.6);
    this.ballAnim = null;
    this.camPos.set(2.3, 1.7, -3.4);
    this.camLook.set(-1.3, 1.6, 8);
    this.ui.$('btn-skip').classList.remove('hidden');
    // the intro is the story of the ball and the window: Sugar starts running at once
    if (!withIntro || p.isSugar) this.skipIntro(true);
  }

  skipIntro(quick = false) {
    if (this.state !== 'intro' || this.introT >= T.cam) return;
    if (!this.player.isSugar) this.world.house.shatter();
    this.ev = { kick: 1, shatter: 1, granny: 1, dog: 1 };
    this.introT = T.cam;
    this.player.kid.root.rotation.y = 0;
    this.chaser.mode = 'hidden';
    this.chaser.setVisible(false);
    this.ballAnim = null;
    this.player.ball.position.set(0.15, 0.2, -0.6);
    this.ui.clearFloating();
    this.ui.$('btn-skip').classList.add('hidden');
    if (quick) {
      this.quick = true;
      this.camTarget(this.camPos, this.camLook);
    }
  }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'paused';
    this.ui.show('screen-pause');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'play';
    this.ui.show(null);
    this.clock.getDelta();
    this.input.drain();
  }

  caught(kind) {
    if (this.state !== 'play') return;
    this.state = 'caught';
    this.catchT = 0;
    this.catchKind = kind;
    this.sound.play(kind === 'crash' ? 'crash' : 'stumble');
    this.shake = kind === 'crash' ? 0.6 : 0.3;
    this.player.vy = kind === 'crash' ? 4 : 0;
    this.player.grounded = false;
    this.chaser.startCatch();
    this.ui.hud(false);
    // hide big things between the kid and the catch camera
    for (const o of this.obstacles.active) {
      const near = this.dist - o.z0, far = this.dist - (o.z0 + o.len);
      const k = o.def.kind;
      if ((k === 'vehicle' || k === 'ramp' || k === 'high') && far < -0.1 && near > -5) o.mesh.visible = false;
    }
  }

  gameOver() {
    this.state = 'over';
    const score = Math.floor(this.score);
    const prev = LB.profile.best;
    const record = score > prev;
    if (record) LB.profile.best = score;
    this.lastScore = score;
    const $ = this.ui.$;
    $('btn-share').classList.toggle('hidden', !record);
    $('over-title').textContent = this.catchKind === 'crash' ? 'Τράκαρες! Σε έπιασε η γιαγιά!' : 'Σε έπιασε η γιαγιά!';
    $('over-score').textContent = String(score);
    $('over-coins').textContent = String(this.coins);
    $('over-best').textContent = String(Math.max(score, prev));
    $('over-record').classList.toggle('hidden', !record);
    this.ui.show('screen-over');
    this.loadScores('over-list', 'over-status', true);
  }

  /* ---------------- game events ---------------- */
  stumble(lateral) {
    const p = this.player;
    if (p.stumbleCool > 0) return;
    p.stumbleCool = 0.45;
    if (lateral && p.lane !== p.prevLane) {
      const l = p.lane;
      p.lane = p.prevLane;
      p.prevLane = l;
    }
    p.kid.stumble();
    this.sound.play('stumble');
    this.shake = 0.3;
    this.ui.popup('Ωχ!', _v.set(p.x, p.y + 2.0, 0), 'red');
    if (this.chaser.onStumble()) this.caught('stumble');
  }

  onSlipperHit() {
    this.sound.play('slap');
    this.ui.popup('ΤΣΑΦ!', _v.set(this.player.x, this.player.y + 2.2, 0), 'red');
    if (!GOD) this.stumble(false);
  }

  collectCoin() {
    this.coins++;
    this.score += 5 * (this.power.x2 > 0 ? 2 : 1);
    this.sound.play('coin');
  }

  collectPower(type) {
    this.power[type] = CONFIG.POWER_TIME[type];
    this.sound.play('powerup');
    this.ui.popup(POWER_INFO[type].label + '!', _v.set(this.player.x, this.player.y + 2.3, 0), 'blue');
  }

  breakObstacle(o) {
    const c = this.obstacles.centerOf(o, this.dist, _w);
    this.obstacles.remove(o);
    const big = o.def.kind === 'vehicle';
    this.effects.burst(c.x, c.y, c.z, o.def.debris || ['#999999'], big ? 40 : 22, big ? 1.4 : 1, big ? 0.3 : 0.2);
    this.sound.play('break');
    const pts = (big ? 100 : 30) * (this.power.x2 > 0 ? 2 : 1);
    this.score += pts;
    this.ui.popup('+' + pts, _v.set(c.x, c.y + 1, c.z));
    this.shake = Math.max(this.shake, big ? 0.25 : 0.12);
  }

  /* ---------------- per-state updates ---------------- */
  updateMenu(dt) {
    this.menuT += dt;
    const p = this.player;
    const ph = (this.menuT % 0.62) / 0.62;
    const h = 4 * ph * (1 - ph);
    // the kid juggles the ball; Sugar plays (in the 'juggle' mode too, without a ball)
    p.kid.update(dt, 'juggle', { juggle: Math.max(0, 1 - h * 3) });
    p.kid.root.position.set(0, 0, 0);
    p.kid.root.rotation.set(0, 0, 0);
    if (!p.isSugar) {
      p.ball.position.set(0.14, 0.38 + h * 1.25, -0.42);
      p.ball.rotation.x += dt * 4;
      p.ballShadow.position.set(0.14, 0.02, -0.42);
    }
    p.placeShadow();
    // the kid on the right (landscape) or in the lower part (portrait), away from the menu
    if (this.camera.aspect < 0.9) {
      this.camPos.set(1.2 + Math.sin(this.menuT * 0.35) * 0.4, 1.5, -4.6);
      this.camLook.set(0.1, 3.2, 1.5);
    } else {
      this.camPos.set(1.9 + Math.sin(this.menuT * 0.35) * 0.6, 1.55, -4.3);
      this.camLook.set(1.5, 1.15, 1.5);
    }
  }

  updateIntro(dt) {
    this.input.drain();
    const t = (this.introT += dt);
    const p = this.player, kid = p.kid, house = this.world.house;
    const ev = (name, at, fn) => { if (t >= at && !this.ev[name]) { this.ev[name] = 1; fn(); } };
    const win = house.windowPos(this.dist, _w);
    ev('kick', T.kick, () => {
      kid.kick();
      this.sound.play('kick');
      this.ballAnim = { from: p.ball.position.clone(), to: win.clone(), t: 0, dur: 0.55, arc: 1.0 };
    });
    ev('shatter', T.shatter, () => {
      house.shatter();
      this.sound.play('glass');
      this.effects.burst(win.x, win.y, win.z - 0.2, ['#d6f0ff', '#ffffff', '#a9d8f5'], 34, 1.0, 0.14, { flat: 0.15, vz: -3 });
      this.ballAnim = { from: win.clone(), to: new THREE.Vector3(0.15, 0.2, 0.6), t: 0, dur: 0.6, arc: 1.2 };
      this.shake = 0.25;
    });
    ev('granny', T.granny, () => this.chaser.showWindow(win));
    ev('dog', T.dog, () => {
      this.chaser.dog.bark();
      this.sound.play('bark');
    });
    ev('door', T.door, () => {
      house.openDoor();
      this.chaser.exitDoor(house.doorPos(this.dist, _b));
    });
    ev('run', T.run, () => {
      this.ui.banner('ΤΡΕΧΑ!', 1100);
      p.ballState = p.isSugar ? 'none' : 'held';
      this.ui.$('btn-skip').classList.add('hidden');
    });

    if (this.ballAnim) {
      const a = this.ballAnim;
      a.t += dt / a.dur;
      const u = Math.min(1, a.t);
      p.ball.position.lerpVectors(a.from, a.to, u);
      p.ball.position.y += Math.sin(u * Math.PI) * a.arc;
      p.ball.rotation.x += dt * 15;
      p.ballShadow.position.set(p.ball.position.x, 0.02, p.ball.position.z);
      if (u >= 1) this.ballAnim = null;
    }
    if (this.chaser.mode === 'window') this.chaser.updateWindow(dt, win);

    if (t < T.run) {
      if (t >= T.turn) kid.root.rotation.y = lerp(Math.PI, 0, easeInOut(clamp((t - T.turn) / 0.3, 0, 1)));
      kid.update(dt, 'idle');
      p.placeShadow();
    } else {
      kid.root.rotation.y = 0;
      this.speed = damp(this.speed, CONFIG.START_SPEED, 2.5, dt);
      this.dist += this.speed * dt;
      this.spawner.update();
      this.obstacles.update(dt, this.dist);
      this.pickups.update(dt, this, false);
      p.update(dt);
      this.chaser.update(dt);
    }

    const c1x = 2.3 + Math.min(t, T.cam) * 0.05, c1z = -3.4 + Math.min(t, T.cam) * 0.15;
    if (t < T.cam) {
      // From in front of the kid, looking back at the house; a quick close-up
      // of the broken window while grandma and the dog appear in it.
      this.camPos.set(c1x, 1.7, c1z);
      this.camLook.set(-1.3, 1.6, 8);
      const zf = easeInOut(clamp((t - T.zoomIn) / 0.5, 0, 1)) * (1 - easeInOut(clamp((t - T.zoomOut) / 0.35, 0, 1)));
      if (zf > 0) {
        _c.set(win.x + 0.4, win.y + 0.1, win.z - 3.1);
        this.camPos.lerp(_c, zf);
        this.camPos.y += Math.sin(zf * Math.PI) * 0.6;
        this.camLook.lerp(_c.set(win.x + 0.04, win.y + 0.05, win.z), zf);
      }
    } else if (this.quick) {
      this.playCam(dt);
    } else {
      const s = easeInOut(clamp((t - T.cam) / 1.0, 0, 1));
      this.camTarget(_a, _b);
      this.camPos.set(lerp(c1x, _a.x, s) + Math.sin(s * Math.PI) * 1.6, lerp(1.7, _a.y, s), lerp(c1z, _a.z, s));
      this.camLook.set(lerp(-1.3, _b.x, s), lerp(1.6, _b.y, s), lerp(8, _b.z, s));
    }

    if (t >= T.play) {
      this.state = 'play';
      this.quick = false;
      if (!p.isSugar) this.introSeen = true; // Sugar never shows the kid's intro
      this.ui.hud(true);
      this.input.drain();
    }
  }

  updatePlay(dt) {
    for (const a of this.input.drain()) {
      if (a === 'pause') { this.pause(); return; }
      if (a === 'enter') continue;
      this.player.handle(a);
    }
    const steps = Math.max(1, Math.ceil(dt / (1 / 60) - 0.01));
    const h = dt / steps;
    for (let i = 0; i < steps && this.state === 'play'; i++) this.stepPlay(h);
    this.ui.updateHUD();
    if (this.state === 'play') this.playCam(dt);
  }

  stepPlay(dt) {
    this.runTime += dt;
    const target = CONFIG.START_SPEED + (CONFIG.MAX_SPEED - CONFIG.START_SPEED) * (1 - Math.exp(-this.runTime / CONFIG.SPEED_TAU));
    this.speed = damp(this.speed, target, 2, dt);
    this.dist += this.speed * dt;
    for (const k in this.power) if (this.power[k] > 0) this.power[k] = Math.max(0, this.power[k] - dt);
    this.spawner.update();
    this.obstacles.update(dt, this.dist);
    this.player.update(dt);
    const hit = this.obstacles.collide(this.player, this.dist);
    if (hit && !GOD) {
      if (hit.type === 'crash') { this.caught('crash'); return; }
      this.stumble(true);
      if (this.state !== 'play') return;
    }
    this.pickups.update(dt, this, true);
    this.chaser.update(dt);
    this.score += this.speed * dt * (this.power.x2 > 0 ? 2 : 1);
  }

  updateCaught(dt) {
    this.catchT += dt;
    this.input.drain();
    this.speed = damp(this.speed, 0, 5, dt);
    this.dist += this.speed * dt;
    this.obstacles.update(dt, this.dist);
    this.pickups.update(dt, this, false);
    this.player.updateCaught(dt, this.catchKind, this.catchT);
    this.chaser.updateCatch(dt, this.player, this.catchT);
    this.catchCam(dt);
    this.scene.fog.near = damp(this.scene.fog.near, 25, 2, dt);
    this.scene.fog.far = damp(this.scene.fog.far, 90, 2, dt);
    if (this.catchT > 2.7) this.gameOver();
  }

  updateOver(dt) {
    this.player.updateCaught(dt, 'stumble', 9);
    this.chaser.updateCatch(dt, this.player, 9);
    this.catchCam(dt);
  }

  /* ---------------- camera ---------------- */
  camTarget(pos, look) {
    const p = this.player;
    const extra = Math.max(0, 1 - this.camera.aspect);
    const back = 6.2 + extra * 4.2, up = 3.4 + extra * 1.6;
    const ty = up + this.camGround * 0.95 + (p.y - p.ground) * 0.25;
    pos.set(p.x * 0.75, ty, back);
    look.set(p.x * 0.7, ty - 2.2, -8);
  }

  playCam(dt) {
    this.camGround = damp(this.camGround, this.player.ground, 5, dt);
    this.camTarget(_a, _b);
    this.camPos.set(damp(this.camPos.x, _a.x, 8, dt), damp(this.camPos.y, _a.y, 6, dt), damp(this.camPos.z, _a.z, 6, dt));
    this.camLook.set(damp(this.camLook.x, _b.x, 8, dt), damp(this.camLook.y, _b.y, 6, dt), _b.z);
  }

  catchCam(dt) {
    const px = this.player.x, py = this.player.y;
    const side = px > 1 ? -1 : 1;
    this.camPos.set(damp(this.camPos.x, px + 2.4 * side, 3, dt), damp(this.camPos.y, py + 2.0, 3, dt), damp(this.camPos.z, -3.4, 3, dt));
    this.camLook.set(damp(this.camLook.x, px + 0.25, 4, dt), damp(this.camLook.y, py + 1.1, 4, dt), damp(this.camLook.z, 0.5, 4, dt));
  }

  /* ---------------- loop ---------------- */
  frame() {
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    // An error must never stop the game loop (that would freeze the screen for good).
    try {
      if (!this.frozen) this.update(dt);
      this.render();
      this.errors = 0;
    } catch (e) {
      this.onError(e);
    }
    this.watchPerf(raw);
  }

  onError(e) {
    this.errors++;
    if (this.errors <= 3) {
      console.error(e);
      if (window.__report) window.__report('FRAME: ' + ((e && e.stack) || e));
    }
    // Errors on every frame: end the run, so the player gets the game-over screen
    // and can start again instead of looking at a frozen picture.
    if (this.errors >= 3 && (this.state === 'play' || this.state === 'intro' || this.state === 'caught')) {
      this.errors = 0;
      try { this.gameOver(); } catch (e2) { this.ui.show('screen-over'); }
    }
  }

  // Lowers the resolution while frames are slow (weak phones, no graphics card).
  // If a step down does not make frames faster, the slowness comes from somewhere
  // else (e.g. a 30 fps battery saver), so the step is undone and the check stops.
  watchPerf(raw) {
    const q = this.q;
    if (q.locked || this.frozen || document.hidden) return;
    if (raw > 0.25) { q.t = 0; q.n = 0; return; } // tab switch or one long hitch
    q.t += raw;
    q.n++;
    if (q.t < 1) return;
    const avg = q.t / q.n;
    q.t = 0;
    q.n = 0;
    if (q.warm < 2) { q.warm++; return; } // skip the loading seconds
    if (q.trial) {
      const helped = avg < q.trial.avg * 0.9;
      const back = q.trial.ratio;
      q.trial = null;
      if (!helped) { this.setResolution(back); q.locked = true; return; }
    }
    q.slow = avg > 1 / 45 ? q.slow + 1 : 0;
    if (q.slow >= 2 && q.ratio > q.min + 0.01) {
      q.slow = 0;
      q.trial = { avg, ratio: q.ratio };
      this.setResolution(Math.max(q.min, q.ratio * 0.8));
    }
  }

  setResolution(r) {
    this.q.ratio = r;
    this.renderer.setPixelRatio(r);
  }

  update(dt) {
    switch (this.state) {
      case 'menu': case 'name': case 'scores': this.updateMenu(dt); break;
      case 'intro': this.updateIntro(dt); break;
      case 'play': this.updatePlay(dt); break;
      case 'caught': this.updateCaught(dt); break;
      case 'over': this.updateOver(dt); break;
      default: break;
    }
    if (this.state !== 'paused') {
      this.world.update(this.dist, dt);
      this.effects.update(dt, this.speed);
      this.shake = Math.max(0, this.shake - dt);
    }
  }

  render() {
    const s = this.shake * 0.35;
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * s, this.camPos.y + (Math.random() - 0.5) * s, this.camPos.z);
    this.camera.lookAt(this.camLook);
    this.renderer.render(this.scene, this.camera);
    this.world.endWarmup();
  }

  /* ---------------- test helpers (?test=...) ---------------- */
  runTest(mode) {
    if (!LB.profile.name) LB.profile.name = 'Δοκιμή';
    const ch = params.get('char'); // &char=sugar|girl|boy (not saved)
    if (ch) { this.player.setCharacter(ch); this.player.reset(); this.updateCharBtns(); }
    const sim = parseFloat(params.get('sim') || '0');
    if (mode === 'showcase') { this.showcase(params.get('view') || 'front'); return; }
    if (mode === 'name') this.toName();
    else if (mode === 'menu') this.toMenu();
    else if (mode === 'intro') this.startRun(true);
    else this.startRun(false);
    const n = Math.round(sim * 60);
    for (let i = 0; i < n; i++) {
      if ((mode === 'catch' || mode === 'over') && this.state === 'play' && this.runTime > 1.5) this.caught(params.get('kind') || 'stumble');
      this.update(1 / 60);
      this.camera.updateMatrixWorld();
    }
    if (params.has('freeze')) this.frozen = true;
  }

  showcase(view) {
    this.state = 'showcase';
    this.resetRun();
    const p = this.player;
    p.kid.root.position.set(-1.7, 0, 0);
    p.ball.position.set(-1.2, 0.2, -0.35);
    p.shadow.position.set(-1.7, 0.02, 0);
    p.ballShadow.position.set(-1.2, 0.02, -0.35);
    const girl = new Kid('girl');
    girl.root.position.set(-0.5, 0, 0);
    this.scene.add(girl.root);
    this.chaser.setVisible(true);
    this.chaser.grandma.root.position.set(0.8, 0, 0);
    this.chaser.dog.root.position.set(2.1, 0, -0.2);
    this.chaser.gShadow.position.set(0.8, 0.02, 0);
    this.chaser.dShadow.position.set(2.1, 0.02, -0.2);
    const views = {
      front: [[0.2, 1.4, -5.2], [0.2, 0.85, 0]],
      dog: [[3.4, 0.95, -1.7], [2.1, 0.45, -0.2]],
      dogside: [[4.2, 0.6, -0.2], [2.1, 0.45, -0.2]],
      dogfront: [[2.1, 0.8, -2.0], [2.1, 0.5, -0.2]],
      dogback: [[2.7, 1.35, 1.7], [2.1, 0.45, -0.2]],
      back: [[0.2, 2.6, 5.5], [0.2, 0.9, 0]],
      kids: [[-1.1, 1.2, -2.3], [-1.1, 0.85, 0]],
      kidsback: [[-1.1, 1.6, 2.4], [-1.1, 0.9, 0]],
      kidside: [[-3.9, 1.1, -0.9], [-1.1, 0.8, 0]],
      grandma: [[0.8, 1.35, -1.9], [0.8, 1.0, 0]],
    };
    const v = views[view] || views.front;
    this.camPos.set(...v[0]);
    this.camLook.set(...v[1]);
    if (view === 'poster') this.poster(girl);
  }

  // The link-preview picture: the chase, with the title on the left.
  poster(girl) {
    girl.root.visible = false;
    const p = this.player, c = this.chaser, kid = p.kid;
    for (let i = 0; i < 40; i++) {
      kid.update(1 / 60, 'run', { speed: 14 });
      c.grandma.update(1 / 60, 'run', { speed: 14 });
      c.dog.update(1 / 60, 'run', { speed: 14 });
    }
    c.dog.bark();
    c.dog.update(0.03, 'run', { speed: 14 });
    kid.root.position.set(0.2, 0, 0);
    p.shadow.position.set(0.2, 0.02, 0);
    p.ball.position.set(0.42, 0.2, -0.7);
    p.ballShadow.position.set(0.42, 0.02, -0.7);
    c.grandma.root.position.set(1.25, 0, 1.7);
    c.gShadow.position.set(1.25, 0.02, 1.7);
    c.dog.root.position.set(-2.0, 0, 1.4);
    c.dShadow.position.set(-2.0, 0.02, 1.4);
    this.camPos.set(2.4, 1.0, -3.0);
    this.camLook.set(1.6, 1.2, 3.0);
    document.body.classList.add('poster');
    this.ui.show('screen-menu');
  }
}

window.game = new Game();
