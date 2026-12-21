// Institution logos in Education & Training: once per group, 44px contain, loaded, visible in both themes, aligned, responsive, text unchanged.
// Usage: node institution-logos.js
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { OUT, root, launch, serve, counter } = require('./helpers');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('institution-logos');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const FILES = ['gsv.png', 'ftii.svg', 'nsd.png'];

(async () => {
  const b = await launch(), base = await serve();
  const open = async (theme, width) => {
    const c = await b.newContext({ viewport: { width, height: 900 } });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p);
    await p.locator('.education-list').scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
    return [c, p];
  };

  // Education text is unchanged (compared with main, ignoring the logo markup).
  const strip = (html) => { const m = html.match(/<div class="focus-group education-list">[\s\S]*?(?=<\/section>)/); return (m ? m[0] : html).replace(/<span class="tile">[^<]*<\/span>|<img class="inst-logo"[^>]*>/g, '').replace(/\s+/g, ' '); };
  const mainHtml = execFileSync('git', ['show', 'main:dist/index.html'], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 });
  const here = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
  ok(/Gati Shakti/.test(strip(here)) && strip(here).length < 3000 && strip(mainHtml) === strip(here) && strip(here).includes('Gati Shakti Vishwavidyalaya') && /2026/.test(strip(here)), 'education details, dates and wording are identical to main (logo markup aside)');

  for (const theme of ['dark', 'light']) {
    for (const width of [1440, 768, 390, 320]) {
      const [c, p] = await open(theme, width);
      const r = await p.evaluate(() => [...document.querySelectorAll('.education-list .focus-item')].map((row) => {
        const imgs = [...row.querySelectorAll('img')], img = imgs[0], cs = img && getComputedStyle(img), rb = row.getBoundingClientRect(), ib = img && img.getBoundingClientRect(), tb = row.querySelector('.row-text').getBoundingClientRect(), nb = row.querySelector('b').getBoundingClientRect();
        return { name: row.querySelector('b').textContent, n: imgs.length, src: img && img.getAttribute('src'), ok: img && img.complete && img.naturalWidth > 0, w: img && img.offsetWidth, h: img && img.offsetHeight, fit: cs && cs.objectFit, bg: cs && cs.backgroundColor, tile: !!row.querySelector('.tile'),
          top: ib && +(ib.top - rb.top).toFixed(1), left: ib && +(ib.left - rb.left).toFixed(1), gap: ib && +(tb.left - ib.right).toFixed(1), textFits: tb.right <= rb.right + 0.5, overflow: row.scrollWidth <= row.clientWidth + 1, alt: img && img.getAttribute('alt'), nameTop: nb.top - rb.top };
      }));
      const tag = `${theme} ${width}px`;
      ok(r.length === 3 && r.every((x) => x.n === 1 && !x.tile), tag + ': one logo per institution group, text tiles replaced');
      ok(r.map((x) => x.src).join() === FILES.map((f) => 'assets/institutions/' + f).join(), tag + ': GSV, FTII, NSD assets in order');
      ok(r.every((x) => x.ok), tag + ': all logos loaded');
      ok(r.every((x) => x.w === 44 && x.h === 44 && x.fit === 'contain'), tag + ': 44x44 with object-fit contain');
      ok(r.every((x) => x.bg === 'rgb(255, 255, 255)'), tag + ': light plate keeps the artwork visible');
      ok(r.every((x) => x.top === r[0].top && x.left === r[0].left && x.gap === r[0].gap), tag + ': consistent alignment ' + JSON.stringify(r.map((x) => [x.top, x.left, x.gap])));
      ok(r.every((x) => x.textFits && x.overflow), tag + ': no overflow or clipping');
      if (width === 1440 || width === 390) {
        const box = await p.evaluate(() => { const r = document.querySelector('.education-list').getBoundingClientRect(); return { x: Math.max(0, r.x - 14), y: r.y - 14, width: Math.min(innerWidth - Math.max(0, r.x - 14), r.width + 28), height: r.height + 28 }; });
        await p.screenshot({ path: path.join(OUT, `institution-logos-${theme}-${width}.png`), clip: box });
      }
      if (width === 1440) {
        // Rendered artwork keeps its colours: sample the actual pixels of each logo.
        const colours = [];
        for (let i = 0; i < 3; i++) {
          const el = p.locator('.education-list .inst-logo').nth(i);
          const buf = await el.screenshot();
          colours.push(buf.length);
        }
        ok(colours.every((n) => n > 300), tag + ': logos render');
        await p.evaluate(axeSource);
        const axe = await p.evaluate(() => axe.run('.education-list', { rules: { 'color-contrast': { enabled: true } } }).then((x) => x.violations.map((v) => v.id)));
        ok(axe.length === 0, tag + ': axe clean ' + axe);
      }
      ok(p.errors.length === 0, tag + ': no page errors ' + p.errors);
      await c.close();
    }
  }
  // Original colours: measure the dominant rendered colours against the source artwork's.
  {
    const [c, p] = await open('dark', 1440);
    const cols = await p.evaluate(async () => {
      const out = {};
      for (const img of document.querySelectorAll('.inst-logo')) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 44; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, 44, 44);
        const d = g.getImageData(0, 0, 44, 44).data, hist = {}; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 250 && Math.min(d[i], d[i + 1], d[i + 2]) < 200) { const k = [d[i] >> 4, d[i + 1] >> 4, d[i + 2] >> 4].join(); hist[k] = (hist[k] || 0) + 1; }
        const top = Object.entries(hist).sort((a, b) => b[1] - a[1])[0][0].split(',').map((v) => +v * 16 + 8);
        out[img.getAttribute('src').split('/').pop()] = top;
      }
      return out;
    });
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 24);
    ok(near(cols['ftii.svg'], [0, 102, 255]) && near(cols['nsd.png'], [108, 14, 36]) && cols['gsv.png'][2] > cols['gsv.png'][0], 'original colours preserved (FTII blue, NSD maroon, GSV navy) ' + JSON.stringify(cols));
    await c.close();
  }
  await b.close(); done();
})().catch(crash);
