// Receitas dos efeitos pontuais e de área (FX_NAMES).
// Convenção: para efeitos "de corpo" (heal, levelup, buff, death, portal, summon, teleport...)
// e áreas no chão (tremor, fogo_chao, raiz, osso, slam...), y é a altura dos pés/chão.
// Para impactos (hit, explosion, ice_burst...), y é o ponto do impacto.
import type { FxCtx } from './ctx';
import { pick, rand, TAU } from './ctx';
import { darken, rgb, whiten } from './pool';
import type { Quad, RGB } from './pool';
import { CELL } from './textures';

export interface Opt {
  dir: number;
  /** cor sobrescrita (null = cor padrão do efeito) */
  c: RGB | null;
  /** raio/comprimento informado (undefined = padrão do efeito) */
  r: number | undefined;
  s: number;
}

type Recipe = (fx: FxCtx, x: number, y: number, o: Opt) => void;

const WHITE: RGB = [1, 1, 1];
const GROUND_TILT = 1.22; // inclinação de decalques "deitados" no chão (vistos quase de lado)

// ------------------------------------------------------------ blocos reutilizáveis

function flare(fx: FxCtx, x: number, y: number, size: number, life: number, c: RGB, a = 1, z = -0.6): Quad | null {
  return fx.quad({ tex: fx.tex.glow, x, y, z, w: size * 0.6, h: size * 0.6, w1: size, h1: size, life, color: c, alpha: a, fadeOut: 0.2, ease: 2 });
}

function ringV(fx: FxCtx, x: number, y: number, r0: number, r1: number, life: number, c: RGB, a = 1, shock = true): Quad | null {
  return fx.quad({ tex: shock ? fx.tex.shock : fx.tex.ring, x, y, z: -0.55, w: r0 * 2, h: r0 * 2, w1: r1 * 2, h1: r1 * 2, life, color: c, alpha: a, fadeOut: 0.3, ease: 1 });
}

function ringG(fx: FxCtx, x: number, y: number, r0: number, r1: number, life: number, c: RGB, a = 1, delay = 0): Quad | null {
  return fx.quad({ tex: fx.tex.shock, x, y: y + 0.03, z: -0.2, w: r0 * 2, h: r0 * 2, w1: r1 * 2, h1: r1 * 2, life, delay, color: c, alpha: a, tilt: GROUND_TILT, fadeOut: 0.35, ease: 1 });
}

function smoke(fx: FxCtx, x: number, y: number, count: number, c: RGB, size: number, spreadX: number, rise: number, life = 1, a = 0.6): void {
  const n = fx.n(count);
  for (let i = 0; i < n; i++) {
    fx.p(false, CELL.SMOKE, x + rand(-spreadX, spreadX), y + rand(-0.2, 0.3), rand(-0.8, 0.8), rise * rand(0.6, 1.3), life * rand(0.7, 1.2),
      size * rand(0.6, 1), size * rand(1.6, 2.4), c, a, -0.2, 1.5, 0, rand(-1, 1), 0, rand(-0.3, 0.1));
  }
}

function dustCloud(fx: FxCtx, x: number, y: number, count: number, spreadX: number, speed: number, c: RGB, size = 0.6): void {
  const n = fx.n(count);
  for (let i = 0; i < n; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    fx.p(false, CELL.SMOKE, x + rand(-spreadX, spreadX), y + rand(0, 0.2), side * speed * rand(0.4, 1.1), rand(0.2, 1.1), rand(0.45, 0.8),
      size * rand(0.7, 1.1), size * rand(1.8, 2.6), c, 0.85, 0, 3, 0, rand(-1, 1), 0, rand(-0.4, 0));
  }
}

function sparks(fx: FxCtx, count: number, x: number, y: number, c: RGB, vMin: number, vMax: number, size = 0.32, life = 0.3, grav = 0, dir?: number, spread?: number): void {
  fx.burst(CELL.SPARK, count, x, y, vMin, vMax, life, size, 0.04, c, { stretch: 0.05, drag: 4, grav, dir, spread });
}

function stars(fx: FxCtx, count: number, x: number, y: number, c: RGB, vMin: number, vMax: number, size = 0.35, life = 0.7, grav = 0): void {
  fx.burst(CELL.STAR, count, x, y, vMin, vMax, life, size, 0.05, c, { drag: 2.5, grav, spin: 3 });
}

function boltQuad(fx: FxCtx, x: number, y: number, w: number, h: number, rot: number, life: number, c: RGB, delay = 0, horizontal = false): Quad | null {
  const bolts = fx.tex.bolts;
  return fx.quad({
    tex: horizontal ? fx.tex.hbolt : pick(bolts), x, y, z: -0.6, w, h, life, delay, color: c, rot, fadeOut: 0.5, flicker: 0.35, ease: 0,
    upd: horizontal ? undefined : (q, _k, dt) => {
      q.u0 += dt;
      if (q.u0 > 0.05) {
        q.u0 = 0;
        q.mat.diffuseTexture = pick(bolts);
        q.mesh.scaling.x *= Math.random() < 0.5 ? -1 : 1;
      }
    },
  });
}

function crescent(fx: FxCtx, x: number, y: number, size: number, rot: number, spin: number, life: number, c: RGB, a = 1, delay = 0, stretchY = 1): void {
  fx.quad({ tex: fx.tex.crescent, x, y, z: -0.6, w: size * 0.8, h: size * 0.8 * stretchY, w1: size * 1.1, h1: size * 1.1 * stretchY, rot, spin, life, delay, color: c, alpha: a, fadeOut: 0.35, ease: 1 });
  fx.quad({ tex: fx.tex.crescent, x, y, z: -0.62, w: size * 0.6, h: size * 0.6 * stretchY, w1: size * 0.95, h1: size * 0.95 * stretchY, rot, spin, life: life * 0.8, delay, color: whiten(c, 0.7), alpha: a, fadeOut: 0.25, ease: 1 });
}

function spikes(fx: FxCtx, x: number, y: number, r: number, count: number, c: RGB, chip: RGB, height: number): void {
  for (let i = 0; i < count; i++) {
    const sx = x + (count === 1 ? 0 : rand(-r, r));
    const h = height * rand(0.7, 1.15);
    const w = h * 0.28;
    const delay = i * 0.04;
    const life = 0.9;
    const lean = rand(-0.25, 0.25);
    fx.quad({
      tex: fx.tex.spike, x: sx, y, z: rand(-0.4, -0.15), w, h: 0.01, life, delay, color: c, blend: 'alpha', rot: lean, fadeOut: 0.75, ease: 0,
      upd: (q, k) => {
        // brota rápido, segura e recolhe
        const g = k < 0.15 ? 1 - (1 - k / 0.15) ** 3 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        const hh = Math.max(0.01, h * g);
        q.mesh.scaling.y = hh;
        q.x = sx - Math.sin(lean) * hh * 0.5;
        q.y = y + Math.cos(lean) * hh * 0.5 - 0.05;
      },
    });
    fx.later(delay, () => {
      fx.burst(CELL.CHIP, 3, sx, y + 0.1, 3, 6, 0.6, 0.16, 0.08, chip, { grav: 16, dir: Math.PI / 2, spread: 1.6, spin: 8, add: false });
    });
  }
  dustCloud(fx, x, y, 6, r, 2, rgb('#8a7a62'), 0.5);
}

