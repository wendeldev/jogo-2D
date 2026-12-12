// Módulo de menus de Lâminas de Kardavel: pausa, inventário, personagem, habilidades,
// missões, mapa do mundo, NPCs (diálogo/loja/forja/mestre) e configurações.
// DOM + CSS puro, pensado para toque primeiro e telas de 360×640 até 1920×1080.
import './menus.css';
import type { MenuCtx, MenuKind, Menus } from './types';
import type { Core, Estado, Tela } from './nucleo';
import { esc, ouro } from './comum';
import { telaPausa } from './telas/pausa';
import { telaInventario } from './telas/inventario';
import { telaPersonagem } from './telas/personagem';
import { telaHabilidades } from './telas/habilidades';
import { telaMissoes } from './telas/missoes';
import { telaMapa } from './telas/mapa';
import { telaNpc, iniciarNpc } from './telas/npc';
import { telaConfig } from './telas/config';

const TELAS: Record<MenuKind, Tela> = {
  pausa: telaPausa, inventario: telaInventario, personagem: telaPersonagem, habilidades: telaHabilidades,
  missoes: telaMissoes, mapa: telaMapa, npc: telaNpc, config: telaConfig,
};

/** Abas principais (mostradas no topo das telas de personagem). */
const ABAS: { kind: MenuKind; ic: string; nome: string }[] = [
  { kind: 'inventario', ic: '🎒', nome: 'Inventário' },
  { kind: 'personagem', ic: '🧍', nome: 'Personagem' },
  { kind: 'habilidades', ic: '✦', nome: 'Habilidades' },
  { kind: 'missoes', ic: '📜', nome: 'Missões' },
];

function estadoInicial(): Estado {
  return {
    kind: 'pausa',
    inv: { sel: null, filtro: 'tudo', ordem: 'raridade' },
    hab: { sel: null },
    mis: { aba: 'ativas' },
    mapa: { sel: null },
    npc: { id: '', vista: 'menu', aba: 'comprar', fala: '', dialogo: null, sel: null, qtd: 1, forja: null, flash: '' },
  };
}

