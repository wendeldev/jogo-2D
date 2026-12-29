import { Rng, hashStr } from '../core/rng';
import { REGION_BY_ID, type RegionDef } from '../data/regions';
import type { DecorItem, Hazard, LevelData, Portal, Solid, SpawnPoint, ChestPlacement, Rect, ThemeId } from './types';

/**
 * Geração procedural determinística de fases. A mesma id sempre gera a mesma fase
 * (seed = hash da id), o que mantém o save pequeno e as fases "desenhadas".
 * Garantias de jogabilidade (verificadas em tests/unit/levelgen.test.ts):
 *  - diferenças de altura entre segmentos de chão <= MAX_STEP (alcançável com pulo)
 *  - buracos <= MAX_GAP de largura
 *  - portal de saída sempre sobre chão sólido
 */
export const MAX_STEP = 2.2;
export const MAX_GAP = 3.6;

const DECOR_BY_THEME: Record<ThemeId, DecorItem['type'][]> = {
  vila: ['arvore', 'arbusto', 'cerca', 'poste', 'rocha', 'placa', 'fogueira'],
  bosque: ['arvore', 'pinheiro', 'arbusto', 'rocha', 'cogumelo', 'ruina'],
  catacumbas: ['coluna', 'lapide', 'tocha', 'ruina', 'estatua', 'rocha'],
  dunas: ['cacto', 'obelisco', 'rocha', 'ruina', 'coluna', 'estatua'],
  cidadela: ['torre', 'coluna', 'tocha', 'ruina', 'estatua', 'rocha'],
  picos: ['cristal', 'rocha', 'pinheiro', 'obelisco', 'ruina'],
};

export function generateLevel(id: string): LevelData {
  if (id === 'vila') return generateTown();
  const [regionId, stage] = id.split('_');
  const region = REGION_BY_ID[regionId];
  if (!region) throw new Error(`Fase desconhecida: ${id}`);
  return stage === 'chefe' ? generateBossStage(region, id) : generateStage(region, id, parseInt(stage, 10));
}

interface Builder {
  rng: Rng; solids: Solid[]; hazards: Hazard[]; decor: DecorItem[]; spawns: SpawnPoint[]; chests: ChestPlacement[]; secrets: Rect[]; portals: Portal[];
  nextId: number; theme: ThemeId;
}

function newBuilder(seed: number, theme: ThemeId): Builder {
  return { rng: new Rng(seed), solids: [], hazards: [], decor: [], spawns: [], chests: [], secrets: [], portals: [], nextId: 1, theme };
}

function addSolid(b: Builder, s: Omit<Solid, 'id'>): Solid {
  const solid: Solid = { ...s, id: b.nextId++ };
  b.solids.push(solid); return solid;
}

/** Perfil do chão: lista de segmentos [x0, x1, altura]. */
function groundProfile(b: Builder, width: number, opts: { gaps: boolean; flatStart: number; flatEnd: number; base: number }): { x0: number; x1: number; h: number }[] {
  const segs: { x0: number; x1: number; h: number }[] = [];
  let x = 0; let h = opts.base; let lastGap = false;
  segs.push({ x0: 0, x1: opts.flatStart, h }); x = opts.flatStart;
  while (x < width - opts.flatEnd) {
    const w = b.rng.range(6, 16);
    const x1 = Math.min(width - opts.flatEnd, x + w);
    // lacuna (abismo)
    if (opts.gaps && !lastGap && b.rng.chance(0.18) && x > opts.flatStart + 8) {
      lastGap = true;
      const gw = b.rng.range(2.2, MAX_GAP);
      b.hazards.push({ kind: 'abismo', x, y: -2, w: gw, h: 2.6, dps: 0, element: 'fisico' });
      x += gw;
      continue;
    }
    lastGap = false;
    const dh = b.rng.range(-MAX_STEP, MAX_STEP);
    h = Math.max(1, Math.min(9, h + (b.rng.chance(0.35) ? 0 : dh)));
    h = Math.round(h * 2) / 2;
    const prev = segs[segs.length - 1];
    if (prev && Math.abs(prev.h - h) > MAX_STEP && prev.x1 === x) h = prev.h + Math.sign(h - prev.h) * MAX_STEP;
    segs.push({ x0: x, x1, h });
    x = x1;
  }
  segs.push({ x0: x, x1: width, h: segs[segs.length - 1].h });
  // normaliza degraus pós-lacuna também
  for (let i = 1; i < segs.length; i++) {
    const d = segs[i].h - segs[i - 1].h;
    if (Math.abs(d) > MAX_STEP) segs[i].h = segs[i - 1].h + Math.sign(d) * MAX_STEP;
  }
  return segs;
}

