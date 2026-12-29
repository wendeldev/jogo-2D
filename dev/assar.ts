// FORNO DE CENÁRIO: compõe as peças esculpidas (public/assets/scenery) e grava as texturas do jogo.
// ?tema=vila&alvo=l1|l2|l3|face|borda|tufo   (chamado por tools/cenario/assar.mjs)
// Tudo é periódico em x (e em y na 'face'), por isso as texturas repetem sem emenda.
import {
  Camera, Color3, Color4, DirectionalLight, Engine, HemisphericLight, Matrix, Mesh, MeshBuilder, Quaternion, Scene, ShadowGenerator,
  StandardMaterial, Texture, UniversalCamera, Vector3, VertexData,
} from '@babylonjs/core';
import { setCharacterModelBase } from '../src/render/characters/glbModels';
import { loadScenery } from '../src/render/environment/scenery';
import { THEMES } from '../src/render/environment/themes';
import type { ThemeId } from '../src/sim/types';

setCharacterModelBase('../');
const q = new URLSearchParams(location.search);
const tema = (q.get('tema') ?? 'vila') as ThemeId, alvo = q.get('alvo') ?? 'l2';
const th = THEMES[tema];
let seed = [...(tema + alvo)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, Number(q.get('s') ?? 7));
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rg = (a: number, b: number) => a + (b - a) * rnd();
const hex = (h: string) => Color3.FromHexString(h);
const mix = (a: Color3, b: Color3, t: number) => Color3.Lerp(a, b, t);

