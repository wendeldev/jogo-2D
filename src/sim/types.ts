// Contratos centrais da simulação. Nada aqui depende de Babylon.js ou do DOM,
// o que permite testar toda a lógica de jogo em Node (vitest).

export type Element = 'fisico' | 'fogo' | 'gelo' | 'raio' | 'sagrado' | 'sombra' | 'veneno';
export const ELEMENTS: Element[] = ['fisico', 'fogo', 'gelo', 'raio', 'sagrado', 'sombra', 'veneno'];

export type ClassId = 'guerreiro' | 'mago' | 'arqueiro' | 'assassino';

export type Team = 'player' | 'enemy' | 'neutral';

/** Estados de animação/lógica. O renderizador mapeia cada um para uma pose. */
export type ActorState =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall'
  | 'attack' | 'skill' | 'cast' | 'defend'
  | 'hurt' | 'dead';

export interface Rect { x: number; y: number; w: number; h: number }

/** Atributos primários (pontos distribuídos pelo jogador). */
export interface Attributes { forca: number; defesa: number; vitalidade: number; velocidade: number; intelecto: number }
export type AttrKey = keyof Attributes;

/** Atributos derivados usados no combate. */
export interface Stats {
  maxHp: number; maxRes: number;
  atk: number; mag: number; def: number;
  crit: number;          // 0..1
  critDmg: number;       // multiplicador, ex 1.5
  moveSpeed: number;     // unidades/s
  atkSpeed: number;      // multiplicador de velocidade de ataque
  hpRegen: number; resRegen: number; // por segundo
  lifesteal: number;     // 0..1
  cdr: number;           // redução de recarga 0..0.5
  resist: Partial<Record<Element, number>>; // -1..0.9 (negativo = fraqueza)
}

export type StatusId =
  | 'queimadura' | 'veneno' | 'sangramento' | 'lentidao' | 'atordoado' | 'congelado'
  | 'furia' | 'barreira' | 'pressa' | 'regeneracao' | 'fortificado' | 'foco' | 'invisivel' | 'fraqueza';

export interface StatusEffect {
  id: StatusId;
  time: number;        // segundos restantes
  power: number;       // intensidade (dano por tick, % de bônus, etc.)
  tick?: number;       // acumulador interno de ticks
  sourceId?: number;
}

export type Rarity = 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario';
export const RARITIES: Rarity[] = ['comum', 'incomum', 'raro', 'epico', 'lendario'];

export type EquipSlot = 'arma' | 'escudo' | 'capacete' | 'armadura' | 'luvas' | 'botas' | 'anel' | 'amuleto';
export const EQUIP_SLOTS: EquipSlot[] = ['arma', 'escudo', 'capacete', 'armadura', 'luvas', 'botas', 'anel', 'amuleto'];

export type ItemKind = 'equip' | 'consumivel' | 'material' | 'missao';
export type WeaponType = 'espada' | 'cajado' | 'arco' | 'adagas';

/** Modificadores somáveis aplicados por equipamento, buffs e passivas. */
export interface StatMods {
  forca?: number; defesa?: number; vitalidade?: number; velocidade?: number; intelecto?: number;
  maxHp?: number; maxRes?: number; atk?: number; mag?: number; def?: number;
  crit?: number; critDmg?: number; moveSpeedPct?: number; atkSpeedPct?: number;
  hpRegen?: number; resRegen?: number; lifesteal?: number; cdr?: number;
  resist?: Partial<Record<Element, number>>;
  atkPct?: number; magPct?: number; defPct?: number; maxHpPct?: number;
}

/** Aparência de uma peça de equipamento (usada pelo renderizador). */
export interface Appearance {
  model: string;        // ex: 'espada_larga', 'elmo_chifres'
  color: string;        // hex #rrggbb
  accent?: string;      // hex
  glow?: string;        // hex de brilho (raro+)
}

export interface ItemBase {
  id: string; name: string; kind: ItemKind; desc: string;
  slot?: EquipSlot; weapon?: WeaponType; classes?: ClassId[];
  level: number; value: number; stack?: number;
  mods?: StatMods; appearance?: Appearance; element?: Element;
  use?: ConsumableEffect; rarity?: Rarity; unique?: boolean;
}

