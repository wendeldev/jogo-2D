// Visuais persistentes de projéteis (PROJECTILE_VISUALS).
// Cada projétil é composto por alguns quads do pool (cabeça) + um emissor de rastro.
import type { Texture } from '@babylonjs/core';
import type { FxCtx } from './ctx';
import { rand, TAU } from './ctx';
import { rgb, whiten } from './pool';
import type { Blend, Quad, RGB } from './pool';
import { CELL } from './textures';

type Orient = 'angle' | 'none' | 'upright';

interface PartDef {
  tex: (fx: FxCtx) => Texture;
  w: number; h: number;
  c: RGB;
  blend?: Blend;
  orient?: Orient;
  /** rotação extra somada ao ângulo */
  rot?: number;
  spin?: number;
  a?: number;
  /** pulsação de escala (amplitude) */
  pulse?: number;
  /** deslocamento para trás ao longo da direção (em unidades) */
  back?: number;
  z?: number;
}

interface VisualDef {
  parts: (s: number) => PartDef[];
  /** partículas de rastro por segundo (antes do multiplicador de qualidade) */
  rate: number;
  trail: (fx: FxCtx, x: number, y: number, ang: number, s: number, i: number) => void;
}

const C = {
  arcane: rgb('#a46bff'), fire: rgb('#ff7a22'), fireHot: rgb('#ffd27a'), ice: rgb('#9fe6ff'), bolt: rgb('#ffe76a'),
  spore: rgb('#8fe04a'), soul: rgb('#9fe8ff'), sand: rgb('#d8b878'), wind: rgb('#cff6ff'), voidC: rgb('#9a4cff'),
  voidDark: rgb('#0c0014'), star: rgb('#bff0ff'), root: rgb('#7d7040'), steel: rgb('#dfe6f0'), white: [1, 1, 1] as RGB,
};

const T = {
  glow: (fx: FxCtx) => fx.tex.glow, ring: (fx: FxCtx) => fx.tex.ring, arrow: (fx: FxCtx) => fx.tex.arrow, ice: (fx: FxCtx) => fx.tex.ice,
  dagger: (fx: FxCtx) => fx.tex.dagger, ghost: (fx: FxCtx) => fx.tex.ghost, crescent: (fx: FxCtx) => fx.tex.crescent,
  disc: (fx: FxCtx) => fx.tex.disc, flame: (fx: FxCtx) => fx.tex.flame, star5: (fx: FxCtx) => fx.tex.star5, bone: (fx: FxCtx) => fx.tex.bone,
  spike: (fx: FxCtx) => fx.tex.spike, vortex: (fx: FxCtx) => fx.tex.vortex,
};

/** Atalho: emite partícula aditiva/alpha com velocidade aleatória pequena. */
function puff(fx: FxCtx, add: boolean, cell: number, x: number, y: number, v: number, life: number, s0: number, s1: number, c: RGB, a = 1, grav = 0, stretch = 0, spin = 0): void {
  const ang = rand(0, TAU);
  fx.p(add, cell, x, y, Math.cos(ang) * v, Math.sin(ang) * v, life * rand(0.8, 1.2), s0 * rand(0.8, 1.2), s1, c, a, grav, 1.5, stretch, spin, 0, rand(-0.5, -0.3));
}

function arrowParts(L: number, tint: RGB, glow: RGB | null): PartDef[] {
  const parts: PartDef[] = [];
  if (glow) parts.push({ tex: T.glow, w: L * 1.4, h: L * 0.4, c: glow, orient: 'angle', a: 0.9, back: L * 0.1, pulse: 0.1, z: -0.38 });
  parts.push({ tex: T.arrow, w: L, h: L / 6.5, c: tint, blend: 'alpha', orient: 'angle', z: -0.42 });
  return parts;
}

