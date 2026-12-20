// ---------- sound: soft synthesized effects and a generative lo-fi soundtrack (WebAudio, no files) ----------
// Everything is made from oscillators and filtered noise through a small generated room reverb.
// Effects are mallet and bell tones rather than raw square/saw beeps, capture chimes are picked from the
// chord the music is playing right now so they always sit in key, and the track opens up (drums, a
// brighter filter, busier keys) while you are out of your land with a trail exposed.

const Sound = {
  ctx: null, sfxVol: 0.8, musVol: 0.45, musicOn: true, intensity: 0, mood: 'day', timer: null,
  step: 0, bar: 0, chord: null, lastMel: 0, iSmooth: 0,

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let c;
    try { c = this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { c = this.ctx = new AC(); }
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.22;
    comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    // shared room: a generated impulse, darkened so tails stay soft
    this.verbIn = c.createGain();
    const verb = c.createConvolver(); verb.buffer = this.impulse(2.2, 3);
    const verbTone = c.createBiquadFilter(); verbTone.type = 'lowpass'; verbTone.frequency.value = 3800;
    this.verbIn.connect(verb); verb.connect(verbTone); verbTone.connect(this.master);
    // effects bus
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    const send = c.createGain(); send.gain.value = 0.28; this.sfx.connect(send); send.connect(this.verbIn);
    // music bus: tone filter (opens with intensity) -> duck (dips when you pop) -> volume
    this.musTone = c.createBiquadFilter(); this.musTone.type = 'lowpass'; this.musTone.frequency.value = 1100; this.musTone.Q.value = 0.5;
    this.musDuck = c.createGain();
    this.mus = c.createGain(); this.mus.gain.value = this.musicOn ? this.musVol * 0.6 : 0;
    this.musTone.connect(this.musDuck); this.musDuck.connect(this.mus); this.mus.connect(this.master);
    const msend = c.createGain(); msend.gain.value = 0.4; this.musDuck.connect(msend); msend.connect(this.verbIn);
    // one second of noise, reused by every noisy sound
    const n = c.sampleRate, buf = c.createBuffer(1, n, n), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    this.startMusic();
  },
  impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < 60 ? i / 60 : 1);
    }
    return b;
  },
  setVolumes(sfx, mus, musicOn) {
    this.sfxVol = sfx; this.musVol = mus; this.musicOn = musicOn;
    if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.03);
    this.mus.gain.setTargetAtTime(musicOn ? mus * 0.6 : 0, this.ctx.currentTime, 0.25);
  },
  // bright maps play in a major key, dark ones in a minor key
  setMood(dark) { this.mood = dark ? 'night' : 'day'; },
  ok() { return this.ctx && this.ctx.state === 'running'; },
  note(n) { return 261.63 * Math.pow(2, n / 12); },

  // ----- voices -----
  out(dest, pan) {
    if (!pan || !this.ctx.createStereoPanner) return dest;
    const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(dest); return p;
  },
  env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  },
  osc(type, f, t, a, peak, d, dest, detune = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (detune) o.detune.value = detune;
    this.env(g, t, a, peak, d); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  },
  // kalimba-like mallet: a round fundamental plus a quick, slightly inharmonic overtone
  pluck(f, t, v, dest, pan = 0, len = 1) {
    const c = this.ctx, lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 6), t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.5), t + 0.4 * len);
    lp.connect(this.out(dest, pan));
    const d = clamp(1.1 - f / 2400, 0.25, 0.9) * len;
    this.osc('sine', f, t, 0.004, v, d, lp);
    this.osc('sine', f * 2.01, t, 0.002, v * 0.35, d * 0.35, lp);
    this.osc('triangle', f * 4.02, t, 0.001, v * 0.08, 0.06, lp);
  },
  // glassy FM bell
  bell(f, t, v, dest, pan = 0, len = 1.2) {
    const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.5;
    mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + len * 0.6);
    mod.connect(mg); mg.connect(car.frequency);
    this.env(g, t, 0.003, v, len);
    car.connect(g); g.connect(this.out(dest, pan));
    car.start(t); mod.start(t); car.stop(t + len + 0.1); mod.stop(t + len + 0.1);
  },
  // filtered noise with a sweeping filter: whooshes, brushes, hats
  hiss(t, d, v, f0, f1, type, q, dest, pan = 0) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + d);
    this.env(g, t, Math.min(0.02, d * 0.2), v, d);
    s.connect(f); f.connect(g); g.connect(this.out(dest, pan));
    s.start(t, Math.random() * 0.5); s.stop(t + d + 0.1);
  },
  // soft pitched thump (kick, bloops)
  thump(t, f0, f1, d, v, dest) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.7);
    this.env(g, t, 0.004, v, d); o.connect(g); g.connect(dest); o.start(t); o.stop(t + d + 0.05);
  },
  // the chord the music is on (or a pleasant default before it starts)
  tones(oct = 1) { const ch = this.chord ? this.chord.n : [0, 4, 7, 11]; return ch.map(n => n + 12 * oct); },

  // ----- game sounds -----
  capture(pct, combo) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005, tn = this.tones(1), up = Math.min(2, Math.floor((combo - 1) / 2));
    const steps = Math.min(6, 2 + Math.floor(pct / 1.5) + Math.min(2, combo - 1));
    for (let i = 0; i < steps; i++) {
      const k = i + up * 2, n = tn[k % tn.length] + 12 * Math.floor(k / tn.length);
      this.pluck(this.note(n), t + i * 0.055, 0.16 - i * 0.012, this.sfx, (i / Math.max(1, steps - 1) - 0.5) * 0.5);
    }
    if (pct > 1.2) { this.thump(t, 120, 48, 0.35, 0.22, this.sfx); this.bell(this.note(tn[0] + 12), t + steps * 0.055, 0.05, this.sfx, 0, 1.6); }
  },
  nibble() { // a few cells nipped off an edge: one soft, short note
    if (!this.ok()) return;
    const now = this.ctx.currentTime;
    if (now - (this._nib || 0) < 0.12) return; this._nib = now;
    this.pluck(this.note(this.tones(1)[0]), now + 0.005, 0.06, this.sfx, 0);
  },
  kill() { // you cut someone: a crisp snip and a bright two-note answer
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005, tn = this.tones(2);
    this.hiss(t, 0.09, 0.16, 6000, 2500, 'bandpass', 1.4, this.sfx);
    this.pluck(this.note(tn[0]), t + 0.03, 0.15, this.sfx, -0.15);
    this.pluck(this.note(tn[2] || tn[1]), t + 0.1, 0.14, this.sfx, 0.15);
    this.bell(this.note(tn[0] + 12), t + 0.1, 0.035, this.sfx, 0, 0.8);
  },
  death() { // you pop: a soft falling bloop, and the music sinks for a moment
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005;
    this.thump(t, 520, 90, 0.5, 0.2, this.sfx);
    this.thump(t + 0.02, 140, 40, 0.6, 0.22, this.sfx);
    this.hiss(t, 0.35, 0.08, 1800, 300, 'lowpass', 0.7, this.sfx);
    this.duck(0.3, 1.4);
  },
  distantPop(pan = 0) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005, f = 500 + Math.random() * 260;
    const p = this.out(this.sfx, pan * 0.8), g = this.ctx.createGain(); g.gain.value = 1; g.connect(p);
    this.thump(t, f, f * 0.45, 0.12, 0.045, g);
  },
  powerup() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005, tn = this.tones(2);
    tn.slice(0, 3).forEach((n, i) => this.bell(this.note(n), t + i * 0.06, 0.06, this.sfx, (i - 1) * 0.3, 0.9));
    this.hiss(t, 0.3, 0.035, 3000, 9000, 'highpass', 0.5, this.sfx);
  },
  ability(id) {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005;
    if (id === 'dash') { this.hiss(t, 0.32, 0.3, 400, 2600, 'bandpass', 1.2, this.sfx); this.thump(t, 90, 60, 0.25, 0.16, this.sfx); }
    else if (id === 'shield') { const tn = this.tones(1); tn.slice(0, 3).forEach((n, i) => this.bell(this.note(n), t + i * 0.02, 0.045, this.sfx, 0, 1.4)); }
    else if (id === 'bomb') { this.thump(t, 130, 38, 0.7, 0.32, this.sfx); this.hiss(t, 0.5, 0.14, 900, 120, 'lowpass', 0.8, this.sfx); }
    else { this.bell(this.note(this.tones(1)[0]), t, 0.08, this.sfx, 0, 1); this.hiss(t, 0.4, 0.05, 2000, 600, 'bandpass', 2, this.sfx); }
  },
  zap() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005;
    for (let i = 0; i < 4; i++) this.hiss(t + i * 0.035, 0.05, 0.07, 2500 + Math.random() * 2500, 1800, 'bandpass', 4, this.sfx, Math.random() - 0.5);
  },
  click() { // a small wooden tap
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.002, f = 1500 + Math.random() * 160;
    this.osc('sine', f, t, 0.002, 0.05, 0.04, this.sfx);
    this.osc('triangle', f / 2, t, 0.002, 0.04, 0.05, this.sfx);
  },
  tick() { if (this.ok()) this.osc('sine', 2100, this.ctx.currentTime + 0.002, 0.001, 0.03, 0.03, this.sfx); },
  coin() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.005;
    this.bell(this.note(28), t, 0.05, this.sfx, -0.1, 0.5); this.bell(this.note(35), t + 0.07, 0.05, this.sfx, 0.1, 0.7);
  },
  levelUp() {
    if (!this.ok()) return;
    const t = this.ctx.currentTime + 0.01;
    [0, 4, 7, 11, 14, 19].forEach((n, i) => this.pluck(this.note(n + 12), t + i * 0.07, 0.14, this.sfx, (i / 5 - 0.5) * 0.6));
    this.bell(this.note(31), t + 0.42, 0.06, this.sfx, 0, 1.8);
    this.hiss(t + 0.4, 0.8, 0.03, 4000, 12000, 'highpass', 0.5, this.sfx);
  },
  reveal(r) {
    if (!this.ok()) return;
    const n = RARITY_ORDER.indexOf(r), t = this.ctx.currentTime + 0.01, sc = [0, 2, 4, 7, 9, 12, 14, 16, 19];
    for (let i = 0; i <= n + 2; i++) this.pluck(this.note(sc[i] + 5), t + i * 0.08, 0.13, this.sfx, (i / (n + 2) - 0.5) * 0.6);
    if (n >= 3) { this.bell(this.note(sc[n + 2] + 17), t + (n + 3) * 0.08, 0.06, this.sfx, 0, 2); this.hiss(t + 0.3, 1, 0.035, 5000, 12000, 'highpass', 0.5, this.sfx); }
  },
  countdown(last) { if (this.ok()) this.pluck(this.note(last ? 24 : 12), this.ctx.currentTime + 0.005, 0.12, this.sfx); },
  duck(to, sec) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.musDuck.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.05); g.setTargetAtTime(1, t + sec, 0.6);
  },

  // ----- music -----
  // chords as semitones from middle C; the bass plays `r` a couple of octaves down
  PROGS: {
    day: [
      [{ n: [5, 9, 12, 16], r: 5 }, { n: [2, 5, 9, 12], r: 2 }, { n: [-2, 2, 5, 9], r: -2 }, { n: [0, 5, 7, 10], r: 0 }],
      [{ n: [-5, -2, 2, 5], r: -5 }, { n: [-2, 0, 4, 7], r: 0 }, { n: [-3, 0, 4, 5], r: 5 }, { n: [2, 5, 9, 12], r: 2 }],
    ],
    night: [
      [{ n: [-3, 0, 4, 7, 11], r: -3 }, { n: [-7, -3, 0, 4], r: -7 }, { n: [-10, -7, -3, 0], r: 2 }, { n: [-8, -5, -1, 2], r: -8 }],
      [{ n: [-7, -3, 0, 4], r: -7 }, { n: [-5, -1, 2, 7], r: -5 }, { n: [-3, 0, 4, 7], r: -3 }, { n: [-8, -4, -1, 2], r: -8 }],
    ],
  },
  startMusic() {
    if (this.timer) return;
    const bpm = 88, sd = 60 / bpm / 4; // sixteenth notes
    let next = this.ctx.currentTime + 0.15;
    this.timer = setInterval(() => {
      if (!this.ok()) { next = this.ctx ? this.ctx.currentTime + 0.1 : 0; return; }
      // ease toward the game's intensity so layers come and go smoothly
      this.iSmooth += (this.intensity - this.iSmooth) * 0.04;
      const I = this.iSmooth;
      this.musTone.frequency.setTargetAtTime(900 + 3400 * I * I, this.ctx.currentTime, 0.5);
      while (next < this.ctx.currentTime + 0.18) {
        const s = this.step++, beat = s % 16;
        if (beat === 0) {
          this.bar = Math.floor(s / 16);
          const set = this.PROGS[this.mood] || this.PROGS.day, prog = set[Math.floor(this.bar / 8) % set.length];
          this.chord = prog[this.bar % 4];
        }
        const swing = (beat % 4 === 2) ? sd * 0.16 : 0;
        this.musicStep(beat, next + swing, sd, I);
        next += sd;
      }
    }, 25);
  },
  musicStep(beat, t, sd, I) {
    const ch = this.chord, M = this.musTone, rnd = Math.random;
    if (!ch) return;
    let bass = ch.r - 24; while (this.note(bass) > 110) bass -= 12; while (this.note(bass) < 40) bass += 12;
    if (beat === 0) {
      // pad: two slightly detuned saws per tone under a slow swell
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + 900 * I; lp.Q.value = 0.3; lp.connect(M);
      for (const n of ch.n) for (const dt of [-7, 7]) this.osc('sawtooth', this.note(n), t, 0.6, 0.012, sd * 16 * 0.95, lp, dt);
      this.osc('sine', this.note(bass), t, 0.01, 0.2, sd * 5, M);
      this.osc('triangle', this.note(bass + 12), t, 0.01, 0.03, sd * 3, M);
    }
    if (beat === 6 && rnd() < 0.6) this.osc('sine', this.note(bass + 7), t, 0.01, 0.13, sd * 2, M);
    if (beat === 8) this.osc('sine', this.note(bass + (rnd() < 0.3 ? 12 : 0)), t, 0.01, 0.16, sd * 3.5, M);
    if (beat === 14 && rnd() < 0.4) this.osc('sine', this.note(bass + (rnd() < 0.5 ? 10 : 5)), t, 0.01, 0.1, sd * 1.5, M);
    // drums fade in with intensity: soft kick, brushed rim, light hats
    if (I > 0.22 && (beat === 0 || (beat === 10 && I > 0.55))) this.thump(t, 140, 46, 0.32, 0.26 * Math.min(1, I * 1.4), M);
    if (I > 0.3 && (beat === 4 || beat === 12)) this.hiss(t, 0.11, 0.05 * Math.min(1, I * 1.5), 1900, 1400, 'bandpass', 1.1, M);
    if (I > 0.45 && beat % 4 === 2) this.hiss(t, 0.035, 0.022 * I, 8000, 8000, 'highpass', 0.6, M, 0.25);
    if (I > 0.75 && beat % 4 === 0 && beat) this.hiss(t, 0.025, 0.012, 9000, 9000, 'highpass', 0.6, M, -0.25);
    // keys: a wandering melody on chord tones, sparse in the menu, busier in a tense moment
    const dens = 0.07 + 0.28 * I;
    if (beat % 2 === 0 && rnd() < dens) {
      const tn = this.tones(1).concat(this.tones(2));
      let k = clamp(this.lastMel + Math.round((rnd() - 0.5) * 3), 0, tn.length - 1);
      this.lastMel = k;
      this.pluck(this.note(tn[k]), t, 0.05 + 0.03 * I, M, (rnd() - 0.5) * 0.6, 0.9);
    }
  },
};
