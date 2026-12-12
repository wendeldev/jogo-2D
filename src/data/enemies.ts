import type { EnemyAttack, EnemyDef } from '../sim/types';

/** Ataques reutilizáveis por vários inimigos. */
const A: Record<string, EnemyAttack> = {
  mordida: { id: 'mordida', kind: 'melee', windup: 0.35, recover: 0.4, cooldown: 1.2, range: 1.4, mult: 1, w: 1.3, h: 1 },
  golpe: { id: 'golpe', kind: 'melee', windup: 0.45, recover: 0.45, cooldown: 1.4, range: 1.6, mult: 1.1, w: 1.6, h: 1.4 },
  golpe_pesado: { id: 'golpe_pesado', kind: 'melee', windup: 0.8, recover: 0.6, cooldown: 2.4, range: 2, mult: 1.8, w: 2.4, h: 1.8 },
  investida: { id: 'investida', kind: 'charge', windup: 0.6, recover: 0.6, cooldown: 3, range: 8, mult: 1.3, speed: 14 },
  salto: { id: 'salto', kind: 'slam', windup: 0.4, recover: 0.4, cooldown: 2, range: 5, mult: 1.1, radius: 1.4 },
  esporo: { id: 'esporo', kind: 'projectile', windup: 0.5, recover: 0.5, cooldown: 2.2, range: 9, mult: 0.9, speed: 7, visual: 'esporo', element: 'veneno', gravity: 0.6, status: { id: 'veneno', time: 3, power: 0.1, chance: 0.5 } },
  flecha_osso: { id: 'flecha_osso', kind: 'projectile', windup: 0.6, recover: 0.4, cooldown: 2, range: 12, mult: 1, speed: 15, visual: 'flecha', gravity: 0.1 },
  lamento: { id: 'lamento', kind: 'projectile', windup: 0.5, recover: 0.5, cooldown: 2.5, range: 10, mult: 0.9, speed: 6, visual: 'alma', element: 'sombra' },
  chama_vela: { id: 'chama_vela', kind: 'aoe', windup: 0.9, recover: 0.6, cooldown: 3.5, range: 9, mult: 1.3, radius: 1.6, element: 'fogo', visual: 'fogo_chao' },
  invocar_ossos: { id: 'invocar_ossos', kind: 'summon', windup: 1, recover: 0.6, cooldown: 9, range: 12, mult: 0, summon: 'ossada_menor', summonCount: 2 },
  areia: { id: 'areia', kind: 'projectile', windup: 0.5, recover: 0.5, cooldown: 2.4, range: 10, mult: 1, speed: 9, count: 3, spread: 0.2, visual: 'areia', status: { id: 'lentidao', time: 2, power: 0.3, chance: 0.5 } },
  maldicao: { id: 'maldicao', kind: 'aoe', windup: 1, recover: 0.5, cooldown: 4, range: 10, mult: 1.2, radius: 1.8, element: 'sombra', visual: 'maldicao', status: { id: 'fraqueza', time: 4, power: 0.2, chance: 0.7 } },
  bola_fogo: { id: 'bola_fogo', kind: 'projectile', windup: 0.5, recover: 0.4, cooldown: 2, range: 11, mult: 1.1, speed: 11, visual: 'fogo', element: 'fogo', status: { id: 'queimadura', time: 3, power: 0.12, chance: 0.4 } },
  chuva_fogo: { id: 'chuva_fogo', kind: 'rain', windup: 0.9, recover: 0.6, cooldown: 6, range: 12, mult: 1.1, count: 5, radius: 1.3, element: 'fogo', visual: 'meteoro' },
  raio_cristal: { id: 'raio_cristal', kind: 'beam', windup: 0.9, recover: 0.6, cooldown: 4, range: 12, mult: 1.6, h: 0.8, element: 'raio', visual: 'raio' },
  rajada: { id: 'rajada', kind: 'projectile', windup: 0.4, recover: 0.3, cooldown: 2.2, range: 11, mult: 0.8, speed: 13, count: 2, spread: 0.25, visual: 'vento', element: 'raio' },
  teleporte: { id: 'teleporte', kind: 'teleport', windup: 0.5, recover: 0.3, cooldown: 6, range: 14, mult: 0 },
};

function e(d: Omit<EnemyDef, 'attacks' | 'resist' | 'drops'> & { attacks: (string | EnemyAttack)[]; resist?: EnemyDef['resist']; drops?: EnemyDef['drops'] }): EnemyDef {
  return { ...d, resist: d.resist ?? {}, drops: d.drops ?? [], attacks: d.attacks.map((a) => (typeof a === 'string' ? A[a] : a)) };
}

