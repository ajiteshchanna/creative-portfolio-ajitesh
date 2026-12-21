// Seeking in the Original Music player, checked against audio.currentTime: click and drag, forward and back, playing and paused,
// before the file is requested, all four tracks, through both the test server and the local dev server, and without range support.
// Usage: node music-seek.js
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { root, launch, serve, counter } = require('./helpers');
const { createServer } = require('../../scripts/dev-server.js');
const { ok, done, crash } = counter('music-seek');
const listen = (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => { server.unref(); r(`http://127.0.0.1:${server.address().port}/`); }));
// A plain server that ignores Range headers, like the dev server before this feature or `py -m http.server`.
const noRange = () => listen(http.createServer((req, res) => {
  const name = req.url.split('?')[0], file = path.join(root, 'dist', name === '/' ? 'index.html' : name);
  fs.readFile(file, (error, data) => { if (error) { res.statusCode = 404; return res.end(); } res.setHeader('Content-Type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mp3': 'audio/mpeg' }[path.extname(file)] || 'application/octet-stream'); res.end(data); });
}));

(async () => {
  const b = await launch();
  const open = async (base) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub' }));
    const p = await c.newPage(); p.setDefaultTimeout(8000); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message));
    await p.goto(base, { waitUntil: 'networkidle' }); await p.click('#tab-music'); await p.locator('.player').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
    // Records every reload of the audio element, so a seek that reloads the source is caught.
    await p.evaluate(() => { window.__loads = 0; musicPlayer.sound.addEventListener('loadstart', () => window.__loads++); });
    return [c, p];
  };
  const s = (p) => p.evaluate(() => { const a = musicPlayer.sound, q = (x) => musicPlayer.el.querySelector(x); return { t: a.currentTime, d: a.duration, paused: a.paused, src: a.getAttribute('src'), loads: window.__loads, now: q('.player-now').textContent, seek: +q('.player-position').value, note: q('.player-error').textContent }; });
  const at = async (p, ratio) => { const r = await p.locator('.player-position').boundingBox(); return [r.x + 8 + (r.width - 16) * ratio, r.y + r.height / 2]; };
  const click = async (p, ratio) => { await p.mouse.click(...(await at(p, ratio))); await p.waitForTimeout(250); };
  const drag = async (p, from, to) => { await p.mouse.move(...(await at(p, from))); await p.mouse.down(); await p.mouse.move(...(await at(p, to)), { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(250); };
  // The thumb is 16px wide, so a position is exact to a few per cent of the track.
  const near = (v, ratio, playing) => v.t >= ratio * v.d - 0.8 && v.t <= ratio * v.d + (playing ? 1.4 : 0.8);
  const synced = (v) => Math.abs(v.seek / 1000 - v.t / v.d) < 0.06 && Math.abs(Number(v.now.split(':')[1]) - v.t) < 1.6;

  for (const [server, base] of [['test server', await serve()], ['dev server', await listen(createServer())]]) {
    const [c, p] = await open(base);
    for (let i = 0; i < 4; i++) {
      const tag = `${server}, track ${i + 1}`;
      await p.locator('.playlist button').nth(i).click(); await p.waitForFunction(() => !musicPlayer.sound.paused && musicPlayer.sound.currentTime > 0.3);
      const loads = (await s(p)).loads;
      for (const [how, run, ratio] of [['click forward', () => click(p, 0.7), 0.7], ['click backward', () => click(p, 0.2), 0.2], ['drag forward', () => drag(p, 0.2, 0.6), 0.6], ['drag backward', () => drag(p, 0.6, 0.3), 0.3]]) {
        await run(); const v = await s(p);
        ok(near(v, ratio, true) && !v.paused && synced(v), `${tag}, playing, ${how}: currentTime ${v.t.toFixed(2)} of ${v.d.toFixed(0)}s, shows ${v.now}, ${v.paused ? 'paused' : 'playing'}`);
      }
      const before = (await s(p)).t; await p.waitForTimeout(500); ok((await s(p)).t > before, tag + ': keeps playing on from there');
      await p.click('.player-play'); await p.waitForTimeout(150);
      await click(p, 0.75); let v = await s(p); ok(v.paused && near(v, 0.75) && synced(v), `${tag}, paused, click: stays paused at ${v.t.toFixed(2)}`);
      await drag(p, 0.75, 0.4); v = await s(p); ok(v.paused && near(v, 0.4) && synced(v), `${tag}, paused, drag: stays paused at ${v.t.toFixed(2)}`);
      const held = v.t; await p.click('.player-play'); await p.waitForTimeout(600); v = await s(p);
      ok(!v.paused && v.t >= held && v.t < held + 1.5, `${tag}: resumes from the chosen position (${held.toFixed(2)} → ${v.t.toFixed(2)})`);
      ok((await s(p)).loads === loads, tag + ': the source is never reloaded by seeking');
      await p.click('.player-play');
    }
    // Before the file has been requested, and while its metadata is still loading.
    await p.evaluate(() => musicPlayer.select(0, false)); await click(p, 0.5); let v = await s(p);
    ok(!v.src && v.paused && Math.abs(v.seek - 500) < 40, server + ': seeking an unrequested track loads nothing');
    await p.click('.player-play'); await p.waitForFunction(() => musicPlayer.sound.currentTime > 1); v = await s(p);
    ok(v.t > 13 && v.t < 16, `${server}: play then starts at the chosen position (${v.t.toFixed(2)})`);
    await p.evaluate(() => { musicPlayer.select(1, false); musicPlayer.el.querySelector('.player-play').click(); const k = musicPlayer.el.querySelector('.player-position'); if (musicPlayer.sound.readyState === 0) { k.value = 600; k.dispatchEvent(new Event('input')); k.dispatchEvent(new Event('change')); } });
    await p.waitForFunction(() => musicPlayer.sound.currentTime > 6); ok((await s(p)).t < 8, server + ': a seek made before metadata arrives is applied');
    await p.click('.player-play');
    // A drag that ends where it began must not leave the bar frozen.
    await p.evaluate(() => musicPlayer.select(0, true)); await p.waitForFunction(() => musicPlayer.sound.currentTime > 0.5);
    const start = await at(p, (await s(p)).seek / 1000); await p.mouse.move(...start); await p.mouse.down(); await p.mouse.move(start[0] + 120, start[1], { steps: 5 }); await p.mouse.move(...start, { steps: 5 }); await p.mouse.up();
    const k1 = (await s(p)).seek; await p.waitForTimeout(900); ok((await s(p)).seek > k1, server + ': the bar keeps moving after a drag that returns to its start');
    // The visualiser keeps following the audio after seeks.
    await click(p, 0.5); await p.waitForTimeout(500);
    ok(await p.evaluate(() => musicPlayer.drawing && Math.max(...musicPlayer.levels) > 0.03), server + ': waves still follow the audio after seeking');
    ok(p.errors.length === 0, server + ': no page errors ' + p.errors);
    await c.close();
  }
  {
    const [c, p] = await open(await noRange());
    await p.click('.player-play'); await p.waitForFunction(() => musicPlayer.sound.currentTime > 1.2);
    const t = (await s(p)).t; await click(p, 0.7); const v = await s(p);
    ok(v.t >= t && !v.paused && /Seeking isn/.test(v.note), `no range support: the track carries on (${t.toFixed(2)} → ${v.t.toFixed(2)}) and says why, instead of restarting`);
    await c.close();
  }
  await b.close(); done(); process.exit(process.exitCode || 0);
})().catch(crash);
