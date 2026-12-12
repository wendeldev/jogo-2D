import { Actor, type HitSpec } from './actor';
import type { World } from './world';
import type { ClassDef, SkillDef, SkillEffect, Stats } from './types';
import { SKILLS } from '../data/skills';

/** Estado de entrada abstrato (teclado, toque ou testes preenchem isto). */
export interface InputState {
  moveX: number;               // -1..1
  down: boolean; up: boolean;
  jump: boolean; attack: boolean; defend: boolean;
  skills: boolean[];           // 0..3 habilidades + 4 = definitiva
  potion: boolean; interact: boolean;
}
export function emptyInput(): InputState {
  return { moveX: 0, down: false, up: false, jump: false, attack: false, defend: false, skills: [false, false, false, false, false], potion: false, interact: false };
}

export class PlayerActor extends Actor {
  cls: ClassDef;
  hasShield = false;
  weaponElement: HitSpec['element'] = 'fisico';
  constructor(cls: ClassDef, body: Actor['body'], stats: Stats, name: string) {
    super('player', body, stats, name);
    this.cls = cls; this.res = cls.resource.regen < 0 ? 0 : stats.maxRes;
  }
  onDamaged(_dmg: number): void { this.res = Math.min(this.stats.maxRes, this.res + this.cls.resource.onDamaged); }
  onDealtDamage(_dmg: number): void { this.res = Math.min(this.stats.maxRes, this.res + this.cls.resource.onHit); }
}

const COYOTE = 0.1, JUMP_BUFFER = 0.13, JUMP_V = 14.2, DOUBLE_JUMP_V = 12.5;

/**
 * Controlador do jogador: movimento responsivo (aceleração, coyote time, buffer de pulo,
 * pulo variável, pulo duplo, atravessar plataformas), combo, defesa e habilidades.
 */
export class PlayerController {
  p: PlayerActor;
  prev = emptyInput();
  coyote = 0; jumpBuffer = 0; jumpsLeft = 1;
  holdTime = 0;
  comboStep = 0; comboQueued = false; comboWindow = 0;
  attackTime = 0; attackDur = 0; attackFired = false; airAttacked = false;
  skillCasting: { def: SkillDef; rank: number; t: number; fired: boolean } | null = null;
  cooldowns: Record<string, number> = {};
  potionCd = 0;
  /** ranks de habilidades aprendidas e barra de atalhos (preenchidos pelo Game) */
  ranks: Record<string, number> = {};
  hotbar: (string | null)[] = [null, null, null, null, null];
  onPotion: () => boolean = () => false;
  onInteract: () => void = () => {};
  landed = false;

  constructor(p: PlayerActor) { this.p = p; }

  pressed(i: InputState, k: 'jump' | 'attack' | 'potion' | 'interact' | 'up'): boolean { return i[k] && !this.prev[k]; }