const list: EnemyDef[] = [
  // ---------- BOSQUE SUSSURRANTE (feras e criaturas)
  e({ id: 'musgoso', name: 'Musgoso', family: 'monstro', rank: 'normal', level: 1, hp: 38, atk: 7, def: 1, speed: 2.4, w: 0.9, h: 0.8, ai: 'jumper', aggro: 8, attacks: ['salto'], xp: 8, gold: [1, 4],
    resist: { fogo: -0.5, veneno: 0.5 }, drops: [{ id: 'mat_couro', chance: 0.15 }, { id: 'pocao_vida_p', chance: 0.05 }], look: { body: 'gosma', color: '#5a9a3a', accent: '#a0d060', eye: '#101010', scale: 1 } }),
  e({ id: 'lobo_cinza', name: 'Lobo de Cinzas', family: 'besta', rank: 'normal', level: 2, hp: 52, atk: 9, def: 2, speed: 5.5, w: 1.4, h: 0.9, ai: 'charger', aggro: 11, attacks: ['mordida', 'investida'], xp: 12, gold: [2, 6],
    resist: { gelo: 0.3, fogo: -0.3 }, drops: [{ id: 'mat_couro', chance: 0.35 }], look: { body: 'quadrupede', color: '#6a6a70', accent: '#2a2a2a', eye: '#ffcc30', scale: 1 } }),
  e({ id: 'cogumelo', name: 'Fungo Cuspidor', family: 'criatura', rank: 'normal', level: 2, hp: 40, atk: 8, def: 3, speed: 0.8, w: 0.9, h: 1.2, ai: 'ranged', aggro: 10, attacks: ['esporo'], xp: 11, gold: [1, 5],
    resist: { veneno: 0.8, fogo: -0.5 }, drops: [{ id: 'q_flor_lunar', chance: 0.25 }, { id: 'antidoto', chance: 0.08 }], look: { body: 'cogumelo', color: '#c04a8a', accent: '#f0e0c0', eye: '#200010', scale: 1 } }),
  e({ id: 'javali', name: 'Javali Espinhento', family: 'besta', rank: 'normal', level: 3, hp: 80, atk: 11, def: 4, speed: 3, w: 1.5, h: 1.1, ai: 'charger', aggro: 9, kbResist: 0.4, attacks: ['investida', 'golpe'], xp: 16, gold: [3, 8],
    drops: [{ id: 'mat_couro', chance: 0.4 }, { id: 'mat_minerio', chance: 0.1 }], look: { body: 'quadrupede', color: '#5a3a2a', accent: '#d0c0a0', eye: '#ff3020', scale: 1.15 } }),
  e({ id: 'urso_musgo', name: 'Urso-Musgo Ancião', family: 'besta', rank: 'elite', level: 5, hp: 320, atk: 16, def: 8, speed: 2.6, w: 2, h: 2, ai: 'walker', aggro: 10, kbResist: 0.7, attacks: ['golpe_pesado', 'golpe'], xp: 70, gold: [20, 40],
    resist: { fisico: 0.15, fogo: -0.3 }, drops: [{ id: 'mat_essencia', chance: 0.1 }, { id: 'pocao_vida_g', chance: 0.3 }], look: { body: 'bruto', color: '#4a3a28', accent: '#5a9a3a', eye: '#ff9020', scale: 1.4 } }),
  e({ id: 'guardiao_raizes', name: 'Guardião das Raízes Tortas', family: 'criatura', rank: 'subchefe', level: 6, hp: 1400, atk: 18, def: 10, speed: 2.2, w: 2.6, h: 3.6, ai: 'boss', aggro: 30, kbResist: 1,
    attacks: [
      { id: 'raiz_varredura', name: 'Varredura de Galhos', kind: 'melee', windup: 0.8, recover: 0.6, cooldown: 2.2, range: 3.4, mult: 1.4, w: 4, h: 2 },
      { id: 'raizes_chao', name: 'Raízes Perfurantes', kind: 'rain', windup: 1, recover: 0.6, cooldown: 4, range: 14, mult: 1.2, count: 5, radius: 1.1, visual: 'raiz' },
      { id: 'esporos_boss', name: 'Nuvem de Esporos', kind: 'projectile', windup: 0.7, recover: 0.6, cooldown: 3, range: 14, mult: 0.9, speed: 7, count: 5, spread: 0.35, gravity: 0.5, visual: 'esporo', element: 'veneno', status: { id: 'veneno', time: 3, power: 0.12, chance: 0.6 } },
      { id: 'invocar_musgo', name: 'Brotar', kind: 'summon', windup: 1.1, recover: 0.6, cooldown: 10, range: 30, mult: 0, summon: 'musgoso', summonCount: 3 },
      { id: 'pisao', name: 'Pisão Ancestral', kind: 'slam', windup: 0.9, recover: 0.8, cooldown: 4, range: 9, mult: 1.8, radius: 3 },
    ],
    phases: [
      { hpBelow: 1, name: 'Despertar', attacks: ['raiz_varredura', 'esporos_boss', 'pisao'], speedMult: 1, atkMult: 1 },
      { hpBelow: 0.55, name: 'Fúria da Floresta', attacks: ['raiz_varredura', 'raizes_chao', 'esporos_boss', 'invocar_musgo', 'pisao'], speedMult: 1.25, atkMult: 1.2, onEnter: 'summon' },
    ],
    xp: 400, gold: [120, 180], resist: { fogo: -0.4, veneno: 0.6, gelo: 0.2 },
    drops: [{ id: 'mat_essencia', chance: 1, qty: [1, 2] }, { id: 'q_selo_bosque', chance: 1 }], look: { body: 'arvore', color: '#4a3020', accent: '#6ab040', eye: '#ffe060', scale: 1 } }),

  // ---------- CATACUMBAS DE OSSOVÉU (mortos-vivos)
  e({ id: 'ossada_menor', name: 'Ossada Rastejante', family: 'esqueleto', rank: 'normal', level: 5, hp: 40, atk: 12, def: 3, speed: 3.2, w: 0.9, h: 1.3, ai: 'walker', aggro: 14, attacks: ['mordida'], xp: 6, gold: [0, 2],
    resist: { veneno: 0.8, sagrado: -0.6 }, drops: [{ id: 'mat_osso', chance: 0.15 }], look: { body: 'esqueleto', color: '#d8d0b8', accent: '#504838', eye: '#60ff90', scale: 0.8 } }),
  e({ id: 'carnical', name: 'Carniçal Faminto', family: 'zumbi', rank: 'normal', level: 6, hp: 120, atk: 15, def: 5, speed: 1.6, w: 1, h: 1.8, ai: 'walker', aggro: 9, attacks: ['golpe', { ...A.mordida, status: { id: 'veneno', time: 3, power: 0.12, chance: 0.4 } }], xp: 22, gold: [3, 9],
    resist: { veneno: 0.6, fogo: -0.4, sagrado: -0.4 }, drops: [{ id: 'mat_osso', chance: 0.3 }, { id: 'pocao_vida_p', chance: 0.08 }], look: { body: 'humanoide', color: '#6a8a5a', accent: '#4a3a3a', eye: '#ff4020', scale: 1 } }),
  e({ id: 'esq_lanceiro', name: 'Lanceiro Descarnado', family: 'esqueleto', rank: 'normal', level: 7, hp: 100, atk: 17, def: 6, speed: 2.8, w: 0.9, h: 1.8, ai: 'walker', aggro: 12, attacks: [{ ...A.golpe, id: 'estocada', w: 2.4, h: 0.7, range: 2.3 }], xp: 24, gold: [4, 10],
    resist: { veneno: 0.8, fisico: 0.1, sagrado: -0.6 }, drops: [{ id: 'mat_osso', chance: 0.4 }, { id: 'mat_minerio', chance: 0.15 }], look: { body: 'esqueleto', color: '#e0d8c0', accent: '#706050', eye: '#60c0ff', scale: 1 } }),
  e({ id: 'esq_arqueiro', name: 'Arqueiro de Ossovéu', family: 'esqueleto', rank: 'normal', level: 7, hp: 80, atk: 16, def: 4, speed: 2.2, w: 0.9, h: 1.8, ai: 'ranged', aggro: 14, attacks: ['flecha_osso'], xp: 24, gold: [4, 10],
    resist: { veneno: 0.8, sagrado: -0.6 }, drops: [{ id: 'mat_osso', chance: 0.4 }], look: { body: 'esqueleto', color: '#d0c8b0', accent: '#3a5a3a', eye: '#ffd040', scale: 1 } }),
  e({ id: 'fantasma', name: 'Lamentador', family: 'fantasma', rank: 'normal', level: 8, hp: 90, atk: 16, def: 2, speed: 2.6, w: 1, h: 1.4, ai: 'flyer', aggro: 13, flying: true, attacks: ['lamento', { ...A.mordida, id: 'toque_frio', element: 'gelo' }], xp: 28, gold: [3, 10],
    resist: { fisico: 0.5, sagrado: -0.7, sombra: 0.6 }, drops: [{ id: 'mat_ectoplasma', chance: 0.45 }], look: { body: 'espectro', color: '#a0c0e0', accent: '#5070a0', eye: '#e0ffff', scale: 1 } }),
  e({ id: 'espectro_vela', name: 'Velador Espectral', family: 'fantasma', rank: 'elite', level: 9, hp: 360, atk: 20, def: 6, speed: 1.8, w: 1.2, h: 2, ai: 'caster', aggro: 14, flying: true, attacks: ['chama_vela', 'lamento', 'teleporte'], xp: 110, gold: [25, 50],
    resist: { fisico: 0.4, sagrado: -0.5, fogo: 0.5 }, drops: [{ id: 'q_lanterna', chance: 1 }, { id: 'mat_essencia', chance: 0.15 }, { id: 'mat_ectoplasma', chance: 1, qty: [2, 4] }], look: { body: 'espectro', color: '#e0c080', accent: '#ff8020', eye: '#ffffff', scale: 1.3 } }),
  e({ id: 'arauto_ossos', name: 'Arauto de Ossovéu', family: 'esqueleto', rank: 'chefe', level: 10, hp: 3200, atk: 26, def: 14, speed: 2.6, w: 2.2, h: 3.4, ai: 'boss', aggro: 30, kbResist: 1,
    attacks: [
      { id: 'foice', name: 'Ceifada', kind: 'melee', windup: 0.7, recover: 0.5, cooldown: 1.8, range: 3.5, mult: 1.4, w: 4, h: 2.2 },
      { id: 'lancas_osso', name: 'Lanças de Osso', kind: 'rain', windup: 0.9, recover: 0.5, cooldown: 4, range: 16, mult: 1.2, count: 7, radius: 0.9, visual: 'osso' },
      { id: 'almas', name: 'Revoada de Almas', kind: 'projectile', windup: 0.7, recover: 0.5, cooldown: 3, range: 16, mult: 0.9, speed: 9, count: 5, spread: 0.4, visual: 'alma', element: 'sombra' },
      { id: 'erguer', name: 'Erguer os Mortos', kind: 'summon', windup: 1.2, recover: 0.6, cooldown: 11, range: 30, mult: 0, summon: 'ossada_menor', summonCount: 3 },
      { id: 'sumir', name: 'Passo Funéreo', kind: 'teleport', windup: 0.5, recover: 0.3, cooldown: 7, range: 20, mult: 0 },
      { id: 'grito_morte', name: 'Grito da Morte', kind: 'aoe', windup: 1.4, recover: 1, cooldown: 9, range: 20, mult: 2.2, radius: 5, element: 'sombra', visual: 'maldicao', status: { id: 'fraqueza', time: 5, power: 0.25, chance: 1 } },
    ],
    phases: [
      { hpBelow: 1, name: 'O Arauto Desperta', attacks: ['foice', 'almas', 'erguer'], speedMult: 1, atkMult: 1 },
      { hpBelow: 0.66, name: 'Marcha Fúnebre', attacks: ['foice', 'almas', 'lancas_osso', 'sumir', 'erguer'], speedMult: 1.15, atkMult: 1.15, onEnter: 'teleport' },
      { hpBelow: 0.33, name: 'Réquiem Final', attacks: ['foice', 'lancas_osso', 'almas', 'grito_morte', 'sumir'], speedMult: 1.35, atkMult: 1.3, onEnter: 'enrage' },
    ],
    xp: 1200, gold: [300, 450], resist: { veneno: 0.9, sagrado: -0.5, sombra: 0.5 },
    drops: [{ id: 'mat_essencia', chance: 1, qty: [2, 3] }, { id: 'u_lamina_aurora', chance: 0.25 }, { id: 'u_cetro_vigilia', chance: 0.25 }, { id: 'u_arco_vendaval', chance: 0.25 }, { id: 'u_presas_eclipse', chance: 0.25 }],
    look: { body: 'esqueleto', color: '#f0e8d0', accent: '#402060', eye: '#b040ff', scale: 1.9 } }),

  // ---------- DUNAS DE SARKHAN (múmias e insetos)
  e({ id: 'mumia', name: 'Embalsamado Errante', family: 'mumia', rank: 'normal', level: 11, hp: 220, atk: 24, def: 9, speed: 1.7, w: 1, h: 1.9, ai: 'walker', aggro: 10, kbResist: 0.3, attacks: ['golpe', { ...A.golpe_pesado, id: 'abraco', status: { id: 'lentidao', time: 2, power: 0.4, chance: 0.6 } }], xp: 40, gold: [6, 14],
    resist: { fogo: -0.6, veneno: 0.5, sombra: 0.3 }, drops: [{ id: 'mat_atadura', chance: 0.4 }], look: { body: 'humanoide', color: '#d8c8a0', accent: '#8a7050', eye: '#40ffe0', scale: 1 } }),
  e({ id: 'escaravelho', name: 'Escaravelho Rubi', family: 'criatura', rank: 'normal', level: 11, hp: 120, atk: 22, def: 14, speed: 3, w: 1.1, h: 0.8, ai: 'jumper', aggro: 10, attacks: ['salto', 'mordida'], xp: 34, gold: [5, 12],
    resist: { fisico: 0.3, raio: -0.4 }, drops: [{ id: 'mat_minerio', chance: 0.4 }], look: { body: 'inseto', color: '#a02030', accent: '#f0c040', eye: '#101010', scale: 1 } }),
  e({ id: 'escorpiao', name: 'Escorpião das Dunas', family: 'besta', rank: 'normal', level: 12, hp: 180, atk: 25, def: 11, speed: 3.2, w: 1.7, h: 1, ai: 'charger', aggro: 10, attacks: [{ ...A.mordida, id: 'ferrao', status: { id: 'veneno', time: 4, power: 0.15, chance: 0.6 } }, 'investida'], xp: 40, gold: [6, 14],
    resist: { veneno: 0.7, gelo: -0.4 }, drops: [{ id: 'mat_couro', chance: 0.4 }], look: { body: 'escorpiao', color: '#c09050', accent: '#503020', eye: '#ff2020', scale: 1.1 } }),
  e({ id: 'sacerdote', name: 'Sacerdote das Ataduras', family: 'mumia', rank: 'normal', level: 13, hp: 160, atk: 26, def: 7, speed: 1.6, w: 1, h: 1.9, ai: 'caster', aggro: 13, attacks: ['areia', 'maldicao', 'teleporte'], xp: 46, gold: [8, 18],
    resist: { fogo: -0.5, sombra: 0.5 }, drops: [{ id: 'mat_atadura', chance: 0.5 }, { id: 'pocao_mana_p', chance: 0.15 }], look: { body: 'humanoide', color: '#c8b890', accent: '#3060a0', eye: '#ffe040', scale: 1.05 } }),
  e({ id: 'colosso_areia', name: 'Colosso de Arenito', family: 'criatura', rank: 'elite', level: 14, hp: 900, atk: 32, def: 20, speed: 1.4, w: 2.2, h: 2.8, ai: 'walker', aggro: 10, kbResist: 0.9, attacks: ['golpe_pesado', { ...A.salto, id: 'tremor', radius: 3, mult: 1.6 }], xp: 180, gold: [40, 80],
    resist: { fisico: 0.3, raio: 0.5, gelo: -0.5 }, drops: [{ id: 'mat_essencia', chance: 0.2 }, { id: 'mat_minerio', chance: 1, qty: [3, 6] }], look: { body: 'golem', color: '#c8a070', accent: '#806040', eye: '#40e0ff', scale: 1.4 } }),
  e({ id: 'rainha_ataduras', name: 'Nefer-Sa, a Rainha Enfaixada', family: 'mumia', rank: 'chefe', level: 15, hp: 5200, atk: 34, def: 18, speed: 2.6, w: 2, h: 3.2, ai: 'boss', aggro: 30, kbResist: 1,
    attacks: [
      { id: 'chicote', name: 'Chicote de Linho', kind: 'melee', windup: 0.6, recover: 0.4, cooldown: 1.6, range: 4.5, mult: 1.3, w: 5, h: 1, status: { id: 'lentidao', time: 2, power: 0.4, chance: 0.6 } },
      { id: 'tempestade_areia', name: 'Tempestade de Areia', kind: 'projectile', windup: 0.8, recover: 0.5, cooldown: 3, range: 18, mult: 0.9, speed: 10, count: 7, spread: 0.5, visual: 'areia' },
      { id: 'escaravelhos', name: 'Enxame', kind: 'summon', windup: 1, recover: 0.5, cooldown: 10, range: 30, mult: 0, summon: 'escaravelho', summonCount: 2 },
      { id: 'raio_sol', name: 'Olhar do Sol Morto', kind: 'beam', windup: 1.1, recover: 0.7, cooldown: 5, range: 18, mult: 2, h: 1.1, element: 'fogo', visual: 'raio_sol' },
      { id: 'sumir_areia', name: 'Afundar na Areia', kind: 'teleport', windup: 0.6, recover: 0.3, cooldown: 6, range: 20, mult: 0 },
      { id: 'maldicao_real', name: 'Maldição Real', kind: 'aoe', windup: 1.2, recover: 0.8, cooldown: 8, range: 20, mult: 2.2, radius: 4.5, element: 'sombra', visual: 'maldicao', status: { id: 'fraqueza', time: 5, power: 0.3, chance: 1 } },
    ],
    phases: [
      { hpBelow: 1, name: 'Corte Real', attacks: ['chicote', 'tempestade_areia', 'sumir_areia'], speedMult: 1, atkMult: 1 },
      { hpBelow: 0.6, name: 'Sol Negro', attacks: ['chicote', 'raio_sol', 'tempestade_areia', 'escaravelhos'], speedMult: 1.15, atkMult: 1.15, onEnter: 'summon' },
      { hpBelow: 0.3, name: 'Eternidade Enfaixada', attacks: ['raio_sol', 'maldicao_real', 'tempestade_areia', 'sumir_areia', 'chicote'], speedMult: 1.3, atkMult: 1.3, onEnter: 'shield' },
    ],
    xp: 2600, gold: [600, 900], resist: { fogo: -0.4, sombra: 0.5, veneno: 0.6 },
    drops: [{ id: 'mat_essencia', chance: 1, qty: [3, 4] }, { id: 'u_lamina_aurora', chance: 0.2 }, { id: 'u_cetro_vigilia', chance: 0.2 }, { id: 'u_arco_vendaval', chance: 0.2 }, { id: 'u_presas_eclipse', chance: 0.2 }],
    look: { body: 'humanoide', color: '#e8dcb8', accent: '#2a60c0', eye: '#ffd020', scale: 1.8 } }),

  // ---------- CIDADELA RUBRA (demônios)
  e({ id: 'diabrete', name: 'Diabrete de Brasa', family: 'demonio', rank: 'normal', level: 16, hp: 180, atk: 30, def: 8, speed: 3.4, w: 0.9, h: 1, ai: 'flyer', aggro: 13, flying: true, attacks: ['bola_fogo', 'mordida'], xp: 52, gold: [8, 18],
    resist: { fogo: 0.8, gelo: -0.5, sagrado: -0.3 }, drops: [{ id: 'mat_brasa', chance: 0.35 }], look: { body: 'diabrete', color: '#c03020', accent: '#ffb020', eye: '#ffff60', scale: 1 } }),
  e({ id: 'cao_infernal', name: 'Cão do Abismo', family: 'demonio', rank: 'normal', level: 16, hp: 260, atk: 34, def: 12, speed: 6, w: 1.5, h: 1, ai: 'charger', aggro: 12, attacks: ['mordida', { ...A.investida, element: 'fogo', status: { id: 'queimadura', time: 3, power: 0.15, chance: 0.5 } }], xp: 56, gold: [8, 18],
    resist: { fogo: 0.7, gelo: -0.4 }, drops: [{ id: 'mat_brasa', chance: 0.35 }, { id: 'mat_couro', chance: 0.3 }], look: { body: 'quadrupede', color: '#401010', accent: '#ff5010', eye: '#ffa000', scale: 1.1 } }),
  e({ id: 'cavaleiro_brasa', name: 'Cavaleiro de Brasa', family: 'demonio', rank: 'elite', level: 18, hp: 1200, atk: 40, def: 26, speed: 2.4, w: 1.4, h: 2.4, ai: 'walker', aggro: 12, kbResist: 0.8, attacks: ['golpe_pesado', { ...A.investida, id: 'galope', mult: 1.6 }, { ...A.golpe, element: 'fogo' }], xp: 260, gold: [60, 120],
    resist: { fogo: 0.8, fisico: 0.2, gelo: -0.4, sagrado: -0.3 }, drops: [{ id: 'mat_essencia', chance: 0.25 }, { id: 'mat_brasa', chance: 1, qty: [2, 4] }], look: { body: 'cavaleiro', color: '#301818', accent: '#ff4010', eye: '#ff8000', scale: 1.3 } }),
  e({ id: 'feiticeiro_rubro', name: 'Feiticeiro Rubro', family: 'demonio', rank: 'normal', level: 17, hp: 220, atk: 36, def: 10, speed: 1.8, w: 1, h: 2, ai: 'caster', aggro: 14, attacks: ['chuva_fogo', 'bola_fogo', 'teleporte'], xp: 62, gold: [10, 22],
    resist: { fogo: 0.6, sagrado: -0.4 }, drops: [{ id: 'mat_brasa', chance: 0.4 }, { id: 'pocao_mana_p', chance: 0.2 }], look: { body: 'humanoide', color: '#701818', accent: '#f0a020', eye: '#ffff80', scale: 1.05 } }),
  e({ id: 'rei_cinzas', name: 'Vharok, o Rei das Cinzas', family: 'demonio', rank: 'chefe', level: 20, hp: 8200, atk: 44, def: 24, speed: 2.8, w: 2.6, h: 3.8, ai: 'boss', aggro: 30, kbResist: 1,
    attacks: [
      { id: 'espadao', name: 'Espadão Incandescente', kind: 'melee', windup: 0.7, recover: 0.5, cooldown: 1.7, range: 4, mult: 1.5, w: 4.5, h: 2.6, element: 'fogo' },
      { id: 'chuva_meteoros', name: 'Chuva de Brasas', kind: 'rain', windup: 1, recover: 0.6, cooldown: 4.5, range: 18, mult: 1.3, count: 9, radius: 1.3, element: 'fogo', visual: 'meteoro' },
      { id: 'onda_chamas', name: 'Onda de Chamas', kind: 'projectile', windup: 0.8, recover: 0.5, cooldown: 3.2, range: 18, mult: 1.4, speed: 12, size: 1.4, visual: 'onda_fogo', element: 'fogo' },
      { id: 'investida_rei', name: 'Investida Infernal', kind: 'charge', windup: 0.8, recover: 0.8, cooldown: 4, range: 18, mult: 1.7, speed: 18, element: 'fogo' },
      { id: 'legiao', name: 'Chamar a Legião', kind: 'summon', windup: 1.2, recover: 0.6, cooldown: 12, range: 30, mult: 0, summon: 'diabrete', summonCount: 2 },
      { id: 'erupcao', name: 'Erupção', kind: 'slam', windup: 1.2, recover: 1, cooldown: 7, range: 14, mult: 2.4, radius: 5, element: 'fogo' },
    ],
    phases: [
      { hpBelow: 1, name: 'Trono de Cinzas', attacks: ['espadao', 'onda_chamas', 'investida_rei'], speedMult: 1, atkMult: 1 },
      { hpBelow: 0.65, name: 'Coroa em Chamas', attacks: ['espadao', 'onda_chamas', 'chuva_meteoros', 'legiao'], speedMult: 1.15, atkMult: 1.15, onEnter: 'summon' },
      { hpBelow: 0.3, name: 'Inferno Desperto', attacks: ['espadao', 'erupcao', 'chuva_meteoros', 'investida_rei', 'onda_chamas'], speedMult: 1.35, atkMult: 1.35, onEnter: 'enrage' },
    ],
    xp: 5000, gold: [1000, 1500], resist: { fogo: 0.8, gelo: -0.3, sagrado: -0.2 },
    drops: [{ id: 'mat_essencia', chance: 1, qty: [4, 6] }, { id: 'u_coroa_rei_cinzas', chance: 0.6 }],
    look: { body: 'cavaleiro', color: '#2a1010', accent: '#ff6010', eye: '#ffe000', scale: 2 } }),

  // ---------- PICOS ETÉREOS (criaturas mágicas)
  e({ id: 'golem_cristal', name: 'Golem de Quartzo', family: 'criatura', rank: 'normal', level: 21, hp: 520, atk: 42, def: 30, speed: 1.6, w: 1.6, h: 2.2, ai: 'walker', aggro: 10, kbResist: 0.8, attacks: ['golpe_pesado', 'raio_cristal'], xp: 90, gold: [14, 28],
    resist: { fisico: 0.35, raio: -0.4 }, drops: [{ id: 'mat_cristal', chance: 0.4 }], look: { body: 'golem', color: '#a0d0f0', accent: '#4060c0', eye: '#ffffff', scale: 1.15 } }),
  e({ id: 'fada_sombria', name: 'Fada do Crepúsculo', family: 'criatura', rank: 'normal', level: 21, hp: 240, atk: 40, def: 12, speed: 4, w: 0.8, h: 0.9, ai: 'flyer', aggro: 14, flying: true, attacks: ['rajada', 'maldicao'], xp: 80, gold: [12, 26],
    resist: { sombra: 0.6, sagrado: -0.5 }, drops: [{ id: 'mat_cristal', chance: 0.35 }, { id: 'q_flor_lunar', chance: 0.2 }], look: { body: 'fada', color: '#6040a0', accent: '#ff80ff', eye: '#ffffff', scale: 1 } }),
  e({ id: 'grifo', name: 'Grifo Trovejante', family: 'criatura', rank: 'elite', level: 23, hp: 1500, atk: 48, def: 22, speed: 4, w: 2, h: 1.8, ai: 'flyer', aggro: 15, flying: true, kbResist: 0.7, attacks: ['rajada', { ...A.investida, id: 'mergulho', element: 'raio', mult: 1.8 }], xp: 340, gold: [70, 140],
    resist: { raio: 0.7, gelo: -0.3 }, drops: [{ id: 'mat_essencia', chance: 0.3 }], look: { body: 'grifo', color: '#e0c060', accent: '#ffffff', eye: '#40c0ff', scale: 1.3 } }),
  e({ id: 'elemental_vento', name: 'Turbilhão Vivo', family: 'criatura', rank: 'normal', level: 22, hp: 300, atk: 44, def: 14, speed: 2.4, w: 1.2, h: 2, ai: 'caster', aggro: 14, flying: true, attacks: ['rajada', 'raio_cristal', 'teleporte'], xp: 96, gold: [14, 30],
    resist: { raio: 0.5, fisico: 0.2 }, drops: [{ id: 'mat_cristal', chance: 0.5 }], look: { body: 'elemental', color: '#c0f0ff', accent: '#60a0ff', eye: '#ffffff', scale: 1.1 } }),
  e({ id: 'devorador', name: 'Ysmaar, Devorador de Estrelas', family: 'criatura', rank: 'lendario', level: 25, hp: 14000, atk: 54, def: 30, speed: 3, w: 3, h: 4, ai: 'boss', aggro: 40, kbResist: 1, flying: true,
    attacks: [
      { id: 'garra_astral', name: 'Garra Astral', kind: 'melee', windup: 0.6, recover: 0.4, cooldown: 1.6, range: 4.5, mult: 1.5, w: 5, h: 3, element: 'sombra' },
      { id: 'estrelas_cadentes', name: 'Estrelas Cadentes', kind: 'rain', windup: 0.9, recover: 0.5, cooldown: 4, range: 20, mult: 1.3, count: 12, radius: 1.2, element: 'raio', visual: 'estrela' },
      { id: 'orbes_vazio', name: 'Orbes do Vazio', kind: 'projectile', windup: 0.7, recover: 0.5, cooldown: 3, range: 20, mult: 1.1, speed: 8, count: 8, spread: 0.8, visual: 'vazio', element: 'sombra' },
      { id: 'raio_cosmico', name: 'Raio Cósmico', kind: 'beam', windup: 1.2, recover: 0.8, cooldown: 5, range: 22, mult: 2.4, h: 1.4, element: 'raio', visual: 'raio_cosmico' },
      { id: 'dobra', name: 'Dobra Espacial', kind: 'teleport', windup: 0.4, recover: 0.2, cooldown: 5, range: 20, mult: 0 },
      { id: 'filhos', name: 'Filhos da Noite', kind: 'summon', windup: 1, recover: 0.5, cooldown: 12, range: 30, mult: 0, summon: 'fada_sombria', summonCount: 2 },
      { id: 'supernova', name: 'Supernova', kind: 'aoe', windup: 2, recover: 1.2, cooldown: 14, range: 30, mult: 3.2, radius: 8, element: 'sagrado', visual: 'supernova' },
    ],
    phases: [
      { hpBelow: 1, name: 'Eclipse', attacks: ['garra_astral', 'orbes_vazio', 'dobra'], speedMult: 1, atkMult: 1 },
      { hpBelow: 0.75, name: 'Constelação Faminta', attacks: ['garra_astral', 'orbes_vazio', 'estrelas_cadentes', 'filhos'], speedMult: 1.1, atkMult: 1.1, onEnter: 'summon' },
      { hpBelow: 0.45, name: 'Céu Partido', attacks: ['raio_cosmico', 'estrelas_cadentes', 'orbes_vazio', 'dobra', 'garra_astral'], speedMult: 1.25, atkMult: 1.25, onEnter: 'shield' },
      { hpBelow: 0.18, name: 'Colapso Estelar', attacks: ['supernova', 'raio_cosmico', 'estrelas_cadentes', 'garra_astral', 'dobra'], speedMult: 1.4, atkMult: 1.45, onEnter: 'enrage' },
    ],
    xp: 12000, gold: [2500, 3500], resist: { sombra: 0.5, raio: 0.3, sagrado: -0.3 },
    drops: [{ id: 'mat_essencia', chance: 1, qty: [6, 9] }, { id: 'u_coracao_vazio', chance: 0.7 }],
    look: { body: 'devorador', color: '#140828', accent: '#a060ff', eye: '#ffe0ff', scale: 1 } }),
];

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(list.map((x) => [x.id, x]));
export const ENEMY_LIST = list;
