// Complete Creative Archive: all 33 works, filters, count, data-driven content, links, poem reader, lazy images,
// existing archives, carousel, accessibility and responsiveness. Usage: node archive.js
const { OUT, launch, serve, counter } = require('./helpers');
const axeSource = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('archive');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  const b = await launch(), base = await serve();
  const open = async (options = {}, theme = 'light', rewrite) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => localStorage.setItem('ac-theme', t), theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    if (rewrite) await c.route(base, async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: rewrite(await res.text()) }); });
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p);
    return [c, p];
  };
  const dom = (p, sel) => p.evaluate((q) => document.querySelector(q).click(), sel);
  const state = (p) => p.evaluate(() => ({
    open: document.querySelector('#gallery').open, cards: document.querySelectorAll('#grid > .card').length, count: document.querySelector('#archive-count').textContent,
    selected: [...document.querySelectorAll('#archive-filters [aria-selected=true]')].map((t) => t.textContent), tabs: [...document.querySelectorAll('#archive-filters [role=tab]')].map((t) => t.textContent),
    labels: [...document.querySelectorAll('#grid > .card')].map((c) => c.getAttribute('aria-label')), soon: !!document.querySelector('#grid .music-soon'),
    hrefs: [...document.querySelectorAll('#grid > a.card')].map((a) => a.getAttribute('href')), types: [...document.querySelectorAll('#grid > .card .muted')].map((m) => m.textContent) }));
  const pick = (p, key) => p.evaluate((k) => document.querySelector('#archive-tab-' + k).click(), key);
  const data = (p) => p.evaluate(() => ({ films: films.map((f) => f.url), articles: writingCollections.articles.items.map((f) => f.url), stories: writingCollections.stories.items.map((f) => f.url), poems: poems.map((x) => x.title), selected: selectedWork.length }));

  {
    const [c, p] = await open(); const d = await data(p);
    ok(d.films.length === 6 && d.articles.length === 7 && d.stories.length === 7 && d.poems.length === 9, 'the data holds 6 films, 7 articles, 7 stories, 9 poems: ' + [d.films.length, d.articles.length, d.stories.length, d.poems.length]);
    // Both entry points open the same archive.
    for (const [name, sel] of [['Explore my work', '.actions .gallery-trigger'], ['Selected Work "View all"', '.controls .gallery-trigger']]) {
      await dom(p, sel); await p.waitForTimeout(400); const s = await state(p);
      ok(s.open && s.cards === 33 && s.count === '33 works' && s.selected.join() === 'All', `${name} opens the complete archive on All: ${s.cards} cards, "${s.count}", selected ${s.selected}`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    }
    await dom(p, '.controls .gallery-trigger'); await p.waitForTimeout(400); let s = await state(p);
    ok(s.tabs.join() === 'All,Films & Reels,Articles,Stories,Poetry,Music', 'filters: ' + s.tabs);
    ok(new Set(s.labels).size === 33 && s.labels.every(Boolean), 'all 33 works are unique (no duplicates)');
    const kinds = s.types.reduce((m, t) => ((m[t] = (m[t] || 0) + 1), m), {});
    ok(JSON.stringify(kinds) === JSON.stringify({ 'Short Film': 6, Article: 7, 'Original Story': 7, Poetry: 9, 'Original Music': 4 }), 'works by type ' + JSON.stringify(kinds));
    ok(new Set(s.hrefs).size === 20 && [...d.films, ...d.articles, ...d.stories].every((u) => s.hrefs.includes(u)), 'every film, article and story link is present exactly once');
    // Filters and dynamic count.
    for (const [key, label, n, text] of [['films', 'Films & Reels', 6, '6 works'], ['articles', 'Articles', 7, '7 works'], ['stories', 'Stories', 7, '7 works'], ['poetry', 'Poetry', 9, '9 works'], ['all', 'All', 33, '33 works']]) {
      await pick(p, key); await frame(p); s = await state(p);
      ok(s.cards === n && s.count === text && s.selected.join() === label && !s.soon, `${label}: ${s.cards} cards, "${s.count}"`);
    }
    await pick(p, 'music'); await frame(p); s = await state(p);
    ok(s.cards === 4 && !s.soon && s.count === '4 works' && s.selected.join() === 'Music', 'Music: the four tracks, counted');
    await pick(p, 'films'); await frame(p); s = await state(p);
    ok(JSON.stringify(s.hrefs) === JSON.stringify(d.films), 'Films filter: destinations match the film list, in order');
    // Link attributes and destinations.
    const links = await p.evaluate(() => [...document.querySelectorAll('#grid > a.card')].map((a) => [a.target, a.rel, /(opens .* in a new tab|play video from .*)\)$/.test(a.getAttribute('aria-label'))]));
    ok(links.every(([t, r, l]) => t === '_blank' && /noopener/.test(r) && l), 'external links open in a new tab with noopener and a descriptive label');
    // Keyboard: tablist arrow keys, Home and End.
    await p.evaluate(() => document.querySelector('#archive-tab-films').focus());
    await p.keyboard.press('ArrowRight'); s = await state(p); ok(s.selected.join() === 'Articles' && s.cards === 7, 'ArrowRight moves to Articles');
    await p.keyboard.press('End'); s = await state(p); ok(s.selected.join() === 'Music', 'End goes to Music');
    await p.keyboard.press('Home'); s = await state(p); ok(s.selected.join() === 'All' && s.cards === 33, 'Home goes to All');
    ok(await p.evaluate(() => [...document.querySelectorAll('#archive-filters [role=tab]')].map((t) => t.tabIndex).join()) === '0,-1,-1,-1,-1,-1', 'roving tabindex');
    // Poem reader from the archive.
    await pick(p, 'poetry'); await frame(p);
    await dom(p, '#grid > button.card'); await p.waitForTimeout(500);
    const reader = await p.evaluate(() => ({ open: document.querySelector('#poem-reader').open, title: document.querySelector('#poem-title').textContent, next: !document.querySelector('#poem-next').disabled, prev: document.querySelector('#poem-prev').disabled }));
    ok(reader.open && reader.title === d.poems[0] && reader.next && reader.prev, 'a poem card opens the poem reader: ' + reader.title);
    await p.evaluate(() => document.querySelector('#poem-next').click()); await p.waitForTimeout(200);
    ok((await p.evaluate(() => document.querySelector('#poem-title').textContent)) === d.poems[1], 'the reader still moves through all poems');
    await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    s = await state(p); ok(s.open && s.selected.join() === 'Poetry' && s.cards === 9, 'closing the reader returns to the archive, filter kept');
    // Reopening resets to All and the top.
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); await dom(p, '.actions .gallery-trigger'); await p.waitForTimeout(400); s = await state(p);
    ok(s.selected.join() === 'All' && s.cards === 33, 'reopening starts on All again'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    // Carousel and existing archives untouched.
    ok(d.selected === 5 && (await p.evaluate(() => document.querySelectorAll('#rail .card').length)) === 5, 'the Selected Work carousel keeps its five curated projects');
    for (const [name, prep, sel, count] of [['Films', () => dom(p, '#tab-film'), '#panel-film .media-view-all', 6], ['Articles', async () => { await dom(p, '#tab-writing'); await dom(p, '#writing-tab-articles'); }, '#writing-articles .media-view-all', 7],
      ['Stories', () => dom(p, '#writing-tab-stories'), '#writing-stories .media-view-all', 7], ['Poems', () => dom(p, '#writing-tab-poetry'), '#writing-poetry .media-view-all', 9]]) {
      await prep(); await dom(p, sel); await p.waitForTimeout(400);
      const a = await p.evaluate(() => ({ open: document.querySelector('#media-archive').open, n: document.querySelectorAll('#media-archive-grid > *').length, title: document.querySelector('#media-archive-title').textContent }));
      ok(a.open && a.n === count, `existing "${name}" archive still works: ${a.title}, ${a.n} cards`); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    }
    ok(!p.errors.length, 'no page errors ' + p.errors); await c.close();
  }

  // A work added to an existing list appears without any other edit.
  {
    const [c, p] = await open({}, 'light', (html) => html
      .replace('const films=[', 'const films=[\n {title:"Future Film",cover:"films/junoon",platform:"Instagram",url:"https://example.com/future-film"},')
      .replace('const musicPlayer=', 'tracks.push({title:"Future Track",cover:"films/junoon",platform:"Spotify",url:"https://example.com/future-track"});\nconst musicPlayer='));
    await dom(p, '.controls .gallery-trigger'); await p.waitForTimeout(400); let s = await state(p);
    ok(s.cards === 35 && s.count === '35 works' && s.labels.some((l) => /Future Film/.test(l)) && s.labels.some((l) => /Future Track/.test(l)), `a new film and a new track appear in All (${s.count})`);
    await pick(p, 'films'); s = await state(p); ok(s.cards === 7 && s.count === '7 works', 'the Films filter counts the new film');
    await pick(p, 'music'); s = await state(p); ok(s.cards === 5 && !s.soon && s.count === '5 works', 'Music shows the added track with the four');
    await c.close();
  }

  // Cards: lazy images, optimized assets, hover blur, sounds.
  {
    const [c, p] = await open({}, 'dark'); await p.evaluate(() => { window.calls = 0; const f = window.clickSound; window.clickSound = (...a) => { window.calls++; return f(...a); }; });
    await dom(p, '.controls .gallery-trigger'); await p.waitForTimeout(600);
    const imgs = await p.evaluate(() => [...document.querySelectorAll('#grid .art img')].map((i) => ({ lazy: i.loading, src: i.currentSrc || i.src, done: i.complete && i.naturalWidth > 0, srcset: i.srcset })));
    ok(imgs.length === 29 && imgs.every((i) => i.lazy === 'lazy' && /assets\/optimized\/.+-(640|1280)\.webp/.test(i.srcset)), 'all 29 covers are lazy-loaded optimized WebP');
    ok(imgs.filter((i) => i.done).length < 29, `not everything loads at once (${imgs.filter((i) => i.done).length} of 29 loaded on opening)`);
    const before = await p.evaluate(() => window.calls); await pick(p, 'articles'); await p.evaluate(() => document.querySelector('#archive-tab-stories').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await p.waitForTimeout(100);
    ok((await p.evaluate(() => window.calls)) > before, 'filter clicks play the interaction sound');
    await pick(p, 'all'); await p.waitForTimeout(200);
    const [x, y] = await p.evaluate(() => { const r = document.querySelectorAll('#grid > .card')[1].querySelector('.art').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.mouse.move(x, y, { steps: 3 }); await p.waitForTimeout(500);
    const blur = await p.evaluate(() => { const cs = [...document.querySelectorAll('#grid > .card')]; return [getComputedStyle(cs[0]).opacity, getComputedStyle(cs[0]).filter, getComputedStyle(cs[1]).opacity]; });
    ok(+blur[0] < 0.5 && /blur/.test(blur[1]) && blur[2] === '1', 'hover blurs the other cards, as in the other grids ' + blur);
    const type = await p.evaluate(() => { const f = (s) => getComputedStyle(document.querySelector(s)); return [f('#grid .card-foot').fontSize, f('#grid .card-foot').fontFamily.slice(0, 20), f('#archive-filters .writing-tab').fontSize, f('#gallery .modal-head h2').fontFamily.slice(0, 20)]; });
    ok(type[0] === '14px' && type[2] === '12px' && /PortfolioDisplay/.test(type[3]), 'typography matches the existing archive and tabs ' + type); await c.close();
  }

  // Responsiveness, themes and accessibility.
  for (const [w, h, cols] of [[320, 568, 1], [390, 844, 1], [768, 1024, 2], [1440, 900, 2]]) for (const theme of ['light', 'dark']) {
    const [c, p] = await open({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800, deviceScaleFactor: w < 800 ? 2 : 1 }, theme);
    await dom(p, '.controls .gallery-trigger'); await p.waitForTimeout(500);
    const m = await p.evaluate(() => { const d = document.querySelector('#gallery'), grid = document.querySelector('#grid'), cs = [...grid.querySelectorAll('.card')], tops = [...new Set(cs.map((x) => Math.round(x.getBoundingClientRect().top + scrollY)))];
      const bar = document.querySelector('.archive-bar').getBoundingClientRect(), tabs = [...document.querySelectorAll('#archive-filters .writing-tab')].map((t) => t.getBoundingClientRect());
      return { overflow: d.scrollWidth - d.clientWidth, page: document.documentElement.scrollWidth - innerWidth, cols: Math.round(cs.length / tops.length), tabsIn: tabs.every((t) => t.left >= bar.left - 1 && t.right <= innerWidth), foot: cs.every((x) => x.querySelector('.card-foot').scrollWidth <= x.querySelector('.card-foot').clientWidth + 1), width: d.getBoundingClientRect().width, vw: innerWidth }; });
    ok(m.overflow <= 0 && m.page <= 0 && m.tabsIn && m.foot && m.width <= m.vw, `${w}px ${theme}: no overflow, filters fit, card labels fit ${JSON.stringify(m)}`);
    const colCount = await p.evaluate(() => getComputedStyle(document.querySelector('#grid')).gridTemplateColumns.split(' ').length);
    ok(colCount === cols, `${w}px: ${cols} column(s) like the existing grid (${colCount})`);
    if ((w === 1440 || w === 390) && theme === 'light') await p.screenshot({ path: `${OUT}/archive-${w === 1440 ? 'desktop' : 'mobile'}-${theme}.png` });
    if ((w === 1440 || w === 390) && theme === 'dark') { await pick(p, 'music'); await p.waitForTimeout(200); await p.screenshot({ path: `${OUT}/archive-${w === 1440 ? 'desktop' : 'mobile'}-music-${theme}.png` }); await pick(p, 'all'); }
    if (w === 1440) {
      await p.addScriptTag({ content: axeSource });
      const found = await p.evaluate(() => axe.run(document.querySelector('#gallery'), { resultTypes: ['violations'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).slice(0, 3))));
      ok(!found.length, `axe on the archive (${theme}): ${found}`);
    }
    await c.close();
  }
  await b.close(); done();
})().catch(crash);
