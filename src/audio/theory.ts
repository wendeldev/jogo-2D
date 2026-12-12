// Teoria musical pura (sem Web Audio): escalas, progressões, PRNG por seed e geração
// procedural de compassos. Tudo aqui é determinístico e testável em Node.
//
// As composições são 100% originais: cada faixa é descrita por um TrackSpec (modo, andamento,
// progressão, instrumentação) e as notas são geradas por regras simples a partir de uma seed
// derivada do nome da faixa. Cada "ciclo" (frase) varia o motivo, mantendo a identidade.

export type ScaleName =
  | 'ionian' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'aeolian' | 'locrian'
  | 'harmonicMinor' | 'phrygianDominant';

/** Intervalos em semitons a partir da tônica. */
export const SCALES: Record<ScaleName, readonly number[]> = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
};

/** Converte um grau da escala (pode ser negativo ou > 7) em nota MIDI. */
export function degreeToMidi(root: number, scale: readonly number[], degree: number): number {
  const n = scale.length;
  const oct = Math.floor(degree / n);
  const idx = degree - oct * n;
  return root + oct * 12 + scale[idx]!;
}

export function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** A nota MIDI pertence à escala (em qualquer oitava)? */
export function inScale(midi: number, root: number, scale: readonly number[]): boolean {
  const pc = (((midi - root) % 12) + 12) % 12;
  return scale.includes(pc);
}

/** Graus da tríade construída sobre o grau dado (empilhamento de terças diatônicas). */
export function chordDegrees(degree: number): [number, number, number] {
  return [degree, degree + 2, degree + 4];
}

// ---------------------------------------------------------------- PRNG

/** Hash FNV-1a de 32 bits. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Gerador mulberry32: retorna função que produz floats em [0,1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFor(...parts: (string | number)[]): number {
  return hashString(parts.join('|'));
}

function pick<T>(r: () => number, arr: readonly T[]): T {
  return arr[Math.floor(r() * arr.length)]!;
}

// ---------------------------------------------------------------- Especificação das faixas

export type Instrument =
  | 'pad' | 'bass' | 'arp' | 'lead' | 'counter'
  | 'kick' | 'snare' | 'hat' | 'tom' | 'shaker' | 'crash';

export const PITCHED: ReadonlySet<Instrument> = new Set<Instrument>(['pad', 'bass', 'arp', 'lead', 'counter']);

export type LeadVoice = 'flute' | 'brass' | 'pluck' | 'bell' | 'choir' | 'reed' | 'square';
export type PadVoice = 'warm' | 'dark' | 'glass' | 'strings' | 'organ';
export type BassStyle = 'root' | 'bounce' | 'drone' | 'gallop' | 'pulse' | 'walk';
export type BassVoice = 'sub' | 'saw' | 'pluck';
export type ArpStyle = 'none' | 'up' | 'updown' | 'random' | 'broken';
export type DrumStyle = 'none' | 'folk' | 'march' | 'heavy' | 'tribal' | 'sparse' | 'fast' | 'shaker' | 'fanfare';

export interface NoteEvent {
  inst: Instrument;
  /** Início em tempos (beats) a partir do começo do compasso. */
  time: number;
  /** Duração em tempos. */
  dur: number;
  /** Nota MIDI (percussão: altura sugerida para tons; senão 0). */
  midi: number;
  /** Intensidade 0..1. */
  vel: number;
}

export interface TrackSpec {
  id: string;
  bpm: number;
  beatsPerBar: number;
  /** Tônica (MIDI) da região média. */
  root: number;
  scale: ScaleName;
  /** Grau (0-based) do acorde de cada compasso; repete ao longo da frase. */
  progression: readonly number[];
  /** Compassos por frase (ciclo de variação). */
  phraseBars: number;
  loop: boolean;
  /** Para faixas sem loop: total de compassos. */
  lengthBars?: number;
  pad: PadVoice | null;
  bass: BassStyle | null;
  bassVoice: BassVoice;
  arp: ArpStyle;
  arpVoice: LeadVoice;
  /** Notas de arpejo por tempo (1, 2, 3 ou 4). */
  arpRate: number;
  lead: LeadVoice | null;
  /** Probabilidade de nota por subdivisão (0..1). */
  leadDensity: number;
  /** Oitava da melodia relativa à tônica (+1 = uma acima). */
  leadOctave: number;
  counter: LeadVoice | null;
  drums: DrumStyle;
  /** 0 = reto, 1 = swing máximo nas colcheias fora do tempo. */
  swing: number;
  /** Envio para reverberação 0..1. */
  reverb: number;
  /** Envio para eco (delay) 0..1. */
  echo: number;
  /** Volume geral da faixa. */
  gain: number;
}