const V: Record<string, VisualDef> = {
  orbe_arcano: {
    parts: (s) => [
      { tex: T.glow, w: s * 4, h: s * 4, c: C.arcane, pulse: 0.12 },
      { tex: T.glow, w: s * 1.5, h: s * 1.5, c: whiten(C.arcane, 0.7), z: -0.5 },
    ],
    rate: 45,
    trail: (fx, x, y, _a, s, i) => {
      puff(fx, true, CELL.GLOW, x, y, 0.4, 0.35, s * 1.8, 0, C.arcane, 0.9);
      if (i % 4 === 0) puff(fx, true, CELL.STAR, x, y, 1.2, 0.5, s * 0.9, 0, whiten(C.arcane, 0.5), 1, 0, 0, 3);
    },
  },
  orbe_arcano_grande: {
    parts: (s) => [
      { tex: T.glow, w: s * 5, h: s * 5, c: C.arcane, pulse: 0.15 },
      { tex: T.vortex, w: s * 3.2, h: s * 3.2, c: whiten(C.arcane, 0.2), spin: 5, a: 0.9 },
      { tex: T.ring, w: s * 3, h: s * 3, c: whiten(C.arcane, 0.4), spin: -3, a: 0.8, pulse: 0.1 },
      { tex: T.glow, w: s * 1.8, h: s * 1.8, c: whiten(C.arcane, 0.75), z: -0.5 },
    ],
    rate: 60,
    trail: (fx, x, y, _a, s, i) => {
      puff(fx, true, CELL.GLOW, x, y, 0.6, 0.45, s * 2, 0, C.arcane, 0.9);
      if (i % 3 === 0) puff(fx, true, CELL.STAR, x, y, 2, 0.6, s * 0.8, 0, C.white, 1, 0, 0, 4);
    },
  },
  flecha: {
    parts: (s) => arrowParts(1.4 + s, C.white, null),
    rate: 22,
    trail: (fx, x, y, a, s) => {
      fx.p(true, CELL.SPARK, x - Math.cos(a) * (0.6 + s / 2), y - Math.sin(a) * (0.6 + s / 2), Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.15, 0.5, 0.1, C.white, 0.35, 0, 0, 0.6);
    },
  },
  flecha_pesada: {
    parts: (s) => arrowParts(1.7 + s, [0.85, 0.78, 0.72], null),
    rate: 25,
    trail: (fx, x, y, a, s) => {
      fx.p(true, CELL.SPARK, x - Math.cos(a) * (0.8 + s / 2), y - Math.sin(a) * (0.8 + s / 2), Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.2, 0.7, 0.1, C.white, 0.45, 0, 0, 0.6);
      puff(fx, false, CELL.SMOKE, x, y, 0.3, 0.4, 0.25, 0.5, rgb('#b0a898'), 0.25);
    },
  },
  flecha_raio: {
    parts: (s) => arrowParts(1.3 + s, rgb('#fff6c0'), C.bolt),
    rate: 55,
    trail: (fx, x, y, _a, s, i) => {
      puff(fx, true, CELL.SPARK, x, y, rand(3, 7), 0.18, 0.35 + s * 0.3, 0.02, i % 2 ? C.bolt : C.white, 1, 0, 0.05);
      if (i % 3 === 0) puff(fx, true, CELL.GLOW, x, y, 0.3, 0.25, 0.6 + s, 0, C.bolt, 0.7);
    },
  },
  flecha_gelo: {
    parts: (s) => arrowParts(1.2 + s, rgb('#d8f4ff'), C.ice),
    rate: 35,
    trail: (fx, x, y, _a, s, i) => {
      puff(fx, true, i % 2 ? CELL.STAR : CELL.GLOW, x, y, 0.6, 0.45, 0.25 + s * 0.3, 0, whiten(C.ice, 0.4), 1, 1, 0, 3);
      if (i % 4 === 0) puff(fx, false, CELL.SMOKE, x, y, 0.2, 0.5, 0.3, 0.6, rgb('#dff6ff'), 0.25);
    },
  },
  fogo: {
    parts: (s) => [
      { tex: T.glow, w: s * 4.6, h: s * 4, c: C.fire, pulse: 0.15, orient: 'angle', back: s * 0.2 },
      { tex: T.glow, w: s * 2, h: s * 2, c: C.fireHot, z: -0.5, pulse: 0.1 },
    ],
    rate: 70,
    trail: (fx, x, y, _a, s, i) => {
      fx.p(true, CELL.FLAME, x + rand(-s, s) * 0.3, y + rand(-s, s) * 0.3, rand(-0.4, 0.4), rand(0.5, 1.6), rand(0.25, 0.4), s * rand(1.3, 2), s * 0.2, i % 3 ? C.fire : C.fireHot, 1, -1, 1, 0, rand(-3, 3), 0, -0.45);
      if (i % 6 === 0) puff(fx, false, CELL.SMOKE, x, y + 0.1, 0.3, 0.7, s * 1.2, s * 2.6, rgb('#3a2a22'), 0.35, -1.5);
      if (i % 5 === 0) puff(fx, true, CELL.DOT, x, y, 2, 0.5, 0.08, 0.02, C.fireHot, 1, 3);
    },
  },
  gelo: {
    parts: (s) => [
      { tex: T.glow, w: (1.6 + s * 1.5) * 1.3, h: 0.7 + s, c: C.ice, orient: 'angle', a: 0.8, back: 0.2 },
      { tex: T.ice, w: 1.6 + s * 1.5, h: (1.6 + s * 1.5) / 4, c: whiten(C.ice, 0.5), orient: 'angle', z: -0.5 },
    ],
    rate: 35,
    trail: (fx, x, y, a, s, i) => {
      const bx = x - Math.cos(a) * (0.6 + s);
      const by = y - Math.sin(a) * (0.6 + s);
      puff(fx, true, i % 2 ? CELL.STAR : CELL.SHARD, bx, by, 0.8, 0.4, 0.22 + s * 0.2, 0.05, whiten(C.ice, 0.3), 1, 2, 0, 6);
      if (i % 3 === 0) puff(fx, false, CELL.SMOKE, bx, by, 0.2, 0.5, 0.3, 0.6, rgb('#e6f8ff'), 0.3);
    },
  },
  adaga: {
    parts: (s) => [
      { tex: T.glow, w: 0.9 + s * 1.5, h: 0.9 + s * 1.5, c: C.steel, a: 0.2 },
      { tex: T.dagger, w: 0.8 + s, h: (0.8 + s) / 4, c: C.white, blend: 'alpha', orient: 'none', spin: -24, z: -0.45 },
    ],
    rate: 25,
    trail: (fx, x, y, _a, s) => {
      puff(fx, true, CELL.GLOW, x, y, 0.2, 0.2, 0.4 + s * 0.6, 0, C.steel, 0.35);
    },
  },
  esporo: {
    parts: (s) => [
      { tex: T.glow, w: s * 3.2, h: s * 3.2, c: C.spore, pulse: 0.2, a: 0.9 },
      { tex: T.ring, w: s * 1.6, h: s * 1.6, c: whiten(C.spore, 0.4), pulse: 0.15 },
    ],
    rate: 22,
    trail: (fx, x, y, _a, s, i) => {
      fx.p(true, i % 2 ? CELL.BUBBLE : CELL.DOT, x + rand(-s, s) * 0.5, y + rand(-s, s) * 0.5, rand(-0.3, 0.3), rand(-0.6, 0.1), rand(0.5, 0.9), i % 2 ? s * 0.7 : 0.1, 0.05, C.spore, 0.9, 0.5, 1, 0, 0, 0.8);
    },
  },
  alma: {
    parts: (s) => [
      { tex: T.glow, w: 1.4 + s * 3, h: 1 + s * 2, c: C.soul, a: 0.5, pulse: 0.1 },
      { tex: T.ghost, w: 1.4 + s * 2.4, h: (1.4 + s * 2.4) / 2, c: C.soul, orient: 'upright', a: 0.9, pulse: 0.06, z: -0.5 },
    ],
    rate: 40,
    trail: (fx, x, y, a, s, i) => {
      const bx = x - Math.cos(a) * (0.5 + s);
      const by = y - Math.sin(a) * (0.5 + s);
      fx.p(true, CELL.GLOW, bx, by + rand(-0.15, 0.15), rand(-0.2, 0.2), rand(0.1, 0.5), rand(0.4, 0.7), 0.35 + s * 0.6, 0.05, i % 3 ? C.soul : rgb('#c8b0ff'), 0.7, 0, 0.5, 0, 0, 1.2);
    },
  },
  areia: {
    parts: (s) => [
      { tex: T.glow, w: s * 3, h: s * 3, c: C.sand, blend: 'alpha', a: 0.5, pulse: 0.2 },
    ],
    rate: 70,
    trail: (fx, x, y, a, s, i) => {
      fx.p(false, i % 3 ? CELL.SAND : CELL.SMOKE, x + rand(-s, s) * 0.8, y + rand(-s, s) * 0.8, -Math.cos(a) * rand(0.5, 2) + rand(-0.4, 0.4), -Math.sin(a) * rand(0.5, 2) + rand(-0.4, 0.4),
        rand(0.3, 0.55), s * rand(1.2, 2), s * 2.4, i % 2 ? C.sand : rgb('#b89a60'), 0.8, 0.5, 1, 0, rand(-2, 2), 0, -0.45);
    },
  },
  vento: {
    parts: (s) => [
      { tex: T.crescent, w: 1.2 + s * 2, h: 1.6 + s * 2.4, c: C.wind, orient: 'angle', a: 0.75, pulse: 0.08 },
      { tex: T.crescent, w: 0.8 + s * 1.4, h: 1.1 + s * 1.8, c: C.white, orient: 'angle', a: 0.6, back: 0.4 + s * 0.5, z: -0.5 },
    ],
    rate: 35,
    trail: (fx, x, y, a, s) => {
      fx.p(true, CELL.SPARK, x + rand(-0.4, 0.4) * (1 + s), y + rand(-0.6, 0.6) * (1 + s), Math.cos(a) * 3, Math.sin(a) * 3, 0.25, 0.7, 0.1, C.wind, 0.5, 0, 0, 0.1);
    },
  },
  vazio: {
    parts: (s) => [
      { tex: T.glow, w: s * 4.4, h: s * 4.4, c: C.voidC, pulse: 0.12, z: -0.35 },
      { tex: T.vortex, w: s * 3.2, h: s * 3.2, c: whiten(C.voidC, 0.2), spin: -6, a: 0.9, z: -0.4 },
      { tex: T.disc, w: s * 1.7, h: s * 1.7, c: C.voidDark, blend: 'alpha', z: -0.5 },
      { tex: T.ring, w: s * 2.1, h: s * 2.1, c: whiten(C.voidC, 0.5), pulse: 0.1, z: -0.52 },
    ],
    rate: 35,
    trail: (fx, x, y, _a, s, i) => {
      if (i % 2) puff(fx, false, CELL.SMOKE, x, y, 0.3, 0.6, s * 1.4, s * 2.6, rgb('#1a0628'), 0.55);
      else puff(fx, true, CELL.GLOW, x, y, 0.8, 0.4, s * 1.2, 0, C.voidC, 0.9);
    },
  },
  onda_fogo: {
    parts: (s) => [
      { tex: T.glow, w: 1.6 + s * 2, h: 2 + s * 2, c: C.fire, a: 0.8, pulse: 0.1, z: -0.3 },
      { tex: T.flame, w: 1 + s, h: 2 + s * 1.6, c: C.fire, orient: 'none', pulse: 0.12, z: -0.4 },
      { tex: T.flame, w: 0.6 + s * 0.6, h: 1.3 + s * 1.1, c: C.fireHot, orient: 'none', pulse: 0.15, z: -0.45 },
      { tex: T.crescent, w: 1 + s, h: 2 + s * 1.6, c: whiten(C.fire, 0.3), orient: 'angle', a: 0.7, z: -0.5 },
    ],
    rate: 80,
    trail: (fx, x, y, _a, s, i) => {
      const h = 1 + s * 0.8;
      fx.p(true, CELL.FLAME, x + rand(-0.3, 0.3), y + rand(-h, h) * 0.6, rand(-0.5, 0.5), rand(1, 3), rand(0.3, 0.55), rand(0.5, 0.9) * (0.6 + s * 0.4), 0.1, i % 3 ? C.fire : C.fireHot, 1, -1, 1, 0, rand(-2, 2), 0, -0.45);
      if (i % 5 === 0) puff(fx, true, CELL.DOT, x, y, 3, 0.6, 0.09, 0.02, C.fireHot, 1, -2);
    },
  },
  meteoro: {
    parts: (s) => [
      { tex: T.glow, w: s * 6, h: s * 3, c: C.fire, orient: 'angle', back: s * 0.8, pulse: 0.1 },
      { tex: T.glow, w: s * 2.4, h: s * 2.4, c: C.fireHot, z: -0.48 },
      { tex: T.disc, w: s * 0.9, h: s * 0.9, c: rgb('#4a1e0a'), blend: 'alpha', z: -0.4 },
    ],
    rate: 80,
    trail: (fx, x, y, _a, s, i) => {
      fx.p(true, CELL.FLAME, x + rand(-s, s) * 0.4, y + rand(-s, s) * 0.4, rand(-0.5, 0.5), rand(0, 1), rand(0.3, 0.5), s * rand(1.8, 2.6), s * 0.3, i % 3 ? C.fire : C.fireHot, 1, -1, 1, 0, rand(-3, 3), 0, -0.45);
      if (i % 3 === 0) puff(fx, false, CELL.SMOKE, x, y, 0.4, 0.9, s * 1.4, s * 3.2, rgb('#2e2420'), 0.45, -1);
    },
  },
  estrela: {
    parts: (s) => [
      { tex: T.glow, w: s * 4, h: s * 4, c: C.star, pulse: 0.15, a: 0.8 },
      { tex: T.star5, w: s * 2.6, h: s * 2.6, c: whiten(C.star, 0.4), orient: 'none', spin: 7, z: -0.5 },
    ],
    rate: 45,
    trail: (fx, x, y, _a, s, i) => {
      puff(fx, true, i % 2 ? CELL.STAR : CELL.GLOW, x, y, 0.8, 0.5, s * (i % 2 ? 1.2 : 1.6), 0, i % 3 ? C.star : C.white, 1, 0, 0, 3);
    },
  },
  osso: {
    parts: (s) => [
      { tex: T.glow, w: 1 + s * 2, h: 1 + s * 2, c: rgb('#b090ff'), a: 0.35 },
      { tex: T.bone, w: 0.9 + s, h: (0.9 + s) / 4, c: C.white, blend: 'alpha', orient: 'none', spin: 14, z: -0.45 },
    ],
    rate: 15,
    trail: (fx, x, y, _a, s) => {
      puff(fx, false, CELL.SMOKE, x, y, 0.2, 0.4, 0.2 + s * 0.4, 0.5 + s * 0.6, rgb('#a898b8'), 0.3);
    },
  },
  raiz: {
    parts: (s) => [
      { tex: T.spike, w: (1.2 + s) * 0.3, h: 1.2 + s, c: C.root, blend: 'alpha', orient: 'angle', rot: -Math.PI / 2, z: -0.45 },
    ],
    rate: 18,
    trail: (fx, x, y, a, s, i) => {
      const bx = x - Math.cos(a) * (0.5 + s / 2);
      const by = y - Math.sin(a) * (0.5 + s / 2);
      if (i % 2) fx.p(false, CELL.LEAF, bx, by, rand(-1, 1), rand(0, 1.5), 0.7, 0.22, 0.15, rgb('#8acb4a'), 1, 4, 1, 0, rand(-6, 6));
      else fx.p(false, CELL.CHIP, bx, by, rand(-1, 1), rand(0, 1.5), 0.5, 0.14, 0.08, rgb('#5a4630'), 1, 10, 1, 0, rand(-8, 8));
    },
  },
};

