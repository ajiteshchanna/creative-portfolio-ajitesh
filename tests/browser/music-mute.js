// The header speaker button as master mute for click sounds and the Original Music player.
// Usage: node music-mute.js
const { launch, serve, counter } = require('./helpers');
const { ok, done, crash } = counter('music-mute');

(async () => {
  const b = await launch(), base = await serve();
  const c = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await c.addInitScript(() => {
    window.__clicks = 0; const o = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () { window.__clicks++; return o.apply(this, arguments); };
  });
  await c.route((u) => !u.href.startsWith('http://127.0.0.1'), (r) => r.fulfill({ body: 'stub', contentType: 'text/html' }));
  const p = await c.newPage(); p.setDefaultTimeout(8000); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(base, { waitUntil: 'networkidle' });
  const s = () => p.evaluate(() => { const a = musicPlayer.sound, btn = document.querySelector('#sound'), v = musicPlayer.el.querySelector('.player-volume input'); return { muted: a.muted, volume: a.volume, slider: v.value, sliderText: v.getAttribute('aria-valuetext'), paused: a.paused, time: a.currentTime, index: musicPlayer.index,
    label: btn.getAttribute('aria-label'), pressed: btn.getAttribute('aria-pressed'), icon: btn.innerHTML, pref: localStorage.getItem('ac-sound'), signal: musicPlayer.analyser ? (() => { const d = new Uint8Array(musicPlayer.analyser.frequencyBinCount); musicPlayer.analyser.getByteFrequencyData(d); return d.reduce((x, y) => x + y, 0); })() : null }; });
  const header = async () => { await p.evaluate(() => document.querySelector('#sound').click()); await p.waitForTimeout(150); };
  const playing = () => p.waitForFunction(() => !musicPlayer.sound.paused && musicPlayer.sound.currentTime > 0.3);
  const showMusic = async () => { await p.click('#tab-music'); await p.locator('.player').scrollIntoViewIfNeeded(); await p.waitForTimeout(300); };

  let v = await s(); const onIcon = v.icon;
  ok(!v.muted && v.label === 'Mute all sound' && v.pressed === 'true', 'starts with sound on');
  await showMusic(); await p.click('.player-play'); await playing(); await p.waitForTimeout(700);
  await p.locator('.player-volume input').focus(); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowLeft');
  v = await s(); ok(v.signal > 0 && v.volume === 0.77, 'audible at 77% before muting');

  const before = await s(); await header(); await p.waitForTimeout(900); v = await s();
  ok(v.muted && v.signal === 0, 'muting silences the playing beat at once (signal ' + v.signal + ')');
  ok(!v.paused && v.index === before.index && v.time > before.time, `it keeps playing the same track, position moving on (${before.time.toFixed(2)} → ${v.time.toFixed(2)})`);
  ok(v.volume === 0.77 && v.slider === '77', 'the music volume is kept');
  ok(v.label === 'Turn sound on' && v.pressed === 'false' && v.icon !== onIcon && v.pref === 'off' && /muted by the header/.test(v.sliderText), 'icon, labels and stored preference follow');

  await p.locator('.player-volume input').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); v = await s();
  ok(v.muted && v.volume === 0.79, 'the volume slider still works and does not override the mute');
  for (let i = 1; i < 4; i++) { await p.locator('.playlist button').nth(i).click(); await playing(); ok((await s()).muted, `track ${i + 1} starts muted`); }
  await p.click('.player-next'); await playing(); ok((await s()).muted, 'next keeps the mute');
  await p.evaluate(() => { musicPlayer.sound.currentTime = musicPlayer.sound.duration - 0.25; }); await p.waitForTimeout(1100); v = await s(); ok(v.index === 1 && v.muted && !v.paused, 'the automatic next track is muted too');
  const n0 = await p.evaluate(() => window.__clicks); await p.click('.player-repeat'); await p.waitForTimeout(150); ok((await p.evaluate(() => window.__clicks)) === n0, 'click sounds are silent while muted');

  await header(); await p.waitForTimeout(700); v = await s();
  ok(!v.muted && v.volume === 0.79 && v.signal > 0 && !v.paused && v.index === 1 && v.label === 'Mute all sound' && v.icon === onIcon && v.pref === 'on' && v.sliderText === '79%', 'turning sound on restores the volume and keeps playing');
  const n1 = await p.evaluate(() => window.__clicks); await p.waitForTimeout(100); await p.click('.player-repeat'); await p.waitForTimeout(150); ok((await p.evaluate(() => window.__clicks)) > n1, 'click sounds are back');

  // Paused state is left alone by both directions.
  await p.click('.player-play'); await p.waitForTimeout(200); const held = await s(); await header(); await header(); v = await s();
  ok(v.paused && v.time === held.time && v.index === held.index, 'toggling while paused changes nothing about playback');

  // Creative Archive entry point, and persistence across reloads.
  await header(); await p.reload({ waitUntil: 'networkidle' }); v = await s();
  ok(v.muted && v.pref === 'off' && v.label === 'Turn sound on' && v.paused, 'the preference survives a reload, with no autoplay');
  await p.click('.actions .gallery-trigger'); await p.waitForTimeout(400); await p.click('#archive-tab-music'); await p.locator('#grid > button.card').nth(2).click(); await playing(); await p.waitForTimeout(600); v = await s();
  ok(v.muted && v.signal === 0 && v.index === 2, 'opened from the Creative Archive it is muted as well');
  await p.click('#music-dialog .close'); await p.waitForTimeout(300); await p.click('#gallery .close'); await p.waitForTimeout(300);
  await showMusic(); await p.click('.player-play'); await playing(); ok((await s()).muted, 'and in the Music tab');
  await header(); await p.waitForTimeout(600); v = await s(); ok(!v.muted && v.signal > 0 && v.volume === 0.79, 'sound on again at the remembered volume');

  // Embedded video players are not given any mute setting.
  await header(); await p.locator('#rail a.card[data-video]').first().click(); await p.waitForTimeout(400);
  const f = await p.evaluate(() => { const i = document.querySelector('#video-frame iframe'); return i.src + ' ' + i.allow; });
  ok(!/mute/i.test(f), 'the video embed is unchanged ' + f);
  ok(errors.length === 0, 'no page errors ' + errors);
  await b.close(); done();
})().catch(crash);
