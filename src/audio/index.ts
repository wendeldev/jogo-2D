// Áudio de "Lâminas de Kardavel": tudo sintetizado em tempo real com Web Audio API.
// Sem AudioContext (Node/testes) todas as chamadas viram no-op silencioso.
import type { AudioApi } from '../render/contracts';
import { AudioEngine } from './engine';
import { SFX } from './sfx';
import { MUSIC_SPECS } from './theory';

export { AudioEngine } from './engine';
export { SFX } from './sfx';
export { MUSIC_SPECS } from './theory';

type CtxCtor = new (opts?: AudioContextOptions) => AudioContext;

function findAudioContext(): CtxCtor | null {
  const g = globalThis as unknown as { AudioContext?: CtxCtor; webkitAudioContext?: CtxCtor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/** Lista de efeitos implementados (para testes/depuração). */
export function implementedSfx(): string[] {
  return Object.keys(SFX);
}

/** Lista de faixas implementadas (para testes/depuração). */
export function implementedTracks(): string[] {
  return Object.keys(MUSIC_SPECS);
}

export interface AudioDebugApi extends AudioApi {
  /** Motor interno (null antes do unlock ou sem Web Audio). */
  readonly engine: AudioEngine | null;
}

export function createAudio(): AudioDebugApi {
  const Ctor = findAudioContext();
  let ctx: AudioContext | null = null;
  let engine: AudioEngine | null = null;
  let pendingTrack: string | null = null;
  const pendingVolumes: { master?: number; music?: number; sfx?: number } = {};
  let hidden = false;

  /** Inicia a música pendente e retoma o agendador. */
  const flushPending = () => {
    if (!engine) return;
    if (pendingTrack !== null) { engine.music(pendingTrack); pendingTrack = null; }
    engine.resume();
    engine.tick();
  };

  const onVisibility = () => {
    if (typeof document === 'undefined') return;
    hidden = document.hidden;
    if (!ctx || !engine) return;
    if (hidden) {
      engine.pause();
      void ctx.suspend().catch(() => undefined);
    } else {
      void ctx.resume().then(flushPending).catch(() => undefined);
    }
  };
  if (Ctor && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', onVisibility);
  }

  const api: AudioDebugApi = {
    get engine() { return engine; },

    unlock() {
      if (!Ctor) return;
      try {
        if (!ctx) {
          ctx = new Ctor({ latencyHint: 'interactive' });
          engine = new AudioEngine(ctx);
          engine.setVolumes(pendingVolumes);
          // Buffer silencioso: necessário em alguns navegadores móveis para destravar.
          const b = ctx.createBuffer(1, 1, ctx.sampleRate);
          const s = ctx.createBufferSource();
          s.buffer = b;
          s.connect(ctx.destination);
          s.start();
        }
        if (ctx.state !== 'running') {
          if (!hidden) void ctx.resume().then(flushPending).catch(() => undefined);
        } else {
          flushPending();
        }
      } catch {
        // Sem áudio disponível: segue em silêncio.
        ctx = null;
        engine = null;
      }
    },

    sfx(name, opts) {
      if (!engine || !ctx || ctx.state !== 'running') return;
      try { engine.playSfx(name, opts); } catch { /* ignora */ }
    },

    music(track) {
      if (!engine || !ctx || ctx.state !== 'running') {
        pendingTrack = track;
        // Se o contexto existe mas está suspenso, aplicar null imediatamente também.
        if (engine && track === null) engine.music(null);
        return;
      }
      try { engine.music(track); } catch { /* ignora */ }
    },

    setVolumes(v) {
      Object.assign(pendingVolumes, v);
      engine?.setVolumes(v);
    },
  };
  return api;
}
