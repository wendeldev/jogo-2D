// Vitrine dos modelos GLB (Tripo AI) com a caixa da tabela de tamanhos ao lado.
// Parâmetros: ids=a,b,c (padrão: todos do manifesto)  yaw=graus (gira todos)  box=0 (sem caixa)
//             turn=1 (4 ângulos)  game=1 (usa createMonster, como no jogo, em vez do GLB cru)  state=walk|attack|...  cols=N
import {
  Color3, Color4, DirectionalLight, TransformNode, Engine, HemisphericLight, MeshBuilder, Scene, StandardMaterial,
  UniversalCamera, Vector3,
} from '../src/render/babylon';
import { CHARACTER_MODELS } from '../src/render/characters/modelManifest';
import { instantiateCharacterModel, loadCharacterModel, setCharacterModelBase } from '../src/render/characters/glbModels';
setCharacterModelBase('../');
import { createMonster } from '../src/render/characters';
import { ENEMIES } from '../src/data/enemies';
import type { MonsterRig } from '../src/render/contracts';
import type { ActorState } from '../src/sim/types';

const q = new URLSearchParams(location.search);
const baseIds = (q.get('ids')?.split(',') ?? Object.keys(CHARACTER_MODELS)).filter(Boolean);
// turn=1: cada modelo aparece 4 vezes (0°, 90°, 180°, 270° sobre a correção do manifesto) para conferir a frente
const turn = q.get('turn') === '1';
const ids = turn ? baseIds.flatMap((id) => [0, 90, 180, 270].map((a) => `${id}@${a}`)) : baseIds;
const yawDeg = Number(q.get('yaw') ?? 180); // 180 = de frente para a câmera; 90 = perfil (como no jogo, olhando para a direita)
const showBox = q.get('box') !== '0';
const game = q.get('game') === '1';
const state = (q.get('state') ?? 'idle') as ActorState;
const cols = Number(q.get('cols') ?? 8);

const w = window as unknown as { __errors: string[]; __ready: boolean; __info: unknown[] };
w.__errors = [];
w.__ready = false;
w.__info = [];
window.addEventListener('error', (e) => w.__errors.push(String(e.message)));

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.42, 0.55, 0.7, 1);
const hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, -0.3), scene);
hemi.intensity = 0.9;
hemi.groundColor = new Color3(0.35, 0.33, 0.36);
const sun = new DirectionalLight('sun', new Vector3(0.4, -1, 0.6), scene);
sun.intensity = 1.1;

const boxMat = new StandardMaterial('box', scene);
boxMat.wireframe = true;
boxMat.emissiveColor = new Color3(1, 0.9, 0.2);
boxMat.disableLighting = true;

// layout em linhas; largura da célula pela maior medida
const rows: string[][] = [];
for (let i = 0; i < ids.length; i += cols) rows.push(ids.slice(i, i + cols));
let maxRowW = 0, totalH = 0;
const rowH: number[] = [];
for (const r of rows) {
  const rw = r.reduce((s, k) => { const id = k.split('@')[0]; return s + Math.max(CHARACTER_MODELS[id]?.w ?? 1, 1) + 0.6; }, 0);
  maxRowW = Math.max(maxRowW, rw);
  const rh = Math.max(...r.map((k) => CHARACTER_MODELS[k.split('@')[0]]?.h ?? 1)) + 0.8;
  rowH.push(rh);
  totalH += rh;
}

const rigs: MonsterRig[] = [];
const hud: string[] = [];
const tasks: Promise<void>[] = [];
let y = totalH;
rows.forEach((r, ri) => {
  y -= rowH[ri];
  let x = -maxRowW / 2;
  for (const key of r) {
    const [id, extraYaw] = key.split('@');
    const info = CHARACTER_MODELS[id];
    const cw = Math.max(info?.w ?? 1, 1) + 0.6;
    const cx = x + cw / 2;
    x += cw;
    const baseY = y;
    if (showBox && info) {
      const b = MeshBuilder.CreateBox(`box_${id}`, { width: info.w, height: info.h, depth: 0.05 }, scene);
      b.material = boxMat;
      b.position.set(cx, baseY + info.h / 2, 0.8);
    }
    tasks.push(loadCharacterModel(scene, id).then((c) => {
      if (!c) { w.__errors.push(`sem modelo: ${id}`); return; }
      if (game && ENEMIES[id]) {
        const rig = createMonster(scene, ENEMIES[id], false);
        rig.root.position.set(cx, baseY, 0);
        rigs.push(rig);
        return;
      }
      const inst = instantiateCharacterModel(scene, id, id)!;
      // mesmo arranjo do jogo: nó pai com a correção de orientação; o __root__ do glTF mantém sua conversão de eixos
      const holder = new TransformNode(`hold_${key}`, scene);
      holder.position.set(cx, baseY, 0);
      holder.rotation.y = (info?.yaw ?? 0) + ((yawDeg + Number(extraYaw ?? 0)) * Math.PI) / 180;
      inst.root.parent = holder;
      holder.computeWorldMatrix(true);
      inst.root.computeWorldMatrix(true);
      const bb = inst.root.getHierarchyBoundingVectors(true);
      // altura real desenhada (com esqueleto aplicado), para conferir malhas com skin
      let sk = 0;
      { let lo = 1e9, hi = -1e9; for (const mm of inst.meshes) { if (!mm.skeleton) continue; mm.refreshBoundingInfo({ applySkeleton: true }); const bi = mm.getBoundingInfo().boundingBox; lo = Math.min(lo, bi.minimumWorld.y); hi = Math.max(hi, bi.maximumWorld.y); } if (hi > lo) sk = +(hi - lo).toFixed(2); }
      const m = { id: key, skinnedH: sk, x: +(bb.max.x - bb.min.x).toFixed(2), y: +(bb.max.y - bb.min.y).toFixed(2), z: +(bb.max.z - bb.min.z).toFixed(2), anims: [...inst.anims.keys()] };
      const clip = q.get('anim');
      if (clip) { const g = inst.anims.get(clip); if (g) { g.start(true); if (q.has('frame')) { g.pause(); g.goToFrame(g.from + (g.to - g.from) * Number(q.get('frame'))); } } }
      w.__info.push(m);
      hud.push(`${key}: ${m.x}×${m.y} (tabela ${info?.w}×${info?.h})`);
    }));
  }
});

const zoom = Number(q.get('zoom') ?? 1);
const cam = new UniversalCamera('cam', new Vector3(0, totalH / 2, (-Math.max(maxRowW * 0.75, totalH * 1.6) * 0.95) / zoom), scene);
cam.setTarget(new Vector3(0, totalH / 2, 0));
cam.fov = 0.8;
cam.minZ = 0.1;

let t = 0;
Promise.all(tasks).then(() => {
  (document.getElementById('hud') as HTMLElement).textContent = hud.join('\n');
  setTimeout(() => { w.__ready = true; }, 300);
});
engine.runRenderLoop(() => {
  const dt = engine.getDeltaTime() / 1000;
  t += dt;
  for (const r of rigs) {
    r.update(dt, {
      state, stateTime: t % 2, facing: 1, speed: state === 'run' ? 5 : 2, attackPhase: (t % 1.2) / 1.2,
      telegraph: 0, phase: 0, hurtFlash: 0, invisible: false,
    } as never);
  }
  scene.render();
});
addEventListener('resize', () => engine.resize());
