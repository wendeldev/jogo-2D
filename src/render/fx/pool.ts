// Pools de partículas (sprites) e de quads (malhas planas com material próprio).
// Nada é criado/destruído durante o jogo: tudo é alocado na criação e reciclado.
import { Color3, Color4, Constants, Mesh, MeshBuilder, Sprite, SpriteManager, StandardMaterial } from '@babylonjs/core';
import type { Scene, Texture } from '@babylonjs/core';
import { ATLAS_CELL } from './textures';

// ------------------------------------------------------------ cores

export type RGB = [number, number, number];
const colorCache = new Map<string, RGB>();
/** '#rrggbb' (ou '#rgb') → [r,g,b] 0..1, com cache. */
export function rgb(hex: string): RGB {
  let c = colorCache.get(hex);
  if (c) return c;
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  c = Number.isFinite(n) ? [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [1, 1, 1];
  colorCache.set(hex, c);
  return c;
}
/** Mistura a cor com branco (t=0 cor, t=1 branco). */
export function whiten(c: RGB, t: number): RGB {
  return [c[0] + (1 - c[0]) * t, c[1] + (1 - c[1]) * t, c[2] + (1 - c[2]) * t];
}
export function darken(c: RGB, t: number): RGB {
  return [c[0] * t, c[1] * t, c[2] * t];
}

// ------------------------------------------------------------ partículas

export interface Particle {
  sp: Sprite;
  alive: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number;
  t: number; life: number;
  s0: number; s1: number;
  r: number; g: number; b: number; a: number;
  grav: number; drag: number;
  rot: number; spin: number;
  /** >0: alinha o sprite à velocidade e estica proporcionalmente. */
  stretch: number;
  /** oscilação horizontal (bolhas, almas) */
  wob: number; wobPh: number;
  fadeIn: number;
}

/** Parâmetros de emissão (objeto reutilizado para evitar lixo). */
export interface Emit {
  cell: number;
  x: number; y: number; z: number;
  vx: number; vy: number;
  life: number;
  s0: number; s1: number;
  c: RGB; a: number;
  grav: number; drag: number;
  rot: number; spin: number;
  stretch: number;
  wob: number;
  fadeIn: number;
}

export function emitDefaults(e: Emit): Emit {
  e.cell = 0; e.x = 0; e.y = 0; e.z = -0.5; e.vx = 0; e.vy = 0; e.life = 0.5; e.s0 = 0.3; e.s1 = 0;
  e.c = [1, 1, 1]; e.a = 1; e.grav = 0; e.drag = 0; e.rot = 0; e.spin = 0; e.stretch = 0; e.wob = 0; e.fadeIn = 0;
  return e;
}

export class ParticlePool {
  readonly manager: SpriteManager;
  private readonly items: Particle[] = [];
  private cursor = 0;
  active = 0;

  constructor(scene: Scene, name: string, tex: Texture, capacity: number, additive: boolean) {
    this.manager = new SpriteManager(name, '', capacity, ATLAS_CELL, scene);
    this.manager.texture = tex as never;
    this.manager.blendMode = additive ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
    this.manager.disableDepthWrite = true;
    this.manager.isPickable = false;
    this.manager.fogEnabled = false;
    for (let i = 0; i < capacity; i++) {
      const sp = new Sprite(name + i, this.manager);
      sp.isVisible = false;
      sp.color = new Color4(1, 1, 1, 1);
      this.items.push({
        sp, alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, t: 0, life: 1, s0: 1, s1: 0, r: 1, g: 1, b: 1, a: 1,
        grav: 0, drag: 0, rot: 0, spin: 0, stretch: 0, wob: 0, wobPh: 0, fadeIn: 0,
      });
    }
  }

  get capacity(): number { return this.items.length; }

  /** Emite uma partícula; se o pool estiver cheio, recicla a mais antiga encontrada no anel. */
  emit(e: Emit): void {
    const n = this.items.length;
    let p: Particle | null = null;
    for (let k = 0; k < n; k++) {
      const it = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % n;
      if (!it.alive) { p = it; break; }
    }
    if (!p) {
      // pool cheio: substitui a que está no cursor (mais antiga aproximada)
      p = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % n;
    } else {
      this.active++;
    }
    p.alive = true;
    p.x = e.x; p.y = e.y; p.z = e.z; p.vx = e.vx; p.vy = e.vy;
    p.t = 0; p.life = Math.max(0.01, e.life);
    p.s0 = e.s0; p.s1 = e.s1;
    p.r = e.c[0]; p.g = e.c[1]; p.b = e.c[2]; p.a = e.a;
    p.grav = e.grav; p.drag = e.drag; p.rot = e.rot; p.spin = e.spin; p.stretch = e.stretch;
    p.wob = e.wob; p.wobPh = Math.random() * 6.28; p.fadeIn = e.fadeIn;
    const sp = p.sp;
    sp.cellIndex = e.cell;
    sp.isVisible = true;
    this.apply(p, 0);
  }

  private apply(p: Particle, k: number): void {
    const sp = p.sp;
    const size = p.s0 + (p.s1 - p.s0) * k;
    sp.position.set(p.x, p.y, p.z);
    let alpha = p.a * (1 - k * k);
    if (p.fadeIn > 0) alpha *= Math.min(1, p.t / p.fadeIn);
    sp.color.set(p.r, p.g, p.b, alpha);
    if (p.stretch > 0) {
      const sp2 = Math.hypot(p.vx, p.vy);
      sp.angle = Math.atan2(p.vy, p.vx);
      sp.width = size * (1 + Math.min(4, sp2 * p.stretch));
      sp.height = size * 0.6;
    } else {
      sp.angle = p.rot;
      sp.width = size;
      sp.height = size;
    }
  }

  update(dt: number): void {
    if (this.active === 0) return;
    for (const p of this.items) {
      if (!p.alive) continue;
      p.t += dt;
      if (p.t >= p.life) {
        p.alive = false;
        p.sp.isVisible = false;
        this.active--;
        continue;
      }
      if (p.drag > 0) {
        const f = Math.max(0, 1 - p.drag * dt);
        p.vx *= f; p.vy *= f;
      }
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.wob !== 0) p.x += Math.sin(p.t * 9 + p.wobPh) * p.wob * dt;
      p.rot += p.spin * dt;
      this.apply(p, p.t / p.life);
    }
  }

  clear(): void {
    for (const p of this.items) {
      p.alive = false;
      p.sp.isVisible = false;
    }
    this.active = 0;
  }

  dispose(): void {
    this.manager.dispose();
  }
}

