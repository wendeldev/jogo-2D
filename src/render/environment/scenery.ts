// Peças de cenário esculpidas no Tripo (public/assets/scenery, preparadas por tools/cenario/processar.mjs).
// Cada peça vira UMA malha com material simples (luz do cenário, sem PBR), pronta para thin instances.
import { Color3, Mesh, StandardMaterial, Texture, Vector3, type Scene } from '../babylon';
import type { ThemeId } from '../../sim/types';
import { freezeMesh } from './util';
import { loadGlb, glbEnabled, modelBase } from '../characters/glbModels';

export interface SceneryPiece { mesh: Mesh; size: Vector3 }

const cache = new WeakMap<Scene, Map<string, Promise<SceneryPiece | null>>>();

/** Carrega (uma vez por cena) a peça. Nunca rejeita: null = arquivo ausente ou GLB desligado. */
export function loadScenery(scene: Scene, id: string): Promise<SceneryPiece | null> {
  if (!glbEnabled()) return Promise.resolve(null);
  let c = cache.get(scene);
  if (!c) cache.set(scene, c = new Map());
  let p = c.get(id);
  if (!p) {
    p = loadGlb(scene, `${modelBase()}assets/scenery/${id}.glb`).then((k) => {
      if (!k) return null;
      if (scene.isDisposed) { k.dispose(); return null; }
      const parts = k.meshes.filter((m): m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
      const src = parts[0];
      const pbr = src.material as unknown as { albedoTexture?: StandardMaterial['diffuseTexture'] } | null;
      k.addAllToScene();
      for (const m of parts) m.computeWorldMatrix(true);
      const mesh = Mesh.MergeMeshes(parts, true, true);
      if (!mesh) return null;
      const mat = new StandardMaterial(`env_sc_${id}`, scene);
      mat.diffuseTexture = pbr?.albedoTexture ?? null;
      mat.specularColor = Color3.Black();
      // do GLB só ficam a malha mesclada e a textura: raiz e materiais PBR vazariam a cada fase
      for (const m of k.meshes) if (!m.isDisposed()) m.dispose();
      for (const t of k.transformNodes) t.dispose();
      for (const m of k.materials) m.dispose(false, false);
      mesh.name = `env_sc_${id}`; mesh.sideOrientation = 1 - (mesh.sideOrientation ?? 1); // faces espelhadas pelo GLB destro
      mesh.material = mat; mesh.isPickable = false; mesh.setEnabled(false);
      const bb = mesh.getBoundingInfo().boundingBox;
      return { mesh, size: bb.maximum.subtract(bb.minimum) };
    }).catch((err) => { if (!scene.isDisposed) console.warn('[cenário] falha em', id, err); return null; });
    c.set(id, p);
  }
  return p;
}

/** Descarta as peças da fase anterior (cada região usa as suas). */
export function releaseScenery(scene: Scene): void {
  const c = cache.get(scene); if (!c) return;
  cache.delete(scene);
  for (const p of c.values()) void p.then((k) => { if (k && !scene.isDisposed) k.mesh.dispose(false, true); });
}

/** Textura assada (tools/cenario). wrapV falso = a última linha se repete para baixo. */
export function sceneryTexture(scene: Scene, name: string, wrapV = true): Texture {
  const t = new Texture(`${modelBase()}assets/scenery/${name}.webp`, scene, { samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
  t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = wrapV ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 4;
  return t;
}

/** Cenário esculpido ligado? (?glb=0 volta ao cenário procedural.) */
export const sculpted = (): boolean => glbEnabled();

export const PREFIX: Record<ThemeId, string> = { vila: 'vila', bosque: 'bosque', catacumbas: 'cata', dunas: 'dunas', cidadela: 'cida', picos: 'picos' };

/** Claridade mínima das peças por região: nas escuras, sem isso o caminho some. */
export const LIFT: Record<ThemeId, number> = { vila: 0.12, bosque: 0.16, catacumbas: 0.4, dunas: 0.12, cidadela: 0.32, picos: 0.15 };

/** Desenha a peça em vários lugares com 1 draw call. mats = matrizes 4×4; cols = tinta por instância. */
export function placeScenery(p: SceneryPiece, name: string, mats: Float32Array, cols: Float32Array | null, maxLights: number, lift: number): Mesh {
  const m = p.mesh.clone(name); m.makeGeometryUnique();
  const mat = m.material as StandardMaterial;
  mat.unfreeze(); mat.maxSimultaneousLights = maxLights;
  mat.emissiveColor = new Color3(lift, lift, lift); // a pintura continua legível na sombra
  mat.freeze();
  m.thinInstanceSetBuffer('matrix', mats, 16, true);
  if (cols) m.thinInstanceSetBuffer('color', cols, 4, true);
  m.thinInstanceRefreshBoundingInfo(false);
  m.setEnabled(true); freezeMesh(m);
  return m;
}
