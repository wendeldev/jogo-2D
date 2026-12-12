// Diário de missões: ativas (com progresso) e concluídas.
import { QUESTS, QUEST_LIST } from '../../../data/quests';
import { NPCS } from '../../../data/npcs';
import { REGION_BY_ID } from '../../../data/regions';
import { objectiveTarget } from '../../../sim/quests';
import type { QuestDef } from '../../../sim/types';
import type { Tela } from '../nucleo';
import { esc, nomeBase, ouro } from '../comum';

export function recompensas(q: QuestDef): string {
  const r = q.reward; const p: string[] = [`✦ ${r.xp} XP`, ouro(r.gold)];
  if (r.skillPoints) p.push(`★ ${r.skillPoints} ponto(s) de habilidade`);
  for (const i of r.items ?? []) p.push(`${esc(nomeBase(i.id))}${i.qty > 1 ? ` ×${i.qty}` : ''}${i.rarity ? ` (${i.rarity})` : ''}`);
  if (r.unlock) p.push(`🗺 Libera ${esc(REGION_BY_ID[r.unlock].name)}`);
  return `<ul class="ms-rec">${p.map((x) => `<li>${x}</li>`).join('')}</ul>`;
}

export const telaMissoes: Tela = {
  titulo: () => 'Missões',
  render(c) {
    const g = c.g; const aba = c.st.mis.aba;
    const lista = aba === 'ativas'
      ? g.quests.active().sort((a, b) => (a.def.kind === 'principal' ? -1 : 1) - (b.def.kind === 'principal' ? -1 : 1))
      : QUEST_LIST.filter((q) => g.quests.isDone(q.id)).map((def) => ({ def, state: g.quests.get(def.id)! }));
    const cards = lista.map(({ def, state }) => {
      const pronta = state.status === 'pronta';
      const objs = def.objectives.map((o, i) => { const t = objectiveTarget(o); const v = Math.min(t, state.progress[i] ?? 0); return `<li class="${v >= t ? 'ok' : ''}">${v >= t ? '✔' : '○'} ${esc(o.label)}${t > 1 ? ` <b>${v}/${t}</b>` : ''}</li>`; }).join('');
      return `<article class="ms-card ${def.kind}"><header><b>${esc(def.name)}</b><small>${def.kind === 'principal' ? 'História' : 'Secundária'} · ${esc(NPCS[def.giver].name)}</small></header>
        ${state.status === 'concluida' ? '<p class="ms-ok">Concluída</p>' : `<ul class="ms-obj">${objs}</ul>${pronta ? `<p class="ms-ok">Volte a ${esc(NPCS[def.turnIn ?? def.giver].name)} para receber a recompensa.</p>` : ''}`}
        ${recompensas(def)}</article>`;
    }).join('');
    const prox = g.quests.nextMain(g.data.level);
    const dica = aba === 'ativas' && prox && !g.quests.get(prox.id) ? `<p class="ms-dica">Próxima missão da história: <b>${esc(prox.name)}</b> com ${esc(NPCS[prox.giver].name)} na vila.</p>` : '';
    return `<div class="ms"><div class="mn-chips"><button class="${aba === 'ativas' ? 'sel' : ''}" data-a="ms.aba" data-v="ativas">Ativas</button><button class="${aba === 'concluidas' ? 'sel' : ''}" data-a="ms.aba" data-v="concluidas">Concluídas</button></div>
      ${dica}<div class="ms-lista" data-rol="msl">${cards || '<p class="mn-suave">Nenhuma missão aqui ainda. Converse com os moradores da vila.</p>'}</div></div>`;
  },
  acao(c, a, v) {
    if (a !== 'ms.aba') return false;
    c.sfx('ui_click'); c.st.mis.aba = v as 'ativas' | 'concluidas'; c.render(); return true;
  },
};
void QUESTS;
