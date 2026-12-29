// Assa as texturas de cenário no navegador (precisa do vite em :5173).
// Uso: node tools/cenario/assar.cjs <pasta_png> [tema:alvo ...]   depois: python3 tools/cenario/fechar.py <pasta_png>
const { chromium } = require('playwright'); const fs = require('fs');
const [saida, ...pedidos] = process.argv.slice(2); fs.mkdirSync(saida, { recursive: true });
const T = ['vila', 'bosque', 'catacumbas', 'dunas', 'cidadela', 'picos'], A = ['l1', 'l2', 'l3', 'face', 'borda', 'tufo'];
const fila = pedidos.length ? pedidos.flatMap((p) => { const [t, a] = p.split(':'); return (t === '*' ? T : [t]).flatMap((x) => (a ? [a] : A).map((y) => [x, y])); }) : T.flatMap((t) => A.map((a) => [t, a]));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let j; (j = fila.shift());) {
      const p = await b.newPage(); p.on('console', (m) => /ERRO|rror|falha/.test(m.text()) && console.log(j.join(':'), m.text().slice(0, 300))); p.on('pageerror', (e) => console.log(j.join(':'), String(e).slice(0, 300)));
      await p.goto(`http://localhost:5173/dev/assar.html?tema=${j[0]}&alvo=${j[1]}`);
      const d = await p.waitForFunction(() => window.__png, null, { timeout: 90000 }).then((h) => h.jsonValue()).catch(() => 'x');
      if (d.length > 10) fs.writeFileSync(`${saida}/${j[0]}_${j[1]}.png`, Buffer.from(d.split(',')[1], 'base64')); else console.log('falhou', j.join(':'));
      await p.close();
    }
  }));
  await b.close();
})();
