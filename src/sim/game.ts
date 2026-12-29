import { EventBus } from '../core/events';
import { Rng } from '../core/rng';
import { CLASSES } from '../data/classes';
import { ENEMIES } from '../data/enemies';
import { ITEMS, RARITY_INFO, SHOPS } from '../data/items';
import { NPCS } from '../data/npcs';
import { QUESTS } from '../data/quests';
import { REGIONS, REGION_BY_ID, allStageIds, stageIds } from '../data/regions';
import { SKILLS } from '../data/skills';
import type { Enemy } from './actor';
import { MAX_UPGRADE, addItem, buyPrice, canEquip, baseOf, countItem, createItem, itemMods, itemName, newInventory, newUid, randomEquipBase, removeItem, rollRarity, sellPrice, tryReforge, tryUpgrade, type Inventory } from './items';
import { generateLevel } from './levelgen';
import { makeBody } from './physics';
import { PlayerActor, PlayerController, emptyInput, type InputState } from './player';
import { MAX_LEVEL, gainXp, levelAttributes, xpToNext } from './progression';
import { QuestLog } from './quests';
import { addMods, deriveStats, statusMods } from './stats';
import type { Attributes, AttrKey, ClassId, EquipSlot, ItemInstance, LevelData, QuestState, Rarity, StatMods } from './types';
import { EQUIP_SLOTS } from './types';
import { World, type ChestState, type Pickup, type WorldHooks } from './world';

export const SAVE_VERSION = 1;

/** Tudo o que é salvo entre sessões. */
export interface PlayerData {
  version: number;
  name: string; classId: ClassId;
  level: number; xp: number; attrPoints: number; skillPoints: number;
  alloc: Attributes;
  skills: Record<string, number>;
  hotbar: (string | null)[];
  inv: Inventory;
  equip: Partial<Record<EquipSlot, ItemInstance>>;
  quests: Record<string, QuestState>;
  flags: Record<string, boolean>;
  levelId: string;
  stats: { kills: number; deaths: number; playtime: number; bosses: string[]; secrets: number; chests: number };
  settings: { quality: 'baixa' | 'media' | 'alta'; music: number; sfx: number; showFps: boolean };
}

export function newPlayerData(classId: ClassId, name: string): PlayerData {
  const cls = CLASSES[classId];
  const d: PlayerData = {
    version: SAVE_VERSION, name, classId, level: 1, xp: 0, attrPoints: 0, skillPoints: 1,
    alloc: { forca: 0, defesa: 0, vitalidade: 0, velocidade: 0, intelecto: 0 },
    skills: {}, hotbar: [cls.skills[0], null, null, null, null],
    inv: newInventory(), equip: {}, quests: {}, flags: {}, levelId: 'vila',
    stats: { kills: 0, deaths: 0, playtime: 0, bosses: [], secrets: 0, chests: 0 },
    settings: { quality: 'media', music: 0.6, sfx: 0.8, showFps: false },
  };
  d.skills[cls.skills[0]] = 1; d.skillPoints = 0;
  d.inv.gold = 50;
  const r = new Rng(Date.now() & 0xffff);
  for (const id of cls.startItems) {
    const it = createItem(id, r);
    const b = ITEMS[id];
    if (b.kind === 'equip' && b.slot && !d.equip[b.slot]) d.equip[b.slot] = it; else addItem(d.inv, it);
  }
  return d;
}

export type Screen = 'jogo' | 'dialogo' | 'loja' | 'ferreiro' | 'mapa' | 'menu';

/**
 * Fachada do jogo: mantém PlayerData, cria Worlds, trata consequências (XP, drops, missões)
 * e expõe a API usada pela interface. Não depende de Babylon nem do DOM.
 */
export class Game implements WorldHooks {
  data: PlayerData;
  events = new EventBus();
  world!: World;
  player!: PlayerActor;
  ctrl!: PlayerController;
  quests = new QuestLog();
  rng = new Rng((Date.now() ^ 0x9e3779b9) >>> 0);
  input: InputState = emptyInput();
  paused = false;
  levelData!: LevelData;
  /** pedido de UI gerado pela simulação (abrir loja, diálogo, mapa) */
  uiRequest: { kind: 'npc'; npc: string } | { kind: 'mapa' } | null = null;
  respawnTimer = 0;