export function createMenus(root: HTMLElement, ctx: MenuCtx): Menus {
  let aberto = false;
  let st = estadoInicial();
  let pilha: { kind: MenuKind; arg?: string }[] = [];
  let avisoT = 0;
  let desinscrever: () => void = () => {};
  let janela: HTMLElement, topo: HTMLElement, corpo: HTMLElement, avisoEl: HTMLElement, camada: HTMLElement;

  const core: Core = {
    ctx,
    get g() { return ctx.game(); },
    get st() { return st; },
    set st(v) { st = v; },
    render,
    ir(kind, arg) { pilha.push({ kind: st.kind, arg: st.arg }); mudar(kind, arg); },
    trocar(kind, arg) { mudar(kind, arg); },
    voltar() { const p = pilha.pop(); if (!p) { fechar(); return; } ctx.audio.sfx('ui_click'); mudar(p.kind, p.arg, true); },
    fechar,
    sfx: (n) => ctx.audio.sfx(n),
    aviso,
    confirmar,
    toastJogo: null,
    get pilha() { return pilha; },
  };

  // ------------------------------------------------------------ estrutura
  function montar(): void {
    root.innerHTML = `<div class="mn-fundo" data-a="fundo"><section class="mn-janela" role="dialog" aria-modal="true">
      <header class="mn-topo"></header><div class="mn-corpo"></div><div class="mn-aviso"></div><div class="mn-camada"></div></section></div>`;
    janela = root.querySelector('.mn-janela')!;
    topo = root.querySelector('.mn-topo')!;
    corpo = root.querySelector('.mn-corpo')!;
    avisoEl = root.querySelector('.mn-aviso')!;
    camada = root.querySelector('.mn-camada')!;
    root.querySelector('.mn-fundo')!.addEventListener('click', aoClicar);
    root.querySelector('.mn-fundo')!.addEventListener('input', aoEntrar);
  }

  function mudar(kind: MenuKind, arg?: string, voltando = false): void {
    st.kind = kind; st.arg = arg;
    if (kind === 'npc' && arg && (!voltando || st.npc.id !== arg)) iniciarNpc(core, arg);
    camada.innerHTML = '';
    render(true);
  }

  function render(rolarTopo = false): void {
    if (!aberto) return;
    const tela = TELAS[st.kind];
    // guarda a rolagem das áreas marcadas com data-rol para restaurar após o redesenho
    const rol = new Map<string, number>();
    if (!rolarTopo) corpo.querySelectorAll<HTMLElement>('[data-rol]').forEach((e) => rol.set(e.dataset.rol!, e.scrollTop));
    const abas = ABAS.some((a) => a.kind === st.kind);
    janela.className = `mn-janela mn-t-${st.kind} mn-${tela.largura ?? 'larga'}`;
    const voltar = pilha.length ? '<button class="mn-btn-ic" data-a="voltar" aria-label="Voltar">‹</button>' : '';
    const centro = abas
      ? `<nav class="mn-abas-p">${ABAS.map((a) => `<button class="${a.kind === st.kind ? 'sel' : ''}" data-a="aba" data-v="${a.kind}"><span>${a.ic}</span><em>${a.nome}</em></button>`).join('')}</nav>`
      : `<h2>${tela.titulo(core)}</h2>`;
    topo.innerHTML = `${voltar}${centro}<span class="mn-ouro-topo">${ouro(core.g.data.inv.gold)}</span><button class="mn-btn-ic mn-x" data-a="fechar" aria-label="Fechar">✕</button>`;
    corpo.innerHTML = tela.render(core);
    corpo.querySelectorAll<HTMLElement>('[data-rol]').forEach((e) => { const v = rol.get(e.dataset.rol!); if (v) e.scrollTop = v; });
  }

  // ------------------------------------------------------------ eventos (delegação)
  function aoClicar(ev: Event): void {
    const alvo = ev.target as HTMLElement;
    const el = alvo.closest<HTMLElement>('[data-a]');
    if (!el || !root.contains(el)) return;
    const a = el.dataset.a!; const v = el.dataset.v ?? '';
    if (a === 'fundo') { if (alvo === el) fechar(); return; }
    if ((el as HTMLButtonElement).disabled) return;
    switch (a) {
      case 'fechar': fechar(); return;
      case 'voltar': core.voltar(); return;
      case 'aba': ctx.audio.sfx('ui_click'); core.trocar(v as MenuKind); return;
      case 'conf-nao': ctx.audio.sfx('ui_close'); camada.innerHTML = ''; return;
      case 'conf-sim': { const f = confirmAcao; camada.innerHTML = ''; confirmAcao = null; f?.(); return; }
      case 'nada': return;
    }
    core.toastJogo = null;
    try { TELAS[st.kind].acao?.(core, a, v, el); }
    catch (e) { console.error('[menus]', e); aviso('Algo deu errado nesta ação.', 'ruim'); }
  }
  function aoEntrar(ev: Event): void {
    const el = (ev.target as HTMLElement).closest<HTMLInputElement>('[data-in]');
    if (el) TELAS[st.kind].entrada?.(core, el.dataset.in!, el);
  }
  function aoRedimensionar(): void { if (aberto && st.kind === 'mapa') render(); }

  // ------------------------------------------------------------ aviso e confirmação
  function aviso(texto: string, tipo: 'bom' | 'ruim' | 'info' = 'info'): void {
    avisoEl.className = `mn-aviso vis ${tipo}`;
    avisoEl.textContent = texto;
    avisoT = 2.6;
  }
  let confirmAcao: (() => void) | null = null;
  function confirmar(o: { titulo: string; texto: string; ok: string; perigo?: boolean; acao: () => void }): void {
    confirmAcao = o.acao;
    ctx.audio.sfx('ui_open');
    camada.innerHTML = `<div class="mn-conf-fundo"><div class="mn-conf" role="alertdialog"><h3>${esc(o.titulo)}</h3><p>${o.texto}</p>
      <div class="mn-linha"><button class="btn" data-a="conf-nao">Cancelar</button><button class="btn ${o.perigo ? 'perigo' : 'primario'}" data-a="conf-sim">${esc(o.ok)}</button></div></div></div>`;
  }

  // ------------------------------------------------------------ API pública
  function fechar(): void {
    if (!aberto) return;
    aberto = false;
    ctx.audio.sfx('ui_close');
    desinscrever(); desinscrever = () => {};
    removeEventListener('resize', aoRedimensionar);
    root.innerHTML = '';
    pilha = [];
  }

  return {
    open(kind: MenuKind, arg?: string) {
      if (!aberto) {
        montar();
        aberto = true;
        ctx.audio.sfx('ui_open');
        addEventListener('resize', aoRedimensionar);
        // mensagens do jogo (ex.: "Inventário cheio") aparecem dentro do menu
        desinscrever = ctx.game().events.on((e) => {
          if (e.type === 'toast' && aberto) { core.toastJogo = e.text; aviso(e.text, e.kind === 'warn' ? 'ruim' : e.kind === 'good' || e.kind === 'quest' ? 'bom' : 'info'); }
        });
        const anterior = st; st = estadoInicial();
        // preserva preferências de filtro/ordem do inventário entre aberturas
        st.inv.filtro = anterior.inv.filtro; st.inv.ordem = anterior.inv.ordem;
      }
      pilha = [];
      avisoEl.className = 'mn-aviso';
      mudar(kind, arg);
    },
    close: fechar,
    isOpen: () => aberto,
    update(dt: number) {
      if (!aberto || avisoT <= 0) return;
      avisoT -= dt;
      if (avisoT <= 0) avisoEl.classList.remove('vis');
    },
  };
}
