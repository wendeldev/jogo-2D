import { Rng } from '../core/rng';
import { ITEMS, ITEM_LIST, RARITY_INFO } from '../data/items';
import type { ClassId, EquipSlot, ItemBase, ItemInstance, Rarity, StatMods } from './types';
import { RARITIES } from './types';
import { addMods } from './stats';

let uidCounter = 0;
export function newUid(): string { uidCounter = (uidCounter + 1) % 1e9; return `${Date.now().toString(36)}${uidCounter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`; }

export function baseOf(inst: ItemInstance): ItemBase {
  const b = ITEMS[inst.baseId];
  if (!b) throw new Error(`Item base desconhecido: ${inst.baseId}`);
  return b;
}

/** Afixos aleatórios: cada um gera modificadores proporcionais ao nível do item. */
const AFFIXES: { name: string; slots?: EquipSlot[]; gen: (lvl: number, r: Rng) => StatMods }[] = [
  { name: 'Brutal', gen: (l, r) => ({ forca: Math.ceil(r.range(1, 2 + l * 0.25)) }) },
  { name: 'Robusto', gen: (l, r) => ({ vitalidade: Math.ceil(r.range(1, 2 + l * 0.25)) }) },
  { name: 'Ágil', gen: (l, r) => ({ velocidade: Math.ceil(r.range(1, 2 + l * 0.25)) }) },
  { name: 'Sábio', gen: (l, r) => ({ intelecto: Math.ceil(r.range(1, 2 + l * 0.25)) }) },
  { name: 'Firme', gen: (l, r) => ({ defesa: Math.ceil(r.range(1, 2 + l * 0.25)) }) },
  { name: 'Afiado', slots: ['arma', 'luvas', 'anel'], gen: (l, r) => ({ crit: +(r.range(0.01, 0.03) + l * 0.001).toFixed(3) }) },
  { name: 'Cruel', slots: ['arma', 'amuleto', 'anel'], gen: (_l, r) => ({ critDmg: +r.range(0.08, 0.2).toFixed(2) }) },
  { name: 'Vampírico', slots: ['arma', 'amuleto'], gen: (_l, r) => ({ lifesteal: +r.range(0.01, 0.025).toFixed(3) }) },
  { name: 'Veloz', slots: ['botas', 'luvas', 'arma'], gen: (_l, r) => ({ atkSpeedPct: +r.range(0.03, 0.08).toFixed(2) }) },
  { name: 'Vigoroso', gen: (l, r) => ({ maxHp: Math.round(r.range(8, 16) + l * 3) }) },
  { name: 'Ígneo', gen: (_l, r) => ({ resist: { fogo: +r.range(0.05, 0.15).toFixed(2) } }) },
  { name: 'Glacial', gen: (_l, r) => ({ resist: { gelo: +r.range(0.05, 0.15).toFixed(2) } }) },
  { name: 'Sombrio', gen: (_l, r) => ({ resist: { sombra: +r.range(0.05, 0.15).toFixed(2) } }) },
  { name: 'Rúnico', slots: ['arma', 'amuleto', 'anel', 'capacete'], gen: (_l, r) => ({ cdr: +r.range(0.02, 0.05).toFixed(3) }) },
  { name: 'Feroz', slots: ['arma', 'anel', 'luvas'], gen: (l, r) => ({ atk: Math.round(r.range(2, 5) + l * 0.8) }) },
  { name: 'Arcano', slots: ['arma', 'anel', 'amuleto', 'capacete'], gen: (l, r) => ({ mag: Math.round(r.range(2, 5) + l * 0.8) }) },
];

export function rollRarity(r: Rng, luck = 0): Rarity {
  return r.weighted(RARITIES, (k) => RARITY_INFO[k].weight * (k === 'comum' ? 1 : 1 + luck));
}

