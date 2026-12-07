// audio.js — every sound is synthesized live with WebAudio oscillators.
// No audio files, no network, nothing to download: the game is silent until
// the player first interacts, then the synth wakes up.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.thrustNodes = null;
  }

  /** Create the audio context on first user gesture. Safe to call often. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopThrust();
    return this.muted;
  }

  /** A short tone: frequency slides from `from` to `to` over `seconds`. */
  tone(from, to, seconds, type, gainValue, delay = 0) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), now + seconds);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.05);
  }

  click() { this.tone(660, 520, 0.07, 'triangle', 0.12); }
  scanTick(progress) { this.tone(880 + progress * 700, 880 + progress * 700, 0.05, 'sine', 0.06); }
  scanDone() {
    this.tone(523, 523, 0.12, 'sine', 0.14);
    this.tone(784, 784, 0.18, 'sine', 0.14, 0.1);
  }
  pickup() { this.tone(740, 1180, 0.12, 'triangle', 0.12); }
  relic() {
    this.tone(392, 392, 0.2, 'sine', 0.14);
    this.tone(523, 523, 0.2, 'sine', 0.14, 0.14);
    this.tone(659, 659, 0.34, 'sine', 0.14, 0.28);
  }
  pulse() { this.tone(220, 90, 0.16, 'square', 0.08); }
  breakRock() { this.tone(160, 40, 0.22, 'sawtooth', 0.1); }
  jump() {
    this.tone(180, 1400, 0.5, 'sine', 0.12);
    this.tone(90, 700, 0.5, 'triangle', 0.08, 0.05);
  }
  dock() {
    this.tone(330, 330, 0.12, 'sine', 0.12);
    this.tone(440, 440, 0.2, 'sine', 0.12, 0.1);
  }
  alarm() { this.tone(520, 380, 0.3, 'square', 0.07); }
  thud() { this.tone(120, 55, 0.18, 'sine', 0.16); }
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.3, 'sine', 0.13, i * 0.16));
  }

  /** A soft looping rumble while the main engine burns. */
  startThrust() {
    if (!this.ctx || this.muted || this.thrustNodes) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, this.ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.05, this.ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    this.thrustNodes = { osc, gain };
  }

  stopThrust() {
    if (!this.thrustNodes || !this.ctx) return;
    const { osc, gain } = this.thrustNodes;
    this.thrustNodes = null;
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.08);
    osc.stop(this.ctx.currentTime + 0.12);
  }
}