export type ConsumableEffect =
  | { type: 'heal'; amount: number; pct?: number }
  | { type: 'restore'; amount: number; pct?: number }
  | { type: 'status'; status: StatusId; time: number; power: number }
  | { type: 'cleanse' }
  | { type: 'return' };

/** Instância concreta de item (equipamentos têm rolagens próprias). */
export interface ItemInstance {
  uid: string;
  baseId: string;
  qty: number;
  rarity: Rarity;
  level: number;
  upgrade: number;        // +0..+10 no ferreiro
  affixes: StatMods;      // bônus aleatórios rolados
  name?: string;          // nome gerado (com prefixos)
}

export interface Hit {
  attackerId: number;
  damage: number; element: Element;
  kbX: number; kbY: number;
  stun: number;             // hitstun em segundos
  status?: { id: StatusId; time: number; power: number; chance: number };
  crit?: boolean;
  unblockable?: boolean;
  tag?: string;
}

/** Definição de efeito de habilidade, interpretada por sim/skills.ts. */
export type SkillEffect =
  | { kind: 'melee'; w: number; h: number; ox: number; oy: number; mult: number; hits?: number; interval?: number; kb?: number; kbY?: number; status?: Hit['status']; element?: Element; lunge?: number }
  | { kind: 'projectile'; speed: number; mult: number; count?: number; spread?: number; pierce?: number; gravity?: number; life?: number; size?: number; status?: Hit['status']; element?: Element; homing?: number; visual: string; explode?: number; kb?: number; delayBetween?: number }
  | { kind: 'aoe'; radius: number; mult: number; ox?: number; oy?: number; delay?: number; status?: Hit['status']; element?: Element; kb?: number; visual: string; hits?: number; interval?: number }
  | { kind: 'dash'; distance: number; time: number; mult?: number; iframes?: boolean; element?: Element; status?: Hit['status'] }
  | { kind: 'buff'; status: StatusId; time: number; power: number }
  | { kind: 'heal'; pct: number }
  | { kind: 'rain'; count: number; area: number; mult: number; element: Element; visual: string; interval: number; status?: Hit['status'] };

export interface SkillDef {
  id: string; classId: ClassId; name: string; desc: string; icon: string;
  type: 'ativa' | 'passiva' | 'definitiva';
  maxRank: number; reqLevel: number; requires?: string[];
  cost: number;            // recurso
  cooldown: number;        // s
  castTime: number;        // s em pose de conjuração/ataque
  scaling: 'atk' | 'mag';
  effects: SkillEffect[];
  /** Ganho por rank acima de 1 (multiplicador somado em cada efeito de dano). */
  rankBonus: number;
  passive?: StatMods;      // por rank, para passivas
  sfx: string;
  tier: number;            // linha na árvore (0..3)
}

export interface ClassDef {
  id: ClassId; name: string; title: string; desc: string;
  weapon: WeaponType; canShield: boolean;
  resource: { name: string; color: string; max: number; regen: number; onHit: number; onDamaged: number };
  baseAttr: Attributes; growth: Attributes;
  combo: { mult: number; w: number; h: number; ox: number; time: number; kb: number; projectile?: string }[];
  ranged: boolean;
  skills: string[];       // ids na ordem da árvore
  palette: { skin: string; hair: string; cloth: string; accent: string };
  startItems: string[];
}

export type AiKind = 'walker' | 'ranged' | 'flyer' | 'charger' | 'jumper' | 'caster' | 'boss';

export interface EnemyAttack {
  id: string; name?: string;
  kind: 'melee' | 'projectile' | 'aoe' | 'charge' | 'summon' | 'slam' | 'beam' | 'rain' | 'teleport';
  windup: number; recover: number; cooldown: number; range: number;
  mult: number; element?: Element;
  w?: number; h?: number; speed?: number; count?: number; spread?: number; radius?: number;
  summon?: string; summonCount?: number; status?: Hit['status']; visual?: string; gravity?: number; size?: number;
  weight?: number;
}

