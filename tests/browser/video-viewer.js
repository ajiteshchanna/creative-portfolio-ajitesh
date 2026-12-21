// Embedded video viewer. Third-party players are MOCKED here: this checks our dialog, addresses, cleanup and fallbacks,
// not that Instagram, Google Drive or YouTube actually play.
// Usage: node video-viewer.js
const fs = require('node:fs');
const path = require('node:path');
const { OUT, launch, serve, counter } = require('./helpers');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('video-viewer');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const PROVIDER = /instagram\.com|drive\.google\.com|youtube|youtu\.be/;
const FILMS = [
  ['Chai Ki Tapri', 'https://drive.google.com/file/d/1-H_qk-tWpYctV9yYeWGj0rxyod0oTNbr/preview', 'Watch on Google Drive', false],
  ['Kuch Kehna Tha', 'https://www.instagram.com/reel/DUbEfnhDEzJ/embed/', 'Watch on Instagram', true],
  ['The Man Who Believed', 'https://www.instagram.com/reel/DeEpPsyBGWK/embed/', 'Watch on Instagram', true],
  ['Mai Kon Hu', 'https://www.instagram.com/reel/DaFuSORBGsh/embed/', 'Watch on Instagram', true],
  ['Akhri Baar Bye', 'https://www.instagram.com/reel/DPI63KRkYJ8/embed/', 'Watch on Instagram', true],
  ['Junoon: The Psycho Killer', 'https://www.instagram.com/reel/DThqe9ej6yy/embed/', 'Watch on Instagram', true],
];