  constructor(data: PlayerData) {
    this.data = data;
    this.quests.states = data.quests;
    this.enterLevel(data.levelId === 'mapa' ? 'vila' : data.levelId, true);
  }

  // ------------------------------------------------------------ atributos
  get cls() { return CLASSES[this.data.classId]; }

  totalMods(): StatMods {
    const m: StatMods = {};
    for (const it of Object.values(this.data.equip)) if (it) addMods(m, itemMods(it));
    for (const [id, rank] of Object.entries(this.data.skills)) { const s = SKILLS[id]; if (s?.type === 'passiva' && rank > 0) addMods(m, s.passive, rank); }
    if (this.player) addMods(m, statusMods(this.player.statuses));
    return m;
  }

  baseAttributes(): Attributes {
    const a = levelAttributes(this.cls.baseAttr, this.cls.growth, this.data.level);
    for (const k of Object.keys(a) as AttrKey[]) a[k] += this.data.alloc[k];
    return a;
  }

  computeStats() {
    return deriveStats(this.baseAttributes(), this.data.level, this.totalMods(), this.cls.resource.max, this.cls.resource.regen > 0 ? this.cls.resource.regen : 0);
  }

  /** Recalcula atributos do ator (após equipar, subir de nível, buffs...). */
  refreshStats(): void {
    if (!this.player || this.player.dead) return;
    const old = this.player.stats;
    const s = this.computeStats();
    const hpFrac = this.player.hp / old.maxHp;
    this.player.stats = s;
    this.player.hp = Math.min(s.maxHp, Math.max(1, Math.round(hpFrac * s.maxHp)));
    this.player.res = Math.min(s.maxRes, this.player.res);
    this.player.hasShield = !!this.data.equip.escudo;
    this.player.weaponElement = (this.data.equip.arma && baseOf(this.data.equip.arma).element) || 'fisico';
  }

  // ------------------------------------------------------------ fases
  enterLevel(id: string, initial = false, from?: string): void {
    if (id === 'mapa') { this.uiRequest = { kind: 'mapa' }; return; }
    const level = generateLevel(id);
    this.levelData = level;
    this.data.levelId = id;
    const prevHp = this.player && !this.player.dead ? this.player.hp : -1;
    const prevRes = this.player ? this.player.res : -1;
    const prevStatuses = this.player ? this.player.statuses.filter((s) => s.time < 100) : [];
    this.world = new World(level, this.events, this);
    const stats = this.computeStats();
    // entrada: vindo de uma fase posterior, nasce no portal de saída
    let sx = level.spawn.x, sy = level.spawn.y;
    if (from) {
      const back = level.portals.find((p) => p.to === from);
      if (back) { sx = back.x + (back.x > level.width / 2 ? -2 : 2); sy = back.y; }
    }
    this.player = new PlayerActor(this.cls, makeBody(sx, sy + 0.05, 0.8, 1.8), stats, this.data.name);
    this.player.statuses = prevStatuses;
    if (prevHp > 0) this.player.hp = Math.min(stats.maxHp, prevHp);
    if (prevRes >= 0) this.player.res = prevRes;
    if (level.isTown) { this.player.hp = stats.maxHp; this.player.res = this.cls.resource.regen < 0 ? 0 : stats.maxRes; }
    this.world.player = this.player;
    this.ctrl = new PlayerController(this.player);
    // botões ainda segurados não contam como um novo toque na fase nova
    this.ctrl.prev = { ...this.input, skills: [...this.input.skills] };
    this.ctrl.ranks = this.data.skills; this.ctrl.hotbar = this.data.hotbar;
    this.ctrl.onPotion = () => this.quickPotion();
    this.ctrl.onInteract = () => this.interact();
    this.refreshStats();
    if (!initial) this.events.emit({ type: 'levelChange', id });
    this.events.emit({ type: 'toast', text: level.name, kind: 'info' });
    for (const q of this.quests.onReach(id)) this.questChanged(q);
    this.save();
  }

  /** Fases liberadas para o mapa do mundo. */
  unlockedStages(): string[] {
    const out: string[] = [];
    for (const r of REGIONS) {
      if (!this.isRegionUnlocked(r.id)) continue;
      const ids = stageIds(r);
      for (let i = 0; i < ids.length; i++) {
        if (i === 0 || this.data.flags[`visit:${ids[i]}`] || this.data.flags[`visit:${ids[i - 1]}`]) out.push(ids[i]);
      }
    }
    return out;
  }
  isRegionUnlocked(id: string): boolean { const r = REGION_BY_ID[id]; return !r.reqQuest || this.quests.isDone(r.reqQuest); }