export function createItem(baseId: string, r: Rng, opts: { rarity?: Rarity; level?: number; qty?: number } = {}): ItemInstance {
  const base = ITEMS[baseId];
  if (!base) throw new Error(`Item desconhecido: ${baseId}`);
  const inst: ItemInstance = { uid: newUid(), baseId, qty: opts.qty ?? 1, rarity: base.rarity ?? opts.rarity ?? 'comum', level: Math.max(base.level, opts.level ?? base.level), upgrade: 0, affixes: {} };
  if (base.kind === 'equip' && !base.unique) {
    const n = RARITY_INFO[inst.rarity].affixes;
    const pool = AFFIXES.filter((a) => !a.slots || (base.slot && a.slots.includes(base.slot)));
    const names: string[] = [];
    for (let i = 0; i < n && pool.length; i++) {
      // sorteia sem reposição: repetir um afixo deixava o item com menos atributos que a raridade promete
      const a = pool.splice(Math.floor(r.next() * pool.length), 1)[0];
      names.push(a.name);
      addMods(inst.affixes, a.gen(inst.level, r));
    }
    if (names.length) inst.name = `${base.name} ${names[0]}`;
  }
  return inst;
}

/** Modificadores finais de um equipamento (base × raridade × aprimoramento + afixos). */
export function itemMods(inst: ItemInstance): StatMods {
  const base = baseOf(inst);
  const m: StatMods = {};
  const mult = (base.unique ? 1 : RARITY_INFO[inst.rarity].mult) * (1 + 0.1 * inst.upgrade);
  addMods(m, base.mods, mult);
  addMods(m, inst.affixes);
  // arredonda valores inteiros
  for (const k of ['atk', 'mag', 'def', 'maxHp', 'maxRes', 'forca', 'defesa', 'vitalidade', 'velocidade', 'intelecto'] as const) {
    if (m[k] !== undefined) m[k] = Math.round(m[k]!);
  }
  return m;
}

export function itemName(inst: ItemInstance): string {
  const n = inst.name ?? baseOf(inst).name;
  return inst.upgrade > 0 ? `${n} +${inst.upgrade}` : n;
}

export function itemValue(inst: ItemInstance): number {
  const b = baseOf(inst);
  return Math.round(b.value * (b.unique ? 1 : RARITY_INFO[inst.rarity].mult ** 2) * (1 + inst.upgrade * 0.25));
}
export function sellPrice(inst: ItemInstance): number { return Math.max(1, Math.floor(itemValue(inst) * 0.3)); }
export function buyPrice(baseId: string): number { return ITEMS[baseId].value; }

export function canEquip(classId: ClassId, level: number, inst: ItemInstance): { ok: boolean; reason?: string } {
  const b = baseOf(inst);
  if (b.kind !== 'equip' || !b.slot) return { ok: false, reason: 'Não é equipável' };
  if (b.classes && !b.classes.includes(classId)) return { ok: false, reason: 'Classe incompatível' };
  if (level < Math.min(b.level, inst.level)) return { ok: false, reason: `Requer nível ${Math.min(b.level, inst.level)}` };
  return { ok: true };
}

// ---------------------------------------------------------------- inventário
export interface Inventory { items: ItemInstance[]; capacity: number; gold: number }

export function newInventory(): Inventory { return { items: [], capacity: 48, gold: 0 }; }

export function countItem(inv: Inventory, baseId: string): number {
  return inv.items.filter((i) => i.baseId === baseId).reduce((a, i) => a + i.qty, 0);
}

/** Adiciona item; empilha se possível. Retorna false se não houver espaço. */
export function addItem(inv: Inventory, inst: ItemInstance): boolean {
  const base = baseOf(inst);
  if (base.stack && base.stack > 1) {
    let qty = inst.qty;
    // tudo ou nada: uma entrada parcial entregaria itens de graça (loja) ou duplicados (coleta)
    let room = (inv.capacity - inv.items.length) * base.stack;
    for (const it of inv.items) if (it.baseId === inst.baseId) room += Math.max(0, base.stack - it.qty);
    if (room < qty) return false;
    for (const it of inv.items) {
      if (it.baseId !== inst.baseId || it.qty >= base.stack) continue;
      const add = Math.min(qty, base.stack - it.qty); it.qty += add; qty -= add;
      if (qty <= 0) return true;
    }
    while (qty > 0) {
      if (inv.items.length >= inv.capacity) return false;
      const add = Math.min(qty, base.stack);
      inv.items.push({ ...inst, uid: newUid(), qty: add }); qty -= add;
    }
    return true;
  }
  if (inv.items.length >= inv.capacity) return false;
  inv.items.push(inst); return true;
}

