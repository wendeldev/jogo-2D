// Bancada do cenário: ?level=bosque_1&q=media&x=40 [&auto=1 percorre a fase] [&acts=1 abre baús/quebra/destranca]
// Setas ←/→ movem a câmera. Expõe window.__env com estatísticas (draw calls, meshes ativas).
import { Engine, Scene, UniversalCamera, Vector3, MeshBuilder, StandardMaterial, Color3, SceneInstrumentation } from '@babylonjs/core';
import { setCharacterModelBase } from '../src/render/characters/glbModels';
setCharacterModelBase('../');
import { generateLevel } from '../src/sim/levelgen';
import { buildEnvironment } from '../src/render/environment';
import type { Quality } from '../src/render/contracts';

const qs = new URLSearchParams(location.search);
const level = generateLevel(qs.get('level') ?? 'bosque_1');
const quality = (qs.get('q') ?? 'media') as Quality;
let camX = parseFloat(qs.get('x') ?? '40');
const auto = qs.get('auto') === '1';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false }, true);
const scene = new Scene(engine);
const cam = new UniversalCamera('cam', new Vector3(camX, 8, -22), scene);
cam.fov = 0.8; cam.minZ = 0.3; cam.maxZ = 1000;

// boneco de referência (1.8 m) no plano de jogo
const dummy = MeshBuilder.CreateCapsule('dummy', { height: 1.8, radius: 0.35 }, scene);
const dm = new StandardMaterial('dm', scene); dm.diffuseColor = new Color3(0.85, 0.2, 0.2); dummy.material = dm;

const env = buildEnvironment(scene, level, quality);
const hide = (qs.get('hide') ?? '').split(',').filter(Boolean);
for (const m of scene.meshes) if (hide.some((h) => m.name.startsWith(h))) m.setEnabled(false);
const inst = new SceneInstrumentation(scene);
inst.captureFrameTime = true;

function groundAt(x: number): number {
  let best = 0;
  for (const s of level.solids) if ((s.kind === 'ground' || s.kind === 'platform') && x >= s.x && x <= s.x + s.w && s.y + s.h < 14 && s.kind === 'ground') best = Math.max(best, s.y + s.h);
  return best;
}
const keys: Record<string, boolean> = {};
addEventListener('keydown', (e) => { keys[e.key] = true; });
addEventListener('keyup', (e) => { keys[e.key] = false; });

let camY = groundAt(camX);
let frames = 0;
const hud = document.getElementById('hud')!;
engine.runRenderLoop(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  if (auto) camX += dt * 8;
  if (keys.ArrowRight) camX += dt * 14;
  if (keys.ArrowLeft) camX -= dt * 14;
  camX = Math.max(8, Math.min(level.width - 8, camX));
  const gy = groundAt(camX);
  camY += (gy - camY) * Math.min(1, dt * 4);
  dummy.position.set(camX, gy + 0.9, 0);
  cam.position.set(camX, camY + 4, -22);
  cam.setTarget(new Vector3(camX, camY + 2, 0));
  env.update(dt, cam.position.x, cam.position.y);
  scene.render();
  frames++;
  if (frames % 15 === 0) {
    const s = { level: level.id, quality, x: Math.round(camX), activeMeshes: scene.getActiveMeshes().length, drawCalls: inst.drawCallsCounter.lastSecAverage || inst.drawCallsCounter.current, frameMs: +inst.frameTimeCounter.lastSecAverage.toFixed(2), fps: Math.round(engine.getFps()), meshes: scene.meshes.length, particles: scene.particleSystems.reduce((a, p) => a + p.getActiveCount(), 0) };
    (window as unknown as { __env: unknown }).__env = s;
    hud.textContent = Object.entries(s).map(([k, v]) => `${k}: ${v}`).join('\n');
  }
});
addEventListener('resize', () => engine.resize());

if (qs.get('acts') === '1') {
  setTimeout(() => {
    for (const c of level.chests) env.openChest(c.id);
    for (const s of level.solids) if (s.kind === 'breakable' && s.id !== undefined) env.breakSolid(s.id);
    for (const p of level.portals) env.setPortalLocked(p.id, !p.locked);
  }, 400);
}
(window as unknown as { __envHandle: unknown; __scene: unknown }).__envHandle = env;
(window as unknown as { __scene: unknown }).__scene = scene;
