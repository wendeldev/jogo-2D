import { describe, it, expect, beforeEach } from 'vitest';
import { Game, newPlayerData, setStorage, loadGame, saveGame, migrate } from '../../src/sim/game';
import { generateLevel, MAX_STEP, MAX_GAP } from '../../src/sim/levelgen';
import { allStageIds, REGIONS } from '../../src/data/regions';
import { CLASSES, CLASS_IDS } from '../../src/data/classes';
import { SKILLS } from '../../src/data/skills';
import { ENEMIES } from '../../src/data/enemies';
import { ITEMS } from '../../src/data/items';
import { QUESTS } from '../../src/data/quests';
import { NPCS } from '../../src/data/npcs';
import { SolidGrid, makeBody, stepBody } from '../../src/sim/physics';
import { createItem, addItem, newInventory, countItem, itemMods, tryUpgrade } from '../../src/sim/items';
import { Rng } from '../../src/core/rng';
import { gainXp, xpToNext } from '../../src/sim/progression';
import { computeDamage } from '../../src/sim/stats';
import { Enemy } from '../../src/sim/actor';

function memStorage() { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; }
beforeEach(() => setStorage(memStorage()));

const DT = 1 / 60;
function run(g: Game, seconds: number, input: Partial<Game['input']> | ((t: number) => Partial<Game['input']>) = {}) {
  for (let t = 0; t < seconds; t += DT) {
    const inp = typeof input === 'function' ? input(t) : input;
    g.input = { ...g.input, ...inp, skills: inp.skills ?? [false, false, false, false, false] };
    g.update(DT);
  }
}

describe('integridade dos dados', () => {
  it('toda referência entre tabelas existe', () => {
    for (const c of Object.values(CLASSES)) {
      for (const s of c.skills) expect(SKILLS[s], `skill ${s}`).toBeDefined();
      for (const i of c.startItems) expect(ITEMS[i], `item ${i}`).toBeDefined();
    }
    for (const e of Object.values(ENEMIES)) {
      for (const d of e.drops) expect(ITEMS[d.id], `drop ${d.id} de ${e.id}`).toBeDefined();
      for (const a of e.attacks) if (a.summon) expect(ENEMIES[a.summon]).toBeDefined();
      for (const ph of e.phases ?? []) for (const a of ph.attacks) expect(e.attacks.some((x) => x.id === a), `${e.id} fase ${a}`).toBe(true);
    }
    for (const r of REGIONS) { for (const p of r.pool) expect(ENEMIES[p.enemy]).toBeDefined(); expect(ENEMIES[r.boss]).toBeDefined(); for (const el of r.elites) expect(ENEMIES[el]).toBeDefined(); if (r.reqQuest) expect(QUESTS[r.reqQuest]).toBeDefined(); }
    for (const q of Object.values(QUESTS)) {
      expect(NPCS[q.giver], q.id).toBeDefined();
      for (const o of q.objectives) {
        if (o.type === 'kill' || o.type === 'boss') expect(ENEMIES[o.enemy], `${q.id}`).toBeDefined();
        if (o.type === 'collect') expect(ITEMS[o.item]).toBeDefined();
        if (o.type === 'reach') expect(allStageIds()).toContain(o.level);
      }
      for (const r of q.reward.items ?? []) expect(ITEMS[r.id]).toBeDefined();
    }
    for (const s of Object.values(SKILLS)) for (const r of s.requires ?? []) expect(SKILLS[r]).toBeDefined();
  });
  it('cada classe tem ativas, passivas e uma definitiva', () => {
    for (const c of CLASS_IDS) {
      const ss = CLASSES[c].skills.map((s) => SKILLS[s]);
      expect(ss.filter((s) => s.type === 'ativa').length).toBeGreaterThanOrEqual(4);
      expect(ss.filter((s) => s.type === 'passiva').length).toBeGreaterThanOrEqual(2);
      expect(ss.filter((s) => s.type === 'definitiva').length).toBe(1);
    }
  });
  it('chefes têm múltiplas fases', () => {
    for (const r of REGIONS) expect(ENEMIES[r.boss].phases!.length).toBeGreaterThanOrEqual(2);
  });
});

