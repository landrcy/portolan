// PORTOLAN — Procedural Maritime Web Audio Synthesizer
// Inharmonic bronze ship bell, distance-delayed lighthouse echo, dynamic wind/wake bed,
// canvas sail-luff flutter, and warm plucked lute chords.

export class MaritimeAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.windGain = null;
    this.windFilter = null;
    this.wakeGain = null;
    this.muted = false;
    this.lastLuff = 0;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);
      this._buildNoise();
      this._startAmbientSea();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildNoise() {
    const sr = this.ctx.sampleRate;
    const len = sr * 3;
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    // Warm pink-ish noise (Paul Kellet approximation)
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.14) * 0.55));
    }
    this.noiseBuf = buf;
  }

  _startAmbientSea() {
    if (!this.ctx || !this.noiseBuf) return;
    // Wind in rigging bed
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuf;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 2.4;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.03;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();

    // Bow wake wash bed
    const wakeSrc = this.ctx.createBufferSource();
    wakeSrc.buffer = this.noiseBuf;
    wakeSrc.loop = true;
    const wakeFilter = this.ctx.createBiquadFilter();
    wakeFilter.type = 'lowpass';
    wakeFilter.frequency.value = 620;
    this.wakeGain = this.ctx.createGain();
    this.wakeGain.gain.value = 0.01;
    wakeSrc.connect(wakeFilter);
    wakeFilter.connect(this.wakeGain);
    this.wakeGain.connect(this.master);
    wakeSrc.start(0, 1.1);
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.04);
    }
  }

  updateSeaMotion(speedNorm, inIrons, squallStrength = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (this.windFilter && this.windGain) {
      const targetFreq = 260 + speedNorm * 420 + squallStrength * 260;
      const targetGain = 0.028 + speedNorm * 0.06 + squallStrength * 0.05;
      this.windFilter.frequency.setTargetAtTime(targetFreq, t, 0.12);
      this.windGain.gain.setTargetAtTime(targetGain, t, 0.12);
    }
    if (this.wakeGain) {
      this.wakeGain.gain.setTargetAtTime(0.008 + speedNorm * 0.085, t, 0.1);
    }
    if (inIrons && performance.now() - this.lastLuff > 260) {
      this.lastLuff = performance.now();
      this.playSailLuff();
    }
  }

  // Soft canvas flap when pointed into the wind ("in irons")
  playSailLuff() {
    if (this.muted || !this.ctx || !this.noiseBuf || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 180 + Math.random() * 90;
    lp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start(t, Math.random() * 1.5, 0.16);
  }

  // Authentic inharmonic ship's brass bell (hum, prime, tierce, quint, nominal partials)
  playBrassBell(baseHz = 523.25, volume = 0.18, delaySec = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delaySec;
    const partials = [
      { ratio: 0.5, amp: 0.42, dec: 1.9 },
      { ratio: 1.0, amp: 0.85, dec: 1.45 },
      { ratio: 1.188, amp: 0.52, dec: 1.15 },
      { ratio: 1.504, amp: 0.34, dec: 0.85 },
      { ratio: 2.0, amp: 0.45, dec: 0.72 },
      { ratio: 2.756, amp: 0.18, dec: 0.42 },
    ];
    for (const p of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz * p.ratio, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(volume * p.amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, t + p.dec);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + p.dec + 0.05);
    }
  }

  // Distant lighthouse harmonic answer after ringing the sounding bell
  playEchoReply(distNorm) {
    const delay = 0.22 + Math.min(0.85, distNorm * 0.7);
    const vol = Math.max(0.04, 0.12 * (1 - distNorm * 0.55));
    this.playBrassBell(783.99, vol, delay); // G5 harmonic answer
  }

  // Warm plucked Renaissance lute / harpsichord chord on beacon ignition or voyage complete
  playLuteChord(triumph = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    // D Dorian / Renaissance cadence
    const notes = triumph
      ? [293.66, 369.99, 440.0, 587.33, 739.99, 880.0]
      : [293.66, 440.0, 523.25, 659.25];
    notes.forEach((freq, i) => {
      const st = t + i * (triumph ? 0.075 : 0.06);
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);

      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(2400, st);
      filt.frequency.exponentialRampToValueAtTime(480, st + 0.75);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.12, st + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, st + (triumph ? 1.15 : 0.7));

      osc.connect(filt);
      filt.connect(g);
      g.connect(this.master);
      osc.start(st);
      osc.stop(st + 1.25);
    });
  }

  // Timber hull scrape on shoal / reef impact
  playHullBump() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.28);
  }
}
