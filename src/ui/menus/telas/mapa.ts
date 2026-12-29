// Mapa do mundo ilustrado: relevo e marco próprios por região; viagem rápida para fases já liberadas.
import { REGIONS, stageIds } from '../../../data/regions';
import { QUESTS } from '../../../data/quests';
import type { Tela } from '../nucleo';
import { esc } from '../comum';
import { CADEADO, CAVEIRA, MARCO, TERRENO } from './mapaArte';

/** Centro de cada região no mapa (% do painel), na ordem da estrada. */
const POS: Record<string, [number, number]> = { bosque: [22, 73], catacumbas: [37, 27], dunas: [53, 73], cidadela: [69, 27], picos: [87, 70] };
const VILA: [number, number] = [9, 36];
const COR: Record<string, string> = { bosque: '#8fd06a', catacumbas: '#8fd8c8', dunas: '#ffd88a', cidadela: '#ff8a5a', picos: '#c9b0ff' };
/** Missão principal que encerra a história de cada região. */
const FIM: Record<string, string> = Object.fromEntries(REGIONS.map((r, i) => [r.id, REGIONS[i + 1]?.reqQuest ?? 'p7_estrelas']));

/** Estrada em curvas suaves ligando os pontos (viewBox 1000×400). */
function estrada(pts: [number, number][]): string {
  const p = pts.map(([x, y]) => [x * 10, y * 4]);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length; i++) { const mx = (p[i - 1][0] + p[i][0]) / 2; d += `C${mx} ${p[i - 1][1]} ${mx} ${p[i][1]} ${p[i][0]} ${p[i][1]}`; }
  return d;
}

function nomeFase(id: string): string {
  if (id === 'vila') return 'Vila de Pedraluz';
  const [r, n] = id.split('_'); const reg = REGIONS.find((x) => x.id === r)!;
  return n === 'chefe' ? `${reg.name} — Covil` : `${reg.name} — ${['I', 'II', 'III'][+n - 1]}`;
}

export const telaMapa: Tela = {
  titulo: () => 'Mapa do Mundo',
  render(c) {
    const g = c.g; const liberadas = new Set(g.unlockedStages()); const atual = g.data.levelId;
    const abertas = REGIONS.filter((r) => g.isRegionUnlocked(r.id)).length;
    const rota = [VILA, ...REGIONS.map((r) => POS[r.id])];
    const regs = REGIONS.map((r) => {
      const lib = g.isRegionUnlocked(r.id); const fim = g.quests.isDone(FIM[r.id]); const aqui = atual.startsWith(`${r.id}_`);
      const fases = stageIds(r).map((id) => {
        const ok = liberadas.has(id); const boss = id.endsWith('chefe');
        return `<button class="mp-fase ${ok ? '' : 'bloq'} ${atual === id ? 'atual' : ''} ${boss ? 'chefe' : ''}" data-a="mp.ir" data-v="${id}" aria-label="${esc(nomeFase(id))}${ok ? '' : ' (bloqueada)'}" ${ok ? '' : 'disabled'}>${boss ? CAVEIRA : id.split('_')[1]}</button>`;
      }).join('');
      const sub = r.reqQuest && !lib ? `<small class="mp-req">Conclua “${esc(QUESTS[r.reqQuest].name)}”</small>` : `<small>${fim ? '✓ Concluída' : `Níveis ${r.levelRange[0]}–${r.levelRange[1]}`}</small>`;
      return `<div class="mp-reg ${lib ? '' : 'bloq'} ${fim ? 'fim' : ''} ${aqui ? 'aqui' : ''}" style="left:${POS[r.id][0]}%;top:${POS[r.id][1]}%;--rc:${COR[r.id]}">
        <svg class="mp-marco" viewBox="0 0 120 84" aria-hidden="true">${MARCO[r.id]}</svg>${lib ? '' : CADEADO}
        <b>${esc(r.name)}</b>${sub}${lib ? `<div class="mp-fases">${fases}</div>` : ''}</div>`;
    }).join('');
    return `<div class="mp"><div class="mp-tela"><div class="mp-mundo"><svg viewBox="0 0 1000 400" preserveAspectRatio="none" class="mp-svg" aria-hidden="true">${TERRENO}
      <path class="mp-rota" d="${estrada(rota)}" /><path class="mp-rota feita" d="${estrada(rota.slice(0, abertas + 1))}" /></svg>
      <button class="mp-vila ${atual === 'vila' ? 'atual' : ''}" style="left:${VILA[0]}%;top:${VILA[1]}%" data-a="mp.ir" data-v="vila"><svg class="mp-marco" viewBox="0 0 120 84" aria-hidden="true">${MARCO.vila}</svg><b>Pedraluz</b></button>${regs}</div></div>
      <p class="mn-suave mp-rodape">Você está em: <b>${esc(nomeFase(atual))}</b>. Toque numa fase liberada para viajar.</p></div>`;
  },
  acao(c, a, v) {
    if (a !== 'mp.ir') return false;
    if (v === c.g.data.levelId) { c.fechar(); return true; }
    if (c.g.travel(v)) { c.sfx('ui_click'); c.fechar(); } else { c.sfx('ui_error'); c.aviso('Fase bloqueada.', 'ruim'); c.render(); }
    return true;
  },
};
