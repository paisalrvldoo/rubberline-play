// Procedural WebAudio sound engine: strictly engine harmonics + tyre scrub only (per brief.md).

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
  }

  unlock() {
    if (this.started || this.muted) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);

      // Engine twin-oscillator synth
      this.engOsc1 = this.ctx.createOscillator();
      this.engOsc2 = this.ctx.createOscillator();
      this.engOsc1.type = 'sawtooth';
      this.engOsc2.type = 'triangle';
      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 340;
      this.engGain = this.ctx.createGain();
      this.engGain.gain.value = 0.001;

      this.engOsc1.connect(this.engFilter);
      this.engOsc2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.master);
      this.engOsc1.start();
      this.engOsc2.start();

      // Tyre scrub bandpass-filtered noise buffer
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0;
      for (let i = 0; i < bufSize; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.96 * b0 + w * 0.08;
        b1 = 0.85 * b1 + w * 0.25;
        data[i] = b0 + b1;
      }
      this.scrubSrc = this.ctx.createBufferSource();
      this.scrubSrc.buffer = noiseBuf;
      this.scrubSrc.loop = true;

      this.scrubFilter = this.ctx.createBiquadFilter();
      this.scrubFilter.type = 'bandpass';
      this.scrubFilter.frequency.value = 1150;
      this.scrubFilter.Q.value = 3.2;

      this.scrubGain = this.ctx.createGain();
      this.scrubGain.gain.value = 0.0001;

      this.scrubSrc.connect(this.scrubFilter);
      this.scrubFilter.connect(this.scrubGain);
      this.scrubGain.connect(this.master);
      this.scrubSrc.start();

      this.started = true;
    } catch {
      this.started = false;
    }
  }

  update(heroCar, active) {
    if (!this.started || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (!active || !heroCar) {
      this.engGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.scrubGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    const speedRatio = Math.min(1.0, heroCar.speed / Math.max(1, heroCar.spec.topSpeed));
    // Simulated 5-speed gearbox harmonic pitch sweep
    const gearPos = (speedRatio * 4.2) % 1;
    const baseFreq = 62 + speedRatio * 130 + gearPos * 55 + heroCar.throttle * 18;
    this.engOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engOsc2.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.04);
    this.engFilter.frequency.setTargetAtTime(260 + speedRatio * 900 + heroCar.throttle * 340, now, 0.05);
    this.engGain.gain.setTargetAtTime(0.18 + heroCar.throttle * 0.20, now, 0.05);

    // Tyre scrub + marble chatter modulation
    const marbleRattle = heroCar.underMarbles > 0.2 && heroCar.speed > 12 ? 0.22 * heroCar.underMarbles : 0;
    const scrubLvl = Math.min(0.65, heroCar.scrub * 0.55 + marbleRattle);
    const scrubFreq = heroCar.underMarbles > 0.25 ? 780 : 1280 + heroCar.scrub * 420;
    this.scrubFilter.frequency.setTargetAtTime(scrubFreq, now, 0.04);
    this.scrubGain.gain.setTargetAtTime(scrubLvl, now, 0.04);
  }
}
