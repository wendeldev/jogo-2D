import { describe, it, expect, beforeEach } from 'vitest';
import { Game, newPlayerData, setStorage, loadGame, migrate } from '../../src/sim/game';
import { emptyInput } from '../../src/sim/player';
import { generateLevel } from '../../src/sim/levelgen';
import { allStageIds } from '../../src/data/regions';
import { CLASS_IDS, CLASSES } from '../../src/data/classes';
import { ENEMIES } from '../../src/data/enemies';
import { RARITY_INFO } from '../../src/data/items';
import { createItem, addItem, countItem, newInventory, removeByBase } from '../../src/sim/items';
import { Rng } from '../../src/core/rng';
import type { StatMods } from '../../src/sim/types';

/** Um teste por bug corrigido (ver docs/BUGS.md) e um teste de força bruta da simulação. */
let mem: Map<string, string>;
beforeEach(() => {
  mem = new Map();
  setStorage({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k) });
});
const DT = 1 / 60;
const jogo = (fase = 'vila', cls: Parameters<typeof newPlayerData>[0] = 'guerreiro') => { const d = newPlayerData(cls, 'T'); d.levelId = fase; return new Game(d); };
const passo = (g: Game, s: number) => { for (let i = 0; i < Math.round(s / DT); i++) g.update(DT); };
/** Enche o inventário com itens não empilháveis, deixando `livres` espaços. */
function encher(g: Game, livres = 0) { const r = new Rng(1); while (g.data.inv.items.length < g.data.inv.capacity - livres) g.data.inv.items.push(createItem('anel_ferro', r)); }

describe('itens e economia', () => {
  it('compra que não cabe não entrega nada de graça', () => {
    const g = jogo(); g.data.inv.items = [createItem('pocao_vida_p', g.rng, { qty: 15 })]; encher(g); g.data.inv.gold = 1000;
    expect(g.buy('pocao_vida_p', 20)).toBe(false);
    expect(g.data.inv.gold).toBe(1000); expect(countItem(g.data.inv, 'pocao_vida_p')).toBe(15);
  });
  it('coleta que não cabe não duplica o item', () => {
    const inv = newInventory(); inv.capacity = 1; const r = new Rng(1);
    addItem(inv, createItem('mat_minerio', r, { qty: 95 }));
    expect(addItem(inv, createItem('mat_minerio', r, { qty: 10 }))).toBe(false);
    expect(countItem(inv, 'mat_minerio')).toBe(95);
  });
  it('gastar o material na forja tira a missão de "pronta" e não paga a recompensa', () => {
    const g = jogo(); g.data.level = 5; g.acceptQuest('s_minerio');
    addItem(g.data.inv, createItem('mat_minerio', g.rng, { qty: 10 })); g.quests.refreshCollect(g.data.inv);
    expect(g.quests.get('s_minerio')!.status).toBe('pronta');
    g.data.inv.gold = 9999; expect(g.upgrade(g.data.equip.arma!.uid).ok).toBe(true);
    expect(g.quests.get('s_minerio')!.status).toBe('ativa');
    expect(g.turnInQuest('s_minerio')).toBe(false);
  });
  it('entrega confere o inventário mesmo com progresso desatualizado', () => {
    const g = jogo(); g.data.level = 5; g.acceptQuest('s_minerio');
    addItem(g.data.inv, createItem('mat_minerio', g.rng, { qty: 10 })); g.quests.refreshCollect(g.data.inv);
    removeByBase(g.data.inv, 'mat_minerio', 5); const ouro = g.data.inv.gold;
    expect(g.turnInQuest('s_minerio')).toBe(false); expect(g.data.inv.gold).toBe(ouro);
  });
  it('item raro, épico e lendário recebem todos os atributos prometidos', () => {
    const r = new Rng(7);
    const n = (m: StatMods) => Object.keys(m).filter((k) => k !== 'resist').length + Object.keys(m.resist ?? {}).length;
    for (const rar of ['raro', 'epico', 'lendario'] as const) for (let i = 0; i < 200; i++) expect(n(createItem('espada_aco', r, { rarity: rar }).affixes)).toBe(RARITY_INFO[rar].affixes);
  });
  it('consumível sem efeito não é gasto', () => {
    const g = jogo('vila', 'mago'); const add = (id: string) => { const i = createItem(id, g.rng); g.data.inv.items.push(i); return i.uid; };
    g.player.res = g.player.stats.maxRes;
    expect(g.useItem(add('pocao_mana_p'))).toBe(false);
    expect(g.useItem(add('antidoto'))).toBe(false);
    expect(g.useItem(add('pergaminho_retorno'))).toBe(false); // já está na vila
  });
  it('morto não usa itens nem foge da penalidade com o pergaminho', () => {
    const g = jogo('bosque_1'); g.data.inv.gold = 100;
    const p = createItem('pergaminho_retorno', g.rng); g.data.inv.items.push(p);
    g.world.kill(g.player);
    expect(g.useItem(p.uid)).toBe(false); expect(g.data.levelId).toBe('bosque_1');
    passo(g, 3); expect(g.data.inv.gold).toBe(90); expect(g.player.dead).toBe(false);
  });
});

