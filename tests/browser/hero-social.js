// Hero social links: order, destinations, accessibility, colours, hover, sounds, cursor, responsiveness, structured data, footer untouched.
// Usage: node hero-social.js
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { OUT, root, launch, serve, counter } = require('./helpers');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('hero-social');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const LINKS = ['https://www.linkedin.com/in/ajiteshchanna/', 'https://www.instagram.com/ajitesh_channa/', 'https://x.com/ajitesh_channa'];
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };

(async () => {
  const b = await launch(), base = await serve();
  const open = async (options = {}, theme = 'dark') => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p); await p.waitForTimeout(400);
    return [c, p];
  };
  const centre = (p, sel) => p.evaluate((s) => { const r = document.querySelectorAll(s)[0].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
  const colours = (p) => p.evaluate(() => [...document.querySelectorAll('.hero-social a')].map((a) => [getComputedStyle(a).color, getComputedStyle(a).opacity]));

  // Structure and links.
  {
    const [c, p] = await open();
    const s = await p.evaluate(() => { const row = document.querySelector('.actions'), nav = document.querySelector('.hero-social'), links = [...nav.querySelectorAll('a')];
      return { after: nav.previousElementSibling && nav.previousElementSibling.textContent, kids: [...row.children].map((e) => e.className.split(' ')[0]), hrefs: links.map((a) => a.getAttribute('href')), target: links.map((a) => a.target), rel: links.map((a) => a.rel),
        title: links.map((a) => a.title), label: links.map((a) => a.getAttribute('aria-label')), text: links.map((a) => a.textContent.trim()), svg: links.map((a) => { const r = a.querySelector('svg').getBoundingClientRect(); return [r.width, r.height]; }),
        box: links.map((a) => { const x = getComputedStyle(a); return [x.backgroundColor, x.borderTopWidth, x.borderTopStyle]; }), nav: nav.getAttribute('aria-label'), aria: links.every((a) => a.querySelector('svg').getAttribute('aria-hidden') === 'true') }; });
    ok(s.after === 'Explore my work' && s.kids.join() === 'primary,textbtn,hero-social', 'the icons come immediately after "Explore my work": ' + s.kids);
    ok(JSON.stringify(s.hrefs) === JSON.stringify(LINKS), 'LinkedIn, Instagram, X in that order with the right URLs');
    ok(s.target.every((t) => t === '_blank') && s.rel.every((r) => r === 'noopener noreferrer'), 'open in a new tab with noopener noreferrer');
    ok(s.title.join() === 'LinkedIn,Instagram,X' && s.label.every((l) => /opens in a new tab/.test(l)) && s.label[2].startsWith('X, formerly Twitter'), 'tooltips and accessible labels ' + s.label);
    ok(s.text.every((t) => t === '') && s.svg.every(([w, h]) => w === 18 && h === 18) && s.aria, 'no visible labels; 18px icons');
    ok(s.box.every(([bg, w]) => bg === 'rgba(0, 0, 0, 0)' && w === '0px'), 'no backgrounds or borders ' + JSON.stringify(s.box));
    const filled = await p.evaluate(() => [...document.querySelectorAll('.hero-social svg')].map((v) => getComputedStyle(v).fill !== 'none'));
    ok(filled.join() === 'true,false,true', 'LinkedIn and X are filled brand marks, Instagram its outline mark');
    await c.close();
  }

  // Colours, hover and transition, both themes.
  for (const theme of ['dark', 'light']) {
    const [c, p] = await open({}, theme); let k = await colours(p);
    ok(k.every(([col]) => col === (theme === 'dark' ? rgb('#ffffff') : rgb('#000000'))), `${theme}: icons rest ${theme === 'dark' ? 'white' : 'black'} ${JSON.stringify(k)}`);
    const tr = await p.evaluate(() => getComputedStyle(document.querySelector('.hero-social a')).transitionDuration + ' ' + getComputedStyle(document.querySelector('.hero-social a')).transitionProperty);
    ok(/0\.2s/.test(tr) && /color/.test(tr) && /opacity/.test(tr), `${theme}: 200ms transition ${tr}`);
    for (let i = 0; i < 3; i++) {
      const [x, y] = await p.evaluate((n) => { const r = document.querySelectorAll('.hero-social a')[n].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, i);
      await p.mouse.move(5, 5); await p.waitForTimeout(250); await p.mouse.move(x, y, { steps: 3 }); await p.waitForTimeout(450); k = await colours(p);
      if (theme === 'dark') ok(k[i][0] === rgb('#c8a66a') && k.every((v, j) => j === i || v[0] === rgb('#ffffff')), `dark: icon ${i} turns champagne gold, the others stay white ${k[i]}`);
      else ok(+k[i][1] < 1 && +k[i][1] > 0.3 && k.every((v, j) => j === i || v[1] === '1'), `light: icon ${i} gets a subtle hover (opacity ${k[i][1]}), the others do not`);
      if (i === 0) await p.screenshot({ path: `${OUT}/hero-social-${theme}-hover.png`, clip: { x: 400, y: 240, width: 460, height: 100 } });
      const cursor = await p.evaluate(() => ({ active: document.documentElement.classList.contains('nib-active'), shown: +getComputedStyle(document.querySelector('#nib i')).opacity }));
      ok(cursor.active && cursor.shown === 1, `${theme}: the custom cursor grows over icon ${i}`);
    }
    await p.mouse.move(5, 5); await p.waitForTimeout(450); k = await colours(p);
    ok(k.every(([col, o]) => col === (theme === 'dark' ? rgb('#ffffff') : rgb('#000000')) && o === '1'), `${theme}: colours restore after hover`);
    await c.close();
  }

  // Sounds, keyboard.
  {
    const [c, p] = await open(); await p.evaluate(() => { window.calls = 0; const f = window.clickSound; window.clickSound = (...a) => { window.calls++; return f(...a); }; document.addEventListener('click', (e) => e.target.closest('a') && e.preventDefault(), true); });
    for (let i = 0; i < 3; i++) { const before = await p.evaluate(() => window.calls); await p.evaluate((n) => document.querySelectorAll('.hero-social a')[n].click(), i); ok((await p.evaluate(() => window.calls)) === before + 1, 'icon ' + i + ' plays the click sound'); }
    await p.evaluate(() => document.querySelector('.gallery-trigger').focus());
    const order = []; for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); order.push(await p.evaluate(() => document.activeElement.getAttribute('href') || document.activeElement.textContent.trim().slice(0, 12))); }
    ok(JSON.stringify(order.slice(0, 3)) === JSON.stringify(LINKS), 'Tab goes from "Explore my work" through LinkedIn, Instagram, X ' + order);
    await p.evaluate(() => document.querySelector('.hero-social a').focus()); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); await p.waitForTimeout(350);
    const f = await p.evaluate(() => { const a = document.activeElement; return { outline: getComputedStyle(a).outlineStyle, colour: getComputedStyle(a).color }; });
    ok(f.outline !== 'none' && f.colour === rgb('#c8a66a'), 'keyboard focus shows a ring and the gold colour ' + JSON.stringify(f));
    ok(!p.errors.length, 'no page errors ' + p.errors); await c.close();
  }

  // Responsiveness and accessibility.
  for (const [w, h] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) for (const theme of ['light', 'dark']) {
    const [c, p] = await open({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800, deviceScaleFactor: w < 800 ? 2 : 1 }, theme);
    const m = await p.evaluate(() => { const box = (e) => e.getBoundingClientRect(), row = box(document.querySelector('.actions')), items = [...document.querySelectorAll('.actions > *')].map(box), links = [...document.querySelectorAll('.hero-social a')].map(box);
      const sameRow = Math.abs((items[0].top + items[0].height / 2) - (links[0].top + links[0].height / 2)) < 4;
      return { overflow: document.documentElement.scrollWidth - innerWidth, inside: links.every((r) => r.left >= 0 && r.right <= innerWidth), spacing: links.slice(1).map((r, i) => Math.round(r.left - links[i].left)), wrapped: !sameRow, aligned: Math.abs((links[0].top + links[0].height / 2) - (links[2].top + links[2].height / 2)) < 1,
        targets: links.every((r) => r.width >= 30 && r.height >= 30), rowRight: row.right, btnVsText: Math.abs((box(document.querySelector('.textbtn')).top + box(document.querySelector('.textbtn')).height / 2) - (links[0].top + links[0].height / 2)) }; });
    ok(m.overflow <= 0 && m.inside && m.aligned && m.targets && m.spacing.join() === '32,32', `${w}px ${theme}: fits, evenly spaced, 32px targets ${JSON.stringify(m)}`);
    if (!m.wrapped) ok(m.btnVsText < 4, `${w}px: icons are vertically centred with the buttons (${m.btnVsText.toFixed(1)}px)`);
    if (w === 390 || w === 1440) await p.screenshot({ path: `${OUT}/hero-social-${w === 390 ? 'mobile' : 'desktop'}-${theme}.png`, clip: { x: 0, y: w === 390 ? 120 : 130, width: Math.min(w, 700), height: w === 390 ? 540 : 230 } }).catch(() => {});
    if (w === 1440) { await p.addScriptTag({ content: axeSource }); const found = await p.evaluate(() => axe.run(document.querySelector('.identity'), { resultTypes: ['violations'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3)))); ok(!found.length, `axe on the hero (${theme}): ${found}`); }
    await c.close();
  }

  // Structured data and an unchanged footer.
  {
    const html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8'), old = execFileSync('git', ['show', 'main:dist/index.html'], { cwd: root, maxBuffer: 1 << 26 }).toString();
    const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]), person = ld['@graph'][0];
    ok(person.sameAs[0] === 'https://www.linkedin.com/in/ajiteshchanna/' && person.sameAs.length === 4 && ['https://www.instagram.com/ajitesh_channa/', 'https://medium.com/@ac.ajiteshchanna', 'https://x.com/ajitesh_channa'].every((u) => person.sameAs.includes(u)), 'Person sameAs gains LinkedIn and keeps the others: ' + person.sameAs.length);
    const footer = (s) => /<footer[\s\S]*?<\/footer>/.exec(s)[0];
    ok(footer(html) === footer(old), 'the footer markup is identical to main');
  }
  await b.close(); done();
})().catch(crash);