function heightAt(segs: { x0: number; x1: number; h: number }[], x: number): number {
  for (const s of segs) if (x >= s.x0 && x < s.x1) return s.h;
  return -1; // sobre lacuna
}

/** Afasta x da borda de um abismo, para o inimigo não nascer caindo (e morrer sozinho). */
function firmX(b: Builder, x: number): number {
  const M = 1.6;
  for (const h of b.hazards) if (h.kind === 'abismo' && x > h.x - M && x < h.x + h.w + M) return x < h.x + h.w / 2 ? h.x - M : h.x + h.w + M;
  return x;
}

function scatterDecor(b: Builder, segs: { x0: number; x1: number; h: number }[], width: number, density: number) {
  const types = DECOR_BY_THEME[b.theme];
  for (let x = 2; x < width - 2; x += b.rng.range(1.5, 5) / density) {
    const h = heightAt(segs, x); if (h < 0) continue;
    const type = b.rng.pick(types);
    // z > 0 = atrás do plano de jogo; z < 0 = primeiro plano (pouco, para não tapar a ação)
    const z = b.rng.chance(0.12) ? -b.rng.range(1.5, 2.5) : b.rng.range(1.2, 7);
    b.decor.push({ type, x, y: h, z, s: b.rng.range(0.7, 1.4), v: b.rng.int(0, 3) });
  }
}

