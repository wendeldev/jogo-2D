import type { ClassId, EquipSlot, ItemBase, Rarity, StatMods, WeaponType } from '../sim/types';

/**
 * Banco de itens. Equipamentos são gerados por tabelas de "tiers" (material x nível) para
 * garantir variedade; itens únicos (lendários) são definidos à mão no final.
 * `appearance.model` é lido pelo renderizador de personagens para montar a peça visual.
 */
const TIERS = [
  { key: 'ferro', adj: 'de Ferro', level: 1, color: '#9aa0a8', accent: '#5a4030' },
  { key: 'aco', adj: 'de Aço Temperado', level: 6, color: '#c0c8d0', accent: '#304a7a' },
  { key: 'prata', adj: 'de Prata Lunar', level: 11, color: '#e4ecf4', accent: '#5a7ad0' },
  { key: 'obsidiana', adj: 'de Obsidiana', level: 16, color: '#3a3044', accent: '#c04060' },
  { key: 'astral', adj: 'Astral', level: 21, color: '#f0d880', accent: '#60e0ff' },
];

const WEAPON_INFO: Record<WeaponType, { slot: EquipSlot; noun: string; cls: ClassId; models: string[]; mods: (t: number) => StatMods }> = {
  espada: { slot: 'arma', noun: 'Espada', cls: 'guerreiro', models: ['espada_curta', 'espada_larga', 'espada_runica', 'espada_serrilhada', 'espada_astral'], mods: (t) => ({ atk: 6 + t * 9, forca: t }) },
  cajado: { slot: 'arma', noun: 'Cajado', cls: 'mago', models: ['cajado_galho', 'cajado_orbe', 'cajado_cristal', 'cajado_chifre', 'cajado_astral'], mods: (t) => ({ mag: 7 + t * 10, intelecto: t, maxRes: t * 8 }) },
  arco: { slot: 'arma', noun: 'Arco', cls: 'arqueiro', models: ['arco_simples', 'arco_recurvo', 'arco_lunar', 'arco_espinhos', 'arco_astral'], mods: (t) => ({ atk: 5 + t * 9, velocidade: t }) },
  adagas: { slot: 'arma', noun: 'Adagas', cls: 'assassino', models: ['adagas_simples', 'adagas_curvas', 'adagas_lunares', 'adagas_presas', 'adagas_astrais'], mods: (t) => ({ atk: 5 + t * 8, crit: 0.01 * (t + 1) }) },
};

const ARMOR_INFO: Record<string, { slot: EquipSlot; noun: string; models: string[]; mods: (t: number) => StatMods; classes?: ClassId[] }> = {
  escudo: { slot: 'escudo', noun: 'Escudo', models: ['escudo_redondo', 'escudo_torre', 'escudo_lua', 'escudo_espinhos', 'escudo_astral'], mods: (t) => ({ def: 4 + t * 6, vitalidade: t }), classes: ['guerreiro'] },
  capacete: { slot: 'capacete', noun: 'Elmo', models: ['elmo_simples', 'elmo_crista', 'elmo_alado', 'elmo_chifres', 'elmo_coroa'], mods: (t) => ({ def: 2 + t * 3, maxHp: 10 + t * 12 }) },
  armadura: { slot: 'armadura', noun: 'Couraça', models: ['peitoral_couro', 'peitoral_malha', 'peitoral_placas', 'peitoral_espinhos', 'peitoral_astral'], mods: (t) => ({ def: 5 + t * 6, maxHp: 20 + t * 20 }) },
  luvas: { slot: 'luvas', noun: 'Manoplas', models: ['luvas_couro', 'luvas_malha', 'luvas_placas', 'luvas_garras', 'luvas_astrais'], mods: (t) => ({ def: 1 + t * 2, atkSpeedPct: 0.02 + t * 0.015 }) },
  botas: { slot: 'botas', noun: 'Grevas', models: ['botas_couro', 'botas_malha', 'botas_placas', 'botas_espinhos', 'botas_astrais'], mods: (t) => ({ def: 1 + t * 2, moveSpeedPct: 0.03 + t * 0.01 }) },
  anel: { slot: 'anel', noun: 'Anel', models: ['anel_simples', 'anel_gema', 'anel_lua', 'anel_rubi', 'anel_astral'], mods: (t) => ({ crit: 0.01 + t * 0.01, atk: t * 3, mag: t * 3 }) },
  amuleto: { slot: 'amuleto', noun: 'Amuleto', models: ['amuleto_osso', 'amuleto_gema', 'amuleto_lua', 'amuleto_olho', 'amuleto_astral'], mods: (t) => ({ maxHp: 15 + t * 15, resRegen: 0.5 + t * 0.5 }) },
};

