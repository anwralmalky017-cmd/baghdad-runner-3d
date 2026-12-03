// Sound effects and music, all made with WebAudio: oscillators, filtered noise and a small step
// sequencer in Iraqi maqams. No audio files and no recorded songs.
// The AudioContext is created on the first tap, because browsers block sound before that.

const LOOP = 24; // steps per loop: two phrases of 12 eighth notes

// Scales are seven steps above the tonic, in semitones (1.5 is a quarter-tone flat).
// Each maqam has two short melodic phrases (degrees, -1 is a rest) that make one loop.
const MAQAMS = {
  bayati: {
    tonic: 146.8, scale: [0, 1.5, 3, 5, 7, 8, 10],
    a: [0, -1, 1, 2, 1, -1, 0, -1, 2, 3, 4, 3],
    b: [4, 3, 2, -1, 1, 2, 3, -1, 2, 1, 0, -1],
  },
  rast: {
    tonic: 130.8, scale: [0, 2, 3.5, 5, 7, 9, 10.5],
    a: [0, 2, 4, -1, 2, 1, 0, -1, 4, 5, 4, 2],
    b: [5, 4, 3, -1, 2, 4, 5, -1, 4, 2, 1, 0],
  },
  hijaz: {
    tonic: 155.6, scale: [0, 1, 4, 5, 7, 8, 10],
    a: [0, 1, 2, -1, 1, 0, -1, 3, 2, 1, 0, -1],
    b: [2, 4, 3, 2, -1, 1, 0, -1, 3, 2, 1, 0],
  },
  saba: {
    tonic: 207.7, scale: [0, 2, 3, 4, 6, 7, 9],
    a: [0, 2, 1, 0, -1, 2, 3, 2, -1, 4, 3, 2],
    b: [1, 0, -1, 2, 4, 3, 2, -1, 1, 0, -1, 0],
  },
};
for (const m of Object.values(MAQAMS)) m.line = m.a.concat(m.b);

