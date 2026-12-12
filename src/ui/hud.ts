import type { Game } from '../sim/game';
import type { GameRenderer } from '../render/gameRenderer';
import type { GameEvent } from '../core/events';
import { SKILLS } from '../data/skills';
import { RARITY_INFO } from '../data/items';
import { QUESTS } from '../data/quests';
import { NPCS } from '../data/npcs';
import { countItem } from '../sim/items';
import { objectiveTarget } from '../sim/quests';
import type { Enemy } from '../sim/actor';

const STATUS_ICON: Record<string, string> = {
  queimadura: '🔥', veneno: '☠', sangramento: '🩸', lentidao: '🐌', atordoado: '💫', congelado: '❄', furia: '⚔', barreira: '◎', pressa: '➶', regeneracao: '✚', fortificado: '⛨', foco: '◉', invisivel: '◐', fraqueza: '↓',
};

/** HUD em DOM sobre o canvas: barras, atalhos, minimapa, chefe, números de dano, avisos. */
export class Hud {
  root: HTMLElement;
  private el: Record<string, HTMLElement> = {};
  private mini: HTMLCanvasElement; private miniCtx: CanvasRenderingContext2D;
  private miniT = 0;
  private dmgLayer: HTMLElement;
  private floaters: { el: HTMLElement; x: number; y: number; t: number; vy: number }[] = [];
  private cache: Record<string, string> = {};
  game: Game; renderer: GameRenderer;
  onMenu: () => void = () => {};
  private unsub: () => void = () => {};

  constructor(root: HTMLElement, game: Game, renderer: GameRenderer) {
    this.root = root; this.game = game; this.renderer = renderer;
    root.innerHTML = `
      <div class="h-status">
        <div class="h-nivel"><b class="lv">1</b><small>NÍV</small></div>
        <div class="h-barras">
          <div class="h-nome"></div>
          <div class="barra hp"><i></i><span></span></div>
          <div class="barra res"><i></i><span></span></div>
          <div class="barra xp"><i></i></div>
          <div class="h-efeitos"></div>
        </div>
      </div>
      <div class="h-ouro">◉ <span>0</span></div>
      <div class="h-topo-dir">
        <canvas class="h-mini" width="200" height="90"></canvas>
        <button class="h-menu" aria-label="Menu">☰</button>
      </div>
      <div class="h-fase"></div>
      <div class="h-missao"></div>
      <div class="h-chefe"><div class="nome"></div><div class="fase"></div><div class="barra boss"><i></i><b></b></div></div>
      <div class="h-toasts"></div>
      <div class="h-loot"></div>
      <div class="h-prompt"></div>
      <div class="h-skills"></div>
      <div class="h-morte">Você caiu...<small>Ressurgindo</small></div>`;
    for (const k of ['lv', 'h-nome', 'h-efeitos', 'h-ouro', 'h-fase', 'h-missao', 'h-chefe', 'h-toasts', 'h-loot', 'h-prompt', 'h-skills', 'h-morte']) this.el[k] = root.querySelector(k === 'lv' ? '.lv' : '.' + k) as HTMLElement;
    this.mini = root.querySelector('.h-mini') as HTMLCanvasElement; this.miniCtx = this.mini.getContext('2d')!;
    (root.querySelector('.h-menu') as HTMLElement).addEventListener('click', () => this.onMenu());
    this.dmgLayer = document.createElement('div'); this.dmgLayer.className = 'h-dano'; root.appendChild(this.dmgLayer);
    this.bind(game);
  }

  bind(game: Game): void {
    this.unsub(); this.game = game;
    this.unsub = game.events.on((e) => this.onEvent(e));
  }

