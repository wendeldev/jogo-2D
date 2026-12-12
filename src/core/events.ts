/** Barramento de eventos tipado simples, usado para desacoplar simulação, render, áudio e UI. */
export type GameEvent =
  | { type: 'hit'; targetId: number; attackerId: number; damage: number; crit: boolean; x: number; y: number; element: string; blocked: boolean; team: string }
  | { type: 'death'; id: number; x: number; y: number; enemy?: string; team: string }
  | { type: 'sfx'; name: string; x?: number; y?: number }
  | { type: 'fx'; name: string; x: number; y: number; dir?: number; color?: string; radius?: number; scale?: number }
  | { type: 'shake'; power: number; time: number }
  | { type: 'levelup'; level: number }
  | { type: 'loot'; text: string; rarity?: string }
  | { type: 'toast'; text: string; kind?: 'info' | 'quest' | 'warn' | 'good' }
  | { type: 'questUpdate'; id: string }
  | { type: 'bossPhase'; name: string; phase: number }
  | { type: 'bossStart'; name: string }
  | { type: 'bossDefeated'; name: string }
  | { type: 'levelChange'; id: string }
  | { type: 'secret'; text: string }
  | { type: 'playerDeath' }
  | { type: 'breakable'; id: number; x: number; y: number };

type Handler = (e: GameEvent) => void;
export class EventBus {
  private handlers: Handler[] = [];
  queue: GameEvent[] = [];
  on(h: Handler): () => void { this.handlers.push(h); return () => { this.handlers = this.handlers.filter((x) => x !== h); }; }
  emit(e: GameEvent): void { for (const h of this.handlers) h(e); }
}
