import { Rng } from '../core/rng';
import { EventBus } from '../core/events';
import { ENEMIES } from '../data/enemies';
import { Actor, Enemy, type HitSpec } from './actor';
import { SolidGrid, makeBody, stepBody, overlap, bodyRect, groundBelow } from './physics';
import { computeDamage, deriveStats } from './stats';
import type { ChestPlacement, EnemyDef, LevelData, Portal, Rect, Stats } from './types';
import { updateEnemyAI } from './ai';

/** Golpe ativo (área de dano) — retângulo ou círculo, opcionalmente preso ao dono. */
export interface Strike {
  id: number;
  shape: 'rect' | 'circle';
  x: number; y: number; w: number; h: number; r: number;
  follow?: { actor: Actor; ox: number; oy: number };
  time: number;               // duração restante
  spec: HitSpec;
  hitIds: Set<number>;
  rehit?: number;             // se definido, pode atingir de novo a cada N s
  rehitTimers?: Map<number, number>;
}

export interface Projectile {
  id: number; team: Actor['team'];
  x: number; y: number; vx: number; vy: number;
  gravity: number; life: number; size: number; pierce: number;
  visual: string; spec: HitSpec; hitIds: Set<number>;
  homing: number; explode: number; dead: boolean; angle: number;
}

export interface Pickup {
  id: number; kind: 'gold' | 'item';
  x: number; y: number; vx: number; vy: number; onGround: boolean;
  amount: number; itemBase?: string; rarity?: string; payload?: unknown; age: number; collected: boolean;
}

export interface ChestState extends ChestPlacement { opened: boolean }

export interface Telegraph { x: number; y: number; w: number; h: number; time: number }

/** Interface que o Game implementa para tratar consequências persistentes. */
export interface WorldHooks {
  onEnemyKilled(e: Enemy, world: World): void;
  onChestOpened(c: ChestState, world: World): void;
  onPickup(p: Pickup, world: World): boolean;   // false = inventário cheio
  onSecretFound(index: number, world: World): void;
  onPlayerDeath(world: World): void;
  onBossDefeated(e: Enemy, world: World): void;
  isChestOpened(id: string): boolean;
  isSecretFound(levelId: string, index: number): boolean;
  isBossDefeated(enemyId: string): boolean;
}

export const NO_HOOKS: WorldHooks = {
  onEnemyKilled() {}, onChestOpened() {}, onPickup() { return true; }, onSecretFound() {}, onPlayerDeath() {}, onBossDefeated() {},
  isChestOpened: () => false, isSecretFound: () => false, isBossDefeated: () => false,
};

let uid = 1;
export const nextUid = () => uid++;

export function enemyStats(def: EnemyDef, elite: boolean): Stats {
  const hpMul = elite && def.rank === 'normal' ? 2.4 : 1;
  const atkMul = elite && def.rank === 'normal' ? 1.3 : 1;
  const s = deriveStats({ forca: 0, defesa: 0, vitalidade: 0, velocidade: 0, intelecto: 0 }, 1, {}, 0, 0);
  return {
    ...s, maxHp: Math.round(def.hp * hpMul), atk: Math.round(def.atk * atkMul), mag: Math.round(def.atk * atkMul), def: def.def,
    moveSpeed: def.speed, crit: 0.05, critDmg: 1.5, resist: { ...def.resist }, hpRegen: 0, resRegen: 0, lifesteal: 0, cdr: 0, atkSpeed: 1,
  };
}

/**
 * Mundo de uma fase em execução: atores, física, golpes, projéteis, coleta, portais.
 * O jogador é controlado por PlayerController (player.ts), criado pelo Game.
 */
