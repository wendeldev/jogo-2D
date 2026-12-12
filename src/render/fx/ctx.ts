// Contexto compartilhado pelos efeitos: pools, texturas, agenda e utilidades de emissão.
import { Color3, GlowLayer, PointLight, Vector3 } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';
import type { Quality } from '../contracts';
import { emitDefaults, ParticlePool, QuadPool } from './pool';
import type { Emit, Quad, QuadSpec, RGB } from './pool';
import { createTextures } from './textures';
import type { FxTextures } from './textures';

export const TAU = Math.PI * 2;
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Orçamentos por qualidade (baixa ≈ 40% de média). */
const BUDGET: Record<Quality, { add: number; alpha: number; quads: number; mul: number }> = {
  baixa: { add: 240, alpha: 90, quads: 48, mul: 0.4 },
  media: { add: 600, alpha: 220, quads: 96, mul: 1 },
  alta: { add: 900, alpha: 320, quads: 140, mul: 1.35 },
};

export class FxCtx {
  readonly tex: FxTextures;
  readonly add: ParticlePool;
  readonly alpha: ParticlePool;
  readonly quads: QuadPool;
  /** multiplicador de quantidade de partículas da qualidade */
  readonly mul: number;
  readonly glow: GlowLayer | null = null;
  private light: PointLight | null = null;
  private lightT = 0;
  private lightLife = 1;
  private lightPeak = 0;
  private readonly agenda: Array<{ t: number; fn: () => void }> = [];
  private readonly e: Emit = emitDefaults({} as Emit);

  constructor(readonly scene: Scene, readonly quality: Quality) {
    const b = BUDGET[quality];
    this.mul = b.mul;
    this.tex = createTextures(scene);
    this.quads = new QuadPool(scene, b.quads);
    // Ordem importa: o pool alpha (fumaça/detritos) é desenhado antes do aditivo (brilhos por cima).
    this.alpha = new ParticlePool(scene, 'fxAlpha', this.tex.atlas, b.alpha, false);
    this.add = new ParticlePool(scene, 'fxAdd', this.tex.atlas, b.add, true);
    if (quality === 'alta') {
      // Brilho leve, aplicado SOMENTE aos quads aditivos deste sistema.
      const gl = new GlowLayer('fxGlow', scene, { mainTextureRatio: 0.25, blurKernelSize: 24 });
      gl.intensity = 0.7;
      for (const m of this.quads.meshes()) gl.addIncludedOnlyMesh(m);
      gl.customEmissiveColorSelector = (mesh, _sub, mat, result) => {
        const q = (mesh.metadata as { fxQuad?: Quad } | null)?.fxQuad;
        if (!q || !q.additive) { result.set(0, 0, 0, 0); return; }
        const a = mat.alpha;
        result.set(q.r * a, q.g * a, q.b * a, a);
      };
      this.glow = gl;
      // Uma única luz pontual para clarões (intensidade 0 quando ociosa: sem recompilar shaders).
      const l = new PointLight('fxLight', new Vector3(0, 2, -1.5), scene);
      l.intensity = 0;
      l.range = 9;
      l.diffuse = new Color3(1, 0.7, 0.4);
      l.specular = new Color3(0, 0, 0);
      this.light = l;
    }
  }

  /** Quantidade escalada pela qualidade (mínimo 1). */
  n(k: number): number {
    return Math.max(1, Math.round(k * this.mul));
  }

  later(t: number, fn: () => void): void {
    this.agenda.push({ t, fn });
  }

  /** Clarão de luz (apenas em 'alta'). */
  flash(x: number, y: number, c: RGB, power: number, life = 0.25): void {
    if (!this.light) return;
    if (power < this.lightPeak * (1 - this.lightT / this.lightLife)) return;
    this.light.position.set(x, y + 0.5, -1.6);
    this.light.diffuse.set(c[0], c[1], c[2]);
    this.lightPeak = power;
    this.lightT = 0;
    this.lightLife = life;
  }

  quad(s: QuadSpec): Quad | null {
    return this.quads.spawn(s);
  }

  /** Emissor genérico: preenche o objeto reutilizado e emite no pool escolhido. */
  p(additive: boolean, cell: number, x: number, y: number, vx: number, vy: number, life: number, s0: number, s1: number,
    c: RGB, a = 1, grav = 0, drag = 0, stretch = 0, spin = 0, wob = 0, z = -0.5): void {
    const e = this.e;
    e.cell = cell; e.x = x; e.y = y; e.z = z; e.vx = vx; e.vy = vy; e.life = life; e.s0 = s0; e.s1 = s1;
    e.c = c; e.a = a; e.grav = grav; e.drag = drag; e.stretch = stretch; e.spin = spin; e.wob = wob;
    e.rot = spin !== 0 ? Math.random() * TAU : 0;
    e.fadeIn = 0;
    (additive ? this.add : this.alpha).emit(e);
  }

  /** Rajada radial de partículas aditivas. */
  burst(cell: number, count: number, x: number, y: number, vMin: number, vMax: number, life: number, s0: number, s1: number,
    c: RGB, opt: { grav?: number; drag?: number; stretch?: number; dir?: number; spread?: number; spin?: number; add?: boolean; a?: number; jitter?: number } = {}): void {
    const n = this.n(count);
    const spread = opt.spread ?? TAU;
    const base = opt.dir ?? 0;
    const j = opt.jitter ?? 0;
    for (let i = 0; i < n; i++) {
      const ang = base + (Math.random() - 0.5) * spread;
      const v = rand(vMin, vMax);
      this.p(opt.add ?? true, cell, x + rand(-j, j), y + rand(-j, j), Math.cos(ang) * v, Math.sin(ang) * v, life * rand(0.7, 1.2),
        s0 * rand(0.75, 1.25), s1, c, opt.a ?? 1, opt.grav ?? 0, opt.drag ?? 0, opt.stretch ?? 0, opt.spin ?? 0, 0, rand(-0.7, -0.35));
    }
  }

  update(dt: number): void {
    if (this.agenda.length) {
      for (let i = this.agenda.length - 1; i >= 0; i--) {
        const a = this.agenda[i];
        a.t -= dt;
        if (a.t <= 0) {
          this.agenda.splice(i, 1);
          a.fn();
        }
      }
    }
    this.quads.update(dt);
    this.add.update(dt);
    this.alpha.update(dt);
    if (this.light) {
      if (this.lightT < this.lightLife) {
        this.lightT += dt;
        const k = Math.max(0, 1 - this.lightT / this.lightLife);
        this.light.intensity = this.lightPeak * k * k;
      } else if (this.light.intensity !== 0) {
        this.light.intensity = 0;
        this.lightPeak = 0;
      }
    }
  }

  dispose(): void {
    this.agenda.length = 0;
    this.glow?.dispose();
    this.light?.dispose();
    this.add.dispose();
    this.alpha.dispose();
    this.quads.dispose();
    for (const t of this.tex.all()) t.dispose();
  }
}
