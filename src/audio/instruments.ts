// Instrumentos sintetizados da trilha sonora. Cada evento de nota (theory.NoteEvent) vira
// alguns nós Web Audio agendados no instante absoluto informado.
import { midiToFreq, type NoteEvent, type TrackSpec } from './theory';
import { bell, envASR, noise, tone, type Voice } from './synth';

function sustained(
  v: Voice, type: OscillatorType, f: number, dur: number, peak: number, attack: number, release: number,
  filter?: { type: BiquadFilterType; f: number; q?: number; env?: number }, detunes: number[] = [0], vibrato?: [number, number],
  dest?: AudioNode,
): void {
  const { ctx, t } = v;
  const g = ctx.createGain();
  envASR(g.gain, t, attack, peak / detunes.length, Math.max(attack, dur - release * 0.3), release);
  let input: AudioNode = g;
  if (filter) {
    const fl = ctx.createBiquadFilter();
    fl.type = filter.type;
    fl.Q.value = filter.q ?? 0.7;
    if (filter.env) {
      fl.frequency.setValueAtTime(filter.f * filter.env, t);
      fl.frequency.exponentialRampToValueAtTime(filter.f, t + Math.min(dur, 0.4));
    } else fl.frequency.value = filter.f;
    fl.connect(g);
    input = fl;
  }
  g.connect(dest ?? v.out);
  const end = t + dur + release + 0.05;
  let lfo: OscillatorNode | null = null;
  let lg: GainNode | null = null;
  if (vibrato) {
    lfo = ctx.createOscillator();
    lfo.frequency.value = vibrato[0];
    lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(vibrato[1], t + Math.min(0.4, dur));
    lfo.connect(lg);
    lfo.start(t);
    lfo.stop(end);
  }
  for (const d of detunes) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = d;
    if (lg) lg.connect(o.detune);
    o.connect(input);
    o.start(t);
    o.stop(end);
  }
}

function playLeadVoice(v: Voice, voice: string, f: number, dur: number, vel: number): void {
  switch (voice) {
    case 'flute':
      sustained(v, 'sine', f, dur, 0.32 * vel, 0.04, 0.12, undefined, [0], [5.5, 14]);
      noise(v, { dur: Math.min(dur, 0.15), peak: 0.04 * vel, type: 'bandpass', f0: f * 2, q: 3 });
      break;
    case 'reed':
      sustained(v, 'triangle', f, dur, 0.3 * vel, 0.06, 0.2, { type: 'lowpass', f: f * 3, q: 1 }, [0, 6], [5, 10]);
      break;
    case 'brass':
      sustained(v, 'sawtooth', f, dur, 0.22 * vel, 0.03, 0.1, { type: 'lowpass', f: f * 2.5, q: 1.2, env: 2.5 }, [-6, 6], [5, 8]);
      break;
    case 'pluck':
      tone(v, { type: 'sawtooth', f0: f, dur: Math.min(1.2, dur + 0.4), peak: 0.22 * vel, filter: { type: 'lowpass', f0: f * 6, f1: f * 1.2, q: 2 } });
      break;
    case 'bell':
      bell(v, f, 0, Math.max(0.8, dur + 0.6), 0.18 * vel, 3.5, 1.4);
      break;
    case 'choir':
      sustained(v, 'triangle', f, dur, 0.3 * vel, 0.25, 0.5, { type: 'bandpass', f: 900, q: 1.2 }, [-9, 0, 9], [4.5, 12]);
      break;
    case 'square':
    default:
      tone(v, { type: 'square', f0: f, dur: Math.max(0.08, dur), peak: 0.08 * vel, filter: { type: 'lowpass', f0: f * 5, f1: f * 2 } });
      break;
  }
}