// ---------------------------------------------------------------- receitas
interface Peca { id: string; n: number; z: [number, number]; s: [number, number]; y?: [number, number]; x0?: number; giro?: number }
interface Camada { neblina: [number, number]; chao: { base: number; amp: number; cel: number; crista?: boolean; sobe: number }; neve?: number; pecas: Peca[] }
const CENAS: Record<ThemeId, Record<'l1' | 'l2' | 'l3', Camada>> = {
  vila: {
    l3: { neblina: [0.49, 0.88], chao: { base: 1, amp: 46, cel: 5, crista: true, sobe: 0.32 }, neve: 26, pecas: [{ id: 'vila_moinho', n: 1, z: [8, 8], s: [1.7, 1.7], x0: 0.62 }, { id: 'vila_arvore', n: 60, z: [-6, 14], s: [1.3, 2.2] }] },
    l2: { neblina: [0.30, 0.54], chao: { base: 1, amp: 7, cel: 5, sobe: 0.16 }, pecas: [{ id: 'vila_moinho', n: 1, z: [20, 20], s: [1.15, 1.15], x0: 0.3 }, { id: 'vila_casa', n: 7, z: [8, 30], s: [0.85, 1.05], giro: 0.5 }, { id: 'vila_arvore', n: 26, z: [2, 36], s: [0.8, 1.3] }, { id: 'vila_rocha', n: 7, z: [0, 12], s: [1.4, 2.4] }] },
    l1: { neblina: [0.12, 0.28], chao: { base: 0.6, amp: 2.2, cel: 4, sobe: 0.1 }, pecas: [{ id: 'vila_casa', n: 3, z: [10, 15], s: [0.9, 1.05], giro: 0.35 }, { id: 'vila_arvore', n: 11, z: [2, 20], s: [0.75, 1.15] }, { id: 'vila_rocha', n: 6, z: [0, 9], s: [0.8, 1.5] }] },
  },
  bosque: {
    l3: { neblina: [0.59, 0.93], chao: { base: 1, amp: 20, cel: 6, sobe: 0.2 }, pecas: [{ id: 'bosque_arvore', n: 30, z: [2, 40], s: [2, 3.4] }] },
    l2: { neblina: [0.36, 0.67], chao: { base: 1, amp: 5, cel: 5, sobe: 0.14 }, pecas: [{ id: 'bosque_arvore', n: 20, z: [4, 34], s: [1.3, 2.2] }, { id: 'bosque_ruina', n: 4, z: [2, 12], s: [1.3, 2] }, { id: 'bosque_rocha', n: 8, z: [0, 14], s: [1, 2] }] },
    l1: { neblina: [0.13, 0.36], chao: { base: 0.6, amp: 2, cel: 4, sobe: 0.1 }, pecas: [{ id: 'bosque_arvore', n: 6, z: [5, 18], s: [1, 1.5] }, { id: 'bosque_ruina', n: 2, z: [3, 8], s: [0.9, 1.2] }, { id: 'bosque_rocha', n: 7, z: [0, 9], s: [0.7, 1.3] }] },
  },
  catacumbas: {
    l3: { neblina: [0.59, 0.88], chao: { base: 0, amp: 2, cel: 6, sobe: 0.02 }, pecas: [{ id: 'cata_arco', n: 9, z: [10, 10], s: [3.6, 3.6] }, { id: 'cata_arco', n: 9, z: [30, 30], s: [6.4, 6.4], x0: 0.05 }] },
    l2: { neblina: [0.36, 0.62], chao: { base: 0, amp: 1, cel: 5, sobe: 0.03 }, pecas: [{ id: 'cata_arco', n: 7, z: [12, 12], s: [2.2, 2.2] }, { id: 'cata_estatua', n: 7, z: [4, 5], s: [2, 2.2], x0: 0.071 }, { id: 'cata_rocha', n: 12, z: [0, 6], s: [1.4, 2.6] }] },
    l1: { neblina: [0.15, 0.39], chao: { base: 0.3, amp: 1.2, cel: 4, sobe: 0.05 }, pecas: [{ id: 'cata_arco', n: 3, z: [9, 9], s: [1.25, 1.25] }, { id: 'cata_estatua', n: 3, z: [4, 5], s: [1.1, 1.3], x0: 0.16 }, { id: 'cata_rocha', n: 12, z: [0, 9], s: [0.9, 1.9] }] },
  },
  dunas: {
    l3: { neblina: [0.49, 0.80], chao: { base: 0, amp: 16, cel: 5, sobe: 0.14 }, pecas: [{ id: 'dunas_templo', n: 2, z: [14, 24], s: [2, 2.7], x0: 0.2, giro: 0.3 }, { id: 'dunas_rocha', n: 7, z: [10, 40], s: [7, 13] }] },
    l2: { neblina: [0.28, 0.52], chao: { base: 0.5, amp: 7, cel: 5, sobe: 0.12 }, pecas: [{ id: 'dunas_templo', n: 1, z: [18, 18], s: [1.25, 1.25], x0: 0.66, giro: 0.2 }, { id: 'dunas_colosso', n: 1, z: [9, 9], s: [1.8, 1.8], x0: 0.2, giro: 0.3 }, { id: 'dunas_rocha', n: 6, z: [2, 26], s: [1.5, 3.6] }] },
    l1: { neblina: [0.12, 0.28], chao: { base: 0.5, amp: 2.6, cel: 4, sobe: 0.1 }, pecas: [{ id: 'dunas_templo', n: 1, z: [15, 15], s: [0.62, 0.62], x0: 0.72, giro: 0.35 }, { id: 'dunas_rocha', n: 5, z: [0, 12], s: [0.8, 1.9] }] },
  },
  cidadela: {
    l3: { neblina: [0.49, 0.83], chao: { base: 0, amp: 40, cel: 8, crista: true, sobe: 0.24 }, pecas: [{ id: 'cida_torre', n: 4, z: [6, 22], s: [1.8, 2.8], x0: 0.1 }, { id: 'cida_rocha', n: 14, z: [2, 24], s: [5, 9] }] },
    l2: { neblina: [0.28, 0.57], chao: { base: 0.5, amp: 7, cel: 6, crista: true, sobe: 0.12 }, pecas: [{ id: 'cida_torre', n: 3, z: [10, 22], s: [1, 1.5], giro: 0.4 }, { id: 'cida_forja', n: 4, z: [2, 6], s: [1.5, 2] }, { id: 'cida_rocha', n: 16, z: [0, 24], s: [1.8, 4] }] },
    l1: { neblina: [0.12, 0.32], chao: { base: 0.5, amp: 2, cel: 5, crista: true, sobe: 0.08 }, pecas: [{ id: 'cida_forja', n: 3, z: [3, 7], s: [1, 1.3] }, { id: 'cida_rocha', n: 15, z: [0, 14], s: [0.9, 2.4] }] },
  },
  picos: {
    l3: { neblina: [0.44, 0.80], chao: { base: 0, amp: 52, cel: 8, crista: true, sobe: 0.3 }, neve: 20, pecas: [{ id: 'picos_ilha', n: 3, z: [2, 8], s: [1.2, 2], y: [34, 48], x0: 0.12 }, { id: 'picos_rocha', n: 10, z: [0, 18], s: [5, 9] }] },
    l2: { neblina: [0.26, 0.52], chao: { base: 0.5, amp: 9, cel: 6, crista: true, sobe: 0.14 }, neve: 4, pecas: [{ id: 'picos_ilha', n: 2, z: [4, 10], s: [1, 1.3], y: [13, 19], x0: 0.3 }, { id: 'picos_cristal', n: 6, z: [3, 18], s: [1.4, 2.6] }, { id: 'picos_rocha', n: 14, z: [0, 24], s: [2, 4] }] },
    l1: { neblina: [0.12, 0.30], chao: { base: 0.5, amp: 2.4, cel: 5, sobe: 0.1 }, neve: 0, pecas: [{ id: 'picos_cristal', n: 5, z: [2, 9], s: [0.7, 1.4] }, { id: 'picos_rocha', n: 11, z: [0, 13], s: [0.9, 2.2] }] },
  },
};
const LARG = { l1: 64, l2: 128, l3: 256 } as const, ALT = { l1: 20, l2: 40, l3: 80 } as const;