  private onEvent(e: GameEvent): void {
    switch (e.type) {
      case 'hit': {
        const pl = e.team === 'player';
        this.floater(e.blocked ? 'BLOQUEIO' : String(e.damage), e.x, e.y, pl ? 'dmg-jog' : e.crit ? 'dmg-crit' : `dmg el-${e.element}`);
        break;
      }
      case 'toast': this.toast(e.text, e.kind ?? 'info'); break;
      case 'loot': this.loot(e.text, e.rarity); break;
      case 'secret': this.toast(e.text, 'good'); break;
      case 'levelup': this.floater(`NÍVEL ${e.level}!`, this.game.player.body.x, this.game.player.body.y + 2.4, 'dmg-lv'); break;
      case 'bossPhase': this.toast(`Fase: ${e.name}`, 'warn'); break;
      case 'bossStart': this.toast(e.name, 'warn'); break;
      case 'bossDefeated': this.toast(`${e.name} foi derrotado!`, 'good'); break;
      default: break;
    }
  }

  private floater(text: string, x: number, y: number, cls: string): void {
    if (this.floaters.length > 40) { const f = this.floaters.shift()!; f.el.remove(); }
    const el = document.createElement('div'); el.className = 'flt ' + cls; el.textContent = text;
    this.dmgLayer.appendChild(el);
    this.floaters.push({ el, x: x + (Math.random() - 0.5) * 0.5, y, t: 0, vy: 1.6 });
  }

  toast(text: string, kind: string): void {
    const box = this.el['h-toasts'];
    const el = document.createElement('div'); el.className = `toast t-${kind}`; el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild!.remove();
    setTimeout(() => el.classList.add('sai'), 2600); setTimeout(() => el.remove(), 3200);
  }
  private loot(text: string, rarity?: string): void {
    const box = this.el['h-loot'];
    const el = document.createElement('div'); el.className = 'loot'; el.textContent = '+ ' + text;
    el.style.color = RARITY_INFO[(rarity ?? 'comum') as keyof typeof RARITY_INFO]?.color ?? '#fff';
    box.appendChild(el); while (box.children.length > 5) box.firstChild!.remove();
    setTimeout(() => el.remove(), 3500);
  }

  private set(key: string, el: HTMLElement, prop: 'text' | 'width' | 'html' | 'display', v: string): void {
    const ck = key + prop; if (this.cache[ck] === v) return; this.cache[ck] = v;
    if (prop === 'text') el.textContent = v; else if (prop === 'html') el.innerHTML = v; else if (prop === 'width') el.style.width = v; else el.style.display = v;
  }

