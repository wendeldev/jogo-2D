// Mapa do mundo: regiões em caminho ilustrado; viagem rápida para fases já liberadas.
import { REGIONS, stageIds } from '../../../data/regions';
import { QUESTS } from '../../../data/quests';
import type { Tela } from '../nucleo';
import { esc } from '../comum';

const COR: Record<string, string> = { bosque: '#4a9a3a', catacumbas: '#5a7a8a', dunas: '#d0a050', cidadela: '#c03a2a', picos: '#8a60e0' };
const ICONE: Record<string, string> = { bosque: '🌲', catacumbas: '⚰', dunas: '🏜', cidadela: '🏰', picos: '💎' };

function nomeFase(id: string): string {
  if (id === 'vila') return 'Vila de Pedraluz';
  const [r, n] = id.split('_'); const reg = REGIONS.find((x) => x.id === r)!;
  return n === 'chefe' ? `${reg.name} — Covil` : `${reg.name} — ${['I', 'II', 'III'][+n - 1]}`;
}

export const telaMapa: Tela = {
  titulo: () => 'Mapa do Mundo',
  render(c) {
    const g = c.g; const liberadas = new Set(g.unlockedStages()); const atual = g.data.levelId;
    // caminho SVG serpenteando entre as regiões
    const pts = REGIONS.map((_, i) => ({ x: 12 + i * 19, y: i % 2 ? 30 : 70 }));
    const path = `M 4 50 ` + pts.map((p) => `L ${p.x} ${p.y}`).join(' ');
    const regs = REGIONS.map((r, i) => {
      const lib = g.isRegionUnlocked(r.id);
      const fases = stageIds(r).map((id) => {
        const ok = liberadas.has(id); const boss = id.endsWith('chefe');
        return `<button class="mp-fase ${ok ? '' : 'bloq'} ${atual === id ? 'atual' : ''} ${boss ? 'chefe' : ''}" data-a="mp.ir" data-v="${id}" ${ok ? '' : 'disabled'}>${boss ? '☠' : id.split('_')[1]}</button>`;
      }).join('');
      const req = r.reqQuest && !lib ? `<small class="mp-req">🔒 Conclua “${esc(QUESTS[r.reqQuest].name)}”</small>` : `<small>Níveis ${r.levelRange[0]}–${r.levelRange[1]}</small>`;
      return `<div class="mp-reg ${lib ? '' : 'bloq'}" style="left:${pts[i].x}%;top:${pts[i].y}%;--rc:${COR[r.id]}"><span class="mp-ic">${lib ? ICONE[r.id] : '🔒'}</span><b>${esc(r.name)}</b>${req}<div class="mp-fases">${fases}</div></div>`;
    }).join('');
    return `<div class="mp"><div class="mp-tela"><svg viewBox="0 0 100 100" preserveAspectRatio="none" class="mp-svg"><path d="${path}" /></svg>
      <button class="mp-vila ${atual === 'vila' ? 'atual' : ''}" data-a="mp.ir" data-v="vila">🏠<b>Pedraluz</b></button>${regs}</div>
      <p class="mn-suave mp-rodape">Você está em: <b>${esc(nomeFase(atual))}</b>. Toque numa fase liberada para viajar.</p></div>`;
  },
  acao(c, a, v) {
    if (a !== 'mp.ir') return false;
    if (v === c.g.data.levelId) { c.fechar(); return true; }
    if (c.g.travel(v)) { c.sfx('ui_click'); c.fechar(); } else { c.sfx('ui_error'); c.aviso('Fase bloqueada.', 'ruim'); c.render(); }
    return true;
  },
};