  // ------------------------------------------------------------ laço
  update(dt: number): void {
    if (this.paused) return;
    this.data.stats.playtime += dt;
    this.data.flags[`visit:${this.data.levelId}`] = true;
    const stBefore = this.statusKey();
    this.world.update(dt, (d) => this.ctrl.update(this.world, this.input, d));
    if (this.statusKey() !== stBefore) this.refreshStats();
    if (this.player.dead) {
      this.respawnTimer += dt;
      if (this.respawnTimer > 2.5) this.respawn();
    }
  }

  /** Assinatura dos efeitos ativos: muda quando um entra, sai ou é renovado com outra força. */
  private statusKey(): string {
    let k = '';
    for (const s of this.player.statuses) if (s.id !== 'barreira') k += `${s.id}:${s.power};`;
    return k;
  }

  private respawn(): void {
    this.respawnTimer = 0;
    const lost = Math.floor(this.data.inv.gold * 0.1);
    this.data.inv.gold -= lost;
    this.data.stats.deaths++;
    const target = this.data.levelId;
    this.player = undefined as unknown as PlayerActor;
    this.enterLevel(target);
    this.player.hp = this.player.stats.maxHp * 0.6;
    this.player.invuln = 2;
    this.events.emit({ type: 'toast', text: lost > 0 ? `Você ressurgiu. Perdeu ${lost} de ouro.` : 'Você ressurgiu.', kind: 'warn' });
  }

  // ------------------------------------------------------------ interação
  interact(): void {
    const it = this.world.nearestInteractable();
    if (!it) return;
    if (it.kind === 'chest') { this.world.openChest(it.chest); return; }
    if (it.kind === 'npc') {
      this.uiRequest = { kind: 'npc', npc: it.id };
      for (const q of this.quests.onTalk(it.id)) this.questChanged(q);
      this.events.emit({ type: 'sfx', name: 'talk' });
      return;
    }
    const portal = it.portal;
    if (this.world.portalsLocked[portal.id]) { this.events.emit({ type: 'toast', text: 'Selado. Derrote o guardião desta área.', kind: 'warn' }); this.events.emit({ type: 'sfx', name: 'ui_error' }); return; }
    this.events.emit({ type: 'sfx', name: 'portal' });
    this.events.emit({ type: 'fx', name: 'portal', x: portal.x, y: portal.y });
    const from = this.data.levelId;
    this.enterLevel(portal.to, false, from);
  }

  travel(stageId: string): boolean {
    if (stageId !== 'vila' && !this.unlockedStages().includes(stageId)) return false;
    this.uiRequest = null;
    this.enterLevel(stageId);
    return true;
  }

  quickPotion(): boolean {
    const hpFrac = this.player.hp / this.player.stats.maxHp;
    const order = hpFrac < 0.4 ? ['pocao_vida_g', 'pocao_vida_p'] : ['pocao_vida_p', 'pocao_vida_g'];
    for (const id of order) {
      const it = this.data.inv.items.find((x) => x.baseId === id);
      if (it) return this.useItem(it.uid);
    }
    this.events.emit({ type: 'toast', text: 'Sem poções de vida', kind: 'warn' });
    return false;
  }

