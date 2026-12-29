import type { Body } from './physics';
import type { ActorState, Element, EnemyAttack, EnemyDef, Stats, StatusEffect, StatusId, Team } from './types';

let nextId = 1;
export function newActorId(): number { return nextId++; }

/** Base comum a jogador, inimigos e NPCs. */
export class Actor {
  id = newActorId();
  team: Team;
  body: Body;
  name: string;
  hp = 1; res = 0;
  stats: Stats;
  state: ActorState = 'idle';
  stateTime = 0;
  facing: 1 | -1 = 1;
  statuses: StatusEffect[] = [];
  invuln = 0;          // invulnerabilidade temporária (s)
  hitstun = 0;
  flash = 0;           // piscar de dano 0..1
  dead = false;
  deadTime = 0;
  kbResist = 0;
  superArmor = false;
  attackPhase = 0;
  comboIndex = 0;
  castColor?: string;
  /** Avanço/dash controlado por habilidade */
  dash: { vx: number; time: number; iframes: boolean } | null = null;

  constructor(team: Team, body: Body, stats: Stats, name: string) {
    this.team = team; this.body = body; this.stats = stats; this.name = name;
    this.hp = stats.maxHp;
  }

  setState(s: ActorState): void { if (this.state !== s) { this.state = s; this.stateTime = 0; } }

  hasStatus(id: StatusId): boolean { return this.statuses.some((s) => s.id === id); }
  getStatus(id: StatusId): StatusEffect | undefined { return this.statuses.find((s) => s.id === id); }
  /** Aplica (ou renova) um status; mantém o mais forte. */
  addStatus(id: StatusId, time: number, power: number, sourceId?: number): void {
    const cur = this.getStatus(id);
    if (cur) { cur.time = Math.max(cur.time, time); cur.power = Math.max(cur.power, power); return; }
    this.statuses.push({ id, time, power, tick: 0, sourceId });
  }
  get incapacitated(): boolean { return this.hasStatus('atordoado') || this.hasStatus('congelado'); }
  get intangible(): boolean { return this.hasStatus('invisivel'); }
  get cx(): number { return this.body.x; }
  get cy(): number { return this.body.y + this.body.h / 2; }
}

export type AiState = 'idle' | 'patrol' | 'chase' | 'windup' | 'recover' | 'charging' | 'hop' | 'hidden';

export class Enemy extends Actor {
  def: EnemyDef;
  elite: boolean;
  isBoss: boolean;
  ai: AiState = 'idle';
  aiTime = 0;
  attack: EnemyAttack | null = null;
  cooldowns: Record<string, number> = {};
  homeX: number;
  homeY: number;       // altura de patrulha dos voadores
  patrolDir: 1 | -1 = 1;
  phase = 0;
  telegraph = 0;
  summonedBy = 0;
  awake = false;
  atkMult = 1; speedMult = 1;
  shieldTime = 0;
  hoverPhase = Math.random() * 6.28;
  contactCd = 0;
  level: number;
  strafe = 0;

  constructor(def: EnemyDef, body: Body, stats: Stats, elite: boolean) {
    super('enemy', body, stats, elite && def.rank === 'normal' ? `${def.name} Feroz` : def.name);
    this.def = def; this.elite = elite; this.isBoss = def.rank === 'chefe' || def.rank === 'lendario' || def.rank === 'subchefe';
    this.homeX = body.x; this.homeY = body.y; this.kbResist = def.kbResist ?? 0; this.level = def.level;
  }
}

export interface HitSpec {
  attackerId: number; team: Team;
  power: number; element: Element;
  crit: number; critDmg: number;
  kb: number; kbY: number; stun: number;
  status?: { id: StatusId; time: number; power: number; chance: number };
  unblockable?: boolean;
  lifesteal?: number;
  breaks?: boolean;      // pode quebrar paredes
  tag?: string;
}