export class World {
  readonly uid = nextUid();
  level: LevelData;
  grid: SolidGrid;
  rng: Rng;
  events: EventBus;
  hooks: WorldHooks;
  player!: Actor;
  enemies: Enemy[] = [];
  strikes: Strike[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  chests: ChestState[] = [];
  telegraphs: Telegraph[] = [];
  timers: { t: number; fn: () => void }[] = [];
  time = 0;
  boss: Enemy | null = null;
  bossActive = false;
  lastSafe = { x: 0, y: 0 };
  hazardTick = 0;
  secretsFound: boolean[] = [];
  portalsLocked: Record<string, boolean> = {};

  constructor(level: LevelData, events: EventBus, hooks: WorldHooks = NO_HOOKS, seed = level.seed) {
    this.level = level; this.events = events; this.hooks = hooks;
    this.rng = new Rng(seed ^ 0x5bd1e995);
    // cópia dos sólidos (quebráveis têm hp mutável)
    this.grid = new SolidGrid(level.solids.map((s) => ({ ...s })));
    this.chests = level.chests.map((c) => ({ ...c, opened: hooks.isChestOpened(c.id) }));
    this.secretsFound = level.secrets.map((_, i) => hooks.isSecretFound(level.id, i));
    for (const p of level.portals) this.portalsLocked[p.id] = !!p.locked;
    for (const s of level.spawns) this.spawnEnemy(s.enemy, s.x, s.y + 0.05, !!s.elite && ENEMIES[s.enemy].rank === 'normal');
    if (level.boss && !hooks.isBossDefeated(level.boss.enemy)) {
      this.boss = this.spawnEnemy(level.boss.enemy, level.boss.x, level.boss.y + 0.05, false);
    } else if (level.boss) {
      for (const p of level.portals) this.portalsLocked[p.id] = false;
    }
    this.lastSafe = { ...level.spawn };
  }

  spawnEnemy(id: string, x: number, y: number, elite: boolean, summonedBy = 0): Enemy {
    const def = ENEMIES[id];
    if (!def) throw new Error(`Inimigo desconhecido: ${id}`);
    const sc = elite ? 1.15 : 1;
    const body = makeBody(x, y, def.w * sc, def.h * sc);
    if (def.flying) { body.gravityScale = 0; body.y = y + 1.5; }
    if (def.family === 'fantasma') body.noClip = true;
    const e = new Enemy(def, body, enemyStats(def, elite), elite);
    e.summonedBy = summonedBy;
    if (summonedBy) { e.awake = true; e.ai = 'chase'; }
    this.enemies.push(e);
    return e;
  }

  addTimer(t: number, fn: () => void): void { this.timers.push({ t: this.time + t, fn }); }

  addStrike(s: Omit<Strike, 'id' | 'hitIds'>): Strike {
    const st: Strike = { ...s, id: nextUid(), hitIds: new Set() };
    this.strikes.push(st); return st;
  }

  addProjectile(p: Omit<Projectile, 'id' | 'hitIds' | 'dead' | 'angle'>): Projectile {
    const pr: Projectile = { ...p, id: nextUid(), hitIds: new Set(), dead: false, angle: Math.atan2(p.vy, p.vx) };
    this.projectiles.push(pr); return pr;
  }

  telegraph(x: number, y: number, w: number, h: number, time: number): void {
    this.telegraphs.push({ x, y, w, h, time });
    this.events.emit({ type: 'fx', name: 'telegraph', x, y, radius: w, scale: h, dir: time });
  }

  actorById(id: number): Actor | undefined {
    if (this.player && this.player.id === id) return this.player;
    return this.enemies.find((e) => e.id === id);
  }

  groundAt(x: number, y: number): number { return groundBelow(this.grid, x, y); }

  // ------------------------------------------------------------ atualização
  update(dt: number, playerUpdate: (dt: number) => void): void {
    this.time += dt;
    // temporizadores
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.t <= this.time);
      if (due.length) { this.timers = this.timers.filter((t) => t.t > this.time); for (const t of due) t.fn(); }
    }
    playerUpdate(dt);
    this.updateActorCommon(this.player, dt);

    const px = this.player.body.x;
    for (const e of this.enemies) {
      const near = Math.abs(e.body.x - px) < 34 || e.isBoss && this.bossActive || e.summonedBy;
      if (!near && !e.dead) continue;               // inimigos distantes "dormem"
      if (!e.dead) updateEnemyAI(this, e, dt);
      this.updateActorCommon(e, dt);
    }
    this.updateStrikes(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateHazards(dt);
    this.updateBoss();
    this.updateSecrets();
    this.telegraphs = this.telegraphs.filter((t) => (t.time -= dt) > 0);
    // remove inimigos mortos após animação
    this.enemies = this.enemies.filter((e) => !(e.dead && e.deadTime > 2.5));
  }

