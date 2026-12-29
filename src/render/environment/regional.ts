// PEÇAS PRÓPRIAS DE CADA REGIÃO: variantes de objetos, molduras de portal e marcos gigantes.
// Regra de arte: nenhuma região divide estátua, coluna, ruína ou portal com outra.
//   bosque     = raízes vivas        catacumbas = ossos e luto      dunas  = império enterrado
//   cidadela   = ferro, chifre, lava picos      = cristal partido   vila   = madeira e telha
// Só geometria: cada conjunto é mesclado por quem chama (1 draw call por peça/material).
import { Color3, Mesh, MeshBuilder, Scene, Vector3 } from '../babylon';
import type { LevelData, ThemeId } from '../../sim/types';
import type { ThemeDef } from './themes';
import { LIFT, loadScenery, placeScenery, sculpted } from './scenery';
import { Rand, freezeMesh, hex, litMat, mix, paint, shade, unlitMat } from './util';

type V3 = [number, number, number];
const O: V3 = [0, 0, 0], I: V3 = [1, 1, 1];

/** Oficina de peças: S = sólido (iluminado), G = brilho (não iluminado). */
export class PartKit {
  solid: Mesh[] = []; glow: Mesh[] = [];
  constructor(readonly scene: Scene, readonly th: ThemeDef, readonly r: Rand) {}
  private put(m: Mesh, c: Color3 | string, p: V3, rot: V3, s: V3, jit: number, flat: boolean): Mesh {
    m.position.set(...p); m.rotation.set(...rot); m.scaling.set(...s);
    m.bakeCurrentTransformIntoVertices();
    if (flat) m.convertToFlatShadedMesh();
    return paint(m, typeof c === 'string' ? hex(c) : c, jit, this.r);
  }
  S(m: Mesh, c: Color3 | string, p: V3, rot: V3 = O, s: V3 = I, jit = 0.08): void { this.solid.push(this.put(m, c, p, rot, s, jit, true)); }
  G(m: Mesh, c: Color3, p: V3, rot: V3 = O, s: V3 = I): void { this.glow.push(this.put(m, c, p, rot, s, 0, false)); }
  box(w: number, h: number, d: number): Mesh { return MeshBuilder.CreateBox('p', { width: w, height: h, depth: d }, this.scene); }
  cyl(h: number, top: number, bot: number, t = 7): Mesh { return MeshBuilder.CreateCylinder('p', { height: h, diameterTop: top, diameterBottom: bot, tessellation: t }, this.scene); }
  ball(d: number, seg = 4): Mesh { return MeshBuilder.CreateSphere('p', { diameter: d, segments: seg }, this.scene); }
  rock(rad: number): Mesh { return MeshBuilder.CreateIcoSphere('p', { radius: rad, subdivisions: 1, flat: true }, this.scene); }
  /** Tubo que afina ao longo de um caminho: raiz, costela, chifre. */
  horn(path: V3[], r0: number, r1: number, c: Color3 | string, glow = false): void {
    const pts = path.map((p) => new Vector3(...p));
    const n = pts.length - 1;
    const m = MeshBuilder.CreateTube('p', { path: pts, radiusFunction: (i) => r0 + (r1 - r0) * (i / n), tessellation: 6, cap: Mesh.CAP_ALL }, this.scene);
    if (glow) this.G(m, typeof c === 'string' ? hex(c) : c, O); else this.S(m, c, O);
  }
}

/** Arco de n pontos: centro (cx, cy), raios (rx, ry), de a0 a a1 (radianos). */
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 8, z = 0, dz = 0): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z + (dz * i) / n] as V3; });
}

const PI = Math.PI;
const BONE = '#cfc6ac', LAVA = new Color3(2, 0.75, 0.15), GREEN = new Color3(0.5, 1.7, 1.35), ICE = new Color3(1, 1.7, 2.1);

