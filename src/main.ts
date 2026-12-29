import './style.css';
import { Game, newPlayerData, loadGame, listSaves, deleteSave, setSlot, saveGame } from './sim/game';
import { CLASSES, CLASS_IDS } from './data/classes';
import { GameRenderer } from './render/gameRenderer';
import { createAudio } from './audio';
import { InputManager } from './ui/input';
import { Hud } from './ui/hud';
import { createMenus } from './ui/menus';
import type { Menus } from './ui/menus/types';
import type { Quality } from './render/contracts';
import type { ClassId } from './sim/types';
import type { GameEvent } from './core/events';

/** Ponto de entrada: tela de título, criação de personagem e laço principal. */
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const canvas = $<HTMLCanvasElement>('#jogo');
const audio = createAudio();
const input = new InputManager($('#touch'));
document.body.classList.toggle('touch', InputManager.isTouchDevice() || new URLSearchParams(location.search).has('touch')); // já na tela de título, para não mostrar dicas de teclado no celular
let game: Game | null = null;
let renderer: GameRenderer | null = null;
let hud: Hud | null = null;
let menus: Menus | null = null;
let running = false;
let unsubAudio: () => void = () => {};
const fpsEl = $('#fps');

function autoQuality(): Quality {
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  const mobile = InputManager.isTouchDevice();
  if (mobile && (mem <= 3 || cores <= 4)) return 'baixa';
  if (mobile) return 'media';
  return 'alta';
}

function unlockAudio(): void { audio.unlock(); }
addEventListener('pointerdown', unlockAudio, { passive: true });
addEventListener('keydown', unlockAudio);

// ------------------------------------------------------------ título
function showTitle(): void {
  running = false;
  document.body.classList.remove('em-jogo');
  $('#titulo').classList.add('visivel');
  $('#criar').classList.remove('visivel');
  audio.music('titulo');
  const saves = listSaves();
  $('#slots').innerHTML = saves.map((s, i) => s ? `
    <div class="slot">
      <div><b>${esc(s.name)}</b><small>${CLASSES[s.classId].name} · Nível ${s.level}</small></div>
      <button class="btn primario" data-c="${i}">Continuar</button>
      <button class="btn perigo" data-d="${i}" title="Apagar">✕</button>
    </div>` : `
    <div class="slot vazio"><div><b>Espaço ${i + 1}</b><small>Vazio</small></div><button class="btn" data-n="${i}">Nova jornada</button></div>`).join('');
  $('#slots').querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => {
    audio.sfx('ui_click');
    if (b.dataset.c) { setSlot(+b.dataset.c); const d = loadGame(+b.dataset.c); if (d) startGame(d); }
    else if (b.dataset.n) { setSlot(+b.dataset.n); showCreate(); }
    else if (b.dataset.d) { if (b.classList.contains('confirmar')) { deleteSave(+b.dataset.d); showTitle(); } else { b.classList.add('confirmar'); b.textContent = 'Apagar?'; } }
  }));
}

let chosen: ClassId = 'guerreiro';
function showCreate(): void {
  $('#titulo').classList.remove('visivel');
  $('#criar').classList.add('visivel');
  const box = $('#classes');
  box.innerHTML = CLASS_IDS.map((id) => { const c = CLASSES[id]; return `
    <button class="classe ${id === chosen ? 'sel' : ''}" data-id="${id}" style="--cor:${c.palette.accent};--res:${c.resource.color}">
      <span class="ico">${({ guerreiro: '⚔', mago: '✶', arqueiro: '➹', assassino: '☾' } as Record<string, string>)[id]}</span>
      <b>${c.name}</b><em>${c.title}</em><p>${c.desc}</p>
      <small>Recurso: ${c.resource.name}${c.ranged ? ' · À distância' : ' · Corpo a corpo'}</small>
    </button>`; }).join('');
  box.querySelectorAll<HTMLButtonElement>('.classe').forEach((b) => b.addEventListener('click', () => { chosen = b.dataset.id as ClassId; audio.sfx('ui_click'); showCreate(); }));
}
$('#btn-criar').addEventListener('click', () => {
  const name = ($<HTMLInputElement>('#nome').value.trim() || CLASSES[chosen].name).slice(0, 16);
  audio.sfx('ui_open');
  const d = newPlayerData(chosen, name);
  d.settings.quality = autoQuality();
  saveGame(d);
  startGame(d);
});
$('#btn-voltar').addEventListener('click', () => { audio.sfx('ui_close'); showTitle(); });