function flameWall(fx: FxCtx, x: number, y: number, r: number, life: number, c: RGB, count: number): void {
  for (let i = 0; i < count; i++) {
    const fx0 = x + (count === 1 ? 0 : -r + (2 * r * i) / (count - 1)) + rand(-0.15, 0.15);
    const h = rand(1.0, 1.7) * Math.min(1.6, 0.6 + r * 0.5);
    const ph = rand(0, TAU);
    fx.quad({
      tex: fx.tex.flame, x: fx0, y: y + h * 0.45, z: rand(-0.5, -0.2), w: h * 0.55, h: h * 0.2, w1: h * 0.55, h1: h, life: life * rand(0.85, 1.1),
      delay: rand(0, 0.12), color: i % 2 === 0 ? c : whiten(c, 0.35), fadeIn: 0.05, fadeOut: 0.6, ease: 2,
      upd: (q) => {
        q.mesh.scaling.y *= 0.88 + 0.12 * Math.sin(q.t * 18 + ph);
        q.mesh.scaling.x *= 0.92 + 0.08 * Math.sin(q.t * 23 + ph);
        q.y = y + q.mesh.scaling.y * 0.45;
      },
    });
  }
}

/** Feixe horizontal a partir de (x,y) na direção dir com comprimento L. */
function beamFx(fx: FxCtx, x: number, y: number, dir: number, L: number, thick: number, life: number, c: RGB, core: RGB, extra?: (cx: number) => void): void {
  const cx = x + (dir * L) / 2;
  const rot = dir < 0 ? Math.PI : 0;
  const shape = (q: Quad, k: number, base: number): void => {
    const grow = Math.min(1, (k * life) / 0.08);
    const shrink = k > 0.7 ? Math.max(0, 1 - (k - 0.7) / 0.3) : 1;
    q.mesh.scaling.y = base * grow * shrink * (0.9 + 0.1 * Math.sin(q.t * 60));
    q.mesh.scaling.x = L * Math.min(1, (k * life) / 0.06 + 0.15);
    q.x = x + dir * (q.mesh.scaling.x / 2);
    q.mat.alpha = 1;
  };
  fx.quad({ tex: fx.tex.beam, x: cx, y, z: -0.55, w: L, h: thick, life, color: c, rot, upd: (q, k) => shape(q, k, thick * 1.6) });
  fx.quad({ tex: fx.tex.beam, x: cx, y, z: -0.6, w: L, h: thick * 0.5, life, color: core, rot, upd: (q, k) => shape(q, k, thick * 0.55) });
  // clarão na origem e no fim
  fx.quad({ tex: fx.tex.glow, x, y, z: -0.65, w: thick * 3, h: thick * 3, life, color: core, fadeOut: 0.7, flicker: 0.2 });
  fx.quad({ tex: fx.tex.glow, x: x + dir * L, y, z: -0.65, w: thick * 2, h: thick * 2, life, color: c, fadeOut: 0.7, flicker: 0.3 });
  // partículas ao longo do feixe
  const n = fx.n(Math.min(40, 8 + L * 2));
  for (let i = 0; i < n; i++) {
    const px = x + dir * rand(0, L);
    fx.p(true, CELL.SPARK, px, y + rand(-thick * 0.4, thick * 0.4), dir * rand(2, 8), rand(-2, 2), rand(0.2, 0.5) + life * 0.3, rand(0.2, 0.4), 0.02, c, 1, 0, 2, 0.05);
  }
  fx.flash(x + dir * 1.5, y, c, 2.2, life);
  extra?.(cx);
}

// ------------------------------------------------------------ receitas

