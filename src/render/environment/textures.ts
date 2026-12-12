// Texturas procedurais (canvas → DynamicTexture). Todas são "tileáveis" e pequenas
// (≤ 256px) para economizar memória de vídeo em celulares.
import type { DynamicTexture, Scene } from '@babylonjs/core';
import type { ThemeDef } from './themes';
import { Rand, canvasTex, speckle, type Ctx } from './util';

const TAU = Math.PI * 2;

/** Ondulação periódica (fecha perfeitamente no período `w`). */
function wave(x: number, w: number, seed: number, amp: number): number {
  const a = (x / w) * TAU;
  return amp * (Math.sin(a * 2 + seed) * 0.5 + Math.sin(a * 5 + seed * 1.7) * 0.3 + Math.sin(a * 11 + seed * 2.3) * 0.2);
}

/** Linha irregular (rachadura) a partir de (x,y). */
function crack(g: Ctx, r: Rand, x: number, y: number, len: number, dir: number, width: number, color: string): void {
  g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y);
  let a = dir;
  for (let k = 0; k < len; k++) {
    a += r.range(-0.6, 0.6);
    x += Math.cos(a) * r.range(5, 11); y += Math.sin(a) * r.range(5, 11);
    g.lineTo(x, y);
    if (r.chance(0.18) && width > 1) { g.stroke(); crack(g, r, x, y, Math.floor(len / 2), a + r.range(-1.2, 1.2), width * 0.6, color); g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x, y); }
  }
  g.stroke();
}

/** Laterais do chão: estratos ondulados, pedrinhas e fissuras. */
export function strataTexture(scene: Scene, th: ThemeDef, seed: number): DynamicTexture {
  return canvasTex('env_strata_tex', scene, 256, 256, (g, w, h) => {
    const r = new Rand(seed);
    g.fillStyle = th.strata[0]; g.fillRect(0, 0, w, h);
    // faixas com bordas onduladas; a última borda repete a primeira → tile vertical sem costura
    const hs: number[] = []; let tot = 0;
    while (tot < h - 10) { const v = r.range(14, 42); hs.push(v); tot += v; }
    const edges: { y: number; s: number }[] = [{ y: 0, s: r.range(0, 9) }];
    let acc = 0;
    for (let k = 0; k < hs.length; k++) { acc += hs[k] * (h / tot); edges.push({ y: acc, s: k === hs.length - 1 ? edges[0].s : r.range(0, 9) }); }
    for (let k = 0; k < hs.length; k++) {
      const a = edges[k], b = edges[k + 1];
      g.fillStyle = th.strata[k % th.strata.length];
      for (const oy of [-h, 0, h]) {
        g.beginPath();
        for (let x = 0; x <= w; x += 4) g.lineTo(x, oy + a.y + wave(x, w, a.s, 5));
        for (let x = w; x >= 0; x -= 4) g.lineTo(x, oy + b.y + wave(x, w, b.s, 5));
        g.closePath(); g.fill();
      }
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2;
      for (const oy of [0, h]) { g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, oy + a.y + wave(x, w, a.s, 5)); g.stroke(); }
    }
    speckle(g, w, h, r, 140, th.rockSpots, 1.5, 6, 0.8);
    speckle(g, w, h, r, 500, ['rgba(0,0,0,0.5)', 'rgba(255,255,255,0.3)'], 0.5, 1.4, 0.6);
    for (let k = 0; k < 5; k++) crack(g, r, r.next() * w, r.next() * h, 6, r.range(0, TAU), 1.5, 'rgba(0,0,0,0.35)');
  }, { wrap: true });
}

/** Rachaduras emissivas (cidadela) — preto com veias incandescentes. */
export function glowCrackTexture(scene: Scene, color: string, seed: number): DynamicTexture {
  return canvasTex('env_glowcrack_tex', scene, 256, 256, (g, w, h) => {
    const r = new Rand(seed);
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.shadowColor = color; g.shadowBlur = 6;
    for (let k = 0; k < 7; k++) crack(g, r, r.next() * w, r.next() * h, 9, r.range(0, TAU), 2.2, color);
    g.shadowBlur = 0;
    for (let k = 0; k < 4; k++) crack(g, r, r.next() * w, r.next() * h, 7, r.range(0, TAU), 1, '#ffd080');
  }, { wrap: true });
}