// ---------------------------------------------------------------- palco
const canvas = document.getElementById('c') as HTMLCanvasElement;
const camada = alvo in LARG ? alvo as 'l1' | 'l2' | 'l3' : null;
const W = camada ? LARG[camada] : alvo === 'tufo' ? 6 : 8;
const H = camada ? ALT[camada] : alvo === 'face' ? 8 : alvo === 'borda' ? 1.5 : 1.5;
const PX = camada ? 2048 : 1024;
canvas.width = PX; canvas.height = Math.round(PX * H / W);
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, premultipliedAlpha: true, alpha: true, antialias: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0, 0, 0, 0); scene.ambientColor = Color3.Black();
const D = 3000;
const cam = new UniversalCamera('c', Vector3.Zero(), scene);
cam.mode = Camera.ORTHOGRAPHIC_CAMERA; cam.minZ = D - 300; cam.maxZ = D + 400;
cam.orthoLeft = -W / 2; cam.orthoRight = W / 2; cam.orthoTop = H / 2; cam.orthoBottom = -H / 2;
const incl = camada ? 0.1 : alvo === 'borda' ? 0.12 : 0;            // olha levemente de cima, como no jogo
const centro = new Vector3(W / 2, camada ? H / 2 - 3 * (H / 20) * 0.6 : alvo === 'borda' ? -0.4 : H / 2, 0);
cam.position.set(centro.x, centro.y + Math.sin(incl) * D, -Math.cos(incl) * D); cam.setTarget(centro);

const hemi = new HemisphericLight('h', new Vector3(0, 1, -0.5), scene);
const sol = new DirectionalLight('d', new Vector3(...th.dir.dir).normalize(), scene);
hemi.specular = sol.specular = Color3.Black();
if (camada) {
  hemi.diffuse = mix(hex(th.hemi.sky), Color3.White(), 0.25); hemi.groundColor = hex(th.hemi.ground); hemi.intensity = tema === 'catacumbas' ? 1.25 : 0.85;
  sol.diffuse = hex(th.dir.color); sol.intensity = 1.15;
  sol.direction = new Vector3(Math.sign(th.dir.dir[0]) * 0.8, -0.6, 0.18).normalize(); // luz lateral: sombra comprida e volume
} else { hemi.diffuse = Color3.White(); hemi.groundColor = new Color3(0.45, 0.45, 0.5); hemi.intensity = 0.85; sol.diffuse = Color3.White(); sol.intensity = 0.6; sol.direction = new Vector3(-0.35, -0.8, 0.6).normalize(); }

const mats: StandardMaterial[] = [];
const novoMat = (nome: string): StandardMaterial => { const m = new StandardMaterial(nome, scene); m.specularColor = Color3.Black(); mats.push(m); return m; };
const lancam: Mesh[] = [], recebem: Mesh[] = [];

