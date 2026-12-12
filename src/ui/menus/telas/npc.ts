// Interação com NPCs: diálogo, missões (aceitar/entregar), loja (comprar/vender), forja e mestre.
import { NPCS } from '../../../data/npcs';
import { QUESTS } from '../../../data/quests';
import { ITEMS, SHOPS } from '../../../data/items';
import { baseOf, buyPrice, countItem, itemName, sellPrice, upgradeCost, reforgeCost, MAX_UPGRADE } from '../../../sim/items';
import type { ItemInstance } from '../../../sim/types';
import type { Core, Tela } from '../nucleo';
import { celulaItem, esc, iconeBase, nomeItem, ouro, retratoNpc } from '../comum';
import { detalhesItem } from './inventario';
import { recompensas } from './missoes';

export function iniciarNpc(c: Core, id: string): void {
  const n = NPCS[id];
  c.st.npc = { id, vista: 'menu', aba: 'comprar', fala: n.greeting[Math.floor(Math.random() * n.greeting.length)], dialogo: null, sel: null, qtd: 1, forja: null, flash: '' };
}

function quem(id: string): string { return NPCS[id]?.name ?? (id === 'heroi' ? 'Você' : id); }

function vistaMenu(c: Core): string {
  const g = c.g; const s = c.st.npc; const n = NPCS[s.id];
  const disp = g.quests.available(s.id, g.data.level); const prontas = g.quests.ready(s.id);
  const ops: string[] = [];
  for (const q of prontas) ops.push(`<button class="btn mn-grande primario" data-a="npc.entregar" data-v="${q.id}"><span>✔</span>Entregar: ${esc(q.name)}</button>`);
  for (const q of disp) ops.push(`<button class="btn mn-grande" data-a="npc.missao" data-v="${q.id}"><span>${q.kind === 'principal' ? '❗' : '❔'}</span>${esc(q.name)}</button>`);
  if (n.shop) ops.push(`<button class="btn mn-grande" data-a="npc.loja"><span>🛒</span>${n.role === 'ferreiro' ? 'Comprar equipamentos' : 'Ver mercadorias'}</button>`);
  if (n.role === 'ferreiro') ops.push('<button class="btn mn-grande" data-a="npc.forja"><span>⚒</span>Forja: aprimorar e reforjar</button>');
  if (n.role === 'mestre') ops.push('<button class="btn mn-grande" data-a="npc.mestre"><span>🧘</span>Treinamento</button>');
  ops.push('<button class="btn mn-grande" data-a="npc.conversar"><span>💬</span>Conversar</button>');
  ops.push('<button class="btn mn-grande" data-a="fechar"><span>👋</span>Até logo</button>');
  return `<div class="np-fala"><p>“${esc(s.fala)}”</p></div><div class="np-ops">${ops.join('')}</div>`;
}

function vistaDialogo(c: Core): string {
  const d = c.st.npc.dialogo!; const q = QUESTS[d.quest];
  const linhas = d.tipo === 'intro' ? q.intro : q.outro;
  const l = linhas[d.i]; const ultima = d.i >= linhas.length - 1;
  let fim = '';
  if (ultima) fim = d.tipo === 'intro'
    ? `<div class="np-quest"><b>${esc(q.name)}</b><ul class="ms-obj">${q.objectives.map((o) => `<li>○ ${esc(o.label)}</li>`).join('')}</ul>${recompensas(q)}</div>
       <div class="mn-linha"><button class="btn" data-a="npc.menu">Agora não</button><button class="btn primario" data-a="npc.aceitar">Aceitar missão</button></div>`
    : `<div class="np-quest"><b>Recompensa</b>${recompensas(q)}</div><div class="mn-linha"><button class="btn primario" data-a="npc.receber">Receber recompensa</button></div>`;
  return `<div class="np-fala dlg" data-a="${ultima ? 'nada' : 'npc.prox'}"><small>${esc(quem(l.who))}</small><p>${esc(l.text)}</p>${ultima ? '' : '<em>Toque para continuar ▸</em>'}</div>${fim}`;
}

