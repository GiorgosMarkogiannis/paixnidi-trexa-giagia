import * as THREE from '../lib/three.module.min.js';
import { POWER_INFO } from './pickups.js';
import { CONFIG } from './config.js';

const SCREENS = ['screen-name', 'screen-menu', 'screen-scores', 'screen-over', 'screen-pause'];

export class UI {
  constructor(game) {
    this.g = game;
    this.$ = (id) => document.getElementById(id);
    this.fx = this.$('fx-layer');
    this.last = {};
    this._v = new THREE.Vector3();
    this.pwEls = {};
    for (const k of Object.keys(POWER_INFO)) {
      const el = document.createElement('div');
      el.className = 'pw hidden';
      el.innerHTML = `<span class="ico"></span><span class="bar"><i></i></span>`;
      el.querySelector('.ico').textContent = POWER_INFO[k].icon;
      this.$('powerups').appendChild(el);
      this.pwEls[k] = { el, bar: el.querySelector('i') };
    }
  }

  show(id) {
    for (const s of SCREENS) this.$(s).classList.toggle('hidden', s !== id);
  }

  hud(visible) {
    this.$('hud').classList.toggle('hidden', !visible);
  }

  setText(id, v) {
    if (this.last[id] === v) return;
    this.last[id] = v;
    this.$(id).textContent = v;
  }

  updateHUD() {
    const g = this.g;
    this.setText('score', String(Math.floor(g.score)));
    this.setText('coin-count', String(g.coins));
    const x2 = g.power.x2 > 0;
    if (this.last.x2 !== x2) { this.last.x2 = x2; this.$('mult').classList.toggle('hidden', !x2); }
    for (const k of Object.keys(this.pwEls)) {
      const t = g.power[k];
      const { el, bar } = this.pwEls[k];
      const on = t > 0;
      if (el._on !== on) { el._on = on; el.classList.toggle('hidden', !on); }
      if (on) bar.style.width = `${Math.round((t / CONFIG.POWER_TIME[k]) * 100)}%`;
    }
    const st = g.player.ballState === 'held' ? 'held' : 'away';
    const fire = g.power.fire > 0;
    const key = st + fire;
    if (this.last.ball !== key) {
      this.last.ball = key;
      const el = this.$('ball-state');
      el.classList.toggle('away', st !== 'held' && !fire);
      el.classList.toggle('fire', fire);
    }
  }

  warn(on) {
    this.$('warn').classList.toggle('hidden', !on);
  }

  banner(text, ms = 1200) {
    const el = this.$('banner');
    el.textContent = text;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => el.classList.add('hidden'), ms);
  }

  // Short note at the top of the screen. `lines`: one array per line, where the
  // odd-numbered pieces are bold, e.g. [['🏆 Νέο ρεκόρ!'], ['', name, ' έκανε 500 πόντους']].
  // Text only (names come from other players), never HTML.
  toast(lines, ms = 6500) {
    const el = this.$('toast');
    el.replaceChildren(...lines.map((parts, i) => {
      const line = document.createElement('div');
      if (i === 0) line.className = 'toast-title';
      parts.forEach((p, j) => {
        if (!p) return;
        if (j % 2) { const b = document.createElement('b'); b.textContent = p; line.append(b); } else line.append(p);
      });
      return line;
    }));
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.add('hidden'), ms);
  }

  // Floating "+50" style text at a 3D point.
  popup(text, pos, cls = '') {
    const el = document.createElement('div');
    el.className = 'popup ' + cls;
    el.textContent = text;
    const s = this.project(pos);
    if (!s) return;
    el.style.left = s.x + 'px';
    el.style.top = s.y + 'px';
    this.fx.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  project(pos) {
    const cam = this.g.camera;
    this._v.copy(pos).project(cam);
    if (this._v.z > 1) return null;
    return { x: (this._v.x + 1) / 2 * innerWidth, y: (1 - this._v.y) / 2 * innerHeight };
  }

  // Remove the floating texts still on screen (new run, skipped intro).
  clearFloating() {
    this.fx.replaceChildren();
  }

  renderScores(listId, statusId, res, myId, status = '') {
    const ol = this.$(listId);
    ol.innerHTML = '';
    res.list.forEach((r, i) => {
      const li = document.createElement('li');
      if (r.id === myId) li.className = 'me';
      const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = String(i + 1);
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = r.name + (r.id === myId ? ' (εσύ)' : '');
      const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = String(r.score);
      li.append(rk, nm, sc);
      ol.appendChild(li);
    });
    if (!res.list.length && !status) status = 'Δεν υπάρχουν ακόμα βαθμολογίες. Παίξε πρώτος!';
    this.$(statusId).textContent = status;
  }
}