async function porPeca(id: string, lista: { p: Vector3; s: number | Vector3; ry: number; rz?: number; c?: Color3 }[], periodoY = 0): Promise<void> {
  const peca = await loadScenery(scene, id);
  if (!peca) throw new Error('sem peça ' + id);
  const m = peca.mesh.clone(id + lancam.length); m.setEnabled(true); m.makeGeometryUnique();
  const buf: number[] = [], cor: number[] = [], t = new Matrix();
  for (const it of lista) for (const dx of [-W, 0, W]) for (const dy of periodoY ? [-periodoY, 0, periodoY] : [0]) {
    Matrix.ComposeToRef(typeof it.s === 'number' ? new Vector3(it.s, it.s, it.s) : it.s, Quaternion.FromEulerAngles(0, it.ry, it.rz ?? 0), it.p.add(new Vector3(dx, dy, 0)), t);
    for (let k = 0; k < 16; k++) buf.push(t.m[k]);
    const c = it.c ?? Color3.White(); cor.push(c.r, c.g, c.b, 1);
  }
  m.thinInstanceSetBuffer('matrix', new Float32Array(buf), 16, true); m.thinInstanceSetBuffer('color', new Float32Array(cor), 4, true);
  m.thinInstanceRefreshBoundingInfo(true); m.alwaysSelectAsActiveMesh = true;
  const mm = m.material as StandardMaterial;
  if (!mats.includes(mm)) mats.push(mm);
  lancam.push(m); recebem.push(m);
}

// ---------------------------------------------------------------- relevo periódico
const tab = Array.from({ length: 4096 }, () => rnd());
const suave = (t: number) => t * t * (3 - 2 * t);
/** Ruído de valor periódico: px células por largura W. */
function ruido(x: number, z: number, px: number, s: number): number {
  const u = (x / W) * px, v = (z / W) * px, i = Math.floor(u), j = Math.floor(v), f = suave(u - i), g = suave(v - j);
  const T = (a: number, b: number) => tab[((((a % px) + px) % px) * 131 + (b + 500) * 57 + s * 911) & 4095];
  return (T(i, j) * (1 - f) + T(i + 1, j) * f) * (1 - g) + (T(i, j + 1) * (1 - f) + T(i + 1, j + 1) * f) * g;
}
function altura(C: Camada, x: number, z: number): number {
  let a = 0, amp = 0.5, soma = 0;
  for (let o = 0; o < (camada === 'l3' ? 4 : 5); o++) {
    let n = ruido(x, z, C.chao.cel * 2 ** o, o);
    if (C.chao.crista) { n = 1 - Math.abs(2 * n - 1); n *= n; }
    a += n * amp; soma += amp; amp *= C.chao.crista ? 0.48 : 0.36;
  }
  const perto = Math.min(1, Math.max(0, (z + W * 0.02) / (W * 0.16)));          // plano na frente, sobe ao fundo
  return C.chao.base + (a / soma) * C.chao.amp * perto + Math.max(0, z) * C.chao.sobe;
}