  update(w: World, i: InputState, dt: number): void {
    const p = this.p; const b = p.body;
    for (const k in this.cooldowns) if (this.cooldowns[k] > 0) this.cooldowns[k] -= dt;
    if (this.potionCd > 0) this.potionCd -= dt;
    // recurso
    const r = p.cls.resource;
    if (!p.dead) p.res = Math.max(0, Math.min(p.stats.maxRes, p.res + (r.regen < 0 ? r.regen : p.stats.resRegen) * dt));

    if (p.dead) { this.prev = { ...i, skills: [...i.skills] }; return; }

    if (b.onGround) { this.coyote = COYOTE; this.jumpsLeft = 1; this.airAttacked = false; } else this.coyote -= dt;
    if (this.pressed(i, 'jump')) this.jumpBuffer = JUMP_BUFFER; else this.jumpBuffer -= dt;

    if (this.pressed(i, 'potion') && this.potionCd <= 0) { if (this.onPotion()) this.potionCd = 1; }
    if ((this.pressed(i, 'interact') || (this.pressed(i, 'up') && Math.abs(i.moveX) < 0.4))) this.onInteract();

    const busy = this.updateActions(w, i, dt);
    const stunned = p.incapacitated || p.hitstun > 0;

    // movimento horizontal
    const speedMul = p.state === 'defend' ? 0 : busy ? (b.onGround ? 0.15 : 0.6) : 1;
    let target = 0;
    if (!stunned && Math.abs(i.moveX) > 0.15) {
      this.holdTime += dt;
      const run = this.holdTime > 0.22 && Math.abs(i.moveX) > 0.6;
      target = Math.sign(i.moveX) * p.stats.moveSpeed * (run ? 1 : 0.62) * speedMul;
      if (!busy && p.state !== 'defend') p.facing = i.moveX > 0 ? 1 : -1;
    } else this.holdTime = 0;
    if (!p.dash && !stunned) {
      const accel = b.onGround ? 70 : 38;
      const dv = target - b.vx; const maxDv = accel * dt;
      b.vx += Math.max(-maxDv, Math.min(maxDv, dv));
    } else if (stunned && b.onGround) b.vx *= 0.85;

    // pulo
    if (!stunned && !busy && this.jumpBuffer > 0) {
      if (i.down && b.onGround && w.grid.solids[b.groundId]?.oneWay) {
        b.dropThrough = 0.25; b.onGround = false; this.jumpBuffer = 0;
      } else if (this.coyote > 0) {
        b.vy = JUMP_V; this.coyote = 0; this.jumpBuffer = 0;
        w.events.emit({ type: 'sfx', name: 'jump' }); w.events.emit({ type: 'fx', name: 'jump', x: b.x, y: b.y });
      } else if (this.jumpsLeft > 0) {
        b.vy = DOUBLE_JUMP_V; this.jumpsLeft--; this.jumpBuffer = 0;
        w.events.emit({ type: 'sfx', name: 'jump' }); w.events.emit({ type: 'fx', name: 'dust', x: b.x, y: b.y });
      }
    }
    if (!i.jump && b.vy > 4 && !p.dash) b.vy *= 0.82; // pulo variável

    // estados de animação de locomoção
    if (!busy && !stunned && p.state !== 'defend') {
      if (!b.onGround) p.setState(b.vy > 0 ? 'jump' : 'fall');
      else if (Math.abs(b.vx) > 0.4) p.setState(Math.abs(b.vx) > p.stats.moveSpeed * 0.75 ? 'run' : 'walk');
      else p.setState('idle');
    } else if (stunned && p.state !== 'hurt') p.setState('hurt');
    if (b.onGround && !this.landed) { w.events.emit({ type: 'fx', name: 'land', x: b.x, y: b.y }); w.events.emit({ type: 'sfx', name: 'land' }); }
    this.landed = b.onGround;
    this.prev = { ...i, skills: [...i.skills] };
  }

  /** Ataques, defesa e habilidades. Retorna true se o jogador está ocupado com uma ação. */
  private updateActions(w: World, i: InputState, dt: number): boolean {
    const p = this.p; const b = p.body;
    if (p.incapacitated || p.hitstun > 0) { this.cancelAttack(); return false; }

    // conjuração de habilidade em andamento
    if (this.skillCasting) {
      const c = this.skillCasting; c.t += dt;
      p.attackPhase = Math.min(1, c.t / Math.max(0.05, c.def.castTime));
      const fireAt = c.def.castTime * 0.35;
      if (!c.fired && c.t >= fireAt) { c.fired = true; this.fireSkill(w, c.def, c.rank); }
      if (c.t >= c.def.castTime) { this.skillCasting = null; p.superArmor = false; p.setState('idle'); }
      return true;
    }

    // iniciar habilidade
    for (let s = 0; s < 5; s++) {
      if (!i.skills[s] || this.prev.skills[s]) continue;
      const id = this.hotbar[s]; if (!id) continue;
      const res = this.tryCast(w, id);
      if (res) return true;
    }

    // ataque básico / combo
    if (this.attackDur > 0) {
      this.attackTime += dt;
      const step = p.cls.combo[this.comboStep];
      p.attackPhase = Math.min(1, this.attackTime / this.attackDur);
      if (this.pressed(i, 'attack') && p.attackPhase > 0.3) this.comboQueued = true;
      if (!this.attackFired && p.attackPhase >= 0.4) { this.attackFired = true; this.fireBasic(w, step); }
      if (this.attackTime >= this.attackDur) {
        this.attackDur = 0;
        if (this.comboQueued && this.comboStep < p.cls.combo.length - 1 && (b.onGround || !this.airAttacked)) { this.startAttack(w, this.comboStep + 1); return true; }
        this.comboWindow = 0.35; p.setState('idle');
      }
      return true;
    }
    if (this.comboWindow > 0) this.comboWindow -= dt;
    if (this.pressed(i, 'attack') && (b.onGround || !this.airAttacked)) {
      const next = this.comboWindow > 0 ? (this.comboStep + 1) % p.cls.combo.length : 0;
      this.startAttack(w, next);
      if (!b.onGround) this.airAttacked = true;
      return true;
    }

    // defesa
    if (i.defend && b.onGround) { p.setState('defend'); return false; }
    if (p.state === 'defend') p.setState('idle');
    return false;
  }