describe('geração de fases', () => {
  for (const id of allStageIds()) {
    it(`fase ${id} é jogável`, () => {
      const L = generateLevel(id);
      expect(generateLevel(id)).toEqual(L); // determinística
      const grounds = L.solids.filter((s) => s.kind === 'ground' && s.y === 0).sort((a, b) => a.x - b.x);
      for (let i = 1; i < grounds.length; i++) {
        const a = grounds[i - 1], b = grounds[i];
        const gap = b.x - (a.x + a.w);
        expect(gap).toBeLessThanOrEqual(MAX_GAP + 0.01);
        if (gap < 0.01) expect(Math.abs(a.h - b.h)).toBeLessThanOrEqual(MAX_STEP + 0.01);
      }
      for (const p of L.portals) expect(L.solids.some((s) => s.kind === 'ground' && p.x >= s.x && p.x <= s.x + s.w && Math.abs(s.y + s.h - p.y) < 0.01)).toBe(true);
      for (const s of L.spawns) expect(ENEMIES[s.enemy]).toBeDefined();
    });
  }
});

describe('física', () => {
  it('corpo cai e pousa no chão, plataforma de mão única é atravessável por baixo', () => {
    const grid = new SolidGrid([{ kind: 'ground', x: 0, y: 0, w: 20, h: 2 }, { kind: 'platform', oneWay: true, x: 4, y: 4, w: 4, h: 0.4 }]);
    const b = makeBody(6, 3, 0.8, 1.8);
    for (let i = 0; i < 120; i++) stepBody(b, DT, grid, 20);
    expect(b.onGround).toBe(true); expect(b.y).toBeCloseTo(2, 3);
    b.vy = 14; let maxY = 0;
    for (let i = 0; i < 120; i++) { stepBody(b, DT, grid, 20); maxY = Math.max(maxY, b.y); }
    expect(maxY).toBeGreaterThan(4.4); expect(b.y).toBeCloseTo(4.4, 2); // pousou na plataforma
    b.dropThrough = 0.25; for (let i = 0; i < 120; i++) stepBody(b, DT, grid, 20);
    expect(b.y).toBeCloseTo(2, 2);
  });
  it('parede bloqueia movimento horizontal', () => {
    const grid = new SolidGrid([{ kind: 'ground', x: 0, y: 0, w: 20, h: 2 }, { kind: 'wall', x: 10, y: 2, w: 1, h: 6 }]);
    const b = makeBody(8, 2, 0.8, 1.8);
    for (let i = 0; i < 120; i++) { b.vx = 6; stepBody(b, DT, grid, 20); }
    expect(b.x).toBeLessThanOrEqual(10 - 0.4 + 1e-6);
  });
});