  useItem(uid: string): boolean {
    const it = this.data.inv.items.find((x) => x.uid === uid); if (!it) return false;
    const b = baseOf(it);
    if (b.kind === 'equip') return this.equip(uid);
    if (b.kind !== 'consumivel' || !b.use) return false;
    const p = this.player; const u = b.use;
    if (p.dead) return false;
    switch (u.type) {
      case 'heal': if (p.hp >= p.stats.maxHp) return false; p.hp = Math.min(p.stats.maxHp, p.hp + u.amount + p.stats.maxHp * (u.pct ?? 0)); this.events.emit({ type: 'fx', name: 'heal', x: p.body.x, y: p.body.y }); break;
      case 'restore': if (p.res >= p.stats.maxRes) return false; p.res = Math.min(p.stats.maxRes, p.res + u.amount + p.stats.maxRes * (u.pct ?? 0)); this.events.emit({ type: 'fx', name: 'buff', x: p.body.x, y: p.body.y, color: this.cls.resource.color }); break;
      case 'status': p.addStatus(u.status, u.time, u.power); this.refreshStats(); this.events.emit({ type: 'fx', name: 'buff', x: p.body.x, y: p.body.y }); break;
      case 'cleanse': {
        const rest = p.statuses.filter((s) => !['queimadura', 'veneno', 'sangramento', 'lentidao', 'fraqueza', 'atordoado', 'congelado'].includes(s.id));
        if (rest.length === p.statuses.length) return false;
        p.statuses = rest; this.refreshStats(); break;
      }
      case 'return': if (this.levelData.isTown) return false; if (this.world.bossActive) { this.events.emit({ type: 'toast', text: 'Não é possível fugir agora!', kind: 'warn' }); return false; } removeItem(this.data.inv, uid, 1); this.enterLevel('vila'); this.events.emit({ type: 'sfx', name: 'portal' }); return true;
    }
    removeItem(this.data.inv, uid, 1);
    this.events.emit({ type: 'sfx', name: 'potion' });
    this.quests.refreshCollect(this.data.inv);
    return true;
  }

  // ------------------------------------------------------------ equipamento
  equip(uid: string): boolean {
    const inv = this.data.inv; const it = inv.items.find((x) => x.uid === uid); if (!it) return false;
    const chk = canEquip(this.data.classId, this.data.level, it);
    if (!chk.ok) { this.events.emit({ type: 'toast', text: chk.reason!, kind: 'warn' }); this.events.emit({ type: 'sfx', name: 'ui_error' }); return false; }
    const slot = baseOf(it).slot!;
    removeItem(inv, uid, 1);
    const old = this.data.equip[slot];
    this.data.equip[slot] = it;
    if (old) inv.items.push(old);
    this.refreshStats();
    this.events.emit({ type: 'sfx', name: 'equip' });
    return true;
  }
  unequip(slot: EquipSlot): boolean {
    const it = this.data.equip[slot]; if (!it) return false;
    if (this.data.inv.items.length >= this.data.inv.capacity) { this.events.emit({ type: 'toast', text: 'Inventário cheio', kind: 'warn' }); return false; }
    delete this.data.equip[slot]; this.data.inv.items.push(it);
    this.refreshStats(); this.events.emit({ type: 'sfx', name: 'equip' });
    return true;
  }

  // ------------------------------------------------------------ progressão
  allocate(attr: AttrKey, n = 1): boolean {
    if (this.data.attrPoints < n) return false;
    this.data.attrPoints -= n; this.data.alloc[attr] += n; this.refreshStats();
    return true;
  }
  /** Mestre Tavin: redistribui pontos de atributo por ouro. */
  respecCost(): number { return 50 * this.data.level; }
  respec(): boolean {
    const c = this.respecCost(); if (this.data.inv.gold < c) return false;
    this.data.inv.gold -= c;
    let pts = 0; for (const k of Object.keys(this.data.alloc) as AttrKey[]) { pts += this.data.alloc[k]; this.data.alloc[k] = 0; }
    this.data.attrPoints += pts; this.refreshStats(); return true;
  }

  canLearn(id: string): { ok: boolean; reason?: string } {
    const s = SKILLS[id]; if (!s || s.classId !== this.data.classId) return { ok: false, reason: 'Indisponível' };
    const rank = this.data.skills[id] ?? 0;
    if (rank >= s.maxRank) return { ok: false, reason: 'Nível máximo' };
    if (this.data.skillPoints <= 0) return { ok: false, reason: 'Sem pontos de habilidade' };
    if (this.data.level < s.reqLevel + rank * 2 && rank > 0) return { ok: false, reason: `Requer nível ${s.reqLevel + rank * 2}` };
    if (this.data.level < s.reqLevel) return { ok: false, reason: `Requer nível ${s.reqLevel}` };
    for (const r of s.requires ?? []) if (!(this.data.skills[r] > 0)) return { ok: false, reason: `Requer ${SKILLS[r].name}` };
    return { ok: true };
  }
  learnSkill(id: string): boolean {
    const c = this.canLearn(id); if (!c.ok) return false;
    this.data.skills[id] = (this.data.skills[id] ?? 0) + 1; this.data.skillPoints--;
    const s = SKILLS[id];
    // coloca automaticamente na barra
    if (s.type === 'definitiva') this.data.hotbar[4] = id;
    else if (s.type === 'ativa' && !this.data.hotbar.includes(id)) { const free = this.data.hotbar.findIndex((h, i) => i < 4 && !h); if (free >= 0) this.data.hotbar[free] = id; }
    this.refreshStats();
    this.events.emit({ type: 'sfx', name: 'levelup' });
    return true;
  }
  setHotbar(slot: number, id: string | null): void {
    if (id) { const i = this.data.hotbar.indexOf(id); if (i >= 0) this.data.hotbar[i] = null; }
    this.data.hotbar[slot] = id;
  }