  private cancelAttack(): void { this.attackDur = 0; this.skillCasting = null; this.p.superArmor = false; }

  private startAttack(w: World, step: number): void {
    const p = this.p; const st = p.cls.combo[step];
    this.comboStep = step; this.comboQueued = false;
    this.attackTime = 0; this.attackFired = false;
    this.attackDur = st.time / p.stats.atkSpeed;
    p.comboIndex = step; p.attackPhase = 0;
    p.setState('attack'); p.stateTime = 0;
    w.events.emit({ type: 'sfx', name: st.projectile ? (p.cls.weapon === 'arco' ? 'bow' : 'cast') : step === p.cls.combo.length - 1 ? 'swing_heavy' : 'swing' });
  }

  baseSpec(mult: number, scaling: 'atk' | 'mag', kb: number, element?: HitSpec['element']): HitSpec {
    const p = this.p; const power = (scaling === 'atk' ? p.stats.atk : p.stats.mag) * mult;
    return { attackerId: p.id, team: 'player', power, element: element ?? p.weaponElement, crit: p.stats.crit, critDmg: p.stats.critDmg, kb, kbY: kb * 0.5, stun: 0.28, lifesteal: p.stats.lifesteal, breaks: true };
  }

  private fireBasic(w: World, st: ClassDef['combo'][number]): void {
    const p = this.p; const b = p.body;
    const scaling = p.cls.id === 'mago' ? 'mag' : 'atk';
    const spec = this.baseSpec(st.mult, scaling, st.kb);
    if (st.projectile) {
      const big = st.projectile.endsWith('grande') || st.projectile === 'flecha_pesada';
      const speed = p.cls.weapon === 'arco' ? 26 : 17;
      w.addProjectile({ team: 'player', x: b.x + p.facing * 0.6, y: b.y + 1.15, vx: p.facing * speed, vy: p.cls.weapon === 'arco' ? 0.8 : 0, gravity: p.cls.weapon === 'arco' ? 0.08 : 0, life: 0.9, size: big ? 0.8 : 0.45, pierce: big ? 1 : 0, visual: st.projectile, spec, homing: p.cls.id === 'mago' ? 2 : 0, explode: p.cls.id === 'mago' && big ? 1.4 : 0 });
    } else {
      const x = p.facing > 0 ? b.x + st.ox - st.w / 2 + 0.3 : b.x - st.ox - st.w / 2 - 0.3;
      w.addStrike({ shape: 'rect', x, y: b.y + 0.1, w: st.w, h: st.h, r: 0, time: 0.1, spec });
      w.events.emit({ type: 'fx', name: 'slash', x: b.x + p.facing * st.ox, y: b.y + 1, dir: p.facing, scale: st.w / 1.8, color: p.weaponElement !== 'fisico' ? elementColor(p.weaponElement) : undefined });
      b.vx += p.facing * 2.5; // pequeno avanço do golpe
    }
  }