// ------------------------------------------------------------ quads

export type Blend = 'add' | 'alpha';

export interface Quad {
  mesh: Mesh;
  mat: StandardMaterial;
  alive: boolean;
  /** pertence a um projétil (não expira nem é roubado) */
  persistent: boolean;
  additive: boolean;
  t: number; life: number; delay: number;
  x: number; y: number; z: number;
  vx: number; vy: number;
  rot: number; spin: number; tilt: number;
  sx0: number; sx1: number; sy0: number; sy1: number;
  /** 0 linear, 1 ease-out cúbico, 2 ease-out rápido (quint) */
  ease: number;
  a: number; fadeIn: number; fadeOut: number;
  flicker: number;
  r: number; g: number; b: number;
  /** animação extra opcional (k = progresso 0..1) */
  upd: ((q: Quad, k: number, dt: number) => void) | null;
  /** valores livres para animações customizadas */
  u0: number; u1: number;
}

export interface QuadSpec {
  tex: Texture;
  x: number; y: number; z?: number;
  w: number; h: number;
  w1?: number; h1?: number;
  life: number; delay?: number;
  color: RGB; alpha?: number;
  blend?: Blend;
  rot?: number; spin?: number; tilt?: number;
  vx?: number; vy?: number;
  ease?: number;
  fadeIn?: number; fadeOut?: number;
  flicker?: number;
  upd?: (q: Quad, k: number, dt: number) => void;
}

function easeK(e: number, k: number): number {
  if (e === 1) return 1 - (1 - k) ** 3;
  if (e === 2) return 1 - (1 - k) ** 5;
  return k;
}

export class QuadPool {
  private readonly items: Quad[] = [];
  active = 0;

  constructor(scene: Scene, capacity: number) {
    for (let i = 0; i < capacity; i++) {
      const mesh = MeshBuilder.CreatePlane('fxq' + i, { size: 1, sideOrientation: Mesh.DOUBLESIDE }, scene);
      mesh.isPickable = false;
      mesh.doNotSyncBoundingInfo = true;
      mesh.alwaysSelectAsActiveMesh = true; // evita custo de culling (são poucos e pequenos)
      mesh.setEnabled(false);
      const mat = new StandardMaterial('fxqm' + i, scene);
      mat.disableLighting = true;
      mat.backFaceCulling = false;
      mat.specularColor = new Color3(0, 0, 0);
      mat.diffuseColor = new Color3(0, 0, 0);
      mat.emissiveColor = new Color3(1, 1, 1);
      mat.useAlphaFromDiffuseTexture = true;
      mat.disableDepthWrite = true;
      mat.fogEnabled = false;
      mat.alphaMode = Constants.ALPHA_ADD;
      mesh.material = mat;
      const q: Quad = {
        mesh, mat, alive: false, persistent: false, additive: true, t: 0, life: 1, delay: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0,
        rot: 0, spin: 0, tilt: 0, sx0: 1, sx1: 1, sy0: 1, sy1: 1, ease: 0, a: 1, fadeIn: 0, fadeOut: 0.5, flicker: 0,
        r: 1, g: 1, b: 1, upd: null, u0: 0, u1: 0,
      };
      mesh.metadata = { fxQuad: q };
      this.items.push(q);
    }
  }

