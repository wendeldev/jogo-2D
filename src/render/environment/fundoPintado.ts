// FUNDO ESCULPIDO: céu pintado + 3 camadas assadas a partir das peças 3D (dev/assar.ts).
// Cada camada é um plano no mundo, repetido em x, com a névoa da distância já na textura: 4 draw calls no total.
import { Constants, InstancedMesh, Mesh, MeshBuilder, Color3, type Scene } from '../babylon';
import type { LevelData } from '../../sim/types';
import type { Quality } from '../contracts';
import type { BackgroundHandle } from './background';
import { sceneryTexture } from './scenery';
import { Geo, Rand, canvasTex, unlitMat } from './util';

/** Largura/altura (m) e distância de cada camada; kx/ky = quanto ela acompanha a câmera. */
const CAMADAS = [
  { id: 'l3', w: 256, h: 80, z: 165, kx: 0.35, ky: 0.75, dy: 0 },
  { id: 'l2', w: 128, h: 40, z: 74, kx: 0.1, ky: 0.42, dy: 0 },
  { id: 'l1', w: 64, h: 20, z: 31, kx: 0, ky: 0.14, dy: 0 },
] as const;

export function buildPaintedBackground(scene: Scene, level: LevelData, quality: Quality, rnd: Rand): BackgroundHandle {
  const own: { dispose(): void }[] = [], followers: { m: Mesh; kx: number; ky: number; oy: number }[] = [];
  const updaters: ((t: number) => void)[] = [];

  const sky = MeshBuilder.CreatePlane('env_sky', { width: 960, height: 480 }, scene);
  const st = sceneryTexture(scene, `${level.theme}_ceu`, false), sm = unlitMat('env_sky_mat', scene);
  sm.diffuseTexture = st; sm.disableDepthWrite = true; sky.material = sm; sky.isPickable = false; sky.position.z = 420;
  own.push(sky, sm, st); followers.push({ m: sky, kx: 1, ky: 1, oy: 92 });

  CAMADAS.forEach((L, i) => {
    const t = sceneryTexture(scene, `${level.theme}_${L.id}`, false); t.hasAlpha = true;
    const mat = unlitMat('env_layer_mat_' + L.id, scene);
    mat.diffuseTexture = t; mat.useAlphaFromDiffuseTexture = true; mat.disableDepthWrite = true; mat.backFaceCulling = false;
    // o fim da textura se repete para baixo (v < 0 com clamp): nunca abre um vão sob o chão
    const g = new Geo(), x0 = -340, x1 = level.width + 340, yb = -0.09 * L.h, sob = 90, W = Color3.White();
    const u0 = x0 / L.w, u1 = x1 / L.w, esc = new Color3(0.45, 0.45, 0.45), q = L.h * 0.7;
    g.quad([x0, yb, 0], [x1, yb, 0], [x1, yb + L.h, 0], [x0, yb + L.h, 0], [0, 0, -1], [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], [W, W, W, W]);
    g.quad([x0, yb - q, 0], [x1, yb - q, 0], [x1, yb, 0], [x0, yb, 0], [0, 0, -1], [[u0, -1], [u1, -1], [u1, 0], [u0, 0]], [esc, esc, W, W]);
    g.quad([x0, yb - sob, 0], [x1, yb - sob, 0], [x1, yb - q, 0], [x0, yb - q, 0], [0, 0, -1], [[u0, -2], [u1, -2], [u1, -1], [u0, -1]], [esc, esc, esc, esc]);
    const m = g.build('env_layer_' + L.id, scene);
    m.material = mat; m.position.z = L.z; m.alphaIndex = i; m.alwaysSelectAsActiveMesh = true;
    own.push(m, mat, t); followers.push({ m, kx: L.kx, ky: L.ky, oy: L.dy });
  });

  if (level.theme === 'bosque' && quality !== 'baixa') { // feixes de luz entre as copas
    const tex = canvasTex('env_shaft_tex', scene, 64, 256, (g, w, h) => {
      const gx = g.createLinearGradient(0, 0, w, 0);
      gx.addColorStop(0, 'rgba(255,230,160,0)'); gx.addColorStop(0.5, 'rgba(255,230,160,1)'); gx.addColorStop(1, 'rgba(255,230,160,0)');
      g.fillStyle = gx; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-in';
      const gy = g.createLinearGradient(0, 0, 0, h); gy.addColorStop(0, 'rgba(0,0,0,0.9)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gy; g.fillRect(0, 0, w, h);
    }, { alpha: true });
    const mat = unlitMat('env_shaft_mat', scene);
    mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.alphaMode = Constants.ALPHA_ADD; mat.emissiveColor = new Color3(0.42, 0.34, 0.18); mat.backFaceCulling = false; mat.disableDepthWrite = true;
    const base = MeshBuilder.CreatePlane('env_shaft', { width: 1, height: 1 }, scene);
    base.material = mat; base.isVisible = false; base.isPickable = false; base.alphaIndex = 10; own.push(base, mat, tex);
    for (let x = 0; x < level.width; x += rnd.range(16, 30)) {
      const s: InstancedMesh = base.createInstance('env_shaft_i');
      s.scaling.set(rnd.range(3, 7), 46, 1); s.position.set(x, 12, rnd.range(12, 26)); s.rotation.z = -0.38; s.isPickable = false; s.alphaIndex = 10;
    }
    updaters.push((t) => { mat.alpha = 0.75 + 0.25 * Math.sin(t * 0.6); });
  }

  return {
    update(_dt, camX, camY, time) {
      for (const f of followers) { f.m.position.x = camX * f.kx; f.m.position.y = (camY - 7) * f.ky + f.oy + (f.kx === 1 ? 7 : 0); }
      for (const u of updaters) u(time);
    },
    dispose() { for (const d of own.reverse()) d.dispose(); },
  };
}
