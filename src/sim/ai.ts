import type { Enemy } from './actor';
import type { World } from './world';
import type { EnemyAttack } from './types';
import type { HitSpec } from './actor';
import { solidAt } from './physics';

/**
 * Inteligência artificial genérica dirigida por dados (EnemyDef.ai + attacks).
 * Arquétipos: walker, ranged, flyer, charger, jumper, caster e boss (com fases).
 */
export function updateEnemyAI(w: World, e: Enemy, dt: number): void {
  const p = w.player; const b = e.body;
  e.aiTime += dt;
  for (const k in e.cooldowns) e.cooldowns[k] -= dt;
  if (e.shieldTime > 0) e.shieldTime -= dt;
  if (e.contactCd > 0) e.contactCd -= dt;
  e.telegraph = 0;

  const dx = p.body.x - b.x; const dy = p.body.y - b.y; const dist = Math.abs(dx);
  const speed = e.stats.moveSpeed * e.speedMult * (e.hasStatus('lentidao') ? 0.55 : 1);

  // fases de chefe
  if (e.isBoss && e.def.phases) updatePhase(w, e);

  // atordoado/congelado/hitstun: não age
  if (e.incapacitated || e.hitstun > 0) {
    if (e.state !== 'hurt' && e.hitstun > 0) e.setState('hurt');
    if (e.incapacitated) { b.vx *= 0.8; e.setState('hurt'); }
    if (e.def.flying) { b.vx *= 0.9; b.vy *= 0.9; }
    if (e.ai === 'windup' || e.ai === 'charging') { e.ai = 'recover'; e.aiTime = 0; }
    return;
  }

  // despertar
  if (!e.awake) {
    const canSee = dist < e.def.aggro && (Math.abs(dy) < 6 || e.def.flying);
    if (canSee && !p.dead && !(e.isBoss && !w.bossActive)) { e.awake = true; e.ai = 'chase'; e.aiTime = 0; }
    else { patrol(w, e, speed * 0.4, dt); return; }
  }
  if (p.dead || p.intangible) { patrol(w, e, speed * 0.4, dt); if (p.dead) e.awake = false; return; }

  // dano de contato
  const contact = e.def.contactDamage ?? (e.isBoss ? 0.6 : 0.4);
  if (e.contactCd <= 0 && e.ai !== 'hidden' && Math.abs(dx) < (b.w + p.body.w) / 2 && dy > -p.body.h && dy < b.h) {
    e.contactCd = 0.8;
    w.applyHit(p, spec(e, contact, undefined, 5, 4), b.x);
  }

  switch (e.ai) {
    case 'idle': case 'patrol': case 'chase': {
      if (e.ai !== 'chase') { e.ai = 'chase'; e.aiTime = 0; }
      const atk = chooseAttack(w, e, dist, dy);
      if (atk) { startAttack(w, e, atk); return; }
      move(w, e, dx, dy, dist, speed, dt);
      break;
    }
    case 'windup': {
      const a = e.attack!;
      b.vx *= 0.7; if (e.def.flying) b.vy *= 0.8;
      e.telegraph = Math.min(1, e.aiTime / a.windup);
      e.attackPhase = 0.5 * e.telegraph;
      if (e.aiTime >= a.windup) executeAttack(w, e, a);
      break;
    }
    case 'charging': {
      e.attackPhase = 0.6;
      const a = e.attack!;
      b.vx = e.facing * (a.speed ?? 12);
      const ahead = b.x + e.facing * (b.w / 2 + 0.3);
      if (e.aiTime > a.range / (a.speed ?? 12) || b.hitWallL || b.hitWallR || (!e.def.flying && b.onGround && solidAt(w.grid, ahead, b.y + 0.5))) {
        e.ai = 'recover'; e.aiTime = 0; b.vx *= 0.2;
      }
      break;
    }
    case 'hop': {
      e.attackPhase = 0.5;
      if (b.onGround && e.aiTime > 0.15) { landSlam(w, e); e.ai = 'recover'; e.aiTime = 0; }
      break;
    }
    case 'hidden': {
      b.vx = 0; b.vy = 0;
      if (e.aiTime > 0.6) reappear(w, e);
      break;
    }
    case 'recover': {
      e.attackPhase = Math.min(1, 0.6 + e.aiTime);
      b.vx *= 0.8;
      if (e.def.flying) b.vy *= 0.85;
      if (e.aiTime >= (e.attack?.recover ?? 0.4)) { e.ai = 'chase'; e.aiTime = 0; e.attack = null; e.setState('idle'); }
      break;
    }
  }
}