function vistaLoja(c: Core): string {
  const g = c.g; const s = c.st.npc; const n = NPCS[s.id]; const shop = SHOPS[n.shop!];
  const abas = `<div class="mn-chips"><button class="${s.aba === 'comprar' ? 'sel' : ''}" data-a="npc.aba" data-v="comprar">Comprar</button><button class="${s.aba === 'vender' ? 'sel' : ''}" data-a="npc.aba" data-v="vender">Vender</button>${n.role === 'ferreiro' ? `<button class="${s.aba === 'forja' ? 'sel' : ''}" data-a="npc.aba" data-v="forja">Forja</button>` : ''}<span class="iv-ouro">${ouro(g.data.inv.gold)}</span></div>`;
  if (s.aba === 'forja') return abas + vistaForja(c);
  if (s.aba === 'comprar') {
    const linhas = g.shopStock(s.id).map((id) => {
      const b = ITEMS[id]; const p = buyPrice(id); const pode = g.data.inv.gold >= p;
      const cls = b.classes && !b.classes.includes(g.data.classId) ? ' <em class="pior">outra classe</em>' : '';
      return `<button class="lj-linha ${s.sel === id ? 'sel' : ''}" data-a="npc.selc" data-v="${id}"><span class="ic">${iconeBase(b)}</span><div><b>${esc(b.name)}</b><small>Nv ${b.level} · ${esc(b.desc)}${cls}</small></div><strong class="${pode ? '' : 'pior'}">${ouro(p)}</strong></button>`;
    }).join('');
    let det = '';
    if (s.sel && ITEMS[s.sel]) {
      const b = ITEMS[s.sel]; const stack = (b.stack ?? 1) > 1; const total = buyPrice(s.sel) * s.qtd;
      det = `<div class="lj-compra">${stack ? `<div class="lj-qtd"><button class="btn" data-a="npc.qtd" data-v="-1">−</button><b>${s.qtd}</b><button class="btn" data-a="npc.qtd" data-v="1">+</button><button class="btn" data-a="npc.qtd" data-v="5">+5</button></div>` : ''}
        <button class="btn primario" data-a="npc.comprar" ${g.data.inv.gold >= total ? '' : 'disabled'}>Comprar ${stack ? `${s.qtd}× ` : ''}por ${total}</button><small class="mn-suave">Você tem ${countItem(g.data.inv, s.sel)}</small></div>`;
    }
    return `${abas}<p class="mn-suave">${esc(shop.name)}</p><div class="lj-lista" data-rol="ljc">${linhas}</div>${det}`;
  }
  const itens = g.data.inv.items.filter((i) => baseOf(i).kind !== 'missao');
  const sel = s.sel ? g.data.inv.items.find((i) => i.uid === s.sel) : undefined;
  const grade = itens.map((it) => celulaItem(it, { acao: 'npc.selv', sel: it.uid === s.sel })).join('') || '<p class="mn-suave">Nada para vender.</p>';
  const det = sel ? `<div class="lj-det">${detalhesItem(c, sel)}<div class="dt-acoes"><button class="btn primario" data-a="npc.vender" data-v="1">Vender ${sel.qty > 1 ? '1 ' : ''}(${sellPrice(sel)})</button>${sel.qty > 1 ? `<button class="btn" data-a="npc.vender" data-v="${sel.qty}">Vender todos (${sellPrice(sel) * sel.qty})</button>` : ''}</div></div>` : '<p class="mn-suave">Toque num item para ver o preço de venda.</p>';
  return `${abas}<div class="lj-venda"><div class="iv-grade" data-rol="ljv">${grade}</div>${det}</div>`;
}

