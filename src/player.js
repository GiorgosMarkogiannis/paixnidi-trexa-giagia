import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js';
import { Kid, Sugar, createBall } from './characters.js';
import { damp, clamp, lerp, makeShadow } from './util.js';

export class Player {
  constructor(game, style) {
    this.g = game;
    this.ball = createBall(0.2);
    game.scene.add(this.ball);
    this.shadow = makeShadow(0.5, 0.35);
    this.ballShadow = makeShadow(0.24, 0.3);
    game.scene.add(this.shadow, this.ballShadow);
    this.setCharacter(style);
    this.reset();
  }

  // 'boy' / 'girl': the kid with the ball. 'sugar': the dog, without a ball.
  // `this.kid` is always the character on screen, kid or dog.
  setCharacter(style) {
    const sugar = style === 'sugar';
    let next;
    if (sugar) {
      if (!this.sugar) this.sugar = new Sugar();
      next = this.sugar;
    } else {
      if (!this.human) this.human = new Kid(style);
      else if (this.human.style !== style) this.human.setStyle(style);
      next = this.human;
    }
    if (next !== this.kid) {
      if (this.kid) {
        next.root.position.copy(this.kid.root.position);
        next.root.rotation.copy(this.kid.root.rotation);
        this.g.scene.remove(this.kid.root);
      }
      this.g.scene.add(next.root);
      this.kid = next;
    }
    this.isSugar = sugar;
    this.ball.visible = !sugar;
    this.ballShadow.visible = !sugar;
  }

  reset() {
    this.lane = 1;
    this.prevLane = 1;
    this.x = 0;
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.ground = 0;
    this.rollT = 0;
    this.jumpBuffer = 0;
    this.rollBuffer = 0;
    this.stumbleCool = 0;
    this.barkCool = 0;
    this.ballState = this.isSugar ? 'none' : 'held';
    this.bx = 0; this.by = 0.2; this.bz = -0.55;
    this.bTrack = 0; this.bLane = 1; this.ballTravel = 0;
    this.kid.root.position.set(0, 0, 0);
    this.kid.root.rotation.set(0, 0, 0);
    this.ball.material.emissive.set('#000000');
  }

  get height() { return this.rollT > 0 ? CONFIG.PLAYER_ROLL_H : CONFIG.PLAYER_H; }

  handle(action) {
    if (action === 'left') this.changeLane(-1);
    else if (action === 'right') this.changeLane(1);
    else if (action === 'up') this.jump();
    else if (action === 'down') this.roll();
    else if (action === 'kick') this.kick();
  }

  changeLane(d) {
    const nl = clamp(this.lane + d, 0, 2);
    if (nl === this.lane) return;
    this.prevLane = this.lane;
    this.lane = nl;
    this.g.sound.play('lane');
  }

  jump() {
    if (this.grounded) {
      this.vy = this.g.power.spring > 0 ? CONFIG.SPRING_JUMP_V : CONFIG.JUMP_V;
      this.grounded = false;
      this.rollT = 0;
      this.g.sound.play('jump');
    } else {
      this.jumpBuffer = 0.18;
    }
  }

  roll() {
    if (!this.grounded) {
      this.vy = Math.min(this.vy, CONFIG.FAST_DROP_V);
      this.rollBuffer = 0.35;
    } else if (this.rollT <= 0) {
      this.rollT = CONFIG.ROLL_TIME;
      this.g.sound.play('roll');
    }
  }

  kick() {
    if (this.isSugar) { this.bark(); return; }
    if (this.ballState !== 'held') return;
    const g = this.g;
    this.ballState = 'fly';
    this.bTrack = g.dist + 0.7;
    this.bLane = this.lane;
    this.bx = CONFIG.LANES[this.lane];
    this.by = this.ground + 0.28;
    this.ballTravel = 0;
    this.kid.kick();
    g.sound.play('kick');
  }

  // Sugar has no ball: the kick button (a tap on phones) makes her bark, just for fun.
  bark() {
    if (this.barkCool > 0) return;
    this.barkCool = 0.35;
    this.kid.bark();
    this.g.sound.play('bark1');
  }

  startReturn() {
    const fire = this.g.power.fire > 0;
    this.ballState = 'return';
    this.retT = 0;
    this.retFrom = this.bTrack - this.g.dist;
    this.retX = this.bx;
    this.retY = this.by;
    this.retDur = fire ? 0.15 : clamp(0.4 + this.retFrom * 0.018, 0.45, 1.1);
  }

  update(dt) {
    const g = this.g;
    const tx = CONFIG.LANES[this.lane];
    this.x = damp(this.x, tx, CONFIG.LANE_SWITCH_RATE, dt);
    if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
    if (this.rollBuffer > 0) this.rollBuffer -= dt;
    if (this.rollT > 0) this.rollT = Math.max(0, this.rollT - dt);
    if (this.stumbleCool > 0) this.stumbleCool -= dt;
    if (this.barkCool > 0) this.barkCool -= dt;

    const ground = g.obstacles.groundAt(this.x, g.dist, this.y);
    if (this.grounded) {
      if (ground < this.y - 0.05) { this.grounded = false; this.vy = 0; }
      else this.y = ground;
    }
    if (!this.grounded) {
      this.vy -= CONFIG.GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= ground) {
        this.y = ground;
        this.vy = 0;
        this.grounded = true;
        if (this.jumpBuffer > 0) { this.jumpBuffer = 0; this.jump(); }
        else if (this.rollBuffer > 0) { this.rollBuffer = 0; this.rollT = CONFIG.ROLL_TIME; g.sound.play('roll'); }
        else g.sound.play('land');
      }
    }
    this.ground = ground;

