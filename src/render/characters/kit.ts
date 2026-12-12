// Kit de construção procedural para personagens e monstros.
// - Cache de materiais compartilhados por cor (um material por combinação cor/brilho/alfa por cena).
// - Atalhos para criar primitivas low-poly já parentadas, com material e sem "picking".
// - Funções de amortecimento usadas nas animações procedurais.
import {
  Color3,
  Matrix,
  Mesh,
  Quaternion,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexData,
} from '@babylonjs/core';
import type { AbstractMesh, Scene } from '@babylonjs/core';

// ---------------------------------------------------------------- cores

const colorCache = new Map<string, Color3>();
/** Converte '#rrggbb' para Color3 (com cache; não altere o objeto retornado). */
export function col(hex: string): Color3 {
  let c = colorCache.get(hex);
  if (!c) {
    try {
      c = Color3.FromHexString(hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex);
    } catch {
      c = new Color3(1, 0, 1);
    }
    colorCache.set(hex, c);
  }
  return c;
}

/** Clareia (f>0) ou escurece (f<0) uma cor hex, devolvendo hex. */
export function shade(hex: string, f: number): string {
  const c = col(hex);
  const m = (v: number) => (f >= 0 ? v + (1 - v) * f : v * (1 + f));
  return new Color3(m(c.r), m(c.g), m(c.b)).toHexString();
}

/** Mistura duas cores hex. */
export function mix(a: string, b: string, t: number): string {
  return Color3.Lerp(col(a), col(b), t).toHexString();
}

// ---------------------------------------------------------------- materiais

export interface MatOpts {
  /** cor do brilho próprio (glow). Sem glow = emissive leve da própria cor (look "toon"). */
  glow?: string;
  /** intensidade do glow 0..1 (padrão 0.85) */
  glowAmt?: number;
  /** transparência 0..1 */
  alpha?: number;
}

const matCache = new WeakMap<Scene, Map<string, StandardMaterial>>();

/**
 * Material compartilhado (cache por cena). StandardMaterial com especular quase nulo e leve
 * emissive para um aspecto chapado/"toon". NÃO modifique o material retornado: ele é compartilhado.
 */
export function sharedMat(scene: Scene, hex: string, o: MatOpts = {}): StandardMaterial {
  let byScene = matCache.get(scene);
  if (!byScene) {
    byScene = new Map();
    matCache.set(scene, byScene);
  }
  const alpha = o.alpha ?? 1;
  const key = `${hex}|${o.glow ?? ''}|${o.glowAmt ?? ''}|${alpha.toFixed(2)}`;
  let m = byScene.get(key);
  if (m && !m.getScene()) m = undefined; // cena descartada
  if (!m) {
    m = new StandardMaterial(`kmat_${key}`, scene);
    const c = col(hex);
    m.diffuseColor = c.clone();
    m.specularColor = new Color3(0.06, 0.06, 0.06);
    m.specularPower = 16;
    if (o.glow) {
      m.emissiveColor = col(o.glow).scale(o.glowAmt ?? 0.85);
    } else {
      m.emissiveColor = c.scale(0.16);
    }
    m.alpha = alpha;
    if (alpha < 1) m.backFaceCulling = false;
    byScene.set(key, m);
  }
  return m;
}

/** Material próprio (não compartilhado) para partes cujo brilho é animado (olhos, aura, mão). */
export function ownMat(scene: Scene, name: string, hex: string, glow = 0.8, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  const c = col(hex);
  m.diffuseColor = c.clone();
  m.specularColor = new Color3(0, 0, 0);
  m.emissiveColor = c.scale(glow);
  m.alpha = alpha;
  if (alpha < 1) m.backFaceCulling = false;
  return m;
}

// ---------------------------------------------------------------- construtor de primitivas

type V3 = [number, number, number];

export interface PartOpts {
  pos?: V3;
  rot?: V3;
  scale?: V3;
  glow?: string;
  glowAmt?: number;
  alpha?: number;
  /** material explícito (sobrepõe cor/glow) */
  mat?: StandardMaterial;
  /** subdivisões (cilindro/toro/tubo) */
  tess?: number;
  /** segmentos (esfera) */
  seg?: number;
  /** fatia da esfera 0..1 (cúpulas) */
  slice?: number;
  /** raio variável ao longo do tubo */
  radiusFn?: (i: number, d: number) => number;
}

