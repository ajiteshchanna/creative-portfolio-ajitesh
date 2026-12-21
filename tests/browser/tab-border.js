// Animated tab border: one orbiting dash on selected category tabs and Writings subtabs only.
// Usage: node tab-border.js
const path = require('node:path');
const { OUT, launch, serve, counter } = require('./helpers');
const { ok, done, crash } = counter('tab-border');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  const b = await launch(), base = await serve();
  const open = async (theme = 'dark', options = {}) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p); await p.waitForTimeout(400);
    return [c, p];
  };
  const state = (p) => p.evaluate(() => [...document.querySelectorAll('.category-tab,#panel-writing .writing-tab')].map((t) => {
    const o = t.querySelector(':scope>.tab-orbit'), r = o && o.querySelector('rect'), cs = r && getComputedStyle(r), os = o && getComputedStyle(o);
    return { id: t.id, sel: t.getAttribute('aria-selected'), has: !!o, shown: !!o && os.display !== 'none', anim: cs && cs.animationName, dur: cs && cs.animationDuration, stroke: cs && cs.stroke, w: cs && cs.strokeWidth, dash: cs && cs.strokeDasharray, aria: o && o.getAttribute('aria-hidden') };
  }));
  const rgb = (h) => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };

  for (const theme of ['dark', 'light']) {
    const [c, p] = await open(theme);
    await p.locator('#tab-writing').scrollIntoViewIfNeeded(); await frame(p);
    let s = await state(p);
    ok(s.length === 6, theme + ': 3 category tabs and 3 Writings subtabs carry the border ' + s.length);
    const selected = s.filter((x) => x.sel === 'true');
    ok(selected.length === 2 && selected.every((x) => x.shown && x.anim === 'tab-orbit' && x.dur === '4s'), theme + ': only the 2 selected tabs animate, 4 s revolution');
    ok(s.filter((x) => x.sel !== 'true').every((x) => !x.shown), theme + ': unselected tabs show nothing');
    ok(selected.every((x) => x.stroke === rgb(theme === 'dark' ? '#ffffff' : '#000000')), theme + ': dash is pure ' + (theme === 'dark' ? 'white' : 'black') + ' ' + selected[0].stroke);
    ok(selected.every((x) => x.w === '1.75px' && x.aria === 'true'), theme + ': 1.75px stroke, hidden from assistive technology');
    ok(selected.every((x) => /^9px,? 91px$/.test(x.dash) || x.dash.replace(/\s/g, '') === '9,91'), theme + ': single short dash ' + selected[0].dash);

    // Geometry follows the tab radius; no layout shift; no glow.
    const g = await p.evaluate(() => ['#tab-writing', '#' + document.querySelector('#panel-writing .writing-tab').id].map((sel) => {
      const t = document.querySelector(sel), o = t.querySelector('.tab-orbit'), r = o.querySelector('rect'), tb = t.getBoundingClientRect(), ob = o.getBoundingClientRect();
      return { rad: parseFloat(getComputedStyle(t).borderTopLeftRadius), rx: parseFloat(r.getAttribute('rx')), inset: [ob.left - tb.left, ob.top - tb.top, tb.right - ob.right, tb.bottom - ob.bottom], filter: getComputedStyle(r).filter, shadow: getComputedStyle(o).boxShadow };
    }));
    ok(g.every((x) => Math.abs(x.rad - x.rx - 0.875) < 0.01 && x.inset.every((v) => Math.abs(v - 0.875) < 0.02) && x.filter === 'none' && x.shadow === 'none'), theme + ': rounded path follows the tab radius, no glow ' + JSON.stringify(g.map((x) => [x.rad, x.rx])));

    const before = await p.evaluate(() => [...document.querySelectorAll('.category-tab,#panel-writing .writing-tab')].map((t) => { const r = t.getBoundingClientRect(); return [r.width, r.height].map((v) => +v.toFixed(2)); }));
    const bg = await p.evaluate(() => getComputedStyle(document.querySelector('#tab-writing')).backgroundColor);
    ok(true, theme + ': selected background ' + bg);

    // Orbit actually travels (offset changes over time) and is continuous.
    const o1 = await p.evaluate(() => getComputedStyle(document.querySelector('#tab-writing>.tab-orbit rect')).strokeDashoffset);
    await p.waitForTimeout(700);
    const o2 = await p.evaluate(() => getComputedStyle(document.querySelector('#tab-writing>.tab-orbit rect')).strokeDashoffset);
    ok(parseFloat(o1) !== parseFloat(o2) && parseFloat(o2) < parseFloat(o1) + 0.001 || parseFloat(o2) > parseFloat(o1), theme + ': dash moves ' + o1 + ' → ' + o2);
    const cw = await p.evaluate(() => { const r = document.querySelector('#tab-writing>.tab-orbit rect'), L = r.getTotalLength ? 1 : 0; const a = r.getAnimations()[0]; return { dir: a.effect.getKeyframes().map((k) => k.strokeDashoffset), fill: L }; });
    ok(cw.dir.join() === '0px,-100px' || /^0/.test(cw.dir[0]) && /^-100/.test(cw.dir[1]), theme + ': offset runs 0 → -100 (clockwise) ' + cw.dir);

    // Transfer on selection: category (click + keyboard) and Writings subtabs.
    await p.click('#tab-film'); await frame(p);
    s = await state(p); let sel = s.filter((x) => x.shown).map((x) => x.id);
    ok(sel.includes('tab-film') && !sel.includes('tab-writing'), theme + ': click moves the border to Short Films ' + sel);
    await p.focus('#tab-film'); await p.keyboard.press('ArrowRight'); await frame(p);
    s = await state(p); sel = s.filter((x) => x.shown).map((x) => x.id);
    ok(sel.includes('tab-music') && !sel.includes('tab-film') && sel.filter((i) => i.startsWith('tab-')).length === 1, theme + ': keyboard arrow moves it to Original Music ' + sel);
    await p.click('#tab-writing'); await frame(p);
    const subs = await p.$$eval('#panel-writing .writing-tab', (t) => t.map((x) => x.id));
    await p.click('#' + subs[1]); await frame(p);
    s = await state(p); sel = s.filter((x) => x.shown).map((x) => x.id);
    ok(sel.includes(subs[1]) && !sel.includes(subs[0]) && sel.filter((i) => subs.includes(i)).length === 1, theme + ': Writings subtab selection transfers ' + sel);
    const after = await p.evaluate(() => [...document.querySelectorAll('.category-tab,#panel-writing .writing-tab')].map((t) => { const r = t.getBoundingClientRect(); return [r.width, r.height].map((v) => +v.toFixed(2)); }));
    ok(JSON.stringify(before) === JSON.stringify(after), theme + ': no layout shift across selection changes');

    // Creative Archive filters: same animation, only the selected filter, transfers on change, no clipping or shift.
    await p.click('.gallery-trigger'); await frame(p); await p.waitForTimeout(400);
    const fs = () => p.evaluate(() => [...document.querySelectorAll('#archive-filters .writing-tab')].map((t) => { const r = t.querySelector(':scope>.tab-orbit rect'), cs = r && getComputedStyle(r), o = t.querySelector(':scope>.tab-orbit'); return { id: t.id, label: t.textContent.trim(), sel: t.getAttribute('aria-selected'), shown: !!o && getComputedStyle(o).display !== 'none', anim: cs && cs.animationName, dur: cs && cs.animationDuration, w: cs && cs.strokeWidth, dash: cs && cs.strokeDasharray.replace(/px|\s/g, ''), stroke: cs && cs.stroke, rx: o && o.querySelector('rect').getAttribute('rx'), size: [t.offsetWidth, t.offsetHeight] }; }));
    let a0 = await fs();
    ok(a0.length === 6 && a0.map((x) => x.label).join('|') === 'All|Films & Reels|Articles|Stories|Poetry|Music', theme + ': archive has the six filters ' + a0.map((x) => x.label));
    ok(a0.filter((x) => x.shown).length === 1 && a0[0].shown && a0[0].anim === 'tab-orbit' && a0[0].dur === '4s' && a0[0].w === '1.75px' && a0[0].dash === '9,91' && a0[0].stroke === rgb(theme === 'dark' ? '#ffffff' : '#000000'), theme + ': only the selected filter animates with the identical dash/thickness/speed/colour');
    ok(a0.every((x) => x.rx === '6.125'), theme + ': dash follows the 7px filter radius');
    const filtered = [];
    for (const i of [2, 5, 0]) {
      await p.click('#archive-filters .writing-tab >> nth=' + i); await frame(p);
      const a = await fs(); filtered.push(a.filter((x) => x.shown).map((x) => x.label).join());
      ok(a.filter((x) => x.shown).length === 1 && a[i].shown && a.every((x) => x.sel === String(x.shown)), theme + ': selecting "' + a[i].label + '" transfers the dash');
    }
    await p.focus('#archive-filters .writing-tab[aria-selected=true]'); await p.keyboard.press('ArrowRight'); await frame(p);
    let a1 = await fs();
    ok(a1[1].shown && a1.filter((x) => x.shown).length === 1 && a1[1].sel === 'true', theme + ': arrow-key navigation moves the dash');
    const cnt = await p.evaluate(() => document.querySelector('#archive-count').textContent);
    ok(/\d/.test(cnt) && (await p.locator('#grid > *').count()) > 0, theme + ': filtering still works (' + cnt + ')');
    ok(JSON.stringify(a0.map((x) => x.size)) === JSON.stringify(a1.map((x) => x.size)), theme + ': no layout shift in filters');
    const clip = await p.evaluate(() => { const bar = document.querySelector('#archive-filters'); return { sw: bar.scrollWidth <= bar.clientWidth + 1, page: document.documentElement.scrollWidth <= innerWidth }; });
    ok(clip.sw && clip.page, theme + ': no overflow in the filter bar');
    await p.screenshot({ path: path.join(OUT, `tab-border-archive-${theme}.png`), clip: { x: 0, y: 0, width: 1440, height: 420 } });
    await p.keyboard.press('Escape');

    // Focus indicator preserved; click sound; cursor.
    await p.click('#tab-writing'); await frame(p);
    await p.focus('#tab-writing'); await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab'); await frame(p);
    const ring = await p.evaluate(() => { const t = document.activeElement, cs = getComputedStyle(t); return { id: t.id, outline: cs.outlineStyle + ' ' + cs.outlineWidth, vis: t.matches(':focus-visible') }; });
    ok(ring.id === 'tab-writing' && ring.vis && ring.outline !== 'none 0px', theme + ': keyboard focus ring preserved ' + ring.outline);
    ok(p.errors.length === 0, theme + ': no page errors ' + p.errors);
    if (theme === 'dark' || theme === 'light') {
      const box = await p.evaluate(() => { const r = document.querySelector('.category-tabs').getBoundingClientRect(); return { x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 10), width: r.width + 20, height: r.height + 140 }; });
      await p.screenshot({ path: path.join(OUT, `tab-border-${theme}.png`), clip: { x: box.x, y: box.y, width: Math.min(box.width, 1440 - box.x), height: box.height } });
    }
    await c.close();
  }

  // Click sound + cursor: tabs still trigger the sound handler and the nib cursor.
  {
    const [c, p] = await open('dark');
    await p.addInitScript(() => {});
    const sound = await p.evaluate(() => { let n = 0; const AC = window.AudioContext || window.webkitAudioContext; const o = AC.prototype.createOscillator; AC.prototype.createOscillator = function () { n++; return o.apply(this, arguments); }; window.__osc = () => n; return true; });
    await p.click('#tab-music'); await p.waitForTimeout(150);
    ok((await p.evaluate(() => window.__osc())) > 0, 'category tab click still plays the click sound');
    const t = await p.locator('#tab-film').boundingBox(); await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2); await p.waitForTimeout(250);
    ok(await p.evaluate(() => document.documentElement.classList.contains('nib-active')), 'custom pen-nib cursor still activates over tabs');
    await c.close();
  }

  // Reduced motion: static dash, no animation.
  {
    const [c, p] = await open('dark', { reducedMotion: 'reduce' });
    const r = await p.evaluate(() => { const e = document.querySelector('#tab-writing>.tab-orbit rect'), cs = getComputedStyle(e); return { anim: cs.animationName, shown: getComputedStyle(e.parentNode).display, dash: cs.strokeDasharray, ani: e.getAnimations().length }; });
    await p.click('.gallery-trigger'); await frame(p); await p.waitForTimeout(300);
    const ra = await p.evaluate(() => { const e = document.querySelector('#archive-filters [aria-selected=true]>.tab-orbit rect'); return [getComputedStyle(e).animationName, e.getAnimations().length, getComputedStyle(e.parentNode).display]; });
    ok(ra[0] === 'none' && ra[1] === 0 && ra[2] !== 'none', 'reduced motion: archive dash static ' + ra);
    ok(r.anim === 'none' && r.shown !== 'none' && r.ani === 0, 'reduced motion: dash stays visible but static ' + JSON.stringify(r));
    await c.close();
  }
  // Mobile widths: no overflow.
  {
    const [c, p] = await open('light', { viewport: { width: 360, height: 800 } });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    ok(ov, 'no horizontal overflow at 360px');
    await p.click('.gallery-trigger'); await frame(p); await p.waitForTimeout(400);
    const m = await p.evaluate(() => { const bar = document.querySelector('#archive-filters'), t = [...bar.children], rows = new Set(t.map((x) => Math.round(x.getBoundingClientRect().top))).size; return { rows, fits: t.every((x) => x.getBoundingClientRect().right <= innerWidth && x.getBoundingClientRect().left >= 0), over: document.documentElement.scrollWidth <= innerWidth, sel: t.filter((x) => getComputedStyle(x.querySelector('.tab-orbit')).display !== 'none').length }; });
    ok(m.rows >= 2 && m.fits && m.over && m.sel === 1, 'archive filters wrap on 360px without clipping or overflow ' + JSON.stringify(m));
    await p.screenshot({ path: path.join(OUT, 'tab-border-archive-mobile.png') });
    await c.close();
  }
  await b.close(); done();
})().catch(crash);
