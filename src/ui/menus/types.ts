import type { Game } from '../../sim/game';
import type { AudioApi, Quality } from '../../render/contracts';

export type MenuKind = 'pausa' | 'inventario' | 'personagem' | 'habilidades' | 'missoes' | 'mapa' | 'npc' | 'config';

/** Contexto que o jogo fornece aos menus. */
export interface MenuCtx {
  game(): Game;
  audio: AudioApi;
  /** Volta para a tela de título (o jogo já foi salvo). */
  onQuit(): void;
  /** Troca a qualidade gráfica (recria o renderizador). */
  onQualityChange(q: Quality): void;
  /** Mostra/oculta contador de FPS. */
  onFpsToggle(show: boolean): void;
}

export interface Menus {
  /** Abre um menu. Para 'npc', arg = id do NPC (diálogo, missões, loja/ferreiro/mestre). */
  open(kind: MenuKind, arg?: string): void;
  close(): void;
  isOpen(): boolean;
  /** Chamado todo quadro (atualizações leves enquanto aberto). */
  update(dt: number): void;
}