export const MUSIC_SPECS: Record<string, TrackSpec> = {
  // Título: épico e contemplativo, ré eólio, pads de cordas e sinos.
  titulo: {
    id: 'titulo', bpm: 70, beatsPerBar: 4, root: 62, scale: 'aeolian', progression: [0, 5, 2, 6],
    phraseBars: 8, loop: true, pad: 'strings', bass: 'drone', bassVoice: 'sub', arp: 'updown', arpVoice: 'bell',
    arpRate: 2, lead: 'choir', leadDensity: 0.35, leadOctave: 0, counter: null, drums: 'sparse', swing: 0,
    reverb: 0.55, echo: 0.2, gain: 0.8,
  },
  // Vila: alegre, sol mixolídio, dedilhado e flauta com ritmo folclórico saltitante.
  vila: {
    id: 'vila', bpm: 112, beatsPerBar: 4, root: 67, scale: 'mixolydian', progression: [0, 6, 3, 0],
    phraseBars: 8, loop: true, pad: 'warm', bass: 'bounce', bassVoice: 'pluck', arp: 'broken', arpVoice: 'pluck',
    arpRate: 2, lead: 'flute', leadDensity: 0.6, leadOctave: 0, counter: null, drums: 'folk', swing: 0.35,
    reverb: 0.25, echo: 0.1, gain: 0.75,
  },
  // Bosque: misterioso, mi dórico, arpejos esparsos e flauta com eco.
  bosque: {
    id: 'bosque', bpm: 86, beatsPerBar: 4, root: 64, scale: 'dorian', progression: [0, 3, 0, 6],
    phraseBars: 8, loop: true, pad: 'glass', bass: 'root', bassVoice: 'sub', arp: 'random', arpVoice: 'bell',
    arpRate: 2, lead: 'reed', leadDensity: 0.4, leadOctave: 0, counter: null, drums: 'shaker', swing: 0.15,
    reverb: 0.45, echo: 0.35, gain: 0.75,
  },
  // Catacumbas: lento e sombrio, lá frígio, drone grave e sinos distantes.
  catacumbas: {
    id: 'catacumbas', bpm: 56, beatsPerBar: 4, root: 57, scale: 'phrygian', progression: [0, 1, 0, 6],
    phraseBars: 8, loop: true, pad: 'dark', bass: 'drone', bassVoice: 'saw', arp: 'none', arpVoice: 'bell',
    arpRate: 1, lead: 'bell', leadDensity: 0.22, leadOctave: 0, counter: 'choir', drums: 'sparse', swing: 0,
    reverb: 0.65, echo: 0.3, gain: 0.85,
  },
  // Dunas: mi frígio dominante, percussão tribal, dedilhado ornamentado tipo alaúde.
  dunas: {
    id: 'dunas', bpm: 98, beatsPerBar: 4, root: 64, scale: 'phrygianDominant', progression: [0, 1, 0, 6],
    phraseBars: 8, loop: true, pad: 'organ', bass: 'drone', bassVoice: 'pluck', arp: 'none', arpVoice: 'pluck',
    arpRate: 2, lead: 'pluck', leadDensity: 0.7, leadOctave: 0, counter: 'reed', drums: 'tribal', swing: 0.1,
    reverb: 0.3, echo: 0.25, gain: 0.75,
  },
  // Cidadela: intensa, dó menor harmônico, galope no baixo, metais e percussão pesada.
  cidadela: {
    id: 'cidadela', bpm: 132, beatsPerBar: 4, root: 60, scale: 'harmonicMinor', progression: [0, 5, 6, 4],
    phraseBars: 8, loop: true, pad: 'strings', bass: 'gallop', bassVoice: 'saw', arp: 'up', arpVoice: 'square',
    arpRate: 4, lead: 'brass', leadDensity: 0.5, leadOctave: 0, counter: null, drums: 'heavy', swing: 0,
    reverb: 0.3, echo: 0, gain: 0.7,
  },
  // Picos: etéreo, fá lídio, sem bateria, coro e sinos de vidro.
  picos: {
    id: 'picos', bpm: 74, beatsPerBar: 3, root: 65, scale: 'lydian', progression: [0, 1, 0, 4],
    phraseBars: 8, loop: true, pad: 'glass', bass: 'root', bassVoice: 'sub', arp: 'updown', arpVoice: 'bell',
    arpRate: 3, lead: 'choir', leadDensity: 0.3, leadOctave: 0, counter: 'flute', drums: 'none', swing: 0,
    reverb: 0.7, echo: 0.4, gain: 0.75,
  },
  // Chefe: rápido e tenso, si menor harmônico, pulso em semicolcheias e bateria acelerada.
  chefe: {
    id: 'chefe', bpm: 156, beatsPerBar: 4, root: 59, scale: 'harmonicMinor', progression: [0, 0, 5, 4, 0, 1, 5, 4],
    phraseBars: 8, loop: true, pad: 'dark', bass: 'pulse', bassVoice: 'saw', arp: 'updown', arpVoice: 'square',
    arpRate: 4, lead: 'brass', leadDensity: 0.55, leadOctave: 0, counter: null, drums: 'fast', swing: 0,
    reverb: 0.2, echo: 0, gain: 0.7,
  },
  // Vitória: fanfarra curta em dó maior, toca uma vez.
  vitoria: {
    id: 'vitoria', bpm: 120, beatsPerBar: 4, root: 60, scale: 'ionian', progression: [0, 3, 4, 0],
    phraseBars: 4, loop: false, lengthBars: 4, pad: 'strings', bass: 'root', bassVoice: 'saw', arp: 'up', arpVoice: 'bell',
    arpRate: 4, lead: 'brass', leadDensity: 0.7, leadOctave: 0, counter: null, drums: 'fanfare', swing: 0,
    reverb: 0.4, echo: 0, gain: 0.8,
  },
};