async function assarCamada(): Promise<void> {
  const C = CENAS[tema][camada!];
  const escala = W / 64, zMax = W * 0.36;
  const postos: [string, { p: Vector3; s: number; ry: number; c: Color3 }[]][] = [], pes: [number, number, number][] = [];
  for (const p of C.pecas) {
    const raio = (await loadScenery(scene, p.id))!.size.x * 0.5;
    const lista = Array.from({ length: p.n }, (_, i) => {
      const fixo = p.x0 !== undefined, x = fixo ? ((p.x0! + i / p.n) % 1) * W : ((i + rg(-0.6, 0.6)) / p.n) * W, z = rg(...p.z) * (camada === 'l1' ? 1 : 1), s = rg(...p.s);
      const planta = tema === 'vila' || tema === 'bosque';
      const giro = p.giro ?? (/arvore|rocha|cristal/.test(p.id) ? (/dunas_rocha|cata_rocha/.test(p.id) ? 0.6 : 0.9) : /arco|estatua/.test(p.id) ? 0 : 0.25);
      const tom = rg(0.86, 1.08), c = planta && /arvore/.test(p.id) ? new Color3(tom * rg(0.9, 1.1), tom, tom * rg(0.8, 1)) : new Color3(tom, tom, tom);
      const y = p.y ? rg(...p.y) : altura(C, x, z) - 0.12 * s;
      return { p: new Vector3(x, y, z), s, ry: rg(-giro, giro), c };
    });
    postos.push([p.id, lista]); if (!p.y) for (const it of lista) for (const dx of [-W, 0, W]) pes.push([it.p.x + dx, it.p.z, raio * it.s]);
  }
  const nx = 640, nz = 170, pos: number[] = [], uv: number[] = [], cor: number[] = [], idx: number[] = [];
  const claro = hex(th.topColors[2]), medio = hex(th.topColors[0]), pedra = camada === 'l3' && tema === 'vila' ? hex('#74879f') : hex(th.rock), terra = hex(th.strata[1]), neve = hex('#f2f4ff');
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = -W * 0.5 + (i / nx) * W * 2, z = -W * 0.7 + (j / nz) * (zMax + W * 0.7), y = altura(C, x, z);
    const e = W * 0.004, inc = Math.abs(altura(C, x + e, z) - altura(C, x - e, z)) / (2 * e) + Math.abs(altura(C, x, z + e) - altura(C, x, z - e)) / (2 * e);
    pos.push(x, y, z); uv.push((x / W) * 5 * Math.round(escala ** 0.7), (z / W) * 5 * Math.round(escala ** 0.7));
    const gr = C.chao.crista && th.top !== 'grama' ? 0.45 : camada === 'l3' ? 1.5 : 1.7;
    const mancha = ruido(x, z, 11, 9) * 0.6 + ruido(x, z, 31, 5) * 0.4;
    let c = mix(mix(mix(medio, hex(th.topColors[3]), Math.max(0, 0.8 - mancha * 1.8)), claro, Math.max(0, mancha * 1.6 - 0.6)), mix(pedra, camada === 'l3' ? pedra.scale(0.7) : terra, ruido(x, z, 40, 11)), Math.min(1, Math.max(0, (inc - gr * 0.55) / (gr * 0.45))));
    if (C.neve !== undefined && C.neve > 0) c = mix(c, neve, Math.min(1, Math.max(0, (y - C.neve + (ruido(x, z, 40, 3) - 0.5) * 9 - inc * 1.5) / 9)));
    if (tema === 'picos' && C.neve !== undefined && y < C.neve) c = mix(c, pedra, 0.75);
    // sombra de contato e sombra projetada (para o lado oposto ao sol)
    let k = 1;
    for (const [px, pz, r] of pes) { const ddx = (x - px - sol.direction.x * r * 0.7) / (r * 1.5), ddz = (z - pz) / (r * 1.1), d2 = ddx * ddx + ddz * ddz; if (d2 < 1) k = Math.min(k, 0.5 + 0.5 * suave(Math.min(1, Math.max(0, d2 * 1.5 - 0.3)))); }
    c = c.scale(k);
    cor.push(c.r, c.g, c.b, 1);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, d, c, a, b, d); }
  const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.uvs = uv; vd.colors = cor; vd.normals = [];
  VertexData.ComputeNormals(pos, idx, vd.normals);
  if (vd.normals[1 + 3 * (nx + 1) * 40] < 0) { for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]]; VertexData.ComputeNormals(pos, idx, vd.normals); }
  const chao = new Mesh('chao', scene); vd.applyToMesh(chao);
  const mt = novoMat('chao'); mt.backFaceCulling = false;
  const luz = new Texture(`../assets/scenery/${tema}_relevo.webp`, scene); if (camada !== 'l3') mt.diffuseTexture = luz; luz.level = 1.25;
  await new Promise<void>((ok) => { if (luz.isReady()) ok(); else { luz.onLoadObservable.addOnce(() => ok()); setTimeout(ok, 8000); } });
  chao.material = mt; recebem.push(chao);
  if (C.chao.crista || camada === 'l3') lancam.push(chao);
  for (const [id, lista] of postos) await porPeca(id, lista);
  // névoa atmosférica: distância à câmera (longe o bastante para não curvar) em função de z
  const hz = tema === 'catacumbas' ? hex('#2f6a66') : tema === 'cidadela' ? hex('#8e2c16') : hex(th.horizon), [f0, f1] = C.neblina;
  const k = zMax / Math.max(0.01, f1 - f0);
  scene.fogMode = Scene.FOGMODE_LINEAR; scene.fogColor = hz; scene.fogStart = D * 1 - f0 * k; scene.fogEnd = scene.fogStart + k;
  // sombras
  const g = new ShadowGenerator(4096, sol); g.usePercentageCloserFiltering = true; g.filteringQuality = ShadowGenerator.QUALITY_HIGH; g.bias = 0.0004; g.normalBias = 0.005; g.darkness = 0.35;
  sol.autoUpdateExtends = false; sol.autoCalcShadowZBounds = false;
  const R = W * 1.02; sol.orthoLeft = -R; sol.orthoRight = R; sol.orthoTop = R * 0.8; sol.orthoBottom = -R * 0.8; sol.shadowMinZ = 1; sol.shadowMaxZ = W * 6;
  sol.position = new Vector3(W / 2, H * 0.3, zMax / 2).subtract(sol.direction.scale(W * 3));
  for (const m of lancam) g.addShadowCaster(m, false); for (const m of recebem) m.receiveShadows = true;
}

