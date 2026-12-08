const { chromium } = require('playwright');
// [ruta, cuadros, px de scroll por cuadro, scroll inicial, espera inicial ms]
const PLAN = [['/home-circulos', 40, 0, 0, 4000], ['/humo', 40, 6, 380, 4500], ['/resonancia', 40, 5, 520, 4500], ['/capas', 40, 9, 300, 5000],
              ['/sustrato', 40, 4, 0, 3000], ['/umbral', 44, 0, 0, 1500], ['/kernel', 30, 0, 0, 3000], ['/especimenes/laboratorio', 40, 10, 250, 4500]];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true });
  for (const [r, n, dy, y0, w0] of PLAN) {
    const p = await ctx.newPage(); const nm = r.replace(/\//g, '_').replace(/^_/, '');
    try {
      await p.goto('http://localhost:3311' + r, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await p.waitForTimeout(w0); if (y0) await p.evaluate(y => window.scrollTo(0, y), y0); await p.waitForTimeout(400);
      for (let i = 0; i < n; i++) {
        if (dy) await p.evaluate(d => window.scrollBy(0, d), dy);
        await p.waitForTimeout(70);
        await p.screenshot({ path: `web/${nm}_${String(i).padStart(3, '0')}.png` });
      }
      console.log('ok', r, n);
    } catch (e) { console.log('falla', r, String(e).slice(0, 100)); }
    await p.close();
  }
  await b.close();
})();
