/**
 * Synthesised soundscape: no downloads, nothing loud, off until asked for.
 * Each zone publishes target levels ({wind, drone, hall, water, tick, hum, air, root}); layers glide toward them.
 */
export class Audio {
  constructor() { this.on = false; this.levels = {}; this.target = {}; }
  init() {
    if (this.ctx) return;
    const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = C.createGain(); this.master.gain.value = 0;
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    this.master.connect(comp).connect(C.destination);
    // reverb from decaying noise
    const len = C.sampleRate * 3.2, ir = C.createBuffer(2, len, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.verb = C.createConvolver(); this.verb.buffer = ir; const vg = C.createGain(); vg.gain.value = 0.5; this.verb.connect(vg).connect(this.master);
    const nb = C.createBuffer(1, C.sampleRate * 4, C.sampleRate), nd = nb.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; nd[i] = (b0 + b1 + b2) * 0.5; }
    this.noiseBuf = nb;
    const noise = () => { const s = C.createBufferSource(); s.buffer = nb; s.loop = true; s.loopStart = Math.random(); s.start(); return s; };
    const layer = (name, node, wet = 0.3) => { const g = C.createGain(); g.gain.value = 0; node.connect(g); g.connect(this.master); const w = C.createGain(); w.gain.value = wet; g.connect(w).connect(this.verb); this.layers[name] = g; return g; };
    this.layers = {};
    // wind: noise through a slowly wandering band-pass
    const wf = C.createBiquadFilter(); wf.type = 'bandpass'; wf.Q.value = 0.7; wf.frequency.value = 420; noise().connect(wf);
    const lfo = C.createOscillator(), lg = C.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 260; lfo.connect(lg).connect(wf.frequency); lfo.start();
    layer('wind', wf, 0.2);
    // drone: a quiet fifth with slow beating, through a low-pass
    const df = C.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 520; df.Q.value = 0.4;
    this.osc = [1, 1.5, 2.003, 0.5].map((r, i) => { const o = C.createOscillator(); o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = 55 * r; const g = C.createGain(); g.gain.value = [0.5, 0.28, 0.08, 0.35][i]; o.connect(g).connect(df); o.start(); o.r = r; return o; });
    layer('drone', df, 0.6);
    // hall: barely-there air in a large room
    const hf = C.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 1800; noise().connect(hf); layer('hall', hf, 1);
    // water: bubbling band-limited noise with tremolo
    const wa = C.createBiquadFilter(); wa.type = 'bandpass'; wa.frequency.value = 900; wa.Q.value = 0.5; const trem = C.createGain(); noise().connect(wa).connect(trem);
    const tl = C.createOscillator(), tlg = C.createGain(); tl.frequency.value = 5.3; tlg.gain.value = 0.35; tl.connect(tlg).connect(trem.gain); tl.start(); layer('water', trem, 0.5);
    // hum: lift motor
    const hm = C.createOscillator(); hm.type = 'sawtooth'; hm.frequency.value = 48; const hmf = C.createBiquadFilter(); hmf.type = 'lowpass'; hmf.frequency.value = 160; hm.connect(hmf); hm.start(); layer('hum', hmf, 0.2); this.humOsc = hm;
    // air: high wind, for outside rooms
    const af = C.createBiquadFilter(); af.type = 'bandpass'; af.frequency.value = 2400; af.Q.value = 0.3; noise().connect(af); layer('air', af, 0.1);
    this.tickGain = layer('tick', C.createGain(), 0.7);
    this.nextTick = 0;
  }
  toggle(on = !this.on) {
    this.init(); this.on = on;
    if (on) this.ctx.resume();
    const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(on ? 0.55 : 0, t, on ? 1.2 : 0.25);
    return on;
  }
  zone(z) { this.target = { wind: 0, drone: 0, hall: 0, water: 0, tick: 0, hum: 0, air: 0, ...(z?.sound ?? {}) }; if (!this.ctx) return; this.apply(2.2); }
  set(levels, tc = 0.8) { Object.assign(this.target, levels); if (this.ctx) this.apply(tc); }
  apply(tc) {
    const t = this.ctx.currentTime, k = { wind: 0.5, drone: 0.12, hall: 0.06, water: 0.18, tick: 1, hum: 0.12, air: 0.08 };
    for (const [n, g] of Object.entries(this.layers)) g.gain.setTargetAtTime((this.target[n] ?? 0) * (k[n] ?? 0.2), t, tc);
    if (this.target.root) this.osc.forEach((o) => o.frequency.setTargetAtTime(this.target.root * o.r, t, 3));
    if (this.target.humHz) this.humOsc.frequency.setTargetAtTime(this.target.humHz, t, 0.6);
  }
  update() {
    if (!this.on || !this.ctx || !(this.target.tick > 0)) return;
    const t = this.ctx.currentTime, rate = this.target.tickRate ?? 1;
    while (this.nextTick < t + 0.2) { if (this.nextTick < t) this.nextTick = t; this.blip(this.nextTick, 2600, 0.012, 0.25 * this.target.tick, this.tickGain); this.nextTick += 1 / rate; }
  }
  blip(t, f, d, v, out = this.master) { const C = this.ctx, o = C.createOscillator(), g = C.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05); }
  /** One-shot cues. All quiet; all optional. */
  cue(name) {
    if (!this.on || !this.ctx) return;
    const C = this.ctx, t = C.currentTime;
    const tone = (f, d, v, type = 'sine', delay = 0) => { const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t + delay); g.gain.linearRampToValueAtTime(v, t + delay + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + d); o.connect(g); g.connect(this.master); g.connect(this.verb); o.start(t + delay); o.stop(t + delay + d + 0.1); return o; };
    const sweep = (f0, f1, d, v) => { const s = C.createBufferSource(); s.buffer = this.noiseBuf; const f = C.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.4); g.gain.linearRampToValueAtTime(0, t + d); s.connect(f).connect(g); g.connect(this.master); g.connect(this.verb); s.start(t); s.stop(t + d + 0.1); };
    if (name === 'door') { tone(82, 1.4, 0.25); sweep(200, 1200, 1.6, 0.4); }
    if (name === 'cross') { sweep(2400, 300, 1.4, 0.35); tone(220, 2.4, 0.05); tone(330, 2.4, 0.04, 'sine', 0.1); }
    if (name === 'chime') [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 2.6, 0.07, 'sine', i * 0.12));
    if (name === 'page') tone(1800, 0.06, 0.03, 'triangle');
    if (name === 'gravity') { tone(41, 2.6, 0.45); sweep(120, 60, 2.4, 0.5); }
    if (name === 'stair') sweep(300, 900, 6, 0.15);
    if (name === 'ripple') { tone(440 + Math.random() * 300, 0.5, 0.04); sweep(1800, 600, 0.4, 0.12); }
    if (name === 'portal') { sweep(600, 3000, 1.1, 0.25); tone(587, 1.8, 0.05); }
    if (name === 'ding') { tone(880, 1.6, 0.08); tone(1318.5, 1.8, 0.05, 'sine', 0.05); }
    if (name === 'thud') tone(60, 0.5, 0.25);
  }
  swell() { if (this.on && this.ctx) { this.set({ wind: 0.9, air: 0.5 }, 1.5); setTimeout(() => this.set({ wind: 0.2, air: 0 }, 3), 9000); } }
}