  private updateActorCommon(a: Actor, dt: number): void {
    a.stateTime += dt;
    if (a.invuln > 0) a.invuln -= dt;
    if (a.flash > 0) a.flash = Math.max(0, a.flash - dt * 4);
    if (a.dead) { a.deadTime += dt; a.body.vx *= 0.9; if (!(a instanceof Enemy && a.def.flying)) stepBody(a.body, dt, this.grid, this.level.width); return; }
    if (a.hitstun > 0) a.hitstun -= dt;
    // dash de habilidade
    if (a.dash) {
      a.body.vx = a.dash.vx; a.body.vy = Math.max(a.body.vy, 0);
      a.dash.time -= dt;
      if (a.dash.time <= 0) { a.dash = null; a.body.vx *= 0.3; }
    }
    // status
    for (const s of a.statuses) {
      s.time -= dt;
      if (s.id === 'queimadura' || s.id === 'veneno' || s.id === 'sangramento') {
        s.tick = (s.tick ?? 0) + dt;
        if (s.tick >= 0.5) {
          s.tick -= 0.5;
          const dmg = Math.max(1, Math.round(s.power * 0.5));
          this.damageRaw(a, dmg, s.id === 'queimadura' ? 'fogo' : s.id === 'veneno' ? 'veneno' : 'fisico', s.sourceId ?? 0);
        }
      }
    }
    a.statuses = a.statuses.filter((s) => s.time > 0 && !(s.id === 'barreira' && s.power <= 0));
    // regeneração
    if (!a.dead && a.hp < a.stats.maxHp && a.stats.hpRegen > 0) a.hp = Math.min(a.stats.maxHp, a.hp + a.stats.hpRegen * dt);
    const flying = a instanceof Enemy && (a.def.flying || a.body.gravityScale === 0);
    if (!flying || a.dead) stepBody(a.body, dt, this.grid, this.level.width);
    else { a.body.x += a.body.vx * dt; a.body.y += a.body.vy * dt; a.body.x = Math.max(a.body.w / 2, Math.min(this.level.width - a.body.w / 2, a.body.x)); }
  }

  // ------------------------------------------------------------ combate
  private strikeHits(s: Strike, a: Actor): boolean {
    const r = bodyRect(a.body);
    if (s.shape === 'rect') return overlap(r, { x: s.x, y: s.y, w: s.w, h: s.h });
    const cx = Math.max(r.x, Math.min(s.x, r.x + r.w)); const cy = Math.max(r.y, Math.min(s.y, r.y + r.h));
    return (cx - s.x) ** 2 + (cy - s.y) ** 2 <= s.r * s.r;
  }

  private updateStrikes(dt: number): void {
    for (const s of this.strikes) {
      if (s.follow) {
        // golpe preso ao dono acaba com ele: morto ou com a investida interrompida não fere mais
        const o = s.follow.actor;
        if (o.dead || (o instanceof Enemy && o.ai !== 'charging')) { s.time = 0; continue; }
        const f = s.follow; const fx = f.actor.body.x + f.ox * f.actor.facing; const fy = f.actor.body.y + f.oy;
        if (s.shape === 'rect') { s.x = fx - s.w / 2; s.y = fy; } else { s.x = fx; s.y = fy; }
      }
      const targets: Actor[] = s.spec.team === 'player' ? this.enemies : [this.player];
      for (const t of targets) {
        if (t.dead) continue;
        if (s.hitIds.has(t.id)) {
          if (!s.rehit) continue;
          const tm = (s.rehitTimers ??= new Map()); const left = (tm.get(t.id) ?? 0) - dt;
          tm.set(t.id, left); if (left > 0) continue;
        }
        if (!this.strikeHits(s, t)) continue;
        if (this.applyHit(t, s.spec, s.shape === 'circle' ? s.x : (s.follow ? s.follow.actor.body.x : s.x + s.w / 2))) {
          s.hitIds.add(t.id); if (s.rehit) s.rehitTimers!.set(t.id, s.rehit);
        }
      }
      if (s.spec.breaks) this.hitBreakables(s.shape === 'rect' ? { x: s.x, y: s.y, w: s.w, h: s.h } : { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 }, s.spec.power, s.id);
      s.time -= dt;
    }
    this.strikes = this.strikes.filter((s) => s.time > 0);
  }

