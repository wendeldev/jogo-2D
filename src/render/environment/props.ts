// ELEMENTOS INTERMEDIÁRIOS: todos os DecorItem.type montados proceduralmente a partir
// de primitivas (MeshBuilder) mescladas em protótipos; cada protótipo é desenhado com
// thin instances (1 draw call por tipo/variante), com tinta por instância.
import {
  Color3, Matrix, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, Vector3,
} from '../babylon';
import type { DecorItem, LevelData } from '../../sim/types';
import type { Quality } from '../contracts';
import type { ThemeDef } from './themes';
import { PartKit, buildRegional, landmarkSpots } from './regional';
import { LIFT, loadScenery, placeScenery, sceneryTexture, sculpted } from './scenery';
import { Rand, freezeMesh, hex, litMat, mix, paint, shade, unlitMat } from './util';

type DecorType = DecorItem['type'];

interface ProtoParts { solid: Mesh[]; glow: Mesh[]; flame: Mesh[]; lights: { y: number; color: string; z?: number }[] }

export interface PropsHandle {
  casters: Mesh[];
  lightSpots: { x: number; y: number; z: number; color: Color3 }[];
  update(dt: number, t: number): void;
  dispose(): void;
}

/** Peça esculpida que substitui o objeto procedural: arquivo, escala, giro máximo, z mínimo, distância mínima entre iguais e luz. */
interface Troca { id: string; k: number; giro?: number; z?: number; min?: number; luz?: { y: number; color: string } }
const PECAS: Record<string, Troca> = {
  'vila:casa': { id: 'vila_casa', k: 0.95, giro: 0.2 }, 'vila:arvore': { id: 'vila_arvore', k: 0.92 }, 'vila:pinheiro': { id: 'vila_arvore', k: 0.75 }, 'vila:rocha': { id: 'vila_rocha', k: 0.62 }, 'vila:poste': { id: 'vila_poste', k: 1, giro: 0.3, luz: { y: 2.6, color: '#ffc46a' } }, 'vila:torre': { id: 'vila_moinho', k: 0.72, giro: 0, z: 15 },
  'bosque:arvore': { id: 'bosque_arvore', k: 0.75 }, 'bosque:pinheiro': { id: 'bosque_arvore', k: 0.55 }, 'bosque:ruina': { id: 'bosque_ruina', k: 0.95, giro: 0.25 }, 'bosque:rocha': { id: 'bosque_rocha', k: 0.65 },
  'catacumbas:estatua': { id: 'cata_estatua', k: 0.95, giro: 0.3, luz: { y: 2.1, color: '#6ff0d0' } }, 'catacumbas:rocha': { id: 'cata_rocha', k: 0.75 },
  'dunas:estatua': { id: 'dunas_colosso', k: 0.34, giro: 0.5 }, 'dunas:rocha': { id: 'dunas_rocha', k: 0.65 },
  'cidadela:rocha': { id: 'cida_rocha', k: 0.75 }, 'cidadela:tocha': { id: 'cida_forja', k: 0.7, giro: 0.2, luz: { y: 2.1, color: '#ff7a2a' } }, 'cidadela:torre': { id: 'cida_torre', k: 0.6, giro: 0.35, z: 7, min: 16 },
  'picos:cristal': { id: 'picos_cristal', k: 0.55, luz: { y: 1.2, color: '#9fe8ff' } }, 'picos:ruina': { id: 'picos_rocha', k: 1.25 }, 'picos:rocha': { id: 'picos_rocha', k: 0.75 },
};
/** Tipos altos não ficam na frente do plano de jogo (não podem tapar a ação). */
const TALL: ReadonlySet<DecorType> = new Set<DecorType>(['arvore', 'pinheiro', 'casa', 'torre', 'coluna', 'obelisco', 'estatua', 'ruina', 'poste', 'tocha', 'cacto']);
/** Quantas variantes geométricas cada tipo tem (o resto da variação vem de tinta/escala). */
const GEO_VARIANTS: Partial<Record<DecorType, number>> = { arvore: 2, casa: 2, coluna: 2, lapide: 2, ruina: 2, cogumelo: 2, rocha: 2 };

