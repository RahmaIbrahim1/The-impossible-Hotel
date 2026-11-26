/** Device tiering + adaptive resolution. */
const coarse = matchMedia('(pointer: coarse)').matches;
const small = Math.min(innerWidth, innerHeight) < 600;
export const isMobile = coarse && (small || /Android|iPhone|iPad/i.test(navigator.userAgent));
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const TIERS = {
  low:    { dpr: 1.0,  msaa: 0, ao: false, cloudScale: 0.3, cloudSteps: 52,  shadow: 1024, planar: 0,   portal: 0.4, particles: 0.35, livePortals: 1, bloom: true },
  medium: { dpr: 1.25, msaa: 4, ao: true,  cloudScale: 0.4, cloudSteps: 84, shadow: 2048, planar: 0.4, portal: 0.6, particles: 0.7,  livePortals: 3, bloom: true },
  high:   { dpr: 1.6,  msaa: 4, ao: true,  cloudScale: 0.5, cloudSteps: 120, shadow: 2048, planar: 0.5, portal: 0.75, particles: 1,   livePortals: 5, bloom: true },
};
const forced = new URLSearchParams(location.search).get('quality');
const start = TIERS[forced] ? forced : isMobile ? 'low' : (navigator.hardwareConcurrency || 4) >= 6 ? 'high' : 'medium';

export const quality = { name: start, ...TIERS[start], scale: 1 };

/** Watches frame time and nudges the internal resolution; never below 0.6, never above 1. */
export class Governor {
  constructor(onChange) { this.onChange = onChange; this.acc = 0; this.n = 0; this.cool = 4; this.good = 0; }
  tick(dt) {
    if (dt > 0.25) return; // tab was hidden
    this.acc += dt; this.n++; this.cool -= dt;
    if (this.n < 50) return;
    const ms = (this.acc / this.n) * 1000; this.acc = this.n = 0;
    this.ms = ms;
    if (this.cool > 0) return;
    if (ms > 24 && quality.scale > 0.6) { quality.scale = Math.max(0.6, quality.scale - 0.1); this.cool = 2.5; this.good = 0; this.onChange(); }
    else if (ms < 17.5 && quality.scale < 1) { if (++this.good > 5) { quality.scale = Math.min(1, quality.scale + 0.05); this.good = 0; this.cool = 4; this.onChange(); } }
    else this.good = 0;
  }
}
