// Original Music player: lazy loading, the four tracks, controls, seeking, transitions, live visualiser, themes, layout,
// Creative Archive integration, video exclusivity and cleanup. Audio is really decoded and played (output muted by the browser).
// Usage: node music-player.js
const fs = require('node:fs');
const path = require('node:path');
const { OUT, launch, serve, counter } = require('./helpers');
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { ok, done, crash } = counter('music-player');
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  const b = await launch(), base = await serve();
  const open = async (theme = 'dark', options = {}) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    await c.addInitScript((t) => {
      localStorage.setItem('ac-theme', t);
      const raf = window.requestAnimationFrame.bind(window); window.__waves = 0;
      window.requestAnimationFrame = (fn) => raf((ts) => { if (fn.name === 'waveFrame') window.__waves++; fn(ts); });
    }, theme);
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.audio = [];
    p.on('pageerror', (e) => p.errors.push(e.message)); p.on('request', (r) => /\.mp3/.test(r.url()) && p.audio.push(r.url().split('/').pop()));
    await p.goto(base, { waitUntil: 'networkidle' }); await frame(p);
    return [c, p];
  };
  const state = (p) => p.evaluate(() => { const s = musicPlayer.sound, q = (c) => musicPlayer.el.querySelector(c); return { index: musicPlayer.index, paused: s.paused, time: s.currentTime, duration: s.duration, src: (s.getAttribute('src') || '').split('/').pop(), title: q('.player-title').textContent, by: q('.player-by').textContent,
    play: q('.player-play').getAttribute('aria-label'), now: q('.player-now').textContent, length: q('.player-length').textContent, seek: +q('.player-position').value, repeat: q('.player-repeat').getAttribute('aria-label'), current: [...musicPlayer.el.querySelectorAll('[aria-current=true]')].map((e) => +e.dataset.track), drawing: musicPlayer.drawing, levels: musicPlayer.levels, volume: s.volume, error: q('.player-error').textContent }; });
  // Painted wave pixels: vertical extent and dominant colour.
  const waves = (p) => p.evaluate(() => { const c = musicPlayer.el.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let y0 = 1e9, y1 = -1; const rgb = {}; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { const y = Math.floor((i - 3) / 4 / c.width); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (d[i] > 200) { const k = [d[i - 3], d[i - 2], d[i - 1]].join(); rgb[k] = (rgb[k] || 0) + 1; } }
    const top = Object.entries(rgb).sort((a, b) => b[1] - a[1])[0]; return { height: y1 < 0 ? 0 : y1 - y0 + 1, rgb: top && top[0].split(',').map(Number) }; });
  const showMusic = async (p) => { await p.click('#tab-music'); await p.locator('.player').scrollIntoViewIfNeeded(); await p.waitForTimeout(500); };
  const waitFor = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000 });

  {
    const [c, p] = await open();
    await p.waitForTimeout(500);
    ok(p.audio.length === 0, 'no audio is requested on page load');
    await showMusic(p);
    let s = await state(p);
    ok(p.audio.length === 0 && s.paused && s.src === '', 'opening the Music tab requests nothing and does not autoplay');
    ok(s.title === 'Beat Loop 01' && s.by === 'Producer: Ajitesh Channa' && s.length === '0:28' && !(await p.textContent('#panel-music')).includes('Coming Soon'), 'player replaces Coming Soon');
    ok((await waves(p)).height <= 3, 'flat line before playing');
    await p.click('.player-play'); await waitFor(p, () => musicPlayer.sound.currentTime > 0.4);
    s = await state(p);
    ok(!s.paused && s.play === 'Pause' && s.src === 'beat-loop-01.mp3' && new Set(p.audio).size === 1, 'play loads only the first track ' + [...new Set(p.audio)]);
    // All four tracks really decode and play.
    const expected = [28, 10, 24, 24];
    for (let i = 0; i < 4; i++) {
      await p.locator('.playlist button').nth(i).click(); if (i === 0 && (await state(p)).paused) await p.click('.player-play');
      await waitFor(p, () => musicPlayer.sound.currentTime > 0.3 && !musicPlayer.sound.paused); s = await state(p);
      ok(s.title === `Beat Loop 0${i + 1}` && s.src === `beat-loop-0${i + 1}.mp3` && s.current.join() === String(i) && Math.abs(s.duration - expected[i]) < 0.6 && !s.error, `track ${i + 1} plays; duration ${s.duration.toFixed(2)}s; highlighted`);
    }
    // The visualiser follows the sound.
    await p.locator('.playlist button').nth(0).click(); await waitFor(p, () => musicPlayer.sound.currentTime > 1);
    const seen = []; for (let i = 0; i < 8; i++) { await p.waitForTimeout(170); seen.push(await p.evaluate(() => { const d = new Uint8Array(musicPlayer.analyser.frequencyBinCount); musicPlayer.analyser.getByteFrequencyData(d); return [d.reduce((a, v) => a + v, 0), ...musicPlayer.levels]; })); }
    ok(seen.every((v) => v[0] > 0) && Math.max(...seen.map((v) => v[1])) > 0.1, 'analyser receives the signal and drives the waves (peak level ' + Math.max(...seen.map((v) => v[1])).toFixed(2) + ')');
    ok(new Set(seen.map((v) => v.slice(1).map((x) => x.toFixed(3)).join())).size >= 6, 'wave levels change with the music');
    let w = await waves(p);
    ok(w.height > 20 && w.rgb && w.rgb.every((v, i) => Math.abs(v - [200, 166, 106][i]) <= 4), `dark: champagne-gold waves ${w.rgb} on black, ${w.height}px tall`);
    await p.screenshot({ path: path.join(OUT, 'music-dark-playing.png'), clip: await p.locator('.player').boundingBox() });
    // Silence really gives a flat wave: the response is from the audio, not an animation.
    await p.evaluate(() => { musicPlayer.sound.muted = true; }); await p.waitForTimeout(1200); const quiet = Math.max(...(await state(p)).levels);
    await p.evaluate(() => { musicPlayer.sound.muted = false; }); await p.waitForTimeout(500);
    ok(quiet < 0.02, 'with the signal muted the waves flatten while the track keeps running (' + quiet.toFixed(3) + ')');
    // Pause settles and stops drawing.
    await p.click('.player-play'); await p.waitForTimeout(1200); s = await state(p); const n0 = await p.evaluate(() => window.__waves); await p.waitForTimeout(400);
    ok(s.paused && !s.drawing && s.levels.every((v) => v === 0) && (await waves(p)).height <= 3 && (await p.evaluate(() => window.__waves)) === n0, 'paused: settles to a flat line and stops rendering');
    // Seeking.
    await p.locator('.player-position').focus(); const t0 = (await state(p)).time; await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); s = await state(p);
    ok(s.time > t0 && s.seek > 0, 'keyboard seek moves forward');
    const box = await p.locator('.player-position').boundingBox(); await p.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2); await p.waitForTimeout(300); s = await state(p);
    ok(Math.abs(s.time / s.duration - 0.75) < 0.05 && s.now === '0:21', `clicking the seek bar jumps to 75% (${s.time.toFixed(1)}s, "${s.now}")`);
    await p.keyboard.press('Escape'); await p.evaluate(() => { musicPlayer.select(1, false); });
    await p.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2); s = await state(p);
    ok(s.src === '' && Math.abs(s.seek - 500) < 15 && (s.now === '0:04' || s.now === '0:05'), 'seeking a track not yet requested loads nothing and remembers the position');
    await p.click('.player-play'); await waitFor(p, () => musicPlayer.sound.currentTime > 5); ok((await state(p)).time < 6.5, 'and starts from there');
    // Previous, next, wrap, restart.
    await p.click('.player-next'); await waitFor(p, () => !musicPlayer.sound.paused); ok((await state(p)).index === 2, 'next');
    await p.click('.player-prev'); ok((await state(p)).index === 1, 'previous');
    await p.click('.player-next'); await p.click('.player-next'); await p.click('.player-next'); ok((await state(p)).index === 0, 'next wraps round');
    await p.click('.player-prev'); ok((await state(p)).index === 3, 'previous wraps round');
    await waitFor(p, () => musicPlayer.sound.duration > 0); await p.evaluate(() => { musicPlayer.sound.currentTime = 8; }); await p.click('.player-prev'); s = await state(p); ok(s.index === 3 && s.time < 1, 'previous after 3s restarts the track');
    // Automatic transitions and repeat.
    const finish = async (i) => { await p.evaluate((n) => musicPlayer.select(n, true), i); await waitFor(p, () => musicPlayer.sound.duration > 0 && !musicPlayer.sound.paused); await p.evaluate(() => { musicPlayer.sound.currentTime = musicPlayer.sound.duration - 0.25; }); await p.waitForTimeout(1100); return state(p); };
    s = await finish(0); ok(s.index === 1 && !s.paused && s.current.join() === '1', 'repeat off: the next track starts automatically');
    s = await finish(3); ok(s.index === 3 && s.paused && s.time === 0 && s.play === 'Play', 'repeat off: stops after the last track');
    await p.waitForTimeout(900); ok(!(await state(p)).drawing, 'finished: rendering stops');
    await p.click('.player-repeat'); ok((await state(p)).repeat === 'Repeat: all tracks', 'repeat all');
    s = await finish(3); ok(s.index === 0 && !s.paused, 'repeat all: the last track is followed by the first');
    await p.click('.player-repeat'); ok((await state(p)).repeat === 'Repeat: this track', 'repeat one');
    s = await finish(1); ok(s.index === 1 && !s.paused && s.time < 2, 'repeat one: the same track starts again');
    await p.click('.player-repeat'); ok((await state(p)).repeat === 'Repeat: off', 'repeat off again');
    // Volume.
    await p.locator('.player-volume input').focus(); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); s = await state(p);
    ok(Math.abs(s.volume - 0.78) < 0.001 && (await p.evaluate(() => localStorage.getItem('ac-volume'))) === '78', 'volume by keyboard, remembered');
    // Off screen and hidden tab.
    await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); }); await p.waitForTimeout(400); let a = await p.evaluate(() => window.__waves); await p.waitForTimeout(300);
    ok((await p.evaluate(() => window.__waves)) === a && !(await state(p)).paused, 'off screen: music continues, drawing stops');
    await p.locator('.player').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); ok((await state(p)).drawing, 'drawing resumes on return');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    a = await p.evaluate(() => window.__waves); await p.waitForTimeout(300); ok((await p.evaluate(() => window.__waves)) === a, 'hidden tab: drawing stops');
    await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    // Theme switching while playing.
    await p.evaluate(() => document.querySelector('#light').click()); await p.locator('.player').scrollIntoViewIfNeeded(); await p.waitForTimeout(700); w = await waves(p);
    ok(w.rgb && w.rgb.every((v) => v <= 3), 'light: black waves ' + w.rgb);
    await p.screenshot({ path: path.join(OUT, 'music-light-playing.png'), clip: await p.locator('.player').boundingBox() });
    // Video viewer stops the music; leaving the tab does too.
    ok(!(await state(p)).paused, 'music is playing'); await p.locator('#rail a.card[data-video]').first().click(); await p.waitForTimeout(300);
    ok((await state(p)).paused, 'opening a video pauses the music'); await p.click('#video-viewer .close'); await p.waitForTimeout(300); ok((await state(p)).paused, 'and it stays paused');
    await showMusic(p); await p.click('.player-play'); await p.waitForTimeout(300); await p.click('#tab-writing'); await p.waitForTimeout(300);
    ok((await state(p)).paused, 'leaving the Music tab stops playback');
    await showMusic(p);
    // Keyboard: Space/Enter on the controls.
    await p.focus('.player-play'); await p.keyboard.press('Space'); await p.waitForTimeout(250); const k1 = !(await state(p)).paused; await p.keyboard.press('Enter'); await p.waitForTimeout(250);
    ok(k1 && (await state(p)).paused, 'play/pause works from the keyboard');
    await p.evaluate(axeSource);
    const axe = await p.evaluate(() => axe.run('#panel-music').then((r) => r.violations.map((v) => v.id)));
    ok(axe.length === 0, 'axe clean on the player ' + axe);
    ok(p.errors.length === 0, 'no page errors ' + p.errors);
    await c.close();
  }

  // Creative Archive and the shared player.
  {
    const [c, p] = await open();
    await p.click('.actions .gallery-trigger'); await p.waitForTimeout(400);
    const all = await p.evaluate(() => [document.querySelectorAll('#grid > .card').length, document.querySelector('#archive-count').textContent]);
    ok(all.join() === '33,33 works' && p.audio.length === 0, 'archive All: ' + all + ', nothing downloaded');
    await p.click('#archive-tab-music'); await p.waitForTimeout(300);
    ok((await p.evaluate(() => [document.querySelectorAll('#grid > button.card').length, document.querySelector('#archive-count').textContent, document.querySelector('#grid').textContent.includes('Coming Soon')])).join() === '4,4 works,false', 'Music filter: four cards, "4 works"');
    await p.screenshot({ path: path.join(OUT, 'music-archive.png') });
    await p.locator('#grid > button.card').nth(2).click(); await waitFor(p, () => musicPlayer.sound.currentTime > 0.3);
    let s = await state(p);
    ok((await p.evaluate(() => document.querySelector('#music-dialog').open && document.querySelector('#music-dialog').contains(musicPlayer.el) && document.querySelectorAll('.player').length === 1)) && s.index === 2 && !s.paused, 'a music card opens the one shared player and plays that track');
    await p.waitForTimeout(700); ok((await waves(p)).height > 10, 'waves move in the dialog');
    await p.screenshot({ path: path.join(OUT, 'music-dialog-dark.png') });
    await p.click('#music-dialog .close'); await p.waitForTimeout(400); s = await state(p);
    ok(s.paused && (await p.evaluate(() => document.querySelector('#gallery').open && document.querySelector('#archive-tab-music').getAttribute('aria-selected') === 'true' && document.querySelector('#panel-music').contains(musicPlayer.el) && document.activeElement.matches('#grid > button.card'))), 'closing: music stops, archive and filter remain, focus returns, player goes home');
    await p.click('#gallery .close'); await p.waitForTimeout(300);
    // With the Music tab showing, the same player keeps its state across both places.
    await showMusic(p); s = await state(p); ok(s.index === 2 && s.title === 'Beat Loop 03', 'Music tab shows the same track');
    await p.click('.player-play'); await waitFor(p, () => !musicPlayer.sound.paused);
    await p.evaluate(() => document.querySelector('.actions .gallery-trigger').click()); await p.waitForTimeout(300); await p.click('#archive-tab-music');
    await p.locator('#grid > button.card').nth(2).click(); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    s = await state(p); ok(!s.paused && s.index === 2, 'opened from the archive and closed while the tab shows the player: playback continues');
    ok(p.errors.length === 0, 'no page errors ' + p.errors);
    await c.close();
  }

  // Responsive.
  for (const theme of ['dark', 'light']) for (const width of [768, 390, 320]) {
    const [c, p] = await open(theme, { viewport: { width, height: 800 }, hasTouch: width < 500, isMobile: width < 500 });
    await showMusic(p); await p.click('.player-play'); await waitFor(p, () => musicPlayer.sound.currentTime > 0.8);
    const g = await p.evaluate(() => { const r = musicPlayer.el.getBoundingClientRect(); return { over: document.documentElement.scrollWidth <= innerWidth, inside: [...musicPlayer.el.querySelectorAll('button,input,canvas')].every((e) => { const b = e.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; }), small: [...musicPlayer.el.querySelectorAll('.player-controls button')].every((e) => e.offsetWidth >= 40) }; });
    ok(g.over && g.inside && g.small, `${theme} ${width}px: fits, no overflow, 40px controls`);
    if (width !== 768) await p.screenshot({ path: path.join(OUT, `music-${theme}-${width}.png`) });
    await p.evaluate(() => musicPlayer.pause()); await p.evaluate(() => document.querySelector('.actions .gallery-trigger').click()); await p.waitForTimeout(300); await p.click('#archive-tab-music'); await p.locator('#grid > button.card').nth(0).click(); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const d = document.querySelector('#music-dialog'), r = d.getBoundingClientRect(); return d.scrollWidth <= d.clientWidth && r.left >= 0 && r.right <= innerWidth; }), `${theme} ${width}px: player dialog fits`);
    await c.close();
  }
  // Reduced motion: a still picture.
  {
    const [c, p] = await open('dark', { reducedMotion: 'reduce' });
    await showMusic(p); await p.click('.player-play'); await waitFor(p, () => musicPlayer.sound.currentTime > 0.5);
    const a = await p.evaluate(() => musicPlayer.el.querySelector('canvas').toDataURL()); const n = await p.evaluate(() => window.__waves); await p.waitForTimeout(700);
    ok(a === (await p.evaluate(() => musicPlayer.el.querySelector('canvas').toDataURL())) && (await p.evaluate(() => window.__waves)) === n && (await waves(p)).height > 10, 'reduced motion: static waves while playing, no animation loop');
    await p.click('.player-play'); await p.waitForTimeout(300); ok((await waves(p)).height <= 3, 'reduced motion: flat when paused');
    await c.close();
  }
  await b.close(); done();
})().catch(crash);