const items: ItemBase[] = [];

TIERS.forEach((tier, t) => {
  for (const [w, info] of Object.entries(WEAPON_INFO) as [WeaponType, typeof WEAPON_INFO[WeaponType]][]) {
    items.push({
      id: `${w}_${tier.key}`, name: `${info.noun} ${tier.adj}`, kind: 'equip', slot: info.slot, weapon: w, classes: [info.cls],
      level: tier.level, value: 40 + t * t * 120 + t * 80, desc: `${info.noun} forjada(o) ${tier.adj.toLowerCase()}.`,
      mods: info.mods(t), appearance: { model: info.models[t], color: tier.color, accent: tier.accent },
    });
  }
  for (const [k, info] of Object.entries(ARMOR_INFO)) {
    items.push({
      id: `${k}_${tier.key}`, name: `${info.noun} ${tier.adj}`, kind: 'equip', slot: info.slot, classes: info.classes,
      level: tier.level, value: 30 + t * t * 90 + t * 60, desc: `${info.noun} ${tier.adj.toLowerCase()}.`,
      mods: info.mods(t), appearance: { model: info.models[t], color: tier.color, accent: tier.accent },
    });
  }
});

// Itens iniciais (nível 1, aparência simples)
items.push(
  { id: 'espada_ferro_ini', name: 'Espada de Treino', kind: 'equip', slot: 'arma', weapon: 'espada', classes: ['guerreiro'], level: 1, value: 10, desc: 'Lâmina gasta de treino.', mods: { atk: 4 }, appearance: { model: 'espada_curta', color: '#8a8a8a', accent: '#5a3a20' } },
  { id: 'escudo_madeira', name: 'Escudo de Tábuas', kind: 'equip', slot: 'escudo', classes: ['guerreiro'], level: 1, value: 8, desc: 'Tábuas presas com cravos.', mods: { def: 3 }, appearance: { model: 'escudo_redondo', color: '#7a5030', accent: '#8a8a8a' } },
  { id: 'armadura_couro', name: 'Gibão de Couro', kind: 'equip', slot: 'armadura', level: 1, value: 10, desc: 'Couro curtido reforçado.', mods: { def: 3, maxHp: 10 }, appearance: { model: 'peitoral_couro', color: '#6a4a30', accent: '#3a2a1a' } },
  { id: 'cajado_aprendiz', name: 'Cajado de Aprendiz', kind: 'equip', slot: 'arma', weapon: 'cajado', classes: ['mago'], level: 1, value: 10, desc: 'Galho de freixo com uma gema rachada.', mods: { mag: 5, maxRes: 5 }, appearance: { model: 'cajado_galho', color: '#6a4a2a', accent: '#60a0ff' } },
  { id: 'tunica_linho', name: 'Túnica de Linho Rúnico', kind: 'equip', slot: 'armadura', level: 1, value: 10, desc: 'Bordada com runas simples.', mods: { def: 2, maxRes: 10 }, appearance: { model: 'manto', color: '#2c3d7a', accent: '#c0c0ff' } },
  { id: 'arco_curto', name: 'Arco Curto de Teixo', kind: 'equip', slot: 'arma', weapon: 'arco', classes: ['arqueiro'], level: 1, value: 10, desc: 'Leve e confiável.', mods: { atk: 4 }, appearance: { model: 'arco_simples', color: '#7a5a30', accent: '#d0d0a0' } },
  { id: 'colete_cacador', name: 'Colete de Caçador', kind: 'equip', slot: 'armadura', level: 1, value: 10, desc: 'Couro leve com bolsos.', mods: { def: 2, moveSpeedPct: 0.03 }, appearance: { model: 'peitoral_couro', color: '#4a5a30', accent: '#2a2a1a' } },
  { id: 'adagas_ferro_ini', name: 'Par de Facas', kind: 'equip', slot: 'arma', weapon: 'adagas', classes: ['assassino'], level: 1, value: 10, desc: 'Facas balanceadas para arremesso.', mods: { atk: 4, crit: 0.02 }, appearance: { model: 'adagas_simples', color: '#9a9aa0', accent: '#3a2a3a' } },
);