  get capacity(): number { return this.items.length; }
  meshes(): Mesh[] { return this.items.map((q) => q.mesh); }

  private take(allowSteal: boolean): Quad | null {
    for (const q of this.items) if (!q.alive) { this.active++; return q; }
    if (!allowSteal) return null;
    // rouba o efeito (não persistente) mais próximo do fim
    let best: Quad | null = null;
    let bestK = -1;
    for (const q of this.items) {
      if (q.persistent) continue;
      const k = q.t / q.life;
      if (k > bestK) { bestK = k; best = q; }
    }
    return best;
  }

  spawn(s: QuadSpec, persistent = false): Quad | null {
    const q = this.take(true);
    if (!q) return null;
    q.alive = true;
    q.persistent = persistent;
    q.t = 0;
    q.life = Math.max(0.01, s.life);
    q.delay = s.delay ?? 0;
    q.x = s.x; q.y = s.y; q.z = s.z ?? -0.45;
    q.vx = s.vx ?? 0; q.vy = s.vy ?? 0;
    q.rot = s.rot ?? 0; q.spin = s.spin ?? 0; q.tilt = s.tilt ?? 0;
    q.sx0 = s.w; q.sy0 = s.h; q.sx1 = s.w1 ?? s.w; q.sy1 = s.h1 ?? s.h;
    q.ease = s.ease ?? 1;
    q.a = s.alpha ?? 1;
    q.fadeIn = s.fadeIn ?? 0;
    q.fadeOut = s.fadeOut ?? 0.5;
    q.flicker = s.flicker ?? 0;
    q.r = s.color[0]; q.g = s.color[1]; q.b = s.color[2];
    q.upd = s.upd ?? null;
    q.u0 = 0; q.u1 = 0;
    const additive = (s.blend ?? 'add') === 'add';
    q.additive = additive;
    const mat = q.mat;
    if (mat.diffuseTexture !== s.tex) mat.diffuseTexture = s.tex;
    mat.alphaMode = additive ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
    mat.emissiveColor.set(q.r, q.g, q.b);
    // Decalques deitados no chão ignoram o teste de profundidade: o chão (visto quase de lado)
    // esconderia a metade da frente. Demais quads respeitam a profundidade normalmente.
    mat.depthFunction = q.tilt !== 0 ? Constants.ALWAYS : 0;
    q.mesh.setEnabled(q.delay <= 0);
    this.applyQuad(q, 0, 0);
    return q;
  }

  release(q: Quad): void {
    if (!q.alive) return;
    q.alive = false;
    q.persistent = false;
    q.upd = null;
    q.mesh.setEnabled(false);
    this.active--;
  }

  private applyQuad(q: Quad, k: number, dt: number): void {
    const e = easeK(q.ease, k);
    const m = q.mesh;
    m.scaling.x = q.sx0 + (q.sx1 - q.sx0) * e;
    m.scaling.y = q.sy0 + (q.sy1 - q.sy0) * e;
    m.scaling.z = 1;
    let al = q.a;
    if (!q.persistent) {
      if (q.fadeIn > 0) al *= Math.min(1, (k * q.life) / q.fadeIn);
      if (k > q.fadeOut) al *= Math.max(0, 1 - (k - q.fadeOut) / (1 - q.fadeOut));
    }
    if (q.flicker > 0) al *= 1 - q.flicker * Math.random();
    q.mat.alpha = al;
    if (q.upd) q.upd(q, k, dt);
    m.position.set(q.x, q.y, q.z);
    m.rotation.set(q.tilt, 0, q.rot);
    q.mat.emissiveColor.set(q.r, q.g, q.b);
  }

  update(dt: number): void {
    if (this.active === 0) return;
    for (const q of this.items) {
      if (!q.alive) continue;
      if (q.delay > 0) {
        q.delay -= dt;
        if (q.delay > 0) continue;
        q.mesh.setEnabled(true);
      }
      q.t += dt;
      if (!q.persistent && q.t >= q.life) { this.release(q); continue; }
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.spin * dt;
      this.applyQuad(q, q.persistent ? 0 : q.t / q.life, dt);
    }
  }

  /** Reaplica transformações de um quad persistente (projéteis) sem avançar o tempo. */
  refresh(q: Quad): void {
    this.applyQuad(q, 0, 0);
  }

  clear(): void {
    for (const q of this.items) if (q.alive) this.release(q);
  }

  dispose(): void {
    for (const q of this.items) {
      q.mesh.dispose(false, false);
      q.mat.dispose(false, false);
    }
    this.items.length = 0;
  }
}
