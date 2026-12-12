// Tela de pausa: navegação para os outros menus e estatísticas da jornada.
import { CLASSES } from '../../../data/classes';
import type { Tela } from '../nucleo';
import { esc, tempo } from '../comum';

const OPCOES: { a: string; v: string; ic: string; nome: string }[] = [
  { a: 'continuar', v: '', ic: '▶', nome: 'Continuar' },
  { a: 'ir', v: 'inventario', ic: '🎒', nome: 'Inventário' },
  { a: 'ir', v: 'personagem', ic: '🧍', nome: 'Personagem' },
  { a: 'ir', v: 'habilidades', ic: '✦', nome: 'Habilidades' },
  { a: 'ir', v: 'missoes', ic: '📜', nome: 'Missões' },
  { a: 'ir', v: 'config', ic: '⚙', nome: 'Configurações' },
];

export const telaPausa: Tela = {
  largura: 'media',
  titulo: () => 'Pausado',
  render(c) {
    const d = c.g.data; const s = d.stats;
    const cls = CLASSES[d.classId];
    const alertas = (d.attrPoints > 0 ? 1 : 0) + (d.skillPoints > 0 ? 1 : 0);
    const stats: [string, string, string][] = [
      ['⏱', 'Tempo de jogo', tempo(s.playtime)],
      ['⚔', 'Abates', String(s.kills)],
      ['✧', 'Segredos', String(s.secrets)],
      ['🧰', 'Baús abertos', String(s.chests)],
      ['👑', 'Chefes derrotados', String(s.bosses.length)],
      ['✝', 'Quedas', String(s.deaths)],
    ];
    return `<div class="pz-grade">
      <div class="pz-menu">
        ${OPCOES.map((o) => {
          const marca = (o.v === 'personagem' && d.attrPoints > 0) || (o.v === 'habilidades' && d.skillPoints > 0) ? '<i class="mn-ponto">!</i>' : '';
          return `<button class="btn mn-grande ${o.a === 'continuar' ? 'primario' : ''}" data-a="${o.a}" data-v="${o.v}"><span>${o.ic}</span>${o.nome}${marca}</button>`;
        }).join('')}
        <button class="btn mn-grande perigo" data-a="sair"><span>⏏</span>Salvar e sair para o título</button>
      </div>
      <div class="pz-info">
        <div class="pz-heroi"><b>${esc(d.name)}</b><small>${cls.name} · Nível ${d.level}</small><small>${esc(c.g.levelData.name)}</small></div>
        ${alertas ? `<p class="pz-alerta">${d.attrPoints > 0 ? `${d.attrPoints} ponto(s) de atributo` : ''}${alertas > 1 ? ' · ' : ''}${d.skillPoints > 0 ? `${d.skillPoints} ponto(s) de habilidade` : ''} para gastar</p>` : ''}
        <ul class="pz-stats">${stats.map(([ic, n, v]) => `<li><span>${ic}</span><em>${n}</em><b>${v}</b></li>`).join('')}</ul>
      </div>
    </div>`;
  },
  acao(c, a, v) {
    if (a === 'continuar') c.fechar();
    else if (a === 'ir') { c.sfx('ui_click'); c.ir(v as never); }
    else if (a === 'sair') c.confirmar({ titulo: 'Sair para o título?', texto: 'O progresso será salvo agora.', ok: 'Salvar e sair', perigo: true, acao: () => { c.g.save(); c.ctx.onQuit(); } });
  },
};