/** Topo do chão conforme o tema. */
export function topTexture(scene: Scene, th: ThemeDef, seed: number): DynamicTexture {
  const [base, varC, light, dark] = th.topColors;
  return canvasTex('env_top_tex', scene, 256, 256, (g, w, h) => {
    const r = new Rand(seed ^ 0x707);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    switch (th.top) {
      case 'grama': {
        speckle(g, w, h, r, 260, [varC, dark, light], 3, 10, 0.5);
        g.lineCap = 'round';
        for (let k = 0; k < 1400; k++) {
          const x = r.next() * w, y = r.next() * h, l = r.range(3, 8);
          g.strokeStyle = r.pick([varC, light, dark, base]); g.lineWidth = r.range(0.8, 1.6);
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-2, 2), y - l); g.stroke();
        }
        speckle(g, w, h, r, 24, ['#ffffff', '#ffe36a', '#d98ad9'], 1.2, 2, 0.9); // florzinhas
        break;
      }
      case 'pedra': {
        const ts = 64;
        for (let y = 0; y < h; y += ts) for (let x = 0; x < w; x += ts) {
          g.fillStyle = r.pick([base, varC, dark]); g.fillRect(x + 2, y + 2, ts - 4, ts - 4);
          speckle(g, w, h, r, 6, [light, dark], 1, 3, 0.35);
        }
        g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3;
        for (let k = 0; k <= w; k += ts) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
        for (let k = 0; k < 6; k++) crack(g, r, r.next() * w, r.next() * h, 4, r.range(0, TAU), 1.2, 'rgba(0,0,0,0.4)');
        speckle(g, w, h, r, 40, ['#4f7a4a', '#5f8a55'], 2, 6, 0.4); // musgo
        break;
      }
      case 'areia': {
        speckle(g, w, h, r, 1600, [varC, light, dark], 0.5, 1.5, 0.5);
        g.strokeStyle = 'rgba(150,100,50,0.22)'; g.lineWidth = 2;
        for (let k = 0; k < 10; k++) {
          const y0 = (k / 10) * h; g.beginPath();
          for (let x = 0; x <= w; x += 4) { const y = y0 + wave(x, w, k, 6); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
          g.stroke();
        }
        break;
      }
      case 'basalto': {
        for (let k = 0; k < 70; k++) {
          const x = r.next() * w, y = r.next() * h, rad = r.range(10, 26), n = r.int(5, 7);
          g.fillStyle = r.pick([base, varC, dark]);
          g.strokeStyle = light; g.lineWidth = 1.2;
          for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
            g.beginPath();
            for (let j = 0; j < n; j++) { const a = (j / n) * TAU; const px = x + ox + Math.cos(a) * rad, py = y + oy + Math.sin(a) * rad; if (j === 0) g.moveTo(px, py); else g.lineTo(px, py); }
            g.closePath(); g.fill(); g.stroke();
          }
        }
        break;
      }
      case 'neve': {
        speckle(g, w, h, r, 300, [varC, dark, light], 2, 7, 0.45);
        speckle(g, w, h, r, 90, ['#ffffff', '#b8f0ff'], 0.6, 1.3, 1);
        break;
      }
    }
  }, { wrap: true });
}

/** Tábuas (madeira) ou lajes (pedra) para plataformas. */
export function platformTexture(scene: Scene, th: ThemeDef, seed: number): DynamicTexture {
  return canvasTex('env_plat_tex', scene, 128, 128, (g, w, h) => {
    const r = new Rand(seed ^ 0x9a7);
    if (th.platform === 'madeira') {
      const pw = 32;
      for (let x = 0; x < w; x += pw) {
        const v = r.range(0.8, 1.1);
        g.fillStyle = `rgb(${Math.round(138 * v)},${Math.round(95 * v)},${Math.round(58 * v)})`; g.fillRect(x, 0, pw, h);
        g.strokeStyle = 'rgba(60,35,15,0.5)'; g.lineWidth = 1;
        for (let k = 0; k < 4; k++) { const gx = x + r.range(4, pw - 4); g.beginPath(); g.moveTo(gx, 0); g.bezierCurveTo(gx + 3, h * 0.3, gx - 3, h * 0.6, gx + 1, h); g.stroke(); }
        g.fillStyle = 'rgba(30,18,8,0.8)'; g.fillRect(x, 0, 2, h);
        g.fillStyle = '#3a3a3a'; g.beginPath(); g.arc(x + pw / 2, 10, 2, 0, TAU); g.arc(x + pw / 2, h - 10, 2, 0, TAU); g.fill();
      }
    } else {
      g.fillStyle = th.wall[0]; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 64) {
        g.fillStyle = r.pick(th.wall); g.fillRect(x + 2, 2, 60, h - 4);
        speckle(g, w, h, r, 30, ['rgba(0,0,0,0.3)', 'rgba(255,255,255,0.15)'], 1, 3);
      }
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      if (th.accent) { g.fillStyle = th.accent; g.globalAlpha = 0.35; g.fillRect(0, h - 10, w, 3); g.globalAlpha = 1; }
    }
  }, { wrap: true });
}

