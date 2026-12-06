/**
 * Procedural Web Audio Synthesizer for visceral anime combat & Sovereign Domination SFX.
 * Zero external audio assets needed — works instantaneously offline.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  _ready() {
    return this.ctx && !this.muted && this.ctx.state === 'running';
  }

  playPossess() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.32);
    subGain.gain.setValueAtTime(0.65, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    sub.connect(subGain).connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.38);

    const freqs = [523.25, 783.99, 1046.5, 1318.5];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f * 0.92, now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(f, now + idx * 0.025 + 0.08);
      g.gain.setValueAtTime(0.001, now + idx * 0.025);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.025 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + idx * 0.025);
      osc.stop(now + 0.58);
    });
  }

  playSlash(charId, comboStep = 0) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.14);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = charId === 'jk' ? 1900 : charId === 'maid' ? 2600 : 1400;
    filter.frequency.setValueAtTime(baseFreq * (1 + comboStep * 0.18), now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.13);
    filter.Q.value = 2.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(now);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = charId === 'nurse' ? 'sine' : 'sawtooth';
    const pitch = charId === 'jk' ? 920 + comboStep * 140 : charId === 'maid' ? 1320 + comboStep * 160 : 720 + comboStep * 110;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.35, now + 0.11);
    og.gain.setValueAtTime(0.11, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(og).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playHit(comboCount = 1) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const punch = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(210, now);
    punch.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    pg.gain.setValueAtTime(0.32, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    punch.connect(pg).connect(this.masterGain);
    punch.start(now);
    punch.stop(now + 0.1);

    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    const note = scale[Math.min(scale.length - 1, Math.floor(comboCount / 3))];
    const chime = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(note, now);
    cg.gain.setValueAtTime(0.09, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    chime.connect(cg).connect(this.masterGain);
    chime.start(now);
    chime.stop(now + 0.15);
  }

  playSlowMo(entering = true) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(entering ? 520 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 110 : 480, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  playDecree() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 440.0, 587.33, 739.99, 880.0];
    notes.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.03);
      g.gain.setValueAtTime(0.001, now + i * 0.03);
      g.gain.linearRampToValueAtTime(0.12, now + i * 0.03 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.75);
    });
  }

  playDetonate() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;

    const boom = this.ctx.createOscillator();
    const bg = this.ctx.createGain();
    boom.type = 'sawtooth';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.48);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.45);

    bg.gain.setValueAtTime(0.55, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    boom.connect(lp).connect(bg).connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.52);

    const ping = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1760, now);
    ping.frequency.exponentialRampToValueAtTime(660, now + 0.28);
    pg.gain.setValueAtTime(0.18, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    ping.connect(pg).connect(this.masterGain);
    ping.start(now);
    ping.stop(now + 0.32);
  }

  playHypnoPulse() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [392.0, 587.33, 783.99].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + 0.45);
      g.gain.setValueAtTime(0.001, now + i * 0.04);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.04 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + i * 0.04);
      osc.stop(now + 0.55);
    });
  }

  playTendrilCoil() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.36);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.36);

    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(lp).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playZombieInfect() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [130.8, 155.56, 196.0].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f * 1.15, now + i * 0.03);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.55);
      g.gain.setValueAtTime(0.16, now + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.6);
    });
  }

  playParasiteLatch() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.28);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }
}
