// Portrait ink reveal: hover / touch hold / keyboard hold, timings, containment, rapid input, reduced motion, themes, layout untouched.
// Usage: node portrait-ink.js
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { OUT, root, launch, serve, counter } = require('./helpers');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const sharp = require(process.env.SHARP || 'sharp');
const { ok, done, crash } = counter('portrait-ink');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  const b = await launch(), base = await serve();
  const open = async (theme = 'dark', options = {}) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p); await p.waitForTimeout(500);
    return [c, p];
  };
  // Reads the ink progress from the DOM: visibility, whole-circle cover opacity and the biggest blob radius.
  const read = (p) => p.evaluate(() => { const s = document.querySelector('.avatar .ink'); return { vis: getComputedStyle(s).visibility, full: +s.querySelector('rect').getAttribute('opacity'), r: Math.max(...[...s.querySelectorAll('circle')].map((c) => +c.getAttribute('r'))) }; });
  // Times a transition inside the page with rAF so screenshots do not distort it.
  const timeIt = (p, kind) => p.evaluate((k) => new Promise((resolve) => { const s = document.querySelector('.avatar .ink'), f = s.querySelector('rect'); const t0 = performance.now(); const tick = () => { const done = k === 'in' ? +f.getAttribute('opacity') >= 1 : getComputedStyle(s).visibility === 'hidden'; if (done) resolve(performance.now() - t0); else if (performance.now() - t0 > 3000) resolve(-1); else requestAnimationFrame(tick); }; tick(); }), kind);
  const markBox = (p) => p.locator('.mark').boundingBox();
  const hoverIn = async (p) => { const m = await markBox(p); await p.mouse.move(m.x - 40, m.y + 30); await p.mouse.move(m.x + m.width / 2, m.y + m.height / 2, { steps: 2 }); };

  // Original layout facts from main, to compare.
  const layout = (p) => p.evaluate(() => { const q = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => +v.toFixed(2)); }; const img = document.querySelector('.avatar img'), cs = getComputedStyle(img), dot = getComputedStyle(document.querySelector('.mark'), '::after');
    return { mark: q('.mark'), avatar: q('.avatar'), img: q('.avatar img'), t: cs.transform, op: cs.objectPosition, dot: [dot.width, dot.height, dot.backgroundColor, dot.bottom, dot.right] }; });

  for (const theme of ['dark', 'light']) {
    const [c, p] = await open(theme);
    const L0 = await layout(p);
    ok((await read(p)).vis === 'hidden', theme + ': nothing is shown before interaction');
    // Forward on hover.
    await hoverIn(p);
    const tin = await timeIt(p, 'in');
    ok(tin > 560 && tin < 900, theme + ': hover reveal completes in about 700ms (' + Math.round(tin) + 'ms)');
    // Mid-way frames for the preview + containment check.
    await p.mouse.move(5, 300); await p.waitForTimeout(600);
    ok((await read(p)).vis === 'hidden', theme + ': ink retracts fully after mouse leave');
    await hoverIn(p); await p.waitForTimeout(330);
    const mid = await read(p);
    ok(mid.vis === 'visible' && mid.full === 0 && mid.r > 3, theme + ': mid-transition ink is partial ' + JSON.stringify(mid));
    await p.mouse.move(5, 300);
    const tout = await (async () => { await p.waitForTimeout(0); return timeIt(p, 'out'); })();
    ok(tout > 120 && tout < 480, theme + ': reverse from a mid state takes proportionally less than 500ms (' + Math.round(tout) + 'ms)');
    await p.waitForTimeout(300);

    // Full-length reverse.
    await hoverIn(p); await timeIt(p, 'in'); await p.mouse.move(5, 300);
    const tout2 = await timeIt(p, 'out');
    ok(tout2 > 380 && tout2 < 700, theme + ': reverse from fully revealed takes about 500ms (' + Math.round(tout2) + 'ms)');

    // Layout, both portraits, dot unchanged while revealed.
    await hoverIn(p); await timeIt(p, 'in');
    const L1 = await layout(p);
    ok(JSON.stringify(L0) === JSON.stringify(L1), theme + ': position, size, original portrait framing and status dot unchanged ' + JSON.stringify(L0.dot));
    const both = await p.evaluate(() => ({ orig: document.querySelector('.avatar img').getAttribute('src'), alt: document.querySelector('.avatar .ink image').getAttribute('href'), ok: document.querySelector('.avatar img').complete && document.querySelector('.avatar img').naturalWidth > 0 }));
    ok(both.orig === 'assets/optimized/profile.webp' && both.alt === 'assets/optimized/branding/profile-creative.webp' && both.ok, theme + ': both portraits present');
    // Revealed screenshot: dot sits above the ink, ink stays inside the circle.
    const m = await markBox(p); const pad = 8;
    await p.screenshot({ path: path.join(OUT, `ink-${theme}-revealed.png`), clip: { x: m.x - pad, y: m.y - pad, width: m.width + 2 * pad, height: m.height + 2 * pad }, scale: 'device' });
    await p.mouse.move(5, 300); await p.waitForTimeout(700);

    // Rapid hover flicker stays smooth and ends in the right state; no runaway loops.
    let mono = true, prev = 0, jumps = 0;
    await p.evaluate(() => { window.__r = []; const f = document.querySelector('.avatar .ink circle'); const loop = () => { window.__r.push(+f.getAttribute('r')); window.__id = requestAnimationFrame(loop); }; loop(); });
    for (let i = 0; i < 8; i++) { await hoverIn(p); await p.waitForTimeout(60 + (i % 3) * 40); await p.mouse.move(5, 300); await p.waitForTimeout(50); }
    await hoverIn(p); await p.waitForTimeout(1000);
    const rs = await p.evaluate(() => { cancelAnimationFrame(window.__id); return window.__r; });
    for (let i = 1; i < rs.length; i++) if (Math.abs(rs[i] - rs[i - 1]) > 6) jumps++;
    ok(jumps === 0, theme + ': rapid hover changes never jump (max step ok, ' + rs.length + ' samples)');
    ok((await read(p)).full === 1, theme + ': ends fully revealed after the last hover');
    await p.mouse.move(5, 300); await p.waitForTimeout(700);
    ok((await read(p)).vis === 'hidden', theme + ': and fully hidden after leaving');

    // Keyboard: focusable, hold Enter / Space reveals, release reverses, ring visible, axe.
    await p.focus('.avatar'); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
    const kb = await p.evaluate(() => { const a = document.querySelector('.avatar'), cs = getComputedStyle(a); return { focused: document.activeElement === a, role: a.getAttribute('role'), label: a.getAttribute('aria-label'), ring: cs.outlineStyle + ' ' + cs.outlineWidth, vis: a.matches(':focus-visible') }; });
    ok(kb.focused && kb.role === 'button' && /Hold Enter or Space/.test(kb.label) && kb.vis && kb.ring === 'solid 2px', theme + ': keyboard focusable with a visible ring and accessible name ' + kb.ring);
    for (const key of ['Enter', ' ']) {
      await p.keyboard.down(key); const t = await timeIt(p, 'in');
      ok(t > 560 && t < 900, theme + `: holding ${key === ' ' ? 'Space' : key} reveals (${Math.round(t)}ms)`);
      await p.keyboard.up(key); await p.waitForTimeout(650);
      ok((await read(p)).vis === 'hidden', theme + `: releasing ${key === ' ' ? 'Space' : key} reverses`);
    }
    await p.keyboard.down('Enter'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.keyboard.up('Enter'); await p.waitForTimeout(600);
    ok((await read(p)).vis === 'hidden', theme + ': Escape and blur retract the ink');
    await p.evaluate(axeSource);
    const axe = await p.evaluate(() => axe.run('header.top').then((x) => x.violations.map((v) => v.id + ':' + v.nodes.length)));
    ok(axe.length === 0, theme + ': axe clean on the header ' + axe);
    ok(p.errors.length === 0, theme + ': no page errors ' + p.errors);
    await c.close();
  }

  // Containment: sample mid-transition pixels around the circle's corners, at 4x.
  for (const theme of ['dark', 'light']) {
    const [c, p] = await open(theme, { deviceScaleFactor: 4 });
    await hoverIn(p); await p.waitForTimeout(380);
    const m = await markBox(p), pad = 10;
    const shot = await p.screenshot({ clip: { x: m.x - pad, y: m.y - pad, width: m.width + 2 * pad, height: m.height + 2 * pad }, scale: 'device' });
    fs.writeFileSync(path.join(OUT, `ink-${theme}-mid.png`), shot);
    const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
    const bg = theme === 'dark' ? [0, 0, 0] : [255, 255, 255], S = 4;
    const px = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    // Points in the square's corners (outside the 65px circle but inside the avatar's box) must be pure background.
    const pts = [[pad + 2, pad + 2], [pad + 62, pad + 2], [pad + 2, pad + 62], [pad + 62, pad + 62]].map(([x, y]) => px(x * S, y * S));
    ok(pts.every((q) => q.every((v, i) => Math.abs(v - bg[i]) < 6)), theme + ': nothing leaks outside the photo circle ' + JSON.stringify(pts[0]));
    await c.close();
  }

  // Touch: hold reveals, release / cancel reverse, scrolling is not blocked.
  {
    const [c, p] = await open('dark', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
    const cdp = await c.newCDPSession(p);
    const m = await markBox(p), pt = { x: m.x + m.width / 2, y: m.y + m.height / 2 };
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const ta = await p.evaluate(() => getComputedStyle(document.querySelector('.avatar')).touchAction + '|' + getComputedStyle(document.querySelector('.mark')).touchAction);
    ok(!/none/.test(ta), 'touch-action does not block scrolling (' + ta + ')');
    await p.evaluate(() => { window.__prevented = []; ['pointerdown', 'pointermove', 'touchstart', 'touchmove'].forEach((n) => document.addEventListener(n, (e) => window.__prevented.push(e.defaultPrevented), { passive: true })); });
    await touch('touchStart', [pt]); await p.waitForTimeout(80);
    ok((await read(p)).vis === 'hidden', 'a brief touch does not start the reveal');
    await p.waitForTimeout(260);
    ok((await read(p)).vis === 'visible', 'touch hold reveals');
    const tin = await timeIt(p, 'in'); ok(tin < 800, 'touch reveal completes (' + Math.round(tin) + 'ms more)');
    await touch('touchEnd', []); const tout = await timeIt(p, 'out');
    ok(tout > 300 && tout < 750, 'release reverses (' + Math.round(tout) + 'ms)');
    await touch('touchStart', [pt]); await p.waitForTimeout(500); await touch('touchCancel', []); await p.waitForTimeout(650);
    ok((await read(p)).vis === 'hidden', 'cancellation reverses');
    await touch('touchStart', [pt]); await p.waitForTimeout(40); await touch('touchEnd', []); await p.waitForTimeout(250);
    ok((await read(p)).vis === 'hidden', 'a tap does not leave the ink behind');
    // Scroll gesture beginning on the avatar: the page must scroll and the ink must retract.
    await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    await touch('touchStart', [pt]); await p.waitForTimeout(200);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', [{ x: pt.x, y: pt.y - i * 40 }]); await p.waitForTimeout(16); }
    await touch('touchEnd', []); await p.waitForTimeout(900);
    const sy = await p.evaluate(() => scrollY), prevented = await p.evaluate(() => window.__prevented.some(Boolean));
    ok(sy > 100 && !prevented, 'scrolling from the photo still scrolls the page, no default prevented (scrollY ' + sy + ')');
    ok((await read(p)).vis === 'hidden', 'ink retracts after the scroll takes over');
    ok(p.errors.length === 0, 'no page errors on touch ' + p.errors);
    await c.close();
  }

  // Reduced motion: instant switch.
  {
    const [c, p] = await open('dark', { reducedMotion: 'reduce' });
    await hoverIn(p); await frame(p);
    const r = await read(p);
    ok(r.vis === 'visible' && r.full === 1, 'reduced motion: hover switches instantly ' + JSON.stringify(r));
    await p.mouse.move(5, 300); await frame(p);
    ok((await read(p)).vis === 'hidden', 'reduced motion: leaving switches back instantly');
    await p.focus('.avatar'); await p.keyboard.down('Enter'); await frame(p);
    ok((await read(p)).full === 1, 'reduced motion: keyboard switch is instant');
    await p.keyboard.up('Enter'); await frame(p);
    ok((await read(p)).vis === 'hidden', 'reduced motion: keyboard release is instant');
    await c.close();
  }
  await b.close(); done();
})().catch(crash);
