// Blocos básicos de síntese com Web Audio, usados pelos efeitos e pelos instrumentos.
// Nenhum código aqui é executado na importação: só funções que recebem um contexto.

export interface Voice {
  ctx: BaseAudioContext;
  /** Destino seco. */
  out: AudioNode;
  /** Envio para reverberação (pode ser o mesmo nó que out). */
  send: AudioNode;
  noise: AudioBuffer;
  /** Instante inicial (segundos do contexto). */
  t: number;
  /** Multiplicador de altura. */
  p: number;
}

const MIN = 0.0001;

/** Envelope AD (ataque linear, decaimento exponencial). */
export function envAD(g: AudioParam, t: number, attack: number, peak: number, dur: number): void {
  g.setValueAtTime(MIN, t);
  g.linearRampToValueAtTime(Math.max(MIN, peak), t + Math.max(0.001, attack));
  g.exponentialRampToValueAtTime(MIN, t + Math.max(attack + 0.005, dur));
}

/** Envelope ADSR simples com sustain até `hold` e release. */
export function envASR(g: AudioParam, t: number, attack: number, peak: number, hold: number, release: number): void {
  g.setValueAtTime(MIN, t);
  g.linearRampToValueAtTime(Math.max(MIN, peak), t + Math.max(0.001, attack));
  g.setValueAtTime(Math.max(MIN, peak), t + Math.max(attack, hold));
  g.exponentialRampToValueAtTime(MIN, t + Math.max(attack, hold) + Math.max(0.01, release));
}

export interface ToneOpts {
  type?: OscillatorType;
  f0: number;
  f1?: number;
  t?: number;          // atraso relativo a v.t
  dur: number;
  peak: number;
  attack?: number;
  detune?: number;
  dest?: AudioNode;
  /** Filtro opcional após o oscilador. */
  filter?: { type: BiquadFilterType; f0: number; f1?: number; q?: number };
  /** Vibrato: [taxa Hz, profundidade em cents]. */
  vibrato?: [number, number];
  /** Varredura linear em vez de exponencial. */
  linear?: boolean;
}

/** Oscilador com envelope e varredura de frequência. */
export function tone(v: Voice, o: ToneOpts): void {
  const { ctx } = v;
  const t = v.t + (o.t ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  const f0 = Math.max(1, o.f0 * v.p);
  osc.frequency.setValueAtTime(f0, t);
  if (o.f1 !== undefined) {
    const f1 = Math.max(1, o.f1 * v.p);
    if (o.linear) osc.frequency.linearRampToValueAtTime(f1, t + o.dur);
    else osc.frequency.exponentialRampToValueAtTime(f1, t + o.dur);
  }
  if (o.detune) osc.detune.value = o.detune;
  const g = ctx.createGain();
  envAD(g.gain, t, o.attack ?? 0.005, o.peak, o.dur);
  let node: AudioNode = osc;
  if (o.filter) {
    const f = ctx.createBiquadFilter();
    f.type = o.filter.type;
    f.Q.value = o.filter.q ?? 0.7;
    f.frequency.setValueAtTime(o.filter.f0, t);
    if (o.filter.f1 !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(10, o.filter.f1), t + o.dur);
    node.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(o.dest ?? v.out);
  let lfo: OscillatorNode | null = null;
  if (o.vibrato) {
    lfo = ctx.createOscillator();
    lfo.frequency.value = o.vibrato[0];
    const lg = ctx.createGain();
    lg.gain.value = o.vibrato[1];
    lfo.connect(lg);
    lg.connect(osc.detune);
    lfo.start(t);
    lfo.stop(t + o.dur + 0.05);
  }
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

export interface NoiseOpts {
  t?: number;
  dur: number;
  peak: number;
  attack?: number;
  type: BiquadFilterType;
  f0: number;
  f1?: number;
  q?: number;
  dest?: AudioNode;
  rate?: number;
}

/** Rajada de ruído branco filtrado com varredura. */
export function noise(v: Voice, o: NoiseOpts): void {
  const { ctx } = v;
  const t = v.t + (o.t ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = v.noise;
  src.playbackRate.value = o.rate ?? 1;
  const f = ctx.createBiquadFilter();
  f.type = o.type;
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(Math.max(10, o.f0 * v.p), t);
  if (o.f1 !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(10, o.f1 * v.p), t + o.dur);
  const g = ctx.createGain();
  envAD(g.gain, t, o.attack ?? 0.003, o.peak, o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(o.dest ?? v.out);
  const offset = Math.random() * Math.max(0, v.noise.duration - o.dur - 0.1);
  src.start(t, offset);
  src.stop(t + o.dur + 0.05);
}

/** Sino FM: portadora senoidal modulada por razão inarmônica. */
export function bell(v: Voice, f: number, t: number, dur: number, peak: number, ratio = 3.5, index = 2, dest?: AudioNode): void {
  const { ctx } = v;
  const t0 = v.t + t;
  const freq = f * v.p;
  const car = ctx.createOscillator();
  car.frequency.value = freq;
  const mod = ctx.createOscillator();
  mod.frequency.value = freq * ratio;
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(freq * index, t0);
  mg.gain.exponentialRampToValueAtTime(Math.max(1, freq * 0.05), t0 + dur);
  mod.connect(mg);
  mg.connect(car.frequency);
  const g = ctx.createGain();
  envAD(g.gain, t0, 0.002, peak, dur);
  car.connect(g);
  g.connect(dest ?? v.out);
  car.start(t0);
  mod.start(t0);
  car.stop(t0 + dur + 0.05);
  mod.stop(t0 + dur + 0.05);
}

/** Curva de distorção suave (tanh). */
export function makeDrive(ctx: BaseAudioContext, amount: number): WaveShaperNode {
  const ws = ctx.createWaveShaper();
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  ws.curve = curve;
  ws.oversample = '2x';
  return ws;
}

/** Buffer de ruído branco (mono). */
export function makeNoiseBuffer(ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** Resposta ao impulso sintética para reverberação (ruído com decaimento exponencial). */
export function makeImpulse(ctx: BaseAudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}
