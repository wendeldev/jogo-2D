// Configurações: volumes, qualidade gráfica, FPS, tela cheia e lista de controles.
import type { Quality } from '../../../render/contracts';
import type { Tela } from '../nucleo';

const TECLAS: [string, string][] = [
  ['A / D ou ← →', 'Mover'], ['Espaço / Z', 'Pular (duas vezes no ar)'], ['S + Espaço', 'Descer de plataforma'], ['X', 'Atacar (combo)'],
  ['Shift / V', 'Defender'], ['1 2 3 4', 'Habilidades'], ['R', 'Habilidade definitiva'], ['Q', 'Poção de vida'], ['E / W', 'Interagir'],
  ['I / Tab', 'Inventário'], ['C', 'Personagem'], ['K', 'Habilidades'], ['J', 'Missões'], ['M', 'Mapa (na vila)'], ['Esc / P', 'Pausa'],
];

export const telaConfig: Tela = {
  largura: 'media',
  titulo: () => 'Configurações',
  render(c) {
    const s = c.g.data.settings;
    const q = (v: Quality, n: string) => `<button class="${s.quality === v ? 'sel' : ''}" data-a="cf.q" data-v="${v}">${n}</button>`;
    return `<div class="cf" data-rol="cf">
      <label class="cf-l">🎵 Música <input type="range" min="0" max="100" value="${Math.round(s.music * 100)}" data-in="music" /><b>${Math.round(s.music * 100)}</b></label>
      <label class="cf-l">🔊 Efeitos <input type="range" min="0" max="100" value="${Math.round(s.sfx * 100)}" data-in="sfx" /><b>${Math.round(s.sfx * 100)}</b></label>
      <div class="cf-l">🖥 Qualidade <div class="mn-chips">${q('baixa', 'Baixa')}${q('media', 'Média')}${q('alta', 'Alta')}</div></div>
      <p class="mn-suave">Baixa: menos partículas e resolução reduzida (celulares modestos). Alta: sombras e luzes dinâmicas.</p>
      <div class="cf-l">📈 Mostrar FPS <button class="btn" data-a="cf.fps">${s.showFps ? 'Ligado' : 'Desligado'}</button></div>
      <div class="cf-l">⛶ Tela cheia <button class="btn" data-a="cf.cheia">Alternar</button></div>
      <h3>Controles (teclado)</h3><ul class="cf-teclas">${TECLAS.map(([k, d]) => `<li><kbd>${k}</kbd><span>${d}</span></li>`).join('')}</ul>
      <p class="mn-suave">No celular: joystick à esquerda; ataque, pulo, defesa e habilidades à direita. Gamepad também é suportado.</p></div>`;
  },
  entrada(c, k, el) {
    const s = c.g.data.settings; const v = +el.value / 100;
    if (k === 'music') s.music = v; else s.sfx = v;
    c.ctx.audio.setVolumes({ music: s.music, sfx: s.sfx });
    const b = el.parentElement?.querySelector('b'); if (b) b.textContent = String(Math.round(v * 100));
    c.g.save();
  },
  acao(c, a, v) {
    const s = c.g.data.settings;
    switch (a) {
      case 'cf.q': c.sfx('ui_click'); if (s.quality !== v) { c.ctx.onQualityChange(v as Quality); c.aviso('Qualidade alterada.', 'bom'); } break;
      case 'cf.fps': c.sfx('ui_click'); s.showFps = !s.showFps; c.ctx.onFpsToggle(s.showFps); c.g.save(); break;
      case 'cf.cheia': {
        c.sfx('ui_click');
        try {
          if (document.fullscreenElement) void document.exitFullscreen();
          else void document.documentElement.requestFullscreen().then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => {})).catch(() => c.aviso('Tela cheia indisponível.', 'ruim'));
        } catch { c.aviso('Tela cheia indisponível.', 'ruim'); }
        break;
      }
      default: return false;
    }
    c.render(); return true;
  },
};
