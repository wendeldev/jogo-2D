// Vitrine de desenvolvimento dos personagens procedurais.
// Parâmetros de URL:
//   view=players|monsters|npcs   (padrão players)
//   state=idle|walk|run|jump|fall|attack|skill|cast|defend|hurt|dead   (fixa o estado; sem ele, cicla)
//   ap=0..1     fixa o attackPhase   combo=N   comboIndex
//   equip=-1|0|1|2   (-1 nada, 0 só arma, 1 conjunto comum, 2 conjunto lendário/astral)
//   page=N (monstros, 6 por página)   tele=0..1   phase=N   elite=1   facing=-1   t=segundos (congela)
//   flash=0..1  invis=1   speed=N
import {
  ArcRotateCamera, Color3, Color4, DirectionalLight, Engine, HemisphericLight, MeshBuilder, Scene,
  ShadowGenerator, StandardMaterial, UniversalCamera, Vector3,
} from '@babylonjs/core';
import { createHumanoid, createMonster } from '../src/render/characters';
import type { HumanoidRig, MonsterRig, PoseInput } from '../src/render/contracts';
import { setCharacterModelBase } from '../src/render/characters/glbModels';
import { CLASSES } from '../src/data/classes';
import { ITEMS } from '../src/data/items';
import { ENEMY_LIST } from '../src/data/enemies';
import { NPCS } from '../src/data/npcs';
import type { ActorState, ClassId, EquipSlot } from '../src/sim/types';

setCharacterModelBase('../');
const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'players';
const fixedState = q.get('state') as ActorState | null;
const fixedAp = q.has('ap') ? Number(q.get('ap')) : null;
const combo = Number(q.get('combo') ?? 0);
const equipSet = Number(q.get('equip') ?? 1);
const page = Number(q.get('page') ?? 0);
const tele = Number(q.get('tele') ?? 0);
const phase = Number(q.get('phase') ?? 0);
const elite = q.get('elite') === '1';
const facing = (Number(q.get('facing') ?? 1) >= 0 ? 1 : -1) as 1 | -1;
const freezeT = q.has('t') ? Number(q.get('t')) : null;
const flash = Number(q.get('flash') ?? 0);
const invis = q.get('invis') === '1';
const speedQ = q.has('speed') ? Number(q.get('speed')) : null;

const w = window as unknown as { __errors: string[]; __ready: boolean; __frames: number; __actors: unknown; __items: unknown; __scene: unknown };
w.__errors = [];
w.__ready = false;
w.__frames = 0;
window.addEventListener('error', (e) => w.__errors.push(String(e.message)));

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.42, 0.55, 0.7, 1);

const camZ = view === 'monsters' ? -15 : -8.5;
const cam = new UniversalCamera('cam', new Vector3(0, view === 'monsters' ? 2.6 : 1.5, camZ), scene);
cam.setTarget(new Vector3(0, view === 'monsters' ? 1.6 : 1.05, 0));
cam.fov = 0.8;
cam.minZ = 0.1;
if (q.get('orbit') === '1') {
  const arc = new ArcRotateCamera('arc', -Math.PI / 2, 1.3, 7, new Vector3(0, 1, 0), scene);
  arc.attachControl(canvas, true);
  scene.activeCamera = arc;
}

const hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, -0.3), scene);
hemi.intensity = 0.75;
hemi.groundColor = new Color3(0.3, 0.28, 0.32);
const sun = new DirectionalLight('sun', new Vector3(0.4, -1, 0.6), scene);
sun.position = new Vector3(-6, 12, -8);
sun.intensity = 0.85;
const shadow = new ShadowGenerator(1024, sun);
shadow.useBlurExponentialShadowMap = false;
shadow.usePercentageCloserFiltering = true;

const ground = MeshBuilder.CreateGround('chao', { width: 60, height: 14 }, scene);
const gm = new StandardMaterial('chaoMat', scene);
gm.diffuseColor = new Color3(0.36, 0.42, 0.3);
gm.specularColor = new Color3(0, 0, 0);
ground.material = gm;
ground.position.z = 4;
ground.receiveShadows = true;
const plane = MeshBuilder.CreateBox('linha', { width: 60, height: 0.02, depth: 0.04 }, scene);
plane.position.y = 0.01;

// ------------------------------------------------------------------ conjuntos de equipamento

