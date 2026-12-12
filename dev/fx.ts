// Bancada de efeitos visuais: dispara em sequência todos os FX_NAMES, projéteis e telegrafia.
// Parâmetros: ?fx=nome (fixa um efeito), ?proj=nome (fixa um projétil), ?q=baixa|media|alta,
// ?manual=1 (sem laço automático; o teste avança o tempo com window.__fxShow).
import { Color3, Color4, Engine, FreeCamera, HemisphericLight, MeshBuilder, Scene, StandardMaterial, Vector3 } from '@babylonjs/core';
import { FX_NAMES, PROJECTILE_VISUALS } from '../src/render/contracts';
import type { FxSystem, Quality } from '../src/render/contracts';
import { createFx } from '../src/render/fx';

const params = new URLSearchParams(location.search);
const quality = (params.get('q') ?? 'media') as Quality;
const manual = params.get('manual') === '1';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLDivElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.03, 0.035, 0.06, 1);
const cam = new FreeCamera('cam', new Vector3(0, 3, -22), scene);
cam.setTarget(new Vector3(0, 2, 0));
cam.fov = 0.8;
const hemi = new HemisphericLight('h', new Vector3(0.2, 1, -0.4), scene);
hemi.intensity = 0.7;
hemi.groundColor = new Color3(0.15, 0.12, 0.18);

// chão simples e dois "bonecos" de referência (1.8 m)
const ground = MeshBuilder.CreateBox('chao', { width: 60, height: 8, depth: 6 }, scene);
ground.position.set(0, -4, 1);
const gm = new StandardMaterial('gm', scene);
gm.diffuseColor = new Color3(0.22, 0.2, 0.24);
gm.specularColor = new Color3(0, 0, 0);
ground.material = gm;
const bm = new StandardMaterial('bm', scene);
bm.diffuseColor = new Color3(0.35, 0.38, 0.45);
bm.specularColor = new Color3(0, 0, 0);
for (const x of [-5, 5]) {
  const b = MeshBuilder.CreateCapsule('boneco' + x, { height: 1.8, radius: 0.35 }, scene);
  b.position.set(x, 0.9, 0);
  b.material = bm;
}

const fx: FxSystem = createFx(scene, quality);

// ------------------------------------------------------------ demonstrações

interface Demo { tick(t: number): boolean }
const demos: Demo[] = [];

/** Raios/comprimentos típicos (dados das habilidades/inimigos). */
const AREA: Record<string, number> = {
  giro: 2.6, tremor: 4.2, lamina_luz: 6, raio: 2.2, meteoro: 1.6, runa: 7, cortes: 3, eclipse: 9, fogo_chao: 1.6,
  maldicao: 1.8, raiz: 1.1, osso: 0.9, estrela: 1.2, supernova: 7, slam: 2.5, summon: 1.3,
};
const BEAMS: Record<string, number> = { beam: 12, raio_sol: 14, raio_cosmico: 16 };
const IMPACT_Y = new Set(['hit', 'hit_crit', 'block', 'slash', 'explosion', 'fire_burst', 'ice_burst', 'shadow', 'poison', 'break', 'pickup']);

function spawnFx(name: string): void {
  if (name in BEAMS) {
    fx.spawn(name, -8, 1.2, { dir: 1, radius: BEAMS[name] });
  } else if (name === 'slash') {
    fx.spawn('slash', -3.6, 1.1, { dir: 1 });
    fx.spawn('slash', 3.6, 1.1, { dir: -1, color: '#ffb070' });
  } else if (name in AREA) {
    fx.spawn(name, 0, 0, { radius: AREA[name], dir: 1 });
  } else if (IMPACT_Y.has(name)) {
    fx.spawn(name, 0, 1.1, { dir: 1 });
  } else {
    fx.spawn(name, 0, 0, { dir: 1 });
  }
}

function launch(visual: string): void {
  const rain = visual === 'meteoro' || visual === 'estrela' || visual === 'raiz' || visual === 'osso';
  const n = visual.startsWith('flecha') || visual === 'adaga' || visual === 'areia' ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * 0.12;
    const size = visual === 'onda_fogo' ? 1.4 : visual === 'orbe_arcano_grande' ? 0.6 : visual === 'meteoro' ? 0.6 : 0.35;
    const x0 = rain ? -3 + i : -9;
    const y0 = rain ? 9 : 1.2;
    const h = fx.projectile(visual, x0, y0, size);
    const dur = 1.6;
    const grav = visual.startsWith('flecha') ? 3 : visual === 'esporo' ? 4 : 0;
    demos.push({
      tick(t) {
        if (t > dur) { h.dispose(); return false; }
        let x: number, y: number, vx: number, vy: number;
        if (rain) {
          vx = 2.5; vy = -6;
          x = x0 + vx * t; y = y0 + vy * t;
        } else {
          vx = 18 / dur;
          const vy0 = Math.tan(off) * vx + (grav * dur) / 2;
          x = x0 + vx * t;
          y = y0 + vy0 * t - 0.5 * grav * t * t;
          vy = vy0 - grav * t;
        }
        h.set(x, y, Math.atan2(vy, vx));
        return true;
      },
    });
  }
}