export const PROJECTILE_DEFS = Object.keys(V);

interface Part { q: Quad; d: PartDef; w: number; h: number; ph: number }

/** Handle de projétil retornado à simulação. */
export class ProjHandle {
  alive = true;
  private parts: Part[] = [];
  private x: number; private y: number; private ang = 0;
  private lx: number; private ly: number;
  private acc = 0; private count = 0; private t = 0;
  private readonly def: VisualDef;

  constructor(private readonly fx: FxCtx, private readonly owner: Set<ProjHandle>, visual: string, x: number, y: number, private readonly s: number) {
    this.def = V[visual] ?? V.orbe_arcano;
    this.x = this.lx = x;
    this.y = this.ly = y;
    for (const d of this.def.parts(s)) {
      const q = fx.quads.spawn({
        tex: d.tex(fx), x, y, z: d.z ?? -0.42, w: d.w, h: d.h, life: 1, color: d.c, alpha: d.a ?? 1, blend: d.blend ?? 'add', spin: d.spin ?? 0, ease: 0,
      }, true);
      if (q) this.parts.push({ q, d, w: d.w, h: d.h, ph: Math.random() * TAU });
    }
    this.place();
  }

  set(x: number, y: number, angle: number): void {
    if (!this.alive) return;
    this.x = x; this.y = y; this.ang = angle;
    this.place();
  }