function generateStage(region: RegionDef, id: string, stage: number): LevelData {
  const b = newBuilder(hashStr(id), region.theme);
  const width = 150 + stage * 30;
  const segs = groundProfile(b, width, { gaps: true, flatStart: 12, flatEnd: 14, base: 3 });
  for (const s of segs) addSolid(b, { kind: 'ground', x: s.x0, y: 0, w: s.x1 - s.x0, h: s.h });

  // plataformas de mão única
  for (let x = 16; x < width - 20; x += b.rng.range(7, 14)) {
    const h = heightAt(segs, x); if (h < 0) continue;
    const pw = b.rng.range(3, 6.5);
    const py = h + b.rng.range(2.4, 3.2);
    addSolid(b, { kind: 'platform', oneWay: true, x, y: py, w: pw, h: 0.4 });
    if (b.rng.chance(0.35)) {
      const px2 = x + b.rng.range(-1, pw - 2);
      const py2 = py + b.rng.range(2.4, 3);
      addSolid(b, { kind: 'platform', oneWay: true, x: px2, y: py2, w: b.rng.range(2.5, 4.5), h: 0.4 });
      if (b.rng.chance(0.4)) b.chests.push({ x: px2 + 1.2, y: py2 + 0.4, tier: 1, id: `${id}_c${b.chests.length}` });
    }
  }

  // perigos temáticos sobre o chão
  for (let x = 25; x < width - 25; x += b.rng.range(18, 32)) {
    const h = heightAt(segs, x); const h2 = heightAt(segs, x + 2.5);
    if (h < 0 || h !== h2) continue;
    b.hazards.push({ kind: region.hazard, x, y: h, w: b.rng.range(1.5, 2.5), h: 0.5, dps: region.hazard === 'lava' ? 30 : 18, element: region.hazard === 'lava' ? 'fogo' : region.hazard === 'veneno' ? 'veneno' : 'fisico' });
  }

  // área secreta: torre de plataformas até uma sala no céu com baú raro,
  // e uma parede quebrável no chão escondendo outro baú
  const sx = b.rng.range(width * 0.35, width * 0.6);
  const sh = Math.max(heightAt(segs, sx), heightAt(segs, sx + 3), 2);
  let py = sh;
  for (let i = 0; i < 4; i++) { py += 2.6; addSolid(b, { kind: 'platform', oneWay: true, x: sx + (i % 2 ? 2.2 : 0), y: py, w: 2.4, h: 0.3 }); }
  const secretFloor = py + 2.6;
  addSolid(b, { kind: 'platform', oneWay: true, x: sx - 3, y: secretFloor, w: 9, h: 0.4 });
  b.secrets.push({ x: sx - 3, y: secretFloor, w: 9, h: 4 });
  b.chests.push({ x: sx + 1.5, y: secretFloor + 0.4, tier: 3, secret: true, id: `${id}_secreto` });

  const bx = b.rng.range(width * 0.65, width * 0.8);
  const bh = heightAt(segs, bx);
  if (bh > 0 && heightAt(segs, bx + 5) === bh) {
    addSolid(b, { kind: 'wall', x: bx + 4.2, y: bh, w: 0.8, h: 4 });             // parede de fundo
    addSolid(b, { kind: 'ground', x: bx, y: bh + 3.2, w: 5, h: 0.8 });           // teto
    addSolid(b, { kind: 'breakable', x: bx, y: bh, w: 0.8, h: 3.2, hp: 60 });   // parede quebrável
    b.chests.push({ x: bx + 2.5, y: bh, tier: 2, secret: true, id: `${id}_parede` });
    b.secrets.push({ x: bx + 0.8, y: bh, w: 3.4, h: 3.2 });
  }

  // inimigos em grupos
  const [lmin, lmax] = region.levelRange;
  const groups = Math.floor(width / 16);
  for (let g = 0; g < groups; g++) {
    const gx = 22 + g * ((width - 40) / groups) + b.rng.range(-2, 2);
    const n = b.rng.int(1, 2 + Math.min(2, stage));
    for (let k = 0; k < n; k++) {
      const x = firmX(b, gx + k * 1.8);
      const def = b.rng.weighted(region.pool, (p) => p.weight).enemy;
      b.spawns.push({ enemy: def, x, y: heightAt(segs, x) + 0.1, group: g });
    }
  }
  // elite perto do fim
  const ex = firmX(b, width * 0.82);
  b.spawns.push({ enemy: b.rng.pick(region.elites), x: ex, y: heightAt(segs, ex), elite: true, group: groups });

  scatterDecor(b, segs, width, 1);
  const startH = segs[0].h; const endH = segs[segs.length - 1].h;
  const next = stage < region.stages ? `${region.id}_${stage + 1}` : `${region.id}_chefe`;
  const prev = stage > 1 ? `${region.id}_${stage - 1}` : 'vila';
  b.portals.push({ id: 'entrada', x: 3, y: startH, to: prev, label: stage > 1 ? 'Voltar' : 'Vila de Pedraluz', kind: 'entrada' });
  b.portals.push({ id: 'saida', x: width - 4, y: endH, to: next, label: stage < region.stages ? `${region.name} ${stage + 1}` : 'Covil do Chefe', kind: stage < region.stages ? 'saida' : 'chefe' });
  void lmin; void lmax;
  return {
    id, name: `${region.name} — ${romano(stage)}`, region: region.id, theme: region.theme, width, height: 40, seed: hashStr(id),
    spawn: { x: 6, y: startH }, solids: b.solids, hazards: b.hazards, portals: b.portals, spawns: b.spawns, npcs: [], chests: b.chests,
    secrets: b.secrets, decor: b.decor, music: region.music,
  };
}

function generateBossStage(region: RegionDef, id: string): LevelData {
  const b = newBuilder(hashStr(id), region.theme);
  const width = 90;
  const segs = groundProfile(b, 50, { gaps: false, flatStart: 10, flatEnd: 6, base: 3 });
  const h = segs[segs.length - 1].h;
  segs.push({ x0: 50, x1: width, h });
  for (const s of segs) addSolid(b, { kind: 'ground', x: s.x0, y: 0, w: s.x1 - s.x0, h: s.h });
  addSolid(b, { kind: 'wall', x: width - 1, y: h, w: 1, h: 20 });
  // plataformas da arena para desviar de ataques
  addSolid(b, { kind: 'platform', oneWay: true, x: 58, y: h + 3, w: 5, h: 0.4 });
  addSolid(b, { kind: 'platform', oneWay: true, x: 76, y: h + 3, w: 5, h: 0.4 });
  addSolid(b, { kind: 'platform', oneWay: true, x: 67, y: h + 5.8, w: 5, h: 0.4 });
  for (let i = 0; i < 3; i++) {
    const x = 18 + i * 9; const hh = heightAt(segs, x);
    b.spawns.push({ enemy: b.rng.weighted(region.pool, (p) => p.weight).enemy, x, y: hh, group: i });
  }
  scatterDecor(b, segs, width, 0.8);
  b.portals.push({ id: 'entrada', x: 3, y: segs[0].h, to: `${region.id}_${region.stages}`, label: 'Recuar', kind: 'entrada' });
  b.portals.push({ id: 'saida', x: width - 4, y: h, to: 'vila', label: 'Vila de Pedraluz', kind: 'cidade', locked: true });
  b.chests.push({ x: width - 7, y: h, tier: 4, id: `${id}_tesouro` });
  return {
    id, name: `${region.name} — Covil`, region: region.id, theme: region.theme, width, height: 40, seed: hashStr(id),
    spawn: { x: 6, y: segs[0].h }, solids: b.solids, hazards: b.hazards, portals: b.portals, spawns: b.spawns, npcs: [], chests: b.chests,
    secrets: [], decor: b.decor, music: 'chefe', boss: { enemy: region.boss, x: 72, y: h, arena: { x: 52, y: h, w: width - 53, h: 14 } },
  };
}

