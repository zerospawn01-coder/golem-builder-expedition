/** Every sound in the workshop is made here from noise and a few resonances: no audio files. */
import type { Mat } from './model';
import type { SigilKind } from './sigil';

class WorkshopSound {
  on = true;
  private ctx?: AudioContext; private out?: GainNode; private noise?: AudioBuffer;
  private loops = new Map<string, { gain: GainNode; filter: BiquadFilterNode }>();
  private last: Record<string, number> = {};

  /** Must be called from a touch: phones only allow sound after one. */
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const ctx = new AudioContext(); this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = this.on ? 0.8 : 0;
      const press = ctx.createDynamicsCompressor(); this.out.connect(press); press.connect(ctx.destination);
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
      this.loop('fire', 'lowpass', 420, 0.05);
    } catch { /* silent workshop */ }
  }
  toggle() { this.on = !this.on; if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.05); return this.on; }

  private burst(type: BiquadFilterType, freq: number, q: number, level: number, length: number, to = freq, delay = 0) {
    if (!this.ctx || !this.on) return; const { ctx } = this; const t = ctx.currentTime + delay; const source = ctx.createBufferSource(); source.buffer = this.noise!; const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.setValueAtTime(freq, t); filter.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + length); filter.Q.value = q;
    const gain = ctx.createGain(); gain.gain.setValueAtTime(level, t); gain.gain.exponentialRampToValueAtTime(0.0006, t + length); source.connect(filter); filter.connect(gain); gain.connect(this.out!); source.start(t, Math.random()); source.stop(t + length + 0.02);
  }
  private tone(freq: number, level: number, length: number, type: OscillatorType = 'sine', to = freq, delay = 0, attack = 0.003) {
    if (!this.ctx || !this.on) return; const { ctx } = this; const t = ctx.currentTime + delay; const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t); osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
    const gain = ctx.createGain(); gain.gain.setValueAtTime(0.0006, t); gain.gain.exponentialRampToValueAtTime(level, t + attack); gain.gain.exponentialRampToValueAtTime(0.0006, t + length); osc.connect(gain); gain.connect(this.out!); osc.start(t); osc.stop(t + length + 0.02);
  }
  private loop(name: string, type: BiquadFilterType, freq: number, level: number) {
    if (!this.ctx) return undefined; let item = this.loops.get(name);
    if (!item) { const source = this.ctx.createBufferSource(); source.buffer = this.noise!; source.loop = true; const filter = this.ctx.createBiquadFilter(); filter.type = type; filter.Q.value = 1.2; const gain = this.ctx.createGain(); gain.gain.value = 0; source.connect(filter); filter.connect(gain); gain.connect(this.out!); source.start(); item = { gain, filter }; this.loops.set(name, item); }
    item.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.04); item.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.04); return item;
  }
  private often(name: string, ms: number) { const now = performance.now(); if (now - (this.last[name] ?? 0) < ms) return true; this.last[name] = now; return false; }

  /** One bite of work into a material. `grow` packs material on instead of taking it off. */
  work(mat: Mat, grow: boolean) {
    if (this.often('work', 45)) return; const v = 0.85 + Math.random() * 0.3;
    if (mat === 'stone') { this.burst('bandpass', 2600 * v, 1.4, 0.5, 0.07, 900); this.tone(210 * v, 0.22, 0.09, 'triangle', 120); if (!grow) this.burst('highpass', 4200, 0.5, 0.1, 0.12, 5000, 0.03); }
    if (mat === 'iron') { const f = (grow ? 620 : 840) * v; this.tone(f, 0.17, 0.5); this.tone(f * 2.76, 0.09, 0.34); this.tone(f * 5.4, 0.05, 0.18); this.burst('highpass', 5000, 0.7, 0.16, 0.04); }
    if (mat === 'wood') { this.tone(330 * v, 0.32, 0.08, 'triangle', 190); this.burst('bandpass', 1100 * v, 3, 0.4, 0.06, 700); }
    if (mat === 'clay') { this.burst('lowpass', 620 * v, 3, 0.5, 0.13, 210); this.tone(120 * v, 0.14, 0.1, 'sine', 80); }
  }
  place(mat: Mat) { this.last.work = 0; this.work(mat, true); this.tone(74, 0.55, 0.28, 'sine', 42); this.burst('lowpass', 480, 1, 0.5, 0.2, 90); }
  refuse() { if (this.often('refuse', 260)) return; this.tone(116, 0.28, 0.14, 'triangle', 84); this.tone(98, 0.22, 0.16, 'triangle', 70, 0.09); }
  scratch(speed: number, mat: Mat) { this.loop('scratch', 'bandpass', { stone: 2600, iron: 4300, wood: 1300, clay: 800 }[mat] * (0.8 + Math.min(1, speed) * 0.5), Math.min(0.32, speed * 0.36)); }
  pour(level: number, on: boolean) { this.loop('pour', 'bandpass', 520 + level * 900, on ? 0.34 : 0); if (on && !this.often('drip', 70)) this.tone(300 + level * 500 + Math.random() * 260, 0.07, 0.07, 'sine', 700 + level * 700); }
  charge(level: number) { this.loop('charge', 'bandpass', 160 + level * level * 1500, level > 0 ? 0.05 + level * 0.3 : 0); if (level > 0 && !this.often('chargeTone', 90)) this.tone(70 * 2 ** (level * 1.6), 0.08 + level * 0.1, 0.3, 'sawtooth', 74 * 2 ** (level * 1.6), 0, 0.08); }
  bell(kind: SigilKind, score: number) { const root = { bear: 220, guard: 261.6, break: 293.7, haste: 392, float: 440, mend: 349.2 }[kind]; [1, 2.01, 3.02, 4.2].forEach((m, i) => this.tone(root * m, (0.24 * score) / (i + 1), 1.8 - i * 0.3)); this.tone(root * 1.5, 0.1 * score, 1.6, 'sine', root * 1.5, 0.12); }
  fail() { this.burst('bandpass', 1800, 1, 0.3, 0.3, 300); this.tone(150, 0.14, 0.24, 'triangle', 80); }
  condense() { [196, 246.9, 293.7, 392, 493.9].forEach((f, i) => this.tone(f, 0.15, 1.3, 'sine', f, i * 0.07)); this.burst('highpass', 3000, 0.6, 0.1, 0.8, 7000); }
  seat() { this.tone(98, 0.6, 0.5, 'sine', 55); this.tone(784, 0.12, 0.9); this.burst('bandpass', 1400, 2, 0.4, 0.08, 500); }
  awaken() { this.tone(41, 0.7, 2.4, 'sine', 62, 0, 0.05); [130.8, 196, 261.6, 329.6, 392].forEach((f, i) => { this.tone(f, 0.12, 2.8, 'triangle', f, i * 0.09, 0.25); this.tone(f * 1.004, 0.09, 2.6, 'sine', f * 1.004, i * 0.09, 0.3); }); this.burst('lowpass', 900, 0.7, 0.5, 1.4, 90); }
  thud(level = 1) { this.tone(66, 0.7 * level, 0.3, 'sine', 34); this.burst('lowpass', 520, 0.8, 0.6 * level, 0.24, 80); }
  shatter() { this.thud(1); for (let i = 0; i < 7; i += 1) this.burst('bandpass', 1200 + Math.random() * 2600, 1.6, 0.32, 0.09, 600, i * 0.045 + Math.random() * 0.03); }
  creak() { if (this.often('creak', 700)) return; this.tone(92 + Math.random() * 20, 0.12, 0.42, 'sawtooth', 70, 0, 0.08); this.burst('bandpass', 420, 8, 0.24, 0.4, 260); }
  tap() { this.burst('bandpass', 1700, 2.4, 0.2, 0.04, 900); }
}
export const sound = new WorkshopSound();
export function buzz(ms: number | number[]) { try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } }
