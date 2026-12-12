// Efeitos sonoros sintetizados. Cada função agenda os nós no instante v.t e retorna a
// duração aproximada (segundos), usada para contabilizar vozes simultâneas.
import { bell, makeDrive, noise, tone, type Voice } from './synth';

export type SfxFn = (v: Voice) => number;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Atraso relativo + subvoz: reaproveita um Voice com outro instante. */
const at = (v: Voice, dt: number): Voice => ({ ...v, t: v.t + dt });

/** Nó de distorção conectado ao destino da voz. */
function driven(v: Voice, amount: number): Voice {
  const ws = makeDrive(v.ctx, amount);
  ws.connect(v.out);
  return { ...v, out: ws };
}

/** Estalos curtos aleatórios (crepitar, ossos, quebra). */
function crackles(v: Voice, count: number, span: number, f: number, peak: number, q = 2): void {
  for (let i = 0; i < count; i++) {
    noise(v, { t: Math.random() * span, dur: rnd(0.01, 0.035), peak: peak * rnd(0.4, 1), type: 'bandpass', f0: f * rnd(0.6, 1.6), q });
  }
}

function hitCore(v: Voice, bright: number): void {
  noise(v, { dur: 0.06, peak: 0.8, type: 'lowpass', f0: 2500 + bright * 3000, q: 0.8 });
  tone(v, { type: 'sine', f0: 150, f1: 48, dur: 0.16, peak: 0.9 });
  tone(v, { type: 'square', f0: 240, f1: 90, dur: 0.05, peak: 0.25, filter: { type: 'lowpass', f0: 1500 } });
}

function explosionCore(v: Voice, size: number): number {
  const d = driven(v, 3);
  noise(d, { dur: 1.1 * size, peak: 0.9, type: 'lowpass', f0: 3000, f1: 90, q: 0.5 });
  tone(d, { type: 'sine', f0: 90, f1: 28, dur: 0.9 * size, peak: 1 });
  crackles(v, 6, 0.3 * size, 1800, 0.35);
  noise({ ...v, out: v.send }, { dur: 1.4 * size, peak: 0.4, type: 'lowpass', f0: 1200, f1: 100 });
  return 1.4 * size;
}

function arpeggio(v: Voice, freqs: number[], step: number, dur: number, peak: number, type: OscillatorType = 'triangle'): number {
  freqs.forEach((f, i) => {
    tone(v, { type, f0: f, t: i * step, dur, peak, attack: 0.008 });
    tone({ ...v, out: v.send }, { type: 'sine', f0: f * 2, t: i * step, dur: dur * 1.3, peak: peak * 0.3 });
  });
  return freqs.length * step + dur;
}

const swingFn = (lo: number, hi: number, dur: number, peak: number): SfxFn => (v) => {
  noise(v, { dur, peak, attack: dur * 0.3, type: 'bandpass', f0: lo, f1: hi, q: 1.6 });
  return dur;
};