type EquipList = Partial<Record<EquipSlot, string>>;
const SETS: Record<number, Record<ClassId, EquipList>> = {
  0: {
    guerreiro: { arma: 'espada_ferro_ini' }, mago: { arma: 'cajado_aprendiz' },
    arqueiro: { arma: 'arco_curto' }, assassino: { arma: 'adagas_ferro_ini' },
  },
  1: {
    guerreiro: { arma: 'espada_aco', escudo: 'escudo_ferro', capacete: 'capacete_aco', armadura: 'armadura_prata', botas: 'botas_aco', luvas: 'luvas_ferro' },
    mago: { arma: 'cajado_aco', armadura: 'tunica_linho', amuleto: 'amuleto_prata', anel: 'anel_obsidiana' },
    arqueiro: { arma: 'arco_aco', armadura: 'colete_cacador', capacete: 'capacete_prata', luvas: 'luvas_ferro', botas: 'botas_ferro' },
    assassino: { arma: 'adagas_aco', armadura: 'armadura_ferro', luvas: 'luvas_obsidiana', amuleto: 'amuleto_astral' },
  },
  2: {
    guerreiro: { arma: 'u_lamina_aurora', escudo: 'escudo_astral', capacete: 'u_coroa_rei_cinzas', armadura: 'armadura_astral', botas: 'botas_astral', luvas: 'luvas_astral' },
    mago: { arma: 'u_cetro_vigilia', armadura: 'armadura_obsidiana', capacete: 'capacete_obsidiana', amuleto: 'u_coracao_vazio', botas: 'botas_obsidiana' },
    arqueiro: { arma: 'u_arco_vendaval', armadura: 'armadura_aco', capacete: 'capacete_astral', luvas: 'luvas_astral', botas: 'botas_astral' },
    assassino: { arma: 'u_presas_eclipse', armadura: 'armadura_obsidiana', luvas: 'luvas_obsidiana', botas: 'botas_obsidiana', amuleto: 'amuleto_obsidiana' },
  },
  3: {
    guerreiro: { arma: 'espada_obsidiana', escudo: 'escudo_obsidiana', capacete: 'capacete_ferro', armadura: 'armadura_aco' },
    mago: { arma: 'cajado_obsidiana', armadura: 'tunica_linho', capacete: 'capacete_astral' },
    arqueiro: { arma: 'arco_obsidiana', armadura: 'armadura_ferro', luvas: 'luvas_obsidiana' },
    assassino: { arma: 'adagas_prata', armadura: 'armadura_aco', capacete: 'capacete_aco' },
  },
  4: {
    guerreiro: { arma: 'espada_ferro', escudo: 'escudo_aco', armadura: 'armadura_ferro' },
    mago: { arma: 'cajado_prata', armadura: 'tunica_linho' },
    arqueiro: { arma: 'arco_prata', armadura: 'colete_cacador' },
    assassino: { arma: 'adagas_astral', armadura: 'armadura_ferro' },
  },
};

// ------------------------------------------------------------------ atores

interface Actor { kind: 'h' | 'm'; rig: HumanoidRig | MonsterRig; weapon: PoseInput['weapon']; x: number; label: string; boss?: boolean }
const actors: Actor[] = [];

if (view === 'players') {
  const ids: ClassId[] = ['guerreiro', 'mago', 'arqueiro', 'assassino'];
  ids.forEach((id, i) => {
    const c = CLASSES[id];
    const rig = createHumanoid(scene, c.palette, { classId: id });
    const set = SETS[equipSet]?.[id] ?? {};
    for (const [slot, itemId] of Object.entries(set) as [EquipSlot, string][]) {
      const app = ITEMS[itemId]?.appearance;
      if (app) rig.setEquipment(slot, app);
      else w.__errors.push(`item sem aparência: ${itemId}`);
    }
    const x = -3.6 + i * 2.4;
    rig.root.position.set(x, 0, 0);
    actors.push({ kind: 'h', rig, weapon: c.weapon, x, label: id });
  });
} else if (view === 'npcs') {
  const list = Object.values(NPCS);
  list.forEach((n, i) => {
    const rig = createHumanoid(scene, { ...n.look, accent: '#c9a24a' }, { npc: true, npcId: n.id });
    const x = -4.8 + i * 1.6;
    rig.root.position.set(x, 0, 0);
    actors.push({ kind: 'h', rig, weapon: null, x, label: n.id });
  });
} else {
  const per = 6;
  const list = ENEMY_LIST.slice(page * per, page * per + per);
  if (!list.length) w.__errors.push('página vazia');
  let x = -9;
  list.forEach((def) => {
    const rig = createMonster(scene, def, elite || def.rank === 'elite');
    const half = Math.max(def.w, 1) / 2 + 0.6;
    x += half;
    rig.root.position.set(x, def.flying ? 0.6 : 0, 0);
    actors.push({ kind: 'm', rig, weapon: null, x, label: def.id, boss: def.rank === 'chefe' || def.rank === 'lendario' || def.rank === 'subchefe' });
    x += half;
  });
  // centraliza a fileira
  const off = 9 - (x + 9) / 2;
  for (const a of actors) {
    a.x += off;
    a.rig.root.position.x = a.x;
  }
}
for (const a of actors) for (const m of a.rig.meshes()) shadow.addShadowCaster(m, false);
// ganchos para testes automatizados
w.__actors = actors;
w.__items = ITEMS;
w.__scene = scene;