describe('jogador', () => {
  it('morrer com efeito ativo não deixa vida no morto', () => {
    const g = jogo('bosque_1'); g.player.addStatus('furia', 10, 0.2); g.update(DT);
    g.world.addTimer(0, () => g.world.kill(g.player)); g.update(DT); g.update(DT);
    expect(g.player.dead).toBe(true); expect(g.player.hp).toBe(0);
  });
  it('efeito renovado mais forte vale na hora', () => {
    const g = jogo('bosque_1'); g.player.addStatus('furia', 10, 0.1); passo(g, 0.1); g.refreshStats(); const a = g.player.stats.atk;
    g.world.addTimer(0, () => g.player.addStatus('furia', 10, 1)); passo(g, 0.1);
    expect(g.player.stats.atk).toBeGreaterThan(a * 1.4);
  });
  it('botão segurado na troca de fase não dispara a ação de novo', () => {
    const g = jogo('bosque_chefe'); g.world.portalsLocked.saida = false;
    const p = g.levelData.portals.find((x) => x.id === 'saida')!; g.player.body.x = p.x; g.player.body.y = p.y;
    g.input = { ...emptyInput(), interact: true };
    g.update(DT); expect(g.data.levelId).toBe('vila'); expect(g.uiRequest).toBeNull();
    passo(g, 0.2); expect(g.uiRequest).toBeNull(); // antes abria a conversa com a Oriana
  });
});