  /** Tenta conjurar; retorna true se começou. */
  tryCast(w: World, id: string): boolean {
    const p = this.p; const def = SKILLS[id]; const rank = this.ranks[id] ?? 0;
    if (!def || rank <= 0 || def.type === 'passiva') return false;
    if ((this.cooldowns[id] ?? 0) > 0) return false;
    if (p.res < def.cost) { w.events.emit({ type: 'toast', text: `${p.cls.resource.name} insuficiente`, kind: 'warn' }); w.events.emit({ type: 'sfx', name: 'ui_error' }); return false; }
    p.res -= def.cost;
    this.cooldowns[id] = def.cooldown * (1 - p.stats.cdr);
    this.attackDur = 0;
    this.skillCasting = { def, rank, t: 0, fired: false };
    p.attackPhase = 0; p.comboIndex = (p.comboIndex + 1) % 3;
    const el = (def.effects.find((e) => (e as { element?: string }).element) as { element?: string } | undefined)?.element;
    p.castColor = elementColor(el ?? (def.scaling === 'mag' ? 'raio' : 'fisico'));
    p.setState(def.scaling === 'mag' || def.type === 'definitiva' ? 'cast' : 'skill'); p.stateTime = 0;
    if (def.type === 'definitiva') { p.superArmor = true; p.invuln = Math.max(p.invuln, def.castTime); w.events.emit({ type: 'shake', power: 0.3, time: 0.4 }); }
    // dashes saem imediatamente
    if (def.effects.some((e) => e.kind === 'dash')) { this.skillCasting.fired = true; this.fireSkill(w, def, rank); }
    w.events.emit({ type: 'sfx', name: def.sfx || 'cast' });
    return true;
  }

  fireSkill(w: World, def: SkillDef, rank: number): void {
    for (const eff of def.effects) runEffect(w, this, def, rank, eff);
  }
}

export function elementColor(el: string): string {
  switch (el) {
    case 'fogo': return '#ff7a20'; case 'gelo': return '#90e0ff'; case 'raio': return '#c0a0ff';
    case 'sagrado': return '#ffe680'; case 'sombra': return '#a040e0'; case 'veneno': return '#80e040';
    default: return '#ffffff';
  }
}