function playPad(v: Voice, voice: string, f: number, dur: number, vel: number): void {
  const p = 0.16 * vel;
  switch (voice) {
    case 'warm': sustained(v, 'sawtooth', f, dur, p, 0.3, 0.6, { type: 'lowpass', f: 900 }, [-8, 8]); break;
    case 'dark': sustained(v, 'sawtooth', f, dur, p, 0.8, 1.2, { type: 'lowpass', f: 420, q: 2 }, [-12, 0, 11]); break;
    case 'glass': sustained(v, 'triangle', f * 2, dur, p * 0.8, 0.6, 1, undefined, [-5, 5], [0.3, 8]); break;
    case 'organ':
      sustained(v, 'sine', f, dur, p, 0.08, 0.3, undefined, [0]);
      sustained(v, 'sine', f * 2, dur, p * 0.5, 0.08, 0.3, undefined, [0]);
      sustained(v, 'sine', f * 3, dur, p * 0.25, 0.08, 0.3, undefined, [0]);
      break;
    case 'strings':
    default: sustained(v, 'sawtooth', f, dur, p, 0.5, 0.8, { type: 'lowpass', f: 1500, q: 0.5 }, [-10, 3, 12], [5, 6]); break;
  }
}

function playBass(v: Voice, voice: string, f: number, dur: number, vel: number): void {
  switch (voice) {
    case 'sub': sustained(v, 'triangle', f, dur, 0.5 * vel, 0.02, 0.15, undefined, [0]); break;
    case 'pluck': tone(v, { type: 'triangle', f0: f, dur: Math.min(dur + 0.2, 0.8), peak: 0.55 * vel }); break;
    case 'saw':
    default: sustained(v, 'sawtooth', f, dur, 0.32 * vel, 0.01, 0.08, { type: 'lowpass', f: 350, q: 3, env: 3 }, [0, 7]); break;
  }
}

/** Toca um evento. `v.t` = início absoluto; spb = segundos por tempo. */
export function playEvent(v: Voice, spec: TrackSpec, ev: NoteEvent, spb: number): void {
  const dur = ev.dur * spb;
  const f = midiToFreq(ev.midi);
  const wet: Voice = { ...v, out: v.send };
  switch (ev.inst) {
    case 'pad': playPad(v, spec.pad ?? 'warm', f, dur, ev.vel); break;
    case 'bass': playBass(v, spec.bassVoice, f, dur, ev.vel); break;
    case 'arp': playLeadVoice(v, spec.arpVoice, f, dur * 0.9, ev.vel * 0.7); break;
    case 'lead': playLeadVoice(v, spec.lead ?? 'flute', f, dur, ev.vel); break;
    case 'counter': playLeadVoice(v, spec.counter ?? 'reed', f, dur, ev.vel * 0.7); break;
    case 'kick':
      tone(v, { type: 'sine', f0: 140, f1: 42, dur: 0.22, peak: 0.9 * ev.vel });
      noise(v, { dur: 0.015, peak: 0.25 * ev.vel, type: 'lowpass', f0: 3000 });
      break;
    case 'snare':
      noise(v, { dur: 0.16, peak: 0.45 * ev.vel, type: 'bandpass', f0: 2200, q: 0.7 });
      tone(v, { type: 'triangle', f0: 190, f1: 150, dur: 0.08, peak: 0.35 * ev.vel });
      if (spec.reverb > 0.2) noise(wet, { dur: 0.12, peak: 0.1 * ev.vel, type: 'bandpass', f0: 2200 });
      break;
    case 'hat':
      noise(v, { dur: 0.04, peak: 0.18 * ev.vel, type: 'highpass', f0: 7500 });
      break;
    case 'shaker':
      noise(v, { dur: 0.07, attack: 0.03, peak: 0.14 * ev.vel, type: 'bandpass', f0: 5500, q: 1.5 });
      break;
    case 'tom': {
      const tf = midiToFreq(ev.midi || 45);
      tone(v, { type: 'sine', f0: tf * 1.6, f1: tf, dur: 0.35, peak: 0.6 * ev.vel });
      noise(v, { dur: 0.05, peak: 0.12 * ev.vel, type: 'lowpass', f0: 1200 });
      if (spec.reverb > 0.4) tone(wet, { type: 'sine', f0: tf * 1.6, f1: tf, dur: 0.4, peak: 0.3 * ev.vel });
      break;
    }
    case 'crash':
      noise(v, { dur: 1.4, peak: 0.22 * ev.vel, type: 'highpass', f0: 5000, q: 0.5 });
      noise(wet, { dur: 1.6, peak: 0.12 * ev.vel, type: 'bandpass', f0: 6000, q: 0.5 });
      break;
  }
}