/** Monta a variante regional de um objeto. Devolve false quando o tipo usa o modelo comum. */
export function buildRegional(k: PartKit, theme: ThemeId, type: string, gv: number): { y: number; color: string }[] | null {
  const stone = hex(k.th.stone), dark = shade(stone, 0.7), acc = hex(k.th.accent);
  switch (`${theme}:${type}`) {
    case 'bosque:ruina': { // arco antigo estrangulado por uma raiz
      k.S(k.box(0.9, 3.0, 0.9), stone, [-1.5, 1.5, 0], [0, 0, 0.05]); k.S(k.box(0.9, 2.0, 0.9), stone, [1.5, 1, 0], [0, 0, -0.08]);
      if (!gv) k.S(k.box(2.6, 0.6, 0.9), dark, [-0.5, 3.2, 0], [0, 0, -0.1]);
      k.horn([[-2.6, 0, -0.5], [-2.1, 0.9, -0.6], [-1.2, 1.5, -0.65], [-1.0, 2.5, -0.5], [-1.7, 3.3, -0.3], [-0.8, 4.0, 0], [0.4, 3.8, 0]], 0.36, 0.08, k.th.trunk);
      k.horn([[2.7, 0, -0.4], [2.0, 0.6, -0.6], [1.4, 1.2, -0.65], [1.6, 2.1, -0.3]], 0.26, 0.06, k.th.trunk);
      for (const [x, y] of [[-1.7, 3.5], [0.4, 3.9], [1.6, 2.2]]) k.S(k.rock(0.4), k.th.foliage[1], [x, y, 0], O, [1.3, 0.6, 1], 0.15);
      return [];
    }
    case 'catacumbas:coluna': { // pilha de vértebras com costelas
      const n = gv ? 4 : 7;
      k.S(k.box(1.3, 0.35, 1.2), dark, [0, 0.17, 0]);
      for (let i = 0; i < n; i++) {
        const y = 0.62 + i * 0.56, s = 1 - i * 0.045;
        k.S(k.cyl(0.42, 0.62 * s, 0.74 * s, 7), BONE, [0, y, 0], [0, i * 0.5, 0]);
        if (i % 2) for (const d of [-1, 1]) k.horn([[d * 0.25, y, 0], [d * 0.75, y + 0.12, -0.1], [d * 0.95, y - 0.25, -0.25]], 0.1, 0.03, BONE);
      }
      if (!gv) k.S(k.box(1.3, 0.4, 1.2), dark, [0, 4.6, 0]);
      return [];
    }
    case 'catacumbas:estatua': { // carpideira encapuzada que segura uma chama
      const cl = mix(stone, hex('#7f918b'), 0.4);
      k.S(k.box(1.6, 0.5, 1.4), dark, [0, 0.25, 0]);
      k.S(k.cyl(1.9, 0.6, 1.45, 8), cl, [0, 1.4, 0]); k.S(k.cyl(1.0, 0.05, 0.85, 7), cl, [0.08, 2.75, 0], [0, 0, -0.35]);
      k.S(k.ball(0.45), '#1a2422', [0.17, 2.5, -0.24]);
      k.horn([[-0.2, 2.1, -0.2], [0.35, 1.75, -0.6], [0.6, 1.85, -0.65]], 0.17, 0.09, cl);
      k.G(k.ball(0.26), GREEN, [0.66, 2.1, -0.65], O, [0.8, 1.5, 0.8]);
      return [{ y: 2.1, color: '#6ff0d0' }];
    }
    case 'catacumbas:ruina': { // sarcófagos empilhados ou caixa torácica enorme
      if (gv) {
        k.horn([[-2.2, 0.3, 0.3], [-1, 2.6, 0.4], [0.6, 2.9, 0.4], [2.2, 1.6, 0.3]], 0.22, 0.16, BONE);
        for (let i = 0; i < 4; i++) { const x = -1.4 + i * 0.95, h = [2.1, 2.7, 2.8, 2.2][i]; k.horn([[x, h, 0.3], [x - 0.15, h * 0.75, -0.8], [x + 0.1, 0, -0.9]], 0.14, 0.05, BONE); }
      } else {
        for (const [x, y, z, a] of [[-0.6, 0.4, 0, 0], [0.4, 1.15, 0.1, 0.08]] as const) { k.S(k.box(2.6, 0.62, 1.1), stone, [x, y, z], [0, 0, a]); k.S(k.box(2.8, 0.16, 1.25), dark, [x, y + 0.36, z], [0, 0.05, a]); }
        k.S(k.box(0.75, 2.4, 0.2), dark, [1.9, 1.1, -0.5], [0.2, 0.2, 0.35]);
        k.S(k.ball(0.42), BONE, [-1.3, 0.95, -0.2]);
      }
      return [];
    }
    case 'catacumbas:tocha': { // monte de crânios com velas
      for (const [x, y, z] of [[-0.35, 0.22, 0], [0.33, 0.22, 0.05], [0, 0.24, -0.3], [0, 0.6, 0]]) { k.S(k.ball(0.5), BONE, [x, y, z], O, [1, 0.9, 1]); for (const d of [-0.09, 0.09]) k.S(k.box(0.09, 0.1, 0.05), '#1a2422', [x + d, y, z - 0.24], O, I, 0); }
      for (const [x, y, h] of [[0, 0.82, 0.5], [-0.42, 0.45, 0.35], [0.42, 0.45, 0.25]]) { k.S(k.cyl(h, 0.13, 0.17, 6), '#e6dcc0', [x, y + h / 2, 0]); k.G(k.cyl(0.26, 0, 0.12, 5), GREEN, [x, y + h + 0.12, 0]); }
      return [{ y: 1.5, color: '#6ff0d0' }];
    }
    case 'dunas:coluna': { // coluna-papiro com faixas azuis
      const n = gv ? 1.9 : 3.7;
      k.S(k.cyl(0.4, 1.2, 1.4, 10), dark, [0, 0.2, 0]); k.S(k.cyl(n, 0.75, 1.0, 10), stone, [0, 0.4 + n / 2, 0]);
      for (const y of gv ? [0.8] : [0.8, 3.3, 3.6]) k.S(k.cyl(0.16, 1.02, 1.02, 10), acc, [0, y, 0]);
      if (!gv) { k.S(k.cyl(0.8, 1.5, 0.75, 10), mix(stone, acc, 0.2), [0, 4.5, 0]); k.S(k.box(1.3, 0.3, 1.3), dark, [0, 5.05, 0]); }
      else k.S(k.cyl(1.5, 0.95, 0.8, 10), stone, [1.2, 0.35, -0.4], [0.2, 0, 1.45]);
      return [];
    }
    case 'dunas:estatua': { // felino guardião sentado, meio enterrado
      k.S(k.box(2.4, 0.5, 1.3), dark, [0, 0.2, 0], [0, 0, 0.04]);
      k.S(k.rock(0.8), stone, [-0.4, 1.0, 0], O, [1, 0.95, 0.75]); k.S(k.cyl(1.7, 0.6, 1.0, 8), stone, [0.35, 1.3, 0], [0, 0, 0.12]);
      k.S(k.box(0.3, 1.3, 0.3), stone, [0.85, 0.95, -0.22]); k.S(k.box(0.3, 1.3, 0.3), stone, [0.8, 0.95, 0.25]);
      k.S(k.box(0.85, 0.7, 0.66), stone, [0.4, 2.45, 0]); k.S(k.box(0.4, 0.3, 0.42), dark, [0.92, 2.32, 0]);
      for (const z of [-0.22, 0.22]) k.S(k.cyl(0.55, 0, 0.32, 4), stone, [0.15, 3.0, z]);
      k.S(k.cyl(0.28, 0.98, 0.98, 8), acc, [0.28, 2.02, 0], [0, 0, 0.12]); k.G(k.box(0.16, 0.08, 0.04), ICE, [0.62, 2.55, -0.35]);
      return [];
    }
    case 'dunas:ruina': { // mão colossal saindo da areia, ou muro com glifos
      if (gv) {
        k.S(k.box(1.7, 1.4, 0.8), stone, [0, 0.5, 0], [0, 0, 0.12]);
        for (let i = 0; i < 4; i++) { const x = -0.75 + i * 0.48, h = [1.1, 1.5, 1.4, 0.7][i]; k.S(k.box(0.4, h, 0.55), stone, [x - 0.1, 1.2 + h / 2, 0], [-0.12, 0, 0.12]); if (i < 3) k.S(k.box(0.4, 0.6, 0.5), dark, [x - 0.2, 1.3 + h, -0.22], [-0.7, 0, 0.12]); }
        k.S(k.box(0.42, 1.1, 0.5), stone, [1.1, 0.95, -0.1], [0, 0, -0.6]); k.S(k.cyl(0.22, 0.6, 0.6, 8), acc, [-0.33, 1.75, 0], [0, 0, 0.12]);
      } else {
        for (let i = 0; i < 4; i++) k.S(k.box(1.05, [3, 2.6, 1.8, 0.9][i], 0.8), shade(stone, 0.92 + (i % 2) * 0.1), [-1.6 + i * 1.05, [1.5, 1.3, 0.9, 0.45][i], 0]);
        for (let i = 0; i < 3; i++) k.S(k.box(0.5, 0.32, 0.06), acc, [-1.6 + i * 1.02, 1.35 - i * 0.1, -0.42], [0, 0, i * 0.8]);
        k.S(k.box(3.4, 0.14, 0.06), acc, [-0.7, 0.75, -0.42]);
      }
      return [];
    }
    case 'cidadela:coluna': { // pilar de ferro acorrentado com veio de lava
      const n = gv ? 2.3 : 4.2;
      k.S(k.box(1.4, 0.4, 1.3), dark, [0, 0.2, 0]); k.S(k.box(0.9, n, 0.9), stone, [0, 0.4 + n / 2, 0], [0, 0.35, 0]);
      k.G(k.box(0.1, n * 0.8, 0.05), LAVA, [0.05, 0.3 + n / 2, -0.62]);
      for (const y of gv ? [1.2] : [1.3, 3.2]) k.S(k.box(1.15, 0.26, 1.15), '#241a1c', [0, y, 0], [0, 0.35, 0.05]);
      if (!gv) for (const d of [-1, 1]) k.horn([[d * 0.3, 4.6, 0], [d * 0.95, 4.9, 0], [d * 1.05, 5.7, 0]], 0.22, 0.03, '#241a1c');
      return [];
    }
    case 'cidadela:estatua': { // gárgula alada empoleirada
      const c = hex('#4a3638');
      k.S(k.cyl(1.5, 1.1, 1.5, 5), dark, [0, 0.75, 0]);
      k.S(k.rock(0.62), c, [0, 2.05, 0], O, [1.05, 1.1, 0.8]); k.S(k.rock(0.38), c, [0.5, 2.75, -0.1], O, [1.15, 0.9, 0.9]);
      for (const z of [-0.2, 0.2]) k.horn([[0.4, 3.0, z], [0.15, 3.4, z], [-0.2, 3.45, z]], 0.12, 0.02, BONE);
      for (const z of [-0.35, 0.35]) { k.horn([[0.3, 2.1, z], [0.75, 1.75, z], [0.7, 1.45, z]], 0.16, 0.1, c); }
      for (const [z, t] of [[0.25, 0.25], [-0.1, -0.1]]) { const w = MeshBuilder.CreateCylinder('p', { height: 0.1, diameter: 2.3, tessellation: 3 }, k.scene); k.S(w, shade(c, 0.75), [-0.85, 3.0, z], [PI / 2, 0, 0.5 + t], [0.75, 1, 1.15]); }
      k.G(k.box(0.14, 0.09, 0.05), LAVA, [0.72, 2.82, -0.42]);
      return [];
    }
    case 'cidadela:ruina': { // portão de ferro arrombado
      for (const x of [-1.7, 1.7]) { k.S(k.box(0.8, x < 0 ? 3.4 : 2.2, 0.9), stone, [x, x < 0 ? 1.7 : 1.1, 0]); k.S(k.cyl(0.9, 0, 0.7, 4), '#241a1c', [x, x < 0 ? 3.8 : 2.6, 0], [0, 0.78, 0]); }
      const n = gv ? 3 : 5;
      for (let i = 0; i < n; i++) k.S(k.box(0.13, 2.4 - (i % 3) * 0.5, 0.13), '#1c1416', [-1.05 + i * 0.5, 1.1, -0.05], [0, 0, (i - 2) * 0.1]);
      k.S(k.box(2.3, 0.15, 0.16), '#1c1416', [-0.1, 0.8, -0.1], [0, 0, 0.09]);
      k.G(k.box(1.5, 0.05, 0.5), LAVA, [0.1, 0.05, -0.3]);
      return [];
    }
    case 'cidadela:tocha': { // braseiro de ferro com garras
      for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + 0.5; k.horn([[Math.cos(a) * 0.5, 0, Math.sin(a) * 0.4], [Math.cos(a) * 0.12, 0.8, Math.sin(a) * 0.1], [Math.cos(a) * 0.5, 1.4, Math.sin(a) * 0.4], [Math.cos(a) * 0.42, 1.85, Math.sin(a) * 0.35]], 0.08, 0.03, '#1c1416'); }
      k.S(k.cyl(0.4, 0.95, 0.45, 8), '#2a1e20', [0, 1.3, 0]);
      k.G(k.cyl(0.9, 0, 0.62, 6), LAVA, [0, 1.9, 0]); k.G(k.cyl(0.5, 0, 0.32, 5), new Color3(2.2, 1.8, 0.7), [0.03, 1.72, -0.12]);
      return [{ y: 1.9, color: '#ff7a2a' }];
    }
    case 'picos:ruina': { // arco que se partiu e flutua, preso por cristal
      const c = [stone, dark];
      arc(0, 0.4, 1.9, 3.2, PI, 0, 6).forEach(([x, y], i) => k.S(k.box(0.95, 0.75, 0.9), c[i % 2], [x + (i > 3 ? 0.35 : 0), y + (i > 3 ? 0.35 : 0), 0], [0, i * 0.12, PI / 2 - (i / 6) * PI + (i > 3 ? -0.2 : 0)]));
      k.G(k.cyl(1.0, 0, 0.4, 4), ICE, [0.75, 3.6, 0], [0, 0, -0.7]); k.G(k.cyl(1.0, 0.4, 0, 4), shade(ICE, 0.7), [0.35, 3.1, 0], [0, 0, -0.7]);
      if (gv) k.G(k.cyl(1.4, 0, 0.5, 4), shade(ICE, 0.8), [-2.4, 0.6, -0.3], [0, 0, 0.35]);
      return [];
    }
    case 'picos:obelisco': { // agulha partida em três, flutuando em torno de um núcleo
      k.S(k.cyl(0.6, 1.3, 1.9, 5), dark, [0, 0.3, 0]); k.S(k.cyl(1.5, 0.8, 1.05, 4), stone, [0, 1.4, 0], [0, 0.78, 0]);
      k.S(k.cyl(1.2, 0.55, 0.78, 4), stone, [0.14, 3.2, 0], [0, 0.5, -0.12]); k.S(k.cyl(1.3, 0, 0.55, 4), stone, [-0.06, 4.8, 0], [0, 0.9, 0.12]);
      k.G(k.ball(0.42), ICE, [0.05, 2.38, 0]); k.G(k.ball(0.32), ICE, [0.06, 4.0, 0]);
      return [{ y: 2.4, color: '#9fe8ff' }];
    }
    default: return null;
  }
}