/**
 * Fábrica de peças de um personagem: registra todas as malhas criadas para meshes()/dispose().
 */
export class Kit {
  readonly meshes: AbstractMesh[] = [];
  readonly nodes: TransformNode[] = [];
  private n = 0;
  constructor(readonly scene: Scene, readonly prefix: string) {}

  node(parent: TransformNode | null, name: string, pos?: V3, rot?: V3): TransformNode {
    const t = new TransformNode(`${this.prefix}_${name}`, this.scene);
    if (parent) t.parent = parent;
    if (pos) t.position.set(pos[0], pos[1], pos[2]);
    if (rot) t.rotation.set(rot[0], rot[1], rot[2]);
    this.nodes.push(t);
    return t;
  }

  private finish(m: Mesh, parent: TransformNode | null, hex: string, o: PartOpts): Mesh {
    if (parent) m.parent = parent;
    if (o.pos) m.position.set(o.pos[0], o.pos[1], o.pos[2]);
    if (o.rot) m.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
    if (o.scale) m.scaling.set(o.scale[0], o.scale[1], o.scale[2]);
    m.material = o.mat ?? sharedMat(this.scene, hex, { glow: o.glow, glowAmt: o.glowAmt, alpha: o.alpha });
    m.isPickable = false;
    m.doNotSyncBoundingInfo = true;
    this.meshes.push(m);
    return m;
  }

  private id(k: string): string {
    return `${this.prefix}_${k}${this.n++}`;
  }

  box(parent: TransformNode | null, w: number, h: number, d: number, hex: string, o: PartOpts = {}): Mesh {
    const m = MeshBuilder.CreateBox(this.id('b'), { width: w, height: h, depth: d }, this.scene);
    return this.finish(m, parent, hex, o);
  }

  /** Cilindro/cone ao longo do eixo Y, centrado. */
  cyl(parent: TransformNode | null, h: number, dTop: number, dBot: number, hex: string, o: PartOpts = {}): Mesh {
    const m = MeshBuilder.CreateCylinder(
      this.id('c'),
      { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: o.tess ?? 7 },
      this.scene,
    );
    return this.finish(m, parent, hex, o);
  }

  /** Membro: cilindro pendurado para baixo a partir da origem do nó (pivô no topo). */
  limb(parent: TransformNode, len: number, dTop: number, dBot: number, hex: string, o: PartOpts = {}): Mesh {
    const p = o.pos ?? [0, 0, 0];
    return this.cyl(parent, len, dTop, dBot, hex, { ...o, pos: [p[0], p[1] - len / 2, p[2]] });
  }

  sph(parent: TransformNode | null, d: number, hex: string, o: PartOpts = {}): Mesh {
    const m = MeshBuilder.CreateSphere(this.id('s'), { diameter: d, segments: o.seg ?? 5, slice: o.slice }, this.scene);
    return this.finish(m, parent, hex, o);
  }

  /** Poliedro (0 tetra, 1 octa, 2 dodeca, 3 icosa...) — ótimo para cristais e pedras. */
  poly(parent: TransformNode | null, type: number, size: number, hex: string, o: PartOpts = {}): Mesh {
    const m = MeshBuilder.CreatePolyhedron(this.id('p'), { type, size }, this.scene);
    return this.finish(m, parent, hex, o);
  }

  torus(parent: TransformNode | null, d: number, thick: number, hex: string, o: PartOpts = {}): Mesh {
    const m = MeshBuilder.CreateTorus(this.id('t'), { diameter: d, thickness: thick, tessellation: o.tess ?? 12 }, this.scene);
    return this.finish(m, parent, hex, o);
  }

  /** Tubo ao longo de um caminho (arcos, chifres, caudas). */
  tube(parent: TransformNode | null, path: Vector3[], radius: number, hex: string, o: PartOpts = {}): Mesh {
    const m = MeshBuilder.CreateTube(
      this.id('u'),
      { path, radius, tessellation: o.tess ?? 5, radiusFunction: o.radiusFn, cap: Mesh.CAP_ALL },
      this.scene,
    );
    return this.finish(m, parent, hex, o);
  }

