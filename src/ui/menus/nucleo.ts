// Tipos internos compartilhados entre o núcleo dos menus (index.ts) e cada tela.
import type { Game } from '../../sim/game';
import type { MenuCtx, MenuKind } from './types';

export type FiltroInv = 'tudo' | 'equip' | 'consumivel' | 'material' | 'missao';
export type OrdemInv = 'raridade' | 'nivel' | 'tipo' | 'nome' | 'valor';
export type VistaNpc = 'menu' | 'dialogo' | 'conversa' | 'loja' | 'mestre';
export type AbaLoja = 'comprar' | 'vender' | 'forja';

/** Estado de interface (não salvo): seleção, abas, filtros. */
export interface Estado {
  kind: MenuKind;
  arg?: string;
  inv: { sel: string | null; filtro: FiltroInv; ordem: OrdemInv };
  hab: { sel: string | null };
  mis: { aba: 'ativas' | 'concluidas' };
  mapa: { sel: string | null };
  npc: {
    id: string; vista: VistaNpc; aba: AbaLoja; fala: string;
    dialogo: { quest: string; tipo: 'intro' | 'outro'; i: number } | null;
    sel: string | null; qtd: number;
    forja: string | null; flash: '' | 'ok' | 'falha';
  };
}

export interface Tela {
  titulo(c: Core): string;
  /** HTML do corpo da janela. */
  render(c: Core): string;
  /** Trata ações (data-a="…"); retorna true se tratou. */
  acao?(c: Core, a: string, v: string, el: HTMLElement): boolean | void;
  /** Eventos 'input' (sliders). */
  entrada?(c: Core, a: string, el: HTMLInputElement): void;
  largura?: 'estreita' | 'media' | 'larga';
}

export interface Core {
  ctx: MenuCtx;
  readonly g: Game;
  st: Estado;
  /** Re-renderiza a tela atual (mantendo a rolagem). */
  render(): void;
  /** Navega para outra tela empilhando a atual (botão voltar). */
  ir(kind: MenuKind, arg?: string): void;
  /** Troca de tela sem empilhar (abas principais). */
  trocar(kind: MenuKind, arg?: string): void;
  voltar(): void;
  fechar(): void;
  sfx(n: string): void;
  aviso(texto: string, tipo?: 'bom' | 'ruim' | 'info'): void;
  confirmar(o: { titulo: string; texto: string; ok: string; perigo?: boolean; acao: () => void }): void;
  /** Último aviso emitido pelo jogo (toast) durante a ação atual. */
  toastJogo: string | null;
  /** Telas anteriores na pilha (para saber o contexto, ex.: loja). */
  pilha: { kind: MenuKind; arg?: string }[];
}
