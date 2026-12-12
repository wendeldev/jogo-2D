// Inventário: grade de itens, boneco com 8 espaços de equipamento e painel de detalhes.
import { CLASSES } from '../../../data/classes';
import { NPCS } from '../../../data/npcs';
import { baseOf, canEquip, itemMods, itemName, itemValue, removeItem, sellPrice } from '../../../sim/items';
import type { EquipSlot, ItemInstance } from '../../../sim/types';
import type { Core, FiltroInv, OrdemInv, Tela } from '../nucleo';
import { KIND_NOMES, RARIDADE_ORDEM, SLOT_ICONES, SLOT_NOMES, celulaItem, corRaridade, esc, iconeItem, listaMods, nomeItem, ouro } from '../comum';
import { RARITY_INFO } from '../../../data/items';

const FILTROS: { id: FiltroInv; nome: string }[] = [
  { id: 'tudo', nome: 'Tudo' }, { id: 'equip', nome: 'Equip.' }, { id: 'consumivel', nome: 'Consumíveis' }, { id: 'material', nome: 'Materiais' }, { id: 'missao', nome: 'Missão' },
];
const ORDENS: { id: OrdemInv; nome: string }[] = [
  { id: 'raridade', nome: 'Raridade' }, { id: 'nivel', nome: 'Nível' }, { id: 'tipo', nome: 'Tipo' }, { id: 'nome', nome: 'Nome' }, { id: 'valor', nome: 'Valor' },
];
const ESQ: EquipSlot[] = ['capacete', 'armadura', 'luvas', 'botas'];
const DIR: EquipSlot[] = ['arma', 'escudo', 'anel', 'amuleto'];
const KIND_ORDEM = { equip: 0, consumivel: 1, material: 2, missao: 3 };

export function ordenar(lista: ItemInstance[], ordem: OrdemInv): ItemInstance[] {
  const r = (i: ItemInstance) => RARIDADE_ORDEM.indexOf(i.rarity);
  const cmp: Record<OrdemInv, (a: ItemInstance, b: ItemInstance) => number> = {
    raridade: (a, b) => r(b) - r(a) || b.level - a.level,
    nivel: (a, b) => b.level - a.level || r(b) - r(a),
    tipo: (a, b) => KIND_ORDEM[baseOf(a).kind] - KIND_ORDEM[baseOf(b).kind] || (baseOf(a).slot ?? '').localeCompare(baseOf(b).slot ?? '') || r(b) - r(a),
    nome: (a, b) => itemName(a).localeCompare(itemName(b), 'pt-BR'),
    valor: (a, b) => itemValue(b) * b.qty - itemValue(a) * a.qty,
  };
  return [...lista].sort(cmp[ordem]);
}

/** NPC com loja na pilha de navegação (habilita "Vender" no inventário). */
function lojaAtiva(c: Core): boolean { return c.pilha.some((p) => p.kind === 'npc' && !!p.arg && !!NPCS[p.arg]?.shop); }

function slotDoEquipado(c: Core, uid: string): EquipSlot | null {
  for (const [s, it] of Object.entries(c.g.data.equip)) if (it?.uid === uid) return s as EquipSlot;
  return null;
}

/** Painel de detalhes de um item (reutilizado pela loja/forja). */
export function detalhesItem(c: Core, it: ItemInstance, opts: { comparar?: boolean } = {}): string {
  const b = baseOf(it); const d = c.g.data;
  const rar = RARITY_INFO[it.rarity];
  let h = `<div class="dt-topo" style="--rc:${corRaridade(it.rarity)}"><span class="dt-ic">${iconeItem(it)}</span><div>${nomeItem(it)}
    <small style="color:${rar.color}">${b.unique ? 'Único · ' : ''}${rar.name} · ${b.kind === 'equip' && b.slot ? SLOT_NOMES[b.slot] : KIND_NOMES[b.kind]}</small></div></div>`;
  if (b.kind === 'equip') {
    const chk = canEquip(d.classId, d.level, it);
    const req = Math.min(b.level, it.level);
    h += `<p class="dt-req ${d.level < req ? 'ruim' : ''}">Nível do item ${it.level} · requer nível ${req}${b.classes ? ` · ${b.classes.map((k) => CLASSES[k].name).join(', ')}` : ''}</p>`;
    if (!chk.ok) h += `<p class="dt-req ruim">⚠ ${esc(chk.reason ?? '')}</p>`;
    const eq = b.slot ? d.equip[b.slot] : undefined;
    const comparar = opts.comparar !== false && eq?.uid !== it.uid;
    h += listaMods(itemMods(it), comparar ? (eq ? itemMods(eq) : {}) : null);
    if (comparar) h += `<p class="mn-suave dt-cmp">${eq ? `Comparado com: ${esc(itemName(eq))}` : 'Nada equipado neste espaço.'}</p>`;
    if (b.element) h += `<p class="dt-req">Elemento: ${b.element}</p>`;
  } else if (it.qty > 1) h += `<p class="dt-req">Quantidade: ${it.qty}${b.stack ? ` / ${b.stack}` : ''}</p>`;
  h += `<p class="dt-desc">${esc(b.desc)}</p>`;
  if (b.kind !== 'missao') h += `<p class="dt-valor">Valor ${ouro(itemValue(it))} · venda ${ouro(sellPrice(it))}</p>`;
  return h;
}