  private gainXp(amount: number): void {
    const ups = gainXp(this.data, amount);
    if (ups > 0) {
      this.refreshStats();
      this.player.hp = this.player.stats.maxHp;
      this.events.emit({ type: 'levelup', level: this.data.level });
      this.events.emit({ type: 'fx', name: 'levelup', x: this.player.body.x, y: this.player.body.y });
      this.events.emit({ type: 'sfx', name: 'levelup' });
      this.events.emit({ type: 'toast', text: `Nível ${this.data.level}! +3 atributos, +1 habilidade`, kind: 'good' });
    }
  }
  xpToNext(): number { return xpToNext(this.data.level); }

  // ------------------------------------------------------------ lojas
  shopStock(npc: string): string[] { const s = NPCS[npc]?.shop; return s ? SHOPS[s].stock.filter((id) => ITEMS[id]) : []; }
  buy(baseId: string, qty = 1): boolean {
    const price = buyPrice(baseId) * qty;
    if (this.data.inv.gold < price) { this.events.emit({ type: 'toast', text: 'Ouro insuficiente', kind: 'warn' }); this.events.emit({ type: 'sfx', name: 'ui_error' }); return false; }
    const it = createItem(baseId, this.rng, { qty });
    if (!addItem(this.data.inv, it)) { this.events.emit({ type: 'toast', text: 'Inventário cheio', kind: 'warn' }); return false; }
    this.data.inv.gold -= price;
    this.events.emit({ type: 'sfx', name: 'buy' });
    this.quests.refreshCollect(this.data.inv).forEach((q) => this.questChanged(q));
    return true;
  }
  sell(uid: string, qty = 1): boolean {
    const it = this.data.inv.items.find((x) => x.uid === uid); if (!it) return false;
    if (baseOf(it).kind === 'missao') { this.events.emit({ type: 'toast', text: 'Item de missão não pode ser vendido', kind: 'warn' }); return false; }
    const q = Math.min(qty, it.qty);
    this.data.inv.gold += sellPrice(it) * q;
    removeItem(this.data.inv, uid, q);
    this.events.emit({ type: 'sfx', name: 'sell' });
    this.quests.refreshCollect(this.data.inv);
    return true;
  }
  /** Encontra um item no inventário ou equipado. */
  findItem(uid: string): ItemInstance | undefined {
    return this.data.inv.items.find((x) => x.uid === uid) ?? Object.values(this.data.equip).find((x) => x?.uid === uid);
  }
  upgrade(uid: string): { ok: boolean; success?: boolean; reason?: string } {
    const it = this.findItem(uid); if (!it) return { ok: false, reason: 'Item não encontrado' };
    const r = tryUpgrade(this.data.inv, it, this.rng);
    if (r.ok) { this.events.emit({ type: 'sfx', name: r.success ? 'forge' : 'ui_error' }); this.materialsSpent(); }
    return r;
  }
  reforge(uid: string): { ok: boolean; reason?: string } {
    const it = this.findItem(uid); if (!it) return { ok: false, reason: 'Item não encontrado' };
    const r = tryReforge(this.data.inv, it, this.rng);
    if (r.ok) { this.events.emit({ type: 'sfx', name: 'forge' }); this.materialsSpent(); }
    return r;
  }
  private materialsSpent(): void {
    this.refreshStats();
    for (const q of this.quests.refreshCollect(this.data.inv)) this.questChanged(q);
    this.save();
  }