// ------------------------------------------------------------------ ciclo de estados

const CYCLE: ActorState[] = ['idle', 'walk', 'run', 'attack', 'attack', 'attack', 'skill', 'cast', 'defend', 'jump', 'fall', 'hurt', 'dead'];
const STATE_DUR = 1.6;
const hud = document.getElementById('hud') as HTMLDivElement;

let time = 0;
let last = performance.now();
function poseAt(t: number, a: Actor, idx: number): PoseInput & { telegraph: number; phase: number } {
  let state: ActorState;
  let st: number;
  let cIdx = combo;
  if (fixedState) {
    state = fixedState;
    st = state === 'dead' || state === 'hurt' ? t % 3 : t;
  } else {
    const k = Math.floor(t / STATE_DUR);
    state = CYCLE[k % CYCLE.length];
    st = t - k * STATE_DUR;
    if (state === 'attack') cIdx = k % CYCLE.length - 3;
  }
  const atkDur = 0.55;
  const ap = fixedAp ?? (state === 'attack' || state === 'skill' || state === 'cast' ? Math.min(1, (st % (atkDur * 2)) / (atkDur * (state === 'attack' ? 1 : 1.6))) : 0);
  const speed = speedQ ?? (state === 'run' ? 6.5 : state === 'walk' ? 2.6 : 0);
  return {
    state, stateTime: st, facing: idx % 2 === 1 && !q.has('facing') && view !== 'players' ? facing : facing, speed,
    vy: state === 'jump' ? 6 : state === 'fall' ? -6 : 0, onGround: state !== 'jump' && state !== 'fall',
    attackPhase: ap, comboIndex: cIdx, hurtFlash: state === 'hurt' ? Math.max(flash, 1 - (st % 3) / 0.3) : flash,
    invisible: invis, castColor: idx % 2 ? '#ff8040' : '#70c0ff', weapon: a.weapon,
    telegraph: tele || (state === 'idle' && !fixedState ? Math.max(0, Math.sin(t * 2)) * 0 : 0), phase,
  };
}

engine.runRenderLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time = freezeT ?? time + dt;
  actors.forEach((a, i) => {
    const p = poseAt(time, a, i);
    if (a.kind === 'h') (a.rig as HumanoidRig).update(freezeT !== null ? 1 / 60 : dt, p);
    else (a.rig as MonsterRig).update(freezeT !== null ? 1 / 60 : dt, { ...p, phase: a.boss ? phase : 0 });
  });
  if (w.__frames % 15 === 0 && actors.length) {
    const p = poseAt(time, actors[0], 0);
    hud.textContent = `view=${view}  estado=${p.state}  ap=${p.attackPhase.toFixed(2)}  combo=${p.comboIndex}  equip=${equipSet}\n` +
      actors.map((a) => a.label).join('  ·  ') + `\nmalhas=${scene.meshes.length}  materiais=${scene.materials.length}  fps=${engine.getFps().toFixed(0)}`;
  }
  scene.render();
  w.__frames++;
  if (w.__frames > 3) w.__ready = true;
});

// mão da arma: marca de verificação (pequena esfera)
if (view === 'players' && q.get('hand') === '1') {
  const mk = MeshBuilder.CreateSphere('mk', { diameter: 0.08 }, scene);
  const mm = new StandardMaterial('mkm', scene);
  mm.emissiveColor = new Color3(1, 0, 0);
  mk.material = mm;
  scene.onBeforeRenderObservable.add(() => {
    const h = (actors[0].rig as HumanoidRig).getHandWorld();
    mk.position.set(h.x, h.y, h.z);
  });
}

window.addEventListener('resize', () => engine.resize());