describe('inimigos', () => {
  it('investida interrompida ou de inimigo morto não continua ferindo', () => {
    for (const modo of ['morto', 'atordoado']) {
      const g = jogo('bosque_1'); g.world.enemies = []; const b = g.player.body;
      const e = g.world.spawnEnemy('lobo_cinza', b.x + 0.5, b.y, false); e.awake = true; e.ai = 'charging'; e.attack = e.def.attacks[1]; e.contactCd = 99;
      g.world.addStrike({ shape: 'rect', x: 0, y: 0, w: 2, h: 1, r: 0, time: 1, spec: { attackerId: e.id, team: 'enemy', power: 20, element: 'fisico', crit: 0, critDmg: 1, kb: 0, kbY: 0, stun: 0 }, follow: { actor: e, ox: 0, oy: 0 } });
      if (modo === 'morto') g.world.kill(e); else e.addStatus('atordoado', 2, 0);
      const hp = g.player.hp; passo(g, 0.5); expect(g.player.hp, modo).toBeGreaterThanOrEqual(hp);
    }
  });
  it('ataque em área com o jogador sobre o abismo usa posição finita', () => {
    const g = jogo('bosque_1'); const h = g.levelData.hazards.find((x) => x.kind === 'abismo')!; expect(h).toBeDefined();
    const ys: number[] = []; g.events.on((e) => { if (e.type === 'fx') ys.push(e.y); });
    g.world.enemies = []; const px = h.x + h.w / 2;
    const e = g.world.spawnEnemy('espectro_vela', px + 4, 5, false); e.awake = true; e.ai = 'chase'; e.aiTime = 1; e.cooldowns = { lamento: 99, teleporte: 99 };
    for (let i = 0; i < 150; i++) { g.player.body.x = px; g.player.body.y = 6; g.player.body.vy = 0; g.player.hp = 100; g.update(DT); }
    expect(ys.length).toBeGreaterThan(0); expect(ys.every(Number.isFinite)).toBe(true);
  });
  it('voador em patrulha mantém a altura', () => {
    const g = jogo('catacumbas_1'); g.world.enemies = [];
    for (let k = 0; k < 8; k++) {
      const e = g.world.spawnEnemy('fantasma', g.player.body.x + 25, g.player.body.y, false); e.hoverPhase = k * 0.785;
      if (k % 2) e.body.vy = -3; // sobra de velocidade de uma perseguição
    }
    const y0 = g.world.enemies[0].body.y; passo(g, 60);
    for (const e of g.world.enemies) expect(Math.abs(e.body.y - y0)).toBeLessThan(1.5);
  });
  it('inimigo longe de casa volta em vez de tremer no lugar', () => {
    const g = jogo('vila'); const b = g.player.body; const e = g.world.spawnEnemy('javali', b.x + 20, 3, false); e.homeX = b.x + 10; b.x = 3;
    e.body.x = 65; e.homeX = 50; g.player.body.x = 40; g.player.statuses.push({ id: 'invisivel', time: 99, power: 1 }); e.awake = true;
    passo(g, 5); expect(e.body.x).toBeLessThan(62);
  });
  it('teleporte e nascimento nunca põem inimigo de chão sobre o abismo', () => {
    for (const id of allStageIds()) {
      const L = generateLevel(id); const ab = L.hazards.filter((h) => h.kind === 'abismo');
      for (const s of L.spawns) if (!ENEMIES[s.enemy].flying) expect(ab.some((h) => s.x > h.x - 0.3 && s.x < h.x + h.w + 0.3), `${id} ${s.enemy} x=${s.x}`).toBe(false);
    }
    const g = jogo('dunas_1'); const h = g.levelData.hazards.find((x) => x.kind === 'abismo')!; const antes = g.data.stats.kills;
    for (let k = 0; k < 40; k++) {
      g.world.enemies = []; g.player.body.x = h.x - 3; g.player.body.y = g.world.groundAt(h.x - 3, 20); g.player.body.vx = 0; g.player.hp = 1e4; g.player.invuln = 5;
      const e = g.world.spawnEnemy('sacerdote', h.x - 8, 6, false); e.awake = true; e.ai = 'hidden'; e.aiTime = 0.7; g.update(DT);
      expect(e.body.x > h.x - 0.4 && e.body.x < h.x + h.w + 0.4, `x=${e.body.x} abismo ${h.x}`).toBe(false);
    }
    expect(g.data.stats.kills).toBe(antes);
  });
  it('ataques agendados de um chefe morto são cancelados', () => {
    const g = jogo('bosque_chefe'); const b = g.world.boss!; g.player.body.x = b.body.x - 5; g.player.body.y = b.body.y; g.update(DT);
    b.ai = 'windup'; b.attack = b.def.attacks.find((a) => a.kind === 'rain')!; b.aiTime = 99;
    (b as unknown as { _rain: unknown })._rain = Array.from({ length: 5 }, () => ({ x: g.player.body.x, y: g.player.body.y }));
    g.player.invuln = 0.05; g.update(DT); g.world.kill(b); g.world.strikes = []; g.world.projectiles = [];
    const hp = g.player.hp; for (const e of g.world.enemies) if (!e.dead) g.world.kill(e);
    passo(g, 1.5); expect(g.player.hp).toBeGreaterThanOrEqual(hp);
  });
});

