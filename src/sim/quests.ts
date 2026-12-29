import { QUESTS, QUEST_LIST } from '../data/quests';
import { ENEMIES } from '../data/enemies';
import type { QuestDef, QuestState } from './types';
import { countItem, removeByBase, type Inventory } from './items';

/** Registro de missões do jogador. Totalmente orientado a dados (data/quests.ts). */
export class QuestLog {
  states: Record<string, QuestState> = {};

  get(id: string): QuestState | undefined { return this.states[id]; }
  isDone(id: string): boolean { return this.states[id]?.status === 'concluida'; }

  /** Missões que um NPC pode oferecer agora. */
  available(npc: string, level: number): QuestDef[] {
    return QUEST_LIST.filter((q) => q.giver === npc && !this.states[q.id] && level >= q.reqLevel && (q.requires ?? []).every((r) => this.isDone(r)));
  }
  /** Missões prontas para entregar a este NPC. */
  ready(npc: string): QuestDef[] {
    return Object.values(this.states).filter((s) => s.status === 'pronta').map((s) => QUESTS[s.id]).filter((q) => (q.turnIn ?? q.giver) === npc);
  }
  active(): { def: QuestDef; state: QuestState }[] {
    return Object.values(this.states).filter((s) => s.status !== 'concluida').map((s) => ({ def: QUESTS[s.id], state: s }));
  }
  /** Próxima missão principal ainda não aceita (para dica na HUD). */
  nextMain(level: number): QuestDef | undefined {
    return QUEST_LIST.find((q) => q.kind === 'principal' && !this.states[q.id] && (q.requires ?? []).every((r) => this.isDone(r)) && level >= q.reqLevel);
  }

  accept(id: string, inv: Inventory): boolean {
    if (this.states[id]) return false;
    const q = QUESTS[id]; if (!q) return false;
    this.states[id] = { id, status: 'ativa', progress: q.objectives.map(() => 0) };
    this.refreshCollect(inv);
    return true;
  }

  private check(id: string): boolean {
    const s = this.states[id]; const q = QUESTS[id];
    const before = s.status;
    const done = q.objectives.every((o, i) => s.progress[i] >= objectiveTarget(o));
    if (s.status !== 'concluida') s.status = done ? 'pronta' : 'ativa';
    return before !== s.status;
  }

  /** Atualiza progresso por evento; retorna ids das missões que mudaram. */
  onKill(enemyId: string, isBoss: boolean): string[] {
    const fam = ENEMIES[enemyId]?.family; const changed: string[] = [];
    for (const s of Object.values(this.states)) {
      if (s.status === 'concluida') continue;
      const q = QUESTS[s.id]; let touched = false;
      q.objectives.forEach((o, i) => {
        if ((o.type === 'kill' && o.enemy === enemyId) || (o.type === 'killFamily' && o.family === fam) || (o.type === 'boss' && isBoss && o.enemy === enemyId)) {
          if (s.progress[i] < objectiveTarget(o)) { s.progress[i]++; touched = true; }
        }
      });
      if (touched) { this.check(s.id); changed.push(s.id); }
    }
    return changed;
  }
  onReach(levelId: string): string[] { return this.simple((o) => o.type === 'reach' && o.level === levelId); }
  onTalk(npc: string): string[] { return this.simple((o) => o.type === 'talk' && o.npc === npc); }
  private simple(pred: (o: QuestDef['objectives'][number]) => boolean): string[] {
    const changed: string[] = [];
    for (const s of Object.values(this.states)) {
      if (s.status === 'concluida') continue;
      QUESTS[s.id].objectives.forEach((o, i) => { if (pred(o) && s.progress[i] < 1) { s.progress[i] = 1; changed.push(s.id); } });
      this.check(s.id);
    }
    return changed;
  }
  /** Objetivos de coleta refletem o inventário atual. */
  refreshCollect(inv: Inventory): string[] {
    const changed: string[] = [];
    for (const s of Object.values(this.states)) {
      if (s.status === 'concluida') continue;
      let touched = false;
      QUESTS[s.id].objectives.forEach((o, i) => {
        if (o.type !== 'collect') return;
        const v = Math.min(o.count, countItem(inv, o.item));
        if (v !== s.progress[i]) { s.progress[i] = v; touched = true; }
      });
      if (this.check(s.id) || touched) changed.push(s.id);
    }
    return changed;
  }

  /** Conclui (o chamador aplica as recompensas). Confere e remove os itens de coleta. */
  complete(id: string, inv: Inventory): QuestDef | null {
    this.refreshCollect(inv); // os itens podem ter sido gastos depois de a missão ficar pronta
    const s = this.states[id]; if (!s || s.status !== 'pronta') return null;
    const q = QUESTS[id];
    for (const o of q.objectives) if (o.type === 'collect') removeByBase(inv, o.item, o.count);
    s.status = 'concluida';
    return q;
  }
}

export function objectiveTarget(o: QuestDef['objectives'][number]): number {
  return o.type === 'kill' || o.type === 'killFamily' || o.type === 'collect' ? o.count : 1;
}
