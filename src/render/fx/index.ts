// Sistema de efeitos visuais de combate de "Lâminas de Kardavel".
//
// Arquitetura (pensada para Android):
//  - 2 SpriteManagers (aditivo e alpha normal) com sprites pré-alocados = partículas (1 draw call cada);
//  - 1 pool de quads (planos com material StandardMaterial próprio, criado UMA vez) para formas
//    maiores: cortes em meia-lua, anéis, colunas, feixes, raios, círculos mágicos, cabeças de projéteis;
//  - texturas 100% procedurais (DynamicTexture) criadas uma vez e compartilhadas;
//  - orçamento de partículas/quads por qualidade (baixa ≈ 40% de média);
//  - em 'alta': GlowLayer leve (só nos quads aditivos deste sistema) + 1 luz pontual para clarões.
import type { Scene } from '@babylonjs/core';
import type { FxSystem, Quality } from '../contracts';
import { FxCtx } from './ctx';
import { runRecipe } from './effects';
import type { Opt } from './effects';
import { rgb } from './pool';
import { ProjHandle } from './projectiles';

export { FxCtx } from './ctx';

export function createFx(scene: Scene, quality: Quality): FxSystem {
  const fx = new FxCtx(scene, quality);
  const projectiles = new Set<ProjHandle>();
  const opt: Opt = { dir: 1, c: null, r: undefined, s: 1 };
  let disposed = false;

  const sys: FxSystem = {
    spawn(name, x, y, opts) {
      if (disposed) return;
      opt.dir = opts?.dir ?? 1;
      opt.c = opts?.color ? rgb(opts.color) : null;
      opt.r = opts?.radius;
      opt.s = opts?.scale ?? 1;
      runRecipe(fx, name, x, y, opt);
    },

    projectile(visual, x, y, size) {
      if (disposed) return { set() {}, dispose() {} };
      const s = size > 0 ? Math.min(size, 3) : 0.3;
      const h = new ProjHandle(fx, projectiles, visual, x, y, s);
      projectiles.add(h);
      return h;
    },

    telegraph(x, y, w, h, time, color) {
      if (disposed) return;
      // (x, y) = centro da área; w×h em unidades do mundo.
      const c = rgb(color ?? '#ff3030');
      const life = Math.max(0.1, time);
      const ww = Math.max(0.3, w);
      const hh = Math.max(0.3, h);
      fx.quad({
        tex: fx.tex.telegraph, x, y, z: -0.15, w: ww, h: hh, life, color: c, blend: 'alpha', alpha: 0.7, fadeIn: 0.08, fadeOut: 0.97, ease: 0,
        upd: (q, k) => {
          // pulsa cada vez mais rápido conforme o golpe se aproxima
          const freq = 4 + k * 14;
          q.mat.alpha *= 0.55 + 0.45 * Math.sin(q.t * freq * Math.PI);
          if (k > 0.85) q.mat.alpha = Math.min(1, q.mat.alpha + (k - 0.85) * 4);
        },
      });
      // brilho aditivo interno que cresce até o disparo
      fx.quad({ tex: fx.tex.glow, x, y, z: -0.18, w: ww * 0.3, h: hh * 0.3, w1: ww * 1.1, h1: hh * 1.1, life, color: c, alpha: 0.45, fadeIn: 0.1, fadeOut: 0.92, ease: 0 });
      // linha no chão (base da área) para leitura rápida
      fx.quad({ tex: fx.tex.beam, x, y: y - hh / 2 + 0.04, z: -0.2, w: ww, h: 0.35, life, color: c, alpha: 0.9, fadeIn: 0.05, fadeOut: 0.95, flicker: 0.25, ease: 0 });
    },

    update(dt) {
      if (disposed) return;
      const d = Math.min(Math.max(dt, 0), 0.1); // proteção contra travadas longas
      for (const p of projectiles) p.tick(d);
      fx.update(d);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const p of [...projectiles]) p.dispose();
      projectiles.clear();
      fx.dispose();
    },
  };
  return sys;
}