export const telaInventario: Tela = {
  titulo: () => 'Inventário',
  render(c) {
    const d = c.g.data; const st = c.st.inv;
    const inv = d.inv;
    // seleção pode ter sumido (vendido/usado)
    if (st.sel && !c.g.findItem(st.sel)) st.sel = null;
    const cls = CLASSES[d.classId];
    const slot = (s: EquipSlot) => {
      const it = d.equip[s];
      return `<button class="iv-slot${it ? '' : ' vazio'}${it && it.uid === st.sel ? ' sel' : ''}" style="--rc:${it ? corRaridade(it.rarity) : 'var(--borda)'}" data-a="inv.slot" data-v="${s}">
        <span class="ic">${it ? iconeItem(it) : SLOT_ICONES[s]}</span>${it && it.upgrade ? `<i class="up">+${it.upgrade}</i>` : ''}<small>${SLOT_NOMES[s]}</small></button>`;
    };
    const stats = c.g.computeStats();
    const boneco = `<aside class="iv-boneco"><div class="iv-col">${ESQ.map(slot).join('')}</div>
      <div class="iv-fig" style="--cor:${cls.palette.accent}"><div class="iv-silh"><i></i><i></i><i></i></div><b>${esc(d.name)}</b><small>${cls.name} · Nv ${d.level}</small>
      <small>⚔ ${stats.atk} · ✦ ${stats.mag} · ⛨ ${stats.def}</small></div>
      <div class="iv-col">${DIR.map(slot).join('')}</div></aside>`;

    const lista = ordenar(inv.items.filter((i) => st.filtro === 'tudo' || baseOf(i).kind === st.filtro), st.ordem);
    const cells = lista.map((it) => {
      const b = baseOf(it);
      const bloq = b.kind === 'equip' && !canEquip(d.classId, d.level, it).ok;
      return celulaItem(it, { acao: 'inv.sel', sel: it.uid === st.sel, aviso: bloq });
    });
    if (st.filtro === 'tudo') for (let i = inv.items.length; i < inv.capacity; i++) cells.push('<div class="mn-it vazio"></div>');
    else if (!lista.length) cells.push('<p class="mn-suave iv-vazio">Nenhum item nesta categoria.</p>');
    const ordemNome = ORDENS.find((o) => o.id === st.ordem)!.nome;
    const cheio = inv.items.length >= inv.capacity;
    const meio = `<section class="iv-meio">
      <div class="iv-barra"><div class="mn-chips">${FILTROS.map((f) => `<button class="${f.id === st.filtro ? 'sel' : ''}" data-a="inv.filtro" data-v="${f.id}">${f.nome}</button>`).join('')}</div>
        <div class="iv-barra2"><button class="mn-chip-ord" data-a="inv.ordem">⇅ ${ordemNome}</button><span class="iv-cap ${cheio ? 'cheio' : ''}">🎒 ${inv.items.length}/${inv.capacity}</span><span class="iv-ouro">${ouro(inv.gold)}</span></div></div>
      <div class="iv-grade" data-rol="ivg">${cells.join('')}</div></section>`;

    let det = '<div class="iv-dica"><span>👆</span><p>Toque em um item para ver detalhes, comparar e equipar.</p></div>';
    const it = st.sel ? c.g.findItem(st.sel) : undefined;
    if (it) {
      const b = baseOf(it);
      const eqSlot = slotDoEquipado(c, it.uid);
      const acoes: string[] = [];
      if (eqSlot) acoes.push(`<button class="btn" data-a="inv.desequipar" data-v="${eqSlot}">Desequipar</button>`);
      else {
        if (b.kind === 'equip') acoes.push(`<button class="btn primario" data-a="inv.equipar" ${canEquip(d.classId, d.level, it).ok ? '' : 'disabled'}>Equipar</button>`);
        if (b.kind === 'consumivel') acoes.push('<button class="btn primario" data-a="inv.usar">Usar</button>');
        if (lojaAtiva(c) && b.kind !== 'missao') acoes.push(`<button class="btn" data-a="inv.vender">Vender ${it.qty > 1 ? '1 ' : ''}(${sellPrice(it)})</button>`);
        if (lojaAtiva(c) && b.kind !== 'missao' && it.qty > 1) acoes.push(`<button class="btn" data-a="inv.vender-tudo">Vender todos (${sellPrice(it) * it.qty})</button>`);
        if (b.kind !== 'missao') acoes.push('<button class="btn perigo" data-a="inv.descartar">Descartar</button>');
      }
      det = `<button class="mn-btn-ic dt-fechar" data-a="inv.fechadet" aria-label="Fechar detalhes">✕</button>
        <div class="dt-rolagem" data-rol="ivd">${eqSlot ? '<p class="dt-equipado">✔ Equipado</p>' : ''}${detalhesItem(c, it)}</div><div class="dt-acoes">${acoes.join('')}</div>`;
    }
    return `<div class="iv">${boneco}${meio}<aside class="iv-det mn-folha ${it ? 'aberto' : ''}">${det}</aside></div>`;
  },
  acao(c, a, v) {
    const st = c.st.inv; const g = c.g;
    const it = st.sel ? g.findItem(st.sel) : undefined;
    switch (a) {
      case 'inv.sel': c.sfx('ui_click'); st.sel = st.sel === v ? null : v; break;
      case 'inv.slot': {
        const eq = g.data.equip[v as EquipSlot];
        if (eq) { c.sfx('ui_click'); st.sel = st.sel === eq.uid ? null : eq.uid; }
        else { c.sfx('ui_click'); st.filtro = 'equip'; st.sel = null; c.aviso(`Nada equipado em ${SLOT_NOMES[v as EquipSlot]}.`); }
        break;
      }
      case 'inv.fechadet': c.sfx('ui_close'); st.sel = null; break;
      case 'inv.filtro': c.sfx('ui_click'); st.filtro = v as FiltroInv; break;
      case 'inv.ordem': { c.sfx('ui_click'); const i = ORDENS.findIndex((o) => o.id === st.ordem); st.ordem = ORDENS[(i + 1) % ORDENS.length].id; break; }
      case 'inv.equipar': if (it && g.equip(it.uid)) c.aviso(`Equipado: ${itemName(it)}`, 'bom'); break;
      case 'inv.desequipar': if (it && g.unequip(v as EquipSlot)) c.aviso(`Removido: ${itemName(it)}`); break;
      case 'inv.usar': {
        if (!it) break;
        const volta = baseOf(it).use?.type === 'return';
        const nome = itemName(it);
        if (g.useItem(it.uid)) { if (volta) { c.fechar(); return; } c.aviso(`Usado: ${nome}`, 'bom'); }
        else { if (!c.toastJogo) { c.sfx('ui_error'); c.aviso('Não é possível usar agora.', 'ruim'); } }
        break;
      }
      case 'inv.vender': case 'inv.vender-tudo': {
        if (!it) break;
        const q = a === 'inv.vender' ? 1 : it.qty; const p = sellPrice(it) * q; const nome = itemName(it);
        const vender = () => { if (g.sell(it.uid, q)) { c.aviso(`Vendido: ${nome} (+${p} ouro)`, 'bom'); } c.render(); };
        if (RARIDADE_ORDEM.indexOf(it.rarity) >= 2 && baseOf(it).kind === 'equip') c.confirmar({ titulo: 'Vender item?', texto: `${nomeItem(it)} por ${ouro(p)}`, ok: 'Vender', acao: vender });
        else vender();
        return;
      }
      case 'inv.descartar': {
        if (!it) break;
        c.confirmar({
          titulo: 'Descartar item?', texto: `${nomeItem(it)}${it.qty > 1 ? ` ×${it.qty}` : ''} será perdido para sempre.`, ok: 'Descartar', perigo: true,
          acao: () => { removeItem(g.data.inv, it.uid, it.qty); g.quests.refreshCollect(g.data.inv); st.sel = null; c.sfx('ui_click'); c.aviso(`Descartado: ${itemName(it)}`); c.render(); },
        });
        return;
      }
      default: return false;
    }
    c.render();
    return true;
  },
};