describe('combate e progressão', () => {
  it('fórmula de dano respeita defesa, resistência e crítico', () => {
    const a = computeDamage(100, 1, 0, 'fisico', {}, 0.9, 0.05, 1.5).dmg;
    const b = computeDamage(100, 1, 50, 'fisico', {}, 0.9, 0.05, 1.5).dmg;
    const c = computeDamage(100, 1, 0, 'fogo', { fogo: -0.5 }, 0.9, 0.05, 1.5).dmg;
    const d = computeDamage(100, 1, 0, 'fisico', {}, 0.01, 0.05, 1.5);
    expect(b).toBeLessThan(a); expect(c).toBeGreaterThan(a); expect(d.crit).toBe(true); expect(d.dmg).toBe(150);
  });
  it('XP sobe de nível e concede pontos', () => {
    const s = { level: 1, xp: 0, attrPoints: 0, skillPoints: 0 };
    gainXp(s, xpToNext(1) + xpToNext(2) + 5);
    expect(s.level).toBe(3); expect(s.attrPoints).toBe(6); expect(s.skillPoints).toBe(2);
  });
  for (const cls of CLASS_IDS) {
    it(`${cls}: combo básico derrota um inimigo e gera XP/ouro`, () => {
      const g = new Game(newPlayerData(cls, 'Teste'));
      g.enterLevel('bosque_1');
      const w = g.world;
      w.enemies = [];
      const e = w.spawnEnemy('musgoso', g.player.body.x + 2.2, g.player.body.y + 0.1, false);
      e.stats.moveSpeed = 0;
      const xp0 = g.data.xp; const kills0 = g.data.stats.kills;
      g.player.facing = 1;
      run(g, 6, (t) => ({ attack: Math.floor(t * 8) % 2 === 0, moveX: 0 }));
      expect(e.dead).toBe(true);
      expect(g.data.stats.kills).toBe(kills0 + 1);
      expect(g.data.xp + g.data.level * 1000).toBeGreaterThan(xp0 + 1000);
    });
  }
  it('habilidades de todas as classes executam sem erro e respeitam recarga/custo', () => {
    for (const cls of CLASS_IDS) {
      const d = newPlayerData(cls, 'T'); d.level = 20; d.skillPoints = 0;
      for (const s of CLASSES[cls].skills) d.skills[s] = 1;
      d.hotbar = CLASSES[cls].skills.filter((s) => SKILLS[s].type !== 'passiva').slice(0, 4) as string[];
      d.hotbar[4] = CLASSES[cls].skills.find((s) => SKILLS[s].type === 'definitiva')!;
      const g = new Game(d); g.enterLevel('bosque_1'); g.world.enemies = [];
      for (let s = 0; s < 5; s++) {
        g.player.res = g.player.stats.maxRes;
        const id = g.data.hotbar[s]!;
        run(g, 0.05, { skills: [0, 1, 2, 3, 4].map((k) => k === s) });
        expect(g.ctrl.cooldowns[id], `${cls} ${id}`).toBeGreaterThan(0);
        run(g, 2);
      }
      expect(g.player.dead).toBe(false);
    }
  });
  it('defesa reduz o dano recebido', () => {
    const g = new Game(newPlayerData('guerreiro', 'T')); g.enterLevel('bosque_1');
    const w = g.world; w.enemies = [];
    const spec = { attackerId: 0, team: 'enemy' as const, power: 100, element: 'fisico' as const, crit: 0, critDmg: 1.5, kb: 2, kbY: 0, stun: 0.2 };
    g.player.facing = 1; g.player.setState('defend');
    const hp0 = g.player.hp; w.applyHit(g.player, spec, g.player.body.x + 2); const blocked = hp0 - g.player.hp;
    g.player.invuln = 0; g.player.setState('idle'); const hp1 = g.player.hp; w.applyHit(g.player, spec, g.player.body.x + 2); const full = hp1 - g.player.hp;
    expect(blocked).toBeLessThan(full * 0.5);
    expect(g.player.invuln).toBeGreaterThan(0); // invulnerabilidade temporária
  });
  it('chefe muda de fase ao perder vida', () => {
    const g = new Game(newPlayerData('guerreiro', 'T')); g.enterLevel('bosque_chefe');
    const w = g.world; const boss = w.boss!; expect(boss).toBeTruthy();
    const phases: number[] = []; g.events.on((e) => { if (e.type === 'bossPhase') phases.push(e.phase); });
    g.player.body.x = boss.body.x - 6; g.player.body.y = boss.body.y + 0.5; run(g, 0.3);
    expect(w.bossActive).toBe(true);
    boss.hp = boss.stats.maxHp * 0.5; g.player.invuln = 99; run(g, 0.5);
    expect(boss.phase).toBe(1); expect(phases).toContain(1);
    expect(w.portalsLocked['saida']).toBe(true);
    w.kill(boss);
    expect(w.portalsLocked['saida']).toBe(false);
    expect(g.data.flags['boss:guardiao_raizes']).toBe(true);
  });
  it('IA de inimigos ataca e causa dano ao jogador (todas as famílias)', () => {
    for (const id of Object.keys(ENEMIES)) {
      const g = new Game(newPlayerData('guerreiro', 'T')); g.enterLevel('bosque_1');
      const w = g.world; w.enemies = [];
      const p = g.player.body; const e = w.spawnEnemy(id, p.x + 3, p.y + 0.05, false);
      if (e.isBoss) { w.boss = e; w.bossActive = true; }
      e.awake = true; e.ai = 'chase';
      const hp0 = g.player.hp; g.player.hp = 1e6; g.player.stats = { ...g.player.stats, maxHp: 1e6 };
      run(g, 8, () => ({}));
      expect(g.player.hp, `inimigo ${id} não causou dano`).toBeLessThan(1e6);
      void hp0; void Enemy;
    }
  });
  it('morte e ressurgimento', () => {
    const g = new Game(newPlayerData('mago', 'T')); g.enterLevel('bosque_1');
    g.data.inv.gold = 100; g.world.kill(g.player);
    expect(g.player.dead).toBe(true);
    run(g, 3);
    expect(g.player.dead).toBe(false); expect(g.data.inv.gold).toBe(90); expect(g.data.stats.deaths).toBe(1);
  });
});

