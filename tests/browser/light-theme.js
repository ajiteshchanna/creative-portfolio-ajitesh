// Light theme: pure white page, pure black text, black primary buttons, contrast, responsiveness, and nothing else changed
// (dark mode and every box in both themes match the previous version). Usage: node light-theme.js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { OUT, root, launch, serve, counter } = require('./helpers');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('light-theme');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

// A copy of dist/ with the previous page, to compare against.
const previous = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prev-dist-'));
  fs.cpSync(path.join(root, 'dist'), dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), execFileSync('git', ['show', 'main:dist/index.html'], { cwd: root, maxBuffer: 1 << 26 }));
  return dir;
};

// Every visible text-bearing element: effective colour, and what it sits on.
const readText = () => {
  const out = [], rgb = (c) => c.match(/[\d.]+/g).map(Number), lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const e = n.parentElement; if (!e || seen.has(e) || !n.textContent.trim() || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(e.tagName)) continue; seen.add(e);
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    let hidden = false, fade = 1; for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden') hidden = true; fade *= +s.opacity; }
    if (hidden) continue;
    const s = getComputedStyle(e), c = rgb(s.color); let bg = null, image = false;
    for (let a = e; a; a = a.parentElement) { const b = getComputedStyle(a); if (b.backgroundImage !== 'none' && !/^linear-gradient\(\s*(rgb|#)/.test(b.backgroundImage)) image = true; const x = rgb(b.backgroundColor); if (x.length < 4 || x[3] > 0.99) { bg = x; break; } if (x[3] > 0) { image = image; } }
    const L1 = lum(c), L2 = bg ? lum(bg) : 1;
    out.push({ el: (e.id ? '#' + e.id : '') + '.' + String(e.className || e.tagName).split(' ')[0] + ' "' + n.textContent.trim().slice(0, 24) + '"', color: s.color, alpha: c[3] ?? 1, fade, ratio: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), bg: bg && bg.join(','), image,
      inDialog: !!e.closest('dialog'), inArt: !!e.closest('.art, .article-cover, .film-play, .media-card .art'), disabled: !!e.closest('button:disabled,[aria-disabled=true]') });
  }
  return out;
};

// A fingerprint of every element's box and typography (not colour): proves layout, fonts and spacing are untouched.
const layoutPrint = () => [...document.querySelectorAll('body *')].map((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  return [e.tagName, Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10, s.fontFamily, s.fontSize, s.fontWeight, s.letterSpacing, s.lineHeight, s.margin, s.padding].join('|'); });
// Every colour-bearing property of every element in a theme.
const colourPrint = () => [...document.querySelectorAll('body *')].map((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.borderTopColor, s.borderBottomColor, s.outlineColor, s.fill, s.stroke, s.boxShadow, s.opacity, s.cursor.slice(-12)].join('|'); });

(async () => {
  const b = await launch(), cur = await serve(), old = await serve(previous());
  const open = async (url, theme, options = {}) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(url, { waitUntil: 'networkidle' }); await frame(p);
    // Settle reveal animations and the availability pulse at their start so two loads compare equal.
    await p.evaluate(() => { document.querySelectorAll('.reveal').forEach((e) => e.classList.add('visible')); document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }); });
    await p.waitForTimeout(700); await p.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (e) { /* infinite */ } }));
    return [c, p];
  };
  const dom = (p, sel) => p.evaluate((q) => document.querySelector(q).click(), sel);
  const modals = {
    page: async () => {}, contact: async (p) => { await dom(p, '.actions .contact-trigger'); }, gallery: async (p) => { await dom(p, '.controls .gallery-trigger'); },
    archive: async (p) => { await dom(p, '#tab-film'); await dom(p, '#panel-film .media-view-all'); },
    'poem reader': async (p) => { await dom(p, '#tab-writing'); await dom(p, '#writing-tab-poetry'); await dom(p, '#writing-poetry .media-card'); },
  };
  const tidy = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); };

  // Colours and contrast, page and every modal.
  {
    const [c, p] = await open(cur, 'light');
    const css = await p.evaluate(() => { const g = (e) => getComputedStyle(e); return { body: g(document.body).backgroundColor, html: g(document.documentElement).backgroundColor, scheme: g(document.documentElement).colorScheme, panel: g(document.querySelector('dialog')).backgroundColor,
      primary: [...document.querySelectorAll('.primary')].map((e) => [g(e).backgroundColor, g(e).color]), border: g(document.querySelector('.footer')).borderTopColor, dot: getComputedStyle(document.querySelector('.status'), '::before').backgroundColor,
      mark: getComputedStyle(document.querySelector('.mark'), '::after').backgroundColor, piano: g(document.querySelector('#piano')).getPropertyValue('--pk-gold').trim(), nib: g(document.documentElement).getPropertyValue('--nib-fill').trim(),
      vars: ['--bg', '--ink', '--muted', '--accent'].map((v) => g(document.documentElement).getPropertyValue(v).trim()) }; });
    ok(css.body === 'rgb(255, 255, 255)' && css.panel === 'rgb(255, 255, 255)' && css.vars[0] === '#ffffff', 'page and dialogs are exactly #FFFFFF: ' + [css.body, css.panel]);
    ok(css.vars[1] === '#000000' && css.vars[2] === '#000000', 'ink and muted variables are #000000 ' + css.vars);
    ok(css.primary.length >= 1 && css.primary.every(([bg, fg]) => bg === 'rgb(0, 0, 0)' && fg === 'rgb(255, 255, 255)'), 'primary buttons are black with white labels ' + JSON.stringify(css.primary));
    ok(css.border !== 'rgba(0, 0, 0, 0)' && css.border !== 'rgb(255, 255, 255)', 'subtle borders are kept ' + css.border);
    ok(css.dot === 'rgb(34, 197, 94)' && css.mark === 'rgb(139, 157, 131)' && css.piano === '#c8a66a' && css.nib === '#1d1f1c', 'green availability dot, photo status dot, gold marker and cursor unchanged');
    for (const [name, open_] of Object.entries(modals)) {
      await open_(p); await p.waitForTimeout(name === 'page' ? 100 : 600);
      const rows = await p.evaluate(readText), bad = [];
      for (const r of rows) {
        const exempt = r.inArt || r.disabled || (r.image && !r.inDialog);
        if (exempt) continue;
        const onBlack = r.bg === '0,0,0' || r.bg === '0,0,0,1';
        const want = onBlack ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)';
        if (r.color !== want || r.fade < 0.99 || r.ratio < 7) bad.push(`${r.el} ${r.color} fade ${r.fade.toFixed(2)} ratio ${r.ratio.toFixed(1)} on ${r.bg}`);
      }
      ok(rows.length > 8 && !bad.length, `${name}: ${rows.length} text elements pure black (or white on black), full opacity, contrast at least 7:1 ${bad.slice(0, 6).join(' ; ')}`);
      if (name !== 'page') await tidy(p);
    }
    // Form placeholders and success/failure messages.
    await dom(p, '.actions .contact-trigger'); await p.waitForTimeout(400);
    const ph = await p.evaluate(() => [...document.querySelectorAll('#contact input, #contact textarea')].map((e) => getComputedStyle(e, '::placeholder').color + '|' + getComputedStyle(e).color));
    ok(ph.length >= 3 && ph.every((x) => x.split('|')[1] === 'rgb(0, 0, 0)'), 'contact form typed text is black ' + ph.join(' / '));
    await tidy(p);
    await p.addScriptTag({ content: axeSource });
    const found = await p.evaluate(() => axe.run(document, { runOnly: ['color-contrast'], resultTypes: ['violations'] }).then((r) => r.violations.map((v) => v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message || '')).slice(0, 4))));
    ok(!found.length, 'axe colour-contrast: ' + JSON.stringify(found));
    ok(!p.errors.length, 'no page errors ' + p.errors); await c.close();
  }

  // Nothing else changed: boxes and typography are identical in both themes; dark mode is identical in every colour.
  for (const [name, options] of [['desktop', {}], ['mobile', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]]) {
    const prints = {};
    for (const [label, url] of [['old', old], ['new', cur]]) for (const theme of ['light', 'dark']) {
      const [c, p] = await open(url, theme, options); prints[label + theme] = { layout: await p.evaluate(layoutPrint), colour: await p.evaluate(colourPrint), overflow: await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) };
      if (label === 'new' && theme === 'light') await p.screenshot({ path: `${OUT}/light-${name}.png` });
      await c.close();
    }
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    const diff = (a, b) => a.map((x, i) => (x === b[i] ? null : i)).filter((i) => i !== null).length;
    ok(same(prints.oldlight.layout, prints.newlight.layout) && same(prints.olddark.layout, prints.newdark.layout), `${name}: layout, fonts, sizes and spacing are identical in both themes (${diff(prints.oldlight.layout, prints.newlight.layout)} differences)`);
    ok(same(prints.olddark.colour, prints.newdark.colour), `${name}: dark mode is identical in every colour (${diff(prints.olddark.colour, prints.newdark.colour)} differences)`);
    ok(diff(prints.oldlight.colour, prints.newlight.colour) > 50, `${name}: light mode colours did change`);
    ok(prints.newlight.overflow <= 0 && prints.newdark.overflow <= 0, `${name}: no horizontal overflow`);
  }
  // Responsiveness of the light theme.
  for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
    const [c, p] = await open(cur, 'light', { viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800 });
    const rows = await p.evaluate(readText), bad = rows.filter((r) => !(r.inArt || r.disabled || r.image) && ((r.bg === '0,0,0' || r.bg === '0,0,0,1') ? r.color !== 'rgb(255, 255, 255)' : r.color !== 'rgb(0, 0, 0)'));
    ok(!bad.length && (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0 && (await p.evaluate(() => getComputedStyle(document.body).backgroundColor)) === 'rgb(255, 255, 255)', `${w}px: black on white, no overflow ${bad.slice(0, 3).map((r) => r.el + ' ' + r.color)}`); await c.close();
  }
  await b.close(); done();
})().catch(crash);
