// Captura a vitrine dev/models.html. Uso: node tools/tripo/shot.mjs '<query>' saida.png [larg alt]
// Requer o servidor de desenvolvimento (npm run dev) em http://localhost:5173.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [query, out, W = 1280, H = 720] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
const errs = [];
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto(`http://localhost:5173/dev/models.html?${query}`);
await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
await p.waitForTimeout(500);
await p.screenshot({ path: out });
const info = await p.evaluate(() => ({ errors: window.__errors, info: window.__info }));
console.log(JSON.stringify({ ...info, console: errs.slice(0, 5) }));
await b.close();