function vistaForja(c: Core): string {
  const g = c.g; const s = c.st.npc;
  const equips: ItemInstance[] = [...Object.values(g.data.equip).filter((x): x is ItemInstance => !!x), ...g.data.inv.items.filter((i) => baseOf(i).kind === 'equip')];
  const grade = equips.map((it) => celulaItem(it, { acao: 'npc.self', sel: it.uid === s.forja, extra: Object.values(g.data.equip).some((e) => e?.uid === it.uid) ? '<i class="eq">E</i>' : '' })).join('') || '<p class="mn-suave">Sem equipamentos.</p>';
  const it = s.forja ? g.findItem(s.forja) : undefined;
  let det = '<p class="mn-suave">Escolha um equipamento para aprimorar (+1 a +10) ou reforjar seus atributos aleatórios.</p>';
  if (it) {
    const up = upgradeCost(it); const rf = reforgeCost(it); const inv = g.data.inv;
    const ok = (v: boolean) => (v ? '' : 'pior');
    det = `<div class="lj-det ${s.flash ? 'fx-' + s.flash : ''}">${nomeItem(it)}
      ${it.upgrade >= MAX_UPGRADE ? '<p class="ms-ok">Aprimoramento máximo!</p>' : `<h4>Aprimorar para +${it.upgrade + 1}</h4><ul class="fj-custo">
        <li class="${ok(inv.gold >= up.gold)}">${ouro(up.gold)}</li>
        <li class="${ok(countItem(inv, 'mat_minerio') >= up.minerio)}">⛏️ Minério ${countItem(inv, 'mat_minerio')}/${up.minerio}</li>
        ${up.essencia ? `<li class="${ok(countItem(inv, 'mat_essencia') >= up.essencia)}">✨ Essência ${countItem(inv, 'mat_essencia')}/${up.essencia}</li>` : ''}
        <li>🎲 Chance ${Math.round(up.chance * 100)}%</li></ul>
        <button class="btn primario" data-a="npc.aprimorar">Aprimorar</button>`}
      ${!baseOf(it).unique && it.rarity !== 'comum' ? `<h4>Reforjar atributos</h4><ul class="fj-custo"><li class="${ok(inv.gold >= rf.gold)}">${ouro(rf.gold)}</li><li class="${ok(countItem(inv, rf.material) >= rf.qty)}">✨ Essência ${countItem(inv, rf.material)}/${rf.qty}</li></ul><button class="btn" data-a="npc.reforjar">Reforjar</button>` : ''}
      ${detalhesItem(c, it, { comparar: false })}</div>`;
  }
  return `<div class="lj-venda"><div class="iv-grade" data-rol="fjg">${grade}</div>${det}</div>`;
}

function vistaMestre(c: Core): string {
  const g = c.g; const custo = g.respecCost();
  const gastos = Object.values(g.data.alloc).reduce((a, b) => a + b, 0);
  return `<div class="np-fala"><p>“Força sem direção é desperdício. Posso ajudá-lo a reorganizar seu treino.”</p></div>
    <div class="np-ops"><button class="btn mn-grande" data-a="npc.respec" ${gastos && g.data.inv.gold >= custo ? '' : 'disabled'}><span>↺</span>Redistribuir ${gastos} ponto(s) de atributo (${custo} ouro)</button>
    <button class="btn mn-grande" data-a="npc.arvore"><span>✦</span>Abrir árvore de habilidades</button>
    <button class="btn mn-grande" data-a="npc.menu"><span>‹</span>Voltar</button></div>`;
}