/** Executa um efeito de habilidade do jogador. */
function runEffect(w: World, c: PlayerController, def: SkillDef, rank: number, eff: SkillEffect): void {
  const p = c.p; const b = p.body; const f = p.facing;
  const multOf = (m: number) => m * (1 + def.rankBonus * (rank - 1));
  switch (eff.kind) {
    case 'melee': {
      const spec = { ...c.baseSpec(multOf(eff.mult), def.scaling, eff.kb ?? 5, eff.element), status: eff.status, kbY: eff.kbY ?? 3 };
      const hits = eff.hits ?? 1;
      for (let h = 0; h < hits; h++) w.addTimer(h * (eff.interval ?? 0.1), () => {
        const x = f > 0 ? b.x + eff.ox - eff.w / 2 + 0.3 : b.x - eff.ox - eff.w / 2 - 0.3;
        w.addStrike({ shape: 'rect', x, y: b.y + eff.oy, w: eff.w, h: eff.h, r: 0, time: 0.1, spec });
        w.events.emit({ type: 'fx', name: 'slash', x: b.x + f * eff.ox, y: b.y + 1, dir: f, scale: 1.3, color: elementColor(eff.element ?? 'fisico') });
      });
      if (eff.lunge) b.vx = f * eff.lunge * 4;
      break;
    }
    case 'projectile': {
      const n = eff.count ?? 1; const spread = eff.spread ?? 0;
      const spec = { ...c.baseSpec(multOf(eff.mult), def.scaling, eff.kb ?? 3, eff.element), status: eff.status };
      for (let k = 0; k < n; k++) {
        const fire = () => {
          const off = n > 1 ? (k / (n - 1) - 0.5) * spread * 2 : 0;
          const ang = (f > 0 ? 0 : Math.PI) + off * f + (eff.gravity ? 0.05 : 0) * f;
          w.addProjectile({ team: 'player', x: b.x + f * 0.6, y: b.y + 1.15, vx: Math.cos(ang) * eff.speed, vy: Math.sin(ang) * eff.speed, gravity: eff.gravity ?? 0, life: eff.life ?? 1.3, size: eff.size ?? 0.5, pierce: eff.pierce ?? 0, visual: eff.visual, spec, homing: eff.homing ?? 0, explode: eff.explode ?? 0 });
        };
        if (eff.delayBetween) w.addTimer(k * eff.delayBetween, fire); else fire();
      }
      break;
    }
    case 'aoe': {
      const spec = { ...c.baseSpec(multOf(eff.mult), def.scaling, eff.kb ?? 4, eff.element), status: eff.status, unblockable: true };
      const hits = eff.hits ?? 1;
      const cx = () => b.x + f * (eff.ox ?? 0); const cy = () => b.y + (eff.oy ?? 0) + Math.min(eff.radius * 0.4, 1.2);
      w.addTimer(eff.delay ?? 0, () => {
        w.events.emit({ type: 'fx', name: eff.visual, x: cx(), y: b.y, radius: eff.radius, dir: f });
        if (def.type === 'definitiva') w.events.emit({ type: 'shake', power: 0.5, time: 0.5 });
        for (let h = 0; h < hits; h++) w.addTimer(h * (eff.interval ?? 0.15), () => {
          w.addStrike({ shape: 'circle', x: cx(), y: cy(), w: 0, h: 0, r: eff.radius, time: 0.08, spec });
          if (h > 0 && h % 2 === 0) w.events.emit({ type: 'sfx', name: 'hit' });
        });
      });
      break;
    }
    case 'dash': {
      const vx = (eff.distance / eff.time) * f;
      p.dash = { vx, time: eff.time, iframes: !!eff.iframes };
      if (eff.iframes) p.invuln = Math.max(p.invuln, eff.time + 0.1);
      if (eff.mult) {
        const spec = { ...c.baseSpec(multOf(eff.mult), def.scaling, 7, eff.element), status: eff.status };
        w.addStrike({ shape: 'rect', x: 0, y: 0, w: 1.8, h: 1.8, r: 0, time: eff.time + 0.05, spec, follow: { actor: p, ox: 0.4, oy: 0 } });
      }
      w.events.emit({ type: 'fx', name: eff.element === 'sombra' ? 'shadow' : 'dust', x: b.x, y: b.y + 0.5, dir: f });
      if (eff.distance < 0) b.vy = 8;
      break;
    }
    case 'buff': {
      const power = eff.status === 'barreira' ? eff.power * p.stats.mag * (1 + def.rankBonus * (rank - 1)) : eff.power * (1 + def.rankBonus * (rank - 1));
      p.addStatus(eff.status, eff.time, power);
      w.events.emit({ type: 'fx', name: 'buff', x: b.x, y: b.y, color: eff.status === 'barreira' ? '#80c0ff' : eff.status === 'invisivel' ? '#a040e0' : '#ffc040' });
      break;
    }
    case 'heal': {
      p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.maxHp * eff.pct);
      w.events.emit({ type: 'fx', name: 'heal', x: b.x, y: b.y });
      break;
    }
    case 'rain': {
      const spec = { ...c.baseSpec(multOf(eff.mult), def.scaling, 3, eff.element), status: eff.status, unblockable: true };
      for (let k = 0; k < eff.count; k++) w.addTimer(0.25 + k * eff.interval, () => {
        const x = b.x + f * (1.5 + w.rng.range(0, eff.area));
        const g = w.groundAt(x, b.y + 6); const y = g === -Infinity ? b.y : g;
        w.addStrike({ shape: 'circle', x, y: y + 0.6, w: 0, h: 0, r: 1.3, time: 0.1, spec });
        w.events.emit({ type: 'fx', name: eff.visual === 'flecha' ? 'hit' : eff.visual, x, y, radius: 1.3 });
        if (eff.visual === 'flecha') w.events.emit({ type: 'fx', name: 'dust', x, y });
        if (k % 3 === 0) w.events.emit({ type: 'sfx', name: eff.visual === 'meteoro' ? 'meteor' : 'hit' });
      });
      break;
    }
  }
}