/** Moldura do portal na origem (base em y=0; o anel tem centro em y=1,55 e raio 1,35). */
export function buildPortalFrame(k: PartKit, theme: ThemeId): void {
  const stone = hex(k.th.stone), dark = shade(stone, 0.75);
  switch (theme) {
    case 'bosque':
      for (const d of [-1, 1]) {
        k.horn([[d * 2.4, 0, 0.5], [d * 1.75, 0.5, 0.4], [d * 1.62, 1.6, 0.4], [d * 1.2, 2.7, 0.4], [d * 0.2, 3.3, 0.4], [d * -0.6, 3.5, 0.3]], 0.36, 0.07, k.th.trunk);
        k.horn([[d * 1.7, 0.6, 0.2], [d * 2.0, 1.5, 0.1], [d * 1.65, 2.3, 0.1]], 0.16, 0.04, k.th.trunk);
        k.S(k.rock(0.45), k.th.foliage[1], [d * 1.1, 3.0, 0.4], O, [1.4, 0.6, 1], 0.15);
      }
      k.S(k.rock(0.8), k.th.rock, [0, 0, 0.5], O, [2.1, 0.35, 0.9]);
      break;
    case 'catacumbas':
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) k.horn(arc(0, 1.35, 1.65 + i * 0.12, 1.75 + i * 0.12, d < 0 ? PI * 1.25 : -PI * 0.25, d < 0 ? PI * 0.62 : PI * 0.38, 6, 0.3 + i * 0.3), 0.16, 0.05, BONE);
      k.S(k.ball(0.85), BONE, [0, 3.25, 0.4], O, [1, 0.95, 0.9]); for (const x of [-0.17, 0.17]) k.G(k.ball(0.16), GREEN, [x, 3.22, 0.02]);
      k.S(k.box(3.6, 0.3, 1.4), dark, [0, 0.15, 0.4]);
      break;
    case 'dunas':
      for (const d of [-1, 1]) { k.S(k.box(0.75, 3.1, 0.9), stone, [d * 1.8, 1.55, 0.4], [0, 0, d * 0.13]); k.S(k.box(0.8, 0.16, 0.95), hex(k.th.accent), [d * 1.72, 2.2, 0.4], [0, 0, d * 0.13]); }
      k.S(k.box(3.9, 0.55, 1.0), dark, [0, 3.3, 0.4]); k.S(k.cyl(0.14, 0.75, 0.75, 12), '#e6b84a', [0, 3.35, -0.12], [PI / 2, 0, 0]);
      for (const d of [-1, 1]) k.S(k.box(1.0, 0.26, 0.12), hex(k.th.accent), [d * 0.85, 3.4, -0.12], [0, 0, d * 0.18]);
      k.S(k.box(4.2, 0.3, 1.5), dark, [0, 0.1, 0.4]);
      break;
    case 'cidadela':
      for (const d of [-1, 1]) {
        k.S(k.box(0.6, 2.2, 0.8), stone, [d * 1.68, 1.1, 0.4]); k.G(k.box(0.09, 1.6, 0.05), LAVA, [d * 1.68, 1.15, -0.02]);
        k.horn([[d * 1.68, 2.1, 0.4], [d * 1.85, 2.9, 0.4], [d * 1.4, 3.6, 0.4], [d * 0.75, 3.85, 0.4]], 0.34, 0.03, '#241a1c');
      }
      k.S(k.box(4.0, 0.35, 1.5), dark, [0, 0.17, 0.4]);
      break;
    case 'picos':
      for (const d of [-1, 1]) {
        for (const [x, y, h, w, a] of [[1.85, 1.2, 2.8, 0.75, 0.12], [2.25, 0.7, 1.6, 0.5, 0.4], [1.5, 0.3, 0.9, 0.45, -0.3]]) k.S(k.cyl(h, 0, w, 5), mix(hex(k.th.crystal), hex('#6a5ab0'), 0.45), [d * x, y, 0.4], [0, x, -d * a]);
        k.S(k.box(0.6, 0.45, 0.6), stone, [d * 0.95, 3.25, 0.4], [0.2, 0.3, d * -0.7]);
      }
      k.G(k.cyl(0.55, 0, 0.35, 4), ICE, [0, 3.85, 0.4]); k.G(k.cyl(0.55, 0.35, 0, 4), ICE, [0, 3.3, 0.4]);
      k.S(k.cyl(0.35, 4.1, 3.2, 8), stone, [0, 0.1, 0.5], O, [1, 1, 0.4]);
      break;
    default: // vila: pórtico de madeira com telhado
      for (const d of [-1, 1]) { k.S(k.box(0.36, 3.2, 0.5), k.th.wood, [d * 1.65, 1.6, 0.4]); k.S(k.box(0.6, 0.6, 0.75), stone, [d * 1.65, 0.3, 0.4]); k.S(k.box(2.5, 0.2, 1.4), k.th.roof, [d * 1.05, 3.55, 0.4], [0, 0, -d * 0.42]); }
      k.S(k.box(3.8, 0.28, 0.45), k.th.wood, [0, 3.05, 0.4]); k.S(k.box(3.4, 0.2, 1.4), dark, [0, 0.1, 0.4]);
  }
}