function spec(e: Enemy, mult: number, a?: EnemyAttack, kb = 6, kbY = 5): HitSpec {
  return {
    attackerId: e.id, team: 'enemy', power: e.stats.atk * mult * e.atkMult, element: a?.element ?? 'fisico',
    crit: e.stats.crit, critDmg: e.stats.critDmg, kb, kbY, stun: 0.3, status: a?.status, unblockable: false,
  };
}

function patrol(w: World, e: Enemy, speed: number, dt: number): void {
  const b = e.body;
  if (e.def.flying) { hover(e, dt, e.homeY); b.vx = e.patrolDir * speed * 0.6; if (Math.abs(b.x - e.homeX) > 4) e.patrolDir = b.x > e.homeX ? -1 : 1; e.facing = e.patrolDir; e.setState('walk'); return; }
  if (e.def.ai === 'ranged' || e.def.ai === 'caster') { b.vx = 0; e.setState('idle'); return; }
  const ahead = b.x + e.patrolDir * (b.w / 2 + 0.4);
  const ledge = b.onGround && w.groundAt(ahead, b.y + 0.2) < b.y - 1.2;
  if (ledge || b.hitWallL || b.hitWallR) e.patrolDir = (e.patrolDir * -1) as 1 | -1;
  else if (Math.abs(b.x - e.homeX) > 5) e.patrolDir = b.x > e.homeX ? -1 : 1; // longe de casa: volta (sem inverter a cada quadro)
  b.vx = e.patrolDir * speed; e.facing = e.patrolDir;
  e.setState(Math.abs(b.vx) > 0.1 ? 'walk' : 'idle');
}

function hover(e: Enemy, dt: number, targetY: number): void {
  e.hoverPhase += dt * 2.2;
  const b = e.body;
  b.vy += ((targetY - b.y) * 2.5 - b.vy) * Math.min(1, dt * 3);
  b.vy += Math.sin(e.hoverPhase) * 0.6 * dt * 10 * 0.1;
}

function move(w: World, e: Enemy, dx: number, dy: number, dist: number, speed: number, dt: number): void {
  const b = e.body; const dir = (dx >= 0 ? 1 : -1) as 1 | -1;
  const kind = e.def.ai;
  e.facing = dir;
  if (e.def.flying) {
    // voadores: mantêm altura acima do jogador e orbitam
    const ty = w.player.body.y + (kind === 'caster' ? 3 : 1.6) + Math.sin(e.hoverPhase * 0.5) * 0.8;
    const keep = kind === 'flyer' ? 1.2 : kind === 'caster' ? 6 : kind === 'boss' ? 3 : 2;
    const want = dist > keep ? dir * speed : dist < keep * 0.6 ? -dir * speed * 0.6 : 0;
    b.vx += (want - b.vx) * Math.min(1, dt * 4);
    hover(e, dt, ty);
    e.setState('walk');
    return;
  }
  let want = 0;
  if (kind === 'ranged' || kind === 'caster') {
    const ideal = kind === 'ranged' ? 7 : 6;
    want = dist > ideal + 1 ? dir * speed : dist < ideal - 2 ? -dir * speed : 0;
  } else if (kind === 'jumper') {
    want = dir * speed;
  } else {
    want = dist > 1 ? dir * speed : 0;
  }
  // não cair de bordas (exceto perseguindo em queda curta)
  const ahead = b.x + Math.sign(want) * (b.w / 2 + 0.3);
  if (want !== 0 && b.onGround) {
    const g = w.groundAt(ahead, b.y + 0.3);
    if (g < b.y - 3) want = 0;
    // pular obstáculos baixos / degraus
    if ((b.hitWallL || b.hitWallR || solidAt(w.grid, ahead, b.y + 0.5)) && !solidAt(w.grid, ahead, b.y + 2.6)) b.vy = 12;
    // seguir jogador em plataforma acima
    if (dy > 2 && dist < 3 && kind !== 'ranged' && kind !== 'caster' && e.aiTime > 1) { b.vy = 13; e.aiTime = 0; }
  }
  b.vx += (want - b.vx) * Math.min(1, dt * 8);
  e.setState(Math.abs(b.vx) > 0.3 ? (Math.abs(b.vx) > 4 ? 'run' : 'walk') : 'idle');
}

function phaseAttacks(e: Enemy): EnemyAttack[] {
  if (!e.def.phases) return e.def.attacks;
  const ids = e.def.phases[e.phase].attacks;
  return e.def.attacks.filter((a) => ids.includes(a.id));
}

