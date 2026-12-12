// Ficha do personagem: atributos (com distribuição de pontos), estatísticas derivadas e resistências.
import { CLASSES } from '../../../data/classes';
import { ELEMENTS, type AttrKey } from '../../../sim/types';
import type { Tela } from '../nucleo';
import { ATTR_DESC, ATTR_ICONES, ATTR_KEYS, ATTR_NOMES, ELEM_CORES, ELEM_ICONES, ELEM_NOMES, barra, esc, fmtNum } from '../comum';

const pct = (v: number) => `${fmtNum(v * 100)}%`;

export const telaPersonagem: Tela = {
  titulo: () => 'Personagem',
  render(c) {
    const g = c.g; const d = g.data; const cls = CLASSES[d.classId];
    const base = g.baseAttributes(); const mods = g.totalMods(); const s = g.computeStats();
    const xpN = g.xpToNext();
    const fin = Number.isFinite(xpN);
    const pts = d.attrPoints;
    const attrs = ATTR_KEYS.map((k) => {
      const bonus = Math.round((mods as Record<string, number | undefined>)[k] ?? 0);
      return `<li class="pc-attr"><span class="ic">${ATTR_ICONES[k]}</span><div><b>${ATTR_NOMES[k]}</b><small>${ATTR_DESC[k]}</small></div>
        <strong>${base[k] + bonus}${bonus ? `<em class="${bonus > 0 ? 'melhor' : 'pior'}">${bonus > 0 ? '+' : ''}${bonus}</em>` : ''}${d.alloc[k] ? `<small class="pc-aloc">${d.alloc[k]} pt</small>` : ''}</strong>
        ${pts > 0 ? `<button class="btn primario pc-mais" data-a="pc.mais" data-v="${k}" aria-label="Aumentar ${ATTR_NOMES[k]}">+</button>` : ''}</li>`;
    }).join('');
    const der: [string, string, string][] = [
      ['♥', 'Vida', fmtNum(s.maxHp)],
      ['◆', cls.resource.name, fmtNum(s.maxRes)],
      ['⚔', 'Ataque', fmtNum(s.atk)],
      ['✦', 'Magia', fmtNum(s.mag)],
      ['⛨', 'Defesa', fmtNum(s.def)],
      ['✸', 'Chance crítica', pct(s.crit)],
      ['✹', 'Dano crítico', pct(s.critDmg)],
      ['➶', 'Velocidade', `${fmtNum(s.moveSpeed)} m/s`],
      ['⚡', 'Vel. de ataque', pct(s.atkSpeed)],
      ['❦', 'Roubo de vida', pct(s.lifesteal)],
      ['⟳', 'Redução de recarga', pct(s.cdr)],
      ['✚', 'Regen. de vida', `${fmtNum(s.hpRegen)}/s`],
    ];
    const res = ELEMENTS.map((e) => {
      const v = s.resist[e] ?? 0;
      return `<li style="--ec:${ELEM_CORES[e]}"><span>${ELEM_ICONES[e]}</span><em>${ELEM_NOMES[e]}</em><b class="${v > 0 ? 'melhor' : v < 0 ? 'pior' : ''}">${pct(v)}</b></li>`;
    }).join('');
    return `<div class="pc">
      <section class="pc-esq" data-rol="pce">
        <div class="pc-cab" style="--cor:${cls.palette.accent}"><div class="pc-nivel"><b>${d.level}</b><small>NÍVEL</small></div>
          <div class="pc-nome"><b>${esc(d.name)}</b><small>${cls.name} — ${cls.title}</small>
          ${barra(fin ? d.xp / xpN : 1, 'var(--xp)', fin ? `XP ${fmtNum(d.xp)} / ${fmtNum(xpN)}` : 'Nível máximo')}</div></div>
        <div class="pc-pts ${pts > 0 ? 'tem' : ''}">${pts > 0 ? `<b>${pts}</b> ponto(s) de atributo para distribuir` : 'Sem pontos livres · ganhe 3 por nível'}</div>
        <ul class="pc-attrs">${attrs}</ul>
      </section>
      <section class="pc-dir" data-rol="pcd">
        <h3>Estatísticas</h3>
        <ul class="pc-der">${der.map(([ic, n, v]) => `<li><span>${ic}</span><em>${n}</em><b>${v}</b></li>`).join('')}</ul>
        <h3>Resistências</h3>
        <ul class="pc-der pc-res">${res}</ul>
      </section></div>`;
  },
  acao(c, a, v) {
    if (a !== 'pc.mais') return false;
    if (c.g.allocate(v as AttrKey)) { c.sfx('ui_click'); c.aviso(`+1 ${ATTR_NOMES[v as AttrKey]}`, 'bom'); }
    else { c.sfx('ui_error'); c.aviso('Sem pontos de atributo.', 'ruim'); }
    c.render();
    return true;
  },
};