/** Marco gigante atrás do plano de jogo. `fase`: 0 = primeira, 1 = segunda (mais viva), 2 = covil do chefe. */
function buildLandmarkParts(k: PartKit, theme: ThemeId, fase: number): boolean {
  const stone = hex(k.th.stone), dark = shade(stone, 0.7);
  switch (theme) {
    case 'bosque': { // a árvore-anciã: dorme, acorda e, no covil, abre os braços
      const bark = shade(hex(k.th.trunk), 0.85), leaf = k.th.foliage.map(hex);
      k.S(k.cyl(11, 3.4, 5.4, 9), bark, [0, 5.5, 0]);
      for (const [d, s] of [[-1, 1], [1, 0.85]]) {
        k.horn([[d * 1.6, 2.6, -0.5], [d * 3.6, 1.6, -1], [d * 5.6, 0.2, -1.4], [d * 7.4, -2, -1.4]], 1.1 * s, 0.25, bark);
        k.horn([[d * 1.2, 8, 0], [d * 3.4, 9.6, -0.4], [d * 5, fase === 2 ? 12.5 : 9.8, -0.8], [d * 6.6, fase === 2 ? 14 : 8.2, -1]], 0.85 * s, 0.16, bark);
        if (fase > 0) for (let i = 0; i < 3; i++) k.horn([[d * (5.6 + i * 0.4), fase === 2 ? 13 : 9, -0.9], [d * (6.4 + i * 0.7), fase === 2 ? 13.8 - i : 7.6 - i * 0.4, -1], [d * (6.9 + i * 0.6), fase === 2 ? 12.4 - i : 6.2 - i * 0.4, -1]], 0.2, 0.04, bark);
      }
      for (const [x, y, s] of [[0, 12.8, 3.4], [-3, 11.8, 2.5], [3.1, 12, 2.4], [-1.4, 14.6, 2.2], [1.8, 14.4, 2]]) k.S(k.rock(s), leaf[Math.abs(Math.round(x)) % 3], [x, y + (fase === 2 ? 1 : 0), 0.6], O, [1.15, 0.75, 1], 0.14);
      for (const d of [-1, 1]) { k.S(k.box(1.3, 0.35, 0.5), shade(bark, 0.55), [d * 0.95, 6.9, -2.15], [0, 0, d * 0.35]); if (fase) k.G(k.box(0.85, fase === 2 ? 0.42 : 0.2, 0.2), new Color3(1.9, 1.5, 0.35), [d * 0.95, 6.5, -2.2], [0, 0, d * 0.3]); }
      k.S(k.box(1.9, fase === 2 ? 1.0 : 0.3, 0.4), shade(bark, 0.4), [0, 4.8, -2.4]);
      return true;
    }
    case 'catacumbas': { // mausoléu cuja porta é a boca de um crânio colossal
      const b = hex('#8f917f');
      k.S(k.rock(4.4), b, [0, 8, 0.6], O, [1.05, 1, 0.8], 0.05); k.S(k.box(5.6, 3.4, 3.4), b, [0, 4, -0.6], O, I, 0.05);
      for (const d of [-1, 1]) { k.S(k.rock(1.25), '#0b1716', [d * 1.75, 7.6, -2.5], O, [1, 1.05, 0.5], 0); if (fase) k.G(k.ball(fase === 2 ? 0.95 : 0.5), fase === 2 ? new Color3(1.3, 0.5, 2) : GREEN, [d * 1.75, 7.5, -3.15]); }
      k.S(k.cyl(1.1, 0, 0.9, 3), '#0b1716', [0, 6.1, -3.1], O, [1, 1, 0.3], 0);
      k.S(k.box(3.4, 2.6, 0.3), '#0b1716', [0, 3.2, -2.25], O, I, 0); k.G(k.box(2.6, 1.0, 0.1), shade(GREEN, 0.32), [0, 2.4, -2.45]);
      for (let i = 0; i < 6; i++) k.S(k.box(0.52, 0.85, 0.5), BONE, [-1.55 + i * 0.62, 4.9, -2.45], O, I, 0.06);
      for (const d of [-1, 1]) for (let i = 0; i < 3; i++) k.S(k.box(1.5, 7 - i * 1.7, 2), dark, [d * (4.6 + i * 1.7), 3 - i * 0.9, 1]);
      if (fase === 2) for (const d of [-1, 1]) k.horn([[d * 3, 10.6, 0], [d * 5.2, 11.6, 0], [d * 6, 14.4, -0.4]], 0.85, 0.08, BONE);
      return true;
    }
    case 'dunas': { // colosso soterrado: só o rosto; no covil ele já está quase todo exposto e coroado
      const up = fase * 1.6;
      k.S(k.box(5.4, 6.6, 3.6), stone, [0, 3.2 + up, 0.6], [0, 0, 0.05], I, 0.05);
      for (const d of [-1, 1]) {
        for (let i = 0; i < 5; i++) k.S(k.box(2.1, 1.25, 3.2), i % 2 ? hex(k.th.accent) : hex('#d8a94c'), [d * (3.5 + i * 0.14), 6 + up - i * 1.3, 0.9], [0, 0, d * 0.1]);
        k.S(k.box(1.5, 0.3, 0.5), '#5a3a1c', [d * 1.35, 4.5 + up, -1.3], [0, 0, 0.05], I, 0);
        if (fase) k.G(k.box(1.0, fase === 2 ? 0.26 : 0.12, 0.2), new Color3(2, 1.5, 0.4), [d * 1.35, 4.5 + up, -1.5], [0, 0, 0.05]);
      }
      k.S(k.box(0.8, 1.9, 1.0), shade(stone, 1.06), [0, 3.6 + up, -1.5], [0.12, 0, 0.05]); k.S(k.box(1.9, 0.32, 0.4), shade(stone, 0.65), [-0.05, 1.8 + up, -1.3], [0, 0, 0.05]);
      k.S(k.box(6.2, 0.9, 3.9), '#d8a94c', [0, 6.8 + up, 0.55], [0, 0, 0.05]);
      k.horn([[0, 6.8 + up, -1.5], [0.1, 8 + up, -2.1], [0.05, 8.8 + up, -1.6]], 0.42, 0.26, k.th.accent);
      if (fase === 2) for (let i = -2; i <= 2; i++) k.S(k.cyl(2.4 - Math.abs(i) * 0.5, 0.1, 0.9, 5), '#e6b84a', [i * 1.25, 9.8 - Math.abs(i) * 0.3, 0.6], [0, 0, -i * 0.12]);
      k.S(k.rock(3.4), k.th.topColors[1], [-3.6, -0.6, -1.2], O, [1.7, 0.5, 1], 0.04); k.S(k.rock(3), k.th.topColors[0], [3.8, -0.8, -1], O, [1.8, 0.45, 1], 0.04);
      return true;
    }
    case 'cidadela': { // forja-trono: cascata de lava entre chifres; no covil, a espada de Vharok cravada
      const ir = hex('#2a1c1e');
      k.S(k.box(9, 5, 3), ir, [0, 1, 0.8]); k.S(k.box(5.6, 5.4, 2.6), shade(ir, 1.25), [0, 5.4, 0.8]);
      for (const d of [-1, 1]) {
        k.S(k.cyl(9.5, 1.5, 2.3, 6), ir, [d * 4.3, 4.2, 0.6]); k.S(k.cyl(2.6, 0, 2.1, 6), hex(k.th.roof), [d * 4.3, 10.2, 0.6]);
        k.horn([[d * 1.8, 7.8, 0.6], [d * 3.2, 9.8, 0.2], [d * 2.6, 12.4, 0]], 0.75, 0.05, '#4a3436');
        for (const y of [3, 5.5, 8]) k.G(k.box(0.4, 0.8, 0.1), LAVA, [d * 4.3, y, -0.55]);
      }
      k.S(k.rock(1.6), '#160c0d', [0, 6, -0.4], O, [1.25, 0.9, 0.5], 0);
      const w = [0.9, 1.7, 2.6][fase];
      k.G(k.box(w, 7.5, 0.25), LAVA, [0, 2.2, -0.95]); k.G(k.box(w * 0.4, 7.6, 0.27), new Color3(2.2, 1.6, 0.5), [0.1, 2.2, -1]);
      if (fase === 2) { k.S(k.box(1.3, 9, 0.35), '#5a4548', [0, 9.5, -1.7], [0, 0, 0.08]); k.S(k.box(4, 0.6, 0.6), '#8a5a2a', [-0.35, 13.8, -1.7], [0, 0, 0.08]); k.S(k.cyl(2, 0.45, 0.5, 6), '#241a1c', [-0.45, 15.1, -1.7], [0, 0, 0.08]); }
      return true;
    }
    case 'picos': { // catedral de cristal que se rompe mais a cada fase
      const c = mix(hex(k.th.crystal), hex('#6a5ab0'), 0.5), n = 7, gap = fase * 0.55;
      for (let i = 0; i < n; i++) {
        const x = (i - 3) * (1.75 + gap * 0.5), h = fase === 2 ? 4.5 + Math.abs(i - 3) * 1.8 : 12 - Math.abs(i - 3) * 2.3, y = h / 2 - 1 + (i % 2 ? gap * 1.6 : 0);
        k.S(k.cyl(h, 0, 2.3, 5), shade(c, 0.85 + (i % 3) * 0.12), [x, y, Math.abs(i - 3) * 0.5], [0, i, (i - 3) * -0.07]);
        k.G(k.cyl(h * 0.7, 0, 0.35, 4), shade(ICE, 0.8), [x + 0.25, y - 0.4, Math.abs(i - 3) * 0.5 - 1.02], [0.04, i, (i - 3) * -0.07]);
      }
      k.S(k.cyl(4.5, 13, 3, 8), stone, [0, -3, 1], O, [1, 1, 0.45]);
      if (fase) for (let i = 0; i < 5 + fase * 2; i++) k.S(k.rock(0.5 + (i % 3) * 0.25), dark, [(i - 4) * 2.1, 12 + (i * 37 % 5), 0.5]);
      if (fase === 2) { k.horn(arc(0, 12.2, 3.6, 3.6, -0.6, PI + 0.6, 18), 0.32, 0.32, new Color3(1.5, 0.8, 2.2), true); k.S(k.ball(6.2, 8), '#0c0620', [0, 12.2, 0.6], O, [1, 1, 0.2], 0); }
      return true;
    }
    default: return false;
  }
}