export function barSeconds(spec: TrackSpec): number {
  return (spec.beatsPerBar * 60) / spec.bpm;
}

export function chordDegreeForBar(spec: TrackSpec, barIndex: number): number {
  const inPhrase = barIndex % spec.phraseBars;
  return spec.progression[inPhrase % spec.progression.length]!;
}

/** Desloca colcheias fora do tempo conforme o swing. */
function swingTime(spec: TrackSpec, t: number): number {
  const frac = t - Math.floor(t);
  if (Math.abs(frac - 0.5) < 1e-6) return t + spec.swing * (1 / 6);
  return t;
}

// ---------------------------------------------------------------- Motivo e variações

interface Motif {
  /** Onsets em colcheias dentro de 2 compassos. */
  rhythm: boolean[];
  /** Passos de contorno (graus) aplicados entre notas. */
  steps: number[];
}

function makeMotif(r: () => number, slots: number, density: number): Motif {
  const rhythm: boolean[] = [];
  for (let i = 0; i < slots; i++) {
    const strong = i % 2 === 0;
    rhythm.push(i === 0 || r() < (strong ? density + 0.2 : density * 0.6));
  }
  const steps: number[] = [];
  for (let i = 0; i < slots; i++) steps.push(pick(r, [-2, -1, -1, 0, 1, 1, 2, 3, -3]));
  return { rhythm, steps };
}

/** Motivo-base fixo de cada faixa (identidade), derivado só do id. */
function baseMotif(spec: TrackSpec): Motif {
  const r = mulberry32(seedFor(spec.id, 'motivo'));
  return makeMotif(r, spec.beatsPerBar * 2 * 2, spec.leadDensity);
}

function nearestChordTone(degree: number, chord: readonly number[], scaleLen: number): number {
  let best = degree;
  let bestD = Infinity;
  for (const c of chord) {
    for (let o = -2; o <= 2; o++) {
      const cand = c + o * scaleLen;
      const d = Math.abs(cand - degree);
      if (d < bestD) { bestD = d; best = cand; }
    }
  }
  return best;
}

