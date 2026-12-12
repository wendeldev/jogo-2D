// Árvore de habilidades por linhas (tiers), aprendizado e configuração da barra de atalhos.
import { CLASSES } from '../../../data/classes';
import { SKILLS } from '../../../data/skills';
import type { SkillDef } from '../../../sim/types';
import type { Tela } from '../nucleo';
import { esc } from '../comum';

const TIPO: Record<SkillDef['type'], string> = { ativa: 'Ativa', passiva: 'Passiva', definitiva: 'Definitiva' };

function descEfeitos(s: SkillDef, rank: number): string {
  const partes: string[] = [];
  const mult = (m: number) => `${Math.round(m * (1 + s.rankBonus * (Math.max(1, rank) - 1)) * 100)}%`;
  for (const e of s.effects) {
    if ('mult' in e && e.mult) partes.push(`${mult(e.mult)} de ${s.scaling === 'mag' ? 'magia' : 'ataque'}${'hits' in e && e.hits ? ` × ${e.hits}` : ''}${'count' in e && e.count ? ` × ${e.count}` : ''}`);
    if (e.kind === 'buff') partes.push(`efeito por ${e.time}s`);
    if (e.kind === 'heal') partes.push(`cura ${Math.round(e.pct * 100)}%`);
  }
  return partes.join(' · ');
}

export const telaHabilidades: Tela = {
  titulo: () => 'Habilidades',
  render(c) {
    const g = c.g; const d = g.data; const cls = CLASSES[d.classId];
    const skills = cls.skills.map((id) => SKILLS[id]);
    const sel = c.st.hab.sel ? SKILLS[c.st.hab.sel] : null;
    const linhas = [0, 1, 2, 3].map((t) => {
      const nos = skills.filter((s) => s.tier === t).map((s) => {
        const r = d.skills[s.id] ?? 0; const pode = g.canLearn(s.id).ok;
        const req = (s.requires ?? []).map((x) => SKILLS[x].name).join(', ');
        return `<button class="hb-no ${r > 0 ? 'tem' : ''} ${pode ? 'pode' : ''} hb-${s.type} ${sel?.id === s.id ? 'sel' : ''}" data-a="hb.sel" data-v="${s.id}">
          <span class="ic">${s.icon}</span><b>${esc(s.name)}</b><small>${r}/${s.maxRank}${req ? ` · ← ${esc(req)}` : ''}</small>${pode ? '<i class="mn-ponto">+</i>' : ''}</button>`;
      }).join('');
      return `<div class="hb-linha"><span class="hb-tier">${['I', 'II', 'III', 'IV'][t]}</span>${nos}</div>`;
    }).join('');
    const barra = d.hotbar.map((id, i) => {
      const s = id ? SKILLS[id] : null;
      return `<button class="hb-slot ${i === 4 ? 'ult' : ''}" data-a="hb.slot" data-v="${i}"><span>${s?.icon ?? '＋'}</span><small>${i === 4 ? 'Definitiva' : `Atalho ${i + 1}`}</small></button>`;
    }).join('');
    let det = '<div class="iv-dica"><span>👆</span><p>Toque em uma habilidade para ver detalhes. Habilidades ativas podem ser colocadas na barra de atalhos.</p></div>';
    if (sel) {
      const r = d.skills[sel.id] ?? 0; const chk = g.canLearn(sel.id);
      const extras = sel.type === 'passiva' ? '' : `<p class="dt-req">Custo ${sel.cost} ${cls.resource.name} · Recarga ${sel.cooldown}s</p><p class="dt-req">${descEfeitos(sel, r)}</p>`;
      det = `<div class="dt-topo"><span class="dt-ic">${sel.icon}</span><div><b class="mn-nome">${esc(sel.name)}</b><small>${TIPO[sel.type]} · Rank ${r}/${sel.maxRank} · requer nível ${sel.reqLevel}</small></div></div>
        <p class="dt-desc">${esc(sel.desc)}</p>${extras}
        <div class="dt-acoes"><button class="btn primario" data-a="hb.aprender" ${chk.ok ? '' : 'disabled'}>${r ? 'Melhorar' : 'Aprender'}</button>
        ${!chk.ok ? `<span class="mn-suave">${esc(chk.reason ?? '')}</span>` : ''}
        ${r > 0 && sel.type !== 'passiva' ? '<span class="mn-suave">Toque num atalho abaixo para equipar.</span>' : ''}</div>`;
    }
    return `<div class="hb">
      <div class="hb-pts ${d.skillPoints ? 'tem' : ''}">${d.skillPoints ? `<b>${d.skillPoints}</b> ponto(s) de habilidade` : 'Sem pontos · ganhe 1 por nível e em missões'}</div>
      <div class="hb-arvore" data-rol="hba">${linhas}</div>
      <aside class="hb-det">${det}</aside>
      <div class="hb-barra">${barra}</div></div>`;
  },
  acao(c, a, v) {
    const g = c.g; const st = c.st.hab;
    switch (a) {
      case 'hb.sel': c.sfx('ui_click'); st.sel = st.sel === v ? null : v; break;
      case 'hb.aprender': if (st.sel && g.learnSkill(st.sel)) c.aviso(`${SKILLS[st.sel].name} aprimorada!`, 'bom'); else { c.sfx('ui_error'); } break;
      case 'hb.slot': {
        const i = +v; const s = st.sel ? SKILLS[st.sel] : null;
        if (!s) { if (g.data.hotbar[i]) { g.setHotbar(i, null); c.sfx('ui_click'); } else c.aviso('Selecione uma habilidade ativa primeiro.'); break; }
        if (!(g.data.skills[s.id] > 0)) { c.sfx('ui_error'); c.aviso('Aprenda a habilidade primeiro.', 'ruim'); break; }
        if (s.type === 'passiva') { c.sfx('ui_error'); c.aviso('Passivas não vão para a barra.', 'ruim'); break; }
        if ((i === 4) !== (s.type === 'definitiva')) { c.sfx('ui_error'); c.aviso(i === 4 ? 'Este espaço é da habilidade definitiva.' : 'A definitiva vai no último espaço.', 'ruim'); break; }
        g.setHotbar(i, s.id); c.sfx('equip'); c.aviso(`${s.name} no atalho ${i === 4 ? 'R' : i + 1}`, 'bom');
        break;
      }
      default: return false;
    }
    c.render(); return true;
  },
};
