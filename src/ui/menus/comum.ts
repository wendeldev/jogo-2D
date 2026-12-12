// Utilitários compartilhados pelas telas de menu: formatação, ícones e pequenos blocos de HTML.
import { ITEMS, RARITY_INFO } from '../../data/items';
import { baseOf, itemName } from '../../sim/items';
import type { AttrKey, Element, EquipSlot, ItemBase, ItemInstance, NpcDef, Rarity, StatMods } from '../../sim/types';

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export const ATTR_KEYS: AttrKey[] = ['forca', 'defesa', 'vitalidade', 'velocidade', 'intelecto'];
export const ATTR_NOMES: Record<AttrKey, string> = { forca: 'Força', defesa: 'Defesa', vitalidade: 'Vitalidade', velocidade: 'Velocidade', intelecto: 'Intelecto' };
export const ATTR_ICONES: Record<AttrKey, string> = { forca: '✊', defesa: '⛨', vitalidade: '♥', velocidade: '➶', intelecto: '✦' };
export const ATTR_DESC: Record<AttrKey, string> = {
  forca: '+2,2 de ataque físico',
  defesa: '+1,8 de defesa',
  vitalidade: '+14 de vida e regeneração',
  velocidade: 'Crítico, movimento e vel. de ataque',
  intelecto: '+2,4 de magia e +2 de recurso',
};

export const ELEM_NOMES: Record<Element, string> = { fisico: 'Físico', fogo: 'Fogo', gelo: 'Gelo', raio: 'Raio', sagrado: 'Sagrado', sombra: 'Sombra', veneno: 'Veneno' };
export const ELEM_ICONES: Record<Element, string> = { fisico: '⚔', fogo: '🔥', gelo: '❄', raio: '⚡', sagrado: '☀', sombra: '☾', veneno: '☠' };
export const ELEM_CORES: Record<Element, string> = { fisico: '#d0d0d0', fogo: '#ff9040', gelo: '#a0e8ff', raio: '#d0b0ff', sagrado: '#fff0a0', sombra: '#c080ff', veneno: '#90e060' };

export const SLOT_NOMES: Record<EquipSlot, string> = { arma: 'Arma', escudo: 'Escudo', capacete: 'Capacete', armadura: 'Armadura', luvas: 'Luvas', botas: 'Botas', anel: 'Anel', amuleto: 'Amuleto' };
export const SLOT_ICONES: Record<EquipSlot, string> = { arma: '🗡️', escudo: '🛡️', capacete: '🪖', armadura: '🥋', luvas: '🧤', botas: '🥾', anel: '💍', amuleto: '📿' };
const ARMA_ICONES: Record<string, string> = { espada: '🗡️', cajado: '🪄', arco: '🏹', adagas: '🔪' };
const ITEM_ICONES: Record<string, string> = {
  pocao_vida_p: '🧪', pocao_vida_g: '🍷', pocao_mana_p: '💧', elixir_furia: '⚗️', elixir_pedra: '🪨', elixir_vento: '🌬️',
  antidoto: '🌿', pergaminho_retorno: '📜',
  mat_minerio: '⛏️', mat_couro: '🟫', mat_osso: '🦴', mat_ectoplasma: '👻', mat_atadura: '🩹', mat_brasa: '🔥', mat_cristal: '💎', mat_essencia: '✨',
  q_selo_bosque: '🌱', q_lanterna: '🏮', q_flor_lunar: '🌸',
};
export const KIND_NOMES: Record<ItemBase['kind'], string> = { equip: 'Equipamento', consumivel: 'Consumível', material: 'Material', missao: 'Item de missão' };

export function iconeBase(b: ItemBase): string {
  if (ITEM_ICONES[b.id]) return ITEM_ICONES[b.id];
  if (b.kind === 'equip' && b.slot) return b.slot === 'arma' && b.weapon ? ARMA_ICONES[b.weapon] : SLOT_ICONES[b.slot];
  return b.kind === 'consumivel' ? '🧴' : b.kind === 'material' ? '🔩' : '❔';
}
export const iconeItem = (it: ItemInstance): string => iconeBase(baseOf(it));
export const corRaridade = (r: Rarity): string => RARITY_INFO[r].color;
export const RARIDADE_ORDEM: Rarity[] = ['comum', 'incomum', 'raro', 'epico', 'lendario'];

// ------------------------------------------------------------ modificadores
const MOD_NOMES: Record<string, string> = {
  forca: 'Força', defesa: 'Defesa', vitalidade: 'Vitalidade', velocidade: 'Velocidade', intelecto: 'Intelecto',
  maxHp: 'Vida', maxRes: 'Recurso', atk: 'Ataque', mag: 'Magia', def: 'Armadura',
  crit: 'Chance crítica', critDmg: 'Dano crítico', moveSpeedPct: 'Vel. de movimento', atkSpeedPct: 'Vel. de ataque',
  hpRegen: 'Regeneração de vida', resRegen: 'Regeneração de recurso', lifesteal: 'Roubo de vida', cdr: 'Redução de recarga',
  atkPct: 'Ataque', magPct: 'Magia', defPct: 'Defesa', maxHpPct: 'Vida',
};
const PCT = new Set(['crit', 'critDmg', 'moveSpeedPct', 'atkSpeedPct', 'lifesteal', 'cdr', 'atkPct', 'magPct', 'defPct', 'maxHpPct']);
const ORDEM_MODS = ['atk', 'mag', 'def', 'maxHp', 'maxRes', 'forca', 'defesa', 'vitalidade', 'velocidade', 'intelecto', 'atkPct', 'magPct', 'defPct', 'maxHpPct', 'crit', 'critDmg', 'atkSpeedPct', 'moveSpeedPct', 'lifesteal', 'cdr', 'hpRegen', 'resRegen'];