// ---------------------------------------------------------------- Geração de compasso

/** Total de compassos da faixa (Infinity se em loop). */
export function trackLengthBars(spec: TrackSpec): number {
  return spec.loop ? Infinity : (spec.lengthBars ?? spec.phraseBars);
}

/**
 * Gera os eventos de um compasso. Determinístico: (spec, barIndex) → mesmos eventos.
 * O ciclo (frase) = floor(barIndex / phraseBars) controla as variações.
 */
export function generateBar(spec: TrackSpec, barIndex: number): NoteEvent[] {
  if (barIndex < 0 || barIndex >= trackLengthBars(spec)) return [];
  const scale = SCALES[spec.scale];
  const n = scale.length;
  const bpb = spec.beatsPerBar;
  const cycle = Math.floor(barIndex / spec.phraseBars);
  const inPhrase = barIndex % spec.phraseBars;
  const r = mulberry32(seedFor(spec.id, cycle, inPhrase));
  const cr = mulberry32(seedFor(spec.id, 'ciclo', cycle)); // decisões válidas para a frase toda
  const cycleTranspose = cycle === 0 ? 0 : pick(cr, [0, 0, 2, -1, 1, 4]);
  const cycleInvert = cycle > 0 && cr() < 0.3;
  const cycleDensity = cycle === 0 ? 0 : (cr() - 0.5) * 0.25;
  const chordDeg = chordDegreeForBar(spec, barIndex);
  const chord = chordDegrees(chordDeg);
  const isLastOfPhrase = inPhrase === spec.phraseBars - 1;
  const finalBar = !spec.loop && barIndex === trackLengthBars(spec) - 1;
  const ev: NoteEvent[] = [];
  const midiOf = (deg: number, octave: number) => degreeToMidi(spec.root + 12 * octave, scale, deg);

  // --- Pad: tríade sustentada pelo compasso inteiro.
  if (spec.pad) {
    for (const d of chord) ev.push({ inst: 'pad', time: 0, dur: bpb, midi: midiOf(d, -1), vel: 0.5 });
  }

  // --- Baixo.
  if (spec.bass) {
    const bassRoot = midiOf(chordDeg, -2);
    const fifth = midiOf(chordDeg + 4, -2);
    switch (spec.bass) {
      case 'drone':
        ev.push({ inst: 'bass', time: 0, dur: bpb, midi: bassRoot, vel: 0.7 });
        break;
      case 'root':
        ev.push({ inst: 'bass', time: 0, dur: bpb * 0.5, midi: bassRoot, vel: 0.75 });
        ev.push({ inst: 'bass', time: bpb * 0.5, dur: bpb * 0.5, midi: r() < 0.5 ? fifth : bassRoot, vel: 0.6 });
        break;
      case 'bounce':
        for (let b = 0; b < bpb; b++) {
          ev.push({ inst: 'bass', time: b, dur: 0.45, midi: b % 2 === 0 ? bassRoot : fifth, vel: b === 0 ? 0.85 : 0.65 });
        }
        break;
      case 'walk': {
        let d = chordDeg;
        for (let b = 0; b < bpb; b++) {
          ev.push({ inst: 'bass', time: b, dur: 0.9, midi: midiOf(d, -2), vel: 0.7 });
          d += pick(r, [1, 2, -1]);
        }
        break;
      }
      case 'gallop':
        for (let b = 0; b < bpb; b++) {
          ev.push({ inst: 'bass', time: b, dur: 0.4, midi: bassRoot, vel: 0.85 });
          ev.push({ inst: 'bass', time: b + 0.5, dur: 0.2, midi: bassRoot, vel: 0.6 });
          ev.push({ inst: 'bass', time: b + 0.75, dur: 0.2, midi: b === bpb - 1 ? fifth : bassRoot, vel: 0.6 });
        }
        break;
      case 'pulse':
        for (let s = 0; s < bpb * 4; s++) {
          const m = s % 8 === 6 ? fifth : bassRoot;
          ev.push({ inst: 'bass', time: s / 4, dur: 0.22, midi: m, vel: s % 4 === 0 ? 0.85 : 0.55 });
        }
        break;
    }
  }

  // --- Arpejo.
  if (spec.arp !== 'none') {
    const steps = bpb * spec.arpRate;
    const tones = [chord[0], chord[1], chord[2], chord[0] + n];
    const order: number[] = [];
    for (let i = 0; i < steps; i++) {
      switch (spec.arp) {
        case 'up': order.push(tones[i % tones.length]!); break;
        case 'updown': {
          const cyc = [0, 1, 2, 3, 2, 1];
          order.push(tones[cyc[i % cyc.length]!]!);
          break;
        }
        case 'broken': {
          const cyc = [0, 2, 1, 3];
          order.push(tones[cyc[i % cyc.length]!]!);
          break;
        }
        case 'random': order.push(pick(r, tones)); break;
      }
    }
    for (let i = 0; i < steps; i++) {
      if (spec.arp === 'random' && r() < 0.45) continue; // esparso, misterioso
      const t = swingTime(spec, i / spec.arpRate);
      ev.push({ inst: 'arp', time: t, dur: 1 / spec.arpRate, midi: midiOf(order[i]!, 0), vel: i % spec.arpRate === 0 ? 0.55 : 0.4 });
    }
  }

  // --- Melodia: motivo-base nos compassos A, variação nos A', material novo em B, cadência no fim.
  if (spec.lead) {
    const slots = bpb * 2; // colcheias
    const motif = baseMotif(spec);
    const half = inPhrase % 2; // qual metade do motivo de 2 compassos
    const section = Math.floor(inPhrase / 2) % 4; // 0=A,1=A',2=B,3=A''/cadência
    const fresh = makeMotif(r, slots, Math.min(0.95, spec.leadDensity + cycleDensity));
    let deg = nearestChordTone(chord[0] + n * spec.leadOctave + (section === 2 ? 2 : 0) + cycleTranspose, chord, n);
    if (finalBar || (isLastOfPhrase && spec.loop)) {
      // Cadência: notas longas terminando na fundamental/terça do acorde.
      const target = nearestChordTone(chord[0] + n * spec.leadOctave, chord, n);
      ev.push({ inst: 'lead', time: 0, dur: 1, midi: midiOf(target + 2, 0), vel: 0.6 });
      ev.push({ inst: 'lead', time: 1, dur: bpb - 1, midi: midiOf(target, 0), vel: 0.7 });
    } else {
      for (let s = 0; s < slots; s++) {
        let on: boolean;
        let step: number;
        if (section === 2) {
          on = fresh.rhythm[s]!;
          step = fresh.steps[s]!;
        } else {
          const ms = half * slots + s;
          on = motif.rhythm[ms]!;
          step = motif.steps[ms]!;
          if (section === 1 && r() < 0.25) on = !on && s % 2 === 1 ? true : on; // ornamentos
          if (section === 3 && s >= slots - 2) step = -step;
        }
        if (cycleInvert) step = -step;
        if (!on) continue;
        if (s > 0) deg += step;
        // Mantém a extensão e ancora tempos fortes em notas do acorde.
        const lo = n * spec.leadOctave - 2;
        const hi = n * spec.leadOctave + n + 2;
        if (deg < lo) deg += n;
        if (deg > hi) deg -= n;
        if (s % 4 === 0) deg = nearestChordTone(deg, chord, n);
        // Duração: até o próximo onset.
        let len = 1;
        while (s + len < slots && !(section === 2 ? fresh.rhythm[s + len] : motif.rhythm[half * slots + s + len])) len++;
        const t = swingTime(spec, s / 2);
        ev.push({ inst: 'lead', time: t, dur: Math.max(0.25, len / 2 - 0.05), midi: midiOf(deg, 0), vel: s % 4 === 0 ? 0.7 : 0.55 });
      }
    }
  }

  // --- Contracanto: notas longas na terça/quinta, uma oitava abaixo da melodia.
  if (spec.counter && (inPhrase % 2 === 1 || cycle % 2 === 1)) {
    const d = pick(r, [chord[1], chord[2]]);
    ev.push({ inst: 'counter', time: 0, dur: bpb / 2, midi: midiOf(d, -1), vel: 0.45 });
    ev.push({ inst: 'counter', time: bpb / 2, dur: bpb / 2, midi: midiOf(d + pick(r, [-1, 1, 0]), -1), vel: 0.4 });
  }

  // --- Percussão.
  pushDrums(spec, ev, r, inPhrase, isLastOfPhrase, barIndex, finalBar);

  // Garante ordem por tempo.
  ev.sort((a, b) => a.time - b.time);
  return ev;
}