// 1 = dum (low drum), 2 = tak (rim). Patterns divide LOOP so they line up with the melody.
const RHYTHMS = {
  maqsum: [1, 0, 2, 2, 1, 0, 2, 0],
  sixeight: [1, 0, 2, 1, 0, 2],
  light: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

function noteFreq(tonic, scale, deg) {
  const oct = Math.floor(deg / 7);
  const idx = deg - oct * 7;
  return tonic * Math.pow(2, (scale[idx] + 12 * oct) / 12);
}

// Music configs. World music uses the stage maqam and tempo; the tempo rises with the run speed.
export function worldMusic(index, maqamName, bpm) {
  const maqam = MAQAMS[maqamName] || MAQAMS.bayati;
  return {
    key: 'world-' + index, kind: 'world', maqam, tonic: maqam.tonic, bpm,
    rhythm: index % 2 === 0 ? 'maqsum' : 'sixeight',
  };
}

export const MENU_MUSIC = {
  key: 'menu', kind: 'menu', maqam: MAQAMS.bayati, tonic: 196, bpm: 76, rhythm: 'light',
};

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.limiter = null;
    this.noiseBuf = null;
    this.muted = false;
    this.volume = 0.8;
    this.musicOn = true;
    this.paused = false;
    this.cur = null;      // the music config that is playing (or held)
    this.timer = null;
    this.nextTime = 0;
    this.step = 0;
    this.speed = 11;      // run speed from the sim, drives the tempo
    this.clock = null;    // set only by the offline test
  }

  // Builds the audio graph on a context. Used by unlock() and by the offline test.
  attach(ctx) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 2;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    const master = ctx.createGain();
    master.connect(limiter);
    const musicBus = ctx.createGain();
    musicBus.connect(master);
    this.limiter = limiter;
    this.master = master;
    this.musicBus = musicBus;
    this.ctx = ctx;
    this.applyGains();
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.attach(new AC());
      } catch (e) {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.startTimer();
  }

  // Current time on the audio clock. The offline test sets `clock` to drive time by hand.
  now() {
    if (this.clock != null) return this.clock;
    return this.ctx ? this.ctx.currentTime : 0;
  }

  applyGains() {
    if (!this.master) return;
    const t = this.now();
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.7, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.musicOn && !this.paused ? 0.6 : 0, t, 0.05);
  }

  setMuted(m) {
    this.muted = !!m;
    this.applyGains();
  }

  setVolume(v) {
    this.volume = clamp01(Number(v) || 0);
    this.applyGains();
  }

  setMusicOn(on) {
    this.musicOn = !!on;
    this.applyGains();
  }

  setSpeed(s) {
    this.speed = Number(s) || 11;
  }

  // ---------- voices (all times are absolute AudioContext times) ----------
  tone(freq, dur, at, type = 'square', vol = 0.18, slideTo = null, dest = null) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g);
    g.connect(dest || this.master);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  noise(dur, at, vol = 0.25, freq = 1200, dest = null) {
    if (!this.ctx) return;
    if (!this.noiseBuf) {
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.master);
    src.start(at, Math.random() * 0.3);
    src.stop(at + dur + 0.02);
  }

  // Plucked oud-like string: a triangle body, a quiet octave ring and a closing low-pass.
  pluck(freq, dur, at, vol) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.value = freq;
    const ring = ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.value = freq * 2;
    const ringG = ctx.createGain();
    ringG.gain.value = 0.25;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(Math.min(freq * 8, 6000), at);
    f.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.2, 150), at + dur * 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    body.connect(f);
    ring.connect(ringG);
    ringG.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    body.start(at);
    ring.start(at);
    body.stop(at + dur + 0.03);
    ring.stop(at + dur + 0.03);
  }

  drone(freq, dur, at, vol) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.3);
    g.gain.setValueAtTime(vol, at + dur - 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(f);
    f.connect(g);
    g.connect(this.musicBus);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  dum(at, vol) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, at);
    o.frequency.exponentialRampToValueAtTime(45, at + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
    o.connect(g);
    g.connect(this.musicBus);
    o.start(at);
    o.stop(at + 0.28);
  }

  tak(at, vol) {
    this.noise(0.07, at, vol, 2200, this.musicBus);
  }

  // ---------- sound effects ----------
  sfx(name, at = this.now()) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'coin':
        this.tone(988, 0.07, at, 'square', 0.12);
        this.tone(1480, 0.1, at + 0.05, 'square', 0.1);
        break;
      case 'gem':
        [660, 880, 1320].forEach((f, i) => this.tone(f, 0.12, at + i * 0.05, 'triangle', 0.18));
        break;
      case 'power':
        this.tone(330, 0.35, at, 'sawtooth', 0.12, 990);
        break;
      case 'jump':
        this.tone(300, 0.22, at, 'triangle', 0.22, 620);
        break;
      case 'roll':
        this.noise(0.25, at, 0.18, 700);
        break;
      case 'land':
        this.noise(0.12, at, 0.22, 300);
        break;
      case 'lane':
        this.tone(520, 0.05, at, 'triangle', 0.08);
        break;
      case 'launch':
        this.tone(200, 0.4, at, 'sawtooth', 0.14, 900);
        break;
      case 'hit':
      case 'crash':
        this.noise(0.3, at, 0.35, 500);
        this.tone(180, 0.3, at, 'sawtooth', 0.2, 60);
        break;
      case 'shield':
        this.tone(1200, 0.25, at, 'sine', 0.2, 300);
        this.noise(0.2, at, 0.2, 2500);
        break;
      case 'caught':
        this.tone(440, 0.6, at, 'sawtooth', 0.22, 110);
        this.tone(330, 0.7, at + 0.2, 'square', 0.12, 80);
        break;
      case 'revive':
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.16, at + i * 0.07, 'triangle', 0.2));
        break;
      case 'click':
        this.tone(640, 0.05, at, 'triangle', 0.1);
        break;
      default:
        break;
    }
  }

  // ---------- music ----------
  // Asks for a music config. Same key means keep playing; a new key restarts the loop.
  play(cfg) {
    if (this.cur && this.cur.key === cfg.key) {
      this.startTimer();
      return;
    }
    this.cur = cfg;
    this.step = 0;
    this.nextTime = this.now() + 0.05;
    this.startTimer();
  }

  startTimer() {
    if (this.timer || !this.ctx || !this.cur || this.paused) return;
    this.timer = setInterval(() => this.pump(this.now()), 60);
    this.pump(this.now());
  }

  pauseMusic() {
    if (this.paused) return;
    this.paused = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.applyGains();
  }

  resumeMusic() {
    if (!this.paused) return;
    this.paused = false;
    this.nextTime = this.now() + 0.05;
    this.applyGains();
    this.startTimer();
  }

  stopMusic() {
    this.cur = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  // Schedules notes up to 0.3 s ahead of `now`. Called by a timer, or directly by the offline test.
  pump(now) {
    if (!this.ctx || !this.cur || this.paused) return;
    if (this.nextTime < now) this.nextTime = now + 0.02;
    const c = this.cur;
    const boost = c.kind === 'world' ? clamp01((this.speed - 11) / 19) : 0;
    const eighth = 30 / (c.bpm * (1 + 0.16 * boost));
    let guard = 0;
    while (this.nextTime < now + 0.3 && guard++ < 64) {
      this.stepAt(this.nextTime, eighth, c);
      this.nextTime += eighth;
      this.step++;
    }
  }

  stepAt(t, eighth, c) {
    const pos = this.step % LOOP;
    const menu = c.kind === 'menu';
    const deg = c.maqam.line[pos];
    if (deg >= 0) {
      this.pluck(noteFreq(c.tonic, c.maqam.scale, deg), eighth * 1.6, t, menu ? 0.06 : 0.09);
    }
    if (pos % 12 === 0) this.drone(c.tonic / 2, eighth * 12 * 0.98, t, menu ? 0.035 : 0.045);
    const pat = RHYTHMS[c.rhythm];
    const hit = pat[this.step % pat.length];
    if (hit === 1) this.dum(t, menu ? 0.12 : 0.2);
    else if (hit === 2) this.tak(t, 0.07);
  }

  // Short descending phrase for game over. It plays once and does not loop.
  jingle() {
    if (!this.ctx) return;
    this.stopMusic();
    this.paused = false;
    this.applyGains();
    const t0 = this.now() + 0.05;
    const scale = MAQAMS.hijaz.scale;
    [4, 3, 2, 1, 0].forEach((d, i) => {
      this.pluck(noteFreq(146.8, scale, d), i < 4 ? 0.34 : 1.3, t0 + i * 0.3, 0.12);
    });
    this.drone(73.4, 1.9, t0, 0.04);
  }
}
