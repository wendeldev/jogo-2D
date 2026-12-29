// Carregamento dos modelos GLB dos personagens (gerados no Tripo AI, pós-processados por tools/tripo/process.mjs).
// - O loader glTF é registrado sob demanda e vai para um chunk separado (não pesa no bundle principal).
// - Cada arquivo é carregado uma vez num AssetContainer e clonado por inimigo (geometria e texturas compartilhadas).
// - Falha ou ausência do arquivo => null; o chamador mantém o modelo procedural (fallback).
import { RegisterSceneLoaderPlugin, LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { GLTFFileLoaderMetadata } from '@babylonjs/loaders/glTF/glTFFileLoader.metadata';
import { registerBuiltInGLTFExtensions } from '@babylonjs/loaders/glTF/2.0/Extensions/dynamic';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AbstractMesh, Scene, TransformNode } from '../babylon';
import { CHARACTER_MODELS, type CharacterModelInfo } from './modelManifest';

/** Prefixo dos arquivos (o jogo roda em ./; páginas em dev/ usam ../). */
let base = './';
export function setCharacterModelBase(b: string): void { base = b; }
export const modelBase = (): string => base;

let registered = false;
function ensureLoader(): void {
  if (registered) return;
  registered = true;
  // decodificador meshopt servido junto do jogo (sem CDN: o APK precisa funcionar offline)
  MeshoptCompression.Configuration = { decoder: { url: `${base}vendor/meshopt_decoder.js` } };
  RegisterSceneLoaderPlugin({
    ...GLTFFileLoaderMetadata,
    createPlugin: async (options: Record<string, unknown>) => {
      const [{ GLTFFileLoader, RegisterGLTF2Loader }, { RegisterInstancedMesh }] = await Promise.all([
        import('@babylonjs/loaders/glTF/2.0/glTFLoader.pure'),
        import('@babylonjs/core/Meshes/instancedMesh.pure'),
      ]);
      RegisterInstancedMesh();
      RegisterGLTF2Loader();
      return new GLTFFileLoader(options[GLTFFileLoaderMetadata.name] as never);
    },
  } as never);
  registerBuiltInGLTFExtensions();
}

/** Desliga os GLB (ex.: ?glb=0 ou configuração de qualidade). */
let enabled = typeof location === 'undefined' || new URLSearchParams(location.search).get('glb') !== '0';
export function setCharacterModelsEnabled(v: boolean): void { enabled = v; }

export function glbEnabled(): boolean { return enabled; }

/** Carrega um GLB qualquer (peças de cenário). null se falhar. */
export function loadGlb(scene: Scene, url: string): Promise<AssetContainer | null> {
  ensureLoader();
  return LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb', pluginOptions: { gltf: { useSRGBBuffers: false } } }).catch((err) => {
    if (!scene.isDisposed) console.warn(`[glb] falha ao carregar ${url}`, err);
    return null;
  });
}

const cache = new Map<string, Promise<AssetContainer | null>>();
const ready = new Map<string, AssetContainer>();
const watched = new WeakSet<Scene>();

export function modelInfo(id: string): CharacterModelInfo | undefined {
  return enabled ? CHARACTER_MODELS[id] : undefined;
}

/** Inicia (ou reaproveita) o carregamento. Nunca rejeita. */
export function loadCharacterModel(scene: Scene, id: string): Promise<AssetContainer | null> {
  const info = modelInfo(id);
  if (!info) return Promise.resolve(null);
  const key = `${scene.uid}:${id}`;
  let p = cache.get(key);
  if (!p) {
    ensureLoader();
    if (!watched.has(scene)) {
      watched.add(scene);
      // cena descartada (troca de qualidade, novo jogo): solta os modelos dela
      const uid = `${scene.uid}:`;
      scene.onDisposeObservable.addOnce(() => { for (const m of [cache, ready]) for (const k of [...m.keys()]) if (k.startsWith(uid)) m.delete(k); });
    }
    p = LoadAssetContainerAsync(base + info.file, scene, { pluginExtension: '.glb' })
      .then((c) => {
        if (scene.isDisposed) { c.dispose(); return null; }
        // materiais: a cena usa luz simples; evita brilho especular exagerado do PBR em telas pequenas
        for (const m of c.materials) {
          const pm = m as unknown as { metallic?: number; roughness?: number; environmentIntensity?: number };
          if (pm.metallic !== undefined) pm.metallic = Math.min(pm.metallic ?? 0, 0.2);
          if (pm.roughness !== undefined) pm.roughness = Math.max(pm.roughness ?? 1, 0.75);
          m.freeze?.();
        }
        ready.set(key, c);
        return c;
      })
      .catch((err) => {
        if (!scene.isDisposed) console.warn(`[glb] falha ao carregar ${info.file}`, err);
        return null;
      });
    cache.set(key, p);
  }
  return p;
}

export function preloadCharacterModels(scene: Scene, ids: Iterable<string>): Promise<unknown> {
  return Promise.all([...new Set(ids)].map((id) => loadCharacterModel(scene, id)));
}

export interface ModelInstance {
  root: TransformNode;
  meshes: AbstractMesh[];
  anims: Map<string, AnimationGroup>;
  dispose(): void;
}

/** Clona o modelo carregado (null se ainda não estiver pronto). */
export function instantiateCharacterModel(scene: Scene, id: string, prefix: string): ModelInstance | null {
  const c = ready.get(`${scene.uid}:${id}`);
  if (!c) return null;
  const inst = c.instantiateModelsToScene((n) => `${prefix}_${n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode;
  const meshes = root.getChildMeshes(false);
  const anims = new Map<string, AnimationGroup>();
  for (const g of inst.animationGroups) { g.stop(); anims.set(normalizeClip(g.name), g); }
  return {
    root, meshes, anims,
    dispose: () => inst.dispose(),
  };
}

/** Nomes de clipes do Tripo/retarget -> estados do jogo. */
function normalizeClip(name: string): string {
  const n = name.toLowerCase();
  for (const k of ['idle', 'walk', 'run', 'jump', 'attack', 'skill', 'hurt', 'death', 'defend', 'cast', 'fly'] as const) {
    if (n.includes(k)) return k;
  }
  if (n.includes('die') || n.includes('dead')) return 'death';
  if (n.includes('hit') || n.includes('damage')) return 'hurt';
  if (n.includes('spell') || n.includes('magic')) return 'cast';
  return n;
}