function chooseAttack(w: World, e: Enemy, dist: number, dy: number): EnemyAttack | null {
  const list = phaseAttacks(e).filter((a) => (e.cooldowns[a.id] ?? 0) <= 0);
  const vertOk = Math.abs(dy) < (e.def.flying ? 6 : 3.2);
  const usable = list.filter((a) => {
    if (a.kind === 'summon') return w.enemies.filter((x) => x.summonedBy === e.id && !x.dead).length < 4;
    if (a.kind === 'teleport') return dist > 8 || (e.isBoss && w.rng.chance(0.3));
    if (a.kind === 'melee' || a.kind === 'charge') return dist <= a.range && vertOk;
    return dist <= a.range;
  });
  if (!usable.length) return null;
  // chance de esperar um pouco para não atacar sem parar
  if (!e.isBoss && e.aiTime < 0.35) return null;
  return w.rng.weighted(usable, (a) => a.weight ?? 1);
}

function startAttack(w: World, e: Enemy, a: EnemyAttack): void {
  e.attack = a; e.ai = 'windup'; e.aiTime = 0;
  e.cooldowns[a.id] = a.cooldown / Math.max(0.6, e.speedMult);
  const p = w.player.body; const b = e.body;
  e.facing = p.x >= b.x ? 1 : -1;
  const isCast = a.kind === 'projectile' || a.kind === 'aoe' || a.kind === 'rain' || a.kind === 'summon' || a.kind === 'beam' || a.kind === 'teleport';
  e.setState(isCast && (e.def.ai === 'caster' || e.def.ai === 'ranged' || e.isBoss) ? 'cast' : 'attack');
  e.comboIndex = (e.comboIndex + 1) % 3;
  w.events.emit({ type: 'sfx', name: isCast ? 'enemy_cast' : 'enemy_attack' });
  // telegrafias
  const gy = (x: number) => { const g = w.groundAt(x, p.y + 1); return g === -Infinity ? p.y : g; }; // sobre abismo não há chão
  switch (a.kind) {
    case 'aoe': { const r = a.radius ?? 1.5; (e as any)._target = { x: p.x, y: gy(p.x) }; w.telegraph(p.x, gy(p.x) + r / 2, r * 2, r, a.windup); break; }
    case 'melee': { const ww = a.w ?? 1.5; w.telegraph(b.x + e.facing * (b.w / 2 + ww / 2), b.y + (a.h ?? 1.4) / 2, ww, a.h ?? 1.4, a.windup); break; }
    case 'beam': { const len = a.range; const hh = a.h ?? 1; const by = b.y + b.h * 0.5; (e as any)._beamY = by; w.telegraph(b.x + e.facing * len / 2, by, len, hh, a.windup); break; }
    case 'slam': { const r = a.radius ?? 1.5; w.telegraph(p.x, gy(p.x) + 0.4, r * 2, 0.8, a.windup + 0.4); (e as any)._target = { x: p.x, y: gy(p.x) }; break; }
    case 'charge': { w.telegraph(b.x + e.facing * a.range / 2, b.y + b.h / 2, a.range, b.h, a.windup); break; }
    case 'rain': {
      const pts: { x: number; y: number }[] = [];
      const n = a.count ?? 5; const r = a.radius ?? 1.2;
      for (let i = 0; i < n; i++) {
        const x = i === 0 ? p.x : p.x + w.rng.range(-a.range * 0.45, a.range * 0.45);
        const y = w.groundAt(x, p.y + 1); if (y === -Infinity) continue;
        pts.push({ x, y }); w.telegraph(x, y + r / 2, r * 2, r, a.windup + i * 0.12);
      }
      (e as any)._rain = pts; break;
    }
    default: break;
  }
}