// ---------------------------------------------------------------- frente do bloco de chão (repete em x e y)
const ROCHA: Record<ThemeId, string> = { vila: 'vila_rocha', bosque: 'bosque_rocha', catacumbas: 'cata_rocha', dunas: 'dunas_rocha', cidadela: 'cida_rocha', picos: 'picos_rocha' };
async function assarFace(): Promise<void> {
  hemi.intensity = { vila: 0.95, bosque: 1.7, catacumbas: 1.15, dunas: 0.95, cidadela: 1.7, picos: 0.95 }[tema];
  const terra = MeshBuilder.CreatePlane('t', { width: W * 3, height: H * 3 }, scene); terra.position.set(W / 2, H / 2, 1.2);
  const mt = novoMat('t'); mt.diffuseColor = hex(th.strata[1]).scale(0.85); terra.material = mt; recebem.push(terra);
  const denso = tema === 'vila' || tema === 'bosque' ? 5 : 6;
  const lista: { p: Vector3; s: Vector3; ry: number; rz: number; c: Color3 }[] = [];
  for (let l = 0; l < denso; l++) for (let c = 0; c < denso; c++) {
    const cel = W / denso, s = cel * rg(0.62, 0.84), t = rg(0.78, 1.1);
    lista.push({ p: new Vector3((c + (l % 2) * 0.5 + rg(-0.18, 0.18)) * cel, (l + rg(-0.12, 0.12)) * cel - s * 0.5, rg(0.1, 0.9)), s: new Vector3(s * 1.15, s, s), ry: rg(-3, 3), rz: rg(-0.3, 0.3), c: new Color3(t, t, t) });
  }
  await porPeca(ROCHA[tema], lista, H);
  const g = new ShadowGenerator(2048, sol); g.usePercentageCloserFiltering = true; g.bias = 0.002; g.darkness = 0.15;
  sol.autoUpdateExtends = false; sol.autoCalcShadowZBounds = false; sol.orthoLeft = sol.orthoBottom = -14; sol.orthoRight = sol.orthoTop = 14; sol.shadowMinZ = 1; sol.shadowMaxZ = 80;
  sol.position = new Vector3(W / 2, H / 2, 0).subtract(sol.direction.scale(40));
  for (const m of lancam) g.addShadowCaster(m, false); for (const m of recebem) m.receiveShadows = true;
}

// ---------------------------------------------------------------- folhas, neve, areia: instâncias coloridas
function porForma(proto: Mesh, itens: { p: Vector3; s: Vector3; r: Vector3; c: Color3 }[], brilho = 0): void {
  const m = novoMat('f' + proto.uniqueId); m.backFaceCulling = false; if (brilho) m.emissiveColor = new Color3(brilho, brilho, brilho);
  const buf: number[] = [], cor: number[] = [], t = new Matrix();
  for (const it of itens) for (const dx of alvo === 'tufo' ? [0] : [-W, 0, W]) {
    Matrix.ComposeToRef(it.s, Quaternion.FromEulerVector(it.r), it.p.add(new Vector3(dx, 0, 0)), t);
    for (let k = 0; k < 16; k++) buf.push(t.m[k]); cor.push(it.c.r, it.c.g, it.c.b, 1);
  }
  proto.thinInstanceSetBuffer('matrix', new Float32Array(buf), 16, true); proto.thinInstanceSetBuffer('color', new Float32Array(cor), 4, true);
  proto.material = m; proto.alwaysSelectAsActiveMesh = true;
}
/** Lâmina curva de capim: da raiz (0,0) à ponta (0.25,1). */
function lamina(): Mesh {
  const pos: number[] = [], cor: number[] = [], idx: number[] = [], n = 5;
  for (let i = 0; i <= n; i++) { const t = i / n, w = 0.09 * (1 - t) ** 0.8, x = 0.25 * t * t; const k = 0.55 + 0.6 * t; pos.push(x - w, t, 0, x + w, t, -0.02); cor.push(k, k, k, 1, k * 1.08, k * 1.08, k, 1); if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a, a - 1, a + 1); } }
  const v = new VertexData(); v.positions = pos; v.indices = idx; v.colors = cor; v.normals = pos.map((_, i) => (i % 3 === 1 ? 0.6 : i % 3 === 2 ? -0.8 : 0));
  const m = new Mesh('lamina', scene); v.applyToMesh(m); return m;
}
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