export function buildProps(scene: Scene, level: LevelData, th: ThemeDef, quality: Quality, rnd: Rand, maxLights: number, cast: (m: Mesh) => void = () => {}): PropsHandle {
  let morto = false;
  const own: { dispose(): void }[] = [];
  const casters: Mesh[] = [];
  const lightSpots: PropsHandle['lightSpots'] = [];
  const decorMat = litMat('env_decor_mat', scene, maxLights);
  decorMat.specularColor = new Color3(0.05, 0.05, 0.05);
  const glowMat = unlitMat('env_glow_mat', scene, false);
  const flameMat = unlitMat('env_flame_mat', scene, false);
  flameMat.backFaceCulling = false;
  if (sculpted()) { // relevo pintado sobre as peças procedurais que restam: nada de cor chapada
    const t = sceneryTexture(scene, `${level.theme}_relevo`); decorMat.diffuseTexture = t; t.level = 1.3; own.push(t);
    decorMat.emissiveColor = new Color3(0.1, 0.1, 0.1);
  }
  own.push(decorMat, glowMat, flameMat);

  // agrupa decorações por protótipo
  const groups = new Map<string, { type: DecorType; gv: number; items: DecorItem[] }>();
  const marks = landmarkSpots(level);
  for (const d0 of level.decor) {
    // objeto alto não tapa o rosto do marco da região
    if (TALL.has(d0.type) && marks.some(([x]) => Math.abs(d0.x - x) < 4.2)) continue;
    const d = { ...d0 };
    if (d.z < 0 && TALL.has(d.type)) d.z = 1.2 - d.z;     // empurra para trás do plano
    if (d.z < 0) d.z = Math.max(d.z, -2.6);               // primeiro plano sobre o bloco de chão
    const gv = (d.v ?? 0) % (GEO_VARIANTS[d.type] ?? 1);
    const key = d.type + ':' + gv;
    let g = groups.get(key);
    if (!g) { g = { type: d.type, gv, items: [] }; groups.set(key, g); }
    g.items.push(d);
  }

  const tmp = new Matrix();
  if (sculpted()) for (const [key, g] of [...groups]) {
    const t = PECAS[`${level.theme}:${g.type}`]; if (!t) continue;
    groups.delete(key);
    // variantes do mesmo tipo dividem a peça: um grupo só por tipo
    const junto = [...groups.entries()].find(([k]) => k.startsWith(g.type + ':'));
    if (junto) { junto[1].items.push(...g.items); continue; }
    if (t.min) { let ult = -99; g.items = g.items.filter((d) => { const ok = d.x - ult > t.min! && !marks.some(([x]) => Math.abs(d.x - x) < t.min! * 0.8); if (ok) ult = d.x; return ok; }); if (!g.items.length) continue; }
    const mats = new Float32Array(g.items.length * 16), cols = new Float32Array(g.items.length * 4);
    g.items.forEach((d, i) => {
      const jit = new Rand(Math.floor(d.x * 1000) ^ level.seed), e = d.s * t.k * jit.range(0.92, 1.08), giro = t.giro ?? 0.7;
      const z = Math.max(d.z, t.z ?? -9), y = d.y - 0.06 - (z > 10 ? 1.2 : 0);
      Matrix.ComposeToRef(new Vector3(e, e, e), Quaternion.FromEulerAngles(0, jit.range(-giro, giro), 0), new Vector3(d.x, y, z), tmp);
      tmp.copyToArray(mats, i * 16);
      const c = 0.92 + jit.next() * 0.14; cols.set([c, c, c, 1], i * 4);
      if (t.luz) lightSpots.push({ x: d.x, y: d.y + t.luz.y * d.s, z, color: hex(t.luz.color) });
    });
    void loadScenery(scene, t.id).then((p) => {
      if (!p || morto) return;
      const m = placeScenery(p, `env_decor_${key}_sc`, mats, cols, maxLights, LIFT[level.theme]);
      m.receiveShadows = false; cast(m); own.push(m);
    });
  }
  for (const [key, g] of groups) {
    const r = new Rand(level.seed ^ (key.length * 7919) ^ g.gv);
    const kit = new PartKit(scene, th, r);
    const lights = buildRegional(kit, level.theme, g.type, g.gv);
    const parts: ProtoParts = lights ? { solid: kit.solid, glow: kit.glow, flame: [], lights } : buildProto(scene, g.type, g.gv, th, r, level.theme === 'picos');
    const mats = new Float32Array(g.items.length * 16);
    const cols = new Float32Array(g.items.length * 4);
    g.items.forEach((d, k) => {
      const v = d.v ?? 0;
      const jit = new Rand(Math.floor(d.x * 1000) ^ level.seed);
      const sx = d.s * (1 + (v % 3 - 1) * 0.08) * (ROTATABLE.has(g.type) && jit.chance(0.5) ? -1 : 1);
      const sy = d.s * (1 + ((v + 1) % 3 - 1) * 0.1);
      const rotY = ROTATABLE.has(g.type) ? jit.range(-0.5, 0.5) : 0;
      // em vez de espelhar (inverteria o enrolamento), objetos orgânicos giram 180° em y
      const flip = sx < 0;
      Matrix.ComposeToRef(new Vector3(Math.abs(sx), sy, d.s), Quaternion.FromEulerAngles(0, rotY + (flip ? Math.PI : 0), 0), new Vector3(d.x, d.y - 0.02, d.z), tmp);
      tmp.copyToArray(mats, k * 16);
      const tint = 0.86 + jit.next() * 0.22;
      const warm = (v % 4) * 0.025;
      cols.set([tint + warm, tint, tint - warm, 1], k * 4);
      for (const L of parts.lights) lightSpots.push({ x: d.x, y: d.y + L.y * sy, z: d.z + (L.z ?? 0) * d.s, color: hex(L.color) });
    });
    const make = (list: Mesh[], mat: StandardMaterial, suffix: string, withColor: boolean): Mesh | null => {
      if (!list.length) return null;
      const m = Mesh.MergeMeshes(list, true, true);
      if (!m) return null;
      m.name = `env_decor_${key}_${suffix}`;
      m.material = mat;
      m.thinInstanceSetBuffer('matrix', mats.slice(), 16, true);
      if (withColor) m.thinInstanceSetBuffer('color', cols.slice(), 4, true);
      m.thinInstanceRefreshBoundingInfo(false);
      freezeMesh(m);
      own.push(m);
      return m;
    };
    const solid = make(parts.solid, decorMat, 's', true);
    if (solid) casters.push(solid);
    make(parts.glow, glowMat, 'g', false);
    make(parts.flame, flameMat, 'f', false);
  }

  decorMat.freeze();
  glowMat.freeze();
  void quality;
  return {
    casters, lightSpots,
    update(_dt, t) {
      // tremulação das chamas (todas juntas, barato) — material não congelado
      const f = 1 + 0.12 * Math.sin(t * 13) + 0.08 * Math.sin(t * 21.7 + 1.3);
      flameMat.emissiveColor.set(f, f, f);
    },
    dispose() { morto = true; for (const o of own.reverse()) o.dispose(); },
  };
}