describe('save', () => {
  it('save incompleto ou com valores inválidos é recuperado', () => {
    const base = { classId: 'mago', name: 'Ana', level: 7 };
    const d = migrate(JSON.parse(JSON.stringify(base)));
    const g = new Game(d); passo(g, 0.5);
    expect(g.data.level).toBe(7); expect(g.data.name).toBe('Ana'); expect(Number.isFinite(g.player.hp)).toBe(true);
    const ruim = { ...newPlayerData('guerreiro', 'B'), levelId: 'fase_que_nao_existe', xp: null, level: 5 } as never as ReturnType<typeof newPlayerData>;
    ruim.quests = { sumiu: { id: 'sumiu', status: 'ativa', progress: [0] }, p1_raizes: { id: 'p1_raizes', status: 'ativa', progress: [3] } };
    ruim.inv.gold = null as never; ruim.skills.sumiu = 2; ruim.hotbar = ['sumiu'];
    const g2 = new Game(migrate(JSON.parse(JSON.stringify(ruim)))); passo(g2, 0.5);
    expect(g2.data.levelId).toBe('vila'); expect(g2.data.inv.gold).toBe(0); expect(g2.data.xp).toBe(0);
    expect(g2.quests.active().map((q) => q.state.progress)).toEqual([[3, 0]]); expect(g2.data.hotbar.length).toBe(5);
  });
  it('save ilegível é guardado em cópia antes de o espaço aparecer vazio', () => {
    mem.set('kardavel.save.1', '{"name":"cortado'); expect(loadGame(1)).toBeNull();
    expect(mem.get('kardavel.save.1.corrompido')).toBe('{"name":"cortado');
  });
  it('save normal passa pela migração sem mudar', () => {
    const d = newPlayerData('arqueiro', 'C'); expect(migrate(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});

describe('força bruta', () => {
  for (const cls of CLASS_IDS) it(`${cls}: entradas aleatórias em todas as fases mantêm o estado válido`, () => {
    allStageIds().concat('vila').forEach((fase, fi) => {
      const r = new Rng(fi * 97 + cls.length); const d = newPlayerData(cls, 'F'); d.levelId = fase; d.level = 20;
      for (const s of CLASSES[cls].skills) d.skills[s] = 1;
      d.hotbar = CLASSES[cls].skills.filter((s) => s !== 'x').slice(0, 4).concat(CLASSES[cls].skills[7]); d.inv.gold = 500;
      const g = new Game(d); g.events.on((e) => { if ('x' in e && e.x !== undefined) { if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) throw new Error(`${fase}: evento ${JSON.stringify(e)}`); } });
      if (fase.endsWith('chefe')) { g.player.body.x = 56; g.player.body.y = g.levelData.boss!.y + 0.1; }
      let inp = emptyInput();
      for (let i = 0; i < 60 * 40; i++) {
        if (i % 9 === 0) inp = { moveX: r.chance(0.75) ? 1 : r.chance(0.5) ? -1 : 0, down: r.chance(0.1), up: false, jump: r.chance(0.4), attack: r.chance(0.5), defend: r.chance(0.1), skills: [0, 1, 2, 3, 4].map(() => r.chance(0.15)), potion: r.chance(0.05), interact: false };
        g.input = inp; g.update(DT); g.uiRequest = null;
        const p = g.player, b = p.body, w = g.world; const ctx = `${fase} passo ${i}`;
        const ruim = !Number.isFinite(b.x + b.y + b.vx + b.vy + p.hp + p.res) || p.hp > p.stats.maxHp + 1e-6 || p.hp < 0 || p.res < 0 || p.res > p.stats.maxRes + 1e-6
          || b.x < 0 || b.x > w.level.width || b.y < -3 || b.y > 60 || g.data.inv.gold < 0 || g.data.inv.items.length > g.data.inv.capacity
          || w.strikes.length > 200 || w.projectiles.length > 200 || w.timers.length > 200 || w.enemies.length > 120 || p.statuses.length > 14;
        if (ruim) throw new Error(`${ctx}: x=${b.x} y=${b.y} hp=${p.hp}/${p.stats.maxHp} res=${p.res}/${p.stats.maxRes} golpes=${w.strikes.length} proj=${w.projectiles.length} inimigos=${w.enemies.length}`);
        for (const e of w.enemies) if (!Number.isFinite(e.body.x + e.body.y + e.hp) || e.body.x < 0 || e.body.x > w.level.width || e.body.y > 60 || (e.def.flying && e.body.y < -3)) throw new Error(`${ctx}: ${e.def.id} em ${e.body.x},${e.body.y} hp=${e.hp} ai=${e.ai}`);
      }
    });
  }, 60000);
});

describe('campanha', () => {
  it('todas as fases podem ser atravessadas da entrada à saída', () => {
    for (const id of allStageIds()) {
      if (id === 'vila') continue;
      const g = jogo(id); const saida = g.levelData.portals.find((p) => p.id === 'saida')!; let preso = 0, xMax = 0, chegou = false;
      if (g.world.boss) { g.world.kill(g.world.boss); expect(g.world.portalsLocked.saida, id).toBe(false); }
      for (let i = 0; i < 60 * 180 && !chegou; i++) {
        const b = g.player.body; g.player.hp = g.player.stats.maxHp; g.player.statuses = [];
        // só o caminho interessa aqui: o robô não luta e, levando dano, seria jogado para trás sem fim por dezenas de inimigos
        g.player.invuln = 1;
        if (b.x > xMax + 0.05) { xMax = b.x; preso = 0; } else preso++;
        const buraco = b.onGround && g.world.groundAt(b.x + 1, b.y + 0.3) < b.y - 3;
        const pular = buraco || preso > 5 || b.vy > 0.5;
        g.input = { ...emptyInput(), moveX: 1, jump: pular && !(b.vy > 0 && b.vy < 3) && !(b.onGround && i % 8 === 0) }; // sem atacar: a sala secreta quebrável é um beco sem saída de propósito
        g.update(DT); chegou = Math.abs(g.player.body.x - saida.x) < 1.5;
      }
      expect(chegou, `${id}: parou em x=${xMax.toFixed(1)} de ${saida.x}`).toBe(true);
    }
  });
});
