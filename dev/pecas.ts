// Vitrine das peças de cenário: ?ids=vila_casa,vila_arvore&rot=0
import { Engine, Scene, UniversalCamera, Vector3, HemisphericLight, DirectionalLight, Color4 } from '@babylonjs/core';
import { setCharacterModelBase } from '../src/render/characters/glbModels';
import { loadScenery } from '../src/render/environment/scenery';
setCharacterModelBase('../');
const q = new URLSearchParams(location.search), ids = (q.get('ids') ?? 'vila_casa').split(','), rot = Number(q.get('rot') ?? 0);
const engine = new Engine(document.getElementById('c') as HTMLCanvasElement, true, { preserveDrawingBuffer: true });
const scene = new Scene(engine); scene.clearColor = new Color4(0.45, 0.52, 0.6, 1);
const h = new HemisphericLight('h', new Vector3(0, 1, -0.3), scene); h.intensity = 0.8;
new DirectionalLight('d', new Vector3(-0.5, -0.8, 0.6), scene).intensity = 1.1;
let x = 0;
for (const id of ids) {
  const p = await loadScenery(scene, id); if (!p) { console.log('falhou', id); continue; }
  const w = p.size.x; const m = p.mesh.clone(id); m.setEnabled(true); m.position.x = x + w / 2; m.rotation.y = rot * Math.PI / 180; x += w + 1;
}
const cam = new UniversalCamera('c', new Vector3(x / 2, 5, -Math.max(12, x * 0.62)), scene); cam.setTarget(new Vector3(x / 2, 3.5, 0));
engine.runRenderLoop(() => scene.render()); (window as unknown as Record<string, unknown>).__ready = true;
(window as unknown as Record<string, unknown>).__scene = scene;