  // ------------------------------------------------------------ missões
  acceptQuest(id: string): boolean {
    const ok = this.quests.accept(id, this.data.inv);
    if (ok) { this.events.emit({ type: 'toast', text: `Nova missão: ${QUESTS[id].name}`, kind: 'quest' }); this.events.emit({ type: 'sfx', name: 'quest' }); this.questChanged(id); }
    return ok;
  }
  turnInQuest(id: string): boolean {
    const q = this.quests.complete(id, this.data.inv);
    if (!q) return false;
    this.data.inv.gold += q.reward.gold;
    this.data.skillPoints += q.reward.skillPoints ?? 0;
    for (const r of q.reward.items ?? []) {
      const it = createItem(r.id, this.rng, { rarity: r.rarity, qty: r.qty });
      if (!addItem(this.data.inv, it)) this.world.dropItem(this.player.body.x, this.player.body.y + 1, it, it.baseId, it.rarity);
    }
    this.gainXp(q.reward.xp);
    this.events.emit({ type: 'toast', text: `Missão concluída: ${q.name}`, kind: 'good' });
    if (q.reward.unlock) this.events.emit({ type: 'toast', text: `Nova região liberada: ${REGION_BY_ID[q.reward.unlock].name}`, kind: 'good' });
    this.events.emit({ type: 'sfx', name: 'quest_done' });
    this.questChanged(id);
    this.save();
    return true;
  }
  private questChanged(id: string): void {
    const s = this.quests.get(id);
    if (s?.status === 'pronta') this.events.emit({ type: 'toast', text: `Objetivos completos: ${QUESTS[id].name}`, kind: 'quest' });
    this.events.emit({ type: 'questUpdate', id });
  }

  // ------------------------------------------------------------ ganchos do World
  onEnemyKilled(e: Enemy, w: World): void {
    this.data.stats.kills++;
    const def = e.def; const mul = e.elite && def.rank === 'normal' ? 3 : 1;
    // XP reduzida para inimigos de nível muito abaixo
    const diff = this.data.level - def.level;
    const xpMul = diff > 5 ? Math.max(0.2, 1 - (diff - 5) * 0.15) : 1;
    this.gainXp(def.xp * mul * xpMul);
    w.dropGold(e.body.x, e.body.y + 0.6, Math.round(this.rng.range(def.gold[0], def.gold[1]) * mul));
    for (const d of def.drops) {
      if (this.rng.next() < d.chance * (e.elite ? 1.5 : 1)) {
        const qty = d.qty ? this.rng.int(d.qty[0], d.qty[1]) : 1;
        const it = createItem(d.id, this.rng, { qty, rarity: ITEMS[d.id].rarity });
        w.dropItem(e.body.x, e.body.y + 0.8, it, it.baseId, it.rarity);
      }
    }
    // equipamento aleatório
    const eqChance = e.isBoss ? 1 : e.elite || def.rank === 'elite' ? 0.5 : 0.07;
    const n = e.isBoss ? 2 : 1;
    for (let k = 0; k < n; k++) if (this.rng.next() < eqChance) {
      const base = randomEquipBase(this.rng, def.level, this.data.classId);
      const rar: Rarity = e.isBoss ? (this.rng.chance(0.4) ? 'epico' : 'raro') : rollRarity(this.rng, e.elite ? 1 : 0);
      const it = createItem(base.id, this.rng, { rarity: rar, level: def.level });
      w.dropItem(e.body.x, e.body.y + 0.8, it, it.baseId, it.rarity);
    }
    if (this.rng.next() < 0.06) { const it = createItem('pocao_vida_p', this.rng); w.dropItem(e.body.x, e.body.y + 0.8, it, it.baseId, 'comum'); }
    for (const q of this.quests.onKill(def.id, e.isBoss)) this.questChanged(q);
  }
  onBossDefeated(e: Enemy): void {
    this.data.flags[`boss:${e.def.id}`] = true;
    if (!this.data.stats.bosses.includes(e.def.id)) this.data.stats.bosses.push(e.def.id);
    this.events.emit({ type: 'sfx', name: 'quest_done' });
    this.save();
  }
  onChestOpened(c: ChestState, w: World): void {
    this.data.flags[`chest:${c.id}`] = true; this.data.stats.chests++;
    const lvl = Math.max(1, this.regionLevel());
    w.dropGold(c.x, c.y + 1, Math.round((15 + lvl * 6) * c.tier * this.rng.range(0.8, 1.3)));
    const items = c.tier >= 3 ? 2 : 1;
    for (let k = 0; k < items; k++) {
      const base = randomEquipBase(this.rng, lvl, this.data.classId);
      const rar: Rarity = c.tier >= 4 ? 'epico' : c.tier >= 3 ? (this.rng.chance(0.3) ? 'epico' : 'raro') : c.tier >= 2 ? 'raro' : rollRarity(this.rng, 1);
      const it = createItem(base.id, this.rng, { rarity: rar, level: lvl });
      w.dropItem(c.x, c.y + 1, it, it.baseId, it.rarity);
    }
    const pot = createItem(lvl > 9 ? 'pocao_vida_g' : 'pocao_vida_p', this.rng, { qty: c.tier });
    w.dropItem(c.x, c.y + 1, pot, pot.baseId, 'comum');
    if (c.tier >= 3) { const m = createItem('mat_minerio', this.rng, { qty: 3 + c.tier }); w.dropItem(c.x, c.y + 1, m, m.baseId, 'comum'); }
  }
  regionLevel(): number {
    const r = REGION_BY_ID[this.levelData.region]; return r ? Math.round((r.levelRange[0] + r.levelRange[1]) / 2) : this.data.level;
  }
  onPickup(p: Pickup): boolean {
    if (p.kind === 'gold') { this.data.inv.gold += p.amount; this.events.emit({ type: 'sfx', name: 'coin' }); return true; }
    const it = p.payload as ItemInstance;
    if (!addItem(this.data.inv, it)) { if (!(p as any)._warned) { (p as any)._warned = true; this.events.emit({ type: 'toast', text: 'Inventário cheio!', kind: 'warn' }); } return false; }
    this.events.emit({ type: 'loot', text: `${itemName(it)}${it.qty > 1 ? ` ×${it.qty}` : ''}`, rarity: it.rarity });
    this.events.emit({ type: 'sfx', name: 'pickup' });
    for (const q of this.quests.refreshCollect(this.data.inv)) this.questChanged(q);
    return true;
  }
  onSecretFound(i: number, w: World): void { this.data.flags[`secret:${w.level.id}:${i}`] = true; this.data.stats.secrets++; this.gainXp(20 * this.data.level); }
  onPlayerDeath(): void { this.respawnTimer = 0; }
  isChestOpened(id: string): boolean { return !!this.data.flags[`chest:${id}`]; }
  isSecretFound(levelId: string, i: number): boolean { return !!this.data.flags[`secret:${levelId}:${i}`]; }
  isBossDefeated(enemyId: string): boolean { return !!this.data.flags[`boss:${enemyId}`] && false; } // chefes sempre podem ser enfrentados de novo