function pushDrums(
  spec: TrackSpec, ev: NoteEvent[], r: () => number, inPhrase: number, fill: boolean, barIndex: number, finalBar: boolean,
): void {
  const bpb = spec.beatsPerBar;
  const add = (inst: Instrument, time: number, vel: number, midi = 0, dur = 0.25) =>
    ev.push({ inst, time: swingTime(spec, time), dur, midi, vel });
  switch (spec.drums) {
    case 'none':
      break;
    case 'shaker':
      for (let e = 0; e < bpb * 2; e++) if (r() < 0.8) add('shaker', e / 2, e % 2 === 0 ? 0.35 : 0.25);
      if (inPhrase % 4 === 0) add('tom', 0, 0.35, 45, 1);
      break;
    case 'folk':
      for (let b = 0; b < bpb; b++) {
        if (b % 2 === 0) add('kick', b, 0.75);
        else add('snare', b, 0.45);
        add('hat', b + 0.5, 0.25);
      }
      if (r() < 0.5) add('kick', bpb - 1.5, 0.5);
      if (fill) { add('snare', bpb - 0.5, 0.4); add('snare', bpb - 0.25, 0.5); }
      break;
    case 'march':
      for (let b = 0; b < bpb; b++) add(b % 2 === 0 ? 'kick' : 'snare', b, 0.6);
      break;
    case 'heavy':
      if (inPhrase === 0) add('crash', 0, 0.6, 0, 2);
      for (let b = 0; b < bpb; b++) {
        add('kick', b, 0.95);
        if (b % 2 === 1) add('snare', b, 0.85);
        add('hat', b + 0.5, 0.35);
        if (r() < 0.35) add('kick', b + 0.75, 0.6);
      }
      if (fill) for (let s = 0; s < 4; s++) add('tom', bpb - 1 + s / 4, 0.7, 50 - s * 3);
      break;
    case 'tribal': {
      const pat = [0, 0.75, 1.5, 2, 2.75, 3.5];
      for (const t of pat) if (t < bpb) add('tom', t, t % 1 === 0 ? 0.8 : 0.55, t % 2 === 0 ? 43 : 50);
      for (let s = 0; s < bpb * 4; s++) add('shaker', s / 4, s % 2 === 0 ? 0.3 : 0.18);
      if (fill) for (let s = 0; s < 6; s++) add('tom', bpb - 1.5 + s / 4, 0.6, 55 - s * 2);
      break;
    }
    case 'sparse':
      if (inPhrase % 2 === 0) add('tom', 0, 0.55, 38, 1.5);
      if (r() < 0.4) add('tom', bpb - 1, 0.3, 41, 1);
      if (barIndex % 4 === 3) add('shaker', bpb - 0.5, 0.2);
      break;
    case 'fast':
      if (inPhrase === 0) add('crash', 0, 0.55, 0, 2);
      for (let b = 0; b < bpb; b++) {
        add('kick', b, 0.95);
        add('kick', b + 0.5, 0.55);
        if (b % 2 === 1) add('snare', b, 0.9);
      }
      for (let s = 0; s < bpb * 4; s++) add('hat', s / 4, s % 2 === 0 ? 0.3 : 0.18);
      if (fill) for (let s = 0; s < 8; s++) add('snare', bpb - 2 + s / 4, 0.4 + s * 0.07);
      break;
    case 'fanfare':
      if (finalBar) { add('crash', 0, 0.7, 0, 3); add('kick', 0, 0.9); add('tom', 0, 0.7, 45, 1); break; }
      for (let b = 0; b < bpb; b++) add(b === 0 ? 'kick' : 'snare', b, b === 0 ? 0.9 : 0.45);
      add('snare', bpb - 0.5, 0.4);
      add('snare', bpb - 0.25, 0.5);
      break;
  }
}