// ------------------------------------------------------------ jogo
function startGame(d: ReturnType<typeof newPlayerData>): void {
  $('#titulo').classList.remove('visivel'); $('#criar').classList.remove('visivel');
  $('#carregando').classList.add('visivel');
  // deixa a tela de carregamento aparecer antes do trabalho pesado
  setTimeout(() => {
    game = new Game(d);
    createRenderer(d.settings.quality);
    hud?.bind(game);
    if (!hud) { hud = new Hud($('#hud'), game, renderer!); hud.onMenu = () => menus?.open('pausa'); }
    hud.renderer = renderer!;
    if (!menus) menus = createMenus($('#menus'), {
      game: () => game!, audio,
      onQuit: () => {
        game?.save(); menus?.close();
        game = null; // senão o herói antigo seria gravado por cima do próximo espaço escolhido
        showTitle();
      },
      onQualityChange: (q) => { if (!game) return; game.data.settings.quality = q; game.save(); createRenderer(q); hud!.renderer = renderer!; },
      onFpsToggle: (s) => { fpsEl.style.display = s ? 'block' : 'none'; },
    });
    fpsEl.style.display = d.settings.showFps ? 'block' : 'none';
    audio.setVolumes({ music: d.settings.music, sfx: d.settings.sfx });
    bindAudio(game);
    audio.music(game.levelData.music);
    document.body.classList.add('em-jogo');
    $('#carregando').classList.remove('visivel');
    running = true; last = performance.now(); acc = 0;
    (window as unknown as { __game: Game }).__game = game;
  }, 30);
}

function createRenderer(q: Quality): void {
  renderer?.dispose();
  renderer = new GameRenderer(canvas, game!, q);
  if (new URLSearchParams(location.search).has('auto')) renderer.adaptive = false; // testes/benchmark medem a resolução fixa
  (window as unknown as { __renderer: GameRenderer }).__renderer = renderer;
}

function bindAudio(g: Game): void {
  unsubAudio();
  unsubAudio = g.events.on((e: GameEvent) => {
    switch (e.type) {
      case 'sfx': {
        let pan = 0;
        if (e.x !== undefined && game) pan = Math.max(-1, Math.min(1, (e.x - game.player.body.x) / 12));
        audio.sfx(e.name, { pan });
        break;
      }
      case 'levelChange': audio.music(g.levelData.music); break;
      case 'bossStart': audio.music('chefe'); break;
      case 'bossDefeated': audio.music('vitoria'); setTimeout(() => { if (game === g) audio.music(g.levelData.music); }, 6000); break;
      default: break;
    }
  });
}

input.onMenuKey = (k) => {
  if (!running || !menus || !game) return;
  if (k === 'escape' || k === 'p') { if (menus.isOpen()) menus.close(); else menus.open('pausa'); return; }
  const map: Record<string, 'inventario' | 'habilidades' | 'missoes' | 'personagem' | 'mapa'> = { i: 'inventario', tab: 'inventario', k: 'habilidades', j: 'missoes', c: 'personagem', m: 'mapa' };
  const kind = map[k]; if (!kind) return;
  if (kind === 'mapa' && !game.levelData.isTown) { hud?.toast('O mapa do mundo só pode ser usado na vila', 'warn'); return; }
  if (menus.isOpen()) menus.close(); else menus.open(kind);
};

// laço com passo fixo de simulação (60 Hz) e renderização variável
const STEP = 1 / 60;
let last = performance.now(); let acc = 0; let fpsT = 0; let frames = 0; let autosave = 0; let lostSaved = false;
function frame(now: number): void {
  requestAnimationFrame(frame);
  if (!running || !game || !renderer || !hud) return;
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.25) dt = 0.25;
  if (renderer.contextLost) { if (!lostSaved) { game.save(); lostSaved = true; } return; }
  lostSaved = false;
  const menuOpen = menus?.isOpen() ?? false;
  game.paused = menuOpen;
  input.enabled = !menuOpen;
  game.input = input.read();
  if (!menuOpen) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) { game.update(STEP); acc -= STEP; steps++; }
    if (steps === 5) acc = 0;
  }
  if (game.uiRequest && menus) {
    const r = game.uiRequest; game.uiRequest = null;
    if (r.kind === 'npc') menus.open('npc', r.npc); else menus.open('mapa');
  }
  renderer.render(menuOpen ? 0 : dt);
  hud.update(menuOpen ? 0 : dt);
  menus?.update(dt);
  autosave += dt; if (autosave > 30) { autosave = 0; game.save(); }
  frames++; fpsT += dt;
  if (fpsT > 0.5) { fpsEl.textContent = `${Math.round(frames / fpsT)} FPS · ${renderer.quality} · ${Math.round(renderer.resolutionFactor * 100)}%`; frames = 0; fpsT = 0; }
}
requestAnimationFrame(frame);

document.addEventListener('visibilitychange', () => { if (document.hidden) { game?.save(); if (running && menus && !menus.isOpen()) menus.open('pausa'); } });
addEventListener('beforeunload', () => game?.save());

function esc(s: string): string { return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)); }

showTitle();
// atalho para testes automatizados: ?auto=classe inicia direto
const qs = new URLSearchParams(location.search);
if (qs.get('auto')) {
  setSlot(2);
  const d = newPlayerData((qs.get('auto') as ClassId) in CLASSES ? qs.get('auto') as ClassId : 'guerreiro', 'Teste');
  d.settings.quality = (qs.get('q') as Quality) ?? 'media';
  if (qs.get('fase')) d.levelId = qs.get('fase')!;
  startGame(d);
}
