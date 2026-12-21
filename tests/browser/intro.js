// Opening animation: timeline, themes, once per session, skip, reduced motion, fail-safe, loading, accessibility and responsiveness.
// Usage: node intro.js
const { OUT, launch, serve, counter } = require('./helpers');
const axeSource = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('intro');

const lit = (p) => p.evaluate(() => document.documentElement.classList.contains('intro-on'));
const shown = (p) => p.evaluate(() => getComputedStyle(document.querySelector('#intro')).display !== 'none' && getComputedStyle(document.querySelector('#intro')).visibility !== 'hidden');
// Holds every animation at one moment of the sequence, so a slow machine cannot blur the readings.
const at = (p, ms) => p.evaluate((t) => { document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, ms);
const look = (p) => p.evaluate(() => {
  const o = (s) => +getComputedStyle(document.querySelector(s)).opacity, root = document.querySelector('#intro');
  return { overlay: o('#intro'), line: o('#intro b'), logo: o('#intro i'), name: o('#intro strong'), tag: o('#intro em'), visible: getComputedStyle(root).visibility };
});

(async () => {
  const b = await launch({ intro: true }), base = await serve();
  const open = async (options = {}, theme = 'dark', setup) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => { if (!sessionStorage.getItem('ac-theme-set')) localStorage.setItem('ac-theme', t); }, theme);
    if (setup) await c.addInitScript(setup);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    return [c, p];
  };

  // Timeline, held at set moments (the script's timer is disabled so a slow machine cannot end it early).
  const noTimer = () => { const st = window.setTimeout; window.setTimeout = function (f, ms, ...a) { return ms >= 2500 ? 0 : st.call(this, f, ms, ...a); }; };
  for (const theme of ['dark', 'light']) {
    const [c, p] = await open({}, theme, noTimer); await p.goto(base, { waitUntil: 'commit' });
    await p.waitForSelector('#intro strong', { state: 'attached' });
    ok(await lit(p), theme + ': plays on the first visit');
    const style = await p.evaluate(() => { const css = (s) => getComputedStyle(document.querySelector(s)); return { bg: css('#intro').backgroundColor, logo: css('#intro i').backgroundColor, line: css('#intro b').backgroundColor, font: css('#intro strong').fontFamily,
      mask: css('#intro i').webkitMaskImage || css('#intro i').maskImage, text: [...document.querySelectorAll('#intro > *')].map((e) => e.textContent), lineH: css('#intro b').height, aria: document.querySelector('#intro').getAttribute('aria-hidden') }; });
    ok(style.bg === (theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)'), `${theme}: pure ${theme === 'dark' ? 'black' : 'white'} background ${style.bg}`);
    ok(style.logo === (theme === 'dark' ? 'rgb(243, 243, 243)' : 'rgb(34, 36, 32)'), `${theme}: logo takes the theme ink ${style.logo}`);
    ok(style.line === 'rgb(200, 166, 106)' && style.lineH === '1px', `${theme}: thin champagne-gold line ${style.line} ${style.lineH}`);
    ok(/intro-logo\.webp/.test(style.mask) && /PortfolioDisplay/.test(style.font) && style.text.join('|') === '||AJITESH CHANNA|Frames and words.' && style.aria === 'true', `${theme}: logo mask, angular font, text, aria-hidden`);
    const readings = {};
    for (const t of [150, 350, 800, 1500, 1700, 2000, 2200, 2395]) { await at(p, t); readings[t] = await look(p); }
    const r = readings;
    ok(r[150].line > 0 && r[150].line < 1 && r[150].logo === 0 && r[150].name === 0, theme + ': 0-0.5s the line expands alone ' + JSON.stringify(r[150]));
    ok(r[350].line > r[150].line && r[350].logo === 0, theme + ': the line keeps growing');
    ok(r[800].line === 1 && r[800].logo > 0 && r[800].logo < 1 && r[800].name === 0, theme + ': 0.5-1.2s the logo reveals ' + JSON.stringify(r[800]));
    ok(r[1500].logo === 1 && r[1500].name > 0 && r[1500].name < 1 && r[1500].tag > 0 && r[1500].tag <= r[1500].name, theme + ': 1.2-1.7s name, then tagline ' + JSON.stringify(r[1500]));
    ok(r[1700].name === 1 && r[1700].tag === 1 && r[1700].logo === 1 && r[1700].overlay === 1, theme + ': complete by 1.7s ' + JSON.stringify(r[1700]));
    ok(r[2000].overlay === 1 && r[2000].name === 1 && r[2000].logo === 1, theme + ': 1.7-2.0s holds the whole composition ' + JSON.stringify(r[2000]));
    ok(r[2200].overlay > 0 && r[2200].overlay < 1 && r[2395].overlay < 0.05, theme + ': 2.0-2.4s fades into the page ' + [r[2200].overlay, r[2395].overlay]);
    await p.screenshot({ path: `${OUT}/intro-desktop-${theme}-end.png` }).catch(() => {});
    await at(p, 1900); await p.screenshot({ path: `${OUT}/intro-desktop-${theme}.png` });
    await at(p, 800); await p.screenshot({ path: `${OUT}/intro-desktop-${theme}-logo.png` });
    ok(!p.errors.length, theme + ': no page errors ' + p.errors); await c.close();
  }

  // Real time: ends within the limit, never delays the page, silent, and once per session.
  {
    const [c, p] = await open({}, 'dark'); const t0 = Date.now(); await p.goto(base, { waitUntil: 'commit' });
    await p.waitForSelector('#intro strong', { state: 'attached' });
    const early = await p.evaluate(() => ({ shown: getComputedStyle(document.querySelector('#intro')).display !== 'none', built: !!document.querySelector('.status'), booted: !!document.querySelector('#piano .pk') }));
    ok(early.shown, 'overlay is up from the first paint');
    const audio = []; p.on('request', (r) => /\.(mp3|wav|ogg|m4a)(\?|$)/.test(r.url()) && audio.push(r.url()));
    await p.waitForFunction(() => !document.documentElement.classList.contains('intro-on'), null, { timeout: 4000 });
    const took = Date.now() - t0;
    ok(took >= 2100 && took <= 3300, 'overlay is gone after about 2.4s (' + took + 'ms incl. start-up)');
    const timing = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return { load: n.loadEventEnd, dcl: n.domContentLoadedEventEnd, ready: !!document.querySelector('#piano .pk'), piano: document.documentElement.classList.contains('piano-on') }; });
    ok(timing.load > 0 && timing.load < 2300 && timing.piano, `the page loaded underneath, not after (load at ${Math.round(timing.load)}ms)`);
    ok(await p.evaluate(() => sessionStorage.getItem('ac-intro') === '1') && !audio.length, 'remembered for the session, no audio requested');
    const cleared = await p.evaluate(() => { const r = document.querySelector('#theme-dark, #dark').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !e.closest('#intro'); });
    ok(cleared, 'nothing is left covering the page');
    await p.reload({ waitUntil: 'networkidle' }); ok(!(await lit(p)) && !(await shown(p)), 'a reload in the same session does not replay it');
    await p.evaluate(() => sessionStorage.clear()); await p.reload({ waitUntil: 'commit' }); await p.waitForSelector('#intro strong', { state: 'attached' });
    ok(await lit(p), 'a new session plays it again'); await c.close();
  }

  // Skipping: pointer, key, wheel, touch.
  for (const [how, options] of [['click', {}], ['key', {}], ['wheel', {}], ['touch', { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }]]) {
    const [c, p] = await open(options, 'dark'); await p.goto(base, { waitUntil: 'commit' }); await p.waitForSelector('#intro strong', { state: 'attached' }); await p.waitForTimeout(250);
    ok(await shown(p), how + ': still playing before the skip');
    const t = Date.now();
    if (how === 'click') await p.mouse.click(300, 300); else if (how === 'key') await p.keyboard.press('Space'); else if (how === 'wheel') { await p.mouse.move(400, 400); await p.mouse.wheel(0, 120); } else await p.touchscreen.tap(190, 400);
    ok(await p.waitForFunction(() => getComputedStyle(document.querySelector('#intro')).display === 'none', null, { timeout: 1000 }).then(() => true, () => false), how + ': skips at once (' + (Date.now() - t) + 'ms)');
    ok(!(await lit(p)), how + ': the class is cleared'); await c.close();
  }

  // Reduced motion, no script, and a failing script.
  {
    const [c, p] = await open({ reducedMotion: 'reduce' }, 'dark'); await p.goto(base, { waitUntil: 'networkidle' });
    ok(!(await lit(p)) && !(await shown(p)) && (await p.evaluate(() => sessionStorage.getItem('ac-intro'))) === null, 'reduced motion: never plays, not recorded'); await c.close();
    const c2 = await b.newContext({ javaScriptEnabled: false }); const q = await c2.newPage(); await q.goto(base, { waitUntil: 'load' });
    ok(await q.evaluate(() => getComputedStyle(document.querySelector('#intro')).display === 'none'), 'no JavaScript: the overlay stays hidden'); await c2.close();
    // The script's own timer and listeners are dead: the CSS alone must clear the overlay.
    const [c3, p3] = await open({}, 'dark', () => { const st = window.setTimeout; window.setTimeout = function (f, ms, ...a) { return ms >= 2500 ? 0 : st.call(this, f, ms, ...a); }; });
    await p3.goto(base, { waitUntil: 'commit' }); await p3.waitForSelector('#intro strong', { state: 'attached' });
    ok(await lit(p3), 'fail-safe: overlay is up with the script timer disabled');
    ok(await p3.waitForFunction(() => getComputedStyle(document.querySelector('#intro')).visibility === 'hidden', null, { timeout: 4000 }).then(() => true, () => false), 'fail-safe: CSS hides it by itself');
    ok(await p3.evaluate(() => { const r = document.querySelector('#dark').getBoundingClientRect(); return !document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('#intro'); }), 'fail-safe: the page is clickable');
    await c3.close();
  }

  // Responsiveness (held at the moment everything is visible) and accessibility.
  for (const [name, options] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['tablet', { viewport: { width: 768, height: 1024 } }],
    ['mobile', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }], ['narrow', { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true }]]) {
    for (const theme of ['light', 'dark']) {
      const [c, p] = await open(options, theme, noTimer); await p.goto(base, { waitUntil: 'commit' }); await p.waitForSelector('#intro strong', { state: 'attached' }); await at(p, 1900);
      const m = await p.evaluate(() => { const box = (s) => document.querySelector(s).getBoundingClientRect(), w = innerWidth, parts = ['#intro i', '#intro b', '#intro strong', '#intro em'].map(box);
        return { inside: parts.every((r) => r.left >= 8 && r.right <= w - 8), centred: parts.every((r) => Math.abs(r.left + r.width / 2 - w / 2) < 2), order: parts.every((r, i) => !i || r.top >= parts[i - 1].bottom - 0.5),
          height: box('#intro').height <= innerHeight + 1, overflow: document.documentElement.scrollWidth - w, logoW: parts[0].width, nameW: parts[2].width, focusable: document.querySelector('#intro').querySelectorAll('a,button,input,[tabindex]').length }; });
      ok(m.inside && m.centred && m.order && m.height && m.overflow <= 0 && m.focusable === 0, `${name} ${theme}: fits, centred, stacked, no overflow ` + JSON.stringify(m));
      if (['mobile', 'desktop'].includes(name) && theme === 'dark' || name === 'mobile') await p.screenshot({ path: `${OUT}/intro-${name}-${theme}.png` });
      await c.close();
    }
  }
  {
    const [c, p] = await open({}, 'dark'); await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForFunction(() => !document.documentElement.classList.contains('intro-on'), null, { timeout: 4000 });
    await p.addScriptTag({ content: axeSource });
    const found = await p.evaluate(() => axe.run(document, { resultTypes: ['violations'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3))));
    ok(!found.length, 'axe after the intro: ' + found); ok(!p.errors.length, 'no page errors ' + p.errors);
    await p.keyboard.press('Tab'); ok(await p.evaluate(() => !document.activeElement.closest('#intro')), 'keyboard focus never lands in the overlay'); await c.close();
  }
  await b.close(); done();
})().catch(crash);
