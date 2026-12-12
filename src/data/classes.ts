import type { ClassDef, ClassId } from '../sim/types';

/**
 * Classes jogáveis. Para adicionar uma classe nova: crie a entrada aqui, as habilidades em
 * skills.ts (com classId correspondente) e itens iniciais em items.ts. O restante do jogo
 * (árvore, HUD, render) lê tudo destes dados.
 */
export const CLASSES: Record<ClassId, ClassDef> = {
  guerreiro: {
    id: 'guerreiro', name: 'Guerreiro', title: 'Vanguarda de Ferro',
    desc: 'Combatente corpo a corpo resistente. Usa espada e escudo, acumula Fúria ao causar e sofrer dano.',
    weapon: 'espada', canShield: true, ranged: false,
    resource: { name: 'Fúria', color: '#e0503a', max: 100, regen: -1.5, onHit: 6, onDamaged: 8 },
    baseAttr: { forca: 8, defesa: 7, vitalidade: 8, velocidade: 4, intelecto: 2 },
    growth: { forca: 1.2, defesa: 1, vitalidade: 1.1, velocidade: 0.4, intelecto: 0.2 },
    combo: [
      { mult: 1.0, w: 1.9, h: 1.5, ox: 0.9, time: 0.32, kb: 3 },
      { mult: 1.15, w: 2.0, h: 1.6, ox: 0.95, time: 0.34, kb: 3.5 },
      { mult: 1.7, w: 2.4, h: 1.9, ox: 1.05, time: 0.48, kb: 8 },
    ],
    skills: ['g_investida', 'g_giro', 'g_brado', 'g_terremoto', 'g_couraca', 'g_sede', 'g_bastiao', 'g_julgamento'],
    palette: { skin: '#d9a982', hair: '#4a2f1d', cloth: '#7a2e24', accent: '#c9a24a' },
    startItems: ['espada_ferro_ini', 'escudo_madeira', 'armadura_couro', 'pocao_vida_p', 'pocao_vida_p', 'pocao_vida_p'],
  },
  mago: {
    id: 'mago', name: 'Mago', title: 'Tecelão de Runas',
    desc: 'Conjurador à distância com magias elementais de área. Frágil, mas devastador.',
    weapon: 'cajado', canShield: false, ranged: true,
    resource: { name: 'Mana', color: '#3f7fe8', max: 120, regen: 6, onHit: 1, onDamaged: 0 },
    baseAttr: { forca: 2, defesa: 3, vitalidade: 5, velocidade: 5, intelecto: 10 },
    growth: { forca: 0.2, defesa: 0.5, vitalidade: 0.8, velocidade: 0.5, intelecto: 1.5 },
    combo: [
      { mult: 0.9, w: 0, h: 0, ox: 0.6, time: 0.36, kb: 2, projectile: 'orbe_arcano' },
      { mult: 0.9, w: 0, h: 0, ox: 0.6, time: 0.36, kb: 2, projectile: 'orbe_arcano' },
      { mult: 1.4, w: 0, h: 0, ox: 0.6, time: 0.5, kb: 5, projectile: 'orbe_arcano_grande' },
    ],
    skills: ['m_bola_fogo', 'm_lanca_gelo', 'm_corrente', 'm_meteoro', 'm_fluxo', 'm_escudo_arcano', 'm_dominio', 'm_cataclismo'],
    palette: { skin: '#e8c4a0', hair: '#d8d8e8', cloth: '#2c3d7a', accent: '#8fd0ff' },
    startItems: ['cajado_aprendiz', 'tunica_linho', 'pocao_vida_p', 'pocao_mana_p', 'pocao_mana_p'],
  },
  arqueiro: {
    id: 'arqueiro', name: 'Arqueiro', title: 'Olho do Vento',
    desc: 'Atirador ágil que mantém distância, controla o campo com flechas especiais e armadilhas.',
    weapon: 'arco', canShield: false, ranged: true,
    resource: { name: 'Foco', color: '#5fbf4a', max: 100, regen: 5, onHit: 3, onDamaged: 0 },
    baseAttr: { forca: 6, defesa: 4, vitalidade: 6, velocidade: 8, intelecto: 3 },
    growth: { forca: 1, defesa: 0.6, vitalidade: 0.8, velocidade: 1.1, intelecto: 0.3 },
    combo: [
      { mult: 0.85, w: 0, h: 0, ox: 0.6, time: 0.3, kb: 1.5, projectile: 'flecha' },
      { mult: 0.85, w: 0, h: 0, ox: 0.6, time: 0.3, kb: 1.5, projectile: 'flecha' },
      { mult: 1.3, w: 0, h: 0, ox: 0.6, time: 0.42, kb: 4, projectile: 'flecha_pesada' },
    ],
    skills: ['a_tiro_triplo', 'a_flecha_perfurante', 'a_salto_recuo', 'a_chuva', 'a_olho_aguia', 'a_veneno', 'a_vento', 'a_tempestade'],
    palette: { skin: '#c89070', hair: '#2a4a2a', cloth: '#3f6a34', accent: '#d0c070' },
    startItems: ['arco_curto', 'colete_cacador', 'pocao_vida_p', 'pocao_vida_p', 'pocao_vida_p'],
  },
  assassino: {
    id: 'assassino', name: 'Assassino', title: 'Lâmina Silenciosa',
    desc: 'Ataques rápidos com adagas, mobilidade extrema, críticos e sangramento.',
    weapon: 'adagas', canShield: false, ranged: false,
    resource: { name: 'Energia', color: '#d6c23a', max: 100, regen: 12, onHit: 2, onDamaged: 0 },
    baseAttr: { forca: 7, defesa: 4, vitalidade: 6, velocidade: 9, intelecto: 2 },
    growth: { forca: 1, defesa: 0.5, vitalidade: 0.8, velocidade: 1.3, intelecto: 0.2 },
    combo: [
      { mult: 0.7, w: 1.5, h: 1.3, ox: 0.75, time: 0.2, kb: 1.5 },
      { mult: 0.75, w: 1.5, h: 1.3, ox: 0.75, time: 0.2, kb: 1.5 },
      { mult: 0.8, w: 1.6, h: 1.4, ox: 0.8, time: 0.22, kb: 2 },
      { mult: 1.4, w: 2.0, h: 1.6, ox: 0.9, time: 0.34, kb: 6 },
    ],
    skills: ['s_passo_sombrio', 's_leque', 's_hemorragia', 's_danca', 's_furtividade', 's_letalidade', 's_evasao', 's_mil_cortes'],
    palette: { skin: '#b88a6a', hair: '#1a1a22', cloth: '#2a2234', accent: '#9a3ad0' },
    startItems: ['adagas_ferro_ini', 'colete_cacador', 'pocao_vida_p', 'pocao_vida_p', 'pocao_vida_p'],
  },
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
