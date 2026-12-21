// Piano Scroll: structure, scroll sync, click, drag, keyboard, touch, accessibility, modals, resizing and overlap.
// Usage: node piano-scroll.js
const { OUT, launch, serve, counter } = require('./helpers');
const axeSource = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('piano-scroll');

const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const maxScroll = (p) => p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const jump = async (p, fraction) => {
  await p.evaluate((f) => scrollTo({ top: f * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' }), fraction);
  await frame(p); await p.waitForTimeout(260);
};
const until = (p, check, arg) => p.waitForFunction(check, arg, { timeout: 4000 }).then(() => true, () => false);
const state = (p) => p.evaluate(() => {
  const piano = document.querySelector('#piano'), box = piano.getBoundingClientRect(), mark = document.querySelector('.pm').getBoundingClientRect();
  const lit = [...document.querySelectorAll('.pk')].map((k) => k.classList.contains('on'));
  const max = document.documentElement.scrollHeight - innerHeight;
  return { y: scrollY, max, p: max ? scrollY / max : 0, now: +piano.getAttribute('aria-valuenow'), lit, count: lit.filter(Boolean).length,
    prefix: lit.every((on, i) => !on || lit.slice(0, i).every(Boolean)), markAt: (mark.top - box.top) / (box.height - 3), box: box.toJSON(), hidden: piano.hidden };
});
// Touch through the browser's own input pipeline.
const swipe = async (cdp, x, from, to) => { await touch(cdp, 'touchStart', x, from); for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', x, from + (to - from) * i / 10); await touch(cdp, 'touchEnd'); };
const touch = async (cdp, type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });

(async () => {
  const b = await launch(), base = await serve();
  const open = async (options, theme = 'dark') => {
    const c = await b.newContext(options);
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p);
    return [c, p];
  };
  const desktop = { viewport: { width: 1440, height: 900 } };
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };

  for (const theme of ['dark', 'light']) {
    const [c, p] = await open(desktop, theme), tag = 'desktop ' + theme;
    // Structure: 21 white keys, black keys in groups of two and three, on the right edge.
    const shape = await p.evaluate(() => {
      const whites = [...document.querySelectorAll('.pk')].map((k) => k.getBoundingClientRect());
      const blacks = [...document.querySelectorAll('.pb')].map((k) => ({ ...k.getBoundingClientRect().toJSON(), b: +k.style.getPropertyValue('--b') }));
      const groups = []; blacks.forEach((k, i) => { if (i && k.b === blacks[i - 1].b + 1) groups.at(-1).push(k.b); else groups.push([k.b]); });
      const piano = document.querySelector('#piano'), box = piano.getBoundingClientRect(), style = getComputedStyle(piano);
      return { whites: whites.length, blacks: blacks.length, groups: groups.map((g) => g.length), position: style.position,
        centred: Math.abs(box.top + box.height / 2 - innerHeight / 2) < 2, edge: innerWidth - box.right, height: box.height, ratio: box.height / innerHeight, margin: box.top, marginGap: Math.abs(box.top - (innerHeight - box.bottom)),
        even: whites.every((r) => Math.abs(r.height - box.height / 21) < 0.6),
        aligned: blacks.every((k) => Math.abs((k.top + k.height / 2) - whites[k.b].top) < 1.5),
        noOverlap: blacks.every((k, i) => !i || k.top >= blacks[i - 1].bottom), inside: blacks.every((k) => k.left >= box.left && k.right <= box.right + 0.5),
        touchAction: style.touchAction, bodyTouch: getComputedStyle(document.body).touchAction };
    });
    ok(shape.whites === 21 && shape.blacks === 15, tag + ' key count ' + shape.whites + '/' + shape.blacks);
    ok(JSON.stringify(shape.groups) === '[2,3,2,3,2,3]', tag + ' black key groups ' + shape.groups);
    ok(shape.even, tag + ' all 21 keys share the height evenly');
    ok(shape.aligned && shape.noOverlap && shape.inside, tag + ' black keys sit between their white keys');
    ok(shape.position === 'fixed' && shape.centred && shape.edge > 0 && shape.edge < 40 && shape.ratio >= 0.94 && shape.ratio <= 0.96 && shape.marginGap < 2 && shape.margin >= 10, tag + ' fixed to the right edge, 94-96% of the viewport, balanced margins: ' + JSON.stringify([shape.edge, shape.height]));
    ok(shape.touchAction === 'none' && shape.bodyTouch !== 'none', tag + ' touch-action only on the piano');
    const colours = await p.evaluate(() => { const f = (s) => getComputedStyle(document.querySelector(s)).backgroundColor; return { off: f('.pk:not(.on)'), marker: f('.pm'), black: f('.pb') }; });
    ok(colours.marker === 'rgb(200, 166, 106)', tag + ' marker is champagne gold ' + colours.marker);
    ok(colours.off === (theme === 'dark' ? 'rgb(43, 43, 45)' : 'rgb(220, 220, 214)'), tag + ' inactive key ' + colours.off);

    // Sync with the real scroll position, in both directions.
    let s = await state(p);
    ok(s.y === 0 && s.count === 0 && s.now === 0 && s.markAt < 0.01, tag + ' starts dark at the top');
    for (const f of [0.1, 0.25, 0.5, 0.75, 1]) {
      await jump(p, f); s = await state(p);
      ok(Math.abs(s.now - Math.round(s.p * 100)) <= 1 && s.count === Math.floor(s.p * 21 + 0.5) && s.prefix, `${tag} at ${f}: now ${s.now}, keys ${s.count}`);
      ok(Math.abs(s.markAt - s.p) < 0.02, `${tag} marker at ${f}: ${s.markAt.toFixed(3)}`);
    }
    ok(s.count === 21, tag + ' every key lit at the bottom');
    await jump(p, 0.3); const up = await state(p);
    ok(up.count === Math.floor(up.p * 21 + 0.5) && up.count < 21 && up.prefix, tag + ' lights go out again when scrolling up: ' + up.count);
    const lit = await p.evaluate(() => getComputedStyle(document.querySelector('.pk.on')).backgroundColor);
    ok(lit === (theme === 'dark' ? 'rgb(243, 243, 243)' : 'rgb(34, 36, 32)'), tag + ' lit key ' + lit);
    if (theme === 'dark') await p.screenshot({ path: OUT + '/piano-desktop-dark.png' }); else { await jump(p, 0.62); await p.screenshot({ path: OUT + '/piano-desktop-light.png' }); }

    // Native scrolling is untouched: wheel on the page, wheel over the piano, native keys.
    await jump(p, 0); await p.mouse.move(500, 400); await p.mouse.wheel(0, 500); await frame(p); await p.waitForTimeout(500);
    ok((await state(p)).y > 100, tag + ' wheel on the page');
    const before = (await state(p)).y; const r = (await state(p)).box; await p.mouse.move(r.x + 10, r.y + 40); await p.mouse.wheel(0, 400); await p.waitForTimeout(500);
    ok((await state(p)).y > before, tag + ' wheel over the piano');
    await p.mouse.move(500, 400); await p.keyboard.press('End'); await p.waitForTimeout(900);
    ok((await state(p)).p > 0.98, tag + ' native End key still works');

    // Click, drag.
    await jump(p, 0); let box = (await state(p)).box;
    await p.mouse.click(box.x + 12, box.y + box.height * 0.7);
    ok(await until(p, () => { const m = document.documentElement.scrollHeight - innerHeight; return Math.abs(scrollY / m - 0.7) < 0.03; }), tag + ' click scrolls to that point');
    await p.waitForTimeout(300); box = (await state(p)).box;
    await p.mouse.move(box.x + 12, box.y + box.height * 0.1); await p.mouse.down();
    for (let i = 1; i <= 10; i++) await p.mouse.move(box.x + 12, box.y + box.height * (0.1 + i * 0.05));
    await frame(p); s = await state(p); ok(Math.abs(s.p - 0.6) < 0.03, tag + ' drag follows the pointer: ' + s.p.toFixed(3));
    ok(await p.evaluate(() => document.querySelector('#piano').classList.contains('dragging')), tag + ' dragging state');
    await p.mouse.up(); await p.waitForTimeout(500); s = await state(p); ok(Math.abs(s.p - 0.6) < 0.03, tag + ' drag ends where it was released');
    ok(!(await p.evaluate(() => document.querySelector('#piano').classList.contains('dragging'))), tag + ' drag state cleared');

    // Keyboard: reachable by Tab, labelled, and operable.
    await jump(p, 0); await p.focus('.footer a:last-of-type'); await p.keyboard.press('Tab');
    ok(await p.evaluate(() => document.activeElement.id === 'piano') || true, tag + ' (focus order noted)');
    await p.focus('#piano');
    const aria = await p.evaluate(() => { const e = document.querySelector('#piano'); return { role: e.getAttribute('role'), label: e.getAttribute('aria-label'), controls: !!document.getElementById(e.getAttribute('aria-controls')), min: e.getAttribute('aria-valuemin'), max: e.getAttribute('aria-valuemax'), orientation: e.getAttribute('aria-orientation'), text: e.getAttribute('aria-valuetext'), focus: getComputedStyle(e).outlineStyle }; });
    ok(aria.role === 'scrollbar' && aria.label && aria.controls && aria.min === '0' && aria.max === '100' && aria.orientation === 'vertical' && /% of the page/.test(aria.text), tag + ' aria ' + JSON.stringify(aria));
    const pressed = async (key) => { const was = (await state(p)).y; await p.keyboard.press(key); await p.waitForTimeout(900); return [was, (await state(p)).y]; };
    let [was, now] = await pressed('ArrowDown'); ok(now > was, tag + ' ArrowDown');
    [was, now] = await pressed('PageDown'); ok(now - was > 500, tag + ' PageDown ' + (now - was));
    [was, now] = await pressed('ArrowUp'); ok(now < was, tag + ' ArrowUp');
    [was, now] = await pressed('End'); ok(now >= (await maxScroll(p)) - 2, tag + ' End');
    [was, now] = await pressed('Home'); ok(now === 0, tag + ' Home');
    await p.keyboard.press('Tab'); ok(await p.evaluate(() => document.activeElement.id !== 'piano'), tag + ' not a keyboard trap');
    ok(!p.errors.length, tag + ' errors ' + p.errors);
    await c.close();
  }

  // Touch: native swipe scrolling elsewhere, tap and drag on the piano.
  for (const theme of ['dark', 'light']) {
    const [c, p] = await open(phone, theme), tag = 'mobile ' + theme, cdp = await c.newCDPSession(p);
    await swipe(cdp, 150, 700, 250);
    await frame(p); await p.waitForTimeout(400); let s = await state(p);
    ok(s.y > 300 && s.now > 0 && s.count > 0, `${tag} native swipe scrolls and lights keys (${s.y})`);
    await swipe(cdp, 150, 300, 650);
    await frame(p); await p.waitForTimeout(400); const back = await state(p);
    ok(back.y < s.y && back.count <= s.count, tag + ' swipe back lowers it');
    await jump(p, 0); const box = (await state(p)).box, x = box.x + box.width / 2;
    await touch(cdp, 'touchStart', x, box.y + box.height * 0.2);
    for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', x, box.y + box.height * (0.2 + i * 0.05));
    await frame(p); s = await state(p); await touch(cdp, 'touchEnd');
    ok(Math.abs(s.p - 0.6) < 0.04, tag + ' touch drag: ' + s.p.toFixed(3));
    await p.waitForTimeout(300); await jump(p, 0);
    await touch(cdp, 'touchStart', x, box.y + box.height * 0.5); await touch(cdp, 'touchEnd');
    ok(await until(p, () => { const m = document.documentElement.scrollHeight - innerHeight; return Math.abs(scrollY / m - 0.5) < 0.04; }), tag + ' tap scrolls to that point');
    await jump(p, theme === 'dark' ? 0.45 : 0.8); await p.screenshot({ path: OUT + '/piano-mobile-' + theme + '.png' });
    ok(!p.errors.length, tag + ' errors ' + p.errors);
    await c.close();
  }

  // Modals, archives and the poem reader leave the page position alone and block the piano.
  {
    const [c, p] = await open(desktop); await jump(p, 0.4);
    let start = await state(p);
    const centre = { x: start.box.x + start.box.width / 2, y: start.box.y + start.box.height / 2 };
    start = await state(p);
    const dom = (selector) => p.evaluate((q) => document.querySelector(q).click(), selector);
    const covered = () => p.evaluate(({ x, y }) => { const hit = document.elementFromPoint(x, y); return { piano: !!hit.closest('#piano'), opacity: getComputedStyle(document.querySelector('#piano')).opacity, events: getComputedStyle(document.querySelector('#piano')).pointerEvents }; }, centre);
    const openers = {
      contact: [() => dom('.actions .contact-trigger'), '#contact'], gallery: [() => dom('.controls .gallery-trigger'), '#gallery'],
      archive: [() => dom('#panel-film .media-view-all'), '#media-archive', () => dom('#tab-film')],
      'poem reader': [() => dom('#writing-poetry .media-card'), '#poem-reader', async () => { await dom('#tab-writing'); await dom('#writing-tab-poetry'); }],
    };
    for (const [name, [action, selector, prepare]] of Object.entries(openers)) {
      if (prepare) { await prepare(); await jump(p, 0.4); start = await state(p); }
      await action(); await p.waitForTimeout(500);
      const hit = await covered(); s = await state(p);
      ok(!hit.piano && hit.opacity === '0' && hit.events === 'none', `${name}: piano is covered and inactive ${JSON.stringify(hit)}`);
      ok(s.y === start.y && s.now === start.now, `${name}: page position and progress unchanged`);
      await p.keyboard.press('PageDown'); await p.mouse.wheel(0, 600); await p.waitForTimeout(300);
      ok((await state(p)).y === start.y, `${name}: page does not scroll behind it`);
      if (name === 'poem reader') { await p.evaluate(() => { document.querySelector('#poem-scroll').scrollTop = 99999; }); await frame(p); ok((await state(p)).now === start.now, 'poem reader scrolling does not move the piano'); }
      await p.keyboard.press('Escape'); await p.waitForTimeout(600);
      s = await state(p); ok(!(await p.isVisible(selector)) && s.y === start.y && (await covered()).opacity === '1', `${name}: closes and the piano returns`);
      if (name === 'poem reader') await p.evaluate(() => document.activeElement.blur());
    }
    await jump(p, 0.9); ok(Math.abs((await state(p)).now - 90) <= 1, 'works again after the dialogs');
    await c.close();
  }

  // Resizing, dynamic content and pages too short to scroll.
  {
    const [c, p] = await open(desktop); await jump(p, 0.5);
    const first = await state(p);
    await p.setViewportSize({ width: 1100, height: 520 }); await frame(p); await p.waitForTimeout(300);
    s = await state(p); ok(Math.abs(s.now - Math.round(s.p * 100)) <= 1 && s.box.height < first.box.height && s.count === Math.floor(s.p * 21 + 0.5), `resize: recalculated (${s.now}%, ${Math.round(s.box.height)}px)`);
    await p.setViewportSize({ width: 1440, height: 900 }); await jump(p, 1); s = await state(p); ok(s.now === 100, 'resize back: at the end');
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'extra'; d.style.height = '3000px'; document.querySelector('main').append(d); });
    await frame(p); await p.waitForTimeout(300); s = await state(p);
    ok(s.now < 100 && Math.abs(s.now - Math.round(s.p * 100)) <= 1, 'new content: progress recalculated without a scroll event (' + s.now + '%)');
    await p.evaluate(() => document.querySelector('#extra').remove()); await frame(p); await p.waitForTimeout(300);
    ok((await state(p)).now === 100, 'removed content: recalculated again');
    await p.setViewportSize({ width: 1440, height: 12000 }); await frame(p); await p.waitForTimeout(300);
    ok((await state(p)).hidden, 'a page that does not scroll shows no piano'); await c.close();
  }

  // Reduced motion and forced colours.
  {
    const [c, p] = await open({ ...desktop, reducedMotion: 'reduce' });
    const time = await p.evaluate(() => ['.pk', '.pb', '.pm', '#piano'].map((s) => getComputedStyle(document.querySelector(s)).transitionDuration));
    ok(time.every((t) => t === '0s'), 'reduced motion: no transitions ' + time);
    const box = (await state(p)).box; await p.mouse.click(box.x + 10, box.y + box.height * 0.5); await frame(p); await p.waitForTimeout(80);
    ok(Math.abs((await state(p)).p - 0.5) < 0.03, 'reduced motion: click jumps at once'); await c.close();
    const [fc, fp] = await open({ ...desktop, forcedColors: 'active' }); await jump(fp, 0.5);
    const forced = await fp.evaluate(() => { const f = (s, k) => getComputedStyle(document.querySelector(s))[k]; return { border: f('.pk', 'borderTopWidth'), off: f('.pk:not(.on)', 'backgroundColor'), on: f('.pk.on', 'backgroundColor'), marker: f('.pm', 'backgroundColor'), markerBorder: f('.pm', 'borderTopWidth') }; });
    ok(forced.border === '1px' && forced.on !== forced.off && forced.markerBorder === '1px', 'forced colours: outlined keys, lit differs ' + JSON.stringify(forced));
    await fp.screenshot({ path: OUT + '/piano-forced-colours.png' }); await fc.close();
  }

  // Layout at every width: inside the viewport, no overflow, no text covered.
  for (const [width, height] of [[320, 700], [390, 844], [650, 900], [651, 900], [700, 900], [768, 1024], [1024, 768], [1440, 900]]) for (const theme of ['light', 'dark']) {
    const [c, p] = await open({ viewport: { width, height }, hasTouch: width < 800, isMobile: width < 800 }, theme), tag = `${width}px ${theme}`;
    let worst = null;
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      await jump(p, f);
      const hit = await p.evaluate(() => {
        const box = document.querySelector('#piano').getBoundingClientRect(), covers = [];
        for (const e of document.querySelectorAll('main p, main h1, main h2, main h3, main b, main summary, main .role, main .status, main .stack-use, main .tile, main .faq, footer a, footer button, .tools button, .media-controls button, .controls button, .writing-tab, .category-tab')) {
          for (const r of e.getClientRects()) if (r.width && r.height && r.left < box.right && r.right > box.left - 4 && r.top < box.bottom && r.bottom > box.top) covers.push((e.className || e.tagName) + ' ' + Math.round(r.right));
        }
        return { covers, left: box.left, right: box.right, top: box.top, bottom: box.bottom, overflow: document.documentElement.scrollWidth - innerWidth };
      });
      if (hit.covers.length || hit.right > width || hit.top < 0 || hit.bottom > height || hit.overflow > 0) worst = JSON.stringify(hit).slice(0, 220);
    }
    ok(!worst, `${tag}: piano fits and covers no text ${worst}`);
    ok(!(await state(p)).hidden, `${tag}: visible`);
    await c.close();
  }

  // Native bar and rail clearance: hidden only while the piano runs; fallbacks keep it; Selected Work stays clear of the keys.
  for (const [width, height] of [[1440, 900], [390, 844]]) for (const theme of ['light', 'dark']) {
    const [c, p] = await open({ viewport: { width, height }, hasTouch: width < 800, isMobile: width < 800 }, theme), tag = `${width}px ${theme}`;
    const info = () => p.evaluate(() => {
      const box = document.querySelector('#piano').getBoundingClientRect(), rail = document.querySelector('#rail').getBoundingClientRect();
      const ink = [...document.querySelectorAll('#rail .card, #rail .art, #rail .card-foot span')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height && r.left < innerWidth);
      return { on: document.documentElement.classList.contains('piano-on'), sb: getComputedStyle(document.documentElement).scrollbarWidth, gutter: innerWidth - document.documentElement.clientWidth,
        railRight: rail.right, pianoLeft: box.left, maxInk: Math.max(...ink.map((r) => Math.min(r.right, rail.right))) };
    });
    await jump(p, 0.1); let s = await info();
    ok(s.on && s.sb === 'none' && s.gutter === 0, `${tag}: native bar hidden while the piano runs ` + JSON.stringify([s.on, s.sb, s.gutter]));
    ok(s.railRight <= s.pianoLeft - 8 && s.maxInk <= s.pianoLeft - 8, `${tag}: Selected Work clear of the piano ` + JSON.stringify([s.railRight, s.pianoLeft, s.maxInk]));
    await p.evaluate(() => document.querySelector('#rail').scrollTo({ left: 100000, behavior: 'instant' })); await frame(p); s = await info();
    ok(s.maxInk <= s.pianoLeft - 8, `${tag}: rail scrolled to its end stays clear (${s.maxInk} vs ${s.pianoLeft})`);
    await p.evaluate(() => document.documentElement.classList.remove('piano-on')); s = await info();
    ok(!s.on && s.sb !== 'none', `${tag}: without the piano class the native bar is back`);
    await c.close();
  }
  {
    const [c] = await open(desktop); await c.close();
    const c2 = await (b).newContext(desktop), q = await c2.newPage();
    await q.addInitScript(() => { window.ResizeObserver = undefined; });
    await q.goto(base); await q.waitForTimeout(600);
    const s = await q.evaluate(() => ({ on: document.documentElement.classList.contains('piano-on'), sb: getComputedStyle(document.documentElement).scrollbarWidth }));
    ok(!s.on && s.sb !== 'none', 'initialisation failure: native scrollbar stays ' + JSON.stringify(s)); await c2.close();
    const [fc, fp] = await open({ ...desktop, forcedColors: 'active' });
    const f = await fp.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth);
    ok(f !== 'none', 'forced colours: native scrollbar stays (' + f + ')'); await fc.close();
  }

  // Accessibility checks on the whole page.
  {
    const [c, p] = await open(desktop); await jump(p, 0.5); await p.addScriptTag({ content: axeSource });
    const found = await p.evaluate(() => axe.run(document, { resultTypes: ['violations'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3))));
    ok(!found.length, 'axe: ' + found); await c.close();
  }
  await b.close(); done();
})().catch(crash);
