// Texturas procedurais dos efeitos visuais (nenhuma imagem externa).
// Todas são criadas UMA vez por sistema de efeitos e compartilhadas por todos os
// slots do pool. Desenhos em branco/escala de cinza: a cor final vem do material
// (emissiveColor * textura) ou da cor do sprite.
import { DynamicTexture, Texture } from '@babylonjs/core';
import type { Scene } from '@babylonjs/core';

type Ctx = CanvasRenderingContext2D;

/** Gerador pseudoaleatório determinístico (texturas iguais em toda execução). */
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function make(scene: Scene, name: string, w: number, h: number, draw: (c: Ctx, w: number, h: number) => void, invertY = true): DynamicTexture {
  const t = new DynamicTexture('fx_' + name, { width: w, height: h }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const c = t.getContext() as unknown as Ctx;
  c.clearRect(0, 0, w, h);
  draw(c, w, h);
  t.hasAlpha = true;
  t.wrapU = Texture.CLAMP_ADDRESSMODE;
  t.wrapV = Texture.CLAMP_ADDRESSMODE;
  t.update(invertY, false);
  return t;
}

// ------------------------------------------------------------ primitivas de desenho

function radial(c: Ctx, cx: number, cy: number, r: number, stops: Array<[number, string]>): void {
  const g = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, s] of stops) g.addColorStop(o, s);
  c.fillStyle = g;
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fill();
}

function glow(c: Ctx, cx: number, cy: number, r: number, power = 1): void {
  radial(c, cx, cy, r, [
    [0, `rgba(255,255,255,${power})`],
    [0.2, `rgba(255,255,255,${0.75 * power})`],
    [0.5, `rgba(255,255,255,${0.25 * power})`],
    [1, 'rgba(255,255,255,0)'],
  ]);
}

function star(c: Ctx, cx: number, cy: number, points: number, rOut: number, rIn: number, rot = -Math.PI / 2): void {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = rot + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}

function ring(c: Ctx, cx: number, cy: number, r: number, width: number, alpha = 1): void {
  const g = c.createRadialGradient(cx, cy, Math.max(0, r - width), cx, cy, r + width);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(cx, cy, r + width, 0, Math.PI * 2);
  c.arc(cx, cy, Math.max(0, r - width), 0, Math.PI * 2, true);
  c.fill();
}

// ------------------------------------------------------------ atlas de sprites (partículas)

/** Células do atlas de partículas (8 colunas x 2 linhas, 64 px cada). */
export const CELL = {
  GLOW: 0, SPARK: 1, STAR: 2, SMOKE: 3, RING: 4, BUBBLE: 5, SHARD: 6, DOT: 7,
  FLAME: 8, CHIP: 9, RUNE: 10, SKULL: 11, LEAF: 12, COIN: 13, PLUS: 14, SAND: 15,
} as const;
export const ATLAS_CELL = 64;

