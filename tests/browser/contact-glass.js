// Contact dialog frosted glass: material, contrast, fallback, and nothing else changed versus main.
// Usage: node contact-glass.js
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { OUT, root, launch, serve, counter } = require('./helpers');
const sharp = require(process.env.SHARP || 'sharp');
const { ok, done, crash } = counter('contact-glass');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const mainHtml = execFileSync('git', ['show', 'main:dist/index.html'], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 });
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const parse = (c) => c.match(/[\d.]+/g).map(Number);

(async () => {
  const b = await launch(), base = await serve();
  const open = async (theme, width, { variant = 'glass', height = 900 } = {}) => {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    if (variant !== 'glass') await c.route(base + '/', async (r) => { const res = await r.fetch(); let body = await res.text(); if (variant === 'main') body = mainHtml; else if (variant === 'nosupport') body = body.replace('@supports ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px)))', '@supports (foo:bar)'); r.fulfill({ response: res, body }); });
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base + '/', { waitUntil: 'networkidle' }); await frame(p); await p.waitForTimeout(300);
    return [c, p];
  };
  const openDialog = async (p) => { await p.locator('.actions .contact-trigger').scrollIntoViewIfNeeded(); await p.click('.actions .contact-trigger'); await p.waitForTimeout(450); };
  const facts = (p) => p.evaluate(() => { const d = document.querySelector('#contact'), cs = getComputedStyle(d), r = (e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((v) => +v.toFixed(2)); };
    const ty = (e) => { const s = getComputedStyle(e); return [s.fontFamily, s.fontSize, s.fontWeight, s.letterSpacing, s.lineHeight, s.color].join('|'); };
    const q = [...d.querySelectorAll('h2,.modal-sub,label,input,textarea,button,.close,.status,#feedback')];
    return { dlg: r(d), pad: cs.padding, radius: cs.borderRadius, anim: cs.animationName, bg: cs.backgroundColor, filter: cs.backdropFilter || cs.webkitBackdropFilter, border: cs.borderTopColor + ' ' + cs.borderTopWidth, shadow: cs.boxShadow,
      parts: q.map((e) => [e.tagName, r(e), ty(e), getComputedStyle(e).backgroundColor]), text: d.innerText.replace(/\s+/g, ' ') }; });

  const rec = {};
  for (const theme of ['dark', 'light']) {
    // Nothing but the material changes versus main.
    for (const width of [1440, 768, 390, 320]) {
      const [c1, p1] = await open(theme, width); await openDialog(p1); const g = await facts(p1);
      const [c0, p0] = await open(theme, width, { variant: 'main' }); await openDialog(p0); const m = await facts(p0);
      const same = JSON.stringify(g.dlg) === JSON.stringify(m.dlg) && g.pad === m.pad && g.radius === m.radius && g.anim === m.anim && g.text === m.text
        && JSON.stringify(g.parts.map((x) => [x[0], x[1], x[2]])) === JSON.stringify(m.parts.map((x) => [x[0], x[1], x[2]]))
        && JSON.stringify(g.parts.filter((x) => /INPUT|TEXTAREA/.test(x[0])).map((x) => x[3])) === JSON.stringify(m.parts.filter((x) => /INPUT|TEXTAREA/.test(x[0])).map((x) => x[3]));
      ok(same, `${theme} ${width}px: dimensions, spacing, typography, wording, fields, buttons, animation and input backgrounds identical to main`);
      if (width === 1440) rec[theme] = g;
      await p1.screenshot({ path: path.join(OUT, `contact-glass-${theme}-${width}.png`) });
      ok(p1.errors.length === 0 && p0.errors.length === 0, `${theme} ${width}px: no page errors`);
      await c1.close(); await c0.close();
    }
    const g = rec[theme], a = parse(g.bg);
    ok(Math.abs(a[3] - 0.6) < 0.01 && (theme === 'dark' ? a.slice(0, 3).every((v) => v === 0) : a.slice(0, 3).every((v) => v === 255)), `${theme}: ${theme === 'dark' ? 'black' : 'white'} at 60% opacity (${g.bg})`);
    ok(/blur\(24px\)/.test(g.filter) && /saturate\(1\.6\)/.test(g.filter), `${theme}: 24px blur with saturation (${g.filter})`);
    ok(/rgba\(.*0\.1\d*\)|rgba\(.*0\.18\d*\)/.test(g.border) && /^1px|1px$/.test(g.border), `${theme}: thin translucent border (${g.border})`);
    ok(g.shadow !== 'none' && /rgba\(0, 0, 0, 0\.\d+\) 0px 24px 64px/.test(g.shadow), `${theme}: soft shadow`);
    ok(g.parts.filter((x) => /INPUT|TEXTAREA/.test(x[0])).every((x) => x[3] === (theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)')), `${theme}: input backgrounds stay opaque`);

    // Fallback: when backdrop-filter is unsupported the panel is the original opaque colour.
    const [cf, pf] = await open(theme, 1440, { variant: 'nosupport' }); await openDialog(pf); const f = await facts(pf);
    ok(f.bg === (theme === 'dark' ? 'rgb(16, 16, 16)' : 'rgb(255, 255, 255)') && (!f.filter || f.filter === 'none') && !/\b24px 64px\b/.test(f.shadow), `${theme}: opaque fallback without backdrop-filter (${f.bg}, ${f.filter})`);
    await cf.close();

    // Contrast: scan the page behind the dialog at many scroll positions; sample the rendered glass right around every text element.
    const [cc, pc] = await open(theme, 1440, {});
    const max = await pc.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await pc.evaluate(() => document.querySelector('#contact').showModal());
    let worst = 99, worstAt = 0, worstEl = '';
    const els = await pc.evaluate(() => [...document.querySelectorAll('#contact h2,#contact .modal-sub,#contact label,#contact .status,#contact #feedback,#contact small,#contact form > p,#contact form span')].filter((e) => e.offsetParent && e.textContent.trim() && !e.closest('.sr')).map((e) => { const r = e.getBoundingClientRect(); return { n: e.tagName + '.' + e.className, x: r.x, y: r.y, w: r.width, h: r.height, c: getComputedStyle(e).color }; }));
    const dlg = await pc.evaluate(() => { const r = document.querySelector('#contact').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const positions = []; for (let y = 0; y <= max; y += 450) positions.push(y);
    for (const y of positions) {
      await pc.evaluate((yy) => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, yy); }, y); await pc.waitForTimeout(120);
      const shot = await pc.screenshot(); const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
      for (const e of els) {
        // Pixels just above and below the text line, inside the glass.
        for (const [px, py] of [[dlg.x + 10, e.y + e.h / 2], [dlg.x + dlg.w - 10, e.y + e.h / 2], [dlg.x + 10, e.y], [dlg.x + dlg.w - 10, e.y + e.h]]) {
          const X = Math.max(0, Math.min(info.width - 1, Math.round(px))), Y = Math.max(0, Math.min(info.height - 1, Math.round(py))), o = (Y * info.width + X) * info.channels;
          const cr = contrast(parse(e.c).slice(0, 3), [data[o], data[o + 1], data[o + 2]]);
          if (cr < worst) { worst = cr; worstAt = y; worstEl = e.n; }
        }
      }
    }
    console.log(`  info ${theme}: worst measured text contrast ${worst.toFixed(2)}:1 (${worstEl} at scroll ${worstAt}, ${positions.length} positions)`);
    ok(worst >= 4.5, `${theme}: all dialog text keeps at least ${worst.toFixed(2)}:1 over ${positions.length} page positions (worst: ${worstEl} at scroll ${worstAt}; needs 4.5)`);
    const base = theme === 'dark' ? 0 : 255, behind = theme === 'dark' ? 255 : 0, comp = Math.round(base * 0.6 + behind * 0.4);
    const inks = els.map((e) => e.c);
    const wc = Math.min(...inks.map((i) => contrast(parse(i).slice(0, 3), [comp, comp, comp])));
    console.log(`  info ${theme}: theoretical worst case (opposite extreme fully behind) ${wc.toFixed(2)}:1`);
    await pc.evaluate(() => scrollTo(0, 0)); await pc.evaluate(() => document.querySelector('.selected-work, #selected-work, .rail, main').scrollIntoView({ block: 'center' })); await pc.waitForTimeout(200);
    await pc.screenshot({ path: path.join(OUT, `contact-glass-${theme}-busy.png`) });
    await cc.close();
  }
  await b.close(); done();
})().catch(crash);