  private brokenBy = new Set<string>();
  hitBreakables(r: Rect, power: number, sourceUid: number): boolean {
    let hit = false;
    this.grid.solids.forEach((sol, i) => {
      if (sol.kind !== 'breakable' || (sol.hp ?? 0) <= 0) return;
      if (!overlap(r, sol)) return;
      const key = `${sourceUid}:${i}`; if (this.brokenBy.has(key)) return;
      this.brokenBy.add(key); hit = true;
      sol.hp = (sol.hp ?? 0) - Math.max(10, power);
      this.events.emit({ type: 'fx', name: 'break', x: sol.x + sol.w / 2, y: sol.y + sol.h / 2 });
      if (sol.hp <= 0) {
        this.grid.rebuild();
        this.events.emit({ type: 'breakable', id: sol.id ?? i, x: sol.x, y: sol.y });
        this.events.emit({ type: 'sfx', name: 'break' });
      }
    });
    return hit;
  }

  /** Aplica um golpe. Retorna true se conectou. `fromX` define a direção do knockback/bloqueio. */
  applyHit(t: Actor, spec: HitSpec, fromX: number): boolean {
    if (t.dead || t.invuln > 0 || t.intangible) return false;
    const e = t instanceof Enemy ? t : null;
    if (e && e.ai === 'hidden') return false;
    const dir = t.body.x >= fromX ? 1 : -1;
    const blocking = t.state === 'defend' && t.facing === -dir && !spec.unblockable;
    const roll = this.rng.next();
    let { dmg, crit } = computeDamage(spec.power, 1, t.stats.def, spec.element, t.stats.resist, roll, spec.crit, spec.critDmg);
    if (e && e.shieldTime > 0) dmg = Math.round(dmg * 0.35);
    if (blocking) dmg = Math.max(1, Math.round(dmg * (this.player === t && (t as any).hasShield ? 0.15 : 0.3)));
    // barreira
    const bar = t.getStatus('barreira');
    if (bar && bar.power > 0) { const abs = Math.min(bar.power, dmg); bar.power -= abs; dmg -= abs; }
    t.hp -= dmg;
    t.flash = 1;
    const attacker = this.actorById(spec.attackerId);
    if (attacker && !attacker.dead && spec.lifesteal) attacker.hp = Math.min(attacker.stats.maxHp, attacker.hp + dmg * spec.lifesteal);
    this.events.emit({ type: 'hit', targetId: t.id, attackerId: spec.attackerId, damage: dmg, crit, x: t.body.x, y: t.body.y + t.body.h * 0.7, element: spec.element, blocked: blocking, team: t.team });
    this.events.emit({ type: 'fx', name: blocking ? 'block' : crit ? 'hit_crit' : elementFx(spec.element), x: t.body.x - dir * t.body.w * 0.3, y: t.body.y + t.body.h * 0.6, dir });
    this.events.emit({ type: 'sfx', name: blocking ? 'block' : crit ? 'hit_crit' : 'hit' });
    if (t === this.player && !blocking) this.events.emit({ type: 'shake', power: 0.25, time: 0.15 });
    if (crit && spec.team === 'player') this.events.emit({ type: 'shake', power: 0.12, time: 0.08 });
    (t as any).onDamaged?.(dmg, spec);
    if (attacker && (attacker as any).onDealtDamage) (attacker as any).onDealtDamage(dmg, t);
    if (!blocking) {
      const kbMul = 1 - t.kbResist;
      if (kbMul > 0 && !t.superArmor) {
        t.body.vx = dir * spec.kb * kbMul;
        if (spec.kbY && !(e && e.def.flying)) t.body.vy = spec.kbY * kbMul;
        t.hitstun = Math.max(t.hitstun, spec.stun * kbMul);
        if (spec.stun * kbMul > 0.05) t.setState('hurt');
      }
      if (spec.status && this.rng.next() < spec.status.chance) {
        const st = spec.status;
        const power = st.id === 'queimadura' || st.id === 'veneno' || st.id === 'sangramento' ? st.power * spec.power : st.power;
        t.addStatus(st.id, st.time * (e?.isBoss && (st.id === 'atordoado' || st.id === 'congelado') ? 0.35 : 1), power, spec.attackerId);
      }
    } else {
      t.body.vx = dir * spec.kb * 0.3;
    }
    if (t === this.player) t.invuln = blocking ? 0.15 : 0.7;
    if (t.hp <= 0) this.kill(t);
    return true;
  }