function executeAttack(w: World, e: Enemy, a: EnemyAttack): void {
  const b = e.body; const p = w.player.body;
  e.ai = 'recover'; e.aiTime = 0;
  const sp = spec(e, a.mult, a, a.kind === 'melee' ? 7 : 5, 5);
  switch (a.kind) {
    case 'melee': {
      const ww = a.w ?? 1.5; const hh = a.h ?? 1.4;
      w.addStrike({ shape: 'rect', x: b.x + e.facing * (b.w / 2) + (e.facing > 0 ? 0 : -ww), y: b.y, w: ww, h: hh, r: 0, time: 0.12, spec: sp });
      w.events.emit({ type: 'fx', name: 'slash', x: b.x + e.facing * (b.w / 2 + ww / 2), y: b.y + hh * 0.6, dir: e.facing, scale: ww / 1.5, color: a.element ? undefined : '#ffffff' });
      w.events.emit({ type: 'sfx', name: 'swing_heavy' });
      break;
    }
    case 'projectile': {
      const n = a.count ?? 1; const spread = a.spread ?? 0;
      const ox = b.x + e.facing * b.w * 0.5; const oy = b.y + b.h * 0.6;
      const base = Math.atan2(p.y + 0.9 - oy, p.x - ox);
      for (let i = 0; i < n; i++) {
        const off = n > 1 ? (i / (n - 1) - 0.5) * spread * 2 : 0;
        const v = a.speed ?? 10;
        let vx: number, vy: number;
        if (a.gravity) {
          // tiro balístico: calcula velocidade para acertar o alvo (com dispersão no tempo de voo)
          const g = 34 * a.gravity; const ddx = p.x - ox; const ddy = p.y + 0.6 - oy;
          const T = Math.max(0.45, Math.abs(ddx) / v) * (1 + off * 0.8);
          vx = ddx / T; vy = (ddy + 0.5 * g * T * T) / T;
        } else { const ang = base + off; vx = Math.cos(ang) * v; vy = Math.sin(ang) * v; }
        w.addProjectile({ team: 'enemy', x: ox, y: oy, vx, vy, gravity: a.gravity ?? 0, life: (a.range / v) * 1.6, size: a.size ?? 0.5, pierce: 0, visual: a.visual ?? 'orbe_arcano', spec: sp, homing: 0, explode: 0 });
      }
      break;
    }
    case 'aoe': {
      const t = (e as any)._target ?? { x: p.x, y: p.y }; const r = a.radius ?? 1.5;
      w.addStrike({ shape: 'circle', x: t.x, y: t.y + r * 0.4, w: 0, h: 0, r, time: 0.15, spec: sp });
      w.events.emit({ type: 'fx', name: a.visual ?? 'explosion', x: t.x, y: t.y, radius: r });
      w.events.emit({ type: 'sfx', name: a.element === 'fogo' ? 'fire' : 'explosion' });
      break;
    }
    case 'charge': {
      e.ai = 'charging'; e.aiTime = 0; e.setState('run');
      w.addStrike({ shape: 'rect', x: 0, y: 0, w: b.w + 0.6, h: b.h, r: 0, time: a.range / (a.speed ?? 12) + 0.05, spec: sp, follow: { actor: e, ox: 0.3, oy: 0 } });
      w.events.emit({ type: 'sfx', name: 'dash' });
      break;
    }
    case 'slam': {
      const t = (e as any)._target ?? { x: p.x }; e.ai = 'hop'; e.aiTime = 0; e.setState('jump');
      const tt = 0.7; b.vx = (t.x - b.x) / tt; b.vy = 34 * tt / 2 * 1.0;
      if (e.def.flying) { b.x = t.x; b.y = Math.max(0, w.groundAt(t.x, b.y + 3)); landSlam(w, e); e.ai = 'recover'; }
      break;
    }
    case 'summon': {
      const n = a.summonCount ?? 2;
      for (let i = 0; i < n; i++) {
        const sx = Math.max(2, Math.min(w.level.width - 2, b.x + (i - (n - 1) / 2) * 2.4 + e.facing * 1.5));
        const sy = w.groundAt(sx, b.y + 3);
        const m = w.spawnEnemy(a.summon!, sx, (sy === -Infinity ? b.y : sy) + 0.05, false, e.id);
        w.events.emit({ type: 'fx', name: 'summon', x: m.body.x, y: m.body.y });
      }
      w.events.emit({ type: 'sfx', name: 'summon' });
      break;
    }
    case 'beam': {
      const len = a.range; const hh = a.h ?? 1; const by = (e as any)._beamY ?? b.y + b.h * 0.5;
      const x0 = e.facing > 0 ? b.x : b.x - len;
      w.addStrike({ shape: 'rect', x: x0, y: by - hh / 2, w: len, h: hh, r: 0, time: 0.25, spec: { ...sp, kb: 8 } });
      w.events.emit({ type: 'fx', name: a.visual ?? 'beam', x: b.x, y: by, dir: e.facing, radius: len });
      w.events.emit({ type: 'sfx', name: 'beam' });
      break;
    }
    case 'rain': {
      const pts: { x: number; y: number }[] = (e as any)._rain ?? [];
      const r = a.radius ?? 1.2;
      pts.forEach((pt, i) => w.addTimer(i * 0.12, () => {
        if (e.dead) return;
        w.addStrike({ shape: 'circle', x: pt.x, y: pt.y + r * 0.5, w: 0, h: 0, r, time: 0.12, spec: sp });
        w.events.emit({ type: 'fx', name: a.visual ?? 'meteoro', x: pt.x, y: pt.y, radius: r });
        if (i % 2 === 0) w.events.emit({ type: 'sfx', name: a.element === 'fogo' ? 'meteor' : 'explosion' });
      }));
      break;
    }
    case 'teleport': {
      e.ai = 'hidden'; e.aiTime = 0;
      w.events.emit({ type: 'fx', name: 'teleport', x: b.x, y: b.y });
      w.events.emit({ type: 'sfx', name: 'teleport' });
      break;
    }
  }
}