// Lendários únicos (drops de chefes)
items.push(
  { id: 'u_lamina_aurora', name: 'Lâmina da Aurora Partida', kind: 'equip', slot: 'arma', weapon: 'espada', classes: ['guerreiro'], level: 12, value: 4000, unique: true, rarity: 'lendario', element: 'sagrado',
    desc: 'Forjada com um fragmento do primeiro amanhecer.', mods: { atk: 48, forca: 6, lifesteal: 0.03, resist: { sombra: 0.15 } }, appearance: { model: 'espada_runica', color: '#fff0c0', accent: '#ffb040', glow: '#ffd070' } },
  { id: 'u_cetro_vigilia', name: 'Cetro da Vigília Eterna', kind: 'equip', slot: 'arma', weapon: 'cajado', classes: ['mago'], level: 12, value: 4000, unique: true, rarity: 'lendario', element: 'raio',
    desc: 'Um olho cristalino que nunca se fecha.', mods: { mag: 55, intelecto: 6, cdr: 0.08, maxRes: 30 }, appearance: { model: 'cajado_cristal', color: '#d0e8ff', accent: '#6040ff', glow: '#80c0ff' } },
  { id: 'u_arco_vendaval', name: 'Arco do Vendaval Cativo', kind: 'equip', slot: 'arma', weapon: 'arco', classes: ['arqueiro'], level: 12, value: 4000, unique: true, rarity: 'lendario', element: 'raio',
    desc: 'A corda vibra com um trovão aprisionado.', mods: { atk: 45, velocidade: 6, atkSpeedPct: 0.12 }, appearance: { model: 'arco_lunar', color: '#c0ffe0', accent: '#40c0a0', glow: '#80ffd0' } },
  { id: 'u_presas_eclipse', name: 'Presas do Eclipse', kind: 'equip', slot: 'arma', weapon: 'adagas', classes: ['assassino'], level: 12, value: 4000, unique: true, rarity: 'lendario', element: 'sombra',
    desc: 'Duas lascas de uma lua que se apagou.', mods: { atk: 42, crit: 0.08, critDmg: 0.3 }, appearance: { model: 'adagas_presas', color: '#402050', accent: '#ff3060', glow: '#c040ff' } },
  { id: 'u_coroa_rei_cinzas', name: 'Coroa do Rei das Cinzas', kind: 'equip', slot: 'capacete', level: 20, value: 6000, unique: true, rarity: 'lendario',
    desc: 'Ainda quente ao toque.', mods: { def: 25, maxHp: 120, atkPct: 0.08, magPct: 0.08, resist: { fogo: 0.3 } }, appearance: { model: 'elmo_coroa', color: '#402020', accent: '#ff6020', glow: '#ff8030' } },
  { id: 'u_coracao_vazio', name: 'Coração do Vazio', kind: 'equip', slot: 'amuleto', level: 24, value: 8000, unique: true, rarity: 'lendario',
    desc: 'Pulsa no ritmo de outro mundo.', mods: { maxHp: 200, lifesteal: 0.04, cdr: 0.1, resist: { sombra: 0.25 } }, appearance: { model: 'amuleto_olho', color: '#100018', accent: '#a020ff', glow: '#c060ff' } },
);

// Consumíveis
items.push(
  { id: 'pocao_vida_p', name: 'Tônico de Seiva', kind: 'consumivel', level: 1, value: 15, stack: 20, desc: 'Recupera 35% da vida.', use: { type: 'heal', amount: 20, pct: 0.35 } },
  { id: 'pocao_vida_g', name: 'Elixir de Seiva Rubra', kind: 'consumivel', level: 10, value: 60, stack: 20, desc: 'Recupera 70% da vida.', use: { type: 'heal', amount: 60, pct: 0.7 } },
  { id: 'pocao_mana_p', name: 'Orvalho Arcano', kind: 'consumivel', level: 1, value: 15, stack: 20, desc: 'Recupera 50% do recurso da classe.', use: { type: 'restore', amount: 20, pct: 0.5 } },
  { id: 'elixir_furia', name: 'Elixir da Bravura', kind: 'consumivel', level: 5, value: 80, stack: 10, desc: '+25% de ataque por 30s.', use: { type: 'status', status: 'furia', time: 30, power: 0.25 } },
  { id: 'elixir_pedra', name: 'Infusão de Granito', kind: 'consumivel', level: 5, value: 80, stack: 10, desc: '+40% de defesa por 30s.', use: { type: 'status', status: 'fortificado', time: 30, power: 0.4 } },
  { id: 'elixir_vento', name: 'Essência de Brisa', kind: 'consumivel', level: 5, value: 70, stack: 10, desc: '+25% de velocidade por 30s.', use: { type: 'status', status: 'pressa', time: 30, power: 0.25 } },
  { id: 'antidoto', name: 'Antídoto de Raiz-Branca', kind: 'consumivel', level: 1, value: 20, stack: 20, desc: 'Remove efeitos negativos.', use: { type: 'cleanse' } },
  { id: 'pergaminho_retorno', name: 'Pergaminho de Retorno', kind: 'consumivel', level: 1, value: 40, stack: 10, desc: 'Retorna à vila.', use: { type: 'return' } },
);

