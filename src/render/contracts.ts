// Contratos entre a camada de renderização (Babylon.js) e o restante do jogo.
// Convenções do mundo 3D:
//   - x para a direita, y para cima, z = profundidade (z > 0 fica ATRÁS do plano de jogo,
//     z < 0 fica à frente, mais perto da câmera). O plano de jogo é z = 0.
//   - 1 unidade = 1 metro. O jogador mede ~1.8 de altura. Pés em y = posição do ator.
//   - A câmera é de perspectiva, olha para +z a partir de z ≈ -22, com leve inclinação.
import type { ActorState, Appearance, ClassId, EquipSlot, LevelData, WeaponType, EnemyDef, NpcDef } from '../sim/types';
import type { Scene, TransformNode, AbstractMesh, ShadowGenerator } from './babylon';

export type Quality = 'baixa' | 'media' | 'alta';

/** Dados de pose que a simulação envia ao rig a cada quadro. */
export interface PoseInput {
  state: ActorState;
  stateTime: number;        // segundos desde que entrou no estado
  facing: 1 | -1;           // 1 = olhando para +x
  speed: number;            // |vx| em unidades/s
  vy: number;               // velocidade vertical
  onGround: boolean;
  attackPhase: number;      // 0..1 progresso do golpe atual (attack/skill/cast)
  comboIndex: number;       // 0,1,2,(3) para variar o golpe
  hurtFlash: number;        // 0..1 intensidade do piscar de dano
  invisible: boolean;       // furtividade/intangível (semi-transparente)
  castColor?: string;       // cor da magia sendo conjurada
  weapon: WeaponType | null;
}

export interface HumanoidLook { skin: string; hair: string; cloth: string; accent: string; hat?: string }

export interface HumanoidRig {
  root: TransformNode;                  // posicione root.position = (x, y, 0)
  /** Troca a peça visual de um slot (null remove). Ex.: setEquipment('capacete', {model:'elmo_chifres', color:'#888'}) */
  setEquipment(slot: EquipSlot, app: Appearance | null): void;
  update(dt: number, pose: PoseInput): void;
  /** Ponto (mundo) da ponta da arma/mão principal, para efeitos. */
  getHandWorld(): { x: number; y: number; z: number };
  meshes(): AbstractMesh[];
  dispose(): void;
}

export interface MonsterRig {
  root: TransformNode;
  update(dt: number, pose: PoseInput & { telegraph: number; phase: number }): void; // telegraph 0..1 = carregando ataque
  /** Fora da tela: pausa as animações (o próximo update retoma). */
  sleep?(): void;
  meshes(): AbstractMesh[];
  dispose(): void;
}

export type CreateHumanoid = (scene: Scene, look: HumanoidLook, opts?: { classId?: ClassId; npc?: boolean; npcId?: string; scale?: number }) => HumanoidRig;
export type CreateMonster = (scene: Scene, def: EnemyDef, elite: boolean) => MonsterRig;

export interface EnvironmentHandle {
  /** Chamado todo quadro com a posição da câmera (para parallax, nuvens, partículas). */
  update(dt: number, camX: number, camY: number): void;
  /** Remove visualmente um sólido quebrável (id = Solid.id). */
  breakSolid(id: number): void;
  /** Destranca visualmente um portal. */
  setPortalLocked(portalId: string, locked: boolean): void;
  /** Abre um baú (id = ChestPlacement.id). */
  openChest(id: string): void;
  shadow?: ShadowGenerator;
  dispose(): void;
}
export type BuildEnvironment = (scene: Scene, level: LevelData, quality: Quality) => EnvironmentHandle;

export interface FxSystem {
  /** Efeito pontual. Nomes: ver FX_NAMES. */
  spawn(name: string, x: number, y: number, opts?: { dir?: number; color?: string; radius?: number; scale?: number }): void;
  /** Visual de projétil persistente; retorna handle movido pela simulação. */
  projectile(visual: string, x: number, y: number, size: number): { set(x: number, y: number, angle: number): void; dispose(): void };
  /** Telegrafa área de ataque inimigo (círculo/retângulo no chão). */
  telegraph(x: number, y: number, w: number, h: number, time: number, color?: string): void;
  update(dt: number): void;
  dispose(): void;
}

export const FX_NAMES = [
  'hit', 'hit_crit', 'block', 'slash', 'explosion', 'fire_burst', 'ice_burst', 'lightning', 'holy', 'shadow', 'poison',
  'heal', 'levelup', 'buff', 'death', 'dust', 'jump', 'land', 'portal', 'chest', 'pickup', 'summon', 'teleport',
  'giro', 'tremor', 'lamina_luz', 'raio', 'meteoro', 'runa', 'cortes', 'eclipse', 'fogo_chao', 'maldicao', 'raiz', 'osso',
  'estrela', 'supernova', 'raio_sol', 'raio_cosmico', 'beam', 'break', 'phase', 'slam',
] as const;

export const PROJECTILE_VISUALS = [
  'orbe_arcano', 'orbe_arcano_grande', 'flecha', 'flecha_pesada', 'flecha_raio', 'flecha_gelo', 'fogo', 'gelo', 'adaga',
  'esporo', 'alma', 'areia', 'vento', 'vazio', 'onda_fogo', 'meteoro', 'estrela', 'osso', 'raiz',
] as const;

export interface AudioApi {
  /** Deve ser chamado num gesto do usuário (toque/clique) para liberar o AudioContext. */
  unlock(): void;
  sfx(name: string, opts?: { pan?: number; volume?: number; pitch?: number }): void;
  music(track: string | null): void;   // troca com crossfade; null = silêncio
  setVolumes(v: { master?: number; music?: number; sfx?: number }): void;
}

export const SFX_NAMES = [
  'swing', 'swing_heavy', 'hit', 'hit_crit', 'block', 'hurt', 'death_enemy', 'death_player', 'jump', 'land', 'step', 'dash',
  'bow', 'bowcharge', 'cast', 'fire', 'ice', 'thunder', 'meteor', 'shield', 'shout', 'whirl', 'quake', 'shadow', 'throw', 'slash',
  'rain', 'ultimate', 'heal', 'potion', 'levelup', 'coin', 'pickup', 'chest', 'portal', 'break', 'ui_click', 'ui_open', 'ui_close',
  'ui_error', 'buy', 'sell', 'equip', 'forge', 'quest', 'quest_done', 'secret', 'boss_roar', 'boss_phase', 'enemy_attack',
  'enemy_cast', 'summon', 'teleport', 'explosion', 'ghost', 'growl', 'bones', 'talk', 'beam',
] as const;

export const MUSIC_TRACKS = ['titulo', 'vila', 'bosque', 'catacumbas', 'dunas', 'cidadela', 'picos', 'chefe', 'vitoria'] as const;
