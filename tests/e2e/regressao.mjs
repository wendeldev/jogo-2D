// Regressões que só aparecem no navegador (ver docs/BUGS.md).
// Uso: npm run build && npm run e2e:bugs   (DIST=pasta PORT=porta para testar outra versão)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = process.env.PORT ?? '4321';
const server = spawn('npx', ['vite', 'preview', '--port', PORT, '--strictPort', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { stdio: 'pipe', detached: true });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('preview não iniciou')), 20000); server.stdout.on('data', (d) => { if (String(d).includes(PORT)) { clearTimeout(t); res(); } }); });
const BASE = `http://localhost:${PORT}/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let total = 0, falhas = 0;
const ok = (n, c, x = '') => { total++; if (!c) falhas++; console.log(`${c ? '✔' : '✘'} ${n}${x !== '' ? ' — ' + x : ''}`); };
async function abrir(params = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } }); const page = await ctx.newPage(); const erros = [];
  page.on('pageerror', (e) => erros.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  await page.goto(`${BASE}?${new URLSearchParams({ auto: 'guerreiro', q: 'baixa', ...params })}`);
  await page.waitForFunction(() => window.__game && window.__renderer); await page.waitForTimeout(700);
  return { ctx, page, erros };
}
const qualidade = async (page, q) => { await page.keyboard.press('Escape'); await page.click('[data-v="config"]'); await page.click(`[data-a="cf.q"][data-v="${q}"]`); await page.waitForTimeout(300); await page.click('[data-a="fechar"]'); };

async function saves() {
  const { ctx, page } = await abrir();
  await page.keyboard.press('Escape'); await page.click('[data-a="sair"]'); await page.click('[data-a="conf-sim"]');
  await page.click('[data-n="0"]'); await page.evaluate(() => dispatchEvent(new Event('beforeunload')));
  ok('sair e abrir "Nova jornada" não copia o herói anterior para o outro espaço', await page.evaluate(() => localStorage.getItem('kardavel.save.0') === null));
  await page.click('#btn-voltar'); await page.evaluate(() => { const b = document.querySelector('[data-d="2"]'); b.click(); b.click(); });
  // o jogo antigo grava no último espaço escolhido: escolhe de novo o espaço apagado
  await page.click('[data-n="2"]'); await page.evaluate(() => dispatchEvent(new Event('beforeunload')));
  ok('save apagado não volta ao fechar o jogo', await page.evaluate(() => localStorage.getItem('kardavel.save.2') === null));
  await ctx.close();
}
async function teclado() {
  const { ctx, page } = await abrir({ fase: 'bosque_1' });
  const skill = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(window.__game.input.skills[0])))));
  await page.keyboard.down('Shift'); await page.keyboard.down('Digit1');
  ok('habilidade funciona com a defesa (Shift) segurada', await skill());
  await page.keyboard.up('Shift'); await page.keyboard.up('Digit1');
  await page.keyboard.down('Digit1'); await page.keyboard.down('Shift'); await page.keyboard.up('Digit1'); await page.keyboard.up('Shift');
  ok('tecla da habilidade não fica presa ao apertar Shift', !(await skill()));
  await page.click('.h-menu'); await page.click('[data-a="continuar"]'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  ok('Enter (interagir) não reabre a pausa depois de usar o botão ☰', await page.evaluate(() => !document.querySelector('.mn-janela')));
  await ctx.close();
}
async function render() {
  const { ctx, page, erros } = await abrir({ fase: 'bosque_1' });
  await page.evaluate(() => { const r = window.__renderer; window.__velho = r; window.__n = 0; const f = r.engine.resize.bind(r.engine); r.engine.resize = (...a) => { window.__n++; return f(...a); }; });
  await qualidade(page, 'media'); await page.setViewportSize({ width: 900, height: 500 }); await page.waitForTimeout(200);
  ok('trocar a qualidade libera o renderizador antigo', await page.evaluate(() => window.__n === 0 && window.__velho !== window.__renderer));
  const parede = await page.evaluate(async () => {
    const g = window.__game; const fases = ['bosque_1', 'bosque_2', 'catacumbas_1', 'catacumbas_2', 'dunas_1', 'dunas_2', 'cidadela_1', 'picos_1'];
    const quadro = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (const f of fases) { g.enterLevel(f); const s = g.world.grid.solids.find((x) => x.kind === 'breakable'); if (!s) continue; await quadro(); g.world.hitBreakables(s, 999, 1e9); await quadro(); return { f, id: s.id }; }
    return null;
  });
  await qualidade(page, 'baixa'); await page.waitForTimeout(300);
  const visivel = await page.evaluate((id) => window.__renderer.scene.meshes.some((m) => m.name.startsWith('env_break') && m.name.endsWith(`_${id}`) && m.isEnabled() && m.isVisible), parede.id);
  ok('parede quebrada continua quebrada depois de trocar a qualidade', !visivel, JSON.stringify(parede));
  // animação de inimigo fora da tela
  const anim = await page.evaluate(async () => {
    const g = window.__game; const r = window.__renderer; g.enterLevel('catacumbas_1'); g.world.enemies = []; g.player.invuln = 999;
    const espera = (ms) => new Promise((f) => setTimeout(f, ms));
    const e = g.world.spawnEnemy('carnical', g.player.body.x + 4, g.player.body.y, false);
    for (let i = 0; i < 40 && !r.enemyRigs.get(e.id)?.usesGlb(); i++) await espera(100);
    await espera(200); const n = () => r.scene.animationGroups.filter((a) => a.isPlaying).length; const perto = n();
    e.body.x += 60; await espera(300); const longe = n(); e.body.x -= 60; await espera(300); return { perto, longe, volta: n() };
  });
  ok('animação de inimigo fora da tela é pausada e volta', anim.perto > 0 && anim.longe === 0 && anim.volta > 0, JSON.stringify(anim));
  // vazamento: ida e volta entre fases já visitadas
  const conta = () => page.evaluate(async () => {
    const g = window.__game; const s = window.__renderer.scene;
    for (const f of ['bosque_1', 'catacumbas_1', 'vila']) { g.enterLevel(f); await new Promise((r) => setTimeout(r, 900)); }
    // as peças do cenário chegam depois da fase: conta só quando a cena para de mudar
    for (let igual = 0, ant = -1, i = 0; igual < 5 && i < 40; i++) { const n = s.meshes.length + s.textures.length; igual = n === ant ? igual + 1 : 0; ant = n; await new Promise((r) => setTimeout(r, 300)); }
    return { malhas: s.meshes.length, materiais: s.materials.length, texturas: s.textures.length, geometrias: s.geometries.length, nos: s.transformNodes.length, anims: s.animationGroups.length, esqueletos: s.skeletons.length, luzes: s.lights.length, particulas: s.particleSystems.length };
  });
  await conta(); const a = await conta(); await conta(); await conta(); const b = await conta();
  const cresce = Object.keys(a).filter((k) => b[k] > a[k]);
  ok('trocar de fase várias vezes não acumula objetos na memória da cena', cresce.length === 0, cresce.map((k) => `${k}: ${a[k]} → ${b[k]}`).join(', '));
  // perda de contexto WebGL (Android descarta a GPU em segundo plano)
  const ctxOk = await page.evaluate(async () => {
    const r = window.__renderer; const g = window.__game; const espera = (ms) => new Promise((f) => setTimeout(f, ms));
    const x = r.engine._gl.getExtension('WEBGL_lose_context'); x.loseContext(); await espera(300); const perdeu = r.contextLost; x.restoreContext(); await espera(2500);
    const t = g.data.stats.playtime; await espera(400); return { perdeu, voltou: !r.contextLost, anda: g.data.stats.playtime > t };
  });
  ok('jogo volta depois de perder o contexto WebGL', ctxOk.perdeu && ctxOk.voltou && ctxOk.anda, JSON.stringify(ctxOk));
  ok('sem erros de console', erros.length === 0, erros.slice(0, 3).join(' | '));
  await ctx.close();
}
async function telaCelular() {
  const ctx = await browser.newContext({ viewport: { width: 740, height: 340 }, hasTouch: true, isMobile: true }); const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForSelector('#slots .slot');
  const t = await page.evaluate(() => { const e = document.querySelector('#titulo'); e.scrollTop = 0; return { topo: Math.round(document.querySelector('.logo').getBoundingClientRect().top), dica: getComputedStyle(document.querySelector('.dica')).display }; });
  ok('título aparece inteiro no celular deitado, sem dica de teclado', t.topo >= 0 && t.dica === 'none', JSON.stringify(t));
  await ctx.close();
}
try { await Promise.all([saves(), teclado(), render(), telaCelular()]); } catch (e) { ok('execução sem exceções', false, String(e?.stack ?? e)); } finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
console.log(`\n${total - falhas}/${total} verificações passaram`); process.exit(falhas ? 1 : 0);
