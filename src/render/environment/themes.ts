// Paletas e parâmetros visuais de cada tema. Tudo que é "gosto artístico" fica aqui.
import type { ThemeId } from '../../sim/types';

export type LayerKind = 'montanha' | 'colina' | 'floresta' | 'pinheiros' | 'duna' | 'mesa' | 'serra' | 'caverna';

export interface LayerDef {
  z: number;            // profundidade (atrás do plano de jogo)
  kind: LayerKind;
  base: number;         // altura mínima (y de mundo)
  amp: number;          // amplitude do relevo
  freq: number;         // frequência (ciclos por unidade)
  color: string;        // cor antes da névoa atmosférica
  snow?: number;        // altura (0..1 do relevo) a partir da qual há neve/brilho
  snowColor?: string;
}

export type ParticleKind = 'polen' | 'folhas' | 'vagalumes' | 'poeira' | 'nevoa' | 'areia' | 'brasas' | 'faiscas' | 'neve';

export interface ThemeDef {
  sky: [number, string][];        // gradiente de cima (0) para baixo (1)
  horizon: string;                 // cor de névoa atmosférica do fundo
  fog: string; fogDensity: number;
  sun?: { color: string; size: number; dx: number; y: number; glow: number };
  moon?: { color: string; size: number; dx: number; y: number };
  stars: number;                   // quantidade de estrelas (0 = nenhuma)
  hemi: { sky: string; ground: string; intensity: number };
  dir: { color: string; intensity: number; dir: [number, number, number] };
  layers: LayerDef[];
  clouds?: { color: string; count: number; opacity: number; yMin: number; yMax: number };
  // chão
  top: 'grama' | 'pedra' | 'areia' | 'basalto' | 'neve';
  topColors: string[];             // [base, variação, clara, escura]
  lip: string;                     // cor da "borda" que pende na frente do topo
  strata: string[];                // faixas das laterais
  rockSpots: string[];
  platform: 'madeira' | 'pedra';
  wall: string[];                  // tijolos
  glowCracks?: string;             // rachaduras emissivas no corpo do chão
  // elementos
  foliage: string[]; trunk: string; rock: string; stone: string; wood: string; roof: string; accent: string;
  crystal: string; flame: string;
  particles: { kind: ParticleKind; share: number }[];
}

