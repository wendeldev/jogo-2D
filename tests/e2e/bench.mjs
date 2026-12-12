// Benchmark de renderização no navegador (Playwright + Chromium/SwiftShader).
// Uso: npm run build && node tests/e2e/bench.mjs [saida.json]
//   DIST=pasta-do-build  BENCH_Q=baixa,media  BENCH_FASES=vila,bosque_1  BENCH_SHOTS=dir  (opcionais)
// Para cada fase × qualidade: mede o tempo de construção da fase (buildLevel), e com 10 inimigos
// ativos na tela: intervalo médio entre quadros (rAF), p95, tempo de CPU de render(), draw calls e
// malhas ativas. SwiftShader é renderização por CPU: compare números RELATIVOS, não absolutos.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const FASES = (process.env.BENCH_FASES ?? 'vila,bosque_1,catacumbas_1,cidadela_1,picos_chefe').split(',');
const QS = (process.env.BENCH_Q ?? 'baixa,media').split(',');
const SHOTS = process.env.BENCH_SHOTS;
const SECS = +(process.env.BENCH_SECS ?? 4);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let server = null; let BASE = process.env.BASE_URL;
if (!BASE) {
  server = spawn('npx', ['vite', 'preview', '--port', '4320', '--strictPort', '--bypass-lock', ...(process.env.DIST ? ['--outDir', process.env.DIST] : [])], { stdio: 'pipe', detached: true });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('preview não iniciou')), 20000);
    server.stdout.on('data', (d) => { if (String(d).includes('4320')) { clearTimeout(t); res(); } });
  });
  BASE = 'http://localhost:4320/';
}

/** Instala medidores na página (independente do código do jogo: só usa APIs públicas/estáveis). */
export const INSTALL = () => {
  const r = window.__renderer; const s = r.scene; const e = r.engine;
  if (r.__bench) return;
  const st = { dt: [], cpu: [], draw: [], active: [], build: [], last: 0 };
  r.__bench = st;
  const origRender = r.render.bind(r);
  r.render = (dt) => { const t0 = performance.now(); origRender(dt); st.cpu.push(performance.now() - t0); };
  const origBuild = r.buildLevel.bind(r);
  r.buildLevel = () => { const t0 = performance.now(); origBuild(); st.build.push(performance.now() - t0); };
  s.onBeforeRenderObservable.add(() => e._drawCalls?.fetchNewFrame());
  s.onAfterRenderObservable.add(() => { st.draw.push(e._drawCalls?.current ?? 0); st.active.push(s.getActiveMeshes().length); });
  const loop = (t) => { if (st.last) st.dt.push(t - st.last); st.last = t; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
};
export const RESET = () => { const st = window.__renderer.__bench; st.dt.length = 0; st.cpu.length = 0; st.draw.length = 0; st.active.length = 0; };
export const READ = () => {
  const st = window.__renderer.__bench; const s = window.__renderer.scene;
  const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const p95 = (a) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length * 0.95)]; };
  return {
    frames: st.dt.length, frameMs: +avg(st.dt).toFixed(1), frameP95: +p95(st.dt).toFixed(1), fps: +(1000 / Math.max(1, avg(st.dt))).toFixed(1),
    cpuMs: +avg(st.cpu).toFixed(2), draw: Math.round(avg(st.draw)), active: Math.round(avg(st.active)),
    meshes: s.meshes.length, materials: s.materials.length, textures: s.textures.length, build: st.build.map((x) => +x.toFixed(0)),
    enemies: window.__game.world.enemies.filter((x) => !x.dead).length,
  };
};
/** Coloca n inimigos (do conjunto da fase) perto do jogador e deixa o jogador invulnerável. */
export const CROWD = (n) => {
  const g = window.__game; const w = g.world; const p = g.player;
  p.invuln = 9999; p.hp = 1e6;
  const pool = [...new Set(w.level.spawns.map((s) => s.enemy))];
  if (!pool.length) pool.push('musgoso', 'lobo_cinza', 'cogumelo');
  for (let i = 0; i < n; i++) {
    const e = w.spawnEnemy(pool[i % pool.length], p.body.x + (i % 2 ? 1 : -1) * (2 + (i * 0.9) % 8), p.body.y + 1.5, i % 4 === 0);
    e.awake = true; e.ai = 'chase';
  }
};

async function run() {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const rows = [];
  try {
    for (const q of QS) for (const fase of FASES) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
      // carrega em bosque_1 e troca para a fase medida (assim medimos buildLevel com cache quente de shaders)
      await page.goto(`${BASE}?auto=guerreiro&fase=bosque_1&q=${q}`);
      await page.waitForFunction(() => window.__game && window.__renderer, null, { timeout: 60000 });
      await page.waitForTimeout(800);
      await page.evaluate(INSTALL);
      await page.evaluate((f) => window.__game.enterLevel(f === 'bosque_1' ? 'vila' : f), fase);
      if (fase === 'bosque_1') { await page.waitForTimeout(300); await page.evaluate(() => window.__game.enterLevel('bosque_1')); }
      await page.waitForTimeout(1200);
      await page.evaluate(CROWD, 10);
      await page.waitForTimeout(1500);
      await page.evaluate(RESET);
      await page.waitForTimeout(SECS * 1000);
      const m = await page.evaluate(READ);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${fase}-${q}.png` });
      rows.push({ fase, q, ...m, errors: errors.length });
      console.log(JSON.stringify(rows.at(-1)));
      await ctx.close();
    }
  } finally { await browser.close(); if (server) { try { process.kill(-server.pid); } catch { server.kill(); } } }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = await run();
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
}