  /** Placa fina com dupla face (asas, capas). */
  plane(parent: TransformNode | null, w: number, h: number, hex: string, o: PartOpts = {}): Mesh {
    const m = MeshBuilder.CreatePlane(this.id('q'), { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
    return this.finish(m, parent, hex, o);
  }

  /**
   * Reduz draw calls: funde malhas estáticas que compartilham o mesmo pai e o mesmo material.
   * Malhas marcadas com metadata 'dyn' (animadas individualmente/alternadas) são preservadas.
   * Retorna a nova lista (as malhas fundidas substituem as originais em this.meshes).
   */
  optimize(list: AbstractMesh[]): AbstractMesh[] {
    const groups = new Map<string, Mesh[]>();
    const out: AbstractMesh[] = [];
    for (const m of list) {
      if (!(m instanceof Mesh) || m.metadata === 'dyn' || !m.parent || !m.material || m.isDisposed()) {
        out.push(m);
        continue;
      }
      const key = `${m.parent.uniqueId}|${m.material.uniqueId}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      g.push(m);
    }
    for (const g of groups.values()) {
      if (g.length < 2) {
        out.push(g[0]);
        continue;
      }
      const vds = g.map((m) => {
        // assa apenas a transformação LOCAL (o pai continua animando o grupo)
        const q = m.rotationQuaternion ?? Quaternion.FromEulerAngles(m.rotation.x, m.rotation.y, m.rotation.z);
        m.bakeTransformIntoVertices(Matrix.Compose(m.scaling, q, m.position));
        return VertexData.ExtractFromMesh(m, true, true);
      });
      const vd = vds[0].merge(vds.slice(1), true, false, false, true);
      const nm = new Mesh(this.id('m'), this.scene);
      vd.applyToMesh(nm, false);
      nm.parent = g[0].parent;
      nm.material = g[0].material;
      nm.isPickable = false;
      nm.doNotSyncBoundingInfo = true;
      for (const m of g) this.remove(m);
      this.meshes.push(nm);
      out.push(nm);
    }
    return out;
  }

  /** Remove uma malha deste kit (usado na troca de equipamentos). */
  remove(m: AbstractMesh): void {
    const i = this.meshes.indexOf(m);
    if (i >= 0) this.meshes.splice(i, 1);
    m.dispose(false, false); // não descarta o material compartilhado
  }

  dispose(): void {
    for (const m of this.meshes) m.dispose(false, false);
    this.meshes.length = 0;
    for (const t of this.nodes) t.dispose();
    this.nodes.length = 0;
  }
}

/** Marca uma malha como dinâmica (não será fundida por Kit.optimize). */
export function dyn<T extends AbstractMesh>(m: T): T {
  m.metadata = 'dyn';
  return m;
}

/** Arco de pontos (para tubos) no plano YZ: de ângulo a0 a a1, raio r. */
export function arcPath(r: number, a0: number, a1: number, n: number, cx = 0, cy = 0, cz = 0): Vector3[] {
  const pts: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push(new Vector3(cx, cy + Math.sin(a) * r, cz + Math.cos(a) * r));
  }
  return pts;
}

// ---------------------------------------------------------------- matemática de animação

export const PI = Math.PI;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
/** Fator de amortecimento exponencial independente de FPS. */
export const dampK = (k: number, dt: number) => 1 - Math.exp(-k * dt);
/** Mapeia t de [a,b] para [0,1] com saturação. */
export const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
/** Easing de saída (rápido no início) — bom para impacto. */
export const easeOut = (t: number) => 1 - (1 - clamp(t, 0, 1)) ** 3;

/** Orienta uma malha cilíndrica (eixo Y) entre dois pontos no espaço do pai. */
export function stretchBetween(m: AbstractMesh, a: Vector3, b: Vector3): void {
  const d = b.subtract(a);
  const len = d.length() || 1e-4;
  m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  m.scaling.y = len;
  // rotação que leva +Y até d (ângulos de Euler YXZ do Babylon)
  const yaw = Math.atan2(d.x, d.z);
  const pitch = Math.acos(clamp(d.y / len, -1, 1));
  m.rotation.set(pitch, yaw, 0);
}
