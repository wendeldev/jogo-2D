// Utilidades compartilhadas do ambiente: ruído, cores, construtor de geometria
// mesclada (um único Mesh por material) e criação de texturas procedurais.
import {
  Color3, Color4, DynamicTexture, Mesh, Scene, StandardMaterial, Texture, VertexBuffer, VertexData, Matrix,
} from '@babylonjs/core';

// ---------------------------------------------------------------- aleatoriedade/ruído

/** PRNG local (mulberry32) — determinístico por fase, independente do PRNG da simulação. */
export class Rand {
  private s: number;
  constructor(seed: number) { this.s = (seed >>> 0) || 0x1234567; }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number { return a + (b - a) * this.next(); }
  int(a: number, b: number): number { return Math.floor(this.range(a, b + 1)); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
}

function hash1(i: number, seed: number): number {
  let h = Math.imul(i ^ seed, 0x27d4eb2d);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
  return ((h >>> 0) % 100000) / 100000;
}
/** Ruído de valor 1D suave em [0,1]. */
export function noise1(x: number, seed: number): number {
  const i = Math.floor(x); const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i, seed) * (1 - u) + hash1(i + 1, seed) * u;
}
/** fBm 1D em [0,1]. */
export function fbm1(x: number, seed: number, oct = 4): number {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let o = 0; o < oct; o++) { s += a * noise1(x * f, seed + o * 131); n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
/** Ruído "serrilhado" (montanhas com cristas). */
export function ridge1(x: number, seed: number, oct = 4): number {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let o = 0; o < oct; o++) { const v = 1 - Math.abs(noise1(x * f, seed + o * 71) * 2 - 1); s += a * v * v; n += a; a *= 0.5; f *= 2.1; }
  return s / n;
}

// ---------------------------------------------------------------- cores

export function hex(h: string): Color3 { return Color3.FromHexString(h.length === 7 ? h : '#ff00ff'); }
export function mix(a: Color3, b: Color3, t: number): Color3 { return Color3.Lerp(a, b, Math.max(0, Math.min(1, t))); }
export function c4(c: Color3, a = 1): Color4 { return new Color4(c.r, c.g, c.b, a); }
export function shade(c: Color3, k: number): Color3 { return new Color3(c.r * k, c.g * k, c.b * k); }
export function css(c: Color3, a = 1): string {
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

// ---------------------------------------------------------------- geometria mesclada

type V3 = [number, number, number];

/**
 * Acumula quads/tiras em arrays e gera UM Mesh no fim. É equivalente a um
 * Mesh.MergeMeshes de muitos blocos, porém sem criar meshes intermediárias.
 * Convenção de enrolamento: vértices (BL, BR, TR, TL) vistos do lado para onde a normal aponta.
 */
export class Geo {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; i: number[] = [];
  get count(): number { return this.p.length / 3; }

  vert(p: V3, n: V3, uv: [number, number], col: Color3 | Color4): number {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]);
    this.c.push(col.r, col.g, col.b, col instanceof Color4 ? col.a : 1);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number): void { this.i.push(a, b, c); }

  /** Quad plano. uvs/cols na ordem BL, BR, TR, TL. */
  quad(bl: V3, br: V3, tr: V3, tl: V3, n: V3, uvs: [number, number][], cols: (Color3 | Color4)[]): void {
    const a = this.vert(bl, n, uvs[0], cols[0]);
    const b = this.vert(br, n, uvs[1], cols[1]);
    const c = this.vert(tr, n, uvs[2], cols[2]);
    const d = this.vert(tl, n, uvs[3], cols[3]);
    this.tri(a, b, c); this.tri(a, c, d);
  }

  /**
   * Caixa alinhada aos eixos com UV em coordenadas de mundo (tiling contínuo entre blocos).
   * faces: quais faces gerar. colTop/colBot: cor dos vértices de cima/baixo (oclusão fake).
   */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, uvScale: number,
    colTop: Color3 | Color4, colBot: Color3 | Color4,
    faces: { front?: boolean; top?: boolean; left?: boolean; right?: boolean; back?: boolean; bottom?: boolean } = { front: true, top: true, left: true, right: true }): void {
    const s = 1 / uvScale;
    if (faces.front) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1],
      [[x0 * s, y0 * s], [x1 * s, y0 * s], [x1 * s, y1 * s], [x0 * s, y1 * s]], [colBot, colBot, colTop, colTop]);
    if (faces.back) this.quad([x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [0, 0, 1],
      [[x1 * s, y0 * s], [x0 * s, y0 * s], [x0 * s, y1 * s], [x1 * s, y1 * s]], [colBot, colBot, colTop, colTop]);
    if (faces.top) this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0],
      [[x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]], [colTop, colTop, colTop, colTop]);
    if (faces.bottom) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0], [0, -1, 0],
      [[x0 * s, z1 * s], [x1 * s, z1 * s], [x1 * s, z0 * s], [x0 * s, z0 * s]], [colBot, colBot, colBot, colBot]);
    if (faces.left) this.quad([x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [-1, 0, 0],
      [[z1 * s, y0 * s], [z0 * s, y0 * s], [z0 * s, y1 * s], [z1 * s, y1 * s]], [colBot, colBot, colTop, colTop]);
    if (faces.right) this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0],
      [[z0 * s, y0 * s], [z1 * s, y0 * s], [z1 * s, y1 * s], [z0 * s, y1 * s]], [colBot, colBot, colTop, colTop]);
  }

  /** Adiciona a geometria de um mesh (já com cores) transformada por uma matriz. */
  addMesh(m: Mesh, mat: Matrix, tint: Color3): void {
    const pos = m.getVerticesData(VertexBuffer.PositionKind) ?? [];
    const nor = m.getVerticesData(VertexBuffer.NormalKind) ?? [];
    const uv = m.getVerticesData(VertexBuffer.UVKind);
    const col = m.getVerticesData(VertexBuffer.ColorKind);
    const ind = m.getIndices() ?? [];
    const base = this.count;
    for (let k = 0; k < pos.length / 3; k++) {
      const v = VectorT.transform(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], mat, 1);
      const nn = VectorT.transform(nor[k * 3] ?? 0, nor[k * 3 + 1] ?? 1, nor[k * 3 + 2] ?? 0, mat, 0);
      const l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
      this.p.push(v[0], v[1], v[2]); this.n.push(nn[0] / l, nn[1] / l, nn[2] / l);
      this.uv.push(uv ? uv[k * 2] : 0, uv ? uv[k * 2 + 1] : 0);
      if (col) this.c.push(col[k * 4] * tint.r, col[k * 4 + 1] * tint.g, col[k * 4 + 2] * tint.b, col[k * 4 + 3]);
      else this.c.push(tint.r, tint.g, tint.b, 1);
    }
    for (let k = 0; k < ind.length; k++) this.i.push(ind[k] + base);
  }

  build(name: string, scene: Scene): Mesh {
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = this.p; vd.normals = this.n; vd.uvs = this.uv; vd.colors = this.c; vd.indices = this.i;
    vd.applyToMesh(m, false);
    m.isPickable = false;
    return m;
  }
}