export function removeItem(inv: Inventory, uid: string, qty = 1): ItemInstance | null {
  const i = inv.items.findIndex((x) => x.uid === uid);
  if (i < 0) return null;
  const it = inv.items[i];
  if (it.qty > qty) { it.qty -= qty; return { ...it, qty }; }
  inv.items.splice(i, 1); return it;
}

export function removeByBase(inv: Inventory, baseId: string, qty: number): boolean {
  if (countItem(inv, baseId) < qty) return false;
  for (let i = inv.items.length - 1; i >= 0 && qty > 0; i--) {
    const it = inv.items[i]; if (it.baseId !== baseId) continue;
    const take = Math.min(qty, it.qty); it.qty -= take; qty -= take;
    if (it.qty <= 0) inv.items.splice(i, 1);
  }
  return true;
}

// ---------------------------------------------------------------- ferreiro
export const MAX_UPGRADE = 10;
export function upgradeCost(inst: ItemInstance): { gold: number; minerio: number; essencia: number; chance: number } {
  const u = inst.upgrade;
  return {
    gold: Math.round(itemValue(inst) * 0.25 + 30 * (u + 1) ** 2),
    minerio: 2 + u * 2,
    essencia: u >= 6 ? u - 5 : 0,
    chance: u < 4 ? 1 : Math.max(0.3, 1 - (u - 3) * 0.12),
  };
}

export function tryUpgrade(inv: Inventory, inst: ItemInstance, r: Rng): { ok: boolean; success?: boolean; reason?: string } {
  if (baseOf(inst).kind !== 'equip') return { ok: false, reason: 'Somente equipamentos' };
  if (inst.upgrade >= MAX_UPGRADE) return { ok: false, reason: 'Aprimoramento máximo' };
  const c = upgradeCost(inst);
  if (inv.gold < c.gold) return { ok: false, reason: 'Ouro insuficiente' };
  if (countItem(inv, 'mat_minerio') < c.minerio) return { ok: false, reason: `Requer ${c.minerio} Minério Bruto` };
  if (countItem(inv, 'mat_essencia') < c.essencia) return { ok: false, reason: `Requer ${c.essencia} Essência Lendária` };
  inv.gold -= c.gold; removeByBase(inv, 'mat_minerio', c.minerio); if (c.essencia) removeByBase(inv, 'mat_essencia', c.essencia);
  const success = r.next() < c.chance;
  if (success) inst.upgrade++;
  return { ok: true, success };
}

/** Reforja: rola afixos de novo mantendo raridade. */
export function reforgeCost(inst: ItemInstance): { gold: number; material: string; qty: number } {
  return { gold: Math.round(itemValue(inst) * 0.4 + 50), material: 'mat_essencia', qty: 1 };
}
export function tryReforge(inv: Inventory, inst: ItemInstance, r: Rng): { ok: boolean; reason?: string } {
  const b = baseOf(inst);
  if (b.kind !== 'equip' || b.unique) return { ok: false, reason: 'Não pode ser reforjado' };
  if (inst.rarity === 'comum') return { ok: false, reason: 'Itens comuns não têm afixos' };
  const c = reforgeCost(inst);
  if (inv.gold < c.gold) return { ok: false, reason: 'Ouro insuficiente' };
  if (countItem(inv, c.material) < c.qty) return { ok: false, reason: 'Requer Essência Lendária' };
  inv.gold -= c.gold; removeByBase(inv, c.material, c.qty);
  const fresh = createItem(inst.baseId, r, { rarity: inst.rarity, level: inst.level });
  inst.affixes = fresh.affixes; inst.name = fresh.name;
  return { ok: true };
}

/** Escolhe uma base de equipamento aleatória adequada ao nível (drops). */
export function randomEquipBase(r: Rng, level: number, preferClass?: ClassId): ItemBase {
  const pool = ITEM_LIST.filter((b) => b.kind === 'equip' && !b.unique && b.level <= level + 2 && b.level >= level - 9 && !b.id.endsWith('_ini') && b.id !== 'escudo_madeira' && b.id !== 'armadura_couro' && b.id !== 'tunica_linho' && b.id !== 'colete_cacador' && b.id !== 'arco_curto' && b.id !== 'cajado_aprendiz');
  const fav = preferClass ? pool.filter((b) => !b.classes || b.classes.includes(preferClass)) : pool;
  const src = fav.length && r.chance(0.7) ? fav : pool;
  return src.length ? r.pick(src) : ITEMS['anel_ferro'];
}
