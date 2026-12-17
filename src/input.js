// Keyboard + swipe/tap input, turned into simple actions.
const KEYS = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  ' ': 'kick', Spacebar: 'kick',
  p: 'pause', P: 'pause', Escape: 'pause',
  Enter: 'enter',
};

export class Input {
  constructor(el) {
    this.queue = [];
    this.listeners = [];
    window.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const a = KEYS[e.key];
      if (!a) return;
      e.preventDefault();
      if (e.repeat) return;
      this.push(a);
    });

    let sx = 0, sy = 0, st = 0, active = false, swiped = false, pid = null;
    el.addEventListener('pointerdown', (e) => {
      sx = e.clientX; sy = e.clientY; st = performance.now();
      active = true; swiped = false; pid = e.pointerId;
    });
    el.addEventListener('pointermove', (e) => {
      if (!active || swiped || e.pointerId !== pid) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      const th = Math.max(22, Math.min(innerWidth, innerHeight) * 0.04);
      if (Math.abs(dx) > th || Math.abs(dy) > th) {
        swiped = true;
        if (Math.abs(dx) > Math.abs(dy)) this.push(dx > 0 ? 'right' : 'left');
        else this.push(dy > 0 ? 'down' : 'up');
      }
    });
    const end = (e) => {
      if (!active || e.pointerId !== pid) return;
      active = false;
      if (!swiped && performance.now() - st < 350) this.push('kick');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { active = false; });
  }

  push(a) {
    this.queue.push(a);
    for (const fn of this.listeners) fn(a);
  }

  onAction(fn) { this.listeners.push(fn); }

  drain() {
    const q = this.queue;
    this.queue = [];
    return q;
  }
}