/** Paredes de tijolos; `cracked` adiciona rachaduras visíveis (quebrável). */
export function brickTexture(scene: Scene, th: ThemeDef, seed: number, cracked: boolean): DynamicTexture {
  return canvasTex(cracked ? 'env_brick_crack_tex' : 'env_brick_tex', scene, 128, 128, (g, w, h) => {
    const r = new Rand(seed ^ (cracked ? 0xbad : 0xb1c));
    g.fillStyle = '#1a1614'; g.fillRect(0, 0, w, h);
    const bh = 21.33, bw = 42.67;
    for (let row = 0; row < 6; row++) for (let k = -1; k < 4; k++) {
      const x = k * bw + (row % 2 ? bw / 2 : 0), y = row * bh;
      g.fillStyle = r.pick(th.wall); g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 1.5, y + 1.5, bw - 3, 2.5);
    }
    speckle(g, w, h, r, 80, ['rgba(0,0,0,0.35)', 'rgba(255,255,255,0.12)'], 0.6, 2);
    if (cracked) {
      g.shadowColor = 'rgba(255,240,200,0.5)'; g.shadowBlur = 2;
      for (let k = 0; k < 4; k++) crack(g, r, r.range(20, 108), r.range(10, 118), 7, r.range(0, TAU), 3, '#0c0806');
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,220,140,0.25)'; // brilho sutil: "algo atrás"
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(r.range(30, 98), r.range(30, 98), r.range(3, 6), 0, TAU); g.fill(); }
    }
  }, { wrap: true });
}

/** Lava: bolhas incandescentes que fecham sem costura. */
export function lavaTexture(scene: Scene, seed: number): DynamicTexture {
  return canvasTex('env_lava_tex', scene, 128, 128, (g, w, h) => {
    const r = new Rand(seed ^ 0x1a5a);
    g.fillStyle = '#8a1a04'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) {
      const x = r.next() * w, y = r.next() * h, rad = r.range(6, 22);
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        gr.addColorStop(0, 'rgba(255,240,140,0.95)'); gr.addColorStop(0.4, 'rgba(255,150,30,0.8)'); gr.addColorStop(1, 'rgba(200,40,0,0)');
        g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
    }
    g.strokeStyle = 'rgba(40,5,0,0.55)'; g.lineWidth = 2;
    for (let k = 0; k < 6; k++) crack(g, r, r.next() * w, r.next() * h, 5, r.range(0, TAU), 2, 'rgba(50,8,0,0.6)');
  }, { wrap: true });
}

/** Poça de veneno: verde com bolhas. */
export function poisonTexture(scene: Scene, seed: number): DynamicTexture {
  return canvasTex('env_poison_tex', scene, 128, 128, (g, w, h) => {
    const r = new Rand(seed ^ 0x9015);
    g.fillStyle = '#2f7a1c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, 60, ['#4fb02a', '#1f5a12', '#7ae040'], 4, 14, 0.6);
    for (let k = 0; k < 26; k++) {
      const x = r.next() * w, y = r.next() * h, rad = r.range(2, 6);
      g.strokeStyle = 'rgba(200,255,140,0.8)'; g.lineWidth = 1.2;
      g.beginPath(); g.arc(x, y, rad, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(230,255,200,0.7)'; g.beginPath(); g.arc(x - rad * 0.35, y - rad * 0.35, rad * 0.25, 0, TAU); g.fill();
    }
  }, { wrap: true });
}

/** Disco de portal: espiral radial com alfa. */
export function portalTexture(scene: Scene): DynamicTexture {
  return canvasTex('env_portal_tex', scene, 128, 128, (g, w) => {
    const c = w / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3;
    for (let arm = 0; arm < 4; arm++) {
      g.beginPath();
      for (let t = 0; t < 1; t += 0.02) {
        const a = arm * (TAU / 4) + t * 5; const rr = t * c * 0.95;
        const x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr;
        if (t === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  }, { alpha: true });
}

/** Folha (partículas do bosque). */
export function leafTexture(scene: Scene): DynamicTexture {
  return canvasTex('env_leaf_tex', scene, 32, 32, (g) => {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(16, 2); g.quadraticCurveTo(30, 16, 16, 30); g.quadraticCurveTo(2, 16, 16, 2); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(16, 4); g.lineTo(16, 28); g.stroke();
  }, { alpha: true });
}

/** Risco alongado (areia ao vento / faíscas). */
export function streakTexture(scene: Scene): DynamicTexture {
  return canvasTex('env_streak_tex', scene, 64, 16, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2, h / 4, 0, 0, TAU); g.fill();
  }, { alpha: true });
}