  // ------------------------------------------------------------ save
  save(): void { saveGame(this.data); }
}

// ------------------------------------------------------------ persistência
const SLOT_KEY = (slot: number) => `kardavel.save.${slot}`;
type Storage = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
let storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null;
export function setStorage(s: Storage | null): void { storage = s; }
export let currentSlot = 0;
export function setSlot(n: number): void { currentSlot = n; }

export function saveGame(d: PlayerData, slot = currentSlot): boolean {
  if (!storage) return false;
  try { storage.setItem(SLOT_KEY(slot), JSON.stringify({ ...d, savedAt: Date.now() })); return true; } catch { return false; }
}
export function loadGame(slot = currentSlot): PlayerData | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SLOT_KEY(slot)); if (!raw) return null;
    try { return migrate(JSON.parse(raw)); } catch {
      // o espaço vai aparecer vazio: guarda uma cópia para não perder o que ainda der para recuperar
      storage.setItem(`${SLOT_KEY(slot)}.corrompido`, raw);
      return null;
    }
  } catch { return null; }
}
export function deleteSave(slot: number): void { storage?.removeItem(SLOT_KEY(slot)); }
export function listSaves(): ({ name: string; classId: ClassId; level: number; savedAt: number } | null)[] {
  return [0, 1, 2].map((i) => { const d = loadGame(i) as (PlayerData & { savedAt?: number }) | null; return d ? { name: d.name, classId: d.classId, level: d.level, savedAt: d.savedAt ?? 0 } : null; });
}
const num = (v: unknown, def: number, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : def;
const obj = <T extends object>(v: unknown): Partial<T> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Partial<T> : {});