export const SFX: Record<string, SfxFn> = {
  swing: swingFn(600, 2600, 0.17, 0.6),
  swing_heavy: (v) => {
    noise(v, { dur: 0.3, peak: 0.7, attack: 0.1, type: 'bandpass', f0: 280, f1: 1300, q: 1.3 });
    tone(v, { type: 'sine', f0: 95, f1: 60, dur: 0.28, peak: 0.35, attack: 0.08 });
    return 0.32;
  },
  slash: (v) => {
    noise(v, { dur: 0.14, peak: 0.6, attack: 0.02, type: 'highpass', f0: 1800, f1: 6000, q: 0.9 });
    tone(v, { type: 'triangle', f0: 1400, f1: 420, dur: 0.1, peak: 0.2 });
    return 0.16;
  },
  hit: (v) => { hitCore(v, 0); return 0.18; },
  hit_crit: (v) => {
    hitCore(v, 1);
    noise(v, { dur: 0.09, peak: 0.5, type: 'highpass', f0: 4500 });
    tone(v, { type: 'triangle', f0: 1900, f1: 950, dur: 0.12, peak: 0.25 });
    bell({ ...v, out: v.send }, 1480, 0.01, 0.35, 0.25, 2.01, 1.5);
    bell(v, 1480, 0.01, 0.3, 0.2, 2.01, 1.5);
    return 0.36;
  },
  block: (v) => {
    bell(v, 830, 0, 0.4, 0.45, 2.76, 4);
    bell(v, 1245, 0, 0.3, 0.3, 3.13, 3);
    noise(v, { dur: 0.04, peak: 0.5, type: 'highpass', f0: 3000 });
    return 0.42;
  },
  hurt: (v) => {
    tone(v, { type: 'sawtooth', f0: 320, f1: 150, dur: 0.22, peak: 0.45, filter: { type: 'lowpass', f0: 1800, f1: 500 } });
    noise(v, { dur: 0.05, peak: 0.4, type: 'lowpass', f0: 2000 });
    return 0.24;
  },
  death_enemy: (v) => {
    tone(v, { type: 'sawtooth', f0: 420, f1: 55, dur: 0.55, peak: 0.45, filter: { type: 'lowpass', f0: 2200, f1: 200 } });
    noise(v, { dur: 0.5, peak: 0.4, type: 'lowpass', f0: 2500, f1: 150 });
    return 0.56;
  },
  death_player: (v) => {
    const fs = [392, 330, 262, 196];
    fs.forEach((f, i) => tone(v, { type: 'triangle', f0: f, t: i * 0.28, dur: 0.6, peak: 0.35, vibrato: [5, 12] }));
    tone({ ...v, out: v.send }, { type: 'sawtooth', f0: 65, dur: 1.8, peak: 0.25, attack: 0.3, filter: { type: 'lowpass', f0: 400, f1: 120 } });
    return 1.85;
  },
  jump: (v) => {
    tone(v, { type: 'square', f0: 210, f1: 520, dur: 0.12, peak: 0.18, filter: { type: 'lowpass', f0: 1800 } });
    noise(v, { dur: 0.08, peak: 0.15, type: 'bandpass', f0: 1200, f1: 2500 });
    return 0.13;
  },
  land: (v) => {
    noise(v, { dur: 0.1, peak: 0.45, type: 'lowpass', f0: 500 });
    tone(v, { type: 'sine', f0: 95, f1: 45, dur: 0.1, peak: 0.45 });
    return 0.12;
  },
  step: (v) => {
    noise(v, { dur: 0.05, peak: 0.6, type: 'bandpass', f0: rnd(700, 1100), q: 1.2 });
    return 0.05;
  },
  dash: (v) => {
    noise(v, { dur: 0.22, peak: 0.55, attack: 0.03, type: 'bandpass', f0: 2600, f1: 450, q: 1.2 });
    tone(v, { type: 'sine', f0: 300, f1: 120, dur: 0.18, peak: 0.15 });
    return 0.23;
  },
  bow: (v) => {
    tone(v, { type: 'triangle', f0: 190, f1: 160, dur: 0.28, peak: 0.4, vibrato: [30, 20] });
    noise(v, { dur: 0.02, peak: 0.5, type: 'highpass', f0: 2500 });
    noise(v, { t: 0.02, dur: 0.15, peak: 0.25, type: 'bandpass', f0: 3000, f1: 1200, q: 2 });
    return 0.3;
  },
  bowcharge: (v) => {
    tone(v, { type: 'sawtooth', f0: 180, f1: 620, dur: 0.6, peak: 0.18, attack: 0.4, filter: { type: 'lowpass', f0: 600, f1: 2400 }, vibrato: [9, 15] });
    noise(v, { dur: 0.5, peak: 0.08, attack: 0.3, type: 'bandpass', f0: 800, f1: 3000, q: 3 });
    return 0.62;
  },
  cast: (v) => {
    tone(v, { type: 'sine', f0: 520, f1: 1040, dur: 0.4, peak: 0.25, vibrato: [7, 30] });
    tone(v, { type: 'triangle', f0: 780, f1: 1560, dur: 0.4, peak: 0.12, attack: 0.05 });
    noise({ ...v, out: v.send }, { dur: 0.45, peak: 0.25, attack: 0.1, type: 'highpass', f0: 2000, f1: 7000 });
    return 0.46;
  },
  enemy_cast: (v) => {
    tone(v, { type: 'sawtooth', f0: 300, f1: 140, dur: 0.5, peak: 0.25, filter: { type: 'lowpass', f0: 1400, f1: 300, q: 6 }, vibrato: [6, 40] });
    tone({ ...v, out: v.send }, { type: 'sine', f0: 311, f1: 147, dur: 0.5, peak: 0.15 });
    return 0.52;
  },
  fire: (v) => {
    noise(v, { dur: 0.55, peak: 0.45, attack: 0.04, type: 'lowpass', f0: 900, f1: 300, q: 0.7 });
    noise(v, { dur: 0.4, peak: 0.2, attack: 0.02, type: 'bandpass', f0: 1500, f1: 700, q: 1 });
    crackles(v, 12, 0.5, 2200, 0.45, 4);
    return 0.56;
  },
  ice: (v) => {
    for (let i = 0; i < 5; i++) bell(v, rnd(1900, 4200), i * rnd(0.03, 0.06), 0.5, 0.15, 1.41, 1.2);
    bell({ ...v, out: v.send }, 2637, 0, 0.8, 0.15, 1.41, 1);
    noise(v, { dur: 0.3, peak: 0.2, type: 'highpass', f0: 6000 });
    return 0.8;
  },
  thunder: (v) => {
    crackles(v, 10, 0.25, 3000, 0.7, 1);
    noise(v, { dur: 0.08, peak: 0.9, type: 'highpass', f0: 1500 });
    const d = driven(v, 2);
    noise(d, { t: 0.05, dur: 1.8, peak: 0.8, attack: 0.05, type: 'lowpass', f0: 1200, f1: 120, q: 0.5 });
    tone(d, { type: 'sine', f0: 60, f1: 35, t: 0.05, dur: 1.5, peak: 0.6, attack: 0.05 });
    noise({ ...v, out: v.send }, { t: 0.1, dur: 2, peak: 0.4, type: 'lowpass', f0: 700, f1: 100 });
    return 2.1;
  },
  meteor: (v) => {
    tone(v, { type: 'sine', f0: 1600, f1: 180, dur: 0.6, peak: 0.25 });
    noise(v, { dur: 0.6, peak: 0.35, attack: 0.4, type: 'bandpass', f0: 3000, f1: 400, q: 1.5 });
    return 0.55 + explosionCore(at(v, 0.55), 1.1);
  },
  explosion: (v) => explosionCore(v, 1),
  shield: (v) => {
    bell(v, 440, 0, 0.6, 0.25, 1.5, 1);
    bell(v, 660, 0.04, 0.6, 0.2, 1.5, 1);
    tone({ ...v, out: v.send }, { type: 'triangle', f0: 600, f1: 880, dur: 0.5, peak: 0.15, attack: 0.1, vibrato: [12, 20] });
    return 0.62;
  },
  shout: (v) => {
    const d = driven(v, 2.5);
    tone(d, { type: 'sawtooth', f0: 190, f1: 140, dur: 0.42, peak: 0.35, attack: 0.03, filter: { type: 'bandpass', f0: 800, q: 3 }, vibrato: [7, 25] });
    tone(d, { type: 'sawtooth', f0: 192, f1: 141, dur: 0.42, peak: 0.25, attack: 0.03, filter: { type: 'bandpass', f0: 1250, q: 4 } });
    return 0.44;
  },
  whirl: (v) => {
    for (let i = 0; i < 4; i++) noise(v, { t: i * 0.11, dur: 0.14, peak: 0.45, attack: 0.05, type: 'bandpass', f0: 700 + i * 150, f1: 2600, q: 1.6 });
    return 0.6;
  },
  quake: (v) => {
    const d = driven(v, 2);
    tone(d, { type: 'sine', f0: 42, f1: 30, dur: 1.2, peak: 0.9, attack: 0.05 });
    for (let i = 0; i < 6; i++) noise(d, { t: i * 0.17, dur: 0.25, peak: 0.6 - i * 0.07, type: 'lowpass', f0: 260, q: 0.6 });
    crackles(v, 8, 1, 900, 0.3);
    return 1.3;
  },
  shadow: (v) => {
    tone(v, { type: 'sawtooth', f0: 110, dur: 0.75, peak: 0.25, attack: 0.3, filter: { type: 'lowpass', f0: 300, f1: 1200, q: 5 } });
    tone(v, { type: 'sawtooth', f0: 116.5, dur: 0.75, peak: 0.2, attack: 0.3, filter: { type: 'lowpass', f0: 1200, f1: 200, q: 5 } });
    noise({ ...v, out: v.send }, { dur: 0.7, peak: 0.25, attack: 0.6, type: 'bandpass', f0: 400, f1: 1600, q: 2 });
    return 0.78;
  },
  throw: (v) => {
    noise(v, { dur: 0.12, peak: 0.45, attack: 0.02, type: 'bandpass', f0: 1500, f1: 3500, q: 2 });
    return 0.13;
  },
  rain: (v) => {
    noise(v, { dur: 1.5, peak: 0.25, attack: 0.3, type: 'highpass', f0: 3000, q: 0.5 });
    for (let i = 0; i < 18; i++) tone(v, { type: 'sine', f0: rnd(1200, 2600), f1: rnd(600, 1000), t: Math.random() * 1.3, dur: 0.04, peak: 0.12 });
    return 1.55;
  },
  ultimate: (v) => {
    [200, 300, 400].forEach((f) => tone(v, { type: 'sawtooth', f0: f, f1: f * 4, dur: 0.8, peak: 0.12, attack: 0.5, filter: { type: 'lowpass', f0: 600, f1: 5000 } }));
    noise(v, { dur: 0.8, peak: 0.3, attack: 0.7, type: 'bandpass', f0: 400, f1: 6000, q: 2 });
    const e = explosionCore(at(v, 0.8), 1.2);
    [523, 659, 784, 1047].forEach((f) => bell({ ...at(v, 0.8), out: v.send }, f, 0, 1.4, 0.15, 2, 1));
    return 0.8 + e;
  },
  heal: (v) => arpeggio(v, [523, 659, 784, 1047, 1319], 0.07, 0.5, 0.18, 'sine'),
  potion: (v) => {
    for (let i = 0; i < 6; i++) tone(v, { type: 'sine', f0: rnd(350, 600), f1: rnd(800, 1200), t: i * 0.06 + Math.random() * 0.02, dur: 0.05, peak: 0.25 });
    tone(v, { type: 'sine', f0: 180, f1: 110, t: 0.38, dur: 0.12, peak: 0.35 });
    return 0.52;
  },
  levelup: (v) => {
    const fs = [392, 440, 523, 659, 784, 880];
    fs.forEach((f, i) => tone(v, { type: 'square', f0: f, t: i * 0.075, dur: 0.14, peak: 0.12, filter: { type: 'lowpass', f0: 3500 } }));
    const t = fs.length * 0.075;
    [523, 659, 784, 1047].forEach((f) => {
      tone(v, { type: 'triangle', f0: f, t, dur: 0.9, peak: 0.14, attack: 0.01 });
      bell({ ...v, out: v.send }, f * 2, t, 1.2, 0.08, 2, 0.8);
    });
    return t + 1.2;
  },
  coin: (v) => {
    bell(v, 1568, 0, 0.12, 0.25, 2, 0.6);
    bell(v, 2093, 0.07, 0.35, 0.25, 2, 0.6);
    return 0.42;
  },
  pickup: (v) => {
    tone(v, { type: 'sine', f0: 620, f1: 1250, dur: 0.11, peak: 0.3 });
    tone(v, { type: 'triangle', f0: 930, f1: 1870, dur: 0.11, peak: 0.1 });
    return 0.12;
  },
  chest: (v) => {
    tone(v, { type: 'sawtooth', f0: 120, f1: 85, dur: 0.35, peak: 0.25, attack: 0.05, filter: { type: 'bandpass', f0: 700, q: 6 }, vibrato: [18, 60] });
    [784, 988, 1175, 1568].forEach((f, i) => bell(v, f, 0.32 + i * 0.06, 0.6, 0.15, 2, 0.8));
    return 1;
  },
  portal: (v) => {
    noise(v, { dur: 0.9, peak: 0.35, attack: 0.3, type: 'bandpass', f0: 300, f1: 2500, q: 8 });
    tone({ ...v, out: v.send }, { type: 'sine', f0: 220, f1: 660, dur: 0.9, peak: 0.25, attack: 0.2, vibrato: [6, 80] });
    tone(v, { type: 'triangle', f0: 330, f1: 990, dur: 0.9, peak: 0.12, attack: 0.3 });
    return 0.95;
  },
  break: (v) => {
    noise(v, { dur: 0.25, peak: 0.6, type: 'bandpass', f0: 900, f1: 400, q: 0.8 });
    crackles(v, 9, 0.3, 1600, 0.5, 3);
    tone(v, { type: 'sine', f0: 110, f1: 50, dur: 0.15, peak: 0.5 });
    return 0.4;
  },
  bones: (v) => {
    for (let i = 0; i < 5; i++) {
      const t = i * rnd(0.04, 0.09);
      noise(v, { t, dur: 0.025, peak: 0.45, type: 'bandpass', f0: rnd(1500, 2600), q: 6 });
      tone(v, { type: 'triangle', f0: rnd(700, 1000), t, dur: 0.04, peak: 0.15 });
    }
    return 0.5;
  },
  ui_click: (v) => { tone(v, { type: 'sine', f0: 1250, dur: 0.035, peak: 0.18 }); return 0.04; },
  ui_open: (v) => {
    tone(v, { type: 'sine', f0: 660, dur: 0.06, peak: 0.15 });
    tone(v, { type: 'sine', f0: 990, t: 0.05, dur: 0.08, peak: 0.15 });
    return 0.14;
  },
  ui_close: (v) => {
    tone(v, { type: 'sine', f0: 990, dur: 0.06, peak: 0.15 });
    tone(v, { type: 'sine', f0: 660, t: 0.05, dur: 0.08, peak: 0.15 });
    return 0.14;
  },
  ui_error: (v) => {
    tone(v, { type: 'square', f0: 185, dur: 0.07, peak: 0.12, filter: { type: 'lowpass', f0: 900 } });
    tone(v, { type: 'square', f0: 175, t: 0.09, dur: 0.1, peak: 0.12, filter: { type: 'lowpass', f0: 900 } });
    return 0.2;
  },
  buy: (v) => {
    bell(v, 1319, 0, 0.12, 0.2, 2, 0.6);
    bell(v, 1760, 0.06, 0.15, 0.2, 2, 0.6);
    bell(v, 2093, 0.12, 0.4, 0.2, 2, 0.6);
    return 0.52;
  },
  sell: (v) => {
    bell(v, 2093, 0, 0.12, 0.2, 2, 0.6);
    bell(v, 1568, 0.07, 0.35, 0.2, 2, 0.6);
    noise(v, { t: 0.02, dur: 0.15, peak: 0.12, type: 'highpass', f0: 5000 });
    return 0.42;
  },
  equip: (v) => {
    bell(v, 610, 0, 0.18, 0.3, 2.4, 2.5);
    noise(v, { dur: 0.05, peak: 0.35, type: 'bandpass', f0: 2500, q: 1.5 });
    noise(v, { t: 0.06, dur: 0.04, peak: 0.2, type: 'bandpass', f0: 1800, q: 1.5 });
    return 0.2;
  },
  forge: (v) => {
    bell(v, 1120, 0, 0.9, 0.45, 2.41, 5);
    bell(v, 1730, 0, 0.6, 0.2, 1.73, 3);
    noise(v, { dur: 0.05, peak: 0.6, type: 'highpass', f0: 2000 });
    tone(v, { type: 'sine', f0: 120, f1: 60, dur: 0.12, peak: 0.5 });
    crackles(at(v, 0.03), 5, 0.2, 4000, 0.15);
    return 0.92;
  },
  quest: (v) => {
    [0, 5, 7].forEach((st, i) => tone(v, {
      type: 'sawtooth', f0: 330 * Math.pow(2, st / 12), t: i * 0.13, dur: i === 2 ? 0.45 : 0.16, peak: 0.16, attack: 0.02,
      filter: { type: 'lowpass', f0: 1600 },
    }));
    return 0.75;
  },
  quest_done: (v) => {
    const seq: [number, number, number][] = [[392, 0, 0.12], [523, 0.12, 0.12], [659, 0.24, 0.12], [784, 0.36, 0.6]];
    seq.forEach(([f, t, d]) => {
      tone(v, { type: 'sawtooth', f0: f, t, dur: d, peak: 0.14, attack: 0.015, filter: { type: 'lowpass', f0: 2500 } });
      tone(v, { type: 'triangle', f0: f / 2, t, dur: d, peak: 0.12 });
    });
    [523, 659, 784].forEach((f) => bell({ ...v, out: v.send }, f * 2, 0.36, 1, 0.08, 2, 0.8));
    return 1.1;
  },
  secret: (v) => {
    // Escala de tons inteiros: ambígua, misteriosa.
    const fs = [494, 554, 622, 698, 784, 880];
    fs.forEach((f, i) => bell({ ...v, out: i % 2 ? v.send : v.out }, f * 2, i * 0.09, 0.8, 0.14, 1.5, 1));
    tone({ ...v, out: v.send }, { type: 'sine', f0: 247, dur: 1.3, peak: 0.12, attack: 0.4, vibrato: [5, 10] });
    return 1.4;
  },
  boss_roar: (v) => {
    const d = driven(v, 5);
    tone(d, { type: 'sawtooth', f0: 75, f1: 42, dur: 1.5, peak: 0.6, attack: 0.08, filter: { type: 'lowpass', f0: 900, f1: 250, q: 4 }, vibrato: [11, 70] });
    tone(d, { type: 'square', f0: 112, f1: 60, dur: 1.4, peak: 0.25, attack: 0.1, filter: { type: 'lowpass', f0: 600 }, vibrato: [7, 50] });
    noise(d, { dur: 1.4, peak: 0.5, attack: 0.1, type: 'bandpass', f0: 500, f1: 220, q: 1.5 });
    noise({ ...v, out: v.send }, { dur: 1.6, peak: 0.3, attack: 0.1, type: 'lowpass', f0: 600 });
    return 1.6;
  },
  boss_phase: (v) => {
    tone(v, { type: 'sine', f0: 70, f1: 35, dur: 0.6, peak: 0.8 });
    noise(v, { dur: 0.3, peak: 0.5, type: 'lowpass', f0: 1500, f1: 200 });
    tone(v, { type: 'sawtooth', f0: 100, f1: 420, dur: 1.2, peak: 0.2, attack: 0.6, filter: { type: 'lowpass', f0: 400, f1: 3000 } });
    tone(v, { type: 'sawtooth', f0: 106, f1: 445, dur: 1.2, peak: 0.15, attack: 0.6, filter: { type: 'lowpass', f0: 400, f1: 3000 } });
    bell({ ...v, out: v.send }, 466, 1.0, 1.2, 0.2, 1.41, 3);
    bell({ ...v, out: v.send }, 659, 1.0, 1.2, 0.15, 1.41, 3);
    return 2.2;
  },
  enemy_attack: (v) => {
    tone(v, { type: 'sawtooth', f0: 210, f1: 120, dur: 0.16, peak: 0.5, filter: { type: 'bandpass', f0: 900, q: 2 } });
    noise(v, { dur: 0.14, peak: 0.6, attack: 0.03, type: 'bandpass', f0: 500, f1: 1800, q: 1.4 });
    return 0.17;
  },
  summon: (v) => {
    noise(v, { dur: 1, peak: 0.25, attack: 0.6, type: 'bandpass', f0: 200, f1: 3000, q: 3 });
    [220, 277, 330, 415].forEach((f, i) => tone({ ...v, out: v.send }, {
      type: 'triangle', f0: f, t: i * 0.05, dur: 1, peak: 0.1, attack: 0.4, vibrato: [5 + i, 15],
    }));
    return 1.05;
  },
  teleport: (v) => {
    tone(v, { type: 'sine', f0: 300, f1: 2200, dur: 0.2, peak: 0.25 });
    tone(v, { type: 'square', f0: 150, f1: 1100, dur: 0.2, peak: 0.06, filter: { type: 'lowpass', f0: 3000 } });
    for (let i = 0; i < 4; i++) bell({ ...v, out: v.send }, rnd(2000, 3500), 0.15 + i * 0.04, 0.3, 0.08, 1.5, 1);
    return 0.5;
  },
  ghost: (v) => {
    tone({ ...v, out: v.send }, { type: 'sine', f0: 520, f1: 360, dur: 1.2, peak: 0.25, attack: 0.4, vibrato: [5, 60] });
    tone(v, { type: 'sine', f0: 780, f1: 540, dur: 1.1, peak: 0.08, attack: 0.5, vibrato: [4, 40] });
    noise(v, { dur: 1.2, peak: 0.12, attack: 0.5, type: 'bandpass', f0: 600, f1: 300, q: 4 });
    return 1.25;
  },
  growl: (v) => {
    const d = driven(v, 4);
    const t = v.t;
    // Oscilador grave com tremolo rápido (rosnado).
    const osc = v.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95 * v.p, t);
    osc.frequency.exponentialRampToValueAtTime(70 * v.p, t + 0.6);
    const g = v.ctx.createGain();
    g.gain.value = 0;
    const trem = v.ctx.createOscillator();
    trem.frequency.value = 26;
    const tg = v.ctx.createGain();
    tg.gain.setValueAtTime(0.3, t);
    tg.gain.linearRampToValueAtTime(0.0001, t + 0.65);
    trem.connect(tg);
    tg.connect(g.gain);
    const f = v.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    osc.connect(f);
    f.connect(g);
    g.connect(d.out);
    osc.start(t); trem.start(t);
    osc.stop(t + 0.7); trem.stop(t + 0.7);
    noise(d, { dur: 0.6, peak: 0.2, attack: 0.1, type: 'bandpass', f0: 400, q: 2 });
    return 0.7;
  },
  talk: (v) => {
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      tone(v, { type: 'square', f0: rnd(280, 480), t: i * 0.07, dur: 0.05, peak: 0.16, filter: { type: 'bandpass', f0: 1100, q: 2 } });
    }
    return n * 0.07 + 0.05;
  },
  beam: (v) => {
    tone(v, { type: 'sawtooth', f0: 220, dur: 1, peak: 0.18, attack: 0.05, filter: { type: 'lowpass', f0: 600, f1: 3500, q: 6 } });
    tone(v, { type: 'sawtooth', f0: 221.7, dur: 1, peak: 0.15, attack: 0.05, filter: { type: 'lowpass', f0: 3500, f1: 600, q: 6 } });
    tone({ ...v, out: v.send }, { type: 'sine', f0: 880, f1: 1320, dur: 1, peak: 0.12, attack: 0.05, vibrato: [14, 30] });
    noise(v, { dur: 1, peak: 0.12, attack: 0.05, type: 'highpass', f0: 5000 });
    return 1.05;
  },
};
