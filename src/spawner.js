import { CONFIG } from './config.js';
import { rand, randInt, pick, chance, clamp, weighted } from './util.js';
import { TYPES } from './obstacles.js';

const LOW = ['fence', 'crates', 'pots', 'bin'];
const HIGH = ['laundry', 'scaffold'];
const BLOCK = ['car', 'car', 'taxi', 'van', 'kiosk'];

export class Spawner {
  constructor(game) {
    this.g = game;
    this.reset();
  }

  reset() {
    this.next = 45;
    this.laneEnd = [-1e9, -1e9, -1e9];
    this.nextPower = 260 + rand(0, 160);
  }

  get difficulty() {
    return clamp((this.g.speed - CONFIG.START_SPEED) / (CONFIG.MAX_SPEED - CONFIG.START_SPEED), 0, 1);
  }

  update() {
    const g = this.g;
    while (this.next < g.dist + CONFIG.SPAWN_AHEAD) {
      const len = this.pattern(this.next);
      this.next += len + this.gap();
    }
  }

  gap() {
    const s = Math.max(this.g.speed, CONFIG.START_SPEED);
    // about 0.6 s between groups of obstacles, plus a random extra that shrinks as it gets harder
    return Math.max(8.5, s * 0.6) + rand(0, 7 - 4 * this.difficulty);
  }

  place(type, lane, z0, opts) {
    const o = this.g.obstacles.add(type, lane, z0, opts);
    this.laneEnd[lane] = Math.max(this.laneEnd[lane], z0 + o.len);
    return o;
  }

  typeFor(kind) {
    if (kind === 'low') return pick(LOW);
    if (kind === 'mid') return 'worksign';
    if (kind === 'high') return pick(HIGH);
    return pick(BLOCK);
  }

  pattern(Z) {
    if (Z < 80) return this.patCoins(Z);
    const d = this.difficulty;
    const p = weighted([
      ['row', 0.5],
      ['bus', 0.17 + 0.06 * d],
      ['moving', 0.07 + 0.16 * d],
      ['coins', 0.24 - 0.21 * d],
    ]);
    if (p === 'bus') return this.patBus(Z);
    if (p === 'moving') return this.patMoving(Z);
    if (p === 'coins') return this.patCoins(Z);
    return this.patRow(Z);
  }

  maybePower(Z, lane) {
    if (Z < this.nextPower) return;
    // Sugar has no ball, so no fire ball for her
    const type = weighted(this.g.player.isSugar
      ? [['magnet', 0.35], ['spring', 0.3], ['x2', 0.35]]
      : [['magnet', 0.3], ['fire', 0.25], ['spring', 0.2], ['x2', 0.25]]);
    this.g.pickups.addPower(type, Z, lane);
    this.nextPower = Z + rand(420, 720);
  }

