// ---------- controls: floating touch stick, fixed stick, tap-to-turn, mouse-follow, keyboard ----------
class Input {
  constructor(layer, settings) {
    this.layer = layer;
    this.settings = settings;
    this.target = null;      // absolute heading the player wants
    this.turn = 0;           // tap scheme: -1 / 0 / 1
    this.ability = false;
    this.steerId = null;
    this.anchor = { x: 0, y: 0 }; this.knob = { x: 0, y: 0 };
    this.mouse = null; this.mouseActive = false;
    this.keys = new Set();
    this.onPause = null;
    this.enabled = false;
    this.stick = document.createElement('div'); this.stick.className = 'stick';
    this.stick.innerHTML = '<div class="stick-knob"></div>';
    layer.appendChild(this.stick);
    this.knobEl = this.stick.firstChild;
    this.bind();
  }
  get scheme() { return this.settings.controls || 'float'; }
  bind() {
    const L = this.layer;
    const opt = { passive: false };
    L.addEventListener('pointerdown', e => this.down(e), opt);
    window.addEventListener('pointermove', e => this.move(e), opt);
    window.addEventListener('pointerup', e => this.up(e), opt);
    window.addEventListener('pointercancel', e => this.up(e), opt);
    L.addEventListener('touchmove', e => { if (this.enabled) e.preventDefault(); }, opt);
    L.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('gesturestart', e => e.preventDefault());
    window.addEventListener('keydown', e => this.key(e, true));
    window.addEventListener('keyup', e => this.key(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.turn = 0; this.release(); });
  }
  reset() { this.target = null; this.turn = 0; this.ability = false; this.keys.clear(); this.release(); this.mouseActive = false; }
  release() { this.steerId = null; this.stick.classList.remove('on', 'idle'); clearTimeout(this.idleT); }
  down(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 0) this.ability = true;
      this.mouse = { x: e.clientX, y: e.clientY }; this.mouseActive = true;
      return;
    }
    e.preventDefault();
    if (this.steerId !== null) { // second finger anywhere = ability
      if (this.settings.twoFinger !== false) this.ability = true;
      return;
    }
    this.steerId = e.pointerId;
    const s = this.scheme;
    if (s === 'tap') { this.turn = e.clientX < window.innerWidth / 2 ? -1 : 1; return; }
    if (s === 'fixed') {
      const r = this.fixedCenter();
      this.anchor = { x: r.x, y: r.y };
    } else this.anchor = { x: e.clientX, y: e.clientY };
    this.knob = { x: e.clientX, y: e.clientY }; this.lastKnob = null;
    this.paintStick();
    if (s === 'fixed') this.steer(e.clientX, e.clientY);
  }
  fixedCenter() {
    const left = this.settings.leftHanded;
    return { x: left ? window.innerWidth - 110 : 110, y: window.innerHeight - 140 };
  }
  move(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse') {
      this.mouse = { x: e.clientX, y: e.clientY };
      this.mouseActive = true;
      return;
    }
    if (e.pointerId !== this.steerId) return;
    e.preventDefault();
    if (this.scheme === 'tap') { this.turn = e.clientX < window.innerWidth / 2 ? -1 : 1; return; }
    this.steer(e.clientX, e.clientY);
  }
  steer(x, y) {
    const R = 50 * (this.settings.stickSize || 1), dead = 7;
    let dx = x - this.anchor.x, dy = y - this.anchor.y;
    let len = Math.hypot(dx, dy);
    if (len > R && this.scheme === 'float') {
      // the anchor trails the finger, so reversing direction needs only a short flick
      const k = (len - R) / len;
      this.anchor.x += dx * k; this.anchor.y += dy * k;
      dx = x - this.anchor.x; dy = y - this.anchor.y; len = R;
    }
    if (len > dead) this.target = Math.atan2(dy, dx);
    this.knob = { x: this.anchor.x + (len > R ? dx / len * R : dx), y: this.anchor.y + (len > R ? dy / len * R : dy) };
    this.paintStick();
  }
  // The stick stays faint and fades further while your thumb holds still, so it never hides the arena.
  paintStick() {
    const st = this.settings, R = 50 * (st.stickSize || 1), look = st.stickLook || 'faint';
    this.stick.className = 'stick on stick--' + look + (this.stick.classList.contains('idle') ? ' idle' : '');
    this.stick.style.setProperty('--r', R + 'px');
    this.stick.style.transform = `translate(${this.anchor.x}px, ${this.anchor.y}px)`;
    this.knobEl.style.transform = `translate(${this.knob.x - this.anchor.x}px, ${this.knob.y - this.anchor.y}px)`;
    const k = this.knob, last = this.lastKnob || k;
    if (Math.abs(k.x - last.x) + Math.abs(k.y - last.y) > 4 || !this.lastKnob) {
      this.lastKnob = { x: k.x, y: k.y };
      this.stick.classList.remove('idle');
      clearTimeout(this.idleT); this.idleT = setTimeout(() => this.stick.classList.add('idle'), 650);
    }
  }
  up(e) {
    if (e.pointerType === 'mouse') return;
    if (e.pointerId !== this.steerId) return;
    this.turn = 0;
    this.release();
  }
  key(e, on) {
    const k = e.key.toLowerCase();
    const dirs = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'];
    if (dirs.includes(k)) { if (this.enabled) e.preventDefault(); if (on) this.keys.add(k); else this.keys.delete(k); this.mouseActive = false; }
    if (!on) return;
    if ((k === ' ' || k === 'shift' || k === 'e') && this.enabled) { e.preventDefault(); this.ability = true; }
    if ((k === 'escape' || k === 'p') && this.onPause) this.onPause();
  }
  // Called once per frame. headScreen = where our head is on screen (for mouse-follow).
  sample(current, headScreen, dt) {
    let x = 0, y = 0; const K = this.keys;
    if (K.has('arrowup') || K.has('w')) y -= 1;
    if (K.has('arrowdown') || K.has('s')) y += 1;
    if (K.has('arrowleft') || K.has('a')) x -= 1;
    if (K.has('arrowright') || K.has('d')) x += 1;
    if (x || y) this.target = Math.atan2(y, x);
    else if (this.mouseActive && this.mouse && headScreen) {
      const dx = this.mouse.x - headScreen.x, dy = this.mouse.y - headScreen.y;
      if (dx * dx + dy * dy > 100) this.target = Math.atan2(dy, dx);
    }
    if (this.scheme === 'tap' && this.turn) this.target = current + this.turn * 1.2;
    const ab = this.ability; this.ability = false;
    return { target: this.target ?? current, ability: ab };
  }
}

const Haptics = {
  on: true,
  buzz(ms) { if (this.on && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) try { navigator.vibrate(ms); } catch (e) { /* unsupported */ } },
};