export interface EnemyDef {
  id: string; name: string; family: 'monstro' | 'zumbi' | 'esqueleto' | 'fantasma' | 'mumia' | 'demonio' | 'criatura' | 'besta';
  rank: 'normal' | 'elite' | 'subchefe' | 'chefe' | 'lendario';
  level: number; hp: number; atk: number; def: number; speed: number;
  w: number; h: number; ai: AiKind; aggro: number;
  resist: Partial<Record<Element, number>>;
  attacks: EnemyAttack[];
  xp: number; gold: [number, number];
  drops: { id: string; chance: number; qty?: [number, number] }[];
  look: { body: string; color: string; accent: string; eye: string; scale: number };
  flying?: boolean; kbResist?: number; contactDamage?: number;
  phases?: BossPhase[];
}

export interface BossPhase { hpBelow: number; name: string; attacks: string[]; speedMult: number; atkMult: number; onEnter?: 'summon' | 'enrage' | 'teleport' | 'shield' }

/** Geometria de fase. Coordenadas: x para a direita, y para cima, y=0 é o fundo do mundo. */
export interface Solid extends Rect { kind: 'ground' | 'platform' | 'wall' | 'breakable' | 'secret'; oneWay?: boolean; hp?: number; id?: number }

export interface Portal { id: string; x: number; y: number; to: string; label: string; locked?: boolean; reqQuest?: string; kind: 'saida' | 'entrada' | 'secreto' | 'chefe' | 'cidade' }

export interface SpawnPoint { enemy: string; x: number; y: number; elite?: boolean; group?: number }
export interface NpcPlacement { npc: string; x: number; y: number }
export interface ChestPlacement { x: number; y: number; tier: number; secret?: boolean; id: string }
export interface Hazard extends Rect { kind: 'espinhos' | 'lava' | 'veneno' | 'abismo'; dps: number; element: Element }

export type ThemeId = 'vila' | 'bosque' | 'catacumbas' | 'dunas' | 'cidadela' | 'picos';

export interface LevelData {
  id: string; name: string; region: string; theme: ThemeId;
  width: number; height: number; seed: number;
  spawn: { x: number; y: number };
  solids: Solid[];
  hazards: Hazard[];
  portals: Portal[];
  spawns: SpawnPoint[];
  npcs: NpcPlacement[];
  chests: ChestPlacement[];
  secrets: Rect[];             // áreas secretas (revelam minimapa/conquista)
  boss?: { enemy: string; x: number; y: number; arena: Rect };
  decor: DecorItem[];
  music: string;
  isTown?: boolean;
}

export interface DecorItem { type: 'arvore' | 'pinheiro' | 'arbusto' | 'rocha' | 'casa' | 'torre' | 'coluna' | 'lapide' | 'tocha' | 'cristal' | 'cacto' | 'ruina' | 'cerca' | 'placa' | 'cogumelo' | 'obelisco' | 'estatua' | 'fogueira' | 'poste'; x: number; y: number; z: number; s: number; v?: number }

export interface NpcDef { id: string; name: string; role: 'ferreiro' | 'mercadora' | 'mestre' | 'historia' | 'aldeao' | 'guarda'; look: { cloth: string; hair: string; skin: string; hat?: string }; greeting: string[]; shop?: string }

export type QuestObjective =
  | { type: 'kill'; enemy: string; count: number; label: string }
  | { type: 'killFamily'; family: EnemyDef['family']; count: number; label: string }
  | { type: 'collect'; item: string; count: number; label: string }
  | { type: 'reach'; level: string; label: string }
  | { type: 'talk'; npc: string; label: string }
  | { type: 'boss'; enemy: string; label: string };

export interface QuestDef {
  id: string; name: string; kind: 'principal' | 'secundaria';
  giver: string; reqLevel: number; requires?: string[];
  intro: DialogLine[]; outro: DialogLine[];
  objectives: QuestObjective[];
  reward: { xp: number; gold: number; items?: { id: string; qty: number; rarity?: Rarity }[]; skillPoints?: number; unlock?: string };
  turnIn?: string; // npc que recebe (padrão = giver)
}

export interface DialogLine { who: string; text: string }

export interface QuestState { id: string; status: 'ativa' | 'pronta' | 'concluida'; progress: number[] }