async function assarBorda(): Promise<void> {
  const cs = [th.lip, ...th.topColors].map(hex);
  const cor = () => { const c = mix(cs[Math.floor(rnd() * cs.length)], cs[Math.floor(rnd() * cs.length)], rnd()); return c; };
  if (th.top === 'grama') {
    const l = [];
    for (let fila = 0; fila < 4; fila++) for (let i = 0; i < 330; i++) { // cortina de folhas pendentes, da mais funda à mais clara
      const x = (i / 330) * W + rg(-0.03, 0.03), n = 0.55 + 0.45 * Math.sin((x / W) * Math.PI * 2 * 5 + fila) * Math.sin((x / W) * Math.PI * 2 * 3 + 1);
      l.push({ p: V(x, 0.02 - fila * 0.015, -fila * 0.03), s: V(rg(0.7, 1.2) * (rnd() < 0.5 ? -1 : 1), rg(0.28, 0.5) * (0.65 + n * 0.8) * (1 - fila * 0.13), 1), r: V(0, 0, Math.PI + rg(-0.25, 0.25)), c: cor().scale(0.55 + fila * 0.17) });
    }
    for (let i = 0; i < 420; i++) l.push({ p: V(rnd() * W, -0.06, rg(-0.12, 0)), s: V(rg(0.6, 1) * (rnd() < 0.5 ? -1 : 1), rg(0.1, 0.27), 1), r: V(0, 0, rg(-0.35, 0.35)), c: cor().scale(rg(0.95, 1.2)) });
    porForma(lamina(), l, 0.12);
    const fl = tema === 'vila' ? ['#ffffff', '#ffd84a', '#ff8fb0'] : ['#ff9a3a', '#e8f0a0'];
    porForma(MeshBuilder.CreateSphere('fl', { diameter: 0.09, segments: 5 }, scene), Array.from({ length: 26 }, () => ({ p: V(rnd() * W, rg(-0.28, 0.12), -0.3), s: V(1, 0.8, 1).scale(rg(0.7, 1.3)), r: Vector3.Zero(), c: hex(fl[Math.floor(rnd() * fl.length)]) })), 0.25);
    return;
  }
  if (th.top === 'neve' || th.top === 'areia') {
    const neve = th.top === 'neve', b = [];
    for (let i = 0; i < 130; i++) { const x = (i / 130) * W, n = Math.sin((x / W) * Math.PI * 2 * 4) * Math.sin((x / W) * Math.PI * 2 * 7 + 2); b.push({ p: V(x, -0.08 - (neve ? 0.1 : 0.05) * (1 + n) - rg(0, 0.08), rg(-0.05, 0.05)), s: V(rg(0.35, 0.6), rg(0.26, 0.42) * (neve ? 1.15 : 0.8), 0.4), r: V(0, 0, rg(-0.2, 0.2)), c: cor().scale(neve ? 1 : rg(0.9, 1.05)) }); }
    if (neve) { b.forEach((k) => { k.c = mix(k.c, Color3.White(), 0.55); });
      porForma(MeshBuilder.CreateCylinder('g', { height: 1, diameterTop: 0.14, diameterBottom: 0, tessellation: 7 }, scene), Array.from({ length: 34 }, () => { const h = rg(0.2, 0.75); return { p: V(rnd() * W, -0.24 - h / 2, 0.05), s: V(1, h, 1), r: Vector3.Zero(), c: hex('#a8dcff') }; }), 0.15); }
    else { const gota = []; for (let i = 0; i < 70; i++) { const h = rg(0.1, 0.42); gota.push({ p: V(rnd() * W, -0.2 - h / 2, 0.1), s: V(rg(0.25, 0.9), h, 0.5), r: Vector3.Zero(), c: cor().scale(0.85) }); } porForma(MeshBuilder.CreateCylinder('g', { height: 1, diameterTop: 0.3, diameterBottom: 0.04, tessellation: 9 }, scene), gota); }
    porForma(MeshBuilder.CreateSphere('b', { diameter: 1, segments: 14 }, scene), b, neve ? 0.1 : 0);
    return;
  }
  // pedra / basalto: cornija de blocos esculpidos, achatados e encostados
  const n = 7, l = [];
  for (let i = 0; i < n; i++) { const t = rg(0.9, 1.15); l.push({ p: V((i + 0.5) * (W / n), -0.52, 0), s: tema === 'cidadela' ? V(0.62, 0.27, 0.5) : V(0.5, 0.42, 0.5), ry: rg(-0.3, 0.3), rz: rg(-0.03, 0.03), c: new Color3(t, t, t) }); }
  await porPeca(ROCHA[tema], l as never);
}