function landSlam(w: World, e: Enemy): void {
  const a = e.attack; const b = e.body; const r = a?.radius ?? 1.5;
  w.addStrike({ shape: 'circle', x: b.x, y: b.y + 0.3, w: 0, h: 0, r, time: 0.12, spec: spec(e, a?.mult ?? 1, a ?? undefined, 7, 9) });
  w.events.emit({ type: 'fx', name: 'slam', x: b.x, y: b.y, radius: r });
  w.events.emit({ type: 'shake', power: e.isBoss ? 0.45 : 0.15, time: 0.25 });
  w.events.emit({ type: 'sfx', name: 'quake' });
  b.vx = 0;
}

function reappear(w: World, e: Enemy): void {
  const p = w.player.body; const b = e.body;
  const side = w.rng.chance(0.5) ? 1 : -1;
  const off = w.rng.range(3, 5);
  const arena = w.level.boss?.arena;
  const at = (d: number) => {
    let x = p.x + d;
    if (e.isBoss && arena) x = Math.max(arena.x + 2, Math.min(arena.x + arena.w - 2, x));
    return Math.max(2, Math.min(w.level.width - 2, x));
  };
  // quem anda no chão não pode reaparecer sobre um abismo: tenta o outro lado e, por fim, fica onde está
  const half = b.w / 2;
  const firm = (x: number) => e.def.flying || [x - half, x, x + half].every((q) => w.groundAt(q, p.y + 4) !== -Infinity);
  const nx = [at(side * off), at(-side * off), at(side * (off + 4)), at(-side * (off + 4))].find(firm) ?? b.x;
  const g = w.groundAt(nx, p.y + 4);
  b.x = nx; b.y = e.def.flying ? Math.max(g, p.y) + 2 : (g === -Infinity ? p.y : g) + 0.05; b.vx = 0; b.vy = 0;
  e.facing = p.x >= b.x ? 1 : -1;
  e.ai = 'recover'; e.aiTime = 0; e.attack = null;
  w.events.emit({ type: 'fx', name: 'teleport', x: b.x, y: b.y });
}

function updatePhase(w: World, e: Enemy): void {
  const phases = e.def.phases!;
  const frac = e.hp / e.stats.maxHp;
  let idx = 0;
  phases.forEach((ph, i) => { if (frac <= ph.hpBelow) idx = i; });
  if (idx <= e.phase) return;
  e.phase = idx;
  const ph = phases[idx];
  e.speedMult = ph.speedMult; e.atkMult = ph.atkMult;
  e.cooldowns = {};
  w.events.emit({ type: 'bossPhase', name: ph.name, phase: idx });
  w.events.emit({ type: 'fx', name: 'phase', x: e.body.x, y: e.body.y + e.body.h / 2, color: e.def.look.accent, radius: 6 });
  w.events.emit({ type: 'sfx', name: 'boss_phase' });
  w.events.emit({ type: 'shake', power: 0.5, time: 0.5 });
  // empurrão de fase: afasta o jogador
  const p = w.player; const dir = p.body.x >= e.body.x ? 1 : -1;
  if (Math.abs(p.body.x - e.body.x) < 6) { p.body.vx = dir * 12; p.body.vy = 8; }
  switch (ph.onEnter) {
    case 'summon': {
      const s = e.def.attacks.find((a) => a.kind === 'summon');
      if (s) { e.attack = s; executeAttack(w, e, s); }
      break;
    }
    case 'teleport': e.ai = 'hidden'; e.aiTime = 0; break;
    case 'shield': e.shieldTime = 6; w.events.emit({ type: 'toast', text: `${e.name} ergue uma barreira!`, kind: 'warn' }); break;
    case 'enrage': e.addStatus('furia', 999, 0.2); w.events.emit({ type: 'toast', text: `${e.name} está enfurecido!`, kind: 'warn' }); break;
  }
  e.ai = e.ai === 'hidden' ? 'hidden' : 'recover'; e.aiTime = 0;
}