  /** Dano direto (DoT, perigos) sem knockback. */
  damageRaw(t: Actor, dmg: number, element: string, sourceId: number): void {
    if (t.dead) return;
    const r = t.stats.resist[element as keyof Stats['resist']] ?? 0;
    dmg = Math.max(1, Math.round(dmg * (1 - r)));
    t.hp -= dmg; t.flash = Math.max(t.flash, 0.5);
    this.events.emit({ type: 'hit', targetId: t.id, attackerId: sourceId, damage: dmg, crit: false, x: t.body.x, y: t.body.y + t.body.h * 0.8, element, blocked: false, team: t.team });
    if (t.hp <= 0) this.kill(t);
  }

  kill(t: Actor): void {
    if (t.dead) return;
    t.dead = true; t.hp = 0; t.setState('dead'); t.statuses = []; t.dash = null;
    this.events.emit({ type: 'death', id: t.id, x: t.body.x, y: t.body.y, enemy: t instanceof Enemy ? t.def.id : undefined, team: t.team });
    if (t instanceof Enemy) {
      this.events.emit({ type: 'sfx', name: t.def.family === 'esqueleto' ? 'bones' : t.def.family === 'fantasma' ? 'ghost' : 'death_enemy' });
      this.events.emit({ type: 'fx', name: 'death', x: t.body.x, y: t.body.y, color: t.def.look.accent });
      if (!t.summonedBy || t.isBoss) this.hooks.onEnemyKilled(t, this);
      else this.dropGold(t.body.x, t.body.y + 0.5, 1);
      if (t === this.boss) {
        this.bossActive = false;
        for (const id of Object.keys(this.portalsLocked)) this.portalsLocked[id] = false;
        for (const e of this.enemies) if (e.summonedBy && !e.dead) this.kill(e);
        this.events.emit({ type: 'bossDefeated', name: t.name });
        this.events.emit({ type: 'shake', power: 0.6, time: 0.8 });
        this.hooks.onBossDefeated(t, this);
      }
    } else if (t === this.player) {
      this.events.emit({ type: 'sfx', name: 'death_player' });
      this.events.emit({ type: 'playerDeath' });
      this.hooks.onPlayerDeath(this);
    }
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (p.dead) continue;
      p.life -= dt;
      if (p.homing > 0) {
        const targets: Actor[] = p.team === 'player' ? this.enemies : [this.player];
        let best: Actor | null = null; let bd = 14 * 14;
        for (const t of targets) { if (t.dead) continue; const d = (t.cx - p.x) ** 2 + (t.cy - p.y) ** 2; if (d < bd) { bd = d; best = t; } }
        if (best) {
          const sp = Math.hypot(p.vx, p.vy); const want = Math.atan2(best.cy - p.y, best.cx - p.x); let a = Math.atan2(p.vy, p.vx);
          let da = want - a; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
          a += Math.max(-p.homing * dt, Math.min(p.homing * dt, da));
          p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp;
        }
      }
      p.vy -= 34 * p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.angle = Math.atan2(p.vy, p.vx);
      const pr: Rect = { x: p.x - p.size / 2, y: p.y - p.size / 2, w: p.size, h: p.size };
      // colisão com sólidos
      let hitWall = false;
      for (const i of this.grid.query(pr.x, pr.x + pr.w)) {
        const s = this.grid.solids[i];
        if (s.oneWay || !this.grid.isActive(i)) continue;
        if (overlap(pr, s)) { hitWall = true; break; }
      }
      if (hitWall && p.team === 'player') this.hitBreakables(pr, p.spec.power, p.id);
      const targets: Actor[] = p.team === 'player' ? this.enemies : [this.player];
      for (const t of targets) {
        if (t.dead || p.hitIds.has(t.id)) continue;
        if (!overlap(pr, bodyRect(t.body))) continue;
        if (p.explode > 0) { hitWall = true; break; }
        if (this.applyHit(t, p.spec, p.x - Math.sign(p.vx) * 0.1)) {
          p.hitIds.add(t.id);
          if (p.pierce-- <= 0) { p.dead = true; break; }
        }
      }
      if (hitWall || p.life <= 0 || p.y < -5) {
        if (p.explode > 0 && !p.dead) this.explode(p);
        p.dead = true;
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  private explode(p: Projectile): void {
    this.events.emit({ type: 'fx', name: p.spec.element === 'fogo' ? 'fire_burst' : 'explosion', x: p.x, y: p.y, radius: p.explode });
    this.events.emit({ type: 'sfx', name: 'explosion' });
    this.addStrike({ shape: 'circle', x: p.x, y: p.y, w: 0, h: 0, r: p.explode, time: 0.08, spec: { ...p.spec, breaks: p.team === 'player' } });
  }

  dropGold(x: number, y: number, amount: number): void {
    const n = Math.min(6, Math.max(1, Math.round(amount / 8)));
    for (let i = 0; i < n; i++) {
      const each = i === n - 1 ? amount - Math.floor(amount / n) * (n - 1) : Math.floor(amount / n);
      if (each <= 0) continue;
      this.pickups.push({ id: nextUid(), kind: 'gold', x, y, vx: this.rng.range(-3, 3), vy: this.rng.range(5, 9), onGround: false, amount: each, age: 0, collected: false });
    }
  }
  dropItem(x: number, y: number, payload: unknown, baseId: string, rarity: string): void {
    this.pickups.push({ id: nextUid(), kind: 'item', x, y, vx: this.rng.range(-2.5, 2.5), vy: this.rng.range(6, 9), onGround: false, amount: 1, itemBase: baseId, rarity, payload, age: 0, collected: false });
  }

  private updatePickups(dt: number): void {
    const pb = this.player.body;
    for (const p of this.pickups) {
      p.age += dt;
      if (!p.onGround) {
        p.vy -= 30 * dt; p.x += p.vx * dt; const ny = p.y + p.vy * dt;
        const g = this.groundAt(p.x, p.y + 0.01);
        if (p.vy <= 0 && ny <= g) { p.y = g; p.vy = 0; p.vx = 0; p.onGround = true; } else p.y = ny;
        if (p.y < -3) { p.y = this.lastSafe.y; p.x = this.lastSafe.x; }
      }
      // ímã
      const dx = pb.x - p.x; const dy = pb.y + 0.8 - p.y; const d2 = dx * dx + dy * dy;
      if (p.age > 0.4 && d2 < (p.kind === 'gold' ? 9 : 2.2) && !this.player.dead) {
        if (p.kind === 'gold') { p.x += dx * dt * 10; p.y += dy * dt * 10; p.onGround = false; p.vy = 0; }
        if (d2 < 0.8) {
          if (this.hooks.onPickup(p, this)) p.collected = true;
        }
      }
    }
    this.pickups = this.pickups.filter((p) => !p.collected && p.age < 90);
  }

  private updateHazards(dt: number): void {
    const p = this.player; if (p.dead) return;
    const b = p.body;
    if (b.onGround) this.lastSafe = { x: b.x, y: b.y };
    else if (b.y < -3) { b.x = this.lastSafe.x; b.y = this.lastSafe.y + 0.05; b.vx = 0; b.vy = 0; } // fora do mapa
    this.hazardTick -= dt;
    for (const h of this.level.hazards) {
      if (h.kind === 'abismo') {
        if (b.y < 0.6 && b.x > h.x && b.x < h.x + h.w) {
          this.damageRaw(p, Math.round(p.stats.maxHp * 0.12), 'fisico', 0);
          // volta para a borda segura mais próxima
          const back = b.x - h.x < h.w / 2 ? h.x - 1.2 : h.x + h.w + 1.2;
          b.x = back; b.y = this.groundAt(back, 20) + 0.05; b.vx = 0; b.vy = 0;
          p.invuln = 1;
          this.events.emit({ type: 'sfx', name: 'hurt' });
        }
        for (const e of this.enemies) if (!e.dead && !e.def.flying && e.body.y < 0.4 && e.body.x > h.x && e.body.x < h.x + h.w) this.kill(e);
        continue;
      }
      if (this.hazardTick > 0) continue;
      if (overlap(bodyRect(b), h) && p.invuln <= 0) {
        this.damageRaw(p, Math.round(h.dps * 0.5 + p.stats.maxHp * 0.03), h.element, 0);
        b.vy = 9; p.invuln = 0.5;
        this.events.emit({ type: 'sfx', name: 'hurt' });
      }
    }
    if (this.hazardTick <= 0) this.hazardTick = 0.5;
  }

  private updateBoss(): void {
    const boss = this.boss; const arena = this.level.boss?.arena;
    if (!boss || boss.dead || !arena) return;
    if (!this.bossActive && this.player.body.x > arena.x + 2) {
      this.bossActive = true; boss.awake = true; boss.ai = 'chase';
      this.events.emit({ type: 'bossStart', name: boss.name });
      this.events.emit({ type: 'sfx', name: 'boss_roar' });
      this.events.emit({ type: 'shake', power: 0.4, time: 0.6 });
    }
    // trava a arena: impede o jogador de sair durante a luta
    if (this.bossActive && this.player.body.x < arena.x + 0.5) { this.player.body.x = arena.x + 0.5; if (this.player.body.vx < 0) this.player.body.vx = 0; }
  }

  private updateSecrets(): void {
    const b = this.player.body;
    this.level.secrets.forEach((s, i) => {
      if (this.secretsFound[i]) return;
      if (b.x > s.x && b.x < s.x + s.w && b.y >= s.y - 0.1 && b.y < s.y + s.h) {
        this.secretsFound[i] = true;
        this.events.emit({ type: 'secret', text: 'Área secreta descoberta!' });
        this.events.emit({ type: 'sfx', name: 'secret' });
        this.hooks.onSecretFound(i, this);
      }
    });
  }

  // ------------------------------------------------------------ interação
  nearestInteractable(): { kind: 'npc'; id: string; x: number } | { kind: 'portal'; portal: Portal } | { kind: 'chest'; chest: ChestState } | null {
    const b = this.player.body;
    for (const c of this.chests) if (!c.opened && Math.abs(c.x - b.x) < 1.4 && Math.abs(c.y - b.y) < 1.5) return { kind: 'chest', chest: c };
    for (const p of this.level.portals) if (Math.abs(p.x - b.x) < 1.6 && Math.abs(p.y - b.y) < 2) return { kind: 'portal', portal: p };
    for (const n of this.level.npcs) if (Math.abs(n.x - b.x) < 1.6 && Math.abs(n.y - b.y) < 2) return { kind: 'npc', id: n.npc, x: n.x };
    return null;
  }

  openChest(c: ChestState): void {
    if (c.opened) return;
    c.opened = true;
    this.events.emit({ type: 'fx', name: 'chest', x: c.x, y: c.y + 0.5 });
    this.events.emit({ type: 'sfx', name: 'chest' });
    this.hooks.onChestOpened(c, this);
  }
}

export function elementFx(el: string): string {
  switch (el) {
    case 'fogo': return 'fire_burst';
    case 'gelo': return 'ice_burst';
    case 'raio': return 'lightning';
    case 'sagrado': return 'holy';
    case 'sombra': return 'shadow';
    case 'veneno': return 'poison';
    default: return 'hit';
  }
}