const ROTATABLE: ReadonlySet<DecorType> = new Set<DecorType>(['rocha', 'arbusto', 'cristal', 'cogumelo', 'fogueira', 'arvore', 'pinheiro', 'cacto']);

// ------------------------------------------------------------------- protótipos

function buildProto(scene: Scene, type: DecorType, gv: number, th: ThemeDef, r: Rand, snowy: boolean): ProtoParts {
  const P: ProtoParts = { solid: [], glow: [], flame: [], lights: [] };
  const S = (m: Mesh, col: Color3 | string, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], jitter = 0.08, flat = false) => {
    m.position.set(...pos); m.rotation.set(...rot); m.scaling.set(...scale);
    m.bakeCurrentTransformIntoVertices();
    if (flat) m.convertToFlatShadedMesh();
    paint(m, typeof col === 'string' ? hex(col) : col, jitter, r);
    P.solid.push(m);
    return m;
  };
  const G = (m: Mesh, col: Color3 | string, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], target: 'glow' | 'flame' = 'glow') => {
    m.position.set(...pos); m.rotation.set(...rot); m.scaling.set(...scale);
    m.bakeCurrentTransformIntoVertices();
    paint(m, typeof col === 'string' ? hex(col) : col);
    (target === 'glow' ? P.glow : P.flame).push(m);
  };
  const box = (w: number, h: number, d: number) => MeshBuilder.CreateBox('p', { width: w, height: h, depth: d }, scene);
  const cyl = (h: number, dt: number, db: number, tess = 8) => MeshBuilder.CreateCylinder('p', { height: h, diameterTop: dt, diameterBottom: db, tessellation: tess }, scene);
  const sph = (d: number, seg = 6) => MeshBuilder.CreateSphere('p', { diameter: d, segments: seg }, scene);
  const ico = (rad: number, sub = 1) => MeshBuilder.CreateIcoSphere('p', { radius: rad, subdivisions: sub, flat: true }, scene);
  const fol = th.foliage.map(hex);
  const flameCol = hex(th.flame);
  const flame = (y: number, s: number) => {
    G(cyl(0.7 * s, 0, 0.36 * s, 6), mix(flameCol, new Color3(1, 0.2, 0), 0.25).scale(1.6), [0, y + 0.35 * s, 0], [0, 0, 0], [1, 1, 1], 'flame');
    G(cyl(0.45 * s, 0, 0.2 * s, 6), new Color3(2, 1.8, 1.1), [0, y + 0.22 * s, -0.04], [0, 0.6, 0], [1, 1, 1], 'flame');
  };

  switch (type) {
    case 'arvore': {
      const trunk = hex(th.trunk);
      if (gv === 0) {
        S(cyl(2.8, 0.3, 0.55, 7), trunk, [0, 1.4, 0]);
        S(cyl(1.2, 0.08, 0.18, 5), trunk, [0.45, 2.4, 0], [0, 0, -0.8]);
        const blobs: [number, number, number, number][] = [[0, 3.6, 0, 2.6], [-0.9, 3.1, 0.2, 1.9], [0.95, 3.2, -0.1, 2], [0.2, 4.4, 0.3, 1.8], [-0.3, 3.3, -0.7, 1.6]];
        blobs.forEach(([x, y, z, d], i) => S(ico(d / 2, 1), shade(fol[i % fol.length], i === 3 ? 1.15 : 1), [x, y, z], [0, 0, 0], [1, 0.85, 1], 0.12, true));
      } else {
        S(cyl(3.6, 0.25, 0.5, 7), trunk, [0, 1.8, 0]);
        S(ico(1.3, 1), fol[1], [0, 4.4, 0], [0, 0, 0], [1, 1.5, 1], 0.12, true);
        S(ico(0.9, 1), fol[2], [-0.7, 3.6, -0.2], [0, 0, 0], [1, 1.2, 1], 0.12, true);
        S(ico(0.8, 1), fol[0], [0.75, 3.8, 0.1], [0, 0, 0], [1, 1.2, 1], 0.12, true);
      }
      break;
    }
    case 'pinheiro': {
      S(cyl(1.4, 0.2, 0.35, 6), hex(th.trunk), [0, 0.7, 0]);
      const cols = [fol[2], fol[0], fol[1]];
      [[2.8, 1.9, 1.3], [2.2, 1.7, 2.4], [1.5, 1.5, 3.4]].forEach(([d, h, y], i) => {
        S(cyl(h, 0, d, 8), cols[i], [0, y + h / 2, 0], [0, i * 0.4, 0], [1, 1, 1], 0.1);
        if (snowy) S(cyl(h * 0.35, 0, d * 0.38, 8), '#e6e2fb', [0, y + h * 0.85, 0], [0, i * 0.4, 0]);
      });
      break;
    }
    case 'arbusto': {
      [[0, 0.45, 0, 1.2], [-0.6, 0.35, 0.1, 0.9], [0.6, 0.38, -0.05, 0.95], [0.1, 0.7, 0.2, 0.8]].forEach(([x, y, z, d], i) =>
        S(ico(d / 2, 1), fol[i % fol.length], [x, y, z], [0, 0, 0], [1, 0.75, 1], 0.15, true));
      if (th.top === 'grama') for (let k = 0; k < 4; k++) G(sph(0.12, 4), k % 2 ? '#ff7a9a' : '#ffe86a', [r.range(-0.7, 0.7), r.range(0.4, 0.8), -0.45]);
      break;
    }
    case 'rocha': {
      const rc = hex(th.rock);
      const m = ico(0.8, 1);
      jitterVerts(m, r, 0.18);
      S(m, rc, [0, 0.35, 0], [0, 0, 0], gv ? [1.0, 1.1, 0.9] : [1.5, 0.75, 1.1], 0.12, true);
      if (gv) S(ico(0.45, 0), shade(rc, 0.9), [0.85, 0.2, -0.1], [0.3, 0.4, 0], [1, 0.8, 1], 0.1, true);
      if (th.top === 'grama' || th.top === 'pedra') S(ico(0.5, 1), '#4f7a3a', [-0.2, 0.85, 0.1], [0, 0, 0], [1.3, 0.25, 1], 0.2, true);
      break;
    }
    case 'casa': {
      const stone = hex(th.stone), wood = hex(th.wood), roof = hex(th.roof), plaster = mix(stone, Color3.White(), 0.45);
      const w = gv ? 5.2 : 4.2, d = 3.4;
      S(box(w, 2.2, d), stone, [0, 1.1, 0], [0, 0, 0], [1, 1, 1], 0.1);
      S(box(w + 0.2, 1.8, d + 0.2), plaster, [0, 3.1, 0]);
      for (const x of [-w / 2, -w / 6, w / 6, w / 2]) S(box(0.18, 1.9, 0.1), shade(wood, 0.7), [x, 3.1, -d / 2 - 0.12]);
      S(box(w + 0.3, 0.18, 0.12), shade(wood, 0.7), [0, 2.2, -d / 2 - 0.12]);
      // empena triangular voltada para a câmera + telhado de duas águas (cumeeira em z)
      const gable = MeshBuilder.CreateDisc('p', { radius: 1, tessellation: 3, sideOrientation: Mesh.DOUBLESIDE }, scene);
      const half = w / 2 + 0.5, pitch = 0.62;
      // a empena vai até a cumeeira: sem isso sobra um vão por onde se vê o céu
      const gh = Math.tan(pitch) * half;
      S(gable, plaster, [0, 3.95 + gh / 3, -d / 2 - 0.1], [0, 0, Math.PI / 2], [gh / 1.5, (w + 0.2) / 1.732, 1]);
      const rl = half / Math.cos(pitch);
      S(box(rl, 0.2, d + 1.0), roof, [-half / 2, 4.0 + Math.tan(pitch) * half / 2, 0], [0, 0, pitch], [1, 1, 1], 0.15);
      S(box(rl, 0.2, d + 1.0), shade(roof, 0.85), [half / 2, 4.0 + Math.tan(pitch) * half / 2, 0], [0, 0, -pitch], [1, 1, 1], 0.15);
      S(box(0.6, 1.6, 0.6), shade(stone, 0.8), [w * 0.28, 5.4, 0.6]);
      S(box(0.95, 1.75, 0.12), shade(wood, 0.6), [gv ? -w * 0.25 : 0, 0.88, -d / 2 - 0.06]);
      S(box(1.15, 0.15, 0.2), shade(wood, 0.5), [gv ? -w * 0.25 : 0, 1.8, -d / 2 - 0.1]);
      const win = new Color3(1.5, 1.1, 0.5);
      const wins: [number, number][] = gv ? [[w * 0.2, 1.2], [-w * 0.28, 3.1], [w * 0.28, 3.1]] : [[-w * 0.3, 1.2], [w * 0.3, 1.2], [0, 3.15]];
      for (const [x, y] of wins) {
        G(box(0.62, 0.62, 0.06), win, [x, y, -d / 2 - 0.13]);
        S(box(0.08, 0.7, 0.08), shade(wood, 0.5), [x, y, -d / 2 - 0.17]);
        S(box(0.7, 0.08, 0.08), shade(wood, 0.5), [x, y, -d / 2 - 0.17]);
      }
      break;
    }
    case 'torre': {
      const stone = hex(th.stone);
      S(cyl(9, 2.8, 3.4, 12), stone, [0, 4.5, 0], [0, 0, 0], [1, 1, 1], 0.1);
      S(cyl(0.7, 3.9, 3.9, 12), shade(stone, 0.85), [0, 9.3, 0]);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; S(box(0.5, 0.6, 0.5), shade(stone, 0.85), [Math.cos(a) * 1.7, 9.9, Math.sin(a) * 1.7]); }
      S(cyl(3.6, 0, 3.6, 12), hex(th.roof), [0, 11.6, 0]);
      S(box(1.0, 1.8, 0.2), shade(hex(th.wood), 0.6), [0, 0.9, -1.62]);
      const win = level_isDark(th) ? new Color3(1.8, 0.7, 0.2) : new Color3(1.4, 1.05, 0.5);
      for (const y of [3.5, 5.8, 8]) G(box(0.35, 0.8, 0.08), win, [0, y, -1.5 + (y - 3.5) * 0.04]);
      break;
    }
    case 'coluna': {
      const stone = hex(th.stone);
      S(box(1.2, 0.4, 1.2), shade(stone, 0.9), [0, 0.2, 0]);
      if (gv === 0) {
        S(cyl(3.6, 0.7, 0.8, 12), stone, [0, 2.2, 0]);
        S(box(1.2, 0.35, 1.2), shade(stone, 0.9), [0, 4.15, 0]);
        S(box(0.9, 0.18, 0.9), stone, [0, 3.92, 0]);
      } else {
        S(cyl(2.0, 0.72, 0.8, 12), stone, [0, 1.4, 0]);
        S(cyl(0.5, 0.5, 0.72, 7), shade(stone, 0.9), [0.08, 2.55, 0], [0, 0, 0.25]);
        S(cyl(1.4, 0.7, 0.7, 10), shade(stone, 0.85), [0.9, 0.3, -0.3], [0.3, 0, Math.PI / 2 - 0.1]);
      }
      break;
    }
    case 'lapide': {
      const stone = mix(hex(th.stone), new Color3(0.6, 0.62, 0.6), 0.4);
      if (gv === 0) {
        S(box(0.8, 0.9, 0.22), stone, [0, 0.45, 0]);
        S(MeshBuilder.CreateCylinder('p', { height: 0.22, diameter: 0.8, tessellation: 12 }, scene), stone, [0, 0.9, 0], [Math.PI / 2, 0, 0]);
        S(box(0.4, 0.06, 0.05), shade(stone, 0.5), [0, 0.85, -0.12]);
      } else {
        S(box(0.2, 1.4, 0.2), stone, [0, 0.7, 0]);
        S(box(0.85, 0.2, 0.2), stone, [0, 1.0, 0]);
      }
      S(box(1.0, 0.12, 0.6), shade(hex(th.rock), 0.8), [0, 0.06, 0]);
      break;
    }
    case 'tocha': {
      S(cyl(2.0, 0.1, 0.16, 6), shade(hex(th.wood), 0.8), [0, 1.0, 0]);
      S(cyl(0.28, 0.42, 0.2, 8), '#3a3534', [0, 2.1, 0]);
      flame(2.2, 1);
      P.lights.push({ y: 2.5, color: th.flame });
      break;
    }
    case 'cristal': {
      const cc = hex(th.crystal);
      S(ico(0.6, 0), hex(th.rock), [0, 0.15, 0], [0, 0, 0], [1.4, 0.5, 1], 0.1, true);
      const shards: [number, number, number, number][] = [[0, 1.3, 0, 0], [-0.4, 0.9, 0.1, 0.45], [0.45, 0.8, -0.1, -0.5], [0.15, 0.6, -0.35, -0.2]];
      shards.forEach(([x, h, z, tilt], i) => {
        const m = MeshBuilder.CreatePolyhedron('p', { type: 1, size: 0.32 }, scene);
        m.convertToFlatShadedMesh();
        G(m, mix(cc, Color3.White(), i === 0 ? 0.3 : 0).scale(i === 0 ? 1.5 : 1.15), [x, h * 0.75, z], [0, i, tilt], [0.6, h * 1.6, 0.6]);
      });
      P.lights.push({ y: 1.2, color: th.crystal });
      break;
    }
    case 'cacto': {
      const g = hex('#5f8a3a');
      S(cyl(2.6, 0.5, 0.6, 8), g, [0, 1.3, 0]); S(sph(0.5, 6), g, [0, 2.6, 0]);
      S(cyl(0.8, 0.32, 0.32, 7), g, [-0.45, 1.3, 0], [0, 0, Math.PI / 2]); S(cyl(0.9, 0.3, 0.32, 7), g, [-0.8, 1.7, 0]); S(sph(0.3, 5), g, [-0.8, 2.15, 0]);
      S(cyl(0.6, 0.3, 0.3, 7), g, [0.4, 0.9, 0], [0, 0, Math.PI / 2]); S(cyl(0.7, 0.28, 0.3, 7), g, [0.65, 1.2, 0]); S(sph(0.28, 5), g, [0.65, 1.55, 0]);
      G(sph(0.18, 4), '#ff6aa0', [0, 2.85, 0]);
      break;
    }
    case 'ruina': {
      const stone = hex(th.stone);
      if (gv === 0) {
        const hs = [2.6, 3.2, 2.2, 1.4, 0.8];
        hs.forEach((h, i) => S(box(0.8, h, 0.7), shade(stone, 0.85 + r.next() * 0.2), [-1.6 + i * 0.8, h / 2, 0], [0, 0, 0], [1, 1, 1], 0.12));
        S(box(1.0, 0.4, 0.8), shade(stone, 0.8), [1.9, 0.2, -0.6], [0, 0.4, 0.1]);
        S(box(0.6, 0.35, 0.6), shade(stone, 0.9), [2.6, 0.17, 0.2], [0, 0.9, 0]);
      } else {
        S(box(0.8, 3.4, 0.8), stone, [-1.4, 1.7, 0]); S(box(0.8, 2.4, 0.8), stone, [1.4, 1.2, 0]);
        S(box(2.2, 0.5, 0.8), shade(stone, 0.9), [-0.6, 3.6, 0], [0, 0, -0.06]);
        S(box(0.7, 0.5, 0.7), shade(stone, 0.8), [0.6, 0.25, -0.4], [0.2, 0.5, 0.3]);
      }
      if (th.top === 'grama') S(ico(0.5, 1), fol[0], [-1.2, 0.3, -0.3], [0, 0, 0], [1.4, 0.6, 1], 0.2, true);
      break;
    }
    case 'cerca': {
      const wood = hex(th.wood);
      for (const x of [-1.3, 0, 1.3]) S(box(0.16, 1.15, 0.16), wood, [x, 0.57, 0], [0, 0, (r.next() - 0.5) * 0.08]);
      for (const y of [0.45, 0.88]) S(box(2.8, 0.12, 0.08), shade(wood, 0.9), [0, y, -0.1]);
      break;
    }
    case 'placa': {
      const wood = hex(th.wood);
      S(box(0.16, 1.7, 0.16), wood, [0, 0.85, 0]);
      S(box(1.2, 0.65, 0.08), mix(wood, Color3.White(), 0.15), [0.15, 1.35, -0.1], [0, 0, -0.04]);
      for (let k = 0; k < 3; k++) S(box(0.8 - k * 0.15, 0.05, 0.02), shade(wood, 0.4), [0.12, 1.52 - k * 0.15, -0.15]);
      break;
    }
    case 'cogumelo': {
      const stem = hex('#e8dcc4');
      const glowy = gv === 1;
      const cap = glowy ? new Color3(0.4, 1.4, 1.5) : hex('#c03a2e');
      const list: [number, number, number][] = glowy ? [[0, 0, 1], [-0.45, 0.1, 0.7], [0.4, -0.1, 0.6]] : [[0, 0, 1], [0.5, 0.1, 0.55]];
      for (const [x, z, s] of list) {
        S(cyl(0.6 * s, 0.18 * s, 0.26 * s, 7), stem, [x, 0.3 * s, z]);
        const c = MeshBuilder.CreateSphere('p', { diameter: 0.95 * s, segments: 6, slice: 0.5 }, scene);
        if (glowy) G(c, cap, [x, 0.55 * s, z], [0, 0, 0], [1, 0.75, 1]);
        else {
          S(c, cap, [x, 0.55 * s, z], [0, 0, 0], [1, 0.75, 1]);
          for (let k = 0; k < 3; k++) S(sph(0.12 * s, 3), '#fff4e0', [x + (k - 1) * 0.2 * s, 0.82 * s, z - 0.25 * s], [0, 0, 0], [1, 0.5, 1], 0);
        }
      }
      if (glowy) P.lights.push({ y: 0.6, color: '#66f0ff' });
      break;
    }
    case 'obelisco': {
      const stone = level_isDark(th) ? shade(hex(th.stone), 0.6) : hex(th.stone);
      S(box(1.6, 0.5, 1.6), shade(stone, 0.85), [0, 0.25, 0]);
      S(cyl(5, 0.65, 1.1, 4), stone, [0, 3.0, 0], [0, Math.PI / 4, 0]);
      S(cyl(0.8, 0, 0.66, 4), mix(stone, hex(th.accent), 0.3), [0, 5.9, 0], [0, Math.PI / 4, 0]);
      const rune = hex(th.accent).scale(1.6);
      for (let k = 0; k < 5; k++) G(box(k % 2 ? 0.22 : 0.32, 0.12, 0.04), rune, [0, 1.2 + k * 0.75, -0.42 + k * 0.032]);
      break;
    }
    case 'estatua': {
      const stone = mix(hex(th.stone), new Color3(0.7, 0.7, 0.68), 0.3);
      S(box(1.5, 0.9, 1.5), shade(stone, 0.8), [0, 0.45, 0]);
      S(box(1.7, 0.2, 1.7), shade(stone, 0.7), [0, 0.95, 0]);
      S(cyl(1.7, 0.55, 0.9, 8), stone, [0, 1.9, 0]);
      S(sph(0.5, 6), stone, [0, 3.0, 0]);
      S(cyl(0.4, 0.6, 0.6, 8), shade(stone, 0.9), [0, 2.7, 0]);
      S(cyl(0.9, 0.18, 0.2, 6), stone, [0.45, 2.6, 0], [0, 0, -0.6]);
      S(box(0.1, 2.0, 0.14), shade(stone, 1.1), [0.85, 3.3, 0], [0, 0, -0.08]);
      S(box(0.45, 0.1, 0.16), shade(stone, 0.9), [0.8, 2.5, 0]);
      break;
    }
    case 'fogueira': {
      const rock = hex(th.rock);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; S(ico(0.17, 0), shade(rock, 0.8 + r.next() * 0.3), [Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.45], [0, a, 0], [1, 0.7, 1], 0.1, true); }
      for (let k = 0; k < 3; k++) S(cyl(1.0, 0.12, 0.14, 6), shade(hex(th.wood), 0.7), [0, 0.18, 0], [Math.PI / 2 - 0.25, (k / 3) * Math.PI, 0]);
      flame(0.15, 1.5);
      G(sph(0.6, 5), new Color3(1.4, 0.4, 0.05), [0, 0.12, 0], [0, 0, 0], [1, 0.3, 0.7], 'flame');
      P.lights.push({ y: 0.9, color: th.flame });
      break;
    }
    case 'poste': {
      const metal = hex('#2e2c30');
      S(cyl(3.2, 0.12, 0.2, 6), metal, [0, 1.6, 0]);
      S(box(0.7, 0.08, 0.08), metal, [0.3, 3.1, 0]);
      S(box(0.42, 0.08, 0.42), metal, [0.6, 3.0, 0]);
      S(cyl(0.2, 0, 0.5, 4), metal, [0.6, 2.56, 0], [0, Math.PI / 4, 0]);
      G(box(0.3, 0.42, 0.3), new Color3(1.8, 1.4, 0.7), [0.6, 2.75, 0]);
      P.lights.push({ y: 2.7, color: '#ffd080' });
      break;
    }
  }
  return P;
}

function level_isDark(th: ThemeDef): boolean { return th.glowCracks !== undefined; }

function jitterVerts(m: Mesh, r: Rand, amt: number): void {
  const pos = m.getVerticesData('position');
  if (!pos) return;
  // desloca vértices de mesma posição juntos (ico "flat" tem vértices duplicados)
  const cache = new Map<string, [number, number, number]>();
  for (let k = 0; k < pos.length; k += 3) {
    const key = `${pos[k].toFixed(3)},${pos[k + 1].toFixed(3)},${pos[k + 2].toFixed(3)}`;
    let d = cache.get(key);
    if (!d) { d = [r.range(-amt, amt), r.range(-amt, amt), r.range(-amt, amt)]; cache.set(key, d); }
    pos[k] += d[0]; pos[k + 1] += d[1]; pos[k + 2] += d[2];
  }
  m.setVerticesData('position', pos);
}
