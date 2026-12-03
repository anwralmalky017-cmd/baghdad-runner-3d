// Sound effects and music, made with WebAudio oscillators and noise. No audio files.
// The AudioContext is created on the first tap, because browsers block sound before that.

const CHORDS = [
  [220.0, 261.6, 329.6],
  [174.6, 220.0, 261.6],
  [196.0, 246.9, 293.7],
  [164.8, 196.0, 246.9],
];

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuf = null;
    this.musicOn = false;
    this.timer = null;
    this.nextTime = 0;
    this.step = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
      } catch (e) {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
  }

  tone(freq, dur, when = 0, type = 'square', vol = 0.18, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  noise(dur, when = 0, vol = 0.25, freq = 1200) {
    if (!this.ctx) return;
    if (!this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t0, Math.random() * 0.3);
    src.stop(t0 + dur + 0.02);
  }

  sfx(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'coin':
        this.tone(988, 0.07, 0, 'square', 0.12);
        this.tone(1480, 0.1, 0.05, 'square', 0.1);
        break;
      case 'gem':
        [660, 880, 1320].forEach((f, i) => this.tone(f, 0.12, i * 0.05, 'triangle', 0.18));
        break;
      case 'power':
        this.tone(330, 0.35, 0, 'sawtooth', 0.12, 990);
        break;
      case 'jump':
        this.tone(300, 0.22, 0, 'triangle', 0.22, 620);
        break;
      case 'roll':
        this.noise(0.25, 0, 0.18, 700);
        break;
      case 'land':
        this.noise(0.12, 0, 0.22, 300);
        break;
      case 'lane':
        this.tone(520, 0.05, 0, 'triangle', 0.08);
        break;
      case 'launch':
        this.tone(200, 0.4, 0, 'sawtooth', 0.14, 900);
        break;
      case 'hit':
        this.noise(0.3, 0, 0.35, 500);
        this.tone(180, 0.3, 0, 'sawtooth', 0.2, 60);
        break;
      case 'shield':
        this.tone(1200, 0.25, 0, 'sine', 0.2, 300);
        this.noise(0.2, 0, 0.2, 2500);
        break;
      case 'caught':
        this.tone(440, 0.6, 0, 'sawtooth', 0.22, 110);
        this.tone(330, 0.7, 0.2, 'square', 0.12, 80);
        break;
      case 'revive':
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.16, i * 0.07, 'triangle', 0.2));
        break;
      case 'click':
        this.tone(640, 0.05, 0, 'triangle', 0.1);
        break;
      default:
        break;
    }
  }

  // Simple looping music: a bass line and an arpeggio, scheduled a little ahead of time.
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = setInterval(() => this.schedule(), 80);
  }

  stopMusic() {
    this.musicOn = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  schedule() {
    if (!this.ctx || !this.musicOn) return;
    const beat = 60 / 128 / 2; // eighth notes at 128 BPM
    const ahead = this.ctx.currentTime + 0.25;
    while (this.nextTime < ahead) {
      const bar = Math.floor(this.step / 8) % CHORDS.length;
      const pos = this.step % 8;
      const chord = CHORDS[bar];
      const when = this.nextTime - this.ctx.currentTime;
      if (pos === 0) this.tone(chord[0] / 2, beat * 3.8, when, 'triangle', 0.16);
      if (pos === 4) this.tone(chord[0] / 2, beat * 3.8, when, 'triangle', 0.12);
      const arp = chord[(this.step) % 3];
      this.tone(arp * 2, beat * 0.9, when, 'square', 0.03);
      this.nextTime += beat;
      this.step++;
    }
  }
}
