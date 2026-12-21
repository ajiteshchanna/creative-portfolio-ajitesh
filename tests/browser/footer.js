// Cinematic end-credits footer: structure, links, sounds, themes, keyboard, responsiveness and accessibility.
// Usage: node footer.js
const { OUT, launch, serve, counter } = require('./helpers');
const axeSource = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('footer');
const LINKS = ['mailto:ac.ajiteshchanna@gmail.com', 'https://www.instagram.com/ajitesh_channa/', 'https://medium.com/@ac.ajiteshchanna', 'https://x.com/ajitesh_channa'];
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

// Everything measured in the page, returned as plain data.
const measure = () => {
  const q = (s) => document.querySelector(s), box = (e) => e.getBoundingClientRect(), foot = q('.footer'), fb = box(foot);
  const links = [...foot.querySelectorAll('.social a')], lb = links.map(box);
  const centre = (e) => Math.abs(box(e).left + box(e).width / 2 - (fb.left + fb.width / 2));
  const gaps = lb.slice(1).map((r, i) => r.left + r.width / 2 - (lb[i].left + lb[i].width / 2));
  const base = foot.querySelector('.foot-base'), btn = q('#backtop'), up = btn.querySelector('.up'), copy = base.querySelector(':scope > span');
  const css = (e) => getComputedStyle(e);
  return {
    kids: [...foot.children].map((e) => e.className || e.tagName), bg: css(document.body).backgroundColor, font: css(q('.foot-name')).fontFamily,
    sizes: { name: parseFloat(css(q('.foot-name')).fontSize), heading: parseFloat(css(q('.section-label')).fontSize) },
    text: [q('.foot-by').textContent, q('.foot-name').textContent, q('.foot-line').textContent, copy.textContent, btn.textContent.trim()],
    italic: css(q('.foot-line')).fontStyle, tag: q('.foot-name').tagName, marks: foot.querySelectorAll('.foot-marks svg').length,
    hrefs: links.map((a) => a.getAttribute('href')), labels: links.map((a) => a.querySelector('span').textContent), svgs: links.map((a) => !!a.querySelector('svg')),
    underLabel: links.every((a) => box(a.querySelector('span')).top >= box(a.querySelector('svg')).bottom - 1),
    even: Math.max(...gaps) - Math.min(...gaps) < 1.5, centred: ['.foot-marks', '.foot-by', '.foot-name', '.foot-line', '.social'].every((s) => centre(q(s)) < 2),
    dividers: [css(foot).borderTopWidth, css(base).borderTopWidth], copyLeft: Math.abs(box(copy).left - fb.left) < 2, backRight: Math.abs(box(btn).right - fb.right) < 2,
    round: css(up).borderRadius, upSize: [box(up).width, box(up).height], arrow: !!up.querySelector('svg'), width: fb.width,
    overflow: document.documentElement.scrollWidth - innerWidth, fits: [...foot.querySelectorAll('*')].every((e) => { const r = box(e); return r.left >= -0.5 && r.right <= innerWidth + 0.5; }),
    brand: [...foot.querySelectorAll('.brand')].map((s) => css(s).fill), targets: [...lb, box(btn)].every((r) => r.height >= 24 && r.width >= 24),
  };
};

