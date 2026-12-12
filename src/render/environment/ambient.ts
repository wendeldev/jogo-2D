// Partículas ambientais por tema (contagem limitada pela qualidade) que acompanham a câmera.
import { Color4, ParticleSystem, Scene, Vector3, type Texture } from '@babylonjs/core';
import type { Quality } from '../contracts';
import type { ParticleKind, ThemeDef } from './themes';
import { leafTexture, streakTexture } from './textures';

export interface AmbientHandle { update(camX: number, camY: number): void; dispose(): void; total: number }

/** Orçamento total de partículas ambientais por qualidade (baixa < 150 com portais incluídos). */
export const AMBIENT_BUDGET: Record<Quality, number> = { baixa: 90, media: 280, alta: 560 };

export function buildAmbient(scene: Scene, th: ThemeDef, quality: Quality, dot: Texture): AmbientHandle {
  const own: { dispose(): void }[] = [];
  const emitter = new Vector3(0, 0, 0);
  const budget = AMBIENT_BUDGET[quality];
  let leaf: Texture | null = null, streak: Texture | null = null;
  let total = 0;
  for (const { kind, share } of th.particles) {
    const cap = Math.max(10, Math.floor(budget * share));
    total += cap;
    const ps = new ParticleSystem('env_amb_' + kind, cap, scene);
    ps.emitter = emitter;
    ps.updateSpeed = 1 / 60;
    ps.isLocal = false;
    const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, d1: Vector3, d2: Vector3) => {
      ps.createBoxEmitter(d1, d2, new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
    };
    const col = (a: string, b: string, alpha: number, dead = 0) => {
      const c1 = Color4.FromHexString(a + 'ff'), c2 = Color4.FromHexString(b + 'ff');
      ps.color1 = new Color4(c1.r, c1.g, c1.b, alpha); ps.color2 = new Color4(c2.r, c2.g, c2.b, alpha); ps.colorDead = new Color4(c2.r, c2.g, c2.b, dead);
    };
    ps.particleTexture = dot;
    ps.blendMode = ParticleSystem.BLENDMODE_ADD;
    let life: [number, number] = [4, 8];
    switch (kind as ParticleKind) {
      case 'polen':
        box(-24, -6, -4, 24, 12, 10, new Vector3(-0.3, -0.1, -0.1), new Vector3(0.6, 0.3, 0.1));
        col('#fff6c0', '#ffffff', 0.75); ps.minSize = 0.05; ps.maxSize = 0.13; life = [6, 10];
        ps.minEmitPower = 0.2; ps.maxEmitPower = 0.5;
        break;
      case 'folhas':
        leaf ??= leafTexture(scene); ps.particleTexture = leaf; ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
        box(-26, 8, -4, 22, 14, 10, new Vector3(0.6, -0.6, -0.1), new Vector3(1.4, -0.2, 0.1));
        col('#d9a33a', '#6aa83a', 1, 0.9); ps.minSize = 0.16; ps.maxSize = 0.3; life = [7, 11];
        ps.minAngularSpeed = -2.5; ps.maxAngularSpeed = 2.5; ps.minInitialRotation = 0; ps.maxInitialRotation = 6.28;
        ps.minEmitPower = 0.6; ps.maxEmitPower = 1.2; ps.gravity = new Vector3(0, -0.12, 0);
        break;
      case 'vagalumes':
        box(-22, -4, -3, 22, 6, 8, new Vector3(-0.4, -0.2, -0.2), new Vector3(0.4, 0.3, 0.2));
        col('#d8ff6a', '#fff08a', 1); ps.minSize = 0.1; ps.maxSize = 0.2; life = [3, 6];
        ps.addColorGradient(0, new Color4(0.8, 1, 0.4, 0)); ps.addColorGradient(0.3, new Color4(0.9, 1, 0.5, 1));
        ps.addColorGradient(0.7, new Color4(1, 0.95, 0.5, 0.9)); ps.addColorGradient(1, new Color4(0.8, 1, 0.4, 0));
        ps.minEmitPower = 0.2; ps.maxEmitPower = 0.5;
        break;
      case 'poeira':
        box(-24, -6, -4, 24, 12, 10, new Vector3(-0.2, -0.15, -0.1), new Vector3(0.3, 0.15, 0.1));
        col('#a8c8c0', '#e0f0e0', 0.45); ps.minSize = 0.04; ps.maxSize = 0.1; life = [6, 10];
        ps.minEmitPower = 0.1; ps.maxEmitPower = 0.3;
        break;
      case 'nevoa':
        ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
        box(-26, -5, -2, 26, 1, 12, new Vector3(0.2, 0, 0), new Vector3(0.6, 0.05, 0));
        col('#6a9a98', '#4a7a78', 0.0);
        ps.addColorGradient(0, new Color4(0.42, 0.62, 0.6, 0)); ps.addColorGradient(0.5, new Color4(0.45, 0.65, 0.62, 0.12)); ps.addColorGradient(1, new Color4(0.42, 0.62, 0.6, 0));
        ps.minSize = 4; ps.maxSize = 8; life = [8, 14]; ps.minEmitPower = 0.3; ps.maxEmitPower = 0.6;
        break;
      case 'areia':
        streak ??= streakTexture(scene); ps.particleTexture = streak; ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
        box(-30, -6, -4, 10, 6, 10, new Vector3(1, -0.05, 0), new Vector3(1, 0.08, 0));
        col('#e8c58a', '#f6dcaa', 0.55, 0); ps.minSize = 0.25; ps.maxSize = 0.6; ps.minScaleX = 1.6; ps.maxScaleX = 2.6; life = [2, 3.5];
        ps.minEmitPower = 9; ps.maxEmitPower = 15;
        break;
      case 'brasas':
        box(-24, -8, -3, 24, 4, 10, new Vector3(-0.3, 0.6, -0.1), new Vector3(0.4, 1.4, 0.1));
        col('#ff8a2a', '#ffd060', 1); ps.minSize = 0.05; ps.maxSize = 0.14; life = [3, 6];
        ps.minEmitPower = 0.8; ps.maxEmitPower = 1.8; ps.gravity = new Vector3(0.2, 0.15, 0);
        break;
      case 'faiscas':
        box(-24, -6, -4, 24, 12, 10, new Vector3(-0.5, -0.5, -0.2), new Vector3(0.5, 0.6, 0.2));
        col('#8ff0ff', '#d08aff', 1); ps.minSize = 0.04; ps.maxSize = 0.12; life = [1.5, 3.5];
        ps.minEmitPower = 0.3; ps.maxEmitPower = 0.9;
        break;
      case 'neve':
        box(-26, 10, -4, 22, 14, 10, new Vector3(0.3, -1, -0.1), new Vector3(0.8, -0.6, 0.1));
        col('#ffffff', '#dcd6ff', 0.85); ps.minSize = 0.06; ps.maxSize = 0.16; life = [9, 13];
        ps.minEmitPower = 0.8; ps.maxEmitPower = 1.4;
        break;
    }
    ps.minLifeTime = life[0]; ps.maxLifeTime = life[1];
    ps.emitRate = cap / ((life[0] + life[1]) / 2);
    ps.preWarmCycles = Math.ceil(((life[0] + life[1]) / 2) * 60 / 4);
    ps.preWarmStepOffset = 4;
    ps.start();
    own.push(ps);
  }
  if (leaf) own.push(leaf);
  if (streak) own.push(streak);
  return {
    total,
    update(camX, camY) { emitter.set(camX, camY - 4, 0); },
    dispose() { for (const o of own.reverse()) o.dispose(); },
  };
}