export const THEMES: Record<ThemeId, ThemeDef> = {
  vila: {
    sky: [[0, '#3f86d6'], [0.45, '#86bfec'], [0.8, '#cfe8f6'], [1, '#e9f4f4']],
    horizon: '#d6e9f2', fog: '#d6e9f2', fogDensity: 0.0045,
    sun: { color: '#fff4c8', size: 26, dx: 70, y: 62, glow: 0.9 },
    stars: 0,
    hemi: { sky: '#d6ebff', ground: '#6e5c3c', intensity: 0.75 },
    dir: { color: '#fff1d2', intensity: 1.05, dir: [-0.45, -0.8, 0.55] },
    layers: [
      { z: 190, kind: 'montanha', base: 4, amp: 52, freq: 0.012, color: '#7f9cc0', snow: 0.62, snowColor: '#f2f6fb' },
      { z: 130, kind: 'montanha', base: 0, amp: 30, freq: 0.02, color: '#6c8aa6', snow: 0.75, snowColor: '#e8eef4' },
      { z: 80, kind: 'colina', base: -2, amp: 14, freq: 0.03, color: '#5d8f5a' },
      { z: 45, kind: 'floresta', base: -1, amp: 7, freq: 0.05, color: '#3f7344' },
      { z: 26, kind: 'colina', base: -2, amp: 4, freq: 0.06, color: '#5f9a4a' },
    ],
    clouds: { color: '#ffffff', count: 10, opacity: 0.92, yMin: 32, yMax: 60 },
    top: 'grama', topColors: ['#6aa83c', '#83bf4b', '#a3d164', '#4d8a2f'], lip: '#5c9a34',
    strata: ['#8a6744', '#7a5a3b', '#9a7a52', '#6c4f34', '#a88b62'], rockSpots: ['#9c9488', '#7d766c', '#b5ab9b'],
    platform: 'madeira', wall: ['#9e968a', '#8b8478', '#b1a99a'],
    foliage: ['#4f9a3a', '#6cb245', '#3d8434'], trunk: '#6b4a30', rock: '#9a958b', stone: '#b9b0a0', wood: '#8a5f3a', roof: '#a9473a', accent: '#e6c35a',
    crystal: '#8fd8ff', flame: '#ffb347',
    particles: [{ kind: 'polen', share: 1 }],
  },
  bosque: {
    sky: [[0, '#2f5f5a'], [0.4, '#7fa47a'], [0.75, '#e6d28e'], [1, '#f7e3a6']],
    horizon: '#d7cf98', fog: '#b9c08a', fogDensity: 0.007,
    sun: { color: '#ffe39a', size: 34, dx: -40, y: 30, glow: 1.2 },
    stars: 0,
    hemi: { sky: '#e9edb8', ground: '#2c3a20', intensity: 0.7 },
    dir: { color: '#ffd78a', intensity: 1.15, dir: [0.5, -0.75, 0.6] },
    layers: [
      { z: 170, kind: 'colina', base: 0, amp: 30, freq: 0.014, color: '#7f9a78' },
      { z: 115, kind: 'pinheiros', base: 2, amp: 20, freq: 0.02, color: '#4f7458' },
      { z: 70, kind: 'pinheiros', base: 0, amp: 14, freq: 0.03, color: '#365a40' },
      { z: 40, kind: 'floresta', base: -1, amp: 12, freq: 0.045, color: '#28462f' },
      { z: 22, kind: 'floresta', base: -2, amp: 8, freq: 0.07, color: '#1f3a25' },
    ],
    clouds: { color: '#fff3d0', count: 6, opacity: 0.6, yMin: 45, yMax: 70 },
    top: 'grama', topColors: ['#4f8a30', '#62a03a', '#88b84e', '#3a6e26'], lip: '#3f7a2a',
    strata: ['#5a4330', '#4a3624', '#6a5038', '#3e2d1f', '#735a40'], rockSpots: ['#6f6a5e', '#56524a', '#80796a'],
    platform: 'madeira', wall: ['#7d7a6c', '#6a685c', '#8f8b7a'],
    foliage: ['#2f6e2c', '#3f8a36', '#25591f'], trunk: '#4d3725', rock: '#7c776b', stone: '#76735f', wood: '#6e4c2e', roof: '#6c3b2a', accent: '#d9b44a',
    crystal: '#a0ffd0', flame: '#ffb347',
    particles: [{ kind: 'folhas', share: 0.6 }, { kind: 'vagalumes', share: 0.4 }],
  },
  catacumbas: {
    sky: [[0, '#030607'], [0.5, '#0b1a1b'], [1, '#183535']],
    horizon: '#163030', fog: '#0f2526', fogDensity: 0.016,
    stars: 0,
    hemi: { sky: '#6a9c98', ground: '#0e1a1a', intensity: 0.6 },
    dir: { color: '#9fd8cf', intensity: 0.5, dir: [0.3, -0.85, 0.5] },
    layers: [
      { z: 150, kind: 'caverna', base: -6, amp: 26, freq: 0.03, color: '#0e1f20' },
      { z: 95, kind: 'caverna', base: -4, amp: 16, freq: 0.05, color: '#13292a' },
    ],
    top: 'pedra', topColors: ['#56655f', '#62716a', '#7b8a80', '#3f4b47'], lip: '#4b5953',
    strata: ['#2b3837', '#344443', '#253130', '#3c4c4a', '#1f2928'], rockSpots: ['#4c5a57', '#a8a48f', '#2a3433'],
    platform: 'pedra', wall: ['#4a5653', '#3c4845', '#56625e'],
    foliage: ['#3a5a48', '#2e4a3c', '#4a6a54'], trunk: '#3a3128', rock: '#55615c', stone: '#7a827a', wood: '#5a4532', roof: '#3a3f3e', accent: '#c9b27a',
    crystal: '#6ff0d0', flame: '#ffa040',
    particles: [{ kind: 'poeira', share: 0.65 }, { kind: 'nevoa', share: 0.35 }],
  },
  dunas: {
    sky: [[0, '#3e78c4'], [0.45, '#9cb8d0'], [0.78, '#f0c98e'], [1, '#f8dfa8']],
    horizon: '#f2d7a2', fog: '#f0d39c', fogDensity: 0.005,
    sun: { color: '#fffbe6', size: 22, dx: 30, y: 70, glow: 1.4 },
    stars: 0,
    hemi: { sky: '#ffe8bf', ground: '#8a5a2a', intensity: 0.8 },
    dir: { color: '#fff0d0', intensity: 1.2, dir: [-0.3, -0.9, 0.45] },
    layers: [
      { z: 200, kind: 'mesa', base: 2, amp: 26, freq: 0.012, color: '#c79a72' },
      { z: 140, kind: 'duna', base: 0, amp: 16, freq: 0.018, color: '#d7a76c' },
      { z: 85, kind: 'duna', base: -2, amp: 12, freq: 0.03, color: '#cf9a5a' },
      { z: 45, kind: 'duna', base: -2, amp: 7, freq: 0.05, color: '#c48a4a' },
    ],
    clouds: { color: '#fff6e6', count: 4, opacity: 0.55, yMin: 50, yMax: 75 },
    top: 'areia', topColors: ['#e0b46a', '#e9c27c', '#f3d397', '#c99a54'], lip: '#d8aa60',
    strata: ['#c48d55', '#b07a45', '#d8a46c', '#9c6a3c', '#e0b27a'], rockSpots: ['#a8784a', '#8f6238', '#e6c08a'],
    platform: 'pedra', wall: ['#c89f6c', '#b48a58', '#d8b07c'],
    foliage: ['#5f8a3a', '#6f9a44', '#4f7a30'], trunk: '#6b4a30', rock: '#b8895a', stone: '#c09a6a', wood: '#8a6038', roof: '#b06a3a', accent: '#3aa0b0',
    crystal: '#7fe8ff', flame: '#ffb347',
    particles: [{ kind: 'areia', share: 1 }],
  },
  cidadela: {
    sky: [[0, '#0c0206'], [0.45, '#3d0a10'], [0.8, '#8c2416'], [1, '#c8481c']],
    horizon: '#7a2214', fog: '#3a0e0c', fogDensity: 0.009,
    moon: { color: '#ff7a5a', size: 20, dx: -50, y: 55 },
    stars: 0,
    hemi: { sky: '#ff9a70', ground: '#1e0606', intensity: 0.55 },
    dir: { color: '#ffa070', intensity: 0.8, dir: [0.4, -0.8, 0.5] },
    layers: [
      { z: 190, kind: 'serra', base: 0, amp: 46, freq: 0.016, color: '#2a0c10' },
      { z: 120, kind: 'serra', base: -2, amp: 30, freq: 0.024, color: '#1c080a' },
      { z: 60, kind: 'serra', base: -4, amp: 14, freq: 0.04, color: '#140607' },
    ],
    clouds: { color: '#5a1a18', count: 7, opacity: 0.7, yMin: 30, yMax: 55 },
    top: 'basalto', topColors: ['#3a3032', '#463a3a', '#5a4a48', '#2a2224'], lip: '#2e2628',
    strata: ['#2a1e20', '#3a2828', '#1e1516', '#33232a', '#45302c'], rockSpots: ['#5a4440', '#201718', '#6a3a2a'],
    platform: 'pedra', wall: ['#3a2e30', '#2e2426', '#4a3a3a'], glowCracks: '#ff5a1a',
    foliage: ['#4a2a22', '#3a201a', '#5a3022'], trunk: '#2a1a16', rock: '#4a3a3a', stone: '#5a4a4a', wood: '#3a2a22', roof: '#2a1416', accent: '#ff6a2a',
    crystal: '#ff5a3a', flame: '#ff7a2a',
    particles: [{ kind: 'brasas', share: 1 }],
  },
  picos: {
    sky: [[0, '#07041a'], [0.45, '#1f1446'], [0.8, '#4a3282'], [1, '#6a4aa0']],
    horizon: '#4a3684', fog: '#2a1d55', fogDensity: 0.007,
    moon: { color: '#efe8ff', size: 14, dx: 55, y: 62 },
    stars: 420,
    hemi: { sky: '#bfb0ff', ground: '#2a1f48', intensity: 0.65 },
    dir: { color: '#cfc6ff', intensity: 0.8, dir: [-0.4, -0.8, 0.5] },
    layers: [
      { z: 200, kind: 'montanha', base: 0, amp: 60, freq: 0.014, color: '#3a2f6e', snow: 0.55, snowColor: '#b8b0ec' },
      { z: 130, kind: 'montanha', base: -4, amp: 36, freq: 0.022, color: '#2c2358', snow: 0.65, snowColor: '#9a90d8' },
      { z: 70, kind: 'serra', base: -6, amp: 16, freq: 0.04, color: '#211a44', snow: 0.75, snowColor: '#7a70bc' },
    ],
    clouds: { color: '#8a78d0', count: 6, opacity: 0.35, yMin: 20, yMax: 45 },
    top: 'neve', topColors: ['#d8d2f2', '#e8e4fb', '#ffffff', '#b8b0dc'], lip: '#c9c2ec',
    strata: ['#3b3157', '#4a3e6e', '#2c2444', '#55487c', '#352b50'], rockSpots: ['#6a5a9a', '#8f7fd0', '#2a2244'],
    platform: 'pedra', wall: ['#4a4070', '#3c3460', '#5a4e84'],
    foliage: ['#2f4f5a', '#3a5f6a', '#26414a'], trunk: '#3a2e3e', rock: '#4f4672', stone: '#6c6496', wood: '#4a3a4a', roof: '#3a2f5a', accent: '#9ff0ff',
    crystal: '#9fe8ff', flame: '#c890ff',
    particles: [{ kind: 'neve', share: 0.6 }, { kind: 'faiscas', share: 0.4 }],
  },
};
