import { describe, expect, it } from 'vitest';
import { MUSIC_TRACKS, SFX_NAMES } from '../../src/render/contracts';
import { createAudio, implementedSfx, implementedTracks } from '../../src/audio';
import {
  MUSIC_SPECS, PITCHED, SCALES, barSeconds, chordDegrees, degreeToMidi, generateBar, hashString, inScale,
  midiToFreq, mulberry32, trackLengthBars,
} from '../../src/audio/theory';

describe('teoria musical', () => {
  it('converte graus em MIDI com dobra de oitava', () => {
    const maj = SCALES.ionian;
    expect(degreeToMidi(60, maj, 0)).toBe(60);
    expect(degreeToMidi(60, maj, 2)).toBe(64);
    expect(degreeToMidi(60, maj, 7)).toBe(72);
    expect(degreeToMidi(60, maj, -1)).toBe(59);
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(chordDegrees(4)).toEqual([4, 6, 8]);
  });

  it('PRNG é determinístico por seed', () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    const c = mulberry32(124);
    const sa = Array.from({ length: 10 }, a);
    expect(sa).toEqual(Array.from({ length: 10 }, b));
    expect(sa).not.toEqual(Array.from({ length: 10 }, c));
    expect(sa.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(hashString('vila')).toBe(hashString('vila'));
  });

  it('todas as faixas do contrato têm especificação', () => {
    for (const t of MUSIC_TRACKS) expect(MUSIC_SPECS[t], t).toBeDefined();
    expect(implementedTracks().sort()).toEqual([...MUSIC_TRACKS].sort());
  });

  for (const track of MUSIC_TRACKS) {
    describe(`faixa ${track}`, () => {
      const spec = MUSIC_SPECS[track]!;
      const bars = Math.min(trackLengthBars(spec), spec.phraseBars * 3);

      it('é determinística', () => {
        for (let b = 0; b < bars; b++) expect(generateBar(spec, b)).toEqual(generateBar(spec, b));
      });

      it('notas dentro da escala e eventos válidos', () => {
        const scale = SCALES[spec.scale];
        for (let b = 0; b < bars; b++) {
          const ev = generateBar(spec, b);
          expect(ev.length).toBeGreaterThan(0);
          for (const e of ev) {
            expect(Number.isFinite(e.time) && Number.isFinite(e.dur) && Number.isFinite(e.midi)).toBe(true);
            expect(e.time).toBeGreaterThanOrEqual(0);
            expect(e.time).toBeLessThan(spec.beatsPerBar);
            expect(e.dur).toBeGreaterThan(0);
            expect(e.vel).toBeGreaterThan(0);
            expect(e.vel).toBeLessThanOrEqual(1);
            if (PITCHED.has(e.inst)) {
              expect(inScale(e.midi, spec.root, scale), `${track} compasso ${b} ${e.inst} ${e.midi}`).toBe(true);
              expect(e.midi).toBeGreaterThanOrEqual(24);
              expect(e.midi).toBeLessThanOrEqual(100);
            }
          }
        }
      });

      it('duração do compasso coerente com o andamento', () => {
        expect(barSeconds(spec)).toBeCloseTo((spec.beatsPerBar * 60) / spec.bpm);
        expect(barSeconds(spec)).toBeGreaterThan(1);
        expect(barSeconds(spec)).toBeLessThan(6);
      });

      it('frases variam entre ciclos (mesma identidade, não idênticas)', () => {
        if (!spec.loop) return;
        const lead = (c: number) => Array.from({ length: spec.phraseBars }, (_, i) =>
          generateBar(spec, c * spec.phraseBars + i).map((e) => `${e.inst}${e.midi}@${e.time}`).join(',')).join('|');
        const variants = new Set([lead(0), lead(1), lead(2), lead(3)]);
        expect(variants.size).toBeGreaterThan(1);
      });
    });
  }

  it('vitória é curta e termina', () => {
    const v = MUSIC_SPECS.vitoria!;
    expect(v.loop).toBe(false);
    expect(trackLengthBars(v) * barSeconds(v)).toBeLessThan(12);
    expect(generateBar(v, trackLengthBars(v))).toEqual([]);
  });

  it('faixas têm identidades distintas', () => {
    const sig = new Set(MUSIC_TRACKS.map((t) => {
      const s = MUSIC_SPECS[t]!;
      return `${s.scale}-${s.bpm}-${s.root}-${s.drums}`;
    }));
    expect(sig.size).toBe(MUSIC_TRACKS.length);
  });
});

describe('API de áudio em Node', () => {
  it('todos os SFX_NAMES estão implementados', () => {
    const impl = new Set(implementedSfx());
    for (const n of SFX_NAMES) expect(impl.has(n), n).toBe(true);
  });

  it('createAudio() não lança sem AudioContext', () => {
    const a = createAudio();
    expect(() => {
      a.sfx('hit');
      a.music('vila');
      a.unlock();
      for (const n of SFX_NAMES) a.sfx(n, { pan: 0.5, volume: 0.5, pitch: 1.2 });
      for (const t of MUSIC_TRACKS) a.music(t);
      a.music(null);
      a.sfx('inexistente');
      a.setVolumes({ master: 0.5, music: 2, sfx: -1 });
    }).not.toThrow();
    expect(a.engine).toBeNull();
  });
});
