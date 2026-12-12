// Bancada de teste do áudio: botões para ouvir cada SFX/faixa e funções de
// renderização offline usadas pelo teste automatizado (Playwright).
import { MUSIC_TRACKS, SFX_NAMES } from '../src/render/contracts';
import { AudioEngine, createAudio } from '../src/audio';
import { MUSIC_SPECS, barSeconds } from '../src/audio/theory';

interface Stats { name: string; rms: number; peak: number; nan: boolean; seconds: number }

function analyse(name: string, buf: AudioBuffer): Stats {
  let sum = 0;
  let peak = 0;
  let nan = false;
  let n = 0;
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const x = d[i]!;
      if (!Number.isFinite(x)) { nan = true; continue; }
      sum += x * x;
      n++;
      if (Math.abs(x) > peak) peak = Math.abs(x);
    }
  }
  return { name, rms: Math.sqrt(sum / Math.max(1, n)), peak, nan, seconds: buf.duration };
}

async function renderSfx(name: string): Promise<Stats> {
  const sr = 22050;
  const ctx = new OfflineAudioContext(2, sr * 3, sr);
  const eng = new AudioEngine(ctx);
  eng.playSfx(name, { pan: 0.3 }, 0);
  return analyse(name, await ctx.startRendering());
}

async function renderTrack(track: string): Promise<Stats> {
  const spec = MUSIC_SPECS[track]!;
  const sr = 22050;
  const bars = spec.loop ? 4 : spec.lengthBars ?? 4;
  const secs = bars * barSeconds(spec) + 2;
  const ctx = new OfflineAudioContext(2, Math.ceil(sr * secs), sr);
  const eng = new AudioEngine(ctx);
  eng.renderTrackOffline(track, bars);
  return analyse(track, await ctx.startRendering());
}

async function runOffline(): Promise<{ sfx: Stats[]; music: Stats[] }> {
  const sfx: Stats[] = [];
  for (const n of SFX_NAMES) sfx.push(await renderSfx(n));
  const music: Stats[] = [];
  for (const t of MUSIC_TRACKS) music.push(await renderTrack(t));
  return { sfx, music };
}

const audio = createAudio();

/** Teste "ao vivo": após o clique, mede o RMS na saída do analisador. */
async function runLive(): Promise<Record<string, unknown>> {
  const eng = audio.engine;
  if (!eng) return { error: 'sem engine' };
  const an = eng.analyser;
  const buf = new Float32Array(an.fftSize);
  const measure = async (ms: number) => {
    let max = 0;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      an.getFloatTimeDomainData(buf);
      let s = 0;
      for (const x of buf) s += x * x;
      max = Math.max(max, Math.sqrt(s / buf.length));
      await new Promise((r) => setTimeout(r, 50));
    }
    return max;
  };
  const out: Record<string, unknown> = { state: (eng.ctx as AudioContext).state, track: eng.currentTrack() };
  out.musicRms = await measure(2500);
  audio.sfx('hit');
  audio.sfx('hit'); // repetição imediata: deve ser descartada
  out.sfxRms = await measure(300);
  audio.music('chefe');
  out.trackAfter = eng.currentTrack();
  out.chefeRms = await measure(2500);
  audio.setVolumes({ master: 0 });
  await new Promise((r) => setTimeout(r, 300));
  out.mutedRms = await measure(300);
  audio.setVolumes({ master: 0.8 });
  audio.music(null);
  return out;
}

const w = window as unknown as Record<string, unknown>;
w.runOffline = runOffline;
w.runLive = runLive;
w.audio = audio;

// Interface manual.
audio.music('titulo'); // pendente até destravar
const log = document.getElementById('log')!;
document.getElementById('unlock')!.addEventListener('click', () => { audio.unlock(); log.textContent = 'destravado'; });
const mk = (parent: string, label: string, fn: () => void) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => { audio.unlock(); fn(); };
  document.getElementById(parent)!.appendChild(b);
};
for (const n of SFX_NAMES) mk('sfx', n, () => audio.sfx(n, { pan: Math.random() * 2 - 1 }));
for (const t of MUSIC_TRACKS) mk('music', t, () => audio.music(t));
mk('music', '(silêncio)', () => audio.music(null));
