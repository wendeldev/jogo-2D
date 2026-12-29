// Teste de integração no navegador (Playwright + Chromium).
// Uso: npm run build && npm run e2e   (ou BASE_URL=http://localhost:5173 node tests/e2e/smoke.mjs)
// Verifica: carregamento sem erros, as 4 classes jogáveis, movimento, combate, troca de fase,
// HUD, controles touch e salvamento. Screenshots em tests/e2e/out/.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
// usa o Playwright instalado no projeto ou globalmente
const { chromium } = require('playwright');
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
let server = null;
let BASE = process.env.BASE_URL;
if (!BASE) {
  server = spawn('npx', ['vite', 'preview', '--port', '4319', '--strictPort'], { stdio: 'pipe', detached: true });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('preview não iniciou')), 20000);
    server.stdout.on('data', (d) => { if (String(d).includes('4319')) { clearTimeout(t); res(); } });
  });
  BASE = 'http://localhost:4319/';
}

const results = [];
const ok = (name, cond, extra = '') => { results.push({ name, ok: !!cond, extra }); console.log(`${cond ? '✔' : '✘'} ${name}${extra ? ' — ' + extra : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

async function session(cls, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport ?? { width: 1280, height: 720 }, deviceScaleFactor: 1, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const q = new URLSearchParams({ auto: cls, q: opts.q ?? 'media', ...(opts.fase ? { fase: opts.fase } : {}), ...(opts.touch ? { touch: '1' } : {}) });
  await page.goto(`${BASE}?${q}`);
  await page.waitForFunction(() => window.__game && window.__renderer, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors };
}
const state = (page) => page.evaluate(() => { const g = window.__game; return { x: g.player.body.x, y: g.player.body.y, hp: g.player.hp, level: g.data.levelId, kills: g.data.stats.kills, xp: g.data.xp, lv: g.data.level, dead: g.player.dead, enemies: g.world.enemies.filter((e) => !e.dead).length }; });

/** Espera segundos de simulação: em máquina lenta o jogo limita os passos por quadro e anda menos que o relógio. */
const tempoDeJogo = async (page, s) => { const t = await page.evaluate(() => window.__game.world.time); await page.waitForFunction((f) => window.__game.world.time >= f, t + s, { timeout: 30000 }); };

try {
  // 1) cada classe: anda, pula, ataca, usa habilidade
  for (const cls of ['guerreiro', 'mago', 'arqueiro', 'assassino']) {
    const { ctx, page, errors } = await session(cls, { fase: 'bosque_1' });
    const s0 = await state(page);
    await page.keyboard.down('d'); await tempoDeJogo(page, 1.2); await page.keyboard.up('d');
    const s1 = await state(page);
    ok(`${cls}: move para a direita`, s1.x > s0.x + 3, `${s0.x.toFixed(1)} → ${s1.x.toFixed(1)}`);
    await page.keyboard.press('Space'); await page.waitForTimeout(150);
    const sj = await state(page);
    ok(`${cls}: pula`, sj.y > s1.y + 0.5, `y ${s1.y.toFixed(2)} → ${sj.y.toFixed(2)}`);
    // luta: anda atacando até matar algo
    for (let i = 0; i < 40; i++) {
      await page.keyboard.down('d'); await page.waitForTimeout(120); await page.keyboard.up('d');
      for (let k = 0; k < 3; k++) { await page.keyboard.press('x'); await page.waitForTimeout(90); }
      if (i % 5 === 0) await page.keyboard.press('1');
      const s = await state(page); if (s.kills > 0) break;
    }
    const s2 = await state(page);
    ok(`${cls}: derrota inimigos em combate real`, s2.kills > 0, `abates=${s2.kills}, xp=${s2.xp}`);
    await page.screenshot({ path: `${OUT}${cls}-combate.png` });
    ok(`${cls}: sem erros de console`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }

  // 2) vila, NPC e portal; cada tema renderiza
  {
    const { ctx, page, errors } = await session('guerreiro');
    await page.screenshot({ path: `${OUT}vila.png` });
    const lv = await state(page); ok('vila carrega', lv.level === 'vila');
    for (const f of ['bosque_2', 'catacumbas_1', 'dunas_1', 'cidadela_1', 'picos_1', 'picos_chefe']) {
      await page.evaluate((f) => window.__game.enterLevel(f), f);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}fase-${f}.png` });
      const fps = await page.evaluate(() => window.__renderer.engine.getFps());
      ok(`fase ${f} renderiza`, (await state(page)).level === f, `fps(swiftshader)=${fps.toFixed(0)}`);
    }
    ok('troca de fases sem erros', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }

  // 3) chefe: entra na arena e a barra aparece
  {
    const { ctx, page, errors } = await session('mago', { fase: 'bosque_chefe' });
    await page.evaluate(() => { const g = window.__game; const b = g.world.boss.body; g.player.body.x = b.x - 7; g.player.body.y = b.y + 1; g.player.invuln = 5; });
    await page.waitForTimeout(1500);
    const vis = await page.evaluate(() => getComputedStyle(document.querySelector('.h-chefe')).display !== 'none');
    ok('barra de chefe aparece ao entrar na arena', vis);
    for (let i = 0; i < 12; i++) { await page.keyboard.press('x'); await page.waitForTimeout(120); }
    await page.screenshot({ path: `${OUT}chefe.png` });
    ok('luta contra chefe sem erros', errors.length === 0, errors.slice(0, 3).join(' | '));
    // modelo 3D (GLB do Tripo) substitui o procedural; a hitbox da simulação continua a da tabela
    const glb = await page.evaluate(() => {
      const r = window.__renderer; const g = window.__game; const b = g.world.boss;
      const rig = r.enemyRigs.get(b.id);
      return { glb: !!rig?.usesGlb?.(), w: b.body.w, h: b.body.h };
    });
    ok('chefe usa modelo GLB e mantém a hitbox', glb.glb && glb.w === 2.6 && glb.h === 3.6, JSON.stringify(glb));
    await ctx.close();
  }

  // 4) celular (touch, paisagem): joystick e botões
  {
    const { ctx, page, errors } = await session('arqueiro', { touch: true, viewport: { width: 844, height: 390 }, fase: 'bosque_1', q: 'baixa' });
    const s0 = await state(page);
    const zone = await page.$('.t-zona-stick'); const zb = await zone.boundingBox();
    const cx = zb.x + 100, cy = zb.y + zb.height - 100;
    await page.touchscreen.tap(cx, cy);
    // arrasto do joystick por eventos de ponteiro
    await page.dispatchEvent('.t-zona-stick', 'pointerdown', { pointerId: 7, clientX: cx, clientY: cy, pointerType: 'touch', isPrimary: true });
    await page.dispatchEvent('.t-zona-stick', 'pointermove', { pointerId: 7, clientX: cx + 60, clientY: cy, pointerType: 'touch' });
    await tempoDeJogo(page, 1);
    await page.dispatchEvent('.t-zona-stick', 'pointerup', { pointerId: 7, clientX: cx + 60, clientY: cy, pointerType: 'touch' });
    const s1 = await state(page);
    ok('touch: joystick move o personagem', s1.x > s0.x + 2, `${s0.x.toFixed(1)} → ${s1.x.toFixed(1)}`);
    await page.dispatchEvent('.t-ataque', 'pointerdown', { pointerId: 9, pointerType: 'touch' });
    await page.waitForTimeout(100);
    const atk = await page.evaluate(() => window.__game.player.state);
    await page.dispatchEvent('.t-ataque', 'pointerup', { pointerId: 9, pointerType: 'touch' });
    ok('touch: botão de ataque ataca', atk === 'attack', atk);
    await page.screenshot({ path: `${OUT}mobile.png` });
    ok('mobile sem erros', errors.length === 0, errors.slice(0, 3).join(' | '));
    await ctx.close();
  }

  // 5) save
  {
    const { ctx, page } = await session('assassino');
    await page.evaluate(() => { window.__game.data.inv.gold = 4321; window.__game.save(); });
    await page.goto(BASE); await page.waitForTimeout(1500);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kardavel.save.2')).inv.gold);
    const slotTxt = await page.textContent('#slots');
    ok('tela de título lista o save', slotTxt.includes('Teste'), slotTxt.slice(0, 60));
    ok('salvamento persiste no localStorage', saved === 4321, String(saved));
    await ctx.close();
  }
} catch (e) {
  ok('execução sem exceções', false, String(e?.stack ?? e));
} finally {
  await browser.close();
  if (server) { try { process.kill(-server.pid); } catch { server.kill(); } }
}
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} verificações passaram`);
process.exit(fails.length ? 1 : 0);
