// Motor de áudio: barramentos, efeitos com limite de vozes e agendador da música com lookahead.
import { SFX } from './sfx';
import { playEvent } from './instruments';
import { makeImpulse, makeNoiseBuffer, type Voice } from './synth';
import { MUSIC_SPECS, barSeconds, generateBar, trackLengthBars, type NoteEvent, type TrackSpec } from './theory';

export const MAX_VOICES = 24;
export const REPEAT_WINDOW = 0.03; // s
export const CROSSFADE = 1.5; // s
const LOOKAHEAD = 0.12; // s
const TICK_MS = 25;

export interface SfxOpts { pan?: number; volume?: number; pitch?: number }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Uma faixa tocando: gera compassos e agenda notas pouco à frente do relógio. */
class TrackPlayer {
  readonly out: GainNode;
  private readonly wet: GainNode;
  private readonly spb: number;
  private barIndex = 0;
  private barStart: number;
  private queue: { abs: number; ev: NoteEvent }[] = [];
  private qi = 0;
  stopped = false;
  finished = false;

  constructor(private readonly eng: AudioEngine, readonly spec: TrackSpec, start: number) {
    const ctx = eng.ctx;
    this.spb = 60 / spec.bpm;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(eng.musicBus);
    this.wet = ctx.createGain();
    this.wet.gain.value = 1;
    this.out.connect(this.wet);
    // O envio molhado sai do próprio volume da faixa (respeita crossfade).
    const rv = ctx.createGain();
    rv.gain.value = spec.reverb;
    this.wet.connect(rv);
    rv.connect(eng.reverbIn);
    if (spec.echo > 0) {
      const ec = ctx.createGain();
      ec.gain.value = spec.echo;
      this.wet.connect(ec);
      ec.connect(eng.echoIn);
    }
    this.barStart = start;
  }

  fadeIn(t: number, dur: number): void {
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(this.spec.gain, t + dur);
  }

  fadeOut(t: number, dur: number): void {
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + dur);
    this.stopped = true;
  }

  dispose(): void {
    try { this.out.disconnect(); this.wet.disconnect(); } catch { /* já desconectado */ }
  }

  private voice(t: number): Voice {
    return { ctx: this.eng.ctx, out: this.out, send: this.out, noise: this.eng.noise, t, p: 1 };
  }

  /** Agenda tudo que começa antes de `horizon`. */
  schedule(now: number, horizon: number): void {
    if (this.stopped || this.finished) return;
    const barDur = barSeconds(this.spec);
    // Se o relógio passou muito do previsto (aba congelada), ressincroniza no próximo compasso.
    if (this.barStart < now - barDur) {
      this.barStart = now + 0.05;
      this.queue = [];
      this.qi = 0;
    }
    for (;;) {
      while (this.qi < this.queue.length && this.queue[this.qi]!.abs < horizon) {
        const { abs, ev } = this.queue[this.qi++]!;
        if (abs >= now - 0.02) playEvent(this.voice(Math.max(abs, now)), this.spec, ev, this.spb);
      }
      if (this.qi < this.queue.length) break;
      if (this.barStart >= horizon) break;
      if (this.barIndex >= trackLengthBars(this.spec)) { this.finished = true; break; }
      const evs = generateBar(this.spec, this.barIndex);
      this.queue = evs.map((ev) => ({ abs: this.barStart + ev.time * this.spb, ev }));
      this.qi = 0;
      this.barIndex++;
      this.barStart += barDur;
    }
  }

  /** Para renderização offline: agenda `bars` compassos de uma vez. */
  scheduleAll(bars: number): void {
    const n = Math.min(bars, trackLengthBars(this.spec));
    for (let b = 0; b < n; b++) {
      for (const ev of generateBar(this.spec, b)) {
        playEvent(this.voice(this.barStart + ev.time * this.spb), this.spec, ev, this.spb);
      }
      this.barStart += barSeconds(this.spec);
    }
    this.barIndex = n;
  }
}

export class AudioEngine {
  readonly master: GainNode;
  readonly musicBus: GainNode;
  readonly sfxBus: GainNode;
  readonly reverbIn: GainNode;
  readonly echoIn: GainNode;
  readonly analyser: AnalyserNode;
  readonly noise: AudioBuffer;
  private readonly sfxSend: GainNode;
  private readonly hasPanner: boolean;
  private readonly offline: boolean;
  private voices: number[] = []; // instantes de término das vozes ativas
  private lastPlayed = new Map<string, number>();
  private current: TrackPlayer | null = null;
  private fading: TrackPlayer[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private vol = { master: 0.8, music: 0.6, sfx: 0.9 };

  constructor(readonly ctx: BaseAudioContext) {
    this.noise = makeNoiseBuffer(ctx, 3);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.connect(comp);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    comp.connect(this.analyser);
    comp.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);

    // Reverberação compartilhada (convolução com impulso sintético).
    const conv = ctx.createConvolver();
    conv.buffer = makeImpulse(ctx, 2.4, 3);
    this.reverbIn = ctx.createGain();
    this.reverbIn.gain.value = 0.5;
    this.reverbIn.connect(conv);
    const revOut = ctx.createGain();
    revOut.gain.value = 0.6;
    conv.connect(revOut);
    // Eco simples com realimentação filtrada.
    this.echoIn = ctx.createGain();
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = 0.36;
    const fb = ctx.createGain();
    fb.gain.value = 0.35;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2500;
    this.echoIn.connect(delay);
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    const echoOut = ctx.createGain();
    echoOut.gain.value = 0.5;
    lp.connect(echoOut);
    // Retornos de efeito da música passam pelo barramento de música; os de SFX, pelo de SFX.
    revOut.connect(this.musicBus);
    echoOut.connect(this.musicBus);
    this.sfxSend = ctx.createGain();
    this.sfxSend.gain.value = 0.6;
    const sfxConv = ctx.createConvolver();
    sfxConv.buffer = makeImpulse(ctx, 1.6, 3.5);
    this.sfxSend.connect(sfxConv);
    sfxConv.connect(this.sfxBus);
    this.offline = 'startRendering' in ctx;
    this.hasPanner = typeof (ctx as AudioContext).createStereoPanner === 'function';
    this.applyVolumes();
  }