interface Item { label: string; run(): void; dur: number }
const items: Item[] = [];
for (const n of FX_NAMES) items.push({ label: 'efeito: ' + n, run: () => spawnFx(n), dur: n === 'eclipse' || n === 'supernova' || n === 'lamina_luz' || n === 'runa' ? 2.2 : 1.5 });
for (const v of PROJECTILE_VISUALS) items.push({ label: 'projétil: ' + v, run: () => launch(v), dur: 1.8 });
items.push({
  label: 'telegrafia', dur: 2.2, run: () => {
    fx.telegraph(-4, 1, 4, 2, 1.6);
    fx.telegraph(4, 0.15, 6, 0.3, 1.6, '#ff8030');
  },
});

const fixFx = params.get('fx');
const fixProj = params.get('proj');
let seq: Item[] = items;
if (fixFx) seq = [{ label: 'efeito: ' + fixFx, run: () => spawnFx(fixFx), dur: 1.6 }];
else if (fixProj) seq = [{ label: 'projétil: ' + fixProj, run: () => launch(fixProj), dur: 1.8 }];

let clock = 0;
let idx = -1;
let next = 0;
const starts = new WeakMap<Demo, number>();

function step(dt: number): void {
  clock += dt;
  if (!manual && clock >= next) {
    idx = (idx + 1) % seq.length;
    const it = seq[idx];
    hud.textContent = it.label;
    it.run();
    next = clock + it.dur;
  }
  for (let i = demos.length - 1; i >= 0; i--) {
    const d = demos[i];
    if (!starts.has(d)) starts.set(d, clock);
    if (!d.tick(clock - (starts.get(d) ?? clock))) demos.splice(i, 1);
  }
  fx.update(dt);
}

// ------------------------------------------------------------ ganchos de teste

declare global {
  interface Window {
    __fxReady?: boolean;
    __fxNames?: { fx: readonly string[]; proj: readonly string[] };
    __fxShow?: (kind: 'fx' | 'proj' | 'tele', name: string, seconds: number) => void;
    __fxStress?: (count: number, seconds: number) => Promise<{ avgFrameMs: number; maxFrameMs: number; avgUpdateMs: number; frames: number; fps: number }>;
  }
}
window.__fxNames = { fx: FX_NAMES, proj: PROJECTILE_VISUALS };
window.__fxShow = (kind, name, seconds) => {
  hud.textContent = (kind === 'fx' ? 'efeito: ' : kind === 'proj' ? 'projétil: ' : '') + name;
  if (kind === 'fx') spawnFx(name);
  else if (kind === 'proj') launch(name);
  else fx.telegraph(-4, 1, 4, 2, 1.6), fx.telegraph(4, 0.15, 6, 0.3, 1.6, '#ff8030');
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) step(dt);
  scene.render();
};
window.__fxStress = (count, seconds) => new Promise((resolve) => {
  const names = FX_NAMES;
  let spawned = 0;
  let frames = 0;
  let sum = 0;
  let max = 0;
  let upd = 0;
  let t = 0;
  let last = performance.now();
  const t0 = last;
  const loop = (): void => {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    t += dt;
    const want = Math.min(count, Math.floor((t / 1) * count));
    while (spawned < want) {
      const n = names[spawned % names.length];
      fx.spawn(n, (Math.random() - 0.5) * 16, Math.random() * 3, { dir: Math.random() < 0.5 ? 1 : -1, radius: n in AREA ? AREA[n] : n in BEAMS ? 10 : undefined });
      spawned++;
    }
    const u0 = performance.now();
    fx.update(Math.min(dt, 0.1));
    upd += performance.now() - u0;
    scene.render();
    if (frames > 0) { sum += dt * 1000; max = Math.max(max, dt * 1000); }
    frames++;
    if (now - t0 < seconds * 1000) requestAnimationFrame(loop);
    else resolve({ avgFrameMs: sum / Math.max(1, frames - 1), maxFrameMs: max, avgUpdateMs: upd / frames, frames, fps: (frames - 1) / ((now - t0) / 1000) });
  };
  requestAnimationFrame(loop);
});

let lastT = performance.now();
if (!manual) {
  engine.runRenderLoop(() => {
    const now = performance.now();
    step(Math.min(0.1, (now - lastT) / 1000));
    lastT = now;
    scene.render();
  });
} else {
  scene.render();
}
window.addEventListener('resize', () => engine.resize());
scene.executeWhenReady(() => { window.__fxReady = true; });
