// Converte o HTML paginado em PDF A4: node pilotos/aciff/modelo-2026-11/pdf.cjs <entrada.html> <saida.pdf> (requer playwright)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const over = await p.evaluate(() => [...document.querySelectorAll('.page')].map((pg, i) => { const c = pg.querySelector('.content'); if (!c) return null; const r = c.getBoundingClientRect(), pr = pg.getBoundingClientRect(); return { pagina: i, fimConteudo_pt: Math.round((r.bottom - pr.top) * 0.75), limite_pt: 808 }; }).filter(Boolean));
  console.log(JSON.stringify(over));
  await p.pdf({ path: path.resolve(process.argv[3]), preferCSSPageSize: true, printBackground: true });
  await b.close();
})();