  setVolumes(v: { master?: number; music?: number; sfx?: number }): void {
    if (v.master !== undefined && Number.isFinite(v.master)) this.vol.master = clamp01(v.master);
    if (v.music !== undefined && Number.isFinite(v.music)) this.vol.music = clamp01(v.music);
    if (v.sfx !== undefined && Number.isFinite(v.sfx)) this.vol.sfx = clamp01(v.sfx);
    this.applyVolumes();
  }

  private applyVolumes(): void {
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.vol.music, t, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.02);
  }

  /** Toca um efeito. Retorna false se descartado (desconhecido, limite de vozes ou repetição). */
  playSfx(name: string, opts: SfxOpts = {}, when?: number): boolean {
    const fn = SFX[name];
    if (!fn) return false;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const t = Math.max(now, when ?? now) + 0.005;
    this.voices = this.voices.filter((end) => end > now);
    if (this.voices.length >= MAX_VOICES) return false;
    const last = this.lastPlayed.get(name);
    if (when === undefined && last !== undefined && t - last < REPEAT_WINDOW) return false;
    this.lastPlayed.set(name, t);
    const vol = clamp01(opts.volume ?? 1);
    if (vol <= 0) return false;
    // Pequena variação aleatória de altura (±4%) para não cansar.
    const pitch = Math.min(4, Math.max(0.25, (opts.pitch ?? 1) * (1 + (Math.random() * 2 - 1) * 0.04)));
    const g = ctx.createGain();
    g.gain.value = vol;
    let tail: AudioNode = g;
    if (this.hasPanner && opts.pan !== undefined && opts.pan !== 0) {
      const p = (ctx as AudioContext).createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      g.connect(p);
      tail = p;
    }
    tail.connect(this.sfxBus);
    const send = ctx.createGain();
    send.gain.value = vol;
    send.connect(this.sfxSend);
    let dur = 0.5;
    try {
      dur = fn({ ctx, out: g, send, noise: this.noise, t, p: pitch });
    } catch {
      // Falhas de síntese nunca devem derrubar o jogo.
    }
    const end = t + dur + 0.1;
    this.voices.push(end);
    // Libera os nós de saída quando a voz termina (só em contexto em tempo real).
    if (!this.offline) {
      setTimeout(() => {
        try { tail.disconnect(); send.disconnect(); } catch { /* ignora */ }
      }, (end - now + 0.5) * 1000);
    }
    return true;
  }

  /** Troca de faixa com crossfade. null = silêncio. */
  music(track: string | null): void {
    const spec = track ? MUSIC_SPECS[track] : undefined;
    if (this.current && spec && this.current.spec.id === spec.id && !this.current.finished) return;
    const now = this.ctx.currentTime;
    if (this.current) {
      const old = this.current;
      old.fadeOut(now, CROSSFADE);
      this.fading.push(old);
      setTimeout(() => {
        old.dispose();
        this.fading = this.fading.filter((p) => p !== old);
      }, (CROSSFADE + 0.5) * 1000);
      this.current = null;
    }
    if (!spec) return;
    const p = new TrackPlayer(this, spec, now + 0.1);
    // Primeira faixa entra mais rápido; trocas usam crossfade completo.
    p.fadeIn(now, this.fading.length ? CROSSFADE : 0.3);
    this.current = p;
    this.ensureTimer();
    this.tick();
  }

  currentTrack(): string | null {
    return this.current?.spec.id ?? null;
  }

  private ensureTimer(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  private stopTimer(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  tick(): void {
    const ctx = this.ctx as AudioContext;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (this.current) this.current.schedule(now, now + LOOKAHEAD);
    if (!this.current || this.current.finished) {
      if (this.fading.length === 0) this.stopTimer();
    }
  }

  /** Pausa o agendador (ex.: aba oculta). */
  pause(): void { this.stopTimer(); }

  resume(): void { if (this.current && !this.current.finished) this.ensureTimer(); }

  /** Renderização offline: agenda `bars` compassos de uma faixa a partir de t=0. */
  renderTrackOffline(track: string, bars: number): boolean {
    const spec = MUSIC_SPECS[track];
    if (!spec) return false;
    const p = new TrackPlayer(this, spec, 0.05);
    p.out.gain.value = spec.gain;
    p.scheduleAll(bars);
    return true;
  }

  dispose(): void {
    this.stopTimer();
    this.current?.dispose();
    for (const p of this.fading) p.dispose();
  }
}