  // --- coins ---
  coinLine(lane, z0, count, spacing = 2, y = 0.9) {
    for (let i = 0; i < count; i++) this.g.pickups.addCoin(z0 + i * spacing, lane, y);
  }
  coinArc(lane, zc, baseY = 0.9) {
    const D = Math.max(this.g.speed, CONFIG.START_SPEED) * 0.62 * 0.95;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const f = i / (n - 1);
      this.g.pickups.addCoin(zc - D / 2 + f * D, lane, baseY + 4 * 1.5 * f * (1 - f));
    }
  }

  // --- patterns ---
  patCoins(Z) {
    const lane = randInt(0, 2);
    const n = randInt(7, 11);
    this.coinLine(lane, Z, n, 2);
    if (Z > 80) this.maybePower(Z + n * 2 + 3, lane);
    return n * 2;
  }

  patRow(Z) {
    const d = this.difficulty;
    const kinds = [0, 1, 2].map(() => weighted([
      ['empty', 0.32 - 0.17 * d],
      ['low', 0.25],
      ['high', 0.15 + 0.04 * d],
      ['mid', 0.1 + 0.02 * d],
      ['block', 0.18 + 0.14 * d],
    ]));
    if (kinds.every((k) => k === 'block')) kinds[randInt(0, 2)] = pick(['empty', 'low']);
    if (kinds.every((k) => k === 'empty')) kinds[randInt(0, 2)] = pick(['low', 'high', 'block']);
    let maxLen = 1;
    const placed = [];
    for (let l = 0; l < 3; l++) {
      if (kinds[l] === 'empty') { placed.push(null); continue; }
      const type = this.typeFor(kinds[l]);
      const o = this.place(type, l, Z, { flip: kinds[l] === 'block' && chance(0.5) });
      placed.push(o);
      maxLen = Math.max(maxLen, o.len);
    }
    const free = [0, 1, 2].filter((l) => kinds[l] !== 'block');
    const cl = pick(free);
    const k = kinds[cl];
    if (k === 'empty') {
      if (chance(0.7)) this.coinLine(cl, Z - 6, 6, 2);
      this.maybePower(Z, cl);
    } else if (k === 'low' || k === 'mid') {
      this.coinArc(cl, Z + placed[cl].len / 2);
    } else if (k === 'high') {
      this.coinLine(cl, Z - 4, 5, 1.6, 0.55);
    }
    return maxLen;
  }

  patBus(Z) {
    const d = this.difficulty;
    const rampLane = randInt(0, 2);
    const n = randInt(2, 3);
    this.place('ramp', rampLane, Z);
    for (let i = 0; i < n; i++) this.place('bus', rampLane, Z + 6 + i * 10);
    const top = TYPES.bus.top;
    for (let z = Z + 1; z < Z + 6 + n * 10 - 0.5; z += 2.1) {
      const h = z < Z + 6 ? top * (z - Z) / 6 : top;
      this.g.pickups.addCoin(z, rampLane, h + 0.9);
    }
    let end = Z + 6 + n * 10;
    const others = [0, 1, 2].filter((l) => l !== rampLane);
    if (chance(0.55 + 0.3 * d)) {
      const bl = pick(others);
      const m = randInt(1, 3);
      const start = Z + rand(-2, 8);
      for (let i = 0; i < m; i++) this.place('bus', bl, start + i * 10);
      end = Math.max(end, start + m * 10);
      this.fillLane(others.find((l) => l !== bl), Z, end, 1);
    } else {
      for (const l of others) this.fillLane(l, Z, end, 0.55);
    }
    return end - Z;
  }

  fillLane(l, z0, z1, density) {
    const d = this.difficulty;
    let z = z0 + rand(2, 6);
    while (z < z1 - 2) {
      if (chance((0.65 + 0.25 * d) * density)) {
        const kind = pick(['low', 'low', 'high', 'mid']);
        const o = this.place(this.typeFor(kind), l, z);
        if (kind !== 'high' && chance(0.6)) this.coinArc(l, z + o.len / 2);
        z += o.len + Math.max(9, this.g.speed * 0.6) + rand(0, 5 - 3 * d);
      } else {
        this.coinLine(l, z, 4, 2);
        z += 10;
      }
    }
  }

  patMoving(Z) {
    const g = this.g;
    const v = rand(6, 10);
    const type = pick(['car', 'taxi', 'bus', 'moto', 'car']);
    const t = (Z - g.dist) / (Math.max(g.speed, CONFIG.START_SPEED) + v);
    const meet = Z - v * t;
    const lanes = [0, 1, 2].filter((l) => this.laneEnd[l] < meet - 10);
    if (!lanes.length) return this.patRow(Z);
    const l = pick(lanes);
    const o = this.place(type, l, Z, { vel: v });
    this.laneEnd[l] = Math.max(this.laneEnd[l], Z + o.len + 6);
    for (const ol of [0, 1, 2]) {
      if (ol === l) continue;
      if (chance(0.35 + 0.3 * this.difficulty)) this.place(this.typeFor(pick(['low', 'high'])), ol, Z + rand(0, 4));
      else if (chance(0.5)) this.coinLine(ol, Z - 4, 5, 2);
    }
    return o.len + 4;
  }
}
