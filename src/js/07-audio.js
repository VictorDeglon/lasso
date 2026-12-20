// ---------- synthesized sound effects and a small generative soundtrack (WebAudio, no files) ----------
const Sound = {
  ctx: null, master: null, sfx: null, mus: null, sfxVol: 0.8, musVol: 0.45, musicOn: true, timer: null, step: 0, intensity: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(this.ctx.destination);
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    this.sfx = this.ctx.createGain(); this.sfx.gain.value = this.sfxVol; this.sfx.connect(this.master);
    this.mus = this.ctx.createGain(); this.mus.gain.value = this.musicOn ? this.musVol * 0.5 : 0; this.mus.connect(this.master);
    this.startMusic();
  },
  setVolumes(sfx, mus, musicOn) {
    this.sfxVol = sfx; this.musVol = mus; this.musicOn = musicOn;
    if (!this.ctx) return;
    this.sfx.gain.value = sfx;
    this.mus.gain.setTargetAtTime(musicOn ? mus * 0.5 : 0, this.ctx.currentTime, 0.2);
  },
  tone(f, d, type = 'sine', v = 0.3, slide = 0, delay = 0, dest) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + d + 0.05);
  },
  noise(d, v = 0.2, freq = 2000, type = 'bandpass', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, n = Math.floor(this.ctx.sampleRate * d);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = buf; f.type = type; f.frequency.value = freq; g.gain.value = v;
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t);
  },
  scale: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24],
  note(n) { return 261.63 * Math.pow(2, n / 12); },
  capture(pct, combo) {
    const base = clamp(Math.round(4 - pct), -5, 4);
    const steps = Math.min(6, 2 + Math.floor(combo / 2));
    for (let i = 0; i < steps; i++) this.tone(this.note(base + this.scale[Math.min(this.scale.length - 1, i + Math.min(4, combo - 1))]), 0.16, 'triangle', 0.22, 0, i * 0.045);
    if (pct > 1.5) this.tone(this.note(base - 12), 0.4, 'sine', 0.3, 0, 0);
  },
  kill() { this.noise(0.18, 0.3, 5200, 'highpass'); this.tone(1400, 0.22, 'sawtooth', 0.12, 300); this.tone(this.note(7), 0.2, 'square', 0.08, 0, 0.08); },
  death() { this.tone(220, 0.6, 'sawtooth', 0.22, 50); this.noise(0.35, 0.35, 400, 'lowpass'); this.tone(110, 0.7, 'sine', 0.35, 40, 0.05); },
  distantPop() { this.tone(520 + Math.random() * 200, 0.08, 'sine', 0.05, 200); },
  powerup() { [0, 4, 7, 12, 16].forEach((n, i) => this.tone(this.note(n + 12), 0.12, 'square', 0.07, 0, i * 0.04)); },
  ability(id) {
    if (id === 'dash') { this.noise(0.25, 0.25, 900, 'bandpass'); this.tone(300, 0.2, 'sine', 0.15, 900); }
    else if (id === 'shield') this.tone(660, 0.35, 'triangle', 0.18, 990);
    else if (id === 'bomb') { this.noise(0.3, 0.4, 300, 'lowpass'); this.tone(160, 0.3, 'sine', 0.35, 60); }
    else this.tone(900, 0.4, 'sine', 0.2, 200);
  },
  zap() { for (let i = 0; i < 5; i++) this.noise(0.04, 0.25, 3000 + Math.random() * 3000, 'bandpass', i * 0.03); },
  click() { this.tone(720, 0.05, 'triangle', 0.12); },
  tick() { this.tone(1200, 0.03, 'sine', 0.06); },
  coin() { this.tone(1318, 0.08, 'square', 0.08); this.tone(1760, 0.18, 'square', 0.08, 0, 0.07); },
  levelUp() { [0, 4, 7, 12, 7, 12, 16, 19].forEach((n, i) => this.tone(this.note(n), 0.22, 'triangle', 0.2, 0, i * 0.08)); },
  reveal(r) { const n = RARITY_ORDER.indexOf(r); for (let i = 0; i <= n + 2; i++) this.tone(this.note(this.scale[i] + 5), 0.25, 'triangle', 0.18, 0, i * 0.07); if (n >= 3) this.noise(0.6, 0.15, 6000, 'highpass', 0.3); },
  countdown(last) { this.tone(last ? 1046 : 523, last ? 0.35 : 0.12, 'square', 0.1); },
  // tiny generative loop: bass + chord stabs + arpeggio, more layers as intensity rises
  startMusic() {
    if (this.timer) return;
    const bpm = 104, stepDur = 60 / bpm / 4;
    let next = this.ctx.currentTime + 0.1;
    const prog = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
    this.timer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      while (next < this.ctx.currentTime + 0.2) {
        const s = this.step++, bar = Math.floor(s / 16) % 4, chord = prog[bar], beat = s % 16;
        const delay = next - this.ctx.currentTime;
        if (beat % 4 === 0) this.tone(this.note(chord[0] - 24), stepDur * 3.5, 'triangle', 0.22, 0, delay, this.mus);
        if (beat === 4 || beat === 12) for (const n of chord) this.tone(this.note(n), stepDur * 2, 'sine', 0.05, 0, delay, this.mus);
        if (this.intensity > 0.3 && beat % 2 === 0) this.tone(this.note(chord[(beat / 2) % 3] + 12 + (beat >= 8 ? 12 : 0)), stepDur * 0.9, 'square', 0.025 * this.intensity, 0, delay, this.mus);
        if (this.intensity > 0.6 && (beat === 0 || beat === 8)) this.noiseTo(this.mus, 0.05, 0.12, 120, delay);
        if (this.intensity > 0.6 && (beat === 4 || beat === 12)) this.noiseTo(this.mus, 0.04, 0.06, 6000, delay);
        next += stepDur;
      }
    }, 50);
  },
  noiseTo(dest, d, v, freq, delay) {
    const t = this.ctx.currentTime + delay, n = Math.floor(this.ctx.sampleRate * d);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = buf; f.type = freq < 500 ? 'lowpass' : 'highpass'; f.frequency.value = freq; g.gain.value = v;
    s.connect(f); f.connect(g); g.connect(dest); s.start(t);
  },
};