/** Achata modificadores em pares chave/valor (resistências viram "resist.fogo"). */
export function achatar(m: StatMods): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of ORDEM_MODS) { const v = (m as Record<string, number | undefined>)[k]; if (v) out.set(k, v); }
  for (const [e, v] of Object.entries(m.resist ?? {})) if (v) out.set(`resist.${e}`, v as number);
  return out;
}
export function nomeMod(k: string): string {
  if (k.startsWith('resist.')) return `Resist. ${ELEM_NOMES[k.slice(7) as Element] ?? k.slice(7)}`;
  return MOD_NOMES[k] ?? k;
}
export function valorMod(k: string, v: number, sinal = true): string {
  const s = sinal && v > 0 ? '+' : '';
  if (PCT.has(k) || k.startsWith('resist.')) return `${s}${fmtNum(v * 100)}%`;
  if (k === 'hpRegen' || k === 'resRegen') return `${s}${fmtNum(v)}/s`;
  return `${s}${fmtNum(v)}`;
}
export function fmtNum(v: number): string {
  const r = Math.abs(v) >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  return r.toLocaleString('pt-BR');
}

/** Lista de modificadores; com `contra`, mostra diferença (verde/vermelho) em relação ao item equipado. */
export function listaMods(m: StatMods, contra?: StatMods | null): string {
  const a = achatar(m);
  const b = contra ? achatar(contra) : null;
  const chaves = new Set([...a.keys(), ...(b ? b.keys() : [])]);
  if (!chaves.size) return '<p class="mn-suave">Sem atributos.</p>';
  let h = '<ul class="mn-mods">';
  for (const k of chaves) {
    const v = a.get(k) ?? 0;
    let dif = '';
    if (b) {
      const d = v - (b.get(k) ?? 0);
      if (Math.abs(d) > 1e-6) dif = `<em class="${d > 0 ? 'melhor' : 'pior'}">${d > 0 ? '▲' : '▼'} ${valorMod(k, Math.abs(d), false)}</em>`;
    }
    h += `<li class="${v === 0 ? 'zero' : ''}"><span>${nomeMod(k)}</span><b>${v === 0 ? '—' : valorMod(k, v)}</b>${dif}</li>`;
  }
  return h + '</ul>';
}

export function tempo(seg: number): string {
  const s = Math.floor(seg), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
export const ouro = (n: number): string => `<span class="mn-moeda">◉</span> ${Math.floor(n).toLocaleString('pt-BR')}`;

/** Célula de item para grades (inventário, forja, loja). */
export function celulaItem(it: ItemInstance, opts: { acao: string; sel?: boolean; aviso?: boolean; extra?: string } = { acao: '' }): string {
  const b = baseOf(it);
  return `<button class="mn-it${opts.sel ? ' sel' : ''}${opts.aviso ? ' bloq' : ''}" style="--rc:${corRaridade(it.rarity)}" data-a="${opts.acao}" data-v="${it.uid}" aria-label="${esc(itemName(it))}">
    <span class="ic">${iconeBase(b)}</span>${it.qty > 1 ? `<b class="qt">${it.qty}</b>` : ''}${it.upgrade > 0 ? `<i class="up">+${it.upgrade}</i>` : ''}${b.kind === 'equip' ? `<small class="nv">${it.level}</small>` : ''}${opts.extra ?? ''}</button>`;
}

/** Nome colorido pela raridade. */
export const nomeItem = (it: ItemInstance): string => `<b class="mn-nome" style="color:${corRaridade(it.rarity)}">${esc(itemName(it))}</b>`;
export const nomeBase = (id: string): string => ITEMS[id]?.name ?? id;

/** Retrato de NPC desenhado só com CSS (cabeça, cabelo, roupa e acessório). */
export function retratoNpc(n: NpcDef): string {
  return `<div class="mn-retrato ch-${esc(n.look.hat ?? 'nada')}" style="--pele:${n.look.skin};--cabelo:${n.look.hair};--roupa:${n.look.cloth}"><i class="corpo"></i><i class="cabeca"></i><i class="cabelo"></i><i class="chapeu"></i></div>`;
}

export function barra(frac: number, cor: string, texto = ''): string {
  return `<div class="mn-barra"><i style="width:${Math.max(0, Math.min(1, frac)) * 100}%;background:${cor}"></i><span>${texto}</span></div>`;
}
