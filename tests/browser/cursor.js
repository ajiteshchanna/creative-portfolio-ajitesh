// Creative cursor: pen nib artwork and hotspot, themes, hover scale, native cursors kept, touch and reduced motion off, fallbacks.
// Usage: node cursor.js
const { OUT, launch, serve, counter } = require('./helpers');
const sharp = require('sharp');
const { ok, done, crash } = counter('cursor');

const decode = (css) => { const m = /url\("data:image\/svg\+xml,([^"]+)"\)/.exec(css); return m ? decodeURIComponent(m[1]) : ''; };
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  const b = await launch(), base = await serve();
  const open = async (options = {}, theme = 'dark') => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p);
    return [c, p];
  };
  const cursorOf = (p, sel) => p.evaluate((s) => getComputedStyle(document.querySelector(s)).cursor, sel);
  const centre = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);

  // Artwork, colour, size and hotspot, rendered exactly as a browser would draw the cursor image.
  for (const theme of ['dark', 'light']) {
    const [c, p] = await open({}, theme);
    const css = await cursorOf(p, 'html'), svg = decode(css), big = decode(await cursorOf(p, '.top .tools button, .actions .primary'));
    const want = theme === 'dark' ? '#c8a66a' : '#1d1f1c', hover = theme === 'dark' ? '#ffffff' : '#dc2626';
    ok(css.endsWith(' 2 2, auto'), theme + ': native cursor is the fallback, hotspot 2 2');
    ok(svg.includes(`fill='${want}'`) && /width='27' height='27'/.test(svg), `${theme}: ${want} nib, 27px`);
    ok(/width='31' height='31'/.test(big) && big.includes(`fill='${hover}'`) && !big.includes(`fill='${want}'`), `${theme}: 31px ${hover} variant for clickables in dialogs and without script`);
    const png = await sharp(Buffer.from(svg), { density: 72 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { data, info } = png; let tip = null, solid = 0; const T = parseFloat(/translate\(([\d.]+)/.exec(svg)[1]) * 27 / 30;
    for (let y = 0; y < info.height && !tip; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 90 && Math.abs(data[(y * info.width + x) * 4] - parseInt(want.slice(1, 3), 16)) < 12) { tip = [x, y]; break; }
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) solid++;
    ok(info.width === 27 && info.height === 27 && data[3] === 0 && data[data.length - 1] === 0, theme + ': 27px canvas, transparent corners');
    ok(Math.abs(T - 2) < 0.05, theme + ': the drawn tip is at ' + T.toFixed(2) + ', on the hotspot (2,2)');
    ok(tip && Math.hypot(tip[0] - 2, tip[1] - 2) <= 4.5, theme + ': first solid nib pixel ' + tip + ' lies along the tip, next to the hotspot');
    // Diagonal, tip upper-left: the artwork's mass lies lower-right of the hotspot.
    let cx = 0, cy = 0, n = 0; for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 200) { cx += x; cy += y; n++; }
    ok(cx / n > 9 && cy / n > 9 && Math.abs(cx / n - cy / n) < 2, `${theme}: diagonal, tip upper-left (centre ${(cx / n).toFixed(1)},${(cy / n).toFixed(1)})`);
    if (theme === 'dark') await sharp(Buffer.from(svg)).png().toFile(OUT + '/cursor-dark-raw.png');
    await c.close();
  }

  // Native cursors kept.
  {
    const [c, p] = await open({}, 'dark');
    await p.evaluate(() => document.querySelector('.contact-trigger').click()); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const g = (s) => getComputedStyle(document.querySelector(s)).cursor; return { input: g('#contact input'), area: g('#contact textarea'), p: g('main p'), h: g('h1'), disabled: g('#prev'), piano: g('#piano'), body: g('main .section') }; });
    ok(r.input === 'text' && r.area === 'text', 'typing cursors stay native (input, textarea): ' + [r.input, r.area]);
    ok(r.p === 'text' && r.h === 'text', 'text keeps the text-selection cursor: ' + [r.p, r.h]);
    ok(r.disabled === 'default', 'a disabled control keeps the default cursor: ' + r.disabled);
    ok(/pointer$/.test(r.piano), 'the piano keeps its pointer/grab cursors');
    const sel = await p.evaluate(() => { document.querySelector('#contact').close(); const e = document.querySelector('.intro'); const range = document.createRange(); range.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(range); return s.toString().length; });
    ok(sel > 20, 'text can still be selected'); await c.close();
  }

  // Hover behaviour with a real mouse.
  {
    const [c, p] = await open({}, 'dark');
    const hasNib = await p.evaluate(() => { const n = document.querySelector('#nib'); return !!n && getComputedStyle(n).pointerEvents === 'none' && +getComputedStyle(n.querySelector('i')).opacity === 0 && n.getBoundingClientRect().width === 27; });
    ok(hasNib, 'the follower is 27px, ignores the mouse and is invisible until needed');
    const fills = (sel) => p.evaluate(() => getComputedStyle(document.querySelector('#nib .f')).fill);
    const rest = await fills(); const want = (c) => { const n = parseInt(c.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
    ok(rest === want('#c8a66a'), 'dark: the follower rests in gold ' + rest);
    await p.mouse.move(5, 5); await frame(p);
    ok(!(await p.evaluate(() => document.documentElement.classList.contains('nib-active'))), 'not active over plain page');
    for (const sel of ['.actions .primary', '#dark', '.rail .card', 'footer .social a', '#backtop']) {
      const [x, y] = await centre(p, sel); await p.mouse.move(x - 20, y); await p.mouse.move(x, y, { steps: 4 }); await frame(p); await p.waitForTimeout(300);
      const s = await p.evaluate(() => { const n = document.querySelector('#nib'), i = n.querySelector('i'); const m = new DOMMatrix(getComputedStyle(n).transform), k = new DOMMatrix(getComputedStyle(i).transform);
        return { on: document.documentElement.classList.contains('nib-active'), shown: getComputedStyle(n).display, tx: m.e, ty: m.f, scale: k.a, op: +getComputedStyle(i).opacity, native: getComputedStyle(document.documentElement).cursor }; });
      ok(s.on && s.shown === 'block' && Math.abs(s.tx - (x - 2)) < 1 && Math.abs(s.ty - (y - 2)) < 1, `${sel}: nib follows with the tip on the pointer (${s.tx},${s.ty} vs ${x - 2},${y - 2})`);
      ok(Math.abs(s.scale - 1.15) < 0.01 && s.op === 1, `${sel}: scales to ${s.scale.toFixed(2)}`);
      ok((await fills()) === want('#ffffff'), `${sel}: turns white in dark mode ` + (await fills()));
    }
    const tr = await p.evaluate(() => getComputedStyle(document.querySelector('#nib i')).transitionDuration + ' ' + getComputedStyle(document.querySelector('#nib i')).transitionProperty);
    ok(/0\.18s/.test(tr) && /transform/.test(tr), 'subtle scale transition: ' + tr);
    const ft = await p.evaluate(() => { const c = getComputedStyle(document.querySelector('#nib .f')); return c.transitionDuration + ' ' + c.transitionProperty; });
    ok(/0\.15s/.test(ft) && /fill/.test(ft), 'colour fades over 150ms: ' + ft);
    await p.mouse.move(5, 5); await frame(p);
    await p.waitForTimeout(300);
    ok(!(await p.evaluate(() => document.documentElement.classList.contains('nib-active'))) && (await p.evaluate(() => +getComputedStyle(document.querySelector('#nib i')).opacity)) === 0 && (await fills()) === want('#c8a66a'), 'leaving restores the default nib and the original colour');
    // Mid-fade: sampled shortly after entering, the colour is between gold and white.
    { const [mx, my] = await centre(p, '.actions .primary'); await p.mouse.move(5, my); await p.waitForTimeout(250); await p.mouse.move(mx, my); await frame(p);
      const mid = await p.evaluate(() => { const a = document.getAnimations().find((x) => x.transitionProperty === 'fill'); if (!a) return 'no transition'; a.pause(); a.currentTime = 75; return getComputedStyle(document.querySelector('#nib .f')).fill; });
      await p.evaluate(() => document.getAnimations().forEach((a) => a.play())); await p.waitForTimeout(400); const end = await fills();
      ok(/^rgb/.test(mid) && mid !== want('#c8a66a') && mid !== want('#ffffff') && end === want('#ffffff'), 'smooth fade rather than a jump: ' + mid + ' then ' + end); await p.mouse.move(5, 5); await p.waitForTimeout(300); }
    // Dialogs keep the native-image cursor (the follower could not appear above them).
    await p.evaluate(() => document.querySelector('.contact-trigger').click()); await p.waitForTimeout(300);
    const [x, y] = await centre(p, '#contact .close, #contact button'); await p.mouse.move(x, y, { steps: 3 }); await frame(p);
    ok(!(await p.evaluate(() => document.documentElement.classList.contains('nib-active'))), 'inside a dialog the follower stays off (native nib image is used)');
    await p.mouse.move(5, 5); await p.evaluate(() => document.querySelector('#contact').close());
    // Dragging the piano: the grabbing cursor is native.
    const pb = await p.evaluate(() => { const r = document.querySelector('#piano').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.mouse.move(pb[0], pb[1], { steps: 3 }); await frame(p); ok(await p.evaluate(() => document.documentElement.classList.contains('nib-active')), 'the piano gets the nib');
    await p.mouse.down(); await p.mouse.move(pb[0], pb[1] + 30, { steps: 6 }); await frame(p); await p.waitForTimeout(100);
    const drag = await p.evaluate(() => ({ cursor: getComputedStyle(document.querySelector('#piano')).cursor, on: document.documentElement.classList.contains('nib-active') }));
    await p.mouse.up();
    ok(drag.cursor === 'grabbing', 'while dragging the piano its cursor is grabbing: ' + drag.cursor);
    ok(!p.errors.length, 'no page errors ' + p.errors); await c.close();
  }

  // Light mode: charcoal at rest, red over clickable things.
  {
    const [c, p] = await open({}, 'light'); const fill = () => p.evaluate(() => getComputedStyle(document.querySelector('#nib .f')).fill);
    ok((await fill()) === 'rgb(29, 31, 28)', 'light: the follower rests in charcoal ' + (await fill()));
    const [x, y] = await centre(p, '.actions .primary'); await p.mouse.move(x - 20, y); await p.mouse.move(x, y, { steps: 3 }); await p.waitForTimeout(350);
    ok((await fill()) === 'rgb(220, 38, 38)', 'light: turns red over a clickable control ' + (await fill()));
    await p.mouse.move(5, 5); await p.waitForTimeout(350); ok((await fill()) === 'rgb(29, 31, 28)', 'light: back to charcoal after leaving'); await c.close();
  }

  // Off for touch and reduced motion; click behaviour untouched.
  {
    const [c, p] = await open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } }, 'dark');
    const r = await p.evaluate(() => ({ cursor: getComputedStyle(document.documentElement).cursor, nib: getComputedStyle(document.querySelector('#nib')).display, link: getComputedStyle(document.querySelector('footer .social a')).cursor }));
    ok(!/url/.test(r.cursor) && r.nib === 'none' && !/url/.test(r.link), 'touch device: no custom cursor ' + JSON.stringify(r)); await p.touchscreen.tap(200, 300);
    ok(!(await p.evaluate(() => document.documentElement.classList.contains('nib-active'))), 'touch: never active'); await c.close();
    const [c2, p2] = await open({ reducedMotion: 'reduce' }, 'dark');
    const q = await p2.evaluate(() => ({ cursor: getComputedStyle(document.documentElement).cursor, link: getComputedStyle(document.querySelector('footer .social a')).cursor }));
    await p2.mouse.move(700, 400); const [x, y] = await centre(p2, '.actions .primary'); await p2.mouse.move(x, y, { steps: 3 }); await frame(p2);
    ok(!/url/.test(q.cursor) && !/url/.test(q.link) && !(await p2.evaluate(() => document.documentElement.classList.contains('nib-active'))), 'reduced motion: native cursors, follower off ' + JSON.stringify(q)); await c2.close();
    // Hotspot is where clicks land: the element under the tip gets the click.
    const [c3, p3] = await open({}, 'dark'); await p3.evaluate(() => { window.hit = null; document.addEventListener('click', (e) => { window.hit = e.target.closest('a,button')?.id || e.target.closest('a,button')?.textContent.trim().slice(0, 12); }, true); document.addEventListener('click', (e) => e.preventDefault(), true); });
    const [x3, y3] = await centre(p3, '#backtop'); await p3.mouse.move(x3, y3, { steps: 3 }); await frame(p3); await p3.waitForTimeout(250); await p3.mouse.click(x3, y3);
    ok((await p3.evaluate(() => window.hit)) === 'backtop', 'a click at the tip reaches the control under it (follower does not intercept)'); await c3.close();
  }
  await b.close(); done();
})().catch(crash);