export const telaNpc: Tela = {
  largura: 'larga',
  titulo: (c) => esc(NPCS[c.st.npc.id]?.name ?? ''),
  render(c) {
    const s = c.st.npc; const n = NPCS[s.id];
    let corpo = '';
    switch (s.vista) {
      case 'dialogo': corpo = vistaDialogo(c); break;
      case 'loja': corpo = vistaLoja(c); break;
      case 'mestre': corpo = vistaMestre(c); break;
      case 'conversa': corpo = `<div class="np-fala"><p>“${esc(s.fala)}”</p></div><div class="np-ops"><button class="btn mn-grande" data-a="npc.conversar"><span>💬</span>Mais alguma coisa?</button><button class="btn mn-grande" data-a="npc.menu"><span>‹</span>Voltar</button></div>`; break;
      default: corpo = vistaMenu(c);
    }
    return `<div class="np np-${s.vista}"><aside class="np-perfil">${retratoNpc(n)}<b>${esc(n.name)}</b><small>${({ ferreiro: 'Ferreiro', mercadora: 'Mercadora', mestre: 'Mestre de armas', historia: 'Sábia', aldeao: 'Moradora', guarda: 'Capitão da guarda' } as Record<string, string>)[n.role] ?? ''}</small></aside><section class="np-corpo" data-rol="npc">${corpo}</section></div>`;
  },
  acao(c, a, v) {
    const g = c.g; const s = c.st.npc; const n = NPCS[s.id];
    s.flash = '';
    switch (a) {
      case 'npc.menu': c.sfx('ui_click'); s.vista = 'menu'; s.sel = null; break;
      case 'npc.conversar': { c.sfx('talk'); const opts = n.greeting.filter((x) => x !== s.fala); s.fala = opts.length ? opts[Math.floor(Math.random() * opts.length)] : n.greeting[0]; s.vista = 'conversa'; break; }
      case 'npc.missao': c.sfx('ui_click'); s.dialogo = { quest: v, tipo: 'intro', i: 0 }; s.vista = 'dialogo'; break;
      case 'npc.entregar': c.sfx('ui_click'); s.dialogo = { quest: v, tipo: 'outro', i: 0 }; s.vista = 'dialogo'; break;
      case 'npc.prox': c.sfx('talk'); if (s.dialogo) s.dialogo.i++; break;
      case 'npc.aceitar': if (s.dialogo && g.acceptQuest(s.dialogo.quest)) c.aviso(`Missão aceita: ${QUESTS[s.dialogo.quest].name}`, 'bom'); s.vista = 'menu'; s.dialogo = null; break;
      case 'npc.receber': if (s.dialogo && g.turnInQuest(s.dialogo.quest)) c.aviso('Recompensa recebida!', 'bom'); s.vista = 'menu'; s.dialogo = null; break;
      case 'npc.loja': c.sfx('ui_open'); s.vista = 'loja'; s.aba = 'comprar'; s.sel = null; break;
      case 'npc.forja': c.sfx('ui_open'); s.vista = 'loja'; s.aba = 'forja'; break;
      case 'npc.mestre': c.sfx('ui_click'); s.vista = 'mestre'; break;
      case 'npc.arvore': c.ir('habilidades'); return true;
      case 'npc.respec': c.confirmar({ titulo: 'Redistribuir atributos?', texto: `Custa ${ouro(g.respecCost())}. Todos os pontos voltam para você distribuir.`, ok: 'Redistribuir', acao: () => { if (g.respec()) { c.sfx('levelup'); c.aviso('Pontos devolvidos! Distribua na ficha do personagem.', 'bom'); } c.render(); } }); return true;
      case 'npc.aba': c.sfx('ui_click'); s.aba = v as typeof s.aba; s.sel = null; s.qtd = 1; break;
      case 'npc.selc': c.sfx('ui_click'); s.sel = v; s.qtd = 1; break;
      case 'npc.qtd': s.qtd = Math.max(1, Math.min(20, s.qtd + +v)); c.sfx('ui_click'); break;
      case 'npc.comprar': if (s.sel && g.buy(s.sel, s.qtd)) c.aviso(`Comprado: ${ITEMS[s.sel].name}${s.qtd > 1 ? ` ×${s.qtd}` : ''}`, 'bom'); break;
      case 'npc.selv': c.sfx('ui_click'); s.sel = s.sel === v ? null : v; break;
      case 'npc.vender': {
        const it = s.sel ? g.data.inv.items.find((i) => i.uid === s.sel) : undefined; if (!it) break;
        const q = +v; const nome = itemName(it); const p = sellPrice(it) * q;
        if (g.sell(it.uid, q)) { c.aviso(`Vendido: ${nome} (+${p})`, 'bom'); if (!g.data.inv.items.some((i) => i.uid === s.sel)) s.sel = null; }
        break;
      }
      case 'npc.self': c.sfx('ui_click'); s.forja = v; break;
      case 'npc.aprimorar': {
        if (!s.forja) break; const r = g.upgrade(s.forja);
        if (!r.ok) { c.sfx('ui_error'); c.aviso(r.reason ?? 'Não foi possível.', 'ruim'); }
        else if (r.success) { s.flash = 'ok'; c.aviso('Sucesso! O aço canta mais alto.', 'bom'); } else { s.flash = 'falha'; c.aviso('Falhou... os materiais se perderam.', 'ruim'); }
        break;
      }
      case 'npc.reforjar': {
        if (!s.forja) break; const r = g.reforge(s.forja);
        if (!r.ok) { c.sfx('ui_error'); c.aviso(r.reason ?? 'Não foi possível.', 'ruim'); } else { s.flash = 'ok'; c.aviso('Atributos reforjados!', 'bom'); }
        break;
      }
      default: return false;
    }
    c.render(); return true;
  },
};