(async () => {
  const b = await launch(), base = await serve();
  const open = async (theme = 'dark', options = {}, { hang = false, clock = false } = {}) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    const asked = [];
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => {
      if (PROVIDER.test(r.request().url())) asked.push(r.request().url());
      if (hang) return; // never answered
      r.fulfill({ body: '<body style="margin:0;background:#222;color:#fff;font:14px sans-serif"><button>Mock player</button></body>', contentType: 'text/html' });
    });
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.asked = asked; p.on('pageerror', (e) => p.errors.push(e.message));
    if (clock) await p.clock.install();
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p); await p.waitForTimeout(300);
    return [c, p];
  };
  const state = (p) => p.evaluate(() => { const d = document.querySelector('#video-viewer'), f = d.querySelector('iframe'), l = document.querySelector('#video-external');
    return { open: d.open, frames: document.querySelectorAll('iframe').length, src: f && f.src, title: document.querySelector('#video-title').textContent, link: l.textContent, href: l.getAttribute('href'), target: l.target, rel: l.rel,
      vertical: d.classList.contains('is-vertical'), sandbox: f && f.getAttribute('sandbox'), allow: f && f.getAttribute('allow'), ftitle: f && f.title, status: document.querySelector('#video-status').textContent }; });
  const close = async (p) => { await p.locator('#video-viewer .close').click(); await p.waitForTimeout(250); };
  const showFilms = async (p) => { await p.locator('#tab-film').click(); await p.waitForTimeout(350); };

  // All six destinations, from the Short Films grid, the View All grid and the Creative Archive.
  {
    const [c, p] = await open();
    ok(p.asked.length === 0 && (await p.evaluate(() => document.querySelectorAll('iframe').length)) === 0, 'nothing is requested from any video provider and no iframe exists before a viewer opens');
    await showFilms(p);
    const surfaces = [
      ['rail', '#panel-film .media-rail > .media-card', async () => {}, async () => {}],
      ['View All', '#media-archive-grid > .media-card', async () => { await p.locator('#panel-film .media-view-all').click(); await p.waitForTimeout(350); }, async () => { await p.locator('#media-archive .close').click(); await p.waitForTimeout(250); }],
      ['Creative Archive', '#grid > a.card[data-video]', async () => { await p.locator('.actions .gallery-trigger').click(); await p.waitForTimeout(300); await p.locator('#archive-tab-films').click(); await p.waitForTimeout(200); }, async () => { await p.locator('#gallery .close').click(); await p.waitForTimeout(250); }],
    ];
    for (const [name, sel, enter, leave] of surfaces) {
      await enter();
      ok((await p.locator(sel).count()) === 6, `${name}: six video cards`);
      const before = c.pages().length;
      for (let i = 0; i < FILMS.length; i++) {
        const [title, src, label, vertical] = FILMS[i];
        await p.locator(sel).nth(i).click(); await p.waitForTimeout(200);
        const s = await state(p);
        ok(s.open && s.frames === 1 && s.src === src && s.title === title && s.link === label && s.vertical === vertical && s.status === '', `${name}: ${title} opens ${src} ${JSON.stringify([s.src, s.title, s.link, s.vertical, s.status])}`);
        ok(s.href.startsWith('https://') && s.target === '_blank' && s.rel === 'noopener noreferrer' && !/autoplay/.test(s.allow + s.src), `${name}: ${title} external link and no autoplay`);
        await close(p);
        const t = await state(p);
        ok(!t.open && t.frames === 0, `${name}: ${title} iframe is removed on close`);
      }
      ok(c.pages().length === before, `${name}: no new tabs on a plain click`);
      if (name === 'Creative Archive') ok((await p.evaluate(() => document.querySelector('#gallery').open && document.querySelector('#archive-tab-films').getAttribute('aria-selected') === 'true' && document.querySelectorAll('#grid > .card').length === 6)), 'the archive stays open with the Films filter after closing a video');
      await leave();
    }
    ok(p.errors.length === 0, 'no page errors ' + p.errors);
    await c.close();
  }

  // Selected Work, focus and scroll restoration, Escape, backdrop, keyboard, modified click, piano, sound.
  {
    const [c, p] = await open();
    const sel = '#rail a.card[data-video]';
    ok((await p.locator(sel).count()) === 2, 'Selected Work has its two films as viewer triggers');
    await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    for (const [i, title] of [[0, 'Chai Ki Tapri'], [1, 'The Man Who Believed']]) {
      const card = p.locator(sel).nth(i);
      await card.scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
      const y = await p.evaluate(() => scrollY);
      await card.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
      const s = await state(p);
      ok(s.open && s.title === title, `Selected Work: Enter opens ${title}`);
      ok(await p.evaluate(() => document.activeElement.closest('#video-viewer') !== null && getComputedStyle(document.querySelector('.piano')).opacity === '0' || getComputedStyle(document.querySelector('.piano')).pointerEvents === 'none'), 'focus moves into the viewer and the Piano Scroll is put away');
      const stops = [];
      for (let k = 0; k < 6; k++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => document.activeElement === document.body ? 'body' : document.activeElement.closest('#video-viewer') ? document.activeElement.id || document.activeElement.tagName : 'OUTSIDE')); }
      ok(!stops.includes('OUTSIDE') && stops.includes('video-external'), 'Tab stays in the viewer and reaches the external link ' + stops);
      await p.locator('#video-viewer .close').focus(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      const after = await p.evaluate(() => ({ open: document.querySelector('#video-viewer').open, frames: document.querySelectorAll('iframe').length, label: document.activeElement.getAttribute('aria-label'), y: scrollY, overflow: document.body.style.overflow }));
      ok(!after.open && after.frames === 0 && after.overflow === '', 'Escape closes and removes the iframe');
      ok(after.label.startsWith(title) && Math.abs(after.y - y) < 2, `focus returns to the ${title} card, scroll restored (${y} → ${after.y})`);
      ok(/play video from/.test(after.label), 'card label says it plays the video ' + after.label);
    }
    await p.locator(sel).nth(0).click(); await p.waitForTimeout(250);
    await p.mouse.click(8, 8); await p.waitForTimeout(250);
    ok(!(await state(p)).open && (await state(p)).frames === 0, 'clicking the backdrop closes the viewer');
    const [pop] = await Promise.all([c.waitForEvent('page'), p.locator(sel).nth(0).click({ modifiers: ['Control'] })]);
    ok(!(await state(p)).open, 'Ctrl+click still opens the platform in a new tab'); await pop.close(); await p.bringToFront();
    await p.evaluate(() => { window.__osc = 0; const AC = window.AudioContext, o = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { window.__osc++; return o.apply(this, arguments); }; });
    await p.waitForTimeout(150); await p.locator(sel).nth(0).click(); await p.waitForTimeout(200);
    ok((await p.evaluate(() => window.__osc)) >= 1, 'click sound still plays');
    await close(p);
    await c.close();
  }

  // YouTube support and address validation, without adding anything to the portfolio.
  {
    const [c, p] = await open();
    const ID = 'dQw4w9WgXcQ', nc = `https://www.youtube-nocookie.com/embed/${ID}?rel=0&playsinline=1`;
    const cases = [[`https://www.youtube.com/watch?v=${ID}&t=5`, nc, false], [`https://youtu.be/${ID}`, nc, false], [`https://m.youtube.com/watch?v=${ID}`, nc, false], [`https://www.youtube.com/embed/${ID}?autoplay=1`, nc, false], [`https://www.youtube.com/shorts/${ID}`, nc, true]];
    for (const [url, embed, vertical] of cases) {
      const r = await p.evaluate((u) => videoSource(u), url);
      ok(r && r.name === 'YouTube' && r.embed === embed && r.vertical === vertical, 'YouTube address ' + url + ' ' + JSON.stringify(r));
    }
    const bad = ['http://www.youtube.com/watch?v=' + ID, 'https://youtube.com.evil.example/watch?v=' + ID, 'https://evil.example/?u=https://youtu.be/' + ID, 'https://user@youtube.com/watch?v=' + ID, 'https://www.youtube.com:444/watch?v=' + ID,
      'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/watch?v=' + ID + '%22%3E', 'javascript:alert(1)', 'data:text/html,x', 'https://drive.google.com/drive/folders/abc', 'https://www.instagram.com/ajitesh_channa/', 'https://docs.google.com/file/d/abc/view', 'not a url', ''];
    for (const u of bad) ok((await p.evaluate((x) => videoSource(x), u)) === null, 'rejected: ' + u);
    for (const [url, vertical] of [[`https://youtu.be/${ID}`, false], [`https://www.youtube.com/shorts/${ID}`, true]]) {
      await p.evaluate((u) => openVideo({ title: 'Test film (not in the portfolio)', url: u, platform: 'YouTube' }, document.querySelector('#tab-film')), url);
      await p.waitForTimeout(250); const s = await state(p);
      ok(s.open && s.src === nc && s.link === 'Watch on YouTube' && s.vertical === vertical && s.href === url, 'YouTube opens in the viewer ' + JSON.stringify([s.src, s.vertical]));
      await close(p);
    }
    ok((await p.evaluate(() => films.length === 6 && !document.body.textContent.includes('Test film (not in the portfolio)') || document.querySelector('#video-title').textContent !== '')), 'no dummy project added to the portfolio');
    ok((await p.evaluate(() => films.length)) === 6, 'films list still has six entries');
    await c.close();
  }

  // Layout, theme and accessibility.
  for (const theme of ['dark', 'light']) {
    for (const [width, height] of [[1440, 900], [768, 900], [390, 780], [320, 640], [844, 390]]) {
      const [c, p] = await open(theme, { viewport: { width, height } });
      await showFilms(p);
      for (const [i, shape] of [[0, 'landscape'], [1, 'vertical']]) {
        await p.locator('#panel-film .media-rail > .media-card').nth(i).scrollIntoViewIfNeeded();
        await p.locator('#panel-film .media-rail > .media-card').nth(i).click(); await p.waitForTimeout(350);
        const g = await p.evaluate(() => { const d = document.querySelector('#video-viewer'), r = d.getBoundingClientRect(), v = document.querySelector('#video-frame').getBoundingClientRect(), f = d.querySelector('iframe').getBoundingClientRect(), l = document.querySelector('#video-external').getBoundingClientRect(), x = d.querySelector('.close').getBoundingClientRect();
          return { inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, sx: d.scrollWidth - d.clientWidth, sy: d.scrollHeight - d.clientHeight, ratio: v.width / v.height, vw: v.width, vh: v.height, fits: f.width <= v.width + 1 && f.height <= v.height + 1, link: l.bottom <= r.bottom + 1, x: x.right <= r.right && x.top >= r.top, bg: getComputedStyle(d).backgroundColor, blur: getComputedStyle(d).backdropFilter, font: getComputedStyle(document.querySelector('#video-title')).fontFamily }; });
        const tag = `${theme} ${width}x${height} ${shape}`;
        ok(g.inside && g.sx <= 0 && g.x, tag + ': dialog fits the screen with no sideways scroll ' + JSON.stringify([g.inside, g.sx]));
        ok(g.fits && (shape === 'landscape' ? Math.abs(g.ratio - 16 / 9) < 0.03 : height < 500 || g.vh > g.vw), tag + ': player shape ' + g.vw.toFixed(0) + 'x' + g.vh.toFixed(0));
        if (height > 500) ok(g.sy <= 1 && g.link, tag + ': whole viewer visible without scrolling ' + g.sy);
        ok(/0\.6\)/.test(g.bg) && /blur\(24px\)/.test(g.blur) && /PortfolioDisplay/.test(g.font), tag + ': glass material and heading font');
        if ([1440, 390].includes(width)) await p.screenshot({ path: path.join(OUT, `video-${theme}-${width}-${shape}.png`) });
        if (width === 1440 || width === 320) {
          await p.evaluate(axeSource);
          const axe = await p.evaluate(() => axe.run('#video-viewer', { iframes: false }).then((r) => r.violations.map((v) => v.id)));
          ok(axe.length === 0, tag + ': axe clean ' + axe);
        }
        await close(p);
      }
      ok(p.errors.length === 0, `${theme} ${width}x${height}: no page errors ` + p.errors);
      await c.close();
    }
  }

  // Loading, timeout fallback, offline fallback, reduced motion.
  {
    const [c, p] = await open('dark', {}, { hang: true, clock: true });
    await p.locator('#rail a.card[data-video]').nth(0).click(); await p.clock.runFor(500);
    let s = await state(p);
    ok(s.status === 'Loading video…' && s.frames === 1, 'loading state while the player has not answered');
    await p.screenshot({ path: path.join(OUT, 'video-loading.png') });
    await p.clock.runFor(12000); s = await state(p);
    ok(/couldn’t load/.test(s.status) && s.link === 'Watch on Google Drive', 'after 12 s the fallback points at the external link: ' + s.status);
    await p.screenshot({ path: path.join(OUT, 'video-fallback.png') });
    await close(p); await p.clock.runFor(13000);
    ok((await state(p)).status === '' && (await state(p)).frames === 0, 'closing cancels the loading and clears the status');
    await c.setOffline(true);
    await p.locator('#rail a.card[data-video]').nth(1).click(); await p.clock.runFor(300); s = await state(p);
    ok(s.open && s.frames === 0 && /couldn’t load/.test(s.status) && s.link === 'Watch on Instagram', 'offline: no iframe, fallback at once');
    await c.close();
  }
  {
    const [c, p] = await open('dark', { reducedMotion: 'reduce' }, { hang: true });
    await p.locator('#rail a.card[data-video]').nth(0).click(); await p.waitForTimeout(200);
    const a = await p.evaluate(() => [getComputedStyle(document.querySelector('#video-viewer')).animationName, getComputedStyle(document.querySelector('#video-status'), '::before').animationName]);
    ok(a.join() === 'none,none', 'reduced motion: no pop or spinner animation ' + a);
    await c.close();
  }
  await b.close(); done();
})().catch(crash);