    const mode = !this.grounded ? 'jump' : this.rollT > 0 ? 'roll' : 'run';
    this.kid.update(dt, mode, { speed: g.speed, rollP: 1 - this.rollT / CONFIG.ROLL_TIME, vy: this.vy });
    this.kid.root.position.set(this.x, this.y, 0);
    this.kid.root.rotation.z = (this.x - tx) * 0.1;
    // the dog turns its nose a little towards the lane it is going to
    this.kid.root.rotation.y = this.isSugar ? clamp((this.x - tx) * 0.22, -0.3, 0.3) : 0;
    this.placeShadow();
    if (!this.isSugar) this.updateBall(dt);
  }

  placeShadow() {
    const h = this.y - this.ground;
    const s = Math.max(0.45, 1 - h * 0.18);
    const z = this.kid.root.position.z;
    if (this.isSugar) {
      // the dog is long: a longer shadow under its body
      this.shadow.position.set(this.x, this.ground + 0.02, z + 0.3);
      this.shadow.scale.set(s * 1.05, s * 1.75, 1);
    } else {
      this.shadow.position.set(this.x, this.ground + 0.02, z + 0.05);
      this.shadow.scale.setScalar(s);
    }
  }

  updateBall(dt) {
    const g = this.g;
    const fire = g.power.fire > 0;
    const b = this.ball;
    if (this.ballState === 'held') {
      const ph = this.kid.phase;
      this.bx = this.x + Math.sin(ph * 0.5) * 0.14 + 0.12;
      this.by = this.y + 0.2 + Math.abs(Math.sin(ph)) * 0.06;
      this.bz = -0.6;
      b.rotation.x -= g.speed * dt / 0.2;
      if (this.rollT > 0 || !this.grounded) this.by = this.y + 0.35;
    } else if (this.ballState === 'fly') {
      const prev = this.bTrack;
      this.bTrack += (CONFIG.BALL_SPEED + g.speed) * dt;
      this.ballTravel += CONFIG.BALL_SPEED * dt;
      const hit = g.obstacles.ballHit(this.bLane, prev - 0.2, this.bTrack + 0.2, this.by, fire);
      if (hit) {
        if (hit.def.solid) { g.sound.play('thud'); this.startReturn(); }
        else if (hit.def.breakable || fire) { g.breakObstacle(hit); if (!fire) this.startReturn(); }
        else { g.sound.play('thud'); this.startReturn(); }
      }
      if (this.ballState === 'fly' && this.ballTravel > CONFIG.BALL_RANGE) this.startReturn();
      this.bx = CONFIG.LANES[this.bLane];
      this.bz = g.dist - this.bTrack;
      b.rotation.x -= 40 * dt;
      if (fire && Math.random() < 0.6) g.effects.burst(this.bx, this.by, this.bz, ['#ff7a1a', '#ffd23f', '#e53935'], 1, 0.3, 0.14, { gravity: -2, vz: 2 });
    } else if (this.ballState === 'return') {
      this.retT += dt / this.retDur;
      const t = Math.min(1, this.retT);
      const rel = lerp(this.retFrom, 0.6, t);
      this.bx = lerp(this.retX, this.x + 0.12, t);
      this.by = lerp(this.retY, this.y + 0.2, t) + Math.sin(t * Math.PI) * Math.min(2.2, 0.8 + this.retFrom * 0.05);
      this.bz = -rel;
      this.bTrack = g.dist + rel;
      b.rotation.x += 20 * dt;
      if (t >= 1) this.ballState = 'held';
    }
    if (this.ballState !== 'intro') {
      b.position.set(this.bx, this.by, this.bz);
      this.ballShadow.visible = true;
      this.ballShadow.position.set(this.bx, (this.ballState === 'held' ? this.ground : this.ballGroundGuess()) + 0.02, this.bz);
    }
    b.material.emissive.set(fire ? '#c2410c' : '#000000');
  }

  ballGroundGuess() {
    return this.ballState === 'fly' ? Math.max(0, this.by - 0.28) : 0;
  }

  // Animation while the grandma catches the kid.
  updateCaught(dt, kind, t) {
    this.vy -= CONFIG.GRAVITY * dt;
    this.y = Math.max(this.ground, this.y + this.vy * dt);
    const mode = kind === 'crash' && t < 0.55 ? 'fall' : 'caught';
    this.kid.update(dt, mode, {});
    this.kid.root.position.set(this.x, this.y, kind === 'crash' && t < 0.55 ? Math.min(0.6, t * 2) : 0.3);
    this.kid.root.rotation.z = 0;
    this.kid.root.rotation.y = 0;
    this.placeShadow();
    if (this.isSugar) return;
    if (this.ballState === 'held') {
      this.ballState = 'loose';
      this.bvx = 1.5; this.bvy = 3; this.bvz = -2;
    }
    if (this.ballState === 'loose') {
      this.bvy -= 20 * dt;
      this.bx += this.bvx * dt; this.by += this.bvy * dt; this.bz += this.bvz * dt;
      if (this.by < this.ground + 0.2) { this.by = this.ground + 0.2; this.bvy *= -0.45; this.bvx *= 0.8; this.bvz *= 0.8; }
      this.ball.position.set(this.bx, this.by, this.bz);
      this.ballShadow.position.set(this.bx, this.ground + 0.02, this.bz);
    } else {
      this.updateBall(dt);
    }
  }
}