  update(dt: number): void {
    const g = this.game; const p = g.player; const d = g.data; const cls = g.cls;
    const q = (s: string) => this.root.querySelector(s) as HTMLElement;
    this.set('lv', this.el.lv, 'text', String(d.level));
    this.set('nome', this.el['h-nome'], 'text', `${d.name} · ${cls.name}`);
    const hpf = Math.max(0, p.hp / p.stats.maxHp);
    this.set('hpw', q('.barra.hp i'), 'width', `${(hpf * 100).toFixed(1)}%`);
    this.set('hpt', q('.barra.hp span'), 'text', `${Math.ceil(Math.max(0, p.hp))} / ${p.stats.maxHp}`);
    this.set('rsw', q('.barra.res i'), 'width', `${(p.res / p.stats.maxRes * 100).toFixed(1)}%`);
    this.set('rst', q('.barra.res span'), 'text', `${cls.resource.name} ${Math.floor(p.res)}`);
    q('.barra.res i').style.background = cls.resource.color;
    const xpn = g.xpToNext();
    this.set('xpw', q('.barra.xp i'), 'width', `${isFinite(xpn) ? (d.xp / xpn * 100).toFixed(1) : 100}%`);
    this.set('ouro', q('.h-ouro span'), 'text', d.inv.gold.toLocaleString('pt-BR'));
    this.set('ef', this.el['h-efeitos'], 'html', p.statuses.filter((s) => s.time < 900).map((s) => `<span title="${s.id}">${STATUS_ICON[s.id] ?? '•'}<small>${Math.ceil(s.time)}</small></span>`).join(''));
    this.set('fase', this.el['h-fase'], 'text', g.levelData.name);
    root(this.el['h-morte']).style.display = p.dead ? 'flex' : 'none';
    if (hpf < 0.25 && !p.dead) document.body.classList.add('perigo'); else document.body.classList.remove('perigo');

    // atalhos (barra de habilidades desktop + botões touch)
    const hb = d.hotbar;
    const parts: string[] = [];
    hb.forEach((id, i) => {
      const s = id ? SKILLS[id] : null; const cd = id ? Math.max(0, g.ctrl.cooldowns[id] ?? 0) : 0;
      const full = s ? s.cooldown * (1 - p.stats.cdr) : 1;
      const noRes = s ? p.res < s.cost : false;
      parts.push(`<div class="sk ${i === 4 ? 'ult' : ''} ${noRes ? 'sem' : ''}" title="${s?.name ?? ''}"><span>${s?.icon ?? '·'}</span>${cd > 0 ? `<i style="height:${(cd / full * 100).toFixed(0)}%"></i><b>${cd.toFixed(cd < 1 ? 1 : 0)}</b>` : ''}<small>${i === 4 ? 'R' : i + 1}</small></div>`);
      const tb = document.querySelector(`.t-btn[data-b="s${i}"]`) as HTMLElement | null;
      if (tb) {
        this.set('tbi' + i, tb.querySelector('.ic') as HTMLElement, 'text', s?.icon ?? '');
        tb.classList.toggle('vazio', !s); tb.classList.toggle('sem', noRes);
        this.set('tbc' + i, tb.querySelector('.cd') as HTMLElement, 'html', cd > 0 ? `<em style="height:${(cd / full * 100).toFixed(0)}%"></em><b>${Math.ceil(cd)}</b>` : '');
      }
    });
    this.set('hb', this.el['h-skills'], 'html', parts.join(''));
    const pq = document.querySelector('.t-pocao .qt') as HTMLElement | null;
    if (pq) this.set('pq', pq, 'text', String(countItem(d.inv, 'pocao_vida_p') + countItem(d.inv, 'pocao_vida_g')));

    // interação contextual
    const it = g.world.nearestInteractable();
    let prompt = '';
    if (it?.kind === 'npc') prompt = `Falar com ${NPCS[it.id].name}`;
    else if (it?.kind === 'portal') prompt = `${g.world.portalsLocked[it.portal.id] ? '🔒 ' : ''}${it.portal.label}`;
    else if (it?.kind === 'chest') prompt = 'Abrir baú';
    this.set('pr', this.el['h-prompt'], 'html', prompt ? `<kbd>E</kbd> ${prompt}` : '');
    this.set('prd', this.el['h-prompt'], 'display', prompt ? 'block' : 'none');
    document.querySelector('.t-interagir')?.classList.toggle('visivel', !!prompt);

    // chefe
    const boss = g.world.boss as Enemy | null;
    const showBoss = !!boss && g.world.bossActive && !boss.dead;
    this.set('bd', this.el['h-chefe'], 'display', showBoss ? 'block' : 'none');
    if (showBoss && boss) {
      this.set('bn', q('.h-chefe .nome'), 'text', boss.name);
      this.set('bf', q('.h-chefe .fase'), 'text', boss.def.phases?.[boss.phase]?.name ?? '');
      this.set('bw', q('.barra.boss i'), 'width', `${(boss.hp / boss.stats.maxHp * 100).toFixed(1)}%`);
      this.set('bs', q('.barra.boss b'), 'text', boss.shieldTime > 0 ? 'BARREIRA' : '');
    }

    // rastreador de missão
    const act = g.quests.active();
    let mhtml = '';
    const main = act.find((a) => a.def.kind === 'principal') ?? act[0];
    if (main) {
      const ready = main.state.status === 'pronta';
      mhtml = `<b>${main.def.name}</b>` + (ready ? `<div class="ok">✔ Volte a ${NPCS[main.def.turnIn ?? main.def.giver].name}</div>` :
        main.def.objectives.map((o, i) => `<div>${main.state.progress[i] >= objectiveTarget(o) ? '✔' : '•'} ${o.label}${objectiveTarget(o) > 1 ? ` (${main.state.progress[i]}/${objectiveTarget(o)})` : ''}</div>`).join(''));
      if (act.length > 1) mhtml += `<small>+${act.length - 1} missão(ões)</small>`;
    } else {
      const nx = g.quests.nextMain(d.level);
      if (nx) mhtml = `<b>Próxima história</b><div>Fale com ${NPCS[nx.giver].name} na vila</div>`;
    }
    this.set('mq', this.el['h-missao'], 'html', mhtml);

    // números de dano
    for (const f of this.floaters) {
      f.t += dt; f.y += f.vy * dt; f.vy *= 0.96;
      const s = this.renderer.worldToScreen(f.x, f.y);
      f.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%,-50%) scale(${f.t < 0.12 ? 1.4 - f.t * 3 : 1})`;
      f.el.style.opacity = String(Math.max(0, 1 - Math.max(0, f.t - 0.6) / 0.4));
    }
    this.floaters = this.floaters.filter((f) => { if (f.t > 1) { f.el.remove(); return false; } return true; });

    this.miniT -= dt; if (this.miniT <= 0) { this.miniT = 0.2; this.drawMinimap(); }
    void QUESTS;
  }

  /** Minimapa: geometria da fase, inimigos, portais, baús e áreas secretas descobertas. */
  drawMinimap(): void {
    const g = this.game; const w = g.world; const L = w.level; const c = this.miniCtx;
    const W = this.mini.width, H = this.mini.height;
    const viewW = Math.min(L.width, 90); const px = w.player.body.x;
    const x0 = Math.max(0, Math.min(L.width - viewW, px - viewW / 2));
    const sx = W / viewW; const maxY = 22; const sy = H / maxY;
    const tx = (x: number) => (x - x0) * sx; const ty = (y: number) => H - y * sy;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(10,14,24,0.72)'; c.fillRect(0, 0, W, H);
    for (const s of w.grid.solids) {
      if (s.x + s.w < x0 || s.x > x0 + viewW) continue;
      if (s.kind === 'breakable' && (s.hp ?? 0) <= 0) continue;
      c.fillStyle = s.oneWay ? '#8aa0b8' : s.kind === 'breakable' ? '#b08060' : '#5a6a7e';
      c.fillRect(tx(s.x), ty(s.y + s.h), Math.max(1, s.w * sx), Math.max(1.5, s.oneWay ? 1.5 : s.h * sy));
    }
    for (const h of L.hazards) if (h.kind !== 'abismo') { c.fillStyle = h.kind === 'lava' ? '#ff6020' : h.kind === 'veneno' ? '#60d040' : '#d0d0d0'; c.fillRect(tx(h.x), ty(h.y + 0.6), h.w * sx, 2); }
    L.secrets.forEach((s, i) => { if (w.secretsFound[i]) { c.strokeStyle = '#ff80e0'; c.strokeRect(tx(s.x), ty(s.y + s.h), s.w * sx, s.h * sy); } });
    for (const ch of w.chests) if (!ch.opened && (!ch.secret || L.secrets.some((s, i) => w.secretsFound[i] && ch.x >= s.x && ch.x <= s.x + s.w))) { c.fillStyle = '#ffd040'; c.fillRect(tx(ch.x) - 2, ty(ch.y) - 4, 4, 4); }
    for (const p of L.portals) { c.fillStyle = w.portalsLocked[p.id] ? '#ff4040' : '#40c0ff'; c.beginPath(); c.arc(tx(p.x), ty(p.y + 1), 3, 0, 7); c.fill(); }
    for (const n of L.npcs) { c.fillStyle = '#80ff80'; c.fillRect(tx(n.x) - 1.5, ty(n.y + 1.6), 3, 3); }
    for (const e of w.enemies) { if (e.dead) continue; c.fillStyle = e.isBoss ? '#ff3060' : e.elite || e.def.rank === 'elite' ? '#ff9020' : '#ff5050'; const r = e.isBoss ? 3.5 : 2; c.fillRect(tx(e.body.x) - r / 2, ty(e.body.y + e.body.h / 2) - r / 2, r, r); }
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(tx(px), ty(w.player.body.y + 0.9), 3, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.strokeRect(0.5, 0.5, W - 1, H - 1);
  }
}

function root(e: HTMLElement): HTMLElement { return e; }