  private place(): void {
    const ca = Math.cos(this.ang);
    const sa = Math.sin(this.ang);
    for (const p of this.parts) {
      const { q, d } = p;
      const back = d.back ?? 0;
      q.x = this.x - ca * back;
      q.y = this.y - sa * back;
      const pulse = d.pulse ? 1 + d.pulse * Math.sin(this.t * 14 + p.ph) : 1;
      q.sx0 = q.sx1 = p.w * pulse;
      q.sy0 = q.sy1 = p.h * pulse;
      const o = d.orient ?? 'none';
      if (o === 'angle') q.rot = this.ang + (d.rot ?? 0);
      else if (o === 'upright') {
        q.rot = this.ang;
        if (ca < 0) { q.sy0 = q.sy1 = -q.sy0; } // mantém a "cabeça" para cima ao ir para a esquerda
      }
      this.fx.quads.refresh(q);
    }
  }

  /** Chamado pelo sistema a cada quadro. */
  tick(dt: number): void {
    this.t += dt;
    this.place();
    // rastro: emite ao longo do segmento percorrido para não deixar buracos
    this.acc += dt * this.def.rate * this.fx.mul;
    let n = Math.floor(this.acc);
    if (n > 0) {
      this.acc -= n;
      n = Math.min(n, 8);
      for (let i = 0; i < n; i++) {
        const k = (i + 1) / n;
        const px = this.lx + (this.x - this.lx) * k;
        const py = this.ly + (this.y - this.ly) * k;
        this.def.trail(this.fx, px, py, this.ang, this.s, this.count++);
      }
    }
    this.lx = this.x;
    this.ly = this.y;
  }

  dispose(): void {
    if (!this.alive) return;
    this.alive = false;
    for (const p of this.parts) this.fx.quads.release(p.q);
    this.parts.length = 0;
    this.owner.delete(this);
  }
}