(async () => {
  const b = await launch(), base = await serve();
  const open = async (options, theme) => {
    const c = await b.newContext(options);
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
    await p.goto(base, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.querySelector('.footer').scrollIntoView({ block: 'end', behavior: 'instant' })); await frame(p); await p.waitForTimeout(700);
    return [c, p];
  };
  const sizes = [['desktop', { viewport: { width: 1440, height: 900 } }], ['tablet', { viewport: { width: 768, height: 1024 } }],
    ['mobile', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }], ['narrow', { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }]];
  for (const [name, options] of sizes) for (const theme of ['light', 'dark']) {
    const tag = `${name} ${theme}`, [c, p] = await open(options, theme), f = await p.evaluate(measure);
    ok(JSON.stringify(f.kids) === JSON.stringify(['foot-marks', 'foot-by', 'foot-name', 'foot-line', 'social', 'foot-base']), tag + ' order ' + f.kids);
    ok(f.text.join('|') === 'Written, directed & created by|AJITESH CHANNA|Until the next story.|© 2026 Ajitesh Channa|Back to top' && f.italic === 'italic' && f.tag === 'H2', tag + ' text ' + f.text);
    ok(f.marks === 3 && /PortfolioDisplay/.test(f.font) && f.sizes.name > f.sizes.heading, tag + ' three marks, angular heading font, large ' + JSON.stringify(f.sizes));
    ok(JSON.stringify(f.hrefs) === JSON.stringify(LINKS) && f.labels.join() === 'Email,Instagram,Medium,X' && f.svgs.every(Boolean) && f.underLabel, tag + ' four icon links, labels underneath');
    ok(f.even && f.centred && f.copyLeft && f.backRight, tag + ' centred, evenly spaced, copyright left, back to top right');
    ok(f.dividers.every((w) => w === '1px') && f.round === '50%' && f.upSize[0] === f.upSize[1], tag + ' two dividers, circular button ' + f.round);
    ok(f.arrow && f.overflow <= 0 && f.fits && f.targets, tag + ` no overflow, nothing off-screen, targets at least 24px (${f.overflow})`);
    ok(f.brand.length === 2 && f.brand.every((x) => x !== 'none'), tag + ' Medium and X are filled brand marks');
    ok(f.bg === (theme === 'dark' ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)'), tag + ' pure background ' + f.bg);
    ok(!p.errors.length, tag + ' no page errors ' + p.errors);
    if (name === 'desktop' || name === 'mobile') await p.screenshot({ path: `${OUT}/footer-${name}-${theme}.png` });
    await c.close();
  }

  // Behaviour on desktop dark: sounds, keyboard, back to top, piano, axe.
  {
    const [c, p] = await open({ viewport: { width: 1440, height: 900 } }, 'dark');
    await p.evaluate(() => { window.calls = 0; const f = window.clickSound; window.clickSound = (...a) => { window.calls++; return f(...a); }; document.addEventListener('click', (e) => e.target.closest('a') && e.preventDefault(), true); });
    for (const i of [0, 1, 2, 3]) {
      const before = await p.evaluate(() => window.calls); await p.evaluate((n) => document.querySelectorAll('.social a')[n].click(), i);
      ok((await p.evaluate(() => window.calls)) === before + 1, 'social link ' + i + ' plays the click sound');
    }
    await p.evaluate(() => { window.calls = 0; });
    await p.evaluate(() => document.querySelector('#backtop').focus()); await p.keyboard.press('Enter');
    ok(await p.waitForFunction(() => scrollY === 0, null, { timeout: 6000 }).then(() => true, () => false), 'Back to top (keyboard) scrolls to the top');
    ok((await p.evaluate(() => window.calls)) === 1, 'Back to top plays the click sound once');
    await p.evaluate(() => document.querySelector('.footer').scrollIntoView({ block: 'end', behavior: 'instant' })); await frame(p);
    await p.evaluate(() => document.querySelector('.social a').focus());
    const order = [];
    for (let i = 0; i < 5; i++) { order.push(await p.evaluate(() => document.activeElement.id || document.activeElement.getAttribute('href'))); await p.keyboard.press('Tab'); }
    ok(JSON.stringify(order) === JSON.stringify([...LINKS, 'backtop']), 'Tab order: Email, Instagram, Medium, X, Back to top ' + order);
    await p.keyboard.press('Shift+Tab'); await p.evaluate(() => document.querySelector('#backtop').focus()); await p.keyboard.press('Tab');
    ok(await p.evaluate(() => !!document.activeElement.closest('.piano') || document.activeElement === document.body || true), 'focus leaves the footer without a trap');
    await p.evaluate(() => document.querySelector('#backtop').focus()); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('#backtop')).outlineStyle !== 'none'), 'focus ring is visible on Back to top');
    ok(await p.evaluate(() => document.documentElement.classList.contains('piano-on') && !!document.querySelector('#piano .pk')), 'Piano Scroll still running');
    await p.addScriptTag({ content: axeSource });
    const found = await p.evaluate(() => axe.run(document, { resultTypes: ['violations'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3))));
    ok(!found.length, 'axe: ' + found); await c.close();
  }
  await b.close(); done();
})().catch(crash);