function generateTown(): LevelData {
  const b = newBuilder(hashStr('vila'), 'vila');
  const width = 90;
  addSolid(b, { kind: 'ground', x: 0, y: 0, w: width, h: 3 });
  addSolid(b, { kind: 'ground', x: 38, y: 3, w: 14, h: 0.5 }); // praça elevada
  addSolid(b, { kind: 'platform', oneWay: true, x: 20, y: 6.2, w: 5, h: 0.4 }); // varanda
  addSolid(b, { kind: 'platform', oneWay: true, x: 64, y: 6.2, w: 5, h: 0.4 });
  const decor: DecorItem[] = [
    { type: 'casa', x: 12, y: 3, z: 3, s: 1.1, v: 0 }, { type: 'casa', x: 24, y: 3, z: 4, s: 1, v: 1 },
    { type: 'torre', x: 45, y: 3.5, z: 6, s: 1.2, v: 0 }, { type: 'casa', x: 62, y: 3, z: 3.5, s: 1.2, v: 2 },
    { type: 'casa', x: 76, y: 3, z: 4, s: 1, v: 1 }, { type: 'fogueira', x: 45, y: 3.5, z: 1, s: 1 },
    { type: 'estatua', x: 41, y: 3.5, z: 1.5, s: 0.8 }, { type: 'poste', x: 33, y: 3, z: 1, s: 1 }, { type: 'poste', x: 56, y: 3, z: 1, s: 1 },
    { type: 'placa', x: 84, y: 3, z: 0.8, s: 1 }, { type: 'cerca', x: 5, y: 3, z: 1, s: 1 }, { type: 'cerca', x: 8, y: 3, z: 1, s: 1 },
  ];
  for (let x = 2; x < width; x += 6) decor.push({ type: b.rng.pick(['arvore', 'arbusto', 'pinheiro'] as const), x: x + b.rng.range(0, 3), y: 3, z: b.rng.range(5, 9), s: b.rng.range(0.8, 1.3) });
  // sala secreta: atrás da torre, via varanda
  addSolid(b, { kind: 'platform', oneWay: true, x: 26, y: 9, w: 3, h: 0.3 });
  addSolid(b, { kind: 'platform', oneWay: true, x: 30, y: 11.8, w: 6, h: 0.4 });
  const secrets = [{ x: 30, y: 11.8, w: 6, h: 3 }];
  return {
    id: 'vila', name: 'Vila de Pedraluz', region: 'vila', theme: 'vila', width, height: 30, seed: hashStr('vila'), isTown: true,
    spawn: { x: 45, y: 3.5 }, solids: b.solids, hazards: [], spawns: [], chests: [{ x: 33, y: 12.2, tier: 2, secret: true, id: 'vila_secreto' }], secrets,
    npcs: [{ npc: 'bruno', x: 15, y: 3 }, { npc: 'ilsa', x: 27, y: 3 }, { npc: 'oriana', x: 44, y: 3.5 }, { npc: 'tavin', x: 58, y: 3 }, { npc: 'doran', x: 80, y: 3 }, { npc: 'lia', x: 35, y: 3 }, { npc: 'sael', x: 70, y: 3 }],
    portals: [{ id: 'mundo', x: 86, y: 3, to: 'mapa', label: 'Mapa do Mundo', kind: 'cidade' }],
    decor, music: 'vila',
  };
}

function romano(n: number): string { return ['I', 'II', 'III', 'IV', 'V'][n - 1] ?? String(n); }
