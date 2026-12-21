// Fluid ink trail behind the pen nib: shape, colour, timing, idle behaviour, disabled areas, pointer pass-through and frame cost.
// Usage: node ink-trail.js
const path = require('node:path');
const { OUT, launch, serve, counter } = require('./helpers');
const { ok, done, crash } = counter('ink-trail');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  const b = await launch(), base = await serve();
  const open = async (theme = 'dark', options = {}) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => {
      localStorage.setItem('ac-theme', t);
      // Counts the trail's animation frames and times the work done in them.
      const raf = window.requestAnimationFrame.bind(window);
      window.__ink = { frames: 0, ms: [] };
      window.requestAnimationFrame = (fn) => raf((ts) => { const mine = fn.name === 'draw'; const t0 = performance.now(); fn(ts); if (mine) { window.__ink.frames++; window.__ink.ms.push(performance.now() - t0); } });
    }, theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p); await p.waitForTimeout(300);
    return [c, p];
  };
  // Painted pixels of the trail canvas: count, extent and colour.
  const ink = (p) => p.evaluate(() => { const c = document.querySelector('#ink-trail'); if (!c) return { n: 0, canvas: false }; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; const rgb = {}; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) { n++; const k = (i - 3) / 4, x = k % c.width, y = Math.floor(k / c.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (d[i] > 150) { const key = [d[i - 3], d[i - 2], d[i - 1]].join(); rgb[key] = (rgb[key] || 0) + 1; } }
    const top = Object.entries(rgb).sort((a, b) => b[1] - a[1])[0]; return { canvas: true, n, x0, x1, y0, y1, rgb: top && top[0].split(',').map(Number) }; });
  // A wavy stroke across the empty left margin of the page.
  const sweep = async (p, { x = 80, y = 450, len = 300, amp = 60, steps = 30, wait = 10 } = {}) => { for (let i = 0; i <= steps; i++) { await p.mouse.move(x + (len * i) / steps, y + Math.sin((i / steps) * Math.PI * 2) * amp); await p.waitForTimeout(wait); } };
  const end = { x: 380, y: 450 };

  for (const theme of ['dark', 'light']) {
    const [c, p] = await open(theme);
    ok(!(await ink(p)).canvas, theme + ': no canvas before the mouse moves');
    await sweep(p);
    const a = await ink(p);
    const want = theme === 'dark' ? [200, 166, 106] : [0, 0, 0];
    ok(a.n > 200, `${theme}: moving draws a trail (${a.n} px)`);
    ok(a.rgb && a.rgb.every((v, i) => Math.abs(v - want[i]) <= 3), `${theme}: trail colour ${a.rgb}`);
    ok(a.x1 >= end.x - 6 && a.x1 <= end.x + 8 && a.x1 - a.x0 <= 360 && a.y1 - a.y0 > 20, `${theme}: curved, short, starting at the nib tip (x ${a.x0}-${a.x1}, y ${a.y0}-${a.y1})`);
    const w = await p.evaluate(() => { const c = document.querySelector('#ink-trail'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, widths = []; for (let x = 0; x < c.width; x += 6) { let n = 0; for (let y = 0; y < c.height; y++) if (d[(y * c.width + x) * 4 + 3] > 60) n++; if (n) widths.push(n); } return [Math.min(...widths), Math.max(...widths)]; });
    ok(w[1] > w[0] && w[1] <= 12, `${theme}: variable, thin stroke (column thickness ${w[0]}-${w[1]} px)`);
    await p.screenshot({ path: path.join(OUT, `ink-trail-${theme}.png`), clip: { x: 40, y: 340, width: 420, height: 220 } });
    const s = await p.evaluate(() => { const c = document.querySelector('#ink-trail'), cs = getComputedStyle(c); return { pe: cs.pointerEvents, z: +cs.zIndex, nib: +getComputedStyle(document.querySelector('#nib')).zIndex, hidden: c.getAttribute('aria-hidden'), top: document.elementFromPoint(200, 450).id, cursor: getComputedStyle(document.documentElement).cursor }; });
    ok(s.pe === 'none' && s.top !== 'ink-trail' && s.hidden === 'true' && s.z < s.nib, `${theme}: canvas never takes the pointer and sits under the nib`);
    ok(/width='27' height='27'/.test(decodeURIComponent(s.cursor)) && / 2 2, auto$/.test(s.cursor), `${theme}: nib artwork, size and hotspot unchanged`);
    // Dissolve timing.
    await sweep(p); const t0 = Date.now(); await p.waitForTimeout(300);
    const half = await ink(p); ok(half.n > 0 && half.n < a.n, `${theme}: tapering and dissolving after 300ms (${half.n} px)`);
    const gone = await p.evaluate(() => new Promise((res) => { const t = performance.now(), c = document.querySelector('#ink-trail'); const tick = () => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let any = false; for (let i = 3; i < d.length; i += 4) if (d[i]) { any = true; break; } if (!any) res(performance.now() - t); else setTimeout(tick, 30); }; tick(); }));
    const total = Date.now() - t0;
    ok(total >= 560 && total <= 1000, `${theme}: fully dissolved about 700ms after the last movement (${total}ms, ${Math.round(gone)}ms of it after the 300ms sample)`);
    await p.waitForTimeout(250); const f0 = await p.evaluate(() => window.__ink.frames); await p.waitForTimeout(500); const f1 = await p.evaluate(() => window.__ink.frames);
    ok(f1 === f0 && (await ink(p)).n === 0, `${theme}: rendering stops when the mouse is still (${f1 - f0} frames in 500ms)`);
    // Hover colours still change.
    const nibFill = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--nib-hover').trim());
    await p.hover('#tab-film'); await p.waitForTimeout(300);
    ok(await p.evaluate(() => document.documentElement.classList.contains('nib-active')) && nibFill === (theme === 'dark' ? '#ffffff' : '#dc2626'), `${theme}: nib still turns ${nibFill} over links and buttons`);
    ok(p.errors.length === 0, theme + ': no page errors ' + p.errors);
    await c.close();
  }

  // Disabled areas and states.
  {
    const [c, p] = await open('dark');
    await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    const over = async (selector) => { await p.locator(selector).first().scrollIntoViewIfNeeded(); await p.waitForTimeout(700); const r = await p.locator(selector).first().boundingBox();
      for (let i = 0; i <= 10; i++) { await p.mouse.move(r.x + 4 + ((r.width - 8) * i) / 10, r.y + r.height / 2); await p.waitForTimeout(12); } return (await ink(p)).n; };
    await sweep(p); ok((await ink(p)).n > 0, 'trail is on over plain page');
    ok((await over('.intro p')) === 0, 'off over selectable text');
    ok((await over('h1')) === 0, 'off over headings');
    await sweep(p); await p.mouse.down(); await p.mouse.move(400, 500, { steps: 8 }); const held = (await ink(p)).n; await p.mouse.up();
    ok(held === 0, 'off while a button is held (selection and dragging)');
    await p.locator('.actions .contact-trigger').scrollIntoViewIfNeeded(); await sweep(p); await p.click('.actions .contact-trigger'); await p.waitForTimeout(100);
    ok((await ink(p)).n === 0, 'opening a dialog clears the trail');
    await p.waitForTimeout(300); await sweep(p, { steps: 10 }); ok((await ink(p)).n === 0, 'off while a dialog is open');
    ok((await over('#contact input[name=name]')) === 0, 'off over text fields');
    await p.click('#contact .close'); await p.waitForTimeout(400);
    await p.locator('#rail a.card[data-video]').first().click(); await p.waitForTimeout(400); await sweep(p, { steps: 10 });
    ok((await ink(p)).n === 0, 'off in the video viewer and around embedded players');
    await p.click('#video-viewer .close'); await p.waitForTimeout(400);
    await sweep(p, { x: 60, y: 300 }); ok((await ink(p)).n > 0, 'back on after the dialog closes');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const f0 = await p.evaluate(() => window.__ink.frames); await p.waitForTimeout(250);
    ok((await ink(p)).n === 0 && (await p.evaluate(() => window.__ink.frames)) === f0, 'hidden tab: cleared and not rendering');
    await p.evaluate(() => { delete document.hidden; });
    await sweep(p, { x: 60, y: 320 }); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); ok((await ink(p)).n === 0, 'inactive window: cleared');
    await p.setViewportSize({ width: 1000, height: 700 }); await p.waitForTimeout(200); await sweep(p, { x: 20, y: 300, len: 160 });
    ok(await p.evaluate(() => { const c = document.querySelector('#ink-trail'); return c.width === innerWidth && c.height === innerHeight && document.documentElement.scrollWidth <= innerWidth; }), 'canvas follows the window size without adding overflow');
    ok(p.errors.length === 0, 'no page errors ' + p.errors);
    await c.close();
  }
  for (const [name, options] of [['touch device', { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }], ['reduced motion', { reducedMotion: 'reduce' }]]) {
    const [c, p] = await open('dark', options);
    for (let i = 0; i <= 20; i++) await p.mouse.move(10 + i * 12, 300 + i * 4);
    if (options.hasTouch) await p.touchscreen.tap(100, 300);
    await p.waitForTimeout(150);
    ok(!(await ink(p)).canvas, name + ': no canvas, no trail');
    await c.close();
  }

  // Frame cost while drawing continuously.
  {
    const [c, p] = await open('dark', { deviceScaleFactor: 2 });
    await p.evaluate(() => { window.__long = 0; new PerformanceObserver((l) => { window.__long += l.getEntries().length; }).observe({ type: 'longtask' }); window.__ink = Object.assign(window.__ink, { frames: 0, ms: [] }); });
    for (let k = 0; k < 4; k++) await sweep(p, { x: 40, y: 250 + k * 130, len: 340, steps: 40, wait: 8 });
    const r = await p.evaluate(() => { const m = [...window.__ink.ms].sort((a, b) => a - b); return { frames: m.length, avg: m.reduce((s, v) => s + v, 0) / m.length, p95: m[Math.floor(m.length * 0.95)], long: window.__long, canvases: document.querySelectorAll('#ink-trail').length }; });
    console.log(`  info frame cost at 2x: ${r.frames} frames, average ${r.avg.toFixed(2)}ms, 95th percentile ${r.p95.toFixed(2)}ms, long tasks ${r.long}`);
    ok(r.frames > 30 && r.avg < 4 && r.p95 < 8 && r.canvases === 1, 'drawing stays well inside a frame');
    await c.close();
  }
  await b.close(); done();
})().catch(crash);