/** Onde ficam os marcos: [x, escala]. Objetos altos saem da frente deles (ver props.ts). */
export function landmarkSpots(level: LevelData): [number, number][] {
  if (level.theme === 'vila') return [];
  if (level.boss) return [[level.boss.arena.x + level.boss.arena.w / 2, 1.1]];
  const at: [number, number][] = [];
  for (let x = level.id.endsWith('_2') ? 32 : 24, i = 0; x < level.width - 10; x += 55, i++) at.push([x, i % 2 ? 0.8 : 1]);
  return at;
}

/** Constrói e posiciona o marco da região. No covil há um só, atrás da arena; nas fases, um a cada ~55 m. */
export function buildLandmarks(scene: Scene, level: LevelData, th: ThemeDef, maxLights: number, cast: (m: Mesh) => void = () => {}): { dispose(): void } {
  if (sculpted()) return sculptedLandmarks(scene, level, maxLights, cast);
  const fase = level.boss ? 2 : level.id.endsWith('_2') ? 1 : 0;
  const k = new PartKit(scene, th, new Rand(level.seed ^ 0x3a7));
  if (!buildLandmarkParts(k, level.theme, fase)) return { dispose() { /* vila: a torre já é o marco */ } };
  const mat = litMat('env_mark_mat', scene, maxLights); mat.specularColor = new Color3(0.04, 0.04, 0.04);
  const gmat = unlitMat('env_mark_glow_mat', scene, false);
  const own: { dispose(): void }[] = [mat, gmat];
  const at = landmarkSpots(level);
  const ground = (x: number) => level.solids.reduce((h, s) => (s.kind === 'ground' && s.y === 0 && x >= s.x && x <= s.x + s.w ? s.h : h), 3);
  for (const [list, m, suf] of [[k.solid, mat, 's'], [k.glow, gmat, 'g']] as const) {
    if (!list.length) continue;
    const mesh = Mesh.MergeMeshes([...list], true, true)!;
    mesh.name = `env_mark_${suf}`; mesh.material = m;
    const buf = new Float32Array(at.length * 16);
    at.forEach(([x, s], i) => { buf.set([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, ground(x) - 1.2, 15.5, 1], i * 16); });
    mesh.thinInstanceSetBuffer('matrix', buf, 16, true); mesh.thinInstanceRefreshBoundingInfo(false);
    freezeMesh(mesh); own.push(mesh);
  }
  mat.freeze(); gmat.freeze();
  return { dispose() { for (const o of own.reverse()) o.dispose(); } };
}