const R: Record<string, Recipe> = {
  hit(fx, x, y, o) {
    const c = o.c ?? rgb('#ffd27a');
    const s = o.s;
    const ang = o.dir >= 0 ? 0 : Math.PI;
    sparks(fx, 9, x, y, whiten(c, 0.3), 7 * s, 15 * s, 0.6 * s, 0.3, 4, ang, 2.4);
    fx.burst(CELL.DOT, 5, x, y, 3 * s, 8 * s, 0.35, 0.12 * s, 0.03, WHITE, { grav: 10, drag: 2, dir: ang, spread: 2.6 });
    fx.quad({ tex: fx.tex.glow, x, y, z: -0.6, w: 2.2 * s, h: 2.2 * s, w1: 1.4 * s, h1: 1.4 * s, life: 0.2, color: whiten(c, 0.5), fadeOut: 0.4 });
    fx.quad({ tex: fx.tex.star5, x, y, z: -0.7, w: 0.5 * s, h: 0.5 * s, w1: 1.3 * s, h1: 1.3 * s, life: 0.12, color: whiten(c, 0.6), rot: rand(0, TAU), fadeOut: 0.2 });
    ringV(fx, x, y, 0.2 * s, 1.1 * s, 0.2, c, 0.9, false);
  },
  hit_crit(fx, x, y, o) {
    const c = o.c ?? rgb('#ffe14a');
    const s = o.s * 1.4;
    const ang = o.dir >= 0 ? 0 : Math.PI;
    sparks(fx, 16, x, y, whiten(c, 0.3), 8 * s, 18 * s, 0.6 * s, 0.36, 6, ang, 3.2);
    stars(fx, 6, x, y, c, 2, 5, 0.4 * s, 0.45);
    flare(fx, x, y, 2.4 * s, 0.2, whiten(c, 0.4));
    fx.quad({ tex: fx.tex.star5, x, y, z: -0.7, w: 0.6 * s, h: 0.6 * s, w1: 2 * s, h1: 2 * s, life: 0.25, color: whiten(c, 0.5), rot: rand(0, 1), spin: 4, fadeOut: 0.3 });
    ringV(fx, x, y, 0.2 * s, 1.4 * s, 0.28, c, 1);
    fx.flash(x, y, c, 1.5, 0.15);
  },
  block(fx, x, y, o) {
    const c = o.c ?? rgb('#9fd4ff');
    const s = o.s;
    const ang = o.dir >= 0 ? Math.PI : 0; // faíscas voltam na direção do atacante
    sparks(fx, 12, x, y, whiten(c, 0.5), 6 * s, 13 * s, 0.5 * s, 0.4, 14, ang, 2.2);
    fx.burst(CELL.DOT, 6, x, y, 2, 6, 0.35, 0.08 * s, 0.02, WHITE, { grav: 12, dir: ang, spread: 2 });
    flare(fx, x, y, 1.8 * s, 0.14, WHITE);
    ringV(fx, x, y, 0.2 * s, 0.9 * s, 0.18, c, 0.8, false);
    fx.quad({ tex: fx.tex.crescent, x: x - Math.cos(ang) * 0.1, y, z: -0.6, w: 1.2 * s, h: 2 * s, w1: 1.5 * s, h1: 2.4 * s, rot: ang + Math.PI, life: 0.2, color: c, fadeOut: 0.3 });
  },
  slash(fx, x, y, o) {
    const c = o.c ?? rgb('#e8f4ff');
    const size = (o.r ?? 2.4) * o.s;
    const d = o.dir >= 0 ? 1 : -1;
    const tilt = rand(-0.35, 0.25);
    const rot = (d > 0 ? 0 : Math.PI) + tilt * d;
    crescent(fx, x, y, size * 1.15, rot, -d * 2.4, 0.22, c, 1, 0, 1.15);
    sparks(fx, 4, x + d * size * 0.4, y, c, 3, 6, 0.22, 0.22, 0, d > 0 ? -0.6 : Math.PI + 0.6, 1.2);
  },
  explosion(fx, x, y, o) {
    const r = (o.r ?? 1.5) * o.s;
    const c = o.c ?? rgb('#ff8a2a');
    const hot = whiten(c, 0.6);
    flare(fx, x, y, r * 3.2, 0.55, c);
    flare(fx, x, y, r * 1.6, 0.25, hot);
    ringV(fx, x, y, r * 0.2, r * 1.5, 0.35, whiten(c, 0.3), 0.8);
    fx.burst(CELL.FLAME, 18, x, y, r * 2, r * 5.5, 0.75, r * 0.8, r * 0.2, c, { drag: 3.5, grav: -2, spin: 2, jitter: r * 0.2 });
    fx.burst(CELL.GLOW, 8, x, y, r * 1, r * 3, 0.35, r * 0.9, r * 0.2, hot, { drag: 3 });
    sparks(fx, 10, x, y, hot, 6, 13, 0.3, 0.6, 9);
    smoke(fx, x, y, 8, rgb('#2a2420'), r * 0.7, r * 0.4, 1.4, 1.3, 0.55);
    fx.flash(x, y, c, 3, 0.35);
  },
  fire_burst(fx, x, y, o) {
    const r = (o.r ?? 1.2) * o.s;
    const c = o.c ?? rgb('#ff6a1a');
    flare(fx, x, y, r * 2.6, 0.35, c);
    flare(fx, x, y, r * 1.2, 0.2, whiten(c, 0.6));
    fx.burst(CELL.FLAME, 18, x, y, r * 1.5, r * 4, 0.6, r * 0.7, r * 0.1, c, { drag: 3, grav: -6, spin: 1.5, jitter: r * 0.3 });
    fx.burst(CELL.FLAME, 8, x, y, r * 1, r * 3, 0.5, r * 0.5, r * 0.1, whiten(c, 0.5), { drag: 3, grav: -4 });
    sparks(fx, 10, x, y, rgb('#ffd080'), 3, 9, 0.25, 0.8, -1, Math.PI / 2, 2.4);
    smoke(fx, x, y + r * 0.4, 4, rgb('#3a2a20'), r * 0.5, r * 0.4, 2, 1.1, 0.45);
    fx.flash(x, y, c, 2, 0.3);
  },
  ice_burst(fx, x, y, o) {
    const r = (o.r ?? 1.2) * o.s;
    const c = o.c ?? rgb('#9ee8ff');
    flare(fx, x, y, r * 2.2, 0.3, c, 0.9);
    ringV(fx, x, y, r * 0.2, r * 1.3, 0.3, whiten(c, 0.4), 0.9);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + rand(-0.2, 0.2);
      const len = r * rand(0.9, 1.4);
      fx.quad({ tex: fx.tex.ice, x: x + Math.cos(a) * len * 0.45, y: y + Math.sin(a) * len * 0.45, z: -0.6, w: len * 0.3, h: len * 0.1, w1: len, h1: len * 0.25, rot: a, life: 0.45, color: whiten(c, 0.3), fadeOut: 0.5, ease: 2 });
    }
    fx.burst(CELL.SHARD, 14, x, y, r * 3, r * 7, 0.7, r * 0.3, r * 0.15, whiten(c, 0.4), { grav: 14, drag: 1, spin: 12 });
    stars(fx, 6, x, y, WHITE, 1, 3, 0.25, 0.7);
    smoke(fx, x, y, 4, rgb('#cfefff'), r * 0.5, r * 0.4, 0.6, 0.9, 0.35);
  },
  lightning(fx, x, y, o) {
    const c = o.c ?? rgb('#bfe0ff');
    const H = (o.r ?? 9) * Math.max(0.6, o.s);
    const w = 1.5 * o.s;
    boltQuad(fx, x, y + H / 2, w * 1.4, H, 0, 0.35, c);
    boltQuad(fx, x + rand(-0.3, 0.3), y + H / 2, w, H, 0, 0.25, WHITE, 0.05);
    flare(fx, x, y, 2.4 * o.s, 0.3, c);
    flare(fx, x, y + H * 0.5, 2.5 * o.s, 0.2, c, 0.35);
    ringG(fx, x, y, 0.2, 1.6 * o.s, 0.35, c);
    sparks(fx, 14, x, y, whiten(c, 0.5), 4, 10, 0.3, 0.4, 12, Math.PI / 2, 2.6);
    fx.flash(x, y + 1, c, 3.5, 0.3);
  },
  holy(fx, x, y, o) {
    const c = o.c ?? rgb('#ffe9a0');
    const s = o.s * (o.r !== undefined ? o.r / 1.2 : 1);
    const H = 7 * Math.max(0.7, o.s);
    fx.quad({ tex: fx.tex.column, x, y: y + H / 2, z: -0.5, w: 0.3 * s, h: H, w1: 2 * s, h1: H, life: 0.75, color: c, fadeOut: 0.45, ease: 2 });
    fx.quad({ tex: fx.tex.column, x, y: y + H / 2, z: -0.55, w: 0.1 * s, h: H, w1: 0.8 * s, h1: H, life: 0.6, color: whiten(c, 0.7), fadeOut: 0.4, ease: 2 });
    fx.quad({ tex: fx.tex.rays, x, y: y + 0.6, z: -0.6, w: 1 * s, h: 1 * s, w1: 3.2 * s, h1: 3.2 * s, life: 0.6, color: c, spin: 0.8, fadeOut: 0.3, alpha: 0.8 });
    ringG(fx, x, y, 0.3 * s, 2 * s, 0.6, c);
    const n = fx.n(14);
    for (let i = 0; i < n; i++) {
      fx.p(true, CELL.STAR, x + rand(-0.8, 0.8) * s, y + rand(0, 2), rand(-0.3, 0.3), rand(1.5, 4), rand(0.6, 1.1), rand(0.2, 0.4), 0.05, whiten(c, 0.4), 1, 0, 0.5, 0, 2);
    }
    fx.flash(x, y + 1.5, c, 2.5, 0.5);
  },
  shadow(fx, x, y, o) {
    const c = o.c ?? rgb('#9a4cff');
    const s = o.s * (o.r !== undefined ? o.r / 1.2 : 1);
    smoke(fx, x, y, 10, rgb('#1a0828'), 0.7 * s, 0.5 * s, 0.6, 0.9, 0.8);
    fx.quad({ tex: fx.tex.vortex, x, y, z: -0.55, w: 0.6 * s, h: 0.6 * s, w1: 2.6 * s, h1: 2.6 * s, life: 0.6, color: c, spin: -7, fadeOut: 0.4 });
    fx.quad({ tex: fx.tex.disc, x, y, z: -0.5, w: 1.6 * s, h: 1.6 * s, w1: 0.2 * s, h1: 0.2 * s, life: 0.55, color: rgb('#12001c'), blend: 'alpha', alpha: 0.75, fadeOut: 0.5 });
    const n = fx.n(14);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const d = rand(1, 1.8) * s;
      // partículas convergindo para o centro
      fx.p(true, CELL.GLOW, x + Math.cos(a) * d, y + Math.sin(a) * d, -Math.cos(a) * d * 2.5, -Math.sin(a) * d * 2.5, 0.4, 0.3 * s, 0.05, c, 1, 0, 0.5);
    }
  },
  poison(fx, x, y, o) {
    const c = o.c ?? rgb('#7dff4a');
    const s = o.s * (o.r !== undefined ? o.r / 1.2 : 1);
    const n = fx.n(14);
    for (let i = 0; i < n; i++) {
      fx.p(true, CELL.BUBBLE, x + rand(-0.7, 0.7) * s, y + rand(-0.3, 0.6), rand(-0.3, 0.3), rand(0.8, 2.2), rand(0.6, 1.1), rand(0.15, 0.35) * s, rand(0.3, 0.45) * s, c, 0.95, 0, 0.6, 0, 0, 1.2);
    }
    smoke(fx, x, y, 6, rgb('#2e6a1a'), 0.6 * s, 0.6 * s, 0.4, 1.1, 0.55);
    flare(fx, x, y + 0.2, 1.8 * s, 0.4, darken(c, 0.7), 0.7);
    fx.burst(CELL.DOT, 6, x, y, 1, 3, 0.6, 0.09, 0.03, c, { grav: 6, dir: Math.PI / 2, spread: 2 });
  },
  heal(fx, x, y, o) {
    const c = o.c ?? rgb('#6dff8a');
    const s = o.s;
    ringG(fx, x, y, 0.3 * s, 1.3 * s, 0.7, c, 0.9);
    fx.quad({ tex: fx.tex.column, x, y: y + 1.2 * s, z: -0.5, w: 1.6 * s, h: 2.6 * s, w1: 0.6 * s, h1: 3 * s, life: 0.8, color: c, alpha: 0.45, fadeIn: 0.15, fadeOut: 0.4 });
    const n = fx.n(10);
    for (let i = 0; i < n; i++) {
      fx.p(true, CELL.PLUS, x + rand(-0.6, 0.6) * s, y + rand(0.1, 1.6) * s, rand(-0.2, 0.2), rand(0.8, 1.8), rand(0.7, 1.1), 0.3 * s, 0.15 * s, whiten(c, 0.2), 1, 0, 0.3);
    }
    const m = fx.n(14);
    for (let i = 0; i < m; i++) {
      fx.p(true, CELL.GLOW, x + rand(-0.7, 0.7) * s, y + rand(0, 1.5) * s, 0, rand(1, 2.4), rand(0.5, 1), 0.22 * s, 0.02, c, 1, 0, 0.5, 0, 0, 0.6);
    }
  },
  levelup(fx, x, y, o) {
    const c = o.c ?? rgb('#ffd54a');
    const s = o.s;
    fx.quad({ tex: fx.tex.column, x, y: y + 4 * s, z: -0.5, w: 0.4 * s, h: 8 * s, w1: 2.4 * s, h1: 8 * s, life: 1.3, color: c, fadeOut: 0.5, ease: 2 });
    fx.quad({ tex: fx.tex.column, x, y: y + 4 * s, z: -0.55, w: 0.2 * s, h: 8 * s, w1: 0.9 * s, h1: 8 * s, life: 1.0, color: whiten(c, 0.7), fadeOut: 0.5, ease: 2 });
    fx.quad({ tex: fx.tex.rays, x, y: y + 1, z: -0.4, w: 1 * s, h: 1 * s, w1: 5 * s, h1: 5 * s, life: 1.2, color: c, spin: 0.6, alpha: 0.8, fadeOut: 0.5 });
    ringG(fx, x, y, 0.4 * s, 3.4 * s, 0.9, c);
    ringG(fx, x, y, 0.2 * s, 2.4 * s, 0.9, whiten(c, 0.5), 1, 0.2);
    stars(fx, 22, x, y + 1, c, 3, 8, 0.45 * s, 1.2, 6);
    // espiral de faíscas subindo
    const n = fx.n(18);
    for (let i = 0; i < n; i++) {
      const delay = i * 0.04;
      fx.later(delay, () => {
        const a = i * 0.7;
        fx.p(true, CELL.GLOW, x + Math.cos(a) * 0.8 * s, y + i * 0.12, -Math.sin(a) * 1.5, 3.5, 0.7, 0.3 * s, 0.05, whiten(c, 0.4), 1, 0, 0.5);
      });
    }
    fx.flash(x, y + 1.5, c, 3, 0.8);
  },
  buff(fx, x, y, o) {
    const c = o.c ?? rgb('#ffa24a');
    const s = o.s;
    for (let i = 0; i < 3; i++) {
      fx.quad({ tex: fx.tex.ring, x, y: y + 0.1, z: -0.3, w: 1.6 * s, h: 1.6 * s, w1: 1.1 * s, h1: 1.1 * s, tilt: GROUND_TILT, life: 0.7, delay: i * 0.12, vy: 2.4 * s, color: c, fadeIn: 0.08, fadeOut: 0.5 });
    }
    const n = fx.n(16);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      fx.p(true, CELL.SPARK, x + Math.cos(a) * 0.7 * s, y + rand(0, 0.6), 0, rand(2.5, 5), rand(0.4, 0.7), 0.3 * s, 0.05, whiten(c, 0.3), 1, 0, 1.5, 0.06);
    }
    flare(fx, x, y + 1, 2.2 * s, 0.4, c, 0.6);
    fx.quad({ tex: fx.tex.column, x, y: y + 1.2 * s, z: -0.45, w: 1.4 * s, h: 2.6 * s, w1: 0.8 * s, h1: 3 * s, life: 0.7, color: c, alpha: 0.5, fadeIn: 0.1, fadeOut: 0.4 });
  },
  death(fx, x, y, o) {
    const c = o.c ?? rgb('#b9a0ff');
    const s = o.s;
    const n = fx.n(30);
    for (let i = 0; i < n; i++) {
      const px = x + rand(-0.45, 0.45) * s;
      const py = y + rand(0.1, 1.7) * s;
      fx.p(true, i % 2 === 0 ? CELL.GLOW : CELL.DOT, px, py, rand(-0.8, 0.8), rand(0.6, 2.6), rand(0.7, 1.4), (i % 2 === 0 ? rand(0.35, 0.6) : rand(0.14, 0.24)) * s, 0.02, i % 4 === 0 ? WHITE : c, 1, -0.8, 0.8, 0, 0, 1.5);
    }
    smoke(fx, x, y + 0.6 * s, 7, rgb('#201830'), 0.6 * s, 0.4 * s, 0.8, 1.2, 0.6);
    flare(fx, x, y + 0.9 * s, 2.4 * s, 0.35, c, 0.8);
    ringG(fx, x, y, 0.2, 1.4 * s, 0.5, c, 0.7);
  },
  dust(fx, x, y, o) {
    dustCloud(fx, x, y, 6, 0.3 * o.s, 1.4, o.c ?? rgb('#b8a88e'), 0.55 * o.s);
  },
  jump(fx, x, y, o) {
    dustCloud(fx, x, y, 6, 0.25 * o.s, 1.8, o.c ?? rgb('#b8a88e'), 0.5 * o.s);
    ringG(fx, x, y, 0.2, 0.9 * o.s, 0.25, rgb('#e0d8c8'), 0.5);
  },
  land(fx, x, y, o) {
    dustCloud(fx, x, y, 10, 0.3 * o.s, 3.2, o.c ?? rgb('#b8a88e'), 0.55 * o.s);
    ringG(fx, x, y, 0.3, 1.3 * o.s, 0.3, rgb('#e0d8c8'), 0.45);
  },
  portal(fx, x, y, o) {
    const c = o.c ?? rgb('#8a6cff');
    const s = o.s;
    const cy = y + 1.4 * s;
    fx.quad({ tex: fx.tex.vortex, x, y: cy, z: -0.4, w: 0.3 * s, h: 0.5 * s, w1: 2.2 * s, h1: 3.2 * s, life: 1.3, spin: 5, color: c, fadeIn: 0.1, fadeOut: 0.6 });
    fx.quad({ tex: fx.tex.ring, x, y: cy, z: -0.45, w: 0.3 * s, h: 0.5 * s, w1: 2.4 * s, h1: 3.4 * s, life: 1.3, color: whiten(c, 0.4), fadeIn: 0.1, fadeOut: 0.6 });
    const n = fx.n(20);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const d = rand(1.3, 2) * s;
      fx.p(true, CELL.GLOW, x + Math.cos(a) * d * 0.7, cy + Math.sin(a) * d, -Math.cos(a) * d * 1.4, -Math.sin(a) * d * 2, rand(0.5, 0.8), 0.25 * s, 0.03, i % 2 ? c : WHITE, 1, 0, 0.5);
    }
    fx.flash(x, cy, c, 2, 0.6);
  },
  chest(fx, x, y, o) {
    const c = o.c ?? rgb('#ffd54a');
    const s = o.s;
    const cy = y + 0.5 * s;
    fx.quad({ tex: fx.tex.rays, x, y: cy, z: -0.5, w: 0.5 * s, h: 0.5 * s, w1: 3.4 * s, h1: 3.4 * s, life: 0.9, color: c, spin: 1, fadeOut: 0.4 });
    fx.quad({ tex: fx.tex.column, x, y: cy + 1.4 * s, z: -0.5, w: 1.2 * s, h: 3 * s, w1: 0.3 * s, h1: 3.4 * s, life: 0.8, color: c, alpha: 0.7, fadeOut: 0.4 });
    fx.burst(CELL.COIN, 10, x, cy, 3, 7, 1.1, 0.28 * s, 0.24 * s, c, { grav: 14, dir: Math.PI / 2, spread: 1.6, spin: 10 });
    stars(fx, 14, x, cy, whiten(c, 0.4), 2, 6, 0.35 * s, 0.9);
    fx.flash(x, cy, c, 2, 0.5);
  },
  pickup(fx, x, y, o) {
    const c = o.c ?? rgb('#fff0a0');
    const s = o.s;
    fx.quad({ tex: fx.tex.ring, x, y, z: -0.5, w: 0.3 * s, h: 0.3 * s, w1: 1.2 * s, h1: 1.2 * s, vy: 1.2, life: 0.35, color: c, fadeOut: 0.3 });
    flare(fx, x, y, 1.2 * s, 0.25, c);
    stars(fx, 7, x, y, c, 1, 3.5, 0.25 * s, 0.5, -3);
  },
  summon(fx, x, y, o) {
    const c = o.c ?? rgb('#c050ff');
    const r = (o.r ?? 1.3) * o.s;
    fx.quad({ tex: fx.tex.circle, x, y: y + 0.03, z: -0.2, w: r * 1.2, h: r * 1.2, w1: r * 2.2, h1: r * 2.2, tilt: GROUND_TILT, spin: 1.6, life: 1.3, color: c, fadeIn: 0.15, fadeOut: 0.65, ease: 2 });
    fx.quad({ tex: fx.tex.column, x, y: y + r * 0.9, z: -0.4, w: r * 1.6, h: r * 1.8, life: 1.0, color: c, alpha: 0.4, fadeIn: 0.2, fadeOut: 0.5 });
    const n = fx.n(16);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      fx.p(true, i % 4 === 0 ? CELL.RUNE : CELL.GLOW, x + Math.cos(a) * r * rand(0.3, 1), y + 0.05, 0, rand(1.2, 3), rand(0.6, 1.1), rand(0.2, 0.35), 0.05, whiten(c, 0.2), 1, 0, 0.6, 0, 0, 0.4, Math.sin(a) * r * 0.3 - 0.3);
    }
  },
  teleport(fx, x, y, o) {
    const c = o.c ?? rgb('#b07aff');
    const s = o.s;
    fx.quad({ tex: fx.tex.column, x, y: y + 1.5 * s, z: -0.5, w: 1.4 * s, h: 3.4 * s, w1: 0.05, h1: 4.2 * s, life: 0.35, color: c, ease: 1, fadeOut: 0.6 });
    fx.quad({ tex: fx.tex.column, x, y: y + 1.5 * s, z: -0.55, w: 0.6 * s, h: 3.2 * s, w1: 0.02, h1: 4 * s, life: 0.3, color: WHITE, ease: 1, fadeOut: 0.6 });
    flare(fx, x, y + 0.9 * s, 2.6 * s, 0.25, c);
    const n = fx.n(18);
    for (let i = 0; i < n; i++) {
      fx.p(true, CELL.SPARK, x + rand(-0.5, 0.5) * s, y + rand(0, 1.8) * s, 0, rand(4, 9), rand(0.25, 0.5), 0.3, 0.03, i % 2 ? c : WHITE, 1, 0, 1, 0.05);
    }
    ringG(fx, x, y, 0.2, 1.2 * s, 0.3, c);
  },
  phase(fx, x, y, o) {
    const c = o.c ?? rgb('#ff4a6a');
    const s = o.s;
    const cy = y + 1.4 * s;
    flare(fx, x, cy, 6 * s, 0.5, c);
    flare(fx, x, cy, 3 * s, 0.3, WHITE);
    ringV(fx, x, cy, 0.5, 11 * s, 0.8, c, 1);
    ringV(fx, x, cy, 0.3, 7 * s, 0.6, whiten(c, 0.5), 0.9);
    ringG(fx, x, y, 0.5, 9 * s, 0.8, c);
    fx.quad({ tex: fx.tex.rays, x, y: cy, z: -0.4, w: 2 * s, h: 2 * s, w1: 9 * s, h1: 9 * s, life: 0.9, color: c, spin: 1.2, alpha: 0.9, fadeOut: 0.4 });
    sparks(fx, 30, x, cy, whiten(c, 0.4), 8, 18, 0.5, 0.6, 4);
    smoke(fx, x, y + 0.3, 10, rgb('#2a1018'), 1, 2 * s, 1, 1.2, 0.6);
    fx.flash(x, cy, c, 4, 0.7);
  },
  break(fx, x, y, o) {
    const c = o.c ?? rgb('#8f7f6a');
    const s = o.s;
    fx.burst(CELL.CHIP, 16, x, y, 4, 9, 1.0, 0.42 * s, 0.3 * s, c, { grav: 20, dir: Math.PI / 2, spread: 3, spin: 10, add: false, jitter: 0.3 * s });
    fx.burst(CELL.CHIP, 8, x, y, 2, 6, 0.9, 0.18 * s, 0.12 * s, darken(c, 0.7), { grav: 20, dir: Math.PI / 2, spread: 3.5, spin: 14, add: false });
    dustCloud(fx, x, y - 0.3, 7, 0.5 * s, 1.5, rgb('#9a8c78'), 0.6 * s);
    flare(fx, x, y, 1.4 * s, 0.12, rgb('#fff0d0'), 0.6);
  },
  slam(fx, x, y, o) {
    const r = (o.r ?? 2.5) * o.s;
    const c = o.c ?? rgb('#ffc890');
    ringG(fx, x, y, 0.3, r * 1.1, 0.45, c);
    ringG(fx, x, y, 0.2, r * 0.7, 0.35, WHITE, 0.6, 0.05);
    fx.quad({ tex: fx.tex.crack, x, y: y + 0.02, z: -0.15, w: r * 0.8, h: 0.4, w1: r * 2.2, h1: 0.5, life: 0.9, color: c, alpha: 0.85, fadeOut: 0.5, ease: 2 });
    dustCloud(fx, x, y, 12, r * 0.4, 5, rgb('#a09078'), 0.6);
    fx.burst(CELL.CHIP, 8, x, y + 0.1, 3, 8, 0.8, 0.2, 0.15, rgb('#7a6a58'), { grav: 18, dir: Math.PI / 2, spread: 2.2, spin: 10, add: false });
    fx.flash(x, y, c, 1.5, 0.3);
  },
  beam(fx, x, y, o) {
    const c = o.c ?? rgb('#ff5a5a');
    const L = (o.r ?? 10);
    beamFx(fx, x, y, o.dir >= 0 ? 1 : -1, L, 0.8 * o.s, 0.6, c, whiten(c, 0.7));
  },

  // ---------------------------------------------------------- áreas de habilidade
  giro(fx, x, y, o) {
    const r = (o.r ?? 2.6) * o.s;
    const c = o.c ?? rgb('#8fc8ff');
    const cy = y + 0.9;
    // lâminas girando num plano horizontal ao redor do corpo (elipse vista quase de lado)
    for (let i = 0; i < 2; i++) {
      const yy = cy + (i === 0 ? 0 : 0.35);
      fx.quad({ tex: fx.tex.crescent, x, y: yy, z: -0.4, w: r * 1.7, h: r * 1.7, w1: r * 2.1, h1: r * 2.1, tilt: GROUND_TILT, rot: i * Math.PI, spin: -16, life: 0.9, color: c, alpha: 0.9, fadeIn: 0.06, fadeOut: 0.7, ease: 1 });
      fx.quad({ tex: fx.tex.crescent, x, y: yy, z: -0.42, w: r * 1.4, h: r * 1.4, w1: r * 1.85, h1: r * 1.85, tilt: GROUND_TILT, rot: i * Math.PI + 0.6, spin: -16, life: 0.9, color: whiten(c, 0.8), alpha: 0.6, fadeIn: 0.06, fadeOut: 0.7, ease: 1 });
    }
    fx.quad({ tex: fx.tex.ring, x, y: cy + 0.15, z: -0.4, w: r * 1.8, h: r * 1.8, w1: r * 2.1, h1: r * 2.1, tilt: GROUND_TILT, life: 0.9, color: c, alpha: 0.35, fadeIn: 0.1, fadeOut: 0.6 });
    flare(fx, x, cy, r * 1.4, 0.9, c, 0.25);
    ringG(fx, x, y, r * 0.5, r * 1.2, 0.9, c, 0.6);
    // faíscas tangenciais ao longo do giro
    for (let k = 0; k < 4; k++) {
      fx.later(k * 0.2, () => {
        const n = fx.n(6);
        for (let i = 0; i < n; i++) {
          const a = rand(0, TAU);
          fx.p(true, CELL.SPARK, x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9, Math.sin(a) * 9, -Math.cos(a) * 9, 0.25, 0.35, 0.03, whiten(c, 0.3), 1, 0, 3, 0.04);
        }
      });
    }
    dustCloud(fx, x, y, 8, r * 0.8, 3, rgb('#a09078'), 0.5);
  },
  tremor(fx, x, y, o) {
    const r = (o.r ?? 4.2) * o.s;
    const c = o.c ?? rgb('#ffa040');
    ringG(fx, x, y, 0.3, r * 1.1, 0.55, rgb('#ffe0b0'));
    ringG(fx, x, y, 0.2, r * 0.9, 0.5, c, 0.8, 0.12);
    fx.quad({ tex: fx.tex.crack, x, y: y + 0.03, z: -0.15, w: r * 0.6, h: 0.5, w1: r * 2.2, h1: 0.6, life: 1.2, color: c, fadeOut: 0.55, ease: 2 });
    flare(fx, x, y, r * 1.2, 0.3, c, 0.6);
    // pedras saltando em ondas
    for (let k = 0; k < 3; k++) {
      fx.later(k * 0.08, () => {
        const d = (r * (k + 1)) / 3;
        for (const side of [-1, 1]) {
          fx.burst(CELL.CHIP, 4, x + side * d, y + 0.1, 4, 9, 0.9, 0.3, 0.2, rgb('#6e5e4c'), { grav: 20, dir: Math.PI / 2, spread: 1.2, spin: 10, add: false });
          dustCloud(fx, x + side * d, y, 3, 0.3, 2, rgb('#9a8a72'), 0.7);
        }
      });
    }
    sparks(fx, 10, x, y + 0.2, c, 4, 10, 0.3, 0.5, 12, Math.PI / 2, 2.4);
    fx.flash(x, y, c, 2.5, 0.4);
  },
  lamina_luz(fx, x, y, o) {
    const r = (o.r ?? 6) * o.s;
    const c = o.c ?? rgb('#ffe48a');
    const k = r / 6;
    const H = 6.5 * k;
    const fall = 0.28;
    const top = y + H * 0.5 + 9 * k;
    const end = y + H * 0.5 - 0.6 * k;
    // espada colossal despencando
    fx.quad({
      tex: fx.tex.sword, x, y: top, z: -0.7, w: 1.7 * k, h: H, life: 1.0, color: whiten(c, 0.3), fadeIn: 0.05, fadeOut: 0.6, ease: 0,
      upd: (q) => {
        const t = Math.min(1, q.t / fall);
        q.y = top + (end - top) * t * t;
      },
    });
    fx.quad({ tex: fx.tex.column, x, y: y + 6 * k, z: -0.5, w: 2.2 * k, h: 12 * k, life: fall + 0.1, color: c, alpha: 0.5, fadeIn: 0.1, fadeOut: 0.5 });
    fx.later(fall, () => {
      flare(fx, x, y + 0.5, r * 1.4, 0.45, c);
      flare(fx, x, y + 0.5, r * 0.6, 0.25, WHITE);
      ringG(fx, x, y, 0.5, r * 1.1, 0.6, c, 0.7);
      fx.quad({ tex: fx.tex.ring, x, y: y + 0.03, z: -0.2, w: 0.6, h: 0.6, w1: r * 1.6, h1: r * 1.6, life: 0.5, delay: 0.08, color: WHITE, alpha: 0.9, tilt: GROUND_TILT, fadeOut: 0.3, ease: 1 });
      ringV(fx, x, y + 0.6, 0.4, r * 0.9, 0.45, whiten(c, 0.4), 0.4, false);
      fx.quad({ tex: fx.tex.rays, x, y: y + 0.8, z: -0.4, w: 2 * k, h: 2 * k, w1: r * 1.6, h1: r * 1.6, life: 0.8, color: c, spin: 0.8, alpha: 0.9, fadeOut: 0.4 });
      fx.quad({ tex: fx.tex.column, x, y: y + 5 * k, z: -0.5, w: 4 * k, h: 10 * k, w1: 0.4, h1: 10 * k, life: 0.6, color: c, fadeOut: 0.3 });
      stars(fx, 24, x, y + 0.5, whiten(c, 0.3), 5, 13, 0.5, 0.9, 6);
      sparks(fx, 20, x, y + 0.2, c, 8, 18, 0.45, 0.5, 10, Math.PI / 2, 2.8);
      dustCloud(fx, x, y, 12, r * 0.5, 6, rgb('#b0a088'), 0.8);
      fx.flash(x, y + 1, c, 4.5, 0.6);
    });
  },
  raio(fx, x, y, o) {
    const r = (o.r ?? 2.2) * o.s;
    const c = o.c ?? rgb('#9fd8ff');
    const cy = y + 0.9;
    flare(fx, x, cy, r * 2.4, 0.6, c, 0.6);
    for (let k = 0; k < 5; k++) {
      fx.later(k * 0.1, () => {
        const nb = Math.max(2, Math.round(3 * fx.mul));
        for (let i = 0; i < nb; i++) {
          const px = x + rand(-r * 0.6, r * 0.6);
          const py = cy + rand(-0.6, 0.6);
          boltQuad(fx, px, py, r * rand(1, 1.6), r * 0.35, rand(-0.6, 0.6), 0.14, i % 2 ? c : WHITE, 0, true);
        }
        sparks(fx, 5, x + rand(-r * 0.5, r * 0.5), cy + rand(-0.5, 0.5), whiten(c, 0.5), 4, 9, 0.25, 0.25, 0);
        fx.flash(x, cy, c, 1.6, 0.12);
      });
    }
    ringV(fx, x, cy, 0.3, r, 0.35, c, 0.7, false);
  },
  meteoro(fx, x, y, o) {
    const r = (o.r ?? 1.6) * o.s;
    const c = o.c ?? rgb('#ff7a2a');
    R.explosion(fx, x, y + 0.3, { dir: o.dir, c, r: r * 0.9, s: 1 });
    ringG(fx, x, y, 0.3, r * 1.4, 0.5, rgb('#ffd090'));
    flameWall(fx, x, y, r * 0.6, 0.8, c, Math.max(2, Math.round(3 * fx.mul)));
    fx.burst(CELL.CHIP, 8, x, y + 0.2, 4, 10, 1, 0.25, 0.18, rgb('#4a3a30'), { grav: 20, dir: Math.PI / 2, spread: 2.2, spin: 10, add: false });
  },
  runa(fx, x, y, o) {
    const r = (o.r ?? 9) * o.s;
    const c = o.c ?? rgb('#8fa8ff');
    fx.quad({ tex: fx.tex.circle, x, y: y + 0.03, z: -0.1, w: r * 0.6, h: r * 0.6, w1: r * 2, h1: r * 2, tilt: GROUND_TILT, spin: 0.9, life: 1.5, color: c, alpha: 0.8, fadeIn: 0.12, fadeOut: 0.7, ease: 2 });
    fx.quad({ tex: fx.tex.circle, x, y: y + 2.2, z: 0.5, w: r * 0.2, h: r * 0.2, w1: r * 0.55, h1: r * 0.55, spin: -1.4, life: 1.4, color: whiten(c, 0.2), alpha: 0.55, fadeIn: 0.15, fadeOut: 0.6, ease: 2 });
    for (let k = 0; k < 4; k++) {
      fx.later(0.15 + k * 0.22, () => {
        const px = x + rand(-r * 0.75, r * 0.75);
        const py = y + rand(0.3, 2.2);
        flare(fx, px, py, 2.6, 0.3, c);
        ringV(fx, px, py, 0.2, 1.6, 0.3, whiten(c, 0.4), 0.9);
        boltQuad(fx, px, py + 2.5, 1, 5, 0, 0.2, WHITE);
        sparks(fx, 8, px, py, whiten(c, 0.4), 5, 11, 0.3, 0.35);
        fx.flash(px, py, c, 2.5, 0.2);
      });
    }
    const n = fx.n(24);
    for (let i = 0; i < n; i++) {
      fx.p(true, CELL.RUNE, x + rand(-r, r), y + 0.1, 0, rand(1, 3), rand(0.8, 1.4), 0.35, 0.1, whiten(c, 0.3), 1, 0, 0.5, 0, rand(-1, 1));
    }
  },
  cortes(fx, x, y, o) {
    const r = (o.r ?? 3) * o.s;
    const c = o.c ?? rgb('#ff3a5a');
    const cy = y + 0.9;
    for (let i = 0; i < 8; i++) {
      fx.later(i * 0.07, () => {
        const a = rand(0, TAU);
        const px = x + rand(-r * 0.6, r * 0.6);
        const py = cy + rand(-0.6, 0.6);
        crescent(fx, px, py, rand(1.4, 2.2), a, rand(-4, 4), 0.2, i % 2 ? c : rgb('#c080ff'), 1, 0, 0.7);
        sparks(fx, 3, px, py, whiten(c, 0.4), 4, 8, 0.25, 0.2);
      });
    }
    smoke(fx, x, cy, 6, rgb('#1a0612'), 0.7, r * 0.5, 0.4, 0.9, 0.6);
  },
  eclipse(fx, x, y, o) {
    const r = (o.r ?? 10) * o.s;
    const c = o.c ?? rgb('#ff2a4a');
    const cy = y + 3.8;
    const k = Math.min(1.5, r / 10);
    // sol negro com coroa carmesim
    fx.quad({ tex: fx.tex.glow, x, y: cy, z: 1.0, w: 2 * k, h: 2 * k, w1: 7 * k, h1: 7 * k, life: 1.7, color: c, alpha: 0.9, fadeIn: 0.1, fadeOut: 0.7, ease: 2 });
    fx.quad({ tex: fx.tex.rays, x, y: cy, z: 0.95, w: 2 * k, h: 2 * k, w1: 8 * k, h1: 8 * k, life: 1.7, color: c, spin: 0.5, alpha: 0.7, fadeIn: 0.1, fadeOut: 0.7, ease: 2 });
    fx.quad({ tex: fx.tex.disc, x, y: cy, z: 0.9, w: 1.4 * k, h: 1.4 * k, w1: 3.4 * k, h1: 3.4 * k, life: 1.7, color: rgb('#05000a'), blend: 'alpha', fadeIn: 0.1, fadeOut: 0.75, ease: 2 });
    fx.quad({ tex: fx.tex.ring, x, y: cy, z: 0.85, w: 1.6 * k, h: 1.6 * k, w1: 3.8 * k, h1: 3.8 * k, life: 1.7, color: whiten(c, 0.3), fadeIn: 0.1, fadeOut: 0.75, ease: 2 });
    // cortes gigantes pela área
    for (let i = 0; i < 10; i++) {
      fx.later(0.2 + i * 0.12, () => {
        const px = x + rand(-r * 0.8, r * 0.8);
        const py = y + rand(0.4, 2.4);
        crescent(fx, px, py, rand(2.5, 4), rand(0, TAU), rand(-5, 5), 0.22, i % 3 === 0 ? WHITE : c, 1, 0, 0.45);
        sparks(fx, 4, px, py, c, 5, 10, 0.3, 0.25);
      });
    }
    const n = fx.n(20);
    for (let i = 0; i < n; i++) {
      fx.p(true, CELL.GLOW, x + rand(-r, r), y + rand(0, 3), 0, rand(0.5, 1.5), rand(0.8, 1.5), 0.25, 0.05, c, 1, 0, 0.3, 0, 0, 0.8);
    }
    fx.flash(x, cy, c, 2.5, 1.4);
  },
  fogo_chao(fx, x, y, o) {
    const r = (o.r ?? 1.6) * o.s;
    const c = o.c ?? rgb('#ff6a1a');
    fx.quad({ tex: fx.tex.glow, x, y: y + 0.05, z: -0.2, w: r * 2.2, h: r * 2.2, w1: r * 2.8, h1: r * 2.8, tilt: GROUND_TILT, life: 1.1, color: c, alpha: 0.8, fadeIn: 0.1, fadeOut: 0.6 });
    flameWall(fx, x, y, r * 0.85, 1.0, c, Math.max(3, Math.round(r * 3 * Math.min(1, fx.mul + 0.2))));
    for (let k = 0; k < 3; k++) {
      fx.later(k * 0.25, () => {
        const n = fx.n(8);
        for (let i = 0; i < n; i++) {
          fx.p(true, i % 2 ? CELL.FLAME : CELL.DOT, x + rand(-r, r), y + rand(0, 0.4), rand(-0.4, 0.4), rand(1.5, 4), rand(0.4, 0.8), i % 2 ? rand(0.3, 0.6) : 0.08, 0.05, i % 3 ? c : rgb('#ffd070'), 1, -1, 0.5, 0, 0, 0.6);
        }
      });
    }
    smoke(fx, x, y + 1, 4, rgb('#2a2018'), 0.5, r * 0.6, 1.4, 1.3, 0.35);
    fx.flash(x, y + 0.5, c, 2, 1);
  },
  maldicao(fx, x, y, o) {
    const r = (o.r ?? 1.8) * o.s;
    const c = o.c ?? rgb('#a040ff');
    fx.quad({ tex: fx.tex.circle, x, y: y + 0.03, z: -0.2, w: r * 1.6, h: r * 1.6, w1: r * 2.1, h1: r * 2.1, tilt: GROUND_TILT, spin: -1.2, life: 1.2, color: c, fadeIn: 0.1, fadeOut: 0.6 });
    fx.quad({ tex: fx.tex.column, x, y: y + r * 0.8, z: -0.4, w: r * 2, h: r * 1.6, w1: r * 1.4, h1: r * 2.2, life: 1.0, color: darken(c, 0.8), alpha: 0.6, fadeIn: 0.15, fadeOut: 0.5 });
    smoke(fx, x, y + 0.3, 10, rgb('#16061e'), 0.7, r * 0.8, 1.2, 1.2, 0.75);
    const n = fx.n(5 + r);
    for (let i = 0; i < n; i++) {
      fx.p(true, CELL.SKULL, x + rand(-r, r) * 0.8, y + rand(0.2, 1), rand(-0.2, 0.2), rand(1, 2.2), rand(0.8, 1.2), rand(0.4, 0.6), 0.2, whiten(c, 0.2), 0.95, 0, 0.4, 0, 0, 0.8);
    }
    const m = fx.n(14);
    for (let i = 0; i < m; i++) {
      const a = rand(0, TAU);
      fx.p(true, CELL.GLOW, x + Math.cos(a) * r, y + 0.8 + Math.sin(a) * r * 0.6, -Math.cos(a) * r * 1.8, -Math.sin(a) * r, 0.55, 0.3, 0.05, c, 1, 0, 0.3);
    }
  },
  raiz(fx, x, y, o) {
    const r = (o.r ?? 1.1) * o.s;
    const c = o.c ?? rgb('#8a6a3a');
    spikes(fx, x, y, r * 0.7, Math.max(3, Math.round(4 * Math.min(1, fx.mul + 0.3))), c, rgb('#5a4630'), 1.4 + r);
    fx.burst(CELL.LEAF, 8, x, y + 0.5, 2, 5, 1.2, 0.25, 0.2, rgb('#8acb4a'), { grav: 4, drag: 1.5, dir: Math.PI / 2, spread: 2.4, spin: 6, add: false });
  },
  osso(fx, x, y, o) {
    const r = (o.r ?? 0.9) * o.s;
    const c = o.c ?? rgb('#efe4c8');
    spikes(fx, x, y, r * 0.6, Math.max(2, Math.round(3 * Math.min(1, fx.mul + 0.3))), c, rgb('#d8ccb0'), 1.3 + r);
    flare(fx, x, y + 0.4, r * 2, 0.4, rgb('#9a70ff'), 0.6);
    smoke(fx, x, y + 0.2, 4, rgb('#2a2234'), 0.5, r * 0.6, 0.6, 0.9, 0.45);
  },
  estrela(fx, x, y, o) {
    const r = (o.r ?? 1.2) * o.s;
    const c = o.c ?? rgb('#a8e6ff');
    fx.quad({ tex: fx.tex.star5, x, y: y + 0.3, z: -0.6, w: r * 0.6, h: r * 0.6, w1: r * 2.4, h1: r * 2.4, spin: 3, life: 0.5, color: whiten(c, 0.3), fadeOut: 0.3, ease: 2 });
    fx.quad({ tex: fx.tex.rays, x, y: y + 0.3, z: -0.5, w: r * 0.6, h: r * 0.6, w1: r * 3, h1: r * 3, spin: -1.5, life: 0.5, color: c, alpha: 0.8, fadeOut: 0.3, ease: 2 });
    ringG(fx, x, y, 0.2, r * 1.4, 0.45, c);
    stars(fx, 14, x, y + 0.3, whiten(c, 0.4), 3, 8, 0.4, 0.7, 6);
    sparks(fx, 8, x, y + 0.2, c, 4, 9, 0.3, 0.35, 8, Math.PI / 2, 2.4);
    fx.flash(x, y + 0.5, c, 2, 0.3);
  },
  supernova(fx, x, y, o) {
    const r = (o.r ?? 8) * o.s;
    const c = o.c ?? rgb('#ffcf6a');
    const cy = y + 1.2;
    fx.quad({ tex: fx.tex.glow, x, y: cy, z: -0.3, w: r * 0.3, h: r * 0.3, w1: r * 2.4, h1: r * 2.4, life: 1.6, color: c, alpha: 0.55, fadeOut: 0.3, ease: 1 });
    fx.quad({ tex: fx.tex.glow, x, y: cy, z: -0.35, w: r * 0.2, h: r * 0.2, w1: r * 0.9, h1: r * 0.9, life: 1.0, color: WHITE, alpha: 0.7, fadeOut: 0.3, ease: 1 });
    fx.quad({ tex: fx.tex.rays, x, y: cy, z: -0.25, w: r * 0.4, h: r * 0.4, w1: r * 3, h1: r * 3, life: 1.6, color: c, alpha: 0.6, spin: 0.7, fadeOut: 0.4, ease: 1 });
    for (let i = 0; i < 3; i++) {
      fx.quad({ tex: fx.tex.shock, x, y: cy, z: -0.4, w: 0.5, h: 0.5, w1: r * (2.4 - i * 0.4), h1: r * (2.4 - i * 0.4), life: 0.9, delay: i * 0.18, color: i === 1 ? WHITE : c, fadeOut: 0.3, ease: 1 });
    }
    ringG(fx, x, y, 0.5, r * 1.2, 1.0, c);
    sparks(fx, 36, x, cy, whiten(c, 0.4), 10, 24, 0.6, 0.8, 0);
    stars(fx, 26, x, cy, WHITE, 4, 14, 0.6, 1.3, 0);
    fx.flash(x, cy, c, 6, 1.4);
  },
  raio_sol(fx, x, y, o) {
    const c = o.c ?? rgb('#ffa82a');
    const d = o.dir >= 0 ? 1 : -1;
    const L = o.r ?? 18;
    beamFx(fx, x, y, d, L, 1.25 * o.s, 0.9, c, rgb('#fff2b0'), () => {
      fx.quad({ tex: fx.tex.rays, x, y, z: -0.7, w: 1, h: 1, w1: 3.4 * o.s, h1: 3.4 * o.s, spin: 2, life: 0.9, color: c, fadeOut: 0.6 });
      const n = fx.n(16);
      for (let i = 0; i < n; i++) {
        fx.p(true, CELL.FLAME, x + d * rand(0, L), y + rand(-0.3, 0.3), d * rand(1, 3), rand(1, 3), rand(0.4, 0.8), rand(0.3, 0.6), 0.05, i % 2 ? c : rgb('#ffe080'), 1, -2, 1);
      }
    });
  },
  raio_cosmico(fx, x, y, o) {
    const c = o.c ?? rgb('#b06bff');
    const d = o.dir >= 0 ? 1 : -1;
    const L = o.r ?? 22;
    beamFx(fx, x, y, d, L, 1.5 * o.s, 1.0, c, rgb('#9ff6ff'), () => {
      fx.quad({ tex: fx.tex.circle, x, y, z: -0.7, w: 2.4 * o.s, h: 2.4 * o.s, spin: 4, life: 1.0, color: whiten(c, 0.3), fadeIn: 0.05, fadeOut: 0.6 });
      fx.quad({ tex: fx.tex.ring, x, y, z: -0.72, w: 1, h: 1, w1: 3.4 * o.s, h1: 3.4 * o.s, life: 0.6, color: rgb('#9ff6ff'), fadeOut: 0.4 });
      const n = fx.n(22);
      for (let i = 0; i < n; i++) {
        fx.p(true, CELL.STAR, x + d * rand(0, L), y + rand(-1, 1), d * rand(0.5, 2), rand(-0.6, 0.6), rand(0.6, 1.1), rand(0.25, 0.5), 0.05, i % 2 ? WHITE : rgb('#d0a0ff'), 1, 0, 0.5, 0, 3);
      }
    });
  },
};

export function runRecipe(fx: FxCtx, name: string, x: number, y: number, o: Opt): void {
  (R[name] ?? R.hit)(fx, x, y, o);
}

export const RECIPE_NAMES = Object.keys(R);