function drawAtlas(c: Ctx): void {
  const S = ATLAS_CELL;
  const rnd = mulberry(7);
  const cell = (i: number, fn: (cx: number, cy: number) => void): void => {
    const x = (i % 8) * S;
    const y = Math.floor(i / 8) * S;
    c.save();
    c.beginPath();
    c.rect(x, y, S, S);
    c.clip();
    fn(x + S / 2, y + S / 2);
    c.restore();
  };
  // GLOW: brilho radial suave
  cell(CELL.GLOW, (cx, cy) => glow(c, cx, cy, S / 2 - 1));
  // SPARK: risco alongado horizontal
  cell(CELL.SPARK, (cx, cy) => {
    c.save();
    c.translate(cx, cy);
    c.scale(1, 0.3);
    glow(c, 0, 0, S / 2 - 1, 1);
    radial(c, 0, 0, S / 4, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    c.restore();
  });
  // STAR: estrela de 4 pontas com halo
  cell(CELL.STAR, (cx, cy) => {
    glow(c, cx, cy, S / 4, 0.7);
    c.fillStyle = '#fff';
    star(c, cx, cy, 4, S / 2 - 2, S / 14, 0);
    c.fill();
  });
  // SMOKE: nuvem irregular
  cell(CELL.SMOKE, (cx, cy) => {
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * S * 0.16;
      radial(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, S * (0.2 + rnd() * 0.12), [
        [0, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(235,235,235,0.3)'], [1, 'rgba(220,220,220,0)'],
      ]);
    }
  });
  // RING: anel fino
  cell(CELL.RING, (cx, cy) => ring(c, cx, cy, S * 0.36, S * 0.07));
  // BUBBLE: bolha com reflexo
  cell(CELL.BUBBLE, (cx, cy) => {
    radial(c, cx, cy, S * 0.42, [[0, 'rgba(255,255,255,0.1)'], [0.75, 'rgba(255,255,255,0.35)'], [0.92, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,255,255,0)']]);
    radial(c, cx - S * 0.13, cy - S * 0.13, S * 0.1, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
  });
  // SHARD: estilhaço de cristal
  cell(CELL.SHARD, (cx, cy) => {
    c.beginPath();
    c.moveTo(cx, cy - S * 0.46);
    c.lineTo(cx + S * 0.18, cy - S * 0.05);
    c.lineTo(cx + S * 0.06, cy + S * 0.44);
    c.lineTo(cx - S * 0.16, cy + S * 0.1);
    c.closePath();
    const g = c.createLinearGradient(cx - S * 0.2, cy, cx + S * 0.2, cy);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0.7)');
    c.fillStyle = g;
    c.fill();
  });
  // DOT: ponto de borda firme
  cell(CELL.DOT, (cx, cy) => radial(c, cx, cy, S * 0.3, [[0, 'rgba(255,255,255,1)'], [0.6, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]));
  // FLAME: lágrima de fogo apontando para cima (canvas y para baixo)
  cell(CELL.FLAME, (cx, cy) => {
    c.save();
    c.translate(cx, cy + S * 0.12);
    c.scale(1, 1.6);
    glow(c, 0, 0, S * 0.26, 1);
    c.restore();
    c.beginPath();
    c.moveTo(cx, cy - S * 0.46);
    c.quadraticCurveTo(cx + S * 0.3, cy + S * 0.05, cx, cy + S * 0.36);
    c.quadraticCurveTo(cx - S * 0.3, cy + S * 0.05, cx, cy - S * 0.46);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fill();
  });
  // CHIP: detrito poligonal sólido com sombreamento
  cell(CELL.CHIP, (cx, cy) => {
    c.beginPath();
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.4;
      const r = S * (0.24 + rnd() * 0.16);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    const g = c.createLinearGradient(cx - S * 0.3, cy - S * 0.3, cx + S * 0.3, cy + S * 0.3);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#8a8a8a');
    c.fillStyle = g;
    c.fill();
  });
  // RUNE: glifo arcano
  cell(CELL.RUNE, (cx, cy) => {
    c.strokeStyle = '#fff';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.shadowColor = '#fff';
    c.shadowBlur = 6;
    c.beginPath();
    c.moveTo(cx - 10, cy - 18); c.lineTo(cx + 10, cy - 18); c.lineTo(cx - 6, cy + 2);
    c.lineTo(cx + 10, cy + 18); c.moveTo(cx, cy - 18); c.lineTo(cx, cy + 20);
    c.stroke();
  });
  // SKULL: caveira estilizada (maldição)
  cell(CELL.SKULL, (cx, cy) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(cx, cy - 4, S * 0.3, 0, Math.PI * 2);
    c.fill();
    c.fillRect(cx - S * 0.17, cy + 6, S * 0.34, S * 0.2);
    c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.arc(cx - 8, cy - 3, 6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(cx + 8, cy - 3, 6, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.moveTo(cx, cy + 4); c.lineTo(cx - 3, cy + 10); c.lineTo(cx + 3, cy + 10); c.fill();
    for (let i = -1; i <= 1; i++) c.fillRect(cx + i * 6 - 1, cy + 12, 2, 8);
    c.globalCompositeOperation = 'source-over';
  });
  // LEAF: folha
  cell(CELL.LEAF, (cx, cy) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(cx, cy - S * 0.4);
    c.quadraticCurveTo(cx + S * 0.3, cy, cx, cy + S * 0.4);
    c.quadraticCurveTo(cx - S * 0.3, cy, cx, cy - S * 0.4);
    c.fill();
    c.strokeStyle = 'rgba(120,120,120,0.8)';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(cx, cy - S * 0.36); c.lineTo(cx, cy + S * 0.38); c.stroke();
  });
  // COIN: moeda
  cell(CELL.COIN, (cx, cy) => {
    radial(c, cx, cy, S * 0.34, [[0, '#ffffff'], [0.7, '#e0e0e0'], [0.85, '#9a9a9a'], [1, 'rgba(255,255,255,0)']]);
    c.strokeStyle = 'rgba(140,140,140,0.9)';
    c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, S * 0.2, 0, Math.PI * 2); c.stroke();
  });
  // PLUS: cruz de cura
  cell(CELL.PLUS, (cx, cy) => {
    glow(c, cx, cy, S * 0.45, 0.5);
    c.fillStyle = '#fff';
    c.fillRect(cx - 5, cy - 18, 10, 36);
    c.fillRect(cx - 18, cy - 5, 36, 10);
  });
  // SAND: grãos espalhados
  cell(CELL.SAND, (cx, cy) => {
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() * S * 0.36;
      radial(c, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 3 + rnd() * 3, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    }
  });
}

// ------------------------------------------------------------ texturas dos quads

export interface FxTextures {
  atlas: DynamicTexture;
  glow: DynamicTexture;
  ring: DynamicTexture;
  shock: DynamicTexture;
  crescent: DynamicTexture;
  column: DynamicTexture;
  beam: DynamicTexture;
  circle: DynamicTexture;
  bolts: DynamicTexture[];
  hbolt: DynamicTexture;
  sword: DynamicTexture;
  arrow: DynamicTexture;
  dagger: DynamicTexture;
  ghost: DynamicTexture;
  bone: DynamicTexture;
  star5: DynamicTexture;
  spike: DynamicTexture;
  ice: DynamicTexture;
  flame: DynamicTexture;
  telegraph: DynamicTexture;
  vortex: DynamicTexture;
  rays: DynamicTexture;
  crack: DynamicTexture;
  disc: DynamicTexture;
  all(): DynamicTexture[];
}

function drawBolt(c: Ctx, w: number, h: number, seed: number): void {
  const rnd = mulberry(seed);
  const pts: Array<[number, number]> = [];
  const segs = 14;
  let x = w / 2;
  for (let i = 0; i <= segs; i++) {
    const y = (i / segs) * h;
    pts.push([x, y]);
    x = w / 2 + (rnd() - 0.5) * w * 0.55;
  }
  pts[pts.length - 1] = [w / 2, h];
  const path = (lw: number, col: string, blur: number, list: Array<[number, number]>): void => {
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.shadowColor = '#fff';
    c.shadowBlur = blur;
    c.beginPath();
    list.forEach(([px, py], i) => (i === 0 ? c.moveTo(px, py) : c.lineTo(px, py)));
    c.stroke();
  };
  path(10, 'rgba(255,255,255,0.35)', 18, pts);
  path(3.5, '#ffffff', 8, pts);
  // ramificações
  for (let b = 0; b < 3; b++) {
    const i0 = 2 + Math.floor(rnd() * (segs - 5));
    const br: Array<[number, number]> = [pts[i0]];
    let [bx, by] = pts[i0];
    const side = rnd() < 0.5 ? -1 : 1;
    for (let k = 0; k < 4; k++) {
      bx += side * rnd() * w * 0.14;
      by += h / segs;
      br.push([Math.max(4, Math.min(w - 4, bx)), by]);
    }
    path(2, 'rgba(255,255,255,0.8)', 6, br);
  }
  c.shadowBlur = 0;
}

export function createTextures(scene: Scene): FxTextures {
  const list: DynamicTexture[] = [];
  const mk = (name: string, w: number, h: number, draw: (c: Ctx, w: number, h: number) => void, invertY = true): DynamicTexture => {
    const t = make(scene, name, w, h, draw, invertY);
    list.push(t);
    return t;
  };

  // Atlas de sprites: SpriteManager espera a imagem sem inversão em Y.
  const atlas = mk('atlas', ATLAS_CELL * 8, ATLAS_CELL * 2, (c) => drawAtlas(c), false);

  const glowT = mk('glow', 128, 128, (c, w) => glow(c, w / 2, w / 2, w / 2 - 1));

  const ringT = mk('ring', 256, 256, (c, w) => ring(c, w / 2, w / 2, w * 0.42, w * 0.05));

  // Onda de choque: borda forte com preenchimento que some para dentro.
  const shock = mk('shock', 256, 256, (c, w) => {
    radial(c, w / 2, w / 2, w * 0.48, [
      [0, 'rgba(255,255,255,0)'], [0.55, 'rgba(255,255,255,0.05)'], [0.82, 'rgba(255,255,255,0.45)'],
      [0.92, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)'],
    ]);
  });

  // Meia-lua de corte: a curva externa fica voltada para +x (direita).
  const crescent = mk('crescent', 256, 256, (c, w) => {
    const cx = w / 2;
    const cy = w / 2;
    const R = w * 0.46;
    c.save();
    // corpo da meia-lua com gradiente nas pontas
    const g = c.createLinearGradient(0, 0, 0, w);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2);
    c.arc(cx - R * 0.24, cy, R * 0.97, Math.PI / 2 - 0.02, -Math.PI / 2 + 0.02, true);
    c.closePath();
    c.fill();
    // brilho na borda externa
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.shadowColor = '#fff';
    c.shadowBlur = 10;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy, R - 2, -Math.PI / 2 + 0.35, Math.PI / 2 - 0.35);
    c.stroke();
    c.restore();
  });

  // Coluna de luz vertical: centro brilhante, some no topo e na base.
  const column = mk('column', 64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-in';
    const v = c.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.35, 'rgba(0,0,0,0.8)');
    v.addColorStop(0.9, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0.2)');
    c.fillStyle = v;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
  });

  // Feixe horizontal.
  const beam = mk('beam', 256, 64, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.3)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-in';
    const v = c.createLinearGradient(0, 0, w, 0);
    v.addColorStop(0, 'rgba(0,0,0,0.6)');
    v.addColorStop(0.04, 'rgba(0,0,0,1)');
    v.addColorStop(0.9, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = v;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
  });

  // Círculo mágico: anéis, hexagrama e marcas rúnicas.
  const circle = mk('circle', 256, 256, (c, w) => {
    const cx = w / 2;
    const rnd = mulberry(31);
    c.strokeStyle = '#fff';
    c.shadowColor = '#fff';
    c.shadowBlur = 6;
    c.lineWidth = 4;
    c.beginPath(); c.arc(cx, cx, w * 0.46, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cx, w * 0.38, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(cx, cx, w * 0.2, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 2.5;
    star(c, cx, cx, 6, w * 0.38, w * 0.22);
    c.stroke();
    for (let i = 0; i < 2; i++) {
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 + i * Math.PI + (k * Math.PI * 2) / 3;
        const x = cx + Math.cos(a) * w * 0.38;
        const y = cx + Math.sin(a) * w * 0.38;
        if (k === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.stroke();
    }
    // runas no anel externo
    c.lineWidth = 2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      c.save();
      c.translate(cx + Math.cos(a) * w * 0.42, cx + Math.sin(a) * w * 0.42);
      c.rotate(a + Math.PI / 2);
      c.beginPath();
      c.moveTo(-4, -5); c.lineTo(rnd() * 8 - 4, 0); c.lineTo(4, 5);
      if (rnd() < 0.5) { c.moveTo(-4, 5); c.lineTo(4, -5); }
      c.stroke();
      c.restore();
    }
    radial(c, cx, cx, w * 0.2, [[0, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
  });

  // Raios verticais (4 variantes para piscar).
  const bolts = [11, 23, 47, 91].map((s, i) => mk('bolt' + i, 128, 512, (c, w, h) => drawBolt(c, w, h, s)));
  // Raio horizontal (usado em descargas laterais).
  const hbolt = mk('hbolt', 512, 128, (c, w, h) => {
    c.translate(w, 0);
    c.rotate(Math.PI / 2);
    drawBolt(c, h, w, 77);
  });

  // Espada de luz apontando para baixo.
  const sword = mk('sword', 128, 512, (c, w, h) => {
    const cx = w / 2;
    c.save();
    c.shadowColor = '#fff';
    c.shadowBlur = 24;
    c.fillStyle = 'rgba(255,255,255,0.95)';
    // lâmina
    c.beginPath();
    c.moveTo(cx - 18, h * 0.2);
    c.lineTo(cx + 18, h * 0.2);
    c.lineTo(cx + 14, h * 0.9);
    c.lineTo(cx, h - 6);
    c.lineTo(cx - 14, h * 0.9);
    c.closePath();
    c.fill();
    // guarda e cabo
    c.fillRect(cx - 52, h * 0.16, 104, 16);
    c.fillRect(cx - 8, h * 0.03, 16, h * 0.13);
    c.beginPath(); c.arc(cx, h * 0.03, 12, 0, Math.PI * 2); c.fill();
    c.restore();
    // vinco central mais claro
    c.fillStyle = 'rgba(255,255,255,1)';
    c.fillRect(cx - 3, h * 0.21, 6, h * 0.66);
  });

  // Flecha colorida (alpha normal) apontando para +x.
  const arrow = mk('arrow', 256, 32, (c, w, h) => {
    const cy = h / 2;
    c.fillStyle = '#8a5a32';
    c.fillRect(30, cy - 2, w - 62, 4);
    c.fillStyle = '#b07a48';
    c.fillRect(30, cy - 2, w - 62, 1.5);
    // ponta de metal
    c.fillStyle = '#d8dee6';
    c.beginPath(); c.moveTo(w - 2, cy); c.lineTo(w - 36, cy - 9); c.lineTo(w - 30, cy); c.lineTo(w - 36, cy + 9); c.closePath(); c.fill();
    c.fillStyle = '#8f98a4';
    c.beginPath(); c.moveTo(w - 2, cy); c.lineTo(w - 30, cy); c.lineTo(w - 36, cy + 9); c.closePath(); c.fill();
    // penas
    c.fillStyle = '#e8e2d6';
    c.beginPath(); c.moveTo(4, cy - 12); c.lineTo(40, cy - 2); c.lineTo(18, cy - 2); c.closePath(); c.fill();
    c.fillStyle = '#c8403a';
    c.beginPath(); c.moveTo(4, cy + 12); c.lineTo(40, cy + 2); c.lineTo(18, cy + 2); c.closePath(); c.fill();
  });

  // Adaga apontando para +x.
  const dagger = mk('dagger', 128, 32, (c, w, h) => {
    const cy = h / 2;
    const g = c.createLinearGradient(0, cy - 7, 0, cy + 7);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#c9d2dc');
    g.addColorStop(1, '#7d8794');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(w - 2, cy); c.lineTo(46, cy - 7); c.lineTo(46, cy + 7); c.closePath(); c.fill();
    c.fillStyle = '#c9a646';
    c.fillRect(38, cy - 12, 8, 24);
    c.fillStyle = '#4a2c1c';
    c.fillRect(8, cy - 4, 30, 8);
    c.fillStyle = '#c9a646';
    c.beginPath(); c.arc(8, cy, 6, 0, Math.PI * 2); c.fill();
  });

  // Alma espectral: cabeça à direita (+x), cauda ondulada à esquerda.
  const ghost = mk('ghost', 256, 128, (c, w, h) => {
    const cy = h / 2;
    c.save();
    c.shadowColor = '#fff';
    c.shadowBlur = 18;
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0.95)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(w - 30, cy - 38);
    c.bezierCurveTo(w + 12, cy - 34, w + 6, cy + 36, w - 40, cy + 34);
    c.bezierCurveTo(w * 0.55, cy + 30, w * 0.4, cy + 4, 8, cy + 14);
    c.bezierCurveTo(w * 0.3, cy - 6, w * 0.4, cy - 30, w * 0.25, cy - 20);
    c.bezierCurveTo(w * 0.5, cy - 44, w * 0.7, cy - 40, w - 30, cy - 38);
    c.fill();
    c.restore();
    // olhos e boca vazados
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000';
    c.beginPath(); c.ellipse(w - 46, cy - 10, 7, 10, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(w - 24, cy - 10, 6, 9, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(w - 34, cy + 14, 6, 8, 0, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'source-over';
  });

  // Osso horizontal (alpha normal).
  const bone = mk('bone', 128, 32, (c, w, h) => {
    const cy = h / 2;
    c.fillStyle = '#f2ead6';
    c.strokeStyle = '#9a8c70';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(12, cy - 6, 8, 0, Math.PI * 2); c.arc(12, cy + 6, 8, 0, Math.PI * 2);
    c.arc(w - 12, cy - 6, 8, 0, Math.PI * 2); c.arc(w - 12, cy + 6, 8, 0, Math.PI * 2);
    c.fill();
    c.fillRect(12, cy - 5, w - 24, 10);
    c.strokeRect(14, cy - 5, w - 28, 10);
  });

  const star5 = mk('star5', 128, 128, (c, w) => {
    glow(c, w / 2, w / 2, w / 2 - 1, 0.6);
    c.fillStyle = '#fff';
    c.shadowColor = '#fff';
    c.shadowBlur = 8;
    star(c, w / 2, w / 2, 5, w * 0.36, w * 0.15);
    c.fill();
  });

  // Espinho (raiz/osso) apontando para cima (+y), base embaixo.
  const spike = mk('spike', 64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#9a9a9a');
    g.addColorStop(0.45, '#ffffff');
    g.addColorStop(1, '#6e6e6e');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(w / 2 + 2, 0);
    c.quadraticCurveTo(w * 0.7, h * 0.5, w * 0.92, h);
    c.lineTo(w * 0.08, h);
    c.quadraticCurveTo(w * 0.35, h * 0.5, w / 2 - 2, 0);
    c.closePath();
    c.fill();
    // espinhos laterais
    c.fillStyle = '#bdbdbd';
    for (let i = 0; i < 4; i++) {
      const y = h * (0.3 + i * 0.17);
      const s = i % 2 === 0 ? 1 : -1;
      const x0 = w / 2 + s * w * (0.12 + i * 0.05);
      c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + s * 12, y - 16); c.lineTo(x0, y - 8); c.closePath(); c.fill();
    }
  });

  // Lança de gelo apontando para +x.
  const ice = mk('ice', 256, 64, (c, w, h) => {
    const cy = h / 2;
    c.save();
    c.shadowColor = '#fff';
    c.shadowBlur = 10;
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.beginPath(); c.moveTo(w - 4, cy); c.lineTo(w * 0.55, cy - 14); c.lineTo(14, cy - 4); c.lineTo(14, cy + 4); c.lineTo(w * 0.55, cy + 14); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = 'rgba(255,255,255,1)';
    c.beginPath(); c.moveTo(w - 4, cy); c.lineTo(w * 0.55, cy - 14); c.lineTo(w * 0.5, cy); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(20, cy); c.lineTo(w - 8, cy); c.stroke();
  });

  // Língua de fogo vertical (base embaixo).
  const flame = mk('flame', 128, 256, (c, w, h) => {
    const rnd = mulberry(5);
    for (let i = 0; i < 3; i++) {
      const cx = w / 2 + (rnd() - 0.5) * w * 0.3;
      const top = h * (0.05 + rnd() * 0.2);
      const half = w * (0.26 + rnd() * 0.12);
      const g = c.createLinearGradient(0, top, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
      g.addColorStop(0.85, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(cx, top);
      c.bezierCurveTo(cx + half * 0.4, h * 0.4, cx + half, h * 0.65, cx + half * 0.6, h * 0.98);
      c.lineTo(cx - half * 0.6, h * 0.98);
      c.bezierCurveTo(cx - half, h * 0.65, cx - half * 0.2, h * 0.45, cx, top);
      c.fill();
    }
    radial(c, w / 2, h * 0.8, w * 0.36, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
  });

  // Marcador de perigo: borda forte + listras diagonais translúcidas.
  const telegraph = mk('telegraph', 256, 256, (c, w, h) => {
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.fillRect(0, 0, w, h);
    c.save();
    c.beginPath(); c.rect(0, 0, w, h); c.clip();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 14;
    for (let i = -h; i < w + h; i += 40) {
      c.beginPath(); c.moveTo(i, 0); c.lineTo(i - h, h); c.stroke();
    }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,1)';
    c.lineWidth = 10;
    c.strokeRect(5, 5, w - 10, h - 10);
  });

  // Vórtice (portal / vazio).
  const vortex = mk('vortex', 256, 256, (c, w) => {
    const cx = w / 2;
    c.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      const a0 = (arm / 5) * Math.PI * 2;
      for (let i = 0; i < 40; i++) {
        const t = i / 40;
        const a = a0 + t * 4.2;
        const r = w * 0.46 * (1 - t * 0.85);
        const al = 0.9 * (1 - t) * Math.min(1, t * 6 + 0.2);
        radial(c, cx + Math.cos(a) * r, cx + Math.sin(a) * r, w * 0.05 * (1 - t * 0.6), [[0, `rgba(255,255,255,${al})`], [1, 'rgba(255,255,255,0)']]);
      }
    }
    radial(c, cx, cx, w * 0.22, [[0, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
  });

  // Raios de sol (explosões grandes, level up, sagrado).
  const rays = mk('rays', 256, 256, (c, w) => {
    const cx = w / 2;
    const rnd = mulberry(13);
    c.save();
    c.translate(cx, cx);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rnd() * 0.2;
      const len = w * (0.32 + rnd() * 0.16);
      const wid = 0.04 + rnd() * 0.05;
      const g = c.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a - wid) * len, Math.sin(a - wid) * len);
      c.lineTo(Math.cos(a + wid) * len, Math.sin(a + wid) * len);
      c.closePath();
      c.fill();
    }
    c.restore();
    glow(c, cx, cx, w * 0.2, 0.8);
  });

  // Rachaduras no chão (horizontal).
  const crack = mk('crack', 512, 64, (c, w, h) => {
    const rnd = mulberry(3);
    c.strokeStyle = '#fff';
    c.shadowColor = '#fff';
    c.shadowBlur = 8;
    c.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (let b = 0; b < 3; b++) {
        let x = w / 2;
        let y = h / 2 + (rnd() - 0.5) * 10;
        c.lineWidth = 4 - b;
        c.beginPath();
        c.moveTo(x, y);
        const steps = 7 - b;
        for (let i = 0; i < steps; i++) {
          x += side * (w / 2 / 7) * (0.7 + rnd() * 0.5);
          y = h / 2 + (rnd() - 0.5) * h * 0.7;
          c.lineTo(x, y);
        }
        c.stroke();
      }
    }
  });

  // Disco sólido de borda suave (núcleo escuro do eclipse/vazio).
  const disc = mk('disc', 128, 128, (c, w) => {
    radial(c, w / 2, w / 2, w / 2 - 1, [[0, 'rgba(255,255,255,1)'], [0.78, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
  });

  return {
    atlas, glow: glowT, ring: ringT, shock, crescent, column, beam, circle, bolts, hbolt, sword, arrow, dagger, ghost,
    bone, star5, spike, ice, flame, telegraph, vortex, rays, crack, disc,
    all: () => list,
  };
}