async function assarTufo(): Promise<void> { // 4 moitas lado a lado (1,5 m cada)
  const cs = [th.lip, ...th.topColors].map(hex), l = [], extra: { p: Vector3; s: Vector3; r: Vector3; c: Color3 }[] = [];
  const seca = tema === 'dunas' ? ['#b99a4a', '#8f7a35', '#d8bd6a'] : tema === 'catacumbas' ? ['#46685c', '#5d8272', '#2e4a42'] : tema === 'cidadela' ? ['#3a2420', '#5a2c1c', '#8a3a18'] : tema === 'picos' ? ['#7fa8c8', '#b8d8f0', '#5a78a8'] : null;
  const pal = seca ? seca.map(hex) : cs;
  for (let m = 0; m < 4; m++) {
    const cx = (m + 0.5) * 1.5, n = [46, 30, 38, 22][m] * (seca ? 0.7 : 1), alt = [0.85, 0.6, 1.05, 0.45][m];
    for (let i = 0; i < n; i++) { const d = rg(-1, 1); l.push({ p: V(cx + d * 0.28, 0, rg(-0.1, 0.1)), s: V((d < 0 ? -1 : 1) * rg(0.7, 1.3), alt * rg(0.5, 1) * (1 - Math.abs(d) * 0.35), 1), r: V(0, 0, -d * 0.55), c: mix(pal[Math.floor(rnd() * pal.length)], pal[0], rnd() * 0.5) }); }
    const flor = { vila: ['#ffffff', '#ffd84a', '#ff7fa8', '#9a7cff'], bosque: ['#ff8a3a', '#ffd27a'], catacumbas: ['#7ff0d8'], dunas: ['#f0e0b0'], cidadela: ['#ff7a2a', '#ffb347'], picos: ['#bff4ff', '#ffffff'] }[tema];
    if (m !== 1) for (let i = 0; i < 7; i++) { const x = cx + rg(-0.42, 0.42); extra.push({ p: V(x, alt * rg(0.45, 0.95), -0.3), s: V(1, 0.85, 1).scale(rg(0.7, 1.25)), r: Vector3.Zero(), c: hex(flor[i % flor.length]) }); }
  }
  porForma(lamina(), l, 0.15); porForma(MeshBuilder.CreateSphere('fl', { diameter: 0.11, segments: 6 }, scene), extra, 0.35);
}

try {
  if (camada) await assarCamada(); else if (alvo === 'face') await assarFace(); else if (alvo === 'borda') await assarBorda(); else await assarTufo();
  await scene.whenReadyAsync();
  for (let i = 0; i < 6; i++) { scene.render(); await new Promise((r) => setTimeout(r, 120)); }
  (window as unknown as Record<string, unknown>).__png = canvas.toDataURL('image/png');
} catch (e) { console.log('ERRO', String(e)); (window as unknown as Record<string, unknown>).__png = 'x'; }