// Materiais (ferreiro)
items.push(
  { id: 'mat_minerio', name: 'Minério Bruto', kind: 'material', level: 1, value: 6, stack: 99, desc: 'Usado para aprimorar equipamentos.' },
  { id: 'mat_couro', name: 'Couro Curtido', kind: 'material', level: 1, value: 5, stack: 99, desc: 'Retirado de feras.' },
  { id: 'mat_osso', name: 'Fragmento de Osso', kind: 'material', level: 1, value: 7, stack: 99, desc: 'Restos de mortos-vivos.' },
  { id: 'mat_ectoplasma', name: 'Ectoplasma', kind: 'material', level: 5, value: 14, stack: 99, desc: 'Resíduo espectral.' },
  { id: 'mat_atadura', name: 'Atadura Ancestral', kind: 'material', level: 8, value: 16, stack: 99, desc: 'Linho embalsamado.' },
  { id: 'mat_brasa', name: 'Brasa Infernal', kind: 'material', level: 12, value: 22, stack: 99, desc: 'Nunca se apaga.' },
  { id: 'mat_cristal', name: 'Cristal Etéreo', kind: 'material', level: 16, value: 30, stack: 99, desc: 'Vibra com magia pura.' },
  { id: 'mat_essencia', name: 'Essência Lendária', kind: 'material', level: 10, value: 250, stack: 99, desc: 'Rara. Necessária para aprimoramentos altos.' },
);

// Itens de missão
items.push(
  { id: 'q_selo_bosque', name: 'Selo de Raiz', kind: 'missao', level: 1, value: 0, stack: 99, desc: 'Fragmento do selo que protegia a vila.' },
  { id: 'q_lanterna', name: 'Lanterna do Coveiro', kind: 'missao', level: 1, value: 0, stack: 1, desc: 'Ainda acesa, depois de séculos.' },
  { id: 'q_flor_lunar', name: 'Flor Lunar', kind: 'missao', level: 1, value: 0, stack: 99, desc: 'Brilha apenas na sombra.' },
);

export const ITEMS: Record<string, ItemBase> = Object.fromEntries(items.map((i) => [i.id, i]));
export const ITEM_LIST = items;


export const RARITY_INFO: Record<Rarity, { name: string; color: string; mult: number; affixes: number; weight: number }> = {
  comum: { name: 'Comum', color: '#d8d8d8', mult: 1, affixes: 0, weight: 60 },
  incomum: { name: 'Incomum', color: '#5ad05a', mult: 1.15, affixes: 1, weight: 26 },
  raro: { name: 'Raro', color: '#4a90ff', mult: 1.3, affixes: 2, weight: 10 },
  epico: { name: 'Épico', color: '#b050ff', mult: 1.5, affixes: 3, weight: 3.4 },
  lendario: { name: 'Lendário', color: '#ff9a20', mult: 1.8, affixes: 4, weight: 0.6 },
};

export const SHOPS: Record<string, { name: string; stock: string[] }> = {
  mercadora: { name: 'Bazar da Ilsa', stock: ['pocao_vida_p', 'pocao_vida_g', 'pocao_mana_p', 'antidoto', 'pergaminho_retorno', 'elixir_furia', 'elixir_pedra', 'elixir_vento', 'anel_ferro', 'amuleto_ferro', 'anel_aco', 'amuleto_aco'] },
  ferreiro: { name: 'Forja do Bruno Malho', stock: [
    'espada_ferro', 'cajado_ferro', 'arco_ferro', 'adagas_ferro', 'escudo_ferro', 'capacete_ferro', 'armadura_ferro', 'luvas_ferro', 'botas_ferro',
    'espada_aco', 'cajado_aco', 'arco_aco', 'adagas_aco', 'escudo_aco', 'capacete_aco', 'armadura_aco', 'luvas_aco', 'botas_aco',
    'espada_prata', 'cajado_prata', 'arco_prata', 'adagas_prata', 'escudo_prata', 'capacete_prata', 'armadura_prata', 'luvas_prata', 'botas_prata',
    'mat_minerio'] },
};