/** Transformação de ponto/vetor por matriz (sem alocar Vector3). */
const VectorT = {
  transform(x: number, y: number, z: number, m: Matrix, w: number): [number, number, number] {
    const a = m.m;
    return [
      x * a[0] + y * a[4] + z * a[8] + w * a[12],
      x * a[1] + y * a[5] + z * a[9] + w * a[13],
      x * a[2] + y * a[6] + z * a[10] + w * a[14],
    ];
  },
};

/** Pinta todos os vértices de um mesh (MeshBuilder) com uma cor (para mesclar depois). */
export function paint(m: Mesh, col: Color3, jitter = 0, rnd?: Rand): Mesh {
  const n = m.getTotalVertices();
  const arr = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    const j = jitter && rnd ? 1 + (rnd.next() - 0.5) * jitter : 1;
    arr[k * 4] = col.r * j; arr[k * 4 + 1] = col.g * j; arr[k * 4 + 2] = col.b * j; arr[k * 4 + 3] = 1;
  }
  m.setVerticesData(VertexBuffer.ColorKind, arr);
  return m;
}

// ---------------------------------------------------------------- texturas procedurais

export type Ctx = CanvasRenderingContext2D;

/** Cria uma DynamicTexture desenhada por `draw`. wrap = repetir (tiling). */
export function canvasTex(name: string, scene: Scene, w: number, h: number, draw: (g: Ctx, w: number, h: number) => void, opts: { wrap?: boolean; mip?: boolean; alpha?: boolean } = {}): DynamicTexture {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, opts.mip ?? true, Texture.TRILINEAR_SAMPLINGMODE);
  const g = t.getContext() as unknown as Ctx;
  g.clearRect(0, 0, w, h);
  draw(g, w, h);
  t.update(false);
  t.hasAlpha = !!opts.alpha;
  const wrap = opts.wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  t.wrapU = wrap; t.wrapV = wrap;
  return t;
}

/** Desenha "pontos" de ruído em toda a textura de forma repetível (tile sem costura). */
export function speckle(g: Ctx, w: number, h: number, rnd: Rand, count: number, colors: string[], rMin: number, rMax: number, alpha = 1): void {
  for (let k = 0; k < count; k++) {
    const x = rnd.next() * w, y = rnd.next() * h, r = rnd.range(rMin, rMax);
    g.globalAlpha = alpha * rnd.range(0.4, 1);
    g.fillStyle = rnd.pick(colors);
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      if (x + ox + r < 0 || x + ox - r > w || y + oy + r < 0 || y + oy - r > h) continue;
      g.beginPath(); g.ellipse(x + ox, y + oy, r, r * rnd.range(0.5, 1), 0, 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;
}

/** Textura radial suave branca (partículas, brilhos). */
export function softDot(name: string, scene: Scene, size = 64, hard = 0.0): DynamicTexture {
  return canvasTex(name, scene, size, size, (g, w) => {
    const r = w / 2;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(Math.max(0.05, hard), 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.25)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  }, { alpha: true, mip: true });
}

/** Material não iluminado que mostra só cores de vértice/instância (silhuetas de fundo). */
export function unlitMat(name: string, scene: Scene, fog = false): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.disableLighting = true;
  m.emissiveColor = Color3.White();
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.fogEnabled = fog;
  return m;
}

/** Material iluminado simples, com cores de vértice. */
export function litMat(name: string, scene: Scene, maxLights: number): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.White();
  m.specularColor = new Color3(0.04, 0.04, 0.04);
  m.maxSimultaneousLights = maxLights;
  return m;
}

export function freezeMesh(m: Mesh): void {
  m.isPickable = false;
  m.freezeWorldMatrix();
  m.doNotSyncBoundingInfo = true;
}
