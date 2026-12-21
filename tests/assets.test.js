/* Every file the page asks for must exist, the originals must be unchanged and none may sit in dist/.
   Run: node --test tests/assets.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { jobs, root, source, out } = require('../scripts/optimize-images.js');

const dist = path.join(root, 'dist');
const page = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const poems = fs.readFileSync(path.join(dist, 'assets/writings/poetry/poems.js'), 'utf8');
const files = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/'));

test('every cover, icon and avatar has its optimized copies, and nothing else is left over', () => {
  assert.deepEqual(files(out).filter((f) => !f.startsWith('fonts/')).sort(), jobs().map((job) => job.to).sort(),
    'run: node scripts/optimize-images.js');
});

test('every file named in the page exists', () => {
  const named = [...page.matchAll(/["'(](assets\/[^"'()\s]+\.\w+)/g)].map((m) => m[1]);
  assert.ok(named.length >= 15);
  assert.deepEqual(named.filter((file) => !fs.existsSync(path.join(dist, file))), []);
});

test('every cover named in the page has both widths', () => {
  const covers = [
    ...[...page.matchAll(/cover:"([^"]+)"/g)].map((m) => m[1]),
    ...[...poems.matchAll(/file:"([^"]+)"/g)].map((m) => 'writings/poetry/' + m[1]),
  ];
  assert.equal(covers.length, 29);
  const missing = covers.flatMap((c) => [640, 1280].map((w) => `${c}-${w}.webp`)).filter((f) => !fs.existsSync(path.join(out, f)));
  assert.deepEqual(missing, []);
});

test('original artwork and fonts match their recorded fingerprints', () => {
  const recorded = fs.readFileSync(path.join(root, 'source-assets/SHA256SUMS'), 'utf8').trim().split(/\r?\n/)
    .map((line) => line.split('  '));
  const wrong = recorded.filter(([hash, file]) => !fs.existsSync(path.join(root, file)) ||
    crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex') !== hash).map(([, file]) => file);
  assert.deepEqual(wrong, []);
  const listed = new Set(recorded.map(([, file]) => file));
  assert.deepEqual(files(source).map((f) => 'source-assets/artwork/' + f).filter((f) => !listed.has(f)), []);
});

test('dist holds only what the site serves', () => {
  assert.deepEqual(files(dist).sort().filter((f) => !f.startsWith('assets/optimized/')), [
    'assets/arvo-OFL.txt', 'assets/arvo-bold.ttf', 'assets/arvo-regular.ttf', 'assets/audio/beat-loop-01.mp3', 'assets/audio/beat-loop-02.mp3', 'assets/audio/beat-loop-03.mp3', 'assets/audio/beat-loop-04.mp3', 'assets/channa-geometry.ttf',
    'assets/icons/apple-touch-icon.png', 'assets/icons/favicon-16.png', 'assets/icons/favicon-32.png', 'assets/icons/favicon-48.png', 'assets/icons/icon-512.png', 'assets/institutions/ftii.svg', 'assets/institutions/gsv.png', 'assets/institutions/nsd.png', 'assets/intro-logo.webp',
    'assets/noto-serif-devanagari-OFL.txt', 'assets/noto-serif-devanagari.ttf',
    'assets/social-card.jpg', 'assets/writings/poetry/poems.js', 'favicon.ico', 'index.html', 'robots.txt',
  ].concat(fs.existsSync(path.join(dist, 'sitemap.xml')) ? ['sitemap.xml'] : []));
});

test('the icons are the logo at the right sizes and the page links to them', async () => {
  const sharp = require(process.env.SHARP || 'sharp');
  const icons = { 'favicon-16.png': 16, 'favicon-32.png': 32, 'favicon-48.png': 48, 'apple-touch-icon.png': 180, 'icon-512.png': 512 };
  for (const [name, size] of Object.entries(icons)) {
    const file = path.join(dist, 'assets/icons', name), meta = await sharp(file).metadata();
    assert.deepEqual([meta.format, meta.width, meta.height], ['png', size, size], name);
    // A black circle with transparent corners, holding white artwork in neutral greys, with none of it near or beyond the edge.
    const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.channels, 4, name + ' has an alpha channel');
    const px = (x, y) => data.subarray((y * size + x) * 4, (y * size + x) * 4 + 4);
    for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) assert.equal(px(x, y)[3], 0, name + ' corner is transparent');
    assert.deepEqual([...px(size >> 1, 1)].slice(3), [255], name + ' circle is opaque inside');
    let far = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [r, g, b, a] = px(x, y);
      assert.ok(r === g && r === b, name + ' is not neutral');
      if (a === 255 && r > 128) far = Math.max(far, Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2));
    }
    assert.ok(far > 0.7 && far < 0.97, name + ' artwork reaches ' + far.toFixed(3) + ' of the radius');
  }
  const ico = fs.readFileSync(path.join(dist, 'favicon.ico'));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
  assert.deepEqual([0, 1, 2].map((i) => ico[6 + 16 * i]), [16, 32, 48]);
  for (const href of ['favicon.ico', 'assets/icons/favicon-16.png', 'assets/icons/favicon-32.png', 'assets/icons/icon-512.png', 'assets/icons/apple-touch-icon.png']) {
    assert.ok(page.includes(`href="${href}"`), href + ' is linked');
    assert.ok(fs.existsSync(path.join(dist, href)), href + ' exists');
  }
  assert.match(page, /<link rel="apple-touch-icon" href="assets\/icons\/apple-touch-icon.png" sizes="180x180">/);
  assert.ok(!page.includes('favicon.svg'));
});

test('institution logos: sanitized self-contained SVG, optimized PNGs, originals kept', async () => {
  const sharp = require(process.env.SHARP || 'sharp');
  const dir = path.join(dist, 'assets/institutions');
  const svg = fs.readFileSync(path.join(dir, 'ftii.svg'), 'utf8');
  assert.ok(/^<svg [^>]*viewBox="0 0 241\.5 235\.5"/.test(svg) && svg.trim().endsWith('</svg>'));
  assert.equal((svg.match(/<svg/g) || []).length, 1);
  assert.ok(!/<script|<foreignObject|<image|<use|<style|<!ENTITY|<!DOCTYPE|\son\w+=|javascript:|href=|url\(|inkscape|sodipodi|rdf|metadata/i.test(svg), 'no scripts, references or editor data');
  assert.deepEqual([...svg.matchAll(/xmlns(?::\w+)?="([^"]+)"/g)].map((m) => m[1]), ['http://www.w3.org/2000/svg']);
  const original = fs.readFileSync(path.join(source, 'education/ftii.svg'), 'utf8');
  assert.equal(svg.match(/ d="([^"]+)"/)[1], original.match(/\sd="([^"]+)"/)[1], 'artwork path unchanged');
  assert.ok(svg.includes('#0066ff') && fs.statSync(path.join(dir, 'ftii.svg')).size < 2000);
  for (const name of ['gsv.png', 'nsd.png']) {
    const meta = await sharp(path.join(dir, name)).metadata(), src = await sharp(path.join(source, 'education', name)).metadata();
    assert.equal(meta.format, 'png'); assert.ok(meta.hasAlpha, name + ' keeps transparency');
    assert.ok(Math.max(meta.width, meta.height) === 132 && Math.abs(meta.width / meta.height - src.width / src.height) < 0.01, name + ' keeps its proportions');
    assert.ok(fs.statSync(path.join(dir, name)).size < 20000 && fs.statSync(path.join(dir, name)).size < fs.statSync(path.join(source, 'education', name)).size / 3, name + ' is optimized');
  }
  for (const name of ['ftii.svg', 'gsv.png', 'nsd.png']) assert.ok(fs.existsSync(path.join(source, 'education', name)), name + ' original preserved');
  for (const f of ['ftii.svg', 'gsv.png', 'nsd.png']) assert.equal((page.match(new RegExp('src="assets/institutions/' + f.replace('.', '\\.') + '"', 'g')) || []).length, 1, f + ' appears once in the page');
});

test('the deployed tracks are byte-for-byte copies of the originals', () => {
  for (const n of [1, 2, 3, 4]) {
    const name = `beat-loop-0${n}.mp3`;
    assert.ok(fs.readFileSync(path.join(dist, 'assets/audio', name)).equals(fs.readFileSync(path.join(root, 'source-assets/music', name))), name);
  }
});
