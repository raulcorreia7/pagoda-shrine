/* Procedural WebAudio soundscape — no audio assets.
   Beds: wind, stream, night crickets, distant bonshō, water drips.
   One-shots: fūrin bell, door creak, koto pluck, jewel shimmer. */
export const A = {
  ctx: null, master: null, muted: false, night: false,

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.startBeds();
      this.scheduleBonsho();
      this.scheduleCrickets();
      this.scheduleDrip();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime + 0.15);
    return this.muted;
  },
  setNight(b) { this.night = b; },

  noiseBuffer() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  },

  startBeds() {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    // wind: low-passed noise with a slow swell
    const windFilter = c.createBiquadFilter();
    windFilter.type = 'lowpass'; windFilter.frequency.value = 240;
    const windGain = c.createGain(); windGain.gain.value = 0.026;
    const windLfo = c.createOscillator(); windLfo.frequency.value = 0.07;
    const windLfoAmt = c.createGain(); windLfoAmt.gain.value = 0.014;
    windLfo.connect(windLfoAmt).connect(windGain.gain);
    src.connect(windFilter).connect(windGain).connect(this.master);
    src.start(t); windLfo.start(t);
    // stream: band-passed noise, brighter and faster shimmer
    const src2 = c.createBufferSource();
    src2.buffer = this.noiseBuffer();
    src2.loop = true;
    const streamFilter = c.createBiquadFilter();
    streamFilter.type = 'bandpass'; streamFilter.frequency.value = 1400; streamFilter.Q.value = 0.8;
    const streamGain = c.createGain(); streamGain.gain.value = 0.013;
    const streamLfo = c.createOscillator(); streamLfo.frequency.value = 0.35;
    const streamLfoAmt = c.createGain(); streamLfoAmt.gain.value = 0.005;
    streamLfo.connect(streamLfoAmt).connect(streamGain.gain);
    src2.connect(streamFilter).connect(streamGain).connect(this.master);
    src2.start(t + 0.1); streamLfo.start(t + 0.1);
  },

  scheduleBonsho() {
    const next = () => {
      if (this.ctx && !this.muted) this.bonsho();
      setTimeout(next, 34000 + Math.random() * 26000);
    };
    setTimeout(next, 9000);
  },
  bonsho() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 700;
    lp.connect(this.master);
    const base = 82;
    const parts = [[1, 0.5, 7.5], [2.0, 0.24, 6.0], [2.98, 0.11, 4.5], [4.2, 0.05, 3.0], [5.43, 0.028, 2.2]];
    for (const [mul, g0, dur] of parts) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.value = base * mul * (1 + (Math.random() - 0.5) * 0.006);
      g.gain.setValueAtTime(g0, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(lp);
      o.start(t); o.stop(t + dur + 0.1);
    }
  },

  scheduleCrickets() {
    const next = () => {
      if (this.ctx && !this.muted && this.night) this.cricket();
      setTimeout(next, 1200 + Math.random() * 1600);
    };
    setTimeout(next, 4000);
  },
  cricket() {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sine'; o.frequency.value = 4300 + Math.random() * 300;
    const g = c.createGain(); g.gain.value = 0;
    o.connect(g).connect(this.master);
    for (let p = 0; p < 3; p++) {
      const pt = t + p * 0.11;
      g.gain.setValueAtTime(0.012, pt);
      g.gain.exponentialRampToValueAtTime(0.0001, pt + 0.06);
    }
    o.start(t); o.stop(t + 0.5);
  },

  scheduleDrip() {
    const next = () => {
      if (this.ctx && !this.muted) this.drip();
      setTimeout(next, 6000 + Math.random() * 5000);
    };
    setTimeout(next, 7000);
  },
  drip() {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1050, t);
    o.frequency.exponentialRampToValueAtTime(320, t + 0.09);
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.3);
  },

  chime(f = 1244) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    for (const [mul, g0, dur] of [[1, 0.2, 1.8], [2.76, 0.06, 0.9], [5.4, 0.028, 0.4]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f * mul * (1 + (Math.random() - 0.5) * 0.004);
      g.gain.setValueAtTime(g0, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.master);
      o.start(t); o.stop(t + dur + 0.05);
    }
  },
  creak() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 260; bp.Q.value = 3;
    const wob = c.createOscillator(); wob.frequency.value = 7;
    const wobAmt = c.createGain(); wobAmt.gain.value = 60;
    wob.connect(wobAmt).connect(bp.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.55);
    wob.start(t); wob.stop(t + 0.55);
  },
  pluck(f = 520) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.5);
  },
  shimmer() {
    if (!this.ctx) return;
    [1568, 2093, 2637].forEach((f, i) => {
      const c = this.ctx, t = c.currentTime + i * 0.07;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(this.master);
      o.start(t); o.stop(t + 0.6);
    });
  },
  ui() { this.pluck(660); },
  plop() {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.16);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.35);
  },
};