/** Migração e reparo do save: completa campos ausentes e troca valores inválidos, preservando o resto. */
export function migrate(d: PlayerData): PlayerData {
  if (!d || typeof d !== 'object' || !Object.hasOwn(CLASSES, d.classId)) throw new Error('save inválido');
  const cls = CLASSES[d.classId];
  d.version ??= 1;
  d.name = typeof d.name === 'string' && d.name ? d.name.slice(0, 16) : cls.name;
  d.level = Math.floor(num(d.level, 1, 1, MAX_LEVEL));
  d.xp = num(d.xp, 0); d.attrPoints = Math.floor(num(d.attrPoints, 0)); d.skillPoints = Math.floor(num(d.skillPoints, 0));
  const st = obj<PlayerData['settings']>(d.settings);
  d.settings = {
    quality: st.quality === 'baixa' || st.quality === 'alta' ? st.quality : 'media',
    music: num(st.music, 0.6, 0, 1), sfx: num(st.sfx, 0.8, 0, 1), showFps: !!st.showFps,
  };
  const al = obj<Attributes>(d.alloc);
  d.alloc = { forca: num(al.forca, 0), defesa: num(al.defesa, 0), vitalidade: num(al.vitalidade, 0), velocidade: num(al.velocidade, 0), intelecto: num(al.intelecto, 0) };
  const ss = obj<PlayerData['stats']>(d.stats);
  d.stats = { kills: num(ss.kills, 0), deaths: num(ss.deaths, 0), playtime: num(ss.playtime, 0), bosses: Array.isArray(ss.bosses) ? ss.bosses : [], secrets: num(ss.secrets, 0), chests: num(ss.chests, 0) };
  d.flags = obj<PlayerData['flags']>(d.flags) as PlayerData['flags'];
  // habilidades e atalhos que não existem mais (ou de outra classe)
  const sk: Record<string, number> = {};
  for (const [id, r] of Object.entries(obj<Record<string, number>>(d.skills))) if (cls.skills.includes(id)) sk[id] = Math.floor(num(r, 0, 0, SKILLS[id].maxRank));
  d.skills = sk;
  const hb: unknown[] = Array.isArray(d.hotbar) ? d.hotbar : [];
  d.hotbar = [0, 1, 2, 3, 4].map((i) => { const id = hb[i]; return typeof id === 'string' && sk[id] > 0 ? id : null; });
  // itens com base inexistente ou campos quebrados
  const item = (i: ItemInstance | undefined | null): i is ItemInstance => {
    if (!i || typeof i !== 'object' || !Object.hasOwn(ITEMS, i.baseId)) return false;
    i.uid = typeof i.uid === 'string' && /^\w+$/.test(i.uid) ? i.uid : newUid();
    i.qty = Math.floor(num(i.qty, 1, 1)); i.upgrade = Math.floor(num(i.upgrade, 0, 0, MAX_UPGRADE)); i.level = num(i.level, ITEMS[i.baseId].level, 1);
    if (!Object.hasOwn(RARITY_INFO, i.rarity)) i.rarity = 'comum';
    i.affixes = obj<StatMods>(i.affixes);
    return true;
  };
  const inv = obj<Inventory>(d.inv);
  d.inv = { items: (Array.isArray(inv.items) ? inv.items : []).filter(item), capacity: num(inv.capacity, newInventory().capacity, 1), gold: Math.floor(num(inv.gold, 0)) };
  d.equip = obj<PlayerData['equip']>(d.equip);
  for (const k of Object.keys(d.equip) as EquipSlot[]) if (!EQUIP_SLOTS.includes(k) || !item(d.equip[k])) delete d.equip[k];
  // missões removidas do jogo ou com outro número de objetivos
  const qs = obj<Record<string, QuestState>>(d.quests); d.quests = {};
  for (const [id, q] of Object.entries(qs)) {
    if (!q || !Object.hasOwn(QUESTS, id)) continue;
    const pr: unknown[] = Array.isArray(q.progress) ? q.progress : [];
    d.quests[id] = { id, status: q.status === 'pronta' || q.status === 'concluida' ? q.status : 'ativa', progress: QUESTS[id].objectives.map((_, i) => num(pr[i], 0)) };
  }
  if (d.levelId !== 'vila' && !allStageIds().includes(d.levelId)) d.levelId = 'vila';
  return d;
}

export { RARITY_INFO, ENEMIES, countItem };