describe('itens, lojas e ferreiro', () => {
  it('equipar altera atributos', () => {
    const g = new Game(newPlayerData('guerreiro', 'T'));
    g.data.level = 6; g.refreshStats(); const atk0 = g.player.stats.atk;
    const it = createItem('espada_aco', new Rng(1), { rarity: 'raro' }); addItem(g.data.inv, it);
    expect(g.equip(it.uid)).toBe(true);
    expect(g.player.stats.atk).toBeGreaterThan(atk0);
    expect(g.unequip('arma')).toBe(true); expect(g.player.stats.atk).toBeLessThan(atk0);
  });
  it('classe errada não pode equipar', () => {
    const g = new Game(newPlayerData('mago', 'T')); const it = createItem('espada_ferro', new Rng(1)); addItem(g.data.inv, it);
    expect(g.equip(it.uid)).toBe(false);
  });
  it('compra, venda e empilhamento', () => {
    const g = new Game(newPlayerData('arqueiro', 'T')); g.data.inv.gold = 1000;
    const before = countItem(g.data.inv, 'pocao_vida_p');
    expect(g.buy('pocao_vida_p', 3)).toBe(true);
    expect(countItem(g.data.inv, 'pocao_vida_p')).toBe(before + 3);
    expect(g.data.inv.gold).toBe(1000 - 45);
    const stack = g.data.inv.items.find((i) => i.baseId === 'pocao_vida_p')!;
    expect(g.sell(stack.uid, 1)).toBe(true); expect(g.data.inv.gold).toBeGreaterThan(955);
  });
  it('raridade e aprimoramento aumentam os modificadores', () => {
    const r = new Rng(3);
    const c = createItem('espada_prata', r, { rarity: 'comum' }); const l = createItem('espada_prata', r, { rarity: 'lendario' });
    expect(itemMods(l).atk!).toBeGreaterThan(itemMods(c).atk!);
    const inv = newInventory(); inv.gold = 1e6; addItem(inv, createItem('mat_minerio', r, { qty: 99 }));
    const atk0 = itemMods(c).atk!; const res = tryUpgrade(inv, c, r);
    expect(res.ok && res.success).toBe(true); expect(itemMods(c).atk!).toBeGreaterThan(atk0);
  });
});

describe('missões e save', () => {
  it('fluxo completo de missão: aceitar, progredir, entregar', () => {
    const g = new Game(newPlayerData('assassino', 'T'));
    expect(g.quests.available('oriana', 1).map((q) => q.id)).toContain('p1_raizes');
    g.acceptQuest('p1_raizes');
    for (let i = 0; i < 6; i++) g.quests.onKill('musgoso', false);
    expect(g.quests.get('p1_raizes')!.status).toBe('ativa');
    g.enterLevel('bosque_1'); g.data.flags['visit:bosque_1'] = true; g.enterLevel('bosque_2');
    expect(g.quests.get('p1_raizes')!.status).toBe('pronta');
    const gold = g.data.inv.gold; expect(g.turnInQuest('p1_raizes')).toBe(true);
    expect(g.data.inv.gold).toBe(gold + 60); expect(g.quests.isDone('p1_raizes')).toBe(true);
    expect(g.isRegionUnlocked('catacumbas')).toBe(false);
  });
  it('salvar e carregar preserva progresso', () => {
    const d = newPlayerData('mago', 'Aria'); d.level = 7; d.inv.gold = 1234; d.flags['x'] = true;
    saveGame(d, 1); const l = loadGame(1)!;
    expect(l.name).toBe('Aria'); expect(l.level).toBe(7); expect(l.inv.gold).toBe(1234); expect(l.flags['x']).toBe(true);
    expect(() => migrate({} as never)).toThrow();
  });
});