/** Marcos esculpidos: [peça, escala, y, balança?] por região; as fases alternam a peça. */
const MARCOS: Partial<Record<ThemeId, [string, number, number][]>> = {
  bosque: [['bosque_arvore', 1.55, -1.3], ['bosque_ruina', 2.1, -1.2]],
  catacumbas: [['cata_arco', 1.15, -1.2]],
  dunas: [['dunas_colosso', 1.25, -1.2], ['dunas_templo', 0.95, -1.2]],
  cidadela: [['cida_torre', 1, -1.2]],
  picos: [['picos_ilha', 1.1, 4.2], ['picos_cristal', 2.4, -1.2]],
};
function sculptedLandmarks(scene: Scene, level: LevelData, maxLights: number, cast: (m: Mesh) => void): { dispose(): void } {
  const lista = MARCOS[level.theme] ?? [], own: { dispose(): void }[] = []; let morto = false;
  const ground = (x: number) => level.solids.reduce((h, s) => (s.kind === 'ground' && s.y === 0 && x >= s.x && x <= s.x + s.w ? s.h : h), 3);
  const at = landmarkSpots(level);
  lista.forEach(([id, k, dy], i) => {
    const meus = at.filter((_, j) => (level.boss ? 0 : j) % lista.length === i); if (!meus.length) return;
    const buf = new Float32Array(meus.length * 16);
    meus.forEach(([x, s], j) => { const e = k * s; buf.set([e, 0, 0, 0, 0, e, 0, 0, 0, 0, e, 0, x, ground(x) + dy, 15.5, 1], j * 16); });
    void loadScenery(scene, id).then((p) => { if (!p || morto) return; const m = placeScenery(p, 'env_mark_' + id, buf, null, maxLights, LIFT[level.theme]); cast(m); own.push(m); });
  });
  return { dispose() { morto = true; for (const o of own) o.dispose(); } };
}
